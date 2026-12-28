import {
  readApproverResolverIssue,
  readFallbackWorkflowDefinition,
} from './workflow-graph';
import { FormDefinitionSchema } from './form';
import { ApproverResolver } from './workflow';
import { WorkflowDesignerState } from './workflow-command';
import {
  WORKFLOW_TOOLSET,
  WorkflowDirectory,
  WorkflowSnapshot,
  executeWorkflowTool,
  readWorkflowSnapshot,
} from './workflow-toolset';

function initialState(): WorkflowDesignerState {
  return {
    definition: readFallbackWorkflowDefinition(),
    editingEdgeId: null,
    formDefinitionVersionId: null,
    formSchema: null,
    initiatorPolicyCel: null,
    selectedEdgeIds: [],
    selectedNodeId: 'start',
  };
}

const deterministicIds = {
  createEdgeId: ((): ((source: string, target: string) => string) => {
    let counter = 0;

    return (source: string, target: string): string =>
      `edge_${source}_${target}_${(counter += 1)}`;
  })(),
};

describe('WORKFLOW_TOOLSET', () => {
  it('every tool has a unique name and an object input schema', () => {
    const names = WORKFLOW_TOOLSET.map((tool) => tool.name);

    expect(new Set(names).size).toBe(names.length);

    WORKFLOW_TOOLSET.forEach((tool) => {
      expect(tool.inputSchema['type']).toBe('object');
      expect(['mutation', 'macro', 'query']).toContain(tool.kind);
    });
  });
});

describe('executeWorkflowTool', () => {
  it('returns an error for an unknown tool', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'no_such_tool',
      {},
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error).toContain('未知的工具');
    }
  });

  it('runs a mutation tool and returns a fresh snapshot', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'mutation') {
      expect(
        result.snapshot.nodes.some((node) => node.type === 'userTask'),
      ).toBe(true);
    }
  });

  it('runs a macro tool (insert_approval_step)', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'insert_approval_step',
      {
        approverResolver: { memberIds: ['m-1'], type: 'DIRECT' },
        label: '主管簽核',
      },
      deterministicIds,
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'macro') {
      const userTask = result.snapshot.nodes.find(
        (node) => node.type === 'userTask',
      );

      expect(userTask?.label).toBe('主管簽核');
    }
  });

  it('coerces a malformed approver resolver to the manager default instead of failing', async () => {
    const added = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    expect(added.ok).toBe(true);

    if (!(added.ok && added.kind === 'mutation')) {
      return;
    }

    const nodeId =
      added.snapshot.nodes.find((node) => node.type === 'userTask')?.id ?? '';
    const result = await executeWorkflowTool(
      added.result.state,
      'set_user_task_approver',
      { approverResolver: { type: 'DIRECT' }, nodeId },
      deterministicIds,
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'mutation') {
      const userTask = result.snapshot.nodes.find((node) => node.id === nodeId);

      expect(userTask?.summary).toContain('簽核人=ORG_MANAGER');
    }
  });

  it('draws a draft approval step with no approver supplied (manager default)', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'insert_approval_step',
      { label: '主管簽核' },
      deterministicIds,
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'macro') {
      const userTask = result.snapshot.nodes.find(
        (node) => node.type === 'userTask',
      );

      expect(userTask?.label).toBe('主管簽核');
      expect(result.snapshot.issue).toBeNull();
    }
  });

  it('answers the get_workflow_snapshot query without mutating', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'get_workflow_snapshot',
      {},
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'query') {
      const snapshot = result.data as WorkflowSnapshot;

      expect(snapshot.nodes.map((node) => node.type)).toEqual([
        'startEvent',
        'endEvent',
      ]);
    }
  });

  it('reports validation issues via validate_workflow', async () => {
    const result = await executeWorkflowTool(
      initialState(),
      'validate_workflow',
      {},
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'query') {
      expect(result.data).toEqual({ issue: null });
    }
  });

  it('search_members reports unavailable without an injected directory', async () => {
    const result = await executeWorkflowTool(initialState(), 'search_members', {
      query: '財務',
    });

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'query') {
      expect(result.data).toEqual({ available: false, items: [] });
    }
  });

  it('search_members returns members from the injected directory', async () => {
    const directory: WorkflowDirectory = {
      listOrgUnits: async () => [],
      listPositions: async () => [],
      searchMembers: async (query) => [
        { email: 'amy@example.com', id: 'm-1', name: `${query}-王小明` },
      ],
    };
    const result = await executeWorkflowTool(
      initialState(),
      'search_members',
      { query: '財務' },
      { directory },
    );

    expect(result.ok).toBe(true);

    if (result.ok && result.kind === 'query') {
      expect(result.data).toEqual({
        available: true,
        items: [{ email: 'amy@example.com', id: 'm-1', name: '財務-王小明' }],
      });
    }
  });
});

describe('list_form_fields', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      {
        fieldKey: 'amount',
        label: '金額',
        required: true,
        type: 'number',
      },
      {
        fieldKey: 'kind',
        label: '類別',
        options: [
          { label: '差旅', value: 'travel' },
          { label: '採購', value: 'purchase' },
        ],
        required: false,
        type: 'checkbox',
        visibleWhen: "form.amount > 1000",
      },
      {
        fieldKey: 'level',
        label: '等級',
        mode: 'multiple',
        options: [{ label: 'A', value: 'a' }],
        required: false,
        type: 'select',
      },
      { fieldKey: 'owner', label: '負責人', required: false, type: 'member' },
      {
        fieldKey: 'cc',
        label: '副本',
        multiple: true,
        required: false,
        type: 'member',
      },
      { fieldKey: 'dept', label: '部門', required: false, type: 'org_unit' },
      {
        fieldKey: 'trace',
        hidden: true,
        label: '追蹤碼',
        required: false,
        type: 'text',
      },
    ],
    schemaVersion: 1,
  };

  async function readFields(): Promise<
    readonly Readonly<Record<string, unknown>>[]
  > {
    const result = await executeWorkflowTool(
      { ...initialState(), formSchema: schema },
      'list_form_fields',
      {},
    );

    if (!result.ok || result.kind !== 'query') {
      throw new Error('Expected a query result');
    }

    return (result.data as { fields: Record<string, unknown>[] }).fields;
  }

  it('reports the selection mode and options of choice fields', async () => {
    const fields = await readFields();
    const byKey = (key: string): Readonly<Record<string, unknown>> | undefined =>
      fields.find((field) => field['fieldKey'] === key);

    expect(byKey('kind')).toMatchObject({
      options: [
        { label: '差旅', value: 'travel' },
        { label: '採購', value: 'purchase' },
      ],
      selection: 'multiple',
    });
    expect(byKey('level')).toMatchObject({ selection: 'multiple' });
    expect(byKey('amount')).not.toHaveProperty('options');
    expect(byKey('amount')).not.toHaveProperty('selection');
  });

  it('reports hidden fields and a summary of the visibility condition', async () => {
    const fields = await readFields();
    const byKey = (key: string): Readonly<Record<string, unknown>> | undefined =>
      fields.find((field) => field['fieldKey'] === key);

    expect(byKey('trace')).toMatchObject({ hidden: true, visibility: null });
    expect(byKey('amount')).toMatchObject({ hidden: false, visibility: null });
    expect(byKey('kind')?.['visibility']).toEqual(expect.stringContaining('金額'));
  });

  it('maps member and org_unit fields to the approver sources they feed', async () => {
    const fields = await readFields();
    const flowUse = (key: string): unknown =>
      fields.find((field) => field['fieldKey'] === key)?.['flowUse'];

    expect(flowUse('owner')).toEqual(
      expect.stringContaining('FORM_MEMBER_MANAGER'),
    );
    expect(flowUse('cc')).toEqual(expect.stringContaining('多選'));
    expect(flowUse('dept')).toEqual(
      expect.stringContaining('FORM_ORG_UNIT_MANAGER'),
    );
    expect(flowUse('amount')).toBeUndefined();
  });

  it('gives the entry condition an optional member field needs as an approver', async () => {
    const fields = await readFields();
    const withCondition = fields.filter((field) => 'filledCondition' in field);

    expect(withCondition.map((field) => field['fieldKey'])).toEqual([
      'owner',
      'cc',
    ]);
    expect(withCondition[0]['filledCondition']).toBe(
      'has(form.owner) && (form.owner != null && (form.owner != "" && form.owner != []))',
    );
  });
});

describe('list_positions', () => {
  it('passes the position level the host provides', async () => {
    const directory: WorkflowDirectory = {
      listOrgUnits: async () => [],
      listPositions: async () => [
        { id: 'p-1', level: 3, name: '經理' },
        { id: 'p-2', level: 1, name: '專員' },
      ],
      searchMembers: async () => [],
    };
    const result = await executeWorkflowTool(
      initialState(),
      'list_positions',
      {},
      { directory },
    );

    expect(result.ok && result.kind === 'query' ? result.data : null).toEqual({
      available: true,
      items: [
        { id: 'p-1', level: 3, name: '經理' },
        { id: 'p-2', level: 1, name: '專員' },
      ],
    });
  });
});

describe('readWorkflowSnapshot', () => {
  it('summarises nodes and selection', () => {
    const snapshot = readWorkflowSnapshot(initialState());

    expect(snapshot.selectedNodeId).toBe('start');
    expect(snapshot.issue).toBeNull();
    expect(snapshot.nodes).toHaveLength(2);
  });
});

describe('SLA and return-comment tools', () => {
  async function stateWithUserTask(): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    return result.result.state;
  }

  function readUserTaskData(
    state: WorkflowDesignerState,
  ): Record<string, unknown> {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return node.data as unknown as Record<string, unknown>;
  }

  async function runTool(
    state: WorkflowDesignerState,
    name: string,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      name,
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok ? 'Expected a mutation result' : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  it('exposes both new mutation tools', () => {
    const names = WORKFLOW_TOOLSET.map((tool) => tool.name);

    expect(names).toContain('set_user_task_return_require_comment');
    expect(names).toContain('set_user_task_sla');
  });

  it('turns on the return comment requirement', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const next = await runTool(state, 'set_user_task_return_require_comment', {
      nodeId,
      requireComment: true,
    });

    expect(readUserTaskData(next)['returnBehavior']).toEqual(
      expect.objectContaining({ requireComment: true }),
    );
  });

  it('sets whether a stage may return, and where it returns to', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const allowed = await runTool(state, 'set_user_task_allow_return', {
      allowReturn: true,
      nodeId,
    });
    const targeted = await runTool(
      allowed,
      'set_user_task_return_allowed_targets',
      { allowedTargets: 'ANY', nodeId },
    );
    const closed = await runTool(targeted, 'set_user_task_allow_return', {
      allowReturn: false,
      nodeId,
    });

    expect(readUserTaskData(allowed)['returnBehavior']).toEqual(
      expect.objectContaining({ allowReturn: true }),
    );
    expect(readUserTaskData(targeted)['returnBehavior']).toEqual(
      expect.objectContaining({ allowReturn: true, allowedTargets: 'ANY' }),
    );
    expect(readUserTaskData(closed)['returnBehavior']).toEqual(
      expect.objectContaining({ allowReturn: false, allowedTargets: 'ANY' }),
    );
  });

  it('refuses a return target while the stage does not allow returning', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const closed = await runTool(state, 'set_user_task_allow_return', {
      allowReturn: false,
      nodeId,
    });
    const refused = await executeWorkflowTool(
      closed,
      'set_user_task_return_allowed_targets',
      { allowedTargets: 'PREVIOUS', nodeId },
    );

    expect(refused).toEqual({
      error: expect.stringContaining('set_user_task_allow_return') as unknown as string,
      ok: false,
    });
  });

  it('turns the last-approved return target on, and off again with another target', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const lastApproved = await runTool(
      await runTool(state, 'set_user_task_allow_return', {
        allowReturn: true,
        nodeId,
      }),
      'set_user_task_return_allowed_targets',
      { allowedTargets: 'LAST_APPROVED', nodeId },
    );
    const previous = await runTool(
      lastApproved,
      'set_user_task_return_allowed_targets',
      { allowedTargets: 'PREVIOUS', nodeId },
    );

    expect(readUserTaskData(lastApproved)['returnBehavior']).toMatchObject({
      allowedTargets: 'PREVIOUS',
      returnToLastApprovedStage: true,
    });
    expect(JSON.stringify(readWorkflowSnapshot(lastApproved))).toContain(
      '退回=LAST_APPROVED',
    );
    expect(readUserTaskData(previous)['returnBehavior']).toMatchObject({
      allowedTargets: 'PREVIOUS',
    });
    expect(readUserTaskData(previous)['returnBehavior']).not.toHaveProperty(
      'returnToLastApprovedStage',
    );
  });

  it('sets how a stage notifies its signers, and goes back to the host default', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const email = await runTool(state, 'set_user_task_notification', {
      mode: 'IN_APP_EMAIL',
      nodeId,
    });
    const reset = await runTool(email, 'set_user_task_notification', {
      mode: 'DEFAULT',
      nodeId,
    });

    expect(readUserTaskData(email)['notification']).toEqual({
      channels: ['IN_APP', 'EMAIL'],
    });
    expect(readUserTaskData(reset)).not.toHaveProperty('notification');
  });

  it('rejects a return target the screen does not offer', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const opened = await runTool(state, 'set_user_task_allow_return', {
      allowReturn: true,
      nodeId,
    });
    const refused = await executeWorkflowTool(
      opened,
      'set_user_task_return_allowed_targets',
      { allowedTargets: 'NOWHERE', nodeId },
    );

    expect(refused).toEqual(expect.objectContaining({ ok: false }));
  });

  it('exposes the approval comment tool as a mutation', () => {
    expect(
      WORKFLOW_TOOLSET.find(
        (tool) => tool.name === 'set_user_task_require_approval_comment',
      )?.kind,
    ).toBe('mutation');
  });

  it('turns on the approval comment requirement and leaves the return one alone', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const before = readUserTaskData(state);
    const next = await runTool(
      state,
      'set_user_task_require_approval_comment',
      { nodeId, requireApprovalComment: true },
    );

    expect(readUserTaskData(next)).toEqual({
      ...before,
      requireApprovalComment: true,
    });
  });

  it('removes the approval comment requirement when it is turned off', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const on = await runTool(
      state,
      'set_user_task_require_approval_comment',
      { nodeId, requireApprovalComment: true },
    );
    const off = await runTool(
      on,
      'set_user_task_require_approval_comment',
      { nodeId, requireApprovalComment: false },
    );

    expect(readUserTaskData(off)).not.toHaveProperty('requireApprovalComment');
  });

  it('reads the approval comment requirement back in the node summary only when it is on', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const on = await runTool(
      state,
      'set_user_task_require_approval_comment',
      { nodeId, requireApprovalComment: true },
    );
    const summaryOf = (target: WorkflowDesignerState): string =>
      readWorkflowSnapshot(target).nodes.find((node) => node.id === nodeId)
        ?.summary ?? '';

    expect(summaryOf(on)).toContain('核准必填意見');
    expect(summaryOf(state)).not.toContain('核准必填意見');
  });

  it('composes a business-day SLA from a value and unit', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const next = await runTool(state, 'set_user_task_sla', {
      calendar: 'BUSINESS_DAY',
      durationUnit: 'DAY',
      durationValue: 3,
      nodeId,
      onTimeout: 'ESCALATE',
      warningAt: 0.75,
    });

    expect(readUserTaskData(next)['sla']).toEqual({
      calendar: 'BUSINESS_DAY',
      duration: 'P3D',
      escalateLevelsUp: 1,
      onTimeout: 'ESCALATE',
      warningAt: 0.75,
    });
  });

  it('forces CALENDAR mode for an hour-based SLA', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const next = await runTool(state, 'set_user_task_sla', {
      calendar: 'BUSINESS_DAY',
      durationUnit: 'HOUR',
      durationValue: 4,
      nodeId,
      onTimeout: 'REMIND',
    });

    expect(readUserTaskData(next)['sla']).toEqual({
      calendar: 'CALENDAR',
      duration: 'PT4H',
      onTimeout: 'REMIND',
    });
  });

  it('removes the SLA when disabled', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const withSla = await runTool(state, 'set_user_task_sla', {
      durationUnit: 'DAY',
      durationValue: 2,
      nodeId,
      onTimeout: 'REMIND',
    });
    const withoutSla = await runTool(withSla, 'set_user_task_sla', {
      enabled: false,
      nodeId,
    });

    expect('sla' in readUserTaskData(withoutSla)).toBe(false);
  });

  it('rejects a warningAt outside the open unit interval', async () => {
    const state = await stateWithUserTask();
    const nodeId = String(
      state.definition.nodes.find((node) => node.type === 'userTask')?.id,
    );
    const result = await executeWorkflowTool(
      state,
      'set_user_task_sla',
      { durationValue: 2, nodeId, warningAt: 1 },
      deterministicIds,
    );

    expect(result.ok).toBe(false);
  });
});

describe('set_user_task_exclude_initiator', () => {
  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const added = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    if (!added.ok || added.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    const nodeId = added.result.state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state: added.result.state };
  }

  async function run(
    state: WorkflowDesignerState,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      'set_user_task_exclude_initiator',
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok ? 'Expected a mutation result' : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  function readExcludeInitiator(state: WorkflowDesignerState): unknown {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return 'excludeInitiator' in node.data
      ? node.data.excludeInitiator
      : 'ABSENT';
  }

  it('is exposed as a mutation tool', () => {
    expect(
      WORKFLOW_TOOLSET.find(
        (tool) => tool.name === 'set_user_task_exclude_initiator',
      )?.kind,
    ).toBe('mutation');
  });

  it('stores the chosen fallback', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, { enabled: true, nodeId, whenEmpty: 'FAIL' });

    expect(readExcludeInitiator(next)).toEqual({ whenEmpty: 'FAIL' });
  });

  it('defaults to the initiator manager when whenEmpty is omitted', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, { enabled: true, nodeId });

    expect(readExcludeInitiator(next)).toEqual({
      whenEmpty: 'INITIATOR_MANAGER',
    });
  });

  it('never throws on an unrecognised whenEmpty and keeps the exclusion on with the default', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, {
      enabled: true,
      nodeId,
      whenEmpty: 'NOBODY',
    });

    expect(readExcludeInitiator(next)).toEqual({
      whenEmpty: 'INITIATOR_MANAGER',
    });
  });

  it('shows the setting in the node summary only when it is set', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const readSummary = (target: WorkflowDesignerState): string | undefined =>
      readWorkflowSnapshot(target).nodes.find((node) => node.id === nodeId)
        ?.summary;

    expect(readSummary(state)).not.toContain('申請人不可自簽');

    const enabled = await run(state, {
      enabled: true,
      nodeId,
      whenEmpty: 'SKIP_NODE',
    });

    expect(readSummary(enabled)).toContain('申請人不可自簽=SKIP_NODE');

    const disabled = await run(enabled, { enabled: false, nodeId });

    expect(readSummary(disabled)).not.toContain('申請人不可自簽');
  });

  it('removes the setting when disabled', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const enabled = await run(state, {
      enabled: true,
      nodeId,
      whenEmpty: 'SKIP_NODE',
    });
    const disabled = await run(enabled, { enabled: false, nodeId });

    expect(readExcludeInitiator(disabled)).toBe('ABSENT');
  });
});

describe('set_user_task_decision_policy', () => {
  async function runTool(
    state: WorkflowDesignerState,
    name: string,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      name,
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok ? 'Expected a mutation result' : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const state = await runTool(initialState(), 'add_node', {
      nodeType: 'userTask',
    });
    const nodeId = state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state };
  }

  function readDecisionPolicy(state: WorkflowDesignerState): unknown {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return node.data.decisionPolicy;
  }

  it('is exposed as a mutation tool', () => {
    expect(
      WORKFLOW_TOOLSET.find(
        (tool) => tool.name === 'set_user_task_decision_policy',
      )?.kind,
    ).toBe('mutation');
  });

  it('stores a bare type for the non-quorum policies', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      type: 'PARALLEL_ALL',
    });

    expect(readDecisionPolicy(next)).toEqual({ type: 'PARALLEL_ALL' });
  });

  it('accepts SEQUENTIAL and stores it as a bare type', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      type: 'SEQUENTIAL',
    });

    expect(readDecisionPolicy(next)).toEqual({ type: 'SEQUENTIAL' });
  });

  it('tells the assistant that SEQUENTIAL signs one candidate at a time', () => {
    const tool = WORKFLOW_TOOLSET.find(
      (item) => item.name === 'set_user_task_decision_policy',
    );

    expect(tool?.description).toContain('SEQUENTIAL=依序簽核');
    expect(tool?.description).toContain('一次只開放一位');
  });

  it('sanitises the quorum threshold the way the designer form does', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const overCap = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      threshold: 500,
      thresholdType: 'PERCENTAGE',
      type: 'QUORUM',
    });

    expect(readDecisionPolicy(overCap)).toEqual({
      threshold: 100,
      thresholdType: 'PERCENTAGE',
      type: 'QUORUM',
    });

    const underFloor = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      threshold: 0,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });

    expect(readDecisionPolicy(underFloor)).toEqual({
      threshold: 1,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
  });

  it('seeds the default threshold when the model omits it', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      type: 'QUORUM',
    });

    expect(readDecisionPolicy(next)).toEqual({
      threshold: 2,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
  });

  it('reports the policy in the snapshot so it can be read back', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      threshold: 3,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
    const summary = readWorkflowSnapshot(next).nodes.find(
      (node) => node.id === nodeId,
    )?.summary;

    expect(summary).toContain('決策=QUORUM(COUNT 3)');
  });

  // The assistant reaches `applySetUserTaskApprover` through the toolset while
  // the designer reaches it through the property form. Both must agree, which
  // is why the rule lives in the reducer rather than in the React view.
  it('keeps a quorum the new approver set can still satisfy', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withQuorum = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      threshold: 3,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
    const afterApprover = await runTool(withQuorum, 'set_user_task_approver', {
      approverResolver: { memberIds: ['m1', 'm2', 'm3'], type: 'DIRECT' },
      nodeId,
    });

    expect(readDecisionPolicy(afterApprover)).toEqual({
      threshold: 3,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
  });

  it('drops a quorum the new approver set can never satisfy', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withQuorum = await runTool(state, 'set_user_task_decision_policy', {
      nodeId,
      threshold: 3,
      thresholdType: 'COUNT',
      type: 'QUORUM',
    });
    const afterApprover = await runTool(withQuorum, 'set_user_task_approver', {
      approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
      nodeId,
    });

    expect(readDecisionPolicy(afterApprover)).toEqual({ type: 'SINGLE' });
  });

  function readApproverResolver(state: WorkflowDesignerState): unknown {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return node.data.approverResolver;
  }

  it('keeps a valid ORG_MANAGER_CHAIN resolver and drops preferClosestOrgUnit', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        minPositionLevel: 5,
        preferClosestOrgUnit: true,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });

    // The chain always uses closest-org-unit semantics, so the flag is gone.
    expect(readApproverResolver(afterApprover)).toEqual({
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('keeps a well-formed DIRECT fallback on an ORG_MANAGER_CHAIN resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: {
          allowInitiatorSelfApproval: true,
          memberId: 'm9',
          type: 'DIRECT',
        },
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      fallback: {
        allowInitiatorSelfApproval: true,
        memberId: 'm9',
        type: 'DIRECT',
      },
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it.each([
    ['a DIRECT fallback without a member', { type: 'DIRECT' }],
    ['a blank member id', { memberId: '  ', type: 'DIRECT' }],
    ['an unknown fallback type', { memberId: 'm9', type: 'SKIP' }],
    [
      'a non-boolean allowInitiatorSelfApproval',
      { allowInitiatorSelfApproval: 'yes', memberId: 'm9', type: 'DIRECT' },
    ],
    ['a non-object fallback', 'm9'],
  ])(
    'drops a malformed ORG_MANAGER_CHAIN fallback (%s) but keeps the resolver',
    async (_label, fallback) => {
      const { nodeId, state } = await stateWithUserTask();
      const afterApprover = await runTool(state, 'set_user_task_approver', {
        approverResolver: {
          fallback,
          minPositionLevel: 5,
          type: 'ORG_MANAGER_CHAIN',
        },
        nodeId,
      });

      expect(readApproverResolver(afterApprover)).toEqual({
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      });
    },
  );

  it('keeps a NONE fallback on an ORG_MANAGER_CHAIN resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { type: 'NONE' },
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      fallback: { type: 'NONE' },
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('reads a POSITION fallback, with its self-approval flag, on a manager resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: {
          allowInitiatorSelfApproval: true,
          positionId: 'position-cfo',
          type: 'POSITION',
        },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      baseFromInitiator: true,
      fallback: {
        allowInitiatorSelfApproval: true,
        positionId: 'position-cfo',
        type: 'POSITION',
      },
      levelsUp: 1,
      preferClosestOrgUnit: false,
      type: 'ORG_MANAGER',
    });
  });

  it('keeps limitToInitiatorOrgUnitScope on a POSITION fallback when it is true', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: {
          limitToInitiatorOrgUnitScope: true,
          positionId: 'position-gm',
          type: 'POSITION',
        },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      baseFromInitiator: true,
      fallback: {
        limitToInitiatorOrgUnitScope: true,
        positionId: 'position-gm',
        type: 'POSITION',
      },
      levelsUp: 1,
      preferClosestOrgUnit: false,
      type: 'ORG_MANAGER',
    });
  });

  it.each([
    ['true', true, { limitToInitiatorOrgUnitScope: true }],
    ['false', false, {}],
    ['not a boolean', 'yes', {}],
  ])(
    'reads limitToInitiatorOrgUnitScope %s on a POSITION source without failing the call',
    async (_label, limitToInitiatorOrgUnitScope, expected) => {
      const { nodeId, state } = await stateWithUserTask();
      const afterApprover = await runTool(state, 'set_user_task_approver', {
        approverResolver: {
          limitToInitiatorOrgUnitScope,
          positionId: 'position-gm',
          type: 'POSITION',
        },
        nodeId,
      });

      expect(readApproverResolver(afterApprover)).toEqual({
        ...expected,
        positionId: 'position-gm',
        type: 'POSITION',
      });
    },
  );

  describe('limitToInitiatorOrgUnitScope across calls', () => {
    const LIMITED = {
      limitToInitiatorOrgUnitScope: true,
      positionId: 'position-gm',
      type: 'POSITION',
    };
    const PLAIN = { positionId: 'position-cfo', type: 'POSITION' };
    const managerWith = (
      fallback: Readonly<Record<string, unknown>>,
    ): Readonly<Record<string, unknown>> => ({
      fallback,
      levelsUp: 1,
      type: 'ORG_MANAGER',
    });

    async function approverAfter(
      first: Readonly<Record<string, unknown>>,
      second: Readonly<Record<string, unknown>>,
    ): Promise<unknown> {
      const { nodeId, state } = await stateWithUserTask();
      const before = await runTool(state, 'set_user_task_approver', {
        approverResolver: first,
        nodeId,
      });

      return readApproverResolver(
        await runTool(before, 'set_user_task_approver', {
          approverResolver: second,
          nodeId,
        }),
      );
    }

    it('keeps it on a POSITION source when the call leaves the key out', async () => {
      expect(await approverAfter(LIMITED, PLAIN)).toEqual({
        ...PLAIN,
        limitToInitiatorOrgUnitScope: true,
      });
    });

    it('turns it off when the call sends false', async () => {
      expect(
        await approverAfter(LIMITED, {
          ...PLAIN,
          limitToInitiatorOrgUnitScope: false,
        }),
      ).toEqual(PLAIN);
    });

    it('does not add it to a source that never had it', async () => {
      expect(await approverAfter(PLAIN, PLAIN)).toEqual(PLAIN);
    });

    it('keeps it on a rewritten POSITION fallback', async () => {
      expect(
        await approverAfter(managerWith(LIMITED), managerWith(PLAIN)),
      ).toMatchObject({
        fallback: { ...PLAIN, limitToInitiatorOrgUnitScope: true },
      });
    });

    it('turns a fallback limit off when the call sends false', async () => {
      expect(
        await approverAfter(
          managerWith(LIMITED),
          managerWith({ ...PLAIN, limitToInitiatorOrgUnitScope: false }),
        ),
      ).toMatchObject({ fallback: PLAIN });
    });

    it('shows it in the snapshot, and only when it is on', async () => {
      const { nodeId, state } = await stateWithUserTask();
      const summaryOf = async (
        approverResolver: Readonly<Record<string, unknown>>,
      ): Promise<string | undefined> =>
        readWorkflowSnapshot(
          await runTool(state, 'set_user_task_approver', {
            approverResolver,
            nodeId,
          }),
        ).nodes.find((node) => node.id === nodeId)?.summary;

      expect(await summaryOf(LIMITED)).toContain('；限送件歸屬範圍');
      expect(await summaryOf(managerWith(LIMITED))).toContain(
        '；改派職位限送件歸屬範圍',
      );
      expect(await summaryOf(PLAIN)).not.toContain('限送件歸屬範圍');
    });

    it('keeps it on the recipients of a notify node and shows it', async () => {
      const inserted = await runTool(
        (await stateWithUserTask()).state,
        'insert_notification',
        {
          action: { recipients: LIMITED, type: 'NOTIFY' },
        },
      );
      const nodeId =
        inserted.definition.nodes.find((node) => node.type === 'serviceTask')
          ?.id ?? '';
      const rewritten = await runTool(inserted, 'set_service_action', {
        action: { recipients: PLAIN, type: 'NOTIFY' },
        nodeId,
      });
      const node = rewritten.definition.nodes.find(({ id }) => id === nodeId);

      expect(node?.type === 'serviceTask' ? node.data.action : null).toMatchObject(
        { recipients: { ...PLAIN, limitToInitiatorOrgUnitScope: true } },
      );
      expect(
        readWorkflowSnapshot(rewritten).nodes.find(({ id }) => id === nodeId)
          ?.summary,
      ).toContain('；限送件歸屬範圍');
    });

    describe('while the host has the submission scope off', () => {
      const HOST_OFF = { initiatorOrgUnitScopeEnabled: false };

      it.each([
        ['a POSITION source', LIMITED],
        ['a POSITION fallback', managerWith(LIMITED)],
      ])('refuses to turn it on for %s', async (_label, approverResolver) => {
        const { nodeId, state } = await stateWithUserTask();

        expect(
          await executeWorkflowTool(
            state,
            'set_user_task_approver',
            { approverResolver, nodeId },
            HOST_OFF,
          ),
        ).toMatchObject({
          error: expect.stringContaining('限送件歸屬範圍'),
          ok: false,
        });
      });

      it.each([
        ['insert_approval_step', { approverResolver: LIMITED }],
        [
          'insert_notification',
          { action: { recipients: LIMITED, type: 'NOTIFY' } },
        ],
      ])('refuses it in %s', async (toolName, input) => {
        const { state } = await stateWithUserTask();

        expect(
          await executeWorkflowTool(
            state,
            toolName,
            input,
            HOST_OFF,
          ),
        ).toMatchObject({
          error: expect.stringContaining('限送件歸屬範圍'),
          ok: false,
        });
      });

      it('still rewrites a stage that has it on, and can turn it off', async () => {
        const { nodeId, state } = await stateWithUserTask();
        const limited = await runTool(state, 'set_user_task_approver', {
          approverResolver: LIMITED,
          nodeId,
        });

        for (const approverResolver of [
          PLAIN,
          { ...PLAIN, limitToInitiatorOrgUnitScope: false },
        ]) {
          expect(
            await executeWorkflowTool(
              limited,
              'set_user_task_approver',
              { approverResolver, nodeId },
              HOST_OFF,
            ),
          ).toMatchObject({ ok: true });
        }
      });
    });
  });

  it.each([
    ['a POSITION fallback without a position id', { type: 'POSITION' }],
    ['a blank position id', { positionId: '  ', type: 'POSITION' }],
  ])(
    'drops a malformed POSITION fallback (%s) but keeps the manager resolver',
    async (_label, fallback) => {
      const { nodeId, state } = await stateWithUserTask();
      const afterApprover = await runTool(state, 'set_user_task_approver', {
        approverResolver: { fallback, levelsUp: 1, type: 'ORG_MANAGER' },
        nodeId,
      });

      expect(readApproverResolver(afterApprover)).toEqual({
        baseFromInitiator: true,
        levelsUp: 1,
        preferClosestOrgUnit: false,
        type: 'ORG_MANAGER',
      });
    },
  );

  it('reads a DIRECT fallback on an ORG_MANAGER resolver (it used to be dropped)', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      baseFromInitiator: true,
      fallback: { memberId: 'm9', type: 'DIRECT' },
      levelsUp: 1,
      preferClosestOrgUnit: false,
      type: 'ORG_MANAGER',
    });
  });

  it('reads a DIRECT fallback on an ORG_UNIT_MANAGER resolver (it used to be dropped)', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        orgUnitId: 'org-1',
        type: 'ORG_UNIT_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(afterApprover)).toEqual({
      fallback: { memberId: 'm9', type: 'DIRECT' },
      orgUnitId: 'org-1',
      preferClosestOrgUnit: false,
      type: 'ORG_UNIT_MANAGER',
    });
  });

  it('keeps the existing fallback when a rewrite of the same kind omits the key', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });
    const rewritten = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: { minPositionLevel: 3, type: 'ORG_MANAGER_CHAIN' },
      nodeId,
    });

    expect(readApproverResolver(rewritten)).toEqual({
      fallback: { memberId: 'm9', type: 'DIRECT' },
      minPositionLevel: 3,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('keeps the existing fallback when the rewrite switches between manager kinds', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });
    const rewritten = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: { orgUnitId: 'org-1', type: 'ORG_UNIT_MANAGER' },
      nodeId,
    });

    expect(readApproverResolver(rewritten)).toEqual({
      fallback: { memberId: 'm9', type: 'DIRECT' },
      orgUnitId: 'org-1',
      preferClosestOrgUnit: false,
      type: 'ORG_UNIT_MANAGER',
    });
  });

  it('clears the existing fallback when the rewrite says NONE explicitly', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });
    const cleared = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: {
        fallback: { type: 'NONE' },
        minPositionLevel: 5,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
    });

    expect(readApproverResolver(cleared)).toEqual({
      fallback: { type: 'NONE' },
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('does not carry a fallback onto a DIRECT resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });
    const direct = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
      nodeId,
    });

    expect(readApproverResolver(direct)).toEqual({
      memberIds: ['m1'],
      type: 'DIRECT',
    });
  });

  it.each([
    ['missing', undefined],
    ['fractional', 2.5],
    ['a string', '5'],
  ])(
    'keeps an ORG_MANAGER_CHAIN whose minPositionLevel is %s, start included, so validation reports it',
    async (_label, minPositionLevel) => {
      const { nodeId, state } = await stateWithUserTask();
      const afterApprover = await runTool(state, 'set_user_task_approver', {
        approverResolver: {
          minPositionLevel,
          startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
          type: 'ORG_MANAGER_CHAIN',
        },
        nodeId,
      });
      const stored = readApproverResolver(afterApprover);

      expect(stored).toMatchObject({
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(readApproverResolverIssue(stored as ApproverResolver)).toBe(
        '簽核節點需要指定有效的職等門檻。',
      );
    },
  );

  // A chain only works when every manager signs, so the shared reducer
  // upgrades the default SINGLE policy instead of leaving the assistant with a
  // draft the backend validator would reject. The chain signs bottom-up, so the
  // policy it picks is SEQUENTIAL.
  it('switches the node to SEQUENTIAL when the approver becomes a chain', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const afterApprover = await runTool(state, 'set_user_task_approver', {
      approverResolver: { minPositionLevel: 5, type: 'ORG_MANAGER_CHAIN' },
      nodeId,
    });

    expect(readDecisionPolicy(afterApprover)).toEqual({ type: 'SEQUENTIAL' });
  });

  it('keeps an already chain-compatible policy when the approver becomes a chain', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withParallelAll = await runTool(
      state,
      'set_user_task_decision_policy',
      { nodeId, type: 'PARALLEL_ALL' },
    );
    const afterApprover = await runTool(
      withParallelAll,
      'set_user_task_approver',
      {
        approverResolver: { minPositionLevel: 5, type: 'ORG_MANAGER_CHAIN' },
        nodeId,
      },
    );

    expect(readDecisionPolicy(afterApprover)).toEqual({ type: 'PARALLEL_ALL' });
  });

  it('validate_workflow flags a chain node later set to a single-approver policy', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withChain = await runTool(state, 'set_user_task_approver', {
      approverResolver: { minPositionLevel: 5, type: 'ORG_MANAGER_CHAIN' },
      nodeId,
    });
    const withSingle = await runTool(
      withChain,
      'set_user_task_decision_policy',
      {
        nodeId,
        type: 'SINGLE',
      },
    );
    const validation = await executeWorkflowTool(
      withSingle,
      'validate_workflow',
      {},
    );

    expect(validation.ok && validation.kind === 'query').toBe(true);

    if (validation.ok && validation.kind === 'query') {
      expect(validation.data).toEqual({
        issue: expect.stringContaining('沿主管鏈簽核'),
      });
    }
  });
});

describe('set_service_action — NOTIFY webhooks', () => {
  it('keeps webhooks configured in the designer when the assistant edits recipients', async () => {
    const webhooks = [
      {
        bindings: [],
        endpoint: { key: 'erp.purchase-approved', version: 1 },
        id: 'webhook_erp',
      },
    ] as const;
    const state = initialState();
    const withNotify: WorkflowDesignerState = {
      ...state,
      definition: {
        ...state.definition,
        nodes: [
          ...state.definition.nodes,
          {
            data: {
              action: {
                channels: ['IN_APP'],
                recipients: { memberIds: [], type: 'DIRECT' },
                type: 'NOTIFY',
                webhooks,
              },
              label: '通知',
              triggerMode: 'AND',
            },
            id: 'notify',
            position: { x: 300, y: 320 },
            type: 'serviceTask',
          },
        ],
      },
    };

    const result = await executeWorkflowTool(withNotify, 'set_service_action', {
      action: {
        recipients: { positionId: 'pos-1', type: 'POSITION' },
        type: 'NOTIFY',
      },
      nodeId: 'notify',
    });

    const node =
      result.ok && result.kind === 'mutation'
        ? result.result.state.definition.nodes.find(
            (item) => item.id === 'notify',
          )
        : undefined;

    expect(result).toMatchObject({ kind: 'mutation', ok: true });
    expect(node?.type === 'serviceTask' && node.data.action).toEqual({
      channels: ['IN_APP'],
      recipients: { positionId: 'pos-1', type: 'POSITION' },
      type: 'NOTIFY',
      webhooks,
    });
  });
});

describe('field access tools', () => {
  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const added = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    if (!added.ok || added.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    const nodeId = added.result.state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state: added.result.state };
  }

  it('exposes both as mutation tools', () =>
    expect(
      WORKFLOW_TOOLSET.filter(
        (tool) =>
          tool.name === 'set_field_access_matrix' ||
          tool.name === 'remove_legacy_field_permissions',
      ).map((tool) => tool.kind),
    ).toEqual(['mutation', 'mutation']));

  it('tells the assistant hiding is not a permission', () =>
    expect(
      WORKFLOW_TOOLSET.find((tool) => tool.name === 'set_field_access_matrix')
        ?.description,
    ).toContain('不是權限'));

  it('writes the matrix and reads it back in the node summary', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_field_access_matrix',
      {
        entries: [
          { display: 'SHOW', fieldKey: 'amount', fill: 'REQUIRED', nodeId },
        ],
        nodeIds: [nodeId],
      },
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    expect(
      result.snapshot.nodes.find((node) => node.id === nodeId)?.summary,
    ).toContain('欄位設定=amount:SHOW/REQUIRED');
  });

  it('writes column-mode grants and reads them back', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_field_access_matrix',
      {
        entries: [
          {
            columns: [
              { columnKey: 'qty', fill: 'REQUIRED' },
              { columnKey: 'note', fill: 'OPTIONAL' },
            ],
            display: 'SHOW',
            fieldKey: 'items',
            fill: 'OPTIONAL',
            nodeId,
          },
        ],
        nodeIds: [nodeId],
      },
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    expect(
      result.result.state.definition.nodes.find((node) => node.id === nodeId)
        ?.data,
    ).toMatchObject({
      fieldAccess: [
        {
          columns: [
            { columnKey: 'qty', fill: 'REQUIRED' },
            { columnKey: 'note', fill: 'OPTIONAL' },
          ],
          display: 'SHOW',
          fieldKey: 'items',
          fill: 'OPTIONAL',
        },
      ],
    });
    expect(
      result.snapshot.nodes.find((node) => node.id === nodeId)?.summary,
    ).toContain('items:SHOW/OPTIONAL[qty:REQUIRED,note:OPTIONAL]');
  });

  it('refuses a column grant with fill NONE', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_field_access_matrix',
      {
        entries: [
          {
            columns: [{ columnKey: 'qty', fill: 'NONE' }],
            display: 'SHOW',
            fieldKey: 'items',
            fill: 'OPTIONAL',
            nodeId,
          },
        ],
        nodeIds: [nodeId],
      },
      deterministicIds,
    );

    expect(result.ok).toBe(false);
  });

  it('refuses an entry with an unknown fill', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_field_access_matrix',
      {
        entries: [{ display: 'SHOW', fieldKey: 'x', fill: 'ALWAYS', nodeId }],
        nodeIds: [nodeId],
      },
      deterministicIds,
    );

    expect(result.ok).toBe(false);
  });

  it('refuses a call without nodeIds instead of overwriting every node', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_field_access_matrix',
      { entries: [{ display: 'HIDE', fieldKey: 'x', fill: 'NONE', nodeId }] },
      deterministicIds,
    );

    expect(result.ok).toBe(false);
  });
});

describe('set_user_task_approver — form / prior-node sources', () => {
  async function runTool(
    state: WorkflowDesignerState,
    name: string,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      name,
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok ? 'Expected a mutation result' : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const state = await runTool(initialState(), 'add_node', {
      nodeType: 'userTask',
    });
    const nodeId = state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state };
  }

  function readApproverResolver(
    state: WorkflowDesignerState,
  ): ApproverResolver {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return node.data.approverResolver;
  }

  const MANAGER_DEFAULT = {
    baseFromInitiator: true,
    levelsUp: 1,
    type: 'ORG_MANAGER',
  };

  it('exposes the four new types in the schema enum', () => {
    const tool = WORKFLOW_TOOLSET.find(
      (candidate) => candidate.name === 'set_user_task_approver',
    );
    const resolverSchema = (
      tool?.inputSchema['properties'] as Record<
        string,
        { properties: { type: { enum: readonly string[] } } }
      >
    )['approverResolver'];

    expect(resolverSchema.properties.type.enum).toEqual(
      expect.arrayContaining([
        'FORM_MEMBER_MANAGER',
        'FORM_ORG_UNIT_MANAGER',
        'NODE_ACTOR',
        'NODE_ACTOR_MANAGER',
        'ORG_MANAGER',
      ]),
    );
  });

  it('keeps a complete FORM_MEMBER_MANAGER resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        formPath: 'form.owner',
        levelsUp: 2,
        preferClosestOrgUnit: true,
        type: 'FORM_MEMBER_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({
      fallback: { memberId: 'm9', type: 'DIRECT' },
      formPath: 'form.owner',
      levelsUp: 2,
      preferClosestOrgUnit: true,
      type: 'FORM_MEMBER_MANAGER',
    });
  });

  it('defaults levelsUp to 1 and the closest-org flag to false on FORM_MEMBER_MANAGER', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: { formPath: 'form.owner', type: 'FORM_MEMBER_MANAGER' },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({
      formPath: 'form.owner',
      levelsUp: 1,
      preferClosestOrgUnit: false,
      type: 'FORM_MEMBER_MANAGER',
    });
  });

  it('keeps an INITIATOR resolver instead of the default manager', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: { formPath: 'dropped', type: 'INITIATOR' },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({ type: 'INITIATOR' });
  });

  it('keeps a complete FORM_ORG_UNIT_MANAGER resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { positionId: 'pos-1', type: 'POSITION' },
        formPath: 'form.dept',
        type: 'FORM_ORG_UNIT_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({
      fallback: { positionId: 'pos-1', type: 'POSITION' },
      formPath: 'form.dept',
      preferClosestOrgUnit: false,
      type: 'FORM_ORG_UNIT_MANAGER',
    });
  });

  it('keeps a complete NODE_ACTOR resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: { nodeIds: ['a', 'b'], type: 'NODE_ACTOR' },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({
      nodeIds: ['a', 'b'],
      type: 'NODE_ACTOR',
    });
  });

  it('keeps a complete NODE_ACTOR_MANAGER resolver', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { type: 'NONE' },
        levelsUp: 3,
        nodeIds: ['a'],
        type: 'NODE_ACTOR_MANAGER',
      },
      nodeId,
    });

    expect(readApproverResolver(next)).toEqual({
      fallback: { type: 'NONE' },
      levelsUp: 3,
      nodeIds: ['a'],
      preferClosestOrgUnit: false,
      type: 'NODE_ACTOR_MANAGER',
    });
  });

  it.each([
    [
      'FORM_MEMBER_MANAGER without formPath',
      { type: 'FORM_MEMBER_MANAGER' },
      'FORM_MEMBER_MANAGER',
    ],
    [
      'FORM_MEMBER_MANAGER with a blank formPath',
      { formPath: '  ', type: 'FORM_MEMBER_MANAGER' },
      'FORM_MEMBER_MANAGER',
    ],
    [
      'FORM_ORG_UNIT_MANAGER without formPath',
      { type: 'FORM_ORG_UNIT_MANAGER' },
      'FORM_ORG_UNIT_MANAGER',
    ],
    ['NODE_ACTOR without nodeIds', { type: 'NODE_ACTOR' }, 'NODE_ACTOR'],
    [
      'NODE_ACTOR with empty nodeIds',
      { nodeIds: [], type: 'NODE_ACTOR' },
      'NODE_ACTOR',
    ],
    [
      'NODE_ACTOR with a non-array nodeIds',
      { nodeIds: 'a', type: 'NODE_ACTOR' },
      'NODE_ACTOR',
    ],
    [
      'NODE_ACTOR_MANAGER with empty nodeIds',
      { nodeIds: [], type: 'NODE_ACTOR_MANAGER' },
      'NODE_ACTOR_MANAGER',
    ],
  ])(
    'keeps the incomplete shape of the requested type for %s so the readiness check reports it',
    async (_label, resolver, expectedType) => {
      const { nodeId, state } = await stateWithUserTask();
      const next = await runTool(state, 'set_user_task_approver', {
        approverResolver: resolver,
        nodeId,
      });
      const stored = readApproverResolver(next);

      expect(stored.type).toBe(expectedType);
      expect(stored).not.toMatchObject(MANAGER_DEFAULT);
      expect(readApproverResolverIssue(stored)).not.toBeNull();
    },
  );

  it.each([
    [
      'NODE_ACTOR with a non-string entry',
      { nodeIds: ['a', 5], type: 'NODE_ACTOR' },
    ],
    [
      'NODE_ACTOR with an empty entry',
      { nodeIds: ['a', ''], type: 'NODE_ACTOR' },
    ],
    [
      'NODE_ACTOR_MANAGER with an empty entry',
      { levelsUp: 1, nodeIds: ['a', ''], type: 'NODE_ACTOR_MANAGER' },
    ],
  ])(
    'keeps the stage list of %s as written so the publish lint can name the entry',
    async (_label, resolver) => {
      const { nodeId, state } = await stateWithUserTask();
      const next = await runTool(state, 'set_user_task_approver', {
        approverResolver: resolver,
        nodeId,
      });

      expect(readApproverResolver(next)).toMatchObject({
        nodeIds: resolver.nodeIds,
        type: resolver.type,
      });
    },
  );

  it('validate_workflow reports an incomplete new source instead of passing it', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: { type: 'NODE_ACTOR' },
      nodeId,
    });
    const validation = await executeWorkflowTool(next, 'validate_workflow', {});

    expect(validation.ok && validation.kind === 'query').toBe(true);

    if (validation.ok && validation.kind === 'query') {
      expect(validation.data).toEqual({
        issue: expect.stringContaining('需要指定前面的簽核關卡'),
      });
    }
  });

  it('still maps a type name the model invented to the manager default', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await runTool(state, 'set_user_task_approver', {
      approverResolver: { formPath: 'form.dept', type: 'FORM_MANAGER_OF_SOMEONE' },
      nodeId,
    });

    expect(readApproverResolver(next)).toMatchObject(MANAGER_DEFAULT);
  });

  it('keeps the existing fallback when the rewrite switches to a new manager source', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });
    const rewritten = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: { formPath: 'form.dept', type: 'FORM_ORG_UNIT_MANAGER' },
      nodeId,
    });

    expect(readApproverResolver(rewritten)).toEqual({
      fallback: { memberId: 'm9', type: 'DIRECT' },
      formPath: 'form.dept',
      preferClosestOrgUnit: false,
      type: 'FORM_ORG_UNIT_MANAGER',
    });
  });

  it('does not carry a fallback onto NODE_ACTOR, which has none', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withFallback = await runTool(state, 'set_user_task_approver', {
      approverResolver: {
        fallback: { memberId: 'm9', type: 'DIRECT' },
        levelsUp: 1,
        type: 'ORG_MANAGER',
      },
      nodeId,
    });
    const rewritten = await runTool(withFallback, 'set_user_task_approver', {
      approverResolver: { nodeIds: ['a'], type: 'NODE_ACTOR' },
      nodeId,
    });

    expect(readApproverResolver(rewritten)).toEqual({
      nodeIds: ['a'],
      type: 'NODE_ACTOR',
    });
  });
});

describe('set_service_action — NOTIFY recipients', () => {
  async function recipientsAfter(recipients: unknown): Promise<unknown> {
    const state = initialState();
    const withNotify: WorkflowDesignerState = {
      ...state,
      definition: {
        ...state.definition,
        nodes: [
          ...state.definition.nodes,
          {
            data: {
              action: {
                channels: ['IN_APP'],
                recipients: { memberIds: ['m1'], type: 'DIRECT' },
                type: 'NOTIFY',
              },
              label: '通知',
              triggerMode: 'AND',
            },
            id: 'notify',
            position: { x: 300, y: 320 },
            type: 'serviceTask',
          },
        ],
      },
    };
    const result = await executeWorkflowTool(withNotify, 'set_service_action', {
      action: { recipients, type: 'NOTIFY' },
      nodeId: 'notify',
    });
    const node =
      result.ok && result.kind === 'mutation'
        ? result.result.state.definition.nodes.find(
            (item) => item.id === 'notify',
          )
        : undefined;

    return node?.type === 'serviceTask' && node.data.action.type === 'NOTIFY'
      ? node.data.action.recipients
      : undefined;
  }

  it.each([
    [
      'FORM_MEMBER_MANAGER',
      {
        formPath: 'form.owner',
        levelsUp: 2,
        preferClosestOrgUnit: true,
        type: 'FORM_MEMBER_MANAGER',
      },
    ],
    [
      'FORM_ORG_UNIT_MANAGER',
      {
        formPath: 'form.dept',
        preferClosestOrgUnit: false,
        type: 'FORM_ORG_UNIT_MANAGER',
      },
    ],
    ['NODE_ACTOR', { nodeIds: ['a', 'b'], type: 'NODE_ACTOR' }],
    [
      'NODE_ACTOR_MANAGER',
      {
        levelsUp: 1,
        nodeIds: ['a'],
        preferClosestOrgUnit: false,
        type: 'NODE_ACTOR_MANAGER',
      },
    ],
  ])('keeps a %s recipient as written', async (_label, input) => {
    expect(await recipientsAfter(input)).toEqual(input);
  });

  it.each([
    ['FORM_MEMBER_MANAGER', { type: 'FORM_MEMBER_MANAGER' }],
    ['FORM_ORG_UNIT_MANAGER', { type: 'FORM_ORG_UNIT_MANAGER' }],
    ['NODE_ACTOR', { type: 'NODE_ACTOR' }],
    ['NODE_ACTOR_MANAGER', { type: 'NODE_ACTOR_MANAGER' }],
  ])(
    'keeps an incomplete %s recipient incomplete instead of turning it into the manager default',
    async (_label, input) => {
      expect(await recipientsAfter(input)).toMatchObject({ type: input.type });
    },
  );

  it('still turns a recipient of a type it does not know into the manager default', async () => {
    expect(await recipientsAfter({ type: 'FUTURE_TYPE' })).toEqual({
      baseFromInitiator: true,
      levelsUp: 1,
      type: 'ORG_MANAGER',
    });
  });

  it('keeps an INITIATOR recipient as written', async () => {
    expect(await recipientsAfter({ type: 'INITIATOR' })).toEqual({
      type: 'INITIATOR',
    });
  });

  it('keeps a DYNAMIC_FORM recipient as written', async () => {
    expect(
      await recipientsAfter({ formPath: 'form.people', type: 'DYNAMIC_FORM' }),
    ).toEqual({ formPath: 'form.people', type: 'DYNAMIC_FORM' });
  });

  it('keeps a notify chain with no minPositionLevel as written, and validate_workflow refuses it', async () => {
    const state = initialState();
    const withNotify: WorkflowDesignerState = {
      ...state,
      definition: {
        ...state.definition,
        nodes: [
          ...state.definition.nodes,
          {
            data: {
              action: {
                channels: ['IN_APP'],
                recipients: { memberIds: ['m1'], type: 'DIRECT' },
                type: 'NOTIFY',
              },
              label: '通知',
              triggerMode: 'AND',
            },
            id: 'notify',
            position: { x: 300, y: 320 },
            type: 'serviceTask',
          },
        ],
      },
    };
    const result = await executeWorkflowTool(withNotify, 'set_service_action', {
      action: { recipients: { type: 'ORG_MANAGER_CHAIN' }, type: 'NOTIFY' },
      nodeId: 'notify',
    });

    expect(result.ok && result.kind === 'mutation').toBe(true);

    if (!result.ok || result.kind !== 'mutation') {
      return;
    }

    const node = result.result.state.definition.nodes.find(
      (item) => item.id === 'notify',
    );

    expect(node).toMatchObject({
      data: {
        action: { recipients: { type: 'ORG_MANAGER_CHAIN' } },
      },
    });

    const validation = await executeWorkflowTool(
      result.result.state,
      'validate_workflow',
      {},
    );

    expect(validation.ok && validation.kind === 'query').toBe(true);

    if (validation.ok && validation.kind === 'query') {
      expect(validation.data).toEqual({
        issue: '知會節點需要指定有效的職等門檻。',
      });
    }
  });
});

describe('set_user_task_approver — manager chain start settings', () => {
  async function stateWithUserTask(): Promise<{
    readonly nodeId: string;
    readonly state: WorkflowDesignerState;
  }> {
    const result = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    const node = result.result.state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (!node) {
      throw new Error('Expected a user task node');
    }

    return { nodeId: node.id, state: result.result.state };
  }

  async function chainAfter(
    chain: Readonly<Record<string, unknown>>,
  ): Promise<{
    readonly resolver: unknown;
    readonly summary: string | undefined;
  }> {
    const { nodeId, state } = await stateWithUserTask();
    const result = await executeWorkflowTool(
      state,
      'set_user_task_approver',
      { approverResolver: { type: 'ORG_MANAGER_CHAIN', ...chain }, nodeId },
      deterministicIds,
    );

    if (!result.ok || result.kind !== 'mutation') {
      throw new Error('Expected a mutation result');
    }

    const node = result.result.state.definition.nodes.find(
      (candidate) => candidate.id === nodeId,
    );

    return {
      resolver: node?.type === 'userTask' ? node.data.approverResolver : null,
      summary: result.snapshot.nodes.find((item) => item.id === nodeId)
        ?.summary,
    };
  }

  it('keeps a form start and a start level on the resolver', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      startPositionLevel: 20,
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      startPositionLevel: 20,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('keeps a stage start with its stage ids', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startFrom: { nodeIds: ['task_a', 'task_b'], type: 'NODE_ACTOR' },
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { nodeIds: ['task_a', 'task_b'], type: 'NODE_ACTOR' },
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('keeps an explicit INITIATOR start as written', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startFrom: { type: 'INITIATOR' },
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { type: 'INITIATOR' },
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('writes neither key when the call sets neither (control)', async () => {
    const { resolver } = await chainAfter({ minPositionLevel: 30 });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it.each([
    ['an unknown type', { type: 'FUTURE_START' }],
    ['no type', { formPath: 'picked' }],
  ])(
    'keeps a start with %s as written so validation reports it',
    async (_label, startFrom) => {
      const { resolver } = await chainAfter({
        minPositionLevel: 30,
        startFrom,
      });

      expect(resolver).toEqual({
        minPositionLevel: 30,
        startFrom,
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
        '簽核節點的主管鏈起點不在這個版本支援的範圍內，請改選其他起點。',
      );
    },
  );

  it.each([
    ['a bare string', 'FORM_MEMBER'],
    ['an empty string', ''],
    ['a number', 0],
    ['an array', []],
  ])(
    'keeps a start that is %s as written so validation reports it',
    async (_label, startFrom) => {
      const { resolver } = await chainAfter({
        minPositionLevel: 30,
        startFrom,
      });

      expect(resolver).toEqual({
        minPositionLevel: 30,
        startFrom,
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
        '簽核節點的主管鏈起點不在這個版本支援的範圍內，請改選其他起點。',
      );
    },
  );

  it('keeps a stage start whose stage list has an empty entry as written', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startFrom: { nodeIds: ['task_a', ''], type: 'NODE_ACTOR' },
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { nodeIds: ['task_a', ''], type: 'NODE_ACTOR' },
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('reads a null start as no start (control)', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startFrom: null,
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it.each([2.5, Number.NaN, '20', true])(
    'keeps a start level that is not a whole number so validation reports it (%s)',
    async (startPositionLevel) => {
      const { resolver } = await chainAfter({
        minPositionLevel: 30,
        startPositionLevel,
      });

      expect(resolver).toEqual({
        minPositionLevel: 30,
        startPositionLevel,
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
        '簽核節點需要指定有效的起始職等。',
      );
    },
  );

  it('reads a null start level as no start level (control)', async () => {
    const { resolver } = await chainAfter({
      minPositionLevel: 30,
      startPositionLevel: null,
    });

    expect(resolver).toEqual({
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('keeps an incomplete start incomplete so validation reports it instead of starting at the initiator', async () => {
    const form = await chainAfter({
      minPositionLevel: 30,
      startFrom: { type: 'FORM_MEMBER' },
    });
    const stage = await chainAfter({
      minPositionLevel: 30,
      startFrom: { type: 'NODE_ACTOR' },
    });

    expect(form.resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { formPath: '', type: 'FORM_MEMBER' },
      type: 'ORG_MANAGER_CHAIN',
    });
    expect(readApproverResolverIssue(form.resolver as ApproverResolver)).toBe(
      '簽核節點需要指定主管鏈起點的表單欄位。',
    );
    expect(stage.resolver).toEqual({
      minPositionLevel: 30,
      startFrom: { nodeIds: [], type: 'NODE_ACTOR' },
      type: 'ORG_MANAGER_CHAIN',
    });
    expect(readApproverResolverIssue(stage.resolver as ApproverResolver)).toBe(
      '簽核節點需要指定主管鏈起點的前面簽核關卡。',
    );
  });

  it('validate_workflow flags a start level above the required level', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const withChain = await executeWorkflowTool(
      state,
      'set_user_task_approver',
      {
        approverResolver: {
          minPositionLevel: 20,
          startPositionLevel: 30,
          type: 'ORG_MANAGER_CHAIN',
        },
        nodeId,
      },
      deterministicIds,
    );

    expect(withChain.ok && withChain.kind === 'mutation').toBe(true);

    if (!withChain.ok || withChain.kind !== 'mutation') {
      return;
    }

    const validation = await executeWorkflowTool(
      withChain.result.state,
      'validate_workflow',
      {},
    );

    expect(validation.ok && validation.kind === 'query').toBe(true);

    if (validation.ok && validation.kind === 'query') {
      expect(validation.data).toEqual({
        issue: '簽核節點的起始職等不可高於職等門檻。',
      });
    }
  });

  it('reads the start back in the node summary, and adds nothing without one', async () => {
    const plain = await chainAfter({ minPositionLevel: 30 });
    const form = await chainAfter({
      minPositionLevel: 30,
      startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      startPositionLevel: 20,
    });
    const stage = await chainAfter({
      minPositionLevel: 30,
      startFrom: { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
    });

    expect(plain.summary).toContain('簽核人=ORG_MANAGER_CHAIN；決策=');
    expect(form.summary).toContain(
      '簽核人=ORG_MANAGER_CHAIN；主管鏈起點=表單欄位 picked；起始職等=20；決策=',
    );
    expect(stage.summary).toContain(
      '簽核人=ORG_MANAGER_CHAIN；主管鏈起點=關卡 task_a 的簽核者；決策=',
    );
  });

  describe('continuation and skip flag', () => {
    const CONTINUE_FROM_UNIT = { nodeId: 'unit', type: 'CHAIN_CONTINUATION' };

    it('keeps a continuation start on the resolver', async () => {
      const { resolver } = await chainAfter({
        minPositionLevel: 40,
        startFrom: CONTINUE_FROM_UNIT,
        startPositionLevel: 35,
      });

      expect(resolver).toEqual({
        minPositionLevel: 40,
        startFrom: CONTINUE_FROM_UNIT,
        startPositionLevel: 35,
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(
        readApproverResolverIssue(resolver as ApproverResolver),
      ).toBeNull();
    });

    it('keeps a continuation with no stage named as written so validation reports it', async () => {
      const { resolver } = await chainAfter({
        minPositionLevel: 40,
        startFrom: { type: 'CHAIN_CONTINUATION' },
      });

      expect(resolver).toEqual({
        minPositionLevel: 40,
        startFrom: { nodeId: '', type: 'CHAIN_CONTINUATION' },
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
        '簽核節點需要指定要接續的前一段主管鏈關卡。',
      );
    });

    it('stores the skip flag when it is on', async () => {
      const { resolver } = await chainAfter({
        minPositionLevel: 30,
        skipWhenStartReached: true,
      });

      expect(resolver).toEqual({
        minPositionLevel: 30,
        skipWhenStartReached: true,
        type: 'ORG_MANAGER_CHAIN',
      });
      expect(
        readApproverResolverIssue(resolver as ApproverResolver),
      ).toBeNull();
    });

    it.each([false, null])(
      'stores nothing for a skip flag of %p, which reads as absent',
      async (skipWhenStartReached) => {
        const { resolver } = await chainAfter({
          minPositionLevel: 30,
          skipWhenStartReached,
        });

        expect(resolver).toEqual({
          minPositionLevel: 30,
          type: 'ORG_MANAGER_CHAIN',
        });
      },
    );

    it.each(['true', 1])(
      'keeps a skip flag of %p as written so validation reports it',
      async (skipWhenStartReached) => {
        const { resolver } = await chainAfter({
          minPositionLevel: 30,
          skipWhenStartReached,
        });

        expect(resolver).toEqual({
          minPositionLevel: 30,
          skipWhenStartReached,
          type: 'ORG_MANAGER_CHAIN',
        });
        expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
          '簽核節點的「起點本人已達簽到職等時略過」只能是勾選或不勾選。',
        );
      },
    );

    it('keeps both settings when a call writes them together, so validation reports the pair', async () => {
      const { resolver } = await chainAfter({
        minPositionLevel: 40,
        skipWhenStartReached: true,
        startFrom: CONTINUE_FROM_UNIT,
      });

      expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
        '簽核節點不能同時接續前一段主管鏈又設定「起點本人已達簽到職等時略過」。',
      );
    });

    it('reads both back in the node summary', async () => {
      const continued = await chainAfter({
        minPositionLevel: 40,
        startFrom: CONTINUE_FROM_UNIT,
      });
      const skipping = await chainAfter({
        minPositionLevel: 30,
        skipWhenStartReached: true,
      });
      const skippingFromForm = await chainAfter({
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        startPositionLevel: 20,
      });

      expect(continued.summary).toContain(
        '簽核人=ORG_MANAGER_CHAIN；主管鏈起點=接續關卡 unit 的主管鏈；決策=',
      );
      expect(skipping.summary).toContain(
        '簽核人=ORG_MANAGER_CHAIN；主管鏈起點=發起人；起點本人已達職等門檻時略過此關；決策=',
      );
      expect(skippingFromForm.summary).toContain(
        '簽核人=ORG_MANAGER_CHAIN；主管鏈起點=表單欄位 picked；起始職等=20；起點本人已達職等門檻時略過此關；決策=',
      );
    });

    it('explains both settings and the carry-over exception in the tool schema', () => {
      const description = JSON.stringify(
        WORKFLOW_TOOLSET.find((tool) => tool.name === 'set_user_task_approver')
          ?.inputSchema,
      );

      expect(description).toContain('CHAIN_CONTINUATION');
      expect(description).toContain('skipWhenStartReached');
      expect(description).toContain('只有真的互斥時才不沿用');
    });
  });

  describe('rewriting a chain that already has a start', () => {
    const WITH_START = {
      minPositionLevel: 30,
      startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      startPositionLevel: 20,
      type: 'ORG_MANAGER_CHAIN',
    };

    async function rewriteAs(
      approverResolver: Readonly<Record<string, unknown>>,
      before: Readonly<Record<string, unknown>> = WITH_START,
    ): Promise<unknown> {
      const { nodeId, state } = await stateWithUserTask();
      const withStart = await executeWorkflowTool(
        state,
        'set_user_task_approver',
        { approverResolver: before, nodeId },
        deterministicIds,
      );

      if (!withStart.ok || withStart.kind !== 'mutation') {
        throw new Error('Expected a mutation result');
      }

      const rewritten = await executeWorkflowTool(
        withStart.result.state,
        'set_user_task_approver',
        { approverResolver, nodeId },
        deterministicIds,
      );

      if (!rewritten.ok || rewritten.kind !== 'mutation') {
        throw new Error('Expected a mutation result');
      }

      const node = rewritten.result.state.definition.nodes.find(
        (candidate) => candidate.id === nodeId,
      );

      return node?.type === 'userTask' ? node.data.approverResolver : null;
    }

    it('carries the old start and start level over when the call leaves both keys out', async () => {
      expect(
        await rewriteAs({ minPositionLevel: 40, type: 'ORG_MANAGER_CHAIN' }),
      ).toEqual({ ...WITH_START, minPositionLevel: 40 });
    });

    it('carries only the key the call leaves out', async () => {
      expect(
        await rewriteAs({
          minPositionLevel: 40,
          startPositionLevel: 35,
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 40,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        startPositionLevel: 35,
        type: 'ORG_MANAGER_CHAIN',
      });
    });

    it('resets to the initiator when the call sends an INITIATOR start', async () => {
      expect(
        await rewriteAs({
          minPositionLevel: 30,
          startFrom: { type: 'INITIATOR' },
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 30,
        startFrom: { type: 'INITIATOR' },
        startPositionLevel: 20,
        type: 'ORG_MANAGER_CHAIN',
      });
    });

    it('clears the start when the call sends startFrom null', async () => {
      expect(
        await rewriteAs({
          minPositionLevel: 30,
          startFrom: null,
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 30,
        startPositionLevel: 20,
        type: 'ORG_MANAGER_CHAIN',
      });
    });

    it('clears the start level when the call sends startPositionLevel null', async () => {
      expect(
        await rewriteAs({
          minPositionLevel: 30,
          startPositionLevel: null,
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 30,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        type: 'ORG_MANAGER_CHAIN',
      });
    });

    it('does not carry the start onto another resolver type', async () => {
      expect(
        await rewriteAs({
          baseFromInitiator: true,
          levelsUp: 1,
          type: 'ORG_MANAGER',
        }),
      ).toEqual({
        baseFromInitiator: true,
        levelsUp: 1,
        preferClosestOrgUnit: false,
        type: 'ORG_MANAGER',
      });
    });

    it('does not carry a start onto a chain whose old resolver was another type (control)', async () => {
      expect(
        await rewriteAs(
          { minPositionLevel: 30, type: 'ORG_MANAGER_CHAIN' },
          { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
        ),
      ).toEqual({ minPositionLevel: 30, type: 'ORG_MANAGER_CHAIN' });
    });

    it('still carries the fallback along with the start', async () => {
      expect(
        await rewriteAs(
          { minPositionLevel: 40, type: 'ORG_MANAGER_CHAIN' },
          {
            ...WITH_START,
            fallback: { memberId: 'm9', type: 'DIRECT' },
          },
        ),
      ).toEqual({
        ...WITH_START,
        fallback: { memberId: 'm9', type: 'DIRECT' },
        minPositionLevel: 40,
      });
    });

    describe('with the skip flag and the continuation start', () => {
      const CONTINUE_FROM_UNIT = {
        nodeId: 'unit',
        type: 'CHAIN_CONTINUATION',
      };
      const SKIPPING = {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        startPositionLevel: 20,
        type: 'ORG_MANAGER_CHAIN',
      };
      const CONTINUING = {
        minPositionLevel: 40,
        startFrom: CONTINUE_FROM_UNIT,
        type: 'ORG_MANAGER_CHAIN',
      };

      it('carries the skip flag and the start over when the call leaves both out', async () => {
        expect(
          await rewriteAs(
            { minPositionLevel: 35, type: 'ORG_MANAGER_CHAIN' },
            SKIPPING,
          ),
        ).toEqual({ ...SKIPPING, minPositionLevel: 35 });
      });

      it('carries a continuation start over when the call leaves it out', async () => {
        expect(
          await rewriteAs(
            { minPositionLevel: 45, type: 'ORG_MANAGER_CHAIN' },
            CONTINUING,
          ),
        ).toEqual({ ...CONTINUING, minPositionLevel: 45 });
      });

      it('does not carry the skip flag onto a call that writes a continuation start', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 40,
              startFrom: CONTINUE_FROM_UNIT,
              type: 'ORG_MANAGER_CHAIN',
            },
            SKIPPING,
          ),
        ).toEqual({
          minPositionLevel: 40,
          startFrom: CONTINUE_FROM_UNIT,
          startPositionLevel: 20,
          type: 'ORG_MANAGER_CHAIN',
        });
      });

      it('does not carry a continuation start onto a call that turns the skip flag on', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 40,
              skipWhenStartReached: true,
              type: 'ORG_MANAGER_CHAIN',
            },
            { ...CONTINUING, startPositionLevel: 35 },
          ),
        ).toEqual({
          minPositionLevel: 40,
          skipWhenStartReached: true,
          startPositionLevel: 35,
          type: 'ORG_MANAGER_CHAIN',
        });
      });

      // The reverse controls of the two rules above: the exclusion only
      // applies to a call that really conflicts with what the node holds.
      it('keeps the skip flag when the call only writes another kind of start', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 30,
              startFrom: { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
              type: 'ORG_MANAGER_CHAIN',
            },
            SKIPPING,
          ),
        ).toEqual({
          minPositionLevel: 30,
          skipWhenStartReached: true,
          startFrom: { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
          startPositionLevel: 20,
          type: 'ORG_MANAGER_CHAIN',
        });
        expect(
          await rewriteAs(
            {
              minPositionLevel: 30,
              startFrom: { formPath: 'other', type: 'FORM_MEMBER' },
              type: 'ORG_MANAGER_CHAIN',
            },
            SKIPPING,
          ),
        ).toEqual({
          ...SKIPPING,
          startFrom: { formPath: 'other', type: 'FORM_MEMBER' },
        });
      });

      it('keeps a start that is not a continuation when the call turns the skip flag on', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 30,
              skipWhenStartReached: true,
              type: 'ORG_MANAGER_CHAIN',
            },
            {
              minPositionLevel: 30,
              startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
              type: 'ORG_MANAGER_CHAIN',
            },
          ),
        ).toEqual({
          minPositionLevel: 30,
          skipWhenStartReached: true,
          startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
          type: 'ORG_MANAGER_CHAIN',
        });
      });

      it('keeps a continuation start when the call writes the skip flag as false', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 45,
              skipWhenStartReached: false,
              type: 'ORG_MANAGER_CHAIN',
            },
            CONTINUING,
          ),
        ).toEqual({ ...CONTINUING, minPositionLevel: 45 });
      });

      it.each([false, null])(
        'clears the skip flag when the call writes %p, and keeps the start',
        async (skipWhenStartReached) => {
          expect(
            await rewriteAs(
              {
                minPositionLevel: 30,
                skipWhenStartReached,
                type: 'ORG_MANAGER_CHAIN',
              },
              SKIPPING,
            ),
          ).toEqual({
            minPositionLevel: 30,
            startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
            startPositionLevel: 20,
            type: 'ORG_MANAGER_CHAIN',
          });
        },
      );

      it('keeps the skip flag when the call clears the start', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 30,
              startFrom: null,
              type: 'ORG_MANAGER_CHAIN',
            },
            SKIPPING,
          ),
        ).toEqual({
          minPositionLevel: 30,
          skipWhenStartReached: true,
          startPositionLevel: 20,
          type: 'ORG_MANAGER_CHAIN',
        });
      });

      it('drops a continuation start when the call sends an INITIATOR start', async () => {
        expect(
          await rewriteAs(
            {
              minPositionLevel: 40,
              startFrom: { type: 'INITIATOR' },
              type: 'ORG_MANAGER_CHAIN',
            },
            CONTINUING,
          ),
        ).toEqual({
          minPositionLevel: 40,
          startFrom: { type: 'INITIATOR' },
          type: 'ORG_MANAGER_CHAIN',
        });
      });

      it('does not carry the skip flag onto another resolver type', async () => {
        expect(
          await rewriteAs(
            {
              baseFromInitiator: true,
              levelsUp: 1,
              type: 'ORG_MANAGER',
            },
            SKIPPING,
          ),
        ).toEqual({
          baseFromInitiator: true,
          levelsUp: 1,
          preferClosestOrgUnit: false,
          type: 'ORG_MANAGER',
        });
      });
    });
  });

  describe('as a notify recipient', () => {
    async function recipientsAfter(recipients: unknown): Promise<unknown> {
      const state = initialState();
      const withNotify: WorkflowDesignerState = {
        ...state,
        definition: {
          ...state.definition,
          nodes: [
            ...state.definition.nodes,
            {
              data: {
                action: {
                  channels: ['IN_APP'],
                  recipients: { memberIds: ['m1'], type: 'DIRECT' },
                  type: 'NOTIFY',
                },
                label: '通知',
                triggerMode: 'AND',
              },
              id: 'notify',
              position: { x: 300, y: 320 },
              type: 'serviceTask',
            },
          ],
        },
      };
      const result = await executeWorkflowTool(
        withNotify,
        'set_service_action',
        { action: { recipients, type: 'NOTIFY' }, nodeId: 'notify' },
      );
      const node =
        result.ok && result.kind === 'mutation'
          ? result.result.state.definition.nodes.find(
              (item) => item.id === 'notify',
            )
          : undefined;

      return node?.type === 'serviceTask' && node.data.action.type === 'NOTIFY'
        ? node.data.action.recipients
        : undefined;
    }

    it('keeps a start level, and an INITIATOR start, on a chain recipient', async () => {
      expect(
        await recipientsAfter({
          minPositionLevel: 30,
          startFrom: { type: 'INITIATOR' },
          startPositionLevel: 20,
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 30,
        startFrom: { type: 'INITIATOR' },
        startPositionLevel: 20,
        type: 'ORG_MANAGER_CHAIN',
      });
    });

    it('keeps a stage start as written so the lint can refuse it instead of it starting at the initiator', async () => {
      expect(
        await recipientsAfter({
          minPositionLevel: 30,
          startFrom: { nodeIds: ['a'], type: 'NODE_ACTOR' },
          type: 'ORG_MANAGER_CHAIN',
        }),
      ).toEqual({
        minPositionLevel: 30,
        startFrom: { nodeIds: ['a'], type: 'NODE_ACTOR' },
        type: 'ORG_MANAGER_CHAIN',
      });
    });
  });
});

describe('set_user_task_exclude_node_actors', () => {
  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const added = await executeWorkflowTool(
      initialState(),
      'add_node',
      { nodeType: 'userTask' },
      deterministicIds,
    );

    if (!added.ok || added.kind === 'query') {
      throw new Error('Expected a mutation result');
    }

    const nodeId = added.result.state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state: added.result.state };
  }

  async function run(
    state: WorkflowDesignerState,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      'set_user_task_exclude_node_actors',
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok ? 'Expected a mutation result' : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  function readExcludeNodeActors(state: WorkflowDesignerState): unknown {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return 'excludeNodeActors' in node.data
      ? node.data.excludeNodeActors
      : 'ABSENT';
  }

  it('is exposed as a mutation tool', () => {
    expect(
      WORKFLOW_TOOLSET.find(
        (tool) => tool.name === 'set_user_task_exclude_node_actors',
      )?.kind,
    ).toBe('mutation');
  });

  it('stores the chosen stages and fallback', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, {
      enabled: true,
      nodeId,
      nodeIds: ['task_a', 'task_b'],
      whenEmpty: 'SKIP_NODE',
    });

    expect(readExcludeNodeActors(next)).toEqual({
      nodeIds: ['task_a', 'task_b'],
      whenEmpty: 'SKIP_NODE',
    });
  });

  it('defaults to stopping the flow when whenEmpty is omitted or unknown', async () => {
    const { nodeId, state } = await stateWithUserTask();

    expect(
      readExcludeNodeActors(
        await run(state, { enabled: true, nodeId, nodeIds: ['task_a'] }),
      ),
    ).toEqual({ nodeIds: ['task_a'], whenEmpty: 'FAIL' });
    expect(
      readExcludeNodeActors(
        await run(state, {
          enabled: true,
          nodeId,
          nodeIds: ['task_a'],
          whenEmpty: 'IGNORE',
        }),
      ),
    ).toEqual({ nodeIds: ['task_a'], whenEmpty: 'FAIL' });
  });

  it('drops anything in nodeIds that is not a non-empty string, without throwing', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, {
      enabled: true,
      nodeId,
      nodeIds: ['task_a', 3, '', null],
    });

    expect(readExcludeNodeActors(next)).toEqual({
      nodeIds: ['task_a'],
      whenEmpty: 'FAIL',
    });
  });

  it('keeps an empty stage list so the readiness check can refuse it', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, { enabled: true, nodeId });

    expect(readExcludeNodeActors(next)).toEqual({
      nodeIds: [],
      whenEmpty: 'FAIL',
    });
  });

  it('removes the setting when disabled', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const enabled = await run(state, {
      enabled: true,
      nodeId,
      nodeIds: ['task_a'],
    });
    const disabled = await run(enabled, { enabled: false, nodeId });

    expect(readExcludeNodeActors(disabled)).toBe('ABSENT');
  });

  it('is described in the node snapshot the assistant reads back', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const next = await run(state, {
      enabled: true,
      nodeId,
      nodeIds: ['task_a'],
      whenEmpty: 'FAIL',
    });
    const summary = readWorkflowSnapshot(next).nodes.find(
      (node) => node.id === nodeId,
    )?.summary;

    expect(summary).toContain('不可與前關同一人=task_a（FAIL）');
  });

  it('still reads a snapshot whose raw nodeIds is not a list', async () => {
    const { nodeId, state } = await stateWithUserTask();
    // Raw JSON that was never linted: nodeIds is a string, not an array.
    const broken = {
      ...state,
      definition: {
        ...state.definition,
        nodes: state.definition.nodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  excludeNodeActors: { nodeIds: 'task_a', whenEmpty: 'FAIL' },
                },
              }
            : node,
        ),
      },
    } as unknown as WorkflowDesignerState;

    expect(() => readWorkflowSnapshot(broken)).not.toThrow();
    expect(
      readWorkflowSnapshot(broken).nodes.find((node) => node.id === nodeId)
        ?.summary,
    ).toContain('不可與前關同一人=（FAIL）');
  });
});

describe('set_user_task_exclude_form_members', () => {
  async function run(
    state: WorkflowDesignerState,
    name: string,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(
      state,
      name,
      input,
      deterministicIds,
    );

    if (!result.ok || result.kind === 'query') {
      throw new Error(
        result.ok
          ? 'Expected a mutation result'
          : `Tool failed: ${result.error}`,
      );
    }

    return result.result.state;
  }

  async function stateWithUserTask(): Promise<
    Readonly<{ nodeId: string; state: WorkflowDesignerState }>
  > {
    const state = await run(initialState(), 'add_node', {
      nodeType: 'userTask',
    });
    const nodeId = state.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    if (!nodeId) {
      throw new Error('Expected a user task node');
    }

    return { nodeId, state };
  }

  const readSetting = (state: WorkflowDesignerState): unknown => {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    return node?.type === 'userTask' ? node.data.excludeFormMembers : 'NO NODE';
  };

  it('is exposed as a mutation tool', () => {
    expect(
      WORKFLOW_TOOLSET.find(
        (tool) => tool.name === 'set_user_task_exclude_form_members',
      )?.kind,
    ).toBe('mutation');
  });

  it('stores the fields and fallback, then removes the setting', async () => {
    const { nodeId, state } = await stateWithUserTask();
    const enabled = await run(state, 'set_user_task_exclude_form_members', {
      enabled: true,
      formPaths: ['applicant'],
      nodeId,
      whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
    });

    expect(readSetting(enabled)).toEqual({
      formPaths: ['applicant'],
      whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
    });

    const removed = await run(enabled, 'set_user_task_exclude_form_members', {
      enabled: false,
      nodeId,
    });

    expect(readSetting(removed)).toBeUndefined();
  });

  it.each([undefined, 'INITIATOR_MANAGER'])(
    'takes the default of the designer toggle for whenEmpty %s',
    async (whenEmpty) => {
      const { nodeId, state } = await stateWithUserTask();
      const input = { enabled: true, formPaths: ['applicant'], nodeId };
      const whenEmptyInput = whenEmpty === undefined ? {} : { whenEmpty };
      const continuing: WorkflowDesignerState = {
        ...state,
        definition: {
          ...state.definition,
          nodes: state.definition.nodes.map((node) =>
            node.type === 'userTask'
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    approverResolver: {
                      minPositionLevel: 3,
                      startFrom: { nodeId: 'a', type: 'CHAIN_CONTINUATION' },
                      type: 'ORG_MANAGER_CHAIN',
                    },
                  },
                }
              : node,
          ),
        },
      };
      const settingFrom = async (
        from: WorkflowDesignerState,
      ): Promise<unknown> =>
        readSetting(
          await run(from, 'set_user_task_exclude_form_members', {
            ...input,
            ...whenEmptyInput,
          }),
        );

      await expect(settingFrom(state)).resolves.toEqual({
        formPaths: ['applicant'],
        whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
      });
      await expect(settingFrom(continuing)).resolves.toEqual({
        formPaths: ['applicant'],
        whenEmpty: 'FAIL',
      });
    },
  );
});

describe('set_edge_condition with several values', () => {
  async function runTool(
    state: WorkflowDesignerState,
    name: string,
    input: Readonly<Record<string, unknown>>,
  ): Promise<WorkflowDesignerState> {
    const result = await executeWorkflowTool(state, name, input);

    if (!result.ok || result.kind !== 'mutation') {
      throw new Error(`${name} did not write`);
    }

    return result.result.state;
  }

  it('stores values as a CONTAINS_ANY list', async () => {
    const withForm: WorkflowDesignerState = {
      ...initialState(),
      formSchema: {
        fields: [
          {
            fieldKey: 'tags',
            label: '標籤',
            options: [
              { label: '急件', value: 'urgent' },
              { label: '機密', value: 'secret' },
            ],
            required: false,
            type: 'checkbox',
          },
        ],
        schemaVersion: 1,
      },
    };
    const added = await runTool(withForm, 'add_node', {
      nodeType: 'exclusiveGateway',
    });
    const edgeId =
      added.definition.edges.find((edge) =>
        added.definition.nodes.some(
          (node) => node.id === edge.source && node.type === 'exclusiveGateway',
        ),
      )?.id ?? '';
    const next = await runTool(added, 'set_edge_condition', {
      edgeId,
      fieldKey: 'tags',
      operator: 'CONTAINS_ANY',
      values: ['urgent', 'secret'],
    });

    expect(
      next.definition.edges.find((edge) => edge.id === edgeId)?.data,
    ).toMatchObject({
      conditionOperator: 'CONTAINS_ANY',
      conditionValue: '["urgent","secret"]',
      label: '標籤 包含任一個 急件、機密',
    });
  });

  it('compares an org unit field only with units the directory has', async () => {
    const withForm: WorkflowDesignerState = {
      ...initialState(),
      formSchema: {
        fields: [
          { fieldKey: 'unit', label: '部門', required: false, type: 'org_unit' },
        ],
        schemaVersion: 1,
      },
    };
    const added = await runTool(withForm, 'add_node', {
      nodeType: 'exclusiveGateway',
    });
    const edgeId =
      added.definition.edges.find((edge) =>
        added.definition.nodes.some(
          (node) => node.id === edge.source && node.type === 'exclusiveGateway',
        ),
      )?.id ?? '';
    const units = [
      { id: 'u1', name: '甲部' },
      { id: 'u2', name: '乙部' },
    ];
    const run = (
      input: Readonly<Record<string, unknown>>,
      state: WorkflowDesignerState = added,
      orgUnits: typeof units = units,
    ): ReturnType<typeof executeWorkflowTool> =>
      executeWorkflowTool(
        state,
        'set_edge_condition',
        { edgeId, fieldKey: 'unit', ...input },
        {
          directory: {
            listOrgUnits: async () => orgUnits,
            listPositions: async () => [],
            searchMembers: async () => [],
          },
        },
      );
    const stored = await run({
      operator: 'CONTAINS_ANY',
      values: ['u1', 'u2'],
    });

    expect(
      stored.ok && stored.kind === 'mutation'
        ? stored.result.state.definition.edges.find(({ id }) => id === edgeId)
            ?.data
        : null,
    ).toMatchObject({
      conditionValue: '["u1","u2"]',
      label: '部門 屬於任一個 甲部、乙部',
    });

    const refused = await Promise.all([
      run({ operator: 'CONTAINS_ANY', values: ['u1', '丙部'] }),
      run({ operator: 'EQUALS', value: '甲部' }),
      // A list is not one id: stored as text it would never match.
      run({ operator: 'EQUALS', value: '["u1"]' }),
    ]);

    refused.forEach((result) => {
      expect(result).toMatchObject({
        error: expect.stringContaining('找不到這個組織'),
        ok: false,
      });
    });

    const compared =
      stored.ok && stored.kind === 'mutation' ? stored.result.state : added;

    // u1 has been retired since: changing only the operator would keep it.
    expect(
      await run({ operator: 'EQUALS' }, compared, units.slice(1)),
    ).toMatchObject({
      error: expect.stringContaining('找不到這個組織：u1'),
      ok: false,
    });
    expect(await run({ operator: 'EQUALS' }, compared)).toMatchObject({
      ok: true,
    });
    expect(
      await run({ operator: 'EQUALS', value: 'u1' }, added, []),
    ).toMatchObject({
      error: expect.stringContaining('組織清單是空的'),
      ok: false,
    });
    expect(await run({ operator: 'IS_FILLED' }, compared, [])).toMatchObject({
      ok: true,
    });
  });
});
