import { ConflictException } from '@nestjs/common';
import type {
  UserTaskNodeData,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared';

import { ExpressionRuntimeError } from '../condition/expression-errors';
// The return type, from where a host can import it.
import type { SubmissionApproverPreview } from '.';
import {
  previewSubmissionApprovers,
  type SubmissionApproverPreviewEngine,
  type SubmissionApproverSigners,
} from './submission-approver-preview';

const position = { x: 0, y: 0 };

function task(id: string, data: Partial<UserTaskNodeData> = {}): WorkflowNode {
  return {
    data: {
      allowAddSigner: false,
      allowReject: true,
      allowTransfer: true,
      approverResolver: { memberIds: [`${id}-member`], type: 'DIRECT' },
      decisionPolicy: { type: 'SINGLE' },
      label: id,
      returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
      ...data,
    },
    id,
    position,
    type: 'userTask',
  };
}

function edge(
  source: string,
  target: string,
  data: WorkflowEdge['data'] = {},
): WorkflowEdge {
  return {
    data,
    id: `${source}-${target}`,
    source,
    target,
    type: 'smoothstep',
  };
}

function workflow(
  nodes: readonly WorkflowNode[],
  edges: readonly WorkflowEdge[],
): WorkflowDefinition {
  return {
    edges,
    meta: { schemaVersion: 1 },
    nodes: [
      { data: { label: '開始' }, id: 'start', position, type: 'startEvent' },
      ...nodes,
      { data: { label: '結束' }, id: 'end', position, type: 'endEvent' },
    ],
  };
}

const signers = (
  memberId: string,
  behind: Partial<SubmissionApproverSigners> = {},
): SubmissionApproverSigners => ({
  memberIds: [memberId],
  pathMemberIds: [memberId],
  principalMemberIds: [],
  ...behind,
});

function run(
  definition: WorkflowDefinition,
  engine: Partial<SubmissionApproverPreviewEngine> = {},
): Promise<SubmissionApproverPreview> {
  return previewSubmissionApprovers(definition, {
    isEntryConditionMet: () => true,
    readOutgoingEdges: async (node) =>
      definition.edges.filter((item) => item.source === node.id),
    resolveSigners: async (node) => signers(`${node.id}-member`),
    ...engine,
  });
}

const summary = (
  preview: SubmissionApproverPreview,
): readonly (readonly [string, number, string])[] =>
  preview.stages.map((stage) => [stage.nodeId, stage.order, stage.status]);

describe('previewSubmissionApprovers', () => {
  it('numbers side-by-side stages alike and puts the joined one after both', async () => {
    const definition = workflow(
      [task('a'), task('b1'), task('b2'), task('c')],
      [
        edge('start', 'a'),
        edge('start', 'c'),
        edge('a', 'b1'),
        edge('a', 'b2'),
        edge('b1', 'c'),
        edge('b2', 'c'),
        edge('c', 'end'),
      ],
    );

    const preview = await run(definition);

    expect(preview.complete).toBe(true);
    expect(summary(preview)).toEqual([
      ['a', 1, 'RESOLVED'],
      ['b1', 2, 'RESOLVED'],
      ['b2', 2, 'RESOLVED'],
      ['c', 3, 'RESOLVED'],
    ]);
  });

  it('leaves a skipped stage out without counting it', async () => {
    const definition = workflow(
      [task('a'), task('b'), task('c')],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'c'), edge('c', 'end')],
    );

    expect(
      summary(
        await run(definition, {
          isEntryConditionMet: (node) => node.id !== 'a',
          resolveSigners: async (node) =>
            node.id === 'b' ? null : signers('m'),
        }),
      ),
    ).toEqual([['c', 1, 'RESOLVED']]);
  });

  it('says later, without asking the engine, for a stage an earlier signer or a filled-in field decides', async () => {
    const definition = workflow(
      [
        task('a'),
        task('b', { approverResolver: { nodeIds: ['a'], type: 'NODE_ACTOR' } }),
        task('c', { entryCondition: 'lastDecision.action == "APPROVED"' }),
      ],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'c'), edge('c', 'end')],
    );
    const resolveSigners = jest.fn(async () => signers('m'));
    const preview = await run(definition, { resolveSigners });

    expect(summary(preview)).toEqual([
      ['a', 1, 'RESOLVED'],
      ['b', 2, 'DECIDED_LATER'],
      ['c', 3, 'DECIDED_LATER'],
    ]);
    expect(resolveSigners).toHaveBeenCalledTimes(1);
  });

  it('stops at a route a service task still has to decide, and says the list is incomplete', async () => {
    const definition = workflow(
      [
        {
          data: {
            action: {
              fieldPath: 'grade',
              type: 'SET_FORM_FIELD',
              value: '"A"',
            },
            label: '設定等級',
          },
          id: 'set',
          position,
          type: 'serviceTask',
        } as unknown as WorkflowNode,
        task('a'),
        task('b'),
      ],
      [
        edge('start', 'set'),
        edge('set', 'a'),
        edge('a', 'b', { condition: 'form.grade == "A"' }),
        edge('a', 'end', { isDefault: true }),
      ],
    );

    const preview = await run(definition);

    expect(preview.complete).toBe(false);
    expect(preview.routeUnresolved).toBe(false);
    expect(summary(preview)).toEqual([['a', 1, 'RESOLVED']]);
  });

  it('says a route the engine refuses cannot be chosen, not that it waits', async () => {
    const definition = workflow(
      [task('a'), task('b')],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'end')],
    );
    const preview = await run(definition, {
      readOutgoingEdges: async (node) => {
        if (node.id === 'a') {
          throw new ConflictException('no matching outgoing edge');
        }

        return definition.edges.filter((item) => item.source === node.id);
      },
    });

    expect(preview).toMatchObject({ complete: false, routeUnresolved: true });
    expect(JSON.stringify(preview)).not.toContain('outgoing');
  });

  it.each(['form.grade', 'formData.grade', ' form . grade '])(
    'knows a service task writing %s fills the grade field',
    async (fieldPath) => {
      const definition = workflow(
        [
          {
            data: {
              action: { fieldPath, type: 'SET_FORM_FIELD', value: '"A"' },
              label: '設定等級',
            },
            id: 'set',
            position,
            type: 'serviceTask',
          } as unknown as WorkflowNode,
          task('a', {
            approverResolver: { formPath: 'grade', type: 'DYNAMIC_FORM' },
          }),
        ],
        [edge('start', 'set'), edge('set', 'a'), edge('a', 'end')],
      );

      expect(summary(await run(definition))).toEqual([
        ['a', 1, 'DECIDED_LATER'],
      ]);
    },
  );

  it.each(['type', 'condition', 'memberIds', 'label'])(
    'does not take a setting name for a filled-in field called %s',
    async (fieldKey) => {
      const definition = workflow(
        [
          task('a', {
            fieldAccess: [{ fieldKey, fill: 'REQUIRED' }],
          } as unknown as Partial<UserTaskNodeData>),
          task('b'),
        ],
        [
          edge('start', 'a'),
          edge('a', 'b', {
            condition: 'form.amount > 1',
            label: '大額',
          } as WorkflowEdge['data']),
          edge('b', 'end'),
        ],
      );

      expect(await run(definition)).toMatchObject({
        complete: true,
        stages: [{ status: 'RESOLVED' }, { status: 'RESOLVED' }],
      });
    },
  );

  it('marks what the first arrival at an OR join cancels, and starts the join early', async () => {
    const definition = workflow(
      [
        task('first'),
        task('a1'),
        task('a2'),
        task('b1'),
        task('m', { triggerMode: 'OR' }),
      ],
      [
        edge('start', 'first'),
        edge('first', 'a1'),
        edge('first', 'b1'),
        edge('a1', 'a2'),
        edge('a2', 'm'),
        edge('b1', 'm'),
        edge('m', 'end'),
      ],
    );
    const { stages } = await run(definition);

    expect(
      stages.map((stage) => [stage.nodeId, stage.order, stage.mayBeSkipped]),
    ).toEqual([
      ['first', 1, false],
      ['a1', 2, true],
      ['b1', 2, true],
      ['a2', 3, true],
      ['m', 3, false],
    ]);
  });

  it.each([
    ['the initiator manager takes over', 'INITIATOR_MANAGER', 'DECIDED_LATER'],
    ['the stage is skipped', 'SKIP_NODE', 'RESOLVED'],
  ] as const)(
    'does not name the signer of an earlier stage again when %s',
    async (_, whenEmpty, status) => {
      const definition = workflow(
        [
          task('a'),
          task('b', { excludeNodeActors: { nodeIds: ['a'], whenEmpty } }),
        ],
        [edge('start', 'a'), edge('a', 'b'), edge('b', 'end')],
      );
      const same = await run(definition, {
        resolveSigners: async () => signers('m'),
      });
      const other = await run(definition);

      expect(same.stages[1]).toMatchObject({
        mayChange: status === 'RESOLVED',
        status,
      });
      expect(other.stages[1]).toMatchObject({
        mayChange: true,
        status: 'RESOLVED',
      });
    },
  );

  it.each([
    [
      'the earlier signer acts for the one found later',
      signers('deputy', { principalMemberIds: ['boss'] }),
      signers('boss'),
    ],
    [
      'the one found later acts for the earlier signer',
      signers('boss'),
      signers('deputy', { pathMemberIds: ['deputy', 'boss'] }),
    ],
  ])('leaves the later stage open when %s', async (_, first, second) => {
    const definition = workflow(
      [
        task('a'),
        task('b', {
          excludeNodeActors: {
            nodeIds: ['a'],
            whenEmpty: 'INITIATOR_MANAGER',
          },
        }),
      ],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'end')],
    );
    const preview = await run(definition, {
      resolveSigners: async (node) => (node.id === 'a' ? first : second),
    });

    expect(summary(preview)).toEqual([
      ['a', 1, 'RESOLVED'],
      ['b', 2, 'DECIDED_LATER'],
    ]);
    expect(Object.keys(preview.stages[0])).not.toContain('principalMemberIds');
    expect(Object.keys(preview.stages[0])).not.toContain('pathMemberIds');
  });

  it.each([
    ['a line break', 'form.x > 0 &&\nlastDecision != null'],
    ['a tab', '\tlastDecision != null'],
    ['a minus sign', 'form.total-form.paid > 1000'],
  ])('finds a later fact next to %s', async (_, condition) => {
    const definition = workflow(
      [
        {
          data: {
            action: { fieldPath: 'total', type: 'SET_FORM_FIELD', value: '1' },
            label: '設定合計',
          },
          id: 'set',
          position,
          type: 'serviceTask',
        } as unknown as WorkflowNode,
        task('a'),
        task('b'),
      ],
      [
        edge('start', 'set'),
        edge('set', 'a'),
        edge('a', 'b', { condition }),
        edge('a', 'end', { isDefault: true }),
      ],
    );

    expect((await run(definition)).complete).toBe(false);
  });

  it('keeps the reason of a refusal to itself and goes on to the next stage', async () => {
    const definition = workflow(
      [task('a'), task('b')],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'end')],
    );
    const preview = await run(definition, {
      resolveSigners: async (node) => {
        if (node.id === 'a') {
          throw new ConflictException('金額大於 100 萬的副總找不到');
        }

        return signers('m');
      },
    });

    expect(summary(preview)).toEqual([
      ['a', 1, 'UNRESOLVED'],
      ['b', 2, 'RESOLVED'],
    ]);
    expect(JSON.stringify(preview)).not.toContain('副總');
  });

  it('does not call a stage nobody signs when expression time ran out', async () => {
    const definition = workflow(
      [task('a')],
      [edge('start', 'a'), edge('a', 'end')],
    );
    const preview = await run(definition, {
      isEntryConditionMet: () => {
        throw new ExpressionRuntimeError(
          'EXPRESSION_BUDGET_EXCEEDED',
          'entryCondition',
        );
      },
    });

    expect(summary(preview)).toEqual([['a', 1, 'UNKNOWN']]);
  });

  it('throws on an error that is not a refusal', async () => {
    const definition = workflow(
      [task('a')],
      [edge('start', 'a'), edge('a', 'end')],
    );

    await expect(
      run(definition, {
        resolveSigners: () => Promise.reject(new Error('connection lost')),
      }),
    ).rejects.toThrow('connection lost');
  });

  it('ends on a definition that loops', async () => {
    const definition = workflow(
      [task('a'), task('b')],
      [edge('start', 'a'), edge('a', 'b'), edge('b', 'a'), edge('b', 'end')],
    );

    expect((await run(definition)).stages).toHaveLength(2);
  });
});
