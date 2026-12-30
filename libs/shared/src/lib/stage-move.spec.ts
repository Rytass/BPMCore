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

  it('refuses a field that is missing or holds more than a plain value', (): void => {
    expect(
      issuesOf({
        stageMove: { formFieldKeys: ['gone', 'owner'], targetNodeIds: ['b'] },
      }),
    ).toEqual([
      expect.stringContaining('不存在'),
      expect.stringContaining('不支援'),
    ]);
  });
});
