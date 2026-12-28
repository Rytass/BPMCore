import {
  FormDefinitionSchema,
  FormDataSourceValueSnapshots,
  FormFieldValue,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  type ApprovalInstanceFieldFilter,
  type ApprovalInstanceSort,
  type ApprovalInstanceSortDirection,
} from '@rytass/bpm-core-shared';
import {
  WorkflowDefinition,
  WorkflowExpressionDialect,
} from '@rytass/bpm-core-shared/workflow';
import {
  readAttachmentUploadBaseUrl,
  readAttachmentUploadMaxBytes,
  readBPMConfiguredHeaders,
  resolveBPMFetch,
} from '../client-config';
import { requestGraphQl } from '../graphql-client';
import { readInChunks } from '../read-in-chunks';

// The case-title helpers live in the shared package so the server builds the
// same titles; the client keeps exporting them under the same names.
export {
  isFormDataCaseTitle,
  readApprovalInstanceCaseTitle,
  readFormDataCaseTitle,
} from '@rytass/bpm-core-shared';

export type {
  ApprovalInstanceFieldFilter,
  ApprovalInstanceFieldFilterOperator,
  ApprovalInstanceSort,
  ApprovalInstanceSortDirection,
} from '@rytass/bpm-core-shared';

export type ApprovalInstanceState =
  | 'APPROVED'
  | 'CANCELLED'
  | 'DRAFT'
  | 'EXPIRED'
  | 'REJECTED'
  | 'RETURNED'
  | 'RUNNING';

/**
 * `ON_HOLD`: everyone who could act is waiting for a pre-approval they asked
 * for with `holdRequester`. Nobody can decide the task until it ends.
 */
export type TaskStatus =
  | 'CANCELLED'
  | 'COMPLETED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'PENDING'
  | 'TRANSFERRED';

export type TaskAssignmentType = 'CANDIDATE_GROUP' | 'DIRECT_MEMBER';

export type TaskDecisionAction =
  'APPROVED' | 'REJECTED' | 'RETURNED' | 'TRANSFERRED';

export type AdhocDirectiveType =
  'COMPLETION_NOTIFY' | 'COUNTERSIGN' | 'PRE_APPROVAL' | 'STAGE_NOTIFY';

export type AdhocDirectiveStatus = 'CANCELLED' | 'CONSUMED' | 'PENDING';

export type AdhocTargetKind =
  'MEMBER' | 'ORG_UNIT_MEMBER' | 'POSITION' | 'WEBHOOK';

export type AdhocPreApprovalRejectBehavior =
  'REJECT_INSTANCE' | 'RETURN_TO_ORIGIN';

/**
 * Polymorphic target of an ad-hoc directive. Set exactly the fields matching
 * `kind`:
 *
 * - `MEMBER` → `memberIds`
 * - `POSITION` → `positionId`
 * - `ORG_UNIT_MEMBER` → `orgUnitId` (+ optional `includeDescendants`)
 * - `WEBHOOK` → `webhookUrl` (+ optional `webhookHeaders`); only valid for
 *   the notification directives, never as countersign / pre-approval signers.
 */
export interface AdhocTargetOptions {
  readonly includeDescendants?: boolean;
  readonly kind: AdhocTargetKind;
  readonly memberIds?: readonly string[];
  readonly orgUnitId?: string;
  readonly positionId?: string;
  readonly webhookHeaders?: Readonly<Record<string, string>>;
  readonly webhookUrl?: string;
}

/**
 * An instance-scoped ad-hoc directive recorded by a stage approver. Directives
 * never modify the workflow template — they only affect the single approval
 * instance they were created on. `status` lifecycle: `PENDING` (waiting for
 * its trigger) → `CONSUMED` (effect applied / notification sent) or
 * `CANCELLED` (withdrawn, or dropped by a return / reject / cancel).
 */
export interface AdhocDirectiveRecord {
  readonly channels: readonly NotificationChannel[] | null;
  readonly comment: string | null;
  readonly consumedAt: string | null;
  readonly createdAt: string;
  readonly createdByMemberId: string;
  /**
   * `PRE_APPROVAL` requested with `holdRequester`: the member whose turn waits
   * until it ends, `null` once they have it back. The bundled directive queries
   * do not select it, so an older server keeps answering them: merge it in
   * from {@link readAdhocHeldMemberIds}.
   */
  readonly heldMemberId?: string | null;
  readonly id: string;
  readonly instanceId: string;
  readonly onReject: AdhocPreApprovalRejectBehavior | null;
  readonly originNodeId: string;
  readonly originTaskId: string;
  readonly status: AdhocDirectiveStatus;
  readonly targetKind: AdhocTargetKind;
  readonly targetValueJson: string;
  readonly type: AdhocDirectiveType;
}

export interface ApprovalInstanceRecord {
  readonly completedAt: string | null;
  readonly formData: WorkflowFormData;
  /**
   * Fingerprint of the stored form data, to send back as
   * `expectedFormDataFingerprint` with approver-filled data so the server can
   * refuse a decision made against a stale form. Only `readApprovalInstance`
   * selects it; list selections leave it `undefined`. Optional so hand-built
   * records (fixtures, host-side mocks) keep compiling.
   */
  readonly formDataFingerprint?: string;
  readonly formDataJson: string;
  readonly formDataOptionSnapshot: FormDataSourceValueSnapshots;
  readonly formDataOptionSnapshotJson: string;
  readonly formDefinitionSnapshot: FormDefinitionSnapshot;
  readonly formDefinitionSnapshotJson: string;
  readonly id: string;
  readonly initiatorMemberId: string;
  readonly startedAt: string;
  readonly state: ApprovalInstanceState;
  /**
   * Who actually pressed submit when it was not the applicant. `null` (or
   * equal to `initiatorMemberId`) means the applicant submitted it
   * themselves — rows written before the column existed are `null`. Optional
   * only so hand-built records (fixtures, host-side mocks) written before the
   * field existed keep compiling; every selection in this client requests it.
   */
  readonly submittedByMemberId?: string | null;
  readonly templateId: string;
  readonly templateVersionId: string;
  readonly title: string;
  /**
   * Whether the viewer may add supplement attachments to this closed case
   * (ADR 29). Only `readApprovalInstance` selects it; list selections leave it
   * `undefined`. Optional so hand-built records keep compiling.
   */
  readonly viewerCanSupplementAttachments?: boolean;
  readonly workflowSnapshot: WorkflowDefinition;
  readonly workflowSnapshotJson: string;
}

export interface FormDefinitionSnapshot {
  readonly formDefinitionVersionId?: string;
  readonly schema?: FormDefinitionSchema;
  readonly uiSchema?: FormUiSchema;
  readonly version?: number;
}

export type WorkflowFormData = Readonly<
  Record<string, FormFieldValue | undefined>
>;

export interface TaskRecord {
  readonly adhocDirectiveId: string | null;
  readonly adhocOriginTaskId: string | null;
  readonly adhocType: AdhocDirectiveType | null;
  readonly assigneeMemberId: string | null;
  readonly assignmentType: TaskAssignmentType;
  readonly candidateMemberIds: readonly string[];
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly decisionPolicySnapshotJson: string;
  readonly delegationChainJson: string;
  /**
   * A non-ad-hoc task whose node lets its approver fill in form fields (ADR
   * 20): acting on it needs the instance page, not a one-click approval. The
   * bundled queries always select it, so upgrade client and server together
   * (same release); optional only for hosts running their own queries — read
   * a missing value as `false`.
   */
  readonly hasFillableFields?: boolean;
  readonly id: string;
  readonly instanceId: string;
  readonly isAdhoc: boolean;
  readonly nodeId: string;
  /**
   * The node's display name, read server-side from the instance's workflow
   * snapshot; `null` when the node is not in it. The bundled queries always
   * select it, so an older server rejects them: upgrade client and server
   * together (same release). Optional only for hosts running their own
   * queries — show `nodeLabel ?? nodeId`.
   */
  readonly nodeLabel?: string | null;
  /**
   * Candidates who may act now (`PENDING`/`CLAIMED`). The bundled queries
   * always select it, so an older server rejects them: upgrade client and
   * server together (same release). The optional type and the
   * `candidateMemberIds` fallback only cover hosts running their own queries.
   */
  readonly openCandidateMemberIds?: readonly string[];
  readonly openedAt: string | null;
  readonly originalAssigneeMemberId: string | null;
  readonly slaDueAt: string | null;
  readonly status: TaskStatus;
  readonly tokenId: string;
}

export interface TaskCandidateRecord {
  readonly claimedAt: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
  readonly delegationChainJson: string;
  readonly id: string;
  readonly memberId: string;
  readonly originalMemberId: string;
  /** 0-based signing order in a SEQUENTIAL task; null elsewhere. */
  readonly sequence?: number | null;
  readonly sourceType: string;
  readonly status: string;
  readonly taskId: string;
}

export interface WorkflowTokenRecord {
  readonly consumedAt: string | null;
  readonly createdAt: string;
  readonly currentNodeId: string;
  readonly id: string;
  readonly instanceId: string;
  readonly parentTokenId: string | null;
  readonly status: 'ACTIVE' | 'CONSUMED' | 'WAITING';
}

/**
 * An open task an administrator can see on a member's behalf. `memberRole` says
 * whether the member is the assignee or holds a candidate seat, and
 * `candidateStatus` is that seat's status (null for an assignee with no seat).
 */
export interface MemberOpenTaskRecord {
  readonly businessKey: string | null;
  readonly candidateStatus: string | null;
  readonly createdAt: string;
  readonly decisionPolicyType: string;
  readonly instanceId: string;
  readonly instanceTitle: string;
  readonly memberRole: MemberTaskRole;
  readonly nodeId: string;
  readonly nodeLabel: string | null;
  readonly slaDueAt: string | null;
  readonly taskId: string;
  readonly templateId: string;
  readonly templateName: string | null;
}

export type MemberTaskRole = 'ASSIGNEE' | 'CANDIDATE';

/**
 * A member the host reports as deactivated who still holds open tasks.
 * `openTaskCount` is how many rows {@link listMemberOpenTasks} returns for them.
 */
export interface InactiveMemberWithOpenTasksRecord {
  readonly email: string;
  readonly memberId: string;
  readonly name: string;
  readonly openTaskCount: number;
}

export type StuckApprovalInstanceKind = 'DECISION' | 'RESUBMIT';

/**
 * An instance that could not move on to its next stage, described by its
 * latest unresolved failure. `pendingActorMemberIds` is who has to press again
 * now; it is read when the list loads, so it follows a later reassignment.
 */
export interface StuckApprovalInstanceRecord {
  /** 'SLA_AUTO_APPROVE' when the system was approving an overdue task. */
  readonly automatic: string | null;
  readonly failedActorMemberId: string | null;
  readonly failedAt: string;
  readonly initiatorMemberId: string;
  readonly instanceId: string;
  readonly instanceTitle: string;
  readonly kind: StuckApprovalInstanceKind;
  readonly message: string;
  readonly nodeId: string | null;
  readonly nodeLabel: string | null;
  readonly pendingActorMemberIds: readonly string[];
  readonly taskId: string | null;
  readonly templateId: string;
  readonly templateName: string | null;
}

export type TaskReassignmentOutcome =
  'REASSIGNED' | 'REJECTED' | 'WOULD_REASSIGN';

export type TaskReassignmentErrorCode =
  | 'INSTANCE_NOT_RUNNING'
  | 'REASON_REQUIRED'
  | 'SOURCE_NOT_ON_TASK'
  | 'TARGET_ALREADY_DECIDED'
  | 'TARGET_ALREADY_ON_TASK'
  | 'TARGET_GRADE_TOO_LOW'
  | 'TARGET_IS_EXCLUDED_NODE_ACTOR'
  | 'TARGET_IS_EXCLUDED_FORM_MEMBER'
  | 'TARGET_IS_INITIATOR'
  | 'TARGET_IS_SUBMITTER'
  | 'TARGET_SAME_AS_SOURCE'
  | 'TASK_NOT_OPEN'
  | 'UNEXPECTED_ERROR';

/** One task's outcome of an administrator reassignment. */
export interface TaskReassignmentResultRecord {
  readonly errorCode: TaskReassignmentErrorCode | null;
  readonly instanceId: string;
  readonly message: string | null;
  readonly nodeId: string;
  readonly outcome: TaskReassignmentOutcome;
  readonly taskId: string;
}

export interface TaskDecisionRecord {
  readonly action: TaskDecisionAction;
  readonly comment: string | null;
  readonly decidedAt: string;
  readonly decidedByMemberId: string;
  readonly id: string;
  readonly returnToNodeId: string | null;
  readonly signatureId: string | null;
  readonly taskId: string;
  readonly transferToMemberId: string | null;
}

export interface ActivityLogRecord {
  readonly actorMemberId: string | null;
  readonly createdAt: string;
  readonly eventType: string;
  readonly id: string;
  readonly nodeId: string | null;
  readonly payloadJson: string;
  readonly taskId: string | null;
}

export interface MemberProfileRecord {
  readonly email: string;
  readonly memberId: string;
  readonly name: string;
}

/**
 * One member the ad-hoc target lookup (`adhocTargetCandidates`) found.
 * `orgUnitName` / `positionName` come from the membership that matched the
 * lookup, which is not necessarily the member's primary one.
 */
export interface AdhocTargetCandidateRecord {
  readonly memberId: string;
  readonly name: string;
  readonly orgUnitName: string;
  readonly positionName: string | null;
}

/**
 * Result of the ad-hoc target lookup. When `truncated` is true the server
 * found more than `limit` people and `members` is always empty.
 */
export interface AdhocTargetCandidateListRecord {
  readonly limit: number;
  readonly members: readonly AdhocTargetCandidateRecord[];
  readonly truncated: boolean;
}

/**
 * One position the add-signer dialog offers in its position lookup. Only
 * positions somebody holds today are listed.
 */
export interface AdhocTargetPositionOptionRecord {
  readonly code: string;
  readonly id: string;
  readonly name: string;
}

export interface MemberDirectoryPage {
  readonly members: readonly MemberProfileRecord[];
  readonly totalCount: number;
}

export type DelegationScopeType = 'ALL' | 'CONDITION_BASED' | 'TEMPLATE_LIST';

export type DelegationRuleStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

export type NotificationChannel = 'EMAIL' | 'IN_APP' | 'WEBHOOK';

export type NotificationDigestMode = 'DAILY' | 'INSTANT';

export type NotificationStatus = 'FAILED' | 'PENDING' | 'READ' | 'SENT';

export type NotificationType =
  | 'INSTANCE_COMPLETED'
  | 'INSTANCE_REJECTED'
  | 'SLA_OVERDUE'
  | 'SLA_WARNING'
  | 'TASK_ASSIGNED'
  | 'TASK_TRANSFERRED';

export type NotificationResolution =
  'APPROVED' | 'REJECTED' | 'RETURNED' | 'SUPERSEDED' | 'TRANSFERRED';

export interface NotificationRecord {
  /**
   * Whether the recipient can still act on this notification (an unresolved
   * task assignment). Server-derived; drives the inline 同意/拒絕 actions.
   */
  readonly actionable: boolean;
  /** When the recipient archived it; `null` while it stays in the live list. */
  readonly archivedAt: string | null;
  readonly attemptCount: number;
  readonly allowReject: boolean | null;
  readonly body: string;
  readonly channel: NotificationChannel;
  readonly createdAt: string;
  readonly deliveredAt: string | null;
  readonly deliveryError: string | null;
  readonly deliveryTarget: string | null;
  readonly id: string;
  readonly instanceId: string | null;
  readonly lastAttemptAt: string | null;
  readonly nextRetryAt: string | null;
  readonly payloadJson: string;
  readonly readAt: string | null;
  readonly recipientMemberId: string;
  /** How an actionable notification was resolved; `null` while still open. */
  readonly resolution: NotificationResolution | null;
  readonly resolvedAt: string | null;
  readonly sentAt: string | null;
  /**
   * Recorded but deliberately not announced — the recipient turned in-app
   * notifications off, or it arrived inside their quiet hours. It belongs in
   * the list; what it must not get is a toast or a push.
   */
  readonly silenced: boolean;
  readonly status: NotificationStatus;
  readonly taskId: string | null;
  readonly title: string;
  readonly type: NotificationType;
  /**
   * When any column of the row last changed (read, archived, resolved,
   * delivered), at millisecond precision. Drives `changedSince` polling.
   */
  readonly updatedAt: string;
}

export interface NotificationSummaryRecord {
  /** Latest `updatedAt` across every in-app notification of the member; `null` when there are none. */
  readonly latestUpdatedAt: string | null;
  /** Unread, unarchived in-app notifications — the bell badge count. */
  readonly unreadCount: number;
}

export interface NotificationPreferenceRecord {
  readonly emailDigestMode: NotificationDigestMode;
  readonly emailEnabled: boolean;
  readonly inAppEnabled: boolean;
  readonly memberId: string;
  readonly quietHoursEnd: string | null;
  readonly quietHoursStart: string | null;
  readonly updatedAt: string;
}

export interface DelegationRuleRecord {
  readonly agentMemberId: string;
  readonly createdAt: string;
  readonly createdByMemberId: string | null;
  readonly endAt: string | null;
  readonly id: string;
  readonly principalMemberId: string;
  readonly priority: number;
  readonly requiresConfirmation: boolean;
  readonly revokedAt: string | null;
  readonly revokedByMemberId: string | null;
  readonly scopeConditionCel: string | null;
  /**
   * The dialect `scopeConditionCel` is evaluated with (ADR 22 §3.3). Rules
   * written before the field existed read `cel-legacy`.
   */
  readonly scopeConditionDialect: WorkflowExpressionDialect;
  readonly scopeTemplateIds: readonly string[];
  readonly scopeType: DelegationScopeType;
  readonly startAt: string;
  readonly status: DelegationRuleStatus;
  readonly updatedAt: string;
}

export type AttachmentSource = 'FORM' | 'SUPPLEMENT';

export interface AttachmentRecord {
  readonly checksumSha256: string;
  readonly createdAt: string;
  readonly filename: string;
  readonly formFieldPath: string | null;
  readonly id: string;
  readonly instanceId: string | null;
  readonly mimeType: string;
  /**
   * Supplement note (ADR 29); `null` for form attachments. Optional so
   * hand-built records written before the field existed keep compiling.
   */
  readonly note?: string | null;
  readonly sizeBytes: string;
  /** `FORM` when absent (rows and fixtures written before ADR 29). */
  readonly source?: AttachmentSource;
  readonly storageKey: string;
  readonly storageProvider: string;
  readonly taskId: string | null;
  readonly uploaderMemberId: string;
}

export interface SignatureRecord {
  readonly algorithm: string;
  readonly id: string;
  readonly instanceId: string;
  readonly keyVersion: number;
  readonly previousSignatureHash: string | null;
  readonly signature: string;
  readonly signedAt: string;
  readonly signedPayloadHash: string;
  readonly signedPayloadJson: string;
  readonly signerMemberId: string;
  readonly taskId: string | null;
  readonly timestampTokenBase64: string | null;
}

export interface SignatureVerificationRecord {
  readonly checkedCount: number;
  readonly errors: readonly string[];
  readonly instanceId: string;
  readonly valid: boolean;
}

export interface ApprovalTemplateRecord {
  readonly currentVersionId: string | null;
  readonly id: string;
  readonly name: string;
  readonly updatedAt?: string;
}

export interface ApprovalTemplateVersionRecord {
  readonly formDefinitionVersionId: string | null;
  readonly id: string;
  readonly status: 'ARCHIVED' | 'DRAFT' | 'PUBLISHED';
  readonly version: number;
}

export interface LaunchContext {
  readonly formVersion: {
    readonly id: string;
    readonly schema: FormDefinitionSchema;
    readonly uiSchema: FormUiSchema;
    readonly version: number;
  };
  readonly template: ApprovalTemplateRecord;
  /**
   * The current version, with the workflow definition the launch page needs
   * to tell which form fields an approver fills in (the applicant must not
   * see or submit those).
   */
  readonly templateVersion: ApprovalTemplateVersionRecord & {
    readonly workflowDefinition: WorkflowDefinition;
  };
}

export interface LaunchableTemplateRecord {
  readonly currentVersionId: string;
  readonly formDefinitionVersionId: string;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly version: number;
}

export type ApprovalInstanceView = 'ALL' | 'CC' | 'SENT';

export interface ApprovalInstancesPageInput {
  readonly page: number;
  readonly pageSize: number;
  /**
   * Field conditions (ADR 25 §7). Needs `templateId`; the server rejects them
   * without one.
   */
  readonly fieldFilters?: readonly ApprovalInstanceFieldFilter[];
  readonly searchText: string | null;
  /** Sort keys in priority order. Empty or absent keeps the server default. */
  readonly sort?: readonly ApprovalInstanceSort[];
  readonly state: ApprovalInstanceState | null;
  readonly templateId: string | null;
  readonly view: ApprovalInstanceView;
}

/** The kinds the server reports for a filterable field (ADR 25 §5.4). */
export type FilterableFieldIssueKind = 'INVALID_VALUES' | 'TYPE_CHANGED';

export interface FilterableFieldIssueResult {
  readonly conflictVersionNumbers: readonly number[];
  readonly fieldType: string;
  readonly invalidInstanceCount: number;
  readonly kind: FilterableFieldIssueKind;
  readonly label: string;
  /** The server's Chinese sentence for this issue, ready to show. */
  readonly message: string;
  readonly path: string;
  readonly sampleInstanceIds: readonly string[];
  readonly templateId: string;
  readonly templateName: string;
}

export interface ApprovalInstancesPageResult {
  readonly instances: readonly ApprovalInstanceRecord[];
  readonly pageInfo: ApprovalInstancePageInfoRecord;
  readonly totalCount: number;
}

export interface ApprovalInstancePageInfoRecord {
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly totalPages: number;
}

export interface WorkflowDashboardSummaryRecord {
  readonly activeInstanceCount: number;
  readonly completedInstanceCount: number;
  readonly overdueTaskCount: number;
  readonly pendingTaskCount: number;
  readonly rejectedInstanceCount: number;
  readonly totalInstanceCount: number;
  readonly unreadNotificationCount: number;
}

interface ApprovalInstancesQueryData {
  readonly approvalInstances: readonly InstanceJsonRecord[];
}

interface ApprovalInstancePageInfoQueryData {
  readonly approvalInstancePageInfo: ApprovalInstancePageInfoRecord;
}

interface WorkflowDashboardSummaryQueryData {
  readonly workflowDashboardSummary: Omit<
    WorkflowDashboardSummaryRecord,
    'unreadNotificationCount'
  >;
}

interface ApprovalInstanceQueryData {
  readonly approvalInstance: InstanceJsonRecord;
  readonly activityLogs: readonly ActivityLogRecord[];
  readonly tasks: readonly TaskRecord[];
  readonly workflowTokens: readonly WorkflowTokenRecord[];
}

interface InboxTasksQueryData {
  readonly inboxTasks: readonly TaskRecord[];
}

interface ApprovalHistoryTasksQueryData {
  readonly approvalHistoryTasks: readonly TaskRecord[];
}

interface TaskDecisionsByTaskIdsQueryData {
  readonly taskDecisionsByTaskIds: readonly TaskDecisionRecord[];
}

interface TaskDecisionsQueryData {
  readonly taskDecisions: readonly TaskDecisionRecord[];
}

interface AttachmentsQueryData {
  readonly attachments: readonly AttachmentRecord[];
}

interface AttachmentDownloadUrlQueryData {
  readonly attachmentDownloadUrl: string;
}

interface AttachmentPreviewUrlQueryData {
  readonly attachmentPreviewUrl: string;
}

interface SignaturesQueryData {
  readonly signatures: readonly SignatureRecord[];
  readonly verifySignatureChain: SignatureVerificationRecord;
}

interface UploadAttachmentMutationData {
  readonly uploadAttachment: AttachmentRecord;
}

interface SupplementInstanceAttachmentMutationData {
  readonly supplementInstanceAttachment: AttachmentRecord;
}

interface MembersQueryData {
  readonly members: readonly MemberProfileRecord[];
}

interface SearchMembersQueryData {
  readonly searchMembers: readonly MemberProfileRecord[];
}

interface MemberDirectoryPageQueryData {
  readonly memberCount: number;
  readonly searchMembers: readonly MemberProfileRecord[];
}

interface DelegationRulesQueryData {
  readonly delegationRules: readonly DelegationRuleRecord[];
}

interface DelegationRulesPageQueryData extends DelegationRulesQueryData {
  readonly delegationRuleCount: number;
}

interface NotificationsQueryData {
  readonly notificationCount: number;
  readonly notifications: readonly NotificationRecord[];
  readonly unreadNotificationCount: number;
}

interface NotificationPreferenceQueryData {
  readonly notificationPreference: NotificationPreferenceRecord;
}

interface CreateDelegationRuleMutationData {
  readonly createDelegationRule: DelegationRuleRecord;
}

interface RevokeDelegationRuleMutationData {
  readonly revokeDelegationRule: DelegationRuleRecord;
}

interface MarkNotificationReadMutationData {
  readonly markNotificationRead: Pick<
    NotificationRecord,
    'id' | 'readAt' | 'status'
  >;
}

interface UpdateNotificationPreferenceMutationData {
  readonly updateNotificationPreference: NotificationPreferenceRecord;
}

interface SubmitApprovalInstanceMutationData {
  readonly submitApprovalInstance: Pick<ApprovalInstanceRecord, 'id'>;
}

interface DecideTaskMutationData {
  readonly decideTask: TaskDecisionRecord;
}

interface MemberOpenTasksQueryData {
  readonly memberOpenTasks: readonly MemberOpenTaskRecord[];
}

interface InactiveMembersWithOpenTasksQueryData {
  readonly inactiveMembersWithOpenTasks: readonly InactiveMemberWithOpenTasksRecord[];
}

interface StuckApprovalInstancesQueryData {
  readonly stuckApprovalInstanceCount: number;
  readonly stuckApprovalInstances: readonly StuckApprovalInstanceRecord[];
}

interface ReassignTaskMutationData {
  readonly reassignTask: TaskReassignmentResultRecord;
}

interface ReassignMemberTasksMutationData {
  readonly reassignMemberTasks: readonly TaskReassignmentResultRecord[];
}

interface CancelApprovalInstanceMutationData {
  readonly cancelApprovalInstance: Pick<ApprovalInstanceRecord, 'id' | 'state'>;
}

interface RecallTaskApprovalMutationData {
  readonly recallTaskApproval: Pick<TaskRecord, 'id'>;
}

interface RecallableTaskIdQueryData {
  readonly recallableTaskId: string | null;
}

interface RecallApprovalInstanceMutationData {
  readonly recallApprovalInstance: Pick<ApprovalInstanceRecord, 'id' | 'state'>;
}

interface CanRecallApprovalInstanceQueryData {
  readonly canRecallApprovalInstance: boolean;
}

interface ApprovalInstanceOrgUnitScopeQueryData {
  readonly approvalInstance: {
    readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
  } | null;
}

interface AdminCancelApprovalInstanceMutationData {
  readonly adminCancelApprovalInstance: Pick<
    ApprovalInstanceRecord,
    'id' | 'state'
  >;
}

interface ResubmitApprovalInstanceMutationData {
  readonly resubmitApprovalInstance: Pick<
    ApprovalInstanceRecord,
    'id' | 'state'
  >;
}

interface LaunchTemplateQueryData {
  readonly approvalTemplate: ApprovalTemplateRecord & {
    readonly updatedAt: string;
  };
  readonly approvalTemplateVersions: readonly ApprovalTemplateVersionRecord[];
  readonly launchableApprovalTemplates?: readonly (ApprovalTemplateRecord & {
    readonly updatedAt: string;
  })[];
}

interface LaunchTemplatesQueryData {
  readonly approvalTemplates?: readonly (ApprovalTemplateRecord & {
    readonly updatedAt: string;
  })[];
  readonly launchableApprovalTemplates?: readonly (ApprovalTemplateRecord & {
    readonly updatedAt: string;
  })[];
}

interface LaunchTemplateVersionsQueryData {
  readonly approvalTemplateVersionsByIds: readonly ApprovalTemplateVersionRecord[];
}

interface LaunchFormVersionQueryData {
  readonly approvalTemplateVersion: {
    readonly workflowDefinitionJson: string;
  };
  readonly formDefinitionVersion: {
    readonly id: string;
    readonly schemaJson: string;
    readonly uiSchemaJson: string;
    readonly version: number;
  };
}

interface InstanceJsonRecord extends Omit<
  ApprovalInstanceRecord,
  | 'formData'
  | 'formDataOptionSnapshot'
  | 'formDataOptionSnapshotJson'
  | 'formDefinitionSnapshot'
  | 'workflowSnapshot'
> {
  readonly formDataJson: string;
  readonly formDataOptionSnapshotJson?: string;
  readonly formDefinitionSnapshotJson: string;
  readonly workflowSnapshotJson: string;
}

export async function listApprovalInstances(): Promise<
  readonly ApprovalInstanceRecord[]
> {
  const data = await requestGraphQl<ApprovalInstancesQueryData>(
    `query ApprovalInstances {
      approvalInstances {
        completedAt
        formDataJson
        formDataOptionSnapshotJson
        formDefinitionSnapshotJson
        id
        initiatorMemberId
        startedAt
        state
        submittedByMemberId
        templateId
        templateVersionId
        title
        workflowSnapshotJson
      }
    }`,
  );

  return data.approvalInstances.map(parseInstanceJson);
}

function readFieldFilterVariables(
  fieldFilters: ApprovalInstancesPageInput['fieldFilters'],
): readonly ApprovalInstanceFieldFilter[] | null {
  return fieldFilters && fieldFilters.length > 0 ? fieldFilters : null;
}

function readSortVariables(sort: ApprovalInstancesPageInput['sort']):
  | readonly {
      readonly direction: NonNullable<ApprovalInstanceSort['direction']>;
      readonly field: string;
    }[]
  | null {
  return sort && sort.length > 0
    ? sort.map((item) => ({
        // The server defaults to DESC, but the client states it so a request
        // reads the same whatever the server default is.
        direction: item.direction ?? 'DESC',
        field: item.field,
      }))
    : null;
}

export async function listApprovalInstancesPage({
  fieldFilters,
  page,
  pageSize,
  searchText,
  sort,
  state,
  templateId,
  view,
}: ApprovalInstancesPageInput): Promise<ApprovalInstancesPageResult> {
  const variables = {
    fieldFilters: readFieldFilterVariables(fieldFilters),
    page,
    pageSize,
    searchText: searchText?.trim() || null,
    sort: readSortVariables(sort),
    state: state ? [state] : null,
    templateId: templateId?.trim() || null,
    view,
  };
  const [pageData, pageInfoData] = await Promise.all([
    requestGraphQl<ApprovalInstancesQueryData>(
      `query ApprovalInstancesPage(
        $view: ApprovalInstanceListView
        $searchText: String
        $state: [ApprovalInstanceState!]
        $templateId: String
        $fieldFilters: [ApprovalInstanceFieldFilterInput!]
        $sort: [ApprovalInstanceSortInput!]
        $page: Int
        $pageSize: Int
      ) {
        approvalInstances(
          view: $view
          searchText: $searchText
          state: $state
          templateId: $templateId
          fieldFilters: $fieldFilters
          sort: $sort
          page: $page
          pageSize: $pageSize
        ) {
          completedAt
          formDataJson
          formDataOptionSnapshotJson
          formDefinitionSnapshotJson
          id
          initiatorMemberId
          startedAt
          state
          submittedByMemberId
          templateId
          templateVersionId
          title
          workflowSnapshotJson
        }
      }`,
      variables,
    ),
    requestGraphQl<ApprovalInstancePageInfoQueryData>(
      `query ApprovalInstancePageInfo(
        $view: ApprovalInstanceListView
        $searchText: String
        $state: [ApprovalInstanceState!]
        $templateId: String
        $fieldFilters: [ApprovalInstanceFieldFilterInput!]
        $sort: [ApprovalInstanceSortInput!]
        $page: Int
        $pageSize: Int
      ) {
        approvalInstancePageInfo(
          view: $view
          searchText: $searchText
          state: $state
          templateId: $templateId
          fieldFilters: $fieldFilters
          sort: $sort
          page: $page
          pageSize: $pageSize
        ) {
          hasNextPage
          hasPreviousPage
          page
          pageSize
          totalCount
          totalPages
        }
      }`,
      variables,
    ),
  ]);
  const pageInfo = pageInfoData.approvalInstancePageInfo;

  return {
    instances: pageData.approvalInstances.map(parseInstanceJson),
    pageInfo,
    totalCount: pageInfo.totalCount,
  };
}

interface FilterableFieldIssuesQueryData {
  readonly filterableFieldIssues: readonly FilterableFieldIssueResult[];
}

/**
 * Enable-time check for filterable fields (ADR 25 §5.4). Read-only: it never
 * blocks a save; the publish of a version that has issues is what refuses.
 * Give `templateId` to check one template, or `formDefinitionId` to check
 * every template that uses the form. Neither given returns an empty list.
 */
export async function listFilterableFieldIssues({
  formDefinitionId,
  schemaJson,
  templateId,
}: {
  readonly formDefinitionId?: string | null;
  readonly schemaJson: string;
  readonly templateId?: string | null;
}): Promise<readonly FilterableFieldIssueResult[]> {
  const data = await requestGraphQl<FilterableFieldIssuesQueryData>(
    `query FilterableFieldIssues(
      $templateId: ID
      $formDefinitionId: ID
      $schemaJson: String!
    ) {
      filterableFieldIssues(
        templateId: $templateId
        formDefinitionId: $formDefinitionId
        schemaJson: $schemaJson
      ) {
        conflictVersionNumbers
        fieldType
        invalidInstanceCount
        kind
        label
        message
        path
        sampleInstanceIds
        templateId
        templateName
      }
    }`,
    {
      formDefinitionId: formDefinitionId ?? null,
      schemaJson,
      templateId: templateId ?? null,
    },
  );

  return data.filterableFieldIssues;
}

interface TemplateCurrentVersionQueryData {
  readonly approvalTemplate: { readonly currentVersionId: string | null };
  readonly approvalTemplateVersions: readonly {
    readonly formDefinitionVersionId: string | null;
    readonly id: string;
  }[];
}

interface FormDefinitionVersionSchemaQueryData {
  readonly formDefinitionVersion: { readonly schemaJson: string };
}

/**
 * The form schema of a template's current version, for reading which fields
 * are filterable. Unlike `readLaunchContext` this does not need the launch
 * permission: the list shows instances of templates the member may only
 * read. Returns `null` when the template has no current version or no form.
 */
export async function readApprovalTemplateCurrentFormSchema(
  templateId: string,
): Promise<FormDefinitionSchema | null> {
  const templateData = await requestGraphQl<TemplateCurrentVersionQueryData>(
    `query ApprovalTemplateCurrentVersion($id: String!) {
      approvalTemplate(id: $id) {
        currentVersionId
      }
      approvalTemplateVersions(templateId: $id) {
        formDefinitionVersionId
        id
      }
    }`,
    { id: templateId },
  );
  const currentVersionId = templateData.approvalTemplate.currentVersionId;
  const formDefinitionVersionId = templateData.approvalTemplateVersions.find(
    (version) => version.id === currentVersionId,
  )?.formDefinitionVersionId;

  if (!formDefinitionVersionId) {
    return null;
  }

  const formData = await requestGraphQl<FormDefinitionVersionSchemaQueryData>(
    `query ApprovalTemplateFormSchema($id: String!) {
      formDefinitionVersion(id: $id) {
        schemaJson
      }
    }`,
    { id: formDefinitionVersionId },
  );

  return JSON.parse(
    formData.formDefinitionVersion.schemaJson,
  ) as FormDefinitionSchema;
}

export async function readLaunchContext(
  templateId: string,
): Promise<LaunchContext> {
  const templateData = await requestGraphQl<LaunchTemplateQueryData>(
    `query LaunchTemplate($id: String!) {
      approvalTemplate(id: $id) {
        currentVersionId
        id
        name
      }
      approvalTemplateVersions(templateId: $id) {
        formDefinitionVersionId
        id
        status
        version
      }
      launchableApprovalTemplates {
        currentVersionId
        id
        name
        updatedAt
      }
    }`,
    { id: templateId },
  );
  const templateVersion = templateData.approvalTemplateVersions.find(
    (version) => version.id === templateData.approvalTemplate.currentVersionId,
  );

  if (!templateVersion || templateVersion.status !== 'PUBLISHED') {
    throw new Error('模板尚未發布，無法發起簽核。');
  }

  if (!templateVersion.formDefinitionVersionId) {
    throw new Error('模板尚未綁定表單版本，無法發起簽核。');
  }

  const launchableApprovalTemplates =
    templateData.launchableApprovalTemplates ?? [templateData.approvalTemplate];

  if (
    !launchableApprovalTemplates.some((template) => template.id === templateId)
  ) {
    throw new Error('目前登入者沒有此模板的發起權限。');
  }

  const formData = await requestGraphQl<LaunchFormVersionQueryData>(
    `query LaunchFormVersion($formVersionId: String!, $templateVersionId: String!) {
      approvalTemplateVersion(id: $templateVersionId) {
        workflowDefinitionJson
      }
      formDefinitionVersion(id: $formVersionId) {
        id
        schemaJson
        uiSchemaJson
        version
      }
    }`,
    {
      formVersionId: templateVersion.formDefinitionVersionId,
      templateVersionId: templateVersion.id,
    },
  );

  return {
    formVersion: {
      id: formData.formDefinitionVersion.id,
      schema: JSON.parse(
        formData.formDefinitionVersion.schemaJson,
      ) as FormDefinitionSchema,
      uiSchema: JSON.parse(
        formData.formDefinitionVersion.uiSchemaJson,
      ) as FormUiSchema,
      version: formData.formDefinitionVersion.version,
    },
    template: templateData.approvalTemplate,
    templateVersion: {
      ...templateVersion,
      workflowDefinition: JSON.parse(
        formData.approvalTemplateVersion.workflowDefinitionJson,
      ) as WorkflowDefinition,
    },
  };
}

/**
 * One organisation tree the signed-in member belongs to: the top unit, which
 * as a submission scope covers everything below it.
 */
export interface InitiatorOrgUnitScopeOptionRecord {
  readonly name: string;
  readonly orgUnitId: string;
}

/**
 * The organisation trees the signed-in member may limit a submission to, for
 * `initiatorOrgUnitScopeIds`. Empty (so the launch page shows no choice)
 * while the host has not turned `initiatorOrgUnitScopeEnabled` on, for a
 * member in a single tree, and for a template whose 誰可以發起 names
 * organisations.
 */
export async function listInitiatorOrgUnitScopeOptions(
  templateId: string,
): Promise<readonly InitiatorOrgUnitScopeOptionRecord[]> {
  const data = await requestGraphQl<{
    readonly initiatorOrgUnitScopeOptions: readonly InitiatorOrgUnitScopeOptionRecord[];
  }>(
    `query InitiatorOrgUnitScopeOptions($templateId: String!) {
      initiatorOrgUnitScopeOptions(templateId: $templateId) {
        name
        orgUnitId
      }
    }`,
    { templateId },
  );

  return data.initiatorOrgUnitScopeOptions;
}

export async function listLaunchableTemplates(): Promise<
  readonly LaunchableTemplateRecord[]
> {
  const templateData = await requestGraphQl<LaunchTemplatesQueryData>(
    `query ApprovalTemplates {
      launchableApprovalTemplates {
        currentVersionId
        id
        name
        updatedAt
      }
    }`,
  );
  const launchableApprovalTemplates =
    templateData.launchableApprovalTemplates ??
    templateData.approvalTemplates ??
    [];
  const versions = await readInChunks(
    launchableApprovalTemplates.flatMap((template) =>
      template.currentVersionId ? [template.currentVersionId] : [],
    ),
    async (ids) =>
      (
        await requestGraphQl<LaunchTemplateVersionsQueryData>(
          `query LaunchTemplateVersions($ids: [String!]!) {
          approvalTemplateVersionsByIds(ids: $ids) {
            formDefinitionVersionId
            id
            status
            version
          }
        }`,
          { ids },
        )
      ).approvalTemplateVersionsByIds,
  );
  const versionById = new Map(
    versions.map((version) => [version.id, version] as const),
  );

  return launchableApprovalTemplates.flatMap((template) => {
    const currentVersion = template.currentVersionId
      ? versionById.get(template.currentVersionId)
      : undefined;

    return currentVersion?.status === 'PUBLISHED' &&
      currentVersion.formDefinitionVersionId
      ? [
          {
            currentVersionId: currentVersion.id,
            formDefinitionVersionId: currentVersion.formDefinitionVersionId,
            id: template.id,
            name: template.name,
            updatedAt: template.updatedAt,
            version: currentVersion.version,
          },
        ]
      : [];
  });
}

/** What a list needs to name a case: its title as shown, and its state. */
export interface ApprovalInstanceTitleRecord {
  readonly caseTitle: string;
  readonly id: string;
  readonly state: ApprovalInstanceRecord['state'];
}

interface ApprovalInstanceTitlesQueryData {
  readonly approvalInstancesByIds: readonly ApprovalInstanceTitleRecord[];
}

/**
 * The titles and states of several cases in one read; match them by `id`, as
 * the order is not guaranteed. A case the viewer may not open is left out.
 */
export async function readApprovalInstanceTitles(
  instanceIds: readonly string[],
): Promise<readonly ApprovalInstanceTitleRecord[]> {
  return readInChunks(
    instanceIds,
    async (ids) =>
      (
        await requestGraphQl<ApprovalInstanceTitlesQueryData>(
          `query ApprovalInstanceTitles($ids: [String!]!) {
      approvalInstancesByIds(ids: $ids) {
        caseTitle
        id
        state
      }
    }`,
          { ids },
        )
      ).approvalInstancesByIds,
  );
}

export async function readApprovalInstance(instanceId: string): Promise<{
  readonly activityLogs: readonly ActivityLogRecord[];
  readonly instance: ApprovalInstanceRecord;
  readonly tasks: readonly TaskRecord[];
  readonly workflowTokens: readonly WorkflowTokenRecord[];
}> {
  const data = await requestGraphQl<ApprovalInstanceQueryData>(
    `query ApprovalInstance($id: String!) {
      approvalInstance(id: $id) {
        completedAt
        formDataFingerprint
        formDataJson
        formDataOptionSnapshotJson
        formDefinitionSnapshotJson
        id
        initiatorMemberId
        startedAt
        state
        submittedByMemberId
        templateId
        templateVersionId
        title
        viewerCanSupplementAttachments
        workflowSnapshotJson
      }
      tasks(instanceId: $id) {
        adhocDirectiveId
        adhocOriginTaskId
        adhocType
        assigneeMemberId
        assignmentType
        candidateMemberIds
        openCandidateMemberIds
        completedAt
        createdAt
        decisionPolicySnapshotJson
        delegationChainJson
        hasFillableFields
        id
        instanceId
        isAdhoc
        nodeId
        nodeLabel
        openedAt
        originalAssigneeMemberId
        slaDueAt
        status
        tokenId
      }
      workflowTokens(instanceId: $id) {
        consumedAt
        createdAt
        currentNodeId
        id
        instanceId
        parentTokenId
        status
      }
      activityLogs(instanceId: $id) {
        actorMemberId
        createdAt
        eventType
        id
        nodeId
        payloadJson
        taskId
      }
    }`,
    { id: instanceId },
  );

  return {
    activityLogs: data.activityLogs,
    instance: parseInstanceJson(data.approvalInstance),
    tasks: normalizeTaskRecords(data.tasks),
    workflowTokens: data.workflowTokens,
  };
}

export async function listInboxTasks(
  assigneeMemberId: string,
): Promise<readonly TaskRecord[]> {
  const data = await requestGraphQl<InboxTasksQueryData>(
    `query InboxTasks($assigneeMemberId: String!) {
      inboxTasks(assigneeMemberId: $assigneeMemberId) {
        adhocDirectiveId
        adhocOriginTaskId
        adhocType
        assigneeMemberId
        assignmentType
        candidateMemberIds
        openCandidateMemberIds
        completedAt
        createdAt
        decisionPolicySnapshotJson
        delegationChainJson
        hasFillableFields
        id
        instanceId
        isAdhoc
        nodeId
        nodeLabel
        openedAt
        originalAssigneeMemberId
        slaDueAt
        status
        tokenId
      }
    }`,
    { assigneeMemberId },
  );

  return normalizeTaskRecords(data.inboxTasks);
}

export async function listApprovalHistoryTasks(
  assigneeMemberId: string,
): Promise<readonly TaskRecord[]> {
  const data = await requestGraphQl<ApprovalHistoryTasksQueryData>(
    `query ApprovalHistoryTasks($assigneeMemberId: String!) {
      approvalHistoryTasks(assigneeMemberId: $assigneeMemberId) {
        adhocDirectiveId
        adhocOriginTaskId
        adhocType
        assigneeMemberId
        assignmentType
        candidateMemberIds
        openCandidateMemberIds
        completedAt
        createdAt
        decisionPolicySnapshotJson
        delegationChainJson
        hasFillableFields
        id
        instanceId
        isAdhoc
        nodeId
        nodeLabel
        openedAt
        originalAssigneeMemberId
        slaDueAt
        status
        tokenId
      }
    }`,
    { assigneeMemberId },
  );

  return normalizeTaskRecords(data.approvalHistoryTasks);
}

const MEMBER_TASK_SELECTION = `
adhocDirectiveId
adhocOriginTaskId
adhocType
assigneeMemberId
assignmentType
candidateMemberIds
openCandidateMemberIds
completedAt
createdAt
decisionPolicySnapshotJson
delegationChainJson
hasFillableFields
id
instanceId
isAdhoc
nodeId
nodeLabel
openedAt
originalAssigneeMemberId
slaDueAt
status
tokenId
`;

/** One page of a member's task list, with the total across every page. */
export interface MemberTaskPage {
  readonly tasks: readonly TaskRecord[];
  readonly totalCount: number;
}

interface InboxTasksPageQueryData {
  readonly inboxTaskCount: number;
  readonly inboxTasks: readonly TaskRecord[];
}

interface ApprovalHistoryTasksPageQueryData {
  readonly approvalHistoryTaskCount: number;
  readonly approvalHistoryTasks: readonly TaskRecord[];
}

/**
 * Narrows a member task page to some templates (ADR 27 §7). Absent or `null`
 * fields do not filter; an empty `templateIds` matches nothing; both given
 * means both must match.
 */
export interface MemberTaskTemplateFilter {
  readonly templateIds?: readonly string[] | null;
  readonly templateKey?: string | null;
}

/**
 * One page of the signed-in member's open tasks, newest first, with their
 * total. The server caps a page at 100.
 */
export async function listInboxTasksPage({
  assigneeMemberId,
  page,
  pageSize,
  templateIds = null,
  templateKey = null,
}: {
  readonly assigneeMemberId: string;
  readonly page: number;
  readonly pageSize: number;
} & MemberTaskTemplateFilter): Promise<MemberTaskPage> {
  const data = await requestGraphQl<InboxTasksPageQueryData>(
    `query InboxTasksPage(
      $assigneeMemberId: String!
      $page: Int
      $pageSize: Int
      $templateIds: [String!]
      $templateKey: String
    ) {
      inboxTasks(
        assigneeMemberId: $assigneeMemberId
        page: $page
        pageSize: $pageSize
        templateIds: $templateIds
        templateKey: $templateKey
      ) {
        ${MEMBER_TASK_SELECTION}
      }
      inboxTaskCount(templateIds: $templateIds, templateKey: $templateKey)
    }`,
    { assigneeMemberId, page, pageSize, templateIds, templateKey },
  );

  return {
    tasks: normalizeTaskRecords(data.inboxTasks),
    totalCount: data.inboxTaskCount,
  };
}

/**
 * The sort of the inbox page. `field` is a built-in field code
 * (`INBOX_TASK_BUILT_IN_FIELDS`) or a host column key; `direction` defaults to
 * ascending.
 */
export interface InboxTaskSort {
  readonly direction?: ApprovalInstanceSortDirection;
  readonly field: string;
}

/**
 * One condition of the inbox page; all of them must hold. A text field takes
 * `contains`, a date field `from` / `to` (`YYYY-MM-DD`, both ends included).
 */
export interface InboxTaskFilter {
  readonly contains?: string;
  readonly field: string;
  readonly from?: string;
  readonly to?: string;
}

/** One host column of a row: text, or `YYYY-MM-DD`; `null` when empty. */
export interface InboxTaskHostColumnValue {
  readonly key: string;
  readonly value: string | null;
}

export interface InboxTaskPageItem {
  /** When the task arrived at this stage; a transfer does not reset it. */
  readonly arrivedAt: string;
  readonly caseTitle: string;
  readonly hostColumns: readonly InboxTaskHostColumnValue[];
  readonly initiatorMemberId: string;
  readonly initiatorName: string | null;
  /** When the case was submitted. */
  readonly submittedAt: string;
  readonly task: TaskRecord;
  readonly templateName: string | null;
}

export interface InboxTaskPage {
  readonly hostColumnsUnavailable: boolean;
  readonly initiatorNamesUnavailable: boolean;
  readonly items: readonly InboxTaskPageItem[];
  /** All open tasks, whatever the filters. */
  readonly openCount: number;
  /** Rows matching the filters, over all pages. */
  readonly totalCount: number;
}

interface InboxTaskPageQueryData {
  readonly inboxTaskPage: InboxTaskPage;
}

/**
 * The signed-in member's open tasks, searched, sorted and paged by the server
 * over all of them. Without `sort` the newest task is first. The server caps a
 * page at 100.
 */
export async function readInboxTaskPage({
  filters,
  page,
  pageSize,
  sort,
}: {
  readonly filters?: readonly InboxTaskFilter[];
  readonly page: number;
  readonly pageSize: number;
  readonly sort?: InboxTaskSort | null;
}): Promise<InboxTaskPage> {
  const data = await requestGraphQl<InboxTaskPageQueryData>(
    `query InboxTaskPage(
      $page: Int
      $pageSize: Int
      $sort: BPMInboxTaskSortInput
      $filters: [BPMInboxTaskFilterInput!]
    ) {
      inboxTaskPage(
        page: $page
        pageSize: $pageSize
        sort: $sort
        filters: $filters
      ) {
        items {
          task {
            ${MEMBER_TASK_SELECTION}
          }
          caseTitle
          templateName
          initiatorMemberId
          initiatorName
          submittedAt
          arrivedAt
          hostColumns {
            key
            value
          }
        }
        totalCount
        openCount
        hostColumnsUnavailable
        initiatorNamesUnavailable
      }
    }`,
    { filters: filters ?? null, page, pageSize, sort: sort ?? null },
  );
  const result = data.inboxTaskPage;
  const tasks = normalizeTaskRecords(result.items.map((item) => item.task));

  return {
    ...result,
    items: result.items.map((item, index): InboxTaskPageItem => ({
      ...item,
      task: tasks[index],
    })),
  };
}

/**
 * One page of the tasks the signed-in member has acted on, most recently
 * acted on first, with their total. `instanceState: 'RUNNING'` keeps only
 * instances still under way. The server caps a page at 100.
 */
export async function listApprovalHistoryTasksPage({
  assigneeMemberId,
  instanceState = null,
  page,
  pageSize,
  templateIds = null,
  templateKey = null,
}: {
  readonly assigneeMemberId: string;
  readonly instanceState?: ApprovalInstanceState | null;
  readonly page: number;
  readonly pageSize: number;
} & MemberTaskTemplateFilter): Promise<MemberTaskPage> {
  const data = await requestGraphQl<ApprovalHistoryTasksPageQueryData>(
    `query ApprovalHistoryTasksPage(
      $assigneeMemberId: String!
      $instanceState: ApprovalInstanceState
      $page: Int
      $pageSize: Int
      $templateIds: [String!]
      $templateKey: String
    ) {
      approvalHistoryTasks(
        assigneeMemberId: $assigneeMemberId
        instanceState: $instanceState
        page: $page
        pageSize: $pageSize
        templateIds: $templateIds
        templateKey: $templateKey
      ) {
        ${MEMBER_TASK_SELECTION}
      }
      approvalHistoryTaskCount(
        instanceState: $instanceState
        templateIds: $templateIds
        templateKey: $templateKey
      )
    }`,
    {
      assigneeMemberId,
      instanceState,
      page,
      pageSize,
      templateIds,
      templateKey,
    },
  );

  return {
    tasks: normalizeTaskRecords(data.approvalHistoryTasks),
    totalCount: data.approvalHistoryTaskCount,
  };
}

export async function readWorkflowDashboardSummary({
  currentMemberId,
  from,
  to,
}: {
  readonly currentMemberId: string;
  readonly from: string | null;
  readonly to: string | null;
}): Promise<WorkflowDashboardSummaryRecord> {
  const [summaryData, notificationResult] = await Promise.all([
    requestGraphQl<WorkflowDashboardSummaryQueryData>(
      `query WorkflowDashboardSummary($from: DateTime, $to: DateTime) {
        workflowDashboardSummary(from: $from, to: $to) {
          activeInstanceCount
          completedInstanceCount
          overdueTaskCount
          pendingTaskCount
          rejectedInstanceCount
          totalInstanceCount
        }
      }`,
      { from, to },
    ),
    listNotifications({
      includeRead: true,
      page: 1,
      pageSize: 1,
      recipientMemberId: currentMemberId,
    }),
  ]);

  return {
    ...summaryData.workflowDashboardSummary,
    unreadNotificationCount: notificationResult.unreadCount,
  };
}

function normalizeTaskRecords(
  tasks: readonly TaskRecord[],
): readonly TaskRecord[] {
  return tasks.map((task) => ({
    ...task,
    adhocDirectiveId: task.adhocDirectiveId ?? null,
    adhocOriginTaskId: task.adhocOriginTaskId ?? null,
    adhocType: task.adhocType ?? null,
    assignmentType: task.assignmentType ?? 'DIRECT_MEMBER',
    hasFillableFields: task.hasFillableFields ?? false,
    candidateMemberIds: task.candidateMemberIds ?? [],
    decisionPolicySnapshotJson:
      task.decisionPolicySnapshotJson ?? JSON.stringify({ type: 'SINGLE' }),
    isAdhoc: task.isAdhoc ?? false,
  }));
}

export async function listTaskDecisions(
  taskId: string,
): Promise<readonly TaskDecisionRecord[]> {
  const data = await requestGraphQl<TaskDecisionsQueryData>(
    `query TaskDecisions($taskId: String!) {
      taskDecisions(taskId: $taskId) {
        action
        comment
        decidedAt
        decidedByMemberId
        id
        returnToNodeId
        signatureId
        taskId
        transferToMemberId
      }
    }`,
    { taskId },
  );

  return data.taskDecisions;
}

/**
 * The decisions of several tasks in one read, oldest first; match them to
 * their task by `taskId`. A task of a case the viewer may not open is left
 * out.
 */
export async function listTaskDecisionsByTaskIds(
  taskIds: readonly string[],
): Promise<readonly TaskDecisionRecord[]> {
  return readInChunks(
    taskIds,
    async (chunk) =>
      (
        await requestGraphQl<TaskDecisionsByTaskIdsQueryData>(
          `query TaskDecisionsByTaskIds($taskIds: [String!]!) {
      taskDecisionsByTaskIds(taskIds: $taskIds) {
        action
        comment
        decidedAt
        decidedByMemberId
        id
        returnToNodeId
        signatureId
        taskId
        transferToMemberId
      }
    }`,
          { taskIds: chunk },
        )
      ).taskDecisionsByTaskIds,
  );
}

export async function listAttachments(
  instanceId: string,
): Promise<readonly AttachmentRecord[]> {
  const data = await requestGraphQl<AttachmentsQueryData>(
    `query InstanceAttachments($instanceId: String!) {
      attachments(instanceId: $instanceId) {
        checksumSha256
        createdAt
        filename
        formFieldPath
        id
        instanceId
        mimeType
        note
        sizeBytes
        source
        storageKey
        storageProvider
        taskId
        uploaderMemberId
      }
    }`,
    { instanceId },
  );

  return data.attachments ?? [];
}

export async function uploadAttachment({
  file,
  formFieldPath,
  instanceId = null,
  taskId = null,
}: {
  readonly file: File;
  readonly formFieldPath: string;
  /** Set with `taskId` when an approver uploads into an approver-filled field. */
  readonly instanceId?: string | null;
  readonly taskId?: string | null;
}): Promise<AttachmentRecord> {
  const streamBaseUrl = readAttachmentUploadBaseUrl();

  if (streamBaseUrl !== null) {
    return postAttachmentStream(streamBaseUrl, 'upload', file, {
      formFieldPath,
      instanceId,
      taskId,
    });
  }

  const contentBase64 = await readFileBase64(file);
  const checksumSha256 = await hashFileSha256(file);
  const data = await requestGraphQl<UploadAttachmentMutationData>(
    `mutation UploadAttachment($input: UploadAttachmentInput!) {
      uploadAttachment(input: $input) {
        checksumSha256
        createdAt
        filename
        formFieldPath
        id
        instanceId
        mimeType
        note
        sizeBytes
        source
        storageKey
        storageProvider
        taskId
        uploaderMemberId
      }
    }`,
    {
      input: {
        checksumSha256,
        contentBase64,
        filename: file.name,
        formFieldPath,
        instanceId,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        taskId,
      },
    },
  );

  return data.uploadAttachment;
}

export async function supplementInstanceAttachment({
  file,
  instanceId,
  note,
}: {
  readonly file: File;
  readonly instanceId: string;
  readonly note?: string | null;
}): Promise<AttachmentRecord> {
  const trimmedNote = note?.trim();

  const streamBaseUrl = readAttachmentUploadBaseUrl();

  if (streamBaseUrl !== null) {
    return postAttachmentStream(streamBaseUrl, 'supplement', file, {
      instanceId,
      note: trimmedNote ? trimmedNote : null,
    });
  }

  const contentBase64 = await readFileBase64(file);
  const checksumSha256 = await hashFileSha256(file);
  const data = await requestGraphQl<SupplementInstanceAttachmentMutationData>(
    `mutation SupplementInstanceAttachment($input: SupplementInstanceAttachmentInput!) {
      supplementInstanceAttachment(input: $input) {
        checksumSha256
        createdAt
        filename
        formFieldPath
        id
        instanceId
        mimeType
        note
        sizeBytes
        source
        storageKey
        storageProvider
        taskId
        uploaderMemberId
      }
    }`,
    {
      input: {
        checksumSha256,
        contentBase64,
        filename: file.name,
        instanceId,
        mimeType: file.type || 'application/octet-stream',
        note: trimmedNote ? trimmedNote : null,
        sizeBytes: file.size,
      },
    },
  );

  return data.supplementInstanceAttachment;
}

export type BPMAttachmentUploadErrorCode =
  | 'ATTACHMENT_TOO_LARGE'
  | 'CONFLICT'
  | 'FORBIDDEN'
  | 'NETWORK_ERROR'
  | 'NOT_FOUND'
  | 'UNAUTHENTICATED'
  | 'UPLOAD_FAILED';

/**
 * A streaming attachment upload that did not store the file (ADR 31 §3.2).
 * `code` is the stable part to branch on (`readRequestErrorCode` reads it too);
 * `message` is shown to people. `status` is the HTTP status, or `null` when
 * the request never got an answer. `maxBytes` is the size limit when the
 * refusal was about size and the limit is known, otherwise `null`.
 */
export class BPMAttachmentUploadError extends Error {
  readonly code: BPMAttachmentUploadErrorCode;
  readonly maxBytes: number | null;
  readonly status: number | null;

  constructor(
    code: BPMAttachmentUploadErrorCode,
    message: string,
    status: number | null,
    maxBytes: number | null = null,
  ) {
    super(message);
    this.name = 'BPMAttachmentUploadError';
    this.code = code;
    this.maxBytes = maxBytes;
    this.status = status;
  }
}

/** A size limit as people read it: `10 MB`, `1.5 MB` (ADR 31 §3.2). */
export function formatAttachmentSizeLimit(maxBytes: number): string {
  const megabytes = maxBytes / (1024 * 1024);

  return `${Number.isInteger(megabytes) ? megabytes : Math.round(megabytes * 10) / 10} MB`;
}

/** The text a size refusal shows: 「檔案超過 {N} MB 上限」 (ADR 31 §3.2). */
export function formatAttachmentTooLargeMessage(
  maxBytes: number | null,
): string {
  return maxBytes === null
    ? '檔案超過系統上限'
    : `檔案超過 ${formatAttachmentSizeLimit(maxBytes)} 上限`;
}

type AttachmentStreamKind = 'supplement' | 'upload';

// The `media type` shape the server accepts (ADR 31 §1.2); anything else,
// such as `text/plain;charset=utf-8`, is sent as a plain byte stream.
const ATTACHMENT_MIME_TYPE_PATTERN =
  /^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/;

async function postAttachmentStream(
  baseUrl: string,
  kind: AttachmentStreamKind,
  file: File,
  fields: Readonly<Record<string, string | null>>,
): Promise<AttachmentRecord> {
  const maxBytes = readAttachmentUploadMaxBytes();

  // `maxBytes` is null when the host did not say; the server then decides.
  if (maxBytes !== null && file.size > maxBytes) {
    throw new BPMAttachmentUploadError(
      'ATTACHMENT_TOO_LARGE',
      formatAttachmentTooLargeMessage(maxBytes),
      null,
      maxBytes,
    );
  }

  const metadata = {
    ...fields,
    filename: file.name,
    mimeType:
      file.type.length <= 255 && ATTACHMENT_MIME_TYPE_PATTERN.test(file.type)
        ? file.type
        : 'application/octet-stream',
    sizeBytes: file.size,
  };
  let response: Response;

  try {
    response = await resolveBPMFetch()(`${baseUrl}/${kind}`, {
      body: file,
      credentials: 'include',
      headers: {
        ...readBPMConfiguredHeaders(),
        'Content-Type': 'application/octet-stream',
        'X-BPM-Attachment': encodeBase64UrlJson(metadata),
      },
      method: 'POST',
    });
  } catch {
    throw new BPMAttachmentUploadError(
      'NETWORK_ERROR',
      '連線中斷，檔案未上傳',
      null,
    );
  }

  if (response.ok) {
    try {
      return (await response.json()) as AttachmentRecord;
    } catch {
      throw new BPMAttachmentUploadError(
        'UPLOAD_FAILED',
        '上傳失敗',
        response.status,
      );
    }
  }

  throw await readAttachmentStreamError(response, maxBytes);
}

async function readAttachmentStreamError(
  response: Response,
  maxBytes: number | null,
): Promise<BPMAttachmentUploadError> {
  const status = response.status;

  switch (status) {
    case 413:
      return new BPMAttachmentUploadError(
        'ATTACHMENT_TOO_LARGE',
        formatAttachmentTooLargeMessage(maxBytes),
        status,
        maxBytes,
      );
    case 401:
      return new BPMAttachmentUploadError(
        'UNAUTHENTICATED',
        '登入已逾時，請重新登入',
        status,
      );
    case 403:
      return new BPMAttachmentUploadError(
        'FORBIDDEN',
        (await readResponseMessage(response)) ?? '沒有權限上傳到這張單',
        status,
      );
    case 404:
      return new BPMAttachmentUploadError(
        'NOT_FOUND',
        (await readResponseMessage(response)) ?? '找不到這張單',
        status,
      );
    case 409:
      return new BPMAttachmentUploadError(
        'CONFLICT',
        (await readResponseMessage(response)) ?? '這張單目前不能補附件',
        status,
      );
    default:
      return new BPMAttachmentUploadError(
        'UPLOAD_FAILED',
        (await readResponseMessage(response)) ?? '上傳失敗',
        status,
      );
  }
}

// The host's exception filter decides the body's shape, so `message` is only
// used when it is a non-empty string; the status code decides the error code.
async function readResponseMessage(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as unknown;
    const message =
      typeof body === 'object' && body !== null
        ? (body as Readonly<{ message?: unknown }>).message
        : undefined;

    return typeof message === 'string' && message.length > 0 ? message : null;
  } catch {
    return null;
  }
}

// base64url of the UTF-8 JSON, without padding: an HTTP header holds ASCII only.
function encodeBase64UrlJson(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const binary = Array.from(bytes, (byte): string =>
    String.fromCharCode(byte),
  ).join('');

  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function readAttachmentDownloadUrl({
  id,
}: {
  readonly id: string;
}): Promise<string> {
  const data = await requestGraphQl<AttachmentDownloadUrlQueryData>(
    `query AttachmentDownloadUrl($id: String!) {
      attachmentDownloadUrl(id: $id)
    }`,
    { id },
  );

  return data.attachmentDownloadUrl;
}

export async function readAttachmentPreviewUrl({
  id,
}: {
  readonly id: string;
}): Promise<string> {
  const data = await requestGraphQl<AttachmentPreviewUrlQueryData>(
    `query AttachmentPreviewUrl($id: String!) {
      attachmentPreviewUrl(id: $id)
    }`,
    { id },
  );

  return data.attachmentPreviewUrl;
}

export async function readInstanceSignatures(instanceId: string): Promise<{
  readonly signatures: readonly SignatureRecord[];
  readonly verification: SignatureVerificationRecord;
}> {
  const data = await requestGraphQl<SignaturesQueryData>(
    `query InstanceSignatures($instanceId: String!) {
      signatures(instanceId: $instanceId) {
        algorithm
        id
        instanceId
        keyVersion
        previousSignatureHash
        signature
        signedAt
        signedPayloadHash
        signedPayloadJson
        signerMemberId
        taskId
        timestampTokenBase64
      }
      verifySignatureChain(instanceId: $instanceId) {
        checkedCount
        errors
        instanceId
        valid
      }
    }`,
    { instanceId },
  );

  return {
    signatures: data.signatures ?? [],
    verification: data.verifySignatureChain ?? {
      checkedCount: 0,
      errors: [],
      instanceId,
      valid: true,
    },
  };
}

export async function resolveMemberProfiles(
  memberIds: readonly string[],
): Promise<readonly MemberProfileRecord[]> {
  if (memberIds.length === 0) {
    return [];
  }

  const data = await requestGraphQl<MembersQueryData>(
    `query InstanceMembers($memberIds: [String!]!) {
      members(memberIds: $memberIds) {
        email
        memberId
        name
      }
    }`,
    { memberIds },
  );

  return data.members;
}

export async function searchMembers(
  searchText: string,
): Promise<readonly MemberProfileRecord[]> {
  const data = await requestGraphQl<SearchMembersQueryData>(
    `query SearchMembers($searchText: String!) {
      searchMembers(searchText: $searchText) {
        email
        memberId
        name
      }
    }`,
    { searchText },
  );

  return data.searchMembers;
}

interface AdhocTargetCandidatesQueryData {
  readonly adhocTargetCandidates: AdhocTargetCandidateListRecord;
}

/**
 * Expands an org unit (optionally with its sub-units) or a position into the
 * people an approver could add as ad-hoc signers on the given task. Give
 * exactly one of `orgUnitId` and `positionId`; `includeDescendants` only
 * applies to `orgUnitId`. The server drops the caller, inactive members and
 * members the host does not offer in pickers, and refuses (HTTP 403) callers
 * who may not add signers on `taskId`.
 *
 * A host without a member directory answers `member directory is not
 * available`. The GraphQL transport does not expose HTTP status codes, so
 * callers that need to tell that case apart read the error message.
 */
export async function listAdhocTargetCandidates({
  includeDescendants,
  orgUnitId,
  positionId,
  taskId,
}: {
  readonly includeDescendants?: boolean;
  readonly orgUnitId?: string;
  readonly positionId?: string;
  readonly taskId: string;
}): Promise<AdhocTargetCandidateListRecord> {
  const data = await requestGraphQl<AdhocTargetCandidatesQueryData>(
    `query AdhocTargetCandidates($taskId: ID!, $orgUnitId: ID, $positionId: ID, $includeDescendants: Boolean) {
      adhocTargetCandidates(taskId: $taskId, orgUnitId: $orgUnitId, positionId: $positionId, includeDescendants: $includeDescendants) {
        limit
        members {
          memberId
          name
          orgUnitName
          positionName
        }
        truncated
      }
    }`,
    {
      includeDescendants: includeDescendants ?? null,
      orgUnitId: orgUnitId ?? null,
      positionId: positionId ?? null,
      taskId,
    },
  );

  return data.adhocTargetCandidates;
}

interface AdhocTargetPositionOptionsQueryData {
  readonly adhocTargetPositionOptions: readonly AdhocTargetPositionOptionRecord[];
}

/**
 * Searches the positions somebody holds today, for the add-signer dialog's
 * position lookup on the given task. `searchText` matches the position code or
 * name; a blank one lists the first positions (highest level first). The
 * server returns 20 by default (`limit` raises that to at most 50) and refuses
 * (HTTP 403) callers who may not add signers on `taskId`. Pair the chosen
 * position's `id` with {@link listAdhocTargetCandidates} to expand it into
 * people. A listed position can still expand to nobody (its only holder may be
 * the caller or deactivated).
 */
export async function searchAdhocTargetPositionOptions({
  limit,
  searchText,
  taskId,
}: {
  readonly limit?: number;
  readonly searchText: string;
  readonly taskId: string;
}): Promise<readonly AdhocTargetPositionOptionRecord[]> {
  const data = await requestGraphQl<AdhocTargetPositionOptionsQueryData>(
    `query AdhocTargetPositionOptions($taskId: ID!, $searchText: String, $limit: Int) {
      adhocTargetPositionOptions(taskId: $taskId, searchText: $searchText, limit: $limit) {
        code
        id
        name
      }
    }`,
    { limit: limit ?? null, searchText, taskId },
  );

  return data.adhocTargetPositionOptions;
}

export async function listMemberDirectoryPage({
  page,
  pageSize,
  searchText = '',
}: {
  readonly page: number;
  readonly pageSize: number;
  readonly searchText?: string;
}): Promise<MemberDirectoryPage> {
  const data = await requestGraphQl<MemberDirectoryPageQueryData>(
    `query MemberDirectoryPage($page: Int, $pageSize: Int, $searchText: String!) {
      searchMembers(page: $page, pageSize: $pageSize, searchText: $searchText) {
        email
        memberId
        name
      }
      memberCount(searchText: $searchText)
    }`,
    { page, pageSize, searchText },
  );

  return {
    members: data.searchMembers,
    totalCount: data.memberCount,
  };
}

export async function listDelegationRules({
  includeInactive = true,
  principalMemberId = null,
}: {
  readonly includeInactive?: boolean;
  readonly principalMemberId?: string | null;
} = {}): Promise<readonly DelegationRuleRecord[]> {
  const data = await requestGraphQl<DelegationRulesQueryData>(
    `query DelegationRules($includeInactive: Boolean, $principalMemberId: String) {
      delegationRules(
        includeInactive: $includeInactive
        principalMemberId: $principalMemberId
      ) {
        agentMemberId
        createdAt
        createdByMemberId
        endAt
        id
        principalMemberId
        priority
        requiresConfirmation
        revokedAt
        revokedByMemberId
        scopeConditionCel
        scopeConditionDialect
        scopeTemplateIds
        scopeType
        startAt
        status
        updatedAt
      }
    }`,
    { includeInactive, principalMemberId },
  );

  return data.delegationRules;
}

export async function listDelegationRulesPage({
  agentMemberId = null,
  includeInactive = true,
  page = 1,
  pageSize = 10,
  principalMemberId = null,
  scopeType = null,
  status = null,
}: {
  readonly agentMemberId?: string | null;
  readonly includeInactive?: boolean;
  readonly page?: number;
  readonly pageSize?: number;
  readonly principalMemberId?: string | null;
  readonly scopeType?: DelegationScopeType | null;
  readonly status?: DelegationRuleStatus | null;
} = {}): Promise<{
  readonly rules: readonly DelegationRuleRecord[];
  readonly totalCount: number;
}> {
  const data = await requestGraphQl<DelegationRulesPageQueryData>(
    `query DelegationRulesPage(
      $includeInactive: Boolean
      $page: Int
      $pageSize: Int
      $principalMemberId: String
      $agentMemberId: String
      $scopeType: DelegationScopeType
      $status: DelegationRuleStatus
    ) {
      delegationRules(
        agentMemberId: $agentMemberId
        includeInactive: $includeInactive
        page: $page
        pageSize: $pageSize
        principalMemberId: $principalMemberId
        scopeType: $scopeType
        status: $status
      ) {
        agentMemberId
        createdAt
        createdByMemberId
        endAt
        id
        principalMemberId
        priority
        requiresConfirmation
        revokedAt
        revokedByMemberId
        scopeConditionCel
        scopeConditionDialect
        scopeTemplateIds
        scopeType
        startAt
        status
        updatedAt
      }
      delegationRuleCount(
        agentMemberId: $agentMemberId
        includeInactive: $includeInactive
        principalMemberId: $principalMemberId
        scopeType: $scopeType
        status: $status
      )
    }`,
    {
      agentMemberId,
      includeInactive,
      page,
      pageSize,
      principalMemberId,
      scopeType,
      status,
    },
  );

  return {
    rules: data.delegationRules,
    totalCount: data.delegationRuleCount,
  };
}

export async function createDelegationRule(input: {
  readonly agentMemberId: string;
  readonly createdByMemberId: string | null;
  readonly endAt: string | null;
  readonly principalMemberId: string;
  readonly priority: number;
  readonly requiresConfirmation: boolean;
  readonly scopeConditionCel: string | null;
  /**
   * The dialect of `scopeConditionCel`. Omitted, the backend stores
   * `cel-legacy`; the BPM views send `cel-v2` for new rules (ADR 22 §3.3).
   * Fixed once the rule exists.
   */
  readonly scopeConditionDialect?: WorkflowExpressionDialect;
  readonly scopeTemplateIds: readonly string[];
  readonly scopeType: DelegationScopeType;
  readonly startAt: string | null;
}): Promise<DelegationRuleRecord> {
  const data = await requestGraphQl<CreateDelegationRuleMutationData>(
    `mutation CreateDelegationRule($input: CreateDelegationRuleInput!) {
      createDelegationRule(input: $input) {
        agentMemberId
        createdAt
        createdByMemberId
        endAt
        id
        principalMemberId
        priority
        requiresConfirmation
        revokedAt
        revokedByMemberId
        scopeConditionCel
        scopeConditionDialect
        scopeTemplateIds
        scopeType
        startAt
        status
        updatedAt
      }
    }`,
    { input },
  );

  return data.createDelegationRule;
}

export async function revokeDelegationRule({
  id,
  revokedByMemberId,
}: {
  readonly id: string;
  readonly revokedByMemberId: string | null;
}): Promise<DelegationRuleRecord> {
  const data = await requestGraphQl<RevokeDelegationRuleMutationData>(
    `mutation RevokeDelegationRule($id: String!, $revokedByMemberId: String) {
      revokeDelegationRule(id: $id, revokedByMemberId: $revokedByMemberId) {
        agentMemberId
        createdAt
        createdByMemberId
        endAt
        id
        principalMemberId
        priority
        requiresConfirmation
        revokedAt
        revokedByMemberId
        scopeConditionCel
        scopeConditionDialect
        scopeTemplateIds
        scopeType
        startAt
        status
        updatedAt
      }
    }`,
    { id, revokedByMemberId },
  );

  return data.revokeDelegationRule;
}

/**
 * Lists in-app notifications newest first (ties broken by id).
 *
 * `beforeId` pages by keyset — pass the last id of the previous page — and
 * cannot be combined with `page > 1`. `changedSince` (ISO time) returns only
 * rows changed after it and then ignores `includeRead` / `includeArchived`, so
 * reads and archives are reported; use a watermark a few seconds before the
 * latest `updatedAt` seen and de-duplicate by `id`.
 */
export async function listNotifications({
  beforeId = null,
  changedSince = null,
  includeArchived = false,
  includeRead = true,
  page = 1,
  pageSize = 10,
  recipientMemberId,
}: {
  readonly beforeId?: string | null;
  readonly changedSince?: string | null;
  readonly includeArchived?: boolean;
  readonly includeRead?: boolean;
  readonly page?: number;
  readonly pageSize?: number;
  readonly recipientMemberId: string;
}): Promise<{
  readonly notifications: readonly NotificationRecord[];
  readonly totalCount: number;
  readonly unreadCount: number;
}> {
  const data = await requestGraphQl<NotificationsQueryData>(
    `query Notifications(
      $recipientMemberId: String!
      $includeRead: Boolean
      $includeArchived: Boolean
      $page: Int
      $pageSize: Int
      $beforeId: String
      $changedSince: DateTime
    ) {
      notifications(
        beforeId: $beforeId
        changedSince: $changedSince
        includeArchived: $includeArchived
        includeRead: $includeRead
        page: $page
        pageSize: $pageSize
        recipientMemberId: $recipientMemberId
      ) {
        actionable
        allowReject
        archivedAt
        attemptCount
        body
        channel
        createdAt
        deliveredAt
        deliveryError
        deliveryTarget
        id
        instanceId
        lastAttemptAt
        nextRetryAt
        payloadJson
        readAt
        recipientMemberId
        resolution
        resolvedAt
        sentAt
        silenced
        status
        taskId
        title
        type
        updatedAt
      }
      notificationCount(
        includeArchived: $includeArchived
        includeRead: $includeRead
        recipientMemberId: $recipientMemberId
      )
      unreadNotificationCount(recipientMemberId: $recipientMemberId)
    }`,
    {
      beforeId,
      changedSince,
      includeArchived,
      includeRead,
      page,
      pageSize,
      recipientMemberId,
    },
  );

  return {
    notifications: data.notifications,
    totalCount: data.notificationCount,
    unreadCount: data.unreadNotificationCount,
  };
}

export async function readUnreadNotificationCount(
  recipientMemberId: string,
): Promise<number> {
  const data = await requestGraphQl<{
    readonly unreadNotificationCount: number;
  }>(
    `query UnreadNotificationCount($recipientMemberId: String!) {
      unreadNotificationCount(recipientMemberId: $recipientMemberId)
    }`,
    { recipientMemberId },
  );

  return data.unreadNotificationCount;
}

export async function markNotificationRead({
  id,
  readerMemberId,
}: {
  readonly id: string;
  readonly readerMemberId: string;
}): Promise<Pick<NotificationRecord, 'id' | 'readAt' | 'status'>> {
  const data = await requestGraphQl<MarkNotificationReadMutationData>(
    `mutation MarkNotificationRead($id: String!, $readerMemberId: String) {
      markNotificationRead(id: $id, readerMemberId: $readerMemberId) {
        id
        readAt
        status
      }
    }`,
    { id, readerMemberId },
  );

  return data.markNotificationRead;
}

/**
 * Cheap change probe for the signed-in member: re-read the list only when
 * `latestUpdatedAt` or `unreadCount` moved.
 */
export async function readNotificationSummary(): Promise<NotificationSummaryRecord> {
  const data = await requestGraphQl<{
    readonly notificationSummary: NotificationSummaryRecord;
  }>(
    `query NotificationSummary {
      notificationSummary {
        latestUpdatedAt
        unreadCount
      }
    }`,
    {},
  );

  return data.notificationSummary;
}

/**
 * Marks several of the signed-in member's in-app notifications read in one
 * atomic update. Resolves to the ids that actually changed; already-read,
 * unknown or foreign ids are skipped. At most 500 ids per call.
 */
export async function markNotificationsRead({
  ids,
}: {
  readonly ids: readonly string[];
}): Promise<readonly string[]> {
  const data = await requestGraphQl<{
    readonly markNotificationsRead: readonly string[];
  }>(
    `mutation MarkNotificationsRead($ids: [String!]!) {
      markNotificationsRead(ids: $ids)
    }`,
    { ids },
  );

  return data.markNotificationsRead;
}

export async function markAllNotificationsRead({
  recipientMemberId,
}: {
  readonly recipientMemberId: string;
}): Promise<number> {
  const data = await requestGraphQl<{
    readonly markAllNotificationsRead: number;
  }>(
    `mutation MarkAllNotificationsRead($recipientMemberId: String) {
      markAllNotificationsRead(recipientMemberId: $recipientMemberId)
    }`,
    { recipientMemberId },
  );

  return data.markAllNotificationsRead;
}

export async function archiveNotifications({
  ids,
}: {
  readonly ids: readonly string[];
}): Promise<number> {
  const data = await requestGraphQl<{
    readonly archiveNotifications: number;
  }>(
    `mutation ArchiveNotifications($ids: [String!]!) {
      archiveNotifications(ids: $ids)
    }`,
    { ids },
  );

  return data.archiveNotifications;
}

export async function unarchiveNotifications({
  ids,
}: {
  readonly ids: readonly string[];
}): Promise<number> {
  const data = await requestGraphQl<{
    readonly unarchiveNotifications: number;
  }>(
    `mutation UnarchiveNotifications($ids: [String!]!) {
      unarchiveNotifications(ids: $ids)
    }`,
    { ids },
  );

  return data.unarchiveNotifications;
}

export async function readNotificationPreference(
  memberId: string,
): Promise<NotificationPreferenceRecord> {
  const data = await requestGraphQl<NotificationPreferenceQueryData>(
    `query NotificationPreference($memberId: String!) {
      notificationPreference(memberId: $memberId) {
        emailDigestMode
        emailEnabled
        inAppEnabled
        memberId
        quietHoursEnd
        quietHoursStart
        updatedAt
      }
    }`,
    { memberId },
  );

  return data.notificationPreference;
}

/**
 * Whether the API host sends notification emails. Rejects on an API older than
 * the query.
 */
export async function readNotificationEmailEnabled(): Promise<boolean> {
  const data = await requestGraphQl<{
    readonly notificationEmailEnabled: boolean;
  }>(
    `query NotificationEmailEnabled {
      notificationEmailEnabled
    }`,
  );

  return data.notificationEmailEnabled;
}

export async function updateNotificationPreference(input: {
  readonly emailDigestMode: NotificationDigestMode;
  readonly emailEnabled: boolean;
  readonly inAppEnabled: boolean;
  readonly memberId: string;
  readonly quietHoursEnd: string | null;
  readonly quietHoursStart: string | null;
}): Promise<NotificationPreferenceRecord> {
  const data = await requestGraphQl<UpdateNotificationPreferenceMutationData>(
    `mutation UpdateNotificationPreference($input: UpdateNotificationPreferenceInput!) {
        updateNotificationPreference(input: $input) {
          emailDigestMode
          emailEnabled
          inAppEnabled
          memberId
          quietHoursEnd
          quietHoursStart
          updatedAt
        }
      }`,
    { input },
  );

  return data.updateNotificationPreference;
}

export async function submitApprovalInstance({
  formData,
  initiatorMemberId,
  initiatorOrgUnitScopeIds,
  templateId,
  title,
}: {
  readonly formData: Readonly<Record<string, unknown>>;
  readonly initiatorMemberId: string;
  /**
   * Limits which of the initiator's memberships the case uses to find
   * managers: only those in one of these organisation units, below one, or in a unit above
   * one (the line a manager walk climbs), so other branches and trees drop out.
   * For someone who belongs to more than one organisation tree. Left out of the
   * input when absent or `null`, so an older server that does not know the
   * field is unaffected. An empty list is sent as is and the server refuses
   * it (400): a scope worked out as empty by mistake must not file an
   * unscoped case.
   */
  readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
  readonly templateId: string;
  readonly title: string | null;
}): Promise<string> {
  const data = await requestGraphQl<SubmitApprovalInstanceMutationData>(
    `mutation SubmitApprovalInstance($input: SubmitApprovalInstanceInput!) {
      submitApprovalInstance(input: $input) {
        id
      }
    }`,
    {
      input: {
        formDataJson: JSON.stringify(formData),
        initiatorMemberId,
        initiatorMetadataSnapshotJson: null,
        ...(initiatorOrgUnitScopeIds
          ? { initiatorOrgUnitScopeIds: [...initiatorOrgUnitScopeIds] }
          : {}),
        templateId,
        title,
      },
    },
  );

  return data.submitApprovalInstance.id;
}

export async function decideTask({
  action,
  comment,
  decidedByMemberId,
  fill = null,
  returnToNodeId = null,
  taskId,
  transferToMemberId = null,
}: {
  readonly action: TaskDecisionAction;
  readonly comment: string | null;
  readonly decidedByMemberId: string;
  /**
   * Approver-filled form data and the fingerprint it was filled against; the
   * two travel together. Sent only when `formData` has at least one key, so
   * an ordinary decision never carries them (and an older server that does
   * not know the fields is unaffected).
   */
  readonly fill?: {
    readonly expectedFormDataFingerprint: string;
    readonly formData: Readonly<Record<string, unknown>>;
  } | null;
  readonly returnToNodeId?: string | null;
  readonly taskId: string;
  readonly transferToMemberId?: string | null;
}): Promise<TaskDecisionRecord> {
  const data = await requestGraphQl<DecideTaskMutationData>(
    `mutation DecideTask($input: DecideTaskInput!) {
      decideTask(input: $input) {
        action
        comment
        decidedAt
        decidedByMemberId
        id
        returnToNodeId
        signatureId
        taskId
        transferToMemberId
      }
    }`,
    {
      input: {
        action,
        comment,
        decidedByMemberId,
        ...(fill !== null && Object.keys(fill.formData).length > 0
          ? {
              expectedFormDataFingerprint: fill.expectedFormDataFingerprint,
              formDataJson: JSON.stringify(fill.formData),
            }
          : {}),
        returnToNodeId,
        taskId,
        transferToMemberId,
      },
    },
  );

  return data.decideTask;
}

/**
 * Administrator: the open tasks a member holds on running instances.
 */
export async function listMemberOpenTasks(
  memberId: string,
): Promise<readonly MemberOpenTaskRecord[]> {
  const data = await requestGraphQl<MemberOpenTasksQueryData>(
    `query MemberOpenTasks($memberId: ID!) {
      memberOpenTasks(memberId: $memberId) {
        businessKey
        candidateStatus
        createdAt
        decisionPolicyType
        instanceId
        instanceTitle
        memberRole
        nodeId
        nodeLabel
        slaDueAt
        taskId
        templateId
        templateName
      }
    }`,
    { memberId },
  );

  return data.memberOpenTasks;
}

/**
 * Administrator: deactivated members who still hold open tasks. Always empty
 * when the host member resolver cannot tell who is deactivated.
 */
export async function listInactiveMembersWithOpenTasks(): Promise<
  readonly InactiveMemberWithOpenTasksRecord[]
> {
  const data = await requestGraphQl<InactiveMembersWithOpenTasksQueryData>(
    `query InactiveMembersWithOpenTasks {
      inactiveMembersWithOpenTasks {
        email
        memberId
        name
        openTaskCount
      }
    }`,
  );

  return data.inactiveMembersWithOpenTasks;
}

/** One page of {@link listStuckApprovalInstancesPage}. */
export interface StuckApprovalInstancesPage {
  readonly instances: readonly StuckApprovalInstanceRecord[];
  readonly totalCount: number;
}

/**
 * Administrator: one page of the running or returned instances that could not
 * move on and still cannot, newest failure first, one row each, with the total
 * across every page. The server defaults to page 1 of 20 and caps a page at 100.
 */
export async function listStuckApprovalInstancesPage({
  page,
  pageSize,
}: {
  readonly page: number;
  readonly pageSize: number;
}): Promise<StuckApprovalInstancesPage> {
  const data = await requestGraphQl<StuckApprovalInstancesQueryData>(
    `query StuckApprovalInstancesPage($page: Int, $pageSize: Int) {
      stuckApprovalInstances(page: $page, pageSize: $pageSize) {
        automatic
        failedActorMemberId
        failedAt
        initiatorMemberId
        instanceId
        instanceTitle
        kind
        message
        nodeId
        nodeLabel
        pendingActorMemberIds
        taskId
        templateId
        templateName
      }
      stuckApprovalInstanceCount
    }`,
    { page, pageSize },
  );

  return {
    instances: data.stuckApprovalInstances,
    totalCount: data.stuckApprovalInstanceCount,
  };
}

const TASK_REASSIGNMENT_RESULT_SELECTION = `
  errorCode
  instanceId
  message
  nodeId
  outcome
  taskId
`;

/**
 * Administrator: moves one open seat of a task to another member, in place.
 * With `dryRun` the outcome is reported and nothing is written. A refused
 * reassignment (not dry-run) rejects with the error code in the message.
 */
export async function reassignTask({
  dryRun = false,
  fromMemberId,
  reason,
  taskId,
  toMemberId,
}: {
  readonly dryRun?: boolean;
  readonly fromMemberId: string;
  readonly reason: string;
  readonly taskId: string;
  readonly toMemberId: string;
}): Promise<TaskReassignmentResultRecord> {
  const data = await requestGraphQl<ReassignTaskMutationData>(
    `mutation ReassignTask($input: ReassignTaskInput!) {
      reassignTask(input: $input) {
        ${TASK_REASSIGNMENT_RESULT_SELECTION}
      }
    }`,
    {
      input: { dryRun, fromMemberId, reason, taskId, toMemberId },
    },
  );

  return data.reassignTask;
}

/**
 * Administrator: moves the open tasks `fromMemberId` holds (all of them, or
 * only `taskIds`) to `toMemberId`, one result per task. A refused task does not stop the others. Pass
 * `taskIds` to move only those tasks; leave it out for every open task.
 */
export async function reassignMemberTasks({
  dryRun = false,
  fromMemberId,
  reason,
  taskIds,
  toMemberId,
}: {
  readonly dryRun?: boolean;
  readonly fromMemberId: string;
  readonly reason: string;
  readonly taskIds?: readonly string[];
  readonly toMemberId: string;
}): Promise<readonly TaskReassignmentResultRecord[]> {
  const data = await requestGraphQl<ReassignMemberTasksMutationData>(
    `mutation ReassignMemberTasks($input: ReassignMemberTasksInput!) {
      reassignMemberTasks(input: $input) {
        ${TASK_REASSIGNMENT_RESULT_SELECTION}
      }
    }`,
    {
      input: {
        dryRun,
        fromMemberId,
        reason,
        ...(taskIds !== undefined ? { taskIds } : {}),
        toMemberId,
      },
    },
  );

  return data.reassignMemberTasks;
}

export async function cancelApprovalInstance({
  cancelledByMemberId,
  comment,
  instanceId,
}: {
  readonly cancelledByMemberId: string;
  readonly comment: string | null;
  readonly instanceId: string;
}): Promise<void> {
  await requestGraphQl<CancelApprovalInstanceMutationData>(
    `mutation CancelApprovalInstance($input: CancelApprovalInstanceInput!) {
      cancelApprovalInstance(input: $input) {
        id
        state
      }
    }`,
    {
      input: {
        cancelledByMemberId,
        comment,
        instanceId,
      },
    },
  );
}

/**
 * Takes back the approval the signed-in member gave on `taskId`: the next
 * stage's open task is cancelled and the member gets a new task on the stage
 * they approved. Resolves with nothing; reload the instance to see the new
 * task. A refusal rejects with an error whose code
 * (`readRequestErrorCode`) is one of `SIGNER_RECALL_ERROR_CODES`.
 */
export async function recallTaskApproval({
  comment,
  taskId,
}: {
  readonly comment?: string | null;
  readonly taskId: string;
}): Promise<void> {
  const trimmedComment = comment?.trim();

  await requestGraphQl<RecallTaskApprovalMutationData>(
    `mutation RecallTaskApproval($input: RecallTaskApprovalInput!) {
      recallTaskApproval(input: $input) {
        id
      }
    }`,
    {
      input: {
        // Left out when blank, so a server that takes no comment is not sent one.
        ...(trimmedComment ? { comment: trimmedComment } : {}),
        taskId,
      },
    },
  );
}

/**
 * The id of the task whose approval the signed-in member could take back
 * right now, or `null` (also while the host has signer recall off). A
 * separate query rather than a field of {@link readApprovalInstance}: a server
 * that does not know it would fail the whole instance page.
 */
export async function readRecallableTaskId(
  instanceId: string,
): Promise<string | null> {
  const data = await requestGraphQl<RecallableTaskIdQueryData>(
    `query RecallableTaskId($instanceId: String!) {
      recallableTaskId(instanceId: $instanceId)
    }`,
    { instanceId },
  );

  return data.recallableTaskId ?? null;
}

/**
 * The signed-in initiator takes `instanceId` back while nobody has acted on it
 * since it was last submitted: its open tasks are cancelled and it becomes
 * RETURNED, to be changed and resubmitted. Resolves with nothing; reload the
 * instance. A refusal rejects with an error whose code
 * (`readRequestErrorCode`) is one of `INITIATOR_RECALL_ERROR_CODES`.
 */
export async function recallApprovalInstance({
  comment,
  instanceId,
}: {
  readonly comment?: string | null;
  readonly instanceId: string;
}): Promise<void> {
  const trimmedComment = comment?.trim();

  await requestGraphQl<RecallApprovalInstanceMutationData>(
    `mutation RecallApprovalInstance($input: RecallApprovalInstanceInput!) {
      recallApprovalInstance(input: $input) {
        id
        state
      }
    }`,
    {
      input: {
        // Left out when blank, so the record shows no empty reason.
        ...(trimmedComment ? { comment: trimmedComment } : {}),
        instanceId,
      },
    },
  );
}

/**
 * Whether the signed-in member could take `instanceId` back right now with
 * {@link recallApprovalInstance}. A separate query rather than a field of
 * {@link readApprovalInstance}, for the same reason as
 * {@link readRecallableTaskId}: a server that does not know it would fail the
 * whole instance page. Callers treat a failure as `false`.
 */
export async function readCanRecallApprovalInstance(
  instanceId: string,
): Promise<boolean> {
  const data = await requestGraphQl<CanRecallApprovalInstanceQueryData>(
    `query CanRecallApprovalInstance($instanceId: String!) {
      canRecallApprovalInstance(instanceId: $instanceId)
    }`,
    { instanceId },
  );

  return data.canRecallApprovalInstance === true;
}

/**
 * The organisation units `instanceId` was submitted with in
 * `initiatorOrgUnitScopeIds` (the scope its manager lookups were limited to),
 * or `null` when it was submitted without one. A separate query rather than a
 * field of `readApprovalInstance`, so a client upgraded ahead of its server
 * keeps the instance page working: a server that predates the field rejects
 * only this query, and callers treat a failure as `null`.
 */
export async function readApprovalInstanceOrgUnitScope(
  instanceId: string,
): Promise<readonly string[] | null> {
  const data = await requestGraphQl<ApprovalInstanceOrgUnitScopeQueryData>(
    `query ApprovalInstanceOrgUnitScope($id: String!) {
      approvalInstance(id: $id) {
        initiatorOrgUnitScopeIds
      }
    }`,
    { id: instanceId },
  );
  const scopeIds = data.approvalInstance?.initiatorOrgUnitScopeIds;

  return scopeIds?.length ? scopeIds : null;
}

/**
 * Administrator: ends someone else's running or returned instance. The reason
 * is required; the initiator is sent it as an in-app notification.
 */
export async function adminCancelApprovalInstance({
  instanceId,
  reason,
}: {
  readonly instanceId: string;
  readonly reason: string;
}): Promise<void> {
  await requestGraphQl<AdminCancelApprovalInstanceMutationData>(
    `mutation AdminCancelApprovalInstance($input: AdminCancelApprovalInstanceInput!) {
      adminCancelApprovalInstance(input: $input) {
        id
        state
      }
    }`,
    {
      input: {
        instanceId,
        reason,
      },
    },
  );
}

export async function resubmitApprovalInstance({
  comment,
  formData,
  initiatorMemberId,
  instanceId,
  title,
}: {
  /** The applicant's note on what changed; blank means none. */
  readonly comment?: string | null;
  readonly formData: Readonly<Record<string, unknown>>;
  readonly initiatorMemberId: string;
  readonly instanceId: string;
  readonly title: string | null;
}): Promise<void> {
  const trimmedComment = comment?.trim();

  await requestGraphQl<ResubmitApprovalInstanceMutationData>(
    `mutation ResubmitApprovalInstance($input: ResubmitApprovalInstanceInput!) {
      resubmitApprovalInstance(input: $input) {
        id
        state
      }
    }`,
    {
      input: {
        // Left out when empty so the request stays valid against a server
        // that predates the field.
        ...(trimmedComment ? { comment: trimmedComment } : {}),
        formDataJson: JSON.stringify(formData),
        initiatorMemberId,
        instanceId,
        title,
      },
    },
  );
}

const ADHOC_DIRECTIVE_FIELDS = `
  channels
  comment
  consumedAt
  createdAt
  createdByMemberId
  id
  instanceId
  onReject
  originNodeId
  originTaskId
  status
  targetKind
  targetValueJson
  type
`;

const ADHOC_TASK_FIELDS = `
  adhocDirectiveId
  adhocOriginTaskId
  adhocType
  assigneeMemberId
  assignmentType
  candidateMemberIds
  openCandidateMemberIds
  completedAt
  createdAt
  decisionPolicySnapshotJson
  delegationChainJson
  hasFillableFields
  id
  instanceId
  isAdhoc
  nodeId
  nodeLabel
  openedAt
  originalAssigneeMemberId
  slaDueAt
  status
  tokenId
`;

interface RequestAdhocCountersignMutationData {
  readonly requestAdhocCountersign: AdhocDirectiveRecord;
}

interface RequestAdhocPreApprovalMutationData {
  readonly requestAdhocPreApproval: TaskRecord;
}

interface ConfigureAdhocStageNotificationMutationData {
  readonly configureAdhocStageNotification: AdhocDirectiveRecord;
}

interface ConfigureAdhocCompletionNotificationMutationData {
  readonly configureAdhocCompletionNotification: AdhocDirectiveRecord;
}

interface CancelAdhocDirectiveMutationData {
  readonly cancelAdhocDirective: AdhocDirectiveRecord;
}

interface AdhocDirectivesQueryData {
  readonly adhocDirectives: readonly AdhocDirectiveRecord[];
}

interface AdhocHeldMembersQueryData {
  readonly adhocDirectives?: readonly Pick<
    AdhocDirectiveRecord,
    'heldMemberId' | 'id'
  >[];
}

function buildAdhocTargetInput(
  target: AdhocTargetOptions,
): Readonly<Record<string, unknown>> {
  return {
    includeDescendants: target.includeDescendants ?? null,
    kind: target.kind,
    memberIds: target.memberIds ? [...target.memberIds] : null,
    orgUnitId: target.orgUnitId ?? null,
    positionId: target.positionId ?? null,
    webhookHeadersJson: target.webhookHeaders
      ? JSON.stringify(target.webhookHeaders)
      : null,
    webhookUrl: target.webhookUrl ?? null,
  };
}

/**
 * Ad-hoc countersign (臨時會簽): asks the given target to co-sign the NEXT
 * stage of this instance. When the next user task is created, a parallel
 * ad-hoc task is spawned for the target, and the flow only advances past
 * that stage once BOTH the original task and every countersign task are
 * approved. A countersigner's rejection rejects the whole instance.
 *
 * Only the current task's assignee/candidate may call this, and only on
 * nodes whose template sets `allowAddSigner: true`. Returns the recorded
 * directive (`PENDING` until the next user task consumes it; withdrawable
 * via {@link cancelAdhocDirective} while pending). Never alters the
 * workflow template.
 */
export async function requestAdhocCountersign({
  comment = null,
  target,
  taskId,
}: {
  readonly comment?: string | null;
  readonly target: AdhocTargetOptions;
  readonly taskId: string;
}): Promise<AdhocDirectiveRecord> {
  const data = await requestGraphQl<RequestAdhocCountersignMutationData>(
    `mutation RequestAdhocCountersign($taskId: ID!, $target: AdhocTargetInput!, $comment: String) {
      requestAdhocCountersign(taskId: $taskId, target: $target, comment: $comment) {
        ${ADHOC_DIRECTIVE_FIELDS}
      }
    }`,
    { comment, target: buildAdhocTargetInput(target), taskId },
  );

  return data.requestAdhocCountersign;
}

/**
 * Ad-hoc pre-approval (臨時加簽): immediately spawns a blocking ad-hoc task
 * for the given target on the CURRENT stage. Even after the original
 * approver approves, the flow stays on this stage until the pre-approver
 * also approves. `onReject` decides what happens when the pre-approver
 * rejects: `REJECT_INSTANCE` rejects the whole instance;
 * `RETURN_TO_ORIGIN` hands the decision back to the original approver
 * (re-opening their task if they had already approved).
 *
 * `holdRequester: true` lets the target sign first: until the pre-approval
 * ends the caller cannot act on the stage and it leaves their inbox; then it
 * is assigned to them again, with a new notification. Off by default, when
 * both can sign at the same time. The member on hold can take it back with
 * {@link cancelAdhocDirective}. The argument is sent only when `true`: a server
 * that predates it rejects that request and still accepts every other one.
 *
 * Only the current task's assignee/candidate may call this, and only on
 * nodes whose template sets `allowAddSigner: true`. Returns the spawned
 * ad-hoc task. Never alters the workflow template.
 */
export async function requestAdhocPreApproval({
  comment = null,
  holdRequester = false,
  onReject,
  target,
  taskId,
}: {
  readonly comment?: string | null;
  readonly holdRequester?: boolean;
  readonly onReject: AdhocPreApprovalRejectBehavior;
  readonly target: AdhocTargetOptions;
  readonly taskId: string;
}): Promise<TaskRecord> {
  // A server that predates the argument rejects a document that declares it.
  const holdDeclaration = holdRequester ? ', $holdRequester: Boolean' : '';
  const holdArgument = holdRequester ? ', holdRequester: $holdRequester' : '';
  const data = await requestGraphQl<RequestAdhocPreApprovalMutationData>(
    `mutation RequestAdhocPreApproval($taskId: ID!, $target: AdhocTargetInput!, $onReject: AdhocPreApprovalRejectBehavior!, $comment: String${holdDeclaration}) {
      requestAdhocPreApproval(taskId: $taskId, target: $target, onReject: $onReject, comment: $comment${holdArgument}) {
        ${ADHOC_TASK_FIELDS}
      }
    }`,
    {
      comment,
      ...(holdRequester ? { holdRequester } : {}),
      onReject,
      target: buildAdhocTargetInput(target),
      taskId,
    },
  );

  return data.requestAdhocPreApproval;
}

/**
 * Ad-hoc stage notification (臨時階段通知): notifies the target once the
 * CURRENT stage ends — regardless of outcome (approved, rejected, or
 * returned). Targets may be members, a position, an org unit, or a webhook
 * URL. `channels` defaults to in-app notification.
 *
 * Available to the current task's assignee/candidate on any user-task node
 * (no `allowAddSigner` requirement). Returns the recorded directive
 * (withdrawable via {@link cancelAdhocDirective} while pending). Never
 * alters the workflow template.
 */
export async function configureAdhocStageNotification({
  channels = null,
  target,
  taskId,
}: {
  readonly channels?: readonly NotificationChannel[] | null;
  readonly target: AdhocTargetOptions;
  readonly taskId: string;
}): Promise<AdhocDirectiveRecord> {
  const data =
    await requestGraphQl<ConfigureAdhocStageNotificationMutationData>(
      `mutation ConfigureAdhocStageNotification($taskId: ID!, $input: AdhocNotificationInput!) {
        configureAdhocStageNotification(taskId: $taskId, input: $input) {
          ${ADHOC_DIRECTIVE_FIELDS}
        }
      }`,
      {
        input: {
          channels: channels ? [...channels] : null,
          target: buildAdhocTargetInput(target),
        },
        taskId,
      },
    );

  return data.configureAdhocStageNotification;
}

/**
 * Ad-hoc completion notification (臨時完成通知): notifies the target once
 * the WHOLE instance reaches a terminal state (`APPROVED`, `REJECTED`, or
 * `CANCELLED`). Targets may be members, a position, an org unit, or a
 * webhook URL. `channels` defaults to in-app notification.
 *
 * Available to the current task's assignee/candidate on any user-task node
 * (no `allowAddSigner` requirement). Returns the recorded directive
 * (withdrawable via {@link cancelAdhocDirective} while pending). Never
 * alters the workflow template.
 */
export async function configureAdhocCompletionNotification({
  channels = null,
  target,
  taskId,
}: {
  readonly channels?: readonly NotificationChannel[] | null;
  readonly target: AdhocTargetOptions;
  readonly taskId: string;
}): Promise<AdhocDirectiveRecord> {
  const data =
    await requestGraphQl<ConfigureAdhocCompletionNotificationMutationData>(
      `mutation ConfigureAdhocCompletionNotification($taskId: ID!, $input: AdhocNotificationInput!) {
        configureAdhocCompletionNotification(taskId: $taskId, input: $input) {
          ${ADHOC_DIRECTIVE_FIELDS}
        }
      }`,
      {
        input: {
          channels: channels ? [...channels] : null,
          target: buildAdhocTargetInput(target),
        },
        taskId,
      },
    );

  return data.configureAdhocCompletionNotification;
}

/**
 * Withdraws a still-`PENDING` ad-hoc directive (countersign / stage-notify /
 * completion-notify) before it takes effect. Only the directive's creator
 * may withdraw it; pre-approval directives are consumed immediately on
 * creation and therefore cannot be withdrawn.
 *
 * The exception is a pre-approval requested with `holdRequester`: while it
 * runs, the member it holds (see {@link readAdhocHeldMemberIds}) may withdraw
 * it. The added tasks are cancelled and the stage is assigned to that member
 * again. Once it ended, that member is refused with 409 `TASK_NOT_PENDING`;
 * anyone else gets a 409 without a code, ended or not.
 */
export async function cancelAdhocDirective(
  directiveId: string,
): Promise<AdhocDirectiveRecord> {
  const data = await requestGraphQl<CancelAdhocDirectiveMutationData>(
    `mutation CancelAdhocDirective($directiveId: ID!) {
      cancelAdhocDirective(directiveId: $directiveId) {
        ${ADHOC_DIRECTIVE_FIELDS}
      }
    }`,
    { directiveId },
  );

  return data.cancelAdhocDirective;
}

/**
 * Lists every ad-hoc directive recorded on one approval instance, ordered by
 * creation time. Use the `status` field to find directives that are still
 * pending (withdrawable) versus already consumed or cancelled.
 */
export async function listAdhocDirectives(
  instanceId: string,
): Promise<readonly AdhocDirectiveRecord[]> {
  const data = await requestGraphQl<AdhocDirectivesQueryData>(
    `query AdhocDirectives($instanceId: String!) {
      adhocDirectives(instanceId: $instanceId) {
        ${ADHOC_DIRECTIVE_FIELDS}
      }
    }`,
    { instanceId },
  );

  // Tolerate hosts (and test mocks) whose GraphQL layer does not answer the
  // adhocDirectives query yet.
  return data.adhocDirectives ?? [];
}

/**
 * Who each pre-approval of `instanceId` keeps waiting, by directive id (see
 * {@link AdhocDirectiveRecord.heldMemberId}); directives that hold nobody are
 * left out. A separate query rather than a field of the directive queries: a
 * server that predates `holdRequester` rejects only this one, and callers treat
 * a failure as nobody.
 */
export async function readAdhocHeldMemberIds(
  instanceId: string,
): Promise<ReadonlyMap<string, string>> {
  const data = await requestGraphQl<AdhocHeldMembersQueryData>(
    `query AdhocHeldMembers($instanceId: String!) {
      adhocDirectives(instanceId: $instanceId) {
        id
        heldMemberId
      }
    }`,
    { instanceId },
  );

  return new Map(
    (data.adhocDirectives ?? []).flatMap(
      ({ heldMemberId, id }): readonly (readonly [string, string])[] =>
        heldMemberId ? [[id, heldMemberId]] : [],
    ),
  );
}

/**
 * Where one notify-node webhook delivery stands (ADR 18 §3.10). `SENT` and
 * `FAILED` are final; a `FAILED` row can be sent again with
 * {@link retryWorkflowWebhookDelivery}.
 */
export type WorkflowWebhookDeliveryStatus =
  'DELIVERY_IN_PROGRESS' | 'FAILED' | 'PENDING' | 'SENT';

/**
 * One queued webhook call from a notify node. Carries no URL, header or
 * payload: those stay on the server. `endpointLabel` is `null` once the host
 * no longer registers the endpoint.
 */
export interface WorkflowWebhookDeliveryRecord {
  readonly attemptCount: number;
  readonly createdAt: string;
  readonly endpointKey: string;
  readonly endpointLabel: string | null;
  readonly endpointVersion: number;
  readonly id: string;
  readonly instanceId: string;
  readonly lastAttemptAt: string | null;
  readonly lastErrorCode: string | null;
  readonly lastErrorDetail: string | null;
  readonly lastResponseStatus: number | null;
  readonly nextRetryAt: string | null;
  readonly nodeId: string;
  readonly sentAt: string | null;
  readonly status: WorkflowWebhookDeliveryStatus;
  readonly targetId: string;
  readonly updatedAt: string;
}

const WORKFLOW_WEBHOOK_DELIVERY_FIELDS = `
  attemptCount
  createdAt
  endpointKey
  endpointLabel
  endpointVersion
  id
  instanceId
  lastAttemptAt
  lastErrorCode
  lastErrorDetail
  lastResponseStatus
  nextRetryAt
  nodeId
  sentAt
  status
  targetId
  updatedAt
`;

interface WorkflowWebhookDeliveriesQueryData {
  readonly workflowWebhookDeliveries: readonly WorkflowWebhookDeliveryRecord[];
}

interface RetryWorkflowWebhookDeliveryMutationData {
  readonly retryWorkflowWebhookDelivery: WorkflowWebhookDeliveryRecord;
}

/**
 * The webhook deliveries an instance's notify nodes queued, oldest first.
 * Administrator-only: the server answers `FORBIDDEN` to anyone else.
 */
export async function listWorkflowWebhookDeliveries(
  instanceId: string,
): Promise<readonly WorkflowWebhookDeliveryRecord[]> {
  const data = await requestGraphQl<WorkflowWebhookDeliveriesQueryData>(
    `query WorkflowWebhookDeliveries($instanceId: ID!) {
      workflowWebhookDeliveries(instanceId: $instanceId) {
        ${WORKFLOW_WEBHOOK_DELIVERY_FIELDS}
      }
    }`,
    { instanceId },
  );

  // Tolerate hosts (and test mocks) whose GraphQL layer answers without the
  // field, as listAdhocDirectives does: the caller renders straight from it.
  return data.workflowWebhookDeliveries ?? [];
}

/**
 * Queues a `FAILED` delivery again under the same id, so a receiver that
 * de-duplicates on `deliveryId` still sees one event. Administrator-only;
 * any other status is refused. Resolves with the row as queued — the send
 * itself happens in the background.
 */
export async function retryWorkflowWebhookDelivery(
  id: string,
): Promise<WorkflowWebhookDeliveryRecord> {
  const data = await requestGraphQl<RetryWorkflowWebhookDeliveryMutationData>(
    `mutation RetryWorkflowWebhookDelivery($id: ID!) {
      retryWorkflowWebhookDelivery(id: $id) {
        ${WORKFLOW_WEBHOOK_DELIVERY_FIELDS}
      }
    }`,
    { id },
  );

  return data.retryWorkflowWebhookDelivery;
}

function parseInstanceJson(record: InstanceJsonRecord): ApprovalInstanceRecord {
  return {
    ...record,
    formData: JSON.parse(record.formDataJson) as WorkflowFormData,
    formDataOptionSnapshotJson: record.formDataOptionSnapshotJson ?? '{}',
    formDataOptionSnapshot: JSON.parse(
      record.formDataOptionSnapshotJson ?? '{}',
    ) as FormDataSourceValueSnapshots,
    formDefinitionSnapshot: JSON.parse(
      record.formDefinitionSnapshotJson,
    ) as FormDefinitionSnapshot,
    workflowSnapshot: JSON.parse(
      record.workflowSnapshotJson,
    ) as WorkflowDefinition,
  };
}

async function readFileBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks = Array.from(
    { length: Math.ceil(bytes.length / chunkSize) },
    (_, index): string =>
      String.fromCharCode(
        ...bytes.slice(index * chunkSize, (index + 1) * chunkSize),
      ),
  );

  return btoa(chunks.join(''));
}

async function hashFileSha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await file.arrayBuffer(),
  );
  const bytes = Array.from(new Uint8Array(digest));

  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
