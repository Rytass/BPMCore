import {
  hasCompleteEdgeCondition,
  readFallbackWorkflowDefinition,
  readWorkflowDefinitionIssue,
} from './workflow-graph';
import {
  ApproverResolver,
  DecisionPolicy,
  NotifyWebhookTarget,
  ServiceAction,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowEdgeConditionOperator,
  WorkflowEdgeData,
} from './workflow';
import {
  WorkflowCommandOptions,
  WorkflowDesignerState,
  applyWorkflowCommand,
  applyWorkflowMacroCommand,
} from './workflow-command';

function deterministicEdgeIds(): WorkflowCommandOptions {
  let counter = 0;

  return {
    createEdgeId: (source, target): string =>
      `edge_${source}_${target}_${(counter += 1)}`,
  };
}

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

describe('applyWorkflowCommand', () => {
  it('adds a user task between start and end, flagging layout', () => {
    const result = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    );

    expect(result.changed).toBe(true);
    expect(result.effects.layout).toBe(true);
    expect(
      result.state.definition.nodes.some((node) => node.type === 'userTask'),
    ).toBe(true);
    // start -> userTask -> end
    expect(result.state.definition.edges).toHaveLength(2);
  });

  it('only node inserts and autoLayout request a relayout', () => {
    const base = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    );

    // addNode positions the new node -> relayout.
    expect(base.effects.layout).toBe(true);

    // Connecting already-positioned nodes preserves manual layout.
    expect(
      applyWorkflowCommand(base.state, {
        source: 'start',
        target: 'end',
        type: 'connectEdge',
      }).effects.layout,
    ).toBe(false);

    // autoLayout is the explicit tidy step.
    expect(
      applyWorkflowCommand(base.state, { type: 'autoLayout' }).effects.layout,
    ).toBe(true);
  });

  it('rejects an invalid connection (end node cannot be a source)', () => {
    const result = applyWorkflowCommand(initialState(), {
      source: 'end',
      target: 'start',
      type: 'connectEdge',
    });

    expect(result.changed).toBe(false);
    expect(result.error).toContain('無法連線');
  });

  it('refuses to delete the start node', () => {
    const result = applyWorkflowCommand(initialState(), {
      nodeId: 'start',
      type: 'deleteNode',
    });

    expect(result.changed).toBe(false);
    expect(result.error).toContain('無法刪除');
  });

  it('takes a deleted stage out of the stages others may be moved to', () => {
    const add = { nodeType: 'userTask', type: 'addNode' } as const;
    const options = deterministicEdgeIds();
    const withStages = [add, add, add].reduce(
      (state, command) => applyWorkflowCommand(state, command, options).state,
      initialState(),
    );
    const [first, second, third] = withStages.definition.nodes
      .filter(({ type }) => type === 'userTask')
      .map(({ id }) => id);
    const targetsAfterDelete = (
      targetNodeIds: readonly string[],
    ): readonly string[] | undefined => {
      const { state } = applyWorkflowCommand(
        {
          ...withStages,
          definition: {
            ...withStages.definition,
            nodes: withStages.definition.nodes.map((node) =>
              node.type === 'userTask' && node.id === first
                ? {
                    ...node,
                    data: { ...node.data, stageMove: { targetNodeIds } },
                  }
                : node,
            ),
          },
        },
        { nodeId: second, type: 'deleteNode' },
      );
      const kept = state.definition.nodes.find(({ id }) => id === first);

      return kept?.type === 'userTask'
        ? kept.data.stageMove?.targetNodeIds
        : [];
    };

    expect(targetsAfterDelete([second, third])).toEqual([third]);
    expect(targetsAfterDelete([third])).toEqual([third]);
    expect(targetsAfterDelete([second])).toBeUndefined();
    // A hand-written draft without the list.
    expect(
      targetsAfterDelete(undefined as unknown as readonly string[]),
    ).toBeUndefined();
  });

  describe('a second end node', () => {
    const run = (
      state: WorkflowDesignerState,
      ...commands: readonly Parameters<typeof applyWorkflowCommand>[1][]
    ): ReturnType<typeof applyWorkflowCommand> => {
      const options = deterministicEdgeIds();

      return commands.reduce(
        (result, command) =>
          applyWorkflowCommand(result.state, command, options),
        applyWorkflowCommand(state, { type: 'autoLayout' }),
      );
    };
    const withGateway = (): WorkflowDesignerState =>
      run(initialState(), {
        nodeType: 'exclusiveGateway',
        type: 'addNode',
      }).state;

    it('opens a new branch from a gateway and asks for its condition', () => {
      const { error, state } = run(withGateway(), {
        anchor: { afterNodeId: 'exclusiveGateway_1' },
        nodeType: 'endEvent',
        type: 'addNode',
      });
      const branch = state.definition.edges.find(
        (edge) => edge.target === 'endEvent_1',
      );

      expect(error).toBeNull();
      expect(branch?.source).toBe('exclusiveGateway_1');
      expect(state.editingEdgeId).toBe(branch?.id);
      expect(
        state.definition.nodes.find((node) => node.id === 'endEvent_1')?.data,
      ).toMatchObject({ endState: 'REJECTED', label: '結束' });
      expect(
        state.definition.edges.some(
          (edge) =>
            edge.source === 'exclusiveGateway_1' && edge.target === 'end',
        ),
      ).toBe(true);
    });

    it('does the same right after the gateway is added', () => {
      const added = withGateway();

      // The gateway's only branch is what is selected at that point.
      expect(added.selectedEdgeIds).toHaveLength(1);

      const { state } = run(added, { nodeType: 'endEvent', type: 'addNode' });

      expect(
        state.definition.edges
          .filter((edge) => edge.source === 'exclusiveGateway_1')
          .map((edge) => edge.target),
      ).toEqual(['end', 'endEvent_1']);
    });

    it('refuses an end that would run beside or cut off the next stage', () => {
      const linear = run(initialState(), {
        nodeType: 'userTask',
        type: 'addNode',
      }).state;
      const incoming = linear.definition.edges.find(
        (edge) => edge.target === 'userTask_1',
      );

      [{ afterNodeId: 'userTask_1' }, { edgeId: incoming?.id ?? '' }].forEach(
        (anchor) => {
          const result = run(linear, {
            anchor,
            nodeType: 'endEvent',
            type: 'addNode',
          });

          expect(result.error).toContain('條件分流');
          expect(result.state.definition).toEqual(linear.definition);
        },
      );
    });

    it('turns a branch to the new end, keeping its condition', () => {
      const branched = run(
        withGateway(),
        {
          anchor: { afterNodeId: 'exclusiveGateway_1' },
          nodeType: 'endEvent',
          type: 'addNode',
        },
      ).state;
      const branch = branched.definition.edges.find(
        (edge) => edge.target === 'endEvent_1',
      );
      const joined = run(branched, {
        source: 'exclusiveGateway_1',
        target: 'end',
        type: 'connectEdge',
      }).state;
      const extra = joined.definition.edges.at(-1);
      const { state } = run(joined, {
        anchor: { edgeId: extra?.id ?? '' },
        nodeType: 'endEvent',
        type: 'addNode',
      });

      expect(
        state.definition.edges.find((edge) => edge.id === extra?.id),
      ).toEqual({ ...extra, target: 'endEvent_2' });
      expect(state.definition.edges).toContainEqual(branch);
    });

    it('can delete an extra end but never the last one', () => {
      const two = run(withGateway(), {
        anchor: { afterNodeId: 'exclusiveGateway_1' },
        nodeType: 'endEvent',
        type: 'addNode',
      }).state;
      const one = run(two, { nodeId: 'endEvent_1', type: 'deleteNode' });

      expect(one.changed).toBe(true);
      expect(
        run(one.state, { nodeId: 'end', type: 'deleteNode' }).error,
      ).toContain('無法刪除');
    });
  });

  it('sets a user task approver and resets the decision policy to SINGLE', () => {
    const withNode = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const nodeId = withNode.definition.nodes.find(
      (node) => node.type === 'userTask',
    )?.id;

    const result = applyWorkflowCommand(withNode, {
      approverResolver: { positionId: 'pos-1', type: 'POSITION' },
      nodeId: nodeId ?? '',
      type: 'setUserTaskApprover',
    });
    const updated = result.state.definition.nodes.find(
      (node) => node.id === nodeId,
    );

    expect(updated?.type).toBe('userTask');

    if (updated?.type === 'userTask') {
      expect(updated.data.approverResolver).toEqual({
        positionId: 'pos-1',
        type: 'POSITION',
      });
      expect(updated.data.decisionPolicy).toEqual({ type: 'SINGLE' });
    }
  });

  it('reports a validation issue for an unconfigured DIRECT approver', () => {
    const withNode = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const nodeId =
      withNode.definition.nodes.find((node) => node.type === 'userTask')?.id ??
      '';

    const result = applyWorkflowCommand(withNode, {
      approverResolver: { memberIds: [], type: 'DIRECT' },
      nodeId,
      type: 'setUserTaskApprover',
    });

    expect(result.issue).toBe('簽核節點需要指定簽核會員。');
  });

  it('compiles an edge condition against the bound form schema', () => {
    // Build: start -> gateway -> end, then condition the gateway output.
    const base = applyWorkflowCommand(
      {
        ...initialState(),
        formSchema: {
          fields: [
            {
              fieldKey: 'amount',
              label: '金額',
              required: true,
              type: 'money',
            },
          ],
          schemaVersion: 1,
        },
      },
      { nodeType: 'exclusiveGateway', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const gatewayOutEdge = base.definition.edges.find((edge) =>
      base.definition.nodes.some(
        (node) =>
          node.id === edge.source && node.type === 'exclusiveGateway',
      ),
    );

    const result = applyWorkflowCommand(base, {
      edgeId: gatewayOutEdge?.id ?? '',
      fieldKey: 'amount',
      operator: 'GREATER_THAN',
      type: 'setEdgeCondition',
      value: '1000',
    });
    const updatedEdge = result.state.definition.edges.find(
      (edge) => edge.id === gatewayOutEdge?.id,
    );

    expect(updatedEdge?.data.condition).toBe(
      'has(form.amount) && (form.amount != null && (form.amount != "" && form.amount > 1000))',
    );
    expect(updatedEdge?.data.isDefault).toBe(false);
  });

  it('compiles a multiple-selection condition to list semantics and labels it 包含', () => {
    const base = applyWorkflowCommand(
      {
        ...initialState(),
        formSchema: {
          fields: [
            {
              fieldKey: 'tags',
              label: '標籤',
              options: [
                { label: '急件', value: 'urgent' },
                { label: '一般', value: 'normal' },
              ],
              required: false,
              type: 'checkbox',
            },
          ],
          schemaVersion: 1,
        },
      },
      { nodeType: 'exclusiveGateway', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const gatewayOutEdge = base.definition.edges.find((edge) =>
      base.definition.nodes.some(
        (node) => node.id === edge.source && node.type === 'exclusiveGateway',
      ),
    );

    const result = applyWorkflowCommand(base, {
      edgeId: gatewayOutEdge?.id ?? '',
      fieldKey: 'tags',
      operator: 'EQUALS',
      type: 'setEdgeCondition',
      value: 'urgent',
    });
    const updatedEdge = result.state.definition.edges.find(
      (edge) => edge.id === gatewayOutEdge?.id,
    );

    expect(updatedEdge?.data.condition).toBe(
      'has(form.tags) && (form.tags != null && "urgent" in form.tags)',
    );
    expect(updatedEdge?.data.conditionOperator).toBe('EQUALS');
    expect(updatedEdge?.data.label).toBe('標籤 包含 急件');
  });

  describe('CONTAINS_ANY (包含任一個)', () => {
    const base = applyWorkflowCommand(
      {
        ...initialState(),
        formSchema: {
          fields: [
            {
              fieldKey: 'tags',
              label: '標籤',
              options: [
                { label: '急件', value: 'urgent' },
                { label: '一般', value: 'normal' },
                { label: '機密', value: 'secret' },
              ],
              required: false,
              type: 'checkbox',
            },
            { fieldKey: 'note', label: '備註', required: false, type: 'text' },
            {
              fieldKey: 'dept',
              label: '部門',
              options: [
                { label: '己', value: 'X' },
                { label: '甲', value: 'A' },
                { label: '乙', value: 'B' },
              ],
              required: false,
              type: 'select',
            },
            {
              fieldKey: 'unit',
              label: '承辦部門',
              required: false,
              type: 'org_unit',
            },
          ],
          schemaVersion: 1,
        },
      },
      { nodeType: 'exclusiveGateway', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const edgeId =
      base.definition.edges.find((edge) =>
        base.definition.nodes.some(
          (node) => node.id === edge.source && node.type === 'exclusiveGateway',
        ),
      )?.id ?? '';
    const set = (
      state: WorkflowDesignerState,
      change: Readonly<{
        fieldKey?: string;
        operator?: WorkflowEdgeConditionOperator;
        value?: string | null;
      }>,
    ): WorkflowDesignerState =>
      applyWorkflowCommand(state, {
        edgeId,
        type: 'setEdgeCondition',
        ...change,
      }).state;
    const dataOf = (
      state: WorkflowDesignerState,
    ): WorkflowEdgeData | undefined =>
      state.definition.edges.find((edge) => edge.id === edgeId)?.data;

    it('compiles to one test per option and names them all', () => {
      expect(
        dataOf(
          set(base, {
            fieldKey: 'tags',
            operator: 'CONTAINS_ANY',
            value: '["urgent","gone","secret"]',
          }),
        ),
      ).toMatchObject({
        condition:
          'has(form.tags) && (form.tags != null && (form.tags != "" && ("urgent" in form.tags || "secret" in form.tags)))',
        conditionOperator: 'CONTAINS_ANY',
        conditionValue: '["urgent","secret"]',
        label: '標籤 包含任一個 急件、機密',
      });
    });

    it('stays unfinished until an option is picked', () => {
      const data = dataOf(
        set(base, { fieldKey: 'tags', operator: 'CONTAINS_ANY', value: null }),
      );

      expect(data?.condition).toBeUndefined();
      expect(data?.conditionValue).toBeUndefined();
      expect(hasCompleteEdgeCondition(data ?? {})).toBe(false);
    });

    it('keeps the option when switching to and from 包含, whose stored text is unchanged', () => {
      const single = set(base, {
        fieldKey: 'tags',
        operator: 'EQUALS',
        value: 'normal',
      });
      const any = set(single, { operator: 'CONTAINS_ANY', value: null });
      const back = set(any, { operator: 'EQUALS', value: null });

      expect(dataOf(any)?.conditionValue).toBe('["normal"]');
      expect(dataOf(single)).toMatchObject({
        condition:
          'has(form.tags) && (form.tags != null && "normal" in form.tags)',
        conditionValue: 'normal',
        label: '標籤 包含 一般',
      });
      expect(dataOf(back)).toEqual(dataOf(single));
    });

    it('compares an org unit field with unit ids, named for the label only', () => {
      const state = applyWorkflowCommand(base, {
        edgeId,
        fieldKey: 'unit',
        operator: 'CONTAINS_ANY',
        type: 'setEdgeCondition',
        valueOptions: [{ id: 'u1', name: '甲部' }],
        values: ['u1', 'u2'],
      }).state;

      expect(dataOf(state)).toMatchObject({
        condition:
          'has(form.unit) && (form.unit != null && form.unit in ["u1","u2"])',
        conditionOperator: 'CONTAINS_ANY',
        conditionValue: '["u1","u2"]',
        label: '承辦部門 屬於任一個 甲部、找不到的組織',
      });
      expect(dataOf(set(state, { operator: 'EQUALS' }))).toMatchObject({
        condition: 'has(form.unit) && (form.unit != null && form.unit == "u1")',
        conditionValue: 'u1',
      });
    });

    it('does not carry a value into or out of an org unit field', () => {
      const typed = set(base, {
        fieldKey: 'note',
        operator: 'EQUALS',
        value: 'x',
      });
      const picked = set(base, {
        fieldKey: 'unit',
        operator: 'EQUALS',
        value: 'u1',
      });

      expect(dataOf(typed)?.conditionValue).toBe('x');
      [
        set(typed, { fieldKey: 'unit' }),
        set(picked, { fieldKey: 'note' }),
        // The org unit field was deleted from the form in between.
        set(
          {
            ...picked,
            formSchema: {
              fields: (picked.formSchema?.fields ?? []).filter(
                ({ fieldKey }) => fieldKey !== 'unit',
              ),
              schemaVersion: 1,
            },
          },
          { fieldKey: 'note' },
        ),
      ].forEach((state) => {
        expect(dataOf(state)?.conditionValue).toBeUndefined();
        expect(hasCompleteEdgeCondition(dataOf(state) ?? {})).toBe(false);
      });
    });

    it.each([
      ['an org unit field and another operator', { fieldKey: 'unit', operator: 'EQUALS', values: ['u1', 'u2'] }],
      ['a text field', { fieldKey: 'note', operator: 'CONTAINS_ANY', values: ['a', 'b'] }],
      ['a text field given one value', { fieldKey: 'note', operator: 'CONTAINS_ANY', value: 'a' }],
      ['a single select', { fieldKey: 'dept', operator: 'CONTAINS_ANY', values: ['A', 'B'] }],
      ['another operator', { fieldKey: 'tags', operator: 'EQUALS', values: ['secret'] }],
      ['no operator', { fieldKey: 'tags', values: ['normal', 'secret'] }],
      ['an unknown option', { fieldKey: 'tags', operator: 'CONTAINS_ANY', values: ['urgent', 'gone'] }],
    ] as const)('refuses a list with %s instead of storing another condition', (_name, change) => {
      const result = applyWorkflowCommand(base, {
        edgeId,
        type: 'setEdgeCondition',
        ...change,
      });

      expect(result.changed).toBe(false);
      expect(result.error).toBeTruthy();
      expect(result.state.definition).toBe(base.definition);
    });
  });
});

describe('applyWorkflowMacroCommand', () => {
  it('insertApprovalStep adds a user task and sets its approver in one call', () => {
    const result = applyWorkflowMacroCommand(
      initialState(),
      {
        approverResolver: { memberIds: ['m-1'], type: 'DIRECT' },
        label: '部門簽核',
        type: 'insertApprovalStep',
      },
      deterministicEdgeIds(),
    );
    const userTask = result.state.definition.nodes.find(
      (node) => node.type === 'userTask',
    );

    expect(result.changed).toBe(true);
    expect(userTask?.data.label).toBe('部門簽核');

    if (userTask?.type === 'userTask') {
      expect(userTask.data.approverResolver).toEqual({
        memberIds: ['m-1'],
        type: 'DIRECT',
      });
    }
  });
});

describe('readWorkflowDefinitionIssue — exclusive gateway default path', () => {
  /** `'absent'` leaves `direction` out, as a definition that skipped the type would. */
  type DirectionInput = 'absent' | 'join' | 'merge' | 'split';

  function gatewayDefinition(
    edges: WorkflowDefinition['edges'],
    direction: DirectionInput = 'split',
  ): WorkflowDefinition {
    return {
      edges,
      meta: { schemaVersion: 1 },
      nodes: [
        { data: { label: '開始' }, id: 'start', position: { x: 0, y: 0 }, type: 'startEvent' },
        {
          data: {
            ...(direction === 'absent' ? {} : { direction }),
            label: '分流',
            triggerMode: 'AND',
          },
          id: 'gw',
          position: { x: 0, y: 0 },
          type: 'exclusiveGateway',
        } as unknown as WorkflowDefinition['nodes'][number],
        {
          data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
          id: 'end',
          position: { x: 0, y: 0 },
          type: 'endEvent',
        },
      ],
    };
  }

  it('flags a gateway whose outputs all have conditions but no "其他情況" default', () => {
    const issue = readWorkflowDefinitionIssue(
      gatewayDefinition([
        { data: {}, id: 'e0', source: 'start', target: 'gw' },
        {
          data: { condition: 'form.amount > 100000', label: '金額>10萬' },
          id: 'e1',
          source: 'gw',
          target: 'end',
        },
      ]),
    );

    expect(issue).toContain('其他情況');
  });

  it('passes once one output edge is the default path', () => {
    const issue = readWorkflowDefinitionIssue(
      gatewayDefinition([
        { data: {}, id: 'e0', source: 'start', target: 'gw' },
        {
          data: { condition: 'form.amount > 100000', label: '金額>10萬' },
          id: 'e1',
          source: 'gw',
          target: 'end',
        },
        {
          data: { isDefault: true, label: '其他情況' },
          id: 'e2',
          source: 'gw',
          target: 'end',
        },
      ]),
    );

    expect(issue).toBeNull();
  });

  const MISSING_CONDITION_ISSUE = '條件分流的每條輸出連線都需要先設定條件。';
  const MISSING_DEFAULT_ISSUE =
    '條件分流需要保留一條「其他情況」預設路徑（用 set_edge_default 將其中一條輸出連線設為預設）。';

  it.each<
    readonly [
      string,
      string,
      DirectionInput,
      readonly WorkflowEdgeData[],
      string | null,
    ]
  >([
    ['S1', 'join, one edge with no condition', 'join', [{}], null],
    [
      'S2',
      'missing direction, one edge with no condition',
      'absent',
      [{}],
      null,
    ],
    [
      'S3',
      "unknown direction 'merge', one edge with no condition",
      'merge',
      [{}],
      null,
    ],
    [
      'S4',
      'join, two edges with no condition',
      'join',
      [{}, {}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'S5',
      'join, one edge with a condition and one with none',
      'join',
      [{ condition: 'form.amount > 100' }, {}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'S6',
      'missing direction, two edges with no condition',
      'absent',
      [{}, {}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'S7',
      "unknown direction 'merge', two edges with no condition",
      'merge',
      [{}, {}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'S8',
      'split, one edge with no condition',
      'split',
      [{}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'S9',
      'join, one edge with a condition and no default',
      'join',
      [{ condition: 'form.amount > 100' }],
      MISSING_DEFAULT_ISSUE,
    ],
    [
      'S10',
      'join, one edge that is the default',
      'join',
      [{ isDefault: true }],
      null,
    ],
    [
      'S11',
      'join, one edge that carries only a condition value',
      'join',
      [{ conditionValue: '100' }],
      MISSING_CONDITION_ISSUE,
    ],
  ])('%s — %s', (_id, _name, direction, outgoing, expected) => {
    expect(
      readWorkflowDefinitionIssue(
        gatewayDefinition(
          [
            { data: {}, id: 'e0', source: 'start', target: 'gw' },
            ...outgoing.map((data, index): WorkflowEdge => ({
              data,
              id: `e${index + 1}`,
              source: 'gw',
              target: 'end',
            })),
          ],
          direction,
        ),
      ),
    ).toBe(expected);
  });

  it('passes a split and join diamond: the split keeps its condition and default, the join has one plain outgoing edge', () => {
    const userTask = (id: string): WorkflowDefinition['nodes'][number] => ({
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: false,
        approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
        decisionPolicy: { type: 'SINGLE' },
        label: id,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
      },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    });
    const gateway = (
      id: string,
      direction: 'join' | 'split',
    ): WorkflowDefinition['nodes'][number] =>
      ({
        data: { direction, label: id, triggerMode: 'AND' },
        id,
        position: { x: 0, y: 0 },
        type: 'exclusiveGateway',
      }) as unknown as WorkflowDefinition['nodes'][number];
    const link = (
      source: string,
      target: string,
      data: WorkflowEdgeData = {},
    ): WorkflowEdge => ({
      data,
      id: `${source}-${target}`,
      source,
      target,
    });

    const definition: WorkflowDefinition = {
      edges: [
        link('start', 'split'),
        link('split', 'taskA', { condition: 'form.amount > 100000' }),
        link('split', 'taskB', { isDefault: true }),
        link('taskA', 'join'),
        link('taskB', 'join'),
        link('join', 'end'),
      ],
      meta: { schemaVersion: 1 },
      nodes: [
        {
          data: { label: '開始' },
          id: 'start',
          position: { x: 0, y: 0 },
          type: 'startEvent',
        },
        gateway('split', 'split'),
        userTask('taskA'),
        userTask('taskB'),
        gateway('join', 'join'),
        {
          data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
          id: 'end',
          position: { x: 0, y: 0 },
          type: 'endEvent',
        },
      ],
    };

    expect(readWorkflowDefinitionIssue(definition)).toBeNull();
  });
});

describe('user task return and SLA commands', () => {
  function stateWithUserTask(): WorkflowDesignerState {
    const added = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    );

    return added.state;
  }

  function readUserTaskNode(
    state: WorkflowDesignerState,
  ): Extract<WorkflowDefinition['nodes'][number], { type: 'userTask' }> {
    const node = state.definition.nodes.find(
      (candidate) => candidate.type === 'userTask',
    );

    if (node?.type !== 'userTask') {
      throw new Error('Expected a user task node');
    }

    return node;
  }

  it('defaults a new user task to not requiring a return comment', () => {
    expect(
      readUserTaskNode(stateWithUserTask()).data.returnBehavior.requireComment,
    ).toBe(false);
  });

  it('turns the return comment requirement on without touching other return settings', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const result = applyWorkflowCommand(state, {
      nodeId,
      requireComment: true,
      type: 'setUserTaskReturnRequireComment',
    });

    expect(readUserTaskNode(result.state).data.returnBehavior).toEqual({
      allowReturn: true,
      allowedTargets: 'INITIATOR',
      requireComment: true,
      resubmitStrategy: 'RESTART',
    });
  });

  it('leaves a new user task without the approval comment requirement', () => {
    expect(readUserTaskNode(stateWithUserTask()).data).not.toHaveProperty(
      'requireApprovalComment',
    );
  });

  it('turns the approval comment requirement on and keeps every other setting', () => {
    const state = stateWithUserTask();
    const before = readUserTaskNode(state);
    const result = applyWorkflowCommand(state, {
      nodeId: before.id,
      requireApprovalComment: true,
      type: 'setUserTaskRequireApprovalComment',
    });

    expect(readUserTaskNode(result.state).data).toEqual({
      ...before.data,
      requireApprovalComment: true,
    });
  });

  it('drops the key when the approval comment requirement is turned back off', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const on = applyWorkflowCommand(state, {
      nodeId,
      requireApprovalComment: true,
      type: 'setUserTaskRequireApprovalComment',
    });
    const off = applyWorkflowCommand(on.state, {
      nodeId,
      requireApprovalComment: false,
      type: 'setUserTaskRequireApprovalComment',
    });

    expect(readUserTaskNode(off.state).data).not.toHaveProperty(
      'requireApprovalComment',
    );
    expect(readUserTaskNode(off.state).data).toEqual(
      readUserTaskNode(state).data,
    );
  });

  it('keeps the approval comment requirement when other node settings change', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const on = applyWorkflowCommand(state, {
      nodeId,
      requireApprovalComment: true,
      type: 'setUserTaskRequireApprovalComment',
    });
    const afterReturn = applyWorkflowCommand(on.state, {
      nodeId,
      requireComment: true,
      type: 'setUserTaskReturnRequireComment',
    });
    const afterSla = applyWorkflowCommand(afterReturn.state, {
      nodeId,
      sla: { duration: 'P1D', onTimeout: 'REMIND' },
      type: 'setUserTaskSla',
    });
    const afterExclude = applyWorkflowCommand(afterSla.state, {
      excludeInitiator: { whenEmpty: 'FAIL' },
      nodeId,
      type: 'setUserTaskExcludeInitiator',
    });

    expect(readUserTaskNode(afterExclude.state).data).toMatchObject({
      requireApprovalComment: true,
    });
  });

  it('changes where a return goes without touching other return settings', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const result = applyWorkflowCommand(state, {
      allowedTargets: 'ANY',
      nodeId,
      type: 'setUserTaskReturnAllowedTargets',
    });

    expect(readUserTaskNode(result.state).data.returnBehavior).toEqual({
      allowReturn: true,
      allowedTargets: 'ANY',
      requireComment: false,
      resubmitStrategy: 'RESTART',
    });
  });

  it('keeps returnToLastApprovedStage when other return settings change', () => {
    const base = stateWithUserTask();
    const nodeId = readUserTaskNode(base).id;
    const state: WorkflowDesignerState = {
      ...base,
      definition: {
        ...base.definition,
        nodes: base.definition.nodes.map((node) =>
          node.id === nodeId && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  returnBehavior: {
                    ...node.data.returnBehavior,
                    allowedTargets: 'PREVIOUS' as const,
                    returnToLastApprovedStage: true,
                  },
                },
              }
            : node,
        ),
      },
    };
    const afterTargets = applyWorkflowCommand(state, {
      allowedTargets: 'ANY',
      nodeId,
      type: 'setUserTaskReturnAllowedTargets',
    });
    const afterStrategy = applyWorkflowCommand(afterTargets.state, {
      nodeId,
      resubmitStrategy: 'FROM_RETURN_POINT',
      type: 'setUserTaskReturnResubmitStrategy',
    });
    const afterComment = applyWorkflowCommand(afterStrategy.state, {
      nodeId,
      requireComment: true,
      type: 'setUserTaskReturnRequireComment',
    });
    const afterAllowReturn = applyWorkflowCommand(afterComment.state, {
      allowReturn: false,
      nodeId,
      type: 'setUserTaskAllowReturn',
    });

    expect(
      readUserTaskNode(afterAllowReturn.state).data.returnBehavior,
    ).toEqual({
      allowReturn: false,
      allowedTargets: 'ANY',
      requireComment: true,
      resubmitStrategy: 'FROM_RETURN_POINT',
      returnToLastApprovedStage: true,
    });
  });

  it('sets and clears the node SLA, dropping the key when removed', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const withSla = applyWorkflowCommand(state, {
      nodeId,
      sla: { calendar: 'BUSINESS_DAY', duration: 'P2D', onTimeout: 'REMIND' },
      type: 'setUserTaskSla',
    });

    expect(readUserTaskNode(withSla.state).data.sla).toEqual({
      calendar: 'BUSINESS_DAY',
      duration: 'P2D',
      onTimeout: 'REMIND',
    });

    const withoutSla = applyWorkflowCommand(withSla.state, {
      nodeId,
      sla: null,
      type: 'setUserTaskSla',
    });

    expect('sla' in readUserTaskNode(withoutSla.state).data).toBe(false);
  });

  it('stores the initiator exclusion, changes its fallback and drops the key when removed', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;

    expect('excludeInitiator' in readUserTaskNode(state).data).toBe(false);

    const enabled = applyWorkflowCommand(state, {
      excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
      nodeId,
      type: 'setUserTaskExcludeInitiator',
    });

    expect(readUserTaskNode(enabled.state).data.excludeInitiator).toEqual({
      whenEmpty: 'INITIATOR_MANAGER',
    });

    const changed = applyWorkflowCommand(enabled.state, {
      excludeInitiator: { whenEmpty: 'SKIP_NODE' },
      nodeId,
      type: 'setUserTaskExcludeInitiator',
    });

    expect(readUserTaskNode(changed.state).data.excludeInitiator).toEqual({
      whenEmpty: 'SKIP_NODE',
    });

    const removed = applyWorkflowCommand(changed.state, {
      excludeInitiator: null,
      nodeId,
      type: 'setUserTaskExcludeInitiator',
    });

    expect('excludeInitiator' in readUserTaskNode(removed.state).data).toBe(
      false,
    );
  });

  it('rejects the initiator exclusion on a node that is not a user task', () => {
    const result = applyWorkflowCommand(initialState(), {
      excludeInitiator: { whenEmpty: 'FAIL' },
      nodeId: 'start',
      type: 'setUserTaskExcludeInitiator',
    });

    expect(result.error).not.toBeNull();
    expect(result.changed).toBe(false);
  });

  it('stores the earlier-stage exclusion, changes it and drops the key when removed', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;

    expect('excludeNodeActors' in readUserTaskNode(state).data).toBe(false);

    const enabled = applyWorkflowCommand(state, {
      excludeNodeActors: { nodeIds: ['task_a'], whenEmpty: 'FAIL' },
      nodeId,
      type: 'setUserTaskExcludeNodeActors',
    });

    expect(readUserTaskNode(enabled.state).data.excludeNodeActors).toEqual({
      nodeIds: ['task_a'],
      whenEmpty: 'FAIL',
    });

    const changed = applyWorkflowCommand(enabled.state, {
      excludeNodeActors: {
        nodeIds: ['task_a', 'task_b'],
        whenEmpty: 'INITIATOR_MANAGER',
      },
      nodeId,
      type: 'setUserTaskExcludeNodeActors',
    });

    expect(readUserTaskNode(changed.state).data.excludeNodeActors).toEqual({
      nodeIds: ['task_a', 'task_b'],
      whenEmpty: 'INITIATOR_MANAGER',
    });

    const removed = applyWorkflowCommand(changed.state, {
      excludeNodeActors: null,
      nodeId,
      type: 'setUserTaskExcludeNodeActors',
    });

    expect('excludeNodeActors' in readUserTaskNode(removed.state).data).toBe(
      false,
    );
  });

  it('keeps the earlier-stage exclusion and the initiator exclusion independent of each other and of other settings', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const withBoth = applyWorkflowCommand(
      applyWorkflowCommand(state, {
        excludeInitiator: { whenEmpty: 'SKIP_NODE' },
        nodeId,
        type: 'setUserTaskExcludeInitiator',
      }).state,
      {
        excludeNodeActors: { nodeIds: ['task_a'], whenEmpty: 'FAIL' },
        nodeId,
        type: 'setUserTaskExcludeNodeActors',
      },
    );
    const afterOptions = applyWorkflowCommand(withBoth.state, {
      allowReject: false,
      nodeId,
      type: 'setUserTaskOptions',
    });
    const withoutInitiator = applyWorkflowCommand(afterOptions.state, {
      excludeInitiator: null,
      nodeId,
      type: 'setUserTaskExcludeInitiator',
    });

    expect(readUserTaskNode(afterOptions.state).data).toMatchObject({
      allowReject: false,
      excludeInitiator: { whenEmpty: 'SKIP_NODE' },
      excludeNodeActors: { nodeIds: ['task_a'], whenEmpty: 'FAIL' },
    });
    expect(readUserTaskNode(withoutInitiator.state).data).toMatchObject({
      excludeNodeActors: { nodeIds: ['task_a'], whenEmpty: 'FAIL' },
    });
    expect('excludeInitiator' in readUserTaskNode(withoutInitiator.state).data).toBe(
      false,
    );
  });

  it('rejects the earlier-stage exclusion on a node that is not a user task', () => {
    const result = applyWorkflowCommand(initialState(), {
      excludeNodeActors: { nodeIds: ['task_a'], whenEmpty: 'FAIL' },
      nodeId: 'start',
      type: 'setUserTaskExcludeNodeActors',
    });

    expect(result.error).not.toBeNull();
    expect(result.changed).toBe(false);
  });

  it('defaults a new user task to a single decider', () => {
    expect(readUserTaskNode(stateWithUserTask()).data.decisionPolicy).toEqual({
      type: 'SINGLE',
    });
  });

  it('sets a quorum decision policy without touching the approver', () => {
    const state = stateWithUserTask();
    const node = readUserTaskNode(state);
    const result = applyWorkflowCommand(state, {
      decisionPolicy: {
        threshold: 60,
        thresholdType: 'PERCENTAGE',
        type: 'QUORUM',
      },
      nodeId: node.id,
      type: 'setUserTaskDecisionPolicy',
    });
    const nextNode = readUserTaskNode(result.state);

    expect(nextNode.data.decisionPolicy).toEqual({
      threshold: 60,
      thresholdType: 'PERCENTAGE',
      type: 'QUORUM',
    });
    expect(nextNode.data.approverResolver).toEqual(node.data.approverResolver);
  });

  it('switches between the parallel policies', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const all = applyWorkflowCommand(state, {
      decisionPolicy: { type: 'PARALLEL_ALL' },
      nodeId,
      type: 'setUserTaskDecisionPolicy',
    });

    expect(readUserTaskNode(all.state).data.decisionPolicy).toEqual({
      type: 'PARALLEL_ALL',
    });

    const any = applyWorkflowCommand(all.state, {
      decisionPolicy: { type: 'PARALLEL_ANY' },
      nodeId,
      type: 'setUserTaskDecisionPolicy',
    });

    expect(readUserTaskNode(any.state).data.decisionPolicy).toEqual({
      type: 'PARALLEL_ANY',
    });
  });

  // `setUserTaskApprover` used to reset the policy to SINGLE unconditionally.
  // It now resets only what the new approver set cannot satisfy, and the rule
  // lives in the reducer so the LLM toolset reaches the same answer as the UI.
  function afterApproverChange(
    decisionPolicy: DecisionPolicy,
    approverResolver: ApproverResolver,
  ): DecisionPolicy | undefined {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const withPolicy = applyWorkflowCommand(state, {
      decisionPolicy,
      nodeId,
      type: 'setUserTaskDecisionPolicy',
    });

    return readUserTaskNode(
      applyWorkflowCommand(withPolicy.state, {
        approverResolver,
        nodeId,
        type: 'setUserTaskApprover',
      }).state,
    ).data.decisionPolicy;
  }

  it('survives an approver change when the new set can satisfy it', () => {
    expect(
      afterApproverChange({ type: 'PARALLEL_ALL' }, {
        memberIds: ['member-1'],
        type: 'DIRECT',
      }),
    ).toEqual({ type: 'PARALLEL_ALL' });

    expect(
      afterApproverChange(
        { threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' },
        { memberIds: ['member-1', 'member-2'], type: 'DIRECT' },
      ),
    ).toEqual({ threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' });
  });

  it('is reset to SINGLE when the new approver set can never satisfy it', () => {
    // Two approvers cannot produce three approvals; keeping the quorum would
    // leave the task permanently incomplete.
    expect(
      afterApproverChange(
        { threshold: 3, thresholdType: 'COUNT', type: 'QUORUM' },
        { memberIds: ['member-1', 'member-2'], type: 'DIRECT' },
      ),
    ).toEqual({ type: 'SINGLE' });
  });

  it('switches a policy that would end a manager chain early to SEQUENTIAL', () => {
    const chain: ApproverResolver = {
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    };

    expect(afterApproverChange({ type: 'SINGLE' }, chain)).toEqual({
      type: 'SEQUENTIAL',
    });
    expect(afterApproverChange({ type: 'PARALLEL_ANY' }, chain)).toEqual({
      type: 'SEQUENTIAL',
    });
    expect(
      afterApproverChange(
        { threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' },
        chain,
      ),
    ).toEqual({ type: 'SEQUENTIAL' });
  });

  it('keeps a chain-compatible policy when the approver becomes a manager chain', () => {
    const chain: ApproverResolver = {
      minPositionLevel: 5,
      type: 'ORG_MANAGER_CHAIN',
    };

    expect(afterApproverChange({ type: 'PARALLEL_ALL' }, chain)).toEqual({
      type: 'PARALLEL_ALL',
    });
    expect(afterApproverChange({ type: 'SEQUENTIAL' }, chain)).toEqual({
      type: 'SEQUENTIAL',
    });
  });

  it('stores a manager chain start and start level on the node as given', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const chain: ApproverResolver = {
      minPositionLevel: 30,
      startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      startPositionLevel: 20,
      type: 'ORG_MANAGER_CHAIN',
    };
    const result = applyWorkflowCommand(state, {
      approverResolver: chain,
      nodeId,
      type: 'setUserTaskApprover',
    });

    expect(readUserTaskNode(result.state).data.approverResolver).toEqual(chain);
  });

  it.each<readonly [string, ApproverResolver]>([
    [
      'a continuation start',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: 35,
        type: 'ORG_MANAGER_CHAIN',
      },
    ],
    [
      'the skip flag',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        type: 'ORG_MANAGER_CHAIN',
      },
    ],
  ])('stores %s on the node as given', (_label, chain) => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const result = applyWorkflowCommand(state, {
      approverResolver: chain,
      nodeId,
      type: 'setUserTaskApprover',
    });

    expect(readUserTaskNode(result.state).data.approverResolver).toEqual(chain);
  });

  it('replaces the skip flag rather than merging it into the new approver', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const skipping = applyWorkflowCommand(state, {
      approverResolver: {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
      type: 'setUserTaskApprover',
    });
    const plainChain = applyWorkflowCommand(skipping.state, {
      approverResolver: { minPositionLevel: 30, type: 'ORG_MANAGER_CHAIN' },
      nodeId,
      type: 'setUserTaskApprover',
    });

    expect(readUserTaskNode(plainChain.state).data.approverResolver).toEqual({
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('still switches a policy that would end a continuing chain early to SEQUENTIAL', () => {
    expect(
      afterApproverChange(
        { type: 'SINGLE' },
        {
          minPositionLevel: 40,
          startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
          type: 'ORG_MANAGER_CHAIN',
        },
      ),
    ).toEqual({ type: 'SEQUENTIAL' });
  });

  it('replaces a chain start rather than merging it into the new approver', () => {
    const state = stateWithUserTask();
    const nodeId = readUserTaskNode(state).id;
    const withStart = applyWorkflowCommand(state, {
      approverResolver: {
        minPositionLevel: 30,
        startFrom: { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
        startPositionLevel: 20,
        type: 'ORG_MANAGER_CHAIN',
      },
      nodeId,
      type: 'setUserTaskApprover',
    });
    const plainChain = applyWorkflowCommand(withStart.state, {
      approverResolver: { minPositionLevel: 30, type: 'ORG_MANAGER_CHAIN' },
      nodeId,
      type: 'setUserTaskApprover',
    });

    expect(readUserTaskNode(plainChain.state).data.approverResolver).toEqual({
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    });
  });

  it('still switches a policy that would end a chain with a start early to SEQUENTIAL', () => {
    expect(
      afterApproverChange(
        { type: 'SINGLE' },
        {
          minPositionLevel: 30,
          startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
          startPositionLevel: 20,
          type: 'ORG_MANAGER_CHAIN',
        },
      ),
    ).toEqual({ type: 'SEQUENTIAL' });
  });

  it('keeps a quorum whose approver count is only known at run time', () => {
    // A manager resolver may produce any number of approvers, so design time
    // cannot call it unsatisfiable without rejecting workable templates.
    expect(
      afterApproverChange(
        { threshold: 9, thresholdType: 'COUNT', type: 'QUORUM' },
        { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
      ),
    ).toEqual({ threshold: 9, thresholdType: 'COUNT', type: 'QUORUM' });
  });
});

describe('setServiceAction — NOTIFY webhooks', () => {
  const WEBHOOK: NotifyWebhookTarget = {
    bindings: [
      { from: { kind: 'CONTEXT', path: 'instance.id' }, parameter: 'caseId' },
    ],
    endpoint: { key: 'erp.purchase-approved', version: 1 },
    id: 'webhook_erp',
  };

  function stateWithNotify(action: ServiceAction): WorkflowDesignerState {
    const state = initialState();

    return {
      ...state,
      definition: {
        ...state.definition,
        nodes: [
          ...state.definition.nodes,
          {
            data: { action, label: '通知', triggerMode: 'AND' },
            id: 'notify',
            position: { x: 300, y: 320 },
            type: 'serviceTask',
          },
        ],
      },
    };
  }

  function readAction(state: WorkflowDesignerState): ServiceAction | null {
    const node = state.definition.nodes.find((item) => item.id === 'notify');

    return node?.type === 'serviceTask' ? node.data.action : null;
  }

  const WITH_WEBHOOK: ServiceAction = {
    channels: ['IN_APP'],
    recipients: { memberIds: ['m1'], type: 'DIRECT' },
    type: 'NOTIFY',
    webhooks: [WEBHOOK],
  };

  it('keeps existing webhooks when the new action does not mention them', () => {
    const result = applyWorkflowCommand(stateWithNotify(WITH_WEBHOOK), {
      action: {
        channels: ['IN_APP'],
        recipients: { memberIds: ['m1', 'm2'], type: 'DIRECT' },
        type: 'NOTIFY',
      },
      nodeId: 'notify',
      type: 'setServiceAction',
    });

    expect(readAction(result.state)).toEqual({
      channels: ['IN_APP'],
      recipients: { memberIds: ['m1', 'm2'], type: 'DIRECT' },
      type: 'NOTIFY',
      webhooks: [WEBHOOK],
    });
  });

  it('treats webhooks spread in as undefined like an absent key', () => {
    const result = applyWorkflowCommand(stateWithNotify(WITH_WEBHOOK), {
      action: {
        channels: ['IN_APP'],
        recipients: { memberIds: ['m2'], type: 'DIRECT' },
        type: 'NOTIFY',
        webhooks: undefined,
      },
      nodeId: 'notify',
      type: 'setServiceAction',
    });

    expect(readAction(result.state)).toEqual({
      ...WITH_WEBHOOK,
      recipients: { memberIds: ['m2'], type: 'DIRECT' },
    });
  });

  it('clears webhooks only when given an explicit empty list', () => {
    const result = applyWorkflowCommand(stateWithNotify(WITH_WEBHOOK), {
      action: { ...WITH_WEBHOOK, webhooks: [] },
      nodeId: 'notify',
      type: 'setServiceAction',
    });

    expect(readAction(result.state)).toEqual({ ...WITH_WEBHOOK, webhooks: [] });
  });

  it('does not carry webhooks into a different action type', () => {
    const result = applyWorkflowCommand(stateWithNotify(WITH_WEBHOOK), {
      action: { fieldPath: 'status', type: 'SET_FORM_FIELD', value: '"done"' },
      nodeId: 'notify',
      type: 'setServiceAction',
    });

    expect(readAction(result.state)).toEqual({
      fieldPath: 'status',
      type: 'SET_FORM_FIELD',
      value: '"done"',
    });
  });
});

describe('field access commands', () => {
  function stateWithTwoUserTasks(): WorkflowDesignerState {
    const options = deterministicEdgeIds();
    const first = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      options,
    );

    return applyWorkflowCommand(
      first.state,
      { nodeType: 'userTask', type: 'addNode' },
      options,
    ).state;
  }

  function readUserTasks(
    state: WorkflowDesignerState,
  ): readonly Extract<
    WorkflowDefinition['nodes'][number],
    { type: 'userTask' }
  >[] {
    return state.definition.nodes.filter(
      (
        node,
      ): node is Extract<
        WorkflowDefinition['nodes'][number],
        { type: 'userTask' }
      > => node.type === 'userTask',
    );
  }

  it('writes several nodes at once and clears the nodes left out', () => {
    const state = stateWithTwoUserTasks();
    const [first, second] = readUserTasks(state);
    const written = applyWorkflowCommand(state, {
      entries: [
        { display: 'SHOW', fieldKey: 'x', fill: 'REQUIRED', nodeId: first.id },
        { display: 'HIDE', fieldKey: 'y', fill: 'NONE', nodeId: second.id },
      ],
      type: 'setFieldAccessMatrix',
    });

    expect(written.error).toBeNull();
    expect(
      readUserTasks(written.state).map((node) => node.data.fieldAccess),
    ).toEqual([
      [{ display: 'SHOW', fieldKey: 'x', fill: 'REQUIRED' }],
      [{ display: 'HIDE', fieldKey: 'y', fill: 'NONE' }],
    ]);

    const cleared = applyWorkflowCommand(written.state, {
      entries: [
        { display: 'SHOW', fieldKey: 'x', fill: 'OPTIONAL', nodeId: first.id },
      ],
      type: 'setFieldAccessMatrix',
    });
    const [clearedFirst, clearedSecond] = readUserTasks(cleared.state);

    expect(clearedFirst.data.fieldAccess).toEqual([
      { display: 'SHOW', fieldKey: 'x', fill: 'OPTIONAL' },
    ]);
    expect('fieldAccess' in clearedSecond.data).toBe(false);
  });

  it('rewrites only the nodes named in nodeIds', () => {
    const state = stateWithTwoUserTasks();
    const [first, second] = readUserTasks(state);
    const written = applyWorkflowCommand(state, {
      entries: [
        { display: 'SHOW', fieldKey: 'x', fill: 'REQUIRED', nodeId: first.id },
        { display: 'HIDE', fieldKey: 'y', fill: 'NONE', nodeId: second.id },
      ],
      type: 'setFieldAccessMatrix',
    });
    const scoped = applyWorkflowCommand(written.state, {
      entries: [
        { display: 'SHOW', fieldKey: 'z', fill: 'OPTIONAL', nodeId: first.id },
      ],
      nodeIds: [first.id],
      type: 'setFieldAccessMatrix',
    });

    expect(scoped.error).toBeNull();
    expect(
      readUserTasks(scoped.state).map((node) => node.data.fieldAccess),
    ).toEqual([
      [{ display: 'SHOW', fieldKey: 'z', fill: 'OPTIONAL' }],
      [{ display: 'HIDE', fieldKey: 'y', fill: 'NONE' }],
    ]);
  });

  it('keeps column grants written by the matrix', () => {
    const state = stateWithTwoUserTasks();
    const [first] = readUserTasks(state);
    const written = applyWorkflowCommand(state, {
      entries: [
        {
          columns: [{ columnKey: 'qty', fill: 'REQUIRED' }],
          display: 'SHOW',
          fieldKey: 'items',
          fill: 'OPTIONAL',
          nodeId: first.id,
        },
      ],
      type: 'setFieldAccessMatrix',
    });

    expect(written.error).toBeNull();
    expect(readUserTasks(written.state)[0].data.fieldAccess).toEqual([
      {
        columns: [{ columnKey: 'qty', fill: 'REQUIRED' }],
        display: 'SHOW',
        fieldKey: 'items',
        fill: 'OPTIONAL',
      },
    ]);
    expect(
      'columns' in (readUserTasks(written.state)[1].data.fieldAccess?.[0] ?? {}),
    ).toBe(false);
  });

  it('refuses an entry outside nodeIds and a non user task in nodeIds', () => {
    const state = stateWithTwoUserTasks();
    const [first, second] = readUserTasks(state);
    const outside = applyWorkflowCommand(state, {
      entries: [
        { display: 'HIDE', fieldKey: 'y', fill: 'NONE', nodeId: second.id },
      ],
      nodeIds: [first.id],
      type: 'setFieldAccessMatrix',
    });
    const notUserTask = applyWorkflowCommand(state, {
      entries: [],
      nodeIds: ['start'],
      type: 'setFieldAccessMatrix',
    });

    expect(outside.changed).toBe(false);
    expect(outside.error).toContain('nodeIds');
    expect(notUserTask.changed).toBe(false);
    expect(notUserTask.error).toContain('start');
  });

  it('leaves the other node types alone', () => {
    const state = stateWithTwoUserTasks();
    const result = applyWorkflowCommand(state, {
      entries: [],
      type: 'setFieldAccessMatrix',
    });

    expect(
      result.state.definition.nodes.filter((node) => node.type !== 'userTask'),
    ).toEqual(
      state.definition.nodes.filter((node) => node.type !== 'userTask'),
    );
  });

  it('rejects an entry on a node that is not a user task', () => {
    const result = applyWorkflowCommand(stateWithTwoUserTasks(), {
      entries: [
        { display: 'SHOW', fieldKey: 'x', fill: 'NONE', nodeId: 'start' },
      ],
      type: 'setFieldAccessMatrix',
    });

    expect(result.changed).toBe(false);
    expect(result.error).toContain('start');
  });

  it('rejects one field listed twice for one node', () => {
    const state = stateWithTwoUserTasks();
    const [first] = readUserTasks(state);
    const result = applyWorkflowCommand(state, {
      entries: [
        { display: 'SHOW', fieldKey: 'x', fill: 'NONE', nodeId: first.id },
        { display: 'HIDE', fieldKey: 'x', fill: 'NONE', nodeId: first.id },
      ],
      type: 'setFieldAccessMatrix',
    });

    expect(result.changed).toBe(false);
    expect(result.error).toContain('重複');
  });

  it('removes the legacy key without converting it', () => {
    const state = stateWithTwoUserTasks();
    const [first] = readUserTasks(state);
    const withLegacy: WorkflowDesignerState = {
      ...state,
      definition: {
        ...state.definition,
        nodes: state.definition.nodes.map((node) =>
          node.id === first.id && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  fieldPermissions: [
                    { editable: true, fieldPath: 'x', visible: true },
                  ],
                },
              }
            : node,
        ),
      },
    };
    const result = applyWorkflowCommand(withLegacy, {
      nodeId: first.id,
      type: 'removeLegacyFieldPermissions',
    });
    const [removed] = readUserTasks(result.state);

    expect('fieldPermissions' in removed.data).toBe(false);
    expect('fieldAccess' in removed.data).toBe(false);
  });

  it('refuses to remove the legacy key from a node that is not a user task', () =>
    expect(
      applyWorkflowCommand(initialState(), {
        nodeId: 'start',
        type: 'removeLegacyFieldPermissions',
      }).changed,
    ).toBe(false));
});

describe('insert on an edge and duplicate', () => {
  it('inserts a node on the given edge, splitting it', () => {
    const state = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const [edge] = state.definition.edges;
    const result = applyWorkflowCommand(
      state,
      {
        anchor: { edgeId: edge.id },
        nodeType: 'userTask',
        type: 'addNode',
      },
      deterministicEdgeIds(),
    );
    const inserted = result.state.definition.nodes.find(
      (node) => node.id === 'userTask_2',
    );

    expect(result.changed).toBe(true);
    expect(result.effects.layout).toBe(true);
    expect(
      result.state.definition.edges.map((e) => [e.source, e.target]),
    ).toEqual(
      expect.arrayContaining([
        [edge.source, inserted?.id],
        [inserted?.id, edge.target],
      ]),
    );
  });

  it('duplicates a user task with its settings after the original', () => {
    const added = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const original = added.definition.nodes.find(
      (node) => node.type === 'userTask',
    );
    const result = applyWorkflowCommand(
      added,
      { nodeId: original?.id ?? '', type: 'duplicateNode' },
      deterministicEdgeIds(),
    );
    const userTasks = result.state.definition.nodes.filter(
      (node) => node.type === 'userTask',
    );

    expect(result.changed).toBe(true);
    expect(userTasks).toHaveLength(2);
    expect(userTasks[1].id).not.toBe(userTasks[0].id);
    expect(userTasks[1].data.label).toBe(`${userTasks[0].data.label}（複本）`);
    expect(result.state.selectedNodeId).toBe(userTasks[1].id);
    expect(result.state.definition.edges).toHaveLength(3);
  });

  it('refuses to duplicate the start event', () => {
    const result = applyWorkflowCommand(initialState(), {
      nodeId: 'start',
      type: 'duplicateNode',
    });

    expect(result.changed).toBe(false);
    expect(result.error).not.toBeNull();
  });
});

describe('setUserTaskAllowReturn', () => {
  it('turns return off and on without touching its other settings', () => {
    const added = applyWorkflowCommand(
      initialState(),
      { nodeType: 'userTask', type: 'addNode' },
      deterministicEdgeIds(),
    ).state;
    const off = applyWorkflowCommand(added, {
      allowReturn: false,
      nodeId: 'userTask_1',
      type: 'setUserTaskAllowReturn',
    });
    const node = off.state.definition.nodes.find((n) => n.id === 'userTask_1');

    expect(off.changed).toBe(true);
    expect(node?.type === 'userTask' && node.data.returnBehavior.allowReturn).toBe(
      false,
    );
    expect(
      applyWorkflowCommand(off.state, {
        allowReturn: true,
        nodeId: 'start',
        type: 'setUserTaskAllowReturn',
      }).changed,
    ).toBe(false);
  });
});
