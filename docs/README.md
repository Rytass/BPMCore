# BPM 簽核引擎 — 系統規劃

本目錄收錄系統的功能規劃、設計決策、資料模型與開發路線圖。

## 閱讀順序

| #   | 文件                                                                     | 內容                                                             |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 01  | [系統概述與設計決策](./01-overview-and-decisions.md)                     | 系統定位、確認的設計決策、模組劃分                               |
| 02  | [領域模型](./02-domain-model.md)                                         | 10 個核心領域的職責                                              |
| 03  | [BPMN 引擎](./03-bpmn-engine.md)                                         | BPMN 標準完整解釋（Token、Gateway、Event）                       |
| 04  | [模板版本機制](./04-versioning.md)                                       | 模板與表單的版本管理與回退                                       |
| 05  | [CEL 條件機制](./05-conditions-cel.md)                                   | CEL parse/lint/evaluate 現況與後續強化項                         |
| 06  | [資料模型 (ER)](./06-data-model.md)                                      | 資料表設計與關聯                                                 |
| 07  | [流程執行細節](./07-workflow-execution.md)                               | 狀態機、Token 流轉、Resolver、Delegation 解析順序                |
| 08  | [前端工作流 JSON Schema](./08-frontend-schema.md)                        | React Flow 對應的 WorkflowDefinition                             |
| 09  | [開發路線圖](./09-roadmap.md)                                            | M0–M5 里程碑與週級任務拆解                                       |
| 10  | [BPM 嵌入式模組與 Auth 設計](./10-bpm-embedding-auth.md)                 | NestJS 宿主整合、Auth contract 與 API host 邊界                  |
| 11  | [Consumer Quickstart](./11-consumer-quickstart.md)                       | 從零接入三個 npm package 的最短路徑                              |
| 12  | [流程設計器 AI 助理](./12-ai-assistant.md)                               | LLM 聊天助理的使用、架構、環境變數與部署設定                     |
| 13  | [Ad-hoc 臨時指令](./13-adhoc-directives.md)                              | 臨時會簽/加簽/階段通知/結案通知的流程與介接方式                  |
| 14  | [表單選項 DataSource ADR](./14-form-option-data-source-adr.md)           | 動態選項來源、版本、驗證、快照與編輯語意                         |
| 15  | [表單選項 DataSource 開發 Phase](./15-form-option-data-source-phases.md) | 分階段交付、gate、E2E matrix 與完成定義                          |
| 16  | [表格欄位 ADR](./16-form-table-field-adr.md)                             | 多行多欄表格欄位、column schema 與 cell DataSource               |
| 17  | [表格欄位開發 Phase](./17-form-table-field-phases.md)                    | 表格欄位 P0–P4 分階段交付與 gate                                 |
| 18  | [知會節點 Webhook ADR](./18-notify-webhook-adr.md)                       | 宿主註冊 endpoint、參數綁定、outbox 投遞與重試                   |
| 19  | [知會節點 Webhook 開發 Phase](./19-notify-webhook-phases.md)             | P0–P6 分階段交付、gate 與 E2E matrix                             |
| 20  | [簽核人補填欄位 ADR](./20-approver-filled-fields-adr.md)                 | 簽核節點補填欄位的模型、V1 限制與命名遷移                        |
| 21  | [簽核人補填欄位開發 Phase](./21-approver-filled-fields-phases.md)        | P0–P4 分階段交付、gate 與 E2E matrix                             |
| 22  | [流程表達式 ADR](./22-expression-functions-adr.md)                       | 表達式 Runtime、方言、宿主函式與安全模型（Accepted）             |
| 23  | [流程表達式開發 Phase](./23-expression-functions-phases.md)              | P0–P5 分階段交付、gate 與安全測試                                |
| 24  | [流程表達式細部設計](./24-expression-functions-detailed-design.md)       | 已定案的決定、跨 phase 契約與檔案歸屬                            |
| 25  | [實例欄位篩選與排序 ADR](./25-instance-field-filter-adr.md)              | 欄位 filterable 宣告、jsonb GIN 查詢、啟用檢查與權限（Accepted） |
| 26  | [實例欄位篩選開發 Phase](./26-instance-field-filter-phases.md)           | P0–P4 分階段交付、gate、E2E 矩陣與驗收情境                       |
| 27  | [宿主深度整合 ADR](./27-host-integration-round-adr.md)                   | 生命週期事件、決策前檢查、宿主管理範本等九項（已實作）         |
| 28  | [宿主深度整合開發 Phase](./28-host-integration-round-phases.md)          | 單一 PR 的 P0–P6 順序、gate 與瀏覽器驗收情境                     |
| 29  | [簽核人附件與補件 ADR](./29-stage-and-supplement-attachments-adr.md)     | 補填欄位可上傳附件、結案後補件                                 |
| 30  | [簽核人附件與補件 Phase](./30-stage-and-supplement-attachments-phases.md) | P1–P3 順序                                                       |
| 31  | [附件串流上傳 ADR](./31-streaming-attachment-upload-adr.md)              | 檔案原始位元組直送 REST 端點、邊收邊寫進 storage（Accepted）     |
| 32  | [待簽清單搜尋與排序 ADR](./32-inbox-page-adr.md)                         | 全部待簽的搜尋、排序與宿主欄位掛點（Accepted）                   |
| 33  | [把待簽移到同級關卡 ADR](./33-move-to-peer-stage-adr.md)                 | 簽核人把整關移到另一個同級關卡（Accepted）                       |
| ★   | [Public API Reference](./api-reference.md)                               | 4 個 lib 套件所有 export 的完整清冊（必維護）                    |

## Stack

- **Backend**: NestJS + TypeScript + PostgreSQL
- **Frontend**: Next.js + React Flow + TypeScript
- **條件 DSL**: CEL (Common Expression Language)
- **Workflow**: BPMN 2.0 子集（Token-based 引擎）

## 範圍

本系統為 **內部使用** 的 BPM 簽核核心，整合到單一公司現有系統。
不處理 i18n、多租戶、橫向擴展。
