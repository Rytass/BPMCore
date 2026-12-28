# 09 — 開發路線圖

> 盤點更新：2026-05-19。以下核取狀態依目前程式碼、既有 e2e spec、以及已完成的瀏覽器驗證紀錄標註；schema 預留但 runtime/UI 尚未支援的項目不標為完成。

## 里程碑總覽

| 里程碑 | 主題                                             | 預估 | 累計 |
| ------ | ------------------------------------------------ | ---- | ---- |
| **M0** | 專案初始化                                       | 1 週 | 1    |
| **M1** | 基礎骨架（Identity / Org / Form / Template）     | 3 週 | 4    |
| **M2** | 流程引擎核心                                     | 4 週 | 8    |
| **M3** | 人本能力（代理、通知、SLA、簽章、附件、Inbox）   | 3 週 | 11   |
| **M4** | 管理與優化（Dry Run、欄位權限、Dashboard、加簽） | 2 週 | 13   |
| **M5** | 內部試運行 + 修正                                | 2 週 | 15   |

> 預估以一位資深全端 + 一位後端 + 一位前端為基準。可平行工作的部分已標註。

---

## M0 — 專案初始化（1 週）

### 任務

- [x] Nx Monorepo 初始化（`apps/api`, `apps/client`, `libs/bpm-core`, `libs/shared`）
- [x] NestJS API 專案骨架（health check、logging、global exception filter）
- [x] Next.js Web 專案骨架（基礎 layout）
- [x] auth middleware（`apps/api` 提供登入/session cookie，client 未登入會導向 `/login`）
- [x] PostgreSQL 連線（TypeORM）
- [x] Migration 工具設定
- [x] ESLint / Prettier / commitlint / Husky
- [x] Legacy optional Docker compose sandbox（PG + adminer；正常 dev 使用 Vault-backed develop DB）
- [x] CI: GitHub Actions（PR / `main` / `staging` 會跑 typecheck + lint + test + build；2026-05-11 已在 GitHub Actions 驗證通過）
- [x] 共用型別 lib（`@rytass/bpm-core-shared`：Workflow JSON Schema、Form Schema、CEL Context Types）

### 驗收

- 本機 `pnpm api` / `pnpm client` 啟動 API + client，DB 設定來自 Vault-backed develop secrets
- `pnpm typecheck`、`pnpm lint`、`pnpm test` 通過

---

## M1 — 基礎骨架（3 週）

### W1 — Identity + Organization

**Backend**

- [x] `member_metadata_cache` 表 + migration
- [x] `BPMMemberResolver` interface + host provider 注入（`apps/api` 提供 DB-backed test member resolver）
- [x] `IdentityModule`：member 查詢 + cache（TTL 5 分鐘）
- [x] `org_units`、`positions`、`memberships`、`manager_resolutions` 表 + migration
- [x] `OrganizationModule`：CRUD + 樹狀查詢（path-based hierarchy）
- [x] 主管解析 service（含優先序邏輯：manager rule 的 priority 數字大者優先）

**Frontend**

- [x] `/admin/orgs` 組織樹維護介面（接 GraphQL CRUD，可維護組織、職位、會員歸屬與主管規則）
- [x] `/admin/users` 會員清單（接 member resolver，可檢視 BPM 組織歸屬與主管解析）
- [x] 共用元件：`<MemberPicker>`, `<OrgUnitPicker>`, `<PositionPicker>`

**驗收**：能維護組織樹、查到任一 member 的所屬組織與主管。

### W2 — Form Builder

**Backend**

- [x] `form_definitions`、`form_definition_versions` 表
- [x] `FormModule`：CRUD + 版本管理（fork、publish、archive、rollback）
- [x] FormSchema 驗證器（內含欄位類型 registry）
- [x] 表單 schema lint API（給 designer 用）

**Frontend**

- [x] `/templates/compose` 表單 + 流程建立 wizard（取代 standalone `/forms` 入口；後續已移除，改由列表建立 Modal 建草稿後進工作區）
- [x] Wizard 內嵌表單設計器（`FormBuilderView`）
  - 拖拉欄位（基本 6–8 種：text / number / date / select / radio / checkbox / file_upload / textarea）
  - 屬性面板（標籤、必填、預設值）
  - 條件邏輯（顯示/必填/唯讀，先用簡單表達式輸入框）
- [x] FormRenderer 元件（根據 schema 渲染表單）

**驗收**：能建立表單、發布版本、用 FormRenderer 渲染並填寫。

### W3 — Approval Template + 版本管理

**Backend**

- [x] `approval_templates`、`approval_template_versions` 表
- [x] `TemplateModule`：CRUD + 版本管理（fork、publish、rollback）
- [x] 流程結構靜態驗證器（唯一 Start、連通性、Join / service task 基礎檢查）
- [x] `ConditionModule` 雛型：CEL parse / lint / runtime evaluate
  - 整合 `cel-js`
  - [ ] Context Schema registry
  - [ ] Form schema 靜態型別推導與型別檢查
  - [ ] timeout / maxSteps evaluate guard

**Frontend**

- [x] `/templates` 列表頁
- [x] `/templates/[id]/designer` 流程設計器（**核心，本週重點**）
  - React Flow 整合
  - 6 種節點類型 + 自訂渲染
  - 節點屬性面板
  - Edge 條件編輯
  - 自動排版（dagre）
  - 儲存 / 發布按鈕
- [x] `/templates/[id]/versions` 版本歷程

**驗收**：能用設計器拉出流程、設定簽核者、發布模板版本、查看版本歷程。

---

## M2 — 流程引擎核心（4 週）

### W4 — 引擎基礎結構

**Backend**

- [x] `approval_instances`、`workflow_tokens`、`tasks`、`task_decisions` 表
- [x] `WorkflowEngineModule` 骨架
- [x] Instance 發起（submit）：驗證 + snapshot（template, form, initiator metadata）
- [x] Token 建立（Start Event）
- [x] 引擎主迴圈骨架（含 Advisory Lock 並發保護）
- [x] Activity Log 寫入

**驗收**：能建立 instance、Start Event 產生 token、紀錄 activity log。

### W5 — 線性節點處理

**Backend**

- [x] Start Event / End Event 處理
- [x] User Task 處理（含 Approver Resolver；目前有 9 種：DIRECT、POSITION、ORG_UNIT_MEMBER、ORG_UNIT_POSITION、ORG_MANAGER、ORG_UNIT_MANAGER、ORG_MANAGER_CHAIN、DYNAMIC_FORM、EXPRESSION）
- [x] Service Task — `NOTIFY`、`WEBHOOK`、`SET_FORM_FIELD` runtime；`WEBHOOK` 可由宿主注入 dispatcher
- [x] User Task 單一主要簽核者處理（設計器固定 `decisionPolicy: SINGLE`）
- [x] Task 決策 API（同意 / 拒絕，先無簽章）
- [x] Token advance / consume
- [x] Instance 完成判定

**Frontend**

- [x] `/instances/new?templateId=xxx` 發起頁（FormRenderer）
- [x] 發起入口補強
  - [x] `/instances/new` 無 `templateId` 時顯示「可發起模板」列表，使用者選模板後進入填表。
  - [x] 工作台 `/` 的主操作改為「發起簽核」，導向 `/instances/new`。
  - [x] `/templates` 列表在已發布模板上提供「發起」捷徑，導向 `/instances/new?templateId=xxx`。
  - [x] `/inbox` 提供次要「發起簽核」入口，導向 `/instances/new`，但不作為唯一入口。
  - [x] 未發布、未綁定已發布表單版本、或沒有 current published version 的模板不得作為可發起選項。
- [x] `/instances/[id]` 簽核操作頁（基礎版）
  - 顯示表單快照（唯讀）
  - 顯示流程圖（React Flow 唯讀模式 + token 位置標示）
  - 顯示歷程（task_decisions + activity_logs）
  - 同意 / 拒絕按鈕（限該 task 的 assignee）
- [x] Inbox 雛型（`/inbox`）

**驗收**：能從工作台或已發布模板進入發起頁，跑通「請假流程」線性 case：發起 → 主管簽 → 完成。

### W6 — Gateway + 平行/條件

**Backend**

- [x] Exclusive Gateway 處理（含 default flow）
- [x] 多分支 outgoing edge 處理
- [x] 節點前置條件 `AND` / `OR` 處理（全部前置完成 / 任一前置完成）
- [x] CEL 在 Entry Condition / Approver Resolver / initiator policy 整合
- [x] Edge Condition 完整 CEL expression runtime（支援 `edge.data.condition` CEL，並保留 structured field/operator 相容）

**Frontend**

- [x] `/instances/[id]` 唯讀流程圖，顯示節點 runtime 狀態
- [x] 條件線 / default flow label 顯示
- [x] pending / completed / cancelled / waiting 節點狀態顯示

> W6 runtime 會優先執行 `edge.data.condition` 的 CEL expression，context 含 `form` / `formData` / `initiator` / `instance`。**`lastDecision` 已合入 main（未發佈，v0.16.2 之後），只限 edge 條件**（sequence flow condition）：它是該 edge 來源節點上最新一筆決策（形狀見 `LastDecisionContext`，含 `action`、`comment`、`decidedAt`、`decidedByMemberId`、`returnToNodeId`、`taskId`、`transferToMemberId`），尚無決策時為 `null`，因此條件需寫成 `lastDecision != null && …`。其他 CEL（發起權限、進入條件、EXPRESSION resolver、webhook payload、SET_FORM_FIELD value）若引用 `lastDecision`，發布時會被擋下。舊的 structured edge condition 欄位仍保留作為設計器輸入與相容 fallback。

**驗收**：能跑通含 XOR + 多前置節點 AND/OR 的流程；條件分歧基於表單內容正確路由。

### W7 — 退回 / 重送 / Dry Run

**Backend**

- [x] 退回（target = previous / initiator / specific node）
- [x] 退回後重新提交（從退回點繼續）：退回會結束整個 instance 所有開放中的 token 與 task（含其他平行分支），再從退回節點重新開始
- [x] 撤銷 instance
- [x] **Dry Run** API：給定假 initiator + 表單值 → 純記憶體模擬流程

**Frontend**

- [x] 退回 / 撤銷 UI
- [x] Dry Run 介面（在設計器內）

**驗收**：完整流程行為符合預期；模板設計者可 Dry Run 驗證。

---

## M3 — 人本能力（3 週）

### W8 — Delegation + Transfer

**Backend**

- [x] `delegation_rules` 表
- [x] `DelegationModule`：規則 CRUD
- [x] 引擎整合：建立 task 時套用 delegation 解析（含循環防護、CEL scope）
- [x] 委派規則優先序（未發佈，v0.16.2 之後）：`priority` 數字大者優先；同 priority 時較早建立者優先（列表排序為 priority DESC、createdAt DESC）
- [x] 委派條件 CEL 儲存時檢查根識別字（未發佈，v0.16.2 之後），只允許 `env`、`form`、`formData`、`initiator`（含 `memberId`）、`instance`（`id`、`nodeId`、`state`、`templateId`、`templateVersionId`、`title`）、`principal`（`memberId`）；已存在的錯誤規則不會被改動，執行時仍會拋錯
- [x] Task 轉派（manual transfer）

**Frontend**

- [x] `/admin/delegations` 代理規則維護
- [x] 個人代理設定頁（自助）
- [x] Task 轉派 UI

**驗收**：A 設定代理給 B → 派給 A 的 task 自動派給 B；代理鏈正確紀錄。

### W9 — 通知 + SLA

**Backend**

- [x] `notifications`、`notification_preferences` 表
- [x] `NotificationModule`：in-app notification
- [x] email / webhook 外部通知（SMTP + signed webhook delivery，依 `BPMRootModule` 扁平 config 啟用）
- [x] 通知模板 placeholder renderer
- [x] Handlebars template engine
- [x] SLA Scheduler（cron 每分鐘）
  - [x] 預警 / 逾時通知
  - [x] 自動同意 / 升級 / 終止動作（透過 workflow engine domain method 執行）
    - AUTO_APPROVE：以 task assignee（無、或已簽過時為最早一位還沒簽的 candidate）名義呼叫 `decideTask`，comment 為 `SLA timeout auto-approved this task.`；稽核上記為該成員同意，靠 comment 與 `SLA_TRIGGERED` 活動紀錄辨識系統動作
    - TERMINATE_INSTANCE（未發佈，v0.16.2 之後）：案件結束狀態為 `EXPIRED`（「逾期終止」），activity 為 `INSTANCE_EXPIRED`、actor 為 null；改為 `EXPIRED` 之前已被 SLA 終止的既有案件維持 `CANCELLED`，不回溯改寫
- [x] Boundary Timer Event 處理（SLA scan 以 task boundary timer due event 觸發 timeout policy）

**Frontend**

- [x] In-app 通知以鈴鐺抽屜（`NotificationDrawer`）呈現；沒有 `/notifications` 頁面（`routes-config` 保留該路徑給宿主自建）
- [x] Header 鈴鐺入口
- [x] 通知偏好設定頁
- [x] Inbox 顯示 SLA due 倒數

**驗收**：派任務有通知、SLA 預警與逾時行為符合預期。

### W10 — 簽章 + 附件

**Backend**

- [x] `signatures` 表
- [x] `SignatureModule`：L1 HMAC（含 key version）
- [x] RFC 3161 TSA client mock token
- [x] 鏈式簽章邏輯（`previous_signature_hash`）
- [x] Decision API 整合簽章
- [x] `attachments` 表
- [x] `AttachmentModule`：上傳 / 下載 / 預覽 signed URL
- [x] 整合 `@rytass/storages-adapter-local`
- [x] `BPMRootModule` 支援以 `attachmentStorageProvider` 替換任意 `@rytass/storages` adapter

**Frontend**

- [x] FormRenderer 整合附件上傳
- [x] PDF signed URL modal 預覽
- [x] PDF 預覽元件（React-PDF）
- [x] 簽核操作頁顯示附件 + 預覽

**驗收**：每筆決策有簽章紀錄；附件可上傳、PDF 可預覽。

---

## M4 — 管理與優化（2 週）

### W11 — 進階能力 1

**Backend**

- [x] 臨時加簽（`PRE_APPROVAL`）／臨時會簽（`COUNTERSIGN`）：`requestAdhocPreApproval`、`requestAdhocCountersign`，另有 `cancelAdhocDirective`，以及知會類 directive（`STAGE_NOTIFY`、`COMPLETION_NOTIFY`）
- [ ] 減簽 / 跳簽 API（未實作）
- [x] 表單欄位節點級存取（`fieldAccess`：server 強制補填、發布檢查、發起／重送不渲染補填欄位，見 docs/08 §8；案件詳情的補填輸入與設計器面板尚未提供；欄位層級的「只存不顯示」另以 `hidden` 提供）
- [ ] ABAC 發起權限細化（initiator policy 完整支援）
- [ ] 角色 / 組織代碼目錄查詢 API，並將開始節點發起權限 AutoComplete 改為 server-controlled async

**Frontend**

- [x] 臨時加簽／臨時會簽 UI（案件詳情頁的任務區）
- [ ] 減簽 / 跳簽 UI（未實作）
- [ ] FormRenderer 套用欄位權限（visible / editable）

### W12 — 進階能力 2 + Dashboard

**Backend**

- [ ] 統計 API（流程平均耗時、卡關熱點、SLA 達成率）（未實作；`workflowDashboardSummary` 只提供個人計數）
- [ ] 全文搜尋（pg_trgm 或 tsvector）：目前僅有標題／發起人的關鍵字搜尋，並以 pg_trgm GIN 索引支撐；尚非全文搜尋

**Frontend**

- [x] `/sent`、`/cc`、`/search` 頁面已上線（功能完整度未另行盤點）
- [ ] `/dashboard` — 流程效能、卡關熱點（未實作；目前 `/dashboard` 為個人工作台計數）
- [ ] 模板列表頁的「使用情況」統計

**驗收**：管理者可看到流程運作狀態、瓶頸、SLA 達成率。

---

## M5 — 內部試運行（2 週）

- [x] 提供外部 member-base / SSO adapter helper（`createBPMMemberBaseResolverProvider`）
- [x] 整合真實 Email 服務（SMTP delivery）
- [x] 將 `apps/api` 舊 auth fixtures 換成 DB-backed 測試帳號 seed；正式 host 仍可接 `@rytass/member-base-nestjs-module`
- [ ] 性能測試：模擬 100 個並發 instance
- [ ] 安全檢查：CEL evaluate guard、檔案上傳、SQL injection、XSS
- [ ] 試運行 2–3 個真實流程（請假、採購、合約）
- [ ] 修正 bug、收斂體驗
- [ ] 寫使用者文件（IT 設計者、一般使用者）

---

## 已核准的後續規劃

- [x] 表單 Select／AutoComplete／Radio／Checkbox 支援宿主註冊的版本化 DataSource。
- [x] 完成 server-side resolve、label snapshot、退回編輯與重新送出一致性。
- [x] 完成 Designer Catalog／Preview、parameter bindings、發布 lint 與真實 wrapper-host e2e。

上述三項已完成 Phase 0–6 的 code、unit、GraphQL/DB、focused real-browser golden path
與 repository-wide `pnpm e2e:client` full-suite gate（system Chrome、單 worker，43/43
通過）。

權威架構與執行順序分別見：

- [14 — ADR：表單選項 DataSource 架構](./14-form-option-data-source-adr.md)
- [15 — 表單選項 DataSource 開發 Phase](./15-form-option-data-source-phases.md)

以上項目目前為 **Completed**；完成證據包含真實 wrapper-host、GraphQL/DB、Chrome
互動與完整 repository checks，不只依賴 schema、mock 或 unit test。

---

## 不在 MVP 範圍（後期）

| 功能                                      | 預估時程                    |
| ----------------------------------------- | --------------------------- |
| Inclusive Gateway                         | 1 週（含 OR Join 死鎖偵測） |
| Sub-Process                               | 2 週                        |
| BPMN XML import / export                  | 1 週                        |
| 多語言 i18n                               | 1 週                        |
| L2 / L3 進階簽章（PKI / 自然人憑證）      | 2 週                        |
| PDF 上視覺化蓋章覆蓋（PAdES）             | 2 週                        |
| 行動端原生 App                            | 6+ 週                       |
| 多租戶改造                                | 2 週                        |
| 流程圖版本 diff 工具                      | 1 週                        |
| 進階表達式編輯器（Monaco + IntelliSense） | 1 週                        |

---

## 風險與緩解

| 風險                   | 緩解                                               |
| ---------------------- | -------------------------------------------------- |
| `cel-js` 成熟度不足    | 早期準備好降版方案：純 TS function-based 條件      |
| AND Join 並發 race     | 提早設計 advisory lock；做壓力測試                 |
| 流程設計器體驗         | 投入時間 / 找專人做 UX，不要把它當小元件           |
| 模板版本暴增           | UI 上區分「已用過 / 未用過」版本，並加歸檔工具     |
| 外部 SSO Resolver 不穩 | 加 cache、加 fallback 用最後一次 metadata snapshot |
| 簽章鏈完整性           | 簽章寫入 transaction 內，並做定期完整性掃描        |

---

## 開發優先序原則

1. **先讓引擎跑通最簡 case**（線性流程） → 再加 Gateway → 再加 SLA → 再加代理
2. **後端模型穩定後再做 UI 優化**（避免 schema 反覆改動）
3. **模板設計器是門面**：M1 W3 投入時間做好，後續每個 milestone 都加值
4. **測試替身留在測試層**：production/staging 使用 DB-backed seed 或 host adapter；unit/e2e 可保留 test double 以維持快速回歸。

---

## 跨里程碑共通

每個里程碑結束都應該：

- 撰寫該里程碑的整合測試（Playwright e2e + Jest 單元）
- 更新 docs（如本目錄）
- Demo 給內部使用者看一次（避免閉門造車）
