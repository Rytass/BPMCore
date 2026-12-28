import type {
  ApproverResolver,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowEdgeData,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { createWorkflowNode } from '@rytass/bpm-core-shared/workflow-graph';
import { readIssueNodeId } from './workspace/workspace-issues';
import {
  isIncompleteConditionEdge,
  readDesignerWorkflowIssue,
  readEdgeCanvasLabel,
  readEdgeLabel,
  readEdgeEndpointsLabel,
} from './designer-workflow-issue';

/** `undefined` leaves `direction` out, as a definition that skipped the type would. */
type DirectionInput = 'join' | 'merge' | 'split' | undefined;

type GatewayType = 'exclusiveGateway' | 'parallelGateway';

const MISSING_CONDITION_ISSUE = '條件分流的每條輸出連線都需要先設定條件。';

const POSITION = { x: 0, y: 0 } as const;

function gatewayNode(
  type: GatewayType,
  direction: DirectionInput,
): WorkflowNode {
  return {
    data: {
      ...(direction === undefined ? {} : { direction }),
      label: '閘道',
      triggerMode: 'AND',
    },
    id: 'gw',
    position: POSITION,
    type,
  } as unknown as WorkflowNode;
}

/** start → gw → end (→ end2 when the gateway has a second outgoing edge). */
function gatewayDefinition(
  type: GatewayType,
  direction: DirectionInput,
  outgoing: readonly WorkflowEdgeData[],
): WorkflowDefinition {
  return {
    edges: [
      { data: {}, id: 'e0', source: 'start', target: 'gw' },
      ...outgoing.map((data, index): WorkflowEdge => ({
        data,
        id: `e${index + 1}`,
        source: 'gw',
        target: index === 0 ? 'end' : `end${index + 1}`,
      })),
    ],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: POSITION,
        type: 'startEvent',
      },
      gatewayNode(type, direction),
      ...outgoing.map((_data, index): WorkflowNode => ({
        data: {
          endState: 'APPROVED',
          label: '完成',
          triggerMode: 'AND',
        },
        id: index === 0 ? 'end' : `end${index + 1}`,
        position: POSITION,
        type: 'endEvent',
      })),
    ],
  };
}

function readEdge(
  definition: WorkflowDefinition,
  edgeId: string,
): WorkflowEdge {
  const edge = definition.edges.find((candidate) => candidate.id === edgeId);

  if (!edge) {
    throw new Error(`fixture has no edge ${edgeId}`);
  }

  return edge;
}

describe('readDesignerWorkflowIssue — exclusive gateway outgoing edges', () => {
  it.each<
    readonly [
      string,
      string,
      DirectionInput,
      readonly WorkflowEdgeData[],
      string | null,
    ]
  >([
    [
      'R1',
      'split, one edge with no condition',
      'split',
      [{}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'R2',
      'join, two edges with no condition',
      'join',
      [{}, {}],
      MISSING_CONDITION_ISSUE,
    ],
    [
      'R3',
      'split, every edge has a condition, no default (the designer still saves it)',
      'split',
      [{ condition: 'form.amount > 100' }, { condition: 'form.amount <= 100' }],
      null,
    ],
    [
      'R8',
      'missing direction, two edges with no condition',
      undefined,
      [{}, {}],
      MISSING_CONDITION_ISSUE,
    ],
    ['R6', 'join, one edge with no condition fields', 'join', [{}], null],
    [
      'R7a',
      'missing direction, one edge with no condition fields',
      undefined,
      [{}],
      null,
    ],
    [
      'R7b',
      "unknown direction 'merge', one edge with no condition fields",
      'merge',
      [{}],
      null,
    ],
  ])('%s — %s', (_id, _name, direction, outgoing, expected) => {
    expect(
      readDesignerWorkflowIssue(
        gatewayDefinition('exclusiveGateway', direction, outgoing),
      ),
    ).toBe(expected);
  });
});

describe('readEdgeCanvasLabel', () => {
  it.each<
    readonly [
      string,
      string,
      GatewayType,
      DirectionInput,
      readonly WorkflowEdgeData[],
      string,
      string | undefined,
    ]
  >([
    [
      'R4a',
      'an edge with its own label',
      'exclusiveGateway',
      'split',
      [{ label: '金額>10萬' }],
      'e1',
      '金額>10萬',
    ],
    [
      'R4b',
      'split, no label, no condition',
      'exclusiveGateway',
      'split',
      [{}],
      'e1',
      '請設定條件',
    ],
    [
      'R4c',
      'join, one edge, the default',
      'exclusiveGateway',
      'join',
      [{ isDefault: true }],
      'e1',
      '其他情況',
    ],
    [
      'R4d',
      'join, one edge with a condition and no label',
      'exclusiveGateway',
      'join',
      [{ condition: 'form.amount > 100' }],
      'e1',
      '請設定條件',
    ],
    [
      'R4e',
      'an edge leaving a parallel gateway',
      'parallelGateway',
      'split',
      [{}],
      'e1',
      '同時進行',
    ],
    [
      'R4f',
      'a plain edge, not leaving a gateway',
      'exclusiveGateway',
      'split',
      [{}],
      'e0',
      undefined,
    ],
    [
      'R9d',
      'missing direction, two edges with no condition',
      'exclusiveGateway',
      undefined,
      [{}, {}],
      'e1',
      '請設定條件',
    ],
    [
      'R9a',
      'join, one edge with no condition fields',
      'exclusiveGateway',
      'join',
      [{}],
      'e1',
      undefined,
    ],
    [
      'R9b',
      'missing direction, one edge with no condition fields',
      'exclusiveGateway',
      undefined,
      [{}],
      'e1',
      undefined,
    ],
    [
      'R9c',
      "unknown direction 'merge', one edge with no condition fields",
      'exclusiveGateway',
      'merge',
      [{}],
      'e1',
      undefined,
    ],
  ])('%s — %s', (_id, _name, type, direction, outgoing, edgeId, expected) => {
    const definition = gatewayDefinition(type, direction, outgoing);

    expect(
      readEdgeCanvasLabel(readEdge(definition, edgeId), definition, null),
    ).toBe(expected);
    expect(readEdgeLabel(readEdge(definition, edgeId), definition)).toBe(
      expected,
    );
  });
});

describe('a condition edge that lists many values', () => {
  const definition = gatewayDefinition('exclusiveGateway', 'split', [
    {
      conditionFieldKey: 'tags',
      conditionOperator: 'CONTAINS_ANY',
      conditionValue: '["A","B","C"]',
      label: '標籤 包含任一個 急件、機密、一般',
    },
  ]);
  const edge = readEdge(definition, 'e1');

  it('is cut short on the canvas and whole elsewhere', () => {
    expect(readEdgeCanvasLabel(edge, definition, null)).toBe(
      '標籤 包含任一個 急件、機密 等 3 個',
    );
    expect(readEdgeLabel(edge, definition)).toBe(
      '標籤 包含任一個 急件、機密、一般',
    );
  });
});

describe('isIncompleteConditionEdge', () => {
  it.each<
    readonly [
      string,
      string,
      DirectionInput,
      readonly WorkflowEdgeData[],
      string,
      boolean,
    ]
  >([
    ['R5a', 'split, no condition', 'split', [{}], 'e1', true],
    ['R5b', 'split, the default', 'split', [{ isDefault: true }], 'e1', false],
    [
      'R5c',
      'split, has a condition',
      'split',
      [{ condition: 'form.amount > 100' }],
      'e1',
      false,
    ],
    [
      'R5c2',
      'split, structured fields only',
      'split',
      [
        {
          conditionFieldKey: 'amount',
          conditionOperator: 'GREATER_THAN',
          conditionValue: '100',
        },
      ],
      'e1',
      false,
    ],
    [
      'R5c3',
      'split, structured fields only, IS_FILLED needs no value',
      'split',
      [{ conditionFieldKey: 'amount', conditionOperator: 'IS_FILLED' }],
      'e1',
      false,
    ],
    [
      'R5c4',
      'split, structured fields only, IS_EMPTY needs no value',
      'split',
      [{ conditionFieldKey: 'amount', conditionOperator: 'IS_EMPTY' }],
      'e1',
      false,
    ],
    [
      'R5c5',
      'split, a field with no operator',
      'split',
      [{ conditionFieldKey: 'amount', conditionValue: '100' }],
      'e1',
      true,
    ],
    [
      'R5c6',
      'split, an operator with no field',
      'split',
      [{ conditionOperator: 'EQUALS', conditionValue: '100' }],
      'e1',
      true,
    ],
    [
      'R5c7',
      'split, a comparison with no value',
      'split',
      [{ conditionFieldKey: 'amount', conditionOperator: 'EQUALS' }],
      'e1',
      true,
    ],
    [
      'R5c8',
      'split, a comparison with a cleared value',
      'split',
      [
        {
          conditionFieldKey: 'amount',
          conditionOperator: 'EQUALS',
          conditionValue: '',
        },
      ],
      'e1',
      true,
    ],
    ['R5d', 'join, two edges with no condition', 'join', [{}, {}], 'e1', true],
    [
      'R5e',
      'the edge into the gateway, not one leaving it',
      'split',
      [{}],
      'e0',
      false,
    ],
    [
      'R10a',
      'join, one edge with no condition fields',
      'join',
      [{}],
      'e1',
      false,
    ],
    [
      'R10b',
      'missing direction, one edge with no condition fields',
      undefined,
      [{}],
      'e1',
      false,
    ],
    [
      'R10c',
      "unknown direction 'merge', one edge with no condition fields",
      'merge',
      [{}],
      'e1',
      false,
    ],
  ])('%s — %s', (_id, _name, direction, outgoing, edgeId, expected) => {
    const definition = gatewayDefinition(
      'exclusiveGateway',
      direction,
      outgoing,
    );

    expect(
      isIncompleteConditionEdge(readEdge(definition, edgeId), definition),
    ).toBe(expected);
  });
});

describe('a split and join diamond', () => {
  function userTaskNode(id: string): WorkflowNode {
    return {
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
      position: POSITION,
      type: 'userTask',
    };
  }

  function exclusiveGatewayNode(
    id: string,
    direction: 'join' | 'split',
  ): WorkflowNode {
    return {
      data: { direction, label: id, triggerMode: 'AND' },
      id,
      position: POSITION,
      type: 'exclusiveGateway',
    } as unknown as WorkflowNode;
  }

  function link(
    source: string,
    target: string,
    data: WorkflowEdgeData = {},
  ): WorkflowEdge {
    return { data, id: `${source}-${target}`, source, target };
  }

  /** start → split → (taskA | taskB) → join → end, the split keeping its condition and default. */
  const diamond: WorkflowDefinition = {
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
        position: POSITION,
        type: 'startEvent',
      },
      exclusiveGatewayNode('split', 'split'),
      userTaskNode('taskA'),
      userTaskNode('taskB'),
      exclusiveGatewayNode('join', 'join'),
      {
        data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
        id: 'end',
        position: POSITION,
        type: 'endEvent',
      },
    ],
  };

  it('has no workflow issue', () => {
    expect(readDesignerWorkflowIssue(diamond)).toBeNull();
  });

  /** The diamond with the condition of its split → taskA edge replaced. */
  function diamondWithCondition(data: WorkflowEdgeData): WorkflowDefinition {
    return {
      ...diamond,
      edges: diamond.edges.map((edge) =>
        edge.id === 'split-taskA' ? { ...edge, data } : edge,
      ),
    };
  }

  it('has no workflow issue when the condition is structured fields only', () => {
    expect(
      readDesignerWorkflowIssue(
        diamondWithCondition({
          conditionFieldKey: 'amount',
          conditionOperator: 'GREATER_THAN',
          conditionValue: '100000',
        }),
      ),
    ).toBeNull();
  });

  it('still asks for a condition when the structured fields are unfinished', () => {
    expect(
      readDesignerWorkflowIssue(
        diamondWithCondition({
          conditionFieldKey: 'amount',
          conditionOperator: 'GREATER_THAN',
        }),
      ),
    ).toBe(MISSING_CONDITION_ISSUE);
  });

  it('does not flag the join outgoing edge as an incomplete condition', () => {
    expect(
      isIncompleteConditionEdge(readEdge(diamond, 'join-end'), diamond),
    ).toBe(false);
  });
});

describe('readEdgeEndpointsLabel', () => {
  it('names the nodes a line joins and never shows their ids', (): void => {
    const edge = { source: 'gw', target: 'missing' };

    expect(
      readEdgeEndpointsLabel(edge, [gatewayNode('exclusiveGateway', 'split')]),
    ).toBe('閘道 → 未命名節點');
  });
});

describe('a stage the applicant signs that also keeps the applicant out', () => {
  function definitionWithApprover(
    approverResolver: ApproverResolver,
  ): WorkflowDefinition {
    const gateway = gatewayDefinition('exclusiveGateway', 'merge', [{}]);
    const stage = (id: string, label: string): UserTaskNode => {
      const node = createWorkflowNode('userTask', 0) as UserTaskNode;

      return { ...node, data: { ...node.data, label }, id };
    };
    const confirm = stage('confirm', '本人確認');

    return {
      ...gateway,
      nodes: [
        ...gateway.nodes,
        // Named after the setting: it must not be blamed for the other stage.
        {
          ...stage('other', '申請人本人'),
          data: {
            ...stage('other', '申請人本人').data,
            approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
          },
        },
        {
          ...confirm,
          data: {
            ...confirm.data,
            approverResolver,
            excludeInitiator: { whenEmpty: 'FAIL' },
          },
        },
      ],
    };
  }

  it('is refused with a message that leads to that stage', () => {
    const definition = definitionWithApprover({ type: 'INITIATOR' });
    const issue = readDesignerWorkflowIssue(definition);

    expect(issue).toBe(
      '簽核節點「本人確認」由申請人本人簽核，不能同時設定申請人不可自簽，否則這一關沒有人可以簽。',
    );
    expect(readIssueNodeId(issue ?? '', definition.nodes)).toBe('confirm');
  });

  it('is fine for any other source', () => {
    expect(
      readDesignerWorkflowIssue(
        definitionWithApprover({ memberIds: ['m1'], type: 'DIRECT' }),
      ),
    ).toBeNull();
  });
});
