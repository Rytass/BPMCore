import { ConflictException } from '@nestjs/common';
import {
  STAGE_MOVE_ERROR_CODES,
  StageMoveErrorCode,
  UserTaskNode,
  WorkflowDefinition,
  readReachableWorkflowNodeIds,
} from '@rytass/bpm-core-shared';
import { ActivityLogEntity } from './activity-log.entity';
import { ActivityLogEventTypeEnum } from './workflow-engine.enums';

/** Input of `WorkflowEngineService.moveTaskToStage`. */
export interface MoveTaskToStageCommand {
  /**
   * Refuses the move (409) when the case's form data no longer has this
   * fingerprint, for a host that worked `formData` out from what it read.
   */
  readonly expectedFormDataFingerprint?: string | null;
  /**
   * A value for every field the stage lists in `stageMove.formFieldKeys`, and
   * no other. Saved in the same transaction, before the target opens, so the
   * gateways after it route on the new values.
   */
  readonly formData?: Readonly<Record<string, unknown>>;
  /** As in `DecideTaskOptions`: who really pressed the button, if not the mover. */
  readonly impersonatorMemberId?: string | null;
  /** The member moving it; must hold a turn on the task. */
  readonly movedByMemberId: string;
  /** Why; required, kept on the record. */
  readonly reason: string;
  readonly targetNodeId: string;
  readonly taskId: string;
}

/** One entry of `WorkflowEngineService.listStageMoveTargets`. */
export interface StageMoveTarget {
  /** The fields a move from this stage must bring values for. */
  readonly formFieldKeys: readonly string[];
  readonly nodeId: string;
  readonly nodeLabel: string;
}

const STAGE_MOVE_MESSAGES: Readonly<Record<StageMoveErrorCode, string>> = {
  [STAGE_MOVE_ERROR_CODES.NOT_ALLOWED]:
    'This stage may not be moved to that stage',
  [STAGE_MOVE_ERROR_CODES.INSTANCE_NOT_RUNNING]: 'The case is not running',
  [STAGE_MOVE_ERROR_CODES.PARTLY_SIGNED]:
    'Someone has already decided on this stage',
  [STAGE_MOVE_ERROR_CODES.ADHOC_OPEN]:
    'An added signer or a requested countersign has not finished',
  [STAGE_MOVE_ERROR_CODES.TARGET_BUSY]:
    'Another branch of the case is on the target stage or can still reach it',
  [STAGE_MOVE_ERROR_CODES.TARGET_SKIPPED]:
    'The target stage would be skipped, so nobody would sign it',
};

/** The body every other coded refusal of the engine has. */
export function createStageMoveRefusal(
  code: StageMoveErrorCode,
): ConflictException {
  return new ConflictException({
    code,
    error: 'Conflict',
    message: STAGE_MOVE_MESSAGES[code],
    statusCode: 409,
  });
}

export function readStageMoveTargetNodeIds(
  node: UserTaskNode,
): readonly string[] {
  return node.data.stageMove?.targetNodeIds ?? [];
}

/** Whether any stage of the case may be moved at all. */
export function hasStageMoves(workflow: WorkflowDefinition): boolean {
  return workflow.nodes.some(
    (node) =>
      node.type === 'userTask' && readStageMoveTargetNodeIds(node).length > 0,
  );
}

/**
 * The stages before `toNodeId` that a case moved there from `fromNodeId` may
 * have missed: some route to `fromNodeId` does not pass them.
 */
function readMissedStageIds(
  workflow: WorkflowDefinition,
  fromNodeId: string,
  toNodeId: string,
): readonly string[] {
  const startNodeIds = workflow.nodes
    .filter(({ type }) => type === 'startEvent')
    .map(({ id }) => id);

  return workflow.nodes
    .filter(
      ({ id, type }) =>
        type === 'userTask' &&
        id !== toNodeId &&
        readReachableWorkflowNodeIds(workflow.edges, [id]).has(toNodeId) &&
        readReachableWorkflowNodeIds(
          workflow.edges,
          startNodeIds,
          new Set([id]),
        ).has(fromNodeId),
    )
    .map(({ id }) => id);
}

/** The stages before `nodeId` that are not before `otherNodeId` as well. */
function readOwnEarlierStageIds(
  workflow: WorkflowDefinition,
  nodeId: string,
  otherNodeId: string,
): readonly string[] {
  return workflow.nodes
    .filter(({ id, type }) => {
      const reached = readReachableWorkflowNodeIds(workflow.edges, [id]);

      return (
        type === 'userTask' &&
        id !== nodeId &&
        reached.has(nodeId) &&
        !reached.has(otherNodeId)
      );
    })
    .map(({ id }) => id);
}

/**
 * The stages whose signers `node` keeps out, given the moves the case made on
 * its way there: `node`'s own list, plus
 *
 * - the list of the stage it was moved from, when `node` took its place;
 * - for a listed stage a move may have made the case miss, the stages it signed instead,
 *   that is the ones before the stage it was moved from and not before the one
 *   it was moved to. Otherwise the person who signed the first stage of one
 *   area could sign a later stage of the other.
 *
 * `logs` are the case's `TASK_STAGE_MOVED` and `INSTANCE_RESUBMITTED` rows,
 * oldest first; moves before the case last started over do not count.
 */
export function readMovedExcludedNodeIds(
  workflow: WorkflowDefinition,
  logs: readonly Pick<ActivityLogEntity, 'eventType' | 'nodeId' | 'payload'>[],
  node: UserTaskNode,
): readonly string[] {
  const restartIndex = logs.reduce(
    (latest, { eventType, payload }, index) =>
      eventType === ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED &&
      payload['resubmitStrategy'] !== 'FROM_RETURN_POINT'
        ? index
        : latest,
    -1,
  );
  const readList = (nodeId: string): readonly string[] => {
    const stage = workflow.nodes.find(({ id }) => id === nodeId);

    return stage?.type === 'userTask'
      ? (stage.data.excludeNodeActors?.nodeIds ?? [])
      : [];
  };

  return logs.slice(restartIndex + 1).reduceRight<{
    readonly excluded: readonly string[];
    /** Where the case was, walking back from `node`. */
    readonly places: readonly string[];
    /** The ones among them `node` stands in for. */
    readonly replaced: readonly string[];
  }>(
    (state, { eventType, nodeId: fromNodeId, payload }) => {
      const toNodeId = String(payload['toNodeId']);
      const replaces = state.replaced.includes(toNodeId);
      const reached = readReachableWorkflowNodeIds(workflow.edges, [toNodeId]);

      if (
        eventType !== ActivityLogEventTypeEnum.TASK_STAGE_MOVED ||
        fromNodeId === null ||
        !state.places.some((place) => reached.has(place))
      ) {
        return state;
      }

      const missed = readMissedStageIds(workflow, fromNodeId, toNodeId);

      return {
        excluded: [
          ...new Set([
            ...state.excluded,
            ...(replaces ? readList(fromNodeId) : []),
            ...(state.excluded.some((id) => missed.includes(id))
              ? readOwnEarlierStageIds(workflow, fromNodeId, toNodeId)
              : []),
          ]),
        ],
        places: [...state.places, fromNodeId],
        replaced: replaces ? [...state.replaced, fromNodeId] : state.replaced,
      };
    },
    {
      excluded: readList(node.id),
      places: [node.id],
      replaced: [node.id],
    },
  ).excluded;
}
