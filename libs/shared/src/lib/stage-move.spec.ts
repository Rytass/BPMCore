import type { FormDefinitionSchema } from './form';
import { readStageMoveIssues } from './stage-move';
import type {
  UserTaskNode,
  WorkflowDefinition,
  WorkflowNode,
} from './workflow';

type NodeData = Partial<UserTaskNode['data']>;

const SCHEMA = {
  fields: [
    { fieldKey: 'area', label: '區別', required: true, type: 'text' },
    { fieldKey: 'owner', label: '負責人', required: false, type: 'member' },
    { fieldKey: 'hint', label: '說明', text: '請先確認', type: 'static_text' },
  ],
  schemaVersion: 1,
} as unknown as FormDefinitionSchema;

const node = (
  id: string,
  type: WorkflowNode['type'],
  data: NodeData = {},
): WorkflowNode =>
  ({
    data: { label: id, ...data },
    id,
    position: { x: 0, y: 0 },
    type,
  }) as WorkflowNode;

const definition = (
  paths: readonly string[],
  nodes: readonly WorkflowNode[],
): WorkflowDefinition =>
  ({
    edges: paths.flatMap((path) => {
      const ids = path.split('>');

      return ids.slice(1).map((target, index) => ({
        data: {},
        id: `${ids[index]}-${target}`,
        source: ids[index],
        target,
        type: 'smoothstep',
      }));
    }),
    nodes,
  }) as unknown as WorkflowDefinition;

const issuesOf = (
  source: NodeData,
  target: NodeData = {},
  {
    gateway = 'exclusiveGateway',
    paths = ['start>g>a1>a>end', 'g>b1>b>end'],
  }: {
    readonly gateway?: WorkflowNode['type'];
    readonly paths?: readonly string[];
  } = {},
): readonly string[] => {
  const nodeA = node('a', 'userTask', source) as UserTaskNode;

  return readStageMoveIssues(
    definition(paths, [
      node('start', 'startEvent'),
      node('g', gateway),
      node('a1', 'userTask'),
      nodeA,
      node('b1', 'userTask'),
      node('b', 'userTask', target),
      node('end', 'endEvent'),
    ]),
    nodeA,
    SCHEMA,
  );
};

describe('readStageMoveIssues', (): void => {
  const toB = { stageMove: { targetNodeIds: ['b'] } };

  it('accepts an absent setting and a move between peers', (): void => {
    expect(issuesOf({})).toEqual([]);
    expect(
      issuesOf({
        stageMove: { formFieldKeys: ['area'], targetNodeIds: ['b'] },
      }),
    ).toEqual([]);
  });

  it.each([
    ['no target', { targetNodeIds: [] }],
    ['a repeated target', { targetNodeIds: ['b', 'b'] }],
    ['null', null],
    ['blank field', { formFieldKeys: [' '], targetNodeIds: ['b'] }],
  ])('refuses a malformed setting: %s', (_name, stageMove): void => {
    expect(issuesOf({ stageMove } as unknown as NodeData)).toHaveLength(1);
  });

  it.each([
    ['itself', 'a', '自己'],
    ['a missing node', 'nope', '不存在'],
    ['a node nobody signs', 'g', '不是簽核關卡'],
    ['a stage before it', 'a1', '前後關'],
  ])('refuses %s as the target', (_name, targetNodeId, message): void => {
    expect(issuesOf({ stageMove: { targetNodeIds: [targetNodeId] } })).toEqual([
      expect.stringContaining(message),
    ]);
  });

  it('refuses a stage on another parallel branch', (): void => {
    expect(issuesOf(toB, {}, { gateway: 'parallelGateway' })).toEqual([
      expect.stringContaining('平行'),
    ]);
  });

  it('refuses a stage outside the parallel split the source is in', (): void => {
    const source = node('a', 'userTask', toB) as UserTaskNode;

    expect(
      readStageMoveIssues(
        definition(
          ['start>x>split>a>join>end', 'split>c>join', 'x>b>end'],
          [
            node('start', 'startEvent'),
            node('x', 'exclusiveGateway'),
            node('split', 'parallelGateway'),
            source,
            node('c', 'userTask'),
            node('join', 'parallelGateway'),
            node('b', 'userTask'),
            node('end', 'endEvent'),
          ],
        ),
        source,
        SCHEMA,
      ),
    ).toEqual([expect.stringContaining('平行')]);
  });

  it.each<readonly [string, readonly string[], readonly unknown[]]>([
    [
      'meet the other branch at the same join',
      ['a>join', 'b>join', 'join>d>end'],
      [],
    ],
    [
      'join only from the source',
      ['a>join', 'join>d>end', 'b>end'],
      [expect.stringContaining('會合')],
    ],
    [
      'join only from the target',
      ['b>join', 'join>d>end', 'a>end'],
      [expect.stringContaining('會合')],
    ],
    [
      'differ only in a merge inside one of the lines',
      ['a>x', 'x>a3>y', 'x>a4>y', 'y>join', 'b>join', 'join>d>end'],
      [],
    ],
  ])(
    'judges two stages in one branch that %s',
    (_name, tail, expected): void => {
      const source = node('a', 'userTask', toB) as UserTaskNode;

      expect(
        readStageMoveIssues(
          definition(
            ['start>split>g>a', 'g>b', 'split>c>join', ...tail],
            [
              node('start', 'startEvent'),
              node('split', 'parallelGateway'),
              node('g', 'exclusiveGateway'),
              source,
              node('b', 'userTask'),
              node('c', 'userTask'),
              node('x', 'exclusiveGateway'),
              node('a3', 'userTask'),
              node('a4', 'userTask'),
              node('y', 'exclusiveGateway'),
              node('join', 'parallelGateway'),
              node('d', 'userTask'),
              node('end', 'endEvent'),
            ],
          ),
          source,
          SCHEMA,
        ),
      ).toEqual(expected);
    },
  );

  it('takes two edges out of a stage for a fork too', (): void => {
    const source = node('a', 'userTask', toB) as UserTaskNode;

    expect(
      readStageMoveIssues(
        definition(
          ['start>p>g>a>join>end', 'g>b>end', 'p>c>join'],
          [
            node('start', 'startEvent'),
            node('p', 'userTask'),
            node('g', 'exclusiveGateway'),
            source,
            node('b', 'userTask'),
            node('c', 'userTask'),
            node('join', 'parallelGateway'),
            node('end', 'endEvent'),
          ],
        ),
        source,
        SCHEMA,
      ),
    ).toEqual([expect.stringContaining('會合')]);
  });

  describe('a stage whose approvers come from an earlier signer', (): void => {
    // Three areas; a may move to b, and b on to c.
    const issuesWith = (later: NodeData, laterId = 'b3'): readonly string[] => {
      const source = node('a', 'userTask', toB) as UserTaskNode;
      const task = (id: string, data: NodeData = {}): WorkflowNode =>
        node(id, 'userTask', { ...data, ...(id === laterId ? later : {}) });

      return readStageMoveIssues(
        definition(
          ['a1>a>a3', 'b1>b>b3', 'c1>c>c3'].map(
            (line) => `start>p>g>${line}>x>end`,
          ),
          [
            node('start', 'startEvent'),
            task('p'),
            node('g', 'exclusiveGateway'),
            source,
            task('b', { stageMove: { targetNodeIds: ['c'] } }),
            ...['a1', 'a3', 'b1', 'b3', 'c', 'c1', 'c3', 'x'].map((id) =>
              task(id),
            ),
            node('end', 'endEvent'),
          ],
        ),
        source,
        SCHEMA,
      );
    };
    const signerOf = (...nodeIds: readonly string[]): NodeData => ({
      approverResolver: { nodeIds, type: 'NODE_ACTOR' },
    });

    it.each<readonly [string, NodeData, string]>([
      ['the target itself', signerOf('b1'), 'b'],
      ['a stage after the target', signerOf('b1'), 'b3'],
      ['a stage after a second move', signerOf('c1'), 'c3'],
      [
        'the start of a manager chain',
        {
          approverResolver: {
            minPositionLevel: 3,
            startFrom: { nodeIds: ['b1'], type: 'NODE_ACTOR' },
            type: 'ORG_MANAGER_CHAIN',
          },
        },
        'b3',
      ],
      [
        'a continued manager chain',
        {
          approverResolver: {
            minPositionLevel: 3,
            startFrom: { nodeId: 'b1', type: 'CHAIN_CONTINUATION' },
            type: 'ORG_MANAGER_CHAIN',
          },
        },
        'b3',
      ],
    ])('refuses when the move misses it: %s', (_name, later, laterId): void => {
      expect(issuesWith(later, laterId)).toEqual([
        expect.stringContaining('沒有簽過那一關'),
      ]);
    });

    it.each<readonly [string, NodeData, string]>([
      ['signed before the areas split', signerOf('p'), 'b3'],
      ['the target itself, signed after the move', signerOf('b'), 'b3'],
      ['one per area, after they meet', signerOf('a1', 'b1', 'c1'), 'x'],
      ['a stage the move never reaches', signerOf('a1'), 'a3'],
    ])('accepts %s', (_name, later, laterId): void => {
      expect(issuesWith(later, laterId)).toEqual([]);
    });
  });

  it.each<readonly [string, NodeData, NodeData]>([
    [
      'the initiator',
      { excludeInitiator: { whenEmpty: 'FAIL' } },
      { excludeInitiator: { whenEmpty: 'SKIP_NODE' } },
    ],
    [
      'earlier signers',
      { excludeNodeActors: { nodeIds: ['a1'], whenEmpty: 'FAIL' } },
      { excludeNodeActors: { nodeIds: ['b1'], whenEmpty: 'FAIL' } },
    ],
    [
      'people in the form',
      { excludeFormMembers: { formPaths: ['owner'], whenEmpty: 'FAIL' } },
      { excludeFormMembers: { formPaths: ['owner', 'x'], whenEmpty: 'FAIL' } },
    ],
  ])('wants the target to keep out %s too', (_name, source, target): void => {
    expect(issuesOf({ ...toB, ...source })).toEqual([
      expect.stringContaining('也要排除'),
    ]);
    expect(issuesOf({ ...toB, ...source }, target)).toEqual([]);
  });

  it('refuses a field that is missing or does not hold a plain value', (): void => {
    expect(
      issuesOf({
        stageMove: {
          formFieldKeys: ['gone', 'owner', 'hint'],
          targetNodeIds: ['b'],
        },
      }),
    ).toEqual([
      expect.stringContaining('不存在'),
      expect.stringContaining('「負責人」：不支援'),
      expect.stringContaining('「說明」：不支援'),
    ]);
  });
});
