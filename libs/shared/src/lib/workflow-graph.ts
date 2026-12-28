import {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  isFormIdentifierKey,
  isFormOptionFieldDefinition,
  isFormStaticOptionFieldDefinition,
  isStaticTextFieldDefinition,
  readFormFieldSelectionMode,
} from './form';
import {
  ApproverResolver,
  DecisionPolicy,
  ExcludeFormMembersConfig,
  ExcludeFormMembersWhenEmpty,
  ExcludeInitiatorConfig,
  ExcludeInitiatorWhenEmpty,
  ExcludeNodeActorsConfig,
  NotifyWebhookBindingSource,
  NotifyWebhookContextPath,
  NotifyWebhookEndpointReference,
  NotifyWebhookParameterType,
  NotifyWebhookTarget,
  ServiceAction,
  SlaCalendarMode,
  SlaConfig,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowEdgeConditionOperator,
  WorkflowEdgeData,
  WorkflowNode,
  WorkflowNodeTriggerMode,
  isFallbackCapableApproverResolverType,
  isNotifyRecipientResolverType,
  isOrgManagerChainContinuation,
  isOrgManagerChainSkippingWhenStartReached,
  isOrgManagerChainStartedFromInitiator,
  readOrgManagerChainStartPositionLevel,
  readUnsupportedApproverResolverType,
  readUnsupportedOrgManagerChainStartType,
} from './workflow';
import { readNodeFillGrantFieldKeys } from './field-access';
import {
  isOnOwnParallelBranch,
  readReachableWorkflowNodeIds,
  readWorkflowParallelBranchSets,
} from './workflow-reachability';

/**
 * Pure, framework-agnostic structural operations over a {@link WorkflowDefinition}.
 *
 * This module is the canonical home for every transform that the template
 * designer performs on the workflow graph. It intentionally contains **no**
 * React, DOM, or layout (dagre) dependency so that both the frontend designer
 * and the backend can share the exact same semantics, and so the LLM command
 * layer ({@link ./workflow-command}) can be built on top of it.
 *
 * Pixel layout (dagre) and ReactFlow node/edge mapping stay in the React lib;
 * the structures here only describe the logical graph.
 */

/** Node types a user can add from the palette (start/end are implicit). */
export type NodePaletteType =
  'endEvent' | 'exclusiveGateway' | 'serviceTask' | 'userTask';

export const EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES: readonly ExcludeInitiatorWhenEmpty[] =
  ['FAIL', 'INITIATOR_MANAGER', 'SKIP_NODE'];

export const EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES: readonly ExcludeFormMembersWhenEmpty[] =
  ['FAIL', 'EXCLUDED_APPROVER_MANAGER', 'SKIP_NODE'];

export const WORKFLOW_INPUT_HANDLE_ID = 'input';
export const WORKFLOW_OUTPUT_HANDLE_ID = 'output';

export const WORKFLOW_NODE_TYPE_LABELS: Readonly<
  Record<WorkflowNode['type'], string>
> = {
  endEvent: '結束',
  exclusiveGateway: '條件分流',
  parallelGateway: '並行處理',
  serviceTask: '系統',
  startEvent: '開始',
  userTask: '簽核',
};

/**
 * The form-level rules a field cannot carry once an approver fills it in: the
 * submit validation would otherwise block approval on a value the approver
 * cannot see, or overwrite the one they typed. The publish lint reports one
 * line per field and rule, and `readWorkflowLintMessage` rebuilds the same
 * lines from this list.
 */
export const APPROVER_FILLED_FORM_RULES = [
  'required',
  'requiredWhen',
  'visibleWhen',
  'readonly',
  'readonlyWhen',
  'hidden',
  'defaultValue',
] as const;

export type ApproverFilledFormRule =
  (typeof APPROVER_FILLED_FORM_RULES)[number];

/**
 * The form rules of an applicant's field that are evaluated against the form
 * the applicant submits. An approver-filled field is still empty then, so a
 * rule reading one is refused at publish (`applicantRuleReadsApproverFilled`).
 */
export const APPLICANT_FIELD_CONDITION_RULES = [
  'requiredWhen',
  'visibleWhen',
  'readonlyWhen',
] as const;

export type ApplicantFieldConditionRule =
  (typeof APPLICANT_FIELD_CONDITION_RULES)[number];

/**
 * Where an expression of a workflow definition sits, as the publish lint names
 * it. The backend labels its lines with these and the client rebuilds the same
 * labels to translate them, so both always agree. The strings also appear in
 * the CEL lint lines, so they are a contract like `WORKFLOW_LINT_MESSAGES`.
 */
export const WORKFLOW_EXPRESSION_LABELS = Object.freeze({
  edgeCondition: (edgeId: string): string =>
    `workflow.edges.${edgeId}.data.condition`,
  edgeConditionFieldKey: (edgeId: string): string =>
    `workflow.edges.${edgeId}.data.conditionFieldKey`,
  nodeActionPayload: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.data.action.payload`,
  nodeActionRecipientsExpression: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.data.action.recipients.expression`,
  // No `data.`: the publish check of member references already names it so.
  nodeActionRecipientsFormPath: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.action.recipients.formPath`,
  nodeActionValue: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.data.action.value`,
  nodeApproverResolverExpression: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.data.approverResolver.expression`,
  nodeEntryCondition: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.data.entryCondition`,
});

/**
 * Node types whose completion records a decision, which is what `lastDecision`
 * reads on the edges leaving them. Every other node (a gateway, a service
 * task, the start) has no task, so on its outgoing edges `lastDecision` is
 * always `null` at run time; the expression lint warns about reading it there
 * (`EXPR_LAST_DECISION_UNAVAILABLE`).
 */
export const WORKFLOW_DECISION_NODE_TYPES: readonly WorkflowNode['type'][] =
  Object.freeze(['userTask']);

/** Whether an edge leaving a node of this type has a `lastDecision` to read. */
export function hasWorkflowLastDecision(nodeType: string): boolean {
  return (WORKFLOW_DECISION_NODE_TYPES as readonly string[]).includes(nodeType);
}

/**
 * The structural lines of the backend publish lint (`lintWorkflowDefinition`
 * in `@rytass/bpm-core-nestjs-module`). The backend writes them from here and
 * the client (`readWorkflowLintMessage` in `@rytass/bpm-core-client/template`)
 * matches them from here, so rewording a line cannot leave the designer's
 * translation silently matching the old text.
 *
 * The wording itself is a contract: hosts may match these lines, so change one
 * only as a breaking change.
 */
export const WORKFLOW_LINT_MESSAGES = Object.freeze({
  excludeFormMembersFieldHidden: (nodeId: string, formPath: string): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers.formPaths must not reference a hidden (只存不顯示) field: ${formPath}`,
  excludeFormMembersFieldNotMember: (
    nodeId: string,
    formPath: string,
  ): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers.formPaths must reference a member (人員選擇) field of the bound form: ${formPath}`,
  excludeFormMembersIssue: (nodeId: string, issue: string): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers: ${issue}`,
  excludeFormMembersPathsInvalid: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers.formPaths must be unique non-empty strings`,
  excludeFormMembersPathsRequired: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers.formPaths is required`,
  excludeFormMembersWhenEmptyInvalid: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.excludeFormMembers.whenEmpty is invalid`,
  approverFilledFieldDataSource: (fieldKey: string): string =>
    `formData.${fieldKey} is filled in by an approver, so it cannot be a data-source field`,
  /** @deprecated No longer emitted (ADR 29 §1). */
  approverFilledFieldFileUpload: (fieldKey: string): string =>
    `formData.${fieldKey} is filled in by an approver, so it cannot be a file upload field`,
  approverFilledFieldFormRule: (fieldKey: string, rule: string): string =>
    `formData.${fieldKey} is filled in by an approver, so the form cannot set ${rule} on it`,
  approverFilledFieldStaticText: (fieldKey: string): string =>
    `formData.${fieldKey} is a static text field, so an approver cannot fill it in`,
  approverFilledFieldReadEarly: (label: string, fieldKey: string): string =>
    `${label} reads formData.${fieldKey} before an approver fills it in`,
  approverFilledMultipleFillNodesOnPath: (
    fieldKey: string,
    firstNodeId: string,
    secondNodeId: string,
  ): string =>
    `formData.${fieldKey} is filled in by both workflow.nodes.${firstNodeId} and workflow.nodes.${secondNodeId}, which lie on the same path`,
  applicantRuleReadsApproverFilled: (
    fieldKey: string,
    rule: string,
    approverFilledFieldKey: string,
  ): string =>
    `formData.${fieldKey}.${rule} reads formData.${approverFilledFieldKey}, which an approver fills in after the applicant submits`,
  approverFilledTableDataSourceColumn: (
    nodeId: string,
    fieldKey: string,
    sourceColumnKey: string,
    dependentColumnKey: string,
  ): string =>
    `workflow.nodes.${nodeId} fills in column ${sourceColumnKey} of formData.${fieldKey}, and the data-source column ${dependentColumnKey} reads it, so the same node must also fill in ${dependentColumnKey}`,
  blankNodeLabel: (index: number): string =>
    `workflow.nodes[${index}].data.label must be a non-empty string`,
  nodePositionMissing: (nodeId: string, positionId: string): string =>
    `workflow.nodes.${nodeId}: position ${positionId} was not found`,
  cycle: (nodeId: string): string =>
    `workflow contains a cycle involving node ${nodeId}`,
  endEventMissing: (): string =>
    'workflow must include at least one endEvent node',
  exclusiveSplitDefaultEdge: (nodeId: string): string =>
    `workflow.nodes.${nodeId} must include a default outgoing edge`,
  exclusiveSplitOutgoingEdges: (nodeId: string): string =>
    `workflow.nodes.${nodeId} exclusive split requires at least two outgoing edges`,
  fieldAccessAutoApprove: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.sla.onTimeout cannot be AUTO_APPROVE on a node with fillable fields`,
  fieldAccessDuplicate: (nodeId: string, fieldKey: string): string =>
    `workflow.nodes.${nodeId}.fieldAccess lists a field more than once: ${fieldKey}`,
  fieldAccessFillHidden: (nodeId: string, fieldKey: string): string =>
    `workflow.nodes.${nodeId}.fieldAccess cannot let a field be filled in while it is hidden: ${fieldKey}`,
  fieldAccessGroupPolicy: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.fieldAccess cannot make fields fillable on a PARALLEL_ALL or QUORUM node`,
  fieldAccessInvalid: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.fieldAccess is invalid`,
  fieldAccessManagerChainReached: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.approverResolver cannot set skipWhenStartReached or continue another chain on a node with fillable fields`,
  fieldAccessSkipNode: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.excludeInitiator.whenEmpty cannot be SKIP_NODE on a node with fillable fields`,
  fieldAccessUnknownField: (nodeId: string, fieldKey: string): string =>
    `workflow.nodes.${nodeId}.fieldAccess must name a field of the bound form: ${fieldKey}`,
  initiatorApproverExcluded: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.excludeInitiator cannot be set when approverResolver is INITIATOR`,
  legacyFieldPermissions: (nodeId: string): string =>
    `workflow.nodes.${nodeId}.fieldPermissions is no longer supported: remove it and use fieldAccess instead`,
  noPathToEnd: (nodeId: string): string =>
    `workflow.nodes.${nodeId} does not have a path to an endEvent`,
  notifyOutgoingEdge: (edgeId: string): string =>
    `workflow.edges.${edgeId}.source cannot be a NOTIFY serviceTask`,
  parallelJoinIncomingEdges: (nodeId: string): string =>
    `workflow.nodes.${nodeId} parallel join requires at least two incoming edges`,
  setFormFieldApproverFilled: (nodeId: string, fieldKey: string): string =>
    `workflow.nodes.${nodeId}.action.fieldPath cannot write a field an approver fills in: ${fieldKey}`,
  startEventCount: (): string =>
    'workflow must include exactly one startEvent node',
  unreachableNode: (nodeId: string): string =>
    `workflow.nodes.${nodeId} is not reachable from start`,
});

export interface ConditionOperatorOption {
  readonly id: WorkflowEdgeConditionOperator;
  readonly name: string;
}

export const CONDITION_OPERATOR_OPTIONS: readonly ConditionOperatorOption[] = [
  { id: 'EQUALS', name: '等於' },
  { id: 'NOT_EQUALS', name: '不等於' },
  { id: 'CONTAINS_ANY', name: '包含任一個' },
  { id: 'GREATER_THAN', name: '大於' },
  { id: 'GREATER_THAN_OR_EQUALS', name: '大於等於' },
  { id: 'LESS_THAN', name: '小於' },
  { id: 'LESS_THAN_OR_EQUALS', name: '小於等於' },
  { id: 'IS_FILLED', name: '已填寫' },
  { id: 'IS_EMPTY', name: '未填寫' },
];

/**
 * Operator names that differ on a multiple-selection field. Its stored value is
 * a list, so `EQUALS` / `NOT_EQUALS` mean "the list contains / does not contain
 * the option" (see `readConditionExpression`). Only the displayed name changes;
 * the operator ids are persisted in workflow definitions and stay as they are.
 * `IS_FILLED` / `IS_EMPTY` keep their names: "any option picked or none" reads
 * the same as for every other field.
 */
const MULTIPLE_SELECTION_OPERATOR_NAMES: Readonly<
  Partial<Record<WorkflowEdgeConditionOperator, string>>
> = {
  EQUALS: '包含',
  NOT_EQUALS: '不包含',
};

/**
 * The same for an org unit field, which holds one unit: with `CONTAINS_ANY`
 * the unit picked is one of those listed.
 */
const ORG_UNIT_OPERATOR_NAMES: Readonly<
  Partial<Record<WorkflowEdgeConditionOperator, string>>
> = {
  CONTAINS_ANY: '屬於任一個',
};

// ── SLA option catalogs & duration helpers ─────────────────────────────────

/**
 * The two duration shapes the designer and the LLM toolset are allowed to
 * author. Restricting authoring to a single unit keeps mixed ISO durations
 * such as `P1DT4H` out of templates, where `BUSINESS_DAY` semantics would be
 * ambiguous (the day part is business-day counted, a trailing time part is
 * not).
 */
export type SlaDurationUnit = 'DAY' | 'HOUR';

export interface SlaDurationParts {
  readonly unit: SlaDurationUnit;
  readonly value: number;
}

export interface SlaOption<T extends string> {
  readonly id: T;
  readonly name: string;
}

export const SLA_DURATION_UNIT_OPTIONS: readonly SlaOption<SlaDurationUnit>[] =
  [
    { id: 'DAY', name: '日' },
    { id: 'HOUR', name: '小時' },
  ];

export const SLA_CALENDAR_MODE_OPTIONS: readonly SlaOption<SlaCalendarMode>[] =
  [
    { id: 'CALENDAR', name: '日曆日' },
    { id: 'BUSINESS_DAY', name: '工作日' },
  ];

export const SLA_TIMEOUT_ACTION_OPTIONS: readonly SlaOption<
  SlaConfig['onTimeout']
>[] = [
  { id: 'REMIND', name: '提醒' },
  { id: 'AUTO_APPROVE', name: '自動核准' },
  { id: 'ESCALATE', name: '升級主管' },
  { id: 'TERMINATE_INSTANCE', name: '終止案件' },
];

export const DEFAULT_SLA_CONFIG: SlaConfig = {
  calendar: 'CALENDAR',
  duration: 'P2D',
  onTimeout: 'REMIND',
};

/** Builds the ISO 8601 duration for a single-unit SLA. */
export function composeSlaDuration(parts: SlaDurationParts): string {
  const value = Math.max(Math.trunc(parts.value), 1);

  return parts.unit === 'DAY' ? `P${value}D` : `PT${value}H`;
}

export const DEFAULT_QUORUM_THRESHOLD = 2;

/**
 * Sanitises a `QUORUM` threshold the same way {@link composeSlaDuration}
 * sanitises an SLA value: reject non-finite input, drop any fractional part,
 * and floor at 1. Nothing downstream rejects `threshold: 0` or a fractional
 * threshold — the publish lint only checks `decisionPolicy?.type` and the
 * engine merely clamps with `Math.max(threshold, 1)` rather than validating.
 *
 * `PERCENTAGE` additionally gets an upper bound of 100. The engine computes
 * `Math.ceil((totalCount * threshold) / 100)`, so a percentage above 100
 * always exceeds `totalCount` and the quorum can never complete.
 *
 * Lives here rather than in the designer because the LLM toolset writes the
 * same policy through `set_user_task_decision_policy`; a sanitiser that only
 * guarded the React form would leave the assistant as a hole straight past it.
 */
export function composeQuorumThreshold(
  value: number,
  thresholdType: 'COUNT' | 'PERCENTAGE',
): number {
  const sanitised = Number.isFinite(value) ? Math.max(Math.trunc(value), 1) : 1;

  return thresholdType === 'PERCENTAGE' ? Math.min(sanitised, 100) : sanitised;
}

/**
 * How many approvers a resolver is guaranteed to produce, or `null` when only
 * runtime can tell.
 *
 * Deliberately conservative: only `DIRECT` carries its member list in the
 * definition, and `INITIATOR` is always one person. Every other resolver
 * depends on the org chart at the moment the instance runs — an `ORG_MANAGER`
 * may resolve to one manager, several, or none (falling through to its
 * fallback). Guessing a count for those would reject templates that are in
 * fact fine, which is worse than the check it would buy.
 */
export function readDesignTimeApproverCount(
  resolver: ApproverResolver,
): number | null {
  if (resolver.type === 'INITIATOR') {
    return 1;
  }

  return resolver.type === 'DIRECT' ? resolver.memberIds.length : null;
}

/**
 * `true` when a policy demands more approvals than its node can ever collect,
 * which leaves the task permanently incomplete: the engine gates on
 * `completedCount >= Math.max(threshold, 1)` against the candidates this
 * resolver produced, and an ad-hoc signer opens a *separate* task rather than
 * adding a candidate to this one, so there is no runtime escape.
 *
 * Only `COUNT` can reach that state. A `PERCENTAGE` threshold resolves to
 * `Math.ceil((totalCount * threshold) / 100)`, which never exceeds
 * `totalCount` once {@link composeQuorumThreshold} has capped it at 100.
 */
export function isDecisionPolicyUnsatisfiable(
  policy: DecisionPolicy | undefined,
  resolver: ApproverResolver,
): boolean {
  if (policy?.type !== 'QUORUM' || policy.thresholdType !== 'COUNT') {
    return false;
  }

  const available = readDesignTimeApproverCount(resolver);

  return available !== null && policy.threshold > available;
}

/**
 * Reads a single-unit ISO duration back into editable parts. Returns `null`
 * for durations the designer cannot represent (mixed or sub-hour values), so
 * callers can fall back to a read-only presentation instead of silently
 * rewriting a hand-authored template.
 */
export function readSlaDurationParts(
  duration: string,
): SlaDurationParts | null {
  const dayMatch = /^P(\d+)D$/u.exec(duration.trim());

  if (dayMatch) {
    return { unit: 'DAY', value: Number(dayMatch[1]) };
  }

  const hourMatch = /^PT(\d+)H$/u.exec(duration.trim());

  return hourMatch ? { unit: 'HOUR', value: Number(hourMatch[1]) } : null;
}

/**
 * `BUSINESS_DAY` only changes how the day component is advanced, so it is
 * meaningless for hour-based durations. The designer hides the selector in
 * that case and this predicate is the single source of that rule.
 */
export function isSlaCalendarModeApplicable(duration: string): boolean {
  return readSlaDurationParts(duration)?.unit === 'DAY';
}

export const CONDITION_OPERATORS_REQUIRING_VALUE: readonly WorkflowEdgeConditionOperator[] =
  [
    'CONTAINS_ANY',
    'EQUALS',
    'GREATER_THAN',
    'GREATER_THAN_OR_EQUALS',
    'LESS_THAN',
    'LESS_THAN_OR_EQUALS',
    'NOT_EQUALS',
  ];

export interface WorkflowConnectionCandidate {
  readonly source?: string | null;
  readonly sourceHandle?: string | null;
  readonly target?: string | null;
  readonly targetHandle?: string | null;
}

/** Result of inserting a node, including the post-insert selection intent. */
export interface WorkflowNodeInsertResult {
  readonly definition: WorkflowDefinition;
  readonly editingEdgeId: string | null;
  readonly selectedEdgeIds: readonly string[];
  readonly selectedNodeId: string | null;
}

/**
 * Factory used to mint workflow edge ids. Injectable so callers (e.g. tests or
 * a deterministic reducer run) can supply stable ids; defaults to a
 * time + random suffix to match the original designer behaviour.
 */
export type WorkflowEdgeIdFactory = (source: string, target: string) => string;

export function defaultWorkflowEdgeId(source: string, target: string): string {
  return `edge_${source}_${target}_${Date.now()}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

// ── Node transforms ────────────────────────────────────────────────────────

export function renameWorkflowNode(
  node: WorkflowNode,
  label: string,
): WorkflowNode {
  if (node.type === 'startEvent') {
    return { ...node, data: { ...node.data, label } };
  }

  if (node.type === 'endEvent') {
    return { ...node, data: { ...node.data, label } };
  }

  if (node.type === 'userTask') {
    return { ...node, data: { ...node.data, label } };
  }

  if (node.type === 'serviceTask') {
    return { ...node, data: { ...node.data, label } };
  }

  if (node.type === 'exclusiveGateway') {
    return { ...node, data: { ...node.data, label } };
  }

  return { ...node, data: { ...node.data, label } };
}

/** Nodes that may carry `entryCondition`. */
export function hasWorkflowEntryCondition(
  node: WorkflowNode,
): node is Extract<WorkflowNode, { type: 'serviceTask' | 'userTask' }> {
  return node.type === 'userTask' || node.type === 'serviceTask';
}

/**
 * Sets (or, for blank text, removes) a node's entry condition. The designer's
 * 進入條件 editor and the assistant's `set_node_entry_condition` both write
 * through this, so they cannot disagree on what a blank condition means.
 */
export function setWorkflowNodeEntryCondition(
  definition: WorkflowDefinition,
  nodeId: string,
  condition: string,
): WorkflowDefinition {
  return {
    ...definition,
    nodes: definition.nodes.map((node): WorkflowNode => {
      if (node.id !== nodeId || !hasWorkflowEntryCondition(node)) {
        return node;
      }

      const rest = Object.fromEntries(
        Object.entries(node.data).filter(([key]) => key !== 'entryCondition'),
      );

      return {
        ...node,
        data: condition.trim() ? { ...rest, entryCondition: condition } : rest,
      } as WorkflowNode;
    }),
  };
}

export function applyWorkflowNodeTriggerMode(
  node: WorkflowNode,
  triggerMode: WorkflowNodeTriggerMode,
): WorkflowNode {
  if (node.type === 'startEvent') {
    return node;
  }

  if (node.type === 'endEvent') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'userTask') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'serviceTask') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'exclusiveGateway') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  return { ...node, data: { ...node.data, triggerMode } };
}

export function normalizeDesignerWorkflowDefinition(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  return normalizeSingleIncomingTriggerModes(
    removeAsyncNotifyOutgoingEdges(definition),
  );
}

export function removeAsyncNotifyOutgoingEdges(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const asyncNotifyNodeIds = new Set(
    definition.nodes
      .filter((node) => isAsyncNotifyServiceTask(node))
      .map((node) => node.id),
  );
  const edges = definition.edges.filter(
    (edge) => !asyncNotifyNodeIds.has(edge.source),
  );

  return edges.length === definition.edges.length
    ? definition
    : { ...definition, edges };
}

export function normalizeSingleIncomingTriggerModes(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const incomingEdgeCounts = definition.edges.reduce<Record<string, number>>(
    (counts, edge) => ({
      ...counts,
      [edge.target]: (counts[edge.target] ?? 0) + 1,
    }),
    {},
  );
  const nodes = definition.nodes.map((node) => {
    if (node.type === 'startEvent') {
      return node;
    }

    const incomingEdgeCount = incomingEdgeCounts[node.id] ?? 0;

    return incomingEdgeCount < 2 && node.data.triggerMode !== 'AND'
      ? applyWorkflowNodeTriggerMode(node, 'AND')
      : node;
  });
  const hasNodeChanges = nodes.some(
    (node, index) => node !== definition.nodes[index],
  );

  return hasNodeChanges ? { ...definition, nodes } : definition;
}

// ── Node / edge factories ──────────────────────────────────────────────────

/**
 * The always-valid default approver: the initiator's direct manager (one level
 * up). Needs no member/org id, so a node built purely from this passes
 * validation. New nodes start from it instead of a placeholder member id that
 * would be stored forever if the designer never removed it.
 *
 * Every new node shares this one object, so it is frozen: an in-place edit
 * that slips past the readonly types throws instead of changing them all.
 */
export const DEFAULT_MANAGER_RESOLVER: ApproverResolver = Object.freeze({
  baseFromInitiator: true,
  levelsUp: 1,
  type: 'ORG_MANAGER',
});

export function createWorkflowNode(
  type: NodePaletteType,
  index: number,
): WorkflowNode {
  const id = `${type}_${index}`;
  const base = {
    id,
    position: { x: 260 + index * 48, y: 120 + index * 42 },
  };

  if (type === 'userTask') {
    return {
      ...base,
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: true,
        approverResolver: DEFAULT_MANAGER_RESOLVER,
        decisionPolicy: { type: 'SINGLE' },
        label: `簽核節點 ${index}`,
        returnBehavior: {
          allowReturn: true,
          allowedTargets: 'INITIATOR',
          requireComment: false,
          resubmitStrategy: 'RESTART',
        },
        triggerMode: 'AND',
      },
      type,
    };
  }

  // A flow already has its 核准 end, so another one is there to say no.
  if (type === 'endEvent') {
    return {
      ...base,
      data: { endState: 'REJECTED', label: '結束', triggerMode: 'AND' },
      type,
    };
  }

  if (type === 'serviceTask') {
    return {
      ...base,
      data: {
        action: {
          channels: ['IN_APP'],
          recipients: DEFAULT_MANAGER_RESOLVER,
          type: 'NOTIFY',
        },
        label: `知會節點 ${index}`,
        triggerMode: 'AND',
      },
      type,
    };
  }

  return {
    ...base,
    data: {
      direction: 'split',
      label: `條件分流 ${index}`,
      triggerMode: 'AND',
    },
    type,
  };
}

export function readNextWorkflowNodeIndex(
  nodes: readonly WorkflowNode[],
  type: NodePaletteType,
): number {
  const usedIndexes = new Set(
    nodes
      .filter((node) => node.type === type)
      .map((node) => Number(node.id.replace(`${type}_`, '')))
      .filter((index) => Number.isInteger(index) && index > 0),
  );

  return (
    Array.from({ length: nodes.length + 1 }, (_, index) => index + 1).find(
      (index) => !usedIndexes.has(index),
    ) ?? nodes.length + 1
  );
}

export function createWorkflowEdge(
  source: string,
  target: string,
  data: WorkflowEdgeData,
  createId: WorkflowEdgeIdFactory = defaultWorkflowEdgeId,
): WorkflowEdge {
  return {
    data,
    id: createId(source, target),
    source,
    sourceHandle: WORKFLOW_OUTPUT_HANDLE_ID,
    target,
    targetHandle: WORKFLOW_INPUT_HANDLE_ID,
    type: 'smoothstep',
  };
}

export function readInsertedOutgoingEdgeData(
  node: WorkflowNode,
): WorkflowEdgeData {
  if (node.type === 'exclusiveGateway') {
    return { isDefault: true, label: '其他情況' };
  }

  return {};
}

// ── Node insertion ─────────────────────────────────────────────────────────

export function insertWorkflowNodeIntoDefinition({
  createId = defaultWorkflowEdgeId,
  definition,
  node,
  selectedEdgeId,
  selectedNodeId,
}: {
  readonly createId?: WorkflowEdgeIdFactory;
  readonly definition: WorkflowDefinition;
  readonly node: WorkflowNode;
  readonly selectedEdgeId: string | null;
  readonly selectedNodeId: string | null;
}): WorkflowNodeInsertResult {
  const selectedEdge = selectedEdgeId
    ? (definition.edges.find((edge) => edge.id === selectedEdgeId) ?? null)
    : null;
  const selectedNode = selectedNodeId
    ? (definition.nodes.find((candidate) => candidate.id === selectedNodeId) ??
      null)
    : null;

  if (selectedEdge) {
    return insertWorkflowNodeAtEdge(definition, node, selectedEdge, createId);
  }

  if (selectedNode) {
    return insertWorkflowNodeAfterNode(
      definition,
      node,
      selectedNode,
      createId,
    );
  }

  return {
    definition: { ...definition, nodes: [...definition.nodes, node] },
    editingEdgeId: null,
    selectedEdgeIds: [],
    selectedNodeId: node.id,
  };
}

export function insertWorkflowNodeAtEdge(
  definition: WorkflowDefinition,
  node: WorkflowNode,
  edge: WorkflowEdge,
  createId: WorkflowEdgeIdFactory = defaultWorkflowEdgeId,
): WorkflowNodeInsertResult {
  if (!isWorkflowNodeInputConnectable(node)) {
    return {
      definition,
      editingEdgeId: null,
      selectedEdgeIds: [edge.id],
      selectedNodeId: null,
    };
  }

  if (!isWorkflowNodeOutputConnectable(node)) {
    const incomingEdge = createWorkflowEdge(edge.source, node.id, {}, createId);

    return {
      definition: {
        ...definition,
        edges: [...definition.edges, incomingEdge],
        nodes: [...definition.nodes, node],
      },
      editingEdgeId: null,
      selectedEdgeIds: [],
      selectedNodeId: node.id,
    };
  }

  const incomingEdge = createWorkflowEdge(
    edge.source,
    node.id,
    edge.data,
    createId,
  );
  const outgoingEdge = createWorkflowEdge(
    node.id,
    edge.target,
    readInsertedOutgoingEdgeData(node),
    createId,
  );
  const shouldEditOutgoingEdge = isExclusiveGatewaySourceEdge(outgoingEdge, [
    ...definition.nodes,
    node,
  ]);

  return {
    definition: {
      ...definition,
      edges: definition.edges.flatMap((currentEdge) =>
        currentEdge.id === edge.id
          ? [incomingEdge, outgoingEdge]
          : [currentEdge],
      ),
      nodes: [...definition.nodes, node],
    },
    editingEdgeId: shouldEditOutgoingEdge ? outgoingEdge.id : null,
    selectedEdgeIds: shouldEditOutgoingEdge ? [outgoingEdge.id] : [],
    selectedNodeId: shouldEditOutgoingEdge ? null : node.id,
  };
}

export function insertWorkflowNodeAfterNode(
  definition: WorkflowDefinition,
  node: WorkflowNode,
  sourceNode: WorkflowNode,
  createId: WorkflowEdgeIdFactory = defaultWorkflowEdgeId,
): WorkflowNodeInsertResult {
  if (!isWorkflowNodeOutputConnectable(sourceNode)) {
    return {
      definition: { ...definition, nodes: [...definition.nodes, node] },
      editingEdgeId: null,
      selectedEdgeIds: [],
      selectedNodeId: node.id,
    };
  }

  const firstOutgoingEdge =
    definition.edges.find((edge) => edge.source === sourceNode.id) ?? null;

  if (firstOutgoingEdge && isWorkflowNodeOutputConnectable(node)) {
    return insertWorkflowNodeAtEdge(
      definition,
      node,
      firstOutgoingEdge,
      createId,
    );
  }

  const endNodes = definition.nodes.filter(
    (candidate) => candidate.type === 'endEvent',
  );
  // A stage added at the tail goes on to the 核准 end, never to a 拒絕 one
  // while there is a choice.
  const endNode =
    endNodes.find((candidate) => candidate.data.endState !== 'REJECTED') ??
    endNodes[0];

  if (
    endNode &&
    sourceNode.id !== endNode.id &&
    isWorkflowNodeOutputConnectable(node)
  ) {
    const incomingEdge = createWorkflowEdge(
      sourceNode.id,
      node.id,
      {},
      createId,
    );
    const outgoingEdge = createWorkflowEdge(
      node.id,
      endNode.id,
      readInsertedOutgoingEdgeData(node),
      createId,
    );
    const shouldEditOutgoingEdge = isExclusiveGatewaySourceEdge(outgoingEdge, [
      ...definition.nodes,
      node,
    ]);

    return {
      definition: {
        ...definition,
        edges: [...definition.edges, incomingEdge, outgoingEdge],
        nodes: [...definition.nodes, node],
      },
      editingEdgeId: shouldEditOutgoingEdge ? outgoingEdge.id : null,
      selectedEdgeIds: shouldEditOutgoingEdge ? [outgoingEdge.id] : [],
      selectedNodeId: shouldEditOutgoingEdge ? null : node.id,
    };
  }

  const incomingEdge = createWorkflowEdge(sourceNode.id, node.id, {}, createId);

  return {
    definition: {
      ...definition,
      edges: [...definition.edges, incomingEdge],
      nodes: [...definition.nodes, node],
    },
    editingEdgeId: null,
    selectedEdgeIds: [],
    selectedNodeId: node.id,
  };
}

// ── Fallback / emptiness ───────────────────────────────────────────────────

export function readFallbackWorkflowDefinition(): WorkflowDefinition {
  return {
    edges: [],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 80, y: 160 },
        type: 'startEvent',
      },
      {
        data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
        id: 'end',
        position: { x: 560, y: 160 },
        type: 'endEvent',
      },
    ],
  };
}

export function isEmptyDesignerWorkflowDefinition(
  definition: WorkflowDefinition,
): boolean {
  return (
    definition.edges.length === 0 &&
    definition.nodes.length === 2 &&
    definition.nodes.some((node) => node.type === 'startEvent') &&
    definition.nodes.some((node) => node.type === 'endEvent')
  );
}

// ── Connection rules ───────────────────────────────────────────────────────

export function isWorkflowConnectionValid(
  connection: WorkflowConnectionCandidate,
  nodes: readonly WorkflowNode[],
): boolean {
  const sourceNode = connection.source
    ? (nodes.find((node) => node.id === connection.source) ?? null)
    : null;
  const targetNode = connection.target
    ? (nodes.find((node) => node.id === connection.target) ?? null)
    : null;

  return (
    Boolean(sourceNode) &&
    Boolean(targetNode) &&
    connection.source !== connection.target &&
    connection.sourceHandle === WORKFLOW_OUTPUT_HANDLE_ID &&
    connection.targetHandle === WORKFLOW_INPUT_HANDLE_ID &&
    Boolean(sourceNode && isWorkflowNodeOutputConnectable(sourceNode)) &&
    Boolean(targetNode && isWorkflowNodeInputConnectable(targetNode))
  );
}

/**
 * The start always stays, and so does the last end. Pass the flow's `nodes` to
 * let an extra end go; without them every end counts as the last one.
 */
export function isWorkflowNodeRemovable(
  node: WorkflowNode,
  nodes: readonly WorkflowNode[] = [],
): boolean {
  return node.type === 'endEvent'
    ? nodes.filter((candidate) => candidate.type === 'endEvent').length > 1
    : node.type !== 'startEvent';
}

export function isWorkflowNodeInputConnectable(node: WorkflowNode): boolean {
  return node.type !== 'startEvent';
}

export function isWorkflowNodeOutputConnectable(node: WorkflowNode): boolean {
  return node.type !== 'endEvent' && !isAsyncNotifyServiceTask(node);
}

export function isAsyncNotifyServiceTask(node: WorkflowNode): boolean {
  return node.type === 'serviceTask' && node.data.action.type === 'NOTIFY';
}

export function isExclusiveGatewaySourceEdge(
  edge: WorkflowEdge,
  nodes: readonly WorkflowNode[],
): boolean {
  return nodes.some(
    (node) => node.id === edge.source && node.type === 'exclusiveGateway',
  );
}

export function isParallelGatewaySourceEdge(
  edge: WorkflowEdge,
  nodes: readonly WorkflowNode[],
): boolean {
  return nodes.some(
    (node) => node.id === edge.source && node.type === 'parallelGateway',
  );
}

/**
 * `true` for an exclusive gateway whose single outgoing edge the engine takes
 * without evaluating a condition: `direction` is not `'split'` (absent or any
 * other value included) and it has exactly one outgoing edge, which is the
 * default or has none of `condition`, `conditionFieldKey`,
 * `conditionOperator`, `conditionValue` set.
 *
 * Sufficient, not necessary, and more conservative than the engine: the engine
 * also takes straight through an edge whose `condition` is blank and that lacks
 * `conditionFieldKey` or `conditionOperator`, and entering the gateway may
 * still wait on incoming tokens (`isNodeEntryReady`).
 */
export function isPassThroughExclusiveGateway(
  node: WorkflowNode,
  edges: readonly WorkflowEdge[],
): boolean {
  if (node.type !== 'exclusiveGateway' || node.data.direction === 'split') {
    return false;
  }

  const outgoing = edges.filter((edge) => edge.source === node.id);

  return (
    outgoing.length === 1 &&
    outgoing.every(
      (edge) =>
        Boolean(edge.data.isDefault) ||
        !(
          edge.data.condition ||
          edge.data.conditionFieldKey ||
          edge.data.conditionOperator ||
          edge.data.conditionValue
        ),
    )
  );
}

/**
 * `true` when an edge carries a finished condition. A condition is stored as a
 * CEL expression, as structured fields, or as both: the designer writes both,
 * but a definition built in code may carry only the structured fields, which
 * the engine evaluates on their own. A field picked without an operator, or
 * without the value its operator compares with, is still unfinished.
 */
export function hasCompleteEdgeCondition({
  condition,
  conditionFieldKey,
  conditionOperator,
  conditionValue,
}: WorkflowEdgeData): boolean {
  return Boolean(
    condition?.trim() ||
    (conditionFieldKey &&
      conditionOperator &&
      (conditionOperator === 'CONTAINS_ANY'
        ? readConditionValueList(conditionValue).length > 0
        : conditionValue ||
          !shouldConditionOperatorUseValue(conditionOperator))),
  );
}

/**
 * The nodes an approver at `nodeId` may send a case back to when the node lets
 * them pick (`returnBehavior.allowedTargets: 'ANY'`): the start event, which
 * hands the case back to the applicant, and every other user task that comes
 * before `nodeId`: one with a path to `nodeId` that the start event also
 * reaches without passing through `nodeId`. Gateways, notify steps, the end
 * event and the stages after `nodeId` are left out: returning to the end event
 * would approve the case, and returning to a later stage would skip the ones in
 * between. The second condition is what keeps a loop honest — a stage after
 * `nodeId` that loops back to it has a path to it too, but the start event
 * only reaches it through `nodeId`. Listed in definition order, which is the
 * order the return dialog shows.
 */
export function readSelectableReturnTargetNodeIds(
  definition: WorkflowDefinition,
  nodeId: string,
): readonly string[] {
  const walk = (
    frontier: readonly string[],
    visited: ReadonlySet<string>,
    step: (ids: readonly string[]) => readonly string[],
  ): ReadonlySet<string> => {
    const fresh = [...new Set(frontier)].filter(
      (candidateId) => !visited.has(candidateId),
    );

    return fresh.length
      ? walk(step(fresh), new Set([...visited, ...fresh]), step)
      : visited;
  };
  // Built once per call, so each step of a walk reads only the edges of its
  // frontier instead of scanning every edge.
  const readNeighbours = (
    from: 'source' | 'target',
  ): ((ids: readonly string[]) => readonly string[]) => {
    const to = from === 'source' ? 'target' : 'source';
    const neighboursById = definition.edges.reduce(
      (map, edge) =>
        map.set(edge[from], [...(map.get(edge[from]) ?? []), edge[to]]),
      new Map<string, readonly string[]>(),
    );

    return (ids) => ids.flatMap((id) => neighboursById.get(id) ?? []);
  };
  const upstreamNodeIds = walk(
    [nodeId],
    new Set<string>(),
    readNeighbours('target'),
  );
  // Seeding the visited set with `nodeId` stops the forward walk there, so
  // what it reaches is what the start event reaches without passing through.
  const reachedBeforeNodeIds = walk(
    definition.nodes
      .filter((node) => node.type === 'startEvent' && node.id !== nodeId)
      .map((node) => node.id),
    new Set([nodeId]),
    readNeighbours('source'),
  );

  return definition.nodes
    .filter(
      (node) =>
        node.id !== nodeId &&
        upstreamNodeIds.has(node.id) &&
        reachedBeforeNodeIds.has(node.id) &&
        (node.type === 'startEvent' || node.type === 'userTask'),
    )
    .map((node) => node.id);
}

/**
 * Every way the engine skips a node instead of giving it a task, and the
 * `TOKEN_ADVANCED` payload key each one writes. The engine writes these keys
 * and reads them back from here, and `readLastApprovedStageApprovals` reads
 * them to tell that a stage's approval was overtaken by a skip, so there is one
 * spelling of each key. The two chain settings that can skip a node share one
 * key.
 */
export const STAGE_SKIP_PAYLOADS = {
  ENTRY_CONDITION: { skippedByEntryCondition: true },
  INITIATOR: { skippedByInitiatorExclusion: true },
  MANAGER_CHAIN_REACHED: { skippedByManagerChainReached: true },
  NODE_ACTORS: { skippedByNodeActorExclusion: true },
  FORM_MEMBERS: { skippedByFormMembers: true },
} as const satisfies Readonly<Record<string, Readonly<Record<string, true>>>>;

/** Every `TOKEN_ADVANCED` payload key that says a node was skipped. */
export const ANY_STAGE_SKIP_PAYLOAD_KEYS: readonly string[] = Object.values(
  STAGE_SKIP_PAYLOADS,
).flatMap((payload): readonly string[] => Object.keys(payload));

/**
 * What `readLastApprovedStageApprovals` needs of an activity log row: the
 * event type, the node it names, the task it names, and its payload. Both the
 * engine's entity and the client's record satisfy it.
 */
export interface LastApprovedStageLog {
  readonly eventType: string;
  readonly nodeId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  /**
   * The task the row is about. With the `TASK_CREATED` rows read too, it puts
   * each decision on its round (see `readLastApprovedStageApprovals`); a row
   * without it reads as a round of its own that is never the latest.
   */
  readonly taskId?: string | null;
}

/**
 * The approvals a person gave on a case that still stand, for
 * `returnBehavior.returnToLastApprovedStage`: the node of each, oldest first.
 * `logs` are the case's activity logs in write order (`seq`, never
 * `createdAt`, which is the transaction's start and can disagree with the
 * order under concurrency). The engine and the dialog both call this, so they
 * cannot compute different targets. Scanning in order:
 *
 * 0. `TASK_CREATED` records the round of its task: `payload.tokenId`, the
 *    token the task was made on. A round is one node on one token (a token
 *    never passes a node twice: a return opens a new token, a transfer's or a
 *    recall's replacement task keeps it), the batch `excludeNodeActors` reads.
 * 1. `TASK_DECIDED` with `payload.action` `APPROVED` and no `payload.automatic`
 *    adds an approval, which remembers its `payload.decisionId` and its round.
 *    One with `payload.automatic` (an SLA timeout approval, not a person
 *    signing) voids that node's approvals from older rounds instead: the
 *    stage's latest round went through on the timeout, and an older round's
 *    signature does not stand in for it (the same rule `excludeNodeActors`
 *    applies to an unsigned latest batch). An approval a person gave in the
 *    same round, such as a co-signer on an all-must-approve stage who signed
 *    before another timed out, stands. Ad-hoc approvals go by their round
 *    like the rest. An automatic approval whose round is unknown (no
 *    `taskId`, or no `TASK_CREATED` for it) voids all of the node's
 *    approvals so far.
 * 2. `TASK_RECALLED` voids the approval its `payload.decisionId` names: the
 *    signer took it back, so the stage was not approved after all. A signer who
 *    approves again after the recall adds a new one.
 * 3. A `TOKEN_ADVANCED` on a node with one of {@link ANY_STAGE_SKIP_PAYLOAD_KEYS}
 *    voids that node's approvals so far: the last thing that happened to the
 *    stage was a skip, which beats an older signature. An approval written
 *    after the skip stands.
 * 4. `INSTANCE_RESUBMITTED` with `payload.resubmitStrategy` `RESTART` voids
 *    every approval so far: the case runs from the start again.
 *    `FROM_RETURN_POINT` voids nothing, since the stages before the return
 *    point are not run again.
 *
 * Other rows change nothing.
 */
export function readLastApprovedStageApprovals(
  logs: readonly LastApprovedStageLog[],
): readonly string[] {
  interface Standing {
    readonly decisionId: string | null;
    readonly nodeId: string;
    /** The token of the approval's task; `null` when the round is unknown. */
    readonly tokenId: string | null;
  }

  interface Scan {
    readonly standing: readonly Standing[];
    /** `TASK_CREATED` so far: each task's token. */
    readonly tokenIdByTaskId: ReadonlyMap<string, string>;
  }

  return logs
    .reduce<Scan>(
      (scan, { eventType, nodeId, payload, taskId }) => {
        const { standing, tokenIdByTaskId } = scan;
        const keep = (next: readonly Standing[]): Scan => ({
          standing: next,
          tokenIdByTaskId,
        });
        const tokenId =
          typeof taskId === 'string'
            ? (tokenIdByTaskId.get(taskId) ?? null)
            : null;

        if (eventType === 'TASK_CREATED') {
          const createdTokenId = payload['tokenId'];

          return typeof taskId === 'string' &&
            typeof createdTokenId === 'string'
            ? {
                standing,
                tokenIdByTaskId: new Map([
                  ...tokenIdByTaskId,
                  [taskId, createdTokenId],
                ]),
              }
            : scan;
        }

        if (
          eventType === 'TASK_DECIDED' &&
          nodeId !== null &&
          payload['action'] === 'APPROVED' &&
          payload['automatic'] !== undefined
        ) {
          return keep(
            standing.filter(
              (approval) =>
                approval.nodeId !== nodeId ||
                (tokenId !== null && approval.tokenId === tokenId),
            ),
          );
        }

        if (eventType === 'TASK_DECIDED') {
          return nodeId !== null &&
            payload['action'] === 'APPROVED' &&
            payload['automatic'] === undefined
            ? keep([
                ...standing,
                {
                  decisionId:
                    typeof payload['decisionId'] === 'string'
                      ? payload['decisionId']
                      : null,
                  nodeId,
                  tokenId,
                },
              ])
            : scan;
        }

        if (eventType === 'TASK_RECALLED') {
          const decisionId = payload['decisionId'];

          return typeof decisionId === 'string'
            ? keep(
                standing.filter(
                  (approval) => approval.decisionId !== decisionId,
                ),
              )
            : scan;
        }

        if (eventType === 'TOKEN_ADVANCED') {
          return nodeId !== null &&
            ANY_STAGE_SKIP_PAYLOAD_KEYS.some((key) => payload[key] === true)
            ? keep(standing.filter((approval) => approval.nodeId !== nodeId))
            : scan;
        }

        if (eventType === 'INSTANCE_RESUBMITTED') {
          return payload['resubmitStrategy'] === 'RESTART' ? keep([]) : scan;
        }

        return scan;
      },
      { standing: [], tokenIdByTaskId: new Map<string, string>() },
    )
    .standing.map((approval) => approval.nodeId);
}

/**
 * The stage a `returnBehavior.returnToLastApprovedStage` return from `nodeId`
 * goes to: the candidate (a user task before `nodeId`, per
 * `readSelectableReturnTargetNodeIds`, the start event left out) that appears
 * last in `approvedNodeIds`, the standing approvals oldest first as
 * `readLastApprovedStageApprovals` returns them. Approvals on nodes outside the
 * candidates (a stage after `nodeId`, a gateway) are not considered. With no
 * candidate approved, the start event comes back, which returns the case to the
 * applicant: the same target the plain `PREVIOUS` gives at the first stage.
 *
 * Throws when the definition has no start event, like the engine's default
 * return target does.
 */
export function readLastApprovedReturnTargetNodeId(
  definition: WorkflowDefinition,
  nodeId: string,
  approvedNodeIds: readonly string[],
): string {
  const startNode = definition.nodes.find((node) => node.type === 'startEvent');

  if (!startNode) {
    throw new Error('Workflow does not include a startEvent');
  }

  const candidateIds = new Set(
    readSelectableReturnTargetNodeIds(definition, nodeId).filter(
      (candidateId) =>
        definition.nodes.find((node) => node.id === candidateId)?.type ===
        'userTask',
    ),
  );

  return (
    [...approvedNodeIds]
      .reverse()
      .find((approvedNodeId) => candidateIds.has(approvedNodeId)) ??
    startNode.id
  );
}

export function toggleSelectedEdgeId(
  edgeIds: readonly string[],
  edgeId: string,
): readonly string[] {
  return edgeIds.includes(edgeId)
    ? edgeIds.filter((currentEdgeId) => currentEdgeId !== edgeId)
    : [...edgeIds, edgeId];
}

// ── Validation ─────────────────────────────────────────────────────────────

export function readWorkflowDefinitionIssue(
  definition: WorkflowDefinition,
): string | null {
  const incompleteUserTaskNode = definition.nodes.find(
    (node) =>
      node.type === 'userTask' &&
      Boolean(readApproverResolverIssue(node.data.approverResolver)),
  );
  const unsatisfiableQuorumNode = definition.nodes.find(
    (node) =>
      node.type === 'userTask' &&
      isDecisionPolicyUnsatisfiable(
        node.data.decisionPolicy,
        node.data.approverResolver,
      ),
  );
  const excludeInitiatorNode = definition.nodes.find(
    (node) =>
      node.type === 'userTask' &&
      Boolean(
        readExcludeInitiatorIssue(node.data.excludeInitiator),
      ),
  );
  const initiatorApproverExcludedIssue =
    definition.nodes
      .map((node) => readInitiatorApproverExcludedIssue(node))
      .find((issue): issue is string => issue !== null) ?? null;
  // Shape only: whether the stages sit upstream is a publish-time graph rule
  // (`readExcludeNodeActorsIssues`), so a draft can be saved unfinished.
  const excludeNodeActorsIssue =
    definition.nodes
      .map((node) =>
        node.type === 'userTask'
          ? readExcludeNodeActorsShapeIssue(node.data.excludeNodeActors)
          : null,
      )
      .find((issue): issue is string => issue !== null) ?? null;
  // Shape only too: whether the fields exist is a publish-time form rule.
  const excludeFormMembersIssue =
    definition.nodes
      .map((node) =>
        node.type === 'userTask'
          ? readExcludeFormMembersShapeIssue(node.data.excludeFormMembers)
          : null,
      )
      .find((issue): issue is string => issue !== null) ?? null;
  const notifyNodeIssue =
    definition.nodes
      .map((node) => readNotifyServiceTaskIssue(node))
      .find((issue): issue is string => issue !== null) ?? null;
  const passThroughGatewayIds = new Set(
    definition.nodes
      .filter((node) => isPassThroughExclusiveGateway(node, definition.edges))
      .map((node) => node.id),
  );
  const incompleteConditionEdge = definition.edges.find(
    (edge) =>
      isExclusiveGatewaySourceEdge(edge, definition.nodes) &&
      !passThroughGatewayIds.has(edge.source) &&
      !edge.data.isDefault &&
      !hasCompleteEdgeCondition(edge.data),
  );
  // An exclusive gateway must keep one "其他情況" (default) outgoing edge,
  // otherwise the flow has no path when none of the conditions match — except
  // one the engine moves straight through (`isPassThroughExclusiveGateway`).
  const gatewayMissingDefault = definition.nodes.find((node) => {
    if (
      node.type !== 'exclusiveGateway' ||
      isPassThroughExclusiveGateway(node, definition.edges)
    ) {
      return false;
    }

    const outgoing = definition.edges.filter((edge) => edge.source === node.id);

    return outgoing.length > 0 && !outgoing.some((edge) => edge.data.isDefault);
  });

  if (incompleteUserTaskNode && incompleteUserTaskNode.type === 'userTask') {
    return readApproverResolverIssue(
      incompleteUserTaskNode.data.approverResolver,
    );
  }

  const chainPolicyNode = definition.nodes.find(
    (node) =>
      node.type === 'userTask' &&
      isOrgManagerChainDecisionPolicyInvalid(
        node.data.approverResolver,
        node.data.decisionPolicy,
      ),
  );

  if (chainPolicyNode && chainPolicyNode.type === 'userTask') {
    return `簽核節點「${chainPolicyNode.data.label}」使用「沿主管鏈簽核」時，決策方式必須是「依序簽核或全部同意」，否則任一位主管簽完就會結案。`;
  }

  if (
    unsatisfiableQuorumNode &&
    unsatisfiableQuorumNode.type === 'userTask' &&
    unsatisfiableQuorumNode.data.decisionPolicy?.type === 'QUORUM'
  ) {
    return (
      `簽核節點「${unsatisfiableQuorumNode.data.label}」的門檻人數為 ` +
      `${unsatisfiableQuorumNode.data.decisionPolicy.threshold}，` +
      `但只指定了 ${readDesignTimeApproverCount(unsatisfiableQuorumNode.data.approverResolver)} 位簽核者，` +
      '這一關將永遠無法通過。請降低門檻人數或增加簽核者。'
    );
  }

  if (excludeInitiatorNode && excludeInitiatorNode.type === 'userTask') {
    return readExcludeInitiatorIssue(
      excludeInitiatorNode.data.excludeInitiator,
    );
  }

  if (initiatorApproverExcludedIssue) {
    return initiatorApproverExcludedIssue;
  }

  if (excludeNodeActorsIssue) {
    return excludeNodeActorsIssue;
  }

  if (excludeFormMembersIssue) {
    return excludeFormMembersIssue;
  }

  if (notifyNodeIssue) {
    return notifyNodeIssue;
  }

  if (incompleteConditionEdge) {
    return '條件分流的每條輸出連線都需要先設定條件。';
  }

  if (gatewayMissingDefault) {
    return '條件分流需要保留一條「其他情況」預設路徑（用 set_edge_default 將其中一條輸出連線設為預設）。';
  }

  return null;
}

/**
 * The designer-facing issue for one NOTIFY service task, or `null` for any
 * other node. Exported so every validation entry point (this module's
 * {@link readWorkflowDefinitionIssue} and the template designer's own
 * pre-save check) applies the same NOTIFY rule.
 */
export function readNotifyServiceTaskIssue(node: WorkflowNode): string | null {
  if (node.type !== 'serviceTask' || node.data.action.type !== 'NOTIFY') {
    return null;
  }

  const action = node.data.action;
  const structureIssue = readNotifyWebhookStructureIssues(action.webhooks)[0];

  if (structureIssue) {
    return readNotifyWebhookIssueMessage(structureIssue, node.data.label);
  }

  if (!action.recipients?.type) {
    return readNotifyWebhookTargets(action).length > 0
      ? '知會節點的知會對象設定格式錯誤。'
      : '知會節點需要至少一位知會對象或一個 Webhook。';
  }

  if (isNotifyRecipientsEmpty(action.recipients)) {
    return readNotifyWebhookTargets(action).length > 0
      ? null
      : '知會節點需要至少一位知會對象或一個 Webhook。';
  }

  return readNotifyRecipientsIssue(action.recipients);
}

/**
 * The designer-facing issue for a node's `excludeInitiator` setting, or `null`
 * when it is absent or well-formed. Whether the setting suits the node's
 * approver source is {@link readInitiatorApproverExcludedIssue}.
 */
export function readExcludeInitiatorIssue(
  config: ExcludeInitiatorConfig | undefined,
): string | null {
  if (config === undefined) {
    return null;
  }

  return EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.includes(config?.whenEmpty)
    ? null
    : '簽核節點的「申請人不可自簽」需要指定沒有其他簽核人時的處理方式。';
}

/**
 * The designer-facing issue for a stage the initiator signs (`INITIATOR`) that
 * also keeps the initiator out (`excludeInitiator`), or `null`: the only
 * approver the stage has could never sign it. The node's name is the only text
 * in 「」, because the designer finds the node an issue is about by it.
 */
export function readInitiatorApproverExcludedIssue(
  node: WorkflowNode,
): string | null {
  return node.type === 'userTask' &&
    node.data.excludeInitiator !== undefined &&
    node.data.approverResolver?.type === 'INITIATOR'
    ? `簽核節點「${node.data.label}」由申請人本人簽核，不能同時設定申請人不可自簽，否則這一關沒有人可以簽。`
    : null;
}

/**
 * The shape problem of a node's `excludeNodeActors` setting, or `null` when it
 * is absent or well-formed: at least one id, text only, no repeats, and a
 * known `whenEmpty`. Needs no graph, so it can block saving a draft the way
 * {@link readExcludeInitiatorIssue} does; the graph rules are
 * {@link readExcludeNodeActorsIssues}.
 */
export function readExcludeNodeActorsShapeIssue(
  config: ExcludeNodeActorsConfig | undefined,
): string | null {
  if (config === undefined) {
    return null;
  }

  // Raw JSON that has not been linted yet can carry anything here.
  const rawNodeIds: unknown = config?.nodeIds;
  const nodeIds: readonly unknown[] = Array.isArray(rawNodeIds)
    ? rawNodeIds
    : [];

  if (nodeIds.length === 0) {
    return '簽核節點的「不可與前關同一人」需要指定前面的簽核關卡。';
  }

  if (
    nodeIds.some((id) => typeof id !== 'string' || id.trim() === '') ||
    new Set(nodeIds).size !== nodeIds.length
  ) {
    return '「不可與前關同一人」所選的前面關卡不可重複，也不可留白。';
  }

  return EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.includes(config.whenEmpty)
    ? null
    : '簽核節點的「不可與前關同一人」需要指定沒有其他簽核人時的處理方式。';
}

/** Options of {@link readExcludeNodeActorsIssues}. */
export interface ExcludeNodeActorsIssueOptions {
  /**
   * `true` accepts a listed stage that can be skipped or pass without a
   * signer: the engine (from the release that added this option) reads a stage
   * skipped the last time the case reached it as "nobody signed", so it
   * excludes nobody. Omitted or `false` refuses such a stage, the rule every
   * earlier release applied. The default stays strict so an engine that
   * predates the option, calling this with three arguments, never publishes a
   * template it would mis-read.
   */
  readonly allowSkippableStages?: boolean;
}

/**
 * The designer-facing issues for a node's `excludeNodeActors` setting ("this
 * stage's approver cannot be the person who approved an earlier stage");
 * `[]` when it is absent or sound. `nodeId` is the node that carries the
 * setting. The setting is checked in this order and stops at the first group
 * that fails:
 *
 * 1. shape ({@link readExcludeNodeActorsShapeIssue}) and never the node itself;
 * 2. every listed node exists and is a `userTask`;
 * 3. each listed node on its own passes the position rules that
 *    {@link readNodeActorSourceIssues} applies to a `NODE_ACTOR` source (same
 *    judgement, wording about the exclusion):
 *    - every path from the start to `nodeId` goes through it, checked for
 *      each listed node separately (never "one of them covers it");
 *    - it is upstream of `nodeId`;
 * 4. `whenEmpty: 'SKIP_NODE'` is refused on a node whose approver fills
 *    fields in, for the same reason `excludeInitiator` is.
 *
 * With `options.allowSkippableStages: true` a listed node may be a stage that
 * can be skipped or pass without a signer ({@link readNodeActorSourceSkipReasons}
 * is not applied, unlike for a `NODE_ACTOR` source, which has to name a
 * signer). The engine reads what a listed node did the last time the case
 * reached it, and a skip then excludes nobody, so a stage that did not run this
 * round cannot leave an earlier round's approver in the exclusion list.
 * Without it (the default) such a stage is refused, as in every earlier
 * release: a host that wants "never the same person as an earlier stage" to
 * hold even when that stage is skipped keeps the default.
 *
 * Why every listed node still has to be on every path: a path that bypasses
 * the listed node never reaches it, so nothing records a skip for it, and
 * after a return the engine would read the approver of an earlier round of
 * that node, who never signed an earlier stage on this path.
 *
 * The `NODE_ACTOR` rule "two sources on different branches of one parallel
 * split" is not applied a second time. A listed node that sits on a parallel
 * branch is still refused by the coverage rule above, though: coverage reads a
 * parallel gateway like an exclusive one, the same limit `NODE_ACTOR` has, so
 * such stages have to be chained one after another instead.
 */
export function readExcludeNodeActorsIssues(
  definition: WorkflowDefinition,
  nodeId: string,
  config: ExcludeNodeActorsConfig | undefined,
  options: ExcludeNodeActorsIssueOptions = {},
): readonly string[] {
  if (config === undefined) {
    return [];
  }

  const shapeIssue = readExcludeNodeActorsShapeIssue(config);

  if (shapeIssue !== null) {
    return [shapeIssue];
  }

  const sourceNodeIds = config.nodeIds;

  if (sourceNodeIds.includes(nodeId)) {
    return ['「不可與前關同一人」所選的前面關卡不可以是自己。'];
  }

  const labelOf = (id: string): string => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.data.label ? `「${node.data.label}」` : `「${id}」`;
  };
  const sourceNodes = sourceNodeIds.map((id) =>
    definition.nodes.find((candidate) => candidate.id === id),
  );
  const missingId = sourceNodeIds.find(
    (id, index) => sourceNodes[index] === undefined,
  );

  if (missingId !== undefined) {
    return [`「不可與前關同一人」所選的前面關卡「${missingId}」不存在。`];
  }

  const notUserTaskId = sourceNodeIds.find(
    (id, index) => sourceNodes[index]?.type !== 'userTask',
  );

  if (notUserTaskId !== undefined) {
    return [
      `「不可與前關同一人」所選的前面關卡 ${labelOf(notUserTaskId)} 不是簽核關卡。`,
    ];
  }

  const stageIssues =
    options.allowSkippableStages === true
      ? readSourceStagePositionIssues(
          definition,
          nodeId,
          sourceNodeIds,
          sourceNodeIds.map((id) => [id]),
          EXCLUDE_NODE_ACTORS_STAGE_TEXTS,
        )
      : readSourceStageIssues(
          definition,
          nodeId,
          sourceNodeIds,
          sourceNodeIds.map((id) => [id]),
          EXCLUDE_NODE_ACTORS_SIGNED_STAGE_TEXTS,
        );

  if (stageIssues.length > 0) {
    return stageIssues;
  }

  const self = definition.nodes.find((node) => node.id === nodeId);

  return config.whenEmpty === 'SKIP_NODE' &&
    self?.type === 'userTask' &&
    readNodeFillGrantFieldKeys(self).size > 0
    ? [
        `簽核節點 ${labelOf(nodeId)} 有可由簽核人填寫的欄位，「不可與前關同一人」不能選擇略過此節點。`,
      ]
    : [];
}

/**
 * The shape problem of a node's `excludeFormMembers` setting, or `null` when
 * it is absent or well-formed: at least one field key, text only, no repeats,
 * and a known `whenEmpty`. Needs no form schema, so it can block saving a
 * draft; whether each key names a usable member field is a publish-time rule.
 */
export function readExcludeFormMembersShapeIssue(
  config: ExcludeFormMembersConfig | undefined,
): string | null {
  if (config === undefined) {
    return null;
  }

  // Raw JSON that has not been linted yet can carry anything here.
  const rawFormPaths: unknown = config?.formPaths;
  const formPaths: readonly unknown[] = Array.isArray(rawFormPaths)
    ? rawFormPaths
    : [];

  if (formPaths.length === 0) {
    return '簽核節點的「表單中的人員不可簽核」需要指定表單的人員欄位。';
  }

  if (
    formPaths.some((path) => typeof path !== 'string' || path.trim() === '') ||
    new Set(formPaths).size !== formPaths.length
  ) {
    return '「表單中的人員不可簽核」所選的表單欄位不可重複，也不可留白。';
  }

  return EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES.includes(config.whenEmpty)
    ? null
    : '簽核節點的「表單中的人員不可簽核」需要指定沒有其他簽核人時的處理方式。';
}

/**
 * The `whenEmpty` a stage starts with when `excludeFormMembers` is turned on
 * without choosing one: hand over to the manager of whoever was kept out. A
 * manager chain that continues an earlier one cannot hand over to a manager,
 * so it stops with an error instead. `resolver` is the stage's approver source.
 */
export function readDefaultExcludeFormMembersWhenEmpty(
  resolver: ApproverResolver | undefined,
): ExcludeFormMembersWhenEmpty {
  return resolver?.type === 'ORG_MANAGER_CHAIN' &&
    resolver.startFrom?.type === 'CHAIN_CONTINUATION'
    ? 'FAIL'
    : 'EXCLUDED_APPROVER_MANAGER';
}

/**
 * The line {@link readExcludeFormMembersIssues} reports when a node keeps out
 * the very field that names its approver and does not hand over to a manager.
 */
export const EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE =
  '簽核節點的「表單中的人員不可簽核」包含簽核人的來源欄位，此關會無人可簽；請移除該欄位，或改由原簽核人的主管簽核。';

/**
 * The designer-facing issues for a node's `excludeFormMembers` setting that
 * the workflow graph alone can tell: the shape, and `whenEmpty: 'SKIP_NODE'`
 * on a node whose approver fills fields in (refused for the same reason
 * `excludeInitiator` and `excludeNodeActors` are). `[]` when it is absent or
 * sound. `nodeId` is the node that carries the setting.
 */
export function readExcludeFormMembersIssues(
  definition: WorkflowDefinition,
  nodeId: string,
  config: ExcludeFormMembersConfig | undefined,
): readonly string[] {
  if (config === undefined) {
    return [];
  }

  const shapeIssue = readExcludeFormMembersShapeIssue(config);

  if (shapeIssue !== null) {
    return [shapeIssue];
  }

  const self = definition.nodes.find((node) => node.id === nodeId);
  const label = self?.data.label ? `「${self.data.label}」` : `「${nodeId}」`;
  // The field that names the approver is required at publish and has no
  // fallback, so keeping it out leaves every case with nobody.
  const avoidsOwnSource =
    config.whenEmpty !== 'EXCLUDED_APPROVER_MANAGER' &&
    self?.type === 'userTask' &&
    self.data.approverResolver?.type === 'DYNAMIC_FORM' &&
    config.formPaths.includes(self.data.approverResolver.formPath);

  return [
    ...(avoidsOwnSource ? [EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE] : []),
    ...(config.whenEmpty === 'SKIP_NODE' &&
    self?.type === 'userTask' &&
    readNodeFillGrantFieldKeys(self).size > 0
      ? [
          `簽核節點 ${label} 有可由簽核人填寫的欄位，「表單中的人員不可簽核」不能選擇略過此節點。`,
        ]
      : []),
  ];
}

/**
 * `true` when an `ORG_MANAGER_CHAIN` node uses a decision policy that lets one
 * manager close the node (`SINGLE`, `PARALLEL_ANY`, `QUORUM`) or has none at
 * all. A chain only makes sense when every manager on it has to sign, so the
 * node must wait for all candidates (`SEQUENTIAL` or `PARALLEL_ALL`).
 *
 * Only applies to user-task approver resolvers: a NOTIFY recipient chain
 * notifies everyone and has no decision policy.
 */
export function isOrgManagerChainDecisionPolicyInvalid(
  resolver: ApproverResolver,
  decisionPolicy: DecisionPolicy | undefined,
): boolean {
  // `resolver` can be missing on raw JSON that has not been linted yet.
  return (
    resolver?.type === 'ORG_MANAGER_CHAIN' &&
    decisionPolicy?.type !== 'SEQUENTIAL' &&
    decisionPolicy?.type !== 'PARALLEL_ALL'
  );
}

/**
 * The designer-facing issue with the optional settings of an
 * `ORG_MANAGER_CHAIN` (`minPositionLevel`, `startFrom`, `startPositionLevel`,
 * `skipWhenStartReached`), or `null` when all are well-formed. A
 * `CHAIN_CONTINUATION` start and `skipWhenStartReached` exclude each other,
 * and a notify node may use neither. `subject` names the node kind in the
 * sentence; a notify node's chain may only start at the initiator (it has no
 * earlier stage and no form pick to start from). Reads defensively: on the
 * backend the definition is parsed JSON that no DTO has validated. The form
 * field and the earlier stages the start names are checked elsewhere, against
 * the form schema and the graph.
 */
export function readOrgManagerChainIssue(
  resolver: Extract<ApproverResolver, { readonly type: 'ORG_MANAGER_CHAIN' }>,
  subject: '簽核節點' | '知會節點',
): string | null {
  // Checked first, for both subjects: without a whole-number level the climb
  // never stops (`level >= undefined` is always false) and collects every
  // manager up to the top.
  if (!Number.isInteger(resolver.minPositionLevel)) {
    return `${subject}需要指定有效的職等門檻。`;
  }

  const startFrom: unknown = resolver.startFrom;

  if (startFrom !== undefined && startFrom !== null) {
    const start = startFrom as {
      readonly formPath?: unknown;
      readonly nodeId?: unknown;
      readonly nodeIds?: unknown;
      readonly type?: unknown;
    };

    if (
      typeof start !== 'object' ||
      typeof start.type !== 'string' ||
      readUnsupportedOrgManagerChainStartType({ type: start.type }) !== null
    ) {
      return `${subject}的主管鏈起點不在這個版本支援的範圍內，請改選其他起點。`;
    }

    if (
      start.type === 'FORM_MEMBER' &&
      (typeof start.formPath !== 'string' || !start.formPath.trim())
    ) {
      return `${subject}需要指定主管鏈起點的表單欄位。`;
    }

    if (
      start.type === 'NODE_ACTOR' &&
      (!Array.isArray(start.nodeIds) || start.nodeIds.length === 0)
    ) {
      return `${subject}需要指定主管鏈起點的前面簽核關卡。`;
    }

    if (
      start.type === 'CHAIN_CONTINUATION' &&
      (typeof start.nodeId !== 'string' || !start.nodeId.trim())
    ) {
      return `${subject}需要指定要接續的前一段主管鏈關卡。`;
    }
  }

  const rawSkip: unknown = resolver.skipWhenStartReached;

  if (
    rawSkip !== undefined &&
    rawSkip !== null &&
    typeof rawSkip !== 'boolean'
  ) {
    return `${subject}的「起點本人已達簽到職等時略過」只能是勾選或不勾選。`;
  }

  if (
    subject === '知會節點' &&
    !isOrgManagerChainStartedFromInitiator(resolver)
  ) {
    return '知會節點的主管鏈只能從發起人開始。';
  }

  if (
    subject === '知會節點' &&
    isOrgManagerChainSkippingWhenStartReached(resolver)
  ) {
    return '知會節點的主管鏈不能設定「起點本人已達簽到職等時略過」。';
  }

  if (
    isOrgManagerChainContinuation(resolver) &&
    isOrgManagerChainSkippingWhenStartReached(resolver)
  ) {
    return `${subject}不能同時接續前一段主管鏈又設定「起點本人已達簽到職等時略過」。`;
  }

  const rawStartLevel: unknown = resolver.startPositionLevel;

  if (rawStartLevel === undefined || rawStartLevel === null) {
    return null;
  }

  const startLevel = readOrgManagerChainStartPositionLevel(resolver);

  if (startLevel === null || !Number.isInteger(startLevel)) {
    return `${subject}需要指定有效的起始職等。`;
  }

  return Number.isInteger(resolver.minPositionLevel) &&
    startLevel > resolver.minPositionLevel
    ? `${subject}的起始職等不可高於職等門檻。`
    : null;
}

export function readApproverResolverIssue(
  resolver: ApproverResolver,
): string | null {
  if (readUnsupportedApproverResolverType(resolver) !== null) {
    return '簽核節點的簽核來源不在這個版本支援的範圍內，請改選其他簽核來源。';
  }

  if (resolver.type === 'DIRECT' && resolver.memberIds.length === 0) {
    return '簽核節點需要指定簽核會員。';
  }

  if (resolver.type === 'ORG_MANAGER' && resolver.levelsUp < 1) {
    return '簽核節點需要指定有效的主管層級。';
  }

  if (resolver.type === 'ORG_UNIT_MANAGER' && !resolver.orgUnitId.trim()) {
    return '簽核節點需要指定組織。';
  }

  if (resolver.type === 'ORG_UNIT_MEMBER' && !resolver.orgUnitId.trim()) {
    return '簽核節點需要指定組織。';
  }

  if (
    resolver.type === 'ORG_UNIT_POSITION' &&
    (!resolver.orgUnitId.trim() || !resolver.positionId.trim())
  ) {
    return '簽核節點需要指定組織與職位。';
  }

  if (resolver.type === 'ORG_MANAGER_CHAIN') {
    // The level is checked first inside `readOrgManagerChainIssue`.
    const chainIssue = readOrgManagerChainIssue(resolver, '簽核節點');

    if (chainIssue !== null) {
      return chainIssue;
    }
  }

  if (
    (resolver.type === 'FORM_MEMBER_MANAGER' ||
      resolver.type === 'FORM_ORG_UNIT_MANAGER') &&
    !resolver.formPath.trim()
  ) {
    return '簽核節點需要指定表單欄位。';
  }

  if (
    (resolver.type === 'FORM_MEMBER_MANAGER' ||
      resolver.type === 'NODE_ACTOR_MANAGER') &&
    !(Number.isInteger(resolver.levelsUp) && resolver.levelsUp >= 1)
  ) {
    return '簽核節點需要指定有效的主管層級。';
  }

  if (
    (resolver.type === 'NODE_ACTOR' ||
      resolver.type === 'NODE_ACTOR_MANAGER') &&
    resolver.nodeIds.length === 0
  ) {
    return '簽核節點需要指定前面的簽核關卡。';
  }

  if (
    isFallbackCapableApproverResolverType(resolver.type) &&
    'fallback' in resolver &&
    resolver.fallback?.type === 'DIRECT' &&
    !resolver.fallback.memberId.trim()
  ) {
    return '簽核節點需要指定改派固定人。';
  }

  if (
    isFallbackCapableApproverResolverType(resolver.type) &&
    'fallback' in resolver &&
    resolver.fallback?.type === 'POSITION' &&
    !resolver.fallback.positionId.trim()
  ) {
    return '簽核節點需要指定改派職位。';
  }

  if (resolver.type === 'POSITION' && !resolver.positionId.trim()) {
    return '簽核節點需要指定職位。';
  }

  if (resolver.type === 'DYNAMIC_FORM' && !resolver.formPath.trim()) {
    return '簽核節點需要指定表單欄位。';
  }

  return null;
}

/**
 * Why a user task may finish with nobody having approved it, which rules it
 * out as a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` source and, by default, as a
 * stage listed in `excludeNodeActors` (with `allowSkippableStages` a listed
 * stage may have any of these: the engine reads a skip there as "nobody
 * signed", see {@link readExcludeNodeActorsIssues}):
 *
 * - `entryCondition`: the node can be skipped outright;
 * - `skipNode`: `excludeInitiator.whenEmpty: 'SKIP_NODE'` skips it when
 *   removing the initiator leaves nobody;
 * - `skipNodeByNodeActors`: `excludeNodeActors.whenEmpty: 'SKIP_NODE'` skips
 *   it when removing an earlier stage's approvers leaves nobody;
 * - `skipNodeByFormMembers`: `excludeFormMembers.whenEmpty: 'SKIP_NODE'` skips
 *   it when removing the people picked in the form leaves nobody;
 * - `autoApprove`: `sla.onTimeout: 'AUTO_APPROVE'` lets the timeout approve
 *   it, and the engine does not count an SLA approval as anyone's signature;
 * - `managerChainReached`: a manager chain with `skipWhenStartReached: true`,
 *   or one that continues an earlier chain (`CHAIN_CONTINUATION`), skips the
 *   whole stage when the start person already reaches its level.
 *
 * `[]` means the node always has a real signer once it has run. The designer's
 * stage pickers, `readNodeActorSourceIssues` and `readExcludeNodeActorsIssues`
 * (unless `allowSkippableStages`) read this list, so they cannot disagree on
 * which stages qualify.
 */
export type NodeActorSourceSkipReason =
  | 'autoApprove'
  | 'entryCondition'
  | 'managerChainReached'
  | 'skipNode'
  | 'skipNodeByFormMembers'
  | 'skipNodeByNodeActors';

/**
 * `true` when an `ORG_MANAGER_CHAIN` user task can skip its whole stage
 * because the start person already reaches the chain's level: it sets
 * `skipWhenStartReached: true`, or continues an earlier chain. Reads the raw
 * resolver, which can be missing or malformed on a draft.
 */
export function canUserTaskBeSkippedByManagerChain(
  node: UserTaskNode,
): boolean {
  const resolver = node.data.approverResolver as ApproverResolver | undefined;

  return (
    resolver?.type === 'ORG_MANAGER_CHAIN' &&
    (isOrgManagerChainSkippingWhenStartReached(resolver) ||
      isOrgManagerChainContinuation(resolver))
  );
}

export function readNodeActorSourceSkipReasons(
  node: UserTaskNode,
): readonly NodeActorSourceSkipReason[] {
  return [
    ...(node.data.entryCondition?.trim() ? (['entryCondition'] as const) : []),
    ...(node.data.excludeInitiator?.whenEmpty === 'SKIP_NODE'
      ? (['skipNode'] as const)
      : []),
    ...(node.data.excludeNodeActors?.whenEmpty === 'SKIP_NODE'
      ? (['skipNodeByNodeActors'] as const)
      : []),
    ...(node.data.excludeFormMembers?.whenEmpty === 'SKIP_NODE'
      ? (['skipNodeByFormMembers'] as const)
      : []),
    ...(node.data.sla?.onTimeout === 'AUTO_APPROVE'
      ? (['autoApprove'] as const)
      : []),
    ...(canUserTaskBeSkippedByManagerChain(node)
      ? (['managerChainReached'] as const)
      : []),
  ];
}

const NODE_ACTOR_SOURCE_SKIP_ISSUES: Readonly<
  Record<NodeActorSourceSkipReason, (label: string) => string>
> = {
  autoApprove: (label) =>
    `簽核來源的前面關卡 ${label} 設有逾時自動核准，可能沒有人實際簽核。`,
  entryCondition: (label) =>
    `簽核來源的前面關卡 ${label} 設有進入條件，可能被跳過、沒有人簽核。`,
  managerChainReached: (label) =>
    `簽核來源的前面關卡 ${label} 的主管鏈在起點本人已達簽到職等時會整關略過，可能沒有人簽核。`,
  skipNode: (label) =>
    `簽核來源的前面關卡 ${label} 在排除發起人後沒人時會跳過此關，可能沒有人簽核。`,
  skipNodeByNodeActors: (label) =>
    `簽核來源的前面關卡 ${label} 在排除前面關卡的簽核者後沒人時會跳過此關，可能沒有人簽核。`,
  skipNodeByFormMembers: (label) =>
    `簽核來源的前面關卡 ${label} 在排除表單所選人員後沒人時會跳過此關，可能沒有人簽核。`,
};

/**
 * The wording of {@link readSourceStagePositionIssues}, the coverage and
 * upstream judgement a `NODE_ACTOR` source and an `excludeNodeActors` stage
 * share: each caller only supplies its own sentences, so the two cannot drift
 * apart on what counts as an unsound position.
 */
interface SourceStagePositionTexts {
  /** Several labels when the stages are checked together (`NODE_ACTOR`). */
  readonly coverage: (
    stageLabels: readonly string[],
    nodeLabel: string,
  ) => string;
  readonly notUpstream: (stageLabel: string, nodeLabel: string) => string;
}

/**
 * The wording of {@link readSourceStageIssues}: the position sentences plus one
 * per reason a stage may be skipped, which only a `NODE_ACTOR` source applies.
 */
interface SourceStageTexts extends SourceStagePositionTexts {
  readonly skip: Readonly<
    Record<NodeActorSourceSkipReason, (stageLabel: string) => string>
  >;
}

const NODE_ACTOR_SOURCE_STAGE_TEXTS: SourceStageTexts = {
  coverage: (stageLabels, nodeLabel) =>
    `有一條路徑不會經過所選的前面關卡（${stageLabels.join('、')}）就走到 ${nodeLabel}，那一趟沒有人可以當簽核人。`,
  notUpstream: (stageLabel, nodeLabel) =>
    `前面關卡 ${stageLabel} 不在 ${nodeLabel} 的上游，走不到這個節點，不能當簽核來源。`,
  skip: NODE_ACTOR_SOURCE_SKIP_ISSUES,
};

const EXCLUDE_NODE_ACTORS_STAGE_TEXTS: SourceStagePositionTexts = {
  coverage: (stageLabels, nodeLabel) =>
    `有一條路徑不會經過排除對象的前面關卡 ${stageLabels.join('、')} 就走到 ${nodeLabel}，那一趟排除不到本輪的簽核者（退回重送後還會讀到上一輪的簽核者）。請改用分流，把兩關放在同一條路線上，或把那一關留在主線上、改設進入條件。`,
  notUpstream: (stageLabel, nodeLabel) =>
    `前面關卡 ${stageLabel} 不在 ${nodeLabel} 的上游，走不到這個節點，無法排除該關的簽核者。`,
};

/**
 * The wording of {@link readExcludeNodeActorsIssues} when skippable stages are
 * refused (`allowSkippableStages` not `true`): the position sentences, minus
 * the "set an entry condition instead" advice, plus one per skip reason.
 */
const EXCLUDE_NODE_ACTORS_SIGNED_STAGE_TEXTS: SourceStageTexts = {
  coverage: (stageLabels, nodeLabel) =>
    `有一條路徑不會經過排除對象的前面關卡 ${stageLabels.join('、')} 就走到 ${nodeLabel}，那一趟排除不到本輪的簽核者（退回重送後還會讀到上一輪的簽核者）。請改用分流，把兩關放在同一條路線上。`,
  notUpstream: EXCLUDE_NODE_ACTORS_STAGE_TEXTS.notUpstream,
  skip: {
    autoApprove: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 設有逾時自動核准，可能沒有人實際簽核；目前的設定要求排除對象的前面關卡一定有人簽核。請移除逾時自動核准，或改選其他關卡。`,
    entryCondition: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 設有進入條件，可能被跳過；目前的設定要求排除對象的前面關卡一定有人簽核。請改用分流，把兩關放在同一條路線上。`,
    managerChainReached: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 的主管鏈在起點本人已達簽到職等時會整關略過；目前的設定要求排除對象的前面關卡一定有人簽核。請改選其他關卡。`,
    skipNode: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 在排除發起人後沒人時會跳過此關；目前的設定要求排除對象的前面關卡一定有人簽核。請改選其他處理方式。`,
    skipNodeByNodeActors: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 在排除前面關卡的簽核者後沒人時會跳過此關；目前的設定要求排除對象的前面關卡一定有人簽核。請改選其他處理方式。`,
    skipNodeByFormMembers: (stageLabel) =>
      `排除對象的前面關卡 ${stageLabel} 在排除表單所選人員後沒人時會跳過此關；目前的設定要求排除對象的前面關卡一定有人簽核。請改選其他處理方式。`,
  },
};

/**
 * The checks a `NODE_ACTOR` source ({@link readNodeActorSourceIssues}) needs.
 * In this order, all of them reported together:
 *
 * 1. a stage that may be skipped or pass without a signer
 *    ({@link readNodeActorSourceSkipReasons}): a source has to name a signer.
 *    `excludeNodeActors` applies it too unless `allowSkippableStages`;
 * 2. coverage: for each group in `coverageGroups`, walking from the start
 *    without entering any stage of the group must not reach `nodeId`. A
 *    `NODE_ACTOR` source passes its whole list as one group ("one of them
 *    covers every path"); an exclusion passes one group per stage;
 * 3. every stage is upstream of `nodeId`.
 *
 * Rules 2 and 3 are {@link readSourceStagePositionIssues}, which is also what
 * `excludeNodeActors` ({@link readExcludeNodeActorsIssues}) calls on its own
 * under `allowSkippableStages`.
 *
 * The caller has already checked that every id exists and is a `userTask`.
 */
function readSourceStageIssues(
  definition: WorkflowDefinition,
  nodeId: string,
  stageIds: readonly string[],
  coverageGroups: readonly (readonly string[])[],
  texts: SourceStageTexts,
): readonly string[] {
  const labelOf = (id: string): string => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.data.label ? `「${node.data.label}」` : `「${id}」`;
  };
  const skippableIssues = stageIds.flatMap((id): readonly string[] => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.type === 'userTask'
      ? readNodeActorSourceSkipReasons(node).map((reason) =>
          texts.skip[reason](labelOf(node.id)),
        )
      : [];
  });

  return [
    ...skippableIssues,
    ...readSourceStagePositionIssues(
      definition,
      nodeId,
      stageIds,
      coverageGroups,
      texts,
    ),
  ];
}

/**
 * The coverage and upstream halves of {@link readSourceStageIssues}, without
 * its skip-reason rule: for a reader that accepts some or all of the reasons a
 * stage may be skipped for. The manager-chain continuation accepts some and
 * brings its own rule; `excludeNodeActors` accepts all of them, because the
 * engine reads a skipped stage as "nobody signed".
 */
function readSourceStagePositionIssues(
  definition: WorkflowDefinition,
  nodeId: string,
  stageIds: readonly string[],
  coverageGroups: readonly (readonly string[])[],
  texts: SourceStagePositionTexts,
): readonly string[] {
  const labelOf = (id: string): string => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.data.label ? `「${node.data.label}」` : `「${id}」`;
  };
  const startNodeIds = definition.nodes
    .filter((node) => node.type === 'startEvent')
    .map((node) => node.id);
  const coverageIssues = coverageGroups.flatMap((group): readonly string[] =>
    readReachableWorkflowNodeIds(
      definition.edges,
      startNodeIds,
      new Set(group),
    ).has(nodeId)
      ? [texts.coverage(group.map(labelOf), labelOf(nodeId))]
      : [],
  );
  const notUpstreamIssues = stageIds
    .filter(
      (id) => !readReachableWorkflowNodeIds(definition.edges, [id]).has(nodeId),
    )
    .map((id) => texts.notUpstream(labelOf(id), labelOf(nodeId)));

  return [...coverageIssues, ...notUpstreamIssues];
}

/**
 * The graph checks behind a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` node: the
 * "who signed earlier" source only works when every case reaches `nodeId`
 * through one of `sourceNodeIds`, and that source actually signed. Returns
 * Chinese issue lines for the designer and the publish lint; `[]` means the
 * source is sound. `nodeId` is the node that uses the source.
 *
 * 1. at least one source, no repeats, never the node itself;
 * 2. every source exists and is a `userTask`;
 * 3. no source may be skipped or pass without a signer: see
 *    {@link readNodeActorSourceSkipReasons};
 * 4. coverage: walking from the start without entering any source must not
 *    reach `nodeId` (else some case never passes a source);
 * 5. no two sources on different branches of one parallel split (they would
 *    both run, and "the earlier signer" would not be one person).
 * 6. every source is upstream of `nodeId`: some path leads from it to the
 *    node (rule 4 alone passes a source that sits after the node or off the
 *    graph whenever another listed source already covers every path).
 *
 * The graph is a DAG: the publish lint refuses cycles before this runs.
 */
export function readNodeActorSourceIssues(
  definition: WorkflowDefinition,
  nodeId: string,
  sourceNodeIds: readonly string[],
): readonly string[] {
  if (sourceNodeIds.length === 0) {
    return ['簽核節點需要指定前面的簽核關卡。'];
  }

  if (new Set(sourceNodeIds).size !== sourceNodeIds.length) {
    return ['簽核來源的前面關卡不可重複。'];
  }

  if (sourceNodeIds.includes(nodeId)) {
    return ['簽核來源的前面關卡不可以是自己。'];
  }

  const labelOf = (id: string): string => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.data.label ? `「${node.data.label}」` : `「${id}」`;
  };
  const sourceNodes = sourceNodeIds.map((id) =>
    definition.nodes.find((candidate) => candidate.id === id),
  );
  const missingId = sourceNodeIds.find(
    (id, index) => sourceNodes[index] === undefined,
  );

  if (missingId !== undefined) {
    return [`簽核來源的前面關卡「${missingId}」不存在。`];
  }

  const notUserTaskId = sourceNodeIds.find(
    (id, index) => sourceNodes[index]?.type !== 'userTask',
  );

  if (notUserTaskId !== undefined) {
    return [`簽核來源的前面關卡 ${labelOf(notUserTaskId)} 不是簽核關卡。`];
  }

  const stageIssues = readSourceStageIssues(
    definition,
    nodeId,
    sourceNodeIds,
    [sourceNodeIds],
    NODE_ACTOR_SOURCE_STAGE_TEXTS,
  );
  const parallelBranches = readWorkflowParallelBranchSets(definition);
  const parallelIssues = sourceNodeIds.flatMap((id, index) =>
    sourceNodeIds
      .slice(index + 1)
      .filter((otherId) =>
        parallelBranches.some((branches) =>
          isOnOwnParallelBranch(branches, id, otherId),
        ),
      )
      .map(
        (otherId) =>
          `前面關卡 ${labelOf(id)} 與 ${labelOf(otherId)} 在平行分支的不同路線上，兩關會同時簽核，不能一起當簽核來源。`,
      ),
  );

  return [...stageIssues, ...parallelIssues];
}

/**
 * `true` when a user task can end with more than one person having approved
 * it, judged from its definition alone. The engine reads "who signed this
 * stage" as the people with an approval in its newest batch, so a source that
 * several people approve gives a start that is not one person.
 *
 * - `SINGLE` and `PARALLEL_ANY` end on the first approval: one person;
 * - `PARALLEL_ALL` and `SEQUENTIAL` wait for every seat: several;
 * - `QUORUM` ends once the threshold is met: several when a `COUNT` threshold
 *   is above 1 (the engine reads anything below 1 as 1), and always for a
 *   `PERCENTAGE` threshold, whose head count only the org chart at run time
 *   knows;
 * - a `DIRECT` resolver that lists one member, or an `INITIATOR` one, can only
 *   ever give one person, whatever the policy ({@link readDesignTimeApproverCount}), unless the
 *   stage keeps the initiator (`excludeInitiator`) or an earlier stage's
 *   approvers (`excludeNodeActors`) out with `whenEmpty: 'INITIATOR_MANAGER'`,
 *   or people picked in the form (`excludeFormMembers`) with
 *   `whenEmpty: 'EXCLUDED_APPROVER_MANAGER'`: when that one member is excluded
 *   the stage goes to a manager instead, who may be several people, so the
 *   policy decides.
 *
 * Deliberately conservative on the unknown side: a policy this build does not
 * recognise reads as one person, because the structural lint reports it.
 * The designer's stage picker for a manager chain's `NODE_ACTOR` start reads
 * this too, so it and {@link readSingleApproverSourceIssues} agree.
 */
export function canUserTaskHaveMultipleApprovers(node: UserTaskNode): boolean {
  // `approverResolver` and `decisionPolicy` can be missing on raw JSON that has
  // not been linted yet.
  const resolver = node.data.approverResolver as ApproverResolver | undefined;
  const policy = node.data.decisionPolicy as DecisionPolicy | undefined;
  const designTimeCount = resolver
    ? readDesignTimeApproverCount(resolver)
    : null;

  // Who the replacing manager is (and how many share the level) is only known
  // at run time, so a lone listed member is no guarantee of one person here.
  // Any of the exclusions can empty the stage and hand it over.
  const mayHandOverToManagers =
    node.data.excludeInitiator?.whenEmpty === 'INITIATOR_MANAGER' ||
    node.data.excludeNodeActors?.whenEmpty === 'INITIATOR_MANAGER' ||
    node.data.excludeFormMembers?.whenEmpty === 'EXCLUDED_APPROVER_MANAGER';

  if (
    !mayHandOverToManagers &&
    designTimeCount !== null &&
    designTimeCount <= 1
  ) {
    return false;
  }

  if (policy?.type === 'PARALLEL_ALL' || policy?.type === 'SEQUENTIAL') {
    return true;
  }

  return (
    policy?.type === 'QUORUM' &&
    (policy.thresholdType === 'PERCENTAGE' || policy.threshold > 1)
  );
}

/**
 * The publish-time issues with the stages a manager chain's `NODE_ACTOR`
 * start names, beyond what {@link readNodeActorSourceIssues} checks: every
 * stage must end with one person's approval. A stage several people approve
 * would make the start ambiguous, and the engine can only say so when the last
 * of them approves, inside that decision's own transaction, which then never
 * commits. Returns Chinese issue lines; `[]` means every named stage is a
 * single-signer stage.
 *
 * `NODE_ACTOR_MANAGER` takes the managers of everyone who signed and so has no
 * such limit; this check is deliberately not part of
 * {@link readNodeActorSourceIssues}. A stage that does not exist or is not a
 * user task is reported there, not here.
 */
export function readSingleApproverSourceIssues(
  definition: WorkflowDefinition,
  sourceNodeIds: readonly string[],
): readonly string[] {
  return sourceNodeIds.flatMap((id): readonly string[] => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    if (node?.type !== 'userTask' || !canUserTaskHaveMultipleApprovers(node)) {
      return [];
    }

    const label = node.data.label ? `「${node.data.label}」` : `「${id}」`;

    return [
      `主管鏈起點的前面關卡 ${label} 可能有多位實際簽核人，無法決定從誰的主管開始。請改選只會有一位簽核人的關卡。`,
    ];
  });
}

/**
 * The reasons a previous chain stage may be skipped that a continuation still
 * refuses: in each of them the stage did not run this round, so the approvals
 * the continuation would read belong to an earlier round. A stage skipped for
 * `managerChainReached` is accepted (the engine reads its skip record and
 * treats the reached level as unknown), and so is an SLA auto-approval (the
 * engine does not count it).
 */
const CHAIN_CONTINUATION_REFUSED_SKIP_REASONS: readonly NodeActorSourceSkipReason[] =
  [
    'entryCondition',
    'skipNode',
    'skipNodeByNodeActors',
    'skipNodeByFormMembers',
  ];

const CHAIN_CONTINUATION_SKIP_ISSUES: Readonly<
  Partial<Record<NodeActorSourceSkipReason, (stageLabel: string) => string>>
> = {
  entryCondition: (stageLabel) =>
    `接續的前一段主管鏈 ${stageLabel} 設有進入條件，可能被跳過；被跳過時會讀到上一輪的簽核紀錄。請改用分流，把兩關放在同一條路線上。`,
  skipNode: (stageLabel) =>
    `接續的前一段主管鏈 ${stageLabel} 在排除發起人後沒人時會跳過此關；被跳過時會讀到上一輪的簽核紀錄。請改選其他處理方式。`,
  skipNodeByNodeActors: (stageLabel) =>
    `接續的前一段主管鏈 ${stageLabel} 在排除前面關卡的簽核者後沒人時會跳過此關；被跳過時會讀到上一輪的簽核紀錄。請改選其他處理方式。`,
  skipNodeByFormMembers: (stageLabel) =>
    `接續的前一段主管鏈 ${stageLabel} 在排除表單所選人員後沒人時會跳過此關；被跳過時會讀到上一輪的簽核紀錄。請改選其他處理方式。`,
};

const CHAIN_CONTINUATION_POSITION_TEXTS: SourceStagePositionTexts = {
  coverage: (stageLabels, nodeLabel) =>
    `有一條路徑不會經過接續的前一段主管鏈 ${stageLabels.join('、')} 就走到 ${nodeLabel}，那一趟沒有可以接續的簽核紀錄。請改用分流，把兩關放在同一條路線上。`,
  notUpstream: (stageLabel, nodeLabel) =>
    `接續的前一段主管鏈 ${stageLabel} 不在 ${nodeLabel} 的上游，走不到這個節點，無法接續。`,
};

/**
 * The publish-time issues with a manager-chain stage that continues an earlier
 * one (`startFrom: { type: 'CHAIN_CONTINUATION', nodeId }`); `[]` when `nodeId`
 * is not such a stage or everything is sound. Returns Chinese issue lines for
 * the designer and the publish lint. `nodeId` is the continuing stage (T); the
 * stage it names is S. The shape of the start itself is
 * {@link readOrgManagerChainIssue}'s.
 *
 * About S, and reported on its own (nothing else about S is read once one of
 * them fails):
 *
 * 1. it is not T itself, exists and is a `userTask`;
 * 2. its approver is an `ORG_MANAGER_CHAIN`;
 * 3. it is not a continuation itself: stages are not chained more than once;
 * 4. its start is the initiator or an earlier stage's approver
 *    (`INITIATOR` / `NODE_ACTOR`, absent reads as the initiator). A
 *    `FORM_MEMBER` start can change when the applicant revises the form, while
 *    the approvals T reads are those of the old start.
 *
 * Then, reported together:
 *
 * 5. S may not be skipped by `entryCondition`, `skipNode`,
 *    `skipNodeByNodeActors` or `skipNodeByFormMembers`. This deliberately does **not** reuse
 *    {@link readNodeActorSourceSkipReasons} as a whole, which a `NODE_ACTOR`
 *    source does: S skipped for `managerChainReached` is read by the engine
 *    as "nobody reached a level" and S with an SLA auto-approval is not
 *    counted, so both stay allowed. (`excludeNodeActors` accepts every one of
 *    them: a skipped stage there just excludes nobody);
 * 6. every path from the start to T goes through S, and S is upstream of T
 *    (the coverage and upstream rules of {@link readExcludeNodeActorsIssues}).
 *
 * About T itself, always reported:
 *
 * 7. T's `minPositionLevel` is higher than S's: at or below it, any S that
 *    reaches its own level would skip T every time, which is almost never
 *    intended;
 * 8. T may not hand over to the initiator's manager when it runs out of people
 *    (`whenEmpty: INITIATOR_MANAGER` of `excludeInitiator` or
 *    `excludeNodeActors`), nor to an excluded approver's manager
 *    (`whenEmpty: EXCLUDED_APPROVER_MANAGER` of `excludeFormMembers`): that
 *    manager ignores the level S reached and may be the person who just signed.
 *
 * The graph is a DAG: the publish lint refuses cycles before this runs.
 */
export function readChainContinuationSourceIssues(
  definition: WorkflowDefinition,
  nodeId: string,
): readonly string[] {
  const self = definition.nodes.find((node) => node.id === nodeId);
  const selfResolver = (
    self?.type === 'userTask' ? self.data.approverResolver : undefined
  ) as ApproverResolver | undefined;

  if (
    self?.type !== 'userTask' ||
    selfResolver?.type !== 'ORG_MANAGER_CHAIN' ||
    !isOrgManagerChainContinuation(selfResolver)
  ) {
    return [];
  }

  const selfStart: unknown = selfResolver.startFrom;
  const sourceId: unknown = (selfStart as { readonly nodeId?: unknown }).nodeId;

  // A missing id is the shape rule's to report (`readOrgManagerChainIssue`).
  if (typeof sourceId !== 'string' || sourceId.trim() === '') {
    return [];
  }

  const labelOf = (id: string): string => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node?.data.label ? `「${node.data.label}」` : `「${id}」`;
  };
  const handOverIssues = [
    ...(self.data.excludeInitiator?.whenEmpty === 'INITIATOR_MANAGER'
      ? [
          `接續關卡 ${labelOf(nodeId)} 的「申請人不可自簽」不能選擇改派給申請人的直屬主管，這會繞過前一段已簽到的職等。`,
        ]
      : []),
    ...(self.data.excludeNodeActors?.whenEmpty === 'INITIATOR_MANAGER'
      ? [
          `接續關卡 ${labelOf(nodeId)} 的「不可與前關同一人」不能選擇改派給申請人的直屬主管，這會繞過前一段已簽到的職等。`,
        ]
      : []),
    ...(self.data.excludeFormMembers?.whenEmpty === 'EXCLUDED_APPROVER_MANAGER'
      ? [
          `接續關卡 ${labelOf(nodeId)} 的「表單中的人員不可簽核」不能選擇改派給被排除簽核人的直屬主管，這會繞過前一段已簽到的職等。`,
        ]
      : []),
  ];
  const source = definition.nodes.find((node) => node.id === sourceId);

  if (sourceId === nodeId) {
    return ['接續的前一段主管鏈不可以是自己。', ...handOverIssues];
  }

  if (source === undefined) {
    return [`接續的前一段主管鏈「${sourceId}」不存在。`, ...handOverIssues];
  }

  if (source.type !== 'userTask') {
    return [
      `接續的前一段主管鏈 ${labelOf(sourceId)} 不是簽核關卡。`,
      ...handOverIssues,
    ];
  }

  const sourceResolver = source.data.approverResolver as
    ApproverResolver | undefined;

  if (sourceResolver?.type !== 'ORG_MANAGER_CHAIN') {
    return [
      `接續的前一段 ${labelOf(sourceId)} 的簽核來源不是「沿主管鏈簽核」。`,
      ...handOverIssues,
    ];
  }

  if (isOrgManagerChainContinuation(sourceResolver)) {
    return [
      `接續的前一段主管鏈 ${labelOf(sourceId)} 本身也是接續型主管鏈，不支援多段串接。`,
      ...handOverIssues,
    ];
  }

  const sourceStart: unknown = sourceResolver.startFrom;
  const sourceStartType: unknown =
    typeof sourceStart === 'object' && sourceStart !== null
      ? (sourceStart as { readonly type?: unknown }).type
      : undefined;

  if (
    sourceStart !== undefined &&
    sourceStart !== null &&
    sourceStartType !== 'INITIATOR' &&
    sourceStartType !== 'NODE_ACTOR'
  ) {
    return [
      `接續的前一段主管鏈 ${labelOf(sourceId)} 的起點只能是申請人或前面關卡的簽核者，不能是表單欄位或其他起點。`,
      ...handOverIssues,
    ];
  }

  const skipIssues = readNodeActorSourceSkipReasons(source)
    .filter((reason) =>
      CHAIN_CONTINUATION_REFUSED_SKIP_REASONS.includes(reason),
    )
    .flatMap((reason): readonly string[] => {
      const text = CHAIN_CONTINUATION_SKIP_ISSUES[reason];

      return text === undefined ? [] : [text(labelOf(sourceId))];
    });
  const positionIssues = readSourceStagePositionIssues(
    definition,
    nodeId,
    [sourceId],
    [[sourceId]],
    CHAIN_CONTINUATION_POSITION_TEXTS,
  );
  const selfLevel: unknown = selfResolver.minPositionLevel;
  const sourceLevel: unknown = sourceResolver.minPositionLevel;
  const levelIssues =
    Number.isInteger(selfLevel) &&
    Number.isInteger(sourceLevel) &&
    (selfLevel as number) <= (sourceLevel as number)
      ? [
          `接續關卡 ${labelOf(nodeId)} 的職等門檻（${String(selfLevel)}）必須高於前一段主管鏈 ${labelOf(sourceId)} 的職等門檻（${String(sourceLevel)}）；否則前一段只要簽到自己的職等，這一關就一定被略過。`,
        ]
      : [];

  return [...skipIssues, ...positionIssues, ...levelIssues, ...handOverIssues];
}

export function hasConfiguredConditionEdges(
  definition: WorkflowDefinition,
): boolean {
  return definition.edges.some(
    (edge) =>
      isExclusiveGatewaySourceEdge(edge, definition.nodes) &&
      Boolean(
        edge.data.condition ||
        edge.data.conditionFieldKey ||
        edge.data.conditionOperator ||
        edge.data.conditionValue,
      ),
  );
}

export function readServiceTaskMemberIds(
  action: ServiceAction,
): readonly string[] {
  return action.type === 'NOTIFY' && action.recipients.type === 'DIRECT'
    ? action.recipients.memberIds
    : [];
}

// ── NOTIFY webhooks (ADR 18) ───────────────────────────────────────────────

export const NOTIFY_WEBHOOK_TARGET_LIMIT = 10;

/** Upper bound for `endpoint.version`, matching the outbox's `int` column. */
export const NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX = 2_147_483_647;

// A Record rather than a bare array so adding a member to
// `NotifyWebhookContextPath` fails to compile until it is listed here.
const NOTIFY_WEBHOOK_CONTEXT_PATH_SET: Readonly<
  Record<NotifyWebhookContextPath, true>
> = {
  'initiator.memberId': true,
  'instance.id': true,
  'instance.templateId': true,
  'instance.templateVersionId': true,
  'instance.title': true,
  'node.id': true,
  'node.label': true,
};

export const NOTIFY_WEBHOOK_CONTEXT_PATHS: readonly NotifyWebhookContextPath[] =
  Object.keys(NOTIFY_WEBHOOK_CONTEXT_PATH_SET) as NotifyWebhookContextPath[];

export type NotifyWebhookTargetIdFactory = () => string;

export type NotifyWebhookStructureIssueCode =
  | 'BINDING_CONSTANT_INVALID'
  | 'BINDING_CONTEXT_PATH_INVALID'
  | 'BINDING_EXPRESSION_REQUIRED'
  | 'BINDING_FIELD_KEY_REQUIRED'
  | 'BINDING_INVALID'
  | 'BINDING_PARAMETER_DUPLICATE'
  | 'BINDING_PARAMETER_REQUIRED'
  | 'BINDING_SOURCE_INVALID'
  | 'BINDINGS_NOT_ARRAY'
  | 'ENDPOINT_KEY_REQUIRED'
  | 'ENDPOINT_VERSION_INVALID'
  | 'TARGET_ID_DUPLICATE'
  | 'TARGET_ID_REQUIRED'
  | 'TARGET_INVALID'
  | 'TARGET_LIMIT_EXCEEDED'
  | 'UNKNOWN_PROPERTY'
  | 'WEBHOOKS_NOT_ARRAY';

/**
 * A registry-independent shape problem in a NOTIFY node's `webhooks`.
 *
 * Returned as a code rather than a message so the designer (zh-TW, user
 * facing) and the backend publish lint (path-style, developer facing) share
 * one rule set and can never drift apart.
 */
export interface NotifyWebhookStructureIssue {
  readonly bindingIndex: number | null;
  readonly code: NotifyWebhookStructureIssueCode;
  readonly parameter: string | null;
  /**
   * For `UNKNOWN_PROPERTY`: the offending key, relative to the target when
   * `bindingIndex` is `null` (`url`, `endpoint.secret`) and to the binding
   * otherwise (`label`, `from.expression`). `null` for every other code.
   */
  readonly property: string | null;
  readonly targetIndex: number | null;
}

export function defaultNotifyWebhookTargetId(): string {
  return `webhook_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createNotifyWebhookTarget(
  endpoint: NotifyWebhookEndpointReference,
  createId: NotifyWebhookTargetIdFactory = defaultNotifyWebhookTargetId,
): NotifyWebhookTarget {
  return {
    bindings: [],
    endpoint: { key: endpoint.key, version: endpoint.version },
    id: createId(),
  };
}

export function readNotifyWebhookTargets(
  action: ServiceAction,
): readonly NotifyWebhookTarget[] {
  return action.type === 'NOTIFY' && Array.isArray(action.webhooks)
    ? action.webhooks
    : [];
}

/**
 * `true` for the one recipient shape that names nobody: a `DIRECT` resolver
 * with no member ids. Every other resolver picks members at runtime, so it is
 * "configured" or "misconfigured" (see {@link readNotifyRecipientsIssue}) but
 * never empty.
 */
export function isNotifyRecipientsEmpty(
  recipients: ApproverResolver | null | undefined,
): boolean {
  return (
    recipients?.type === 'DIRECT' &&
    (!Array.isArray(recipients.memberIds) || recipients.memberIds.length === 0)
  );
}

/**
 * Misconfiguration of a non-empty NOTIFY recipient resolver. Mirrors the
 * backend publish lint (`lintNotifyRecipients`) rule for rule; an empty
 * `DIRECT` resolver is not reported here because whether it is allowed
 * depends on the node's webhooks.
 */
export function readNotifyRecipientsIssue(
  recipients: ApproverResolver,
): string | null {
  if (!isNotifyRecipientResolverType(recipients.type)) {
    return '知會節點的知會對象不支援這種來源，請改選成員、職位、組織、表單欄位或運算式。';
  }

  if (recipients.type === 'POSITION' && !recipients.positionId.trim()) {
    return '知會節點需要指定職位。';
  }

  if (recipients.type === 'ORG_UNIT_MEMBER' && !recipients.orgUnitId.trim()) {
    return '知會節點需要指定組織。';
  }

  if (
    recipients.type === 'ORG_UNIT_POSITION' &&
    (!recipients.orgUnitId.trim() || !recipients.positionId.trim())
  ) {
    return '知會節點需要指定組織與職位。';
  }

  // Hand-written or AI-written JSON may carry no `orgUnitId` at all.
  if (
    recipients.type === 'ORG_UNIT_MANAGER' &&
    (typeof recipients.orgUnitId !== 'string' || !recipients.orgUnitId.trim())
  ) {
    return '知會節點需要指定組織。';
  }

  if (recipients.type === 'DYNAMIC_FORM' && !recipients.formPath.trim()) {
    return '知會節點需要指定知會對象的表單欄位。';
  }

  if (recipients.type === 'EXPRESSION' && !recipients.expression.trim()) {
    return '知會節點需要指定知會對象的運算式。';
  }

  if (recipients.type === 'ORG_MANAGER_CHAIN') {
    return readOrgManagerChainIssue(recipients, '知會節點');
  }

  return readNotifyNewSourceIssue(recipients);
}

/**
 * The shape checks of the sources a notify node shares with an approval node
 * (`FORM_MEMBER_MANAGER`, `FORM_ORG_UNIT_MANAGER`, `NODE_ACTOR`,
 * `NODE_ACTOR_MANAGER`), worded for the notify node. Reads defensively like
 * its neighbours: hand-written or AI-written JSON may omit any of these.
 * Whether the form field fits and the earlier stage is on every path needs the
 * form schema and the whole graph, so the publish lint does that.
 */
function readNotifyNewSourceIssue(recipients: ApproverResolver): string | null {
  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER') &&
    (typeof recipients.formPath !== 'string' || !recipients.formPath.trim())
  ) {
    return '知會節點需要指定知會對象的表單欄位。';
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    !(Number.isInteger(recipients.levelsUp) && recipients.levelsUp >= 1)
  ) {
    return '知會節點需要指定有效的主管層級。';
  }

  if (
    (recipients.type === 'NODE_ACTOR' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    (!Array.isArray(recipients.nodeIds) || recipients.nodeIds.length === 0)
  ) {
    return '知會節點需要指定前面的簽核關卡。';
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    recipients.fallback?.type === 'DIRECT' &&
    (typeof recipients.fallback.memberId !== 'string' ||
      !recipients.fallback.memberId.trim())
  ) {
    return '知會節點需要指定改派固定人。';
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    recipients.fallback?.type === 'POSITION' &&
    (typeof recipients.fallback.positionId !== 'string' ||
      !recipients.fallback.positionId.trim())
  ) {
    return '知會節點需要指定改派職位。';
  }

  return null;
}

/**
 * Structural checks that need neither the host webhook registry nor the form
 * schema. Reads defensively: on the backend the definition is parsed JSON
 * that no DTO has validated.
 */
export function readNotifyWebhookStructureIssues(
  webhooks: unknown,
): readonly NotifyWebhookStructureIssue[] {
  if (webhooks === undefined) {
    return [];
  }

  if (!Array.isArray(webhooks)) {
    return [createNotifyWebhookIssue('WEBHOOKS_NOT_ARRAY')];
  }

  const limitIssues =
    webhooks.length > NOTIFY_WEBHOOK_TARGET_LIMIT
      ? [createNotifyWebhookIssue('TARGET_LIMIT_EXCEEDED')]
      : [];
  const targetIssues = webhooks.flatMap((target: unknown, targetIndex) =>
    readNotifyWebhookTargetIssues(target, targetIndex, webhooks),
  );

  return [...limitIssues, ...targetIssues];
}

export function isNotifyWebhookContextPath(
  value: unknown,
): value is NotifyWebhookContextPath {
  return (
    typeof value === 'string' &&
    NOTIFY_WEBHOOK_CONTEXT_PATHS.some((path) => path === value)
  );
}

/**
 * Whether a form field's stored value can feed a webhook parameter of `type`
 * through a `FIELD` binding (ADR 18 §4).
 */
export function isFormFieldCompatibleWithWebhookParameter(
  field: FormFieldDefinition,
  type: NotifyWebhookParameterType,
): boolean {
  if (isStaticTextFieldDefinition(field)) {
    return false;
  }

  if (type === 'json') {
    return true;
  }

  if (type === 'number') {
    return field.type === 'number' || field.type === 'money';
  }

  if (type === 'boolean') {
    return field.type === 'boolean';
  }

  const selectionMode = isFormOptionFieldDefinition(field)
    ? readFormFieldSelectionMode(field)
    : null;

  if (type === 'stringArray') {
    return (
      selectionMode === 'multiple' ||
      (field.type === 'member' && field.multiple === true)
    );
  }

  return (
    (field.type === 'member' && field.multiple !== true) ||
    field.type === 'org_unit' ||
    field.type === 'text' ||
    field.type === 'textarea' ||
    field.type === 'date' ||
    field.type === 'datetime' ||
    selectionMode === 'single'
  );
}

/**
 * Whether a concrete value fits a webhook parameter of `type`. Used for
 * `CONSTANT` bindings at publish and for resolved values at runtime. `null`
 * fits every type; whether a required parameter may be `null` is decided by
 * the caller.
 */
export function isNotifyWebhookValueCompatibleWithParameter(
  value: unknown,
  type: NotifyWebhookParameterType,
): boolean {
  if (value === null || type === 'json') {
    return true;
  }

  if (type === 'string') {
    return typeof value === 'string';
  }

  if (type === 'number') {
    return typeof value === 'number' && Number.isFinite(value);
  }

  if (type === 'boolean') {
    return typeof value === 'boolean';
  }

  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

/** The part of an endpoint descriptor the catalog lint reads. */
export interface NotifyWebhookEndpointContract {
  readonly deprecated?: boolean;
  /** Switched off by an administrator; nothing is delivered any more. */
  readonly disabled?: boolean;
  readonly parameters: readonly {
    readonly key: string;
    readonly required: boolean;
    readonly type: NotifyWebhookParameterType;
  }[];
}

export type NotifyWebhookCatalogIssueCode =
  | 'CONSTANT_INCOMPATIBLE'
  | 'CONSTANT_REQUIRED_NULL'
  | 'CONTEXT_INCOMPATIBLE'
  | 'ENDPOINT_DEPRECATED'
  | 'ENDPOINT_DISABLED'
  | 'ENDPOINT_MISSING'
  | 'FIELD_INCOMPATIBLE'
  | 'FIELD_MISSING'
  | 'PARAMETER_REQUIRED'
  | 'PARAMETER_UNKNOWN';

/**
 * A publish problem in one well-formed webhook target that needs the endpoint
 * catalog and the bound form (ADR 18 §4, items 2 and 5–8). A code, like
 * {@link NotifyWebhookStructureIssue}, so the designer and the backend publish
 * lint share the rules and only differ in wording.
 */
export interface NotifyWebhookCatalogIssue {
  readonly bindingIndex: number | null;
  readonly code: NotifyWebhookCatalogIssueCode;
  readonly fieldKey: string | null;
  readonly fieldType: string | null;
  readonly parameter: string | null;
  readonly parameterType: NotifyWebhookParameterType | null;
}

/**
 * Checks a structurally valid target against its endpoint and the form.
 * `endpoint` is `null` when the catalog does not list the target's key and
 * version. A missing or deprecated endpoint is the only issue reported for
 * that target: its parameters are no longer a contract worth checking.
 */
export function readNotifyWebhookTargetCatalogIssues({
  endpoint,
  formFields,
  target,
}: {
  readonly endpoint: NotifyWebhookEndpointContract | null;
  readonly formFields: readonly FormFieldDefinition[];
  readonly target: NotifyWebhookTarget;
}): readonly NotifyWebhookCatalogIssue[] {
  if (!endpoint) {
    return [createNotifyWebhookCatalogIssue('ENDPOINT_MISSING')];
  }

  if (endpoint.disabled) {
    return [createNotifyWebhookCatalogIssue('ENDPOINT_DISABLED')];
  }

  if (endpoint.deprecated) {
    return [createNotifyWebhookCatalogIssue('ENDPOINT_DEPRECATED')];
  }

  const boundParameters = new Set(
    target.bindings.map((binding) => binding.parameter),
  );
  const requiredIssues = endpoint.parameters.flatMap((parameter) =>
    parameter.required && !boundParameters.has(parameter.key)
      ? [
          createNotifyWebhookCatalogIssue('PARAMETER_REQUIRED', {
            parameter: parameter.key,
            parameterType: parameter.type,
          }),
        ]
      : [],
  );
  const bindingIssues = target.bindings.flatMap(
    (binding, bindingIndex): readonly NotifyWebhookCatalogIssue[] => {
      const parameter = endpoint.parameters.find(
        (candidate) => candidate.key === binding.parameter,
      );
      const location = { bindingIndex, parameter: binding.parameter };

      if (!parameter) {
        return [createNotifyWebhookCatalogIssue('PARAMETER_UNKNOWN', location)];
      }

      const typed = { ...location, parameterType: parameter.type };
      const from = binding.from;

      if (from.kind === 'FIELD') {
        const field = formFields.find(
          (candidate) => candidate.fieldKey === from.fieldKey,
        );

        if (!field) {
          return [
            createNotifyWebhookCatalogIssue('FIELD_MISSING', {
              ...typed,
              fieldKey: from.fieldKey,
            }),
          ];
        }

        return isFormFieldCompatibleWithWebhookParameter(field, parameter.type)
          ? []
          : [
              createNotifyWebhookCatalogIssue('FIELD_INCOMPATIBLE', {
                ...typed,
                fieldKey: from.fieldKey,
                fieldType: field.type,
              }),
            ];
      }

      if (from.kind === 'CONSTANT') {
        if (from.value === null && parameter.required) {
          return [
            createNotifyWebhookCatalogIssue('CONSTANT_REQUIRED_NULL', typed),
          ];
        }

        return isNotifyWebhookValueCompatibleWithParameter(
          from.value,
          parameter.type,
        )
          ? []
          : [createNotifyWebhookCatalogIssue('CONSTANT_INCOMPATIBLE', typed)];
      }

      if (from.kind === 'CONTEXT') {
        // Every CONTEXT path resolves to a string, so anything but a string
        // or an opaque json parameter is a mistake the author should see.
        return parameter.type === 'string' || parameter.type === 'json'
          ? []
          : [createNotifyWebhookCatalogIssue('CONTEXT_INCOMPATIBLE', typed)];
      }

      if (from.kind === 'EXPRESSION') {
        // The browser never parses CEL (docs/24 §2.5): whether the result
        // fits the parameter is the backend publish lint's call
        // (`EXPR_RESULT_TYPE_MISMATCH`), against the same endpoint.
        return [];
      }

      return rejectUnknownNotifyWebhookSource(from);
    },
  );

  return [...requiredIssues, ...bindingIssues];
}

/** The designer's wording for {@link NotifyWebhookCatalogIssue}. */
export function readNotifyWebhookCatalogIssueMessage({
  endpointLabel,
  issue,
  nodeLabel,
  targetIndex,
}: {
  readonly endpointLabel: string;
  readonly issue: NotifyWebhookCatalogIssue;
  readonly nodeLabel: string;
  readonly targetIndex: number;
}): string {
  const target = `知會節點「${nodeLabel}」的第 ${targetIndex + 1} 個 Webhook（${endpointLabel}）`;
  const parameter = `參數「${issue.parameter ?? ''}」`;

  switch (issue.code) {
    case 'ENDPOINT_MISSING':
      return `${target}的端點已不存在，請移除或改選其他端點。`;
    case 'ENDPOINT_DEPRECATED':
      return `${target}的端點不建議再使用，請改選其他端點。`;
    case 'ENDPOINT_DISABLED':
      return `${target}的端點已被管理者停用，請改選其他端點。`;
    case 'PARAMETER_REQUIRED':
      return `${target}的必填${parameter}尚未設定。`;
    case 'PARAMETER_UNKNOWN':
      return `${target}的${parameter}已不在端點定義中，請移除此設定。`;
    case 'FIELD_MISSING':
      return `${target}的${parameter}綁定的表單欄位「${issue.fieldKey ?? ''}」不存在。`;
    case 'FIELD_INCOMPATIBLE':
      return `${target}的${parameter}綁定的表單欄位「${issue.fieldKey ?? ''}」型別不相容。`;
    case 'CONSTANT_REQUIRED_NULL':
      return `${target}的必填${parameter}固定值不可為空。`;
    case 'CONSTANT_INCOMPATIBLE':
      return `${target}的${parameter}固定值型別不相容。`;
    case 'CONTEXT_INCOMPATIBLE':
      return `${target}的${parameter}無法使用案件資訊（案件資訊皆為文字）。`;
  }
}

function rejectUnknownNotifyWebhookSource(
  from: never,
): readonly NotifyWebhookCatalogIssue[] {
  void from;

  // Unreachable for a structurally valid target; a kind this version does not
  // know is never read as some other kind.
  return [];
}

function createNotifyWebhookCatalogIssue(
  code: NotifyWebhookCatalogIssueCode,
  location: Partial<Omit<NotifyWebhookCatalogIssue, 'code'>> = {},
): NotifyWebhookCatalogIssue {
  return {
    bindingIndex: location.bindingIndex ?? null,
    code,
    fieldKey: location.fieldKey ?? null,
    fieldType: location.fieldType ?? null,
    parameter: location.parameter ?? null,
    parameterType: location.parameterType ?? null,
  };
}

function readNotifyWebhookTargetIssues(
  target: unknown,
  targetIndex: number,
  targets: readonly unknown[],
): readonly NotifyWebhookStructureIssue[] {
  if (!isPlainRecord(target)) {
    return [createNotifyWebhookIssue('TARGET_INVALID', { targetIndex })];
  }

  const targetId = target['id'];
  const idIssues =
    typeof targetId !== 'string' || !targetId.trim()
      ? [createNotifyWebhookIssue('TARGET_ID_REQUIRED', { targetIndex })]
      : targets.findIndex(
            (candidate) =>
              isPlainRecord(candidate) &&
              typeof candidate['id'] === 'string' &&
              candidate['id'].trim() === targetId.trim(),
          ) !== targetIndex
        ? [createNotifyWebhookIssue('TARGET_ID_DUPLICATE', { targetIndex })]
        : [];
  const endpoint = target['endpoint'];
  const endpointKey = isPlainRecord(endpoint) ? endpoint['key'] : undefined;
  const endpointVersion = isPlainRecord(endpoint)
    ? endpoint['version']
    : undefined;
  const endpointIssues = [
    ...(typeof endpointKey !== 'string' || !endpointKey.trim()
      ? [createNotifyWebhookIssue('ENDPOINT_KEY_REQUIRED', { targetIndex })]
      : []),
    ...(typeof endpointVersion !== 'number' ||
    !Number.isInteger(endpointVersion) ||
    endpointVersion < 1 ||
    endpointVersion > NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX
      ? [createNotifyWebhookIssue('ENDPOINT_VERSION_INVALID', { targetIndex })]
      : []),
  ];
  // The template must never carry a URL, header or secret (ADR 18 §3.1), so
  // anything beyond the reference and bindings is rejected, not ignored.
  const unknownPropertyIssues = [
    ...readUnknownProperties(target, TARGET_PROPERTIES, ''),
    ...(isPlainRecord(endpoint)
      ? readUnknownProperties(endpoint, ENDPOINT_PROPERTIES, 'endpoint.')
      : []),
  ].map((property) =>
    createNotifyWebhookIssue('UNKNOWN_PROPERTY', { property, targetIndex }),
  );
  const bindings = target['bindings'];
  const bindingIssues = Array.isArray(bindings)
    ? bindings.flatMap((binding: unknown, bindingIndex) =>
        readNotifyWebhookBindingIssues(
          binding,
          targetIndex,
          bindingIndex,
          bindings,
        ),
      )
    : [createNotifyWebhookIssue('BINDINGS_NOT_ARRAY', { targetIndex })];

  return [
    ...idIssues,
    ...endpointIssues,
    ...unknownPropertyIssues,
    ...bindingIssues,
  ];
}

function readNotifyWebhookBindingIssues(
  binding: unknown,
  targetIndex: number,
  bindingIndex: number,
  bindings: readonly unknown[],
): readonly NotifyWebhookStructureIssue[] {
  if (!isPlainRecord(binding)) {
    return [
      createNotifyWebhookIssue('BINDING_INVALID', {
        bindingIndex,
        targetIndex,
      }),
    ];
  }

  const parameterValue = binding['parameter'];
  const parameter =
    typeof parameterValue === 'string' && parameterValue.trim()
      ? parameterValue
      : null;
  const location = { bindingIndex, parameter, targetIndex };
  const parameterIssues = !parameter
    ? [createNotifyWebhookIssue('BINDING_PARAMETER_REQUIRED', location)]
    : bindings.findIndex(
          (candidate) =>
            isPlainRecord(candidate) &&
            typeof candidate['parameter'] === 'string' &&
            candidate['parameter'].trim() === parameter.trim(),
        ) !== bindingIndex
      ? [createNotifyWebhookIssue('BINDING_PARAMETER_DUPLICATE', location)]
      : [];
  const from = binding['from'];
  const unknownPropertyIssues = [
    ...readUnknownProperties(binding, BINDING_PROPERTIES, ''),
    ...(isPlainRecord(from) && isNotifyWebhookSourceKind(from['kind'])
      ? readUnknownProperties(from, SOURCE_PROPERTIES[from['kind']], 'from.')
      : []),
  ].map((property) =>
    createNotifyWebhookIssue('UNKNOWN_PROPERTY', { ...location, property }),
  );

  return [
    ...parameterIssues,
    ...readNotifyWebhookSourceIssues(from, location),
    ...unknownPropertyIssues,
  ];
}

const TARGET_PROPERTIES: readonly string[] = ['bindings', 'endpoint', 'id'];
const ENDPOINT_PROPERTIES: readonly string[] = ['key', 'version'];
const BINDING_PROPERTIES: readonly string[] = ['from', 'parameter'];
const SOURCE_PROPERTIES: Readonly<
  Record<NotifyWebhookBindingSource['kind'], readonly string[]>
> = {
  CONSTANT: ['kind', 'value'],
  CONTEXT: ['kind', 'path'],
  EXPRESSION: ['expression', 'kind'],
  FIELD: ['fieldKey', 'kind'],
};

function isNotifyWebhookSourceKind(
  value: unknown,
): value is NotifyWebhookBindingSource['kind'] {
  return (
    value === 'CONSTANT' ||
    value === 'CONTEXT' ||
    value === 'EXPRESSION' ||
    value === 'FIELD'
  );
}

function readUnknownProperties(
  value: Readonly<Record<string, unknown>>,
  allowed: readonly string[],
  prefix: string,
): readonly string[] {
  // A key holding `undefined` disappears in JSON, so the backend never sees
  // it; counting it here would make the designer stricter than publish.
  return Object.keys(value)
    .filter((key) => value[key] !== undefined && !allowed.includes(key))
    .map((key) => `${prefix}${key}`);
}

function readNotifyWebhookSourceIssues(
  source: unknown,
  location: Partial<Omit<NotifyWebhookStructureIssue, 'code'>>,
): readonly NotifyWebhookStructureIssue[] {
  if (!isPlainRecord(source)) {
    return [createNotifyWebhookIssue('BINDING_SOURCE_INVALID', location)];
  }

  if (source['kind'] === 'FIELD') {
    const fieldKey = source['fieldKey'];

    return typeof fieldKey === 'string' && fieldKey.trim()
      ? []
      : [createNotifyWebhookIssue('BINDING_FIELD_KEY_REQUIRED', location)];
  }

  if (source['kind'] === 'CONTEXT') {
    return isNotifyWebhookContextPath(source['path'])
      ? []
      : [createNotifyWebhookIssue('BINDING_CONTEXT_PATH_INVALID', location)];
  }

  if (source['kind'] === 'CONSTANT') {
    const value = source['value'];

    return value === null ||
      typeof value === 'string' ||
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))
      ? []
      : [createNotifyWebhookIssue('BINDING_CONSTANT_INVALID', location)];
  }

  // Only the shape: a non-blank string. Roots, fields, functions and the
  // result type are the backend publish lint's (ADR 22 §3.7).
  if (source['kind'] === 'EXPRESSION') {
    const expression = source['expression'];

    return typeof expression === 'string' && expression.trim()
      ? []
      : [createNotifyWebhookIssue('BINDING_EXPRESSION_REQUIRED', location)];
  }

  return [createNotifyWebhookIssue('BINDING_SOURCE_INVALID', location)];
}

function createNotifyWebhookIssue(
  code: NotifyWebhookStructureIssueCode,
  location: Partial<Omit<NotifyWebhookStructureIssue, 'code'>> = {},
): NotifyWebhookStructureIssue {
  return {
    bindingIndex: location.bindingIndex ?? null,
    code,
    parameter: location.parameter ?? null,
    property: location.property ?? null,
    targetIndex: location.targetIndex ?? null,
  };
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNotifyWebhookIssueMessage(
  issue: NotifyWebhookStructureIssue,
  nodeLabel: string,
): string {
  const target =
    issue.targetIndex === null
      ? `知會節點「${nodeLabel}」`
      : `知會節點「${nodeLabel}」的第 ${issue.targetIndex + 1} 個 Webhook`;

  switch (issue.code) {
    case 'TARGET_LIMIT_EXCEEDED':
      return `知會節點「${nodeLabel}」最多只能設定 ${NOTIFY_WEBHOOK_TARGET_LIMIT} 個 Webhook。`;
    case 'ENDPOINT_KEY_REQUIRED':
    case 'ENDPOINT_VERSION_INVALID':
      return `${target}需要選擇端點。`;
    case 'BINDING_PARAMETER_REQUIRED':
      return `${target}有未指定參數的綁定。`;
    case 'BINDING_PARAMETER_DUPLICATE':
      return `${target}的參數「${issue.parameter ?? ''}」重複綁定。`;
    case 'BINDING_FIELD_KEY_REQUIRED':
      return `${target}的參數「${issue.parameter ?? ''}」需要選擇表單欄位。`;
    case 'BINDING_CONTEXT_PATH_INVALID':
      return `${target}的參數「${issue.parameter ?? ''}」需要選擇案件資訊。`;
    case 'BINDING_CONSTANT_INVALID':
      return `${target}的參數「${issue.parameter ?? ''}」固定值格式錯誤。`;
    case 'BINDING_EXPRESSION_REQUIRED':
      return `${target}的參數「${issue.parameter ?? ''}」需要填寫運算式。`;
    case 'UNKNOWN_PROPERTY':
      return `${target}包含不支援的設定「${issue.property ?? ''}」，請移除後重新新增。`;
    default:
      return `${target}設定格式錯誤，請移除後重新新增。`;
  }
}

// ── Condition compilation ──────────────────────────────────────────────────

export function readConditionField(
  schema: FormDefinitionSchema | null,
  fieldKey: string | null,
): FormFieldDefinition | null {
  return fieldKey
    ? (schema?.fields.find((field) => field.fieldKey === fieldKey) ?? null)
    : null;
}

export function readConditionOperator(
  value: string | null,
): WorkflowEdgeConditionOperator | null {
  return CONDITION_OPERATOR_OPTIONS.some((option) => option.id === value)
    ? (value as WorkflowEdgeConditionOperator)
    : null;
}

export function readConditionOperatorIds(
  field: FormFieldDefinition,
): readonly WorkflowEdgeConditionOperator[] {
  // It holds no value, so there is nothing to compare or to be filled in.
  if (isStaticTextFieldDefinition(field)) {
    return [];
  }

  // A member id is an opaque directory key: nobody can type the right one into
  // a condition, so only "was someone picked" is offered.
  if (
    field.type === 'file_upload' ||
    field.type === 'member' ||
    field.type === 'table'
  ) {
    return ['IS_FILLED', 'IS_EMPTY'];
  }

  // An org unit id is just as opaque, but the designer has the org units at
  // hand and offers them in a picker.
  if (field.type === 'org_unit') {
    return ['EQUALS', 'NOT_EQUALS', 'CONTAINS_ANY', 'IS_FILLED', 'IS_EMPTY'];
  }

  if (field.type === 'boolean') {
    return ['EQUALS', 'NOT_EQUALS', 'IS_FILLED', 'IS_EMPTY'];
  }

  if (
    field.type === 'date' ||
    field.type === 'datetime' ||
    field.type === 'money' ||
    field.type === 'number'
  ) {
    return [
      'EQUALS',
      'NOT_EQUALS',
      'GREATER_THAN',
      'GREATER_THAN_OR_EQUALS',
      'LESS_THAN',
      'LESS_THAN_OR_EQUALS',
      'IS_FILLED',
      'IS_EMPTY',
    ];
  }

  return isMultipleSelectionConditionField(field)
    ? ['EQUALS', 'NOT_EQUALS', 'CONTAINS_ANY', 'IS_FILLED', 'IS_EMPTY']
    : ['EQUALS', 'NOT_EQUALS', 'IS_FILLED', 'IS_EMPTY'];
}

/**
 * The option values of a `CONTAINS_ANY` condition, stored in the one string
 * `conditionValue` has as a JSON array. Any other non-blank text is one value,
 * so a value carried over from another operator still reads.
 */
export function readConditionValueList(
  value: string | null | undefined,
): readonly string[] {
  if (!value?.trim()) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return [
        ...new Set(
          parsed.filter(
            (item): item is string => typeof item === 'string' && item !== '',
          ),
        ),
      ];
    }
  } catch {
    // Not JSON: a single value.
  }

  return [value];
}

/** What `CONTAINS_ANY` stores for these option values; `[]` for none. */
export function writeConditionValueList(values: readonly string[]): string {
  return JSON.stringify([
    ...new Set(values.filter((value) => value !== '')),
  ]);
}

/**
 * A condition value after its operator changed, so that switching between
 * 「包含」 and 「包含任一個」 keeps the option picked instead of storing a list
 * where one value belongs.
 */
export function convertConditionValue(
  value: string | null,
  from: WorkflowEdgeConditionOperator | null | undefined,
  to: WorkflowEdgeConditionOperator | null | undefined,
): string | null {
  if (value === null || (from === 'CONTAINS_ANY') === (to === 'CONTAINS_ANY')) {
    return value;
  }

  return to === 'CONTAINS_ANY'
    ? writeConditionValueList([value])
    : (readConditionValueList(value)[0] ?? null);
}

export interface ConditionValueOption {
  readonly id: string;
  readonly name: string;
}

export function readConditionValueOptions(
  field: FormFieldDefinition | null,
): readonly ConditionValueOption[] {
  if (!field) {
    return [];
  }

  if (field.type === 'boolean') {
    return [
      { id: 'true', name: '是' },
      { id: 'false', name: '否' },
    ];
  }

  if (isFormStaticOptionFieldDefinition(field)) {
    return field.options.map((option) => ({
      id: option.value,
      name: option.label,
    }));
  }

  return [];
}

export function readNextConditionOperator(
  field: FormFieldDefinition | null,
  operator: WorkflowEdgeConditionOperator | null,
): WorkflowEdgeConditionOperator | undefined {
  if (!field) {
    return undefined;
  }

  const operatorIds = readConditionOperatorIds(field);

  return operator && operatorIds.includes(operator) ? operator : operatorIds[0];
}

export function readNextConditionValue(
  field: FormFieldDefinition | null,
  operator: WorkflowEdgeConditionOperator | undefined,
  value: string | null,
): string | undefined {
  if (!field || !operator || !shouldConditionOperatorUseValue(operator)) {
    return undefined;
  }

  const valueOptions = readConditionValueOptions(field);

  if (operator === 'CONTAINS_ANY') {
    // Unlike one value, an empty list is left unfinished for the author to
    // fill in: defaulting to the first option would route on a guess.
    const values = readConditionValueList(value).filter(
      (candidate) =>
        valueOptions.length === 0 ||
        valueOptions.some((option) => option.id === candidate),
    );

    return values.length > 0 ? writeConditionValueList(values) : undefined;
  }

  if (valueOptions.length === 0) {
    return value ?? undefined;
  }

  return valueOptions.some((option) => option.id === value)
    ? (value ?? undefined)
    : valueOptions[0]?.id;
}

export function shouldConditionOperatorUseValue(
  operator: WorkflowEdgeConditionOperator,
): boolean {
  return CONDITION_OPERATORS_REQUIRING_VALUE.includes(operator);
}

/**
 * What a condition says, for the line it is on. `valueOptions` names values the
 * form schema cannot: the org units an `org_unit` field is compared with.
 */
export function readConditionLabel(
  field: FormFieldDefinition | null,
  operator: WorkflowEdgeConditionOperator | undefined,
  value: string | undefined,
  valueOptions: readonly ConditionValueOption[] = [],
): string | undefined {
  if (!field || !operator) {
    return undefined;
  }

  const operatorLabel = readConditionOperatorLabel(operator, field);
  const readValueLabel = (item: string): string =>
    valueOptions.find((option) => option.id === item)?.name ??
    // Not the id: a key says nothing to whoever reads the line.
    (field.type === 'org_unit'
      ? '找不到的組織'
      : readConditionValueLabel(field, item));

  if (!shouldConditionOperatorUseValue(operator)) {
    return `${field.label} ${operatorLabel}`;
  }

  if (operator === 'CONTAINS_ANY') {
    const values = readConditionValueList(value);

    return values.length > 0
      ? `${field.label} ${operatorLabel} ${values
          .map(readValueLabel)
          .join('、')}`
      : undefined;
  }

  if (!value) {
    return undefined;
  }

  return `${field.label} ${operatorLabel} ${readValueLabel(value)}`;
}

export function readConditionOperatorLabel(
  operator: WorkflowEdgeConditionOperator,
  field?: FormFieldDefinition | null,
): string {
  const fieldOperatorNames = !field
    ? {}
    : field.type === 'org_unit'
      ? ORG_UNIT_OPERATOR_NAMES
      : isMultipleSelectionConditionField(field)
        ? MULTIPLE_SELECTION_OPERATOR_NAMES
        : {};

  return (
    fieldOperatorNames[operator] ??
    CONDITION_OPERATOR_OPTIONS.find((option) => option.id === operator)?.name ??
    operator
  );
}

/**
 * The operators offered for `field`, named for what they mean on that field's
 * value shape (a multiple-selection field says "包含", not "等於").
 */
export function readConditionOperatorOptionsForField(
  field: FormFieldDefinition | null,
): readonly ConditionOperatorOption[] {
  if (!field) {
    return [];
  }

  return readConditionOperatorIds(field).map((id) => ({
    id,
    name: readConditionOperatorLabel(id, field),
  }));
}

/**
 * A select / autocomplete in `multiple` mode, or a checkbox group. Its stored
 * value is a list of option values rather than one value.
 */
export function isMultipleSelectionConditionField(
  field: FormFieldDefinition,
): boolean {
  return (
    isFormOptionFieldDefinition(field) &&
    readFormFieldSelectionMode(field) === 'multiple'
  );
}

export function readConditionValueLabel(
  field: FormFieldDefinition,
  value: string,
): string {
  if (field.type === 'boolean') {
    return value === 'true' ? '是' : '否';
  }

  if (isFormStaticOptionFieldDefinition(field)) {
    return readFormFieldOption(field.options, value)?.label ?? value;
  }

  return value;
}

export function readFormFieldOption(
  options: readonly FormFieldOption[],
  value: string,
): FormFieldOption | null {
  return options.find((option) => option.value === value) ?? null;
}

/**
 * Compiles one designer condition to CEL.
 *
 * The runtime `form` is the submitted form data as-is, and a client submits it
 * with `JSON.stringify`, so a field the user never touched has no key at all.
 * cel-js throws `Identifier "x" not found in context` when it reads an absent
 * key — `!= null` only guards a `null` value, not a missing key — and that
 * would fail the whole submission. So for a plain-identifier key (`form.x`)
 * every expression is gated on `has(form.x) && form.x != null` before the
 * field is read, and "unfilled" (absent or `null`) gives the operator's empty
 * answer: IS_FILLED / EQUALS / ordering are false, IS_EMPTY / NOT_EQUALS true.
 *
 * Two cel-js facts shape the strings (probed against cel-js 0.8.2):
 * - `||` does not short-circuit, so `!has(form.x) || form.x == ""` still
 *   throws on `{}`. A "no" answer is therefore the negation of a guarded `&&`.
 * - Only the first operand of a flat `a && b && c` chain short-circuits
 *   (`true && false && <throws>` throws), so the guards are right-nested:
 *   `a && (b && c)`.
 *
 * `has()` accepts only a field selection, so a non-identifier key
 * (`form["a-b"]`) cannot be gated and keeps its original, unguarded output.
 */
export function readConditionExpression(
  field: FormFieldDefinition | null,
  operator: WorkflowEdgeConditionOperator | undefined,
  value: string | undefined,
): string | undefined {
  if (!field || !operator) {
    return undefined;
  }

  const fieldReference = readFormFieldReference(field.fieldKey);
  const guarded = isFormIdentifierKey(field.fieldKey);
  const guard = createConditionGuard(fieldReference, guarded);
  const { join, present, readEmpty } = guard;

  if (field.type === 'member') {
    // The value is a string (single) or a list (multiple), so the flat `== ""`
    // test alone would call the list `[]` filled, and `size()` would throw on
    // an explicit `null` (it does not short-circuit behind `== null ||`).
    // Comparing against `[]` as well is null-safe for both shapes.
    const filled = [
      ...present,
      `${fieldReference} != ""`,
      `${fieldReference} != []`,
    ];

    if (operator === 'IS_FILLED') {
      return join(filled);
    }

    if (operator === 'IS_EMPTY') {
      return readEmpty(
        filled,
        `${fieldReference} == null || ${fieldReference} == "" || ${fieldReference} == []`,
      );
    }

    return undefined;
  }

  if (field.type === 'org_unit') {
    // One org unit id (a string), compared with the ids the designer picked.
    if (operator === 'CONTAINS_ANY') {
      const unitIds = readConditionValueList(value);

      return unitIds.length === 0
        ? undefined
        : join([...present, `${fieldReference} in ${JSON.stringify(unitIds)}`]);
    }

    if (operator === 'EQUALS' || operator === 'NOT_EQUALS') {
      if (!value) {
        return undefined;
      }

      const equals = join([
        ...present,
        `${fieldReference} == ${JSON.stringify(value)}`,
      ]);

      return operator === 'EQUALS' ? equals : `!(${equals})`;
    }

    const filled = [...present, `${fieldReference} != ""`];

    if (operator === 'IS_FILLED') {
      return join(filled);
    }

    if (operator === 'IS_EMPTY') {
      return readEmpty(
        filled,
        `${fieldReference} == null || ${fieldReference} == ""`,
      );
    }

    return undefined;
  }

  if (field.type === 'table') {
    // A table value is a list, so emptiness means row count, not `== ""`.
    // cel-js supports the global `size()` macro but not a `.size()` method,
    // and `size(null)` throws — hence the null guard (see docs/17 appendix A).
    const filled = [...present, `size(${fieldReference}) > 0`];

    if (operator === 'IS_FILLED') {
      return join(filled);
    }

    if (operator === 'IS_EMPTY') {
      return readEmpty(
        filled,
        `${fieldReference} == null || size(${fieldReference}) == 0`,
      );
    }

    return undefined;
  }

  if (isMultipleSelectionConditionField(field)) {
    return readMultipleSelectionConditionExpression(
      fieldReference,
      field,
      operator,
      value,
      guard,
    );
  }

  if (operator === 'IS_FILLED' || operator === 'IS_EMPTY') {
    const filled = [...present, `${fieldReference} != ""`];

    return operator === 'IS_FILLED'
      ? join(filled)
      : readEmpty(
          filled,
          `${fieldReference} == null || ${fieldReference} == ""`,
        );
  }

  if (!value) {
    return undefined;
  }

  const comparison = `${fieldReference} ${readConditionExpressionOperator(
    operator,
  )} ${readConditionExpressionValue(field, value)}`;

  if (!guarded) {
    return comparison;
  }

  if (operator === 'NOT_EQUALS') {
    // `!=` is true for an unfilled field, so it is the negation of `==` on a
    // filled one (never a guarded `!=`, which would be false when unfilled).
    return `!(${join([
      ...present,
      `${fieldReference} == ${readConditionExpressionValue(field, value)}`,
    ])})`;
  }

  // An ordering comparison against `null` or `""` throws on a number and gives
  // a misleading answer on a date, so a cleared field is treated as unfilled.
  return join([
    ...present,
    ...(operator === 'EQUALS' ? [] : [`${fieldReference} != ""`]),
    comparison,
  ]);
}

/**
 * The entry condition 「<field> 已填寫」 as the designer writes it, for a field
 * whose blank value is then sure to skip the node; `null` for a key that is not
 * a plain identifier. That key cannot be guarded with `has()`
 * ({@link readConditionExpression}), so on a form where nobody touched the
 * field the condition throws instead of skipping.
 */
export function readFilledEntryCondition(
  field: FormFieldDefinition,
): string | null {
  return isFormIdentifierKey(field.fieldKey)
    ? (readConditionExpression(field, 'IS_FILLED', undefined) ?? null)
    : null;
}

/**
 * `true` when a node's entry condition is {@link readFilledEntryCondition} of
 * the field: the node is then skipped whenever the field is blank, so an
 * optional member field may name its approver. Compared as text on purpose: a longer or hand-written
 * condition may well imply the same, but is not proof of it.
 */
export function isFieldFilledByEntryCondition(
  field: FormFieldDefinition,
  entryCondition: string | null | undefined,
): boolean {
  return (
    typeof entryCondition === 'string' &&
    entryCondition.trim() === readFilledEntryCondition(field)
  );
}

/**
 * `a && (b && (c))` — see {@link readConditionExpression} for why. `terms` must
 * not be empty: the caller always passes the comparison itself, and an empty
 * list would yield `undefined` instead of an expression.
 */
function joinNestedConjunction(terms: readonly string[]): string {
  const [first = '', ...rest] = terms;

  if (rest.length === 0) {
    return first;
  }

  return rest.length === 1
    ? `${first} && ${rest[0]}`
    : `${first} && (${joinNestedConjunction(rest)})`;
}

/**
 * How a designer condition guards the field it reads: the terms that must
 * hold before the value is read, how terms are joined, and how "empty" is
 * written. An identifier key (`form.x`) is guarded with `has()` and nested
 * `&&` (cel-js only short-circuits a nested `&&`, never `||`); IS_EMPTY is
 * then the negation of "filled". Any other key (`form["a-b"]`) cannot be
 * guarded by `has()` and keeps its original flat `null ||` form.
 */
interface ConditionGuard {
  readonly guarded: boolean;
  readonly join: (terms: readonly string[]) => string;
  readonly present: readonly string[];
  readonly readEmpty: (filled: readonly string[], unguarded: string) => string;
}

function createConditionGuard(
  fieldReference: string,
  guarded: boolean,
): ConditionGuard {
  const join = (terms: readonly string[]): string =>
    guarded ? joinNestedConjunction(terms) : terms.join(' && ');

  return {
    guarded,
    join,
    present: guarded
      ? [`has(${fieldReference})`, `${fieldReference} != null`]
      : [`${fieldReference} != null`],
    readEmpty: (filled: readonly string[], unguarded: string): string =>
      guarded ? `!(${join(filled)})` : unguarded,
  };
}

/**
 * A multiple-selection value is a list, so "equals" cannot be a `==` against
 * one option: `form.x == "A"` is false for `["A"]`, and `!=` is true. The
 * operators keep their ids and get list meanings instead: `EQUALS` is
 * "contains", `NOT_EQUALS` is "does not contain", `CONTAINS_ANY` is "contains
 * at least one of these", `IS_FILLED` is "at least one picked", `IS_EMPTY` is
 * "none picked". Ordering operators are not offered
 * (see `readConditionOperatorIds`), so they compile to nothing.
 *
 * Null-safety follows cel-js: `&&` short-circuits (see
 * {@link readConditionExpression}), but `||` does not (`size(null)` and
 * `"A" in null` throw even behind `x == null ||`). So every expression is a
 * guarded `&&`, or negates one, or compares to `[]`.
 */
function readMultipleSelectionConditionExpression(
  fieldReference: string,
  field: FormFieldDefinition,
  operator: WorkflowEdgeConditionOperator,
  value: string | undefined,
  { guarded, join, present, readEmpty }: ConditionGuard,
): string | undefined {
  // A guarded condition also reads `""` as unfilled: only an API write can put
  // it there, but the structured evaluator already reads it as empty, and a
  // CEL that called it filled would answer without throwing, so no fallback
  // could fix it. Comparing a list against `""` is null-safe and false, as for
  // member. An unguarded key keeps its previous output, like every other type.
  const filled = [
    ...present,
    ...(guarded ? [`${fieldReference} != ""`] : []),
    `${fieldReference} != []`,
  ];

  if (operator === 'IS_FILLED') {
    return join(filled);
  }

  if (operator === 'IS_EMPTY') {
    return readEmpty(
      filled,
      `${fieldReference} == null || ${fieldReference} == []`,
    );
  }

  if (operator === 'CONTAINS_ANY') {
    const matches = readConditionValueList(value).map(
      (item) =>
        `${readConditionExpressionValue(field, item)} in ${fieldReference}`,
    );

    // The list is known to be one by the time `||` runs, so it does not matter
    // that cel-js evaluates both of its sides.
    return matches.length === 0
      ? undefined
      : join([
          ...present,
          ...(guarded ? [`${fieldReference} != ""`] : []),
          matches.length === 1 ? matches[0] : `(${matches.join(' || ')})`,
        ]);
  }

  if (!value || (operator !== 'EQUALS' && operator !== 'NOT_EQUALS')) {
    return undefined;
  }

  const contains = join([
    ...present,
    `${readConditionExpressionValue(field, value)} in ${fieldReference}`,
  ]);

  return operator === 'EQUALS' ? contains : `!(${contains})`;
}

export function readFormFieldReference(fieldKey: string): string {
  return isFormIdentifierKey(fieldKey)
    ? `form.${fieldKey}`
    : `form[${JSON.stringify(fieldKey)}]`;
}

export function readConditionExpressionOperator(
  operator: WorkflowEdgeConditionOperator,
): string {
  if (operator === 'EQUALS') {
    return '==';
  }

  if (operator === 'NOT_EQUALS') {
    return '!=';
  }

  if (operator === 'GREATER_THAN') {
    return '>';
  }

  if (operator === 'GREATER_THAN_OR_EQUALS') {
    return '>=';
  }

  if (operator === 'LESS_THAN') {
    return '<';
  }

  return '<=';
}

export function readConditionExpressionValue(
  field: FormFieldDefinition,
  value: string,
): string {
  if (field.type === 'boolean') {
    return value === 'true' ? 'true' : 'false';
  }

  if (field.type === 'money' || field.type === 'number') {
    return Number.isFinite(Number(value)) ? value : JSON.stringify(value);
  }

  return JSON.stringify(value);
}
