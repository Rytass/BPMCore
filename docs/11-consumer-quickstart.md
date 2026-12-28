# 11 — Consumer Quickstart

把 `@rytass/bpm-core-nestjs-module`、`@rytass/bpm-core-client`、`@rytass/bpm-core-shared` 三個套件接到自己的專案的最短路徑。

本文件假設你已經有一個 PostgreSQL（含 `uuid-ossp`、`ltree` 與 `pg_trgm` 擴充）、自己的 member directory，以及任何形式的 session / cookie 機制（BPMCore 不擁有登入流程）。

> 三個套件的角色：
> - **`@rytass/bpm-core-shared`** — 純 TypeScript 型別契約，前後端共用。
> - **`@rytass/bpm-core-nestjs-module`** — NestJS module，提供 BPM 後端 domain 行為。
> - **`@rytass/bpm-core-client`** — Framework-agnostic GraphQL/REST 客戶端，可從 Next.js、Vite、純 Node 使用。

---

## 0. TypeScript moduleResolution

三個套件都用 `package.json` 的 `exports` 欄位定義 subpath。**強烈建議** 消費端 tsconfig 使用 `node16` / `nodenext` / `bundler` 其中之一：

```jsonc
{
  "compilerOptions": {
    "module": "node16",
    "moduleResolution": "node16"
  }
}
```

若使用舊版 `moduleResolution: "node"`，三個套件都另外提供了 `typesVersions` fallback，subpath types 仍可解析；但這條路徑長期會被 TS 淘汰，新專案請直接用 modern resolution。

## A. NestJS 後端宿主

### 1. 安裝

```bash
pnpm add @rytass/bpm-core-nestjs-module @rytass/bpm-core-shared
pnpm add @nestjs/common @nestjs/core @nestjs/platform-express @nestjs/graphql @nestjs/typeorm graphql typeorm reflect-metadata
pnpm add @nestjs/apollo @apollo/server @as-integrations/express5   # 若用 Apollo
pnpm add pg                                            # PostgreSQL 驅動
pnpm add -D @rytass/secret-adapter-vault-nestjs        # 型別需要，見下方說明
```

三個容易漏掉的項目：

- **`@nestjs/platform-express`**：`NestFactory.create()` 的預設 HTTP adapter 由它提供，
  沒裝時 app 起不來。
- **`@as-integrations/express5`**：`@apollo/server` 5 + Express 5 的整合層。缺它時
  `@nestjs/apollo` 在開機註冊 `/graphql` 時會印出 `The "@as-integrations/express5" package is missing…`
  並以 exit code 1 結束程序，不是啟動後 `/graphql` 回 503。
- **`@rytass/secret-adapter-vault-nestjs`**：`buildTypeOrmModuleOptions(vault)` 的簽章
  用到它的 `VaultService` 型別，型別宣告檔無條件 import 它。**即使不用 Vault**，
  沒裝它 `tsc` 會報找不到模組；裝成 `devDependencies` 即可，執行期不會載入。

### 1a. 版本對照

> 從既有版本升級：每次跨版的必要步驟（migration、宿主設定、被移除的匯出）列在 `api-reference.md` 的升版清單：
> [從 0.31.x 升級](./api-reference.md#upgrading-from-031x)（必須先跑 migration，否則所有簽核決定都會失敗）、
> [從 0.25.x 升到 0.26.0](./api-reference.md#upgrading-from-025x-to-0260)。

四個套件的 peer range 是刻意放寬的（`@nestjs/core: >=10.0.0`、`graphql: >=16.0.0` 等），
讓不同版本的 host 都接得上。代價是 **pnpm 的 `autoInstallPeers` 會把每個 peer 解析到當下最新版**，
因此同一個套件可能在依賴樹裡出現兩份複本。

下表是 BPMCore 根 `package.json` 目前採用的主版本（精確版本以 lockfile 為準）。新專案建議採用相同的主版本，
讓 peer 解析結果與 BPMCore 自己的驗證一致：

| 套件                                 | BPMCore 目前主版本 |
| ------------------------------------ | ------------------ |
| `@nestjs/core`、`common`、`platform-express`、`config` | 12.x |
| `@nestjs/graphql` / `@nestjs/apollo` | 14.x               |
| `@nestjs/typeorm`                    | 12.x               |
| `@apollo/server`                     | 5.x                |
| `@as-integrations/express5`          | 1.x                |
| `graphql`                            | 16.x               |
| `typeorm`                            | 1.x（最低 0.3.25） |
| `reflect-metadata`                   | 0.2.x（只能有一份）|
| `pg`                                 | 8.x                |

同一個套件出現兩份複本是最常見的難查問題（兩個 `ModuleRef`、兩組
`TypeOrmModuleOptions`）。pnpm 專案可用 `overrides` 強制單一複本，作法見
`CLAUDE.md` 的 Dependency Overrides 一節。

### 2. 最小 `AppModule`

```ts
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import {
  BPMRootModule,
  BPM_MEMBER_RESOLVER,
  type BPMAuthContext,
  type BPMMemberResolver,
  buildBPMDataSourceOptions,
} from '@rytass/bpm-core-nestjs-module';
import type { MemberMetadata } from '@rytass/bpm-core-shared';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

// (1) Host-side member directory adapter — adapt to your auth source.
class HostMemberResolver implements BPMMemberResolver {
  async resolve(memberId: string): Promise<MemberMetadata> {
    // Hit your user directory or local DB here.
    return {
      memberId,
      email: `${memberId}@example.com`,
      name: memberId,
      customFields: {},
    };
  }

  async resolveMany(
    memberIds: readonly string[],
  ): Promise<ReadonlyMap<string, MemberMetadata>> {
    const entries = await Promise.all(memberIds.map((id) => this.resolve(id)));
    return new Map(entries.map((m) => [m.memberId, m] as const));
  }
}

// (2) Read BPMAuthContext from your GraphQL context. Wire your auth/session
//     middleware so the request.bpmAuthContext is populated before GraphQL.
interface HostGqlContext {
  readonly bpmAuthContext?: BPMAuthContext | null;
}

function buildHostBPMAuthContext(
  context?: ExecutionContext,
): BPMAuthContext | null {
  if (!context) return null;
  const graphqlContext =
    GqlExecutionContext.create(context).getContext<HostGqlContext>();
  return graphqlContext.bpmAuthContext ?? null;
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      ...buildBPMDataSourceOptions({
        host: process.env.DB_HOST!,
        port: Number(process.env.DB_PORT ?? 5432),
        username: process.env.DB_USER!,
        password: process.env.DB_PASS!,
        database: process.env.DB_NAME!,
        schema: process.env.DB_SCHEMA ?? 'public',
      }),
      // 必要：`buildBPMDataSourceOptions()` 回傳的是給 TypeORM CLI 用的
      // `DataSourceOptions`，其中 `entities` 是空陣列（CLI 只跑 migration）。
      // 少了這一行，BPM 的 entity 不會被註冊，開機時會炸在
      // `No metadata for "FormDefinitionEntity" was found`。
      autoLoadEntities: true,
    }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
      sortSchema: true,
      path: '/graphql',
      context: async ({ req }: { readonly req: Request }) => ({
        // Plug your own session resolver here — read cookie, validate JWT, etc.
        bpmAuthContext: await readBPMAuthContextFromRequest(req),
      }),
    }),
    BPMRootModule.forRoot({
      authContextFactory: buildHostBPMAuthContext,
      memberResolverProvider: {
        provide: BPM_MEMBER_RESOLVER,
        useClass: HostMemberResolver,
      },
      attachmentPublicBaseUrl: process.env.BPM_PUBLIC_BASE_URL,
      attachmentSignedUrlSecret: process.env.BPM_ATTACHMENT_SIGNING_SECRET,
      attachmentRoutePrefix: '/attachments', // controller will mount at this exact path
    }),
  ],
})
export class AppModule {}

async function readBPMAuthContextFromRequest(
  req: Request,
): Promise<BPMAuthContext | null> {
  // Replace with your real session decoding logic. Return null when not logged in.
  return null;
}
```

### 2a. 最小設定與非同步設定

`BPMRootModule` 的每一個選項都有預設值，所以最小可運作的接法是 **完全不帶參數**：

```typescript
BPMRootModule.forRoot(); // 或 BPMRootModule.forRootAsync();
```

這樣會得到：本機檔案系統附件儲存、把 member 解析成自身 id 的 `DefaultBPMMemberResolver`、
週一～週五行事曆、空的表單 DataSource 目錄、`fetch` webhook dispatcher，站內通知開啟。
email 與 webhook 通道在 SMTP／webhook 參數未設定時自動關閉（`auto`）；通知投遞排程器與 SLA 排程器預設關閉；
工作流程 webhook 排程器在沒有任何端點時不啟用。功能一律由 host 自行 opt-in。

上面 2. 的寫法只是「一次把常用項目都填好」的樣子，不是必填清單。實務上要補的通常只有兩件：
`bpmAuthContext`（沒有的話所有需登入的操作都會 401）與多副本部署的 `attachmentSignedUrlSecret`
（未設定時每個 process 開機自動產生隨機密鑰並在 stderr 警告，URL 仍不可偽造，但只能在簽發它的 process 上驗證；
單一副本可不設，多副本或需要重啟後連結仍有效時必須設定共用值）。

祕密要從 Vault／KMS 讀時用 `forRootAsync`。**除了必須在 wiring 期決定的少數幾個之外，
所有選項都能從 `useFactory` 回傳**，包含直接回傳做好的實例：

```typescript
BPMRootModule.forRootAsync({
  imports: [VaultModule],
  inject: [VaultService],
  useFactory: async (vault: VaultService) => ({
    attachmentPublicBaseUrl: await vault.get('BPM_API_PUBLIC_URL'),
    attachmentSignedUrlSecret: await vault.get('BPM_ATTACHMENT_SIGNING_SECRET'),
    authContextFactory: buildHostBPMAuthContext,

    // 直接給實例，不必自己組 Nest provider —— 祕密此時已經在手上。
    memberResolver: new HostMemberResolver(await vault.get('DIRECTORY_URL')),
    attachmentStorage: new S3Storage({ key: await vault.get('S3_KEY') }),
    // host 自己的工廠，內部建構 HostBusinessCalendar（其建構子需要 repository，見 2b）
    businessCalendar: createHostBusinessCalendar(await vault.get('HOLIDAY_CALENDAR_URL')),
    formDataSourceRegistry: new HostFormDataSourceRegistry(),
    workflowServiceTaskDispatcher: new HostWebhookDispatcher(
      await vault.get('WEBHOOK_SIGNING_KEY'),
    ),
  }),
});
```

`useFactory` 本身也是選用的——只要 defaults 就夠，`forRootAsync()` 可以完全不帶參數。

BPM 會把 `useFactory` **求值一次**，結果發布在 `BPM_ROOT_OPTIONS` token 上供所有 BPM
子模組共用。這正是上面能安全回傳實例的原因：先前每個子模組各自呼叫 host 工廠（一次開機五次），
一個會 `new` 東西的工廠會讓每個消費端拿到不同實例。

只有這些不能放進 `useFactory`，因為 Nest 在工廠執行前就已讀取它們來建立路由、schema 與
handler metadata：

| 選項 | 為什麼是 wiring 期 |
| --- | --- |
| `attachmentRoutePrefix` | Nest 開機時同步讀 controller path metadata |
| `identityRegisterResolvers` | Nest 在建 schema 時就收集 resolver provider |
| `resolverMetadataFactory` | handler metadata 在任何工廠執行前就寫好 |
| `imports` / `inject` | 建構 module graph 本身所需 |
| 各 `*Provider`（`memberResolverProvider` 等） | Nest provider 定義；需要祕密時改用上表的實例版本 |

### 2b. 工作日 SLA 行事曆（選用）

節點 SLA 設 `calendar: 'BUSINESS_DAY'` 時，期限的「日」只會跨工作日。工作日由 host 決定
—— BPMCore **不內建任何國別假日資料**。不注入時退回內建的週一～週五行事曆
（時區以 `notificationSlaBusinessCalendarTimeZone` 設定，預設 `UTC`）。

需要國定假日與補班日時，實作 `BPMBusinessCalendar` 並註冊：

```typescript
import { Injectable } from '@nestjs/common';
import {
  BPM_BUSINESS_CALENDAR,
  BPMBusinessCalendar,
} from '@rytass/bpm-core-nestjs-module';

@Injectable()
export class HostBusinessCalendar implements BPMBusinessCalendar {
  // BPM converts each instant to a local date in this zone before asking.
  readonly timeZone = 'Asia/Taipei';

  constructor(private readonly calendarRepository: HostCalendarRepository) {}

  // `localDate` is 'YYYY-MM-DD'. Return true for make-up working Saturdays and
  // false for public holidays — both directions matter.
  async isBusinessDay(localDate: string): Promise<boolean> {
    return this.calendarRepository.isWorkingDay(localDate);
  }
}
```

```typescript
BPMRootModule.forRoot({
  // 匯出 HostCalendarRepository 的 module 要放進 imports，
  // 否則 useClass / useFactory 解析不到相依。
  imports: [HostCalendarModule],
  businessCalendarProvider: {
    provide: BPM_BUSINESS_CALENDAR,
    useClass: HostBusinessCalendar,
  },
});
```

`forRootAsync` 用同一個 key；此 provider 於 module wiring 時決定，需要祕密或 repository 時
在 provider 內用 `useFactory` / `inject`。

需要祕密時更建議改回傳實例（`businessCalendar`，見 2a）：實例由 host 自己的工廠建構，
連帶避開下面那個 provider 版本才有的 DI 循環陷阱。上面 2a 的 `createHostBusinessCalendar(...)` 即為此類 host 工廠，
其內部照常 `new HostBusinessCalendar(calendarRepository)`。

`BPMRootModule` 的 `imports` 會一併傳進 `CalendarModule`，所以 calendar provider 的相依
不需要靠 host 端的 `@Global()` module 才解析得到。

### 2c. 知會節點 Webhook 端點（選用）

知會節點除了站內通知，還能把指定的表單欄位與案件資訊送到外部系統（ADR 18）。設計者在流程
設計器裡只能**選擇宿主註冊的端點**並綁定參數，不會看到、也不能輸入 URL、header 或金鑰；
這些都留在宿主程式碼裡。

**1. 註冊端點。** `BPMWorkflowWebhookRegistry` 是同步的 `get` / `list`，可以直接是一份清單
（或用 `StaticBPMWorkflowWebhookRegistry`）：

```typescript
import { BPM_WORKFLOW_WEBHOOK_REGISTRY, BPMWorkflowWebhookEndpoint, StaticBPMWorkflowWebhookRegistry } from '@rytass/bpm-core-nestjs-module';

function createErpPurchaseEndpoint(vault: VaultService): BPMWorkflowWebhookEndpoint {
  return {
    descriptor: {
      key: 'erp.purchase-approved', // 模板以 key + version 引用
      version: 1, // 參數契約改變時才升版；舊版本留著，讓進行中的案件照常投遞
      label: '採購核准通知 ERP', // 設計器、案件時間軸顯示的名稱
      parameters: [
        { key: 'amount', label: '金額', required: true, type: 'number' },
        { key: 'caseTitle', label: '案件標題', required: false, type: 'string' },
      ],
    },
    // 每次嘗試都呼叫一次：輪替後的金鑰或搬家後的 URL 對已排隊的投遞也會生效。
    buildRequest: async (event) => ({
      url: 'https://erp.example.com/hooks/bpm/purchase-approved',
      headers: { authorization: `Bearer ${await vault.get('ERP_TOKEN')}` },
      signingSecret: await vault.get('ERP_WEBHOOK_SIGNING_SECRET'),
      // body 省略時 BPM 送 JSON.stringify(event)；method 省略時 POST；timeoutMs 上限 30 秒。
    }),
  };
}

BPMRootModule.forRoot({
  imports: [VaultModule],
  workflowWebhookRegistryProvider: {
    provide: BPM_WORKFLOW_WEBHOOK_REGISTRY,
    inject: [VaultService],
    useFactory: (vault: VaultService) => new StaticBPMWorkflowWebhookRegistry([createErpPurchaseEndpoint(vault)]),
  },
});
```

不需要注入時可直接給實例：`workflowWebhookRegistry: new StaticBPMWorkflowWebhookRegistry([...])`
（`forRootAsync` 的 `useFactory` 也能回傳）。開機時 BPM 會檢查每個 descriptor（key、版本、參數
格式），不合法會直接讓程式起不來。

**2. 事件內容。** `buildRequest(event)` 拿到、也是預設 body 的事件：

```json
{
  "eventType": "workflow.notify",
  "deliveryId": "3f0c…",
  "attempt": 1,
  "endpoint": { "key": "erp.purchase-approved", "version": 1 },
  "instance": { "id": "…", "templateId": "…", "templateVersionId": "…", "title": "採購申請" },
  "initiator": { "memberId": "member-102" },
  "node": { "id": "notify_erp", "label": "通知 ERP" },
  "occurredAt": "2026-09-15T10:00:00.000Z",
  "parameters": { "amount": 1200, "caseTitle": "採購申請" }
}
```

`parameters` 只包含模板明確綁定的參數，不會送出整份表單。參數在知會節點抵達時就解析並凍結，
所有重試送出的內容相同。

BPM 固定加上 `x-bpm-delivery-id`、`x-bpm-event`；有 `signingSecret` 時再加上
`x-bpm-timestamp`（送出當下的 Unix 秒）與
`x-bpm-signature-sha256 = hex(HMAC-SHA256(secret, "<timestamp>.<body>"))`。宿主回傳的
`x-bpm-*` header 一律被丟棄。

**3. 接收端要做的事。**

```typescript
import { createHmac, timingSafeEqual } from 'node:crypto';

interface BPMWebhookSignatureInput {
  readonly rawBody: string;
  readonly secret: string;
  readonly signature: string | undefined;
  readonly timestamp: string | undefined;
}

function isBPMWebhookSignatureValid({
  rawBody,
  secret,
  signature,
  timestamp,
}: BPMWebhookSignatureInput): boolean {
  if (!timestamp || !signature) return false;
  // 拒絕太舊的請求以防重放，例如 5 分鐘
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;

  const expected = Buffer.from(createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex'));
  const received = Buffer.from(signature);

  return expected.length === received.length && timingSafeEqual(expected, received);
}
```

取得兩個輸入的方式依 framework 而異——刻意不把 Web 的 `Headers` 寫死在函式裡，
NestJS／Express 的 `req.headers` 是普通物件（Node 已把 header 名稱轉小寫）：

```typescript
// NestJS / Express：原始 body 必須在 bootstrap 開啟，否則拿到的是 parse 過的物件
const app = await NestFactory.create(AppModule, { rawBody: true });

@Post('hooks/bpm')
receive(@Req() req: RawBodyRequest<Request>): void {
  isBPMWebhookSignatureValid({
    rawBody: req.rawBody?.toString('utf8') ?? '',
    secret: process.env.BPM_WEBHOOK_SECRET!,
    signature: req.headers['x-bpm-signature-sha256'] as string | undefined,
    timestamp: req.headers['x-bpm-timestamp'] as string | undefined,
  });
}

// Next.js route handler：這裡才有 Web 的 Headers
const rawBody = await request.text();
const signature = request.headers.get('x-bpm-signature-sha256') ?? undefined;
```

- **用原始 body 驗簽**，不要先 parse 再 stringify（自訂 `body` 時兩者不一定相同）。
  這也是 `rawBody: true` 的理由：Nest 預設只留下 parse 後的 `req.body`，重新
  `JSON.stringify()` 產生的字串與 BPM 簽章的位元組不保證相同。
- **以 `deliveryId` 冪等**：重試、管理者重送都沿用同一個 id，接收端必須把重複的 id 當成已處理。
- 2xx 表示收到。`408`、`429`、`5xx`、逾時與網路錯誤會以指數退避重試（預設 30 秒起、±20%
  抖動、單次上限 1 小時、總共最多嘗試 6 次，即首次加 5 次重試）；其他 `4xx`、`3xx`（BPM 不
  跟隨 redirect）直接失敗。至少嘗試過一次而失敗的投遞，可由 BPM 管理者在案件詳情的「外部系統
  通知」區塊重送；入列時就失敗的（端點不存在、參數不合法）不能重送。
- 請求沒有自訂 `content-type` 時，BPM 補上 `content-type: application/json`。

**4. 投遞與排程。** 投遞一律在簽核交易 commit 之後進行，外部系統變慢或失敗都不會拖慢或回滾
簽核。重試由排程器處理。`workflowWebhookDeliverySchedulerEnabled` 未設定時：有啟用資料庫來源就一律啟用；
否則只有在有端點註冊時才啟用。可用此選項明確開關（多個 API replica 同時掃描是安全的，claim 使用 `FOR UPDATE SKIP LOCKED`）。其餘可調
選項：`workflowWebhookDeliveryScanIntervalMs`、`workflowWebhookDeliveryBatchSize`、
`workflowWebhookDeliveryMaxAttempts`、`workflowWebhookDeliveryRetryBaseDelayMs`、
`workflowWebhookDeliveryMaxRetryDelayMs`、`workflowWebhookDeliveryDefaultTimeoutMs`。

**5. 發布檢查。** 發布模板時 BPM 會檢查每個 webhook：端點存在且未停用、必填參數都有綁定、
綁定的表單欄位存在且型別相容。設計器在發布前會顯示同一套規則的訊息。沒有註冊任何端點來源的
宿主，含 webhook 的模板無法發布。

程式註冊的端點預設不比對白名單，因為 URL 已經過程式碼審查。若要一併限制，設定
`workflowWebhookAllowedUrlPatterns`（例如 `https://*.example.com/hooks/**`）並開啟
`workflowWebhookEnforceAllowlistForRegistry`：這是全域開關，會套用到**所有**程式註冊的
端點，每次嘗試前比對，不符合的以 `WEBHOOK_URL_NOT_ALLOWED` 失敗。規則：`*` 比對單一 host
層級、`**` 比對多層（含頂層網域本身）、單獨一個 `*` 等於任何公開的 https 位址；**含萬用字元的
host 永遠不會比對到 loopback、私有網段或內部 IP**，內網或 localhost 端點必須在樣式中寫出明確的
host 才會放行，開啟前請先確認既有端點都在清單內。

**6. 後台維護的端點（選用）。** 不想每新增一個端點就改程式、重新部署時，可以讓 BPM 管理者在
「Webhook 端點」管理頁（`/admin/webhook-endpoints`，`@rytass/bpm-core-react/pages/admin/webhook-endpoints`）
維護端點。這個來源預設關閉，必須三項同時設定才會啟用，缺任何一項時開機會記錄原因並維持關閉：

```typescript
BPMRootModule.forRootAsync({
  imports: [VaultModule],
  inject: [VaultService],
  useFactory: async (vault: VaultService) => ({
    workflowWebhookTargetSources: ['REGISTRY', 'DATABASE'], // 同 key 時程式註冊者優先
    // 後台端點的 URL 一律比對白名單（儲存時與每次投遞前）；空清單代表不啟用
    workflowWebhookAllowedUrlPatterns: ['https://*.partner.example.com/hooks/**'],
    // 32 bytes，64 個 hex 字元或 base64；格式錯誤開機失敗
    workflowWebhookSecretEncryptionKey: await vault.get('BPM_WEBHOOK_SECRET_ENCRYPTION_KEY'),
  }),
});
```

- 要跑 migration `0000000024000`（新增 `workflow_webhook_endpoints` 與
  `workflow_webhook_endpoint_audits`）。
- header 值與簽章金鑰以 AES-256-GCM 加密存放，**只寫不讀**：管理頁與 GraphQL 只回 header 名稱
  與「是否已設定金鑰」。遺失加密金鑰等於遺失這些值，請與資料庫分開備份；更換金鑰需重新輸入
  所有端點的 header 與金鑰。
- 白名單在三個時機比對：儲存端點時、發布引用它的模板時、每次投遞前；收緊白名單後，不符的端點
  會讓發布被擋、已排隊的投遞以 `WEBHOOK_URL_NOT_ALLOWED` 失敗。
- URL 改到其他主機時必須同時重新輸入 headers，避免既有 header 值被送往新主機。
- 規則：key 不能與程式註冊的端點相同；同一版本的參數契約（鍵、型別、必填）不能修改，要改請
  「建立新版本」；停用的端點不會再出現在設計器，既有模板的投遞以 `WEBHOOK_ENDPOINT_DISABLED`
  失敗，含它的模板無法再發布。
- 測試送出使用範例事件（不含任何真實案件資料），每個端點每 10 秒一次、10 分鐘最多 5 次；限制是
  每個 API 程序各自計算。
- 每次建立、更新、停用／啟用、輪替金鑰、測試送出都寫入稽核紀錄，只記錄欄位名稱與操作者。
- 有啟用資料庫來源時，重試排程器一律啟用，後台之後新增的端點也會被重試。

### 2d. 組織資料的「今天」時區（`organizationTimeZone`）

membership 與 manager resolution 的 `effectiveFrom`／`effectiveTo` 是日期欄位（不含時間）。
BPM 在判斷「這筆現在有沒有生效」（主管鏈、直屬主管、職等、預設發起人快照、SLA 升級找主管、
組織管理頁的「只看生效中」…）時，要先決定「今天」是哪一天，預設以 **`Asia/Taipei`** 計算。

此選項出現之前，簽核引擎用 UTC 日期、`OrganizationService` 用 `Asia/Taipei`，兩邊不一致：
UTC+8 每天 00:00–08:00 這段時間 UTC 日期還是前一天，「今天起生效」的規則在引擎裡會晚 8 小時才算數。
現在兩邊都跟隨同一個選項。組織資料以 UTC 日期維護的 host 請明確設定：

```typescript
BPMRootModule.forRoot({ organizationTimeZone: 'UTC' });
```

- 值是 IANA 時區名稱；不設就是 `Asia/Taipei`。時區不存在會在啟動時直接報錯。
- 沒設定的 host：`OrganizationService` 行為不變，簽核引擎從 UTC 改為 `Asia/Taipei`。
- 只影響「今天」怎麼算；不改變已存的生效日，也不影響 `startAt`／`endAt`／`createdAt` 這類時間戳的比較。
- 與 `notificationSlaBusinessCalendarTimeZone`（SLA 工作日，預設 `UTC`）是兩個獨立設定，可以設成同一個值。
- 前端設計器（職位選單、試跑）也要用同一天判斷：有設這個值時，把同一個值傳給 react 的
  `<BPMNextProviders organizationTimeZone="UTC">`（或 `<Providers>`）；不設就兩邊都用 `Asia/Taipei`。
  前端遇到不存在的時區不會報錯，而是退回 `Asia/Taipei` 並在 console 警告一次。

### 2e. 未填欄位當 null（選用）

```typescript
BPMRootModule.forRoot({ expressionMissingFormFieldsAsNull: true }); // 預設 false
```

- 開啟後，條件、閘道、resolver 等 CEL 運算式讀到尚未填寫的表單欄位時，視為 `null`，不再因缺鍵而丟錯。
- 代價是未填欄位的 `has(form.x)` 會從 `false` 變成 `true`，模板若用 `has()` 判斷「未填」，要先改成 `form.x == null`。完整對照表見 `docs/05-conditions-cel.md` §5.1.2。
- 補值只在評估時發生，不寫回 `form_data`。

### 2f. 簽核者取回（選用）

```typescript
BPMRootModule.forRoot({ signerRecallEnabled: true }); // 預設 false
```

- 開啟後，簽核人在自己核准之後、下一關還沒有人動過時，可以取回那次核准：下一關的待簽任務取消，案件回到自己那一關，自己重新簽核。
  不符合條件時一律拒絕（判斷規則見 `docs/07-workflow-execution.md` §5.6）。
- 開啟前要知道三點：
  1. 取回只發 `NODE_ACTIVATED`（回到取回者那一關）；下一關被取消的任務沒有對應事件，收到 `NODE_ACTIVATED` 時請重讀該案件的 tasks。
  2. 已寄出的通知（email、webhook）收不回。
  3. 預設關閉是因為取回會翻轉一個已經做成的簽核結果，這是宿主要明確開啟的流程語意。
- 表單欄位不還原；取回者重簽時可以改值。
- 被拒時，依 `extensions.originalError.code` 對照自己的文案；碼的常數可從 shared 套件的 `status` subpath import
  （`SIGNER_RECALL_ERROR_CODES`）。`message` 是英文，給 log 用。
- 核准後宿主若已產生收不回的副作用，在 `instanceGuard` 實作選用的 `checkSignerRecall` 就能否決取回，回 409
  `SIGNER_RECALL_REFUSED_BY_HOST`，畫面顯示宿主回傳的 `message`：

  ```ts
  checkSignerRecall: async ({ decision, instance, node }) =>
    (await isVoucherLocked(instance.id, node.id, decision.id))
      ? [{ message: '憑證附件已鎖定，不能取回', path: '', reason: 'HOST_RULE' }]
      : [],
  ```

- 被取回的決定列帶 `recalledAt`（GraphQL `TaskDecision.recalledAt`），仍有效的是 `null`。
- 開關關著時，`recallableTaskId` query 一律回 `null`；直接呼叫 `recallTaskApproval` mutation 會得到 `SIGNER_RECALL_DISABLED`。

### 2g. 限縮 read-all（選用）

```typescript
BPMRootModule.forRoot({
  workflowReadPolicy: {
    // 回傳「看全部的人也不能看」的範本 id；回傳 [] 等於不限縮
    readAllExcludedTemplateIds: async (scope) => hostSensitiveTemplateIds(scope),
  },
  workflowReadPolicyTimeoutMs: 5000, // 預設值
}); // 也可以用接線選項 workflowReadPolicyProvider（綁 BPM_WORKFLOW_READ_POLICY），兩者並存時 provider 優先
```

- 預設情況下，持有 read-all 的人看得到**所有**案件。read-all 的完整集合只有這些：role `BPM_ADMIN`，或 permission `bpm:*`、
  `bpm.workflow.read_all`、`bpm:workflow:read_all`、`workflow.read_all`。`bpm:admin`、`bpm.admin`、`bpm:admin:*` 能通過管理員 guard，
  但**不是** read-all。
- 有些表單的內容連管理員都不該看（例如員工關懷紀錄）。宿主綁了 `workflowReadPolicy` 之後，這些範本的案件上，讀者的 read-all 不再放行，
  改走一般關係人判斷：申請人、代送人、處理人（含原處理人）、候選人（含原候選人）、決策人。單筆讀取另外認通知收件人與可補件職位，
  案件列表不認這兩種。這些範本的檢視授權（管理員指定可查看的部門與職位）同樣不生效。
- 涵蓋：案件列表、筆數、儀表板，以及所有「先開案件」的讀取（tasks、決策、tokens、活動紀錄、臨時指示、表單資料來源查詢、
  `signatures`、`verifySignatureChain`），還有管理員撤銷 `adminCancelApprovalInstance`（撤銷會把整份案件回傳）。讀不到一律回 404。
  撤銷只擋「policy 點名的範本、而且操作者不是關係人」：管理員有沒有 read-all 都一樣，沒被點名的範本照常能撤，policy 回 `[]` 時什麼都不擋。
- **不涵蓋**，上線前要知道：
  1. 管理員維護用的列表（`memberOpenTasks`、`stuckApprovalInstances`、`inactiveMembersWithOpenTasks`、`approvalInstanceEvents`）
     不看 policy。它們只露出案件標題與 id，不露表單資料，所以**被排除範本的案件標題不要放敏感內容**。
     卡住案件列表（`stuckApprovalInstances`）仍會列出被排除範本的案件，但管理員不是關係人時按撤銷會得到 404。
  2. `workflowWebhookDeliveries`：管理員查詢，`lastErrorDetail` 可能回顯接收端的回應內容。
  3. 管理員可以替自己取得關係人身分：把待辦改派給自己，或用 `createDelegationRule` 替任何人建代理規則（之後產生的待辦會落到代理人身上），
     都會讓他成為關係人。
  4. 管理員可以把自己所在的部門或職位設進某範本的檢視授權，取得該範本案件與附件的唯讀存取（附件本來不受 read-all 影響，
     這條路會開）。被 policy 排除的範本設不了，排除前設的也不生效。
- policy 在這些時候被問：讀者持有 read-all；讀者被某個檢視授權指到（套用授權的讀取，含附件，有沒有 read-all 都一樣）；
  管理員撤銷（不論操作者有沒有 read-all）；檢視授權的管理（以操作的管理員身分）。授權管理只有新增、複製與
  「這張範本能不能設授權」會問；列出、撤銷授權與人數計算不問，所以 policy 掛掉時仍可撤銷授權。所以**不可以只因為 `scope` 沒有 read-all
  就回 `[]`**，否則被授權的讀者會打開本來該排除的範本。沒綁 policy 時 read-all 放行所有範本。
- **每次 service 讀取問一次**；同一個 GraphQL 請求可能問好幾次（案件頁一次會讀 instance、tasks、tokens、activity）。
  引擎不快取答案，成本高請在宿主端做 request 級快取。
- **失敗一律 fail closed**：丟錯（連 `HttpException` 也是）、超過 `workflowReadPolicyTimeoutMs`、或回傳不是字串陣列，該次讀取回
  503 `BPM_WORKFLOW_READ_POLICY_FAILED` / `BPM_WORKFLOW_READ_POLICY_TIMEOUT`，不會退回成看得到。原始錯誤只進 log，不回給呼叫端。
  例外一：單筆案件讀取，讀者本來就是關係人時照常回案件（policy 拿不走關係人身分）；read-all 讀者的列表，以及不是關係人的
  read-all 讀者，仍回 503。例外二：沒有 read-all、只靠檢視授權的讀者，列表、筆數與批次讀取不回 503，而是不套用授權（記一筆 log）；
  單筆讀取只有在「這張案件的範本有授權給他、而且他不是關係人」時回 503，其他案件照樣 404。
  附件（列表、下載、預覽）只有在「這張案件的範本有授權給讀者、而且他不是關係人」時回 503，有沒有 read-all 都一樣；
  其他情況照原本的規則。
  不是 UUID 的值會被忽略（並記一筆 warning）；id 比對不分大小寫。

### 3. Bootstrap（**不要** 用 `setGlobalPrefix`）

```ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from '@rytass/bpm-core-nestjs-module';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  // `rawBody` 只在這個 host 同時也是 BPM webhook 接收端時才需要（見 2c）。
  const app = await NestFactory.create(AppModule, { rawBody: true });

  app.enableCors({ credentials: true, origin: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      forbidUnknownValues: true,
      transform: true,
      whitelist: true,
    }),
  );

  await app.listen(Number(process.env.PORT ?? 17603));
}

void bootstrap();
```

BPMCore 預期所有 controller 在 host 根路徑下提供 endpoint：

- `POST /graphql` — BPM GraphQL 操作
- `GET /attachments/:id/download` — BPM 簽名後的下載/預覽 URL

若要把這些放到 `/api/...` prefix，**設 `attachmentRoutePrefix: '/api/attachments'`** 並用 reverse proxy（Nginx / Cloudflare / k8s ingress）轉送 `/api/graphql` → `/graphql`。**不要** 用 NestJS `setGlobalPrefix`，這會與 BPMCore 假設衝突。

### 3a. 錯誤碼契約與 `formatError`

BPM 的領域錯誤是 Nest 的 `HttpException` 子類（例如
`BPMWorkflowWebhookException extends BadRequestException`）。`@nestjs/apollo` 會依 HTTP status 設定 GraphQL 的
`extensions.code`：400 → `BAD_REQUEST`、422 → `BAD_USER_INPUT`、401 → `UNAUTHENTICATED`、403 → `FORBIDDEN`；
其餘 `HttpException`（例如 404、409）與未處理的錯誤則是 `INTERNAL_SERVER_ERROR`，並附上 `extensions.status`。
所以 `INTERNAL_SERVER_ERROR` 不一定代表伺服器壞了，前端不應只靠 `code` 判斷錯誤種類。前端要判斷的穩定契約是：

- `extensions.originalError.statusCode`（`400` / `403` / `404` …）
- `message` 開頭的錯誤碼字串，例如
  `WORKFLOW_WEBHOOK_URL_NOT_ALLOWED`、`WORKFLOW_WEBHOOK_TEST_RATE_LIMITED`、
  `FORM_DATA_SOURCE_*`。`@rytass/bpm-core-react` 的畫面就是靠這些碼顯示對應文案。
- 部分拒絕另帶 `extensions.originalError.code`（例如簽核者取回的 `SIGNER_RECALL_*`），`message` 是英文、給 log 用；
  `statusCode` 照舊在（取回被拒是 `409`）。

Apollo 預設會把**未處理**錯誤的 `message` 原樣透傳給前端，資料庫驅動的錯誤
（例如把不是 UUID 的字串當 id 查詢時的 `invalid input syntax for type uuid: ...`）
會因此外流。請在 `GraphQLModule.forRoot()` 加上這個 guard：

```typescript
import { unwrapResolverError } from '@apollo/server/errors';
import { HttpException } from '@nestjs/common';
import type { GraphQLFormattedError } from 'graphql';

formatError: (
  formattedError: GraphQLFormattedError,
  error: unknown,
): GraphQLFormattedError =>
  formattedError.extensions?.code === 'INTERNAL_SERVER_ERROR' &&
  !(unwrapResolverError(error) instanceof HttpException)
    ? { ...formattedError, message: 'Internal server error' }
    : formattedError,
includeStacktraceInErrorResponses: false,
```

**`HttpException` 那個判斷是必要的**：`409` 之類未列入對應表的 `HttpException` 也是
`INTERNAL_SERVER_ERROR`，若只看 `code` 就替換訊息，這些 `HttpException` 的訊息（含前端賴以顯示文案的錯誤碼前綴）
會一起被吃掉。此為簡化範例；`apps/api` 的實際設定可參考 `apps/api/src/app/app.module.ts`（其 `formatError` 另以 `redactInvalidVariableValue` 處理 variables）。

### 3b. 案件事件與決策前檢查（選用）

兩個功能都是選用。不註冊時，引擎不寫事件，也不為事件多查模板。

```ts
BPMRootModule.forRoot({
  // ...既有選項
  instanceEventObserver: new HostInstanceEventObserver(), // 實作 BPMInstanceEventObserver
  instanceGuard: hostInstanceGuard, // 實作 BPMInstanceGuard，check() 回傳 BPMInstanceGuardIssue[]
  instanceGuardTimeoutMs: 5000, // 預設值
}),
```

- **事件**：`onInstanceEvent(event)` 於 commit 後呼叫，**至少一次**。以 `event.id` 去重。`event` 不含 `formData`。
  型別與 payload 見 `docs/10-bpm-embedding-auth.md` 的「案件事件與決策前檢查」。
- **決策前檢查**：`SUBMIT`、`RESUBMIT`、`DECIDE` 寫入前呼叫。回傳非空陣列即擋下，回 400，`formDataErrors` 形狀同表單驗證；
  逾時回 503 `BPM_INSTANCE_GUARD_TIMEOUT`（fail closed），其他錯誤回 503 `BPM_INSTANCE_GUARD_FAILED`。
- **SLA 自動核准**被擋下時，待辦保持開啟，寫入 `TASK_AUTO_DECISION_FAILED`。逾時動作只執行一次，之後的掃描不重試、不再寫事件。

### 4. 跑 migrations（**必要，且只在 deploy 時跑一次**）

```ts
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildBPMDataSourceOptions } from '@rytass/bpm-core-nestjs-module';

const dataSource = new DataSource(
  buildBPMDataSourceOptions({
    host: process.env.DB_HOST!,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER!,
    password: process.env.DB_PASS!,
    database: process.env.DB_NAME!,
    schema: process.env.DB_SCHEMA ?? 'public',
  }),
);

await dataSource.initialize();
await dataSource.runMigrations();
await dataSource.destroy();
```

第一條 migration 會對 `uuid-ossp`、`ltree` 與 `pg_trgm` 各執行一次 `CREATE EXTENSION IF NOT EXISTS "<名稱>"`（`pg_trgm` 未發佈，v0.16.2 之後；之前由 `0000000013000` 建立）。若 DB user 沒有權限，請 DBA 先建好這三個擴充。

### 5. Role / Permission 契約

宿主在建構 `BPMAuthContext` 時必須帶這些字串，BPM 內部 guard 才會放行：

| 等級 | `roles[]` | 或 `permissions[]` |
| --- | --- | --- |
| Admin | `BPM_ADMIN` | `bpm:*` / `bpm:admin` / `bpm.admin` / `bpm:admin:*` |
| Designer | `BPM_DESIGNER` | `bpm:design` / `bpm.design` / `bpm.form.design` / `bpm.template.design` / `bpm:form:design` / `bpm:template:design` |
| Authenticated | (任何 `memberId` 非空即可) | — |

完整對照表見 [`docs/10-bpm-embedding-auth.md`](./10-bpm-embedding-auth.md)。

Admin 等級不等於「可讀全部案件」：案件可讀性另有一組 read-all 字串，見 §2g。

---

### 2h. 申請人收回（選用）

```typescript
BPMRootModule.forRoot({ initiatorRecallEnabled: true }); // 預設 false
```

- 開啟後，範本也勾了「允許申請人收回修改」（`allowInitiatorRecall`）的案件，申請人在送出後、還沒有人處理前，可以收回修改再重送；兩個都要開才生效。
  判斷規則與拒絕碼見 `docs/07-workflow-execution.md` §5.7。
- 開啟前先處理事件：收回寫的是活動與宿主事件 `INSTANCE_RECALLED`，**不是** `INSTANCE_RETURNED`。
  靠退回事件把自家單據改回可編輯的宿主，收到 `INSTANCE_RECALLED` 也要同樣處理；被取消的任務 id 在活動紀錄的 `payload.cancelledTaskIds`。
- 已寄出的通知（email、webhook）收不回；重送時路線從頭跑，知會節點與 webhook 會再觸發一次。
- 被拒時，依 `extensions.originalError.code` 對照自己的文案；碼的常數可從 shared 套件的 `status` subpath import
  （`INITIATOR_RECALL_ERROR_CODES`）。開關關著時 `canRecallApprovalInstance` 回 `false`，直接呼叫 `recallApprovalInstance` 會得到 `INITIATOR_RECALL_DISABLED`。

### 2i. 組織資料寫入掛勾（選用）

```typescript
BPMRootModule.forRoot({ organizationWriteHook: hostOrganizationWriteHook }); // 實作 BPMOrganizationWriteHook
```

- 組織資料每次寫入時，`beforeWrite` 會在同一個交易裡、任何寫入之前被呼叫一次；丟錯就整筆回滾。
- 用途、呼叫時機與限制見 `docs/10-bpm-embedding-auth.md` 的「組織資料寫入掛勾」。

### 2j. 送出前查看簽核人（選用）

```typescript
BPMRootModule.forRoot({ submissionApproverPreviewEnabled: true }); // 預設 false
```

- 開啟後，發起頁多一個「看後面由誰簽」：照目前填寫的內容，列出每一關的名稱、順序與簽核人。用正式派工的同一套程式找人
  （含代理與排除設定），不建立任何資料。有 GraphQL 操作白名單的宿主要放行 `submissionApproverPreviewEnabled` 與
  `submissionApproverPreview`。
- 只回關卡名稱、順序、簽核人，**不回**條件、運算式、被略過的關卡與找不到人的原因。
- 要看前面誰簽、或簽核人補填欄位才能決定的關卡，顯示「待前面關卡處理後確定」；連走哪條分支都要等之後的資料時，顯示「後續關卡尚未確定」；照目前內容引擎選不出路線（沒有符合的出口、條件出錯）時，顯示目前無法決定後續簽核路線（`routeUnresolved`）。運算式時間額度用完時，該關顯示目前無法判斷簽核人。
- 申請人改變填寫內容再查一次，就能看到其他情況由誰簽。簽核人名單本身要保密的宿主不要開。
- 不會呼叫 `BPM_INSTANCE_GUARD`，也不會請資料來源再驗一次選項；送出時照常檢查。
- 前面簽過的人要排除的關卡（`excludeNodeActors`）會註明實際簽核人可能不同；「任一分支到達即開始」的關卡，會註明它前面各分支的關卡可能不用簽。
- 會照送出時的方式呼叫 `initiatorCustomFields` resolver（`purpose: 'SUBMISSION'`，輸入另帶 `preview: true`）；只該在真正送出時做的事（記錄、扣額度）看到 `preview` 就略過，回傳值要和送出時一樣。

### 2k. 發起表單草稿（選用）

```typescript
BPMRootModule.forRoot({ launchFormDraftsEnabled: true }); // 預設 false
```

- 先跑 migration `LaunchFormDrafts0000000042000`；自行維護 entity 清單的宿主要加 `LaunchFormDraftEntity`。
- 開啟後，發起頁多一個「存草稿」：填到一半的整份表單（不驗證，含個資或機敏欄位）存進 `launch_form_drafts`，只有本人讀得到。
- **草稿不會自動清除**：本人送出或捨棄前一直保留。有資料保存期限的宿主要自行清理。
- 有 GraphQL 操作白名單的宿主要放行 `launchFormDraftsEnabled`、`myLaunchFormDrafts`、`saveLaunchFormDraft`、`deleteLaunchFormDraft`。
- 關閉時草稿操作一律回 403，畫面沒有入口。

### 2l. 常用簽核意見（選用）

```typescript
BPMRootModule.forRoot({ commentPhrasesEnabled: true }); // 預設 false
```

- 先跑 migration `CommentPhrases0000000041000`；自行維護 entity 清單的宿主要加 `CommentPhraseEntity`。
- 開啟後，簽核的意見欄下方可點選、儲存與刪除自己的常用意見；每人最多 30 句、每句 200 字，只有本人讀得到。
- 有 GraphQL 操作白名單的宿主要放行 `commentPhrasesEnabled`、`myCommentPhrases`、`addCommentPhrase`、`deleteCommentPhrase`。
- 關閉時常用意見的操作一律回 403，畫面沒有入口。

## B. Next.js / React 前端

### 1. 安裝

```bash
pnpm add @rytass/bpm-core-client @rytass/bpm-core-shared
# 若要連 UI 一起拿（含 20 個內建頁面）：
pnpm add @rytass/bpm-core-react @mezzanine-ui/react @mezzanine-ui/core @mezzanine-ui/icons @mezzanine-ui/system
pnpm add -D sass                                       # 樣式用 SCSS entry，見 1a
```

> `@rytass/bpm-core-client` 沒有 React peer dependency，純 `fetch`-based。

`@mezzanine-ui/core`（樣式）與 `@mezzanine-ui/icons` 都是**非選用** peer；
`@mezzanine-ui/system` 雖然是 `core` 的相依，但 SCSS 會直接 `@use` 它，
pnpm strict node_modules 下必須顯式安裝，否則樣式編譯會找不到模組。

**重的 view 另有選用 peer**，只有實際掛載該頁面時才需要安裝。要注意
「選用」指的是 peer 宣告，不是 bundler 行為——view 內部是靜態 import，
**掛了該 subpath 卻沒裝，`next build` 會直接 `Module not found`**：

| 要掛的頁面                              | 另外要裝                                                      |
| --------------------------------------- | ------------------------------------------------------------- |
| `views/templates/designer`／`compose`   | `@xyflow/react` `dagre` `@uiw/react-codemirror` `@codemirror/view` `@codemirror/lang-json` `@hello-pangea/dnd` `ai` `@ai-sdk/react` |
| `views/instances/detail`                | `@xyflow/react` `dagre` `react-pdf` `pdfjs-dist`              |
| `views/forms/builder`                   | `@uiw/react-codemirror` `@codemirror/view` `@codemirror/lang-json` `@hello-pangea/dnd` `pdfjs-dist` |
| `next/workflow-chat-route`（AI 助手）   | `ai` `@ai-sdk/openai`                                         |

設計器的 AI 助手預設隱藏，但 `TemplateDesignerView` 是靜態 import
`WorkflowChatDrawer`，所以 `ai` 與 `@ai-sdk/react` 在 **build 期**就要在，
即使永遠不打開助手。

### 1a. 樣式（必要）

Mezzanine 的樣式不會隨元件自動注入，host 要自己建一支 SCSS entry 並在 root layout
import 一次。少了這步畫面會完全沒有樣式（元件仍可運作，但等於裸 HTML）：

```scss
// app/global.scss
@use '@mezzanine-ui/system' as mzn-system;
@use '@mezzanine-ui/core' as mzn-core;

// 只有掛對應頁面時才需要這幾行
@import '@xyflow/react/dist/style.css';           // 流程圖（designer / instance detail）
@import 'react-pdf/dist/Page/AnnotationLayer.css'; // PDF 預覽
@import 'react-pdf/dist/Page/TextLayer.css';

:root {
  @include mzn-system.common-variables('default');
  @include mzn-system.colors('light');
}

[data-theme='dark'] {
  @include mzn-system.colors('dark');
}

[data-density='compact'] {
  @include mzn-system.common-variables('compact');
}

@include mzn-core.styles();

body {
  margin: 0;
}
```

```tsx
// app/layout.tsx
import './global.scss';
```

深色模式與緊湊密度就是切換 `<html>` 上的 `data-theme` / `data-density`。
BPMCore 自己的畫面只透過 design token（CSS variable）調整外觀，所以 host 覆寫
token 就能換色，不需要改元件。

> **Next.js + pnpm strict：依 build 結果決定（未在外部消費端重現驗證）**。`@rytass/bpm-core-react` 以編譯後的 `dist/`（ESM）發佈；BPMCore 自己的 `apps/client` 並未設定 `transpilePackages`，而是透過 tsconfig paths 直接吃原始碼，由 Next.js 自行解析（`next.config.js` 沒有任何 Nx 包裝；nx 24 已移除 `withNx`）。若 host 的 `next build` 出現 `Module not found`（例如解析 `@rytass/bpm-core-client/workflow` 等 subpath 的 peer 相依失敗），再於 `next.config.js` 加入：
>
> ```js
> module.exports = {
>   reactStrictMode: true,
>   transpilePackages: ['@rytass/bpm-core-react'],
> };
> ```

### 1b. 自己寫 `instances/new` 頁的宿主：讀 `copyFrom`

案件詳情頁的「複製再發起」會連到發起頁並帶 `?templateId=…&copyFrom=…`。直接
`export { default, metadata } from '@rytass/bpm-core-react/pages/instances/new'`
的宿主不用做任何事；自己寫這一頁的宿主要多讀 `copyFrom`，否則按下去只會開出
空白表單：

```tsx
// app/instances/new/page.tsx
import type { ReactElement } from 'react';
import { InstanceNewView } from '@rytass/bpm-core-react/views/instances/new';

export default async function Page({
  searchParams,
}: {
  readonly searchParams: Promise<{
    readonly copyFrom?: string;
    readonly templateId?: string;
  }>;
}): Promise<ReactElement> {
  const { copyFrom, templateId } = await searchParams;

  return (
    <InstanceNewView
      copyFromInstanceId={copyFrom ?? null}
      templateId={templateId ?? null}
    />
  );
}
```

按鈕的連結來自 `BPMRoutes` 的選用方法 `caseCopy`。預設實作接在同一份路由的
`caseNew(templateId)` 後面，所以展開 `createDefaultBPMRoutes()` 再覆寫
`caseNew` 的宿主不用另外處理；整份路由自己寫、沒有提供 `caseCopy` 的宿主不會
出現按鈕。

### 2. 環境變數（`.env.local`）

```bash
# 預設值會自動偵測：localhost → http://localhost:17603/graphql + /auth/*
# 部署環境通常省略這兩條，由 same-origin 解析。
NEXT_PUBLIC_API_URL=https://api.example.com/graphql
NEXT_PUBLIC_API_AUTH_URL=https://api.example.com   # /auth/* 的 base URL
```

以下是 Next.js host 的 **server-only** 變數（不可加 `NEXT_PUBLIC_` 前綴），由 designer 頁的 page shim 讀取：

- `BPM_TEMPLATE_DRY_RUN_ENABLED`：預設顯示設計器的「試跑」按鈕；設為 `'false'` 即隱藏。
- `BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES`：API host 的 `BPMRootModule` 設了 `excludeNodeActorsAllowSkippableStages: true` 時才設為 `'true'`，讓設計器與建立模板精靈的「不可與前關同一人」也列出可能被跳過的關卡（預設不列；設計頁與精靈頁都讀）。
- `BPM_AI_ASSISTANT_ENABLED`、`OPENAI_API_KEY`、`BPM_LLM_MODEL`：流程設計器 AI 助理，見 [12 — 流程設計器 AI 助理](./12-ai-assistant.md)。

### 3. 登入流程（Server Action 或 client component）

```ts
'use client';

import { loginApi, logoutApi, readApiCurrentMember } from '@rytass/bpm-core-client';
import { useState, type ReactElement } from 'react';

// React 19 的型別已移除全域 `JSX` namespace，回傳型別請用 `ReactElement`。
export function LoginCard(): ReactElement {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  async function handleLogin(): Promise<void> {
    const member = await loginApi({ identifier, password });
    console.log('logged in as', member.email);
    // session cookie is now set by host; subsequent requestGraphQl calls authenticate automatically.
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void handleLogin(); }}>
      <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="member id" />
      <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" type="password" />
      <button type="submit">Login</button>
    </form>
  );
}
```

### 4. 查 BPM 資料

```ts
'use client';

import { useEffect, useState, type ReactElement } from 'react';
import { resolveMembers, type MemberProfileRecord } from '@rytass/bpm-core-client';
import { listApprovalInstancesPage, type ApprovalInstanceRecord } from '@rytass/bpm-core-client/workflow';

export function MyInbox({ memberId }: { readonly memberId: string }): ReactElement {
  const [instances, setInstances] = useState<readonly ApprovalInstanceRecord[]>([]);
  const [members, setMembers] = useState<readonly MemberProfileRecord[]>([]);

  useEffect(() => {
    void (async () => {
      // 清單一律以登入身分為準，沒有 assigneeMemberId 之類的參數；
      // view 只有 'ALL' | 'SENT' | 'CC'，六個欄位都是必填（不篩就給 null）。
      const result = await listApprovalInstancesPage({
        page: 1,
        pageSize: 50,
        searchText: null,
        state: null,
        templateId: null,
        view: 'ALL',
      });
      setInstances(result.instances);

      const initiatorIds = Array.from(
        new Set(result.instances.map((i) => i.initiatorMemberId)),
      );
      setMembers(await resolveMembers(initiatorIds));
    })();
  }, [memberId]);

  return (
    <ul>
      {instances.map((instance) => {
        const initiator = members.find((m) => m.memberId === instance.initiatorMemberId);
        return (
          <li key={instance.id}>
            {instance.title} by {initiator?.name ?? instance.initiatorMemberId} — {instance.state}
          </li>
        );
      })}
    </ul>
  );
}
```

### 5. 搭配 React Query（推薦）

```ts
import { useQuery } from '@tanstack/react-query';
import { resolveMembers } from '@rytass/bpm-core-client';
import { listApprovalInstancesPage } from '@rytass/bpm-core-client/workflow';

export function useMyInbox(memberId: string) {
  return useQuery({
    queryKey: ['inbox', memberId],
    queryFn: async () => {
      const inbox = await listApprovalInstancesPage({
        page: 1,
        pageSize: 50,
        searchText: null,
        state: null,
        templateId: null,
        view: 'ALL',
      });
      const initiators = await resolveMembers(
        Array.from(new Set(inbox.instances.map((i) => i.initiatorMemberId))),
      );
      return { ...inbox, initiators };
    },
  });
}
```

### 6. Server Component / Server Action

Server 端有兩件事和瀏覽器不一樣，兩件都會讓直接照抄的程式在第一次呼叫就失敗：

1. **endpoint 必須是絕對 URL。** 預設解析靠 `window.location`，Node 端沒有
   `window`，會退回 same-origin 的相對路徑 `/graphql`，而 Node 的 `fetch`
   不接受相對 URL（`Failed to parse URL from /graphql`）。請設
   `NEXT_PUBLIC_API_URL`，或用 `configureBPMClient({ baseUrl })`。
2. **cookie 不會自動帶。** `credentials: 'include'` 只有瀏覽器認得；server 端要自己
   從 `cookies()` 取出再放進 header。

`requestGraphQl` 的第三個參數只有 `signal`，**沒有** per-call header。逐請求的身分
要靠 `configureBPMClient({ fetch })` 換掉 fetch 實作——在 fetch 裡才呼叫 `cookies()`，
它會在各自的 request scope 解析，所以同一個 process 併發服務多個使用者仍然正確：

```ts
// lib/bpm-server.ts — server-only，在 module scope 設定一次
import 'server-only';
import { cookies } from 'next/headers';
import { configureBPMClient } from '@rytass/bpm-core-client';

configureBPMClient({
  // Node 端沒有 window，一定要給絕對 URL
  baseUrl: process.env.BPM_API_URL!,
  fetch: async (input, init) => {
    const cookie = (await cookies()).toString();

    return fetch(input, {
      ...init,
      headers: { ...(init?.headers as Record<string, string>), cookie },
    });
  },
});
```

```ts
// app/inbox/page.tsx (Server Component)
import '../lib/bpm-server';
import { listApprovalInstances } from '@rytass/bpm-core-client/workflow';
import type { ReactElement } from 'react';

export default async function InboxPage(): Promise<ReactElement> {
  // 不分頁版本不收參數，直接回 ApprovalInstanceRecord[]
  const instances = await listApprovalInstances();

  return <pre>{JSON.stringify(instances, null, 2)}</pre>;
}
```

> `cookies()` 只能在 request scope 內呼叫，build 期預渲染會丟錯；會在 server 讀 BPM
> 資料的頁面請用 `await connection()`（或其他動態訊號）標成動態。
>
> `configureBPMClient()` 的 `headers` 選項是 process 全域的，適合服務帳號 token
> 這類整個 process 共用的值；**不要**拿它塞單一使用者的 session cookie。
> 客戶端 component 不受影響，`requestGraphQl` 用 `credentials: 'include'`，
> 瀏覽器會自動帶 cookie。

---

## B+. 完整 fixture（可直接 copy-paste 編譯）

下面三段是「最小可編譯」的 valid 範例，型別欄位對應當前版本的 `@rytass/bpm-core-shared`（版本變動見其 CHANGELOG）：

```ts
import type {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';

// 注意：fieldKey（不是 name）、required 是必填、schemaVersion 必填
const sampleField: FormFieldDefinition = {
  type: 'text',
  fieldKey: 'subject',
  label: '主旨',
  required: true,
  placeholder: '請輸入',
};

const formSchema: FormDefinitionSchema = {
  fields: [sampleField],
  schemaVersion: 1,
};

const formUiSchema: FormUiSchema = {
  layout: [{ fieldKey: 'subject', width: 'FULL' }],
  schemaVersion: 1,
};
```

```ts
import type {
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';

// 注意：node.type 是 'startEvent' / 'endEvent' / 'userTask'，不是 'start' / 'end'
// 每個 node 必填 position 與 data.label；每個 edge 必填 data；WorkflowDefinition 必填 meta
const startNode: WorkflowNode = {
  id: 'start',
  type: 'startEvent',
  position: { x: 0, y: 0 },
  data: { label: '開始' },
};

const endNode: WorkflowNode = {
  id: 'end',
  type: 'endEvent',
  position: { x: 600, y: 0 },
  data: { label: '結束', endState: 'APPROVED' },
};

const edge: WorkflowEdge = {
  id: 'e1',
  source: 'start',
  target: 'end',
  data: {},
};

const workflow: WorkflowDefinition = {
  nodes: [startNode, endNode],
  edges: [edge],
  meta: { schemaVersion: 1 },
};
```

```ts
import type { MemberMetadata } from '@rytass/bpm-core-shared';
import type { BPMAuthContext } from '@rytass/bpm-core-nestjs-module';

const member: MemberMetadata = {
  memberId: 'member-001',
  email: 'tester@example.com',
  name: 'Tester',
  customFields: { tenantId: 't-1' },
};

const authContext: BPMAuthContext = {
  memberId: member.memberId,
  metadata: { tenantId: 't-1' },
  // BPM_ADMIN role grants admin guards; see docs/10 for full table.
  roles: ['BPM_ADMIN'],
  permissions: [],
};
```

---

## C. 最低部署檢核表

啟用前確認：

- [ ] DB 有 `uuid-ossp`、`ltree` 與 `pg_trgm` 擴充（或 DBA 已預建）
- [ ] 跑過 BPM migrations（不要靠 TypeORM `synchronize`）
- [ ] API 跑多個副本時，`BPMRootModule.forRoot` 設了共用的 `attachmentSignedUrlSecret`（未設定時每個 process 開機自動產生隨機密鑰並在 stderr 警告；單一副本可不設，但重啟會讓最近幾分鐘發出的附件連結失效）
- [ ] 設了 `signatureKeyProvider`（**不要** 用預設 local key）
- [ ] 設了 `attachmentPublicBaseUrl` 對外的真實 origin
- [ ] 宿主沒呼叫 `setGlobalPrefix`
- [ ] `BPMAuthContext` 在 GraphQL context 內可被 `authContextFactory` 取到
- [ ] member resolver 不再回傳預設假資料
- [ ] 若要寄 email / webhook，設了 SMTP / webhook secret
- [ ] 知會節點 webhook：端點 `buildRequest()` 從祕密管理讀 URL／token／`signingSecret`，接收端以原始 body 驗簽並以 `deliveryId` 冪等
- [ ] notification & SLA scheduler 只在單一 dedicated worker process 開（API replica 預設關閉）

更詳細的 contract 細節見 [`docs/10-bpm-embedding-auth.md`](./10-bpm-embedding-auth.md)。
