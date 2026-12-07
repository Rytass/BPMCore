# 30 — 簽核人附件與補件開發 Phase

- **對應 ADR**：[29 — 簽核人上傳附件與結案後補件](./29-stage-and-supplement-attachments-adr.md)
- **基準版本**：0.26.1（`4311070d`）
- **狀態**：完成，隨 0.27.1 發版（0.27.0 已打 tag，但未發到 npm）
- **交付**：單一 PR（分支 `feat/stage-and-supplement-attachments`），發版 `0.27.0`
- **原則**：每個 phase 是一組 atomic commit，結束時 `typecheck`、`lint`、`test` 全綠；`docs/api-reference.md` 在同一個 commit 內同步

| Phase | 範圍                                                                                         |
| ----- | -------------------------------------------------------------------------------------------- |
| P1    | 後端：補填 `file_upload`（lint、`decideTask` 綁定／釋放／驗證）、補件設定、migration、mutation、權限、事件 |
| P2    | client 與 React：`AttachmentRecord` 擴充、補件 API、附件分組與補件 Modal、設計器流程層級設定 |
| P3    | 本機實測（簽核人上傳、補件、權限拒絕）、`/code-review`、文件、發版                          |

## P3 本機實測（2026-12-07，本機臨時資料庫）

| 情境                                                   | 結果                                   |
| ------------------------------------------------------ | -------------------------------------- |
| 設計器：附件欄位設為財務關補填、設定補件職位並發布     | 通過；草稿正確寫入 definition          |
| 財務關簽核人上傳附件後同意                             | 通過；上傳時未綁定，同意後綁定 `taskId` |
| 無關成員以 `uploadAttachment` 指定他人案件             | 403                                    |
| 申請人補件（附說明）                                   | 通過；分組顯示補件人、時間、說明       |
| 指定職位成員（未參與簽核）開啟案件並補件               | 通過                                   |
| 無資格成員讀案件、補件、取簽名網址                     | 皆拒絕                                 |
| 進行中案件補件                                         | 409                                    |
| 補件簽名網址下載                                       | 通過                                   |

實測找到兩個單元測試沒抓到的問題，已修正並補上測試：`viewerCanSupplementAttachments` 少了 `@Parent()`；`AttachmentService` 的選填注入用了 `T | null`，Nest 拿不到 provider，所以補件一律回 403。
