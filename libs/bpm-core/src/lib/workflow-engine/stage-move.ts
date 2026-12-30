import { ConflictException } from '@nestjs/common';
import {
  STAGE_MOVE_ERROR_CODES,
  StageMoveErrorCode,
  UserTaskNode,
  WorkflowDefinition,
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

/** Whether any stage of the case may be moved to `nodeId` at all. */
export function isStageMoveTarget(
  workflow: WorkflowDefinition,
  nodeId: string,
): boolean {
  return workflow.nodes.some(
    (node) =>
      node.type === 'userTask' &&
      readStageMoveTargetNodeIds(node).includes(nodeId),
  );
}

/**
 * The stages the case was moved from to end up on `nodeId`, directly or
 * through other stages, since it last started from the beginning. `logs` are
 * the case's `TASK_STAGE_MOVED` and `INSTANCE_RESUBMITTED` rows, oldest first.
 */
export function readStageMoveSourceNodeIds(
  logs: readonly Pick<ActivityLogEntity, 'eventType' | 'nodeId' | 'payload'>[],
  nodeId: string,
): readonly string[] {
  const restartIndex = logs.reduce(
    (latest, { eventType, payload }, index) =>
      eventType === ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED &&
      payload['resubmitStrategy'] !== 'FROM_RETURN_POINT'
        ? index
        : latest,
    -1,
  );

  return logs
    .slice(restartIndex + 1)
    .reduceRight<readonly string[]>(
      (reached, log) =>
        log.eventType === ActivityLogEventTypeEnum.TASK_STAGE_MOVED &&
        log.nodeId !== null &&
        !reached.includes(log.nodeId) &&
        reached.includes(String(log.payload['toNodeId']))
          ? [...reached, log.nodeId]
          : reached,
      [nodeId],
    )
    .slice(1);
}
