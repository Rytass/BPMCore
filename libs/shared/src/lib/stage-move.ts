import type { FormDefinitionSchema, FormFieldDefinition } from './form';
import type {
  UserTaskNode,
  WorkflowDefinition,
  WorkflowNode,
} from './workflow';
import {
  readReachableWorkflowNodeIds,
  readWorkflowParallelBranchSets,
} from './workflow-reachability';

// Values of these types come with something else to keep in step: an
// attachment binding, a pick checked against an organization, table rows.
const UNSUPPORTED_FIELD_TYPES: readonly FormFieldDefinition['type'][] = [
  'file_upload',
  'member',
  'org_unit',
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
    readWorkflowParallelBranchSets(definition)
      .flat()
      .some((branch) => branch.has(source.id) !== branch.has(target.id))
  ) {
    return `${pair}：兩關不在平行簽核的同一條路線上。`;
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
    ? `簽核節點 ${labelOf(source)} 移轉時不能更新欄位「${field.label || fieldKey}」：不支援表格、附件、人員、單位與動態選項欄位。`
    : null;
}

/**
 * The publish issues of a node's `stageMove` setting; `[]` when it is absent
 * or sound. A target must be a peer: an existing user task that is neither
 * before nor after this one and sits in the same parallel branches, and it
 * must keep out at least the kinds of people this stage keeps out. The form
 * fields must exist and hold a plain value. Expects a graph the structural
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
  ].filter((issue): issue is string => issue !== null);
}
