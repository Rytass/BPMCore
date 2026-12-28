import { HttpException } from '@nestjs/common';
import {
  isAsyncNotifyServiceTask,
  isOrgManagerChainStartedFromInitiator,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared';

import { readApproverFilledDeferral } from './approver-filled-table-columns';

/**
 * - `RESOLVED`: these people would get the stage's task today;
 * - `DECIDED_LATER`: it depends on who signs an earlier stage or on what an
 *   approver fills in, so nobody can say yet;
 * - `UNRESOLVED`: the stage finds nobody to ask as things stand.
 */
export type SubmissionApproverStageStatus =
  'DECIDED_LATER' | 'RESOLVED' | 'UNRESOLVED';

export interface SubmissionApproverStage {
  readonly decisionPolicyType: string;
  readonly label: string;
  /** Whether an earlier signature may still take somebody off this stage. */
  readonly mayChange: boolean;
  readonly memberIds: readonly string[];
  readonly nodeId: string;
  /** From 1. Stages with the same number run side by side. */
  readonly order: number;
  readonly status: SubmissionApproverStageStatus;
}

export interface SubmissionApproverPreview {
  /** `false` when a branch could not be followed to its end. */
  readonly complete: boolean;
  readonly stages: readonly SubmissionApproverStage[];
}

/** The engine's own routing and approver lookup, as the walk needs them. */
export interface SubmissionApproverPreviewEngine {
  readonly isEntryConditionMet: (node: WorkflowNode) => boolean;
  readonly readOutgoingEdges: (
    node: WorkflowNode,
  ) => Promise<readonly WorkflowEdge[]>;
  /** The members a stage would be given, or `null` when it is skipped. */
  readonly resolveMemberIds: (
    node: UserTaskNode,
  ) => Promise<readonly string[] | null>;
}

type StageOutcome = Pick<SubmissionApproverStage, 'memberIds' | 'status'>;

const DECIDED_LATER: StageOutcome = { memberIds: [], status: 'DECIDED_LATER' };

/**
 * Who would sign a case if it were submitted now, for the applicant to read
 * before submitting. It walks the definition with the engine's own lookups and
 * writes nothing.
 *
 * It says who and in what order, never why: no condition, expression, skipped
 * stage or refusal reason leaves this function, since those are the template
 * designer's and may name amounts or people the applicant should not learn of.
 */
export async function previewSubmissionApprovers(
  definition: WorkflowDefinition,
  engine: SubmissionApproverPreviewEngine,
): Promise<SubmissionApproverPreview> {
  const dependsOnLater = createLaterFactTest(definition);
  const nodesById = new Map(definition.nodes.map((node) => [node.id, node]));
  // Mutable on purpose: one breadth-first walk that visits each node once, so
  // the work is bounded by the size of the definition.
  const outcomes = new Map<string, StageOutcome>();
  const takenEdges: WorkflowEdge[] = [];
  const visited = new Set<string>();
  const queue = definition.nodes
    .filter((node) => node.type === 'startEvent')
    .map((node) => node.id);
  let complete = true;

  for (
    let nodeId = queue.shift();
    nodeId !== undefined;
    nodeId = queue.shift()
  ) {
    const node = nodesById.get(nodeId);

    if (!node || visited.has(nodeId)) {
      continue;
    }

    visited.add(nodeId);

    if (node.type === 'userTask') {
      const outcome = await readStageOutcome(node, engine, dependsOnLater);

      if (outcome) {
        outcomes.set(node.id, outcome);
      }
    }

    // An end event stops here, and so does an asynchronous notice: at run time
    // it consumes its token and never advances.
    if (node.type === 'endEvent' || isAsyncNotifyServiceTask(node)) {
      continue;
    }

    const edges = await readKnownEdges(
      definition,
      node,
      engine,
      dependsOnLater,
    );

    if (!edges) {
      complete = false;
      continue;
    }

    takenEdges.push(...edges);
    queue.push(...edges.map((edge) => edge.target));
  }

  const readDepth = createStageDepthReader(takenEdges, outcomes);
  const stages = [...outcomes].flatMap(([nodeId, outcome]) => {
    const node = nodesById.get(nodeId);

    return node?.type === 'userTask'
      ? [
          {
            ...outcome,
            decisionPolicyType: node.data.decisionPolicy.type,
            label: node.data.label,
            mayChange:
              outcome.status === 'RESOLVED' &&
              Boolean(node.data.excludeNodeActors),
            nodeId,
            order: readDepth(nodeId) + 1,
          },
        ]
      : [];
  });

  return {
    complete,
    stages: [...stages].sort((left, right) => left.order - right.order),
  };
}

/** `null` for a stage the case would skip. */
async function readStageOutcome(
  node: UserTaskNode,
  engine: SubmissionApproverPreviewEngine,
  dependsOnLater: (config: unknown) => boolean,
): Promise<StageOutcome | null> {
  if (
    dependsOnLater(node.data.entryCondition) ||
    dependsOnLater(node.data.approverResolver) ||
    dependsOnLater(node.data.excludeFormMembers) ||
    readsEarlierSigner(node)
  ) {
    return DECIDED_LATER;
  }

  return orOnRefusal<StageOutcome | null>(
    async () => {
      if (!engine.isEntryConditionMet(node)) {
        return null;
      }

      const memberIds = await engine.resolveMemberIds(node);

      return memberIds && { memberIds, status: 'RESOLVED' };
    },
    { memberIds: [], status: 'UNRESOLVED' },
  );
}

/** The edges the case would take, or `null` when that is not known yet. */
async function readKnownEdges(
  definition: WorkflowDefinition,
  node: WorkflowNode,
  engine: SubmissionApproverPreviewEngine,
  dependsOnLater: (config: unknown) => boolean,
): Promise<readonly WorkflowEdge[] | null> {
  const undecided = definition.edges.some(
    (edge) => edge.source === node.id && dependsOnLater(edge.data),
  );

  return undecided
    ? null
    : orOnRefusal(() => engine.readOutgoingEdges(node), null);
}

/**
 * Whether the stage's approvers come from who signed before it. A chain that
 * starts at a form member or the initiator does not.
 */
function readsEarlierSigner(node: UserTaskNode): boolean {
  const resolver = node.data.approverResolver;

  return (
    resolver.type === 'NODE_ACTOR' ||
    resolver.type === 'NODE_ACTOR_MANAGER' ||
    (resolver.type === 'ORG_MANAGER_CHAIN' &&
      !isOrgManagerChainStartedFromInitiator(resolver) &&
      resolver.startFrom?.type !== 'FORM_MEMBER')
  );
}

/**
 * Tests whether a piece of node or edge configuration reads something that
 * only exists once the case is running: a field an approver or a service task
 * fills, or the last decision. By name, anywhere in the configuration, so it
 * may say "later" once too often but never shows a guess as an answer.
 */
function createLaterFactTest(
  definition: WorkflowDefinition,
): (config: unknown) => boolean {
  const deferral = readApproverFilledDeferral(definition);
  const names = new Set([
    'lastDecision',
    ...deferral.wholeKeys,
    ...deferral.openColumnsByTable.keys(),
    ...definition.nodes.flatMap((node): readonly string[] =>
      node.type === 'serviceTask' && node.data.action.type === 'SET_FORM_FIELD'
        ? [node.data.action.fieldPath.split('.')[0]]
        : [],
    ),
  ]);

  return (config) =>
    config !== undefined &&
    config !== null &&
    (JSON.stringify(config).match(/[\p{L}\p{N}_$-]+/gu) ?? []).some((word) =>
      names.has(word),
    );
}

/**
 * How many stages the case passes before a node, along its longest path. A
 * loop in the definition counts once.
 */
function createStageDepthReader(
  edges: readonly WorkflowEdge[],
  outcomes: ReadonlyMap<string, StageOutcome>,
): (nodeId: string) => number {
  const depths = new Map<string, number>();
  const readDepth = (nodeId: string): number => {
    const known = depths.get(nodeId);

    if (known !== undefined) {
      return known;
    }

    depths.set(nodeId, 0);

    const depth = edges
      .filter((edge) => edge.target === nodeId)
      .reduce(
        (deepest, edge) =>
          Math.max(
            deepest,
            readDepth(edge.source) + (outcomes.has(edge.source) ? 1 : 0),
          ),
        0,
      );

    depths.set(nodeId, depth);

    return depth;
  };

  return readDepth;
}

/**
 * The engine refuses a stage or a route by throwing an HTTP error with the
 * reason in it; the preview answers `refused` instead and drops the reason.
 * Anything else (a database error, a bug) is thrown on.
 */
async function orOnRefusal<TResult>(
  read: () => Promise<TResult>,
  refused: TResult,
): Promise<TResult> {
  try {
    return await read();
  } catch (error: unknown) {
    if (error instanceof HttpException && error.getStatus() < 500) {
      return refused;
    }

    throw error;
  }
}
