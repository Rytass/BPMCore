# 29 — ADR：簽核人上傳附件與結案後補件

- **狀態**：Accepted（2026-12-07），已實作（隨 0.27.1 發版；0.27.0 未發到 npm）
- **基準版本**：四套件 0.26.1（`4311070d`）
- **交付規劃**：[30 — 簽核人附件與補件開發 Phase](./30-stage-and-supplement-attachments-phases.md)
- **需求來源**：有 host 的固定資產異動單全部放在 BPM Core 表單裡。這張單需要財務經辦在自己的關卡附上系統截圖與合約，結案後也要能補附件。目前附件只能由申請人透過 `file_upload` 欄位上傳。
- **交付方式**：一個 PR，發版 `0.27.0`（含 migration，無 breaking change）

---

## 0. 總覽

| #   | 主題           | 一句話                                                         | 對外新增                                                       |
| --- | -------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | 簽核人上傳附件 | 補填欄位可以是 `file_upload`，簽核時一併綁定附件               | 移除 lint `approverFilledFieldFileUpload`                      |
| 2   | 結案後補件     | 核准或退件後，指定的人可以補附件，跟原附件分開顯示             | `supplementAttachments` 設定、`supplementInstanceAttachment`   |

---

## 1. 簽核人上傳附件（放寬 ADR 20 §3.4）

### 1.1 決定

- 補填欄位可以是 `file_upload`。哪些關卡可以上傳，沿用「欄位與關卡總覽」矩陣：設計者把附件欄位設為某一關補填即可，不另做節點開關。
- ADR 20 §3.4 其他的補填限制照舊（不能用於 `PARALLEL_ALL`／`QUORUM`、同一路徑只能有一個補填節點等）。
- lint `approverFilledFieldFileUpload` 不再發出。型別 union 保留這個成員，標為 deprecated，避免 host 的 exhaustive switch 編譯失敗。

### 1.2 `decideTask` 的附件處理

在決策交易內、寫入 `formData` 之前完成：

1. **驗證**：補填的 `file_upload` 欄位跟送件一樣檢查 `maxFiles`；也就是 `validateFilledFormFields` 要帶入 `readFileUploadErrors`。
2. **綁定**：補填值裡的附件 id 如果還沒綁定案件，上傳者必須是這次的決策者（`decidedByMemberId`），否則以 `ATTACHMENT_NOT_BINDABLE` 拒絕。已綁定同一案件的附件可以直接引用。綁定時寫入 `instanceId`、`formFieldPath`，以及 `taskId`（這筆決策的 task），之後才查得到是哪一關上傳的。
3. **釋放**：這次補填有帶到的 `file_upload` 欄位中，被移除的附件放回 `instanceId = null`。範圍只限這個節點可以補填的欄位，不會動到申請人欄位的附件。

`AttachmentService.bindFormDataAttachmentsToInstance`／`releaseUnreferencedFormAttachments` 改為接受選填的 `fieldKeys`（限定範圍）、`uploaderMemberIds`（可綁定的上傳者）與 `taskId`。送件和重送的呼叫方式不變。

### 1.3 前端

- 欄位與關卡總覽矩陣不再把 `file_upload` 欄位的補填格標為錯誤。
- 簽核面板裡，補填欄位的 FormRenderer 沿用既有的 `onUploadAttachment`。上傳時不帶案件，跟送件一樣，由 `decideTask` 綁定；同意前移除的檔案因此不會出現在案件裡。

---

## 2. 結案後補件

### 2.1 設定

`WorkflowDefinition` 新增選填的頂層設定：

```ts
interface WorkflowSupplementAttachmentsPolicy {
  /** 申請人與代填送件人 */
  readonly allowInitiator: boolean;
  /** 在此案件做過決策的簽核人 */
  readonly allowApprovers: boolean;
  /** 補件當下仍有效任職於這些職位的成員 */
  readonly positionIds: readonly string[];
}

interface WorkflowDefinition {
  readonly supplementAttachments?: WorkflowSupplementAttachmentsPolicy;
}
```

- 沒有設定，或三項都沒開，就是不能補件。
- **讀取的是範本目前的發布版本，不是案件建立時的快照。** 補件屬於結案後的維運動作：設定在新版範本上開啟後，舊案件也應該能補。代價是這個設定不隨案件凍結，ADR 在此明訂。
- 發布時檢查 `positionIds` 必須存在。
- 設計器在流程層級的設定區提供這三個選項。

### 2.2 可補件的時機

只有 `APPROVED`、`REJECTED` 可以補件。`RUNNING`、`RETURNED` 的案件改用表單欄位或補填；`CANCELLED`、`EXPIRED` 不開放。

### 2.3 資料

Migration `0000000037000-attachment-source`：

| 欄位         | 型別                                | 說明                                   |
| ------------ | ----------------------------------- | -------------------------------------- |
| `source`     | `text not null default 'FORM'`      | `FORM`（表單欄位，含補填）或 `SUPPLEMENT` |
| `note`       | `text null`                         | 補件說明，只有 `SUPPLEMENT` 才有        |

- 補件人與補件時間就是 `uploader_member_id` 與 `created_at`，上傳和綁定在同一個 mutation 內完成，兩者一致。
- 補件不能刪除，也不能修改，以保留稽核軌跡。補錯了就再補一筆，並在說明欄註明。
- 既有資料一律回填為 `FORM`。

### 2.4 API

```graphql
type Attachment {
  source: AttachmentSource!   # FORM | SUPPLEMENT
  note: String
}

type ApprovalInstance {
  viewerCanSupplementAttachments: Boolean!
}

mutation supplementInstanceAttachment(input: SupplementInstanceAttachmentInput!): Attachment!
# input: instanceId, filename, mimeType, sizeBytes, contentBase64, checksumSha256?, note?
```

- 權限判斷：`allowInitiator` 看 `initiatorMemberId`／`submittedByMemberId`；`allowApprovers` 看此案件 `task_decisions.decided_by_member_id`；`positionIds` 看補件當下的有效任職。不符合一律回 403。
- `instanceAttachments` 照舊回傳全部附件，前端用 `source` 分組。
- 補件成功時寫一筆案件事件 `ATTACHMENT_SUPPLEMENTED`，透過既有的 instance-event outbox 通知 host。
- **讀取權限**：依 `positionIds` 取得補件資格的成員，視同案件關係人，可以讀取案件與附件。沒有這一條，指定職位的人連案件都打不開。

### 2.5 前端

- `InstanceAttachmentsSection` 分成「表單附件」與「補充附件」兩組。補充附件逐筆顯示補件人、時間與說明，下載和預覽沿用簽名網址。
- `viewerCanSupplementAttachments` 為 true 時，顯示「補充附件」按鈕，開啟上傳 Modal（檔案＋說明）。
- `@rytass/bpm-core-client` 新增 `supplementInstanceAttachment`；`AttachmentRecord` 新增 `source`、`note`。

---

## 3. 實作補充

- 補件資格判斷集中在 `AttachmentSupplementEligibilityService`，由 `AttachmentModule` 匯出，`AttachmentService` 與欄位解析器共用。
- 先判斷資格、再判斷狀態，而且都在寫入檔案之前完成：被拒絕時不會留下孤兒檔案。
- 只靠 `positionIds` 取得資格的人，可以讀案件明細與附件，但**不會**出現在 `approvalInstances` 列表；host 要用連結或業務鍵帶他們進入。
- 非 `APPROVED` 的決策（例如退回）也會寫入補填值，所以 `maxFiles` 在決策交易內一律檢查。
- 附件被釋放時，`taskId` 一併清空，恢復成自由狀態。
- `uploadAttachment` 帶 `instanceId`／`taskId` 時，上傳者必須能讀取該案件，`taskId` 也必須屬於該案件，否則回 403。
- 補件交易失敗時，會刪除已寫入儲存空間的檔案。
- 任職有效期的判斷抽成 `isMembershipEffectiveOn`，引擎和補件資格共用。

## 4. 不做

- 進行中的案件讓任意關係人自由加附件（不屬於表單欄位）。需要的話，請把附件欄位設為該關補填。
- 刪除或修改補件。
- 補件的病毒掃描與檔案類型白名單，沿用既有上傳的限制。
