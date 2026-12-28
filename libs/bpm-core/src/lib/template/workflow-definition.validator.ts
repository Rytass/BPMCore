import {
  ApproverResolver,
  ExcludeFormMembersConfig,
  ExcludeInitiatorConfig,
  ExcludeInitiatorWhenEmpty,
  ExcludeNodeActorsConfig,
  ServiceAction,
  SlaCalendarMode,
  SlaConfig,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  isFallbackCapableApproverResolverType,
  isNotifyRecipientResolverType,
  readUnsupportedApproverResolverType,
} from '@rytass/bpm-core-shared/workflow';
import {
  readDefinitionFieldAccessIssues,
  readNodeFieldAccessIssues,
  readReachableWorkflowNodeIds,
} from '@rytass/bpm-core-shared';
import {
  EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES,
  isDecisionPolicyUnsatisfiable,
  isNotifyRecipientsEmpty,
  NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX,
  NOTIFY_WEBHOOK_TARGET_LIMIT,
  NotifyWebhookStructureIssue,
  readDesignTimeApproverCount,
  isOrgManagerChainDecisionPolicyInvalid,
  readNotifyWebhookStructureIssues,
  readOrgManagerChainIssue,
  readNotifyWebhookTargets,
  WORKFLOW_LINT_MESSAGES,
} from '@rytass/bpm-core-shared/workflow-graph';
import { parseIsoDurationParts } from '../common/iso-duration';
import { UNKNOWN_EXPRESSION_DIALECT_LINT_MESSAGE } from '@rytass/bpm-core-shared';
import { isExpressionDialect } from '../condition/expression-dialect';

const SLA_TIMEOUT_ACTIONS: readonly SlaConfig['onTimeout'][] = [
  'REMIND',
  'AUTO_APPROVE',
  'ESCALATE',
  'TERMINATE_INSTANCE',
];

const EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES: readonly ExcludeInitiatorWhenEmpty[] =
  ['FAIL', 'INITIATOR_MANAGER', 'SKIP_NODE'];

const SLA_CALENDAR_MODES: readonly SlaCalendarMode[] = [
  'CALENDAR',
  'BUSINESS_DAY',
];

export interface WorkflowDefinitionLintResult {
  readonly errors: readonly string[];
  readonly valid: boolean;
  readonly warnings: readonly string[];
}

export const EMPTY_WORKFLOW_DEFINITION: WorkflowDefinition = {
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
      position: { x: 520, y: 160 },
      type: 'endEvent',
    },
  ],
};

/**
 * The first draft of a template created from scratch. New templates are
 * written in `cel-v2` (ADR 22 §3.3); existing definitions keep the dialect
 * they have, and `EMPTY_WORKFLOW_DEFINITION` (the fallback for a missing
 * definition) keeps naming none.
 */
export const NEW_TEMPLATE_WORKFLOW_DEFINITION: WorkflowDefinition = {
  ...EMPTY_WORKFLOW_DEFINITION,
  expressionDialect: 'cel-v2',
};

export function parseWorkflowDefinitionJson(
  value: string | null | undefined,
): WorkflowDefinition {
  if (!value) {
    return EMPTY_WORKFLOW_DEFINITION;
  }

  const parsedValue = JSON.parse(value) as unknown;

  return parsedValue as WorkflowDefinition;
}

// The structural lines (blank node label in lintNodeShape, gateway edges,
// reachability, cycles, start/end count, NOTIFY outgoing edges) come from
// `WORKFLOW_LINT_MESSAGES`, which the designer also matches to translate them
// (`readWorkflowLintMessage` in `@rytass/bpm-core-client/template`). Write a
// new structural line there too, not inline here.
export function lintWorkflowDefinition(
  definition: WorkflowDefinition,
): WorkflowDefinitionLintResult {
  const basicErrors = lintBasicShape(definition);

  if (basicErrors.length) {
    return { errors: basicErrors, valid: false, warnings: [] };
  }

  const nodes = definition.nodes;
  const edges = definition.edges;
  const nodeIds = new Set(nodes.map((node) => node.id));
  const startNodes = nodes.filter((node) => node.type === 'startEvent');
  const endNodes = nodes.filter((node) => node.type === 'endEvent');
  const topologyErrors = [
    ...(startNodes.length === 1
      ? []
      : [WORKFLOW_LINT_MESSAGES.startEventCount()]),
    ...(endNodes.length >= 1 ? [] : [WORKFLOW_LINT_MESSAGES.endEventMissing()]),
    ...lintEdges(edges, nodeIds),
    ...lintUserTaskNodes(nodes),
    ...lintServiceTaskNodes(nodes),
    ...readDefinitionFieldAccessIssues(definition).map(
      (issue) => issue.message,
    ),
    ...lintSupplementAttachments(definition),
    ...lintAllowInitiatorRecall(definition),
    ...lintScopeManagersToInitiatorPolicyOrgUnits(definition),
    ...lintAsyncNotifyOutgoingEdges(nodes, edges),
    ...lintExclusiveGateways(nodes, edges),
    ...lintParallelGateways(nodes, edges),
  ];

  if (topologyErrors.length) {
    return { errors: topologyErrors, valid: false, warnings: [] };
  }

  const startNode = startNodes[0];
  const reachabilityErrors = startNode
    ? lintReachability(nodes, edges, startNode.id)
    : [];
  const cycleErrors = startNode ? lintCycles(edges, startNode.id) : [];
  const errors = [...reachabilityErrors, ...cycleErrors];

  return {
    errors,
    valid: errors.length === 0,
    warnings: lintSlaWarnings(nodes),
  };
}

// Refused at publish (Phase 23 P2): a definition naming a dialect this
// version does not know cannot have its expressions parsed, and guessing an
// engine could route cases differently from what its author tested.
function lintExpressionDialect(definition: WorkflowDefinition): readonly string[] {
  const dialect: unknown = definition?.expressionDialect;

  return dialect === undefined || dialect === null || isExpressionDialect(dialect)
    ? []
    : [UNKNOWN_EXPRESSION_DIALECT_LINT_MESSAGE];
}

/** `allowInitiatorRecall` is a plain switch: absent, or a boolean. */
function lintAllowInitiatorRecall(
  definition: WorkflowDefinition,
): readonly string[] {
  const allowed: unknown = definition.allowInitiatorRecall;

  return allowed === undefined || typeof allowed === 'boolean'
    ? []
    : ['workflow.allowInitiatorRecall must be a boolean'];
}

/** `scopeManagersToInitiatorPolicyOrgUnits` is a plain switch too. */
function lintScopeManagersToInitiatorPolicyOrgUnits(
  definition: WorkflowDefinition,
): readonly string[] {
  const enabled: unknown = definition.scopeManagersToInitiatorPolicyOrgUnits;

  return enabled === undefined || typeof enabled === 'boolean'
    ? []
    : ['workflow.scopeManagersToInitiatorPolicyOrgUnits must be a boolean'];
}

/**
 * ADR 29 §2.1: the shape of `supplementAttachments`. That each position id
 * names a position is checked on publish, which reads the database.
 */
function lintSupplementAttachments(
  definition: WorkflowDefinition,
): readonly string[] {
  const policy: unknown = definition.supplementAttachments;

  if (policy === undefined) {
    return [];
  }

  if (typeof policy !== 'object' || policy === null || Array.isArray(policy)) {
    return ['workflow.supplementAttachments must be an object'];
  }

  const { allowApprovers, allowInitiator, positionIds } = policy as Record<
    string,
    unknown
  >;
  const positionErrors = !Array.isArray(positionIds)
    ? ['workflow.supplementAttachments.positionIds must be an array']
    : [
        ...(positionIds.every(
          (id): boolean => typeof id === 'string' && id.trim() !== '',
        )
          ? []
          : [
              'workflow.supplementAttachments.positionIds must be non-blank strings',
            ]),
        ...readDuplicateErrors(
          positionIds.map(String),
          'workflow.supplementAttachments.positionIds is duplicated',
        ),
      ];

  return [
    ...(typeof allowInitiator === 'boolean'
      ? []
      : ['workflow.supplementAttachments.allowInitiator must be a boolean']),
    ...(typeof allowApprovers === 'boolean'
      ? []
      : ['workflow.supplementAttachments.allowApprovers must be a boolean']),
    ...positionErrors,
  ];
}

function lintBasicShape(definition: WorkflowDefinition): readonly string[] {
  const errors = [
    ...(definition?.meta?.schemaVersion === 1
      ? []
      : ['workflow.meta.schemaVersion must be 1']),
    ...lintExpressionDialect(definition),
    ...(Array.isArray(definition?.nodes)
      ? []
      : ['workflow.nodes must be an array']),
    ...(Array.isArray(definition?.edges)
      ? []
      : ['workflow.edges must be an array']),
  ];

  if (errors.length) {
    return errors;
  }

  const nodeErrors = definition.nodes.flatMap((node, index) =>
    lintNodeShape(node, index),
  );
  const edgeErrors = definition.edges.flatMap((edge, index) =>
    lintEdgeShape(edge, index),
  );
  const duplicateNodeErrors = readDuplicateErrors(
    definition.nodes.map((node) => node.id),
    'workflow.nodes id is duplicated',
  );
  const duplicateEdgeErrors = readDuplicateErrors(
    definition.edges.map((edge) => edge.id),
    'workflow.edges id is duplicated',
  );

  return [
    ...nodeErrors,
    ...edgeErrors,
    ...duplicateNodeErrors,
    ...duplicateEdgeErrors,
  ];
}

function lintNodeShape(node: WorkflowNode, index: number): readonly string[] {
  const path = `workflow.nodes[${index}]`;

  return [
    ...(typeof node.id === 'string' && node.id.trim()
      ? []
      : [`${path}.id must be a non-empty string`]),
    ...(typeof node.type === 'string' && node.type.trim()
      ? []
      : [`${path}.type must be a non-empty string`]),
    ...(typeof node.data?.label === 'string' && node.data.label.trim()
      ? []
      : [WORKFLOW_LINT_MESSAGES.blankNodeLabel(index)]),
    ...(!node.data?.triggerMode ||
    node.data.triggerMode === 'AND' ||
    node.data.triggerMode === 'OR'
      ? []
      : [`${path}.data.triggerMode must be AND or OR`]),
    ...(typeof node.position?.x === 'number' &&
    typeof node.position?.y === 'number'
      ? []
      : [`${path}.position must include numeric x and y`]),
  ];
}

function lintEdgeShape(edge: WorkflowEdge, index: number): readonly string[] {
  const path = `workflow.edges[${index}]`;

  return [
    ...(typeof edge.id === 'string' && edge.id.trim()
      ? []
      : [`${path}.id must be a non-empty string`]),
    ...(typeof edge.source === 'string' && edge.source.trim()
      ? []
      : [`${path}.source must be a non-empty string`]),
    ...(typeof edge.target === 'string' && edge.target.trim()
      ? []
      : [`${path}.target must be a non-empty string`]),
  ];
}

function lintEdges(
  edges: readonly WorkflowEdge[],
  nodeIds: ReadonlySet<string>,
): readonly string[] {
  return edges.flatMap((edge) => [
    ...(nodeIds.has(edge.source)
      ? []
      : [`workflow.edges.${edge.id}.source does not match a node`]),
    ...(nodeIds.has(edge.target)
      ? []
      : [`workflow.edges.${edge.id}.target does not match a node`]),
  ]);
}

function lintUserTaskNodes(nodes: readonly WorkflowNode[]): readonly string[] {
  return nodes
    .filter((node): node is UserTaskNode => node.type === 'userTask')
    .flatMap((node) => {
      const data = node.data;

      return [
        ...lintApproverResolver(data.approverResolver, node.id, nodes),
        ...(data.decisionPolicy?.type
          ? []
          : [`workflow.nodes.${node.id}.decisionPolicy is required`]),
        // One manager's approval must not close a chain node, so only the
        // policies that wait for every candidate are allowed.
        ...(isOrgManagerChainDecisionPolicyInvalid(
          data.approverResolver,
          data.decisionPolicy,
        )
          ? [
              `workflow.nodes.${node.id}.decisionPolicy must be SEQUENTIAL or PARALLEL_ALL when approverResolver is ORG_MANAGER_CHAIN`,
            ]
          : []),
        // A COUNT quorum above the number of approvers the node can produce
        // deadlocks the task forever — the engine gates on
        // `completedCount >= threshold` and an ad-hoc signer opens a separate
        // task instead of adding a candidate here. Only DIRECT exposes its
        // count in the definition; everything else is a runtime question.
        ...(isDecisionPolicyUnsatisfiable(
          data.decisionPolicy,
          data.approverResolver,
        )
          ? [
              `workflow.nodes.${node.id}.decisionPolicy.threshold exceeds the ${readDesignTimeApproverCount(data.approverResolver)} approver(s) this node resolves to`,
            ]
          : []),
        ...(data.returnBehavior?.allowedTargets
          ? []
          : [`workflow.nodes.${node.id}.returnBehavior is required`]),
        ...(!data.returnBehavior?.resubmitStrategy ||
        data.returnBehavior.resubmitStrategy === 'RESTART' ||
        data.returnBehavior.resubmitStrategy === 'FROM_RETURN_POINT'
          ? []
          : [
              `workflow.nodes.${node.id}.returnBehavior.resubmitStrategy is invalid`,
            ]),
        ...(data.returnBehavior?.requireComment === undefined ||
        typeof data.returnBehavior.requireComment === 'boolean'
          ? []
          : [
              `workflow.nodes.${node.id}.returnBehavior.requireComment must be a boolean`,
            ]),
        ...(data.returnBehavior?.returnToLastApprovedStage === undefined ||
        typeof data.returnBehavior.returnToLastApprovedStage === 'boolean'
          ? []
          : [
              `workflow.nodes.${node.id}.returnBehavior.returnToLastApprovedStage must be a boolean`,
            ]),
        ...(data.requireApprovalComment === undefined ||
        typeof data.requireApprovalComment === 'boolean'
          ? []
          : [
              `workflow.nodes.${node.id}.requireApprovalComment must be a boolean`,
            ]),
        ...lintExcludeInitiator(
          data.excludeInitiator,
          node.id,
          data.approverResolver,
        ),
        ...lintExcludeNodeActors(data.excludeNodeActors, node.id, nodes),
        ...lintExcludeFormMembers(data.excludeFormMembers, node.id),
        ...lintSlaConfig(data.sla, node.id),
        ...readNodeFieldAccessIssues(node).map((issue) => issue.message),
      ];
    });
}

function lintExcludeInitiator(
  config: ExcludeInitiatorConfig | undefined,
  nodeId: string,
  approverResolver: ApproverResolver | undefined,
): readonly string[] {
  if (config === undefined) {
    return [];
  }

  if (!EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.includes(config?.whenEmpty)) {
    return [`workflow.nodes.${nodeId}.excludeInitiator.whenEmpty is invalid`];
  }

  return approverResolver?.type === 'INITIATOR'
    ? [WORKFLOW_LINT_MESSAGES.initiatorApproverExcluded(nodeId)]
    : [];
}

/**
 * The local half of the `excludeNodeActors` checks: shape, and that the ids
 * exist and name user tasks. Whether each listed node is upstream and settled
 * before this node starts needs the whole graph, so `TemplateService` runs the
 * shared `readExcludeNodeActorsIssues` once the definition passed this lint.
 */
function lintExcludeNodeActors(
  config: ExcludeNodeActorsConfig | undefined,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  if (config === undefined) {
    return [];
  }

  const path = `workflow.nodes.${nodeId}.excludeNodeActors`;
  const rawNodeIds: unknown = config?.nodeIds;
  const nodeIds: readonly unknown[] = Array.isArray(rawNodeIds)
    ? rawNodeIds
    : [];

  if (nodeIds.length === 0) {
    return [`${path}.nodeIds is required`];
  }

  if (
    nodeIds.some((id) => typeof id !== 'string' || id.trim() === '') ||
    new Set(nodeIds).size !== nodeIds.length
  ) {
    return [`${path}.nodeIds must be unique non-empty strings`];
  }

  const ids = nodeIds as readonly string[];

  if (!EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES.includes(config.whenEmpty)) {
    return [`${path}.whenEmpty is invalid`];
  }

  if (ids.includes(nodeId)) {
    return [`${path}.nodeIds must not include the node itself`];
  }

  const typeOf = (id: string): WorkflowNode['type'] | undefined =>
    nodes.find((node) => node.id === id)?.type;
  const missingId = ids.find((id) => typeOf(id) === undefined);

  if (missingId !== undefined) {
    return [`${path}.nodeIds references a missing node: ${missingId}`];
  }

  const notUserTaskIds = ids.filter((id) => typeOf(id) !== 'userTask');

  return notUserTaskIds.length
    ? [`${path}.nodeIds must reference userTask nodes: ${notUserTaskIds.join(', ')}`]
    : [];
}

/**
 * The local half of the `excludeFormMembers` checks: shape only. Whether each
 * path names a usable member field needs the bound form, so `TemplateService`
 * checks that at publish.
 */
function lintExcludeFormMembers(
  config: ExcludeFormMembersConfig | undefined,
  nodeId: string,
): readonly string[] {
  if (config === undefined) {
    return [];
  }

  const rawFormPaths: unknown = config?.formPaths;
  const formPaths: readonly unknown[] = Array.isArray(rawFormPaths)
    ? rawFormPaths
    : [];

  if (formPaths.length === 0) {
    return [WORKFLOW_LINT_MESSAGES.excludeFormMembersPathsRequired(nodeId)];
  }

  if (
    formPaths.some(
      (formPath) => typeof formPath !== 'string' || formPath.trim() === '',
    ) ||
    new Set(formPaths).size !== formPaths.length
  ) {
    return [WORKFLOW_LINT_MESSAGES.excludeFormMembersPathsInvalid(nodeId)];
  }

  return EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES.includes(config.whenEmpty)
    ? []
    : [WORKFLOW_LINT_MESSAGES.excludeFormMembersWhenEmptyInvalid(nodeId)];
}

function lintSlaConfig(
  sla: SlaConfig | undefined,
  nodeId: string,
): readonly string[] {
  if (!sla) {
    return [];
  }

  return [
    ...(parseIsoDurationParts(sla.duration ?? '')
      ? []
      : [`workflow.nodes.${nodeId}.sla.duration is not a valid ISO duration`]),
    ...(SLA_TIMEOUT_ACTIONS.includes(sla.onTimeout)
      ? []
      : [`workflow.nodes.${nodeId}.sla.onTimeout is invalid`]),
    ...(sla.calendar === undefined || SLA_CALENDAR_MODES.includes(sla.calendar)
      ? []
      : [`workflow.nodes.${nodeId}.sla.calendar is invalid`]),
  ];
}

function isSlaWarningAtUsable(sla: SlaConfig): boolean {
  return (
    sla.warningAt === undefined ||
    (typeof sla.warningAt === 'number' &&
      sla.warningAt > 0 &&
      sla.warningAt < 1)
  );
}

/**
 * `BUSINESS_DAY` only advances the duration's day component; any hour/minute
 * part is added as plain elapsed time afterwards and can therefore land outside
 * working hours. That is legal but rarely intended, so it surfaces as a
 * warning rather than blocking publication.
 */
function lintSlaWarnings(nodes: readonly WorkflowNode[]): readonly string[] {
  return nodes
    .filter((node) => node.type === 'userTask')
    .flatMap((node) => {
      const sla = node.data.sla;

      if (!sla) {
        return [];
      }

      const parts = parseIsoDurationParts(sla.duration ?? '');
      const mixesBusinessDayWithTime =
        sla.calendar === 'BUSINESS_DAY' && Boolean(parts) && parts?.timeMs !== 0;

      return [
        ...(mixesBusinessDayWithTime
          ? [
              `workflow.nodes.${node.id}.sla mixes BUSINESS_DAY with an hour/minute component; only the day part skips non-business days`,
            ]
          : []),
        // Deliberately a warning, not an error: the SLA scanner has always
        // ignored an out-of-range warningAt, so promoting it to an error would
        // block republishing templates that already carry one (for example a
        // percentage stored as `75` instead of `0.75`).
        ...(isSlaWarningAtUsable(sla)
          ? []
          : [
              `workflow.nodes.${node.id}.sla.warningAt must be between 0 and 1; the warning notification is skipped`,
            ]),
      ];
    });
}

function lintApproverResolver(
  resolver: ApproverResolver,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  if (!resolver?.type) {
    return [`workflow.nodes.${nodeId}.approverResolver is required`];
  }

  // A definition saved by a newer version: the engine refuses it at run time,
  // so it is refused here too instead of being published and stranding cases.
  if (readUnsupportedApproverResolverType(resolver) !== null) {
    return [`workflow.nodes.${nodeId}.approverResolver.type is not supported`];
  }

  if (resolver.type === 'DIRECT' && resolver.memberIds.length === 0) {
    return [`workflow.nodes.${nodeId}.approverResolver.memberIds is required`];
  }

  if (resolver.type === 'POSITION' && !resolver.positionId.trim()) {
    return [`workflow.nodes.${nodeId}.approverResolver.positionId is required`];
  }

  if (resolver.type === 'ORG_UNIT_MEMBER' && !resolver.orgUnitId.trim()) {
    return [`workflow.nodes.${nodeId}.approverResolver.orgUnitId is required`];
  }

  if (
    resolver.type === 'ORG_UNIT_POSITION' &&
    (!resolver.orgUnitId.trim() || !resolver.positionId.trim())
  ) {
    return [
      `workflow.nodes.${nodeId}.approverResolver.orgUnitId and positionId are required`,
    ];
  }

  if (resolver.type === 'ORG_UNIT_MANAGER' && !resolver.orgUnitId.trim()) {
    return [`workflow.nodes.${nodeId}.approverResolver.orgUnitId is required`];
  }

  if (resolver.type === 'ORG_MANAGER' && resolver.levelsUp < 1) {
    return [`workflow.nodes.${nodeId}.approverResolver.levelsUp is invalid`];
  }

  if (
    resolver.type === 'ORG_MANAGER_CHAIN' &&
    !Number.isInteger(resolver.minPositionLevel)
  ) {
    return [
      `workflow.nodes.${nodeId}.approverResolver.minPositionLevel is invalid`,
    ];
  }

  if (resolver.type === 'ORG_MANAGER_CHAIN') {
    const chainErrors = lintOrgManagerChain(
      resolver,
      `workflow.nodes.${nodeId}.approverResolver`,
      nodeId,
      nodes,
      '簽核節點',
    );

    if (chainErrors.length) {
      return chainErrors;
    }
  }

  if (
    (resolver.type === 'FORM_MEMBER_MANAGER' ||
      resolver.type === 'FORM_ORG_UNIT_MANAGER') &&
    !resolver.formPath?.trim()
  ) {
    return [`workflow.nodes.${nodeId}.approverResolver.formPath is required`];
  }

  if (
    (resolver.type === 'FORM_MEMBER_MANAGER' ||
      resolver.type === 'NODE_ACTOR_MANAGER') &&
    !(Number.isInteger(resolver.levelsUp) && resolver.levelsUp >= 1)
  ) {
    return [`workflow.nodes.${nodeId}.approverResolver.levelsUp is invalid`];
  }

  if (resolver.type === 'NODE_ACTOR' || resolver.type === 'NODE_ACTOR_MANAGER') {
    const nodeIdsErrors = lintNodeActorNodeIds(resolver.nodeIds, nodeId, nodes);

    if (nodeIdsErrors.length) {
      return nodeIdsErrors;
    }
  }

  if (
    isFallbackCapableApproverResolverType(resolver.type) &&
    'fallback' in resolver &&
    resolver.fallback?.type === 'DIRECT' &&
    !resolver.fallback.memberId.trim()
  ) {
    return [
      `workflow.nodes.${nodeId}.approverResolver.fallback.memberId is required`,
    ];
  }

  // Like the POSITION node itself, existence is not checked here: the lint has
  // no position directory, and a position may legitimately be empty today.
  if (
    isFallbackCapableApproverResolverType(resolver.type) &&
    'fallback' in resolver &&
    resolver.fallback?.type === 'POSITION' &&
    !resolver.fallback.positionId.trim()
  ) {
    return [
      `workflow.nodes.${nodeId}.approverResolver.fallback.positionId is required`,
    ];
  }

  if (resolver.type === 'DYNAMIC_FORM' && !resolver.formPath.trim()) {
    return [`workflow.nodes.${nodeId}.approverResolver.formPath is required`];
  }

  if (resolver.type === 'EXPRESSION' && !resolver.expression.trim()) {
    return [`workflow.nodes.${nodeId}.approverResolver.expression is required`];
  }

  return [];
}

/**
 * The optional settings of an `ORG_MANAGER_CHAIN` (`startFrom`, including the
 * `CHAIN_CONTINUATION` start that picks up where an earlier chain stopped,
 * `startPositionLevel` and `skipWhenStartReached`). The shape and range checks
 * (a continuation names its stage, the skip flag is a boolean, the two do not
 * go together, a notify chain sets neither) are the designer's own
 * (`readOrgManagerChainIssue`), so the two cannot disagree; what only the
 * definition can tell, that the stages a `NODE_ACTOR` start names exist and are
 * approval nodes, is checked here. Whether the form field fits and the earlier
 * stage always signs needs the form schema and the whole graph, and so does
 * everything about the stage a `CHAIN_CONTINUATION` names (it exists, is a
 * plain manager chain, sits on every path to this node, and this node asks for
 * a higher level), so `TemplateService` runs those once the definition has
 * passed this lint.
 */
function lintOrgManagerChain(
  resolver: Extract<ApproverResolver, { readonly type: 'ORG_MANAGER_CHAIN' }>,
  path: string,
  nodeId: string,
  nodes: readonly WorkflowNode[],
  subject: '簽核節點' | '知會節點',
): readonly string[] {
  const issue = readOrgManagerChainIssue(resolver, subject);

  if (issue !== null) {
    return [`${path}: ${issue}`];
  }

  const startFrom = resolver.startFrom;

  return startFrom?.type === 'NODE_ACTOR'
    ? lintNodeActorNodeIds(
        startFrom.nodeIds,
        nodeId,
        nodes,
        `${path}.startFrom.nodeIds`,
      )
    : [];
}

/**
 * The local half of the NODE_ACTOR / NODE_ACTOR_MANAGER source checks: the ids
 * exist and name user tasks. Whether the earlier signer is actually upstream,
 * unskippable and unique needs the whole graph, so `TemplateService` runs the
 * shared `readNodeActorSourceIssues` once the definition has passed this lint
 * (which keeps the two from ever reporting the same node twice).
 */
function lintNodeActorNodeIds(
  nodeIds: readonly string[],
  nodeId: string,
  nodes: readonly WorkflowNode[],
  path = `workflow.nodes.${nodeId}.approverResolver.nodeIds`,
): readonly string[] {
  if (!Array.isArray(nodeIds) || nodeIds.length === 0) {
    return [`${path} is required`];
  }

  if (nodeIds.includes(nodeId)) {
    return [`${path} must not include the node itself`];
  }

  const typeOf = (id: string): WorkflowNode['type'] | undefined =>
    nodes.find((node) => node.id === id)?.type;
  const missingId = nodeIds.find((id) => typeOf(id) === undefined);

  if (missingId !== undefined) {
    return [`${path} references a missing node: ${missingId}`];
  }

  const notUserTaskIds = nodeIds.filter((id) => typeOf(id) !== 'userTask');

  return notUserTaskIds.length
    ? [`${path} must reference userTask nodes: ${notUserTaskIds.join(', ')}`]
    : [];
}

function lintServiceTaskNodes(
  nodes: readonly WorkflowNode[],
): readonly string[] {
  return nodes
    .filter((node) => node.type === 'serviceTask')
    .flatMap((node) => lintServiceAction(node.data.action, node.id, nodes));
}

function lintServiceAction(
  action: ServiceAction,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  if (!action?.type) {
    return [`workflow.nodes.${nodeId}.action is required`];
  }

  if (action.type === 'WEBHOOK' && !action.url.trim()) {
    return [`workflow.nodes.${nodeId}.action.url is required`];
  }

  if (action.type === 'SET_FORM_FIELD' && !action.fieldPath.trim()) {
    return [`workflow.nodes.${nodeId}.action.fieldPath is required`];
  }

  if (action.type === 'NOTIFY') {
    return lintNotifyAction(action, nodeId, nodes);
  }

  return [];
}

function lintNotifyAction(
  action: Extract<ServiceAction, { readonly type: 'NOTIFY' }>,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  const webhookErrors = readNotifyWebhookStructureIssues(action.webhooks).map(
    (issue) => formatNotifyWebhookIssue(issue, nodeId),
  );
  // A node may notify only external systems: an empty DIRECT resolver is
  // accepted once at least one webhook target is configured (ADR 18 §3.2).
  const recipientErrors =
    isNotifyRecipientsEmpty(action.recipients) &&
    readNotifyWebhookTargets(action).length > 0
      ? []
      : lintNotifyRecipients(action.recipients, nodeId, nodes);

  return [...recipientErrors, ...webhookErrors];
}

function formatNotifyWebhookIssue(
  issue: NotifyWebhookStructureIssue,
  nodeId: string,
): string {
  const webhooksPath = `workflow.nodes.${nodeId}.action.webhooks`;
  const targetPath =
    issue.targetIndex === null
      ? webhooksPath
      : `${webhooksPath}[${issue.targetIndex}]`;
  const bindingPath =
    issue.bindingIndex === null
      ? `${targetPath}.bindings`
      : `${targetPath}.bindings[${issue.bindingIndex}]`;

  switch (issue.code) {
    case 'WEBHOOKS_NOT_ARRAY':
      return `${webhooksPath} must be an array`;
    case 'TARGET_LIMIT_EXCEEDED':
      return `${webhooksPath} exceeds the limit of ${NOTIFY_WEBHOOK_TARGET_LIMIT} targets`;
    case 'TARGET_INVALID':
      return `${targetPath} must be an object`;
    case 'TARGET_ID_REQUIRED':
      return `${targetPath}.id is required`;
    case 'TARGET_ID_DUPLICATE':
      return `${targetPath}.id must be unique within the node`;
    case 'ENDPOINT_KEY_REQUIRED':
      return `${targetPath}.endpoint.key is required`;
    case 'ENDPOINT_VERSION_INVALID':
      return `${targetPath}.endpoint.version must be an integer between 1 and ${NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX}`;
    case 'BINDINGS_NOT_ARRAY':
      return `${targetPath}.bindings must be an array`;
    case 'BINDING_INVALID':
      return `${bindingPath} must be an object`;
    case 'BINDING_PARAMETER_REQUIRED':
      return `${bindingPath}.parameter is required`;
    case 'BINDING_PARAMETER_DUPLICATE':
      return `${bindingPath}.parameter "${issue.parameter ?? ''}" is bound more than once`;
    case 'BINDING_SOURCE_INVALID':
      return `${bindingPath}.from.kind must be FIELD, CONSTANT, CONTEXT or EXPRESSION`;
    case 'BINDING_FIELD_KEY_REQUIRED':
      return `${bindingPath}.from.fieldKey is required`;
    case 'BINDING_CONTEXT_PATH_INVALID':
      return `${bindingPath}.from.path is not a supported context path`;
    case 'BINDING_CONSTANT_INVALID':
      return `${bindingPath}.from.value must be a string, finite number, boolean or null`;
    case 'BINDING_EXPRESSION_REQUIRED':
      return `${bindingPath}.from.expression is required`;
    case 'UNKNOWN_PROPERTY':
      return `${issue.bindingIndex === null ? targetPath : bindingPath}.${issue.property ?? ''} is not allowed`;
  }
}

function lintNotifyRecipients(
  recipients: ApproverResolver,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  if (!recipients?.type) {
    return [`workflow.nodes.${nodeId}.action.recipients is required`];
  }

  if (recipients.type === 'DIRECT' && recipients.memberIds.length === 0) {
    return [`workflow.nodes.${nodeId}.action.recipients.memberIds is required`];
  }

  if (recipients.type === 'POSITION' && !recipients.positionId.trim()) {
    return [
      `workflow.nodes.${nodeId}.action.recipients.positionId is required`,
    ];
  }

  if (recipients.type === 'ORG_UNIT_MEMBER' && !recipients.orgUnitId.trim()) {
    return [`workflow.nodes.${nodeId}.action.recipients.orgUnitId is required`];
  }

  if (
    recipients.type === 'ORG_UNIT_POSITION' &&
    (!recipients.orgUnitId.trim() || !recipients.positionId.trim())
  ) {
    return [
      `workflow.nodes.${nodeId}.action.recipients.orgUnitId and positionId are required`,
    ];
  }

  if (
    recipients.type === 'ORG_UNIT_MANAGER' &&
    (typeof recipients.orgUnitId !== 'string' || !recipients.orgUnitId.trim())
  ) {
    return [`workflow.nodes.${nodeId}.action.recipients.orgUnitId is required`];
  }

  // A type this build does not know has no resolver at all.
  if (!isNotifyRecipientResolverType(recipients.type)) {
    return [`workflow.nodes.${nodeId}.action.recipients.type is not supported`];
  }

  if (recipients.type === 'ORG_MANAGER_CHAIN') {
    // A notify chain may only start at the initiator, so there is no stage
    // list to look up and no node list is passed.
    const chainErrors = lintOrgManagerChain(
      recipients,
      `workflow.nodes.${nodeId}.action.recipients`,
      nodeId,
      [],
      '知會節點',
    );

    if (chainErrors.length) {
      return chainErrors;
    }
  }

  if (recipients.type === 'DYNAMIC_FORM' && !recipients.formPath.trim()) {
    return [`workflow.nodes.${nodeId}.action.recipients.formPath is required`];
  }

  // The sources a notify node shares with an approval node: the same shape
  // rules as there (`lintApproverResolver`); the form and graph rules run in
  // `TemplateService` once the definition has passed this lint.
  const sharedSourceErrors = lintNotifySharedSource(recipients, nodeId, nodes);

  if (sharedSourceErrors.length) {
    return sharedSourceErrors;
  }

  if (recipients.type === 'EXPRESSION' && !recipients.expression.trim()) {
    return [
      `workflow.nodes.${nodeId}.action.recipients.expression is required`,
    ];
  }

  return [];
}

/**
 * `true` unless `value` is text with something other than whitespace. Reads
 * parsed JSON, where a field typed as a string can hold any value, so a
 * number or an object is reported as missing instead of throwing.
 */
function isBlankText(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}

function lintNotifySharedSource(
  recipients: ApproverResolver,
  nodeId: string,
  nodes: readonly WorkflowNode[],
): readonly string[] {
  const path = `workflow.nodes.${nodeId}.action.recipients`;

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER') &&
    isBlankText(recipients.formPath)
  ) {
    return [`${path}.formPath is required`];
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    !(Number.isInteger(recipients.levelsUp) && recipients.levelsUp >= 1)
  ) {
    return [`${path}.levelsUp is invalid`];
  }

  if (
    recipients.type === 'NODE_ACTOR' ||
    recipients.type === 'NODE_ACTOR_MANAGER'
  ) {
    const nodeIdsErrors = lintNodeActorNodeIds(
      recipients.nodeIds,
      nodeId,
      nodes,
      `${path}.nodeIds`,
    );

    if (nodeIdsErrors.length) {
      return nodeIdsErrors;
    }
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    recipients.fallback?.type === 'DIRECT' &&
    isBlankText(recipients.fallback.memberId)
  ) {
    return [`${path}.fallback.memberId is required`];
  }

  if (
    (recipients.type === 'FORM_MEMBER_MANAGER' ||
      recipients.type === 'FORM_ORG_UNIT_MANAGER' ||
      recipients.type === 'NODE_ACTOR_MANAGER') &&
    recipients.fallback?.type === 'POSITION' &&
    isBlankText(recipients.fallback.positionId)
  ) {
    return [`${path}.fallback.positionId is required`];
  }

  return [];
}

function lintAsyncNotifyOutgoingEdges(
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
): readonly string[] {
  const asyncNotifyNodeIds = new Set(
    nodes
      .filter((node) => isAsyncNotifyServiceTask(node))
      .map((node) => node.id),
  );

  return edges
    .filter((edge) => asyncNotifyNodeIds.has(edge.source))
    .map((edge) => WORKFLOW_LINT_MESSAGES.notifyOutgoingEdge(edge.id));
}

function lintExclusiveGateways(
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
): readonly string[] {
  return nodes
    .filter(
      (node) =>
        node.type === 'exclusiveGateway' && node.data.direction === 'split',
    )
    .flatMap((node) => {
      const outgoingEdges = edges.filter((edge) => edge.source === node.id);

      return [
        ...(outgoingEdges.length >= 2
          ? []
          : [WORKFLOW_LINT_MESSAGES.exclusiveSplitOutgoingEdges(node.id)]),
        ...(outgoingEdges.some((edge) => edge.data.isDefault)
          ? []
          : [WORKFLOW_LINT_MESSAGES.exclusiveSplitDefaultEdge(node.id)]),
      ];
    });
}

function lintParallelGateways(
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
): readonly string[] {
  return nodes
    .filter(
      (node) =>
        node.type === 'parallelGateway' && node.data.direction === 'join',
    )
    .flatMap((node) => {
      const incomingEdges = edges.filter((edge) => edge.target === node.id);

      return incomingEdges.length >= 2
        ? []
        : [WORKFLOW_LINT_MESSAGES.parallelJoinIncomingEdges(node.id)];
    });
}

function lintReachability(
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
  startNodeId: string,
): readonly string[] {
  const reachableNodeIds = readReachableWorkflowNodeIds(edges, [startNodeId]);
  const unreachableErrors = nodes
    .filter((node) => !reachableNodeIds.has(node.id))
    .map((node) => WORKFLOW_LINT_MESSAGES.unreachableNode(node.id));
  const noEndPathErrors = nodes
    .filter(
      (node) =>
        node.type !== 'endEvent' &&
        !isAsyncNotifyServiceTask(node) &&
        !hasPathToEnd(node.id, nodes, edges, new Set<string>()),
    )
    .map((node) => WORKFLOW_LINT_MESSAGES.noPathToEnd(node.id));

  return [...unreachableErrors, ...noEndPathErrors];
}

function isAsyncNotifyServiceTask(node: WorkflowNode): boolean {
  return node.type === 'serviceTask' && node.data.action.type === 'NOTIFY';
}

function hasPathToEnd(
  nodeId: string,
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
  visited: ReadonlySet<string>,
): boolean {
  const node = nodes.find((candidate) => candidate.id === nodeId);

  if (!node || visited.has(nodeId)) {
    return false;
  }

  if (node.type === 'endEvent') {
    return true;
  }

  const nextVisited = new Set([...visited, nodeId]);

  return edges
    .filter((edge) => edge.source === nodeId)
    .some((edge) => hasPathToEnd(edge.target, nodes, edges, nextVisited));
}

function lintCycles(
  edges: readonly WorkflowEdge[],
  startNodeId: string,
): readonly string[] {
  const cyclicNodeIds = readCyclicNodeIds(edges, startNodeId, [], new Set());

  return [...cyclicNodeIds].map((nodeId) =>
    WORKFLOW_LINT_MESSAGES.cycle(nodeId),
  );
}

function readCyclicNodeIds(
  edges: readonly WorkflowEdge[],
  nodeId: string,
  path: readonly string[],
  visitedNodeIds: ReadonlySet<string>,
): ReadonlySet<string> {
  if (path.includes(nodeId)) {
    return new Set([nodeId]);
  }

  if (visitedNodeIds.has(nodeId)) {
    return new Set();
  }

  const nextVisitedNodeIds = new Set([...visitedNodeIds, nodeId]);
  const nextPath = [...path, nodeId];

  return edges
    .filter((edge) => edge.source === nodeId)
    .map((edge) =>
      readCyclicNodeIds(edges, edge.target, nextPath, nextVisitedNodeIds),
    )
    .reduce<ReadonlySet<string>>(
      (currentNodeIds, nextNodeIds) =>
        new Set([...currentNodeIds, ...nextNodeIds]),
      new Set(),
    );
}

function readDuplicateErrors(
  values: readonly string[],
  message: string,
): readonly string[] {
  return values
    .filter((value, index) => values.indexOf(value) !== index)
    .filter((value, index, duplicates) => duplicates.indexOf(value) === index)
    .map((value) => `${message}: ${value}`);
}
