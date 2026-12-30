# 10 — BPM 嵌入式模組與 Auth 設計

## 目標

BPMCore 的後端核心應可被其他 NestJS 系統直接引入。宿主系統在根
`AppModule` 引入 `BPMRootModule` 後，取得 BPM 表單、模板、流程引擎、
代理、通知、簽章與附件能力。

BPMCore 不擁有登入流程，也不發行 token。登入、JWT/session、refresh、
member-base 初始化、TypeORM、GraphQL 與 Vault 等基礎設施由宿主系統負責。

## 模組邊界

`BPMRootModule` 是可嵌入入口，負責組合 BPM domain modules。`forRoot` /
`forRootAsync` 回傳的 `DynamicModule` 內含 **16 個 child imports**（即 `createBPMFeatureModules` 的清單）：

```text
BPMRootModule
├── BPMRootOptionsModule             ← 提供 BPM_ROOT_OPTIONS（useFactory 只求值一次）
├── NotificationOptionsModule        ← 提供 BPM_NOTIFICATION_OPTIONS token 給其他模組注入
├── WorkflowWebhookOptionsModule     ← 提供 workflow webhook 選項
├── CalendarModule                   ← 工作日行事曆（BPM_BUSINESS_CALENDAR）
├── BPMAuthModule                    ← @Global，提供 BPMAuthenticatedGuard / BPMAdminGuard / BPMDesignerGuard
├── IdentityModule
├── OrganizationModule
├── AttachmentModule                 ← @Global，掛 AttachmentController
├── FormModule
├── FormDataSourceModule             ← 宿主註冊的表單選項 DataSource registry
├── TemplateModule
├── DelegationModule
├── NotificationModule
├── SignatureModule                  ← @Global，註冊 SignatureService
├── WorkflowEngineModule
└── WorkflowWebhookModule            ← 知會節點 webhook 端點 registry 與投遞
```

`NotificationOptionsModule` 是把 `BPMRootModuleOptions.notification*` 欄位
normalize 成 `BPM_NOTIFICATION_OPTIONS` provider 的中介模組；`NotificationModule`
和 `WorkflowEngineModule` 都會注入它。部分橫切模組為 global（例如
`BPMAuthModule` / `AttachmentModule` / `SignatureModule`，另有 `CalendarModule`、`FormDataSourceModule`
等），會把它們匯出的 guard 與 service 暴露到整個 host 而不需要 re-import。

`apps/api` 作為本 repo 的宿主範例，仍自行設定 Vault、TypeORM、
GraphQL 與登入/session，再引入 `BPMRootModule`。正式發佈時，外部系統只需
安裝 `@rytass/bpm-core-nestjs-module` 並在自己的 NestJS root module 內引入。

## Package Boundary

預計發佈的 npm package name：

```text
@rytass/bpm-core-nestjs-module
```

目前 monorepo 仍保留 `@bpm/core` TypeScript path alias 作為內部相容別名，
但宿主文件、範例與 `apps/api` host app 都應以
`@rytass/bpm-core-nestjs-module` 為準。

主要 public surface：

- `@rytass/bpm-core-nestjs-module`
- `@rytass/bpm-core-nestjs-module/attachment`
- `@rytass/bpm-core-nestjs-module/bpm-auth`
- `@rytass/bpm-core-nestjs-module/calendar`
- `@rytass/bpm-core-nestjs-module/condition`
- `@rytass/bpm-core-nestjs-module/database`
- `@rytass/bpm-core-nestjs-module/delegation`
- `@rytass/bpm-core-nestjs-module/form`
- `@rytass/bpm-core-nestjs-module/form-data-source`
- `@rytass/bpm-core-nestjs-module/identity`
- `@rytass/bpm-core-nestjs-module/migrations`
- `@rytass/bpm-core-nestjs-module/notification`
- `@rytass/bpm-core-nestjs-module/organization`
- `@rytass/bpm-core-nestjs-module/signature`
- `@rytass/bpm-core-nestjs-module/template`
- `@rytass/bpm-core-nestjs-module/workflow-engine`
- `@rytass/bpm-core-nestjs-module/workflow-webhook`

## Auth Contract

BPM 內部只依賴 `BPMAuthContext`：

```ts
export interface BPMAuthContext {
  readonly impersonatorMemberId?: string | null;
  readonly memberId: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly permissions: readonly string[];
  readonly roles: readonly string[];
}
```

`impersonatorMemberId` 選填：宿主讓管理員「切換成某位成員」操作時，由宿主的
`authContextFactory` 填入實際按下按鈕的人（管理員本人）；一般登入不填或填 `null`。
BPM 在權限、待辦歸屬、簽章上一律仍以 `memberId` 身分行事，這個值只會在簽核決議
（`decideTask`：同意、駁回、退回、轉簽、群簽轉簽）寫進 `TASK_DECIDED` 活動紀錄的
`payload.impersonatorMemberId`，案件詳情頁歷程顯示為「操作者：<成員>（<實際操作者> 代理操作）」。
不接受前端輸入；宿主自己在伺服器端呼叫 `WorkflowEngineService.decideTask` 時，改由
`DecideTaskOptions.impersonatorMemberId` 帶入。空白或等於決議人本人時不寫入。
送出、重送、撤回、抽單、取消等其他動作不記錄這個值，歷程仍只顯示成員本人。
`@BPMCurrentAuthContext()` 拿到的 auth context 會保留這個值（宿主有填才有這個 key）。
宿主若會讀 `TASK_DECIDED` payload（例如 GraphQL `activityLogs` 或自己轉送活動紀錄），
代理時會多看到這個 key。

宿主系統若使用 `@rytass/member-base-nestjs-module`，應以 adapter 將已驗證的
member-base user/session 轉成 `BPMAuthContext`。BPM resolver 與 service 不應直接
依賴 member-base 實作細節。

BPMCore 已提供 structural adapter helper，不直接硬依賴
`@rytass/member-base-nestjs-module` 的內部型別：

```ts
import { createBPMAuthContextFromMemberBaseMember, createBPMMemberBaseResolverProvider, BPM_MEMBER_RESOLVER } from '@rytass/bpm-core-nestjs-module';

const bpmAuthContext = createBPMAuthContextFromMemberBaseMember(memberBaseUser, {
  readCustomFields: (member) => ({ tenantId: member.tenantId }),
  readPermissions: (member) => member.permissions,
  readRoles: (member) => member.roles,
});
```

## Role / Permission Contract

`BPMAuthContext.roles` 與 `permissions` 是字串陣列，BPM 內部 guard 用「字串比對」決定使用者是不是 BPM admin 或 designer。宿主需要在自己的 adapter 中送入下列其中一個字串才能通過對應的 guard，否則 BPM resolver / mutation 會直接 `ForbiddenException`。

| 角色等級 | 通過條件（roles 或 permissions 任一即可）                                                                                       | 對應 Nest guard / decorator                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Admin    | `roles` 含 `BPM_ADMIN` ；或 `permissions` 含 `bpm:*` / `bpm:admin` / `bpm.admin` / `bpm:admin:*`                                | `BPMAdminGuard`、`@BPMAdminOnly()`、`isBPMAdmin(authContext)`                            |
| Designer | 同時含括 Admin；或 `roles` 含 `BPM_DESIGNER`；或 `permissions` 含 `bpm:design` / `bpm.design` / `bpm.form.design` / `bpm.template.design` / `bpm:form:design` / `bpm:template:design` | `BPMDesignerGuard`、`@BPMDesignerOnly()`、`isBPMDesigner(authContext)` |
| 一般已登入 | `BPMAuthContext.memberId` 非空                                                                                                | `BPMAuthenticatedGuard`、`@BPMAuthenticated()`                                          |

字串清單與行為來源：`libs/bpm-core/src/lib/bpm-auth/bpm-auth.authorization.ts`（admin/designer 集合）、`libs/bpm-core/src/lib/bpm-auth/bpm-auth.guard.ts`（一般已登入）。

宿主取得當前 `BPMAuthContext` / `memberId` 時，建議使用 `@rytass/bpm-core-nestjs-module` 提供的 param decorators，而不是再呼叫 `authContextFactory`：

```ts
import {
  BPMAuthenticated,
  BPMCurrentAuthContext,
  BPMCurrentMemberId,
  type BPMAuthContext,
} from '@rytass/bpm-core-nestjs-module';

@Resolver()
class HostResolver {
  @Query(() => HostSummary)
  @BPMAuthenticated()
  hostSummary(
    @BPMCurrentAuthContext() auth: BPMAuthContext,
    @BPMCurrentMemberId() memberId: string,
  ): HostSummary {
    return buildHostSummary(auth, memberId);
  }
}
```

`@BPMAdminOnly()` / `@BPMDesignerOnly()` 自動串接 `BPMAuthenticatedGuard`，宿主自己的 admin / template designer resolver 可以直接掛上，不必再額外加 `@BPMAuthenticated()`。

只有 `BPM_DESIGNER`（不是 `BPM_ADMIN`）的使用者也能開簽核範本設計器與建立模板（compose）頁：這些頁面只載入三個組織「讀取」查詢（`orgUnits`、`positions`、`memberships`），它們放在 `@BPMDesignerOnly()` 的 `OrganizationDirectoryQueries`。其他組織讀取（主管規則 `managerResolutions`、`organizationSummary`、各 `*Count`、`orgUnit`、`resolvedManager` 等）仍在只限 admin 的 `OrganizationQueries`。所有會修改組織、成員、主管規則的操作、改派（`reassignTask`、`reassignMemberTasks`）以及 webhook 端點管理仍然只限 admin。

## Member Resolver Contract

BPM 延續外部 resolver pattern，只儲存 `member_id`，不擁有 user table：

```ts
export interface BPMMemberResolver {
  resolve(memberId: string): Promise<MemberMetadata>;
  resolveMany(memberIds: readonly string[]): Promise<ReadonlyMap<string, MemberMetadata>>;
  search?(searchText: string): Promise<readonly MemberMetadata[]>;
}
```

宿主系統應提供 member resolver——`BPMRootModule` 的 `memberResolver` 執行期值，或
`BPM_MEMBER_RESOLVER` provider。兩者都沒有時 BPM 不會開不起來，而是退回
`DefaultBPMMemberResolver`：每個 member 解析成自身 id（顯示名稱是原始 id、email 為空），
並在 `development` / `test` 以外發出警告。那是讓新宿主先跑起來的佔位實作，不是識別系統。

BPMCore 不再提供 mock fallback；
本 repo 的測試帳號資料由 wrapper app `apps/api` 建立於資料庫
`api_test_members`，用來模擬外部系統的 member-base adapter。完整 staging/demo
情境 seed 也屬於 `apps/api/tools/reset-demo-data.ts`，不屬於
`@rytass/bpm-core-nestjs-module` 的模組責任。

## 宿主整合範例

```ts
@Module({
  imports: [
    MemberBaseModule.forRootAsync(...),
    TypeOrmModule.forRootAsync(...),
    GraphQLModule.forRoot(...),
    BPMRootModule.forRoot({
      authContextFactory: (context) => readBPMAuthContextFromHost(context),
      memberResolverProvider: {
        provide: BPM_MEMBER_RESOLVER,
        useExisting: HostMemberResolverAdapter,
      },
      formDataSourceRegistryProvider: {
        provide: BPM_FORM_DATA_SOURCE_REGISTRY,
        useClass: HostFormDataSourceRegistry,
      },
      workflowServiceTaskDispatcherProvider: {
        provide: BPM_WORKFLOW_SERVICE_TASK_DISPATCHER,
        useClass: HostWorkflowServiceTaskDispatcher,
      },
      attachmentStorageProvider: {
        provide: ATTACHMENT_STORAGE,
        useFactory: () => createHostStorageAdapter(),
      },
      expressionMissingFormFieldsAsNull: false, // 預設值，見 docs/11 §2e 與 docs/05 §5.1.2
      signerRecallEnabled: false, // 預設值，見 docs/11 §2f
      initiatorRecallEnabled: false, // 預設值，見 docs/07 §5.7；打開前先處理 INSTANCE_RECALLED 事件
      managerChainDelegateGradeCheckEnabled: true, // 預設值，見 docs/07 §4.1.1；false 時主管鏈的代理不看職等
      keepPrincipalWhenDelegateIsInitiator: false, // 預設值，見 docs/07 §4.4；true 時代理人是申請人或代送人就退回本人簽
      notificationEmailEnabled: 'auto',
      notificationEmailSmtpHost: 'smtp.example.com',
      notificationEmailSmtpPort: 587,
      notificationEmailSmtpSecure: false,
      notificationEmailSmtpUsername: 'bpm@example.com',
      notificationEmailSmtpPassword: smtpPassword,
      notificationEmailFrom: 'BPM <bpm@example.com>',
      notificationWebhookEnabled: 'auto',
      notificationWebhookEndpointUrl: 'https://example.com/bpm/webhook',
      notificationWebhookSigningSecret: webhookSigningSecret,
      notificationDeliverySchedulerEnabled: false,
      notificationSlaSchedulerEnabled: false,
      notificationSlaTimeoutRemindEnabled: true,
      notificationSlaTimeoutAutoApproveEnabled: false,
      notificationSlaTimeoutEscalateEnabled: true,
      notificationSlaTimeoutTerminateInstanceEnabled: false,
    }),
  ],
})
export class AppModule {}
```

`HostWorkflowServiceTaskDispatcher` 是 wrapper app 的外部整合點。BPMCore 只定義
`BPMWorkflowServiceTaskDispatcher` contract；預設實作會直接以 `fetch` 對
`WEBHOOK` service task URL 發出 JSON `POST`。正式宿主若需要 request signing、
retry queue、tenant router、稽核紀錄或內部 integration bus，應透過
`workflowServiceTaskDispatcherProvider` 替換，而不是把外部整合細節放進
`@rytass/bpm-core-nestjs-module`。

`HostFormDataSourceRegistry` 同樣由宿主提供，並只從
`@rytass/bpm-core-nestjs-module` 的 public exports 取得 registry token 與 contract。
Schema 只保存已註冊來源的 key/version/bindings；URL、Header、Token、SQL 與查詢模板
不得進入 form schema。`apps/api` 的 `ApiFormDataSourceRegistry` 是 deterministic demo
fixture，資料表 `api_form_data_source_options` 的 ownership 留在 wrapper app。

### 組織資料寫入掛勾（`organizationWriteHook`，選用）

組織資料（組織單位、職位、任職、主管規則）的 13 支寫入各自在一個交易裡進行。宿主可以綁一個掛勾，
在同一個交易裡做自己的事，例如記下是誰改的：

```ts
const organizationWriteHook: BPMOrganizationWriteHook = {
  beforeWrite: async ({ authContext, manager, operation }): Promise<void> => {
    await manager.query(
      'INSERT INTO host_organization_changes (operation, member_id, impersonator_member_id) VALUES ($1, $2, $3)',
      [
        operation,
        authContext?.memberId ?? null,
        authContext?.impersonatorMemberId ?? null,
      ],
    );
  },
};

BPMRootModule.forRoot({ organizationWriteHook });
```

- 每次操作呼叫一次（整棵樹存檔也算一次；沒有任何搬移的草稿不寫入，也不呼叫），時間點是交易一開始、任何寫入之前。
  `operation` 是 `OrganizationService` 的方法名。
- 交易開始前就擋下的呼叫（代碼重複、找不到資料等）不會到掛勾。多數檢查會在交易內、掛勾之後依最新資料再做一次；
  這時才被擋下的話，掛勾經 `manager` 寫的東西一起回滾。
- 掛勾丟錯：交易回滾，錯誤原樣往外丟。沒有逾時，掛勾執行期間交易一直開著，請保持快速。
- 掛勾裡只能用傳進來的 `manager`。用自己的 repository 或 DataSource 會另佔一條連線，寫的東西不會跟著回滾。
- 掛勾不要自己吞掉 SQL 錯誤：PostgreSQL 的交易在 SQL 出錯後就作廢，後面的寫入會丟另一個錯。
- 範例裡的 `impersonatorMemberId` 是切換成別人身分操作時，真正在操作的人（這時 `memberId` 是被切換成的那個人）。
- BPM 的 GraphQL mutation 會把登入者放進 `authContext`。直接呼叫 `OrganizationService` 的宿主要自己給最後一個參數
  `{ authContext }`（`deleteOrgUnit` 併在 `DeleteOrgUnitOptions`），沒給就是 `null`。
- 宿主用自己的 repository 寫組織資料表，不會經過掛勾。
- 掛勾需要宿主的 provider 時，在 `forRootAsync` 的 `useFactory` 裡用 `inject` 進來的東西組出實例；沒有接線用的
  provider 選項。只單獨掛 `OrganizationModule` 的宿主，另外 import
  `BPMRootOptionsModule.forRoot({ organizationWriteHook })`。

## Domain Authorization

Authentication 只回答「誰登入」。BPM domain authorization 仍要在 BPM service
層執行，例如：

- task assignee 才能 approve / reject / transfer。
- instance initiator 才能 cancel / resubmit。
- template designer 才能 publish template。
- attachment preview/download 會檢查 uploader、initiator、直接/原始 assignee、
  candidate/original candidate，以及已決策者；範本的檢視授權（見下方〈案件可讀性〉）指到的人也能開。
  目前 signed URL query 以 authenticated `BPMAuthContext.memberId` 為準，不接受前端指定 reader。
- delegation admin 可管理所有代理；一般使用者只能管理自己的個人代理。
- `processApprovalInstance` 是 system/admin 操作；一般送出與簽核決策會在 service
  內部推進流程，不需要 client 額外呼叫。

### 案件可讀性

讀一個案件（`approvalInstance`，以及先開案件的 tasks、決策、tokens、活動紀錄、臨時指示、表單資料來源查詢、
`signatures`、`verifySignatureChain`）要符合其中一項，否則回 404：

- **關係人**：申請人、代送人、處理人（含原處理人）、候選人（含原候選人）、決策人。單筆讀取另外認收過該案件通知的人，
  以及持有可補件職位的人；案件列表（`approvalInstances`、筆數、儀表板）不認這兩種。
- **read-all**：role `BPM_ADMIN`，或 permission `bpm:*`、`bpm.workflow.read_all`、`bpm:workflow:read_all`、`workflow.read_all`。
  這是完整集合。`bpm:admin`、`bpm.admin`、`bpm:admin:*` 能通過管理員 guard（`@BPMAdminOnly()`），但**不是** read-all。
- **檢視授權**：管理員把讀者所在的部門或職位設進該範本的名單，讀者就能唯讀開啟那張範本的所有案件與附件。
  套件自己的 GraphQL 查詢會套用；宿主直接呼叫引擎時要在 read scope 開 `includeTemplateViewerGrants`。儀表板、收件匣與表單資料來源查詢不套用。

宿主可以用 `workflowReadPolicy`（執行期選項）或 `workflowReadPolicyProvider`（接線選項，綁 `BPM_WORKFLOW_READ_POLICY`）
指定一批範本，在這些範本的案件上 read-all 不放行、檢視授權也不生效，讀者改走關係人判斷。policy 除了 read-all 讀者，
被檢視授權指到的讀者、管理員撤銷與授權管理也會問，所以**不可以只因為讀者沒有 read-all 就回 `[]`**。
policy 每次 service 讀取問一次（一個 GraphQL 請求可能問好幾次），失敗、逾時（`workflowReadPolicyTimeoutMs`，預設 5000 ms）
或回傳格式錯誤是 fail closed：回 503 `BPM_WORKFLOW_READ_POLICY_FAILED` / `BPM_WORKFLOW_READ_POLICY_TIMEOUT`，
或（只靠檢視授權的讀者的列表）不套用授權。各情況見 `docs/11-consumer-quickstart.md` §2g。

policy **不涵蓋**管理員維護列表（`stuckApprovalInstances` 等，只露標題與 id，且仍會列出被排除範本的案件，按撤銷則回 404）、
`workflowWebhookDeliveries`（`lastErrorDetail` 可能回顯接收端回應），也擋不住管理員替自己取得關係人身分
（把待辦改派給自己，或用 `createDelegationRule` 替任何人建代理規則），或把自己所在的部門／職位設進某範本的檢視授權
（唯讀；被 policy 排除的範本設不了）。附件下載只認關係人與檢視授權，不受 read-all 影響。

## 案件事件與決策前檢查

BPM 可在案件狀態改變時寫入事件（outbox），也可在狀態寫入前交給宿主檢查。兩者都是選用功能：
宿主未註冊時不寫任何事件，引擎也不會為事件多查一次模板。

### 案件事件

- 宿主以 `instanceEventObserverProvider`（接線）或 `instanceEventObserver`（執行期）註冊
  `BPMInstanceEventObserver`。兩者都沒給時，不寫 `approval_instance_events`。
- 事件與案件狀態變更在同一交易內寫入；observer 於 commit 後呼叫，**至少一次**。宿主請以 `event.id` 去重。
- 事件不含 `formData`。
- 事件型別：
  - `INSTANCE_SUBMITTED`、`INSTANCE_RESUBMITTED`：送出與退回後重送，payload 含 `actorMemberId`。
  - `NODE_ACTIVATED`：建立待辦，payload 含 `nodeId`、`taskIds`。簽核者取回（`signerRecallEnabled`，見 docs/11 §2f）也只發這一個事件，
    `nodeId` 是回到取回者那一關，所以它**可能指向比目前進度更早的節點**。取回不發 `INSTANCE_RETURNED`；
    下一關被取消的任務沒有對應事件，收到 `NODE_ACTIVATED` 時請重讀該案件的 tasks。移到同級關卡（docs/07 §5.8）也一樣：只發目的關的 `NODE_ACTIVATED`，原關被取消的任務沒有事件。
  - `INSTANCE_APPROVED`、`INSTANCE_REJECTED`、`INSTANCE_RETURNED`、`INSTANCE_CANCELLED`、`INSTANCE_EXPIRED`：案件終局或退回。
  - `INSTANCE_RECALLED`：申請人收回（`initiatorRecallEnabled`，見 docs/07 §5.7），案件變成 `RETURNED`。
    **不發 `INSTANCE_RETURNED`**：靠退回事件把自家單據改回可編輯的宿主，收到這個事件也要同樣處理。
    payload 只有 `actorMemberId`（申請人），沒有 `nodeId`；被取消的任務 id 在活動紀錄 `INSTANCE_RECALLED` 的
    `payload.cancelledTaskIds`，需要時請重讀該案件的 tasks。
  - `TASK_AUTO_DECISION_FAILED`：SLA 自動核准被決策前檢查擋下（見下節）。
- `actorMemberId` 是實際做決策的成員。REJECTED 與 RETURNED 若由候選人決策，值為該候選人，
  不一定是待辦的 assignee。
- `INSTANCE_APPROVED` 每個案件只寫一次，即使多條完成路徑都會經過完成判斷。

### 決策前檢查（instance guard）

宿主可註冊 `BPMInstanceGuard`（執行期選項 `instanceGuard`，或接線選項 `instanceGuardProvider`），
在引擎寫入前檢查即將提交的狀態：

- `SUBMIT`：送出，案件存入前，同一交易內。
- `RESUBMIT`：退回案件重送，案件存入前。
- `DECIDE`：簽核決策，決策存入前。SLA 自動核准時 `automatic` 為 `'SLA_AUTO_APPROVE'`。

回傳非空的 `BPMInstanceGuardIssue` 陣列即擋下，回 400，`formDataErrors` 形狀與表單驗證相同。
檢查逾時（`instanceGuardTimeoutMs`，預設 5000 ms）回 503 `BPM_INSTANCE_GUARD_TIMEOUT`，採 fail closed；
其他錯誤回 503 `BPM_INSTANCE_GUARD_FAILED`。完整契約見 `docs/api-reference.md`。

開啟 `signerRecallEnabled` 的宿主，可另外實作選用的 `checkSignerRecall(input)`，在簽核者取回自己的核准時否決，
例如該次核准已經鎖住憑證或占用額度。回傳非空陣列即拒絕，回 409 `SIGNER_RECALL_REFUSED_BY_HOST`，案件狀態不變；
`message` 會原樣顯示在「取回重辦」視窗，請寫成簽核者看得懂的句子。逾時與其他錯誤的處理同上。
它是獨立的方法，不是 `check` 的新 `kind`：沒有實作的既有 guard 不會被問到，取回行為不變。

### SLA 自動核准被擋下

SLA 逾時的自動核准若被 guard 擋下，系統會：

1. 保持待辦開啟，案件狀態不變。
2. 另開一個交易寫入 `TASK_AUTO_DECISION_FAILED`（payload 含 `reason`、`taskId`）。
3. 記一筆 warning，繼續掃描其他待辦。
4. 非 guard 造成的錯誤照常拋出。

SLA 逾時動作只在逾期通知第一次建立時執行一次，之後的掃描不會重試自動核准，也不會再寫事件。
待辦會一直開啟到有人決策；host 收到這個事件後，應自行通知負責人或決定後續處理。

## Attachment Storage Contract

附件儲存透過 `ATTACHMENT_STORAGE` provider 抽象化，型別相容
`@rytass/storages` 的 `Storage<Readonly<Record<string, unknown>>>`。

未設定時，`AttachmentModule` 會使用 `@rytass/storages-adapter-local`，路徑為
`.storage/attachments`。宿主系統可以在 `BPMRootModule` 直接替換：

```ts
import { ATTACHMENT_STORAGE, BPMRootModule } from '@rytass/bpm-core-nestjs-module';

BPMRootModule.forRoot({
  attachmentStorageProvider: {
    provide: ATTACHMENT_STORAGE,
    useFactory: () => createMinioOrS3StorageAdapter(),
  },
  authContextFactory,
  memberResolverProvider,
});
```

如果 storage adapter 需要 secret，可讓 `attachmentStorageProvider` 自己使用
`useFactory` / `inject`。BPMCore 只依賴 storage contract，不依賴特定雲端儲存。

`attachmentRoutePrefix` 同時控制兩件事：

1. BPM 在 `attachment.service.ts` 內建的 signed URL 路徑（`${publicBaseUrl}${routePrefix}/:id/download`）。
2. `AttachmentController` 在 Nest 內實際掛載的 controller path。`AttachmentModule.forRoot/forRootAsync` 會在執行時呼叫 `Reflect.defineMetadata(PATH_METADATA, ...)` 把 controller 的 `@Controller()` 路徑改成 `attachmentRoutePrefix`。

預設值是 `/attachments`，與 controller 的相對宣告 `@Controller('attachments')` 對齊；BPMCore 不再假設宿主使用 `setGlobalPrefix('api')`。如果宿主仍要把 BPM endpoint 對外公開成 `/api/attachments`，把 `attachmentRoutePrefix: '/api/attachments'` 設進 `BPMRootModule.forRoot` 即可，**不需要、也不應該再使用 NestJS 的 `setGlobalPrefix`**。

由於 Nest 是在 application bootstrap 同步讀 controller path metadata，`attachmentRoutePrefix` 必須在 wiring time 決定：

- `BPMRootModule.forRoot` 直接讀 `options.attachmentRoutePrefix`。
- `BPMRootModule.forRootAsync` 把 `attachmentRoutePrefix` 提升到 top-level 選項，**不是**從 `useFactory` 回傳值取得（async secret 也不應該驅動 URL 路由決策）。
- 同一個 process 只能有單一 BPM `attachmentRoutePrefix`；多 tenant / 多 host 共用一個 process 並不支援以不同 prefix 各自掛載。

若宿主換成 S3、MinIO 或 GCS 等 adapter，應同步設定 `attachmentStorageProviderId`，讓 `attachments.storage_provider` 記錄真實 adapter 標識，而不是預設的 `local`。

### 串流上傳端點（REST）

附件除了 GraphQL 的 base64 mutation，還有兩條 REST 上傳端點（ADR 31），檔案原始位元組直接送進 storage，不整包進記憶體：

- `POST <attachmentRoutePrefix>/upload`（對應 `uploadAttachment`）與 `POST <attachmentRoutePrefix>/supplement`（對應 `supplementInstanceAttachment`），預設 `/attachments/upload`、`/attachments/supplement`。請求格式、狀態碼與丟棄上限見 [ADR 31](./31-streaming-attachment-upload-adr.md) §1 與 [API Reference](./api-reference.md)。
- 大小上限由 `attachmentUploadMaxBytes`（`BPMRootModule` 的 attachment 選項）決定，預設 10MiB。升版後兩個端點就開著，不需要設定；client 要設 `attachmentUploadBaseUrl` 才會改走這兩條。
- 兩個 handler 都掛 `@BPMAuthenticated()`（只掛在這兩個方法上，不掛 class：簽章網址的 `GET :id/download` 不需登入）。這個 guard 只管有沒有登入，案件權限由 service 在讀第一個 body 位元組之前判斷，規則與 GraphQL 那兩支一致。
- **host 的 body parser 不可吃掉這兩條路徑的 body**：請求的內容類型是 `application/octet-stream`，一般的 `json`、`urlencoded` parser 不會碰它；但 `raw()`、`text()` 或把 `type` 設成 `*/*` 的 parser 若涵蓋這兩條路徑，檔案在 handler 之前就被讀走，端點會回 500。要在這類 parser 上排除這兩個路徑（`<attachmentRoutePrefix>/upload`、`/supplement`，記得連 host 的全域 prefix 一起算）。前面若有反向代理，也要確認它轉發這兩條路徑且不先把 body 整包讀成字串。
- **跨網域的 host 要在 CORS 放行 `X-BPM-Attachment`**：請求帶自訂 header 與 `application/octet-stream`，瀏覽器一定先送 preflight。host 若在 CORS 設定裡明列 `allowedHeaders`，要把 `X-BPM-Attachment` 加進去（一併放行 `Content-Type`）；沒加的話 preflight 會被擋，client 只會看到 `NETWORK_ERROR`（連線中斷），看不到任何狀態碼。同源或沒限制 `allowedHeaders` 的 host 不受影響。
- http handler 的登入資訊放在 `request.bpmAuthContext`（GraphQL 仍放在 GraphQL context 上）。`@BPMCurrentAuthContext()`、`@BPMCurrentMemberId()` 兩邊都能用；host 自己的 REST controller 掛 `@BPMAuthenticated()` 也走同一條路。
- `resolverMetadataFactory` 現在也會收到這兩個 REST handler，`methodName` 分別是 `uploadAttachmentFile`、`supplementAttachmentFile`（`downloadAttachment` 沒有 BPM 裝飾器，不在其中）。host 若用它把全域 guard 的權限 metadata 蓋到 BPM handler 上，升版後要確認這兩個名字也有對應的權限設定，否則會被 host 的 guard 預設拒絕。

## Notification / Worker Contract

BPM 會建立 in-app notification records；email/webhook delivery 與 SLA scan 則應
由宿主明確決定在哪個 process 執行。`notificationDeliverySchedulerEnabled` 與
`notificationSlaSchedulerEnabled` 預設都是 `false`，避免多個 API replica 嵌入
`BPMRootModule` 後重複掃描。

若宿主要用既有寄信服務、queue、tenant router 或 event bus，應在
`BPMRootModule.forRoot({ imports: [...] })` 的 host import 裡提供
`BPM_NOTIFICATION_DISPATCHER`：

```ts
import { BPM_NOTIFICATION_DISPATCHER, type BPMNotificationDispatcher } from '@rytass/bpm-core-nestjs-module/notification';

@Injectable()
export class HostNotificationDispatcher implements BPMNotificationDispatcher {
  dispatch: BPMNotificationDispatcher['dispatch'] = async (notification, options) => {
    return queueNotification(notification, options);
  };
}
```

沒有提供 dispatcher 時，BPM 才會使用內建 SMTP 與 signed webhook delivery。
pending delivery 會用 DB claim 避免多 worker 重複處理；SLA 通知另有
idempotency index，但 production 仍建議使用單一 dedicated worker。

## Migration Contract

宿主應從 package 讀取 migration list，不要依賴 source glob：

```ts
import { BPM_CORE_MIGRATIONS } from '@rytass/bpm-core-nestjs-module/migrations';
```

`buildBPMDataSourceOptions()`、`buildDataSourceOptionsFromVaultEnv()` 與
`buildTypeOrmModuleOptions()` 都使用同一份 list，並保持 `migrationsRun: false`。
部署時應明確執行 migration。第一個 migration 會嘗試建立 `uuid-ossp` 與
`ltree` 與 `pg_trgm`（`pg_trgm` 的檢查未發佈，v0.16.2 之後；之前由 `0000000013000` 建立）；若資料庫使用者不能 `CREATE EXTENSION`，DBA 必須先在目標 DB 建好 extension。
多 schema 宿主應以各自的 TypeORM `schema` 跑同一份 migration list。

## API Host App

已在 monorepo 內建立 `apps/api` 作為 NestJS 宿主範例。它不是 BPM domain 的放置處，
而是模擬外部系統如何引入 `BPMRootModule` 的 host app。理由：

- 可模擬真實宿主系統如何引入 `BPMRootModule`，比 standalone API 更接近套件使用情境。
- 可放一個 fake member-base adapter，驗證 BPM 不依賴 standalone mock。
- 可做 integration tests：宿主 `AppModule` 引入 BPM 後 GraphQL schema、resolver 與 auth context 都可運作。
- 可避免未來把 BPMCore 寫死在特定部署 shell。

目前 `apps/api` 已經：

- 自己設定 GraphQL / TypeORM / Vault。
- 提供 `ApiMemberResolver`。
- 提供 DB-backed test login/session API，並以 HTTP-only cookie 模擬 host session。
- 從 host session 建立 `BPMAuthContext`；目前不再保留 header impersonation fallback。
- 透過 `@rytass/bpm-core-nestjs-module` 引入 `BPMRootModule` 與 host-facing contracts。

`apps/api` 已經完全不使用 Nest `setGlobalPrefix`；所有 controller 都以 root 相對路徑掛載，sample endpoint 因此會出現在 host 根目錄下：

- `GET /auth/test-members`：列出可登入的 DB-backed 測試帳號。此端點由 `apps/api` **無條件註冊**（沒有 `NODE_ENV` 判斷），
  staging 以 `NODE_ENV=production` 部署時也依賴它；它是示範 host 的設計，**正式 host 不可照抄**，需自行移除此端點或加上防護。
- `POST /auth/login`：以 `{ identifier, password }` 登入；`identifier` 可用 member id 或 email，
  seeded test password 固定為 `demo`。
- `GET /auth/me`：讀取目前 session member。
- `POST /auth/logout`：清除 API session cookie。
- `GET /health`：apps/api 內建 health probe。
- `GET /attachments/:id/download`：BPM core attachment endpoint（路徑可由 `attachmentRoutePrefix` 覆寫）。
- `POST /attachments/upload`、`POST /attachments/supplement`：附件串流上傳（同樣由 `attachmentRoutePrefix` 覆寫）；`apps/api` 只掛 `json` 與 `urlencoded` 兩個 body parser，它們不處理 `application/octet-stream`，所以檔案原樣留給 handler。host 自己的 parser 若會吃這個內容類型，要排除這兩條路徑，見上面〈串流上傳端點（REST）〉。
- `POST /graphql`：Apollo GraphQL endpoint。

宿主若要在自己的 deployment 用 `/api/` 之類 prefix，請改用 reverse proxy（nginx / Cloudflare / k8s ingress）做 path rewrite，**不**要回到 `setGlobalPrefix` — `BPMCore` 與 `apps/api` 的測試、e2e、`apps/client` URL resolver 都已假設 host root 直接服務 BPM 路徑。

`@rytass/bpm-core-nestjs-module` 現在是 monorepo 內的 package boundary，
host app 不再依賴舊的 standalone app project。public surface 以
`BPMRootModule`、`BPMAuthModule`、`BPMAuthContext`、`BPMMemberResolver`、
`BPM_MEMBER_RESOLVER`、`ATTACHMENT_STORAGE`、notification options 與 TypeORM
helper 為主。

後續 `apps/api` 應補：

- 用 e2e spec 驗證「未登入拒絕、登入可查 inbox、非 assignee 不可簽核」。
- production-like host 若需要完整帳密、RBAC、SSO lifecycle，可把 `apps/api`
  的 DB-backed 測試帳號 seed 換成真實 `@rytass/member-base-nestjs-module`
  host module；BPM core 已提供 adapter helper，仍只吃 host 提供的
  authenticated member 與 `BPMMemberResolver`。

這個 app 可以留在 repo 作為 embedding contract 的活文件，也能成為之後釋出
BPMCore package 前的防回歸測試。

## Frontend / Client Integration

`@rytass/bpm-core-client` 是與本後端模組配對的 framework-agnostic GraphQL / REST 客戶端 package，從 `apps/client` 抽離。Next.js、Vite、Remix、純 Node 服務都可直接使用，**不**依賴 React、Apollo、urql。

```
@rytass/bpm-core-nestjs-module  ← NestJS 後端 module（本文件）
@rytass/bpm-core-shared         ← 前後端共用型別
@rytass/bpm-core-client         ← 前端 GraphQL / REST 客戶端
```

`@rytass/bpm-core-client` public surface：

- 根 (`@rytass/bpm-core-client`): `requestGraphQl`、`readGraphQlEndpoint`、`readApiBaseUrl`、`loginApi` / `logoutApi` / `readApiCurrentMember` / `listApiTestMembers`、`resolveMembers` / `searchMembers`。
- `/organization`: org unit / position / membership / manager resolution 的查詢與 mutation。
- `/form`: form definition CRUD、版本管理、`form-rendering` schema parser。
- `/template`: approval template CRUD、category 管理、版本 publish / revert。
- `/workflow`: instance submit / decide / cancel、task / notification / attachment / signature 查詢。

預設 endpoint：

- localhost → `http://localhost:17603/graphql` + `http://localhost:17603/auth/*`。
- 其他 hostname → 同 origin `/graphql` 與 root-level `/auth/*`。
- 可以 `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_API_AUTH_URL` 覆寫。

完整使用範例與 React Query / SWR 範例見 `libs/bpm-core-client/README.md`。`apps/client` 已全面改用此 package，不再保留 `apps/client/src/app/_lib/*-api.ts` 內的 BPM 操作；hosts 部署自己的 Next.js client 時可以直接複製 `apps/client` 的 page 結構作為起手式。
