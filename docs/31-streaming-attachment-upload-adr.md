# 31 — ADR：附件串流上傳

- **狀態**：Accepted（2026-12-18）
- **基準版本**：四套件 0.29.0（`e2aa2f34`）
- **需求來源**：有 host 要讓使用者上傳 40MB 的 PDF。現在附件是把檔案 base64 後塞進 GraphQL mutation（`uploadAttachment`、`supplementInstanceAttachment`），host 要放大整條 `/graphql` 的 JSON 上限才收得下。實測一支 40MB 上傳讓 API 行程的 RSS 多出約 480MiB（base64 字串＋JSON 解析＋`Buffer.from`），同時三支約 720MiB；而且放大的是整條 `/graphql`，其他 mutation 也一起變成能吃那麼大。
- **交付方式**：一個 PR，發版 `0.30.0`（minor：無 migration、無 breaking change）

---

## 0. 總覽

| #   | 主題            | 一句話                                                                       | 對外新增                                                                         |
| --- | --------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | 串流上傳端點    | 檔案原始位元組直接送到 REST 端點，邊收邊寫進 storage，不整包進記憶體         | `POST <attachmentRoutePrefix>/upload`、`POST <attachmentRoutePrefix>/supplement` |
| 2   | 上傳上限設定    | host 可以設定串流上傳的大小上限，預設 10MiB                                  | `BPMRootAttachmentOptions.attachmentUploadMaxBytes`                              |
| 3   | client 改走串流 | host 設定上傳網址後，`uploadAttachment`／`supplementInstanceAttachment` 改走串流 | `BPMClientConfig.attachmentUploadBaseUrl`、`attachmentUploadMaxBytes`、`BPMAttachmentUploadError`、`readAttachmentUploadMaxBytes()`、`formatAttachmentSizeLimit()`、`formatAttachmentTooLargeMessage()` |
| 4   | REST 的登入資訊 | `@BPMAuthenticated()`／`@BPMCurrentMemberId()` 在 REST handler 上走正規的 HTTP 路徑；`resolverMetadataFactory` 也涵蓋 REST handler | 無新 API，行為修正                                                               |

GraphQL 的兩支 base64 mutation 保留不動（相容舊 host 與 Node 端腳本），上限照舊由 DTO 的 `@Max(10MiB)` 與 host 的 JSON body 上限決定。

---

## 1. 串流上傳端點

### 1.1 決定：送原始位元組，不用 multipart

請求 body 就是檔案本身（`Content-Type: application/octet-stream`），其餘欄位放在一個 header 裡。不用 `multipart/form-data` 的理由：

1. **先判後存做得到**：現行 `uploadAttachment` 先檢查「這個人能不能把檔案放進這個案件」（`assertUploadBindingAllowed`），補件先檢查資格，都通過才寫 storage。header 一定比 body 先到，所以檢查一律在讀第一個 body 位元組之前做完。multipart 要規定「欄位 part 必須排在檔案 part 前面」才做得到。
2. **不用新依賴**：multipart 要 `busboy`（或 `multer`），`@rytass/bpm-core-nestjs-module` 兩個都沒有，而 `express` 還是 optional peer。加依賴會動 `package.json` 與 `pnpm-lock.yaml`。
3. **中文檔名**：multipart 的 `filename` 參數預設以 latin1 解碼，中文會亂碼。
4. **上限是自己算的**：busboy 超過 `fileSize` 時是截斷後設 `truncated` 旗標，漏判就會把截斷的檔當成功存下。原始位元組由我們自己數。

### 1.2 請求格式

```
POST /attachments/upload           （prefix 依 attachmentRoutePrefix）
POST /attachments/supplement
Content-Type: application/octet-stream
X-BPM-Attachment: <base64url(UTF-8 JSON 中繼資料)>
Content-Length: <檔案位元組數>      （有就先比，沒有也收）
<檔案原始位元組>
```

中繼資料 JSON：

| 欄位             | `/upload` | `/supplement` | 規格                                                                                   |
| ---------------- | --------- | ------------- | -------------------------------------------------------------------------------------- |
| `filename`       | 必填      | 必填          | 字串，1–255 個 UTF-16 code unit，不得含控制字元（U+0000–U+001F、U+007F）              |
| `mimeType`       | 必填      | 必填          | 字串，最長 255，符合 `^[A-Za-z0-9!#$&^_.+-]+/[A-Za-z0-9!#$&^_.+-]+$`（不帶參數）       |
| `sizeBytes`      | 必填      | 必填          | JSON number，安全整數，≥ 1。實收位元組數必須相等                                       |
| `formFieldPath`  | 選填      | —             | 字串或 null，最長 255，不得含控制字元                                                  |
| `instanceId`     | 選填      | 必填          | UUID 字串（`/upload` 可為 null）                                                        |
| `taskId`         | 選填      | —             | UUID 字串或 null                                                                        |
| `checksumSha256` | 選填      | 選填          | `^[0-9a-f]{64}$` 或 null；有給就必須跟伺服器算出來的相等                               |
| `note`           | —         | 選填          | 字串或 null，最長 `SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH`（2000）UTF-16 code unit，除 `\t\n\r` 外不得含控制字元 |

驗證規則（純函式，不靠 `ValidationPipe`：host 不一定掛全域 pipe，GraphQL 那兩支 DTO 的 `@Max` 在沒掛 pipe 的 host 上就不生效）：

1. header 只能出現一次（Node 把重複的自訂 header 以 `, ` 接起來，所以含 `,` 或空白就拒）；長度 ≤ 12KiB；字元只能是 `[A-Za-z0-9_-]` 且長度除以 4 的餘數不是 1（那不可能是 base64url 的結尾）。先驗這幾項才解碼——`Buffer.from(x, 'base64url')` 會默默跳過不合法字元。
2. UTF-8 以嚴格模式解碼（`new TextDecoder('utf-8', { fatal: true })`），JSON 根節點必須是 object。
3. **只接受上表列的欄位**，多一個（包括 `uploaderMemberId`、`__proto__`）就 400；欄位型別不對 400。讀值只從解析結果逐欄取，不 `Object.assign`／展開。
4. 全部失敗回 400，message 說明哪一欄。

設計說明：

- 中繼資料放 header 不放網址參數：檔名與備註不會出現在 access log 的網址裡。
- base64url 包一層 JSON：HTTP header 只能放 ASCII；base64url 比 percent-encoding 短（中文一字 4 位元組 vs 9 位元組）。2000 字中文備註約 8KB，加上 cookie（host 常帶兩個 JWT）仍在 Node 預設 16KiB 的整包 header 上限內，但沒有餘裕；host 的 cookie 很大時可能 431。
- 跟 GraphQL 那條的行為差異：檔名多了長度與控制字元限制（原本只有 `@IsString()`）；`uploaderMemberId` 原本是忽略，這裡是 400。

### 1.3 跨站請求偽造與 Content-Type

- `application/octet-stream` 與自訂 header `X-BPM-Attachment` 都不在 CORS「簡單請求」允許範圍內，瀏覽器會先送 preflight；host 的 CORS 白名單以外的網站因此送不出這個請求。
- 伺服器端：`Content-Type` 的媒體類型（忽略 `;` 之後的參數、不分大小寫）不是 `application/octet-stream` 一律 415；沒有 `X-BPM-Attachment` 一律 400；不接受網址參數或其他來源的中繼資料。所以不存在不需要 preflight 的變體。
- host 的 body parser 是 middleware，在 handler 之前就跑完，所以本端點的 415 擋不了「宣稱 JSON 的請求被 host 的 JSON parser 讀進記憶體」；要擋得在 host 的代理層（例如在轉發前先回 415）。

### 1.4 處理順序

**讀 body 之前**，依序：

1. **登入**：controller 方法掛 `@BPMAuthenticated()`。Nest 的 guard 在 handler 之前跑，沒登入在 handler 執行前就被拒（BPM 的 guard 或 host 的全域 guard）。
2. **Content-Type 與中繼資料**：§1.3、§1.2，失敗 415／400。
3. **body 沒被 host 先讀走**：偵測到 `req.readableEnded` 或 `req.body` 是 Buffer／非空字串／非空物件 → 500，message 說明「這條路徑不可掛 body parser」。（排在 Content-Type 之後：宣稱 JSON 又被 host parser 讀走的請求回 415，不是 500。）
4. **大小預判**（依序）：`sizeBytes` > 上限 → 413；有 `Content-Length` 且 ≠ `sizeBytes` → 400。
5. **權限**（只讀 DB，不開交易；**這是本端點唯一的案件權限檢查點**，host 的 guard 只管有沒有登入）：
   - `/upload`：`assertUploadBindingAllowed`。兩個 id 都沒給 → 放行（未綁定上傳，同 GraphQL）；`taskId` 查無 → 403；`instanceId` 與 task 所屬案件不符 → 403；上傳者不是案件（或 task 所屬案件）已關聯的人 → 403；`instanceId` 查無 → 403。
   - `/supplement`：案件不存在 404、`supplementEligibility.evaluate` 為 `FORBIDDEN` 403、`STATE_NOT_SUPPLEMENTABLE` 409（同 GraphQL 那支）。

**這一階段的保證是「不寫 storage、檔案內容不進記憶體」，不是「不讀 body」**：回應時**不設** `Connection: close`，剩下的 body 讀掉丟棄，client 才拿得到狀態碼。實測（Node 26.15、本機 HTTP/1.1、40MiB body）：伺服器提早回應並關線時，Node `fetch` 送整包 Buffer 5/5、送串流 2/3 拿到 `EPIPE` 而不是狀態碼；不關線、完全不碰 `req`（Node 回應後預設丟棄剩餘 body）整包 5/5、串流 3/3 拿到狀態碼。代價是頻寬，不是記憶體或 storage。
- **丟棄上限（進度區 12-18 要求）**：`AttachmentModule` 實作 `NestModule.configure`，對這兩條路徑（`POST <prefix>/upload`、`/supplement`，prefix 照 `attachmentRoutePrefix`）掛一支 middleware。middleware 在 guard 之前跑，所以涵蓋所有拒絕（host 或 BPM 的 guard 401、handler 的 400／403／404／409／413／415／500）：
  - 在 `res` 的 `finish` 時，若 `req` 還沒讀完，開始丟棄並計數；丟棄量超過 `uploadMaxBytes + 1MiB`，或回應送出後超過 60 秒仍未讀完，就 `req.socket.destroy()`。
  - 上限取「上傳上限＋緩衝」：正常大小的檔被拒時，client 讀得到狀態碼；送永不結束串流的人最多只能佔住一條連線 60 秒、白送上限大小的流量。
  - 被切線的 client 看到的是連線中斷（§3.2 `NETWORK_ERROR`），只發生在超過上限或極慢的請求。
  - 兩個數字是常數（`ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES`、`ATTACHMENT_UPLOAD_DISCARD_TIMEOUT_MS`），不開放設定。
- handler 自己拒絕時不另外處理剩餘 body，交給上面的 middleware。

**讀 body**：

6. `req` 經過一個計數＋sha256 的 Transform（`highWaterMark` 預設）再交給 `storage.write(stream, { filename: buildStorageKey(id, filename), contentType: mimeType })`。**這段期間不持有 DB 連線或交易。**
7. 累計位元組一超過 `sizeBytes`（實收比宣告多），**停止轉送**：`req.unpipe()`，計數流正常 `end()`，等 `storage.write` 結束後 `storage.remove(key)`，回 400；剩餘 body 由丟棄上限 middleware 處理（只有謊報 `sizeBytes` 的請求會走到）。步驟 4 已保證 `sizeBytes` ≤ 上限，所以讀 body 時一定先超過 `sizeBytes`；計數流另外以上限做防禦性檢查（正常走不到，走到回 413）。
   - 用「正常結束再刪」而不是 `destroy` 計數流：`@rytass/storages-adapter-local` 0.3.0 用 `stream.pipe(fs.createWriteStream())`，來源被 destroy 時寫入流不會結束、`write()` 不 resolve；0.3.1 起改成 `pipeline`＋暫存檔（CHANGELOG：reject stream writes on write or source errors）。本套件依賴範圍是 `^0.3.0`，兩版都可能裝到。正常結束對兩版與 GCS adapter 都成立；代價是 storage 會短暫留下一個截斷的檔，馬上刪掉。
8. client 中途斷線（`req` 的 `aborted`／`error`，或 `close` 時未讀完）：同 7，計數流正常結束、等寫完、刪檔，不回應。
9. `storage.write` 自己 reject（網路、權限、路徑錯誤）：停止讀取、盡力 `remove(key)`、回 500；剩餘 body 由丟棄上限 middleware 處理。
10. 讀完後實收位元組 < `sizeBytes` → 刪檔、400；有 `checksumSha256` 且不符 → 刪檔、400。

**讀完之後**：

11. `/upload`：寫 attachments 列（同 GraphQL 那支：`source = FORM`、`note = null`、`uploaderMemberId` 一律登入者）。失敗 → 刪檔、往上拋。
12. `/supplement`：同 GraphQL 那支的交易（列＋`ATTACHMENT_SUPPLEMENTED` 事件），失敗刪檔。
13. 回 201，body 是 attachment 的 JSON，欄位與 GraphQL `AttachmentEntity` 相同（`sizeBytes` 為字串、`createdAt` 為 ISO 字串、`source` 為 `FORM`／`SUPPLEMENT`）。

刪檔失敗：吞掉（不能蓋掉原本的錯誤，同現行 `supplementInstanceAttachment`），但以 `Logger.warn` 記下 storage key，host 才找得到要手動清的檔。本套件沒有孤兒檔清理排程。

服務層：新增兩個 public 方法 `uploadAttachmentFromStream(metadata, stream, uploaderMemberId)`、`supplementInstanceAttachmentFromStream(metadata, stream, memberId)`，內部重用現有的判斷（`assertUploadBindingAllowed` 維持 private，空 member id 照舊拒）、列的組成與補件交易；GraphQL 兩支的行為不變。

### 1.5 錯誤回應

伺服器拋 Nest 的 `HttpException`，回應 body 形狀由 host 的 exception filter 決定。所以 client **用狀態碼決定錯誤碼**；顯示文字可以取回應 JSON 的 `message`（是字串才用），取不到用通用訊息。413 的 message 帶上限位元組數。

### 1.6 記憶體

增量只剩：計數 Transform 與 storage 寫入流的緩衝（stream highWaterMark 級）、storage SDK 的上傳緩衝（GCS resumable 上傳的 chunk 緩衝由 `@google-cloud/storage` 決定，本 ADR 未驗）。實作 PR 附量測：同一個 harness 先打 GraphQL base64 那支（要看到隨檔案變大的增量，證明量尺有效），再打串流端點的 2MB／40MB／60MB。判準（2026-12-18 量測後修訂）：增量**有上限、不隨檔案大小成長、比 GraphQL base64 小 7 倍以上**。量測用 local adapter；GCS 路徑由 host 端量。

原本的判準是「2MB 與 60MB 的增量差在雜訊內」，量到的結果照字面不成立，所以改寫：
- 串流端點 2MB／40MB／60MB 的增量（RSS 峰值減 baseline，3 次中位數）是 0.0／27.8／36.4 MiB。
- 放大到 128／256／512MB 時是 79／76／101 MiB：有上限，不是線性。
- 傳輸途中每 20ms 強制 GC 一次時，增量 < 10MiB，而且與檔案大小無關。
- 量到的是本機 loopback 傳輸太快、GC 來不及回收的暫存 buffer，不是整個檔案被保留在記憶體。
- 同一套量測工具量 GraphQL base64 那支：40MB 221.7 MiB、60MB 329.9 MiB、40MB 3 支同時 620.8 MiB；串流端點 40MB 3 支同時 85.0 MiB。兩者相比，串流端點的增量小約 8 倍（40MB）、9 倍（60MB）、7.3 倍（3 支同時）。本機 loopback 傳輸太快，GC 來不及回收暫存 buffer，串流端點的增量因此被放大；這是推論，沒有實測。
- 量測腳本與原始數字貼在實作 PR 上。

---

## 2. 上傳上限設定

- `BPMRootAttachmentOptions` 新增 `attachmentUploadMaxBytes?: number`，解析後放在 `BPMResolvedAttachmentOptions.uploadMaxBytes`。`forRoot` 與 `forRootAsync`（runtime options）兩條路都經 `resolveBPMAttachmentOptions`。
- 預設 `10 * 1024 * 1024`。非正安全整數一律回預設。
- 只管串流端點。GraphQL 兩支 base64 mutation 不受影響。
- **端點升版即開**：升到這一版，所有 host 都多了這兩個 POST 端點（預設上限 10MiB，需登入，案件權限同 GraphQL）；client 端是選擇性啟用。host 若有自己的反向代理或全域 guard，要確認它對這兩條路徑的處理（見 §4.1）。

---

## 3. client 改走串流

### 3.1 設定

`BPMClientConfig` 新增：

```ts
/**
 * 附件串流上傳的基底網址（不含 `/upload`、`/supplement`）。
 * 設了以後 uploadAttachment／supplementInstanceAttachment 改走
 * `${attachmentUploadBaseUrl}/upload`、`/supplement`；沒設維持 GraphQL base64。
 */
readonly attachmentUploadBaseUrl?: string;
/** 串流上傳前先擋的大小上限（位元組），應與伺服器的 attachmentUploadMaxBytes 一致。只在設了 attachmentUploadBaseUrl 時生效。 */
readonly attachmentUploadMaxBytes?: number;
```

- **不預設開啟**：串流端點不在 `/graphql` 底下，host 前面的反向代理不一定會轉發它，也不一定能串流轉發（例如會先把 body 讀成字串的代理）。由 host 確認自己的路徑通了再設。
- 網址尾端的 `/` 會去掉，空白字串視同沒設；`attachmentUploadMaxBytes` 不是正安全整數視同沒設（與伺服器端一致）。
- 新增 `readAttachmentUploadMaxBytes(): number | null`（`@rytass/bpm-core-client/workflow` 匯出，`@rytass/bpm-core-client` 根也有，因為它跟 `readAttachmentUploadBaseUrl()` 一起定義在 `client-config.ts`），給畫面做選檔當下的提示：

| `attachmentUploadBaseUrl` | `attachmentUploadMaxBytes` | 回傳                     | 上傳走哪條 | 送出前預檢       |
| ------------------------- | -------------------------- | ------------------------ | ---------- | ---------------- |
| 沒設                      | 不論                       | `10 * 1024 * 1024`       | GraphQL    | 沒有（同現行）   |
| 有設                      | 有設                       | 該值                     | 串流       | 有，超過不送出   |
| 有設                      | 沒設                       | `null`（交給伺服器判斷） | 串流       | 沒有             |

### 3.2 `uploadAttachment`／`supplementInstanceAttachment`

函式簽章不變。

- 沒設 `attachmentUploadBaseUrl`：完全照現行（GraphQL base64），請求內容逐字不變。
- 有設：
  1. 有上限且 `file.size` 超過 → 不送出，拋 `BPMAttachmentUploadError`（`code: 'ATTACHMENT_TOO_LARGE'`、`maxBytes`）。
  2. `resolveBPMFetch()(url, { method: 'POST', body: file, credentials: 'include', headers: { ...readBPMConfiguredHeaders(), 'Content-Type': 'application/octet-stream', 'X-BPM-Attachment': <base64url JSON> } })`。
     - `mimeType` 取 `file.type`，不符合 §1.2 的格式就用 `application/octet-stream`（現行是 `file.type || 'application/octet-stream'`）。
     - **不算 sha256**：現行 GraphQL 那條在瀏覽器把整個檔讀進記憶體算 sha256；伺服器自己算並存下，大小也比對。
  3. 回應對應：

| 結果                          | `code`                 | message                                                        |
| ----------------------------- | ---------------------- | -------------------------------------------------------------- |
| 2xx                           | —                      | 解 JSON 回 `AttachmentRecord`                                  |
| 413                           | `ATTACHMENT_TOO_LARGE` | 有上限：「檔案超過 {N} MB 上限」；沒上限：「檔案超過系統上限」 |
| 401                           | `UNAUTHENTICATED`      | 「登入已逾時，請重新登入」                                     |
| 403                           | `FORBIDDEN`            | 回應的 `message`，否則「沒有權限上傳到這張單」                 |
| 404                           | `NOT_FOUND`            | 回應的 `message`，否則「找不到這張單」                         |
| 409                           | `CONFLICT`             | 回應的 `message`，否則「這張單目前不能補附件」                 |
| 400、415、其他非 2xx          | `UPLOAD_FAILED`        | 回應的 `message`，否則「上傳失敗」                             |
| `fetch` 丟錯（連線中斷等）    | `NETWORK_ERROR`        | 「連線中斷，檔案未上傳」                                       |

  - `{N}` = 位元組 ÷ 1048576；整除寫整數，否則四捨五入到一位小數。
  - `BPMAttachmentUploadError` 繼承 `Error`，帶 `code`、`status`（沒送出（送出前預檢）或 fetch 丟錯時為 null）、`maxBytes`（可為 null）；`code` 也讀得到既有的 `readRequestErrorCode`。`code` 的型別是 `BPMAttachmentUploadErrorCode`。
  - 「{N} MB」的格式化抽成兩個 helper，從 `@rytass/bpm-core-client/workflow` 匯出，畫面直接用：`formatAttachmentSizeLimit(maxBytes)`（`10 MB`、`1.5 MB`）與 `formatAttachmentTooLargeMessage(maxBytes | null)`（上表 413 那列的 message）。

### 3.3 react

- `SupplementAttachmentModal.tsx` 現在寫死 `SUPPLEMENT_MAX_BYTES = 10MiB`，選檔當下就把超過的檔標成錯誤，host 設了更大的上限也送不出去。改成讀 `readAttachmentUploadMaxBytes()`：`null` 不檢查；有值時訊息用同一個格式（「檔案超過 {N} MB 上限」）。選檔按鈕的文字跟著改：有值「選擇檔案（上限 {N} MB）」，`null` 時「選擇檔案」。
- 附件欄（`file-upload-field.tsx`）不改：它把 `error.message` 顯示成「{檔名}：上傳失敗：{message}，未附加。請重試或刪除。」，上限訊息由 client 的 error message 帶出。
- `FormRendererView.tsx` 不改。

---

## 4. REST 的登入資訊

### 4.1 `@BPMAuthenticated()`／`@BPMCurrentMemberId()`

現行 `attachBPMAuthContext`／`extractBPMAuthContext` 先走 `GqlExecutionContext.create(context).getContext()`。在 HTTP context 下這會回傳 `res`（`@nestjs/graphql` 的參數正規化把三個參數當成 federation reference resolver，在 index 1 插入 `undefined`，`getContext()` 取 index 2），登入資訊掛在它身上、讀也從它讀，所以剛好能動，但靠的是 `@nestjs/graphql` 的內部行為（peer 範圍 `>=12.0.0`）。改成：`context.getType() === 'http'` 時直接用 `switchToHttp().getRequest()` 寫與讀，其餘照舊。GraphQL 路徑不變。

- `@BPMAuthenticated()` **只掛在兩個 POST 方法上，不掛在 class 上**：掛 class 會讓只靠簽章網址、不用登入的 `downloadAttachment` 也要求登入。

### 4.2 `resolverMetadataFactory`

`listHandlerMethodNames` 現在只收有 `RESOLVER_TYPE_METADATA` 的方法（GraphQL）。照文件用 `resolverMetadataFactory` 接 host 全域 guard 的 host，新的 REST 方法會拿不到 host 的權限 metadata，被 host 的 guard 預設拒絕。改成也收帶 Nest 路由 metadata（`METHOD_METADATA`）的方法（用 `!== undefined` 判斷：`RequestMethod.GET` 是 0）；`access` 照該方法登記的層級（沒有 BPM 裝飾器的 `downloadAttachment` 沒有登記，照舊不處理）。REST 方法命名為 `uploadAttachmentFile`／`supplementAttachmentFile`，不跟 GraphQL 欄位 `uploadAttachment`／`supplementInstanceAttachment` 撞名。`BPMResolverHandlerDescriptor.methodName` 的說明改為「GraphQL 欄位名或 REST handler 名」。

---

## 5. 不在本次範圍與已接受的風險

- 下載端 `readSignedAttachment` 也是整包讀進 Buffer，大檔下載同樣吃記憶體。另案。
- GraphQL base64 mutation 不移除、不標 deprecated。
- 不做斷點續傳、不做多檔一次上傳。
- 檔案內容類型（magic bytes）不檢查：同 GraphQL 那條；下載預設 `attachment`，inline 只准 PDF。
- **沿用 GraphQL 那條的既有行為（上限放大後影響變大，刻意不在本次改）**：
  - `/upload` 不看案件狀態：讀得到已結案案件的人可以放 `FORM` 附件進去，不經補件政策。
  - 兩個 id 都不帶的未綁定上傳沒有配額、沒有回收機制。
  - `/supplement` 先回 404 再判資格，可用來試探案件 id。
- **超過「上限＋1MiB」的被拒請求，client 看到連線中斷而不是狀態碼**：丟棄上限的必然結果。要讓使用者看到「檔案超過 N MB 上限」，client 必須在送出前預檢大小（§3.1 兩項都設時會預檢）；只設網址不設上限的 host，超大檔只會得到 `NETWORK_ERROR`。另外 client 要用 keep-alive 連線（瀏覽器與 `fetch` 預設如此），送 `Connection: close` 的 client 在提早回應時也可能只看到斷線。
- 丟棄上限 middleware 在 `res` 的 `finish` 用 `prependListener` 搶在 Node 內建處理之前 `resume()`；排在後面時 Node 會先 `_dump()`，之後 `req` 不再發 `data`，計數永遠是 0、上限失效。這依賴 Node http 內部順序，已有測試鎖住（升 Node 時這支測試是警報）。
- **權限檢查到寫入之間的時間差**：權限在讀 body 前檢查，寫 DB 在讀完後；慢速上傳期間權限被撤，不會再檢查一次。
- **host 代理層的丟棄**：丟棄上限只管到本套件的行程。host 前面若有代理在轉發前就自己拒絕（例如 Shuttle 的 Next route handler 先擋沒登入），那一層的丟棄由 host 負責。
- **只在 HTTP/1.1 驗過「拿得到狀態碼」**：瀏覽器經 HTTP/2 代理時，被擋的大檔可能只看到連線中斷（`NETWORK_ERROR`），影響錯誤訊息，不影響安全。
- **慢速上傳**：`requestTimeout`（Node 預設 300 秒）內傳不完會被切斷；上行很慢的使用者傳 60MB 可能超時。登入者也可以開多條慢速上傳佔住 storage 連線。由 host 的代理與逾時設定處理。

---

## 6. 實作分段與驗收

測試一律不連真 DB（repository stub）。

| 段 | 內容 | 驗收 |
| -- | ---- | ---- |
| A | `attachment-options` 加 `uploadMaxBytes`；中繼資料解析純函式；`AttachmentService` 兩個 `FromStream` 方法 | 單元測試：§1.2 每欄的邊界與型別、未知欄位與 `uploaderMemberId` 400、header 重複／過長／非法字元／非嚴格 UTF-8／根節點不是 object；超量（超過上限 413、只超過 `sizeBytes` 400）時正常結束並刪檔；實收少於 `sizeBytes` 刪檔；checksum 不符刪檔；`storage.write` reject 時刪檔並 500；DB 寫入失敗刪檔；刪檔失敗不蓋錯誤且 warn；**反向控制**：用模擬 0.3.0 `.pipe()` 行為的假 storage 證明「正常結束」不 hang，而改成 destroy 會 hang（測試以逾時判定） |
| B | controller 兩個 `POST` 方法；§4.1 extractor 的 HTTP 路徑；§4.2 metadata | 真 Nest app＋`listen(0)`＋Node `fetch`，真 local storage（暫存目錄）：沒登入 → 401、handler 沒被呼叫、storage 沒有檔；`/upload` 四種 id 組合（只帶別人的 `taskId`、`instanceId` 查無、`instanceId` 與 task 不符、**登入了但不是這個案件的人**）→ 403 且 storage 沒有檔；補件三種結果 404／403／409 且 storage 沒有檔；**40MiB body 打 401、403、413（`Content-Length` 超量）都拿到狀態碼而不是網路錯誤**；**丟棄上限**：沒登入送永不結束的串流 → 連線在丟棄量超過上限＋1MiB 時被切斷（測試以小上限設定、斷言切線時的丟棄量），只送 header 不送 body 也在 60 秒後切斷（測試注入較短逾時）；謊報 `sizeBytes`（宣告小、chunked 實送多）→ 400 且刪檔；`Content-Length` ≠ `sizeBytes` → 400；`application/json` 與 `text/plain` 各打一次 → 415；`application/octet-stream; charset=binary` 照收；缺 header → 400；body 已被 parser 讀走 → 500；送一半中斷 → storage 沒有檔；中文檔名原樣存回；回應 201 與 JSON 形狀；`uploaderMemberId` 等於登入者；`resolverMetadataFactory` 有套到兩個 REST 方法、沒套到 `downloadAttachment`；帶有效簽章、不登入的下載仍然 200 |
| C | client 設定、`readAttachmentUploadMaxBytes`、分流、`BPMAttachmentUploadError`；react 補件視窗 | 單元測試：沒設網址走 GraphQL 且請求內容與現行逐字相同；設了走 REST（網址、header、body、`credentials`、`resolveBPMFetch` 覆寫有效、非法 `file.type` 改送 octet-stream）；§3.1 表三種組合；§3.2 表每一列；補件視窗用設定上限（有值、`null`、沒設網址三種） |
| D | 記憶體量測與丟棄上限實測（沒登入送永不結束串流，記錄切線前伺服器收到的位元組數與秒數；腳本與結果貼 PR，不進 repo）；`docs/README.md` 索引加 31、`docs/10-bpm-embedding-auth.md` 端點清單、`docs/api-reference.md` root options 與 client config；本 ADR 改 Accepted | 見 §1.6 |
