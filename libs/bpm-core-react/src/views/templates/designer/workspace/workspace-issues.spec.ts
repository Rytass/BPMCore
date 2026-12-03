import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  EMPTY_FORM_ISSUE,
  NO_APPROVAL_STEP_ISSUE,
  countWorkspaceErrorsByTab,
  countWorkspaceIssuesByNode,
  countWorkspaceIssuesByTab,
  readWorkspaceIssues,
  type WorkspaceIssueInput,
} from './workspace-issues';

const EMPTY_FLOW = {
  edges: [],
  nodes: [
    {
      data: { label: '開始' },
      id: 'start',
      position: { x: 0, y: 0 },
      type: 'startEvent',
    },
  ],
} as unknown as WorkflowDefinition;

const APPROVAL_FLOW = {
  edges: [],
  nodes: [
    {
      data: { label: '主管' },
      id: 'u1',
      position: { x: 0, y: 0 },
      type: 'userTask',
    },
  ],
} as unknown as WorkflowDefinition;

const ONE_FIELD_FORM = {
  fields: [{ fieldKey: 'reason', label: '事由', type: 'text' }],
} as unknown as FormDefinitionSchema;

function input(overrides: Partial<WorkspaceIssueInput>): WorkspaceIssueInput {
  return {
    fieldAccessIssues: [],
    formEditIssue: null,
    formSchema: ONE_FIELD_FORM,
    graphIssues: [],
    initiatorPolicyIssue: null,
    templateName: '請款',
    webhookIssues: [],
    workflowDefinition: APPROVAL_FLOW,
    workflowIssue: null,
    ...overrides,
  };
}

describe('readWorkspaceIssues', () => {
  it('reports nothing for a complete template', () => {
    expect(readWorkspaceIssues(input({}))).toEqual([]);
  });

  it('gates publish on a form field and an approval step', () => {
    const issues = readWorkspaceIssues(
      input({ formSchema: null, workflowDefinition: EMPTY_FLOW }),
    );

    expect(issues.map((issue) => [issue.tab, issue.message])).toEqual([
      ['form', EMPTY_FORM_ISSUE],
      ['flow', NO_APPROVAL_STEP_ISSUE],
    ]);
  });

  it('places every rule on the tab that fixes it and counts per tab', () => {
    const issues = readWorkspaceIssues(
      input({
        fieldAccessIssues: [{ fieldKeys: ['reason'], message: 'A' }],
        graphIssues: ['B', 'C'],
        initiatorPolicyIssue: 'D',
        templateName: ' ',
      }),
    );

    expect(issues.find((issue) => issue.tab === 'access')?.target).toEqual({
      fieldKey: 'reason',
      kind: 'field',
    });
    expect(countWorkspaceIssuesByTab(issues)).toEqual({
      access: 1,
      basics: 2,
      flow: 2,
      form: 0,
      publish: 0,
    });
  });

  it('tells what is not filled in yet from what is wrong', () => {
    const issues = readWorkspaceIssues(
      input({
        formSchema: { fields: [] } as unknown as FormDefinitionSchema,
        graphIssues: ['B'],
        templateName: '',
        workflowDefinition: EMPTY_FLOW,
      }),
    );

    expect(
      issues.filter((issue) => issue.incomplete).map((issue) => issue.id),
    ).toEqual(['template-name', 'form-empty', 'flow-no-approval']);
    expect(countWorkspaceErrorsByTab(issues)).toEqual({
      access: 0,
      basics: 0,
      flow: 1,
      form: 0,
      publish: 0,
    });
  });
});

describe('issue to node mapping', () => {
  it('attaches the node a graph issue quotes by label', () => {
    const issues = readWorkspaceIssues(
      input({ graphIssues: ['簽核節點「主管」：前面沒有可選的關卡。'] }),
    );

    expect(issues.find((issue) => issue.id === 'graph-0')?.nodeId).toBe('u1');
    expect(countWorkspaceIssuesByNode(issues).get('u1')).toBe(1);
  });

  it('leaves nodeId off when the label is ambiguous or absent', () => {
    const twin = {
      edges: [],
      nodes: [
        { data: { label: '主管' }, id: 'u1', position: { x: 0, y: 0 }, type: 'userTask' },
        { data: { label: '主管' }, id: 'u2', position: { x: 0, y: 0 }, type: 'userTask' },
      ],
    } as unknown as WorkflowDefinition;
    const issues = readWorkspaceIssues(
      input({
        graphIssues: ['簽核節點「主管」：有問題。', '整體有問題。'],
        workflowDefinition: twin,
      }),
    );

    expect(issues.every((issue) => issue.nodeId === undefined)).toBe(true);
  });
});
