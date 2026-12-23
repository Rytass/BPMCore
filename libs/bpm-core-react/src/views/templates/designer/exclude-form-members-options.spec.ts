import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type {
  ApproverResolver,
  ExcludeFormMembersConfig,
  UserTaskNode,
  WorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow';
import { readChainContinuationSourceChoice } from './node-actor-resolver-options';
import { readDesignerWorkflowIssue } from './designer-workflow-issue';
import {
  CHAIN_SKIP_HINT,
  CONTINUATION_MANAGER_REFUSED_HINT,
  EXCLUDE_FORM_MEMBERS_MAY_BE_EMPTY_HINT,
  NO_EXCLUDABLE_MEMBER_FIELD_HINT,
  OWN_MANAGER_HINT,
  readDefaultExcludeFormMembers,
  readExcludeFormMembersPublishIssues,
  readExcludeFormMembersState,
} from './exclude-form-members-options';

const field = (
  fieldKey: string,
  extra: Readonly<Record<string, unknown>> = {},
): Readonly<Record<string, unknown>> => ({
  fieldKey,
  label: fieldKey,
  required: true,
  type: 'member',
  ...extra,
});

const schemaOf = (
  ...fields: readonly Readonly<Record<string, unknown>>[]
): FormDefinitionSchema => ({ fields }) as unknown as FormDefinitionSchema;

const SCHEMA = schemaOf(
  field('subject', { label: '異動人員' }),
  field('delegate', { label: '代理人', required: false }),
  field('secret', { hidden: true }),
  field('note', { type: 'text' }),
);

const DIRECT: ApproverResolver = { memberIds: ['member-1'], type: 'DIRECT' };

const CONTINUATION: ApproverResolver = {
  minPositionLevel: 5,
  startFrom: { nodeId: 'a', type: 'CHAIN_CONTINUATION' },
  type: 'ORG_MANAGER_CHAIN',
};

function userTask(
  id: string,
  data: Readonly<Record<string, unknown>> = {},
): UserTaskNode {
  return {
    data: {
      approverResolver: DIRECT,
      decisionPolicy: { type: 'SINGLE' },
      label: `關卡${id}`,
      returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
      ...data,
    },
    id,
    position: { x: 0, y: 0 },
    type: 'userTask',
  } as unknown as UserTaskNode;
}

function lineOf(...tasks: readonly UserTaskNode[]): WorkflowDefinition {
  const ids = ['start', ...tasks.map((task) => task.id), 'end'];

  return {
    edges: ids.slice(1).map((target, index) => ({
      data: {},
      id: `edge-${index}`,
      source: ids[index],
      target,
    })),
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 0, y: 0 },
        type: 'startEvent',
      },
      ...tasks,
      {
        data: { endState: 'APPROVED', label: '完成' },
        id: 'end',
        position: { x: 0, y: 0 },
        type: 'endEvent',
      },
    ],
  } as unknown as WorkflowDefinition;
}

function stateOf(
  config: ExcludeFormMembersConfig,
  data: Readonly<Record<string, unknown>> = {},
  schema: FormDefinitionSchema = SCHEMA,
): ReturnType<typeof readExcludeFormMembersState> {
  const node = userTask('b', { ...data, excludeFormMembers: config });

  return readExcludeFormMembersState(lineOf(node), node, schema, config);
}

describe('readDefaultExcludeFormMembers', (): void => {
  it('hands over to the excluded approver manager', (): void => {
    expect(readDefaultExcludeFormMembers(DIRECT)).toEqual({
      formPaths: [],
      whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
    });
  });

  it('stops with an error on a chain that continues another', (): void => {
    expect(readDefaultExcludeFormMembers(CONTINUATION).whenEmpty).toBe('FAIL');
  });
});

describe('readExcludeFormMembersState', (): void => {
  it('offers the stored member fields by label and the three rules', (): void => {
    const state = stateOf({ formPaths: ['subject'], whenEmpty: 'FAIL' });

    expect(state.fieldOptions).toEqual([
      { id: 'subject', name: '異動人員' },
      { id: 'delegate', name: '代理人' },
    ]);
    expect(state.whenEmptyOptions.map((option) => option.name)).toEqual([
      '停止流程並提示',
      '改由原簽核人的主管簽核',
      '跳過此關',
    ]);
    expect(state.fieldHints).toEqual([]);
    expect(state.problem).toBe(false);
  });

  it('adds the key when two fields share a label', (): void => {
    const state = stateOf(
      { formPaths: [], whenEmpty: 'FAIL' },
      {},
      schemaOf(
        field('first', { label: '人員' }),
        field('second', { label: '人員' }),
      ),
    );

    expect(state.fieldOptions.map((option) => option.name)).toEqual([
      '人員（first）',
      '人員（second）',
    ]);
  });

  it('only notes a field that can be left empty', (): void => {
    const state = stateOf({ formPaths: ['delegate'], whenEmpty: 'FAIL' });

    expect(state.fieldHints).toEqual([EXCLUDE_FORM_MEMBERS_MAY_BE_EMPTY_HINT]);
    expect(state.problem).toBe(false);
  });

  it('notes a field shown only under a condition', (): void => {
    const state = stateOf(
      { formPaths: ['subject'], whenEmpty: 'FAIL' },
      {},
      schemaOf(field('subject', { visibleWhen: 'form.kind == "a"' })),
    );

    expect(state.fieldHints).toEqual([EXCLUDE_FORM_MEMBERS_MAY_BE_EMPTY_HINT]);
  });

  it('says so when the form has no member field', (): void => {
    const state = stateOf(
      { formPaths: [], whenEmpty: 'FAIL' },
      {},
      schemaOf(field('note', { type: 'text' })),
    );

    expect(state.fieldHints).toEqual([NO_EXCLUDABLE_MEMBER_FIELD_HINT]);
    expect(state.problem).toBe(true);
  });

  it('keeps a stale field selected and names why', (): void => {
    const state = stateOf({
      formPaths: ['gone', 'secret', 'note'],
      whenEmpty: 'FAIL',
    });

    expect(state.selectedFields.map((option) => option.name)).toEqual([
      'gone（欄位已刪除）',
      'secret（只存不顯示）',
      'note（已不是人員選擇欄位）',
    ]);
    expect(state.fieldHints[0]).toContain('請移除後重新選擇');
    expect(state.problem).toBe(true);
  });

  it('does not offer the manager rule to a continuing chain', (): void => {
    const state = stateOf(
      { formPaths: ['subject'], whenEmpty: 'FAIL' },
      { approverResolver: CONTINUATION },
    );

    expect(state.whenEmptyOptions.map((option) => option.id)).toEqual([
      'FAIL',
      'SKIP_NODE',
    ]);
  });

  it('keeps a stored manager rule visible on a continuing chain', (): void => {
    const state = stateOf(
      { formPaths: ['subject'], whenEmpty: 'EXCLUDED_APPROVER_MANAGER' },
      { approverResolver: CONTINUATION },
    );

    expect(state.whenEmptyOptions.map((option) => option.id)).toContain(
      'EXCLUDED_APPROVER_MANAGER',
    );
    expect(state.whenEmptyProblem).toBe(CONTINUATION_MANAGER_REFUSED_HINT);
  });

  it('warns where the manager is looked up, except on a department line', (): void => {
    const hintOf = (
      whenEmpty: ExcludeFormMembersConfig['whenEmpty'],
      approverResolver: ApproverResolver = DIRECT,
    ): string | null => {
      const state = stateOf(
        { formPaths: ['subject'], whenEmpty },
        { approverResolver },
      );

      expect(state.problem).toBe(false);

      return state.whenEmptyHint;
    };

    expect(hintOf('EXCLUDED_APPROVER_MANAGER')).toBe(OWN_MANAGER_HINT);
    expect(hintOf('FAIL')).toBeNull();
    expect(
      hintOf('EXCLUDED_APPROVER_MANAGER', {
        orgUnitId: 'org-1',
        type: 'ORG_UNIT_MANAGER',
      }),
    ).toBeNull();
  });

  it('warns that skipping on a manager chain may end below its level', (): void => {
    const config: ExcludeFormMembersConfig = {
      formPaths: ['subject'],
      whenEmpty: 'SKIP_NODE',
    };

    expect(
      stateOf(config, {
        approverResolver: { minPositionLevel: 5, type: 'ORG_MANAGER_CHAIN' },
      }).whenEmptyHint,
    ).toBe(CHAIN_SKIP_HINT);
    expect(stateOf(config).whenEmptyHint).toBeNull();
  });

  it('refuses skipping a stage whose approver fills fields', (): void => {
    const state = stateOf(
      { formPaths: ['subject'], whenEmpty: 'SKIP_NODE' },
      {
        fieldAccess: [{ display: 'SHOW', fieldKey: 'note', fill: 'REQUIRED' }],
      },
    );

    expect(state.whenEmptyProblem).toContain('不能選擇略過此節點');
    expect(state.problem).toBe(true);
  });
});

describe('excludeFormMembers designer checks', (): void => {
  it('blocks saving an unpicked setting and names the stage', (): void => {
    const node = userTask('b', {
      excludeFormMembers: { formPaths: [], whenEmpty: 'FAIL' },
    });

    expect(readDesignerWorkflowIssue(lineOf(node))).toBe(
      '簽核節點「關卡b」的「表單中的人員不可簽核」需要指定表單的人員欄位。',
    );
  });

  it('reports unusable fields only for publishing', (): void => {
    const node = userTask('b', {
      excludeFormMembers: { formPaths: ['gone'], whenEmpty: 'FAIL' },
    });
    const definition = lineOf(node);

    expect(readDesignerWorkflowIssue(definition)).toBeNull();
    expect(readExcludeFormMembersPublishIssues(definition, SCHEMA)).toEqual([
      '簽核節點「關卡b」的「表單中的人員不可簽核」指定的欄位「gone」不是表單上的人員選擇欄位，請重新選擇。',
    ]);
  });

  it('flags keeping out the field that names the approver, only for publishing', (): void => {
    const approverResolver = { formPath: 'subject', type: 'DYNAMIC_FORM' };
    const config: ExcludeFormMembersConfig = {
      formPaths: ['subject'],
      whenEmpty: 'FAIL',
    };
    const node = userTask('b', {
      approverResolver,
      excludeFormMembers: config,
    });
    const definition = lineOf(node);
    const problem =
      '「表單中的人員不可簽核」包含簽核人的來源欄位，此關會無人可簽；請移除該欄位，或改由原簽核人的主管簽核。';

    expect(readDesignerWorkflowIssue(definition)).toBeNull();
    expect(readExcludeFormMembersPublishIssues(definition, SCHEMA)).toEqual([
      `簽核節點「關卡b」的${problem}`,
    ]);
    expect(stateOf(config, { approverResolver }).whenEmptyProblem).toBe(
      `簽核節點的${problem}`,
    );
  });

  it('names only the stage that keeps out its own approver field', (): void => {
    const data = {
      approverResolver: { formPath: 'subject', type: 'DYNAMIC_FORM' },
    };
    const definition = lineOf(
      userTask('a', {
        ...data,
        excludeFormMembers: { formPaths: ['delegate'], whenEmpty: 'FAIL' },
      }),
      userTask('b', {
        ...data,
        excludeFormMembers: { formPaths: ['subject'], whenEmpty: 'FAIL' },
      }),
    );
    const issues = readExcludeFormMembersPublishIssues(definition, SCHEMA);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('「關卡b」');
    expect(issues[0]).not.toContain('「關卡a」');
  });

  it('accepts an optional member field', (): void => {
    const node = userTask('b', {
      excludeFormMembers: { formPaths: ['delegate'], whenEmpty: 'FAIL' },
    });

    expect(readExcludeFormMembersPublishIssues(lineOf(node), SCHEMA)).toEqual(
      [],
    );
  });

  it('keeps a chain as a continuation source when the setting would be dropped', (): void => {
    const source = userTask('a', {
      approverResolver: {
        minPositionLevel: 3,
        type: 'ORG_MANAGER_CHAIN',
      },
      decisionPolicy: { type: 'SEQUENTIAL' },
    });
    const next = userTask('b', {
      decisionPolicy: { type: 'SEQUENTIAL' },
      excludeFormMembers: {
        formPaths: ['subject'],
        whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
      },
    });

    expect(
      readChainContinuationSourceChoice(
        lineOf(source, next),
        'b',
        null,
      ).options.map((option) => option.id),
    ).toEqual(['a']);
  });
});
