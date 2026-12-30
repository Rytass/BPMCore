import {
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import {
  INITIATOR_RECALL_ERROR_CODES,
  type InitiatorRecallErrorCode,
} from '@rytass/bpm-core-shared/status';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalTemplateLaunchModeEnum } from '../template/template.enums';
import { ActivityLogEntity } from './activity-log.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import {
  ActivityLogEventTypeEnum,
  ApprovalInstanceStateEnum,
} from './workflow-engine.enums';

/*
 * Decides whether the initiator may still take a case back, and finds the
 * start event the case is returned to. Not exported from the package: it is
 * an internal of the workflow engine, like `signer-recall-planner.ts`.
 *
 * Rules, in the order they are checked (the first one that fails names the
 * refusal):
 *
 *   the member asking is the case's initiator
 *   the host turned `initiatorRecallEnabled` on and the case's snapshot sets
 *   `allowInitiatorRecall`
 *   the case is RUNNING
 *   the case's template is still there and active (a resubmit refuses a
 *   deleted or deactivated one, so a recalled case could only be cancelled)
 *   for an end user (GraphQL), the case's version is not HOST_ONLY (an end
 *   user may not resubmit one; refused as DISABLED, since recall is simply not
 *   theirs to use there)
 *   since the latest INSTANCE_STARTED or INSTANCE_RESUBMITTED, nobody has
 *   decided a task (any action, the engine's own timeout approval included)
 *   and nobody has added an ad-hoc directive
 *
 * The template and HOST_ONLY checks are the refusals of
 * `resubmitApprovalInstance` that do not depend on the resubmitted form, so a
 * recall never leaves a case that could only be cancelled; the form checks
 * and the host's BPM_INSTANCE_GUARD still run on the resubmission itself.
 *
 * Opening a task is not acting on it. A stage with several signers counts as
 * acted on once one of them has decided. Work the engine did without a person
 * (a NOTIFY service task, a webhook) does not stop a recall; what it sent
 * cannot be called back.
 */

/** The log entries that start a round: everything after one is that round. */
const ROUND_START_EVENTS: ReadonlySet<ActivityLogEventTypeEnum> = new Set([
  ActivityLogEventTypeEnum.INSTANCE_STARTED,
  ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED,
]);

/** A person (or the engine on a person's seat) acted on the case. */
const ACTED_EVENTS: ReadonlySet<ActivityLogEventTypeEnum> = new Set([
  ActivityLogEventTypeEnum.TASK_DECIDED,
  ActivityLogEventTypeEnum.TASK_STAGE_MOVED,
  ActivityLogEventTypeEnum.ADHOC_DIRECTIVE_CREATED,
]);

export interface InitiatorRecallPlan {
  readonly instance: ApprovalInstanceEntity;
  /** The case's start event: the new token is put there, as a return to the initiator does. */
  readonly startNodeId: string;
}

export type InitiatorRecallPlanResult =
  | { readonly refusalCode: InitiatorRecallErrorCode }
  | { readonly plan: InitiatorRecallPlan };

/**
 * Whether anything in `logs` (read in `seq` order or not) acted on the case
 * after its latest round started. With no round start at all, every entry
 * counts, so an unexpected log refuses rather than allows.
 */
export function hasActedSinceRoundStart(
  logs: readonly Pick<ActivityLogEntity, 'eventType' | 'seq'>[],
): boolean {
  const ordered = [...logs].sort((left, right): number => {
    const leftSeq = BigInt(left.seq);
    const rightSeq = BigInt(right.seq);

    return leftSeq < rightSeq ? -1 : leftSeq > rightSeq ? 1 : 0;
  });
  const roundStartIndex = ordered.reduce(
    (latest, log, index): number =>
      ROUND_START_EVENTS.has(log.eventType) ? index : latest,
    -1,
  );

  return ordered
    .slice(roundStartIndex + 1)
    .some((log): boolean => ACTED_EVENTS.has(log.eventType));
}

/**
 * Reads the case through `manager` and judges it. The caller holds the
 * case's advisory lock when it goes on to write, so the answer is still true
 * when the writes run. A missing case is a `NotFoundException`, as everywhere
 * else in the engine.
 */
export async function planInitiatorRecall(
  manager: EntityManager,
  input: {
    readonly instanceId: string;
    readonly memberId: string;
    /** Whether the host turned `initiatorRecallEnabled` on. */
    readonly hostEnabled: boolean;
    /** Asked through GraphQL: the resubmission will be an end user's too. */
    readonly endUser: boolean;
  },
): Promise<InitiatorRecallPlanResult> {
  const instance = await manager
    .getRepository(ApprovalInstanceEntity)
    .findOne({ where: { id: input.instanceId } });

  if (!instance) {
    throw new NotFoundException(
      `Approval instance ${input.instanceId} was not found`,
    );
  }

  if (instance.initiatorMemberId !== input.memberId) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.NOT_THE_INITIATOR };
  }

  if (
    !input.hostEnabled ||
    instance.workflowSnapshot.allowInitiatorRecall !== true
  ) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.DISABLED };
  }

  if (instance.state !== ApprovalInstanceStateEnum.RUNNING) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.INSTANCE_NOT_RUNNING };
  }

  const template = await manager.getRepository(ApprovalTemplateEntity).findOne({
    select: { id: true, isActive: true },
    // A soft-deleted template is refused too, as `getTemplateOrThrow` would.
    where: { deletedAt: IsNull(), id: instance.templateId },
  });

  if (!template?.isActive) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.TEMPLATE_DEACTIVATED };
  }

  if (input.endUser && !(await isOpenToEndUsers(manager, instance))) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.DISABLED };
  }

  const startNode = instance.workflowSnapshot.nodes.find(
    (node): boolean => node.type === 'startEvent',
  );

  if (!startNode) {
    // A published definition always has exactly one start event (the
    // validator refuses anything else). A snapshot without one is broken
    // data, not a setting the initiator could act on: fail loudly rather than
    // tell them recall is off.
    throw new InternalServerErrorException(
      `Approval instance ${instance.id} has no start event in its snapshot`,
    );
  }

  const logs = await manager.getRepository(ActivityLogEntity).find({
    select: { eventType: true, seq: true },
    where: { instanceId: instance.id },
  });

  if (hasActedSinceRoundStart(logs)) {
    return { refusalCode: INITIATOR_RECALL_ERROR_CODES.ALREADY_ACTED };
  }

  return { plan: { instance, startNodeId: startNode.id } };
}

/**
 * Whether an end user may resubmit this case: its version is not HOST_ONLY
 * (`assertEndUserMayResubmit`). A version that is gone counts as yes, as it
 * does there, so a recall is never refused for a resubmit that would pass.
 */
async function isOpenToEndUsers(
  manager: EntityManager,
  instance: Pick<ApprovalInstanceEntity, 'templateVersionId'>,
): Promise<boolean> {
  const version = await manager
    .getRepository(ApprovalTemplateVersionEntity)
    .findOne({
      select: { id: true, launchMode: true },
      where: { id: instance.templateVersionId },
    });

  return version?.launchMode !== ApprovalTemplateLaunchModeEnum.HOST_ONLY;
}
