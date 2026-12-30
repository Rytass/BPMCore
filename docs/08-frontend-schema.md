# 08 — 前端工作流 Schema 與設計器現況

`WorkflowDefinition` 是 BPMCore 目前儲存於
`approval_template_versions.workflow_definition` 的 canonical JSON shape。型別來源以
`libs/shared/src/lib/workflow.ts` 為準；前端 React Flow 設計器會將畫布狀態序列化成
這個 shape，後端模板驗證器與 workflow engine 也讀取同一份資料。

本文區分兩件事：

- **Shared schema 支援**：型別與後端 validator 可接受的 JSON。
- **目前 designer UI 支援**：`apps/client` 實際可建立與編輯的能力。

---

## 1. 頂層結構

```ts
interface WorkflowDefinition {
  readonly edges: readonly WorkflowEdge[];
  readonly meta: WorkflowDefinitionMeta;
  readonly nodes: readonly WorkflowNode[];
}

interface WorkflowDefinitionMeta {
  readonly diagramVersion?: string;
  readonly schemaVersion: 1;
}
```

---

## 2. 節點

```ts
type WorkflowNode = StartEventNode | EndEventNode | UserTaskNode | ServiceTaskNode | ExclusiveGatewayNode | ParallelGatewayNode;

interface BaseNodeData {
  readonly label: string;
  readonly triggerMode?: 'AND' | 'OR';
}
```

`triggerMode` 是目前多 incoming edge 的匯合語意：

- `AND`：全部前置節點完成後才進入。
- `OR`：任一前置節點完成後即可進入，並取消同層 sibling token。

當節點 incoming edge 少於 2 條時，designer 會固定 `triggerMode: 'AND'`。

### Start Event

```ts
type StartEventNode = BaseWorkflowNode<'startEvent', BaseNodeData>;
```

發起權限不寫在 Start Event node data。Designer 目前在版本層級產生
`initiatorPolicyCel`，支援下列模式：

- `NONE`：未設定，視為不限制。
- `ALL`：所有登入成員。
- `ORG_UNIT`：限定指定組織，可包含子組織。
- `ORG_UNIT_POSITION`：限定指定組織 + 職位，可包含子組織。
- `CUSTOM`：直接輸入 CEL。

目前沒有「指定角色」模式；若需要角色條件，使用 `CUSTOM` CEL。

### End Event

```ts
interface EndEventNodeData extends BaseNodeData {
  readonly endState?: 'APPROVED' | 'REJECTED';
}
```

`endState` 預設視為 `APPROVED`。流程可以有多個結束節點；設計器新增的結束節點預設為 `REJECTED`，只能接在條件分流的分支上。

### User Task

```ts
interface UserTaskNodeData extends BaseNodeData {
  readonly allowAddSigner: boolean;
  readonly allowReject: boolean;
  readonly allowTransfer: boolean;
  readonly approverResolver: ApproverResolver;
  readonly decisionPolicy: DecisionPolicy;
  readonly description?: string;
  readonly entryCondition?: string;
  readonly excludeFormMembers?: ExcludeFormMembersConfig;
  readonly excludeInitiator?: ExcludeInitiatorConfig;
  readonly excludeNodeActors?: ExcludeNodeActorsConfig;
  readonly fieldAccess?: readonly FieldAccessEntry[];
  /** @deprecated 從未生效；草稿仍帶這個鍵時無法發布（見 §8.6）。 */
  readonly fieldPermissions?: readonly FieldPermission[];
  readonly notification?: NotificationOverride;
  /** 核准時必須填寫意見；省略或 false 維持原行為（見 07 §5.1）。 */
  readonly requireApprovalComment?: boolean;
  readonly returnBehavior: ReturnBehavior;
  readonly sla?: SlaConfig;
  /** 可由簽核人移到的同級關卡；省略就不能移（見 07 §5.8）。 */
  readonly stageMove?: StageMoveConfig;
}

interface StageMoveConfig {
  /** 單向；要能移回來，另一關也要列這一關。 */
  readonly targetNodeIds: readonly string[];
  /** 移動時宿主必須一起給值的頂層欄位。 */
  readonly formFieldKeys?: readonly string[];
}

interface ExcludeInitiatorConfig {
  /** 排除申請人後沒有任何簽核人時的處理方式。 */
  readonly whenEmpty: 'FAIL' | 'INITIATOR_MANAGER' | 'SKIP_NODE';
}

interface ExcludeNodeActorsConfig {
  /** 前面哪幾個簽核節點；實際簽核過這些關卡的人不能是本關的簽核人。 */
  readonly nodeIds: readonly string[];
  /** 排除後沒有任何簽核人時的處理方式，三個值與 `excludeInitiator` 相同。 */
  readonly whenEmpty: 'FAIL' | 'INITIATOR_MANAGER' | 'SKIP_NODE';
}

interface ExcludeFormMembersConfig {
  /** 表單「人員選擇」欄位的 fieldKey；欄位裡選到的人不能是本關的簽核人。 */
  readonly formPaths: readonly string[];
  /** 排除後沒有任何簽核人時的處理方式。 */
  readonly whenEmpty: 'FAIL' | 'EXCLUDED_APPROVER_MANAGER' | 'SKIP_NODE';
}

interface FieldAccessEntry {
  /** 表單頂層 fieldKey；表格整張一起設定，不收 `items.price`、`items[0]`。 */
  readonly fieldKey: string;
  /** 本關畫面是否顯示；`HIDE` 只是顯示選項，不是權限邊界。 */
  readonly display: 'SHOW' | 'HIDE';
  /** 本關簽核人核准時能否補填；`REQUIRED` 表示核准前必須有值。 */
  readonly fill: 'NONE' | 'OPTIONAL' | 'REQUIRED';
}
```

`excludeInitiator` 是權責分離設定：存在時，送出單據的人（`initiatorMemberId`）
不會是該節點的簽核人，代理人替申請人簽也算申請人本人。省略此欄位時行為與過去
完全相同，因此既有模板與進行中的 instance 不受影響。`whenEmpty` 只接受上述三個值，
runtime 規則見 [07-workflow-execution.md](./07-workflow-execution.md) §4.4。
單據有「代送人」（`submittedByMemberId`，建單人替申請人送出時才會與申請人不同）時，
同一個設定也會把代送人排除，規則與申請人完全一樣。
Client 端的 `ApprovalInstanceRecord.submittedByMemberId`（選填、可為 `null`）就是這個欄位；
`null`、缺省、或等於 `initiatorMemberId` 都表示申請人自己送出，只有不同的非空值才顯示「由 X 代 Y 送出」。
讀取權限與通知內文見 [07-workflow-execution.md](./07-workflow-execution.md) §4.4。

`excludeNodeActors` 是關卡之間的權責分離設定（例：信管審核與會計審核不能是同一人）：存在時，
實際簽核過 `nodeIds` 所列前面關卡的人（含代理關係的任何一端）不會是該節點的簽核人，也不能被轉簽
或加簽到該節點。「誰算那一關的簽核者」與 `NODE_ACTOR` 來源同一套讀法，臨時加簽、會簽的同意者不會被排除（刻意設計）；來源關必須是每條路徑都會經過的關卡
（發布時檢查，每個來源關各自都要通過），預設也必須一定有人簽。host 設 `excludeNodeActorsAllowSkippableStages` 時，
也可以是有進入條件、可跳過、會逾時自動核准的關卡：那一關最近一次被跳過、或沒有人實際核准時，它不排除任何人
（設計器以同名 prop 跟隨）。省略時行為與過去完全相同；可與 `excludeInitiator` 同時開，兩組名單取聯集。
runtime 規則、`whenEmpty` 的決定方式與發布檢查見 [07-workflow-execution.md](./07-workflow-execution.md) §4.5。

`stageMove` 讓簽核人把整關移到同級關卡。發布時檢查：目的關是既有的簽核關卡、不是前後關、在同一條平行路線上並在同樣的地方會合，
原關排除的人目的關也要排除，而且目的關與後面的關卡沒有人員來自移動後沒簽過的關卡、也沒有讀到移動後還沒填的簽核人填寫欄位；`formFieldKeys` 不支援表格、附件、人員、單位、文字標籤與動態選項欄位。設計器目前沒有這個設定的畫面，
但編輯其他設定時會保留它。

`excludeFormMembers` 是「申請的對象剛好是簽核人」的權責分離設定（例：異動單上被異動的人是原部門主管）：
存在時，建立任務當下表單 `formPaths` 所列人員欄位選到的人（含代理關係的任何一端）不會是該節點的簽核人，
也不能被轉簽、改派或加簽到該節點。欄位空著就不排除任何人。`EXCLUDED_APPROVER_MANAGER` 改派給被拿掉的
那位簽核人的直屬主管（不是申請人的主管）。省略時行為與過去完全相同；舊版引擎會忽略這個設定。
可與另外兩個排除同時開。runtime 規則與發布檢查見 [07-workflow-execution.md](./07-workflow-execution.md) §4.6。

Shared schema 保留完整欄位；目前 designer UI 實際可編輯的是：

- 節點名稱。
- 簽核者來源與 resolver 詳細設定。
- resolver fallback。
- `returnBehavior.resubmitStrategy`、`returnBehavior.requireComment`。
- `requireApprovalComment`（核准時意見必填；`setUserTaskRequireApprovalComment` command，
  AI 工具 `set_user_task_require_approval_comment`；簽核畫面在送出同意前就要求意見）。
- `sla`（期限、單位、`calendar` 計算方式、`onTimeout`、`escalateLevelsUp`、
  `warningAt`）。「逾期後」一律列出四個動作；API 回報未開啟的（`enabledSlaTimeoutActions`
  query）標示「此 API 未開啟」，仍可選，因為逾期掃描可能在其他程序執行。
- 多 incoming edge 時的 `triggerMode`。

Designer 目前固定新建節點的 `decisionPolicy` 為 `{ type: 'SINGLE' }`；既有
snapshot 若帶有其他策略，designer 會以該策略的實際完成條件顯示提示。多人
簽核可由 direct resolver 指定多位成員，runtime 會依 snapshot 中的
`decisionPolicy` 判定完成條件。

目前 designer 可編輯 `allowAddSigner`、`allowTransfer`、`allowReject`、
`excludeInitiator`（`setUserTaskExcludeInitiator` command；AI 工具
`set_user_task_exclude_initiator`）、`excludeNodeActors`（面板的「不可與前關同一人」，
`setUserTaskExcludeNodeActors` command；AI 工具 `set_user_task_exclude_node_actors`；選項只列
單獨通過發布檢查的關卡：在本節點之前、每條路徑都會經過；有進入條件、可跳過的關卡也列）、`excludeFormMembers`
（面板的「表單中的人員不可簽核」，`setUserTaskExcludeFormMembers` command；AI 工具
`set_user_task_exclude_form_members`；操作見 [docs/07 §4.6](07-workflow-execution.md)）與 `fieldAccess`（見下方說明），以及
`description`、`entryCondition`、`notification` 仍未提供
UI。這些未提供 UI 的欄位仍保留在 shared schema 供後續實作與相容資料使用。

> `fieldAccess` 由 server 強制執行：`fill` 不是 `NONE` 的欄位，只有該節點非加簽任務的
> 簽核人能在核准時補填；`display: 'HIDE'` 只是顯示選項，不是權限邊界。規則、發布檢查與
> host 注意事項見 [§8](#8-節點層級欄位存取fieldaccess)。designer 以「欄位與關卡總覽」
> 設定（側欄「欄位總覽」或節點面板「開啟欄位總覽」）：列為表單欄位、欄為依流程順序的簽核節點，
> 套用時以 `setFieldAccessMatrix` 一次寫入所有節點（AI 工具 `set_field_access_matrix` 只改寫 `nodeIds` 列出的節點）；
> 節點上殘留的舊鍵以 `removeLegacyFieldPermissions` 移除。總覽與發布檢查共用
> `readFieldAccessMatrix` 的同一套規則，問題只擋發布、不擋儲存草稿。要讓某個欄位不出現在
> 畫面上，用表單欄位的 `hidden`（見 §7）。

`SEQUENTIAL`（designer 選項「依序簽核」）依候選簽核人的順序一次只開放一位：
`task_candidates.sequence`（0 起算）排定順序，輪到的候選人為 `PENDING`，其餘為
`WAITING`（目前畫面不顯示候選人狀態）；前一位同意後才輪到下一位，任一位拒絕或退回即
結束該關。節點面板的提示文字照此說明。

Task 相關欄位（`TaskRecord`／activity payload）：

- `nodeLabel`：task 所在節點的顯示名稱（`node.data.label`）。由 server 依 task 所屬
  案件的 `workflow_snapshot` 解析、不存進 task 資料列（無 migration）；`inboxTasks`／
  `approvalHistoryTasks`／`tasks` 以一次查詢取得整批 task 的案件快照，不會每筆 task
  各查一次。快照裡找不到該節點時為 `null`。清單類畫面（待簽，以及待簽頁的「歷史簽核記錄」分頁）顯示
  `nodeLabel ?? nodeId`，不再顯示內部 id（如 `band-0`）；臨時加簽／會簽產生的 task
  沿用它所在節點的名稱，畫面另依 `isAdhoc`／`adhocType` 加「（臨時加簽）」或
  「（臨時會簽）」。內建 client 一律選取此欄位，舊版 server 會直接拒絕整個查詢，
  所以 client 與 server 必須同版升級，即同一個 release。
- `candidateMemberIds`：task 上所有候選人（顯示用摘要，含尚未輪到者）。
- `openCandidateMemberIds`：現在可以操作的候選人（候選狀態為 `PENDING` 或
  `CLAIMED`），順序同 `candidateMemberIds`。判斷「某人是否能簽」請用這個欄位：
  在 `candidateMemberIds` 裡的人只看它（會簽／任一人簽的第一位決定者會被寫進
  `assigneeMemberId`，但已不能再簽），沒有候選列的直接指派才看 `assigneeMemberId`
  （`canMemberActOnTask` 在欄位缺席時才退回 `candidateMemberIds`，這只涵蓋自行撰寫
  查詢的 host；內建 client 一律選取此欄位，舊版 server 會直接拒絕整個查詢，所以
  client 與 server 必須同版升級，即同一個 release）；SEQUENTIAL
  以外的 task 兩者只差已決議者。
- activity `TASK_CREATED` payload：`candidateMemberIds` 只列目前開放的人；
  SEQUENTIAL task 另帶 `sequentialCandidateMemberIds`（完整順序，只有 SEQUENTIAL
  task 才有此 key），時間軸顯示為「簽核順序：A → B → C」。
- activity `TASK_CANDIDATE_ACTIVATED`（時間軸標題「輪到下一位簽核」）：payload
  `{ assigneeMemberId, candidateMemberIds, originalAssigneeMemberId, assignmentType,
  candidateMemberId, originalMemberId, sequence, previousMemberId, tokenId }`；
  前四個欄位與 `TASK_CREATED` 的收件人欄位同義，這個事件是 SEQUENTIAL task「現在輪到這位」
  的訊號（細節見 `07-workflow-execution.md` §4.3）。
- 加簽時選「對方先簽，簽完再回到我」（`holdRequester`）的三個 activity（細節見 `13-adhoc-directives.md` §4.3）：
  `ADHOC_DIRECTIVE_CREATED`（標題「加簽，等對方先簽」）與 `ADHOC_DIRECTIVE_CANCELLED`（「撤回加簽，回到原簽核人」）
  只有 payload 帶 `heldMemberId` 時才上時間軸；`TASK_HOLD_RELEASED`（「加簽結束，回到原簽核人」）在
  `outcome` 為 `CANCELLED` 時不顯示，避免同一次撤回出現兩筆。
- activity `INSTANCE_RECALLED`（時間軸標題「申請人收回修改」，意見以「收回原因」顯示；申請人在沒人處理前收回案件，見 `07-workflow-execution.md` §5.7）：`actorMemberId` 是發起人，`nodeId`、`taskId` 為 `null`；payload `{ cancelledTaskIds, comment }`，`comment` 沒填時是 `null`。
- activity `TASK_RECALLED`（時間軸標題「簽核者取回重辦」，意見以「取回原因」顯示；簽核者取回自己的核准，見 `07-workflow-execution.md` §5.6）：`actorMemberId` 是取回者、
  `nodeId` 是取回者那一關、`taskId` 是被取回的那張任務；payload
  `{ decisionId, recalledTaskId, cancelledNodeId, cancelledTaskIds, comment }`，`comment` 沒填時是 `null`，
  不放表單值。取回者的新 token 與新任務在接著寫的 `TOKEN_CREATED`（payload 帶 `tokenId`、`recalledFromNodeId`、`recalledTaskId`）與
  `TASK_CREATED`（payload 帶 `recalledTaskId`）上。事件型別在 client 端是字串，`ActivityLogRecord.eventType` 不是封閉聯集。

`sla` 的期限以「數量 + 單位（日／小時）」輸入而非直接寫 ISO duration，因此
designer 不會產生 `P1DT4H` 這種日與時混用的值——`BUSINESS_DAY` 只對「日」的部分
跳過非工作日，混用時語意會不直觀。「計算方式」選項僅在單位為「日」時出現；改為
「小時」時會自動正規化回 `CALENDAR`。

### Approver Resolver

```ts
type ApproverResolver =
  | { readonly memberIds: readonly string[]; readonly type: 'DIRECT' }
  // limitToInitiatorOrgUnitScope（v0.30.1，#238）：true 時只取職位歸屬落在案件送件歸屬範圍內的持有人
  | {
      readonly limitToInitiatorOrgUnitScope?: boolean;
      readonly positionId: string;
      readonly type: 'POSITION';
    }
  | {
      readonly includeDescendants?: boolean;
      readonly orgUnitId: string;
      readonly type: 'ORG_UNIT_MEMBER';
    }
  | {
      readonly includeDescendants?: boolean;
      readonly orgUnitId: string;
      readonly positionId: string;
      readonly type: 'ORG_UNIT_POSITION';
    }
  | {
      readonly baseFromInitiator: boolean;
      readonly fallback?: ApproverResolverFallback;
      readonly levelsUp: number;
      readonly type: 'ORG_MANAGER';
    }
  | {
      readonly fallback?: ApproverResolverFallback;
      readonly orgUnitId: string;
      readonly type: 'ORG_UNIT_MANAGER';
    }
  | {
      readonly fallback?: ApproverResolverFallback;
      readonly minPositionLevel: number;
      // 鏈從誰的主管開始爬；省略＝申請人。舊版引擎不認得，會照申請人起算
      readonly startFrom?: OrgManagerChainStart;
      // 職等低於它的主管穿過不簽；省略＝第一位有職等的主管就開始簽
      readonly startPositionLevel?: number;
      // 為 true 時，起點本人的最高職等已達 minPositionLevel 就整關略過（不可與 CHAIN_CONTINUATION 並用，
      // 知會節點不可用）；省略、false、null＝照舊。不認得它的引擎會安靜忽略
      readonly skipWhenStartReached?: boolean | null;
      readonly type: 'ORG_MANAGER_CHAIN';
    }
  | { readonly formPath: string; readonly type: 'DYNAMIC_FORM' }
  | { readonly expression: string; readonly type: 'EXPRESSION' }
  // 未發佈：申請人本人（代送的單仍是申請人）；不能與 excludeInitiator 並用。舊版引擎會指名拒絕
  | { readonly type: 'INITIATOR' }
  // 未發佈：依表單上選的人，簽那個人往上 levelsUp 層的主管
  | {
      readonly fallback?: ApproverResolverFallback;
      readonly formPath: string; // 指向 member 單選欄位
      readonly levelsUp: number;
      readonly preferClosestOrgUnit?: boolean;
      readonly type: 'FORM_MEMBER_MANAGER';
    }
  // 未發佈：依表單上選的組織，簽該組織的主管
  | {
      readonly fallback?: ApproverResolverFallback;
      readonly formPath: string; // 指向 org_unit 欄位
      readonly preferClosestOrgUnit?: boolean;
      readonly type: 'FORM_ORG_UNIT_MANAGER';
    }
  // 未發佈：簽前面指定關卡實際簽核的人
  | { readonly nodeIds: readonly string[]; readonly type: 'NODE_ACTOR' }
  // 未發佈：前面指定關卡實際簽核的人，往上 levelsUp 層的主管
  | {
      readonly fallback?: ApproverResolverFallback;
      readonly levelsUp: number;
      readonly nodeIds: readonly string[];
      readonly preferClosestOrgUnit?: boolean;
      readonly type: 'NODE_ACTOR_MANAGER';
    };

// 主管鏈的起點（起點本人不在鏈上，從他的直屬主管開始爬）
type OrgManagerChainStart =
  | { readonly type: 'INITIATOR' }
  | { readonly formPath: string; readonly type: 'FORM_MEMBER' }
  | { readonly nodeIds: readonly string[]; readonly type: 'NODE_ACTOR' }
  // 接續前一段主管鏈：只簽比那一段實際已簽到的職等更高的主管；那一段已簽到本關職等時本關整關略過。
  // 不認得它的引擎會指名拒絕
  | { readonly nodeId: string; readonly type: 'CHAIN_CONTINUATION' };

type ApproverResolverFallback =
  | { readonly type: 'NONE' }
  | {
      readonly allowInitiatorSelfApproval?: boolean;
      readonly memberId: string;
      readonly type: 'DIRECT';
    }
  // 未發佈（v0.16.2 之後）：該職位目前所有有效成員都成為候選人
  | {
      readonly allowInitiatorSelfApproval?: boolean;
      // v0.30.1（#238）：同 POSITION 來源，只取送件歸屬範圍內的持有人
      readonly limitToInitiatorOrgUnitScope?: boolean;
      readonly positionId: string;
      readonly type: 'POSITION';
    };
```

`readUnsupportedApproverFallbackType(fallback)`（未發佈，v0.16.2 之後）回傳本版本不認得的 fallback `type`
（例如由較新版本存下的定義），否則為 `null`；Designer 遇到時以唯讀顯示，引擎則在節點啟動時拒絕。

Designer 目前提供「指定會員」、「依表單欄位指定」（`DYNAMIC_FORM`／`FORM_MEMBER_MANAGER`）、
申請人本人（`INITIATOR`）、「依前面關卡的簽核者」（`NODE_ACTOR`／`NODE_ACTOR_MANAGER`）、發起人主管、主管鏈、
指定組織主管（固定組織＝`ORG_UNIT_MANAGER`、表單欄位＝`FORM_ORG_UNIT_MANAGER`）、組織任一人、
組織特定職位、指定職位等模式；`EXPRESSION` 不開放給一般使用者，
只由 API／AI 建立並照常顯示。「依表單欄位指定」只列出綁定表單中的 `member` 欄位
（`formPath` = 欄位的 `fieldKey`）；表單沒有人員選擇欄位時會提示先到表單設計加入，儲存值
已不再指向人員選擇欄位時保留顯示並警告，不會自動清掉。

**非必填的人員欄位當簽核人**（未發佈）：簽核節點的 `DYNAMIC_FORM`、`FORM_MEMBER_MANAGER` 與主管鏈的 `FORM_MEMBER` 起點，
欄位原則上須必填；只有這一關的 `entryCondition` 剛好是該欄位「已填寫」（設計器「進階」的進入條件選該欄位＋「已填寫」存下的運算式，
由 `isFieldFilledByEntryCondition` 逐字比對）時可以非必填，欄位空白就略過這一關。手寫或加了其他條件的運算式不算；可能被隱藏的欄位也不行，
因為隱藏後仍保留原本的值。關卡已走到卻仍找不到人時（例如繞過發布檢查的定義），照舊丟「找不到簽核人」（有設 `fallback` 的主管鏈則改派），
不會默默通過。欄位代號不是一般識別字（例如含 `-`）時條件式無法先確認欄位存在，不適用這個例外。
整條流程只有這一關簽核時，欄位空白就等於沒有人簽核而直接核准，和其他進入條件相同，請自行確認流程合理。
會被略過的關卡不能當 `NODE_ACTOR` 這類「前面關卡的簽核者」的來源，這一點不變。
後端 publish validation 會檢查 resolver 必要欄位是否存在，但不會查詢 member /
position / org id 是否真實存在。

主管鏈（`ORG_MANAGER_CHAIN`）在「簽到職等」之外多兩個設定（`startFrom`／`startPositionLevel`，v0.21.1）：
「從誰的主管開始」（發起人／表單欄位的人／前面關卡的簽核者）與「從職等幾開始簽」（可留白）。
選「表單欄位的人」時欄位選單只列單選的人員欄位（與 `FORM_MEMBER_MANAGER` 同一組，必填、可見的警告也相同）；
選「前面關卡的簽核者」時關卡選單與 `NODE_ACTOR` 同一組，再濾掉 `canUserTaskHaveMultipleApprovers`
為真的關卡（`PARALLEL_ALL` 這類可能有多位簽核人的關卡不會出現在這裡，但照樣出現在 `NODE_ACTOR` 的選單）；
已存的關卡若刪掉了或不再合格，會保留並標示「（已不存在）」／「（無法使用）」，由發布檢查擋下。
「從職等幾開始簽」只列不高於「簽到職等」的職等；已存的值高於它，或不是整數（不是數字、或 2.5 這類小數）時保留顯示並提示，就緒檢查擋下。
前面只剩可能有多位簽核人的關卡時，關卡選單會說明「前面的關卡都可能有多位簽核人，所以不能當起點」，而不是「前面沒有可選的關卡」。
兩個設定都沒設時，「無主管時」的說明維持原文；設了之後會補上「找不到起點」與「鏈上沒有人達到起始職等」這兩種也會走改派的情況。
起點不是發起人時：沒開「申請人不可自簽」，「簽到職等」的說明會提醒鏈可能簽到申請人本人；
兩個「無人可簽時」選單選了「改由申請人的直屬主管簽核」時，會說明那是申請人的主管，不是起點那一位的主管（v0.21.2）。
只在「切換簽核來源」時才會清掉這兩個設定，切換「從誰的主管開始」只重設起點，不動起始職等與 `fallback`；
本版不認得的起點以唯讀的「不支援的起點（…）」顯示，不會被重寫。節點摘要會寫出起點與起始職等；
試跑的處理者文字則把占位字串（用 `parseOrgManagerChainPlaceholder` 解析）轉成同樣的寫法，
例如「主管鏈：從表單欄位「負責人」的主管起算，簽到職等 30（從職等 20 開始）」。
知會節點的收件人在設計器裡本來就不開放主管鏈的設定面板（只顯示摘要），所以不會出現「從誰的主管開始」。

主管鏈再多兩個設定（`startFrom: { type: 'CHAIN_CONTINUATION', nodeId }` 與 `skipWhenStartReached`，未發佈）：
「從誰的主管開始」多一個選項「接續前面某一段主管鏈」，另有開關（`Toggle`）「起點本人已達簽到職等時略過此關」。
- **接續哪一關**：選了接續才出現的選單，只列通過 `readChainContinuationSourceIssues` 接續來源檢查的上游主管鏈關卡
  （存在、是簽核關卡、簽核來源是主管鏈、本身不是接續型、起點是申請人或前面關卡的簽核者、在每條路徑上）；
  已存的關卡刪掉了或不再合格時保留並標示。可能被略過的主管鏈關卡（設了 `skipWhenStartReached`）仍會列出，
  因為引擎讀它的略過紀錄。
- **互斥**：接續與開關不能同時用。已開開關時，「接續前面某一段主管鏈」選項不會灰掉，而是名稱加上
  「（已勾選略過，不能同時使用）」，選了無效；已選接續時開關停用並說明原因。選了接續時，略過旗標是 `false`、`null` 或非布林的殘值就會移除；
  旗標是 `true` 時這個選擇會被拒絕（見上一句，`readOrgManagerChainStartPick` 回 `null`）。切到其他起點則保留旗標；開關關閉時移除 key 而不是寫 `false`。壞掉的草稿兩者並存時，開關仍可操作，方便使用者自己解開。
- **簽到職等**：改了前一段（或接續關卡自己）的「簽到職等」之後，「必須高於」前一段職等的問題會顯示在接續關卡自己身上；
  接續關卡的兩個「無人可簽時」選單選「改由申請人的直屬主管簽核」也會顯示問題（見發布檢查）。
- **摘要與試跑**：節點摘要寫成「主管鏈：接續前一段主管鏈「單位主管」，簽到職等 40」，開關開啟時結尾加
  「（起點本人已達簽到職等時略過此關）」；試跑的處理者文字由占位字串轉成「主管鏈：接續「…」往上；若前一段已簽到
  此職等則略過，簽到職等 40（送出時依組織決定實際主管）」。占位字串：接續為
  `orgManagerChain:<min>:<startLevel>:continue:<nodeId>`；開關開啟時 kind 改為 `orgManagerChainSkipReached`，其餘段落相同；
  兩者都沒設時與以前逐字相同，舊版解析器遇到 `continue` 段或新 kind 都回 `null`。
- **可能被略過的關卡**（開關開啟，或起點是接續）不能有可由簽核人補填的欄位，也不能被選為 `NODE_ACTOR`／
  `NODE_ACTOR_MANAGER`／`startFrom: NODE_ACTOR` 的來源（新略過原因 `managerChainReached`，
  設計器提示文字逐條列出）；`excludeNodeActors` 預設同樣不能列，host 開啟 `excludeNodeActorsAllowSkippableStages` 時才可以。
- **AI 工具組**（`set_user_task_approver`）：沒帶的 `startFrom`／`startPositionLevel`／`skipWhenStartReached` 沿用節點原值；
  只有真的互斥時才不沿用——這次寫接續起點就不沿用略過旗標，這次寫 `skipWhenStartReached: true` 而節點原本是接續起點就不沿用
  起點（改回從發起人起算，摘要寫明）。`skipWhenStartReached` 傳 `false` 或 `null` 都等同清掉。

四種新來源（`FORM_MEMBER_MANAGER`、`FORM_ORG_UNIT_MANAGER`、`NODE_ACTOR`、`NODE_ACTOR_MANAGER`，未發佈）
的就緒檢查（`readApproverResolverIssue`）：`formPath` 不可空白、`nodeIds` 不可為空、
`FORM_MEMBER_MANAGER`／`NODE_ACTOR_MANAGER` 的 `levelsUp` 須為 ≥ 1 的整數，三個主管型的
`fallback` 與既有主管型同規則（`DIRECT` 要有 `memberId`、`POSITION` 要有 `positionId`）。
`NODE_ACTOR`／`NODE_ACTOR_MANAGER` 另有圖檢查 `readNodeActorSourceIssues(definition, nodeId, sourceNodeIds)`：
來源關卡必須是存在的簽核關卡，不得可能在沒人簽核下結束：進入條件（`entryCondition`）、
排除發起人後沒人時跳過此關（`skipNode`）、排除前關簽核人後沒人時跳過此關（`skipNodeByNodeActors`）、
排除表單中的人員後沒人時跳過此關（`skipNodeByFormMembers`）、
逾時自動核准（`autoApprove`；引擎不把 SLA 自動核准算成任何人的簽核）、主管鏈起點已達職等而略過或接續前段
（`managerChainReached`）。六種原因由 `readNodeActorSourceSkipReasons` 統一判斷，
設計器的「關卡」選單與發布檢查共用；來源也不得重複或指到自己；
從起點出發不經過任何來源關卡就走不到本節點（涵蓋）；兩個來源不得分在同一個平行閘道的不同出邊上；
每個來源都必須在本節點的上游（從該來源出發走得到本節點）——排在本節點之後或沒接上流程的關卡不能當來源。
知會節點的收件人也可以用這四種來源（`isNotifyRecipientResolverType` 涵蓋全部 resolver 型別）：
`readNotifyRecipientsIssue` 對知會節點套用同一套結構規則（訊息主詞為「知會節點」），
`NODE_ACTOR`／`NODE_ACTOR_MANAGER` 的圖檢查以知會節點為本節點；AI 工具組寫入知會收件人時與簽核節點一樣保留這四種來源。
知會節點執行時解析不到人（欄位空白、沒有主管又沒設 `fallback`）會讓走到這個節點的送出或簽核回滾，
與既有的主管型知會來源相同。

後端 publish validation 對這四種來源另有檢查（`lintWorkflowDefinition`／`TemplateService`）：
結構規則同上（`formPath`、`levelsUp`、`nodeIds` 存在且是簽核關卡、不含自己、fallback 欄位），
認不得的 resolver `type` 直接擋；知會收件人用這四種來源時套用與簽核節點相同的規則
（問題位置是 `workflow.nodes.<id>.action.recipients.formPath`／`.nodeIds`）；`FORM_MEMBER_MANAGER` 的 `formPath`
須指向**單選**、必填、不會被 `visibleWhen`／`hidden` 藏起來的 `member` 欄位，
`FORM_ORG_UNIT_MANAGER` 須指向必填且不會被藏的 `org_unit` 欄位（判準與 `DYNAMIC_FORM` 同一套）；
`NODE_ACTOR`／`NODE_ACTOR_MANAGER` 的圖檢查（`readNodeActorSourceIssues`）在結構檢查通過後執行。

設計器的「簽核來源」面板依畫面選擇編輯，而不是 JSON 的 `type`：「依表單欄位指定」與
「依前面關卡的簽核者」各有一個「簽核人」下拉（欄位裡的人／關卡的簽核者＝本人，或直屬／第二層／第三層主管），
選主管時才出現「只取最近一層主管」「無主管時」；「指定組織主管」的「組織」可選固定組織或表單欄位
（切到表單欄位時「只取最近一層主管」預設開啟；切回固定組織時維持開啟，作者可自行關掉，
固定組織也要重新選一次）；「依前面關卡的簽核者」的「關卡」複選多個時，取最近實際走到的那一關的簽核人，不是全部。
儲存的主管層級 < 1 時（手寫或 API 寫入）顯示為「第 N 層主管（無效）」而不是本人，JSON 照原樣保留，
發布檢查會擋。本版本不認得的 resolver `type` 在「簽核來源」下拉顯示為唯讀的目前值
「不支援的簽核來源（type）」，旁邊提示「此引擎版本不支援這種簽核來源；這裡選擇其他簽核來源會覆寫原設定」，
沒有任何編輯器；不選別的來源就不會寫入任何東西。但就緒檢查（`readApproverResolverIssue`）把認不得的
`type` 視為問題，草稿儲存與發布都會被擋，所以這個節點要改選其他簽核來源（或刪除節點）才能儲存。
重新選取節點實際儲存的來源不會重置設定；但 `EXPRESSION` resolver 在下拉顯示為「指定會員」，
在它上面選「指定會員」仍會切換（並覆寫原運算式）。
「關卡」複選的提示即時顯示 `readNodeActorSourceIssues` 的整組問題（涵蓋、跨平行分支、可被跳過的關卡等）。

設計器對這兩種來源的圖檢查是**只擋發布、不擋儲存草稿**（與欄位權限矩陣的問題清單同一道：
側欄顯示「發布前需修正：簽核節點「<名稱>」：…」，發布按鈕停用）；實作是 designer 端的
`readNodeActorGraphIssues(definition)`（`designer/node-actor-resolver-options.ts`），逐一對每個
`NODE_ACTOR`／`NODE_ACTOR_MANAGER` 簽核節點呼叫 `readNodeActorSourceIssues`。shared 的
`readWorkflowDefinitionIssue`（AI 工具組、`workflow-command` 用）不含這項檢查。

AI 工具組（`set_user_task_approver` 的 `approverResolver`）認得這四種來源；必要欄位
（`formPath`、`nodeIds`）缺漏時**保留該來源的 `type`**，`formPath` 存成空字串、`nodeIds` 存成空陣列，
就緒檢查（`validate_workflow`、設計器、發布）會回報，不會改成「發起人主管」而靜默放行；
只有模型自己編出、本版本不認得的 `type` 名稱仍照既有慣例退回預設的直屬主管。換簽核來源時，新的三個主管型與
既有主管型一樣沿用節點原本的 `fallback`。

#### 人員選擇欄位（`member`）與 `DYNAMIC_FORM`

試跑（dry run）對「依職位／組織」這類要到送出時才能決定人選的 resolver，回傳的
`assigneeMemberId` 是占位字串（`position:<id>`、`orgUnitMember:<id>`、
`orgUnitPosition:<orgUnitId>:<positionId>`、`orgUnitManager:<id>`、`orgManagerChain:<level>`（主管鏈用了起點或起始職等時後面會多接：只設起始職等寫成
`orgManagerChain:<level>:<起始職等>`，有起點則是 `:<起始職等>:<formMember|nodeActor>:<key>`，
沒有起始職等時 `<起始職等>` 留空；用 `parseOrgManagerChainPlaceholder` 解析；關卡 id 不可含逗號），以及
四種新來源的 `formMemberManager:<formPath>:<levelsUp>`、`formOrgUnitManager:<formPath>`、
`nodeActor:<nodeId,nodeId…>`、`nodeActorManager:<nodeId,nodeId…>:<levelsUp>`）；
designer 的試跑結果會把它們顯示成中文（例如「職位：經理（送出時依當下人員決定）」；
`nodeActor:` 系列顯示前面關卡的名稱，已刪除的關卡顯示 id），真實成員 id
顯示姓名，不認得的字串原樣顯示。`org_unit` 欄位的試跑樣本值是占位字串 `formOrgUnit:<fieldKey>`。試跑的範例表單資料中，`member` 欄位預設填入占位值
`formMember:<fieldKey>`（可複選則為單元素陣列），讓「依表單欄位指定」的節點能解析出人，
試跑結果顯示為「表單欄位「<欄位名稱>」選的人（送出時依填寫內容決定）」（欄位沒有名稱或已刪除時顯示 `fieldKey`）。刻意不填試跑發起人：
真實送出時通常選的是別人，填發起人會讓設了「排除申請人」的節點在試跑中被略過或停住。
要模擬特定人員，直接把 JSON 中的值改成該成員 id。

`DYNAMIC_FORM` 的 `formPath` 讀到的值必須是成員 id（字串）或成員 id 陣列。表單欄位
類型 **`member`（人員選擇）** 就是為此而設：

```ts
type MemberFieldDefinition = BaseFormFieldDefinition<'member'> & {
  readonly multiple?: boolean; // 可複選；省略或 false = 單選
};
```

- **儲存值**：單選為成員 id 字串，可複選為成員 id 字串陣列；只存 id，不存 `{ id, name }`，
  名稱在顯示時才以成員目錄解析。沒選人時，單選是省略／`null`，可複選是 `[]`，與其他選填
  欄位一致。因此 `formPath` 直接寫欄位的 `fieldKey`（例如 `reviewer`）即可。
- **Builder**：欄位庫的「人員選擇」，設定項有「可複選」與一般欄位共有的標題、必填等；
  不提供預設值 UI，也不能當作表格欄（V1）。
- **Renderer**：填寫與唯讀都用同一個成員搜尋（姓名或信箱，與 designer 指定會員同一組
  `searchMembers`／`resolveMembers` 查詢）；唯讀時顯示姓名，找不到的 id 顯示「未知會員」。
- **條件**：只提供「已填寫／未填寫」（`IS_FILLED`／`IS_EMPTY`），不提供等於／不等於——成員 id
  不是人能手打的值。表單內的顯示／必填／唯讀規則也不會把人員選擇欄位列為條件來源。
- **送出驗證**：必填沿用既有檢查（空字串、空陣列視為未填）；有值時必須是非空字串（可複選
  為非空字串陣列），否則 `400`。後端不會查成員是否存在，這和 `DIRECT` resolver 一致。

#### 組織選擇欄位（`org_unit`）與 `FORM_ORG_UNIT_MANAGER`

`FORM_ORG_UNIT_MANAGER` 的 `formPath` 讀到的值必須是組織單位 id（字串）。表單欄位類型
**`org_unit`（組織選擇）** 就是為此而設：

```ts
type OrgUnitFieldDefinition = BaseFormFieldDefinition<'org_unit'>;
```

- **儲存值**：單一組織單位 id 字串；只存 id，名稱在顯示時才解析。沒選時是省略／`null`。
  沒有 `multiple`（只能選一個組織），也不能當表格欄。`isFormOrgUnitValue(value)` 判斷
  儲存值是否合格（非空白字串）。
- **條件**（未發佈）：「等於」（`EQUALS`）、「不等於」（`NOT_EQUALS`）、「屬於任一個」（`CONTAINS_ANY`）、
  「已填寫」、「未填寫」，條件連線與節點的進入條件都能用。設計器用組織選單挑，存的是組織 id
  （`CONTAINS_ANY` 是 id 的 JSON 陣列），改名不影響；只比對列出的組織，不含下層。沒填時「等於」「屬於任一個」
  不成立、「不等於」成立。條件裡的組織停用後，設計器仍列出它，顯示為「已停用或不存在的組織」，條件本身不變。連線標籤存的是
  設定當時的組織名稱，改名後重新設定條件才會更新。一次約可列 48 個組織（uuid，運算式上限 2,000 字元）。
  試跑的占位值不等於任何組織，要試「等於」「屬於任一個」的路徑得在範例表單自己挑組織。
  AI 工具 `set_edge_condition` 帶的或沿用的 id 不在組織目錄裡、或目錄是空的時回報錯誤、不寫入。欄位值也可以餵給 webhook 的 `string` 參數（`json` 亦可）。
- **與簽核來源的關係**：`FORM_ORG_UNIT_MANAGER` 簽該欄位所選組織的主管；`formPath` 指向
  的欄位須是 `org_unit`、必填且不會被隱藏（publish 時檢查）。試跑不解析實際組織，節點顯示占位
  `formOrgUnitManager:<formPath>`，範例表單資料裡的 `org_unit` 欄位填 `formOrgUnit:<fieldKey>`（見上方試跑說明）。
- **表單 schema**：後端接受 `org_unit` 欄位；`multiple: true` 不支援（`schema.fields[i].multiple is not supported for org_unit fields`，`false` 照常接受），
  `defaultValue` 只能是 `null` 或 uuid 字串（和送出驗證同一條，否則每張沒動過的表單都送不出去），放進表格欄位會被擋（和 `member` 一樣不是表格欄類型）。
- **送出驗證**：必填沿用既有檢查；有值時必須是非空白、且是 uuid 的字串（和引擎在 `FORM_ORG_UNIT_MANAGER`
  節點查組織前的檢查同一條），否則 `400`：`formData.<fieldKey> must be an organization unit id`。
  簽核者補填的 `org_unit` 欄位（欄位權限不限欄位類型）同一條。後端不會查組織是否存在。
  存下來的值一律去掉前後空白並轉成小寫（送出、重送、簽核者補填、系統節點寫入都是），和組織目錄的寫法一致；
  條件是比對文字，寫法不同會走錯路。
- **Builder**：欄位庫的「組織選擇」，沒有專屬設定項（只有標題、必填等一般欄位共有的設定）；
  不提供預設值 UI，也不能當作表格欄。表單內的顯示／必填／唯讀規則不會把組織選擇欄位列為
  條件來源。
- **Renderer**：填寫與唯讀都用同一個組織搜尋（代碼或名稱，走 `searchOrgUnitOptions`／
  `resolveOrgUnitOptions`，任何登入成員都能查，不必是設計者）。選單打開時列出前幾個組織，
  輸入文字即搜尋；搜尋失敗會在欄位下方顯示「搜尋組織失敗，請稍後再試。」，已選的組織不會被清掉。
  已存的 id 在名稱回來前先顯示 id，回來後換成名稱；已刪除的組織名稱後面加「（已刪除）」；查不到
  的 id（或查詢失敗）顯示「未知組織」，送單頁與案件頁一致。
- **簽核者補填摘要**：核准對話框的補填摘要同樣顯示組織名稱；名稱查詢中顯示「讀取中…」（不顯示 id），
  查不到顯示「未知組織」。
- **案件標題**：組織選擇欄位不會被選作待辦匣／案件列表的標題（它存的是組織 id），和人員選擇
  欄位一樣會被跳過。

`ORG_MANAGER_CHAIN`（沿主管鏈簽到職等門檻，規則見
[07-workflow-execution.md](07-workflow-execution.md) §4.1.1）另有兩條 publish 檢查：
`minPositionLevel` 必須是有限整數；`userTask` 的 `decisionPolicy` 只能是
`SEQUENTIAL` 或 `PARALLEL_ALL`，否則第一位主管簽完就會讓節點結案。同一個 resolver
用在 `NOTIFY.recipients` 時不受 decision policy 限制（所有人都會收到通知）。

可省略的 `startFrom`（鏈從誰的主管開始）與 `startPositionLevel`（職等低於它的主管穿過不簽）
也在 publish 時檢查：`startPositionLevel` 必須是整數且不可高於 `minPositionLevel`；
`startFrom: { type: 'FORM_MEMBER', formPath }` 指到的欄位須是必填、永遠顯示的單選人員欄位
（非必填的例外見上方「非必填的人員欄位當簽核人」），
`startFrom: { type: 'NODE_ACTOR', nodeIds }` 指到的關卡須符合 `NODE_ACTOR` 的圖規則，
而且每個關卡都只能有一位實際簽核人（`canUserTaskHaveMultipleApprovers`：`PARALLEL_ALL`、
`SEQUENTIAL`、`COUNT` 門檻大於 1 或任何百分比門檻的 `QUORUM` 都不行，除非它只列了一位 `DIRECT` 成員；但那一關若開了「申請人不可自簽」
且沒人可簽時改派申請人主管（`whenEmpty: 'INITIATOR_MANAGER'`），仍照決策方式判斷，因為唯一成員
剛好是申請人時會改派給可能是多人的主管），設計器的關卡選項請用同一個函式過濾。
用在 `NOTIFY.recipients` 時 `startFrom` 只能省略或 `INITIATOR`。

接續與略過的檢查（未發佈）：
- **形狀**：`skipWhenStartReached` 必須是布林或 `null`；`startFrom: { type: 'CHAIN_CONTINUATION', nodeId }` 的 `nodeId` 須為非空字串。
- **互斥**：同一個主管鏈不能同時設接續起點與 `skipWhenStartReached: true`。
- **本關職等要高於 S**：接續關卡的 `minPositionLevel` 必須**高於**前一段 S 的 `minPositionLevel`；等於或更低時，
  只要 S 有人簽到它自己的職等，本關就一定略過。本關也不能設 `excludeInitiator.whenEmpty` 或
  `excludeNodeActors.whenEmpty` 為 `INITIATOR_MANAGER`，也不能設
  `excludeFormMembers.whenEmpty` 為 `EXCLUDED_APPROVER_MANAGER`。
- **S 的起點限制**（`readChainContinuationSourceIssues`）：S 必須存在、是 `userTask`、簽核來源是 `ORG_MANAGER_CHAIN`、
  本身不是接續型（不支援多段串接）、起點只能是 `INITIATOR` 或 `NODE_ACTOR`（不能是 `FORM_MEMBER`）；S 在本關上游，
  而且從開始到本關的每條路徑都經過它；S 不能有 `entryCondition`、`SKIP_NODE`、`skipNodeByNodeActors`、
  `skipNodeByFormMembers`，
  但可以設 `skipWhenStartReached` 或 SLA 自動同意。
- **可能被略過的關卡不能有補填欄位**：設了 `skipWhenStartReached`、或起點是接續的 `userTask`，不能有可由簽核人補填的欄位
  （規則同 `excludeInitiator.whenEmpty: SKIP_NODE`）；就緒檢查與發布檢查都擋。
- **知會節點兩者都不能用**：`NOTIFY.recipients` 的主管鏈不能設接續起點，也不能設 `skipWhenStartReached`。

### Service Task

```ts
type ServiceAction =
  | {
      readonly channels: readonly Exclude<NotificationChannel, 'WEBHOOK'>[];
      readonly recipients: ApproverResolver;
      readonly template?: string;
      readonly type: 'NOTIFY';
      /** 呼叫宿主註冊的端點（ADR 18）；最多 10 個。 */
      readonly webhooks?: readonly NotifyWebhookTarget[];
    }
  | {
      readonly headers?: Readonly<Record<string, string>>;
      readonly payload?: string;
      readonly type: 'WEBHOOK';
      readonly url: string;
    }
  | {
      readonly fieldPath: string;
      readonly type: 'SET_FORM_FIELD';
      readonly value: string;
    };
```

Shared schema 與後端 validator 支援 `NOTIFY`、`WEBHOOK`、`SET_FORM_FIELD`。
workflow runtime 會執行這三種 service task：`WEBHOOK` 預設以 JSON `POST`
dispatch，且可由宿主透過 `BPM_WORKFLOW_SERVICE_TASK_DISPATCHER` 替換成 signing、
queue 或 integration bus。Designer 建立 `NOTIFY`，channel 固定為 `IN_APP`，知會對象的
來源可選指定會員（`DIRECT`）、指定職位（`POSITION`）、組織任一人（`ORG_UNIT_MEMBER`）、
組織特定職位（`ORG_UNIT_POSITION`）、指定組織主管（`ORG_UNIT_MANAGER`，只開固定組織）、
依表單欄位指定（`DYNAMIC_FORM`，只取欄位裡的人）；`WEBHOOK` 與 `SET_FORM_FIELD` 目前仍屬於
schema/API 能力，尚未提供 designer 表單介面。

`SET_FORM_FIELD` 寫入頂層文字欄位時，套用與填寫者相同的長度與格式規則（`minLength`、
`maxLength`、`pattern`，格式比對同樣有 50 ms 時間預算）。不符合時拋 `400`，觸發這一步的送出或
簽核整筆回滾、值不會寫入；案件依範本快照執行，修正範本不會影響已在進行中的案件。

#### 知會節點 Webhook（ADR 18）

```ts
interface NotifyWebhookTarget {
  readonly id: string; // 穩定 id，投遞以 (token, target id) 去重，勿重新產生
  readonly endpoint: { readonly key: string; readonly version: number };
  readonly bindings: readonly {
    readonly parameter: string;
    readonly from: { readonly kind: 'FIELD'; readonly fieldKey: string } | { readonly kind: 'CONSTANT'; readonly value: boolean | number | string | null } | { readonly kind: 'CONTEXT'; readonly path: NotifyWebhookContextPath };
  }[];
}
```

- 模板只存端點 key／version 與參數綁定，**不存 URL、header 或金鑰**；結構 lint 會拒絕
  target 或 binding 上的任何未知欄位（`url`、`headers`、`secret` 等）。
- `CONTEXT` 路徑：`instance.id`、`instance.title`、`instance.templateId`、
  `instance.templateVersionId`、`initiator.memberId`、`node.id`、`node.label`，一律為字串。
- 知會對象可為空（`DIRECT` 且 `memberIds: []`），前提是至少有一個 webhook。
- 設計器的「知會對象來源」編輯九種來源，名稱與順序同「簽核來源」：指定會員、依表單欄位指定、申請人本人、依前面關卡的簽核者、
  發起人主管、指定組織主管、組織任一人、組織特定職位、指定職位。與簽核面板相同，依畫面選擇編輯而不是 JSON 的 `type`：
  「依表單欄位指定」與「依前面關卡的簽核者」各有一個「知會對象」下拉（欄位裡的人／關卡的簽核者＝本人，
  或直屬／第二層／第三層主管，主管存成 `FORM_MEMBER_MANAGER`／`NODE_ACTOR_MANAGER`）；
  「指定組織主管」的「組織」可選固定組織或表單欄位（表單欄位存成 `FORM_ORG_UNIT_MANAGER`）。
  知會面板不顯示「只取最近一層主管」與「無主管時」：切到表單欄位時寫入 `preferClosestOrgUnit: true`（同簽核面板的預設），
  既有的 `fallback`、`preferClosestOrgUnit` 在編輯時保留；
  在知會面板從表單欄位切回固定組織時，`preferClosestOrgUnit` 維持切到表單欄位時的值、不會被移除（原本沒有這個設定的固定組織，來回切一次後會留下 `true`；面板不顯示這個開關），需要時改 JSON。
  `readNodeActorGraphIssues` 也檢查知會節點，
  發布前清單顯示「知會節點「<名稱>」：…」。
  `ORG_MANAGER_CHAIN`（主管鏈）、`EXPRESSION`（運算式）雖然引擎接受，設計器只讀：
  顯示成目前值（並附上目前的設定摘要）、開面板或改 Webhook 都不會改到 `recipients`，要在來源下拉主動改選才會覆寫。
  本版本不認得的 `type` 顯示成「不支援的知會來源」，儲存前必須改選。換來源只改 `recipients`，
  `channels`、`template`、`webhooks` 都保留。
- 「依表單欄位指定」取欄位裡的人（`DYNAMIC_FORM`）時，人員欄位**可以非必填**：走到節點時欄位空白就不通知任何人，
  流程照常往下走（活動紀錄的 `recipientMemberIds` 是空陣列，節點上的 webhook 照送）。選單會提示「空白時不會通知任何人」。
  可能被條件隱藏或設為隱藏的欄位仍然不能發布：被隱藏的欄位會保留送出時的值，會通知到畫面上看不到的人。
  取欄位那個人的主管（`FORM_MEMBER_MANAGER`）與簽核節點一樣，仍須必填且不會被藏起來。
  發布檢查在 `lintWorkflowMemberReferences`。
- 「指定組織主管」未選組織時，shared 的 `readNotifyRecipientsIssue`、設計器儲存前檢查與後端發布 lint
  （`lintNotifyRecipients`）都會擋，三處規則相同。
- 設計器：知會節點面板的「Webhook」區塊從 `workflowWebhookEndpoints` catalog 選端點，
  每個宣告的參數一列，來源可選表單欄位（只列型別相容者）、固定值、案件資訊；已停用或
  已下架的端點會保留並警告。卡片顯示「Webhook N 個」，試跑會列出將送出的 webhook。
- 設計器與後端發布檢查共用 `readNotifyWebhookStructureIssues`（結構）與
  `readNotifyWebhookTargetCatalogIssues`（對照 catalog 與表單）；catalog 規則只擋發布，
  不擋儲存草稿。

### Gateway

`exclusiveGateway` 已可由 designer 建立，edge 條件以 CEL 儲存在
`edge.data.condition`，default flow 以 `edge.data.isDefault` 表示。

Designer 只建立 `direction: 'split'` 的 exclusiveGateway。`direction` 不是
`'split'`（含缺值）、只有一條輸出連線，而且那條是 `isDefault` 或
`condition`／`conditionFieldKey`／`conditionOperator`／`conditionValue`
都沒有值時，引擎直接通過，designer 不標紅、不擋儲存與發布；其他形狀照舊需要條件
（shared 的 `readWorkflowDefinitionIssue` 另要求預設）。

`parallelGateway` 是 schema/runtime/唯讀檢視相容型別。Designer palette 目前不提供
新增 Parallel Gateway；多分支與匯合主要使用多條 edge 搭配後續節點
`triggerMode`。

---

## 3. Edge

```ts
interface WorkflowEdge {
  readonly data: WorkflowEdgeData;
  readonly id: string;
  readonly source: string;
  readonly sourceHandle?: string | null;
  readonly target: string;
  readonly targetHandle?: string | null;
  readonly type?: 'smoothstep';
}

interface WorkflowEdgeData {
  readonly condition?: string;
  readonly conditionFieldKey?: string;
  readonly conditionOperator?: WorkflowEdgeConditionOperator;
  readonly conditionValue?: string;
  readonly isDefault?: boolean;
  readonly label?: string;
}
```

`sourceHandle` / `targetHandle` 是 React Flow rendering metadata，designer 會持久化
以維持連線位置。`condition` 是 runtime 執行的 CEL expression；
`conditionFieldKey`、`conditionOperator`、`conditionValue` 是 designer UI 的
structured condition metadata，供表單式條件編輯與 fallback 顯示。

多選欄位（核取方塊、多選下拉／搜尋）的值是清單，判斷方式為「包含」（`EQUALS`）、「不包含」（`NOT_EQUALS`）、
「包含任一個」（`CONTAINS_ANY`，未發佈）、「已填寫」、「未填寫」。`CONTAINS_ANY` 的 `conditionValue` 是選項值的 JSON 陣列
（`["A","B"]`，用 `readConditionValueList`／`writeConditionValueList` 讀寫），只要勾到其中一個就成立，沒填為不成立；
至少要選一個值，條件才算完成。節點「進階」的進入條件也能選。選項來自資料來源的欄位沒有選項可列，改成一行輸入一個值。
AI 工具 `set_edge_condition` 用 `values` 陣列帶入；欄位不是多選、或有值不在選項裡時回報錯誤、不寫入。
一次列太多值會在發布檢查被擋：運算式上限 2,000 字元，`cel-v2` 另有 200 個節點的上限（約 37 個選項）。
既有條件不會改寫，其他判斷方式存下的運算式一字不變。
值超過兩個時，流程圖的連線只畫前兩個加總數（`標籤 包含任一個 急件、機密 等 5 個`，未發佈）；存下的 `label` 仍是完整清單。
值的名稱本身含「、」、又無法從表單選項對回時，分不出有幾個值，連線維持顯示完整標籤。

---

## 4. Designer Runtime

目前 designer 路徑：

```text
apps/client/src/app/templates/[id]/designer
```

主要能力：

- React Flow 畫布與自訂節點/edge renderer。
- 節點 palette：Start、End、User Task、Service Task、Exclusive Gateway。
- User Task resolver 屬性面板。
- Edge 條件與 default flow 屬性面板。
- 儲存 draft、發布版本、版本歷程。
- Dry Run，在設計器中呼叫後端 `dryRunApprovalWorkflow` mutation。
- 自動排版。

目前沒有獨立的後端 lint API onChange/onBlur。Designer 會做少量前端 incomplete
檢查，Dry Run 會呼叫後端模擬；正式發布時，後端 `TemplateService.publish`
會執行 workflow definition validation 與 CEL lint。

---

## 5. 發布驗證現況

模板發布前目前會檢查：

| 規則              | 目前行為                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Start             | 必須恰有一個 `startEvent`。                                                                               |
| End               | 必須至少有一個 `endEvent`。                                                                               |
| 連通性            | 從 Start 可達節點與必要連線會被檢查。                                                                     |
| User Task         | resolver 必要欄位必須存在。                                                                               |
| Service Task      | `NOTIFY` 需要知會對象或至少一個 webhook；webhook 端點必須存在且未停用、必填參數有綁定、綁定欄位型別相容。 |
| Exclusive Gateway | split 需至少兩條 outgoing edge 且需要 default outgoing edge；條件 edge 會做 CEL lint。                                               |
| CEL               | 目前做 parse/lint，不做 context schema 靜態型別推導。                                                     |

上表之外，以下規則已在 `libs/bpm-core/src/lib/template/workflow-definition.validator.ts` 實作：

- cycle detector（`lintCycles`）：從 Start 可達的環會被拒絕（退回不是流程上的環，不在此檢查範圍）。
- XOR 至少兩條出邊（`lintExclusiveGateways`）：split 型 exclusive gateway 需至少兩條 outgoing edge，且需有 default。
- 欄位存取（`fieldAccess`）：舊鍵 `fieldPermissions`、形狀、重複、補填卻隱藏、補填節點的決策策略／SLA／
  `excludeInitiator` 限制、同一路徑只能有一個補填節點、`SET_FORM_FIELD` 不得寫補填欄位，以及發布範本版本時
  對照綁定表單、申請人欄位規則不得讀補填欄位、「補填之前不得讀補填欄位」的檢查，
  見 [§8.6](#86-發布檢查)。

目前仍未實作：resolver id 存在性查詢（發布驗證不查 member／position 是否存在），以及 frontend 即時後端 lint endpoint
（目前沒有獨立的 lint query／mutation，驗證只在發布時執行）。若要把這些列為正式規則，應補 validator 與測試後再更新本文。

---

## 6. Client Runtime

前端 GraphQL 與 auth endpoint resolver 的實際行為：

- localhost / `127.0.0.1`：GraphQL 使用 `http://localhost:17603/graphql`，
  auth 使用 `http://localhost:17603`（root origin，不再有 `/api` prefix）。
- deployed hostname：GraphQL 使用 same-origin `/graphql`，auth 使用 same-origin
  根路徑下的 `/auth/...`。
- `NEXT_PUBLIC_API_URL` 與 `NEXT_PUBLIC_API_AUTH_URL` 可以覆寫；plain `API_URL`
  不會被 browser bundle 讀取。
- Auth 使用 `apps/api` 的 signed HTTP-only cookie。Client 登入後會重新讀
  `/auth/me`，未登入時導向 `/login`。

---

## 7. 表單欄位的顯示選項（`hidden`、`displayAs`、文字標籤）

型別來源是 `libs/shared/src/lib/form.ts`。`hidden` 與 `displayAs` 只影響畫面如何呈現，不改變
`form_data` 的內容。

### `hidden`：只存不顯示

```ts
{ fieldKey: 'sourceDocId', label: '來源單據', required: false, type: 'text', hidden: true }
```

給宿主系統放技術欄位用（來源單據編號、版本、型別…）：值由 service 層送進 `form_data`，
簽核人看不到。

- **畫面**：填寫、唯讀、重送都不渲染這個欄位；案件標題也不會挑它當標題欄位。
- **值**：照存。renderer 送出的值仍包含隱藏欄位，重送時不會被丟掉。
- **驗證**：前端與後端 `validateSubmittedFormData` 都把 `hidden` 欄位當成「不可見」，
  不檢查必填；後端不會剝掉已送入的值。
- **發布檢查**：`hidden` 必須是 boolean；`hidden: true` 不可與 `required: true` 並用
  （沒人填得到必填值，表單會送不出去）；table 的 column 不支援 `hidden`。
- **隱藏的選項來源（DataSource）欄位**：`hidden` 欄位（或 `hidden` table 的 column）若設了
  `dataSource`，其 `FIELD` 綁定只能指向同為 `hidden` 的欄位；綁定到顯示中的欄位會被發布檢查
  擋下。原因：隱藏欄位不會被渲染，前端的 DataSource 閘門看不到它，但後端送出時仍會解析；
  依賴的欄位值有問題時，重送者會被後端擋下卻沒有任何欄位可以修。只依賴其他 `hidden`
  欄位、或只用常數綁定都允許。
- **隱藏的 table**：後端仍檢查它的值是合法的 table（必須是列的陣列、每列是物件、欄位 key
  合法）與 `maxRows` 上限；只略過必填、`minRows` 與列內必填欄位。
- **與 `visibleWhen` 並用**：允許，`hidden` 優先（永遠不顯示）。`requiredWhen`
  同理被略過。
- **仍可被引用**：條件式（`visibleWhen` / `requiredWhen` / 流程條件）、webhook 綁定、
  dry-run 範例資料都照常讀得到隱藏欄位。
- **不是權限邊界**：API 回傳的 `formData` 仍然包含這些值，任何能讀案件的人都拿得到。
- **設計器**：欄位設定的「只存不顯示（系統整合用）」；勾選時會一併取消必填，欄位仍列在
  設計器清單中並標示「只存不顯示」。

### 唯讀畫面以「—」取代 placeholder

填寫畫面的欄位沒填值時，輸入框會顯示提示文字：欄位自己的 `placeholder`，沒設就用型別預設
（`text` 是「請輸入文字」、`select` 是「請選擇」等）。

唯讀畫面（案件詳情、列印等）的空白欄位一律顯示「—」，連欄位自己的 `placeholder` 也不顯示：
提示是請人填寫，唯讀時沒有人能填，印出來還會被當成欄位的值；完全空白的格子則看起來像漏了資料。
`datetime` 的「選擇日期／選擇時間」同樣換成「—」。可編輯的欄位維持原本的提示。

唯讀的 `text` 欄位值含換行時改用多行框顯示，高度隨行數增加，最多 8 行，超過就在框內捲動。

### `displayAs: 'link'`：文字欄位以連結呈現

只能設在 `text` / `textarea` 欄位，值只能是 `'link'`（其他型別、其他值、table column
都會被發布檢查擋下）。值仍是字串，條件與驗證完全不變。

唯讀畫面（案件詳情等）才會變成連結，填寫畫面維持一般輸入框。只有下列值會變成連結，
其他一律顯示純文字：

| 值                                  | 呈現                                                 |
| ----------------------------------- | ---------------------------------------------------- |
| `/` 開頭、但不是 `//` 開頭的站內路徑 | 同一分頁開啟                                         |
| `http://` / `https://` 網址         | 新分頁開啟，`rel="noopener noreferrer"`，並附「（另開新分頁）」提示（`title` 與螢幕閱讀器專用文字） |
| `javascript:`、`data:`、`//host`、含空白或控制字元、含反斜線、帶帳號密碼的網址，以及 `/.//host` 這類 dot segment 化簡後變成 `//` 的路徑 | 純文字 |

判斷邏輯在 `libs/bpm-core-react/src/views/forms/renderer/form-field-link.ts`。
設計器欄位設定的「以連結顯示」。

### 資料來源選項的連結（`href`）：從表單直接打開對應的單

```ts
// host 的 DataSource：query 與 resolve 都回同樣的 href
{ value: caseId, label: 'A-0001 出差申請', href: `/cases/${caseId}` }
```

- **畫面**：唯讀畫面（簽核人看的表單、表格裡的欄位）把選到的選項顯示成連結，一律另開新分頁，
  簽到一半的意見不會不見。填寫畫面不變。清單加明細的表格，清單那一格只有文字，點開那一列才是連結。
- **可以用的值**：站內路徑（`/` 開頭）或 `http(s)://` 網址，規則同 `displayAs: 'link'`；其他值當純文字。
- **不影響權限**：連結只是開頁，看不看得到由那一頁自己判斷。`href` 會存進案件的選項快照，看得到案件的
  人都讀得到，**不要放 token 或私密資料**。
- **哪些單可以選**：由資料來源的 `query` 依登入者決定，`resolve` 要用同一套判斷。
- **舊案件**：送出時資料來源還沒回 `href` 的案件沒有連結，選項重新解析後才有。

### 文字標籤（`static_text`）：只顯示、沒有值

```ts
{ fieldKey: 'guide', label: '填寫說明', required: false, type: 'static_text',
  text: '請先閱讀 https://example.com/guide\n有問題請來信 mailto:help@example.com' }
```

- **畫面**：填寫與唯讀畫面都直接顯示 `text`，保留換行。`label` 只是設計器裡的名稱，不會顯示。
- **連結**：`http://`、`https://`、`mailto:` 開頭的網址自動變成連結，前兩種另開新分頁；網址遇到
  空白、中文或全形標點就結束。`mailto:` 只顯示信箱。帶帳號密碼的網址、其他協定、站內路徑、HTML
  都當純文字。判斷邏輯在 `libs/bpm-core-react/src/views/forms/renderer/static-text-segments.ts`。
- **沒有值**：前端不送這個 key，後端收到也會丟掉，所以不會進 `form_data`。
- **發布檢查**：`text` 必填、最多 2000 個字元；不可設必填、隱藏、唯讀、預設值、提示、說明、
  可篩選；不可被條件、運算式、選項來源、webhook 引用，不可當案件主旨，不可由 `SET_FORM_FIELD`
  寫入或由簽核人補填；不是表格的欄位型別。
- **可以設**：`visibleWhen`（符合條件才顯示）、各關的顯示／隱藏（§8）、寬度（預設全寬）。
- **升級順序**：API 與所有前端都升級後才發布用到它的表單；舊 API 會拒絕，舊前端會顯示成空白輸入框。

### 唯讀的 `text` 欄位值含換行

填寫畫面的 `text` 欄位是單行輸入框，打不出換行；但宿主由 service 層寫進 `form_data`
的值可以有換行（例如摘要分兩行）。原生 `<input>` 會把值裡的換行刪掉，所以唯讀畫面若照樣
用輸入框顯示，兩行會黏成一行。

因此唯讀畫面（案件詳情等）遇到含換行（`\n`、`\r\n`、`\r`）的 `text` 值，改用與
`textarea` 欄位相同的唯讀多行框顯示，行數等於值的行數；table 的 `text` column 在唯讀時
也一樣。沒有換行的值、可編輯的欄位、以及 `displayAs: 'link'` 成功變成連結的值，都維持原本的
顯示。欄位型別、`form_data` 的內容與驗證都不變。

### 案件主旨由哪些欄位組成（`uiSchema.caseTitleFieldKeys`）

設計器畫布上方的「案件主旨」，存在 `FormUiSchema.caseTitleFieldKeys`（欄位代號，依選取順序）。
從發起頁送出（與申請人重送）的案件，標題是這些欄位的值用「 - 」接起來，例如
「搬遷 - 台北 - 2026-01-05」；不帶欄位名稱。沒填的、當下因 `visibleWhen` 沒顯示的欄位連同分隔號略過，每個值最多 50 個字，換行改成空白。

- 資料來源欄位寫入選項名稱；前端拿不到名稱時寫儲存值（清單仍用快照換成名稱，通知與 Email 會是儲存值）。
- 沒設定、或選的欄位都沒填：照舊用第一個能當標題的欄位，格式「欄位名稱：值」。
- 不能選：隱藏欄位、表格、人員、組織、附件、日期時間、是／否。發布檢查會擋。
- 欄位改代號時跟著改；欄位刪除或變成不能選的型別時自動移除。
- 送出後才由簽核人或服務節點填的欄位不會補進標題；申請人重送時依當時的值重組。
- 重送與清單辨識系統組的標題時，只有簽核人或服務節點填的欄位、條件顯示欄位可以不在標題裡，其他有值的欄位要完全相符。
- 宿主自建發起頁呼叫 `readFormDataCaseTitle` 前，要先拿掉 `visibleWhen` 沒顯示的欄位值。
- 宿主自己帶標題送出的案件不受影響。已送出的案件用送出時的表單版本，也不受影響。

---

## 8. 節點層級欄位存取（`fieldAccess`）

未設定 `fieldAccess` 的節點行為不變。唯一對所有節點都生效的差異是 `decideTask`：取得 advisory
lock 之後會重讀 task，輸給鎖的那一筆核准現在回 `Task <id> is not pending`（過去用鎖前讀到的舊狀態判斷）。

這一節描述 server 與 shared helper 的行為。案件詳情的補填輸入與 `FormRenderer` 的
`fieldAccess` 見 docs/21 P1／P2，designer 的設定介面見 §2 結尾的說明。

### 8.1 名詞與設定

`fieldAccess` 是 userTask 節點上的清單，每筆 `{ fieldKey, display, fill }`（型別見 §2）。
`display` 為 `SHOW`／`HIDE`；`fill` 為 `NONE`（不補填）、`OPTIONAL`（補填、可留空）、`REQUIRED`（補填、核准前必須有值）。

- **補填欄位**：在任一 userTask 節點被設為 `fill` 不是 `NONE` 的欄位，由流程定義靜態算出
  （`readApproverFilledFieldKeys`）。
- **補填節點**：把某個補填欄位設為 `fill` 不是 `NONE` 的那些節點。同一個欄位在同一條路徑上只能有一個
  補填節點（互斥分支各自一個可以，見 §8.6）。
- **已揭露**：案件在某補填欄位的任一補填節點**建立過非加簽任務**。任務一建立就揭露：財務還在填的時候，
  申請人回頭看已經看得到那塊（唯讀、可能是空的）。
- `fieldKey` 只收頂層欄位。表格整張一起設定：整張表補填時，填的人可以改任何欄、增刪列
  （表格欄級權限不在 V1）。
- **設為補填＝申請人不能填**：終端使用者的送出與重送一律丟棄補填欄位的值（見 §8.4）。
  只有簽核人在核准時能寫。

典型設定：差旅費申請單，區域財務那一關補填 `financeItems`（必填）：

```json
{
  "id": "task_finance",
  "type": "userTask",
  "data": {
    "label": "區域財務",
    "fieldAccess": [
      { "fieldKey": "financeItems", "display": "SHOW", "fill": "REQUIRED" }
    ]
  }
}
```

只要在填寫那一關設「補填」：之前的關還沒揭露、不顯示該欄位；之後的關與申請人回頭看，都是唯讀顯示。

### 8.2 顯示與可補填：由 shared helper 算

`resolveFieldAccess({ definition, fieldKeys, nodeId, isAdhocTask, revealedFieldKeys })` 對每個欄位回
`ResolvedFieldAccess`（`{ visible, editable }`），依序判斷，前者勝：

1. 檢視者在某節點有可處理的**非加簽**任務，且該節點設定有列這個欄位 ⇒ `visible` 為 `display === 'SHOW'`，
   `editable` 為 `fill !== 'NONE'`。
2. 檢視者的任務是加簽任務，且該節點設定有列這個欄位 ⇒ 只取 `display`，`editable` 一律 `false`。
3. 補填欄位、未被第 1／2 點命中：**已揭露 ⇒ 顯示唯讀；未揭露 ⇒ 不顯示**。
4. 一般欄位、未被命中：顯示唯讀（與沒有 `fieldAccess` 時相同）。

- 不看「值是否為空」：host 預填、boolean `false`、預設值都不會讓欄位提早出現。
- 退回後重走（RESTART／FROM_RETURN_POINT）：已揭露狀態不回收，補填值保留並唯讀可見。
  退回重走之後，補填節點之前的關會看到第一輪填的值（唯讀）。
- 申請人、歷程、管理員、已結案案件等「任何一關之外」的檢視，`nodeId` 傳 `null`，只套第 3、4 點。
- 這是**顯示**規則。`display: 'HIDE'` 與表單欄位的 `hidden` 一樣不是權限邊界：查詢結果仍含值。
- 目前 BPM 內建的案件詳情仍以完整 schema 唯讀顯示所有欄位，尚未套用第 3 點。

### 8.3 已揭露怎麼判斷

`readRevealedFieldKeys(definition, nodeIdsWithNonAdhocTask)` 吃的是「建立過非加簽任務的節點 id」。
從活動紀錄算：取 `TASK_CREATED` 的紀錄，且其 `taskId` 對應的 task `isAdhoc === false`，取它的 `nodeId`。

- **不要**用 payload 有沒有 `adhocDirectiveId` 判斷：臨時加簽被拒絕後重開原任務那筆 `TASK_CREATED`
  （payload 帶 `reopenedFromTaskId`）也帶 `adhocDirectiveId`，但原任務若是節點的一般任務，重開的也是，要算進去；
  原任務本身是加簽時，重開的仍是加簽，不算。
- 補填節點被 `entryCondition` 排除，或被閘道略過 ⇒ 沒有建立任務，不揭露、核准時也不驗證
  ＝ 這張單不需要補填。流程後段若要讀該欄位，該補填節點就不能帶 `entryCondition`（見 §8.6，發布檢查會擋）。
- 不用 `TOKEN_ADVANCED` 判斷：節點被抵達就會寫，被跳過的節點也會寫，會把「不適用」與「走過」混在一起。

### 8.4 送出與重送（終端使用者與 host）

**終端使用者**（GraphQL `submitApprovalInstance`／`resubmitApprovalInstance`）：mutation 對 service
帶 `endUserSubmission: true`（放在 `...input` 展開之後，也不在 DTO 裡，client 帶不了）。判斷放在
service，因為 mutation 層沒有流程定義，自己去讀 `currentVersionId` 會與發布競態。

- 送出：把補填欄位的鍵從 `formData` 移除。定義取自案件綁定的範本版本，不是範本目前版本。
- 重送：目前存的 `formData` 有這個鍵 ⇒ 用存的值；沒有 ⇒ 刪掉提交的鍵（發起頁種的 `false`、空列不會存進去）。
- 不拒絕、不比對相等：BPM 發起頁會替每個欄位種預設值，拒絕會讓它全部送不出去。
- 補填欄位在送出／重送**只驗形狀**（表格列形狀、成員值形狀），不驗必填、`minRows`、欄必填：
  這些在補填節點核准時才驗。

**host**（直接呼叫 service，不帶 `endUserSubmission`）：送出可以預填補填欄位；重送時 `formData` 整包替換，
沒帶的鍵會消失，見 §8.7。

BPM 自己的發起頁與重送編輯狀態**不渲染、不驗證、不送出**補填欄位（否則申請人填了會被默默丟掉，
且補填表格的 `minRows` 會擋住發起）。已揭露的補填值在重送編輯狀態不顯示（唯讀檢視不受影響）。

### 8.5 核准時補填（`decideTask`）

`DecideTaskInput` 新增：

- `formDataJson?: string | null`：JSON 物件，鍵為頂層 `fieldKey`，部分更新。「有帶」的判準是不為
  `null`／`undefined`，所以 `'{}'` 也算。
- `expectedFormDataFingerprint?: string | null`：原樣帶回讀案件時拿到的 `ApprovalInstance.formDataFingerprint`
  （server 算的指紋；client 不自己算）。GraphQL mutation 在 `formDataJson` 有帶時必填；service 層（host）
  可省略，省略就不做比對。

引擎行為：

1. 取 advisory lock 後重讀 task。
2. `formDataJson` 只能搭配 `APPROVED`、只能來自非加簽任務，每個鍵必須是**本節點可補填**（`fill` 不是 `NONE`）的欄位。
3. 帶了指紋而與目前 `formData` 不同 ⇒ `ConflictException`（防並行分支或 `SET_FORM_FIELD` 在畫面打開後改過值）。
4. 非加簽任務、`APPROVED`、本節點有任何可補填欄位 ⇒ **一律驗證**（對合併後的資料），不論這次有沒有帶
   `formDataJson`（host 預填了表格、財務什麼都沒改直接核准，也要被擋）：表格列形狀、欄必填、`minRows`、
   成員值形狀，加上本節點 `fill: 'REQUIRED'` 的欄位不得為空。「空」＝`undefined`／`null`／trim 後為空字串／
   空陣列（與送出同語意；`false`、`0` 不算空）。引擎沒有一般欄位的型別檢查（`minimum`／`maxLength`
   是前端提示），這裡也沒有新增。
5. 驗證通過、且有鍵真的變了，才把合併結果**先儲存、同步回 `instance`，再簽章與往下推進**：簽章涵蓋補填值、
   後面的閘道讀得到補填值、補填那關就是最後一關時結案也不會把舊值寫回。
6. `TASK_DECIDED` 的 payload 加 `changedFieldKeys`（排序過的鍵名，**不含值**，沒變更就不加）。不放值：
   host 可能把 `TASK_DECIDED` 原樣推給第三方。沒有新增 `ActivityLogEventType`。

`SEQUENTIAL` 節點每位候選人核准都驗，所以**第一位就必須填**。轉簽、代理、管理員改派的接手者照同一份
節點設定。SLA `ESCALATE`→`TRANSFERRED` 不動表單。

通知：`TASK_ASSIGNED`／`TASK_TRANSFERRED` 的 payload 帶 `hasFillableFields`（非加簽任務、節點有可補填
欄位時為 `true`），讓 host 在推播時改成「開啟案件」而不是一鍵同意。舊通知沒有這個鍵，請當作 `false`。
同一份 payload 在節點開了 `requireApprovalComment` 時另帶 `requireApprovalComment: true`（沒開時不帶這個鍵，
不寫 `false`），內建通知抽屜讀到時把「同意」改成「開啟案件」，到案件頁寫意見。舊通知沒有這個鍵，抽屜仍會顯示
「同意」，這時只靠引擎拒絕（抽屜的同意視窗會顯示錯誤訊息）。

#### 錯誤表一：`decideTask` 新增的拒絕

訊息是穩定契約（host 的 server-to-server 核准會遇到，需要轉譯）。一個請求同時踩到好幾條時，
**不要依賴先回哪一條**（含它們與引擎既有拒絕之間的先後，以及只在 GraphQL mutation 層檢查的那一條）。

| 情境 | 例外 | 訊息 |
| --- | --- | --- |
| 任務已不是待處理（含輸給鎖的並行核准；所有節點都適用） | `ConflictException`（`code: 'TASK_NOT_PENDING'`） | `Task <taskId> is not pending` |
| 這位成員已決定過這筆任務（任務還開著等其他人） | `ConflictException`（`code: 'TASK_ALREADY_DECIDED_BY_MEMBER'`） | `Task <taskId> was already decided by this member` |
| 僅 GraphQL mutation：帶了 `formDataJson` 沒帶 `expectedFormDataFingerprint`（`'{}'` 也算有帶） | `BadRequestException` | `expectedFormDataFingerprint is required when formDataJson is set` |
| `formDataJson` 搭配非 `APPROVED` | `BadRequestException` | `formDataJson can only be sent with an APPROVED decision` |
| `formDataJson` 不是合法 JSON | `BadRequestException` | `JSON.parse` 的錯誤訊息（依 runtime 而定） |
| `formDataJson` 是合法 JSON 但不是物件（陣列、字串、數字、`null`） | `BadRequestException` | `formDataJson must be a JSON object` |
| 加簽任務帶 `formDataJson` | `ForbiddenException` | `Ad-hoc task <taskId> cannot fill in form fields` |
| 有鍵不是本節點可補填的欄位（鍵名依 JSON 物件順序列出） | `ForbiddenException` | `Workflow node <nodeId> does not let approvers fill in: <key>, <key>` |
| `expectedFormDataFingerprint` 與目前 `formData` 的指紋不同 | `ConflictException` | `Approval instance <instanceId> form data changed; refresh and retry` |

`REJECTED` 且沒有填意見的請求，即使同時帶了 `formDataJson`，先收到既有的
`Reject decision comment is required`（`BadRequestException`），不是上表第三列。

#### 錯誤表二：補填節點核准時的驗證（`BadRequestException`）

第 5 點的驗證只丟 `BadRequestException`，依序檢查，**前一類有問題就不檢查後一類**；成員、組織與表格各類的
多筆訊息以 `; ` 串接。訊息沿用送出時的那一套，host 靠自己呼叫的是哪一支 API 分辨來源。

| 檢查 | 訊息 |
| --- | --- |
| 本節點 `fill: 'REQUIRED'` 的非表格補填欄位為空 | `Form data is missing required fields: <label or fieldKey>, …` |
| 成員欄位的值形狀不對 | `formData.<fieldKey> must be a member id`（單選）／`formData.<fieldKey> must be an array of member ids`（多選） |
| 組織欄位的值不是組織單位 id（非空白 uuid 字串） | `formData.<fieldKey> must be an organization unit id` |
| 表格不是列的陣列 | `formData.<fieldKey> must be an array of rows` |
| 列不是物件 | `formData.<fieldKey>[<i>] must be an object` |
| 列裡有不存在的欄 | `formData.<fieldKey>[<i>].<columnKey> is not a table column` |
| 儲存格值不合法 | `formData.<fieldKey>[<i>].<columnKey> is not a valid cell value` |
| 欄必填而儲存格為空 | `formData.<fieldKey>[<i>].<columnKey> is required` |
| 列數不足（`<n>` 為 `minRows`；節點把該表設為 `fill: 'REQUIRED'` 時取 `max(minRows, 1)`；表格沒有值時一律取 `max(minRows, 1)`） | `formData.<fieldKey> must include at least <n> row(s)` |
| 列數超過 `maxRows` | `formData.<fieldKey> must include at most <n> row(s)` |

表格本身設為 `fill: 'REQUIRED'` 時，缺值或空陣列走「列數不足」這一列，不走第一列。

### 8.6 發布檢查

訊息為英文、帶路徑前綴，登記在 `WORKFLOW_LINT_MESSAGES`，zh-TW／en 翻譯在 client 的
`readWorkflowLintMessage`。以下規則**每條都擋發布**。

**只看流程定義**（`lintWorkflowDefinition`）

- 節點仍帶舊鍵 `fieldPermissions`（任何值，含 `[]`）：`legacyFieldPermissions`。這個鍵從未生效，引擎不讀、
  也不自動轉換；已發布版本與案件快照不受影響。designer 提供「移除舊設定」之前，請透過 API 移除後重新設定。
- `fieldAccess` 不是陣列，或有一筆不是物件、`fieldKey` 為空、`display`／`fill` 不是列舉值：只回報形狀那一行，
  該節點的其他欄位存取規則先略過。
- `fieldKey` 重複。
- `fill` 不是 `NONE` 而 `display: 'HIDE'`（`fieldAccessFillHidden`）。
- 補填節點不能用多人決策（`PARALLEL_ALL`／`QUORUM`）。
- 補填節點不能設 `sla.onTimeout: 'AUTO_APPROVE'`（自動核准每次都會被「一律驗證」擋下）。
- 補填節點不能設 `excludeInitiator.whenEmpty: 'SKIP_NODE'`（該關被跳過就沒人補填，案件卻照樣核准；
  要用會指派到別人的選項）。
- `SET_FORM_FIELD` 的 `fieldPath` 第一段是補填欄位。
- 同一個補填欄位的兩個補填節點之間有可達路徑（`approverFilledMultipleFillNodesOnPath`）：後填的會覆寫先填的。
  並行分流（parallelGateway）的兩條分支各自補填同一欄位也算（兩關都會執行）。互斥分支（例如北區、南區財務各走一條）
  不受限，並行 join 之後再分成互斥分支也不受限。

**對照綁定的表單**（發布範本版本時，`validatePublishableVersion`）

- `fieldKey` 必須是表單頂層欄位；`items.price` 這類巢狀路徑以「表單沒有的欄位」擋下。
- 補填欄位在表單層不得設 `required`（`true`）、`requiredWhen`、`visibleWhen`、`readonlyWhen`、
  `readonly`（`true`，一律唯讀）、`hidden`（`true`）、`defaultValue`；每個欄位、每條規則只報一次，不論幾個節點讓它補填。
- 補填欄位不得是選項來源（DataSource）欄位或 `file_upload`；補填欄位是表格時，表格內任何一欄也不得是
  DataSource 欄（decide 不重解選項快照、也不收附件）。
- 節點 `fill: 'REQUIRED'` 的補填欄位不得是 boolean（`false` 是有效答案，會被「為空」檢查擋下）。
- 申請人欄位的 `requiredWhen`／`visibleWhen`／`readonlyWhen` 不得引用補填欄位
  （`applicantRuleReadsApproverFilled`）：送出時補填欄位還是空的，規則只會拿空值比較。
- 簽核節點 DYNAMIC_FORM 的 `formPath` 指向補填欄位時，補填欄位禁止必填，所以這一關的進入條件必須是該欄位「已填寫」
  （見上方「非必填的人員欄位當簽核人」），且要放在補填關卡之後；沒有這個條件一律擋。
  知會節點沒有必填限制，可以讀補填欄位，但要放在補填關卡之後（見下一節）；補填時留空就不會通知任何人。

**條件式不能在補填之前讀補填欄位**（發布時以圖可達性判斷，不依賴 CEL 語意）

終端使用者送出後那個鍵不存在；CEL 讀缺鍵會丟錯，在上一關核准的交易裡丟錯，那張單就卡死。結構化條件不丟錯，
但讀到空值，分流結果沒有意義。所以下列來源若在補填之前就可能被求值而引用補填欄位，發布會被擋：

- 邊的 `condition`（CEL）與結構化的 `conditionFieldKey`；
- 節點的 `entryCondition`、`EXPRESSION` approver resolver、`WEBHOOK` payload、`SET_FORM_FIELD` 的值、
  NOTIFY 通知對象的 `EXPRESSION` 運算式與 `DYNAMIC_FORM` 的 `formPath`（退回重送會保留上一輪補填的值，
  太早讀會通知到上一輪選的人）。補填節點自己的 `entryCondition`／resolver 運算式也算
  （它們在補填之前跑）。

辨識的寫法：`form.x`、`form["x"]`、`formData.x`（含 `form . x` 空白與其後的 `.y`、`[0]`），`has(form.x)`
也算「讀」。有 `entryCondition` 的補填節點可能被跳過，所以**不算「已補填」**。

- 並行 fork 之後 join 再讀，會被保守地擋下（圖看不出每條分支是否都經過補填節點）。請把補填關移到
  fork 之前。
- 補填之後若選填的補填欄位留空，鍵可能不存在，條件式請用 `has(form.x)` 防護（與其他選填欄位相同）。
  `has(form.x)` 擋不掉「補填之前」的讀取，那一類只能改流程。
- 成員委派的 `scopeConditionCel` 不在範本內，這個檢查管不到：引用補填欄位屬已知限制。
- 已知限制：判斷是正則比對，不認得 raw／跳脫字串當鍵（`form[r"x"]`、`form["\x78"]`）與可選選取
  （`form.?x`）；字串字面值剛好寫成 `form.x`、或 `a. form.x` 會被當成讀取（只會更嚴，不會漏擋已認得的寫法）。
- 已知限制：NOTIFY 的 webhook 參數綁定若用 `from.kind === 'FIELD'` 指向補填欄位，而該 NOTIFY 節點在補填節點
  之前就被走到，參數解析為沒有值；參數宣告為必填時，這筆 delivery 會被記成 `FAILED`
  （`workflow-webhook-enqueue.ts` 的 `resolveParameters`）。早讀檢查不看 webhook 綁定。這類參數只綁在
  補填節點**之後**的 NOTIFY 節點。

### 8.7 給 host 的注意

1. **預填補填欄位只能走 service 層。** GraphQL 送出的補填欄位值會被丟棄。
2. **重送前讀回目前 `formData`，保留補填欄位的值。** service 層重送是整包替換，沒帶的鍵會消失。
3. **表格補填是整張可改。** 需要「只填某幾欄」的 host，讀回時用自己的鍵（例如序號）比對列，並檢查
   自己預填的欄位沒有被改。
4. **核准後要抄回值：** 在 `APPROVED` 之後讀 `formData`；`TASK_DECIDED.changedFieldKeys` 只告訴你哪些鍵變了。
5. **server-to-server 核准會遇到 §8.5 的新錯誤。** 需要轉譯；可用 `resolveFieldAccess` 判斷該節點要不要改成
   「開啟案件」，或讀通知 payload 的 `hasFillableFields`。
