import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';

/** The five tabs of the template workspace, in display order. */
export const WORKSPACE_TABS = [
  { key: 'basics', label: '基本設定' },
  { key: 'form', label: '申請表單' },
  { key: 'flow', label: '簽核流程' },
  { key: 'access', label: '欄位權限' },
  { key: 'publish', label: '檢查與發布' },
] as const;

export type WorkspaceTabKey = (typeof WORKSPACE_TABS)[number]['key'];

/** The `?tab=` query parameter that keeps the open tab in the URL. */
export const WORKSPACE_TAB_QUERY_PARAM = 'tab';

export const DEFAULT_WORKSPACE_TAB: WorkspaceTabKey = 'flow';

export function isWorkspaceTabKey(value: unknown): value is WorkspaceTabKey {
  return WORKSPACE_TABS.some((tab) => tab.key === value);
}

export function readWorkspaceTabLabel(key: WorkspaceTabKey): string {
  return WORKSPACE_TABS.find((tab) => tab.key === key)?.label ?? key;
}

/** What an issue points at, so 前往 can select it. */
export type WorkspaceIssueTarget =
  | { readonly kind: 'field'; readonly fieldKey: string }
  | { readonly kind: 'node'; readonly nodeId: string };

export interface WorkspaceIssue {
  readonly id: string;
  /** `true`: the draft cannot even be saved until it is fixed. */
  readonly blocksSave: boolean;
  /**
   * `true`: something not filled in yet (no name, no field, no approval step),
   * the normal state of a new template. Shown neutrally until a publish is
   * attempted; everything else is an error.
   */
  readonly incomplete: boolean;
  readonly message: string;
  /** The flow node the issue is about, when it names one (flow tab only). */
  readonly nodeId?: string;
  readonly tab: WorkspaceTabKey;
  readonly target: WorkspaceIssueTarget | null;
}

/**
 * The flow node a flow issue names: the lint messages quote the node's label
 * as 「label」. Only an unambiguous label is matched, so two nodes sharing a
 * name never light up the wrong one.
 */
export function readIssueNodeId(
  message: string,
  nodes: WorkflowDefinition['nodes'],
): string | undefined {
  const matches = nodes.filter(
    (node) => node.data.label !== '' && message.includes(`「${node.data.label}」`),
  );

  return matches.length === 1 ? matches[0].id : undefined;
}

/** Per node, how many flow issues name it. */
export function countWorkspaceIssuesByNode(
  issues: readonly WorkspaceIssue[],
): ReadonlyMap<string, number> {
  return issues.reduce(
    (counts, issue) =>
      issue.nodeId === undefined
        ? counts
        : new Map([...counts, [issue.nodeId, (counts.get(issue.nodeId) ?? 0) + 1]]),
    new Map<string, number>(),
  );
}

export interface WorkspaceIssueInput {
  readonly fieldAccessIssues: readonly {
    readonly fieldKeys: readonly string[];
    readonly message: string;
  }[];
  /** The form edit was refused (an expression still reads a removed field). */
  readonly formEditIssue: string | null;
  readonly formSchema: FormDefinitionSchema | null;
  /** 依前面關卡的簽核者／不可與前面關卡同一人／主管鏈接續 graph rules. */
  readonly graphIssues: readonly string[];
  readonly initiatorPolicyIssue: string | null;
  readonly templateName: string;
  readonly webhookIssues: readonly string[];
  readonly workflowDefinition: WorkflowDefinition;
  readonly workflowIssue: string | null;
}

export const EMPTY_FORM_ISSUE = '申請表單至少要有一個欄位。';
export const NO_APPROVAL_STEP_ISSUE = '簽核流程至少要有一個簽核關卡。';
export const EMPTY_TEMPLATE_NAME_ISSUE = '模板名稱不能空白。';

/**
 * Every problem between the draft and a publish, each placed on the tab that
 * fixes it. The publish tab lists them; each tab shows its count.
 */
export function readWorkspaceIssues(
  input: WorkspaceIssueInput,
): readonly WorkspaceIssue[] {
  const single = (
    id: string,
    tab: WorkspaceTabKey,
    message: string | null,
    { blocksSave = false, incomplete = false } = {},
  ): readonly WorkspaceIssue[] =>
    message === null
      ? []
      : [{ blocksSave, id, incomplete, message, tab, target: null }];
  const hasApprovalStep = input.workflowDefinition.nodes.some(
    (node) => node.type === 'userTask',
  );

  return [
    ...single(
      'template-name',
      'basics',
      input.templateName.trim() ? null : EMPTY_TEMPLATE_NAME_ISSUE,
      { incomplete: true },
    ),
    // Every initiator issue is a choice not made yet: grey until publish.
    ...single('initiator-policy', 'basics', input.initiatorPolicyIssue, {
      blocksSave: true,
      incomplete: true,
    }),
    ...single(
      'form-empty',
      'form',
      (input.formSchema?.fields.length ?? 0) > 0 ? null : EMPTY_FORM_ISSUE,
      { incomplete: true },
    ),
    ...single('form-edit', 'form', input.formEditIssue),
    ...single('workflow', 'flow', input.workflowIssue, { blocksSave: true }).map(
      (issue): WorkspaceIssue => withNodeId(issue, input),
    ),
    ...single(
      'flow-no-approval',
      'flow',
      hasApprovalStep ? null : NO_APPROVAL_STEP_ISSUE,
      { incomplete: true },
    ),
    ...input.webhookIssues.map((message, index): WorkspaceIssue =>
      withNodeId(
        {
          blocksSave: false,
          id: `webhook-${index}`,
          incomplete: false,
          message,
          tab: 'flow',
          target: null,
        },
        input,
      ),
    ),
    ...input.graphIssues.map((message, index): WorkspaceIssue =>
      withNodeId(
        {
          blocksSave: false,
          id: `graph-${index}`,
          incomplete: false,
          message,
          tab: 'flow',
          target: null,
        },
        input,
      ),
    ),
    ...input.fieldAccessIssues.map((issue, index): WorkspaceIssue => ({
      blocksSave: false,
      id: `field-access-${index}`,
      incomplete: false,
      message: issue.message,
      tab: 'access',
      target:
        issue.fieldKeys[0] === undefined
          ? null
          : { fieldKey: issue.fieldKeys[0], kind: 'field' },
    })),
  ];
}

function withNodeId(
  issue: WorkspaceIssue,
  input: WorkspaceIssueInput,
): WorkspaceIssue {
  const nodeId = readIssueNodeId(issue.message, input.workflowDefinition.nodes);

  return nodeId === undefined ? issue : { ...issue, nodeId };
}

/** Issue count per tab, for the tab badges. */
export function countWorkspaceIssuesByTab(
  issues: readonly WorkspaceIssue[],
): Readonly<Record<WorkspaceTabKey, number>> {
  return countByTab(issues);
}

/** Per tab, the issues that are errors rather than things not filled in yet. */
export function countWorkspaceErrorsByTab(
  issues: readonly WorkspaceIssue[],
): Readonly<Record<WorkspaceTabKey, number>> {
  return countByTab(issues.filter((issue) => !issue.incomplete));
}

function countByTab(
  issues: readonly WorkspaceIssue[],
): Readonly<Record<WorkspaceTabKey, number>> {
  return WORKSPACE_TABS.reduce(
    (counts, tab) => ({
      ...counts,
      [tab.key]: issues.filter((issue) => issue.tab === tab.key).length,
    }),
    { access: 0, basics: 0, flow: 0, form: 0, publish: 0 },
  );
}
