import type { FormDefinitionSchema, FormFieldDefinition } from './form';
import type {
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from './workflow';
import { readReachableWorkflowNodeIds } from './workflow-reachability';

// Values of these types come with something else to keep in step: an
// attachment binding, a pick checked against an organization, table rows. A
// static text field holds no value at all.
const UNSUPPORTED_FIELD_TYPES: readonly FormFieldDefinition['type'][] = [
  'file_upload',
  'member',
  'org_unit',
  'static_text',
  'table',
];

function readTextList(value: unknown): readonly string[] | null {
  return Array.isArray(value) &&
    value.every((item) => typeof item === 'string' && item.trim() !== '') &&
    new Set(value).size === value.length
    ? (value as readonly string[])
    : null;
}

function isUserTask(node: WorkflowNode | undefined): node is UserTaskNode {
  return node?.type === 'userTask';
}

function labelOf(node: WorkflowNode): string {
  return `「${node.data.label || node.id}」`;
}

/**
 * What each outgoing edge of a fork reaches, one list per fork. The engine
 * forks at every node but an exclusive gateway, not only at a parallel one, so
 * a stage with two edges out of it counts, whatever their conditions.
 */
function readForkBranchSets(
  definition: WorkflowDefinition,
): readonly (readonly ReadonlySet<string>[])[] {
  return definition.nodes
    .filter(({ type }) => type !== 'exclusiveGateway')
    .map(({ id }) =>
      definition.edges
        .filter((edge) => edge.source === id)
        .map((edge) =>
          readReachableWorkflowNodeIds(definition.edges, [edge.target]),
        ),
    )
    .filter((branches) => branches.length > 1);
}

/**
 * Joins that also wait for a sibling branch and that only one of the two
 * stages leads to: moving there would leave the sibling waiting for ever, or
 * let a join that has already gone through go through again.
 */
function hasDifferentJoins(
  definition: WorkflowDefinition,
  sourceNodeId: string,
  targetNodeId: string,
): boolean {
  const fromSource = readReachableWorkflowNodeIds(definition.edges, [
    sourceNodeId,
  ]);
  const fromTarget = readReachableWorkflowNodeIds(definition.edges, [
    targetNodeId,
  ]);
  const siblings = readForkBranchSets(definition).flatMap((branches) =>
    branches.some((branch) => branch.has(sourceNodeId))
      ? branches.filter((branch) => !branch.has(sourceNodeId))
      : [],
  );

  return definition.nodes.some(
    ({ id }) =>
      fromSource.has(id) !== fromTarget.has(id) &&
      definition.edges.filter((edge) => edge.target === id).length > 1 &&
      siblings.some((branch) => branch.has(id)),
  );
}

/** The earlier stages whose signers `node` cannot do without. */
function readRequiredSignerNodeIds(node: WorkflowNode): readonly string[] {
  if (node.type === 'serviceTask') {
    const recipients =
      node.data.action?.type === 'NOTIFY' ? node.data.action.recipients : null;

    return recipients?.type === 'NODE_ACTOR' ||
      recipients?.type === 'NODE_ACTOR_MANAGER'
      ? recipients.nodeIds
      : [];
  }

  const resolver = node.type === 'userTask' ? node.data.approverResolver : null;

  if (
    resolver?.type === 'NODE_ACTOR' ||
    resolver?.type === 'NODE_ACTOR_MANAGER'
  ) {
    return resolver.nodeIds;
  }

  const start =
    resolver?.type === 'ORG_MANAGER_CHAIN' ? resolver.startFrom : undefined;

  return start?.type === 'NODE_ACTOR'
    ? start.nodeIds
    : start?.type === 'CHAIN_CONTINUATION'
      ? [start.nodeId]
      : [];
}

/** Every stage a case can end up on from `sourceNodeId` by moves alone. */
function readMovedToNodeIds(
  definition: WorkflowDefinition,
  sourceNodeId: string,
  seen: readonly string[] = [sourceNodeId],
): readonly string[] {
  const source = definition.nodes.find(({ id }) => id === sourceNodeId);
  const targetNodeIds = isUserTask(source)
    ? (readTextList(source.data.stageMove?.targetNodeIds) ?? [])
    : [];

  return targetNodeIds.reduce<readonly string[]>(
    (reached, targetNodeId) =>
      reached.includes(targetNodeId)
        ? reached
        : readMovedToNodeIds(definition, targetNodeId, [
            ...reached,
            targetNodeId,
          ]),
    seen,
  );
}

/**
 * The graph with the moves drawn in: whatever leads to a stage that may be
 * moved also leads to every stage it can end up on. A walk over it takes every
 * route a case can take, several moves included, and passes a stage only when
 * the case signs it there. For publish checks, not for running or showing.
 */
export function withStageMoveEdges(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const moveEdges = definition.nodes.flatMap((node): readonly WorkflowEdge[] =>
    readMovedToNodeIds(definition, node.id)
      .slice(1)
      .flatMap((targetNodeId) =>
        definition.edges
          .filter((edge) => edge.target === node.id)
          .map((edge) => ({
            data: {},
            id: `${edge.id}:${targetNodeId}`,
            source: edge.source,
            target: targetNodeId,
            type: edge.type,
          })),
      ),
  );

  return moveEdges.length > 0
    ? { ...definition, edges: [...definition.edges, ...moveEdges] }
    : definition;
}

/**
 * The stages, from a move's target on, that take their approvers from an
 * earlier stage the moved case never signed. The approval leading to such a
 * stage could never commit. Only what moves break is reported: a path that
 * misses the earlier stage without any move is the source's own issue.
 */
function readMissingSignerIssues(
  definition: WorkflowDefinition,
  source: UserTaskNode,
): readonly string[] {
  const startNodeIds = definition.nodes
    .filter(({ type }) => type === 'startEvent')
    .map(({ id }) => id);
  const { edges } = withStageMoveEdges(definition);
  const targets = readMovedToNodeIds(definition, source.id)
    .slice(1)
    .flatMap((targetNodeId) =>
      definition.nodes.filter(({ id }) => id === targetNodeId),
    );

  return definition.nodes.flatMap((node): readonly string[] => {
    const required = new Set(readRequiredSignerNodeIds(node));

    if (
      required.size === 0 ||
      readReachableWorkflowNodeIds(
        definition.edges,
        startNodeIds,
        required,
      ).has(node.id)
    ) {
      return [];
    }

    const unsigned = readReachableWorkflowNodeIds(
      edges,
      startNodeIds,
      required,
    );

    return edges.some(
      (edge) => edge.target === source.id && unsigned.has(edge.source),
    )
      ? targets
          .filter((target) =>
            readReachableWorkflowNodeIds(edges, [target.id], required).has(
              node.id,
            ),
          )
          .map(
            (target) =>
              `簽核節點 ${labelOf(source)} 不能移轉到 ${labelOf(target)}：${labelOf(node)} 的人員來自前面關卡的簽核者，但移過去的案件沒有簽過那一關。`,
          )
      : [];
  });
}

function readTargetIssue(
  definition: WorkflowDefinition,
  source: UserTaskNode,
  targetNodeId: string,
): string | null {
  const target = definition.nodes.find((node) => node.id === targetNodeId);

  if (targetNodeId === source.id) {
    return `簽核節點 ${labelOf(source)} 不能把自己設為可移轉的關卡。`;
  }

  if (!isUserTask(target)) {
    return `簽核節點 ${labelOf(source)} 可移轉的關卡「${targetNodeId}」不存在，或不是簽核關卡。`;
  }

  const pair = `簽核節點 ${labelOf(source)} 不能移轉到 ${labelOf(target)}`;

  if (
    readReachableWorkflowNodeIds(definition.edges, [source.id]).has(
      target.id,
    ) ||
    readReachableWorkflowNodeIds(definition.edges, [target.id]).has(source.id)
  ) {
    return `${pair}：兩關是前後關，只能移轉到同級的關卡。`;
  }

  // Leaving a branch, or entering one, would strand or double what the join
  // after the split waits for.
  if (
    readForkBranchSets(definition)
      .flat()
      .some((branch) => branch.has(source.id) !== branch.has(target.id))
  ) {
    return `${pair}：兩關不在平行簽核的同一條路線上。`;
  }

  if (hasDifferentJoins(definition, source.id, target.id)) {
    return `${pair}：兩關之後和其他平行路線會合的地方不同。`;
  }

  // Raw JSON may carry `null` for a setting that is off.
  const loosened =
    (source.data.excludeInitiator && !target.data.excludeInitiator) ||
    (source.data.excludeNodeActors && !target.data.excludeNodeActors) ||
    (source.data.excludeFormMembers?.formPaths ?? []).some(
      (formPath) =>
        !target.data.excludeFormMembers?.formPaths.includes(formPath),
    );

  return loosened
    ? `${pair}：原關卡排除的簽核人（申請人、前面關卡的簽核者或表單中的人員），目的關卡也要排除。`
    : null;
}

function readFieldIssue(
  source: UserTaskNode,
  fields: readonly FormFieldDefinition[],
  fieldKey: string,
): string | null {
  const field = fields.find((candidate) => candidate.fieldKey === fieldKey);

  if (!field) {
    return `簽核節點 ${labelOf(source)} 移轉時要更新的欄位「${fieldKey}」不存在。`;
  }

  return UNSUPPORTED_FIELD_TYPES.includes(field.type) ||
    ('dataSource' in field && field.dataSource !== undefined)
    ? `簽核節點 ${labelOf(source)} 移轉時不能更新欄位「${field.label || fieldKey}」：不支援表格、附件、人員、單位、文字標籤與動態選項欄位。`
    : null;
}

/**
 * The publish issues of a node's `stageMove` setting; `[]` when it is absent
 * or sound. A target must be a peer: an existing user task that is neither
 * before nor after this one, sits in the same parallel branches and meets
 * them again at the same joins, and it must keep out at least the kinds of
 * people this stage keeps out. No stage from the target on may take its
 * approvers from a stage the moved case never signed. The form fields must
 * exist and hold a plain value. Expects a graph the structural
 * lint accepted.
 */
export function readStageMoveIssues(
  definition: WorkflowDefinition,
  node: UserTaskNode,
  schema: FormDefinitionSchema,
): readonly string[] {
  const config = node.data.stageMove;

  if (config === undefined) {
    return [];
  }

  // Raw JSON that has not been linted yet can carry anything here.
  const targetNodeIds = readTextList(config?.targetNodeIds);
  const formFieldKeys = readTextList(config?.formFieldKeys ?? []);

  if (!targetNodeIds?.length || !formFieldKeys) {
    return [
      `簽核節點 ${labelOf(node)} 的移轉設定需要至少一個目的關卡；關卡與欄位都不可重複或留白。`,
    ];
  }

  return [
    ...targetNodeIds.map((targetNodeId) =>
      readTargetIssue(definition, node, targetNodeId),
    ),
    ...formFieldKeys.map((fieldKey) =>
      readFieldIssue(node, schema.fields, fieldKey),
    ),
    ...readMissingSignerIssues(definition, node),
  ].filter((issue): issue is string => issue !== null);
}
