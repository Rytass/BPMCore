import { BadRequestException } from '@nestjs/common';
import { Args, ID, Mutation, Resolver } from '@nestjs/graphql';
import {
  INITIATOR_RECALL_ERROR_CODES,
  SIGNER_RECALL_ERROR_CODES,
  SIGNER_RECALL_REFUSED_BY_HOST,
} from '@rytass/bpm-core-shared/status';
import {
  BPMAdminOnly,
  BPMAuthContext,
  BPMAuthenticated,
  BPMCurrentAuthContext,
  BPMCurrentMemberId,
} from '../bpm-auth';
import { AdhocDirectiveEntity } from './adhoc-directive.entity';
import {
  AdhocDirectiveTypeEnum,
  AdhocPreApprovalRejectBehaviorEnum,
} from './adhoc.enums';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import { AdhocNotificationInput } from './dto/adhoc-notification.input';
import { AdhocTargetInput } from './dto/adhoc-target.input';
import { AdminCancelApprovalInstanceInput } from './dto/admin-cancel-approval-instance.input';
import { CancelApprovalInstanceInput } from './dto/cancel-approval-instance.input';
import { DecideTaskInput } from './dto/decide-task.input';
import { DryRunApprovalWorkflowInput } from './dto/dry-run-approval-workflow.input';
import { ReassignMemberTasksInput } from './dto/reassign-member-tasks.input';
import { ReassignTaskInput } from './dto/reassign-task.input';
import { RecallApprovalInstanceInput } from './dto/recall-approval-instance.input';
import { RecallTaskApprovalInput } from './dto/recall-task-approval.input';
import { ResubmitApprovalInstanceInput } from './dto/resubmit-approval-instance.input';
import { SubmitApprovalInstanceInput } from './dto/submit-approval-instance.input';
import { TaskDecisionEntity } from './task-decision.entity';
import { TaskEntity } from './task.entity';
import { TaskReassignmentResultObject } from './task-reassignment.object';
import { WorkflowDryRunResultObject } from './workflow-dry-run.object';
import { WorkflowEngineService } from './workflow-engine.service';

@Resolver()
@BPMAuthenticated()
export class WorkflowEngineMutations {
  constructor(private readonly workflowEngineService: WorkflowEngineService) {}

  @Mutation(() => ApprovalInstanceEntity)
  async submitApprovalInstance(
    @Args('input') input: SubmitApprovalInstanceInput,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.submitApprovalInstance(
      {
        ...input,
        // A business key is the host's to set; an end user never claims one.
        businessKey: null,
        // Set after the spread so a client cannot switch it off: it makes the
        // service keep approver-filled fields out of the submission.
        endUserSubmission: true,
        initiatorMemberId: currentMemberId,
        initiatorCustomFields: null,
        initiatorMetadataSnapshotJson: null,
        // Never read from the input: the person pressing submit is whoever is
        // signed in, so a client cannot claim someone else filed the document.
        submittedByMemberId: currentMemberId,
      },
      authContext,
    );
  }

  @Mutation(() => Boolean)
  @BPMAdminOnly()
  async processApprovalInstance(
    @Args('instanceId', { type: () => String }) instanceId: string,
  ): Promise<boolean> {
    await this.workflowEngineService.processInstance(instanceId);

    return true;
  }

  @Mutation(() => TaskDecisionEntity, {
    description:
      'Decides a task as the signed-in member. A task that is no longer open '
      + 'is refused with 409 `TASK_NOT_PENDING`, and one this member already '
      + 'decided with 409 `TASK_ALREADY_DECIDED_BY_MEMBER` '
      + '(`extensions.originalError.code`); reload the case on either.',
  })
  async decideTask(
    @Args('input') input: DecideTaskInput,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<TaskDecisionEntity> {
    // "Sent" means not null and not undefined, so '{}' counts. A host calling
    // the service may leave the fingerprint out; a screen may not, or it would
    // overwrite whatever changed since it loaded the case.
    if (
      input.formDataJson !== undefined &&
      input.formDataJson !== null &&
      (input.expectedFormDataFingerprint === undefined ||
        input.expectedFormDataFingerprint === null)
    ) {
      throw new BadRequestException(
        'expectedFormDataFingerprint is required when formDataJson is set',
      );
    }

    return this.workflowEngineService.decideTask(
      {
        ...input,
        decidedByMemberId: currentMemberId,
      },
      // The signed-in approver's own context: data-source providers see who
      // is deciding, so an approver-filled option is judged as their pick.
      {
        approverAuthContext: authContext,
        // From the host's auth context, never from the input: a client cannot
        // name someone else as the one who pressed the button.
        impersonatorMemberId: authContext.impersonatorMemberId ?? null,
      },
    );
  }

  @Mutation(() => TaskEntity, {
    description:
      'Takes back the approval the signed-in member gave on a task: the ' +
      "next stage's open task is cancelled and the member gets a new task of " +
      'their own on the stage they approved. Mails and webhooks already sent ' +
      'are not called back. A refusal throws a ConflictException ' +
      '(`extensions.originalError.statusCode` is 409) whose ' +
      '`extensions.originalError.code` is one of: ' +
      `${Object.values(SIGNER_RECALL_ERROR_CODES).join(', ')}. The ` +
      '`message` is English, for logs, except for ' +
      `${SIGNER_RECALL_REFUSED_BY_HOST}, a further code: the host refused, and ` +
      '`extensions.originalError.formDataErrors` carries its own messages.',
  })
  async recallTaskApproval(
    @Args('input') input: RecallTaskApprovalInput,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<TaskEntity> {
    return this.workflowEngineService.recallTaskApproval({
      authContext,
      ...(typeof input.comment === 'string' ? { comment: input.comment } : {}),
      // Never read from the input: whoever is signed in is the one taking
      // their own approval back, so a client cannot recall for someone else.
      recalledByMemberId: currentMemberId,
      taskId: input.taskId,
    });
  }

  @Mutation(() => [TaskReassignmentResultObject], {
    description:
      'Administrator: moves the open tasks the source member holds (all of ' +
      'them, or only taskIds) to the target, one transaction per task, one ' +
      'result per task. Set dryRun to ' +
      'report the outcomes without writing. Set taskIds to move only those ' +
      'tasks (ids the member does not hold return no result row); omit it for ' +
      'every open task, and an empty list is refused.',
  })
  @BPMAdminOnly()
  async reassignMemberTasks(
    @Args('input') input: ReassignMemberTasksInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<readonly TaskReassignmentResultObject[]> {
    return this.workflowEngineService.reassignMemberTasks({
      actorMemberId: currentMemberId,
      dryRun: input.dryRun,
      fromMemberId: input.fromMemberId,
      reason: input.reason,
      taskIds: input.taskIds,
      toMemberId: input.toMemberId,
    });
  }

  @Mutation(() => TaskReassignmentResultObject, {
    description:
      'Administrator: moves one open seat of a task from the source member to ' +
      'the target in place (the task id does not change). Not a decision: no ' +
      'signature is written. A refusal throws a ConflictException carrying the ' +
      'error code, unless dryRun is set.',
  })
  @BPMAdminOnly()
  async reassignTask(
    @Args('input') input: ReassignTaskInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<TaskReassignmentResultObject> {
    return this.workflowEngineService.reassignTask(input.taskId, {
      actorMemberId: currentMemberId,
      dryRun: input.dryRun,
      fromMemberId: input.fromMemberId,
      reason: input.reason,
      toMemberId: input.toMemberId,
    });
  }

  @Mutation(() => ApprovalInstanceEntity, {
    description:
      'The signed-in initiator takes a running case back while nobody has ' +
      'acted on it since it was last submitted or resubmitted: its open ' +
      'tasks are cancelled and it becomes RETURNED, to be changed and ' +
      'resubmitted. Allowed only when the host turned initiatorRecallEnabled ' +
      'on and the case snapshot sets allowInitiatorRecall, and refused on a ' +
      'HOST_ONLY version, whose resubmission an end user may not make. A refusal throws a ConflictException ' +
      '(`extensions.originalError.statusCode` is 409) whose ' +
      '`extensions.originalError.code` is one of: ' +
      `${Object.values(INITIATOR_RECALL_ERROR_CODES).join(', ')}. The ` +
      '`message` is English, for logs.',
  })
  async recallApprovalInstance(
    @Args('input') input: RecallApprovalInstanceInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.recallApprovalInstance({
      ...(typeof input.comment === 'string' ? { comment: input.comment } : {}),
      instanceId: input.instanceId,
      // Never read from the input: only the signed-in member's own case.
      initiatorMemberId: currentMemberId,
      // An end user's recall: refused where their resubmission would be.
      endUserSubmission: true,
    });
  }

  @Mutation(() => ApprovalInstanceEntity)
  async cancelApprovalInstance(
    @Args('input') input: CancelApprovalInstanceInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.cancelApprovalInstance({
      ...input,
      cancelledByMemberId: currentMemberId,
    });
  }

  @Mutation(() => ApprovalInstanceEntity, {
    description:
      'Administrator: ends a running or returned instance whoever started ' +
      'it. The reason is required; it is recorded on the instance and sent ' +
      'to the initiator as an in-app notification (not sent when the ' +
      'administrator is the initiator). The cancellation is recorded with ' +
      '`cancelledByAdministrator: true` so a host can tell it from the ' +
      'initiator withdrawing.',
  })
  @BPMAdminOnly()
  async adminCancelApprovalInstance(
    @Args('input') input: AdminCancelApprovalInstanceInput,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.adminCancelApprovalInstance(
      {
        cancelledByMemberId: currentMemberId,
        instanceId: input.instanceId,
        reason: input.reason,
      },
      authContext,
    );
  }

  @Mutation(() => ApprovalInstanceEntity)
  async resubmitApprovalInstance(
    @Args('input') input: ResubmitApprovalInstanceInput,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.resubmitApprovalInstance(
      {
        ...input,
        // After the spread so a client cannot switch it off (see submit).
        endUserSubmission: true,
        initiatorMemberId: currentMemberId,
      },
      authContext,
    );
  }

  @Mutation(() => WorkflowDryRunResultObject)
  async dryRunApprovalWorkflow(
    @Args('input') input: DryRunApprovalWorkflowInput,
  ): Promise<WorkflowDryRunResultObject> {
    return Promise.resolve(
      this.workflowEngineService.dryRunApprovalWorkflow(input),
    );
  }

  @Mutation(() => AdhocDirectiveEntity, {
    description:
      'Ad-hoc countersign: the target joins the NEXT stage as a parallel '
      + 'task; the flow only advances once every task on that stage is '
      + 'approved. Requires allowAddSigner on the node. Instance-scoped — '
      + 'never alters the template.',
  })
  async requestAdhocCountersign(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('target') target: AdhocTargetInput,
    @Args('comment', { nullable: true, type: () => String })
    comment: string | null,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AdhocDirectiveEntity> {
    return this.workflowEngineService.requestAdhocCountersign({
      comment,
      requestedByMemberId: currentMemberId,
      target,
      taskId,
    });
  }

  @Mutation(() => TaskEntity, {
    description:
      'Ad-hoc pre-approval: spawns a blocking task for the target on the '
      + 'CURRENT stage; the flow stays until the pre-approver approves. '
      + 'onReject chooses REJECT_INSTANCE or RETURN_TO_ORIGIN. With '
      + 'holdRequester the caller cannot act on the stage until the '
      + 'pre-approval ends, and is assigned it again then. Requires '
      + 'allowAddSigner on the node. Instance-scoped.',
  })
  async requestAdhocPreApproval(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('target') target: AdhocTargetInput,
    @Args('onReject', { type: () => AdhocPreApprovalRejectBehaviorEnum })
    onReject: AdhocPreApprovalRejectBehaviorEnum,
    @Args('comment', { nullable: true, type: () => String })
    comment: string | null,
    @Args('holdRequester', { nullable: true, type: () => Boolean })
    holdRequester: boolean | null,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<TaskEntity> {
    return this.workflowEngineService.requestAdhocPreApproval({
      comment,
      holdRequester: holdRequester ?? false,
      onReject,
      requestedByMemberId: currentMemberId,
      target,
      taskId,
    });
  }

  @Mutation(() => AdhocDirectiveEntity, {
    description:
      'Notify the target once the CURRENT stage ends, regardless of '
      + 'outcome (approved / rejected / returned). Instance-scoped.',
  })
  async configureAdhocStageNotification(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('input') input: AdhocNotificationInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AdhocDirectiveEntity> {
    return this.workflowEngineService.configureAdhocNotification({
      channels: input.channels,
      requestedByMemberId: currentMemberId,
      target: input.target,
      taskId,
      type: AdhocDirectiveTypeEnum.STAGE_NOTIFY,
    });
  }

  @Mutation(() => AdhocDirectiveEntity, {
    description:
      'Notify the target once the instance reaches a terminal state '
      + '(APPROVED / REJECTED / CANCELLED). Instance-scoped.',
  })
  async configureAdhocCompletionNotification(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('input') input: AdhocNotificationInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AdhocDirectiveEntity> {
    return this.workflowEngineService.configureAdhocNotification({
      channels: input.channels,
      requestedByMemberId: currentMemberId,
      target: input.target,
      taskId,
      type: AdhocDirectiveTypeEnum.COMPLETION_NOTIFY,
    });
  }

  @Mutation(() => AdhocDirectiveEntity, {
    description:
      'Withdraw a still-pending ad-hoc directive. Only the creator may '
      + 'withdraw it. A pre-approval requested with holdRequester can also '
      + 'be withdrawn while its signers have not finished, by the member it '
      + 'holds; the stage is theirs to sign again at once.',
  })
  async cancelAdhocDirective(
    @Args('directiveId', { type: () => ID }) directiveId: string,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AdhocDirectiveEntity> {
    return this.workflowEngineService.cancelAdhocDirective({
      cancelledByMemberId: currentMemberId,
      directiveId,
    });
  }
}
