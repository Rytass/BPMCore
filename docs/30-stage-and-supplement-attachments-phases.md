# 30 — 簽核人附件與補件開發 Phase

- **對應 ADR**：[29 — 簽核人上傳附件與結案後補件](./29-stage-and-supplement-attachments-adr.md)
- **基準版本**：0.26.1（`4311070d`）
- **狀態**：P1 進行中
- **交付**：單一 PR（分支 `feat/stage-and-supplement-attachments`），發版 `0.27.0`
- **原則**：每個 phase 是一組 atomic commit，結束時 `typecheck`、`lint`、`test` 全綠；`docs/api-reference.md` 在同一個 commit 內同步

| Phase | 範圍                                                                                         |
| ----- | -------------------------------------------------------------------------------------------- |
| P1    | 後端：補填 `file_upload`（lint、`decideTask` 綁定／釋放／驗證）、補件設定、migration、mutation、權限、事件 |
| P2    | client 與 React：`AttachmentRecord` 擴充、補件 API、附件分組與補件 Modal、設計器流程層級設定 |
| P3    | 本機實測（簽核人上傳、補件、權限拒絕）、`/code-review`、文件、發版                          |
