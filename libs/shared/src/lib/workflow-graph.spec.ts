import {
  isFieldFilledByEntryCondition,
  readFilledEntryCondition,
  readConditionValueList,
  writeConditionValueList,
  NOTIFY_WEBHOOK_CONTEXT_PATHS,
  NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX,
  NOTIFY_WEBHOOK_TARGET_LIMIT,
  createNotifyWebhookTarget,
  canUserTaskBeSkippedByManagerChain,
  canUserTaskHaveMultipleApprovers,
  createWorkflowNode,
  hasCompleteEdgeCondition,
  hasConfiguredConditionEdges,
  isDecisionPolicyUnsatisfiable,
  isOrgManagerChainDecisionPolicyInvalid,
  isPassThroughExclusiveGateway,
  isFormFieldCompatibleWithWebhookParameter,
  isNotifyRecipientsEmpty,
  isNotifyWebhookValueCompatibleWithParameter,
  readConditionExpression,
  readConditionLabel,
  readConditionOperatorIds,
  readConditionOperatorOptionsForField,
  readDesignTimeApproverCount,
  EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE,
  readExcludeFormMembersIssues,
  readExcludeFormMembersShapeIssue,
  readExcludeNodeActorsIssues,
  readExcludeNodeActorsShapeIssue,
  readFallbackWorkflowDefinition,
  readChainContinuationSourceIssues,
  readNodeActorSourceIssues,
  readNodeActorSourceSkipReasons,
  readNotifyRecipientsIssue,
  readSingleApproverSourceIssues,
  readNotifyServiceTaskIssue,
  readNotifyWebhookCatalogIssueMessage,
  readNotifyWebhookStructureIssues,
  readApproverResolverIssue,
  readNotifyWebhookTargetCatalogIssues,
  readLastApprovedReturnTargetNodeId,
  readLastApprovedStageApprovals,
  readSelectableReturnTargetNodeIds,
  readWorkflowDefinitionIssue,
  type LastApprovedStageLog,
} from './workflow-graph';
import { FormFieldDefinition } from './form';
import {
  ApproverResolver,
  DecisionPolicy,
  ExcludeInitiatorConfig,
  ExcludeNodeActorsConfig,
  NotifyWebhookTarget,
  ServiceAction,
  UserTaskNode,
  UserTaskNodeData,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowEdgeData,
  WorkflowNode,
} from './workflow';

const THREE_MEMBERS: ApproverResolver = {
  memberIds: ['m1', 'm2', 'm3'],
  type: 'DIRECT',
};
const ONE_MANAGER: ApproverResolver = {
  baseFromInitiator: true,
  levelsUp: 1,
  type: 'ORG_MANAGER',
};

function quorum(threshold: number, thresholdType: 'COUNT' | 'PERCENTAGE' = 'COUNT'): DecisionPolicy {
  return { threshold, thresholdType, type: 'QUORUM' };
}

function definitionWithUserTask(
  approverResolver: ApproverResolver,
  decisionPolicy: DecisionPolicy,
  excludeInitiator?: ExcludeInitiatorConfig,
): WorkflowDefinition {
  const fallback = readFallbackWorkflowDefinition();

  return {
    ...fallback,
    edges: [
      {
        data: {},
        id: 'edge_start_task',
        source: 'start',
        target: 'task',
        type: 'smoothstep',
      },
      {
        data: {},
        id: 'edge_task_end',
        source: 'task',
        target: 'end',
        type: 'smoothstep',
      },
    ],
    nodes: [
      ...fallback.nodes,
      {
        data: {
          allowAddSigner: false,
          allowReject: true,
          allowTransfer: true,
          approverResolver,
          decisionPolicy,
          label: '部門會簽',
          returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
          ...(excludeInitiator ? { excludeInitiator } : {}),
        },
        id: 'task',
        position: { x: 300, y: 160 },
        type: 'userTask',
      },
    ],
  };
}

describe('readDesignTimeApproverCount', () => {
  it('counts the members a DIRECT resolver carries', () => {
    expect(readDesignTimeApproverCount(THREE_MEMBERS)).toBe(3);
  });

  it('reports an unknown count for every runtime-resolved strategy', () => {
    expect(readDesignTimeApproverCount(ONE_MANAGER)).toBeNull();
    expect(
      readDesignTimeApproverCount({ positionId: 'p1', type: 'POSITION' }),
    ).toBeNull();
  });
});

describe('isDecisionPolicyUnsatisfiable', () => {
  it('flags a COUNT quorum above the direct approver count', () => {
    expect(isDecisionPolicyUnsatisfiable(quorum(4), THREE_MEMBERS)).toBe(true);
  });

  it('accepts a COUNT quorum the direct approvers can meet', () => {
    expect(isDecisionPolicyUnsatisfiable(quorum(3), THREE_MEMBERS)).toBe(false);
  });

  it('never flags a runtime-resolved approver set', () => {
    expect(isDecisionPolicyUnsatisfiable(quorum(9), ONE_MANAGER)).toBe(false);
  });

  it('never flags PERCENTAGE, which cannot exceed the total', () => {
    expect(
      isDecisionPolicyUnsatisfiable(quorum(100, 'PERCENTAGE'), THREE_MEMBERS),
    ).toBe(false);
  });

  it('ignores the non-quorum policies and a missing policy', () => {
    expect(
      isDecisionPolicyUnsatisfiable({ type: 'PARALLEL_ALL' }, THREE_MEMBERS),
    ).toBe(false);
    expect(isDecisionPolicyUnsatisfiable(undefined, THREE_MEMBERS)).toBe(false);
  });
});

describe('readWorkflowDefinitionIssue', () => {
  it('reports the deadlocked node with both numbers', () => {
    const issue = readWorkflowDefinitionIssue(
      definitionWithUserTask(THREE_MEMBERS, quorum(5)),
    );

    expect(issue).toContain('部門會簽');
    expect(issue).toContain('5');
    expect(issue).toContain('3');
  });

  it('stays silent when the quorum is reachable', () => {
    expect(
      readWorkflowDefinitionIssue(
        definitionWithUserTask(THREE_MEMBERS, quorum(2)),
      ),
    ).toBeNull();
  });
});

describe('readWorkflowDefinitionIssue — excludeInitiator', () => {
  const ONE_MEMBER: ApproverResolver = { memberIds: ['m1'], type: 'DIRECT' };

  it('rejects an unknown whenEmpty', () => {
    const issue = readWorkflowDefinitionIssue(
      definitionWithUserTask(ONE_MEMBER, { type: 'SINGLE' }, {
        whenEmpty: 'IGNORE' as never,
      }),
    );

    expect(issue).toContain('申請人不可自簽');
  });

  it.each(['FAIL', 'INITIATOR_MANAGER', 'SKIP_NODE'] as const)(
    'accepts whenEmpty %s',
    (whenEmpty) => {
      expect(
        readWorkflowDefinitionIssue(
          definitionWithUserTask(ONE_MEMBER, { type: 'SINGLE' }, { whenEmpty }),
        ),
      ).toBeNull();
    },
  );
});

describe('createWorkflowNode defaults', () => {
  it('never lets one node change the default resolver every other node shares', () => {
    const first = createWorkflowNode('userTask', 1);
    const second = createWorkflowNode('userTask', 2);
    const resolver =
      first.type === 'userTask' ? first.data.approverResolver : null;

    expect(Object.isFrozen(resolver)).toBe(true);
    expect(() => {
      (resolver as { levelsUp: number }).levelsUp = 3;
    }).toThrow(TypeError);
    expect(second.type === 'userTask' && second.data.approverResolver).toEqual(
      ONE_MANAGER,
    );
  });

  it('starts a new user task on the initiator manager, not a placeholder member', () => {
    const node = createWorkflowNode('userTask', 1);

    expect(node.type === 'userTask' && node.data.approverResolver).toEqual(
      ONE_MANAGER,
    );
    expect(
      node.type === 'userTask' &&
        readApproverResolverIssue(node.data.approverResolver),
    ).toBeNull();
  });

  it('starts a new notify node on the initiator manager and passes validation', () => {
    const node = createWorkflowNode('serviceTask', 1);

    expect(
      node.type === 'serviceTask' &&
        node.data.action.type === 'NOTIFY' &&
        node.data.action.recipients,
    ).toEqual(ONE_MANAGER);
    expect(readNotifyServiceTaskIssue(node)).toBeNull();
  });
});

describe('readLastApprovedReturnTargetNodeId', () => {
  // start → stage_a → stage_b → stage_c → stage_d → end.
  function createLinearWorkflow(): WorkflowDefinition {
    const fallback = readFallbackWorkflowDefinition();
    const stageIds = ['stage_a', 'stage_b', 'stage_c', 'stage_d'];
    const edge = (source: string, target: string) => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep' as const,
    });

    return {
      ...fallback,
      edges: [
        edge('start', 'stage_a'),
        edge('stage_a', 'stage_b'),
        edge('stage_b', 'stage_c'),
        edge('stage_c', 'stage_d'),
        edge('stage_d', 'end'),
      ],
      nodes: [
        ...fallback.nodes,
        ...stageIds.map((id, index) => ({
          ...createWorkflowNode('userTask', index + 1),
          id,
        })),
      ],
    } as WorkflowDefinition;
  }

  it('skips a previous stage nobody approved and goes to the one before it', () => {
    // stage_c was skipped for this case: it is a candidate but has no approval.
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_d', [
        'stage_a',
        'stage_b',
      ]),
    ).toBe('stage_b');
  });

  it('returns the start event when no earlier stage was approved', () => {
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_d', []),
    ).toBe('start');
  });

  it('returns the start event at the first stage, like PREVIOUS does', () => {
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_a', [
        'stage_b',
      ]),
    ).toBe('start');
  });

  it('takes the latest approval when a stage was approved again after a return', () => {
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_d', [
        'stage_a',
        'stage_b',
        'stage_c',
        // Returned to stage_a and approved again, after stage_c.
        'stage_a',
      ]),
    ).toBe('stage_a');
  });

  it('goes by the order of the array, not by the stage order in the graph', () => {
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_d', [
        'stage_c',
        'stage_a',
      ]),
    ).toBe('stage_a');
  });

  it('ignores approvals on stages after the node', () => {
    // A loop can leave an approval on a later stage; it is not a candidate.
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_b', [
        'stage_a',
        'stage_c',
        'stage_d',
      ]),
    ).toBe('stage_a');
  });

  it('ignores approvals on nodes that are not in the graph', () => {
    expect(
      readLastApprovedReturnTargetNodeId(createLinearWorkflow(), 'stage_c', [
        'stage_a',
        'deleted_stage',
      ]),
    ).toBe('stage_a');
  });

  it('throws when the workflow has no start event', () => {
    const definition = createLinearWorkflow();

    expect(() =>
      readLastApprovedReturnTargetNodeId(
        {
          ...definition,
          nodes: definition.nodes.filter((node) => node.type !== 'startEvent'),
        },
        'stage_d',
        [],
      ),
    ).toThrow('Workflow does not include a startEvent');
  });
});

describe('readLastApprovedStageApprovals', () => {
  const approved = (
    nodeId: string,
    decisionId: string,
  ): LastApprovedStageLog => ({
    eventType: 'TASK_DECIDED',
    nodeId,
    payload: { action: 'APPROVED', decisionId },
  });
  const recalled = (
    nodeId: string,
    decisionId: string,
  ): LastApprovedStageLog => ({
    eventType: 'TASK_RECALLED',
    nodeId,
    payload: { decisionId },
  });
  const skipped = (
    nodeId: string,
    key = 'skippedByEntryCondition',
  ): LastApprovedStageLog => ({
    eventType: 'TOKEN_ADVANCED',
    nodeId,
    payload: { [key]: true },
  });
  const resubmitted = (resubmitStrategy: string): LastApprovedStageLog => ({
    eventType: 'INSTANCE_RESUBMITTED',
    nodeId: null,
    payload: { resubmitStrategy },
  });

  it('lists the approvals a person gave, oldest first', () => {
    expect(
      readLastApprovedStageApprovals([
        approved('stage_a', 'd1'),
        approved('stage_b', 'd2'),
        approved('stage_a', 'd3'),
      ]),
    ).toEqual(['stage_a', 'stage_b', 'stage_a']);
  });

  it("lets an automatic approval of a rerun stage void that stage's older signature, not other stages'", () => {
    const autoApproved = (nodeId: string): LastApprovedStageLog => ({
      eventType: 'TASK_DECIDED',
      nodeId,
      payload: { action: 'APPROVED', automatic: 'SLA_AUTO_APPROVE' },
    });

    // stage_b was signed in the first round, returned to, then went through
    // on an SLA timeout: its latest round has no signer.
    expect(
      readLastApprovedStageApprovals([
        approved('stage_a', 'd1'),
        approved('stage_b', 'd2'),
        autoApproved('stage_b'),
      ]),
    ).toEqual(['stage_a']);
    // A person signing after the timeout approval counts again.
    expect(
      readLastApprovedStageApprovals([
        approved('stage_b', 'd2'),
        autoApproved('stage_b'),
        approved('stage_b', 'd3'),
      ]),
    ).toEqual(['stage_b']);
  });

  describe('an automatic approval with the rounds on record', () => {
    const created = (
      nodeId: string,
      taskId: string,
      tokenId: string,
    ): LastApprovedStageLog => ({
      eventType: 'TASK_CREATED',
      nodeId,
      payload: { tokenId },
      taskId,
    });
    const decided = (
      nodeId: string,
      taskId: string,
      decisionId: string,
      automatic = false,
    ): LastApprovedStageLog => ({
      eventType: 'TASK_DECIDED',
      nodeId,
      payload: {
        action: 'APPROVED',
        decisionId,
        ...(automatic ? { automatic: 'SLA_AUTO_APPROVE' } : {}),
      },
      taskId,
    });

    it('keeps a co-signer who signed in the same round before another timed out', () => {
      // stage_n needs both A and B; A signs, B's SLA approves for them.
      expect(
        readLastApprovedStageApprovals([
          created('stage_p', 'task_p', 'token_1'),
          decided('stage_p', 'task_p', 'd1'),
          created('stage_n', 'task_a', 'token_2'),
          created('stage_n', 'task_b', 'token_2'),
          decided('stage_n', 'task_a', 'd2'),
          decided('stage_n', 'task_b', 'd3', true),
        ]),
      ).toEqual(['stage_p', 'stage_n']);
    });

    it("still voids the stage's approvals from an older round", () => {
      // Round 1 on token_2 was signed; the case was returned and round 2 on
      // token_3 went through on the timeout alone.
      expect(
        readLastApprovedStageApprovals([
          created('stage_p', 'task_p', 'token_1'),
          decided('stage_p', 'task_p', 'd1'),
          created('stage_n', 'task_a', 'token_2'),
          decided('stage_n', 'task_a', 'd2'),
          created('stage_n', 'task_a2', 'token_3'),
          decided('stage_n', 'task_a2', 'd3', true),
        ]),
      ).toEqual(['stage_p']);
    });

    it('voids an older round but keeps the same round when both are on record', () => {
      expect(
        readLastApprovedStageApprovals([
          created('stage_n', 'task_a', 'token_2'),
          decided('stage_n', 'task_a', 'd1'),
          created('stage_n', 'task_a2', 'token_3'),
          created('stage_n', 'task_b2', 'token_3'),
          decided('stage_n', 'task_a2', 'd2'),
          decided('stage_n', 'task_b2', 'd3', true),
        ]),
      ).toEqual(['stage_n']);
    });
  });

  it('does not count an automatic approval, a decision that is not an approval, or a row without a node', () => {
    expect(
      readLastApprovedStageApprovals([
        {
          eventType: 'TASK_DECIDED',
          nodeId: 'stage_a',
          payload: { action: 'APPROVED', automatic: 'SLA_AUTO_APPROVE' },
        },
        {
          eventType: 'TASK_DECIDED',
          nodeId: 'stage_b',
          payload: { action: 'TRANSFERRED' },
        },
        {
          eventType: 'TASK_DECIDED',
          nodeId: null,
          payload: { action: 'APPROVED' },
        },
        {
          eventType: 'TASK_CREATED',
          nodeId: 'stage_c',
          payload: { action: 'APPROVED' },
        },
      ]),
    ).toEqual([]);
  });

  describe('a stage skipped after it was approved', () => {
    it.each([
      'skippedByEntryCondition',
      'skippedByInitiatorExclusion',
      'skippedByManagerChainReached',
      'skippedByNodeActorExclusion',
    ])('is no longer approved after %s', (key) => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          skipped('stage_b', key),
        ]),
      ).toEqual(['stage_a']);
    });

    it('only voids the skipped stage, and only what came before the skip', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          skipped('stage_b'),
          approved('stage_b', 'd3'),
        ]),
      ).toEqual(['stage_a', 'stage_b']);
    });

    it('does not treat a plain TOKEN_ADVANCED as a skip', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          {
            eventType: 'TOKEN_ADVANCED',
            nodeId: 'stage_a',
            payload: { tokenId: 'token-1' },
          },
        ]),
      ).toEqual(['stage_a']);
    });
  });

  describe('an approval taken back', () => {
    it('is no longer approved after the recall', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          recalled('stage_b', 'd2'),
        ]),
      ).toEqual(['stage_a']);
    });

    it('counts again when the signer approves anew after the recall', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          recalled('stage_b', 'd2'),
          approved('stage_b', 'd3'),
        ]),
      ).toEqual(['stage_a', 'stage_b']);
    });

    it('voids only the decision it names', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_b', 'd1'),
          approved('stage_b', 'd2'),
          recalled('stage_b', 'd2'),
        ]),
      ).toEqual(['stage_b']);
    });

    it('changes nothing when it names no decision', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          { eventType: 'TASK_RECALLED', nodeId: 'stage_a', payload: {} },
        ]),
      ).toEqual(['stage_a']);
    });
  });

  describe('a resubmission', () => {
    it('with RESTART voids every approval before it', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          resubmitted('RESTART'),
          approved('stage_a', 'd3'),
        ]),
      ).toEqual(['stage_a']);
    });

    it('with FROM_RETURN_POINT keeps the approvals before it', () => {
      expect(
        readLastApprovedStageApprovals([
          approved('stage_a', 'd1'),
          approved('stage_b', 'd2'),
          resubmitted('FROM_RETURN_POINT'),
        ]),
      ).toEqual(['stage_a', 'stage_b']);
    });
  });

  it('goes by the order of the rows it is given', () => {
    expect(
      readLastApprovedStageApprovals([
        approved('stage_b', 'd1'),
        approved('stage_a', 'd2'),
      ]),
    ).toEqual(['stage_b', 'stage_a']);
  });
});

describe('readSelectableReturnTargetNodeIds', () => {
  // start → task_1 → gateway → task_2 → task_3 → end, with task_2 also
  // notifying and a loop from task_3 back to task_2.
  function createReturnTargetWorkflow(): WorkflowDefinition {
    const fallback = readFallbackWorkflowDefinition();
    const node = (type: 'exclusiveGateway' | 'serviceTask' | 'userTask', index: number, id: string) => ({
      ...createWorkflowNode(type, index),
      id,
    });
    const edge = (source: string, target: string) => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep' as const,
    });

    return {
      ...fallback,
      edges: [
        edge('start', 'task_1'),
        edge('task_1', 'gateway'),
        edge('gateway', 'task_2'),
        edge('task_2', 'notify'),
        edge('task_2', 'task_3'),
        edge('task_3', 'task_2'),
        edge('task_3', 'end'),
      ],
      nodes: [
        ...fallback.nodes,
        node('userTask', 1, 'task_1'),
        node('exclusiveGateway', 2, 'gateway'),
        node('userTask', 3, 'task_2'),
        node('serviceTask', 4, 'notify'),
        node('userTask', 5, 'task_3'),
      ],
    } as WorkflowDefinition;
  }

  it('offers the applicant and the user tasks before the node, in definition order', () => {
    expect(
      readSelectableReturnTargetNodeIds(createReturnTargetWorkflow(), 'task_2'),
    ).toEqual(['start', 'task_1']);
  });

  it('leaves out a later stage that loops back, since returning there skips ahead', () => {
    // task_3 has a path back to task_2, but the case reaches task_3 only
    // through task_2: returning there would skip task_2's own approval.
    expect(
      readSelectableReturnTargetNodeIds(createReturnTargetWorkflow(), 'task_2'),
    ).not.toContain('task_3');
  });

  it('offers the stages on every branch before a join', () => {
    const fallback = readFallbackWorkflowDefinition();
    const task = (index: number, id: string) => ({
      ...createWorkflowNode('userTask', index),
      id,
    });
    const edge = (source: string, target: string) => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep' as const,
    });
    const definition = {
      ...fallback,
      edges: [
        edge('start', 'branch_a'),
        edge('start', 'branch_b'),
        edge('branch_a', 'join'),
        edge('branch_b', 'join'),
        edge('join', 'end'),
      ],
      nodes: [
        ...fallback.nodes,
        task(1, 'branch_a'),
        task(2, 'branch_b'),
        task(3, 'join'),
      ],
    } as WorkflowDefinition;

    expect(readSelectableReturnTargetNodeIds(definition, 'join')).toEqual([
      'start',
      'branch_a',
      'branch_b',
    ]);
    expect(readSelectableReturnTargetNodeIds(definition, 'branch_a')).toEqual([
      'start',
    ]);
  });

  it('offers the stages on every branch of a parallel gateway fork and join', () => {
    const fallback = readFallbackWorkflowDefinition();
    const task = (index: number, id: string) => ({
      ...createWorkflowNode('userTask', index),
      id,
    });
    // The designer palette has no parallel gateway; a definition can still
    // hold one, so the node is built from a gateway and retyped.
    const parallelGateway = (index: number, id: string) => ({
      ...createWorkflowNode('exclusiveGateway', index),
      id,
      type: 'parallelGateway' as const,
    });
    const edge = (source: string, target: string) => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep' as const,
    });
    const definition = {
      ...fallback,
      edges: [
        edge('start', 'fork'),
        edge('fork', 'branch_a'),
        edge('fork', 'branch_b'),
        edge('branch_a', 'merge'),
        edge('branch_b', 'merge'),
        edge('merge', 'after_join'),
        edge('after_join', 'end'),
      ],
      nodes: [
        ...fallback.nodes,
        parallelGateway(1, 'fork'),
        task(2, 'branch_a'),
        task(3, 'branch_b'),
        parallelGateway(4, 'merge'),
        task(5, 'after_join'),
      ],
    } as WorkflowDefinition;

    expect(readSelectableReturnTargetNodeIds(definition, 'after_join')).toEqual(
      ['start', 'branch_a', 'branch_b'],
    );
    expect(readSelectableReturnTargetNodeIds(definition, 'branch_b')).toEqual([
      'start',
    ]);
  });

  it('leaves out gateways, notify steps, the end event and the node itself', () => {
    const targets = readSelectableReturnTargetNodeIds(
      createReturnTargetWorkflow(),
      'task_3',
    );

    expect(targets).toEqual(['start', 'task_1', 'task_2']);
    expect(targets).not.toContain('gateway');
    expect(targets).not.toContain('notify');
    expect(targets).not.toContain('end');
    expect(targets).not.toContain('task_3');
  });

  it('offers only the applicant at the first stage', () => {
    expect(
      readSelectableReturnTargetNodeIds(createReturnTargetWorkflow(), 'task_1'),
    ).toEqual(['start']);
  });
});

describe('DYNAMIC_FORM validation', () => {
  it('rejects a blank form field', () => {
    expect(
      readApproverResolverIssue({ formPath: ' ', type: 'DYNAMIC_FORM' }),
    ).toBe('簽核節點需要指定表單欄位。');
  });

  it('accepts a chosen form field', () => {
    expect(
      readApproverResolverIssue({ formPath: 'owner', type: 'DYNAMIC_FORM' }),
    ).toBeNull();
  });
});

describe('ORG_MANAGER_CHAIN validation', () => {
  const CHAIN: ApproverResolver = {
    minPositionLevel: 3,
    type: 'ORG_MANAGER_CHAIN',
  };

  it('accepts an integer level', () => {
    expect(readApproverResolverIssue(CHAIN)).toBeNull();
  });

  it.each([2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects a non-integer level (%s)',
    (minPositionLevel) => {
      expect(readApproverResolverIssue({ ...CHAIN, minPositionLevel })).toBe(
        '簽核節點需要指定有效的職等門檻。',
      );
    },
  );

  it('rejects a DIRECT fallback with a blank member id', () => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        fallback: { memberId: ' ', type: 'DIRECT' },
      }),
    ).toBe('簽核節點需要指定改派固定人。');
  });

  it('rejects a POSITION fallback with a blank position id', () => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        fallback: { positionId: ' ', type: 'POSITION' },
      }),
    ).toBe('簽核節點需要指定改派職位。');
  });

  it('accepts a POSITION fallback with a position id on every manager resolver', () => {
    const fallback = { positionId: 'position-cfo', type: 'POSITION' } as const;

    expect(readApproverResolverIssue({ ...CHAIN, fallback })).toBeNull();
    expect(readApproverResolverIssue({ ...ONE_MANAGER, fallback })).toBeNull();
    expect(
      readApproverResolverIssue({
        fallback,
        orgUnitId: 'org-1',
        type: 'ORG_UNIT_MANAGER',
      }),
    ).toBeNull();
  });

  it('never counts a POSITION fallback as a design-time approver', () => {
    // Holders are only known at run time, so the fallback must not make a
    // QUORUM policy look unsatisfiable (which would block publishing).
    const withPositionFallback: ApproverResolver = {
      ...ONE_MANAGER,
      fallback: { positionId: 'position-cfo', type: 'POSITION' },
    };

    expect(readDesignTimeApproverCount(withPositionFallback)).toBeNull();
    expect(isDecisionPolicyUnsatisfiable(quorum(4), withPositionFallback)).toBe(
      false,
    );
  });

  it('flags every policy that lets one manager close the node', () => {
    expect(
      isOrgManagerChainDecisionPolicyInvalid(CHAIN, { type: 'SINGLE' }),
    ).toBe(true);
    expect(
      isOrgManagerChainDecisionPolicyInvalid(CHAIN, { type: 'PARALLEL_ANY' }),
    ).toBe(true);
    expect(isOrgManagerChainDecisionPolicyInvalid(CHAIN, quorum(2))).toBe(true);
    expect(isOrgManagerChainDecisionPolicyInvalid(CHAIN, undefined)).toBe(true);
  });

  it('accepts SEQUENTIAL and PARALLEL_ALL, and ignores other resolvers', () => {
    expect(
      isOrgManagerChainDecisionPolicyInvalid(CHAIN, { type: 'SEQUENTIAL' }),
    ).toBe(false);
    expect(
      isOrgManagerChainDecisionPolicyInvalid(CHAIN, { type: 'PARALLEL_ALL' }),
    ).toBe(false);
    expect(
      isOrgManagerChainDecisionPolicyInvalid(ONE_MANAGER, { type: 'SINGLE' }),
    ).toBe(false);
  });

  it('reports the node whose policy would let one manager close it', () => {
    const issue = readWorkflowDefinitionIssue(
      definitionWithUserTask(CHAIN, { type: 'SINGLE' }),
    );

    expect(issue).toContain('部門會簽');
    expect(issue).toContain('「依序簽核或全部同意」');
    expect(
      readWorkflowDefinitionIssue(
        definitionWithUserTask(CHAIN, { type: 'SEQUENTIAL' }),
      ),
    ).toBeNull();
  });
});

describe('table field conditions', () => {
  const TABLE_FIELD: FormFieldDefinition = {
    columns: [
      { fieldKey: 'qty', label: 'Quantity', required: true, type: 'number' },
    ],
    fieldKey: 'items',
    label: 'Items',
    required: true,
    type: 'table',
  };
  const TEXT_FIELD: FormFieldDefinition = {
    fieldKey: 'note',
    label: 'Note',
    required: false,
    type: 'text',
  };

  it('offers only emptiness operators for a table', () => {
    expect(readConditionOperatorIds(TABLE_FIELD)).toEqual([
      'IS_FILLED',
      'IS_EMPTY',
    ]);
    expect(readConditionOperatorIds(TEXT_FIELD)).toEqual([
      'EQUALS',
      'NOT_EQUALS',
      'IS_FILLED',
      'IS_EMPTY',
    ]);
  });

  it('compiles table emptiness to a row count, not a string comparison', () => {
    expect(readConditionExpression(TABLE_FIELD, 'IS_FILLED', undefined)).toBe(
      'has(form.items) && (form.items != null && size(form.items) > 0)',
    );
    expect(readConditionExpression(TABLE_FIELD, 'IS_EMPTY', undefined)).toBe(
      '!(has(form.items) && (form.items != null && size(form.items) > 0))',
    );
    expect(readConditionExpression(TEXT_FIELD, 'IS_FILLED', undefined)).toBe(
      'has(form.note) && (form.note != null && form.note != "")',
    );
  });

  it('refuses to compile value operators against a table', () => {
    expect(readConditionExpression(TABLE_FIELD, 'EQUALS', '1')).toBeUndefined();
  });
});

describe('member field conditions', () => {
  const MEMBER_FIELD: FormFieldDefinition = {
    fieldKey: 'reviewer',
    label: 'Reviewer',
    required: false,
    type: 'member',
  };

  it('offers only emptiness operators for a member', () => {
    expect(readConditionOperatorIds(MEMBER_FIELD)).toEqual([
      'IS_FILLED',
      'IS_EMPTY',
    ]);
  });

  it('compiles emptiness without size() so an explicit null cannot throw', () => {
    expect(readConditionExpression(MEMBER_FIELD, 'IS_FILLED', undefined)).toBe(
      'has(form.reviewer) && (form.reviewer != null && (form.reviewer != "" && form.reviewer != []))',
    );
    expect(readConditionExpression(MEMBER_FIELD, 'IS_EMPTY', undefined)).toBe(
      '!(has(form.reviewer) && (form.reviewer != null && (form.reviewer != "" && form.reviewer != [])))',
    );
  });

  it('refuses to compile value operators against a member', () => {
    expect(
      readConditionExpression(MEMBER_FIELD, 'EQUALS', 'm1'),
    ).toBeUndefined();
  });

  it('feeds a webhook string when single and stringArray when multiple', () => {
    const multiple: FormFieldDefinition = { ...MEMBER_FIELD, multiple: true };

    expect(
      isFormFieldCompatibleWithWebhookParameter(MEMBER_FIELD, 'string'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(MEMBER_FIELD, 'stringArray'),
    ).toBe(false);
    expect(
      isFormFieldCompatibleWithWebhookParameter(multiple, 'stringArray'),
    ).toBe(true);
    expect(isFormFieldCompatibleWithWebhookParameter(multiple, 'string')).toBe(
      false,
    );
    expect(isFormFieldCompatibleWithWebhookParameter(multiple, 'number')).toBe(
      false,
    );
  });
});

const NOBODY: ApproverResolver = { memberIds: [], type: 'DIRECT' };

const ERP_WEBHOOK: NotifyWebhookTarget = {
  bindings: [
    { from: { fieldKey: 'amount', kind: 'FIELD' }, parameter: 'amount' },
    { from: { kind: 'CONSTANT', value: 'PO' }, parameter: 'documentType' },
    { from: { kind: 'CONTEXT', path: 'instance.id' }, parameter: 'caseId' },
  ],
  endpoint: { key: 'erp.purchase-approved', version: 1 },
  id: 'webhook_erp',
};

function notifyAction(
  recipients: ApproverResolver,
  webhooks?: readonly NotifyWebhookTarget[],
): ServiceAction {
  return {
    channels: ['IN_APP'],
    recipients,
    type: 'NOTIFY',
    ...(webhooks ? { webhooks } : {}),
  };
}

function definitionWithNotify(action: ServiceAction): WorkflowDefinition {
  const fallback = readFallbackWorkflowDefinition();

  return {
    ...fallback,
    nodes: [
      ...fallback.nodes,
      {
        data: { action, label: '通知 ERP', triggerMode: 'AND' },
        id: 'notify',
        position: { x: 300, y: 320 },
        type: 'serviceTask',
      },
    ],
  };
}

function field(
  type: FormFieldDefinition['type'],
  extra: Readonly<Record<string, unknown>> = {},
): FormFieldDefinition {
  return {
    fieldKey: 'f',
    label: 'F',
    required: false,
    type,
    ...extra,
  } as FormFieldDefinition;
}

describe('readWorkflowDefinitionIssue — NOTIFY nodes', () => {
  it('requires a recipient or a webhook', () => {
    expect(
      readWorkflowDefinitionIssue(definitionWithNotify(notifyAction(NOBODY))),
    ).toBe('知會節點需要至少一位知會對象或一個 Webhook。');
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(notifyAction(NOBODY, [])),
      ),
    ).toBe('知會節點需要至少一位知會對象或一個 Webhook。');
  });

  it('accepts a webhook-only node', () => {
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(notifyAction(NOBODY, [ERP_WEBHOOK])),
      ),
    ).toBeNull();
  });

  it('accepts a member-only node, as before', () => {
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(notifyAction(THREE_MEMBERS)),
      ),
    ).toBeNull();
  });

  it('no longer reports a configured runtime resolver as missing recipients', () => {
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(
          notifyAction({ positionId: 'p1', type: 'POSITION' }),
        ),
      ),
    ).toBeNull();
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(
          notifyAction({ orgUnitId: 'ou1', type: 'ORG_UNIT_MEMBER' }),
        ),
      ),
    ).toBeNull();
  });

  it('still reports a half-configured runtime resolver, webhooks or not', () => {
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(
          notifyAction({ positionId: ' ', type: 'POSITION' }, [ERP_WEBHOOK]),
        ),
      ),
    ).toBe('知會節點需要指定職位。');
  });

  it('names the node and the webhook position for a webhook problem', () => {
    const issue = readWorkflowDefinitionIssue(
      definitionWithNotify(
        notifyAction(THREE_MEMBERS, [
          ERP_WEBHOOK,
          {
            ...ERP_WEBHOOK,
            endpoint: { key: '', version: 1 },
            id: 'webhook_2',
          },
        ]),
      ),
    );

    expect(issue).toBe('知會節點「通知 ERP」的第 2 個 Webhook需要選擇端點。');
  });
});

describe('readNotifyWebhookStructureIssues', () => {
  function codes(webhooks: unknown): readonly string[] {
    return readNotifyWebhookStructureIssues(webhooks).map(
      (issue) => issue.code,
    );
  }

  it('accepts a missing list, an empty list and a well-formed target', () => {
    expect(codes(undefined)).toEqual([]);
    expect(codes([])).toEqual([]);
    expect(codes([ERP_WEBHOOK])).toEqual([]);
  });

  it('rejects a non-array list and non-object targets', () => {
    expect(codes({})).toEqual(['WEBHOOKS_NOT_ARRAY']);
    expect(codes(null)).toEqual(['WEBHOOKS_NOT_ARRAY']);
    expect(codes(['x'])).toEqual(['TARGET_INVALID']);
  });

  it('caps the number of targets per node', () => {
    const targets = Array.from(
      { length: NOTIFY_WEBHOOK_TARGET_LIMIT + 1 },
      (_, index) => ({ ...ERP_WEBHOOK, id: `webhook_${index}` }),
    );

    expect(codes(targets)).toEqual(['TARGET_LIMIT_EXCEEDED']);
    expect(codes(targets.slice(1))).toEqual([]);
  });

  it('requires a unique, non-blank target id', () => {
    expect(codes([{ ...ERP_WEBHOOK, id: ' ' }])).toEqual([
      'TARGET_ID_REQUIRED',
    ]);
    expect(codes([ERP_WEBHOOK, ERP_WEBHOOK])).toEqual(['TARGET_ID_DUPLICATE']);
    expect(
      readNotifyWebhookStructureIssues([ERP_WEBHOOK, ERP_WEBHOOK])[0]
        ?.targetIndex,
    ).toBe(1);
  });

  it('requires an endpoint key and a positive integer version', () => {
    expect(
      codes([{ ...ERP_WEBHOOK, endpoint: { key: '', version: 1 } }]),
    ).toEqual(['ENDPOINT_KEY_REQUIRED']);
    [0, -1, 1.5, '1', undefined].forEach((version) => {
      expect(
        codes([{ ...ERP_WEBHOOK, endpoint: { key: 'erp', version } }]),
      ).toEqual(['ENDPOINT_VERSION_INVALID']);
    });
    expect(codes([{ ...ERP_WEBHOOK, endpoint: null }])).toEqual([
      'ENDPOINT_KEY_REQUIRED',
      'ENDPOINT_VERSION_INVALID',
    ]);
  });

  it('requires bindings to be a list of objects with a unique parameter', () => {
    expect(codes([{ ...ERP_WEBHOOK, bindings: {} }])).toEqual([
      'BINDINGS_NOT_ARRAY',
    ]);
    expect(codes([{ ...ERP_WEBHOOK, bindings: [1] }])).toEqual([
      'BINDING_INVALID',
    ]);
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          bindings: [{ from: { kind: 'CONSTANT', value: 1 }, parameter: '' }],
        },
      ]),
    ).toEqual(['BINDING_PARAMETER_REQUIRED']);

    const duplicate = readNotifyWebhookStructureIssues([
      {
        ...ERP_WEBHOOK,
        bindings: [ERP_WEBHOOK.bindings[0], ERP_WEBHOOK.bindings[0]],
      },
    ]);

    expect(duplicate).toEqual([
      {
        bindingIndex: 1,
        code: 'BINDING_PARAMETER_DUPLICATE',
        parameter: 'amount',
        property: null,
        targetIndex: 0,
      },
    ]);
  });

  it('validates each binding source kind', () => {
    function sourceCodes(from: unknown): readonly string[] {
      return codes([{ ...ERP_WEBHOOK, bindings: [{ from, parameter: 'p' }] }]);
    }

    expect(sourceCodes({ fieldKey: ' ', kind: 'FIELD' })).toEqual([
      'BINDING_FIELD_KEY_REQUIRED',
    ]);
    expect(sourceCodes({ kind: 'CONTEXT', path: 'instance.formData' })).toEqual(
      ['BINDING_CONTEXT_PATH_INVALID'],
    );
    expect(sourceCodes({ kind: 'CONSTANT', value: { nested: true } })).toEqual([
      'BINDING_CONSTANT_INVALID',
    ]);
    expect(sourceCodes({ kind: 'CONSTANT', value: Number.NaN })).toEqual([
      'BINDING_CONSTANT_INVALID',
    ]);
    expect(sourceCodes({ kind: 'CONSTANT' })).toEqual([
      'BINDING_CONSTANT_INVALID',
    ]);
    expect(sourceCodes({ kind: 'CEL', expression: 'form.amount' })).toEqual([
      'BINDING_SOURCE_INVALID',
    ]);
    expect(sourceCodes(null)).toEqual(['BINDING_SOURCE_INVALID']);
    expect(sourceCodes({ kind: 'CONSTANT', value: null })).toEqual([]);
    expect(sourceCodes({ kind: 'CONSTANT', value: false })).toEqual([]);
  });

  it('accepts an EXPRESSION source by shape only (ADR 22 §3.7)', () => {
    function sourceIssues(
      from: unknown,
    ): readonly (readonly [string, string | null])[] {
      return readNotifyWebhookStructureIssues([
        { ...ERP_WEBHOOK, bindings: [{ from, parameter: 'p' }] },
      ]).map((issue) => [issue.code, issue.property]);
    }

    // Whatever the text says: the browser never parses CEL, the backend
    // publish lint does.
    expect(sourceIssues({ expression: 'form.amount * 2', kind: 'EXPRESSION' }))
      .toEqual([]);
    expect(sourceIssues({ expression: 'not cel at all ((', kind: 'EXPRESSION' }))
      .toEqual([]);
    expect(sourceIssues({ expression: '  ', kind: 'EXPRESSION' })).toEqual([
      ['BINDING_EXPRESSION_REQUIRED', null],
    ]);
    expect(sourceIssues({ kind: 'EXPRESSION' })).toEqual([
      ['BINDING_EXPRESSION_REQUIRED', null],
    ]);
    expect(sourceIssues({ expression: 1, kind: 'EXPRESSION' })).toEqual([
      ['BINDING_EXPRESSION_REQUIRED', null],
    ]);
    // No dialect, row or anything else rides along with it.
    expect(
      sourceIssues({
        dialect: 'cel-legacy',
        expression: 'form.amount',
        kind: 'EXPRESSION',
      }),
    ).toEqual([['UNKNOWN_PROPERTY', 'from.dialect']]);
  });
});

describe('isFormFieldCompatibleWithWebhookParameter', () => {
  it('matches each parameter type to the fields whose value fits it', () => {
    expect(
      isFormFieldCompatibleWithWebhookParameter(field('text'), 'string'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(field('datetime'), 'string'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('radio', { options: [] }),
        'string',
      ),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('select', { options: [] }),
        'string',
      ),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(field('number'), 'string'),
    ).toBe(false);

    expect(
      isFormFieldCompatibleWithWebhookParameter(field('money'), 'number'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(field('text'), 'number'),
    ).toBe(false);

    expect(
      isFormFieldCompatibleWithWebhookParameter(field('boolean'), 'boolean'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('checkbox', { options: [] }),
        'boolean',
      ),
    ).toBe(false);
  });

  it('follows the selection mode of option fields', () => {
    const multiSelect = field('select', { mode: 'multiple', options: [] });
    const checkbox = field('checkbox', { options: [] });

    expect(
      isFormFieldCompatibleWithWebhookParameter(multiSelect, 'stringArray'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(checkbox, 'stringArray'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(multiSelect, 'string'),
    ).toBe(false);
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('autocomplete', { options: [] }),
        'stringArray',
      ),
    ).toBe(false);
  });

  it('lets json take any field, including tables and uploads', () => {
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('table', { columns: [] }),
        'json',
      ),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(field('file_upload'), 'json'),
    ).toBe(true);
    expect(
      isFormFieldCompatibleWithWebhookParameter(
        field('table', { columns: [] }),
        'string',
      ),
    ).toBe(false);
  });
});

describe('isNotifyWebhookValueCompatibleWithParameter', () => {
  it('checks primitive types strictly and lets null through', () => {
    expect(isNotifyWebhookValueCompatibleWithParameter('a', 'string')).toBe(
      true,
    );
    expect(isNotifyWebhookValueCompatibleWithParameter(1, 'string')).toBe(
      false,
    );
    expect(isNotifyWebhookValueCompatibleWithParameter(1, 'number')).toBe(true);
    expect(
      isNotifyWebhookValueCompatibleWithParameter(Infinity, 'number'),
    ).toBe(false);
    expect(isNotifyWebhookValueCompatibleWithParameter(true, 'boolean')).toBe(
      true,
    );
    expect(
      isNotifyWebhookValueCompatibleWithParameter(['a'], 'stringArray'),
    ).toBe(true);
    expect(
      isNotifyWebhookValueCompatibleWithParameter(['a', 1], 'stringArray'),
    ).toBe(false);
    expect(isNotifyWebhookValueCompatibleWithParameter({ a: 1 }, 'json')).toBe(
      true,
    );
    expect(isNotifyWebhookValueCompatibleWithParameter(null, 'number')).toBe(
      true,
    );
  });
});

describe('notify webhook helpers', () => {
  it('creates an empty target with an injected id', () => {
    expect(
      createNotifyWebhookTarget(
        { key: 'erp', version: 2 },
        () => 'webhook_fixed',
      ),
    ).toEqual({
      bindings: [],
      endpoint: { key: 'erp', version: 2 },
      id: 'webhook_fixed',
    });
  });

  it('generates distinct default ids', () => {
    const first = createNotifyWebhookTarget({ key: 'erp', version: 1 });
    const second = createNotifyWebhookTarget({ key: 'erp', version: 1 });

    expect(first.id).toMatch(/^webhook_/);
    expect(first.id).not.toBe(second.id);
  });

  it('treats only a DIRECT resolver without members as empty', () => {
    expect(isNotifyRecipientsEmpty(NOBODY)).toBe(true);
    expect(isNotifyRecipientsEmpty(THREE_MEMBERS)).toBe(false);
    expect(isNotifyRecipientsEmpty(ONE_MANAGER)).toBe(false);
    expect(isNotifyRecipientsEmpty(undefined)).toBe(false);
  });
});

describe('notify webhook hardening', () => {
  function codes(webhooks: unknown): readonly string[] {
    return readNotifyWebhookStructureIssues(webhooks).map(
      (issue) => issue.code,
    );
  }

  it('rejects a URL, headers or any other key the template must not carry', () => {
    const issues = readNotifyWebhookStructureIssues([
      {
        ...ERP_WEBHOOK,
        bindings: [
          {
            from: {
              expression: 'form.amount',
              fieldKey: 'amount',
              kind: 'FIELD',
            },
            label: 'Amount',
            parameter: 'amount',
          },
        ],
        endpoint: { key: 'erp', secret: 's3cr3t', version: 1 },
        headers: { Authorization: 'Bearer x' },
        url: 'https://erp.example.com/hook',
      },
    ]);

    expect(
      issues.map((issue) => [issue.code, issue.bindingIndex, issue.property]),
    ).toEqual([
      ['UNKNOWN_PROPERTY', null, 'headers'],
      ['UNKNOWN_PROPERTY', null, 'url'],
      ['UNKNOWN_PROPERTY', null, 'endpoint.secret'],
      ['UNKNOWN_PROPERTY', 0, 'label'],
      ['UNKNOWN_PROPERTY', 0, 'from.expression'],
    ]);
    expect(
      readWorkflowDefinitionIssue(
        definitionWithNotify(
          notifyAction(THREE_MEMBERS, [
            {
              ...ERP_WEBHOOK,
              url: 'https://erp.example.com/hook',
            } as NotifyWebhookTarget,
          ]),
        ),
      ),
    ).toBe(
      '知會節點「通知 ERP」的第 1 個 Webhook包含不支援的設定「url」，請移除後重新新增。',
    );
  });

  it('only checks source keys against the kind actually declared', () => {
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          bindings: [{ from: { kind: 'CONSTANT', value: 1 }, parameter: 'p' }],
        },
      ]),
    ).toEqual([]);
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          bindings: [
            {
              from: { fieldKey: 'a', kind: 'CONSTANT', value: 1 },
              parameter: 'p',
            },
          ],
        },
      ]),
    ).toEqual(['UNKNOWN_PROPERTY']);
  });

  it('caps the endpoint version at the outbox column range', () => {
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          endpoint: {
            key: 'erp',
            version: NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX,
          },
        },
      ]),
    ).toEqual([]);
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          endpoint: {
            key: 'erp',
            version: NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX + 1,
          },
        },
      ]),
    ).toEqual(['ENDPOINT_VERSION_INVALID']);
  });

  it('compares target ids and parameters after trimming', () => {
    expect(
      codes([ERP_WEBHOOK, { ...ERP_WEBHOOK, id: ' webhook_erp ' }]),
    ).toEqual(['TARGET_ID_DUPLICATE']);
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          bindings: [
            { from: { kind: 'CONSTANT', value: 1 }, parameter: 'amount' },
            { from: { kind: 'CONSTANT', value: 2 }, parameter: 'amount ' },
          ],
        },
      ]),
    ).toEqual(['BINDING_PARAMETER_DUPLICATE']);
  });

  it('ignores keys holding undefined, which JSON drops anyway', () => {
    expect(
      codes([
        {
          ...ERP_WEBHOOK,
          endpoint: { ...ERP_WEBHOOK.endpoint, secret: undefined },
          url: undefined,
        },
      ]),
    ).toEqual([]);
  });

  it('calls out a malformed recipient resolver on a node that has webhooks', () => {
    const action = {
      channels: ['IN_APP'],
      recipients: null,
      type: 'NOTIFY',
      webhooks: [ERP_WEBHOOK],
    } as unknown as ServiceAction;

    expect(readWorkflowDefinitionIssue(definitionWithNotify(action))).toBe(
      '知會節點的知會對象設定格式錯誤。',
    );
  });

  it('reports missing recipients instead of throwing', () => {
    const action = {
      channels: ['IN_APP'],
      recipients: null,
      type: 'NOTIFY',
    } as unknown as ServiceAction;

    expect(readWorkflowDefinitionIssue(definitionWithNotify(action))).toBe(
      '知會節點需要至少一位知會對象或一個 Webhook。',
    );
  });

  it('ignores nodes that are not NOTIFY service tasks', () => {
    const [start] = readFallbackWorkflowDefinition().nodes;

    expect(start && readNotifyServiceTaskIssue(start)).toBeNull();
  });

  it('lists every context path exactly once', () => {
    expect([...NOTIFY_WEBHOOK_CONTEXT_PATHS].sort()).toEqual([
      'initiator.memberId',
      'instance.id',
      'instance.templateId',
      'instance.templateVersionId',
      'instance.title',
      'node.id',
      'node.label',
    ]);
  });
});

describe('readNotifyWebhookTargetCatalogIssues', () => {
  const endpoint = {
    parameters: [
      { key: 'amount', required: true, type: 'number' as const },
      { key: 'title', required: false, type: 'string' as const },
      { key: 'urgent', required: false, type: 'boolean' as const },
    ],
  };
  const formFields = [
    field('money', { fieldKey: 'total' }),
    field('text', { fieldKey: 'note' }),
  ];

  function target(
    bindings: NotifyWebhookTarget['bindings'],
  ): NotifyWebhookTarget {
    return { bindings, endpoint: { key: 'erp.po', version: 1 }, id: 'wh' };
  }

  it('leaves the type of an EXPRESSION source to the backend', () => {
    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint,
        formFields,
        target: target([
          {
            from: { expression: 'form.total * 2', kind: 'EXPRESSION' },
            parameter: 'amount',
          },
          {
            from: { expression: 'form.note', kind: 'EXPRESSION' },
            parameter: 'urgent',
          },
        ]),
      }),
    ).toEqual([]);
    // Everything else about the binding is still checked.
    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint,
        formFields,
        target: target([
          {
            from: { expression: 'form.note', kind: 'EXPRESSION' },
            parameter: 'nope',
          },
        ]),
      }).map((issue) => issue.code),
    ).toEqual(['PARAMETER_REQUIRED', 'PARAMETER_UNKNOWN']);
  });

  it('reports only the endpoint when it is missing or deprecated', () => {
    const bindings: NotifyWebhookTarget['bindings'] = [
      { from: { kind: 'CONSTANT', value: 'x' }, parameter: 'nope' },
    ];

    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint: null,
        formFields,
        target: target(bindings),
      }).map((issue) => issue.code),
    ).toEqual(['ENDPOINT_MISSING']);
    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint: { ...endpoint, deprecated: true },
        formFields,
        target: target(bindings),
      }).map((issue) => issue.code),
    ).toEqual(['ENDPOINT_DEPRECATED']);
    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint: { ...endpoint, deprecated: true, disabled: true },
        formFields,
        target: target(bindings),
      }).map((issue) => issue.code),
    ).toEqual(['ENDPOINT_DISABLED']);
  });

  it('passes a target whose bindings fit the endpoint and the form', () => {
    expect(
      readNotifyWebhookTargetCatalogIssues({
        endpoint,
        formFields,
        target: target([
          { from: { fieldKey: 'total', kind: 'FIELD' }, parameter: 'amount' },
          {
            from: { kind: 'CONTEXT', path: 'instance.title' },
            parameter: 'title',
          },
          { from: { kind: 'CONSTANT', value: true }, parameter: 'urgent' },
        ]),
      }),
    ).toEqual([]);
  });

  it('reports each rule the backend publish lint enforces', () => {
    const codes = (
      bindings: NotifyWebhookTarget['bindings'],
    ): readonly string[] =>
      readNotifyWebhookTargetCatalogIssues({
        endpoint,
        formFields,
        target: target(bindings),
      }).map((issue) => issue.code);

    expect(codes([])).toEqual(['PARAMETER_REQUIRED']);
    expect(
      codes([
        { from: { fieldKey: 'total', kind: 'FIELD' }, parameter: 'amount' },
        { from: { kind: 'CONSTANT', value: 1 }, parameter: 'ghost' },
      ]),
    ).toEqual(['PARAMETER_UNKNOWN']);
    expect(
      codes([
        { from: { fieldKey: 'gone', kind: 'FIELD' }, parameter: 'amount' },
      ]),
    ).toEqual(['FIELD_MISSING']);
    expect(
      codes([
        { from: { fieldKey: 'note', kind: 'FIELD' }, parameter: 'amount' },
      ]),
    ).toEqual(['FIELD_INCOMPATIBLE']);
    expect(
      codes([{ from: { kind: 'CONSTANT', value: null }, parameter: 'amount' }]),
    ).toEqual(['CONSTANT_REQUIRED_NULL']);
    expect(
      codes([
        { from: { kind: 'CONSTANT', value: 'many' }, parameter: 'amount' },
      ]),
    ).toEqual(['CONSTANT_INCOMPATIBLE']);
    expect(
      codes([
        { from: { kind: 'CONTEXT', path: 'instance.id' }, parameter: 'amount' },
      ]),
    ).toEqual(['CONTEXT_INCOMPATIBLE']);
  });

  it('words an issue for the designer with the node, position and endpoint', () => {
    const [issue] = readNotifyWebhookTargetCatalogIssues({
      endpoint,
      formFields,
      target: target([]),
    });

    expect(
      readNotifyWebhookCatalogIssueMessage({
        endpointLabel: 'ERP 採購單',
        issue: issue as NonNullable<typeof issue>,
        nodeLabel: '通知 ERP',
        targetIndex: 1,
      }),
    ).toBe(
      '知會節點「通知 ERP」的第 2 個 Webhook（ERP 採購單）的必填參數「amount」尚未設定。',
    );
  });
});

describe('approver sources — form, organization and prior nodes', () => {
  const FALLBACK_DIRECT_BLANK = { memberId: ' ', type: 'DIRECT' } as const;
  const FALLBACK_POSITION_BLANK = { positionId: ' ', type: 'POSITION' } as const;
  const COMPLETE: readonly (readonly [string, ApproverResolver])[] = [
    [
      'FORM_MEMBER_MANAGER',
      { formPath: 'owner', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
    ],
    [
      'FORM_ORG_UNIT_MANAGER',
      { formPath: 'dept', type: 'FORM_ORG_UNIT_MANAGER' },
    ],
    ['NODE_ACTOR', { nodeIds: ['a'], type: 'NODE_ACTOR' }],
    [
      'NODE_ACTOR_MANAGER',
      { levelsUp: 1, nodeIds: ['a'], type: 'NODE_ACTOR_MANAGER' },
    ],
  ];

  it.each(COMPLETE)('accepts a complete %s resolver', (_name, resolver) => {
    expect(readApproverResolverIssue(resolver)).toBeNull();
  });

  it.each([
    [
      'an empty formPath on FORM_MEMBER_MANAGER',
      { formPath: ' ', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
      '簽核節點需要指定表單欄位。',
    ],
    [
      'an empty formPath on FORM_ORG_UNIT_MANAGER',
      { formPath: '', type: 'FORM_ORG_UNIT_MANAGER' },
      '簽核節點需要指定表單欄位。',
    ],
    [
      'levelsUp 0 on FORM_MEMBER_MANAGER',
      { formPath: 'owner', levelsUp: 0, type: 'FORM_MEMBER_MANAGER' },
      '簽核節點需要指定有效的主管層級。',
    ],
    [
      'levelsUp 0 on NODE_ACTOR_MANAGER',
      { levelsUp: 0, nodeIds: ['a'], type: 'NODE_ACTOR_MANAGER' },
      '簽核節點需要指定有效的主管層級。',
    ],
    [
      'empty nodeIds on NODE_ACTOR',
      { nodeIds: [], type: 'NODE_ACTOR' },
      '簽核節點需要指定前面的簽核關卡。',
    ],
    [
      'empty nodeIds on NODE_ACTOR_MANAGER',
      { levelsUp: 1, nodeIds: [], type: 'NODE_ACTOR_MANAGER' },
      '簽核節點需要指定前面的簽核關卡。',
    ],
  ] as const)('rejects %s', (_name, resolver, message) => {
    expect(readApproverResolverIssue(resolver as ApproverResolver)).toBe(
      message,
    );
  });

  it.each(COMPLETE.filter(([name]) => name !== 'NODE_ACTOR'))(
    'checks a blank fallback on %s like on the older manager sources',
    (_name, resolver) => {
      expect(
        readApproverResolverIssue({
          ...resolver,
          fallback: FALLBACK_DIRECT_BLANK,
        } as ApproverResolver),
      ).toBe('簽核節點需要指定改派固定人。');
      expect(
        readApproverResolverIssue({
          ...resolver,
          fallback: FALLBACK_POSITION_BLANK,
        } as ApproverResolver),
      ).toBe('簽核節點需要指定改派職位。');
      expect(
        readApproverResolverIssue({
          ...resolver,
          fallback: { memberId: 'm1', type: 'DIRECT' },
        } as ApproverResolver),
      ).toBeNull();
    },
  );

  it('keeps the original message for an ORG_UNIT_MANAGER without orgUnitId (control)', () => {
    expect(
      readApproverResolverIssue({ orgUnitId: ' ', type: 'ORG_UNIT_MANAGER' }),
    ).toBe('簽核節點需要指定組織。');
  });

  it('keeps checking the fallback of the older manager sources (control)', () => {
    expect(
      readApproverResolverIssue({
        ...ONE_MANAGER,
        fallback: FALLBACK_DIRECT_BLANK,
      }),
    ).toBe('簽核節點需要指定改派固定人。');
  });

  it('does not let FORM_ORG_UNIT_MANAGER fall into the orgUnitId check', () => {
    // No orgUnitId at all on this type: reading it would throw on trim().
    expect(() =>
      readApproverResolverIssue({
        formPath: 'dept',
        type: 'FORM_ORG_UNIT_MANAGER',
      }),
    ).not.toThrow();
  });

  it('flags a type this build does not know', () => {
    expect(
      readApproverResolverIssue({
        type: 'FUTURE_TYPE',
      } as unknown as ApproverResolver),
    ).toBe('簽核節點的簽核來源不在這個版本支援的範圍內，請改選其他簽核來源。');
  });
});

describe('readNotifyRecipientsIssue — sources shared with an approval node', () => {
  const UNSUPPORTED =
    '知會節點的知會對象不支援這種來源，請改選成員、職位、組織、表單欄位或運算式。';
  const COMPLETE = [
    [
      'FORM_MEMBER_MANAGER',
      { formPath: 'owner', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
    ],
    [
      'FORM_ORG_UNIT_MANAGER',
      { formPath: 'dept', type: 'FORM_ORG_UNIT_MANAGER' },
    ],
    ['NODE_ACTOR', { nodeIds: ['a'], type: 'NODE_ACTOR' }],
    [
      'NODE_ACTOR_MANAGER',
      { levelsUp: 2, nodeIds: ['a'], type: 'NODE_ACTOR_MANAGER' },
    ],
  ] as const;

  it.each(COMPLETE)('accepts a complete %s recipient', (_name, recipients) => {
    expect(
      readNotifyRecipientsIssue(recipients as ApproverResolver),
    ).toBeNull();
  });

  it.each(COMPLETE)(
    'accepts a complete %s recipient at the node level too',
    (_name, recipients) => {
      expect(
        readNotifyServiceTaskIssue(
          definitionWithNotify(
            notifyAction(recipients as ApproverResolver),
          ).nodes.find((node) => node.id === 'notify') as WorkflowNode,
        ),
      ).toBeNull();
    },
  );

  it.each([
    [
      'a FORM_MEMBER_MANAGER without a field',
      { formPath: ' ', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
      '知會節點需要指定知會對象的表單欄位。',
    ],
    [
      'a FORM_MEMBER_MANAGER with no formPath key',
      { levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
      '知會節點需要指定知會對象的表單欄位。',
    ],
    [
      'a FORM_ORG_UNIT_MANAGER without a field',
      { formPath: '', type: 'FORM_ORG_UNIT_MANAGER' },
      '知會節點需要指定知會對象的表單欄位。',
    ],
    [
      'a FORM_ORG_UNIT_MANAGER with no formPath key',
      { type: 'FORM_ORG_UNIT_MANAGER' },
      '知會節點需要指定知會對象的表單欄位。',
    ],
    [
      'a FORM_MEMBER_MANAGER with levelsUp 0',
      { formPath: 'owner', levelsUp: 0, type: 'FORM_MEMBER_MANAGER' },
      '知會節點需要指定有效的主管層級。',
    ],
    [
      'a FORM_MEMBER_MANAGER with a fractional levelsUp',
      { formPath: 'owner', levelsUp: 1.5, type: 'FORM_MEMBER_MANAGER' },
      '知會節點需要指定有效的主管層級。',
    ],
    [
      'a NODE_ACTOR_MANAGER with no levelsUp',
      { nodeIds: ['a'], type: 'NODE_ACTOR_MANAGER' },
      '知會節點需要指定有效的主管層級。',
    ],
    [
      'a NODE_ACTOR without stages',
      { nodeIds: [], type: 'NODE_ACTOR' },
      '知會節點需要指定前面的簽核關卡。',
    ],
    [
      'a NODE_ACTOR with no nodeIds key',
      { type: 'NODE_ACTOR' },
      '知會節點需要指定前面的簽核關卡。',
    ],
    [
      'a NODE_ACTOR_MANAGER without stages',
      { levelsUp: 1, nodeIds: [], type: 'NODE_ACTOR_MANAGER' },
      '知會節點需要指定前面的簽核關卡。',
    ],
    [
      'a FORM_MEMBER_MANAGER whose fixed-person fallback is blank',
      {
        fallback: { memberId: ' ', type: 'DIRECT' },
        formPath: 'owner',
        levelsUp: 1,
        type: 'FORM_MEMBER_MANAGER',
      },
      '知會節點需要指定改派固定人。',
    ],
    [
      'a FORM_ORG_UNIT_MANAGER whose fixed-person fallback is blank',
      {
        fallback: { memberId: '', type: 'DIRECT' },
        formPath: 'dept',
        type: 'FORM_ORG_UNIT_MANAGER',
      },
      '知會節點需要指定改派固定人。',
    ],
    [
      'a NODE_ACTOR_MANAGER whose position fallback is blank',
      {
        fallback: { positionId: ' ', type: 'POSITION' },
        levelsUp: 1,
        nodeIds: ['a'],
        type: 'NODE_ACTOR_MANAGER',
      },
      '知會節點需要指定改派職位。',
    ],
    [
      'a FORM_MEMBER_MANAGER whose form field is not text',
      { formPath: 123, levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
      '知會節點需要指定知會對象的表單欄位。',
    ],
    [
      'a FORM_MEMBER_MANAGER whose fixed-person fallback is not text',
      {
        fallback: { memberId: 42, type: 'DIRECT' },
        formPath: 'owner',
        levelsUp: 1,
        type: 'FORM_MEMBER_MANAGER',
      },
      '知會節點需要指定改派固定人。',
    ],
    [
      'a NODE_ACTOR_MANAGER whose position fallback is not text',
      {
        fallback: { positionId: 7, type: 'POSITION' },
        levelsUp: 1,
        nodeIds: ['a'],
        type: 'NODE_ACTOR_MANAGER',
      },
      '知會節點需要指定改派職位。',
    ],
  ])('refuses %s', (_name, recipients, issue) => {
    expect(
      readNotifyRecipientsIssue(recipients as unknown as ApproverResolver),
    ).toBe(issue);
  });

  it.each([
    ['a fixed-person fallback', { memberId: 'm9', type: 'DIRECT' }],
    ['a position fallback', { positionId: 'p9', type: 'POSITION' }],
    ['no fallback', { type: 'NONE' }],
  ] as const)(
    'accepts %s on a complete NODE_ACTOR_MANAGER (control)',
    (_name, fallback) => {
      expect(
        readNotifyRecipientsIssue({
          fallback,
          levelsUp: 1,
          nodeIds: ['a'],
          type: 'NODE_ACTOR_MANAGER',
        } as ApproverResolver),
      ).toBeNull();
    },
  );

  it('still refuses a type this build does not know (control)', () => {
    expect(
      readNotifyRecipientsIssue({
        type: 'FUTURE_TYPE',
      } as unknown as ApproverResolver),
    ).toBe(UNSUPPORTED);
  });

  it('reaches the node-level lint through readNotifyServiceTaskIssue', () => {
    expect(
      readNotifyServiceTaskIssue(
        definitionWithNotify(
          notifyAction({ nodeIds: [], type: 'NODE_ACTOR' }),
        ).nodes.find((node) => node.id === 'notify') as WorkflowNode,
      ),
    ).toBe('知會節點需要指定前面的簽核關卡。');
  });

  it('still accepts a DYNAMIC_FORM recipient with a path (control)', () => {
    expect(
      readNotifyRecipientsIssue({ formPath: 'people', type: 'DYNAMIC_FORM' }),
    ).toBeNull();
  });
});

describe('ORG_MANAGER_CHAIN start settings', () => {
  const CHAIN = {
    minPositionLevel: 30,
    type: 'ORG_MANAGER_CHAIN',
  } as const;

  it('accepts a chain that sets neither start setting (control)', () => {
    expect(readApproverResolverIssue(CHAIN)).toBeNull();
    expect(readNotifyRecipientsIssue(CHAIN)).toBeNull();
  });

  it.each([
    ['missing', undefined],
    ['fractional', 2.5],
    ['a string', '30'],
  ])(
    'refuses a chain whose minPositionLevel is %s, for both a signer and a notify recipient',
    (_label, minPositionLevel) => {
      const broken = {
        minPositionLevel,
        type: 'ORG_MANAGER_CHAIN',
      } as unknown as ApproverResolver;

      expect(readApproverResolverIssue(broken)).toBe(
        '簽核節點需要指定有效的職等門檻。',
      );
      expect(readNotifyRecipientsIssue(broken)).toBe(
        '知會節點需要指定有效的職等門檻。',
      );
    },
  );

  it('accepts every start the designer can write', () => {
    [
      { type: 'INITIATOR' },
      { formPath: 'picked', type: 'FORM_MEMBER' },
      { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
    ].forEach((startFrom) => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          startFrom,
          startPositionLevel: 20,
        } as ApproverResolver),
      ).toBeNull();
    });
  });

  it('accepts a start level equal to the required level', () => {
    expect(
      readApproverResolverIssue({ ...CHAIN, startPositionLevel: 30 }),
    ).toBeNull();
  });

  it('refuses a start level above the required level', () => {
    expect(
      readApproverResolverIssue({ ...CHAIN, startPositionLevel: 31 }),
    ).toBe('簽核節點的起始職等不可高於職等門檻。');
  });

  it.each([2.5, Number.NaN, '20'])(
    'refuses a start level that is not a whole number (%s)',
    (startPositionLevel) => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          startPositionLevel: startPositionLevel as number,
        }),
      ).toBe('簽核節點需要指定有效的起始職等。');
    },
  );

  it('reads a null start level and a null start as absent', () => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        startFrom: null as unknown as undefined,
        startPositionLevel: null as unknown as undefined,
      }),
    ).toBeNull();
  });

  it.each([
    ['a form start without a field', { formPath: ' ', type: 'FORM_MEMBER' }],
    ['a form start with no formPath key', { type: 'FORM_MEMBER' }],
  ])('refuses %s', (_label, startFrom) => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        startFrom,
      } as unknown as ApproverResolver),
    ).toBe('簽核節點需要指定主管鏈起點的表單欄位。');
  });

  it.each([
    ['a stage start without a stage', { nodeIds: [], type: 'NODE_ACTOR' }],
    ['a stage start with no nodeIds key', { type: 'NODE_ACTOR' }],
  ])('refuses %s', (_label, startFrom) => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        startFrom,
      } as unknown as ApproverResolver),
    ).toBe('簽核節點需要指定主管鏈起點的前面簽核關卡。');
  });

  it.each([
    ['a type this build does not know', { type: 'FUTURE_START' }],
    ['a start that is not an object', 'INITIATOR'],
    ['a start without a type', {}],
  ])('refuses %s', (_label, startFrom) => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        startFrom,
      } as unknown as ApproverResolver),
    ).toBe('簽核節點的主管鏈起點不在這個版本支援的範圍內，請改選其他起點。');
  });

  it('keeps reporting a bad required level before the start settings (control)', () => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        minPositionLevel: 2.5,
        startPositionLevel: 99,
      }),
    ).toBe('簽核節點需要指定有效的職等門檻。');
  });

  it('keeps reporting a blank fallback when the start settings are fine (control)', () => {
    expect(
      readApproverResolverIssue({
        ...CHAIN,
        fallback: { memberId: ' ', type: 'DIRECT' },
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      }),
    ).toBe('簽核節點需要指定改派固定人。');
  });

  describe('as a notify recipient', () => {
    it('accepts a start level and an INITIATOR start', () => {
      expect(
        readNotifyRecipientsIssue({ ...CHAIN, startPositionLevel: 20 }),
      ).toBeNull();
      expect(
        readNotifyRecipientsIssue({
          ...CHAIN,
          startFrom: { type: 'INITIATOR' },
        }),
      ).toBeNull();
    });

    it.each([
      { formPath: 'picked', type: 'FORM_MEMBER' },
      { nodeIds: ['task_a'], type: 'NODE_ACTOR' },
    ] as const)('refuses a $type start', (startFrom) => {
      expect(readNotifyRecipientsIssue({ ...CHAIN, startFrom })).toBe(
        '知會節點的主管鏈只能從發起人開始。',
      );
    });

    it('refuses a start level above the required level', () => {
      expect(
        readNotifyRecipientsIssue({ ...CHAIN, startPositionLevel: 31 }),
      ).toBe('知會節點的起始職等不可高於職等門檻。');
    });

    it('reaches the node-level lint through readNotifyServiceTaskIssue', () => {
      expect(
        readNotifyServiceTaskIssue(
          definitionWithNotify(
            notifyAction({
              ...CHAIN,
              startFrom: { nodeIds: ['a'], type: 'NODE_ACTOR' },
            }),
          ).nodes.find((node) => node.id === 'notify') as WorkflowNode,
        ),
      ).toBe('知會節點的主管鏈只能從發起人開始。');
    });
  });
});

describe('readNotifyRecipientsIssue — 指定組織主管 needs an organization', () => {
  it('refuses 指定組織主管 with an empty organization', () => {
    expect(
      readNotifyRecipientsIssue({ orgUnitId: '  ', type: 'ORG_UNIT_MANAGER' }),
    ).toBe('知會節點需要指定組織。');
  });

  it('refuses 指定組織主管 saved without any orgUnitId instead of throwing', () => {
    expect(
      readNotifyRecipientsIssue({
        type: 'ORG_UNIT_MANAGER',
      } as unknown as ApproverResolver),
    ).toBe('知會節點需要指定組織。');
  });

  it('accepts 指定組織主管 once an organization is chosen', () => {
    expect(
      readNotifyRecipientsIssue({
        orgUnitId: 'org_hq',
        type: 'ORG_UNIT_MANAGER',
      }),
    ).toBeNull();
  });
});

describe('org_unit field conditions', () => {
  const ORG_FIELD = field('org_unit');

  it('offers comparisons with one unit and with a list, named for one unit', () => {
    expect(readConditionOperatorOptionsForField(ORG_FIELD)).toEqual([
      { id: 'EQUALS', name: '等於' },
      { id: 'NOT_EQUALS', name: '不等於' },
      { id: 'CONTAINS_ANY', name: '屬於任一個' },
      { id: 'IS_FILLED', name: '已填寫' },
      { id: 'IS_EMPTY', name: '未填寫' },
    ]);
  });

  it('keeps the full operator list for a text field (control)', () => {
    expect(readConditionOperatorIds(field('text'))).toEqual([
      'EQUALS',
      'NOT_EQUALS',
      'IS_FILLED',
      'IS_EMPTY',
    ]);
  });

  it('compiles a comparison with unit ids, and nothing without one', () => {
    expect(readConditionExpression(ORG_FIELD, 'EQUALS', 'o1')).toBe(
      'has(form.f) && (form.f != null && form.f == "o1")',
    );
    expect(readConditionExpression(ORG_FIELD, 'NOT_EQUALS', 'o1')).toBe(
      '!(has(form.f) && (form.f != null && form.f == "o1"))',
    );
    expect(
      readConditionExpression(ORG_FIELD, 'CONTAINS_ANY', '["o1","o2"]'),
    ).toBe('has(form.f) && (form.f != null && form.f in ["o1","o2"])');
    expect(readConditionExpression(ORG_FIELD, 'EQUALS', '')).toBeUndefined();
    expect(
      readConditionExpression(ORG_FIELD, 'CONTAINS_ANY', '[]'),
    ).toBeUndefined();
  });

  it('labels units by the names given, and an unnamed one by its id', () => {
    const names = [{ id: 'o1', name: '甲部' }];

    expect(readConditionLabel(ORG_FIELD, 'EQUALS', 'o1', names)).toBe(
      `${ORG_FIELD.label} 等於 甲部`,
    );
    expect(
      readConditionLabel(ORG_FIELD, 'CONTAINS_ANY', '["o1","gone"]', names),
    ).toBe(`${ORG_FIELD.label} 屬於任一個 甲部、gone`);
  });

  it('compiles emptiness as before and refuses an ordering', () => {
    expect(readConditionExpression(ORG_FIELD, 'IS_FILLED', undefined)).toBe(
      'has(form.f) && (form.f != null && form.f != "")',
    );
    expect(readConditionExpression(ORG_FIELD, 'IS_EMPTY', undefined)).toBe(
      '!(has(form.f) && (form.f != null && form.f != ""))',
    );
    expect(
      readConditionExpression(ORG_FIELD, 'GREATER_THAN', 'o1'),
    ).toBeUndefined();
  });

  it('still compiles EQUALS on a text field (control)', () => {
    expect(
      readConditionExpression(field('text'), 'EQUALS', 'x'),
    ).toEqual(expect.any(String));
  });

  it('feeds a webhook string like a single member, and nothing else', () => {
    expect(isFormFieldCompatibleWithWebhookParameter(ORG_FIELD, 'string')).toBe(
      true,
    );
    expect(
      isFormFieldCompatibleWithWebhookParameter(ORG_FIELD, 'stringArray'),
    ).toBe(false);
    expect(isFormFieldCompatibleWithWebhookParameter(ORG_FIELD, 'number')).toBe(
      false,
    );
    expect(isFormFieldCompatibleWithWebhookParameter(ORG_FIELD, 'boolean')).toBe(
      false,
    );
    expect(isFormFieldCompatibleWithWebhookParameter(ORG_FIELD, 'json')).toBe(
      true,
    );
  });
});

describe('readNodeActorSourceIssues', () => {
  const taskNode = (
    id: string,
    data: Readonly<Record<string, unknown>> = {},
  ): WorkflowNode =>
    ({
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: false,
        approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
        decisionPolicy: { type: 'SINGLE' },
        label: id,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        ...data,
      },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    }) as WorkflowNode;
  const plainNode = (id: string, type: WorkflowNode['type']): WorkflowNode =>
    ({ data: { label: id }, id, position: { x: 0, y: 0 }, type }) as WorkflowNode;
  const link = (source: string, target: string): WorkflowEdge => ({
    data: {},
    id: `${source}-${target}`,
    source,
    target,
  });
  const graph = (
    nodes: readonly WorkflowNode[],
    edges: readonly WorkflowEdge[],
  ): WorkflowDefinition => ({
    edges: [...edges],
    meta: { schemaVersion: 1 },
    nodes: [...nodes],
  });

  // start -> a -> b -> me -> end
  const LINE = graph(
    [
      plainNode('start', 'startEvent'),
      taskNode('a'),
      taskNode('b'),
      taskNode('me'),
      plainNode('end', 'endEvent'),
    ],
    [link('start', 'a'), link('a', 'b'), link('b', 'me'), link('me', 'end')],
  );

  describe('rule 1: the list itself', () => {
    it('passes one earlier node', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['a'])).toEqual([]);
    });

    it('refuses an empty list', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', [])).toEqual([
        '簽核節點需要指定前面的簽核關卡。',
      ]);
    });

    it('refuses a repeated node', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['a', 'a'])).toEqual([
        '簽核來源的前面關卡不可重複。',
      ]);
    });

    it('refuses the node itself', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['a', 'me'])).toEqual([
        '簽核來源的前面關卡不可以是自己。',
      ]);
    });
  });

  describe('rule 2: existence and type', () => {
    it('refuses an id that is not in the graph', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['ghost'])).toEqual([
        expect.stringContaining('ghost'),
      ]);
    });

    it('refuses a node that is not a user task', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['start'])).toEqual([
        expect.stringContaining('不是簽核關卡'),
      ]);
    });

    it('passes two user tasks (control)', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['a', 'b'])).toEqual([]);
    });
  });

  describe('rule 3: a source that may not sign', () => {
    const withData = (
      data: Readonly<Record<string, unknown>>,
    ): WorkflowDefinition =>
      graph(
        [
          plainNode('start', 'startEvent'),
          taskNode('a', data),
          taskNode('me'),
          plainNode('end', 'endEvent'),
        ],
        [link('start', 'a'), link('a', 'me'), link('me', 'end')],
      );

    it('refuses a source with an entry condition', () => {
      expect(
        readNodeActorSourceIssues(withData({ entryCondition: 'form.x > 1' }), 'me', ['a']),
      ).toEqual([expect.stringContaining('進入條件')]);
    });

    it('refuses a source that skips itself when no approver is left', () => {
      expect(
        readNodeActorSourceIssues(
          withData({ excludeInitiator: { whenEmpty: 'SKIP_NODE' } }),
          'me',
          ['a'],
        ),
      ).toEqual([expect.stringContaining('跳過')]);
    });

    it('refuses a source the SLA timeout may approve on its own', () => {
      // The engine does not count an SLA approval as anyone's signature, so
      // a timed-out source leaves the node with nobody to hand the task to.
      expect(
        readNodeActorSourceIssues(
          withData({
            sla: { calendar: 'BUSINESS_DAY', duration: 'P2D', onTimeout: 'AUTO_APPROVE' },
          }),
          'me',
          ['a'],
        ),
      ).toEqual([expect.stringContaining('逾時自動核准')]);
    });

    it.each(['REMIND', 'ESCALATE'] as const)(
      'passes sla.onTimeout %s (control)',
      (onTimeout) => {
        expect(
          readNodeActorSourceIssues(
            withData({
              sla: { calendar: 'BUSINESS_DAY', duration: 'P2D', onTimeout },
            }),
            'me',
            ['a'],
          ),
        ).toEqual([]);
      },
    );

    it.each(['FAIL', 'INITIATOR_MANAGER'] as const)(
      'passes excludeInitiator.whenEmpty %s (control)',
      (whenEmpty) => {
        expect(
          readNodeActorSourceIssues(
            withData({ excludeInitiator: { whenEmpty } }),
            'me',
            ['a'],
          ),
        ).toEqual([]);
      },
    );

    it('passes a blank entry condition like none (control)', () => {
      expect(
        readNodeActorSourceIssues(withData({ entryCondition: '  ' }), 'me', ['a']),
      ).toEqual([]);
    });
  });

  describe('rule 4: coverage', () => {
    it('refuses a source that only one branch passes', () => {
      // start -> choice -> (a | skip) -> me
      const only = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('skip'),
          taskNode('me'),
        ],
        [
          link('start', 'choice'),
          link('choice', 'a'),
          link('choice', 'skip'),
          link('a', 'me'),
          link('skip', 'me'),
        ],
      );

      expect(readNodeActorSourceIssues(only, 'me', ['a'])).toEqual([
        expect.stringContaining('不會經過'),
      ]);
    });

    it('passes when two exclusive branches each hold one source and both are listed (CF_HR_0002 shape)', () => {
      const both = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('b'),
          taskNode('me'),
        ],
        [
          link('start', 'choice'),
          link('choice', 'a'),
          link('choice', 'b'),
          link('a', 'me'),
          link('b', 'me'),
        ],
      );

      expect(readNodeActorSourceIssues(both, 'me', ['a', 'b'])).toEqual([]);
    });

    it('refuses a source that comes after the node (never reached first)', () => {
      // Rule 4 (not covered) and rule 6 (not upstream) both fire.
      expect(readNodeActorSourceIssues(LINE, 'a', ['b'])).toEqual([
        expect.stringContaining('不會經過'),
        expect.stringContaining('不在 「a」 的上游'),
      ]);
    });
  });

  describe('rule 6: every source is upstream of the node', () => {
    const withIsolated = graph(
      [...LINE.nodes, taskNode('iso')],
      LINE.edges,
    );

    it('refuses a downstream node listed next to an upstream one', () => {
      // 'a' alone covers every path to 'b', so rule 4 stays quiet.
      expect(readNodeActorSourceIssues(LINE, 'b', ['a', 'me'])).toEqual([
        '前面關卡 「me」 不在 「b」 的上游，走不到這個節點，不能當簽核來源。',
      ]);
    });

    it('refuses a node that is not connected to the graph', () => {
      expect(readNodeActorSourceIssues(withIsolated, 'me', ['a', 'iso'])).toEqual([
        '前面關卡 「iso」 不在 「me」 的上游，走不到這個節點，不能當簽核來源。',
      ]);
    });

    it('passes two upstream sources (control)', () => {
      expect(readNodeActorSourceIssues(LINE, 'me', ['a', 'b'])).toEqual([]);
    });
  });

  describe('rule 5: parallel branches', () => {
    const parallel = (): WorkflowDefinition =>
      graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('split', 'parallelGateway'),
          taskNode('a'),
          taskNode('b'),
          plainNode('join', 'parallelGateway'),
          taskNode('me'),
        ],
        [
          link('start', 'split'),
          link('split', 'a'),
          link('split', 'b'),
          link('a', 'join'),
          link('b', 'join'),
          link('join', 'me'),
        ],
      );

    it('refuses two sources on different parallel branches', () => {
      expect(readNodeActorSourceIssues(parallel(), 'me', ['a', 'b'])).toEqual([
        expect.stringContaining('平行分支'),
      ]);
    });

    // Conservative limitation: coverage walks a parallel gateway like an
    // exclusive one, so a node after the join is "uncovered" by one branch.
    it('refuses one source from a parallel branch alone for a node after the join (control: rule 4 still applies)', () => {
      expect(readNodeActorSourceIssues(parallel(), 'me', ['a'])).toEqual([
        expect.stringContaining('不會經過'),
      ]);
    });

    it('passes two exclusive sources inside one parallel branch', () => {
      const inside = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('split', 'parallelGateway'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('b'),
          plainNode('merge', 'exclusiveGateway'),
          taskNode('other'),
          plainNode('join', 'parallelGateway'),
          taskNode('me'),
        ],
        [
          link('start', 'split'),
          link('split', 'choice'),
          link('split', 'other'),
          link('choice', 'a'),
          link('choice', 'b'),
          link('a', 'merge'),
          link('b', 'merge'),
          link('merge', 'me'),
          link('me', 'join'),
          link('other', 'join'),
        ],
      );

      expect(readNodeActorSourceIssues(inside, 'me', ['a', 'b'])).toEqual([]);
    });

    it('passes two exclusive sources after the parallel join', () => {
      const afterJoin = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('split', 'parallelGateway'),
          taskNode('l'),
          taskNode('r'),
          plainNode('join', 'parallelGateway'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('b'),
          taskNode('me'),
        ],
        [
          link('start', 'split'),
          link('split', 'l'),
          link('split', 'r'),
          link('l', 'join'),
          link('r', 'join'),
          link('join', 'choice'),
          link('choice', 'a'),
          link('choice', 'b'),
          link('a', 'me'),
          link('b', 'me'),
        ],
      );

      expect(readNodeActorSourceIssues(afterJoin, 'me', ['a', 'b'])).toEqual([]);
    });
  });

  // A notify node (a serviceTask) uses the same source rules as an approval
  // node: the walk only needs the node's id, not its type.
  describe('a notify node as the node that uses the source', () => {
    const notify = plainNode('notify', 'serviceTask');

    it('passes a source on the only path before the notify node', () => {
      // start -> a -> end, with the notify leaf hung off a.
      const line = graph(
        [
          plainNode('start', 'startEvent'),
          taskNode('a'),
          plainNode('end', 'endEvent'),
          notify,
        ],
        [link('start', 'a'), link('a', 'end'), link('a', 'notify')],
      );

      expect(readNodeActorSourceIssues(line, 'notify', ['a'])).toEqual([]);
    });

    it('refuses a source that only one branch passes before the notify node', () => {
      const branched = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('other'),
          notify,
        ],
        [
          link('start', 'choice'),
          link('choice', 'a'),
          link('choice', 'other'),
          link('a', 'notify'),
          link('other', 'notify'),
        ],
      );

      expect(readNodeActorSourceIssues(branched, 'notify', ['a'])).toEqual([
        expect.stringContaining('不會經過'),
      ]);
    });

    it('refuses a source that sits after the notify node', () => {
      const after = graph(
        [plainNode('start', 'startEvent'), notify, taskNode('a')],
        [link('start', 'notify'), link('notify', 'a')],
      );

      expect(readNodeActorSourceIssues(after, 'notify', ['a'])).toEqual(
        expect.arrayContaining([expect.stringContaining('不在')]),
      );
    });

    it('refuses a source with an entry condition', () => {
      const conditional = graph(
        [
          plainNode('start', 'startEvent'),
          taskNode('a', { entryCondition: 'form.x > 1' }),
          notify,
        ],
        [link('start', 'a'), link('a', 'notify')],
      );

      expect(readNodeActorSourceIssues(conditional, 'notify', ['a'])).toEqual([
        expect.stringContaining('進入條件'),
      ]);
    });

    it('refuses two sources on different branches of one parallel split', () => {
      const parallel = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('split', 'parallelGateway'),
          taskNode('l'),
          taskNode('r'),
          plainNode('join', 'parallelGateway'),
          notify,
        ],
        [
          link('start', 'split'),
          link('split', 'l'),
          link('split', 'r'),
          link('l', 'join'),
          link('r', 'join'),
          link('join', 'notify'),
        ],
      );

      expect(readNodeActorSourceIssues(parallel, 'notify', ['l', 'r'])).toEqual(
        [expect.stringContaining('平行分支')],
      );
    });

    it('refuses the notify node listing itself', () => {
      const line = graph(
        [plainNode('start', 'startEvent'), taskNode('a'), notify],
        [link('start', 'a'), link('a', 'notify')],
      );

      expect(
        readNodeActorSourceIssues(line, 'notify', ['a', 'notify']),
      ).toEqual(['簽核來源的前面關卡不可以是自己。']);
    });
  });
});

describe('canUserTaskHaveMultipleApprovers', () => {
  const ONE_MEMBER: ApproverResolver = { memberIds: ['m1'], type: 'DIRECT' };
  const CHAIN: ApproverResolver = {
    minPositionLevel: 30,
    type: 'ORG_MANAGER_CHAIN',
  };

  function taskWith(
    resolver: ApproverResolver,
    policy: DecisionPolicy,
    excludeInitiator?: ExcludeInitiatorConfig,
  ): UserTaskNode {
    return definitionWithUserTask(
      resolver,
      policy,
      excludeInitiator,
    ).nodes.find((node) => node.id === 'task') as UserTaskNode;
  }

  it.each<{
    readonly expected: boolean;
    readonly name: string;
    readonly policy: DecisionPolicy;
    readonly resolver: ApproverResolver;
  }>([
    {
      expected: false,
      name: 'PARALLEL_ALL over the applicant',
      policy: { type: 'PARALLEL_ALL' },
      resolver: { type: 'INITIATOR' },
    },
    {
      expected: false,
      name: 'SINGLE over three members',
      policy: { type: 'SINGLE' },
      resolver: THREE_MEMBERS,
    },
    {
      expected: false,
      name: 'PARALLEL_ANY over three members',
      policy: { type: 'PARALLEL_ANY' },
      resolver: THREE_MEMBERS,
    },
    {
      expected: true,
      name: 'PARALLEL_ALL over three members',
      policy: { type: 'PARALLEL_ALL' },
      resolver: THREE_MEMBERS,
    },
    {
      expected: true,
      name: 'SEQUENTIAL over three members',
      policy: { type: 'SEQUENTIAL' },
      resolver: THREE_MEMBERS,
    },
    {
      expected: true,
      name: 'PARALLEL_ALL over a resolver only the org chart can count',
      policy: { type: 'PARALLEL_ALL' },
      resolver: ONE_MANAGER,
    },
    {
      expected: true,
      name: 'SEQUENTIAL over a manager chain',
      policy: { type: 'SEQUENTIAL' },
      resolver: CHAIN,
    },
    {
      expected: false,
      name: 'PARALLEL_ALL over one listed member',
      policy: { type: 'PARALLEL_ALL' },
      resolver: ONE_MEMBER,
    },
    {
      expected: false,
      name: 'SEQUENTIAL over one listed member',
      policy: { type: 'SEQUENTIAL' },
      resolver: ONE_MEMBER,
    },
    {
      expected: false,
      name: 'a COUNT quorum of 1',
      policy: quorum(1),
      resolver: THREE_MEMBERS,
    },
    {
      expected: false,
      name: 'a COUNT quorum below 1, which the engine reads as 1',
      policy: quorum(0),
      resolver: THREE_MEMBERS,
    },
    {
      expected: true,
      name: 'a COUNT quorum of 2',
      policy: quorum(2),
      resolver: THREE_MEMBERS,
    },
    {
      expected: true,
      name: 'a PERCENTAGE quorum, whose head count is not known',
      policy: quorum(50, 'PERCENTAGE'),
      resolver: ONE_MANAGER,
    },
    {
      expected: false,
      name: 'a policy this build does not know',
      policy: { type: 'FUTURE_POLICY' } as unknown as DecisionPolicy,
      resolver: THREE_MEMBERS,
    },
  ])('reads $name as $expected', ({ expected, policy, resolver }) => {
    expect(canUserTaskHaveMultipleApprovers(taskWith(resolver, policy))).toBe(
      expected,
    );
  });

  // The one listed member may be the initiator, in which case an
  // `INITIATOR_MANAGER` stage goes to the initiator's managers instead.
  it.each<{
    readonly excludeInitiator: ExcludeInitiatorConfig;
    readonly expected: boolean;
    readonly name: string;
    readonly policy: DecisionPolicy;
  }>([
    {
      excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
      expected: true,
      name: 'PARALLEL_ALL over one listed member that hands over to the initiator manager',
      policy: { type: 'PARALLEL_ALL' },
    },
    {
      excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
      expected: true,
      name: 'SEQUENTIAL over one listed member that hands over to the initiator manager',
      policy: { type: 'SEQUENTIAL' },
    },
    {
      excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
      expected: true,
      name: 'a COUNT quorum of 2 over one listed member that hands over to the initiator manager',
      policy: quorum(2),
    },
    {
      excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
      expected: false,
      name: 'SINGLE over one listed member that hands over to the initiator manager',
      policy: { type: 'SINGLE' },
    },
    {
      excludeInitiator: { whenEmpty: 'SKIP_NODE' },
      expected: false,
      name: 'PARALLEL_ALL over one listed member that skips the stage (control)',
      policy: { type: 'PARALLEL_ALL' },
    },
    {
      excludeInitiator: { whenEmpty: 'FAIL' },
      expected: false,
      name: 'PARALLEL_ALL over one listed member that fails (control)',
      policy: { type: 'PARALLEL_ALL' },
    },
  ])('reads $name as $expected', ({ excludeInitiator, expected, policy }) => {
    expect(
      canUserTaskHaveMultipleApprovers(
        taskWith(ONE_MEMBER, policy, excludeInitiator),
      ),
    ).toBe(expected);
  });

  // The one listed member may have approved an earlier stage, in which case an
  // `INITIATOR_MANAGER` stage goes to the initiator's managers instead.
  it.each<{
    readonly excludeNodeActors: ExcludeNodeActorsConfig;
    readonly expected: boolean;
    readonly name: string;
    readonly policy: DecisionPolicy;
  }>([
    {
      excludeNodeActors: { nodeIds: ['a'], whenEmpty: 'INITIATOR_MANAGER' },
      expected: true,
      name: 'PARALLEL_ALL over one listed member whose earlier-stage exclusion hands over to the initiator manager',
      policy: { type: 'PARALLEL_ALL' },
    },
    {
      excludeNodeActors: { nodeIds: ['a'], whenEmpty: 'INITIATOR_MANAGER' },
      expected: true,
      name: 'SEQUENTIAL over one listed member whose earlier-stage exclusion hands over to the initiator manager',
      policy: { type: 'SEQUENTIAL' },
    },
    {
      excludeNodeActors: { nodeIds: ['a'], whenEmpty: 'INITIATOR_MANAGER' },
      expected: false,
      name: 'SINGLE over one listed member whose earlier-stage exclusion hands over to the initiator manager',
      policy: { type: 'SINGLE' },
    },
    {
      excludeNodeActors: { nodeIds: ['a'], whenEmpty: 'SKIP_NODE' },
      expected: false,
      name: 'PARALLEL_ALL over one listed member whose earlier-stage exclusion skips the stage (control)',
      policy: { type: 'PARALLEL_ALL' },
    },
    {
      excludeNodeActors: { nodeIds: ['a'], whenEmpty: 'FAIL' },
      expected: false,
      name: 'PARALLEL_ALL over one listed member whose earlier-stage exclusion fails (control)',
      policy: { type: 'PARALLEL_ALL' },
    },
  ])('reads $name as $expected', ({ excludeNodeActors, expected, policy }) => {
    const task = taskWith(ONE_MEMBER, policy);

    expect(
      canUserTaskHaveMultipleApprovers({
        ...task,
        data: { ...task.data, excludeNodeActors },
      }),
    ).toBe(expected);
  });
});

describe('readSingleApproverSourceIssues', () => {
  // `task` is the source stage; `me` is a later stage that reads "who signed
  // `task`" and sits between `task` and the end, so `task` is a sound
  // `NODE_ACTOR` source for it.
  function withSource(
    policy: DecisionPolicy,
    resolver: ApproverResolver = THREE_MEMBERS,
    excludeInitiator?: ExcludeInitiatorConfig,
  ): WorkflowDefinition {
    const base = definitionWithUserTask(resolver, policy, excludeInitiator);

    return {
      ...base,
      edges: [
        {
          data: {},
          id: 'edge_start_task',
          source: 'start',
          target: 'task',
          type: 'smoothstep',
        },
        {
          data: {},
          id: 'edge_task_me',
          source: 'task',
          target: 'me',
          type: 'smoothstep',
        },
        {
          data: {},
          id: 'edge_me_end',
          source: 'me',
          target: 'end',
          type: 'smoothstep',
        },
      ],
      nodes: [
        ...base.nodes,
        {
          data: {
            allowAddSigner: false,
            allowReject: true,
            allowTransfer: true,
            approverResolver: { nodeIds: ['task'], type: 'NODE_ACTOR' },
            decisionPolicy: { type: 'SINGLE' },
            label: '來源的主管',
            returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
          },
          id: 'me',
          position: { x: 600, y: 160 },
          type: 'userTask',
        },
      ],
    };
  }

  const ISSUE =
    '主管鏈起點的前面關卡 「部門會簽」 可能有多位實際簽核人，無法決定從誰的主管開始。請改選只會有一位簽核人的關卡。';

  it.each<{
    readonly name: string;
    readonly policy: DecisionPolicy;
  }>([
    { name: 'PARALLEL_ALL', policy: { type: 'PARALLEL_ALL' } },
    { name: 'SEQUENTIAL', policy: { type: 'SEQUENTIAL' } },
    { name: 'a COUNT quorum of 2', policy: quorum(2) },
  ])('refuses a $name source stage, naming it', ({ policy }) => {
    expect(
      readSingleApproverSourceIssues(withSource(policy), ['task']),
    ).toEqual([ISSUE]);
  });

  it.each<{
    readonly name: string;
    readonly policy: DecisionPolicy;
  }>([
    { name: 'SINGLE', policy: { type: 'SINGLE' } },
    { name: 'PARALLEL_ANY', policy: { type: 'PARALLEL_ANY' } },
    { name: 'a COUNT quorum of 1', policy: quorum(1) },
  ])('accepts a $name source stage (control)', ({ policy }) => {
    expect(
      readSingleApproverSourceIssues(withSource(policy), ['task']),
    ).toEqual([]);
  });

  it('accepts a multi-seat policy over a single listed member', () => {
    const oneMember: ApproverResolver = { memberIds: ['m1'], type: 'DIRECT' };

    expect(
      readSingleApproverSourceIssues(
        withSource({ type: 'PARALLEL_ALL' }, oneMember),
        ['task'],
      ),
    ).toEqual([]);
  });

  it('refuses a single listed member that hands over to the initiator manager under a multi-seat policy', () => {
    const oneMember: ApproverResolver = { memberIds: ['m1'], type: 'DIRECT' };

    expect(
      readSingleApproverSourceIssues(
        withSource({ type: 'PARALLEL_ALL' }, oneMember, {
          whenEmpty: 'INITIATOR_MANAGER',
        }),
        ['task'],
      ),
    ).toEqual([ISSUE]);
  });

  it('accepts a single listed member that fails when no one else is left (control)', () => {
    const oneMember: ApproverResolver = { memberIds: ['m1'], type: 'DIRECT' };

    expect(
      readSingleApproverSourceIssues(
        withSource({ type: 'PARALLEL_ALL' }, oneMember, {
          whenEmpty: 'FAIL',
        }),
        ['task'],
      ),
    ).toEqual([]);
  });

  it('reports only the stage with several signers among those listed', () => {
    const base = withSource({ type: 'SEQUENTIAL' });

    expect(
      readSingleApproverSourceIssues(base, ['task', 'start', 'ghost']),
    ).toEqual([ISSUE]);
  });

  it('leaves a missing or non-user-task stage to readNodeActorSourceIssues', () => {
    const base = withSource({ type: 'SEQUENTIAL' });

    expect(
      readSingleApproverSourceIssues(base, ['ghost', 'start']),
    ).toEqual([]);
  });

  it('does not change what readNodeActorSourceIssues says about the same stage (NODE_ACTOR / NODE_ACTOR_MANAGER keep taking it)', () => {
    expect(
      readNodeActorSourceIssues(
        withSource({ type: 'PARALLEL_ALL' }),
        'me',
        ['task'],
      ),
    ).toEqual([]);
    // The fixture is a real graph: the same call the other way round is
    // refused because `me` is downstream of `task`, not because `me` is
    // missing.
    expect(
      readNodeActorSourceIssues(
        withSource({ type: 'PARALLEL_ALL' }),
        'task',
        ['me'],
      ),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/不在 .* 的上游/)]),
    );
  });
});

describe('excludeNodeActors', () => {
  const taskNode = (
    id: string,
    data: Readonly<Record<string, unknown>> = {},
  ): WorkflowNode =>
    ({
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: false,
        approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
        decisionPolicy: { type: 'SINGLE' },
        label: id,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        ...data,
      },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    }) as WorkflowNode;
  const plainNode = (
    id: string,
    type: WorkflowNode['type'],
    data: Readonly<Record<string, unknown>> = {},
  ): WorkflowNode =>
    ({
      data: { label: id, ...data },
      id,
      position: { x: 0, y: 0 },
      type,
    }) as WorkflowNode;
  const link = (source: string, target: string): WorkflowEdge => ({
    data: {},
    id: `${source}-${target}`,
    source,
    target,
  });
  const graph = (
    nodes: readonly WorkflowNode[],
    edges: readonly WorkflowEdge[],
  ): WorkflowDefinition => ({
    edges: [...edges],
    meta: { schemaVersion: 1 },
    nodes: [...nodes],
  });
  const exclude = (
    nodeIds: readonly string[],
    whenEmpty: ExcludeNodeActorsConfig['whenEmpty'] = 'FAIL',
  ): ExcludeNodeActorsConfig => ({ nodeIds, whenEmpty });

  // start -> a -> b -> me -> end
  const LINE = graph(
    [
      plainNode('start', 'startEvent'),
      taskNode('a'),
      taskNode('b'),
      taskNode('me'),
      plainNode('end', 'endEvent'),
    ],
    [link('start', 'a'), link('a', 'b'), link('b', 'me'), link('me', 'end')],
  );

  describe('readExcludeNodeActorsShapeIssue', () => {
    it('is silent when the setting is absent', () => {
      expect(readExcludeNodeActorsShapeIssue(undefined)).toBeNull();
    });

    it('is silent for a well-formed setting', () => {
      expect(readExcludeNodeActorsShapeIssue(exclude(['a']))).toBeNull();
    });

    it.each([
      ['an empty list', exclude([])],
      ['a missing list', { whenEmpty: 'FAIL' } as unknown as ExcludeNodeActorsConfig],
      ['a blank id', exclude(['a', '  '])],
      ['a repeated id', exclude(['a', 'a'])],
      ['an id that is not text', exclude([1 as unknown as string])],
      [
        'an unknown whenEmpty',
        { nodeIds: ['a'], whenEmpty: 'IGNORE' } as unknown as ExcludeNodeActorsConfig,
      ],
    ])('names %s', (_name, config) => {
      expect(readExcludeNodeActorsShapeIssue(config)).toContain(
        '不可與前關同一人',
      );
    });
  });

  describe('readWorkflowDefinitionIssue', () => {
    it('blocks a node whose setting has no stage chosen', () => {
      const definition = graph(
        [
          plainNode('start', 'startEvent'),
          taskNode('me', { excludeNodeActors: exclude([]) }),
          plainNode('end', 'endEvent'),
        ],
        [link('start', 'me'), link('me', 'end')],
      );

      expect(readWorkflowDefinitionIssue(definition)).toContain(
        '不可與前關同一人',
      );
    });

    it('leaves the graph rules to publish, so a draft with a downstream stage can still be saved', () => {
      expect(
        readWorkflowDefinitionIssue(
          graph(
            [
              plainNode('start', 'startEvent'),
              taskNode('me', { excludeNodeActors: exclude(['later']) }),
              taskNode('later'),
              plainNode('end', 'endEvent'),
            ],
            [link('start', 'me'), link('me', 'later'), link('later', 'end')],
          ),
        ),
      ).toBeNull();
    });
  });

  describe('readExcludeNodeActorsIssues', () => {
    it('is silent when the setting is absent', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', undefined)).toEqual([]);
    });

    it('passes one earlier node', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', exclude(['a']))).toEqual([]);
    });

    it('passes two earlier nodes', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', exclude(['a', 'b']))).toEqual(
        [],
      );
    });

    it('refuses the node itself', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', exclude(['a', 'me']))).toEqual(
        [expect.stringContaining('不可以是自己')],
      );
    });

    it('refuses an id that does not exist', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', exclude(['ghost']))).toEqual([
        expect.stringContaining('「ghost」不存在'),
      ]);
    });

    it('refuses a node that is not a user task', () => {
      expect(readExcludeNodeActorsIssues(LINE, 'me', exclude(['start']))).toEqual([
        expect.stringContaining('不是簽核關卡'),
      ]);
    });

    it('refuses a node that sits after this one', () => {
      // No path from the start passes it before this node, and it is not
      // upstream either: both rules speak.
      expect(readExcludeNodeActorsIssues(LINE, 'a', exclude(['b']))).toEqual([
        expect.stringContaining('不會經過排除對象的前面關卡 「b」'),
        expect.stringContaining('前面關卡 「b」 不在 「a」 的上游'),
      ]);
    });

    it('refuses a node that is on no path to this one', () => {
      const withIsolated = graph(
        [...LINE.nodes, taskNode('iso')],
        [...LINE.edges],
      );

      expect(
        readExcludeNodeActorsIssues(withIsolated, 'me', exclude(['iso'])),
      ).toEqual([
        expect.stringContaining('不會經過'),
        expect.stringContaining('不在'),
      ]);
    });

    describe('a listed node that some path to this one does not pass', () => {
      // start -> choice -> a -> me, choice -> me directly
      const bypass = graph(
        [
          plainNode('start', 'startEvent'),
          plainNode('choice', 'exclusiveGateway'),
          taskNode('a'),
          taskNode('me'),
          plainNode('end', 'endEvent'),
        ],
        [
          link('start', 'choice'),
          link('choice', 'a'),
          link('choice', 'me'),
          link('a', 'me'),
          link('me', 'end'),
        ],
      );

      it('refuses it: the case that skips it would read the previous round\'s approver', () => {
        expect(readExcludeNodeActorsIssues(bypass, 'me', exclude(['a']))).toEqual([
          expect.stringContaining('不會經過排除對象的前面關卡 「a」 就走到 「me」'),
        ]);
      });

      it('words the refusal about the exclusion and tells the author what to change', () => {
        const [issue] = readExcludeNodeActorsIssues(bypass, 'me', exclude(['a']));

        expect(issue).toContain('排除不到本輪的簽核者');
        expect(issue).toContain('改用分流');
        expect(issue).not.toContain('沒有人可以當簽核人');
      });

      it('refuses two nodes on mutually exclusive branches, each on its own', () => {
        // start -> route -> (sea | air) -> me. Neither lies on every path, so
        // "one of them covers every path" must not let the pair through.
        const exclusive = graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('route', 'exclusiveGateway'),
            taskNode('sea'),
            taskNode('air'),
            taskNode('me'),
            plainNode('end', 'endEvent'),
          ],
          [
            link('start', 'route'),
            link('route', 'sea'),
            link('route', 'air'),
            link('sea', 'me'),
            link('air', 'me'),
            link('me', 'end'),
          ],
        );

        expect(
          readExcludeNodeActorsIssues(exclusive, 'me', exclude(['sea', 'air'])),
        ).toEqual([
          expect.stringContaining('排除對象的前面關卡 「sea」'),
          expect.stringContaining('排除對象的前面關卡 「air」'),
        ]);
        // Control: the same pair is a sound NODE_ACTOR source list.
        expect(readNodeActorSourceIssues(exclusive, 'me', ['sea', 'air'])).toEqual(
          [],
        );
      });

      it('passes two stages that sit on the same route (the 代墊款 shape: only that category goes through 信管 and 會計)', () => {
        // start -> category -> (review -> audit | other) -> merge
        const sameRoute = graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('category', 'exclusiveGateway'),
            taskNode('review'),
            taskNode('audit'),
            taskNode('other'),
            plainNode('merge', 'exclusiveGateway'),
            plainNode('end', 'endEvent'),
          ],
          [
            link('start', 'category'),
            link('category', 'review'),
            link('category', 'other'),
            link('review', 'audit'),
            link('audit', 'merge'),
            link('other', 'merge'),
            link('merge', 'end'),
          ],
        );

        expect(
          readExcludeNodeActorsIssues(sameRoute, 'audit', exclude(['review'])),
        ).toEqual([]);
      });
    });

    describe('a listed node that may be skipped or run without a signer', () => {
      const withListed = (data: Readonly<Record<string, unknown>>): WorkflowDefinition =>
        graph(
          [
            plainNode('start', 'startEvent'),
            taskNode('a', data),
            taskNode('me'),
            plainNode('end', 'endEvent'),
          ],
          [link('start', 'a'), link('a', 'me'), link('me', 'end')],
        );

      const SKIPPABLE_STAGES: ReadonlyArray<
        readonly [string, Readonly<Record<string, unknown>>, string]
      > = [
        [
          'an entry condition',
          { entryCondition: 'form.x > 1' },
          '設有進入條件',
        ],
        [
          'excludeInitiator SKIP_NODE',
          { excludeInitiator: { whenEmpty: 'SKIP_NODE' } },
          '在排除發起人後沒人時會跳過此關',
        ],
        [
          'excludeNodeActors SKIP_NODE',
          { excludeNodeActors: exclude(['x'], 'SKIP_NODE') },
          '在排除前面關卡的簽核者後沒人時會跳過此關',
        ],
        [
          'an SLA auto-approval',
          { sla: { duration: 'PT1H', onTimeout: 'AUTO_APPROVE' } },
          '設有逾時自動核准',
        ],
        [
          'a manager chain that skips when its start reached the level',
          {
            approverResolver: {
              minPositionLevel: 30,
              skipWhenStartReached: true,
              type: 'ORG_MANAGER_CHAIN',
            },
          },
          '的主管鏈在起點本人已達簽到職等時會整關略過',
        ],
      ];

      // The engine reads a listed node that was skipped on its last pass as
      // "excludes nobody", so with `allowSkippableStages` every way a node
      // can be skipped may be listed.
      it.each(SKIPPABLE_STAGES)(
        'accepts a listed node with %s under allowSkippableStages',
        (_name, data) => {
          expect(
            readExcludeNodeActorsIssues(
              withListed(data),
              'me',
              exclude(['a']),
              { allowSkippableStages: true },
            ),
          ).toEqual([]);
        },
      );

      // Without the option (an engine that predates it calls with three
      // arguments) or with it off (a host requiring signed stages), the same
      // stage is refused, one line naming the reason.
      it.each(SKIPPABLE_STAGES)(
        'refuses a listed node with %s by default and when the option is off',
        (_name, data, wording) => {
          const definition = withListed(data);
          const expected = [expect.stringContaining(wording)];

          expect(
            readExcludeNodeActorsIssues(definition, 'me', exclude(['a'])),
          ).toEqual(expected);
          expect(
            readExcludeNodeActorsIssues(definition, 'me', exclude(['a']), {
              allowSkippableStages: false,
            }),
          ).toEqual(expected);
          expect(expected).toHaveLength(1);
        },
      );

      it('drops the "set an entry condition instead" advice from the strict coverage line', () => {
        const definition = graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('gw', 'exclusiveGateway'),
            taskNode('a'),
            taskNode('me'),
            plainNode('end', 'endEvent'),
          ],
          [
            link('start', 'gw'),
            link('gw', 'a'),
            link('gw', 'me'),
            link('a', 'me'),
            link('me', 'end'),
          ],
        );
        const [strict] = readExcludeNodeActorsIssues(
          definition,
          'me',
          exclude(['a']),
        );
        const [loose] = readExcludeNodeActorsIssues(
          definition,
          'me',
          exclude(['a']),
          { allowSkippableStages: true },
        );

        expect(strict).toContain('有一條路徑不會經過');
        expect(strict).not.toContain('改設進入條件');
        expect(loose).toContain('改設進入條件');
      });

      // The relaxation is for the exclusion only: a NODE_ACTOR source has to
      // take a person from the stage, so it still refuses the same stages.
      it.each([
        [
          'an entry condition',
          { entryCondition: 'form.x > 1' },
          '設有進入條件',
        ],
        [
          'an SLA auto-approval',
          { sla: { duration: 'PT1H', onTimeout: 'AUTO_APPROVE' } },
          '設有逾時自動核准',
        ],
      ])(
        'still refuses the same stage with %s as a NODE_ACTOR source (control)',
        (_name, data, wording) => {
          const definition = graph(
            [
              plainNode('start', 'startEvent'),
              taskNode('a', data),
              taskNode('me', {
                approverResolver: { nodeIds: ['a'], type: 'NODE_ACTOR' },
              }),
              plainNode('end', 'endEvent'),
            ],
            [link('start', 'a'), link('a', 'me'), link('me', 'end')],
          );

          expect(readNodeActorSourceIssues(definition, 'me', ['a'])).toEqual([
            expect.stringContaining(wording),
          ]);
        },
      );

      // A manager chain whose start is an earlier stage's signer is judged by
      // the NODE_ACTOR source rules (template.service reads the chain's
      // `startFrom.nodeIds` through readNodeActorSourceIssues), so it keeps
      // refusing a stage that may be skipped. This test calls the shared
      // function directly, so it pins the rule, not the wiring: that
      // template.service really sends the chain's `startFrom.nodeIds` through
      // it is held by template.service.spec ("rejects an earlier node that an
      // entry condition can skip, naming the start key").
      it('still refuses a manager-chain NODE_ACTOR start on a stage with an entry condition (control)', () => {
        const definition = graph(
          [
            plainNode('start', 'startEvent'),
            taskNode('a', { entryCondition: 'form.x > 1' }),
            taskNode('me', {
              approverResolver: {
                minPositionLevel: 30,
                startFrom: { nodeIds: ['a'], type: 'NODE_ACTOR' },
                type: 'ORG_MANAGER_CHAIN',
              },
            }),
            plainNode('end', 'endEvent'),
          ],
          [link('start', 'a'), link('a', 'me'), link('me', 'end')],
        );

        expect(readNodeActorSourceIssues(definition, 'me', ['a'])).toEqual([
          expect.stringContaining('設有進入條件'),
        ]);
      });

      it.each([
        ['an SLA timeout that only reminds', { sla: { duration: 'PT1H', onTimeout: 'REMIND' } }],
        ['an SLA timeout that escalates', { sla: { duration: 'PT1H', onTimeout: 'ESCALATE' } }],
        ['a blank entry condition', { entryCondition: '  ' }],
        ['excludeInitiator FAIL', { excludeInitiator: { whenEmpty: 'FAIL' } }],
      ])('passes a listed node with %s (control: it still ends with a signer)', (_name, data) => {
        expect(
          readExcludeNodeActorsIssues(withListed(data), 'me', exclude(['a'])),
        ).toEqual([]);
      });
    });

    describe('parallel branches', () => {
      const parallel = (joinData: Readonly<Record<string, unknown>> = {}): WorkflowDefinition =>
        graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('split', 'parallelGateway'),
            taskNode('a'),
            taskNode('b'),
            plainNode('join', 'parallelGateway', joinData),
            taskNode('me'),
          ],
          [
            link('start', 'split'),
            link('split', 'a'),
            link('split', 'b'),
            link('a', 'join'),
            link('b', 'join'),
            link('join', 'me'),
          ],
        );

      it('refuses a node on one branch of an OR merge: the other branch reaches this node without it', () => {
        expect(
          readExcludeNodeActorsIssues(parallel({ triggerMode: 'OR' }), 'me', exclude(['a'])),
        ).toEqual([expect.stringContaining('不會經過排除對象的前面關卡 「a」')]);
      });

      // Conservative, the same limit as a NODE_ACTOR source: coverage reads a
      // parallel gateway like an exclusive one.
      it('refuses a node on one branch of an AND join as well', () => {
        expect(
          readExcludeNodeActorsIssues(parallel({ triggerMode: 'AND' }), 'me', exclude(['a'])),
        ).toEqual([expect.stringContaining('不會經過')]);
        expect(readExcludeNodeActorsIssues(parallel(), 'me', exclude(['a']))).toEqual([
          expect.stringContaining('不會經過'),
        ]);
      });

      it('does not add the NODE_ACTOR "different parallel branches" rule for two listed branch nodes', () => {
        const issues = readExcludeNodeActorsIssues(parallel(), 'me', exclude(['a', 'b']));

        expect(issues).toHaveLength(2);
        expect(issues.join('\n')).not.toContain('平行分支');
        expect(readNodeActorSourceIssues(parallel(), 'me', ['a', 'b'])).toEqual([
          expect.stringContaining('平行分支'),
        ]);
      });

      it('passes a node on the same branch as this one (control: no split between them)', () => {
        const sameBranch = graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('split', 'parallelGateway'),
            taskNode('a'),
            taskNode('me'),
            taskNode('other'),
            plainNode('join', 'parallelGateway', { triggerMode: 'OR' }),
          ],
          [
            link('start', 'split'),
            link('split', 'a'),
            link('split', 'other'),
            link('a', 'me'),
            link('me', 'join'),
            link('other', 'join'),
          ],
        );

        expect(readExcludeNodeActorsIssues(sameBranch, 'me', exclude(['a']))).toEqual([]);
      });

      it('refuses a node on a different branch of the split (it is not upstream)', () => {
        expect(readExcludeNodeActorsIssues(parallel(), 'a', exclude(['b']))).toEqual([
          expect.stringContaining('不會經過'),
          expect.stringContaining('不在'),
        ]);
      });
    });

    describe('SKIP_NODE on a node whose approver fills fields in', () => {
      const withFill = (whenEmpty: ExcludeNodeActorsConfig['whenEmpty']): WorkflowDefinition =>
        graph(
          [
            plainNode('start', 'startEvent'),
            taskNode('a'),
            taskNode('me', {
              excludeNodeActors: exclude(['a'], whenEmpty),
              fieldAccess: [{ display: 'SHOW', fieldKey: 'memo', fill: 'OPTIONAL' }],
            }),
            plainNode('end', 'endEvent'),
          ],
          [link('start', 'a'), link('a', 'me'), link('me', 'end')],
        );

      it('refuses it', () => {
        expect(
          readExcludeNodeActorsIssues(withFill('SKIP_NODE'), 'me', exclude(['a'], 'SKIP_NODE')),
        ).toEqual([expect.stringContaining('不能選擇略過此節點')]);
      });

      it.each(['FAIL', 'INITIATOR_MANAGER'] as const)('passes %s (control)', (whenEmpty) => {
        expect(
          readExcludeNodeActorsIssues(withFill(whenEmpty), 'me', exclude(['a'], whenEmpty)),
        ).toEqual([]);
      });
    });
  });

  describe('as a NODE_ACTOR source', () => {
    it('rules out a source whose excludeNodeActors can skip it', () => {
      const skipping = taskNode('a', { excludeNodeActors: exclude(['x'], 'SKIP_NODE') }) as Extract<
        WorkflowNode,
        { type: 'userTask' }
      >;

      expect(readNodeActorSourceSkipReasons(skipping)).toEqual(['skipNodeByNodeActors']);
    });

    it.each(['FAIL', 'INITIATOR_MANAGER'] as const)(
      'keeps a source whose excludeNodeActors.whenEmpty is %s (control)',
      (whenEmpty) => {
        const source = taskNode('a', { excludeNodeActors: exclude(['x'], whenEmpty) }) as Extract<
          WorkflowNode,
          { type: 'userTask' }
        >;

        expect(readNodeActorSourceSkipReasons(source)).toEqual([]);
      },
    );

    it('reports the issue when a NODE_ACTOR node points at such a source', () => {
      const definition = graph(
        [
          plainNode('start', 'startEvent'),
          taskNode('a', { excludeNodeActors: exclude(['x'], 'SKIP_NODE') }),
          taskNode('me'),
          plainNode('end', 'endEvent'),
        ],
        [link('start', 'a'), link('a', 'me'), link('me', 'end')],
      );

      expect(readNodeActorSourceIssues(definition, 'me', ['a'])).toEqual([
        expect.stringContaining('排除前面關卡的簽核者後沒人時會跳過此關'),
      ]);
    });
  });
});

describe('manager chain continuation and skipWhenStartReached', () => {
  const CHAIN = {
    minPositionLevel: 30,
    type: 'ORG_MANAGER_CHAIN',
  } as const;
  const CONTINUE_FROM_S = {
    nodeId: 's',
    type: 'CHAIN_CONTINUATION',
  } as const;

  const userTask = (
    id: string,
    approverResolver: unknown,
    data: Readonly<Record<string, unknown>> = {},
  ): WorkflowNode =>
    ({
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: false,
        approverResolver,
        decisionPolicy: { type: 'SEQUENTIAL' },
        label: id,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        ...data,
      },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    }) as WorkflowNode;
  const plainNode = (id: string, type: WorkflowNode['type']): WorkflowNode =>
    ({
      data: { label: id },
      id,
      position: { x: 0, y: 0 },
      type,
    }) as WorkflowNode;
  const link = (source: string, target: string): WorkflowEdge => ({
    data: {},
    id: `${source}-${target}`,
    source,
    target,
  });
  const graph = (
    nodes: readonly WorkflowNode[],
    edges: readonly WorkflowEdge[],
  ): WorkflowDefinition => ({
    edges: [...edges],
    meta: { schemaVersion: 1 },
    nodes: [...nodes],
  });

  // start -> s -> hr -> t -> end, with the two chain stages configurable.
  const pair = (
    sResolver: unknown = { ...CHAIN, minPositionLevel: 20 },
    tResolver: unknown = { ...CHAIN, startFrom: CONTINUE_FROM_S },
    sData: Readonly<Record<string, unknown>> = {},
    tData: Readonly<Record<string, unknown>> = {},
  ): WorkflowDefinition =>
    graph(
      [
        plainNode('start', 'startEvent'),
        userTask('s', sResolver, sData),
        userTask('hr', { memberIds: ['m1'], type: 'DIRECT' }),
        userTask('t', tResolver, tData),
        plainNode('end', 'endEvent'),
      ],
      [link('start', 's'), link('s', 'hr'), link('hr', 't'), link('t', 'end')],
    );

  describe('the settings on the resolver', () => {
    it('accepts a continuation start and the skip flag in every spelling (control)', () => {
      [
        { ...CHAIN, startFrom: CONTINUE_FROM_S },
        { ...CHAIN, skipWhenStartReached: true },
        { ...CHAIN, skipWhenStartReached: false },
        { ...CHAIN, skipWhenStartReached: null },
        { ...CHAIN, skipWhenStartReached: false, startFrom: CONTINUE_FROM_S },
        { ...CHAIN, skipWhenStartReached: null, startFrom: CONTINUE_FROM_S },
      ].forEach((resolver) => {
        expect(
          readApproverResolverIssue(resolver as ApproverResolver),
        ).toBeNull();
      });
    });

    it('does not change what a chain without either setting reports (control)', () => {
      expect(readApproverResolverIssue(CHAIN)).toBeNull();
      expect(
        readApproverResolverIssue({ ...CHAIN, startPositionLevel: 31 }),
      ).toBe('簽核節點的起始職等不可高於職等門檻。');
    });

    it.each([
      ['an empty id', { nodeId: '', type: 'CHAIN_CONTINUATION' }],
      ['a blank id', { nodeId: '  ', type: 'CHAIN_CONTINUATION' }],
      ['no id key', { type: 'CHAIN_CONTINUATION' }],
      ['an id that is not text', { nodeId: 5, type: 'CHAIN_CONTINUATION' }],
    ])('refuses a continuation with %s', (_label, startFrom) => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          startFrom,
        } as unknown as ApproverResolver),
      ).toBe('簽核節點需要指定要接續的前一段主管鏈關卡。');
    });

    it.each(['true', 'yes', 1, 0, {}])(
      'refuses a skip flag that is not a boolean (%p)',
      (skipWhenStartReached) => {
        expect(
          readApproverResolverIssue({
            ...CHAIN,
            skipWhenStartReached,
          } as unknown as ApproverResolver),
        ).toBe('簽核節點的「起點本人已達簽到職等時略過」只能是勾選或不勾選。');
      },
    );

    it('refuses a chain that both continues another chain and skips', () => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          skipWhenStartReached: true,
          startFrom: CONTINUE_FROM_S,
        }),
      ).toBe(
        '簽核節點不能同時接續前一段主管鏈又設定「起點本人已達簽到職等時略過」。',
      );
    });

    it('still lets a skip flag of false sit next to a continuation (control)', () => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          skipWhenStartReached: false,
          startFrom: CONTINUE_FROM_S,
        }),
      ).toBeNull();
    });

    it('keeps reporting a bad required level before the new settings (control)', () => {
      expect(
        readApproverResolverIssue({
          ...CHAIN,
          minPositionLevel: 2.5,
          skipWhenStartReached: 'x',
        } as unknown as ApproverResolver),
      ).toBe('簽核節點需要指定有效的職等門檻。');
    });

    describe('as a notify recipient', () => {
      it('refuses a continuation start', () => {
        expect(
          readNotifyRecipientsIssue({ ...CHAIN, startFrom: CONTINUE_FROM_S }),
        ).toBe('知會節點的主管鏈只能從發起人開始。');
      });

      it('refuses the skip flag when it is on', () => {
        expect(
          readNotifyRecipientsIssue({ ...CHAIN, skipWhenStartReached: true }),
        ).toBe('知會節點的主管鏈不能設定「起點本人已達簽到職等時略過」。');
      });

      it.each([false, null])(
        'treats a skip flag of %p as absent (control)',
        (skipWhenStartReached) => {
          expect(
            readNotifyRecipientsIssue({
              ...CHAIN,
              skipWhenStartReached,
            }),
          ).toBeNull();
        },
      );

      it('refuses a skip flag that is not a boolean', () => {
        expect(
          readNotifyRecipientsIssue({
            ...CHAIN,
            skipWhenStartReached: 'x',
          } as unknown as ApproverResolver),
        ).toBe('知會節點的「起點本人已達簽到職等時略過」只能是勾選或不勾選。');
      });

      it('names the missing stage of a continuation before the initiator rule', () => {
        expect(
          readNotifyRecipientsIssue({
            ...CHAIN,
            startFrom: { nodeId: '', type: 'CHAIN_CONTINUATION' },
          }),
        ).toBe('知會節點需要指定要接續的前一段主管鏈關卡。');
      });
    });
  });

  describe('managerChainReached as a reason a stage may be skipped', () => {
    const asUserTask = (node: WorkflowNode): UserTaskNode =>
      node as UserTaskNode;

    it('is reported for a chain that skips when its start reached the level', () => {
      expect(
        readNodeActorSourceSkipReasons(
          asUserTask(userTask('a', { ...CHAIN, skipWhenStartReached: true })),
        ),
      ).toEqual(['managerChainReached']);
    });

    it('is reported for a chain that continues another one', () => {
      expect(
        readNodeActorSourceSkipReasons(
          asUserTask(userTask('a', { ...CHAIN, startFrom: CONTINUE_FROM_S })),
        ),
      ).toEqual(['managerChainReached']);
    });

    it('comes after the older reasons', () => {
      expect(
        readNodeActorSourceSkipReasons(
          asUserTask(
            userTask(
              'a',
              { ...CHAIN, skipWhenStartReached: true },
              {
                entryCondition: 'form.x == 1',
                sla: { onTimeout: 'AUTO_APPROVE' },
              },
            ),
          ),
        ),
      ).toEqual(['entryCondition', 'autoApprove', 'managerChainReached']);
    });

    it.each([
      ['a plain chain', CHAIN],
      ['a chain with the flag off', { ...CHAIN, skipWhenStartReached: false }],
      ['a chain with a null flag', { ...CHAIN, skipWhenStartReached: null }],
      [
        'a chain from a form field',
        { ...CHAIN, startFrom: { formPath: 'p', type: 'FORM_MEMBER' } },
      ],
      ['a resolver of another type', { memberIds: ['m'], type: 'DIRECT' }],
    ])('is not reported for %s (control)', (_label, resolver) => {
      const node = asUserTask(userTask('a', resolver));

      expect(readNodeActorSourceSkipReasons(node)).toEqual([]);
      expect(canUserTaskBeSkippedByManagerChain(node)).toBe(false);
    });

    it('reads a node with no resolver as not skippable instead of throwing', () => {
      expect(
        canUserTaskBeSkippedByManagerChain(
          asUserTask(userTask('a', undefined)),
        ),
      ).toBe(false);
    });

    it('rules such a stage out as a NODE_ACTOR source', () => {
      const definition = graph(
        [
          plainNode('start', 'startEvent'),
          userTask('a', { ...CHAIN, skipWhenStartReached: true }),
          userTask('me', { nodeIds: ['a'], type: 'NODE_ACTOR' }),
          plainNode('end', 'endEvent'),
        ],
        [link('start', 'a'), link('a', 'me'), link('me', 'end')],
      );

      expect(readNodeActorSourceIssues(definition, 'me', ['a'])).toEqual([
        expect.stringContaining('起點本人已達簽到職等時會整關略過'),
      ]);
    });

    it('accepts such a stage for excludeNodeActors under allowSkippableStages only', () => {
      const definition = graph(
        [
          plainNode('start', 'startEvent'),
          userTask('a', { ...CHAIN, startFrom: CONTINUE_FROM_S }),
          userTask('me', { memberIds: ['m'], type: 'DIRECT' }),
          plainNode('end', 'endEvent'),
        ],
        [link('start', 'a'), link('a', 'me'), link('me', 'end')],
      );

      expect(
        readExcludeNodeActorsIssues(
          definition,
          'me',
          { nodeIds: ['a'], whenEmpty: 'FAIL' },
          { allowSkippableStages: true },
        ),
      ).toEqual([]);
      expect(
        readExcludeNodeActorsIssues(definition, 'me', {
          nodeIds: ['a'],
          whenEmpty: 'FAIL',
        }),
      ).toEqual([expect.stringContaining('會整關略過')]);
    });
  });

  describe('readChainContinuationSourceIssues', () => {
    it('passes a sound continuation (control)', () => {
      expect(readChainContinuationSourceIssues(pair(), 't')).toEqual([]);
    });

    it.each([
      ['a node that does not continue anything', 's'],
      ['a node that does not exist', 'ghost'],
      ['a node that is not a user task', 'end'],
      ['the human task between them', 'hr'],
    ])('has nothing to say about %s', (_label, nodeId) => {
      expect(readChainContinuationSourceIssues(pair(), nodeId)).toEqual([]);
    });

    it('leaves a continuation with no stage named to the shape rule', () => {
      expect(
        readChainContinuationSourceIssues(
          pair(undefined, {
            ...CHAIN,
            startFrom: { nodeId: '', type: 'CHAIN_CONTINUATION' },
          }),
          't',
        ),
      ).toEqual([]);
    });

    it('refuses a continuation of itself', () => {
      expect(
        readChainContinuationSourceIssues(
          pair(undefined, {
            ...CHAIN,
            startFrom: { nodeId: 't', type: 'CHAIN_CONTINUATION' },
          }),
          't',
        ),
      ).toEqual(['接續的前一段主管鏈不可以是自己。']);
    });

    it('refuses a stage that does not exist', () => {
      expect(
        readChainContinuationSourceIssues(
          pair(undefined, {
            ...CHAIN,
            startFrom: { nodeId: 'ghost', type: 'CHAIN_CONTINUATION' },
          }),
          't',
        ),
      ).toEqual(['接續的前一段主管鏈「ghost」不存在。']);
    });

    it('refuses a stage that is not a user task', () => {
      expect(
        readChainContinuationSourceIssues(
          pair(undefined, {
            ...CHAIN,
            startFrom: { nodeId: 'start', type: 'CHAIN_CONTINUATION' },
          }),
          't',
        ),
      ).toEqual([expect.stringContaining('不是簽核關卡')]);
    });

    it('refuses a stage whose approver is not a manager chain', () => {
      expect(
        readChainContinuationSourceIssues(
          pair({ memberIds: ['m'], type: 'DIRECT' }),
          't',
        ),
      ).toEqual([expect.stringContaining('不是「沿主管鏈簽核」')]);
    });

    it('refuses a stage that continues another one: no chaining of chains', () => {
      const definition = graph(
        [
          plainNode('start', 'startEvent'),
          userTask('first', { ...CHAIN, minPositionLevel: 10 }),
          userTask('s', {
            ...CHAIN,
            minPositionLevel: 20,
            startFrom: { nodeId: 'first', type: 'CHAIN_CONTINUATION' },
          }),
          userTask('t', { ...CHAIN, startFrom: CONTINUE_FROM_S }),
          plainNode('end', 'endEvent'),
        ],
        [
          link('start', 'first'),
          link('first', 's'),
          link('s', 't'),
          link('t', 'end'),
        ],
      );

      expect(readChainContinuationSourceIssues(definition, 't')).toEqual([
        expect.stringContaining('不支援多段串接'),
      ]);
    });

    it.each([
      ['a form field start', { formPath: 'picked', type: 'FORM_MEMBER' }],
      ['a start type this build does not know', { type: 'FUTURE_START' }],
    ])('refuses a stage with %s', (_label, startFrom) => {
      expect(
        readChainContinuationSourceIssues(
          pair({ ...CHAIN, minPositionLevel: 20, startFrom }),
          't',
        ),
      ).toEqual([
        expect.stringContaining('起點只能是申請人或前面關卡的簽核者'),
      ]);
    });

    it.each([
      ['no start', {}],
      ['a null start', { startFrom: null }],
      ['an INITIATOR start', { startFrom: { type: 'INITIATOR' } }],
      [
        'an earlier stage as the start',
        { startFrom: { nodeIds: ['x'], type: 'NODE_ACTOR' } },
      ],
    ])('accepts a stage with %s (control)', (_label, start) => {
      expect(
        readChainContinuationSourceIssues(
          pair({ ...CHAIN, minPositionLevel: 20, ...start }),
          't',
        ),
      ).toEqual([]);
    });

    describe('where the stage sits', () => {
      it('refuses a stage that some path to the continuation skips', () => {
        // start -> gw -> s -> t, and gw -> other -> t
        const definition = graph(
          [
            plainNode('start', 'startEvent'),
            plainNode('gw', 'exclusiveGateway'),
            userTask('s', { ...CHAIN, minPositionLevel: 20 }),
            userTask('other', { memberIds: ['m'], type: 'DIRECT' }),
            userTask('t', { ...CHAIN, startFrom: CONTINUE_FROM_S }),
            plainNode('end', 'endEvent'),
          ],
          [
            link('start', 'gw'),
            link('gw', 's'),
            link('gw', 'other'),
            link('s', 't'),
            link('other', 't'),
            link('t', 'end'),
          ],
        );

        expect(readChainContinuationSourceIssues(definition, 't')).toEqual([
          expect.stringContaining('不會經過接續的前一段主管鏈 「s」'),
        ]);
      });

      it('refuses a stage that sits after the continuation', () => {
        const definition = graph(
          [
            plainNode('start', 'startEvent'),
            userTask('t', { ...CHAIN, startFrom: CONTINUE_FROM_S }),
            userTask('s', { ...CHAIN, minPositionLevel: 20 }),
            plainNode('end', 'endEvent'),
          ],
          [link('start', 't'), link('t', 's'), link('s', 'end')],
        );

        expect(readChainContinuationSourceIssues(definition, 't')).toEqual([
          expect.stringContaining('不會經過接續的前一段主管鏈 「s」'),
          expect.stringContaining('「s」 不在 「t」 的上游'),
        ]);
      });

      it('refuses a stage on no path to the continuation', () => {
        const definition = graph(
          [
            plainNode('start', 'startEvent'),
            userTask('t', { ...CHAIN, startFrom: CONTINUE_FROM_S }),
            userTask('s', { ...CHAIN, minPositionLevel: 20 }),
            plainNode('end', 'endEvent'),
          ],
          [link('start', 't'), link('t', 'end')],
        );

        expect(readChainContinuationSourceIssues(definition, 't')).toEqual([
          expect.stringContaining('不會經過接續的前一段主管鏈 「s」'),
          expect.stringContaining('「s」 不在 「t」 的上游'),
        ]);
      });
    });

    describe('why the stage may not have run this round', () => {
      it.each([
        [
          'an entry condition',
          { entryCondition: 'form.x == 1' },
          '設有進入條件',
        ],
        [
          'excludeInitiator that skips the stage',
          { excludeInitiator: { whenEmpty: 'SKIP_NODE' } },
          '排除發起人後沒人時會跳過此關',
        ],
        [
          'excludeNodeActors that skips the stage',
          { excludeNodeActors: { nodeIds: ['x'], whenEmpty: 'SKIP_NODE' } },
          '排除前面關卡的簽核者後沒人時會跳過此關',
        ],
      ])('refuses a stage with %s', (_label, data, text) => {
        expect(
          readChainContinuationSourceIssues(
            pair(undefined, undefined, data),
            't',
          ),
        ).toEqual([expect.stringContaining(text)]);
      });

      it('reports every reason together, in the order of the stage rules', () => {
        expect(
          readChainContinuationSourceIssues(
            pair(undefined, undefined, {
              entryCondition: 'form.x == 1',
              excludeInitiator: { whenEmpty: 'SKIP_NODE' },
            }),
            't',
          ),
        ).toEqual([
          expect.stringContaining('設有進入條件'),
          expect.stringContaining('排除發起人後沒人時會跳過此關'),
        ]);
      });

      // The reverse control of the rule above: the two reasons below are the
      // ones a continuation takes and a `NODE_ACTOR` source still refuses
      // (`excludeNodeActors` no longer refuses any reason).
      it('lets a stage that skips when its start reached the level through', () => {
        const definition = pair({
          ...CHAIN,
          minPositionLevel: 20,
          skipWhenStartReached: true,
        });

        expect(readChainContinuationSourceIssues(definition, 't')).toEqual([]);
        expect(readNodeActorSourceIssues(definition, 't', ['s'])).toEqual([
          expect.stringContaining('起點本人已達簽到職等時會整關略過'),
        ]);
      });

      it('lets a stage with an SLA auto-approval through', () => {
        const definition = pair(undefined, undefined, {
          sla: { onTimeout: 'AUTO_APPROVE' },
        });

        expect(readChainContinuationSourceIssues(definition, 't')).toEqual([]);
        expect(readNodeActorSourceIssues(definition, 't', ['s'])).toEqual([
          expect.stringContaining('逾時自動核准'),
        ]);
      });
    });

    describe('the position level of the continuation', () => {
      it.each([
        [30, 30],
        [20, 30],
        [1, 30],
      ])('refuses %i against %i of the stage', (own, previous) => {
        expect(
          readChainContinuationSourceIssues(
            pair(
              { ...CHAIN, minPositionLevel: previous },
              { ...CHAIN, minPositionLevel: own, startFrom: CONTINUE_FROM_S },
            ),
            't',
          ),
        ).toEqual([
          expect.stringContaining(
            `職等門檻（${own}）必須高於前一段主管鏈 「s」 的職等門檻（${previous}）`,
          ),
        ]);
      });

      it('accepts a level one above the stage (control)', () => {
        expect(
          readChainContinuationSourceIssues(
            pair(
              { ...CHAIN, minPositionLevel: 30 },
              { ...CHAIN, minPositionLevel: 31, startFrom: CONTINUE_FROM_S },
            ),
            't',
          ),
        ).toEqual([]);
      });

      it('leaves a level that is not a whole number to the shape rule', () => {
        expect(
          readChainContinuationSourceIssues(
            pair(
              { ...CHAIN, minPositionLevel: 30 },
              { ...CHAIN, minPositionLevel: 2.5, startFrom: CONTINUE_FROM_S },
            ),
            't',
          ),
        ).toEqual([]);
      });
    });

    describe("handing the seat to the initiator's manager", () => {
      it('refuses excludeInitiator.whenEmpty INITIATOR_MANAGER', () => {
        expect(
          readChainContinuationSourceIssues(
            pair(undefined, undefined, undefined, {
              excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
            }),
            't',
          ),
        ).toEqual([
          expect.stringContaining('「申請人不可自簽」不能選擇改派'),
        ]);
      });

      it('refuses excludeNodeActors.whenEmpty INITIATOR_MANAGER', () => {
        expect(
          readChainContinuationSourceIssues(
            pair(undefined, undefined, undefined, {
              excludeNodeActors: {
                nodeIds: ['s'],
                whenEmpty: 'INITIATOR_MANAGER',
              },
            }),
            't',
          ),
        ).toEqual([
          expect.stringContaining('「不可與前關同一人」不能選擇改派'),
        ]);
      });

      it.each(['FAIL', 'SKIP_NODE'] as const)(
        'accepts whenEmpty %s (control)',
        (whenEmpty) => {
          expect(
            readChainContinuationSourceIssues(
              pair(undefined, undefined, undefined, {
                excludeInitiator: { whenEmpty },
              }),
              't',
            ),
          ).toEqual([]);
        },
      );

      it('is still reported next to a problem with the stage', () => {
        expect(
          readChainContinuationSourceIssues(
            pair({ memberIds: ['m'], type: 'DIRECT' }, undefined, undefined, {
              excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
            }),
            't',
          ),
        ).toEqual([
          expect.stringContaining('不是「沿主管鏈簽核」'),
          expect.stringContaining('「申請人不可自簽」不能選擇改派'),
        ]);
      });
    });
  });
});

/** `'absent'` leaves `direction` out, as a definition that skipped the type would. */
type DirectionInput = 'absent' | 'join' | 'merge' | 'split';

type PassThroughNodeType = 'exclusiveGateway' | 'parallelGateway' | 'userTask';

function passThroughNode(
  type: PassThroughNodeType,
  direction: DirectionInput,
): WorkflowNode {
  return {
    data: {
      ...(direction === 'absent' ? {} : { direction }),
      label: '節點',
      triggerMode: 'AND',
    },
    id: 'gw',
    position: { x: 0, y: 0 },
    type,
  } as unknown as WorkflowNode;
}

function passThroughEdges(
  outgoing: readonly WorkflowEdgeData[],
): readonly WorkflowEdge[] {
  return outgoing.map((data, index): WorkflowEdge => ({
    data,
    id: `e${index + 1}`,
    source: 'gw',
    target: `end${index + 1}`,
  }));
}

describe('isPassThroughExclusiveGateway', () => {
  it.each<
    readonly [
      string,
      string,
      PassThroughNodeType,
      DirectionInput,
      readonly WorkflowEdgeData[],
      boolean,
    ]
  >([
    [
      'S11a',
      'join, one edge with no condition fields',
      'exclusiveGateway',
      'join',
      [{}],
      true,
    ],
    [
      'S11b',
      'missing direction, one edge with no condition fields',
      'exclusiveGateway',
      'absent',
      [{}],
      true,
    ],
    [
      'S11c',
      "unknown direction 'merge', one edge with no condition fields",
      'exclusiveGateway',
      'merge',
      [{}],
      true,
    ],
    [
      'S11d',
      'join, one default edge that still carries a conditionValue',
      'exclusiveGateway',
      'join',
      [{ conditionValue: '100', isDefault: true }],
      true,
    ],
    [
      'S11e',
      'join, one edge that carries only a conditionValue',
      'exclusiveGateway',
      'join',
      [{ conditionValue: '100' }],
      false,
    ],
    [
      'S11f',
      'split, one edge with no condition fields',
      'exclusiveGateway',
      'split',
      [{}],
      false,
    ],
    [
      'S11g',
      'join, two edges with no condition fields',
      'exclusiveGateway',
      'join',
      [{}, {}],
      false,
    ],
    ['S11h', 'join, no outgoing edge', 'exclusiveGateway', 'join', [], false],
    [
      'S11i',
      'parallel gateway, join, one edge with no condition fields',
      'parallelGateway',
      'join',
      [{}],
      false,
    ],
    ['S11j', 'user task, one outgoing edge', 'userTask', 'absent', [{}], false],
    [
      'S11k',
      'join, one edge that carries only a conditionFieldKey',
      'exclusiveGateway',
      'join',
      [{ conditionFieldKey: 'amount' }],
      false,
    ],
    [
      'S11l',
      'join, one edge that carries only a conditionOperator',
      'exclusiveGateway',
      'join',
      [{ conditionOperator: 'EQUALS' }],
      false,
    ],
  ])('%s — %s', (_id, _name, type, direction, outgoing, expected) => {
    expect(
      isPassThroughExclusiveGateway(
        passThroughNode(type, direction),
        passThroughEdges(outgoing),
      ),
    ).toBe(expected);
  });
});

describe('hasCompleteEdgeCondition', () => {
  it.each<readonly [string, WorkflowEdgeData, boolean]>([
    ['a CEL expression', { condition: 'form.amount > 100' }, true],
    [
      'structured fields only',
      {
        conditionFieldKey: 'amount',
        conditionOperator: 'GREATER_THAN',
        conditionValue: '100',
      },
      true,
    ],
    [
      'IS_FILLED, which needs no value',
      { conditionFieldKey: 'amount', conditionOperator: 'IS_FILLED' },
      true,
    ],
    [
      'IS_EMPTY, which needs no value',
      { conditionFieldKey: 'amount', conditionOperator: 'IS_EMPTY' },
      true,
    ],
    ['nothing', {}, false],
    ['a blank CEL expression', { condition: '  ' }, false],
    [
      'a field with no operator',
      { conditionFieldKey: 'amount', conditionValue: '100' },
      false,
    ],
    [
      'an operator with no field',
      { conditionOperator: 'EQUALS', conditionValue: '100' },
      false,
    ],
    [
      'a comparison with no value',
      { conditionFieldKey: 'amount', conditionOperator: 'EQUALS' },
      false,
    ],
    [
      'a comparison with a cleared value',
      {
        conditionFieldKey: 'amount',
        conditionOperator: 'EQUALS',
        conditionValue: '',
      },
      false,
    ],
  ])('%s → %s', (_name, data, expected) => {
    expect(hasCompleteEdgeCondition(data)).toBe(expected);
  });

  it('decides what readWorkflowDefinitionIssue asks of a split gateway', () => {
    const issueOf = (data: WorkflowEdgeData): string | null =>
      readWorkflowDefinitionIssue({
        edges: passThroughEdges([data, { isDefault: true }]),
        meta: { schemaVersion: 1 },
        nodes: [passThroughNode('exclusiveGateway', 'split')],
      });

    expect(
      issueOf({
        conditionFieldKey: 'amount',
        conditionOperator: 'GREATER_THAN',
        conditionValue: '100',
      }),
    ).toBeNull();
    expect(
      issueOf({
        conditionFieldKey: 'amount',
        conditionOperator: 'GREATER_THAN',
      }),
    ).toContain('設定條件');
  });
});

describe('hasConfiguredConditionEdges — join gateway', () => {
  it('S12 — counts the condition on the only outgoing edge of a join gateway', () => {
    const definition: WorkflowDefinition = {
      edges: passThroughEdges([{ condition: 'form.amount > 100' }]),
      meta: { schemaVersion: 1 },
      nodes: [passThroughNode('exclusiveGateway', 'join')],
    };

    expect(hasConfiguredConditionEdges(definition)).toBe(true);
  });
});

describe('excludeFormMembers', () => {
  const taskNode = (
    id: string,
    data: Readonly<Record<string, unknown>> = {},
  ): WorkflowNode =>
    ({
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: false,
        approverResolver: { memberIds: ['member-1'], type: 'DIRECT' },
        decisionPolicy: { type: 'SEQUENTIAL' },
        label: id,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        ...data,
      },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    }) as WorkflowNode;
  const graph = (nodes: readonly WorkflowNode[]): WorkflowDefinition => ({
    edges: [],
    meta: { schemaVersion: 1 },
    nodes: [...nodes],
  });
  const exclude = (whenEmpty: string, formPaths: unknown = ['applicant']) =>
    ({ formPaths, whenEmpty }) as unknown as NonNullable<
      UserTaskNode['data']['excludeFormMembers']
    >;

  it.each([
    ['absent', undefined],
    ['FAIL', exclude('FAIL')],
    ['the excluded approver manager', exclude('EXCLUDED_APPROVER_MANAGER')],
    ['two fields', exclude('SKIP_NODE', ['first', 'second'])],
  ])('accepts a sound setting: %s', (_name, config) => {
    expect(readExcludeFormMembersShapeIssue(config)).toBeNull();
  });

  it.each([
    ['no list', exclude('FAIL', null), '需要指定表單的人員欄位'],
    ['an empty list', exclude('FAIL', []), '需要指定表單的人員欄位'],
    ['a blank field', exclude('FAIL', [' ']), '不可重複，也不可留白'],
    ['a repeated field', exclude('FAIL', ['a', 'a']), '不可重複，也不可留白'],
    ['the other rules value', exclude('INITIATOR_MANAGER'), '處理方式'],
  ])('refuses %s', (_name, config, message) => {
    expect(readExcludeFormMembersShapeIssue(config)).toContain(message);
  });

  it('blocks saving a draft with a malformed setting', () => {
    expect(
      readWorkflowDefinitionIssue(
        graph([taskNode('me', { excludeFormMembers: exclude('FAIL', []) })]),
      ),
    ).toContain('需要指定表單的人員欄位');
  });

  it('refuses SKIP_NODE on a node whose approver fills fields in', () => {
    const config = exclude('SKIP_NODE');
    const node = taskNode('me', {
      excludeFormMembers: config,
      fieldAccess: [{ display: 'SHOW', fieldKey: 'note', fill: 'OPTIONAL' }],
    });

    expect(readExcludeFormMembersIssues(graph([node]), 'me', config)).toEqual([
      expect.stringContaining('不能選擇略過此節點'),
    ]);
    expect(
      readExcludeFormMembersIssues(graph([node]), 'me', exclude('FAIL')),
    ).toEqual([]);
  });

  it.each(['FAIL', 'SKIP_NODE', 'EXCLUDED_APPROVER_MANAGER'])(
    'judges keeping out the field that names the approver under %s',
    (whenEmpty) => {
      const config = exclude(whenEmpty, ['other', 'leaver']);
      const definition = graph([
        taskNode('me', {
          approverResolver: { formPath: 'leaver', type: 'DYNAMIC_FORM' },
          excludeFormMembers: config,
        }),
      ]);

      expect(readExcludeFormMembersIssues(definition, 'me', config)).toEqual(
        whenEmpty === 'EXCLUDED_APPROVER_MANAGER'
          ? []
          : [EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE],
      );
      // Publish only: the draft still saves.
      expect(readWorkflowDefinitionIssue(definition)).toBeNull();
    },
  );

  it('accepts keeping out a field other than the one that names the approver', () => {
    const config = exclude('FAIL', ['subject']);
    const definition = graph([
      taskNode('me', {
        approverResolver: { formPath: 'leaver', type: 'DYNAMIC_FORM' },
        excludeFormMembers: config,
      }),
    ]);

    expect(readExcludeFormMembersIssues(definition, 'me', config)).toEqual([]);
  });

  it('counts SKIP_NODE as a way the stage ends with no signer', () => {
    expect(
      readNodeActorSourceSkipReasons(
        taskNode('me', {
          excludeFormMembers: exclude('SKIP_NODE'),
        }) as UserTaskNode,
      ),
    ).toEqual(['skipNodeByFormMembers']);
  });

  it('reads a one-member stage that can hand over to a manager as several people', () => {
    const read = (whenEmpty: string): boolean =>
      canUserTaskHaveMultipleApprovers(
        taskNode('me', {
          excludeFormMembers: exclude(whenEmpty),
        }) as UserTaskNode,
      );

    expect(read('EXCLUDED_APPROVER_MANAGER')).toBe(true);
    expect(read('FAIL')).toBe(false);
  });

  it('refuses the manager hand-over on a stage continuing a manager chain', () => {
    const chain = {
      minPositionLevel: 30,
      type: 'ORG_MANAGER_CHAIN',
    };
    const definition = graph([
      taskNode('first', { approverResolver: chain }),
      taskNode('next', {
        approverResolver: {
          ...chain,
          minPositionLevel: 50,
          startFrom: { nodeId: 'first', type: 'CHAIN_CONTINUATION' },
        },
        excludeFormMembers: exclude('EXCLUDED_APPROVER_MANAGER'),
      }),
    ]);

    expect(
      readChainContinuationSourceIssues(definition, 'next'),
    ).toContainEqual(
      expect.stringContaining('不能選擇改派給被排除簽核人的直屬主管'),
    );
  });
});

describe('INITIATOR approver', () => {
  const initiator = { type: 'INITIATOR' } as const;
  const definition = (
    data: Partial<UserTaskNodeData>,
  ): WorkflowDefinition => ({
    edges: [
      { data: {}, id: 'e1', source: 'start', target: 'a' },
      { data: {}, id: 'e2', source: 'a', target: 'end' },
    ],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 0, y: 0 },
        type: 'startEvent',
      },
      {
        data: {
          allowAddSigner: true,
          allowReject: true,
          allowTransfer: true,
          approverResolver: initiator,
          decisionPolicy: { type: 'SINGLE' },
          label: '確認',
          returnBehavior: {
            allowReturn: true,
            allowedTargets: 'INITIATOR',
            resubmitStrategy: 'RESTART',
          },
          ...data,
        },
        id: 'a',
        position: { x: 0, y: 0 },
        type: 'userTask',
      },
      {
        data: { label: '結束', endState: 'APPROVED' },
        id: 'end',
        position: { x: 0, y: 0 },
        type: 'endEvent',
      },
    ],
  });

  it('needs no further setting on an approval node or a notify node', () => {
    expect(readApproverResolverIssue(initiator)).toBeNull();
    expect(readNotifyRecipientsIssue(initiator)).toBeNull();
    expect(readWorkflowDefinitionIssue(definition({}))).toBeNull();
  });

  it('counts as one approver, so a COUNT quorum above 1 can never be met', () => {
    expect(readDesignTimeApproverCount(initiator)).toBe(1);
    expect(
      isDecisionPolicyUnsatisfiable(
        { threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' },
        initiator,
      ),
    ).toBe(true);
    expect(
      isDecisionPolicyUnsatisfiable(
        { threshold: 1, thresholdType: 'COUNT', type: 'QUORUM' },
        initiator,
      ),
    ).toBe(false);
  });

  it.each(['FAIL', 'INITIATOR_MANAGER', 'SKIP_NODE'] as const)(
    'cannot be combined with excludeInitiator %s',
    (whenEmpty) => {
      expect(
        readWorkflowDefinitionIssue(
          definition({ excludeInitiator: { whenEmpty } }),
        ),
      ).toBe(
        '簽核節點「確認」由申請人本人簽核，不能同時設定申請人不可自簽，否則這一關沒有人可以簽。',
      );
      // Control: another source keeps the setting.
      expect(
        readWorkflowDefinitionIssue(
          definition({
            approverResolver: { memberIds: ['m'], type: 'DIRECT' },
            excludeInitiator: { whenEmpty },
          }),
        ),
      ).toBeNull();
    },
  );
});

describe('isFieldFilledByEntryCondition', () => {
  const picked: FormFieldDefinition = {
    fieldKey: 'picked',
    label: '會簽人',
    required: false,
    type: 'member',
  };
  const filled =
    'has(form.picked) && (form.picked != null && (form.picked != "" && form.picked != []))';

  it('knows the condition the designer writes for 已填寫', () => {
    expect(readConditionExpression(picked, 'IS_FILLED', undefined)).toBe(
      filled,
    );
    expect(isFieldFilledByEntryCondition(picked, filled)).toBe(true);
    expect(isFieldFilledByEntryCondition(picked, `  ${filled}\n`)).toBe(true);
  });

  // Without has(), an untouched field makes the condition throw, not skip.
  it('has no safe condition for a key has() cannot guard', () => {
    const field = { ...picked, fieldKey: 'co-signer' };
    const condition = readConditionExpression(field, 'IS_FILLED', undefined);

    expect(condition).toContain('form["co-signer"] != null');
    expect(readFilledEntryCondition(field)).toBeNull();
    expect(isFieldFilledByEntryCondition(field, condition)).toBe(false);
    expect(readFilledEntryCondition(picked)).toBe(filled);
  });

  it.each([
    ['no condition', undefined],
    ['null', null],
    ['a blank condition', '  '],
    ['the opposite', `!(${filled})`],
    ['another field', filled.split('picked').join('other')],
    ['an alternative', `${filled} || form.amount > 10`],
    ['a partial check', 'form.picked != null'],
  ])('does not take %s as proof', (_name, condition) => {
    expect(isFieldFilledByEntryCondition(picked, condition)).toBe(false);
  });
});

describe('CONTAINS_ANY condition values', () => {
  it('stores a list in the one string a condition has', () => {
    const stored = writeConditionValueList(['a,b', '"q"', '', 'a,b']);

    expect(stored).toBe('["a,b","\\"q\\""]');
    expect(readConditionValueList(stored)).toEqual(['a,b', '"q"']);
    expect(writeConditionValueList([])).toBe('[]');
  });

  it.each([
    [undefined, []],
    ['  ', []],
    ['[]', []],
    ['plain', ['plain']],
    ['3', ['3']],
    ['["a",1,"a"]', ['a']],
  ])('reads %j as %j', (stored, expected) => {
    expect(readConditionValueList(stored)).toEqual(expected);
  });

  it('is finished only with at least one value', () => {
    const condition = {
      conditionFieldKey: 'tags',
      conditionOperator: 'CONTAINS_ANY',
    } as const;

    expect(
      hasCompleteEdgeCondition({ ...condition, conditionValue: '["a"]' }),
    ).toBe(true);
    expect(
      hasCompleteEdgeCondition({ ...condition, conditionValue: '[]' }),
    ).toBe(false);
  });
});
