export type VersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export type ApprovalInstanceState =
  | 'DRAFT'
  | 'RUNNING'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'CANCELLED'
  | 'EXPIRED';

export type WorkflowTokenStatus = 'ACTIVE' | 'WAITING' | 'CONSUMED';

export type TaskStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'TRANSFERRED'
  | 'CANCELLED';

export type TaskDecisionAction =
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'TRANSFERRED';

export type DelegationRuleStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export type DelegationScopeType = 'ALL' | 'TEMPLATE_LIST' | 'CONDITION_BASED';

/**
 * Why a signer may not take back an approval they already gave. The server
 * refuses with a `ConflictException` whose whole body is
 * `{ code, error: 'Conflict', message, statusCode: 409 }`: over GraphQL that
 * body is `extensions.originalError`, so `code` is one of these values and
 * `statusCode` is 409. `message` is English, for logs; a client maps each
 * `code` to its own wording. A host's own
 * refusal has a code outside this list, {@link SIGNER_RECALL_REFUSED_BY_HOST}.
 * Defined here so the server and the React package
 * read the same list.
 */
export const SIGNER_RECALL_ERROR_CODES = {
  /** The host has not turned `signerRecallEnabled` on. */
  DISABLED: 'SIGNER_RECALL_DISABLED',
  NOT_THE_SIGNER: 'SIGNER_RECALL_NOT_THE_SIGNER',
  ALREADY_RECALLED: 'SIGNER_RECALL_ALREADY_RECALLED',
  NOT_A_PERSONAL_APPROVAL: 'SIGNER_RECALL_NOT_A_PERSONAL_APPROVAL',
  INSTANCE_NOT_RUNNING: 'SIGNER_RECALL_INSTANCE_NOT_RUNNING',
  STAGE_NOT_SETTLED_BY_THIS_APPROVAL:
    'SIGNER_RECALL_STAGE_NOT_SETTLED_BY_THIS_APPROVAL',
  DELEGATED_SEAT: 'SIGNER_RECALL_DELEGATED_SEAT',
  STAGE_NOTIFY_SENT: 'SIGNER_RECALL_STAGE_NOTIFY_SENT',
  NEXT_STAGE_ACTED: 'SIGNER_RECALL_NEXT_STAGE_ACTED',
  NEXT_STAGE_NOT_SINGLE: 'SIGNER_RECALL_NEXT_STAGE_NOT_SINGLE',
  PASSED_SERVICE_TASK: 'SIGNER_RECALL_PASSED_SERVICE_TASK',
  PASSED_JOIN: 'SIGNER_RECALL_PASSED_JOIN',
} as const;

export type SignerRecallErrorCode =
  (typeof SIGNER_RECALL_ERROR_CODES)[keyof typeof SIGNER_RECALL_ERROR_CODES];

/**
 * The `code` of the 409 when the host's `BPMInstanceGuard.checkSignerRecall`
 * refuses a recall. The body also carries `formDataErrors`, whose `message`s
 * are the host's own words and are meant to be shown.
 *
 * Kept out of `SIGNER_RECALL_ERROR_CODES` on purpose: a consumer that maps
 * every `SignerRecallErrorCode` with a `Record` would stop compiling on
 * upgrade, and only a host that implements the check can ever see this code.
 */
export const SIGNER_RECALL_REFUSED_BY_HOST = 'SIGNER_RECALL_REFUSED_BY_HOST';

/**
 * Why an initiator may not take back a case they submitted. Refused the same
 * way as a signer's recall: a `ConflictException` whose whole body is
 * `{ code, error: 'Conflict', message, statusCode: 409 }`, with `code` one of
 * these values. Defined here so the server and the React package read the
 * same list.
 */
export const INITIATOR_RECALL_ERROR_CODES = {
  /**
   * The host has not turned `initiatorRecallEnabled` on, the case's
   * workflow snapshot does not set `allowInitiatorRecall`, or an end user
   * (GraphQL) asks on a `HOST_ONLY` version, whose resubmission only the host
   * may make.
   */
  DISABLED: 'INITIATOR_RECALL_DISABLED',
  NOT_THE_INITIATOR: 'INITIATOR_RECALL_NOT_THE_INITIATOR',
  INSTANCE_NOT_RUNNING: 'INITIATOR_RECALL_INSTANCE_NOT_RUNNING',
  /**
   * The case's template has been deleted or deactivated: the case could be
   * taken back but never resubmitted, which refuses such a template.
   */
  TEMPLATE_DEACTIVATED: 'INITIATOR_RECALL_TEMPLATE_DEACTIVATED',
  /**
   * Someone has decided a task, or added an ad-hoc directive, since the case
   * was last submitted or resubmitted.
   */
  ALREADY_ACTED: 'INITIATOR_RECALL_ALREADY_ACTED',
} as const;

export type InitiatorRecallErrorCode =
  (typeof INITIATOR_RECALL_ERROR_CODES)[keyof typeof INITIATOR_RECALL_ERROR_CODES];

/**
 * Why a task can no longer be acted on by the request that asked: it is not
 * open any more, or this member already decided it. The server refuses with a
 * `ConflictException` shaped like a refused recall (`{ code, error:
 * 'Conflict', message, statusCode: 409 }`), so over GraphQL `code` is in
 * `extensions.originalError`. A client that reads one of these should reload
 * the case. Defined here so the server and the React package read the same
 * list.
 */
export const TASK_ACTION_ERROR_CODES = {
  NOT_PENDING: 'TASK_NOT_PENDING',
  ALREADY_DECIDED: 'TASK_ALREADY_DECIDED_BY_MEMBER',
} as const;

export type TaskActionErrorCode =
  (typeof TASK_ACTION_ERROR_CODES)[keyof typeof TASK_ACTION_ERROR_CODES];

/**
 * The `code` of the 409 when a member acts on a stage they put on hold: they
 * asked someone to sign first (`requestAdhocPreApproval` with
 * `holdRequester`), and it is not back with them yet. Same body as the
 * {@link TASK_ACTION_ERROR_CODES} refusals; a client should reload the case.
 *
 * Kept out of `TASK_ACTION_ERROR_CODES` on purpose: the task is not over, and
 * a consumer that maps every `TaskActionErrorCode` with a `Record` would stop
 * compiling on upgrade.
 */
export const TASK_ON_HOLD_ERROR_CODE = 'TASK_ON_HOLD';

/**
 * Why an open stage may not be moved to a peer stage
 * (`WorkflowEngineService.moveTaskToStage`). Refused like a recall: a
 * `ConflictException` whose body is `{ code, error: 'Conflict', message,
 * statusCode: 409 }`. A stage that is no longer open, or that the member has
 * already decided, keeps the {@link TASK_ACTION_ERROR_CODES}, and one on hold
 * keeps {@link TASK_ON_HOLD_ERROR_CODE}: the same answers a decision gets.
 */
export const STAGE_MOVE_ERROR_CODES = {
  /** The stage does not list the target in `stageMove`, or is an ad-hoc task. */
  NOT_ALLOWED: 'STAGE_MOVE_NOT_ALLOWED',
  INSTANCE_NOT_RUNNING: 'STAGE_MOVE_INSTANCE_NOT_RUNNING',
  /** Someone has already approved this stage; the approval is not thrown away. */
  PARTLY_SIGNED: 'STAGE_MOVE_PARTLY_SIGNED',
  /** An added signer has not finished, or a countersign is waiting for the next stage. */
  ADHOC_OPEN: 'STAGE_MOVE_ADHOC_OPEN',
  /** Another branch of the case is on the target stage, or can still reach it. */
  TARGET_BUSY: 'STAGE_MOVE_TARGET_BUSY',
  /** The target would be skipped, so the move would go around the approval. */
  TARGET_SKIPPED: 'STAGE_MOVE_TARGET_SKIPPED',
} as const;

export type StageMoveErrorCode =
  (typeof STAGE_MOVE_ERROR_CODES)[keyof typeof STAGE_MOVE_ERROR_CODES];

/** Longest reusable comment a member may keep, in characters (code points). */
export const COMMENT_PHRASE_MAX_LENGTH = 200;

/** How many reusable comments one member may keep. */
export const COMMENT_PHRASE_MAX_COUNT = 30;

/** Longest launch-form draft kept, as the length of its form data JSON. */
export const LAUNCH_FORM_DRAFT_MAX_LENGTH = 65_536;
