import { registerEnumType } from '@nestjs/graphql';

export enum ApprovalInstanceStateEnum {
  APPROVED = 'APPROVED',
  CANCELLED = 'CANCELLED',
  DRAFT = 'DRAFT',
  EXPIRED = 'EXPIRED',
  REJECTED = 'REJECTED',
  RETURNED = 'RETURNED',
  RUNNING = 'RUNNING',
}

export enum ApprovalInstanceListViewEnum {
  ALL = 'ALL',
  CC = 'CC',
  SENT = 'SENT',
}

/** Operators of a field filter on the approval-instance list (ADR 25 §7.2). */
export enum ApprovalInstanceFieldFilterOperatorEnum {
  CONTAINS = 'CONTAINS',
  EQUALS = 'EQUALS',
  IN = 'IN',
  NOT_EQUALS = 'NOT_EQUALS',
  RANGE = 'RANGE',
}

export enum ApprovalInstanceSortDirectionEnum {
  ASC = 'ASC',
  DESC = 'DESC',
}

export enum WorkflowTokenStatusEnum {
  ACTIVE = 'ACTIVE',
  CONSUMED = 'CONSUMED',
  WAITING = 'WAITING',
}

export enum TaskStatusEnum {
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  IN_PROGRESS = 'IN_PROGRESS',
  /**
   * Nobody can act on the task until a pre-approval requested with
   * `holdRequester` ends: every seat that is still to decide is on hold.
   */
  ON_HOLD = 'ON_HOLD',
  PENDING = 'PENDING',
  TRANSFERRED = 'TRANSFERRED',
}

export enum TaskAssignmentTypeEnum {
  CANDIDATE_GROUP = 'CANDIDATE_GROUP',
  DIRECT_MEMBER = 'DIRECT_MEMBER',
}

export enum TaskCandidateStatusEnum {
  CANCELLED = 'CANCELLED',
  CLAIMED = 'CLAIMED',
  COMPLETED = 'COMPLETED',
  /** Asked someone to sign first; this member's turn comes back afterwards. */
  ON_HOLD = 'ON_HOLD',
  PENDING = 'PENDING',
  SUPERSEDED = 'SUPERSEDED',
  TRANSFERRED = 'TRANSFERRED',
  /** SEQUENTIAL task, not this candidate's turn yet. */
  WAITING = 'WAITING',
}

/** Whose seat an open task gives a member: the assignee field, or a candidate row. */
export enum MemberTaskRoleEnum {
  ASSIGNEE = 'ASSIGNEE',
  CANDIDATE = 'CANDIDATE',
}

/** What stopped a stuck instance: a decision on a task, or a resubmission after a return. */
export enum StuckApprovalInstanceKindEnum {
  DECISION = 'DECISION',
  RESUBMIT = 'RESUBMIT',
}

export enum TaskReassignmentOutcomeEnum {
  REASSIGNED = 'REASSIGNED',
  REJECTED = 'REJECTED',
  WOULD_REASSIGN = 'WOULD_REASSIGN',
}

/** Why an administrator reassignment was refused. Every refusal is explicit, never skipped silently. */
export enum TaskReassignmentErrorCodeEnum {
  INSTANCE_NOT_RUNNING = 'INSTANCE_NOT_RUNNING',
  REASON_REQUIRED = 'REASON_REQUIRED',
  SOURCE_NOT_ON_TASK = 'SOURCE_NOT_ON_TASK',
  TARGET_ALREADY_DECIDED = 'TARGET_ALREADY_DECIDED',
  TARGET_ALREADY_ON_TASK = 'TARGET_ALREADY_ON_TASK',
  TARGET_GRADE_TOO_LOW = 'TARGET_GRADE_TOO_LOW',
  TARGET_IS_EXCLUDED_NODE_ACTOR = 'TARGET_IS_EXCLUDED_NODE_ACTOR',
  TARGET_IS_EXCLUDED_FORM_MEMBER = 'TARGET_IS_EXCLUDED_FORM_MEMBER',
  TARGET_IS_INITIATOR = 'TARGET_IS_INITIATOR',
  TARGET_IS_SUBMITTER = 'TARGET_IS_SUBMITTER',
  TARGET_SAME_AS_SOURCE = 'TARGET_SAME_AS_SOURCE',
  TASK_NOT_OPEN = 'TASK_NOT_OPEN',
  /** A database or engine failure while reassigning one task; that task alone is reported. */
  UNEXPECTED_ERROR = 'UNEXPECTED_ERROR',
}

export enum TaskDecisionActionEnum {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  RETURNED = 'RETURNED',
  TRANSFERRED = 'TRANSFERRED',
}

export enum ActivityLogEventTypeEnum {
  ADHOC_DIRECTIVE_CANCELLED = 'ADHOC_DIRECTIVE_CANCELLED',
  ADHOC_DIRECTIVE_CREATED = 'ADHOC_DIRECTIVE_CREATED',
  ADHOC_PRE_APPROVAL_RETURNED = 'ADHOC_PRE_APPROVAL_RETURNED',
  /**
   * A decision or a resubmission could not move the instance on (the next stage
   * had no resolvable approver, say). The transaction rolled back, so the task
   * is still open or the instance is still returned; this row is the only trace.
   */
  ADVANCE_FAILED = 'ADVANCE_FAILED',
  ENGINE_PROCESS_REQUESTED = 'ENGINE_PROCESS_REQUESTED',
  INSTANCE_CANCELLED = 'INSTANCE_CANCELLED',
  /** SLA `TERMINATE_INSTANCE` ended the instance; it has no actor. */
  INSTANCE_EXPIRED = 'INSTANCE_EXPIRED',
  /**
   * The initiator took the case back before anyone acted on it: its open tasks
   * were cancelled and it became RETURNED, ready to be changed and resubmitted.
   */
  INSTANCE_RECALLED = 'INSTANCE_RECALLED',
  INSTANCE_RESUBMITTED = 'INSTANCE_RESUBMITTED',
  INSTANCE_STARTED = 'INSTANCE_STARTED',
  INSTANCE_RETURNED = 'INSTANCE_RETURNED',
  SERVICE_TASK_EXECUTED = 'SERVICE_TASK_EXECUTED',
  SERVICE_TASK_FAILED = 'SERVICE_TASK_FAILED',
  SLA_TRIGGERED = 'SLA_TRIGGERED',
  /** A SEQUENTIAL task passed to its next candidate. */
  TASK_CANDIDATE_ACTIVATED = 'TASK_CANDIDATE_ACTIVATED',
  TASK_CREATED = 'TASK_CREATED',
  TASK_DECIDED = 'TASK_DECIDED',
  /** A pre-approval that held its requester ended; the stage is theirs to sign again. */
  TASK_HOLD_RELEASED = 'TASK_HOLD_RELEASED',
  /** An administrator moved an open task's seat to another member in place (task id unchanged). */
  TASK_REASSIGNED = 'TASK_REASSIGNED',
  /** A signer took back their own approval; the next stage's open task was cancelled. */
  TASK_RECALLED = 'TASK_RECALLED',
  /** A signer handed the whole stage to a peer stage; the task was cancelled and the target got its own. */
  TASK_STAGE_MOVED = 'TASK_STAGE_MOVED',
  TOKEN_ADVANCED = 'TOKEN_ADVANCED',
  TOKEN_CREATED = 'TOKEN_CREATED',
  /** An administrator re-queued a FAILED NOTIFY webhook delivery (ADR 18 §3.10). */
  WEBHOOK_DELIVERY_RETRIED = 'WEBHOOK_DELIVERY_RETRIED',
}

registerEnumType(ApprovalInstanceStateEnum, {
  name: 'ApprovalInstanceState',
});

registerEnumType(ApprovalInstanceListViewEnum, {
  name: 'ApprovalInstanceListView',
});

registerEnumType(ApprovalInstanceFieldFilterOperatorEnum, {
  name: 'ApprovalInstanceFieldFilterOperator',
});

registerEnumType(ApprovalInstanceSortDirectionEnum, {
  name: 'ApprovalInstanceSortDirection',
});

registerEnumType(WorkflowTokenStatusEnum, {
  name: 'WorkflowTokenStatus',
});

registerEnumType(TaskStatusEnum, {
  name: 'TaskStatus',
});

registerEnumType(TaskAssignmentTypeEnum, {
  name: 'TaskAssignmentType',
});

registerEnumType(TaskCandidateStatusEnum, {
  name: 'TaskCandidateStatus',
});

registerEnumType(TaskDecisionActionEnum, {
  name: 'TaskDecisionAction',
});

registerEnumType(ActivityLogEventTypeEnum, {
  name: 'ActivityLogEventType',
});

registerEnumType(MemberTaskRoleEnum, {
  name: 'MemberTaskRole',
});

registerEnumType(StuckApprovalInstanceKindEnum, {
  name: 'StuckApprovalInstanceKind',
});

registerEnumType(TaskReassignmentOutcomeEnum, {
  name: 'TaskReassignmentOutcome',
});

registerEnumType(TaskReassignmentErrorCodeEnum, {
  name: 'TaskReassignmentErrorCode',
});
