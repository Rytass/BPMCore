import { HttpException } from '@nestjs/common';
import {
  isAsyncNotifyServiceTask,
  isOrgManagerChainStartedFromInitiator,
  readFormFieldPathTopLevelKey,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared';

import { ExpressionRuntimeError } from '../condition/expression-errors';
import { readApproverFilledDeferral } from './approver-filled-table-columns';

/**
 * - `RESOLVED`: these people would get the stage's task today;
 * - `DECIDED_LATER`: it depends on who signs an earlier stage, or on what an
 *   approver fills in, so nobody can say yet;
 * - `UNRESOLVED`: the stage finds nobody to ask as things stand;
 * - `UNKNOWN`: the expressions ran out of time, so nothing can be said.
 */
export type SubmissionApproverStageStatus =
  'DECIDED_LATER' | 'RESOLVED' | 'UNKNOWN' | 'UNRESOLVED';

export interface SubmissionApproverStage {
  readonly decisionPolicyType: string;
  readonly label: string;
  /**
   * A later stage starts as soon as one of its branches arrives, which cancels
   * this one if it is still open.
   */
  readonly mayBeSkipped: boolean;
  /**
   * People who signed an earlier stage are left out here, so somebody else may
   * sign, or nobody.
   */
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
  /**
   * The engine would refuse a route as things stand (no edge matches, a
   * condition fails), so signing earlier stages would not settle it.
   */
  readonly routeUnresolved: boolean;
  readonly stages: readonly SubmissionApproverStage[];
}

/**
 * Who a stage would be given, and who else stands behind them. The last two
 * only serve the `excludeNodeActors` comparison and are never returned: they
 * name the members who delegated.
 */
export interface SubmissionApproverSigners {
  readonly memberIds: readonly string[];
  /** Any of these being kept out of a stage keeps a signer of this one out. */
  readonly pathMemberIds: readonly string[];
  /** Kept out of later stages along with the signers: who they act for. */
  readonly principalMemberIds: readonly string[];
}

/** The engine's own routing and approver lookup, as the walk needs them. */
export interface SubmissionApproverPreviewEngine {
  readonly isEntryConditionMet: (node: WorkflowNode) => boolean;
  readonly readOutgoingEdges: (
    node: WorkflowNode,
  ) => Promise<readonly WorkflowEdge[]>;
  /** The people a stage would be given, or `null` when it is skipped. */
  readonly resolveSigners: (
    node: UserTaskNode,
  ) => Promise<SubmissionApproverSigners | null>;
}

type StageOutcome = SubmissionApproverSigners &
  Pick<SubmissionApproverStage, 'status'>;

const NOBODY: SubmissionApproverSigners = {
  memberIds: [],
  pathMemberIds: [],
  principalMemberIds: [],
};

const DECIDED_LATER: StageOutcome = { ...NOBODY, status: 'DECIDED_LATER' };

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
  let routeUnresolved = false;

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

    if (typeof edges === 'string') {
      complete = false;
      routeUnresolved ||= edges === 'UNRESOLVED';
      continue;
    }

    takenEdges.push(...edges);
    queue.push(...edges.map((edge) => edge.target));
  }

  const earlyStartIds = readEarlyStartNodeIds(definition, takenEdges);
  const readDepth = createStageDepthReader(takenEdges, outcomes, earlyStartIds);
  const skippableIds = readSkippableNodeIds(takenEdges, visited, earlyStartIds);

  // In signing order, so a stage that turns out to be unknown makes the ones
  // that leave its signers out unknown as well.
  for (const nodeId of [...outcomes.keys()].sort(
    (left, right) => readDepth(left) - readDepth(right),
  )) {
    const node = nodesById.get(nodeId);

    if (
      node?.type === 'userTask' &&
      mayFindSomebodyElse(node, outcomes, complete)
    ) {
      outcomes.set(nodeId, DECIDED_LATER);
    }
  }

  const stages = [...outcomes].flatMap(([nodeId, outcome]) => {
    const node = nodesById.get(nodeId);

    return node?.type === 'userTask'
      ? [
          {
            memberIds: outcome.memberIds,
            status: outcome.status,
            decisionPolicyType: node.data.decisionPolicy.type,
            label: node.data.label,
            mayBeSkipped: skippableIds.has(nodeId),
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
    routeUnresolved,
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

      const signers = await engine.resolveSigners(node);

      return signers && { ...signers, status: 'RESOLVED' };
    },
    { ...NOBODY, status: 'UNRESOLVED' },
    { ...NOBODY, status: 'UNKNOWN' },
  );
}

/**
 * The edges the case would take; `DECIDED_LATER` when they depend on what is
 * not there yet, `UNRESOLVED` when the engine refuses to choose.
 */
async function readKnownEdges(
  definition: WorkflowDefinition,
  node: WorkflowNode,
  engine: SubmissionApproverPreviewEngine,
  dependsOnLater: (config: unknown) => boolean,
): Promise<readonly WorkflowEdge[] | 'DECIDED_LATER' | 'UNRESOLVED'> {
  const undecided = definition.edges.some(
    (edge) => edge.source === node.id && dependsOnLater(edge.data),
  );

  return undecided
    ? 'DECIDED_LATER'
    : orOnRefusal<readonly WorkflowEdge[] | 'UNRESOLVED'>(
        () => engine.readOutgoingEdges(node),
        'UNRESOLVED',
      );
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
 * Whether leaving out the signers of earlier stages (`excludeNodeActors`) may
 * bring in somebody the lookup did not name: a manager chain climbs past them,
 * and `INITIATOR_MANAGER` replaces them once nobody is left. Nobody has signed
 * yet, so the engine cannot tell; it matters only when an earlier stage may be
 * signed by the same people, or by people not known yet.
 */
function mayFindSomebodyElse(
  node: UserTaskNode,
  outcomes: ReadonlyMap<string, StageOutcome>,
  complete: boolean,
): boolean {
  const { approverResolver, excludeNodeActors } = node.data;
  const outcome = outcomes.get(node.id);

  if (
    !excludeNodeActors ||
    outcome?.status !== 'RESOLVED' ||
    (approverResolver.type !== 'ORG_MANAGER_CHAIN' &&
      excludeNodeActors.whenEmpty !== 'INITIATOR_MANAGER')
  ) {
    return false;
  }

  return excludeNodeActors.nodeIds.some((nodeId) => {
    const earlier = outcomes.get(nodeId);

    // A stage the walk skipped has no signer to leave out.
    return earlier
      ? earlier.status !== 'RESOLVED' ||
          [...earlier.memberIds, ...earlier.principalMemberIds].some((id) =>
            outcome.pathMemberIds.includes(id),
          )
      : !complete;
  });
}

/**
 * The nodes that start when the first of several branches arrives
 * (`triggerMode: 'OR'`) and that more than one branch of this case leads to.
 */
function readEarlyStartNodeIds(
  definition: WorkflowDefinition,
  takenEdges: readonly WorkflowEdge[],
): ReadonlySet<string> {
  return new Set(
    definition.nodes
      .filter(
        (node) =>
          node.data.triggerMode === 'OR' &&
          takenEdges.filter((edge) => edge.target === node.id).length > 1,
      )
      .map((node) => node.id),
  );
}

/**
 * The nodes whose open tasks an early start cancels: those that lead to it
 * without being on every way there, and whatever comes only after them.
 */
function readSkippableNodeIds(
  takenEdges: readonly WorkflowEdge[],
  visited: ReadonlySet<string>,
  earlyStartIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const roots = [...visited].filter(
    (nodeId) => !takenEdges.some((edge) => edge.target === nodeId),
  );

  return new Set(
    [...earlyStartIds].flatMap((joinId) => {
      const cancelled = [...visited].filter(
        (nodeId) =>
          nodeId !== joinId &&
          readReachableNodeIds(takenEdges, [nodeId]).has(joinId) &&
          readReachableNodeIds(takenEdges, roots, nodeId).has(joinId),
      );
      const certain = readReachableNodeIds(takenEdges, [joinId]);

      return [...readReachableNodeIds(takenEdges, cancelled)].filter(
        (nodeId) => !certain.has(nodeId),
      );
    }),
  );
}

/** The nodes `from` leads to, themselves included, without going through `without`. */
function readReachableNodeIds(
  edges: readonly WorkflowEdge[],
  from: readonly string[],
  without?: string,
): ReadonlySet<string> {
  const reached = new Set<string>();
  const queue = [...from];

  for (let nodeId = queue.pop(); nodeId !== undefined; nodeId = queue.pop()) {
    if (nodeId === without || reached.has(nodeId)) {
      continue;
    }

    const source = nodeId;

    reached.add(source);
    queue.push(
      ...edges
        .filter((edge) => edge.source === source)
        .map((edge) => edge.target),
    );
  }

  return reached;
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
        ? [readFormFieldPathTopLevelKey(node.data.action.fieldPath)]
        : [],
    ),
  ]);

  return (config) =>
    config !== undefined &&
    config !== null &&
    readTexts(config).some((text) =>
      (text.match(/[\p{L}\p{N}_]+/gu) ?? []).some((word) => names.has(word)),
    );
}

/**
 * Every string value in a piece of configuration, as written. Not its JSON:
 * there a line break is an escape whose letter sticks to the next word. Not
 * its keys: they name settings (no node or edge setting is keyed by field), and
 * a field may well be called `type` or `condition`.
 */
function readTexts(config: unknown): readonly string[] {
  if (typeof config === 'string') {
    return [config];
  }

  return typeof config === 'object' && config !== null
    ? Object.values(config).flatMap(readTexts)
    : [];
}

/**
 * How many stages the case passes before a node, along its longest path. A
 * loop in the definition counts once. A node that starts when its first branch
 * arrives counts the shortest of them.
 */
function createStageDepthReader(
  edges: readonly WorkflowEdge[],
  outcomes: ReadonlyMap<string, StageOutcome>,
  earlyStartIds: ReadonlySet<string>,
): (nodeId: string) => number {
  const depths = new Map<string, number>();
  const readDepth = (nodeId: string): number => {
    const known = depths.get(nodeId);

    if (known !== undefined) {
      return known;
    }

    depths.set(nodeId, 0);

    const arrivals = edges
      .filter((edge) => edge.target === nodeId)
      .map(
        (edge) => readDepth(edge.source) + (outcomes.has(edge.source) ? 1 : 0),
      );
    const depth =
      arrivals.length === 0
        ? 0
        : earlyStartIds.has(nodeId)
          ? Math.min(...arrivals)
          : Math.max(...arrivals);

    depths.set(nodeId, depth);

    return depth;
  };

  return readDepth;
}

/**
 * The engine refuses a stage or a route by throwing an HTTP error with the
 * reason in it; the preview answers `refused` instead and drops the reason.
 * Anything else (a database error, a bug) is thrown on. Running out of
 * expression time is an HTTP error too but not a refusal: `outOfTime`.
 */
async function orOnRefusal<TResult>(
  read: () => Promise<TResult>,
  refused: TResult,
  outOfTime: TResult = refused,
): Promise<TResult> {
  try {
    return await read();
  } catch (error: unknown) {
    if (error instanceof HttpException && error.getStatus() < 500) {
      return error instanceof ExpressionRuntimeError &&
        error.code === 'EXPRESSION_BUDGET_EXCEEDED'
        ? outOfTime
        : refused;
    }

    throw error;
  }
}
