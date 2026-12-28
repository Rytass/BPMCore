import {
  FormDefinitionSchema,
  FormFieldDefinition,
  isFormOptionFieldDefinition,
  readFormFieldSelectionMode,
} from './form';
import { describeFormCondition } from './form-command';
import {
  EXPRESSION_USAGE_POINTS,
  ExpressionUsagePoint,
  isExpressionUsagePoint,
} from './expression-usage-point';
import {
  ApproverResolver,
  ApproverResolverFallback,
  DecisionPolicy,
  ExcludeInitiatorConfig,
  ExcludeFormMembersConfig,
  ExcludeNodeActorsConfig,
  OrgManagerChainStart,
  NotificationChannel,
  ReturnBehavior,
  ReturnResubmitStrategy,
  FieldAccessColumnEntry,
  ServiceAction,
  SlaCalendarMode,
  SlaConfig,
  UserTaskNode,
  WorkflowEdge,
  WorkflowEdgeConditionOperator,
  WorkflowExpressionDialect,
  WorkflowNode,
  WorkflowNodeTriggerMode,
  isFallbackCapableApproverResolverType,
  isNotifyRecipientResolverType,
  isOrgManagerChainContinuation,
  isOrgManagerChainSkippingWhenStartReached,
  readOrgManagerChainStartPositionLevel,
  type WorkflowDefinition,
} from './workflow';
import {
  CONDITION_OPERATOR_OPTIONS,
  DEFAULT_MANAGER_RESOLVER,
  DEFAULT_QUORUM_THRESHOLD,
  EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES,
  EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES,
  WORKFLOW_NODE_TYPE_LABELS,
  composeQuorumThreshold,
  composeSlaDuration,
  isExclusiveGatewaySourceEdge,
  readWorkflowDefinitionIssue,
  readDefaultExcludeFormMembersWhenEmpty,
  readConditionField,
  readConditionValueList,
  convertConditionValue,
  shouldConditionOperatorUseValue,
  readFilledEntryCondition,
  readNextConditionOperator,
} from './workflow-graph';
import { readNodeFieldAccess } from './field-access';
import { FIELD_ACCESS_DISPLAYS, FIELD_ACCESS_FILLS } from './field-access-lint';
import {
  FieldAccessMatrixEntry,
  WorkflowCommand,
  WorkflowCommandOptions,
  WorkflowCommandResult,
  WorkflowDesignerState,
  WorkflowMacroCommand,
  applyWorkflowCommand,
  applyWorkflowMacroCommand,
} from './workflow-command';

export type { AnyWorkflowCommand } from './workflow-command';

/**
 * The LLM-facing toolset for the template designer. It exposes every workflow
 * mutation as a provider-agnostic tool (JSON Schema input), plus read-only
 * query tools so the assistant can inspect the graph before acting.
 *
 * The same {@link applyWorkflowCommand} reducer powers both the React UI and
 * this toolset — an LLM driving these tools can do exactly what a user can do
 * on the canvas, node palette, and property form.
 *
 * Usage (Anthropic / AI SDK / OpenAI tool-calling are all compatible):
 *   1. Advertise `WORKFLOW_TOOLSET` to the model as its tools.
 *   2. On each tool call, run `executeWorkflowTool(state, name, input, opts)`.
 *   3. For mutations, persist `result.state`; if `result.effects.layout`, run
 *      dagre layout (in the React controller); return `snapshot` to the model.
 */

/** A minimal JSON Schema object (provider-agnostic tool input contract). */
export type JsonSchema = Readonly<Record<string, unknown>>;

export type WorkflowToolKind = 'mutation' | 'macro' | 'query';

export interface WorkflowTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly kind: WorkflowToolKind;
}

// ── Reusable schema fragments ──────────────────────────────────────────────

const FIELD_ACCESS_COLUMN_FILLS = ['OPTIONAL', 'REQUIRED'] as const;
const NODE_TYPE_ENUM = [
  'userTask',
  'serviceTask',
  'exclusiveGateway',
  'endEvent',
] as const;
const TRIGGER_MODE_ENUM: readonly WorkflowNodeTriggerMode[] = ['AND', 'OR'];
const RESUBMIT_STRATEGY_ENUM: readonly ReturnResubmitStrategy[] = [
  'FROM_RETURN_POINT',
  'RESTART',
];
const RETURN_TARGET_ENUM = [
  'INITIATOR',
  'PREVIOUS',
  'LAST_APPROVED',
  'ANY',
] as const;
const STAGE_NOTIFICATION_ENUM = ['DEFAULT', 'IN_APP', 'IN_APP_EMAIL'] as const;
const STAGE_NOTIFICATION_CHANNELS: Readonly<
  Record<
    (typeof STAGE_NOTIFICATION_ENUM)[number],
    readonly NotificationChannel[] | null
  >
> = {
  DEFAULT: null,
  IN_APP: ['IN_APP'],
  IN_APP_EMAIL: ['IN_APP', 'EMAIL'],
};
const CONDITION_OPERATOR_ENUM: readonly WorkflowEdgeConditionOperator[] =
  CONDITION_OPERATOR_OPTIONS.map((option) => option.id);
const SLA_CALENDAR_MODE_ENUM: readonly SlaCalendarMode[] = [
  'CALENDAR',
  'BUSINESS_DAY',
];
const SLA_TIMEOUT_ACTION_ENUM: readonly SlaConfig['onTimeout'][] = [
  'REMIND',
  'AUTO_APPROVE',
  'ESCALATE',
  'TERMINATE_INSTANCE',
];
const SLA_DURATION_UNIT_ENUM = ['DAY', 'HOUR'] as const;

/**
 * Mirrors `DECISION_POLICY_OPTIONS` in the designer's property form: this
 * toolset's contract is parity with what a user can do on that form.
 */
const DECISION_POLICY_TYPE_ENUM = [
  'SINGLE',
  'PARALLEL_ANY',
  'PARALLEL_ALL',
  'SEQUENTIAL',
  'QUORUM',
] as const;
const QUORUM_THRESHOLD_TYPE_ENUM = ['COUNT', 'PERCENTAGE'] as const;

const APPROVER_RESOLVER_SCHEMA: JsonSchema = {
  description:
    '簽核人員解析策略，以 type 區分。DIRECT: { type, memberIds[] }；POSITION: { type, positionId, limitToInitiatorOrgUnitScope? }（limitToInitiatorOrgUnitScope 為 true 時只取職位歸屬落在案件送件歸屬範圍內的持有人；送件沒帶範圍時走到這關會報錯，不會取全部持有人。畫面上叫「限送件歸屬範圍」；系統端沒有開啟送件歸屬範圍時不能設為 true，工具會回傳原因。改寫簽核人或收件人時，原本和新的都是 POSITION、又沒帶這個 key，就沿用原有的設定，要取消請傳 false）；' +
    'ORG_UNIT_MEMBER: { type, orgUnitId, includeDescendants? }；ORG_UNIT_POSITION: { type, orgUnitId, positionId, includeDescendants? }；' +
    'ORG_MANAGER: { type, baseFromInitiator, levelsUp, fallback? }；' +
    'ORG_MANAGER_CHAIN: { type, minPositionLevel, startFrom?, startPositionLevel?, skipWhenStartReached?, fallback? }（沿主管鏈往上簽到職等 minPositionLevel 為止，需全部同意；決策方式請用 SEQUENTIAL 由近到遠依序簽，或 PARALLEL_ALL 同時簽。' +
    "startFrom 決定鏈從誰的主管開始爬，省略＝從發起人：{ type: 'INITIATOR' }、{ type: 'FORM_MEMBER', formPath }（表單上「人員選擇」單選欄位選的人）、{ type: 'NODE_ACTOR', nodeIds[] }（前面指定關卡實際簽核的那一位）、{ type: 'CHAIN_CONTINUATION', nodeId }（接續前面另一段主管鏈：只簽比那一段實際已簽到的職等更高的主管，那一段已簽到本關的 minPositionLevel 時本關整關略過；那一段須是同樣沿主管鏈簽核、從發起人或前面關卡簽核者起算、一定會走到的上游關卡，且本關的 minPositionLevel 要高於它）；起點本人不在鏈上，從他的直屬主管開始；知會節點只能從發起人開始。" +
    'skipWhenStartReached 為 true 時，起點本人的職等已達 minPositionLevel 就整關略過（不能與 CHAIN_CONTINUATION 並用，知會節點不能用；這種可能被略過的關卡不能有簽核人補填的欄位）。' +
    "startPositionLevel 為起始職等，職等低於它的主管穿過不簽、第一位達到的主管才開始簽，省略＝第一位有職等的主管就開始簽，不可高於 minPositionLevel。改寫簽核人時，若沒有帶 startFrom／startPositionLevel／skipWhenStartReached 這三個 key，會沿用節點原有的設定；要改回從發起人起算請傳 startFrom: { type: 'INITIATOR' } 或 null，要清掉起始職等請傳 startPositionLevel: null，要取消略過請傳 skipWhenStartReached: false 或 null。" +
    '只有真的互斥時才不沿用：這次傳 CHAIN_CONTINUATION 起點就不沿用原有的 skipWhenStartReached；這次傳 skipWhenStartReached: true 而節點原本是接續起點，就不沿用原有的起點（改回從發起人起算，節點摘要會顯示主管鏈起點=發起人））；ORG_UNIT_MANAGER: { type, orgUnitId, fallback? }；' +
    "fallback（無主管時的改派）可為 { type: 'NONE' }（預設，停止流程）、{ type: 'DIRECT', memberId, allowInitiatorSelfApproval? }（改派固定會員）、或 { type: 'POSITION', positionId, allowInitiatorSelfApproval?, limitToInitiatorOrgUnitScope? }（改派給該職位目前的有效成員，多人時全部成為簽核人；limitToInitiatorOrgUnitScope 同 POSITION 來源，沿用規則也相同）；" +
    'DYNAMIC_FORM: { type, formPath }（formPath 指向表單上的「人員選擇」欄位，直接由欄位裡的人簽；欄位須是必填且不會被隱藏；簽核關卡要用非必填欄位時，這一關的進入條件必須剛好是該欄位「已填寫」的運算式（list_form_fields 的 filledCondition，原樣貼上），空白就略過這一關，FORM_MEMBER_MANAGER 與 startFrom FORM_MEMBER 同此規則。用在知會節點時可以是非必填欄位，空白就不通知任何人，但不能是可能被隱藏、或由後面關卡才補填的欄位）；EXPRESSION: { type, expression }；' +
    'INITIATOR: { type }（申請人本人；代送的單仍是申請人，不是代送的人。不能與「申請人不可自簽」excludeInitiator 並用；知會節點也能用）；' +
    'FORM_ORG_UNIT_MANAGER: { type, formPath, preferClosestOrgUnit?, fallback? }（formPath 指向表單上的「組織選擇」欄位，簽該組織的主管）；' +
    'FORM_MEMBER_MANAGER: { type, formPath, levelsUp, preferClosestOrgUnit?, fallback? }（formPath 指向表單上的「人員選擇」單選欄位，簽該成員往上 levelsUp 層的主管）；' +
    'NODE_ACTOR: { type, nodeIds[] }（簽核人是前面指定簽核關卡實際簽核的人，nodeIds 為那些關卡的節點 id；複選多個關卡時只取最近實際走到的那一關的簽核人，不是全部關卡的簽核人）；' +
    'NODE_ACTOR_MANAGER: { type, nodeIds[], levelsUp, preferClosestOrgUnit?, fallback? }（前面指定關卡實際簽核的人往上 levelsUp 層的主管）。FORM_ORG_UNIT_MANAGER／FORM_MEMBER_MANAGER／NODE_ACTOR_MANAGER 的 fallback 規則同上，NODE_ACTOR 沒有 fallback；這四種來源必填的 formPath／nodeIds 缺漏時不會被改成直屬主管，而是保留為未完成的設定，validate_workflow 會回報；知會節點的收件人也能用這四種來源，規則與簽核節點相同（知會節點用 FORM_MEMBER_MANAGER／FORM_ORG_UNIT_MANAGER 時表單欄位須是必填且不會被隱藏、前面關卡須是每條路徑都會經過、一定有人簽核的簽核關卡），不符時發布檢查會回報（validate_workflow 只回報結構問題：缺 formPath／nodeIds、levelsUp 無效、fallback 空白；表單欄位與前面關卡的規則只有發布檢查會擋）。',
  properties: {
    type: {
      enum: [
        'DIRECT',
        'POSITION',
        'ORG_UNIT_MEMBER',
        'ORG_UNIT_POSITION',
        'ORG_MANAGER',
        'ORG_MANAGER_CHAIN',
        'ORG_UNIT_MANAGER',
        'DYNAMIC_FORM',
        'EXPRESSION',
        'INITIATOR',
        'FORM_ORG_UNIT_MANAGER',
        'FORM_MEMBER_MANAGER',
        'NODE_ACTOR',
        'NODE_ACTOR_MANAGER',
      ],
      type: 'string',
    },
  },
  required: ['type'],
  type: 'object',
};

const SERVICE_ACTION_SCHEMA: JsonSchema = {
  description:
    '系統節點動作，以 type 區分。NOTIFY: { type, channels[], recipients(ApproverResolver), template? }；' +
    'WEBHOOK: { type, url, payload? }（headers 不支援）；SET_FORM_FIELD: { type, fieldPath, value }（value 是運算式，寫入前會檢查；字串要加引號）。channels 只有 IN_APP、EMAIL。WEBHOOK 缺 url、SET_FORM_FIELD 缺 fieldPath 或 value、資料不全時，會被改成預設站內通知，不會報錯。',
  properties: {
    type: { enum: ['NOTIFY', 'WEBHOOK', 'SET_FORM_FIELD'], type: 'string' },
  },
  required: ['type'],
  type: 'object',
};

function objectSchema(
  properties: Readonly<Record<string, JsonSchema>>,
  required: readonly string[],
): JsonSchema {
  return { additionalProperties: false, properties, required, type: 'object' };
}

// ── Tool catalog ───────────────────────────────────────────────────────────

export const WORKFLOW_TOOLSET: readonly WorkflowTool[] = [
  {
    name: 'add_node',
    description:
      '在流程中新增一個節點（簽核/系統/條件分流/結束）。可選擇插入錨點：anchorEdgeId 會把節點插入該連線中間；anchorAfterNodeId 會接在該節點之後；皆未指定時沿用目前選取的節點；沒有選取時節點只會加進流程、不會連線，要再用 connect_edge 接上。endEvent（結束）用在符合條件就提早結案：錨點用條件分流節點會多一條分支接到它（再設條件），用分流的某條連線會讓那條分支改接到它；新的結束節點預設以拒絕結案，用 set_end_state 改。',
    inputSchema: objectSchema(
      {
        nodeType: { enum: [...NODE_TYPE_ENUM], type: 'string' },
        anchorEdgeId: { type: ['string', 'null'] },
        anchorAfterNodeId: { type: ['string', 'null'] },
      },
      ['nodeType'],
    ),
    kind: 'mutation',
  },
  {
    name: 'rename_node',
    description: '修改節點顯示名稱。',
    inputSchema: objectSchema(
      { nodeId: { type: 'string' }, label: { type: 'string' } },
      ['nodeId', 'label'],
    ),
    kind: 'mutation',
  },
  {
    name: 'delete_node',
    description: '刪除節點及其相連的連線（開始節點與最後一個結束節點不可刪除）。',
    inputSchema: objectSchema({ nodeId: { type: 'string' } }, ['nodeId']),
    kind: 'mutation',
  },
  {
    name: 'set_node_trigger_mode',
    description:
      '設定節點觸發模式：AND=所有前置完成才觸發；OR=任一前置完成即觸發（僅多重輸入時有意義）。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        triggerMode: { enum: [...TRIGGER_MODE_ENUM], type: 'string' },
      },
      ['nodeId', 'triggerMode'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_approver',
    description:
      '設定簽核節點的簽核人員。approverResolver 可省略或不完整 —— 此時預設為「直屬主管」（ORG_MANAGER，往上 1 層）；例外：FORM_MEMBER_MANAGER／FORM_ORG_UNIT_MANAGER／NODE_ACTOR／NODE_ACTOR_MANAGER 缺 formPath／nodeIds、ORG_MANAGER_CHAIN 缺 minPositionLevel 時會保留該類型、不會改成直屬主管，validate_workflow 會回報缺漏欄位（自行編造的類型名稱仍會變成直屬主管）。' +
      '原有的決策政策會保留；若新的 approverResolver 沒有 fallback 欄位，原有的無主管時備援也會保留（要清除請明確傳入 fallback.type 為 NONE）。' +
      '只有當新的簽核人員人數已撐不住原本的 QUORUM 門檻（那樣這一關將永遠無法通過）時，' +
      '才會自動重設為 SINGLE（單人簽核）。若發生重設，請主動告知使用者，並視需要用 ' +
      'set_user_task_decision_policy 協助重新設定一個合理的門檻；這項檢查只對 DIRECT 搭配 COUNT 門檻算得出來。' +
      '另外，換成 ORG_MANAGER_CHAIN 時，若原決策方式不是 SEQUENTIAL 或 PARALLEL_ALL，會自動改成 SEQUENTIAL，同樣要告知使用者。',
    inputSchema: objectSchema(
      { nodeId: { type: 'string' }, approverResolver: APPROVER_RESOLVER_SCHEMA },
      ['nodeId'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_decision_policy',
    description:
      '設定簽核節點的決策政策，也就是這一關解析出來的簽核者要有幾個人同意才算通過。' +
      'SINGLE=單人簽核；PARALLEL_ANY=任一人同意即通過；PARALLEL_ALL=全部同意才通過（所有人同時收到待辦）；' +
      'SEQUENTIAL=依序簽核，依候選簽核人的順序一次只開放一位，前一位核准後才輪到下一位，全部核准才通過；' +
      'QUORUM=達到指定門檻，此時需一併提供 threshold 與 thresholdType（省略時用 COUNT、2）。' +
      'thresholdType=COUNT 時 threshold 是同意人數；=PERCENTAGE 時是佔簽核者總數的百分比（換算人數無條件進位，上限 100）。' +
      '門檻若超過該節點實際簽核者人數，這一關將永遠無法通過 —— 設定 COUNT 門檻前請先確認簽核人員數量。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        type: { enum: [...DECISION_POLICY_TYPE_ENUM], type: 'string' },
        threshold: { type: 'number' },
        thresholdType: {
          enum: [...QUORUM_THRESHOLD_TYPE_ENUM],
          type: 'string',
        },
      },
      ['nodeId', 'type'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_options',
    description:
      '設定簽核節點的選項開關與描述：是否允許拒絕（結束案件，allowReject）／轉派給其他人（allowTransfer）／加簽（allowAddSigner），以及節點描述。只更新有提供的欄位。退回的開關與可退回到哪裡另用 set_user_task_allow_return、set_user_task_return_allowed_targets。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        allowReject: { type: 'boolean' },
        allowTransfer: { type: 'boolean' },
        allowAddSigner: { type: 'boolean' },
        description: { type: 'string' },
      },
      ['nodeId'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_allow_return',
    description:
      '設定簽核關卡是否允許退回（畫面上簽核關卡「退回與權限」的「允許退回」）。false=簽核人在這一關不能退回；true=可以退回，退回到哪裡用 set_user_task_return_allowed_targets 設定。',
    inputSchema: objectSchema(
      {
        allowReturn: { type: 'boolean' },
        nodeId: { type: 'string' },
      },
      ['nodeId', 'allowReturn'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_return_allowed_targets',
    description:
      '設定簽核關卡退回時可以退到哪裡（畫面上的「可退回到」）：INITIATOR=退回申請人；PREVIOUS=退回上一個節點；LAST_APPROVED=退回最近一位同意的關卡（被跳過或自動核准的關卡不算，都沒有人同意過就退回申請人）；ANY=由簽核者選擇（申請人或這一關之前的簽核節點）。只有該關已允許退回（set_user_task_allow_return）才能設定，和畫面一致；退回後重送的方式、退回是否必填意見另用 set_user_task_return_resubmit_strategy、set_user_task_return_require_comment。',
    inputSchema: objectSchema(
      {
        allowedTargets: { enum: [...RETURN_TARGET_ENUM], type: 'string' },
        nodeId: { type: 'string' },
      },
      ['nodeId', 'allowedTargets'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_notification',
    description:
      '設定簽核關卡通知簽核人的方式（畫面上簽核關卡「進階」的「通知方式」）：DEFAULT=依系統設定；IN_APP=只發站內通知；IN_APP_EMAIL=站內通知和 Email。Email 需要系統端有開啟才會寄出。使用者沒提到時不要主動改。',
    inputSchema: objectSchema(
      {
        mode: { enum: [...STAGE_NOTIFICATION_ENUM], type: 'string' },
        nodeId: { type: 'string' },
      },
      ['nodeId', 'mode'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_node_entry_condition',
    description:
      '設定簽核關卡或系統節點的進入條件（畫面上節點「進階」分頁的「進入條件」）：條件不成立時略過這一關，空字串＝清除條件、一律執行。condition 是 CEL 運算式，寫入前依規則先用 get_expression_catalog（usagePoint=ENTRY_CONDITION）取得可用的欄位與函式，再用 preview_expression（usagePoint=ENTRY_CONDITION）檢查（LINT）；寫入時系統會再檢查一次，有 ERROR 會拒絕。表單欄位須已儲存（先 save_draft）。寫入後用 validate_workflow 看有沒有不允許略過的關卡等問題。',
    inputSchema: objectSchema(
      {
        condition: { type: 'string' },
        nodeId: { type: 'string' },
      },
      ['nodeId', 'condition'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_return_resubmit_strategy',
    description:
      '設定簽核節點退回後的重送策略：RESTART=從頭重跑；FROM_RETURN_POINT=回到退回節點。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        resubmitStrategy: { enum: [...RESUBMIT_STRATEGY_ENUM], type: 'string' },
      },
      ['nodeId', 'resubmitStrategy'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_return_require_comment',
    description:
      '設定簽核節點退回時是否必須填寫意見。true=退回一定要填意見，未填會被引擎擋下；false=可留空。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        requireComment: { type: 'boolean' },
      },
      ['nodeId', 'requireComment'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_require_approval_comment',
    description:
      '設定簽核節點核准（同意）時是否必須填寫意見。true=簽核人按同意一定要填意見，未填會被引擎擋下；false=可留空（預設）。只針對人工核准，逾時自動同意不受影響。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        requireApprovalComment: { type: 'boolean' },
      },
      ['nodeId', 'requireApprovalComment'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_sla',
    description:
      '設定簽核節點的時效與逾時處理。每次呼叫都會用你給的欄位整組取代原有時效，沒給的欄位用預設（期限 2 日、日曆日、逾時=REMIND 提醒、不預警）；只想改其中一項時，要連同其他欄位的原值一起傳（原值見 get_workflow_snapshot）。enabled=false 會移除整組時效設定。期限以「數量 + 單位」表示（DAY 日 / HOUR 小時），不接受 ISO duration 字串。' +
      'calendar=BUSINESS_DAY 時「日」會跳過非工作日（由 host 注入的行事曆決定，含國定假日與補班日），僅在 durationUnit=DAY 時有意義。' +
      'onTimeout=ESCALATE 時可用 escalateLevelsUp 指定往上幾層主管。warningAt 為預警比例，必須大於 0 且小於 1，否則整個呼叫會失敗。' +
      'AUTO_APPROVE（自動核准）、ESCALATE（升級主管）、TERMINATE_INSTANCE（終止案件）都可以設定，但要執行逾期掃描的系統端有開啟才會執行，否則逾期只會提醒。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        enabled: { type: 'boolean' },
        durationValue: { type: 'number' },
        durationUnit: { enum: [...SLA_DURATION_UNIT_ENUM], type: 'string' },
        calendar: { enum: [...SLA_CALENDAR_MODE_ENUM], type: 'string' },
        onTimeout: { enum: [...SLA_TIMEOUT_ACTION_ENUM], type: 'string' },
        escalateLevelsUp: { type: 'number' },
        warningAt: { type: 'number' },
      },
      ['nodeId'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_exclude_initiator',
    description:
      '設定簽核節點的「申請人不可自簽」（職責分離）。enabled=true 時，申請人本人（含其代理人）不會成為此關的簽核人，也不能被轉簽或加簽到此關；enabled=false 會移除此設定。簽核人是申請人本人（INITIATOR）的關卡不可開啟。' +
      'whenEmpty 為排除後沒有任何簽核人時的處理：INITIATOR_MANAGER=改由申請人的直屬主管簽核（預設）；SKIP_NODE=跳過此關；FAIL=停止流程並提示。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        enabled: { type: 'boolean' },
        whenEmpty: {
          enum: [...EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES],
          type: 'string',
        },
      },
      ['nodeId', 'enabled'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_exclude_node_actors',
    description:
      '設定簽核節點的「不可與前關同一人」（關卡之間的職責分離，例如信管審核與會計審核不能是同一人；臨時加簽、會簽的同意者不在此限）。enabled=true 時，實際簽核過 nodeIds 所列前面關卡的人（含其代理人）不會成為此關的簽核人，也不能被轉簽或加簽到此關；enabled=false 會移除此設定。' +
      'nodeIds 為前面的簽核節點 id，不可是本節點自己；每一個都必須是每條路徑都會經過的關卡，發布時會檢查。前面的關卡預設必須一定有人實際簽核（沒有進入條件、不可略過、沒有逾時自動核准），否則發布會擋下並說明；系統設定允許時，也可以選有進入條件、可略過、會逾時自動核准的關卡：那一關最近一次被跳過、或沒有人實際核准時，它不排除任何人；退回後沒有重跑的關卡（退回到它與本關之間的關卡，或從退回點繼續），沿用它最近一次的結果：有人簽就排除那個人，被跳過就仍不排除任何人。不在每條路徑上的前面關卡不支援，請把那一關留在主線上、改設進入條件，或改用分流把兩關放在同一條路線上；平行分支上的前面關卡也不支援，要改成先後串接。' +
      'whenEmpty 為排除後沒有任何簽核人時的處理：FAIL=停止流程並提示（預設）；INITIATOR_MANAGER=改由申請人的直屬主管簽核；SKIP_NODE=跳過此關。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        enabled: { type: 'boolean' },
        nodeIds: { items: { type: 'string' }, type: 'array' },
        whenEmpty: {
          enum: [...EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES],
          type: 'string',
        },
      },
      ['nodeId', 'enabled'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_user_task_exclude_form_members',
    description:
      '設定簽核節點的「表單中的人員不可簽核」（申請的對象剛好是這一關的簽核人時，不能自己簽，例如異動單上被異動的人是部門主管）。enabled=true 時，表單上 formPaths 所列人員欄位選到的人（含其代理人）不會成為此關的簽核人，也不能被轉簽或加簽到此關；enabled=false 會移除此設定。' +
      'formPaths 為表單上「人員選擇」欄位的 fieldKey（單選或多選皆可），至少一個、不可重複；欄位可以選填、可以有條件顯示，沒填或沒顯示時不排除任何人；不可用只存不顯示的欄位，發布時會檢查。簽核人取自同一個欄位時，whenEmpty 不可用 FAIL 或 SKIP_NODE。' +
      'whenEmpty 為排除後沒有任何簽核人時的處理：EXCLUDED_APPROVER_MANAGER=改由被排除的那位簽核人的直屬主管簽核（不是申請人的主管；預設）；FAIL=停止流程並提示（接續前一段主管鏈的關卡只能用這個或 SKIP_NODE，預設為這個）；SKIP_NODE=跳過此關（簽核人需要填寫欄位的關卡不可使用）。簽核來源不是部門主管時，直屬主管是照那個人自己的任職往上找，他若任職在自己管的單位底下，可能找到他的下屬，請提醒使用者確認。' +
      'ORG_MANAGER_CHAIN 搭配 SKIP_NODE 時，鏈上其他主管簽完就算通過，可能未達指定職等，也請提醒使用者。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        enabled: { type: 'boolean' },
        formPaths: { items: { type: 'string' }, type: 'array' },
        whenEmpty: {
          enum: [...EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES],
          type: 'string',
        },
      },
      ['nodeId', 'enabled'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_service_action',
    description:
      '設定系統節點的動作（NOTIFY 知會 / WEBHOOK / SET_FORM_FIELD）。NOTIFY 會整組取代（Webhook 除外）：只改其中一項時，channels、recipients、template 都要帶回原值。template 是知會節點的「通知內容」，可用 {{instanceTitle}} 帶入案件標題，省略就用預設文字；channels 含 EMAIL 時，系統端有開啟才會寄出。',
    inputSchema: objectSchema(
      { nodeId: { type: 'string' }, action: SERVICE_ACTION_SCHEMA },
      ['nodeId', 'action'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_end_state',
    description:
      '設定結束節點的結案結果：APPROVED=核准；REJECTED=拒絕。流程只有一個結束節點時設成 REJECTED，所有案件都會以拒絕結案，除非使用者明確要求，否則不要這樣設。',
    inputSchema: objectSchema(
      {
        nodeId: { type: 'string' },
        endState: { enum: ['APPROVED', 'REJECTED'], type: 'string' },
      },
      ['nodeId', 'endState'],
    ),
    kind: 'mutation',
  },
  {
    name: 'connect_edge',
    description:
      '在兩個節點之間建立連線（source → target）。若 source 不可輸出或 target 不可輸入則拒絕。',
    inputSchema: objectSchema(
      { source: { type: 'string' }, target: { type: 'string' } },
      ['source', 'target'],
    ),
    kind: 'mutation',
  },
  {
    name: 'delete_edge',
    description: '刪除一條連線。',
    inputSchema: objectSchema({ edgeId: { type: 'string' } }, ['edgeId']),
    kind: 'mutation',
  },
  {
    name: 'set_edge_condition',
    description:
      '設定條件分流輸出連線的條件（依綁定表單欄位）。fieldKey 不存在或還沒有表單時不會報錯，而是把條件清空；運算子不適用該欄位型別、或選項值不在選項裡時，會被改成該欄位的預設運算子或第一個選項；呼叫後要看回傳 snapshot 的條件確認寫對了。fieldKey 為表單欄位、operator 為比較運算子、value 為比較值；系統會自動編譯為 CEL 條件並產生標籤。多選欄位（核取方塊，或多選模式的下拉）的值是清單，EQUALS 代表「包含」該選項、NOT_EQUALS 代表「不包含」，CONTAINS_ANY 代表「包含任一個」（要比對的選項值放 values 陣列，不要放 value；用在不是多選的欄位、或有值不在選項裡時會報錯，不會寫入）；組織選擇（org_unit）欄位的值是一個組織 id：EQUALS／NOT_EQUALS 的 value 放一個 id，CONTAINS_ANY 代表「屬於任一個」（id 放 values 陣列）；只比對列出的組織，不含下層；id 要先用 list_org_units 查，查不到的會報錯、不寫入；IS_FILLED／IS_EMPTY 代表有／沒有勾選任何選項。需先綁定表單。',
    inputSchema: objectSchema(
      {
        edgeId: { type: 'string' },
        fieldKey: { type: ['string', 'null'] },
        operator: { enum: [...CONDITION_OPERATOR_ENUM, null], type: ['string', 'null'] },
        value: { type: ['string', 'null'] },
        values: { items: { type: 'string' }, type: 'array' },
      },
      ['edgeId'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_edge_default',
    description:
      '將條件分流的某條輸出連線設為（或取消）預設路徑；設為預設時會自動取消同源其他連線的預設。',
    inputSchema: objectSchema(
      { edgeId: { type: 'string' }, isDefault: { type: 'boolean' } },
      ['edgeId', 'isDefault'],
    ),
    kind: 'mutation',
  },
  {
    name: 'set_field_access_matrix',
    description:
      '設定簽核節點的「欄位顯示與補填」。nodeIds 列出這次要改寫的簽核節點，只有它們會被改寫，其他節點的設定不變。' +
      '欄位補填可以只開放表格的部分欄位：entry 帶 columns（每筆 columnKey＋fill=OPTIONAL 或 REQUIRED），表格列數不變，只有列出的欄可補填。' +
      '每個列在 nodeIds 的節點，設定會換成 entries 裡屬於它的那幾筆：要保留的既有設定（見 get_workflow_snapshot 的「欄位設定」）也必須一併傳入，沒有任何一筆的節點會清空設定。entries 的 nodeId 必須在 nodeIds 裡。' +
      'display：SHOW=顯示、HIDE=在這一關的畫面上隱藏。fill：NONE=不補填、OPTIONAL=這一關的簽核人可補填（選填）、REQUIRED=必須補填才能核准。fill 不是 NONE 時 display 必須是 SHOW（寫入時不檢查，發布檢查才會擋下）。' +
      '隱藏只影響畫面，不是權限：資料查詢仍拿得到值，不能拿來保密。同一個欄位不要讓同一條路徑上的兩個關卡都補填；補填節點不能是全部同意（PARALLEL_ALL）或達到指定門檻（QUORUM）、逾時自動核准、排除申請人後跳過此關，或主管鏈起點已達職等就整關略過。' +
      '在模板工作區裡這個工具不會直接寫入：只會在欄位權限矩陣顯示預覽，使用者按「套用」後才生效，不要重複呼叫。',
    inputSchema: objectSchema(
      {
        entries: {
          items: objectSchema(
            {
              display: { enum: [...FIELD_ACCESS_DISPLAYS], type: 'string' },
              fieldKey: { type: 'string' },
              columns: {
                items: objectSchema(
                  {
                    columnKey: { type: 'string' },
                    fill: {
                      enum: [...FIELD_ACCESS_COLUMN_FILLS],
                      type: 'string',
                    },
                  },
                  ['columnKey', 'fill'],
                ),
                type: 'array',
              },
              fill: { enum: [...FIELD_ACCESS_FILLS], type: 'string' },
              nodeId: { type: 'string' },
            },
            ['nodeId', 'fieldKey', 'display', 'fill'],
          ),
          type: 'array',
        },
        nodeIds: { items: { type: 'string' }, type: 'array' },
      },
      ['nodeIds', 'entries'],
    ),
    kind: 'mutation',
  },
  {
    name: 'remove_legacy_field_permissions',
    description:
      '移除簽核節點上已停用的舊欄位權限設定（fieldPermissions）。舊設定從未生效，不會轉換成新的欄位設定；含舊設定的流程無法發布。',
    inputSchema: objectSchema({ nodeId: { type: 'string' } }, ['nodeId']),
    kind: 'mutation',
  },
  {
    name: 'set_initiator_policy_cel',
    description:
      '直接設定發起人政策的 CEL 條件式（傳 null 代表清除/不限制）。寫入前系統會先做 LINT，未通過就不寫入；請先用 preview_expression（usagePoint: INITIATOR_POLICY）確認。',
    inputSchema: objectSchema({ cel: { type: ['string', 'null'] } }, ['cel']),
    kind: 'mutation',
  },
  {
    name: 'auto_layout',
    description: '對整個流程套用自動排版（由前端 dagre 重新計算節點座標）。',
    inputSchema: objectSchema({}, []),
    kind: 'mutation',
  },
  // ── Macros ──
  {
    name: 'insert_approval_step',
    description:
      '高階：新增一個簽核關卡。approverResolver 可省略 —— 省略或資料不全時，預設為「直屬主管」（ORG_MANAGER，從申請人往上 1 層），不需要真實會員 id（例外：FORM_MEMBER_MANAGER／FORM_ORG_UNIT_MANAGER／NODE_ACTOR／NODE_ACTOR_MANAGER 缺 formPath／nodeIds、ORG_MANAGER_CHAIN 缺 minPositionLevel 時保留該類型，validate_workflow 會回報缺漏欄位；自行編造的類型名稱仍會變成直屬主管）。畫初稿時建議直接省略簽核人、先把流程結構建出來。',
    inputSchema: objectSchema(
      {
        approverResolver: APPROVER_RESOLVER_SCHEMA,
        label: { type: 'string' },
        anchorEdgeId: { type: ['string', 'null'] },
        anchorAfterNodeId: { type: ['string', 'null'] },
      },
      [],
    ),
    kind: 'macro',
  },
  {
    name: 'insert_notification',
    description:
      '高階：新增一個系統通知關卡（通知節點是流程旁邊的終點分支，不能再往下接線；依連線插入時原連線保留，不會串在主線中間）。action 可省略 —— 省略或資料不全時，預設為站內通知（NOTIFY / IN_APP / 收件者為直屬主管）。',
    inputSchema: objectSchema(
      {
        action: SERVICE_ACTION_SCHEMA,
        label: { type: 'string' },
        anchorEdgeId: { type: ['string', 'null'] },
        anchorAfterNodeId: { type: ['string', 'null'] },
      },
      [],
    ),
    kind: 'macro',
  },
  {
    name: 'insert_conditional_branch',
    description: '高階：新增一個條件分流節點（可選 label 與插入錨點）。',
    inputSchema: objectSchema(
      {
        label: { type: 'string' },
        anchorEdgeId: { type: ['string', 'null'] },
        anchorAfterNodeId: { type: ['string', 'null'] },
      },
      [],
    ),
    kind: 'macro',
  },
  // ── Queries ──
  {
    name: 'get_workflow_snapshot',
    description:
      '讀取目前流程的精簡快照：所有節點、連線、選取狀態、表單綁定、發起人政策、以及驗證問題。動作前應先呼叫以了解現況。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'describe_node_types',
    description: '取得可用節點型別與其資料結構說明。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'list_form_fields',
    description:
      '列出目前綁定表單的欄位，供設定條件分流條件與簽核人來源時參考：fieldKey、型別（type）、標籤、必填、是否隱藏（hidden）、顯示條件摘要（visibility，沒有條件為 null）；單選／下拉／自動完成／複選欄位另有 selection（single＝單選、multiple＝複選）與 options（value 是存的值、label 是畫面文字；選項來自資料來源時沒有 options、optionsFromDataSource 為 true）；人員選擇（member）與組織選擇（org_unit）欄位另有 flowUse，說明可用在哪種簽核人來源，formPath 填 fieldKey；非必填且不會被隱藏的人員選擇欄位另有 filledCondition，是「已填寫」的運算式，簽核關卡要用這個欄位時把它原樣設成該關的進入條件。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'validate_workflow',
    description: '檢查目前流程設定是否完整，回傳問題描述（無問題則為 null）。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'list_org_units',
    description:
      '列出組織單位（id、名稱），供指定 ORG_UNIT_MEMBER / ORG_UNIT_POSITION / ORG_UNIT_MANAGER 簽核人，或用組織選擇欄位設定分流條件時取得真實 orgUnitId。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'list_positions',
    description:
      '列出職位（id、名稱、職等 level），供指定 POSITION / ORG_UNIT_POSITION 簽核人時取得真實 positionId；ORG_MANAGER_CHAIN 的 minPositionLevel／startPositionLevel 填職等數字，要從這裡的 level 挑，不要編造。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
  },
  {
    name: 'get_expression_catalog',
    description:
      '取得某個運算式位置可用的根（form、initiator、lastDecision…）、綁定表單的欄位與可呼叫的函式（含宿主函式）。寫運算式前先呼叫，只使用目錄內的名稱。usagePoint：INITIATOR_POLICY（發起權限）、ENTRY_CONDITION（進入條件）、FLOW_CONDITION（連線條件）、APPROVER_RESOLVER（簽核人／知會對象運算式）、SERVICE_FORM_FIELD_VALUE（系統節點寫入欄位的值）、WEBHOOK_PAYLOAD。',
    inputSchema: objectSchema(
      { usagePoint: { enum: [...EXPRESSION_USAGE_POINTS], type: 'string' } },
      ['usagePoint'],
    ),
    kind: 'query',
  },
  {
    name: 'preview_expression',
    description:
      '由後端檢查（LINT）一個運算式；給 sample（例如 { "form": { "amount": 1200 } }）時再以樣本試算。不會寫入流程。連線條件請帶 edgeId，系統節點寫入欄位的值請帶 targetFieldKey。回傳 valid 與 issues（ERROR 會擋下發布與寫入，WARNING 只是提醒）。',
    inputSchema: objectSchema(
      {
        edgeId: { type: ['string', 'null'] },
        expression: { type: 'string' },
        sample: { type: ['object', 'null'] },
        targetFieldKey: { type: ['string', 'null'] },
        usagePoint: { enum: [...EXPRESSION_USAGE_POINTS], type: 'string' },
      },
      ['expression', 'usagePoint'],
    ),
    kind: 'query',
  },
  {
    name: 'search_members',
    description:
      '依關鍵字搜尋會員（回傳 id、姓名、email），供指定 DIRECT 簽核人或通知收件者時取得真實 memberId。使用者點名某人時先用這個查到 id 再設定。',
    inputSchema: objectSchema({ query: { type: 'string' } }, ['query']),
    kind: 'query',
  },
];

/** Quick lookup of a tool definition by name. */
export const WORKFLOW_TOOL_BY_NAME: ReadonlyMap<string, WorkflowTool> = new Map(
  WORKFLOW_TOOLSET.map((tool) => [tool.name, tool]),
);

// ── Snapshot (LLM-readable view of state) ──────────────────────────────────

export interface WorkflowNodeSnapshot {
  readonly id: string;
  readonly type: WorkflowNode['type'];
  readonly typeLabel: string;
  readonly label: string;
  readonly summary: string;
}

export interface WorkflowEdgeSnapshot {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly isDefault: boolean;
  readonly conditionLabel: string | null;
  readonly condition: string | null;
}

export interface WorkflowSnapshot {
  readonly nodes: readonly WorkflowNodeSnapshot[];
  readonly edges: readonly WorkflowEdgeSnapshot[];
  readonly selectedNodeId: string | null;
  readonly selectedEdgeIds: readonly string[];
  readonly formDefinitionVersionId: string | null;
  readonly initiatorPolicyCel: string | null;
  readonly issue: string | null;
}

export function readWorkflowSnapshot(
  state: WorkflowDesignerState,
): WorkflowSnapshot {
  return {
    edges: state.definition.edges.map((edge) =>
      readEdgeSnapshot(edge, state.definition.nodes),
    ),
    formDefinitionVersionId: state.formDefinitionVersionId,
    initiatorPolicyCel: state.initiatorPolicyCel,
    issue: readWorkflowIssue(state),
    nodes: state.definition.nodes.map(readNodeSnapshot),
    selectedEdgeIds: state.selectedEdgeIds,
    selectedNodeId: state.selectedNodeId,
  };
}

function readWorkflowIssue(state: WorkflowDesignerState): string | null {
  return readWorkflowDefinitionIssue(state.definition);
}

function readNodeSnapshot(node: WorkflowNode): WorkflowNodeSnapshot {
  return {
    id: node.id,
    label: node.data.label,
    summary: readNodeSummary(node),
    type: node.type,
    typeLabel: WORKFLOW_NODE_TYPE_LABELS[node.type],
  };
}

// set_field_access_matrix rewrites each node it names, so the assistant has to
// read back what is there before it can keep it.
function readFieldAccessSummary(node: UserTaskNode): string {
  const entries = readNodeFieldAccess(node);

  return entries.length
    ? `；欄位設定=${entries
        .map(
          (entry) =>
            `${entry.fieldKey}:${entry.display}/${entry.fill}${
              entry.columns
                ? `[${entry.columns
                    .map((column) => `${column.columnKey}:${column.fill}`)
                    .join(',')}]`
                : ''
            }`,
        )
        .join(',')}`
    : '';
}

// Reported only when the chain sets a start, so the assistant can read back
// what it wrote; a chain without one keeps today's summary.
function readOrgManagerChainSummary(resolver: ApproverResolver): string {
  if (resolver.type !== 'ORG_MANAGER_CHAIN') {
    return '';
  }

  const startLevel = readOrgManagerChainStartPositionLevel(resolver);
  const startFrom = resolver.startFrom;
  const skips = isOrgManagerChainSkippingWhenStartReached(resolver);
  const from =
    startFrom?.type === 'FORM_MEMBER'
      ? `；主管鏈起點=表單欄位 ${startFrom.formPath}`
      : startFrom?.type === 'NODE_ACTOR'
        ? `；主管鏈起點=關卡 ${startFrom.nodeIds.join(',')} 的簽核者`
        : startFrom?.type === 'CHAIN_CONTINUATION'
          ? `；主管鏈起點=接續關卡 ${startFrom.nodeId} 的主管鏈`
          : // A skipping chain names its start even when it is the initiator,
            // so a start the tool dropped for it reads back as that.
            skips
            ? '；主管鏈起點=發起人'
            : '';

  return `${from}${startLevel === null ? '' : `；起始職等=${startLevel}`}${
    skips ? '；起點本人已達職等門檻時略過此關' : ''
  }`;
}

// Raw JSON that was never linted can carry a `nodeIds` that is not a list; a
// snapshot must still be readable then, so the summary shows nothing for it.
function readExcludeNodeActorsNodeIdsSummary(
  config: ExcludeNodeActorsConfig,
): string {
  const rawNodeIds: unknown = config.nodeIds;

  return Array.isArray(rawNodeIds) ? rawNodeIds.join('、') : '';
}

// Same reasoning as `readExcludeNodeActorsNodeIdsSummary`.
function readExcludeFormMembersPathsSummary(
  config: ExcludeFormMembersConfig,
): string {
  const rawFormPaths: unknown = config.formPaths;

  return Array.isArray(rawFormPaths) ? rawFormPaths.join('、') : '';
}

// Only reported when on, so the assistant can see a limit it would otherwise
// not know about; absent means every holder.
function readScopeLimitSummary(resolver: ApproverResolver): string {
  return `${isSourceScopeLimited(resolver) ? '；限送件歸屬範圍' : ''}${
    isFallbackScopeLimited(resolver) ? '；改派職位限送件歸屬範圍' : ''
  }`;
}

// set_service_action replaces the whole notify, so the assistant has to see
// what it must send back unchanged.
function readNotifySummary(
  action: Extract<ServiceAction, { readonly type: 'NOTIFY' }>,
): string {
  return `${readScopeLimitSummary(action.recipients)}；channels=${(
    action.channels ?? []
  ).join('、')}${
    action.template ? `；通知內容=${JSON.stringify(action.template)}` : ''
  }`;
}

function readReturnSummary(behavior: ReturnBehavior): string {
  if (!behavior.allowReturn) {
    return '；退回=不允許';
  }

  return `；退回=${
    behavior.allowedTargets === 'PREVIOUS' &&
    behavior.returnToLastApprovedStage === true
      ? 'LAST_APPROVED'
      : behavior.allowedTargets
  }`;
}

function readNodeSummary(node: WorkflowNode): string {
  if (node.type === 'userTask') {
    return (
      `簽核人=${node.data.approverResolver.type}` +
      readOrgManagerChainSummary(node.data.approverResolver) +
      readScopeLimitSummary(node.data.approverResolver) +
      `；決策=${readDecisionPolicySummary(node.data.decisionPolicy)}` +
      `；觸發=${node.data.triggerMode ?? 'AND'}` +
      readReturnSummary(node.data.returnBehavior) +
      (node.data.notification?.channels?.length
        ? `；通知方式=${node.data.notification.channels.join('、')}`
        : '') +
      // Only reported when set, so the assistant can read back what
      // set_user_task_exclude_initiator wrote; absent means "not excluded".
      (node.data.excludeInitiator
        ? `；申請人不可自簽=${node.data.excludeInitiator.whenEmpty}`
        : '') +
      (node.data.excludeNodeActors
        ? `；不可與前關同一人=${readExcludeNodeActorsNodeIdsSummary(node.data.excludeNodeActors)}（${node.data.excludeNodeActors.whenEmpty}）`
        : '') +
      (node.data.excludeFormMembers
        ? `；表單中的人員不可簽核=${readExcludeFormMembersPathsSummary(node.data.excludeFormMembers)}（${node.data.excludeFormMembers.whenEmpty}）`
        : '') +
      // Only reported when on, so the assistant can read back what
      // set_user_task_require_approval_comment wrote; absent means "optional".
      (node.data.requireApprovalComment === true ? '；核准必填意見' : '') +
      readFieldAccessSummary(node) +
      (node.data.fieldPermissions === undefined ? '' : '；含舊欄位權限設定')
    );
  }

  if (node.type === 'serviceTask') {
    return `動作=${node.data.action.type}${
      node.data.action.type === 'NOTIFY'
        ? readNotifySummary(node.data.action)
        : ''
    }`;
  }

  if (node.type === 'endEvent') {
    return `結束狀態=${node.data.endState ?? 'APPROVED'}`;
  }

  if (node.type === 'exclusiveGateway' || node.type === 'parallelGateway') {
    return `方向=${node.data.direction}`;
  }

  return '開始';
}

/**
 * An omitted policy reads as `SINGLE` — the same default the engine falls back
 * to (`readDecisionPolicySnapshot`) and the designer's form shows. Reporting
 * it explicitly matters because `set_user_task_approver` resets the policy:
 * without it in the snapshot the assistant has no way to notice what it just
 * cleared, or to read a policy back before restoring it.
 */
function readDecisionPolicySummary(policy: DecisionPolicy | undefined): string {
  if (policy?.type !== 'QUORUM') {
    return policy?.type ?? 'SINGLE';
  }

  return `QUORUM(${policy.thresholdType} ${policy.threshold})`;
}

function readEdgeSnapshot(
  edge: WorkflowEdge,
  nodes: readonly WorkflowNode[],
): WorkflowEdgeSnapshot {
  return {
    condition: edge.data.condition ?? null,
    conditionLabel: edge.data.label ?? null,
    id: edge.id,
    isDefault: Boolean(
      edge.data.isDefault && isExclusiveGatewaySourceEdge(edge, nodes),
    ),
    source: edge.source,
    target: edge.target,
  };
}

// ── Tool execution ─────────────────────────────────────────────────────────

export type WorkflowToolResult =
  | {
      readonly ok: true;
      readonly kind: 'mutation' | 'macro';
      readonly result: WorkflowCommandResult;
      readonly snapshot: WorkflowSnapshot;
    }
  | { readonly ok: true; readonly kind: 'query'; readonly data: unknown }
  | { readonly ok: false; readonly error: string };

export interface WorkflowDirectoryItem {
  readonly id: string;
  readonly name: string;
  readonly email?: string;
  /** A position's 職等 (`list_positions` only). */
  readonly level?: number;
}

/**
 * Host-injected resolver for organisation data. Lets the directory query tools
 * (`list_org_units` / `list_positions` / `search_members`) surface the real ids
 * an LLM needs to assign concrete approvers — without the pure toolset knowing
 * where the data comes from. The React designer backs this with its already
 * loaded org/position data plus the BPM client's member search.
 */
export interface WorkflowDirectory {
  readonly listOrgUnits: () => Promise<readonly WorkflowDirectoryItem[]>;
  readonly listPositions: () => Promise<readonly WorkflowDirectoryItem[]>;
  readonly searchMembers: (
    query: string,
  ) => Promise<readonly WorkflowDirectoryItem[]>;
}

/**
 * One expression the assistant wants checked, with what the backend needs to
 * lint it the way publish does. `dialect` is the draft's.
 */
export interface WorkflowExpressionRequest {
  readonly dialect: WorkflowExpressionDialect;
  /** FLOW_CONDITION: the type of the node the edge leaves. */
  readonly edgeSourceNodeType: string | null;
  readonly expression: string;
  /** SERVICE_FORM_FIELD_VALUE: the field the value is written to. */
  readonly targetFieldKey: string | null;
  readonly usagePoint: ExpressionUsagePoint;
}

/** A lint finding as the host reports it; `message` is the host's own copy. */
export interface WorkflowExpressionFinding {
  readonly code: string;
  readonly message: string;
  readonly severity: 'ERROR' | 'WARNING';
}

/**
 * Host-injected expression tools (Phase 23 P4, ADR 22 §3.8). The browser
 * never parses CEL: the React designer backs these with the designer-only
 * `previewExpression` / `expressionCatalog` GraphQL queries. Without them the
 * assistant cannot write any free-text expression (fail closed).
 */
export interface WorkflowExpressionTools {
  readonly catalog: (usagePoint: ExpressionUsagePoint) => Promise<unknown>;
  readonly evaluate: (
    request: WorkflowExpressionRequest,
    sample: Readonly<Record<string, unknown>>,
  ) => Promise<unknown>;
  readonly lint: (
    request: WorkflowExpressionRequest,
  ) => Promise<readonly WorkflowExpressionFinding[]>;
}

export interface ExecuteWorkflowToolOptions extends WorkflowCommandOptions {
  /**
   * The API host's `initiatorOrgUnitScopeEnabled`. `false` refuses a call that
   * newly turns `limitToInitiatorOrgUnitScope` on, as the designer's switch
   * does: such a host files no case with a scope, so the stage could only fail.
   * Left out, nothing is refused.
   */
  readonly initiatorOrgUnitScopeEnabled?: boolean;
  /**
   * Host-injected expression lint / preview / catalog. Every tool call that
   * writes a free-text expression is linted through it first and refused on
   * an error finding; without it such a call is refused outright.
   */
  readonly expressions?: WorkflowExpressionTools;
  /**
   * Host-injected organisation directory. When absent, directory query tools
   * report `available: false` so the assistant falls back to defaults.
   */
  readonly directory?: WorkflowDirectory;
  /**
   * Resolves a form version id to its schema (host-managed). Required only if
   * a tool needs the bound form schema. Not used by the current toolset, which
   * compiles conditions against the already-bound `state.formSchema`.
   */
  readonly resolveFormSchema?: (
    formDefinitionVersionId: string,
  ) => FormDefinitionSchema | null;
}

/**
 * Execute a single LLM tool call against the designer state. Mutations and
 * macros return the new state + a fresh snapshot; queries return read-only data.
 * Async because directory query tools may fetch from the host (GraphQL).
 */
export async function executeWorkflowTool(
  state: WorkflowDesignerState,
  toolName: string,
  rawInput: unknown,
  options: ExecuteWorkflowToolOptions = {},
): Promise<WorkflowToolResult> {
  const tool = WORKFLOW_TOOL_BY_NAME.get(toolName);

  if (!tool) {
    return { error: `未知的工具：${toolName}`, ok: false };
  }

  const input = isRecord(rawInput) ? rawInput : {};

  try {
    if (tool.kind === 'query') {
      return {
        data: await runQueryTool(state, toolName, input, options),
        kind: 'query',
        ok: true,
      };
    }

    if (tool.kind === 'macro') {
      const macro = buildMacroCommand(toolName, input);
      const macroScopeRefusal = readScopeLimitRefusal(
        readMacroResolver(macro),
        undefined,
        options,
      );

      if (macroScopeRefusal !== null) {
        return { error: macroScopeRefusal, ok: false };
      }

      const macroRefusal = await lintWrittenExpressions(
        state,
        readMacroExpressions(macro),
        options.expressions,
      );

      if (macroRefusal !== null) {
        return { error: macroRefusal, ok: false };
      }

      const result = applyWorkflowMacroCommand(state, macro, options);

      return finalizeMutation('macro', result);
    }

    const primitive = carryOverApproverSettings(
      buildPrimitiveCommand(toolName, input, state.definition),
      state,
      input,
    );
    const command = await withOrgUnitConditionNames(
      primitive,
      state,
      options.directory,
    );
    const unmet =
      readCommandPrecondition(state, command) ??
      readScopeLimitRefusal(
        readCommandResolver(command),
        readCurrentResolver(state, command),
        options,
      );

    if (unmet !== null) {
      return { error: unmet, ok: false };
    }

    const refusal = await lintWrittenExpressions(
      state,
      readCommandExpressions(command),
      options.expressions,
    );

    if (refusal !== null) {
      return { error: refusal, ok: false };
    }

    const result = applyWorkflowCommand(state, command, options);

    return finalizeMutation('mutation', result);
  } catch (error: unknown) {
    return { error: readToolError(error), ok: false };
  }
}

/**
 * A condition on a 組織選擇 field with the directory's names for its label.
 * Throws on an id the directory does not have, given or carried over from the
 * stored condition: the command cannot tell, and would store a finished
 * condition that never holds.
 */
async function withOrgUnitConditionNames(
  command: WorkflowCommand,
  state: WorkflowDesignerState,
  directory: ExecuteWorkflowToolOptions['directory'],
): Promise<WorkflowCommand> {
  if (command.type !== 'setEdgeCondition' || !directory) {
    return command;
  }

  const stored = state.definition.edges.find(
    (edge) => edge.id === command.edgeId,
  )?.data;
  const field = readConditionField(
    state.formSchema,
    command.fieldKey ?? stored?.conditionFieldKey ?? null,
  );

  if (field?.type !== 'org_unit') {
    return command;
  }

  const operator = readNextConditionOperator(
    field,
    command.operator ?? stored?.conditionOperator ?? null,
  );

  if (!operator || !shouldConditionOperatorUseValue(operator)) {
    return command;
  }

  const storedField = readConditionField(
    state.formSchema,
    stored?.conditionFieldKey ?? null,
  );
  // As `applySetEdgeCondition` does: without a new value the stored one stays.
  const nextValue =
    command.value ??
    (storedField?.type === 'org_unit'
      ? convertConditionValue(
          stored?.conditionValue ?? null,
          stored?.conditionOperator,
          operator,
        )
      : null);
  const writtenIds =
    command.values ??
    (operator === 'CONTAINS_ANY'
      ? readConditionValueList(nextValue)
      : nextValue
        ? [nextValue]
        : []);

  if (writtenIds.length === 0) {
    return command;
  }

  const units = await directory.listOrgUnits();

  if (units.length === 0) {
    throw new Error('組織清單是空的，可能還沒載入；條件沒有寫入，請稍後再試。');
  }

  const unknownId = writtenIds.find(
    (id) => !units.some((unit) => unit.id === id),
  );

  if (unknownId !== undefined) {
    throw new Error(
      `找不到這個組織：${unknownId}。請先用 list_org_units 查出真實的組織 id。`,
    );
  }

  return {
    ...command,
    valueOptions: units.map(({ id, name }) => ({ id, name })),
  };
}

/**
 * What the designer's own screen requires before a setting can be reached,
 * so the assistant cannot do what the user could not: 「可退回到」 only shows
 * once the stage allows returning.
 */
function readCommandPrecondition(
  state: WorkflowDesignerState,
  command: WorkflowCommand,
): string | null {
  if (command.type !== 'setUserTaskReturnAllowedTargets') {
    return null;
  }

  const node = state.definition.nodes.find(
    (candidate) => candidate.id === command.nodeId,
  );

  return node?.type === 'userTask' && !node.data.returnBehavior.allowReturn
    ? '這一關目前不允許退回，先用 set_user_task_allow_return 開啟，再設定可退回到哪裡。'
    : null;
}

/** The approvers or notify recipients a command writes, if it writes any. */
function readCommandResolver(
  command: WorkflowCommand,
): ApproverResolver | undefined {
  if (command.type === 'setUserTaskApprover') {
    return command.approverResolver;
  }

  return command.type === 'setServiceAction' && command.action.type === 'NOTIFY'
    ? command.action.recipients
    : undefined;
}

function readMacroResolver(
  macro: WorkflowMacroCommand,
): ApproverResolver | undefined {
  if (macro.type === 'insertApprovalStep') {
    return macro.approverResolver;
  }

  return macro.type === 'insertNotification' && macro.action?.type === 'NOTIFY'
    ? macro.action.recipients
    : undefined;
}

/** What the node a command rewrites names today. */
function readCurrentResolver(
  state: WorkflowDesignerState,
  command: WorkflowCommand,
): ApproverResolver | undefined {
  if (
    command.type !== 'setUserTaskApprover' &&
    command.type !== 'setServiceAction'
  ) {
    return undefined;
  }

  const node = state.definition.nodes.find(
    (candidate) => candidate.id === command.nodeId,
  );

  if (node?.type === 'userTask') {
    return node.data.approverResolver;
  }

  return node?.type === 'serviceTask' && node.data.action.type === 'NOTIFY'
    ? node.data.action.recipients
    : undefined;
}

function isSourceScopeLimited(resolver: ApproverResolver | undefined): boolean {
  return (
    resolver?.type === 'POSITION' &&
    resolver.limitToInitiatorOrgUnitScope === true
  );
}

function isFallbackScopeLimited(
  resolver: ApproverResolver | undefined,
): boolean {
  return (
    isFallbackCapableApproverResolver(resolver) &&
    resolver.fallback?.type === 'POSITION' &&
    resolver.fallback.limitToInitiatorOrgUnitScope === true
  );
}

function readScopeLimitRefusal(
  nextResolver: ApproverResolver | undefined,
  currentResolver: ApproverResolver | undefined,
  options: ExecuteWorkflowToolOptions,
): string | null {
  const turnsOn =
    (isSourceScopeLimited(nextResolver) &&
      !isSourceScopeLimited(currentResolver)) ||
    (isFallbackScopeLimited(nextResolver) &&
      !isFallbackScopeLimited(currentResolver));

  return options.initiatorOrgUnitScopeEnabled === false && turnsOn
    ? '系統端沒有開啟 initiatorOrgUnitScopeEnabled，畫面上的「限送件歸屬範圍」是停用的，無法開啟；需要請使用者請系統管理員開啟。'
    : null;
}

type FallbackCapableApproverResolver = Extract<
  ApproverResolver,
  { readonly fallback?: ApproverResolverFallback }
>;

function isFallbackCapableApproverResolver(
  resolver: ApproverResolver | undefined,
): resolver is FallbackCapableApproverResolver {
  return (
    resolver !== undefined &&
    isFallbackCapableApproverResolverType(resolver.type)
  );
}

/**
 * `set_user_task_approver` replaces the whole resolver, so a call that leaves a
 * setting out would silently drop the one the node already has. Settings are
 * carried over when the call leaves their key out, and a key in the call is
 * always obeyed as written:
 *
 * - `fallback`, when both the old and the new resolver take one
 *   (`{ type: 'NONE' }` clears it);
 * - `limitToInitiatorOrgUnitScope`, when both the old and the new source (or
 *   both fallbacks) are `POSITION`, on a notify node's recipients too. Dropping
 *   it would send the case to every company's holders without any error. Send
 *   `false` to turn it off;
 * - `startFrom`, `startPositionLevel` and `skipWhenStartReached`, when both
 *   the old and the new resolver are `ORG_MANAGER_CHAIN`. Dropping the start
 *   would send the chain back to the initiator without any error. To reset it,
 *   send `startFrom: { type: 'INITIATOR' }` or `null`; to clear the start
 *   level, send `startPositionLevel: null`; to stop skipping, send
 *   `skipWhenStartReached: false` or `null` (`null` reads as clearing).
 *
 * The two that exclude each other (a `CHAIN_CONTINUATION` start and
 * `skipWhenStartReached: true`) give way only when the call really conflicts:
 * a call that writes a continuation start does not inherit the old skip flag,
 * and a call that writes `skipWhenStartReached: true` over a node that is a
 * continuation does not inherit the old start (the chain starts at the
 * initiator again). Any other combination carries over as usual.
 */
function carryOverApproverSettings(
  command: WorkflowCommand,
  state: WorkflowDesignerState,
  input: Readonly<Record<string, unknown>>,
): WorkflowCommand {
  const currentResolver = readCurrentResolver(state, command);

  if (command.type === 'setServiceAction') {
    const rawAction = input['action'];
    const rawRecipients = isRecord(rawAction)
      ? rawAction['recipients']
      : undefined;

    return command.action.type === 'NOTIFY' && isRecord(rawRecipients)
      ? {
          ...command,
          action: {
            ...command.action,
            recipients: carryOverScopeLimit(
              command.action.recipients,
              currentResolver,
              rawRecipients,
            ),
          },
        }
      : command;
  }

  if (command.type !== 'setUserTaskApprover') {
    return command;
  }

  const rawResolver = input['approverResolver'];
  const writtenKeys: Readonly<Record<string, unknown>> = isRecord(rawResolver)
    ? rawResolver
    : {};
  const approverResolver = carryOverChainStart(
    carryOverScopeLimit(
      carryOverFallback(command.approverResolver, currentResolver, writtenKeys),
      currentResolver,
      writtenKeys,
    ),
    currentResolver,
    writtenKeys,
  );

  return approverResolver === command.approverResolver
    ? command
    : { ...command, approverResolver };
}

function carryOverFallback(
  nextResolver: ApproverResolver,
  currentResolver: ApproverResolver | undefined,
  writtenKeys: Readonly<Record<string, unknown>>,
): ApproverResolver {
  if (
    'fallback' in writtenKeys ||
    !isFallbackCapableApproverResolver(nextResolver) ||
    nextResolver.fallback !== undefined ||
    !isFallbackCapableApproverResolver(currentResolver) ||
    currentResolver.fallback === undefined
  ) {
    return nextResolver;
  }

  return { ...nextResolver, fallback: currentResolver.fallback };
}

function carryOverScopeLimit(
  nextResolver: ApproverResolver,
  currentResolver: ApproverResolver | undefined,
  writtenKeys: Readonly<Record<string, unknown>>,
): ApproverResolver {
  if (nextResolver.type === 'POSITION') {
    return isSourceScopeLimited(currentResolver) &&
      !('limitToInitiatorOrgUnitScope' in writtenKeys)
      ? { ...nextResolver, limitToInitiatorOrgUnitScope: true }
      : nextResolver;
  }

  const writtenFallback = writtenKeys['fallback'];

  return isFallbackCapableApproverResolver(nextResolver) &&
    nextResolver.fallback?.type === 'POSITION' &&
    isFallbackScopeLimited(currentResolver) &&
    isRecord(writtenFallback) &&
    !('limitToInitiatorOrgUnitScope' in writtenFallback)
    ? {
        ...nextResolver,
        fallback: {
          ...nextResolver.fallback,
          limitToInitiatorOrgUnitScope: true,
        },
      }
    : nextResolver;
}

function carryOverChainStart(
  nextResolver: ApproverResolver,
  currentResolver: ApproverResolver | undefined,
  writtenKeys: Readonly<Record<string, unknown>>,
): ApproverResolver {
  if (
    nextResolver.type !== 'ORG_MANAGER_CHAIN' ||
    currentResolver?.type !== 'ORG_MANAGER_CHAIN'
  ) {
    return nextResolver;
  }

  const writesContinuation = isOrgManagerChainContinuation(nextResolver);
  const writesSkip = isOrgManagerChainSkippingWhenStartReached(nextResolver);
  const startFrom =
    'startFrom' in writtenKeys ||
    (writesSkip && isOrgManagerChainContinuation(currentResolver))
      ? undefined
      : currentResolver.startFrom;
  const startPositionLevel =
    'startPositionLevel' in writtenKeys
      ? undefined
      : currentResolver.startPositionLevel;
  // Only a flag that is really on is worth carrying: `false` and `null` mean
  // the same as no flag.
  const skipWhenStartReached =
    'skipWhenStartReached' in writtenKeys ||
    writesContinuation ||
    !isOrgManagerChainSkippingWhenStartReached(currentResolver)
      ? undefined
      : true;

  if (
    startFrom === undefined &&
    startPositionLevel === undefined &&
    skipWhenStartReached === undefined
  ) {
    return nextResolver;
  }

  return {
    ...nextResolver,
    ...(startFrom === undefined ? {} : { startFrom }),
    ...(startPositionLevel === undefined ? {} : { startPositionLevel }),
    ...(skipWhenStartReached === undefined ? {} : { skipWhenStartReached }),
  };
}

function finalizeMutation(
  kind: 'mutation' | 'macro',
  result: WorkflowCommandResult,
): WorkflowToolResult {
  if (result.error) {
    return { error: result.error, ok: false };
  }

  return {
    kind,
    ok: true,
    result,
    snapshot: readWorkflowSnapshot(result.state),
  };
}

async function runQueryTool(
  state: WorkflowDesignerState,
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  options: ExecuteWorkflowToolOptions,
): Promise<unknown> {
  if (toolName === 'get_workflow_snapshot') {
    return readWorkflowSnapshot(state);
  }

  if (toolName === 'describe_node_types') {
    return readNodeTypeCatalog();
  }

  if (toolName === 'list_form_fields') {
    return readFormFieldCatalog(state.formSchema);
  }

  if (toolName === 'list_org_units') {
    return readDirectoryResult(options.directory?.listOrgUnits());
  }

  if (toolName === 'list_positions') {
    return readDirectoryResult(options.directory?.listPositions());
  }

  if (toolName === 'get_expression_catalog') {
    const usagePoint = readUsagePoint(input['usagePoint']);

    return options.expressions
      ? { available: true, catalog: await options.expressions.catalog(usagePoint) }
      : { available: false };
  }

  if (toolName === 'preview_expression') {
    const request = readPreviewRequest(state, input);
    const sample = input['sample'];

    if (!options.expressions) {
      return { available: false };
    }

    return {
      available: true,
      findings: await options.expressions.lint(request),
      ...(isRecord(sample)
        ? { evaluation: await options.expressions.evaluate(request, sample) }
        : {}),
    };
  }

  if (toolName === 'search_members') {
    const query = typeof input['query'] === 'string' ? input['query'] : '';

    return readDirectoryResult(options.directory?.searchMembers(query));
  }

  // validate_workflow
  return { issue: readWorkflowIssue(state) };
}

async function readDirectoryResult(
  pending: Promise<readonly WorkflowDirectoryItem[]> | undefined,
): Promise<{
  readonly available: boolean;
  readonly items: readonly WorkflowDirectoryItem[];
}> {
  if (!pending) {
    return { available: false, items: [] };
  }

  return { available: true, items: await pending };
}

// ── Command builders (parse LLM input → typed command) ──────────────────────

function buildPrimitiveCommand(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  definition: WorkflowDefinition,
): WorkflowCommand {
  switch (toolName) {
    case 'add_node':
      return {
        anchor: readAnchor(input),
        nodeType: readEnum(input, 'nodeType', NODE_TYPE_ENUM),
        type: 'addNode',
      };
    case 'rename_node':
      return {
        label: readString(input, 'label'),
        nodeId: readString(input, 'nodeId'),
        type: 'renameNode',
      };
    case 'delete_node':
      return { nodeId: readString(input, 'nodeId'), type: 'deleteNode' };
    case 'set_node_trigger_mode':
      return {
        nodeId: readString(input, 'nodeId'),
        triggerMode: readEnum(input, 'triggerMode', TRIGGER_MODE_ENUM),
        type: 'setNodeTriggerMode',
      };
    case 'set_user_task_approver':
      return {
        approverResolver: parseApproverResolver(input['approverResolver']),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskApprover',
      };
    case 'set_user_task_decision_policy':
      return {
        decisionPolicy: parseDecisionPolicy(input),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskDecisionPolicy',
      };
    case 'set_user_task_options':
      return {
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskOptions',
        ...readOptionalBoolean(input, 'allowReject', 'allowReject'),
        ...readOptionalBoolean(input, 'allowTransfer', 'allowTransfer'),
        ...readOptionalBoolean(input, 'allowAddSigner', 'allowAddSigner'),
        ...readOptionalString(input, 'description', 'description'),
      };
    case 'set_user_task_allow_return':
      return {
        allowReturn: readBoolean(input, 'allowReturn'),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskAllowReturn',
      };
    case 'set_user_task_return_allowed_targets': {
      const target = readEnum(input, 'allowedTargets', RETURN_TARGET_ENUM);

      return {
        allowedTargets: target === 'LAST_APPROVED' ? 'PREVIOUS' : target,
        nodeId: readString(input, 'nodeId'),
        returnToLastApprovedStage: target === 'LAST_APPROVED',
        type: 'setUserTaskReturnAllowedTargets',
      };
    }
    case 'set_user_task_notification':
      return {
        channels:
          STAGE_NOTIFICATION_CHANNELS[
            readEnum(input, 'mode', STAGE_NOTIFICATION_ENUM)
          ],
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskNotificationChannels',
      };
    case 'set_node_entry_condition': {
      const condition = input['condition'];

      if (typeof condition !== 'string') {
        throw new Error('參數 condition 必須為字串（空字串＝清除條件）。');
      }

      return {
        condition,
        nodeId: readString(input, 'nodeId'),
        type: 'setNodeEntryCondition',
      };
    }
    case 'set_user_task_return_resubmit_strategy':
      return {
        nodeId: readString(input, 'nodeId'),
        resubmitStrategy: readEnum(
          input,
          'resubmitStrategy',
          RESUBMIT_STRATEGY_ENUM,
        ),
        type: 'setUserTaskReturnResubmitStrategy',
      };
    case 'set_user_task_return_require_comment':
      return {
        nodeId: readString(input, 'nodeId'),
        requireComment: readBoolean(input, 'requireComment'),
        type: 'setUserTaskReturnRequireComment',
      };
    case 'set_user_task_require_approval_comment':
      return {
        nodeId: readString(input, 'nodeId'),
        requireApprovalComment: readBoolean(input, 'requireApprovalComment'),
        type: 'setUserTaskRequireApprovalComment',
      };
    case 'set_user_task_sla':
      return {
        nodeId: readString(input, 'nodeId'),
        sla: parseSlaConfig(input),
        type: 'setUserTaskSla',
      };
    case 'set_user_task_exclude_initiator':
      return {
        excludeInitiator: parseExcludeInitiator(input),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskExcludeInitiator',
      };
    case 'set_user_task_exclude_node_actors':
      return {
        excludeNodeActors: parseExcludeNodeActors(input),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskExcludeNodeActors',
      };
    case 'set_user_task_exclude_form_members':
      return {
        excludeFormMembers: parseExcludeFormMembers(input, definition),
        nodeId: readString(input, 'nodeId'),
        type: 'setUserTaskExcludeFormMembers',
      };
    case 'set_service_action':
      return {
        action: parseServiceAction(input['action']),
        nodeId: readString(input, 'nodeId'),
        type: 'setServiceAction',
      };
    case 'set_end_state':
      return {
        endState: readEnum(input, 'endState', ['APPROVED', 'REJECTED'] as const),
        nodeId: readString(input, 'nodeId'),
        type: 'setEndState',
      };
    case 'connect_edge':
      return {
        source: readString(input, 'source'),
        target: readString(input, 'target'),
        type: 'connectEdge',
      };
    case 'delete_edge':
      return { edgeId: readString(input, 'edgeId'), type: 'deleteEdge' };
    case 'set_edge_condition':
      return {
        edgeId: readString(input, 'edgeId'),
        type: 'setEdgeCondition',
        fieldKey: readNullableString(input, 'fieldKey'),
        operator: readNullableEnum(input, 'operator', CONDITION_OPERATOR_ENUM),
        value: readNullableString(input, 'value'),
        ...(Array.isArray(input['values'])
          ? {
              values: input['values'].filter(
                (value): value is string => typeof value === 'string',
              ),
            }
          : {}),
      };
    case 'set_edge_default':
      return {
        edgeId: readString(input, 'edgeId'),
        isDefault: readBoolean(input, 'isDefault'),
        type: 'setEdgeDefault',
      };
    case 'set_field_access_matrix':
      return {
        entries: parseFieldAccessMatrixEntries(input['entries']),
        nodeIds: readFieldAccessNodeIds(input['nodeIds']),
        type: 'setFieldAccessMatrix',
      };
    case 'remove_legacy_field_permissions':
      return {
        nodeId: readString(input, 'nodeId'),
        type: 'removeLegacyFieldPermissions',
      };
    case 'set_initiator_policy_cel':
      return {
        cel: readNullableString(input, 'cel'),
        type: 'setInitiatorPolicyCel',
      };
    case 'auto_layout':
      return { type: 'autoLayout' };
    default:
      throw new Error(`工具 ${toolName} 尚未支援。`);
  }
}

function buildMacroCommand(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
): WorkflowMacroCommand {
  if (toolName === 'insert_approval_step') {
    return {
      anchor: readAnchor(input),
      approverResolver: parseApproverResolver(input['approverResolver']),
      type: 'insertApprovalStep',
      ...readOptionalString(input, 'label', 'label'),
    };
  }

  if (toolName === 'insert_notification') {
    return {
      action: parseServiceAction(input['action']),
      anchor: readAnchor(input),
      type: 'insertNotification',
      ...readOptionalString(input, 'label', 'label'),
    };
  }

  return {
    anchor: readAnchor(input),
    type: 'insertConditionalBranch',
    ...readOptionalString(input, 'label', 'label'),
  };
}

// ── Static catalogs for query tools ─────────────────────────────────────────

function readNodeTypeCatalog(): unknown {
  return {
    nodeTypes: [
      {
        dataShape:
          'label, approverResolver, decisionPolicy, returnBehavior(allowReturn, allowedTargets, requireComment?, resubmitStrategy?, returnToLastApprovedStage?), ' +
          'requireApprovalComment?, allowReject, allowTransfer, allowAddSigner, excludeInitiator?(whenEmpty), excludeNodeActors?(nodeIds, whenEmpty), excludeFormMembers?(formPaths, whenEmpty), triggerMode, ' +
          'sla?(duration, calendar?, onTimeout, escalateLevelsUp?, warningAt?), notification?',
        label: WORKFLOW_NODE_TYPE_LABELS.userTask,
        type: 'userTask',
      },
      {
        dataShape: 'label, action(NOTIFY|WEBHOOK|SET_FORM_FIELD), triggerMode',
        label: WORKFLOW_NODE_TYPE_LABELS.serviceTask,
        type: 'serviceTask',
      },
      {
        dataShape:
          'label, direction(split|join), triggerMode；輸出連線需設定條件並保留一條預設；例外：direction 不是 split、而且只有一條出線，那條沒設條件或是預設時，引擎直接通過，不需條件與預設',
        label: WORKFLOW_NODE_TYPE_LABELS.exclusiveGateway,
        type: 'exclusiveGateway',
      },
      {
        dataShape: 'label（系統內建，固定存在）',
        label: WORKFLOW_NODE_TYPE_LABELS.startEvent,
        type: 'startEvent',
      },
      {
        dataShape: 'label, endState(APPROVED|REJECTED)',
        label: WORKFLOW_NODE_TYPE_LABELS.endEvent,
        type: 'endEvent',
      },
    ],
  };
}

/**
 * What the form field may feed in the flow: a 人員選擇 single-select field is
 * a `DYNAMIC_FORM` / `FORM_MEMBER_MANAGER` / `FORM_MEMBER` source (a
 * multi-select one only `DYNAMIC_FORM`), a 組織選擇 field a
 * `FORM_ORG_UNIT_MANAGER` source. `formPath` is the field's `fieldKey`.
 */
function readFormFieldFlowUse(field: FormFieldDefinition): string | null {
  if (field.type === 'member') {
    return field.multiple === true
      ? '多選人員：可當簽核人來源 DYNAMIC_FORM（直接由選到的人簽；知會節點也能用）；不能用於 FORM_MEMBER_MANAGER、FORM_MEMBER（只接受單選）'
      : '可當簽核人來源：DYNAMIC_FORM（直接由選到的人簽；知會節點也能用）、FORM_MEMBER_MANAGER（簽這個人往上 levelsUp 層的主管）、ORG_MANAGER_CHAIN 的 startFrom FORM_MEMBER；formPath 填這個 fieldKey';
  }

  if (field.type === 'org_unit') {
    return '可當簽核人來源：FORM_ORG_UNIT_MANAGER（簽這個組織的主管）；formPath 填這個 fieldKey。也可以用 set_edge_condition 比對組織 id';
  }

  if (field.type === 'static_text') {
    return '文字標籤，只顯示文字、沒有值：不能當條件、簽核人來源或寫入目標，也不能由簽核人補填；只能設定各關要不要顯示';
  }

  return null;
}

function readFormFieldCatalog(schema: FormDefinitionSchema | null): unknown {
  const fields = schema?.fields ?? [];

  return {
    fields: fields.map((field) => {
      const selection = isFormOptionFieldDefinition(field)
        ? readFormFieldSelectionMode(field)
        : null;
      const flowUse = readFormFieldFlowUse(field);
      const filledCondition =
        field.type === 'member' &&
        !field.required &&
        !field.hidden &&
        !field.visibleWhen?.trim()
          ? readFilledEntryCondition(field)
          : null;

      return {
        fieldKey: field.fieldKey,
        hidden: field.hidden === true,
        label: field.label,
        required: field.required,
        type: field.type,
        visibility: field.visibleWhen
          ? describeFormCondition(field.visibleWhen, fields)
          : null,
        ...(selection === null ? {} : { selection }),
        ...('options' in field && Array.isArray(field.options)
          ? { options: field.options }
          : {}),
        ...('dataSource' in field && field.dataSource !== undefined
          ? { optionsFromDataSource: true }
          : {}),
        ...(flowUse === null ? {} : { flowUse }),
        ...(filledCondition === null ? {} : { filledCondition }),
      };
    }),
    hasBoundForm: Boolean(schema),
  };
}

// ── Input parsing helpers (no `any`) ────────────────────────────────────────

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(
  input: Readonly<Record<string, unknown>>,
  key: string,
): string {
  const value = input[key];

  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`參數 ${key} 必須為非空字串。`);
  }

  return value;
}

function readBoolean(
  input: Readonly<Record<string, unknown>>,
  key: string,
): boolean {
  const value = input[key];

  if (typeof value !== 'boolean') {
    throw new Error(`參數 ${key} 必須為布林值。`);
  }

  return value;
}

function readEnum<T extends string>(
  input: Readonly<Record<string, unknown>>,
  key: string,
  allowed: readonly T[],
): T {
  const value = input[key];

  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`參數 ${key} 必須為：${allowed.join(' / ')}。`);
  }

  return value as T;
}

function readNullableString(
  input: Readonly<Record<string, unknown>>,
  key: string,
): string | null {
  const value = input[key];

  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new Error(`參數 ${key} 必須為字串或 null。`);
  }

  return value;
}

function readNullableEnum<T extends string>(
  input: Readonly<Record<string, unknown>>,
  key: string,
  allowed: readonly T[],
): T | null {
  const value = input[key];

  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`參數 ${key} 必須為：${allowed.join(' / ')} 或 null。`);
  }

  return value as T;
}

function readOptionalBoolean<K extends string>(
  input: Readonly<Record<string, unknown>>,
  key: string,
  outKey: K,
): Readonly<Record<K, boolean>> | Record<string, never> {
  const value = input[key];

  if (value === undefined) {
    return {};
  }

  if (typeof value !== 'boolean') {
    throw new Error(`參數 ${key} 必須為布林值。`);
  }

  return { [outKey]: value } as Readonly<Record<K, boolean>>;
}

function readOptionalString<K extends string>(
  input: Readonly<Record<string, unknown>>,
  key: string,
  outKey: K,
): Readonly<Record<K, string>> | Record<string, never> {
  const value = input[key];

  if (value === undefined) {
    return {};
  }

  if (typeof value !== 'string') {
    throw new Error(`參數 ${key} 必須為字串。`);
  }

  return { [outKey]: value } as Readonly<Record<K, string>>;
}

function readAnchor(
  input: Readonly<Record<string, unknown>>,
): { readonly edgeId?: string | null; readonly afterNodeId?: string | null } {
  return {
    afterNodeId: readNullableString(input, 'anchorAfterNodeId'),
    edgeId: readNullableString(input, 'anchorEdgeId'),
  };
}

const DEFAULT_NOTIFY_ACTION: ServiceAction = {
  channels: ['IN_APP'],
  recipients: DEFAULT_MANAGER_RESOLVER,
  type: 'NOTIFY',
};

function parseFieldAccessMatrixEntries(
  value: unknown,
): readonly FieldAccessMatrixEntry[] {
  if (!Array.isArray(value)) {
    throw new Error('參數 entries 必須為陣列。');
  }

  return value.map((entry: unknown): FieldAccessMatrixEntry => {
    if (!isRecord(entry)) {
      throw new Error('entries 的每一筆都必須為物件。');
    }

    return {
      display: readEnum(entry, 'display', FIELD_ACCESS_DISPLAYS),
      fieldKey: readString(entry, 'fieldKey'),
      fill: readEnum(entry, 'fill', FIELD_ACCESS_FILLS),
      nodeId: readString(entry, 'nodeId'),
      ...(entry['columns'] === undefined
        ? {}
        : { columns: parseFieldAccessColumns(entry['columns']) }),
    };
  });
}

// Column mode: each listed column is granted OPTIONAL or REQUIRED. Absent
// `columns` keeps the whole-field grant.
function parseFieldAccessColumns(
  value: unknown,
): readonly FieldAccessColumnEntry[] {
  if (!Array.isArray(value)) {
    throw new Error('entries 的 columns 必須為陣列。');
  }

  return value.map((column: unknown): FieldAccessColumnEntry => {
    if (!isRecord(column)) {
      throw new Error('columns 的每一筆都必須為物件。');
    }

    return {
      columnKey: readString(column, 'columnKey'),
      fill: readEnum(column, 'fill', FIELD_ACCESS_COLUMN_FILLS),
    };
  });
}

// Required, unlike the command's: the assistant edits a few nodes at a time,
// and a missing list must not turn its call into a whole-matrix overwrite.
function readFieldAccessNodeIds(value: unknown): readonly string[] {
  if (
    !Array.isArray(value) ||
    !value.every((nodeId): nodeId is string => typeof nodeId === 'string')
  ) {
    throw new Error('參數 nodeIds 必須為字串陣列。');
  }

  return value;
}

/**
 * Coerce an LLM-supplied approver resolver into a valid one, **never throwing**.
 * When required ids are missing (the model can't know real member/org ids), the
 * older sources fall back to {@link DEFAULT_MANAGER_RESOLVER} so the operation
 * still succeeds; a type name this build does not know does the same. The four
 * form / prior-node sources (`FORM_MEMBER_MANAGER`, `FORM_ORG_UNIT_MANAGER`,
 * `NODE_ACTOR`, `NODE_ACTOR_MANAGER`) instead keep their type with an empty
 * `formPath` / `nodeIds`, so `validate_workflow` and the publish lint report the
 * gap instead of the node silently routing to the initiator's manager.
 */
function parseApproverResolver(value: unknown): ApproverResolver {
  if (!isRecord(value)) {
    return DEFAULT_MANAGER_RESOLVER;
  }

  switch (value['type']) {
    case 'DIRECT': {
      const memberIds = readStringArray(value['memberIds']);

      return memberIds.length > 0
        ? { memberIds, type: 'DIRECT' }
        : DEFAULT_MANAGER_RESOLVER;
    }
    case 'POSITION': {
      const positionId = readNonEmptyString(value['positionId']);

      return positionId
        ? {
            ...readScopeLimitField(value),
            positionId,
            type: 'POSITION',
          }
        : DEFAULT_MANAGER_RESOLVER;
    }
    case 'ORG_UNIT_MEMBER': {
      const orgUnitId = readNonEmptyString(value['orgUnitId']);

      return orgUnitId
        ? {
            orgUnitId,
            type: 'ORG_UNIT_MEMBER',
            ...readOptionalBoolean(value, 'includeDescendants', 'includeDescendants'),
          }
        : DEFAULT_MANAGER_RESOLVER;
    }
    case 'ORG_UNIT_POSITION': {
      const orgUnitId = readNonEmptyString(value['orgUnitId']);
      const positionId = readNonEmptyString(value['positionId']);

      return orgUnitId && positionId
        ? {
            orgUnitId,
            positionId,
            type: 'ORG_UNIT_POSITION',
            ...readOptionalBoolean(value, 'includeDescendants', 'includeDescendants'),
          }
        : DEFAULT_MANAGER_RESOLVER;
    }
    case 'ORG_MANAGER': {
      const fallback = parseApproverResolverFallback(value['fallback']);

      return {
        baseFromInitiator: value['baseFromInitiator'] !== false,
        levelsUp: readPositiveInteger(value['levelsUp'], 1),
        preferClosestOrgUnit: value['preferClosestOrgUnit'] === true,
        type: 'ORG_MANAGER',
        ...(fallback ? { fallback } : {}),
      };
    }
    case 'ORG_MANAGER_CHAIN': {
      const minPositionLevel = value['minPositionLevel'];
      const fallback = parseApproverResolverFallback(value['fallback']);
      const startFrom = parseOrgManagerChainStart(value['startFrom']);
      const startPositionLevel = value['startPositionLevel'];
      const skipWhenStartReached = value['skipWhenStartReached'];

      // A level that is missing, fractional or not a number is kept as written,
      // like `startFrom` and `startPositionLevel`, so the publish lint reports
      // it. Falling back to the direct manager here would send the approval to
      // someone else and drop the start with it.
      return {
        minPositionLevel: minPositionLevel as number,
        type: 'ORG_MANAGER_CHAIN',
        ...(fallback ? { fallback } : {}),
        ...(startFrom === null ? {} : { startFrom }),
        // Anything but an absent or `null` level is kept as written (a
        // `'20'` as much as a `2.5`), so `readOrgManagerChainIssue`
        // reports it instead of the start level quietly going away.
        ...(startPositionLevel === undefined || startPositionLevel === null
          ? {}
          : { startPositionLevel: startPositionLevel as number }),
        // `false` and `null` read as no flag, so they are not stored; anything
        // else that is not a boolean is kept as written for the lint to report.
        ...(skipWhenStartReached === undefined ||
        skipWhenStartReached === null ||
        skipWhenStartReached === false
          ? {}
          : { skipWhenStartReached: skipWhenStartReached as boolean }),
      };
    }
    case 'ORG_UNIT_MANAGER': {
      const orgUnitId = readNonEmptyString(value['orgUnitId']);
      const fallback = parseApproverResolverFallback(value['fallback']);

      return orgUnitId
        ? {
            orgUnitId,
            preferClosestOrgUnit: value['preferClosestOrgUnit'] === true,
            type: 'ORG_UNIT_MANAGER',
            ...(fallback ? { fallback } : {}),
          }
        : DEFAULT_MANAGER_RESOLVER;
    }
    // The four sources below keep their own type even when a required id is
    // missing (`formPath: ''`, `nodeIds: []`). Falling back to the initiator's
    // manager would store a valid-looking ORG_MANAGER that passes every
    // readiness check and routes somewhere the author never chose;
    // `readApproverResolverIssue` reports the incomplete shape instead.
    case 'FORM_MEMBER_MANAGER': {
      const fallback = parseApproverResolverFallback(value['fallback']);

      return {
        formPath: readNonEmptyString(value['formPath']) ?? '',
        levelsUp: readPositiveInteger(value['levelsUp'], 1),
        preferClosestOrgUnit: value['preferClosestOrgUnit'] === true,
        type: 'FORM_MEMBER_MANAGER',
        ...(fallback ? { fallback } : {}),
      };
    }
    case 'FORM_ORG_UNIT_MANAGER': {
      const fallback = parseApproverResolverFallback(value['fallback']);

      return {
        formPath: readNonEmptyString(value['formPath']) ?? '',
        preferClosestOrgUnit: value['preferClosestOrgUnit'] === true,
        type: 'FORM_ORG_UNIT_MANAGER',
        ...(fallback ? { fallback } : {}),
      };
    }
    case 'NODE_ACTOR':
      return {
        nodeIds: readNodeIdsAsWritten(value['nodeIds']),
        type: 'NODE_ACTOR',
      };
    case 'NODE_ACTOR_MANAGER': {
      const fallback = parseApproverResolverFallback(value['fallback']);

      return {
        levelsUp: readPositiveInteger(value['levelsUp'], 1),
        nodeIds: readNodeIdsAsWritten(value['nodeIds']),
        preferClosestOrgUnit: value['preferClosestOrgUnit'] === true,
        type: 'NODE_ACTOR_MANAGER',
        ...(fallback ? { fallback } : {}),
      };
    }
    case 'INITIATOR':
      return { type: 'INITIATOR' };
    case 'DYNAMIC_FORM': {
      const formPath = readNonEmptyString(value['formPath']);

      return formPath
        ? { formPath, type: 'DYNAMIC_FORM' }
        : DEFAULT_MANAGER_RESOLVER;
    }
    case 'EXPRESSION': {
      const expression = readNonEmptyString(value['expression']);

      return expression
        ? { expression, type: 'EXPRESSION' }
        : DEFAULT_MANAGER_RESOLVER;
    }
    default:
      return DEFAULT_MANAGER_RESOLVER;
  }
}

/**
 * The `startFrom` of an `ORG_MANAGER_CHAIN`, **never throwing**. An incomplete
 * `FORM_MEMBER` / `NODE_ACTOR` / `CHAIN_CONTINUATION` keeps its type with an
 * empty `formPath` / `nodeIds` / `nodeId`, and an object with a type this
 * build does not know (or none) is kept as written, so `validate_workflow`
 * and the publish lint report the gap rather than the chain quietly starting
 * at the initiator. So is a value that is not an object (a bare
 * `'FORM_MEMBER'`, say). Only an absent or `null` value is read as absent.
 */
function parseOrgManagerChainStart(
  value: unknown,
): OrgManagerChainStart | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (!isRecord(value)) {
    // `readOrgManagerChainIssue` names it as unsupported.
    return value as unknown as OrgManagerChainStart;
  }

  switch (value['type']) {
    case 'INITIATOR':
      return { type: 'INITIATOR' };
    case 'FORM_MEMBER':
      return {
        formPath: readNonEmptyString(value['formPath']) ?? '',
        type: 'FORM_MEMBER',
      };
    case 'NODE_ACTOR':
      return {
        nodeIds: readNodeIdsAsWritten(value['nodeIds']),
        type: 'NODE_ACTOR',
      };
    case 'CHAIN_CONTINUATION':
      // An empty id is kept so the lint reports it, like the cases above.
      return {
        nodeId: readNonEmptyString(value['nodeId']) ?? '',
        type: 'CHAIN_CONTINUATION',
      };
    default:
      // The lint names it as unsupported; see `readOrgManagerChainIssue`.
      return value as unknown as OrgManagerChainStart;
  }
}

/**
 * A notify node's recipients: {@link parseApproverResolver}, except that a
 * source a notify node may not use (see `isNotifyRecipientResolverType`) is
 * treated like any other shape this assistant does not know and becomes
 * {@link DEFAULT_MANAGER_RESOLVER}. Every source `parseApproverResolver`
 * returns is allowed today, so this only keeps the tool in step with that
 * table should a source be withdrawn. `validate_workflow` and the publish lint
 * stay the gate for what a hand-written definition carries.
 */
function parseNotifyRecipients(value: unknown): ApproverResolver {
  const resolver = parseApproverResolver(value);

  return isNotifyRecipientResolverType(resolver.type)
    ? resolver
    : DEFAULT_MANAGER_RESOLVER;
}

/**
 * Builds the node's `excludeInitiator` setting from the flat tool input,
 * **never throwing**. `enabled: false` removes it (`null`). When enabled, an
 * absent or unrecognised `whenEmpty` falls back to the same default the
 * designer seeds, so a malformed value can never silently drop the protection.
 */
function parseExcludeInitiator(
  input: Readonly<Record<string, unknown>>,
): ExcludeInitiatorConfig | null {
  if (input['enabled'] === false) {
    return null;
  }

  const whenEmpty = EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.find(
    (candidate) => candidate === input['whenEmpty'],
  );

  return { whenEmpty: whenEmpty ?? 'INITIATOR_MANAGER' };
}

/**
 * Builds the node's `excludeNodeActors` setting from the flat tool input,
 * **never throwing**. `enabled: false` removes it (`null`). When enabled, an
 * absent or unrecognised `whenEmpty` falls back to `FAIL` (the designer's
 * default too: stop loudly rather than hand the seat to someone else), and a
 * missing `nodeIds` stays empty, which the readiness check refuses rather than
 * the tool silently dropping the setting.
 */
function parseExcludeNodeActors(
  input: Readonly<Record<string, unknown>>,
): ExcludeNodeActorsConfig | null {
  if (input['enabled'] === false) {
    return null;
  }

  const whenEmpty = EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.find(
    (candidate) => candidate === input['whenEmpty'],
  );

  return {
    nodeIds: readStringArray(input['nodeIds']),
    whenEmpty: whenEmpty ?? 'FAIL',
  };
}

/**
 * Builds the node's `excludeFormMembers` setting from the flat tool input,
 * **never throwing**: `enabled: false` removes it, an absent or unrecognised
 * `whenEmpty` takes the default the designer's toggle uses for the node's
 * approver source, and a missing `formPaths` stays empty for the readiness
 * check to refuse.
 */
function parseExcludeFormMembers(
  input: Readonly<Record<string, unknown>>,
  definition: WorkflowDefinition,
): ExcludeFormMembersConfig | null {
  if (input['enabled'] === false) {
    return null;
  }

  const whenEmpty = EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES.find(
    (candidate) => candidate === input['whenEmpty'],
  );
  const node = definition.nodes.find(({ id }) => id === input['nodeId']);

  return {
    formPaths: readStringArray(input['formPaths']),
    whenEmpty:
      whenEmpty ??
      readDefaultExcludeFormMembersWhenEmpty(
        node?.type === 'userTask' ? node.data.approverResolver : undefined,
      ),
  };
}

/** Coerce an LLM-supplied service action, **never throwing** (defaults to NOTIFY). */
/**
 * Builds an {@link SlaConfig} from the flat tool input. Authoring goes through
 * `durationValue` + `durationUnit` rather than a raw ISO duration so the
 * assistant cannot emit mixed durations such as `P1DT4H`, matching what the
 * designer form can produce.
 */
function parseSlaConfig(
  input: Readonly<Record<string, unknown>>,
): SlaConfig | null {
  if (input['enabled'] === false) {
    return null;
  }

  const unit = input['durationUnit'] === undefined
    ? 'DAY'
    : readEnum(input, 'durationUnit', SLA_DURATION_UNIT_ENUM);
  const duration = composeSlaDuration({
    unit,
    value: readPositiveInteger(input['durationValue'], 2),
  });
  const onTimeout = input['onTimeout'] === undefined
    ? 'REMIND'
    : readEnum(input, 'onTimeout', SLA_TIMEOUT_ACTION_ENUM);
  const calendar = input['calendar'] === undefined
    ? 'CALENDAR'
    : readEnum(input, 'calendar', SLA_CALENDAR_MODE_ENUM);
  const warningAt = readSlaWarningAt(input['warningAt']);

  return {
    // A business-day calendar only advances the day component, so recording it
    // on an hour-based SLA would be misleading. Normalize it away here.
    calendar: unit === 'DAY' ? calendar : 'CALENDAR',
    duration,
    onTimeout,
    ...(onTimeout === 'ESCALATE'
      ? { escalateLevelsUp: readPositiveInteger(input['escalateLevelsUp'], 1) }
      : {}),
    ...(warningAt === null ? {} : { warningAt }),
  };
}

/**
 * Parses a decision policy, applying the same sanitising the designer's
 * property form applies through {@link composeQuorumThreshold}. An LLM is at
 * least as likely as a user to emit `threshold: 0`, a fractional threshold, or
 * a percentage above 100, and nothing downstream rejects any of them.
 *
 * A `QUORUM` without a usable `threshold` falls back to the same default the
 * form seeds when the author first picks the policy, rather than throwing —
 * the model reliably supplies `type` and is far less reliable about the
 * dependent fields, and a seeded default is recoverable where a hard failure
 * mid-conversation is not.
 */
function parseDecisionPolicy(
  input: Readonly<Record<string, unknown>>,
): DecisionPolicy {
  const type = readEnum(input, 'type', DECISION_POLICY_TYPE_ENUM);

  if (type !== 'QUORUM') {
    return { type };
  }

  const thresholdType =
    input['thresholdType'] === undefined
      ? 'COUNT'
      : readEnum(input, 'thresholdType', QUORUM_THRESHOLD_TYPE_ENUM);
  const threshold =
    typeof input['threshold'] === 'number'
      ? input['threshold']
      : DEFAULT_QUORUM_THRESHOLD;

  return {
    threshold: composeQuorumThreshold(threshold, thresholdType),
    thresholdType,
    type,
  };
}

function readSlaWarningAt(value: unknown): number | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'number' || !(value > 0) || !(value < 1)) {
    throw new Error('參數 warningAt 必須為 0 與 1 之間的小數。');
  }

  return value;
}

function parseServiceAction(value: unknown): ServiceAction {
  if (!isRecord(value)) {
    return DEFAULT_NOTIFY_ACTION;
  }

  if (value['type'] === 'WEBHOOK') {
    const url = readNonEmptyString(value['url']);

    return url
      ? { type: 'WEBHOOK', url, ...readOptionalString(value, 'payload', 'payload') }
      : DEFAULT_NOTIFY_ACTION;
  }

  if (value['type'] === 'SET_FORM_FIELD') {
    const fieldPath = readNonEmptyString(value['fieldPath']);
    const fieldValue = readNonEmptyString(value['value']);

    return fieldPath && fieldValue
      ? { fieldPath, type: 'SET_FORM_FIELD', value: fieldValue }
      : DEFAULT_NOTIFY_ACTION;
  }

  // NOTIFY (default for any other / missing type).
  return {
    channels: readNotifyChannels(value['channels']),
    recipients: parseNotifyRecipients(value['recipients']),
    type: 'NOTIFY',
    ...readOptionalString(value, 'template', 'template'),
  };
}

/**
 * A stage list exactly as the model wrote it. An entry that is not a non-empty
 * string is kept rather than filtered out: a shorter list can pass every check
 * while the stage the model named has quietly gone. The publish lint reports
 * the entry.
 */
function readNodeIdsAsWritten(value: unknown): readonly string[] {
  return Array.isArray(value) ? (value as readonly string[]) : [];
}

function readStringArray(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
}

/**
 * A malformed fallback is dropped (the resolver then stops the flow when the
 * chain ends early) rather than failing the whole tool call, in line with
 * {@link parseApproverResolver}'s never-throw rule.
 */
function parseApproverResolverFallback(
  value: unknown,
): ApproverResolverFallback | null {
  if (!isRecord(value)) {
    return null;
  }

  if (value['type'] === 'NONE') {
    return { type: 'NONE' };
  }

  const allowInitiatorSelfApproval = value['allowInitiatorSelfApproval'];

  if (
    allowInitiatorSelfApproval !== undefined &&
    typeof allowInitiatorSelfApproval !== 'boolean'
  ) {
    return null;
  }

  const selfApprovalField: { readonly allowInitiatorSelfApproval?: boolean } =
    typeof allowInitiatorSelfApproval === 'boolean'
      ? { allowInitiatorSelfApproval }
      : {};

  if (value['type'] === 'POSITION') {
    const positionId = readNonEmptyString(value['positionId']);

    return positionId
      ? {
          ...selfApprovalField,
          ...readScopeLimitField(value),
          positionId,
          type: 'POSITION',
        }
      : null;
  }

  const memberId = readNonEmptyString(value['memberId']);

  if (value['type'] !== 'DIRECT' || !memberId) {
    return null;
  }

  return { ...selfApprovalField, memberId, type: 'DIRECT' };
}

/**
 * `limitToInitiatorOrgUnitScope` of a POSITION source or fallback, kept only
 * when it is `true`: anything else reads as the default (every holder), so a
 * malformed value never fails the call.
 */
function readScopeLimitField(value: Readonly<Record<string, unknown>>): {
  readonly limitToInitiatorOrgUnitScope?: true;
} {
  return value['limitToInitiatorOrgUnitScope'] === true
    ? { limitToInitiatorOrgUnitScope: true }
    : {};
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readPositiveInteger(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : fallback;
}

function readNotifyChannels(
  value: unknown,
): readonly ('IN_APP' | 'EMAIL')[] {
  const channels = Array.isArray(value)
    ? value.filter(
        (item): item is 'IN_APP' | 'EMAIL' =>
          item === 'IN_APP' || item === 'EMAIL',
      )
    : [];

  return channels.length > 0 ? channels : ['IN_APP'];
}

// ── Expression lint before a write (Phase 23 P4, ADR 22 §3.8) ──────────────

/** An expression a command would write, before the draft's own context. */
interface WrittenExpression {
  readonly edgeId: string | null;
  readonly expression: string;
  readonly targetFieldKey: string | null;
  readonly usagePoint: ExpressionUsagePoint;
}

function readResolverExpressions(
  resolver: ApproverResolver | undefined,
): readonly WrittenExpression[] {
  return resolver?.type === 'EXPRESSION'
    ? [
        {
          edgeId: null,
          expression: resolver.expression,
          targetFieldKey: null,
          usagePoint: 'APPROVER_RESOLVER',
        },
      ]
    : [];
}

function readActionExpressions(
  action: ServiceAction,
): readonly WrittenExpression[] {
  switch (action.type) {
    case 'SET_FORM_FIELD':
      return [
        {
          edgeId: null,
          expression: action.value,
          targetFieldKey: readWholeFieldTarget(action.fieldPath),
          usagePoint: 'SERVICE_FORM_FIELD_VALUE',
        },
      ];
    case 'WEBHOOK':
      return typeof action.payload === 'string'
        ? [
            {
              edgeId: null,
              expression: action.payload,
              targetFieldKey: null,
              usagePoint: 'WEBHOOK_PAYLOAD',
            },
          ]
        : [];
    default:
      return readResolverExpressions(action.recipients);
  }
}

/**
 * The free-text expressions a primitive command writes. Structured edge
 * conditions (`set_edge_condition`) are compiled by the system from a field,
 * an operator and a value, so they are not free text and are not linted here.
 */
function readCommandExpressions(
  command: WorkflowCommand,
): readonly WrittenExpression[] {
  switch (command.type) {
    case 'setInitiatorPolicyCel':
      return command.cel && command.cel.trim()
        ? [
            {
              edgeId: null,
              expression: command.cel,
              targetFieldKey: null,
              usagePoint: 'INITIATOR_POLICY',
            },
          ]
        : [];
    case 'setNodeEntryCondition':
      return command.condition.trim()
        ? [
            {
              edgeId: null,
              expression: command.condition,
              targetFieldKey: null,
              usagePoint: 'ENTRY_CONDITION',
            },
          ]
        : [];
    case 'setUserTaskApprover':
      return readResolverExpressions(command.approverResolver);
    case 'setServiceAction':
      return readActionExpressions(command.action);
    default:
      return [];
  }
}

function readMacroExpressions(
  command: WorkflowMacroCommand,
): readonly WrittenExpression[] {
  switch (command.type) {
    case 'insertApprovalStep':
      return readResolverExpressions(command.approverResolver);
    case 'insertNotification':
      return readActionExpressions(command.action);
    default:
      return [];
  }
}

/** The field a `SET_FORM_FIELD` path writes as a whole, or `null`. */
function readWholeFieldTarget(fieldPath: string): string | null {
  const segments = fieldPath
    .split('.')
    .map((segment) => segment.trim())
    .filter(Boolean);
  const fieldSegments =
    segments[0] === 'form' || segments[0] === 'formData'
      ? segments.slice(1)
      : segments;

  return fieldSegments.length === 1 && !/[[\]]/u.test(fieldSegments[0])
    ? fieldSegments[0]
    : null;
}

function readDraftDialect(
  state: WorkflowDesignerState,
): WorkflowExpressionDialect {
  return state.definition.expressionDialect === 'cel-v2'
    ? 'cel-v2'
    : 'cel-legacy';
}

function readEdgeSourceNodeType(
  state: WorkflowDesignerState,
  edgeId: string | null,
): string | null {
  const edge =
    edgeId === null
      ? undefined
      : state.definition.edges.find((candidate) => candidate.id === edgeId);
  const source = edge
    ? state.definition.nodes.find((node) => node.id === edge.source)
    : undefined;

  return source?.type ?? null;
}

function toExpressionRequest(
  state: WorkflowDesignerState,
  written: WrittenExpression,
): WorkflowExpressionRequest {
  return {
    dialect: readDraftDialect(state),
    edgeSourceNodeType: readEdgeSourceNodeType(state, written.edgeId),
    expression: written.expression,
    targetFieldKey: written.targetFieldKey,
    usagePoint: written.usagePoint,
  };
}

/**
 * Lints every expression a tool call would write, in the draft's dialect,
 * before anything changes. Returns the refusal, or `null` when the write may
 * go ahead. Fails closed: no lint available, or a lint that cannot answer,
 * refuses the write. Warnings do not.
 */
async function lintWrittenExpressions(
  state: WorkflowDesignerState,
  written: readonly WrittenExpression[],
  tools: WorkflowExpressionTools | undefined,
): Promise<string | null> {
  if (written.length === 0) {
    return null;
  }

  if (!tools) {
    return '這個設計器沒有提供運算式檢查（LINT），所以不能寫入運算式。請改用結構化設定，或請使用者手動輸入。';
  }

  const results = await Promise.all(
    written.map(
      async (entry): Promise<readonly WorkflowExpressionFinding[] | null> => {
        try {
          return await tools.lint(toExpressionRequest(state, entry));
        } catch {
          return null;
        }
      },
    ),
  );

  if (results.some((findings) => findings === null)) {
    return '運算式檢查（LINT）暫時無法使用，沒有寫入。請稍後再試。';
  }

  const errors = results.flatMap((findings) =>
    (findings ?? []).filter((finding) => finding.severity === 'ERROR'),
  );

  return errors.length > 0
    ? `運算式沒有通過檢查（LINT），沒有寫入：${errors
        .map((finding) => `${finding.message}（${finding.code}）`)
        .join('、')}。請用 get_expression_catalog 確認可用的欄位與函式、用 preview_expression 修正後再寫入。`
    : null;
}

function readUsagePoint(value: unknown): ExpressionUsagePoint {
  if (!isExpressionUsagePoint(value)) {
    throw new Error('usagePoint 必須是可用的運算式位置');
  }

  return value;
}

function readPreviewRequest(
  state: WorkflowDesignerState,
  input: Readonly<Record<string, unknown>>,
): WorkflowExpressionRequest {
  const expression = input['expression'];

  if (typeof expression !== 'string' || !expression.trim()) {
    throw new Error('expression 必須是非空字串');
  }

  return toExpressionRequest(state, {
    edgeId: typeof input['edgeId'] === 'string' ? input['edgeId'] : null,
    expression,
    targetFieldKey:
      typeof input['targetFieldKey'] === 'string'
        ? input['targetFieldKey']
        : null,
    usagePoint: readUsagePoint(input['usagePoint']),
  });
}

function readToolError(error: unknown): string {
  return error instanceof Error ? error.message : '工具執行發生未知錯誤。';
}
