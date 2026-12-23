import type {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type {
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import type { WorkspaceTabKey } from './workspace-issues';
import { normalizeDesignerWorkflowDefinition } from '../flow/workflow-normalize';

/** One side of a comparison: what a version (or the draft) holds. */
export interface TemplateContentSnapshot {
  readonly formSchema: FormDefinitionSchema | null;
  readonly initiatorPolicyCel: string | null;
  readonly launchMode: string;
  readonly workflowDefinition: WorkflowDefinition;
}

export interface TemplateChangeItem {
  readonly id: string;
  readonly tab: WorkspaceTabKey;
  readonly text: string;
}

/**
 * What changed from `before` (the published version, or any version picked
 * in 版本紀錄) to `after` (the draft), in plain words grouped by tab. `null`
 * before means nothing was published yet: every item is new.
 */
export function readTemplateChangeSummary(
  before: TemplateContentSnapshot | null,
  after: TemplateContentSnapshot,
): readonly TemplateChangeItem[] {
  // Defaults the designer fills in on load are not edits.
  const flowBefore =
    before === null
      ? null
      : normalizeDesignerWorkflowDefinition(before.workflowDefinition);
  const flowAfter = normalizeDesignerWorkflowDefinition(
    after.workflowDefinition,
  );

  return [
    ...readBasicsChanges(before, after),
    ...readFormChanges(before?.formSchema ?? null, after.formSchema),
    ...readFlowChanges(flowBefore, flowAfter),
    ...readAccessChanges(flowBefore, flowAfter),
  ];
}

function readBasicsChanges(
  before: TemplateContentSnapshot | null,
  after: TemplateContentSnapshot,
): readonly TemplateChangeItem[] {
  if (before === null) {
    return [];
  }

  return [
    ...(before.initiatorPolicyCel === after.initiatorPolicyCel
      ? []
      : [
          {
            id: 'basics:initiator',
            tab: 'basics' as const,
            text: '修改誰可以發起',
          },
        ]),
    ...(before.launchMode === after.launchMode
      ? []
      : [
          { id: 'basics:launch', tab: 'basics' as const, text: '修改發起方式' },
        ]),
  ];
}

function readFieldLabel(field: FormFieldDefinition): string {
  return field.label || field.fieldKey;
}

function readFormChanges(
  before: FormDefinitionSchema | null,
  after: FormDefinitionSchema | null,
): readonly TemplateChangeItem[] {
  const beforeFields = before?.fields ?? [];
  const afterFields = after?.fields ?? [];
  const beforeByKey = new Map(
    beforeFields.map((field) => [field.fieldKey, field] as const),
  );
  const afterKeys = new Set(afterFields.map((field) => field.fieldKey));

  return [
    ...afterFields.flatMap((field): readonly TemplateChangeItem[] => {
      const previous = beforeByKey.get(field.fieldKey);

      if (previous === undefined) {
        return [
          {
            id: `form:add:${field.fieldKey}`,
            tab: 'form',
            text: `新增欄位「${readFieldLabel(field)}」`,
          },
        ];
      }

      return JSON.stringify(previous) === JSON.stringify(field)
        ? []
        : [
            {
              id: `form:change:${field.fieldKey}`,
              tab: 'form',
              text: `修改欄位「${readFieldLabel(field)}」`,
            },
          ];
    }),
    ...beforeFields
      .filter((field) => !afterKeys.has(field.fieldKey))
      .map((field): TemplateChangeItem => ({
        id: `form:remove:${field.fieldKey}`,
        tab: 'form',
        text: `刪除欄位「${readFieldLabel(field)}」`,
      })),
  ];
}

/** A node's settings without where it sits or who may fill what. */
function readNodeSettings(node: WorkflowNode): string {
  const data = node.data as unknown as Readonly<Record<string, unknown>>;
  const settings = Object.fromEntries(
    Object.entries(data).filter(
      ([key]) => key !== 'fieldAccess' && key !== 'fieldPermissions',
    ),
  );

  return JSON.stringify({ settings, type: node.type });
}

function readNodeLabel(node: WorkflowNode): string {
  return node.data.label || node.id;
}

function readEdgeSettings(edge: WorkflowEdge): string {
  return JSON.stringify({
    data: edge.data,
    source: edge.source,
    target: edge.target,
  });
}

function readFlowChanges(
  before: WorkflowDefinition | null,
  after: WorkflowDefinition,
): readonly TemplateChangeItem[] {
  const beforeNodes = new Map(
    (before?.nodes ?? []).map((node) => [node.id, node] as const),
  );
  const afterNodeIds = new Set(after.nodes.map((node) => node.id));
  const nodeItems = [
    ...after.nodes.flatMap((node): readonly TemplateChangeItem[] => {
      const previous = beforeNodes.get(node.id);

      if (previous === undefined) {
        return node.type === 'startEvent' ||
          (node.type === 'endEvent' && before === null)
          ? []
          : [
              {
                id: `flow:add:${node.id}`,
                tab: 'flow',
                text: `新增「${readNodeLabel(node)}」`,
              },
            ];
      }

      return readNodeSettings(previous) === readNodeSettings(node)
        ? []
        : [
            {
              id: `flow:change:${node.id}`,
              tab: 'flow',
              text: `修改「${readNodeLabel(node)}」`,
            },
          ];
    }),
    ...(before?.nodes ?? [])
      .filter((node) => !afterNodeIds.has(node.id))
      .map((node): TemplateChangeItem => ({
        id: `flow:remove:${node.id}`,
        tab: 'flow',
        text: `刪除「${readNodeLabel(node)}」`,
      })),
  ];
  const beforeEdges = new Set((before?.edges ?? []).map(readEdgeSettings));
  const afterEdges = new Set(after.edges.map(readEdgeSettings));
  const edgeChanged =
    beforeEdges.size !== afterEdges.size ||
    [...afterEdges].some((edge) => !beforeEdges.has(edge));

  return edgeChanged && before !== null
    ? [
        ...nodeItems,
        { id: 'flow:edges', tab: 'flow', text: '修改關卡之間的連線或條件' },
      ]
    : nodeItems;
}

function readNodeFieldAccessJson(node: WorkflowNode | undefined): string {
  const data = (node?.data ?? {}) as unknown as Readonly<
    Record<string, unknown>
  >;

  return JSON.stringify(data.fieldAccess ?? []);
}

function readAccessChanges(
  before: WorkflowDefinition | null,
  after: WorkflowDefinition,
): readonly TemplateChangeItem[] {
  const beforeNodes = new Map(
    (before?.nodes ?? []).map((node) => [node.id, node] as const),
  );

  return after.nodes
    .filter((node) => node.type === 'userTask')
    .filter(
      (node) =>
        readNodeFieldAccessJson(beforeNodes.get(node.id)) !==
        readNodeFieldAccessJson(node),
    )
    .map((node): TemplateChangeItem => ({
      id: `access:${node.id}`,
      tab: 'access',
      text: `修改「${readNodeLabel(node)}」的欄位權限`,
    }));
}

export interface TemplateContentOutline {
  /** One line per form field: its label (or key). */
  readonly fields: readonly string[];
  /** One line per flow stage, start and end events left out. */
  readonly stages: readonly string[];
}

/** A read-only outline of what a version holds, for viewing it. */
export function readTemplateContentOutline(
  content: TemplateContentSnapshot,
): TemplateContentOutline {
  return {
    fields: (content.formSchema?.fields ?? []).map(readFieldLabel),
    stages: content.workflowDefinition.nodes
      .filter((node) => node.type !== 'startEvent' && node.type !== 'endEvent')
      .map(readNodeLabel),
  };
}

/**
 * How much of the draft goes away when a version replaces it, counted per
 * tab from the version-to-draft changes: 「表單 +1 欄位、流程 +2 節點」.
 * `null` when the draft already matches the version.
 */
export function readDraftLossSummary(
  changes: readonly TemplateChangeItem[],
): string | null {
  const count = (prefix: string): number =>
    changes.filter((change) => change.id.startsWith(prefix)).length;
  const part = (
    label: string,
    unit: string,
    added: number,
    changed: number,
    removed: number,
  ): readonly string[] => {
    const pieces = [
      ...(added > 0 ? [`+${added} ${unit}`] : []),
      ...(removed > 0 ? [`-${removed} ${unit}`] : []),
      ...(changed > 0 ? [`修改 ${changed} 個${unit}`] : []),
    ];

    return pieces.length === 0 ? [] : [`${label} ${pieces.join(' ')}`];
  };
  const parts = [
    ...(changes.some((change) => change.tab === 'basics')
      ? ['基本設定有修改']
      : []),
    ...part(
      '表單',
      '欄位',
      count('form:add:'),
      count('form:change:'),
      count('form:remove:'),
    ),
    ...part(
      '流程',
      '節點',
      count('flow:add:'),
      count('flow:change:') + (count('flow:edges') > 0 ? 1 : 0),
      count('flow:remove:'),
    ),
    ...(count('access:') > 0 ? [`欄位權限 ${count('access:')} 個關卡`] : []),
  ];

  return parts.length === 0 ? null : parts.join('、');
}
