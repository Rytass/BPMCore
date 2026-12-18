# 31 — ADR：附件串流上傳

- **狀態**：Proposed（2026-12-18）
- **基準版本**：四套件 0.29.0（`e2aa2f34`）
- **需求來源**：有 host 要讓使用者上傳 40MB 的 PDF。現在附件是把檔案 base64 後塞進 GraphQL mutation（`uploadAttachment`、`supplementInstanceAttachment`），host 要放大整條 `/graphql` 的 JSON 上限才收得下。實測一支 40MB 上傳讓 API 行程的 RSS 多出約 480MiB（base64 字串＋JSON 解析＋`Buffer.from`），同時三支約 720MiB；而且放大的是整條 `/graphql`，其他 mutation 也一起變成能吃 60MB。
- **交付方式**：一個 PR，minor 版（無 migration、無 breaking change）

---

## 0. 總覽

| #   | 主題           | 一句話                                                                 | 對外新增                                                                  |
| --- | -------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | 串流上傳端點   | 檔案原始位元組直接送到 REST 端點，邊收邊寫進 storage，不整包進記憶體   | `POST <attachmentRoutePrefix>/upload`、`POST <attachmentRoutePrefix>/supplement` |
| 2   | 上傳上限設定   | host 可以設定附件大小上限，預設維持 10MiB                              | `BPMRootAttachmentOptions.attachmentUploadMaxBytes`                       |
| 3   | client 改走串流 | host 設定上傳網址後，`uploadAttachment`／`supplementInstanceAttachment` 改走串流端點 | `BPMClientConfig.attachmentUploadBaseUrl`、`attachmentUploadMaxBytes`     |

GraphQL 的兩支 base64 mutation 保留不動（相容舊 host 與 Node 端腳本）。

---

## 1. 串流上傳端點

### 1.1 決定：送原始位元組，不用 multipart

請求 body 就是檔案本身（`Content-Type: application/octet-stream`），其餘欄位放在一個 header 裡。不用 `multipart/form-data` 的理由：

1. **先判後存做得到**：現行 `uploadAttachment` 先檢查「這個人能不能把檔案放進這個案件」（`assertUploadBindingAllowed`），補件先檢查資格，都通過才寫 storage。header 一定比 body 先到，所以檢查一律在讀第一個 body 位元組之前做完。multipart 要規定「欄位 part 必須排在檔案 part 前面」才做得到，client 排錯時伺服器只能拒絕或先暫存。
2. **不用新依賴**：multipart 要 `busboy`（或 `multer`），`@rytass/bpm-core-nestjs-module` 目前兩個都沒有，而 `express` 還是 optional peer。
3. **中文檔名**：multipart 的 `filename` 參數預設以 latin1 解碼，中文檔名會亂碼，要另外設 `defParamCharset`。
4. **上限是自己算的**：busboy 超過 `fileSize` 時是截斷後設 `truncated` 旗標，漏判就會把截斷的檔當成功存下。原始位元組由我們自己數，超過就停。

### 1.2 請求格式

```
POST /attachments/upload           （prefix 依 attachmentRoutePrefix）
POST /attachments/supplement
Content-Type: application/octet-stream
X-BPM-Attachment: <base64url(JSON 中繼資料)>
Content-Length: <檔案位元組數>      （有就先比，沒有也收）
<檔案原始位元組>
```

中繼資料 JSON：

| 欄位            | `/upload`  | `/supplement` | 說明                                                             |
| --------------- | ---------- | ------------- | ---------------------------------------------------------------- |
| `filename`      | 必填       | 必填          | 原檔名（UTF-8），長度 1–255 個字                                 |
| `mimeType`      | 必填       | 必填          | 原檔 MIME。不採用 `Content-Type`，那個固定是 `application/octet-stream` |
| `sizeBytes`     | 必填       | 必填          | 正整數。實收位元組數必須相等                                     |
| `formFieldPath` | 選填       | —             | 同 `UploadAttachmentInput.formFieldPath`                         |
| `instanceId`    | 選填       | 必填          | UUID                                                             |
| `taskId`        | 選填       | —             | UUID                                                             |
| `checksumSha256`| 選填       | 選填          | 小寫 hex；有給就必須跟伺服器算出來的相等                        |
| `note`          | —          | 選填          | 最長 `SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH`（2000）            |

- 中繼資料放 header 不放網址參數：檔名與備註不會出現在 access log 的網址裡。
- header 用 base64url 包一層 JSON：HTTP header 只能放 ASCII，中文檔名與備註要編碼；base64url 比 percent-encoding 短（中文一字 4 位元組 vs 9 位元組）。2000 字中文備註約 8KB，在 Node 預設 16KB header 上限內；伺服器另以 12KiB 為中繼資料 header 的上限，超過回 400。
- 欄位驗證寫成純函式（不靠 `ValidationPipe`：host 不一定掛全域 pipe，GraphQL 那兩支 DTO 的 `@Max` 在沒掛 pipe 的 host 上就不生效）。`uploaderMemberId` 不接受，一律用登入者。

### 1.3 跨站請求偽造

`application/octet-stream` 與自訂 header `X-BPM-Attachment` 都不在 CORS「簡單請求」允許範圍內，瀏覽器會先送 preflight；host 的 CORS 白名單以外的網站因此送不出這個請求。伺服器端：**沒有 `X-BPM-Attachment` 一律 400**，且不看 `Content-Type` 以外的方式取中繼資料（不接受網址參數），所以不存在不需要 preflight 的變體。

### 1.4 處理順序（讀 body 之前 → 讀 body → 讀完之後）

讀第一個 body 位元組之前，依序：

1. **登入**：controller 方法掛 `@BPMAuthenticated()`。Nest 的 guard 在 handler 之前跑，handler 才開始讀 `req`，所以沒登入的請求在 body 被讀之前就回 401（或 host 的 guard 回的狀態）。
2. **body 沒被 host 先讀走**：host 若掛了吃 `*/*` 的 body parser，`req` 已經讀完。偵測到（`req.readableEnded` 或 `req.body` 是 Buffer）就回 500 並說明「這條路徑不可掛 body parser」，不嘗試處理。
3. **中繼資料**：解 header、驗欄位，失敗 400。
4. **大小預判**：`sizeBytes` 大於上限 → 413；有 `Content-Length` 且大於上限或不等於 `sizeBytes` → 413／400。
5. **權限**：
   - `/upload`：呼叫 `AttachmentService.assertUploadBindingAllowed`（現有私有方法，改成兩條路徑共用），不過就 403。有 `instanceId` 或 `taskId` 時，上傳者必須是這個案件已經關聯的人——**這是本端點唯一的案件權限檢查點**，host 的 guard 只管有沒有登入。
   - `/supplement`：案件不存在 404、`supplementEligibility.evaluate` 為 `FORBIDDEN` 403、`STATE_NOT_SUPPLEMENTABLE` 409（同 GraphQL 那支）。

以上任一失敗，回應時設 `Connection: close`，不讀 body。

讀 body：

6. `req` 經過一個計數＋sha256 的 Transform 再交給 `storage.write(stream, { filename: buildStorageKey(id, filename), contentType: mimeType })`。
7. 累計位元組一超過上限（或超過 `sizeBytes`），**停止轉送**：`req.unpipe()`、不再讀，計數流正常 `end()`，等 `storage.write` 結束後 `storage.remove(key)`，回 413，並在回應送出後關閉連線。
   - 用「正常結束再刪」而不是 `destroy`：`@rytass/storages-adapter-local` 用 `stream.pipe(fs.createWriteStream())`，來源被 destroy 時寫入流不會結束，`write()` 的 promise 永遠不 resolve、檔案描述元也不會關。正常結束對每個 adapter 都安全，代價是 storage 會短暫留下一個截斷的檔，馬上刪掉。
8. client 中途斷線（`req` 的 `aborted`／`error`／`close` 且未讀完）：同 7，計數流正常結束、等寫完、刪檔，不回應。
9. 讀完後實收位元組不等於 `sizeBytes` → 刪檔、400；有 `checksumSha256` 且不符 → 刪檔、400。

讀完之後：

10. `/upload`：寫 attachments 列（同 GraphQL 那支：`source = FORM`、`note = null`）。寫入失敗 → 刪檔、往上拋。
11. `/supplement`：同 GraphQL 那支的交易（列＋`ATTACHMENT_SUPPLEMENTED` 事件），失敗刪檔。
12. 回 201，body 是 attachment 的 JSON，欄位與 GraphQL `AttachmentEntity` 相同（`sizeBytes` 為字串，`createdAt` 為 ISO 字串）。

刪檔失敗一律吞掉（同現行 `supplementInstanceAttachment`）：不能蓋掉原本的錯誤。

### 1.5 錯誤回應

伺服器拋 Nest 的 `HttpException`（`PayloadTooLargeException` 等），回應 body 形狀由 host 的 exception filter 決定，所以 client **只依 HTTP 狀態碼判斷**，不解析 body。413 的 message 帶上限位元組數，給沒有 client 端預檢的呼叫者看。

### 1.6 記憶體

增量只剩：計數 Transform 與 storage 寫入流的緩衝（各為 stream 的 highWaterMark，預設 16KiB／64KiB 級）、GCS resumable 上傳的 chunk 緩衝（`@google-cloud/storage` 決定，跟檔案大小無關）。實作 PR 要附量測：同一個 harness 先打 GraphQL base64 那支（要看到隨檔案變大的增量，證明量尺有效），再打串流端點的 2MB／40MB／60MB，增量不隨檔案大小成長。量測用 local adapter；GCS 路徑由 host 端另量，PR 內標明未驗。

---

## 2. 上傳上限設定

- `BPMRootAttachmentOptions` 新增 `attachmentUploadMaxBytes?: number`，解析後放在 `BPMResolvedAttachmentOptions.uploadMaxBytes`。
- 預設 `10 * 1024 * 1024`，跟現行 DTO 的 `@Max` 一樣，升版不會讓任何 host 的上限自動變大。非正整數一律回預設。
- 只管串流端點。GraphQL 兩支 base64 mutation 的上限仍由 host 的 JSON body 上限決定（DTO 的 `@Max(10MiB)` 不變）。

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
/** 上傳前先擋的大小上限（位元組），應與伺服器的 attachmentUploadMaxBytes 一致。 */
readonly attachmentUploadMaxBytes?: number;
```

- **不預設開啟**：串流端點不在 `/graphql` 底下，host 前面的反向代理不一定會轉發它，也不一定能串流轉發（例如會先把 body 讀成字串的代理）。由 host 確認自己的路徑通了再設。
- 網址可以與 GraphQL 不同源；`credentials: 'include'`、`readBPMConfiguredHeaders()` 照 GraphQL 那條一樣帶。

### 3.2 `uploadAttachment`／`supplementInstanceAttachment`

函式簽章不變，所以 `bpm-core-react` 的附件欄（`FileUploadFieldControl` → `onUploadAttachment` → `InstanceNewView`／`InstanceDetailView` 的 handler）與補件視窗（`SupplementAttachmentModal`）不用改程式就改走串流。

- 設了 `attachmentUploadMaxBytes` 而 `file.size` 超過 → 不送出，拋 `BPMAttachmentUploadError`（`code: 'ATTACHMENT_TOO_LARGE'`、`maxBytes`），message 寫出上限（例：「檔案超過 60 MB 上限」，MB 以 1024×1024 計、取到整數或一位小數）。GraphQL 那條也套用同一個預檢。
- 串流這條：`fetch(url, { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream', 'X-BPM-Attachment': base64url(JSON) }, credentials: 'include' })`。
  - **不算 sha256**：現行 GraphQL 那條在瀏覽器把整個檔讀進記憶體算 sha256，60MB 的檔會讓分頁多吃一倍記憶體；伺服器自己算並存下，大小也比對，完整性靠 TCP 與 `sizeBytes`。
- 回應 2xx → 解 JSON 成 `AttachmentRecord`。非 2xx → 依狀態碼拋 `BPMAttachmentUploadError`：413 → `ATTACHMENT_TOO_LARGE`（message 同上，有設上限時帶數字）；401 → `UNAUTHENTICATED`；403／404／409 → `FORBIDDEN`／`NOT_FOUND`／`CONFLICT`（message 盡量取回應 JSON 的 `message`，取不到用通用中文訊息）；其他 → `UPLOAD_FAILED`。`fetch` 本身失敗（瀏覽器在伺服器 413 後切線時常見）且檔案大於已知上限 → 當 `ATTACHMENT_TOO_LARGE`。
- `BPMAttachmentUploadError` 從 `@rytass/bpm-core-client/workflow` 匯出，`code` 可供 host 自行判斷。

### 3.3 react

`file-upload-field.tsx` 已經把 `error.message` 顯示成「上傳失敗：…」，補件視窗顯示 `readErrorMessage`。本 ADR 不改 react 元件；上限訊息由 client 的 error message 帶出。

---

## 4. 不在本次範圍

- 下載端 `readSignedAttachment` 也是整包讀進 Buffer（`storage.read(..., { format: 'buffer' })`），大檔下載同樣吃記憶體。另案。
- GraphQL base64 mutation 不移除、不標 deprecated（Node 端腳本與沒有設定串流網址的 host 仍在用）。
- 不做斷點續傳、不做多檔一次上傳。
- 檔案內容類型（magic bytes）檢查：現行 GraphQL 那條也沒做，維持一致；host 需要時自行在前端或代理層擋。

---

## 5. 實作分段

| 段 | 內容 | 驗收 |
| -- | ---- | ---- |
| A | `attachment-options` 加 `uploadMaxBytes`；中繼資料解析與驗證純函式；`AttachmentService` 抽出共用的先判後存（`assertUploadBindingAllowed` 改 package 內可呼叫）與串流寫入 `storeUploadedStream` | 單元測試：中繼資料各欄位邊界、上限、超量時正常結束並刪檔、實收不符刪檔、checksum 不符刪檔、DB 失敗刪檔、local adapter 不會 hang |
| B | controller 兩個 `POST` 方法 | 真 Nest app＋`listen(0)`＋`fetch`（不連 DB：repository stub、真 local storage）：沒登入 401 且 body 未被讀；**登入了但不是這個案件的人** 403 且 storage 沒有檔；`Content-Length` 超過上限 413 且 storage 沒有檔；沒帶 `Content-Length` 的 chunked 超量 413 且刪檔；缺 `X-BPM-Attachment` 400；中文檔名原樣存回；補件資格三種結果 |
| C | client 設定、`uploadAttachment`／`supplementInstanceAttachment` 分流、`BPMAttachmentUploadError` | 單元測試：沒設網址走 GraphQL（請求內容不變）、設了走 REST（header 與 body 正確）、預檢擋下不送出、各狀態碼對應 code |
| D | 記憶體量測腳本與結果（PR 附件，不進 repo）；本 ADR 狀態改 Accepted | 見 §1.6 |
