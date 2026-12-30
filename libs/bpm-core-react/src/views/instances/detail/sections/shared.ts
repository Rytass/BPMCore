/**
 * Shared types, helpers, and label functions used across
 * InstanceDetailView section components.
 */

import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  ActivityLogRecord,
  AdhocDirectiveRecord,
  AdhocTargetCandidateListRecord,
  AdhocTargetCandidateRecord,
  ApprovalInstanceRecord,
  AttachmentRecord,
  MemberProfileRecord,
  SignatureRecord,
  SignatureVerificationRecord,
  TaskDecisionRecord,
  TaskRecord,
  WorkflowTokenRecord,
} from '@rytass/bpm-core-client/workflow';
import { WorkflowDefinition, WorkflowNode } from '@rytass/bpm-core-shared/workflow';
import {
  readLastApprovedReturnTargetNodeId,
  readLastApprovedStageApprovals,
  ANY_STAGE_SKIP_PAYLOAD_KEYS,
  STAGE_SKIP_PAYLOADS,
  readSelectableReturnTargetNodeIds,
} from '@rytass/bpm-core-shared/workflow-graph';
import { formatDateTime } from '../../../../lib/format-date-time';
import { formatMemberLabel } from '../../../../lib/format-member-label';
import {
  compareTaskDecisionDesc,
  groupTaskDecisionsByTaskId,
  readDecisionTime,
} from '../../../../lib/task-decision';
import { readErrorMessage } from '../../instance-error-message';
import { readSubmittedOnBehalfLabel } from '../submitted-by';
import type { FillFieldCountLabel } from '../../approver-filled-form';

// ---------------------------------------------------------------------------
// Row types
// ---------------------------------------------------------------------------

export type TaskRow = Readonly<
  Record<string, unknown> &
    TaskRecord & {
      assigneeLabel: string;
      /** 需補填／選填 badge of this open task (`null` when none or ad hoc). */
      fillLabel: FillFieldCountLabel | null;
      key: string;
      nodeLabel: string;
      statusLabel: string;
    }
>;

export type AttachmentRow = Readonly<
  Record<string, unknown> & {
    attachment: AttachmentRecord;
    createdAt: string;
    filename: string;
    id: string;
    key: string;
    mimeType: string;
    /** Supplement note; empty for a form attachment. */
    noteLabel: string;
    sizeLabel: string;
    /** Who uploaded it, as a member label. */
    uploaderLabel: string;
  }
>;

export type SignatureRow = Readonly<
  Record<string, unknown> & {
    algorithm: string;
    hashLabel: string;
    key: string;
    keyVersion: number;
    signedAtLabel: string;
    signerMemberId: string;
  }
>;

export type MemberOption = Readonly<{
  email: string | null;
  id: string;
  name: string;
}>;

// ---------------------------------------------------------------------------
// Activity step types (used by InstanceHistorySection)
// ---------------------------------------------------------------------------

export type ActivityStepDescriptionPart =
  | Readonly<{ text: string; type: 'text' }>
  | Readonly<{
      email: string | null;
      /**
       * Who actually pressed the button while signed in as this member, by
       * name (or id when the profile is not found). Absent when no one did.
       */
      impersonatorLabel?: string | null;
      label: string;
      memberId: string | null;
      prefix: string;
      type: 'member';
    }>
  /**
   * What an approver actually wrote. Kept apart from the `text` parts so the
   * timeline can give it its own line instead of burying it mid-sentence
   * between the node, the actor, the timestamp and the signature hash.
   */
  | Readonly<{
      label: string;
      text: string;
      tone: 'danger' | 'neutral';
      type: 'comment';
    }>;

export interface ActivityStepRecord {
  readonly descriptionParts: readonly ActivityStepDescriptionPart[];
  readonly error: boolean;
  readonly forcePending?: boolean;
  readonly id: string;
  readonly title: string;
}

// ---------------------------------------------------------------------------
// Delegation chain
// ---------------------------------------------------------------------------

interface DelegationChainStep {
  readonly from: string;
  readonly reason: string;
  readonly ruleId: string | null;
  readonly to: string;
}

function readDelegationChainStep(
  item: Readonly<Record<string, unknown>>,
): DelegationChainStep | null {
  const from = readStringField(item, 'from');
  const to = readStringField(item, 'to');
  const reason = readStringField(item, 'reason');

  if (!from || !to || !reason) {
    return null;
  }

  return {
    from,
    reason,
    ruleId: readStringField(item, 'ruleId'),
    to,
  };
}

export function readDelegationChain(value: string): readonly DelegationChainStep[] {
  try {
    const parsed = JSON.parse(value) as unknown;

    return Array.isArray(parsed)
      ? parsed
          .map((item): DelegationChainStep | null =>
            isRecord(item) ? readDelegationChainStep(item) : null,
          )
          .filter((item): item is DelegationChainStep => item !== null)
      : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Generic field readers
// ---------------------------------------------------------------------------

export function readStringField(
  record: Readonly<Record<string, unknown>>,
  key: string,
): string | null {
  const value = record[key];

  return typeof value === 'string' ? value : null;
}

export function readStringArrayField(
  record: Readonly<Record<string, unknown>>,
  key: string,
): readonly string[] {
  const value = record[key];

  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function readNumberField(
  record: Readonly<Record<string, unknown>>,
  key: string,
): number | null {
  const value = record[key];

  return typeof value === 'number' ? value : null;
}

// ---------------------------------------------------------------------------
// Type guards / predicates
// ---------------------------------------------------------------------------

export function isPresentText(value: string | null): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

export function isPendingTask(task: TaskRecord): boolean {
  return task.status === 'PENDING' || task.status === 'IN_PROGRESS';
}

function isOpenTask(task: TaskRecord): boolean {
  return isPendingTask(task) || task.status === 'ON_HOLD';
}

// ---------------------------------------------------------------------------
// Label helpers
// ---------------------------------------------------------------------------

// Lives beside both case pages; re-exported for the detail sections.
export { readErrorMessage } from '../../instance-error-message';

export function formatFileSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return '-';
  }

  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }

  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }

  return `${(sizeBytes / 1024 / 1024).toFixed(1)} MB`;
}

export function readShortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 12)}...` : hash;
}

export function readInstanceStateLabel(state: string): string {
  if (state === 'APPROVED') return '已同意';
  if (state === 'CANCELLED') return '已取消';
  if (state === 'DRAFT') return '草稿';
  if (state === 'EXPIRED') return '已逾期';
  if (state === 'REJECTED') return '已拒絕';
  if (state === 'RETURNED') return '已退回';
  if (state === 'RUNNING') return '進行中';

  return state;
}

export function readTaskStatusLabel(status: TaskRecord['status']): string {
  if (status === 'PENDING') return '待處理';
  if (status === 'IN_PROGRESS') return '處理中';
  if (status === 'ON_HOLD') return '等待加簽';
  if (status === 'COMPLETED') return '已完成';
  if (status === 'CANCELLED') return '已取消';
  if (status === 'TRANSFERRED') return '已轉派';

  return status;
}

export function readTaskDecisionActionLabel(action: string): string {
  if (action === 'APPROVED') return '同意';
  if (action === 'REJECTED') return '拒絕';
  if (action === 'RETURNED') return '退回';
  if (action === 'TRANSFERRED') return '轉派';

  return action;
}

export function readNodeKindLabel(type: WorkflowNode['type']): string {
  if (type === 'startEvent') return '開始';
  if (type === 'endEvent') return '完成';
  if (type === 'userTask') return '簽核節點';
  if (type === 'serviceTask') return '知會節點';
  if (type === 'exclusiveGateway') return '條件分流';

  return '平行處理';
}

export function readNodeDisplayLabel(
  nodeId: string,
  workflow: WorkflowDefinition | null,
): string {
  return (
    workflow?.nodes.find((node) => node.id === nodeId)?.data.label ?? nodeId
  );
}

// A blank name falls back to the id, so a member label is never empty.
function readMemberName(
  profile: MemberProfileRecord,
  fallbackLabel: string,
): string {
  return profile.name.trim() ? profile.name : fallbackLabel;
}

export function readMemberDisplayText(
  memberId: string | null,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string {
  if (!memberId) {
    return '-';
  }

  const profile = memberProfilesById.get(memberId);

  if (!profile) {
    return memberId;
  }

  return formatMemberLabel(
    readMemberName(profile, memberId),
    profile.email,
    'fullwidth',
  );
}

/**
 * Whether a task now sits with someone other than the approver it was first
 * meant for, through administrator reassignment or delegation. The timeline and
 * the tasks section both read this one rule. A candidate pool has no assignee,
 * so nothing has moved to anyone yet.
 */
function hasMovedFromOriginalAssignee(task: TaskRecord): boolean {
  return (
    Boolean(task.assigneeMemberId) &&
    Boolean(task.originalAssigneeMemberId) &&
    task.originalAssigneeMemberId !== task.assigneeMemberId &&
    readDelegationChain(task.delegationChainJson).length > 0
  );
}

export function readTaskAssigneeLabel(
  task: TaskRecord,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord> = new Map(),
): string {
  if (!task.assigneeMemberId) {
    return task.candidateMemberIds.length
      ? `候選 ${task.candidateMemberIds
          .map((memberId) => readMemberDisplayText(memberId, memberProfilesById))
          .join('、')}`
      : '未指定';
  }

  const assigneeLabel = readMemberDisplayText(
    task.assigneeMemberId,
    memberProfilesById,
  );

  if (!hasMovedFromOriginalAssignee(task)) {
    return assigneeLabel;
  }

  const originalAssigneeLabel = readMemberDisplayText(
    task.originalAssigneeMemberId,
    memberProfilesById,
  );

  return `${assigneeLabel}（原：${originalAssigneeLabel}）`;
}

/** The open ad-hoc tasks of a pre-approval that still holds its requester. */
function readHoldingTasks(
  directive: AdhocDirectiveRecord,
  tasks: readonly TaskRecord[],
): readonly TaskRecord[] {
  const originOpen = tasks.some(
    (task) => task.id === directive.originTaskId && isOpenTask(task),
  );

  return directive.heldMemberId && directive.status === 'CONSUMED' && originOpen
    ? tasks.filter(
        (task) => task.adhocDirectiveId === directive.id && isOpenTask(task),
      )
    : [];
}

/**
 * Whether a pre-approval keeps its requester waiting right now. The directive
 * itself stays CONSUMED for good, so its tasks tell whether it has ended.
 */
export function isHoldingPreApproval(
  directive: AdhocDirectiveRecord,
  tasks: readonly TaskRecord[],
): boolean {
  return readHoldingTasks(directive, tasks).length > 0;
}

function readAwaitedMemberIds(task: TaskRecord): readonly string[] {
  if (task.openCandidateMemberIds?.length) {
    return task.openCandidateMemberIds;
  }

  return task.assigneeMemberId
    ? [task.assigneeMemberId]
    : task.candidateMemberIds;
}

/**
 * The status of a task in the case's task table, naming the added signers it
 * waits for. On a stage with several signers only the requester waits, so the
 * task's own status stays in front.
 */
export function readTaskStatusText(
  task: TaskRecord,
  tasks: readonly TaskRecord[],
  adhocDirectives: readonly AdhocDirectiveRecord[],
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string {
  // Names only: the status column is too narrow for the email as well.
  const readName = (memberId: string): string => {
    const profile = memberProfilesById.get(memberId);

    return profile ? readMemberName(profile, memberId) : memberId;
  };
  const holds = adhocDirectives
    .filter((directive) => directive.originTaskId === task.id)
    .flatMap((directive): readonly { holder: string; text: string }[] => {
      const awaited = [
        ...new Set(
          readHoldingTasks(directive, tasks).flatMap(readAwaitedMemberIds),
        ),
      ];

      return directive.heldMemberId && awaited.length > 0
        ? [
            {
              holder: readName(directive.heldMemberId),
              text: `等 ${awaited.map(readName).join('、')} 加簽中`,
            },
          ]
        : [];
    });

  if (holds.length === 0) {
    return readTaskStatusLabel(task.status);
  }

  return task.status === 'ON_HOLD' && holds.length === 1
    ? holds[0].text
    : `${readTaskStatusLabel(task.status)}（${holds
        .map(({ holder, text }) => `${holder} ${text}`)
        .join('；')}）`;
}

export function canMemberActOnTask(
  task: TaskRecord,
  memberId: string | null,
): boolean {
  if (!memberId) {
    return false;
  }

  // `candidateMemberIds` lists everyone on the task, including SEQUENTIAL
  // candidates whose turn has not come and those who already decided;
  // `openCandidateMemberIds` is who may act now. A candidate is judged by the
  // open list alone: the server writes the first decider of a countersign or
  // any-of task into `assigneeMemberId`, and refuses them from then on. The
  // fallback only covers hosts that run their own task queries without the
  // field; the bundled client always selects it, so client and server must be
  // upgraded together (same release).
  if (
    task.openCandidateMemberIds &&
    task.candidateMemberIds.includes(memberId)
  ) {
    return task.openCandidateMemberIds.includes(memberId);
  }

  return (
    task.assigneeMemberId === memberId ||
    (task.openCandidateMemberIds ?? task.candidateMemberIds).includes(memberId)
  );
}

/**
 * The task the member may act on now. A member who holds both an ad-hoc task
 * and the node's own task gets the node's own one: only it may fill in the
 * node's fields. Among the same kind, the first in `tasks` order wins.
 */
export function readActingTask(
  tasks: readonly TaskRecord[],
  memberId: string | null,
): TaskRecord | null {
  const actionable = tasks.filter(
    (task) =>
      canMemberActOnTask(task, memberId) &&
      (task.status === 'PENDING' || task.status === 'IN_PROGRESS'),
  );

  return actionable.find((task) => !task.isAdhoc) ?? actionable[0] ?? null;
}

/**
 * The approvals a person gave on the case that still stand, oldest first, from
 * its activity logs in write order (the order `activityLogs` is served in).
 * The rule is the shared `readLastApprovedStageApprovals`, the one the engine
 * applies to the same rows, so a recall, a skip or a restart is taken into
 * account on both sides and both compute the same
 * `returnToLastApprovedStage` target. A row whose payload does not parse
 * reads as an empty payload and changes nothing.
 */
export function readPersonApprovedStages(
  activityLogs: readonly ActivityLogRecord[],
): readonly string[] {
  return readLastApprovedStageApprovals(
    activityLogs.map((activityLog) => ({
      eventType: activityLog.eventType,
      nodeId: activityLog.nodeId,
      payload: readActivityPayload(activityLog),
      taskId: activityLog.taskId,
    })),
  );
}

/**
 * The id of the one option the return dialog shows for a
 * `returnToLastApprovedStage` node when it has no activity logs to compute the
 * target from. It names no node and is never sent: such a node always returns
 * with `returnToNodeId: null` (see `isLastApprovedReturnNode`).
 */
export const SYSTEM_DECIDED_RETURN_TARGET_ID =
  '__system-decided-return-target__';

/**
 * Whether a return from `node` goes to the last stage a person approved, which
 * the engine decides on its own: a `PREVIOUS` user task with
 * `returnBehavior.returnToLastApprovedStage` on. For such a node the dialog
 * sends `returnToNodeId: null` and lets the engine compute the target, since
 * the engine refuses a different one with a 409 and the dialog's own answer can
 * be out of date (no activity logs were passed, or someone approved after the
 * page was loaded). The dialog only displays its best guess.
 */
export function isLastApprovedReturnNode(node: WorkflowNode): boolean {
  return (
    node.type === 'userTask' &&
    node.data.returnBehavior.allowReturn &&
    node.data.returnBehavior.allowedTargets === 'PREVIOUS' &&
    node.data.returnBehavior.returnToLastApprovedStage === true
  );
}

/**
 * The return targets the dialog offers at `node`.
 *
 * `activityLogs` only matters for a `returnToLastApprovedStage` node: given,
 * they pick the stage the engine will return to now, which is what is shown;
 * omitted, the one option reads 「系統判定：前面最近一位同意的關卡」, because
 * the engine decides. Either way that node's return is sent without a target
 * (`isLastApprovedReturnNode`), so what is shown never decides what is sent.
 */
export function readReturnTargetOptions(
  workflow: WorkflowDefinition,
  node: WorkflowNode,
  activityLogs?: readonly ActivityLogRecord[],
): readonly { readonly id: string; readonly name: string }[] {
  if (node.type !== 'userTask' || !node.data.returnBehavior.allowReturn) {
    return [];
  }

  if (node.data.returnBehavior.allowedTargets === 'ANY') {
    // The same list the engine accepts, so the dialog never offers a target
    // the return would then be refused for.
    const targetNodeIds = readSelectableReturnTargetNodeIds(workflow, node.id);

    return workflow.nodes
      .filter((candidate) => targetNodeIds.includes(candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        name: `${candidate.data.label}（${readNodeKindLabel(candidate.type)}）`,
      }));
  }

  if (isLastApprovedReturnNode(node) && !activityLogs) {
    return [
      {
        id: SYSTEM_DECIDED_RETURN_TARGET_ID,
        name: '系統判定：前面最近一位同意的關卡',
      },
    ];
  }

  const targetNodeId =
    node.data.returnBehavior.allowedTargets === 'INITIATOR'
      ? workflow.nodes.find((candidate) => candidate.type === 'startEvent')?.id
      : readPreviousTargetNodeId(workflow, node, activityLogs);
  const targetNode = workflow.nodes.find(
    (candidate) => candidate.id === targetNodeId,
  );

  return targetNode
    ? [
        {
          id: targetNode.id,
          name: `${targetNode.data.label}（${readNodeKindLabel(targetNode.type)}）`,
        },
      ]
    : [];
}

function readPreviousTargetNodeId(
  workflow: WorkflowDefinition,
  node: WorkflowNode,
  activityLogs: readonly ActivityLogRecord[] | undefined,
): string | undefined {
  const returnsToLastApproved =
    node.type === 'userTask' &&
    node.data.returnBehavior.returnToLastApprovedStage === true;

  // Without a start event the shared function throws, as the engine does; the
  // dialog just shows the template's previous node then.
  return returnsToLastApproved &&
    activityLogs &&
    workflow.nodes.some((candidate) => candidate.type === 'startEvent')
    ? readLastApprovedReturnTargetNodeId(
        workflow,
        node.id,
        readPersonApprovedStages(activityLogs),
      )
    : workflow.edges.find((edge) => edge.target === node.id)?.source;
}

export function readMemberOption(profile: MemberProfileRecord): MemberOption {
  return {
    email: profile.email,
    id: profile.memberId,
    name: formatMemberLabel(profile.name, profile.email, 'dot'),
  };
}

/**
 * The target an ad-hoc directive is sent to, or the reason it cannot be built
 * yet. Kept out of the component so the "which shape do we send" decision is
 * testable on its own — it is the part that changed when the member picker
 * went from one selection to many.
 */
export type AdhocTargetDraft =
  | Readonly<{
      target:
        | Readonly<{ kind: 'MEMBER'; memberIds: readonly string[] }>
        | Readonly<{ kind: 'WEBHOOK'; webhookUrl: string }>;
      valid: true;
    }>
  | Readonly<{ error: string; valid: false }>;

export function readAdhocTargetDraft({
  memberIds,
  useWebhookTarget,
  webhookUrl,
}: {
  readonly memberIds: readonly string[];
  readonly useWebhookTarget: boolean;
  readonly webhookUrl: string;
}): AdhocTargetDraft {
  if (useWebhookTarget) {
    const trimmedWebhookUrl = webhookUrl.trim();

    return trimmedWebhookUrl
      ? {
          target: { kind: 'WEBHOOK', webhookUrl: trimmedWebhookUrl },
          valid: true,
        }
      : { error: '請輸入 Webhook URL', valid: false };
  }

  return memberIds.length > 0
    ? { target: { kind: 'MEMBER', memberIds }, valid: true }
    : { error: '請選擇對象成員', valid: false };
}

/**
 * How the add-signer dialog finds the people to add. `NAME` is the original
 * name-or-email search. A lookup that expands a group into members (an org
 * unit or a position) is any other value. A new one is a compile error until
 * it has a label in {@link ADHOC_TARGET_LOOKUP_LABELS}, a request in
 * {@link readAdhocTargetCandidatesArgs} and its picked group in the dialog's
 * `adhocLookupGroups`. Its mode-select entry and its picker block in the
 * dialog's JSX are written by hand, and nothing checks them.
 */
export type AdhocLookupMode = 'NAME' | 'ORG_UNIT' | 'POSITION';

export type AdhocTargetLookupKind = Exclude<AdhocLookupMode, 'NAME'>;

/** What the lookup is called in the notices (「這個部門」 / 「範圍較小的部門」). */
export const ADHOC_TARGET_LOOKUP_LABELS: Readonly<
  Record<AdhocTargetLookupKind, string>
> = {
  ORG_UNIT: '部門',
  POSITION: '職位',
};

/** An org unit or position as the dialog's group picker shows it: `名稱（代碼）`. */
export function readAdhocGroupOptionLabel({
  code,
  name,
}: {
  readonly code?: string | null;
  readonly name: string;
}): string {
  const trimmedCode = code?.trim();

  return trimmedCode ? `${name}（${trimmedCode}）` : name;
}

/**
 * The arguments of `listAdhocTargetCandidates` for the picked group. Exhaustive
 * over {@link AdhocTargetLookupKind}, so a new kind cannot fall into another
 * kind's request. A position is never sent with `includeDescendants`: the
 * server refuses that combination.
 */
export function readAdhocTargetCandidatesArgs({
  groupId,
  includeDescendants,
  lookupKind,
  taskId,
}: {
  readonly groupId: string;
  readonly includeDescendants: boolean;
  readonly lookupKind: AdhocTargetLookupKind;
  readonly taskId: string;
}): Readonly<
  | { includeDescendants: boolean; orgUnitId: string; taskId: string }
  | { positionId: string; taskId: string }
> {
  switch (lookupKind) {
    case 'ORG_UNIT':
      return { includeDescendants, orgUnitId: groupId, taskId };
    case 'POSITION':
      return { positionId: groupId, taskId };
    default: {
      const unhandled: never = lookupKind;

      throw new Error(`Unhandled ad-hoc lookup kind: ${String(unhandled)}`);
    }
  }
}

/** The server's message when the host has no member directory (HTTP 503). */
export const ADHOC_MEMBER_DIRECTORY_UNAVAILABLE_MESSAGE =
  'member directory is not available';

export const ADHOC_MEMBER_DIRECTORY_UNAVAILABLE_TEXT = '無法取得人員資料';

export const ADHOC_MULTIPLE_SIGNERS_HINT = '多人加簽時，所有人都要核准。';

/**
 * The lookup failed because the host has no member directory. The GraphQL
 * transport hands over only the message (no HTTP status, and the error code
 * is not set for a Nest `HttpException`), so the message is what tells this
 * apart from any other failure.
 */
export function isAdhocMemberDirectoryUnavailable(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes(ADHOC_MEMBER_DIRECTORY_UNAVAILABLE_MESSAGE)
  );
}

/** One member from a lookup, shown as `姓名（部門・職位）` or `姓名（部門）`. */
export function readAdhocCandidateMemberOption(
  candidate: AdhocTargetCandidateRecord,
): MemberOption {
  const positionName = candidate.positionName?.trim();

  return {
    email: null,
    id: candidate.memberId,
    name: positionName
      ? `${candidate.name}（${candidate.orgUnitName}・${positionName}）`
      : `${candidate.name}（${candidate.orgUnitName}）`,
  };
}

export type AdhocMemberMerge = Readonly<{
  /** People who were not on the list before. */
  addedCount: number;
  /** People who were on the list already (kept as they were). */
  existingCount: number;
  members: readonly MemberOption[];
}>;

/**
 * `incoming` appended to `previous`, de-duplicated by id. Someone already on
 * the list keeps the entry they had, so a name searched by hand is not
 * replaced by the lookup's label.
 */
export function mergeAdhocMemberOptions(
  previous: readonly MemberOption[],
  incoming: readonly MemberOption[],
): AdhocMemberMerge {
  const previousIds = new Set(previous.map((member) => member.id));
  const added = incoming.reduce<readonly MemberOption[]>(
    (accumulated, member) =>
      previousIds.has(member.id) ||
      accumulated.some((candidate) => candidate.id === member.id)
        ? accumulated
        : [...accumulated, member],
    [],
  );
  const existingCount = new Set(
    incoming
      .filter((member) => previousIds.has(member.id))
      .map((member) => member.id),
  ).size;

  return {
    addedCount: added.length,
    existingCount,
    members: [...previous, ...added],
  };
}

export type AdhocBulkAddOutcome =
  | Readonly<{ addedCount: number; existingCount: number; type: 'ADDED' }>
  | Readonly<{ error: unknown; type: 'FAILED' }>
  | Readonly<{ limit: number; type: 'TRUNCATED' }>
  | Readonly<{ type: 'EMPTY' }>;

/** What the dialog's result line says; `severity` picks its Mezzanine style. */
export type AdhocBulkAddNotice = Readonly<{
  severity: 'error' | 'info' | 'warning';
  text: string;
}>;

/**
 * The line the add-signer dialog shows after a lookup. Every outcome is shown
 * in the dialog, because the page-level error line is hidden behind it.
 */
export function readAdhocBulkAddNotice({
  lookupKind,
  outcome,
}: {
  readonly lookupKind: AdhocTargetLookupKind;
  readonly outcome: AdhocBulkAddOutcome;
}): AdhocBulkAddNotice {
  const label = ADHOC_TARGET_LOOKUP_LABELS[lookupKind];

  switch (outcome.type) {
    case 'ADDED':
      if (outcome.addedCount === 0) {
        return {
          severity: 'info',
          text: `這個${label}的 ${outcome.existingCount} 人都已在名單中`,
        };
      }

      return {
        severity: 'info',
        text:
          outcome.existingCount > 0
            ? `已加入 ${outcome.addedCount} 人（${outcome.existingCount} 人原本就在名單中）`
            : `已加入 ${outcome.addedCount} 人`,
      };
    case 'EMPTY':
      return { severity: 'warning', text: `這個${label}目前沒有可加簽的人` };
    case 'TRUNCATED':
      return {
        severity: 'warning',
        text: `符合的人超過 ${outcome.limit} 位，請改選範圍較小的${label}`,
      };
    case 'FAILED':
      return {
        severity: 'error',
        text: isAdhocMemberDirectoryUnavailable(outcome.error)
          ? ADHOC_MEMBER_DIRECTORY_UNAVAILABLE_TEXT
          : readErrorMessage(outcome.error),
      };
  }
}

/** The outcome of a lookup that came back, before it is merged into the list. */
export function readAdhocLookupResultOutcome(
  result: AdhocTargetCandidateListRecord,
  merge: AdhocMemberMerge,
): AdhocBulkAddOutcome {
  if (result.truncated) {
    return { limit: result.limit, type: 'TRUNCATED' };
  }

  return result.members.length === 0
    ? { type: 'EMPTY' }
    : {
        addedCount: merge.addedCount,
        existingCount: merge.existingCount,
        type: 'ADDED',
      };
}

export function isPresentMemberOption(
  option: MemberOption | null,
): option is MemberOption {
  return Boolean(option);
}

export function readMemberOptionFromValue(value: unknown): MemberOption | null {
  if (!isRecord(value)) {
    return null;
  }

  const email = value.email;
  const id = value.id;
  const name = value.name;

  return typeof id === 'string' && typeof name === 'string'
    ? { email: typeof email === 'string' ? email : null, id, name }
    : null;
}

export function readUniqueMemberOption(
  searchText: string,
  options: readonly MemberOption[],
): MemberOption | null {
  const normalizedSearchText = searchText.trim().toLocaleLowerCase();

  if (!normalizedSearchText) {
    return null;
  }

  const matches = options.filter((option) =>
    [option.id, option.name, option.email ?? ''].some((value) =>
      value.toLocaleLowerCase().includes(normalizedSearchText),
    ),
  );

  return matches.length === 1 ? (matches[0] ?? null) : null;
}

// ---------------------------------------------------------------------------
// Activity step helpers
// ---------------------------------------------------------------------------

export function readTextDescriptionPart(
  text: string | null,
): ActivityStepDescriptionPart | null {
  return isPresentText(text) ? { text, type: 'text' } : null;
}

export function readCommentDescriptionPart(
  label: string,
  text: string | null,
  tone: 'danger' | 'neutral' = 'neutral',
): ActivityStepDescriptionPart | null {
  return isPresentText(text) ? { label, text, tone, type: 'comment' } : null;
}

function readMemberDescriptionPart(
  prefix: string,
  memberId: string | null,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
  fallbackLabel: string,
  impersonatorMemberId: string | null = null,
): ActivityStepDescriptionPart {
  const profile = memberId ? memberProfilesById.get(memberId) : null;
  // Same rule as the engine's `readImpersonatorActivityPayload`: a blank id,
  // or the actor's own, names no one else (only a hand-written row has one).
  const impersonatorId = impersonatorMemberId?.trim() ?? '';
  const shownImpersonatorId =
    impersonatorId && impersonatorId !== memberId ? impersonatorId : null;
  const impersonatorProfile = shownImpersonatorId
    ? memberProfilesById.get(shownImpersonatorId)
    : null;

  return {
    email: profile?.email ?? null,
    label: profile ? readMemberName(profile, fallbackLabel) : fallbackLabel,
    memberId,
    prefix,
    type: 'member',
    ...(shownImpersonatorId
      ? {
          impersonatorLabel: impersonatorProfile
            ? readMemberName(impersonatorProfile, shownImpersonatorId)
            : shownImpersonatorId,
        }
      : {}),
  };
}

/**
 * Who actually pressed the button when a host let someone sign in as the
 * actor (`payload.impersonatorMemberId`, written by the engine on a task
 * decision). Null for every ordinary activity.
 */
export function readActivityImpersonatorMemberId(
  activityLog: ActivityLogRecord,
): string | null {
  return readStringField(
    readActivityPayload(activityLog),
    'impersonatorMemberId',
  );
}

/**
 * Who a pending task was first meant for, when it has since moved to someone
 * else (administrator reassignment or delegation). Same rule as
 * {@link readTaskAssigneeLabel}'s 「（原：…）」, so the timeline and the tasks
 * section agree. Falls back to the raw id so the person is never silently
 * dropped when their profile cannot be resolved.
 */
function readOriginalAssigneeDescriptionPart(
  task: TaskRecord,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): ActivityStepDescriptionPart | null {
  const originalMemberId = task.originalAssigneeMemberId;

  if (!originalMemberId || !hasMovedFromOriginalAssignee(task)) {
    return null;
  }

  return readMemberDescriptionPart(
    '原簽核人',
    originalMemberId,
    memberProfilesById,
    originalMemberId,
  );
}

export function isActivityDescriptionPart(
  part: ActivityStepDescriptionPart | null,
): part is ActivityStepDescriptionPart {
  return Boolean(part);
}

export function readCurrentActivityStep(
  activitySteps: readonly ActivityStepRecord[],
): number {
  const firstPendingStepIndex = activitySteps.findIndex(
    (activityStep) =>
      activityStep.id.startsWith('pending-task-') ||
      activityStep.id.startsWith('future-node-'),
  );

  return firstPendingStepIndex === -1
    ? activitySteps.length
    : firstPendingStepIndex;
}

export const FORM_MEMBER_SKIP_REASON = '簽核人為表單中的人員';

/** A stage `excludeFormMembers.whenEmpty: SKIP_NODE` skipped. */
function isFormMemberSkip(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
): boolean {
  return (
    eventType === 'TOKEN_ADVANCED' &&
    Object.keys(STAGE_SKIP_PAYLOADS.FORM_MEMBERS).some(
      (key) => payload[key] === true,
    )
  );
}

/**
 * The nodes whose latest round was skipped because the people picked in the
 * form were the only approvers. A later task or another kind of skip on the
 * node, or a restart, replaces that. `activityLogs` are in write order.
 */
export function readFormMemberSkippedNodeIds(
  activityLogs: readonly ActivityLogRecord[],
): ReadonlySet<string> {
  const skipped = new Set<string>();

  for (const activityLog of activityLogs) {
    const { eventType, nodeId } = activityLog;
    const payload = readActivityPayload(activityLog);

    if (
      eventType === 'INSTANCE_RESUBMITTED' &&
      payload['resubmitStrategy'] === 'RESTART'
    ) {
      skipped.clear();
    } else if (nodeId && isFormMemberSkip(eventType, payload)) {
      skipped.add(nodeId);
    } else if (
      nodeId &&
      (eventType === 'TASK_CREATED' ||
        (eventType === 'TOKEN_ADVANCED' &&
          ANY_STAGE_SKIP_PAYLOAD_KEYS.some((key) => payload[key] === true)))
    ) {
      skipped.delete(nodeId);
    }
  }

  return skipped;
}

export function isUserMeaningfulActivity(activityLog: ActivityLogRecord): boolean {
  return (
    isFormMemberSkip(activityLog.eventType, readActivityPayload(activityLog)) ||
    activityLog.eventType === 'INSTANCE_STARTED' ||
    activityLog.eventType === 'INSTANCE_CANCELLED' ||
    activityLog.eventType === 'INSTANCE_EXPIRED' ||
    activityLog.eventType === 'INSTANCE_RESUBMITTED' ||
    activityLog.eventType === 'INSTANCE_RECALLED' ||
    activityLog.eventType === 'TASK_RECALLED' ||
    activityLog.eventType === 'TASK_DECIDED' ||
    activityLog.eventType === 'SLA_TRIGGERED' ||
    activityLog.eventType === 'TASK_CANDIDATE_ACTIVATED' ||
    activityLog.eventType === 'TASK_REASSIGNED' ||
    activityLog.eventType === 'TASK_STAGE_MOVED' ||
    activityLog.eventType === 'ADVANCE_FAILED' ||
    isNotableTaskCreation(activityLog) ||
    isHoldActivity(activityLog.eventType, readActivityPayload(activityLog)) ||
    isNotifyWebhookActivity(
      activityLog.eventType,
      readActivityPayload(activityLog),
    )
  );
}

/**
 * A pre-approval that holds its requester: when it starts, when it is
 * withdrawn, and when the stage goes back to the requester. A withdrawal gives
 * the stage back as well, and is one entry, not two. Every other ad-hoc
 * directive stays off the timeline as before.
 */
function isHoldActivity(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
): boolean {
  if (eventType === 'TASK_HOLD_RELEASED') {
    return readStringField(payload, 'outcome') !== 'CANCELLED';
  }

  return (
    (eventType === 'ADHOC_DIRECTIVE_CREATED' ||
      eventType === 'ADHOC_DIRECTIVE_CANCELLED') &&
    readStringField(payload, 'heldMemberId') !== null
  );
}

/**
 * Only a SEQUENTIAL task's creation is worth a timeline entry (it carries the
 * signing order), or one whose manager chain went on without a seat; every other TASK_CREATED row stays hidden as before.
 */
function isNotableTaskCreation(activityLog: ActivityLogRecord): boolean {
  return (
    activityLog.eventType === 'TASK_CREATED' &&
    ['sequentialCandidateMemberIds', 'waivedChainMemberIds'].some(
      (key) =>
        readStringArrayField(readActivityPayload(activityLog), key).length > 0,
    )
  );
}

/**
 * Member ids that only appear inside the payload of the sequential-signing
 * events, so the timeline can load their profiles and show names, not ids.
 */
export function readSequentialActivityPayloadMemberIds(
  activityLog: ActivityLogRecord,
): readonly string[] {
  if (activityLog.eventType === 'TASK_REASSIGNED') {
    // A seat reassigned inside a group node leaves the task's delegation chain
    // untouched, so the previous holder is only named here.
    const reassignedPayload = readActivityPayload(activityLog);

    return [
      readStringField(reassignedPayload, 'fromMemberId'),
      readStringField(reassignedPayload, 'toMemberId'),
      readStringField(reassignedPayload, 'actorMemberId'),
    ].filter(isPresentText);
  }

  const payload = readActivityPayload(activityLog);

  if (isHoldActivity(activityLog.eventType, payload)) {
    return [
      ...readStringArrayField(payload, 'candidateMemberIds'),
      readStringField(payload, 'heldMemberId'),
      readStringField(payload, 'assigneeMemberId'),
    ].filter(isPresentText);
  }

  if (
    activityLog.eventType !== 'TASK_CANDIDATE_ACTIVATED' &&
    activityLog.eventType !== 'TASK_CREATED'
  ) {
    return [];
  }

  return [
    ...readStringArrayField(payload, 'sequentialCandidateMemberIds'),
    ...readStringArrayField(payload, 'waivedChainMemberIds'),
    readStringField(payload, 'candidateMemberId'),
    readStringField(payload, 'previousMemberId'),
  ].filter(isPresentText);
}

const NOTIFY_WEBHOOK_EVENT_TYPES: ReadonlySet<string> = new Set([
  'SERVICE_TASK_EXECUTED',
  'SERVICE_TASK_FAILED',
  'WEBHOOK_DELIVERY_RETRIED',
]);

/**
 * A notify node's webhook outcome, or an administrator re-sending one (ADR 18
 * §3.10). Only the final word about a delivery is logged, so each is worth a
 * timeline entry; other service-task logs stay off it as before.
 */
function isNotifyWebhookActivity(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
): boolean {
  return (
    NOTIFY_WEBHOOK_EVENT_TYPES.has(eventType) &&
    readStringField(payload, 'action') === 'NOTIFY_WEBHOOK'
  );
}

/** Logs written before the label was recorded only carry the endpoint key. */
function readNotifyWebhookEndpointLabel(
  payload: Readonly<Record<string, unknown>>,
): string {
  return (
    readStringField(payload, 'endpointLabel') ??
    readStringField(payload, 'endpointKey') ??
    '外部系統'
  );
}

function readTaskDecisionEventLabel(action: string | null): string {
  if (action === 'APPROVED') return '已同意';
  if (action === 'REJECTED') return '已拒絕';
  if (action === 'RETURNED') return '已退回';
  if (action === 'TRANSFERRED') return '已轉派';

  return '簽核已決議';
}

export function readActivityEventLabel(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
): string {
  if (eventType === 'INSTANCE_STARTED') return '案件已發起';
  if (eventType === 'INSTANCE_CANCELLED') {
    // An administrator's cancellation carries the reason as `comment`; the
    // applicant's own withdrawal keeps the plain label.
    return payload.cancelledByAdministrator === true
      ? `管理員撤銷：${readStringField(payload, 'comment') ?? '-'}`
      : '案件已取消';
  }
  if (eventType === 'ADVANCE_FAILED') {
    return `${
      readStringField(payload, 'automatic') === 'SLA_AUTO_APPROVE'
        ? '系統逾時自動同意失敗'
        : '往下一關失敗'
    }：${readStringField(payload, 'message') ?? '-'}`;
  }
  if (eventType === 'INSTANCE_EXPIRED') return '案件逾期，已由系統終止';
  if (eventType === 'INSTANCE_RESUBMITTED') return '申請人重新送出';
  if (eventType === 'INSTANCE_RECALLED') return '申請人收回修改';
  if (eventType === 'TASK_RECALLED') return '簽核者取回重辦';
  if (eventType === 'TASK_STAGE_MOVED') return '移轉關卡';
  if (eventType === 'TOKEN_CREATED') return '流程路徑已建立';
  if (eventType === 'ENGINE_PROCESS_REQUESTED') return '流程引擎已處理';
  if (isFormMemberSkip(eventType, payload)) return '已略過此關';
  if (eventType === 'TOKEN_ADVANCED') return '流程已前進';
  if (eventType === 'TASK_CREATED') return '待簽任務已建立';
  if (eventType === 'TASK_CANDIDATE_ACTIVATED') return '輪到下一位簽核';
  if (eventType === 'TASK_DECIDED') {
    return readTaskDecisionEventLabel(readStringField(payload, 'action'));
  }
  if (eventType === 'SLA_TRIGGERED') {
    return payload['escalationSkipped'] === true
      ? '逾時未升級'
      : '時限提醒已觸發';
  }
  if (eventType === 'TASK_REASSIGNED') return '管理者改派待辦';
  if (isHoldActivity(eventType, payload)) {
    if (eventType === 'ADHOC_DIRECTIVE_CREATED') return '加簽，等對方先簽';

    return eventType === 'ADHOC_DIRECTIVE_CANCELLED'
      ? '撤回加簽，回到原簽核人'
      : '加簽結束，回到原簽核人';
  }
  if (isNotifyWebhookActivity(eventType, payload)) {
    const endpointLabel = readNotifyWebhookEndpointLabel(payload);

    if (eventType === 'SERVICE_TASK_EXECUTED') {
      return `已通知外部系統：${endpointLabel}`;
    }

    return eventType === 'SERVICE_TASK_FAILED'
      ? `通知外部系統失敗：${endpointLabel}`
      : `管理者重新傳送外部系統通知：${endpointLabel}`;
  }

  return eventType;
}

export function readActivityPayload(
  activityLog: ActivityLogRecord,
): Readonly<Record<string, unknown>> {
  try {
    const payload = JSON.parse(activityLog.payloadJson) as unknown;

    return isRecord(payload) ? payload : {};
  } catch {
    return {};
  }
}

export function isActivityError(
  activityLog: ActivityLogRecord,
  payload: Readonly<Record<string, unknown>>,
): boolean {
  return (
    activityLog.eventType === 'SLA_TRIGGERED' ||
    activityLog.eventType === 'INSTANCE_EXPIRED' ||
    (activityLog.eventType === 'SERVICE_TASK_FAILED' &&
      isNotifyWebhookActivity(activityLog.eventType, payload)) ||
    readStringField(payload, 'action') === 'REJECTED' ||
    readStringField(payload, 'instanceState') === 'REJECTED'
  );
}

export function formatActivityDateTime(value: string): string {
  return formatDateTime(value);
}

function readTaskReassignedLabel(
  payload: Readonly<Record<string, unknown>>,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string | null {
  const fromMemberId = readStringField(payload, 'fromMemberId');
  const toMemberId = readStringField(payload, 'toMemberId');
  const reason = readStringField(payload, 'reason');
  // A group stage (parallel, any, quorum) moves one seat and leaves the task's
  // assignee alone, so the seat's holder was not the 原簽核人. Payloads from
  // before assigneeChanged existed keep the original wording.
  const fromLabel = payload.assigneeChanged === false ? '原座位' : '原簽核人';
  const trimmedReason = reason?.trim();
  const parts = [
    fromMemberId
      ? `${fromLabel}：${readMemberDisplayText(fromMemberId, memberProfilesById)}`
      : null,
    toMemberId
      ? `改派給：${readMemberDisplayText(toMemberId, memberProfilesById)}`
      : null,
  ];

  return (
    [
      parts.filter(isPresentText).join(' → '),
      trimmedReason ? `原因：${trimmedReason}` : null,
    ]
      .filter(isPresentText)
      .join(' · ') || null
  );
}

function readTaskCreatedDetail(
  payload: Readonly<Record<string, unknown>>,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string | null {
  // A SEQUENTIAL task opens one candidate at a time; show the whole order
  // rather than only the person who is up first.
  const sequentialMemberIds = readStringArrayField(
    payload,
    'sequentialCandidateMemberIds',
  );

  if (sequentialMemberIds.length) {
    return `簽核順序：${sequentialMemberIds
      .map((memberId) => readMemberDisplayText(memberId, memberProfilesById))
      .join(' → ')}`;
  }

  const assigneeMemberId = readStringField(payload, 'assigneeMemberId');
  const originalAssigneeMemberId = readStringField(
    payload,
    'originalAssigneeMemberId',
  );

  if (!assigneeMemberId) {
    const candidateMemberIds = readStringArrayField(
      payload,
      'candidateMemberIds',
    );

    return candidateMemberIds.length
      ? `候選簽核人：${candidateMemberIds
          .map((memberId) =>
            readMemberDisplayText(memberId, memberProfilesById),
          )
          .join('、')}`
      : null;
  }

  const assigneeLabel = readMemberDisplayText(
    assigneeMemberId,
    memberProfilesById,
  );
  const originalAssigneeLabel = readMemberDisplayText(
    originalAssigneeMemberId,
    memberProfilesById,
  );

  return originalAssigneeMemberId &&
    originalAssigneeMemberId !== assigneeMemberId
    ? `待簽人：${assigneeLabel}（原簽核人：${originalAssigneeLabel}）`
    : `待簽人：${assigneeLabel}`;
}

function readHoldActivityDetail(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string | null {
  const heldMemberId = readStringField(
    payload,
    eventType === 'TASK_HOLD_RELEASED' ? 'assigneeMemberId' : 'heldMemberId',
  );
  const signerMemberIds =
    eventType === 'ADHOC_DIRECTIVE_CREATED'
      ? readStringArrayField(payload, 'candidateMemberIds')
      : [];

  return (
    [
      signerMemberIds.length > 0
        ? `先簽：${signerMemberIds
            .map((memberId) =>
              readMemberDisplayText(memberId, memberProfilesById),
            )
            .join('、')}`
        : null,
      heldMemberId
        ? `${signerMemberIds.length > 0 ? '簽完回到' : '輪到'}：${readMemberDisplayText(
            heldMemberId,
            memberProfilesById,
          )}`
        : null,
    ]
      .filter(isPresentText)
      .join(' → ') || null
  );
}

function readActivityDetail(
  activityLog: ActivityLogRecord,
  payload: Readonly<Record<string, unknown>>,
  workflow: WorkflowDefinition | null,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string | null {
  if (activityLog.eventType === 'INSTANCE_STARTED') {
    // The actor of this event is the applicant; the payload says who pressed
    // submit. Nothing is shown when they are the same person.
    return readSubmittedOnBehalfLabel(
      {
        initiatorMemberId: activityLog.actorMemberId,
        submittedByMemberId: readStringField(payload, 'submittedByMemberId'),
      },
      memberProfilesById,
    );
  }

  if (activityLog.eventType === 'TASK_REASSIGNED') {
    // The actor is the administrator; the payload says whose seat moved to
    // whom and why. Without this the entry only showed the node and the
    // administrator, so a reassigned case no longer said who it had been
    // waiting on (usually someone who has left).
    return readTaskReassignedLabel(payload, memberProfilesById);
  }

  if (activityLog.eventType === 'TASK_STAGE_MOVED') {
    // The entry's own node is the stage it left; the payload has the rest.
    const toNodeId = readStringField(payload, 'toNodeId');
    const toNodeLabel = workflow?.nodes.find((node) => node.id === toNodeId)
      ?.data.label;
    const reason = readStringField(payload, 'reason')?.trim();

    return (
      [
        toNodeId ? `移轉到：${toNodeLabel || toNodeId}` : null,
        reason ? `原因：${reason}` : null,
      ]
        .filter(isPresentText)
        .join('；') || null
    );
  }

  if (isHoldActivity(activityLog.eventType, payload)) {
    return readHoldActivityDetail(
      activityLog.eventType,
      payload,
      memberProfilesById,
    );
  }

  if (activityLog.eventType === 'TASK_CANDIDATE_ACTIVATED') {
    const candidateMemberId = readStringField(payload, 'candidateMemberId');
    const previousMemberId = readStringField(payload, 'previousMemberId');

    if (!candidateMemberId) {
      return null;
    }

    const candidateLabel = readMemberDisplayText(
      candidateMemberId,
      memberProfilesById,
    );

    return previousMemberId
      ? `輪到：${candidateLabel}（前一位：${readMemberDisplayText(
          previousMemberId,
          memberProfilesById,
        )}）`
      : `輪到：${candidateLabel}`;
  }

  if (activityLog.eventType === 'TASK_CREATED') {
    const waivedMemberIds = readStringArrayField(
      payload,
      'waivedChainMemberIds',
    );

    return (
      [
        readTaskCreatedDetail(payload, memberProfilesById),
        waivedMemberIds.length > 0
          ? `已排除：${waivedMemberIds
              .map((memberId) =>
                readMemberDisplayText(memberId, memberProfilesById),
              )
              .join('、')}（${FORM_MEMBER_SKIP_REASON}）`
          : null,
      ]
        .filter(isPresentText)
        .join(' · ') || null
    );
  }

  if (payload['escalationSkipped'] === true) {
    return '原因：上層主管皆不可簽核此關，或已在此關的簽核名單中';
  }

  if (activityLog.eventType === 'TASK_DECIDED') {
    const action = readStringField(payload, 'action');
    const comment = readStringField(payload, 'comment');
    const decisionLabel = action
      ? `決議：${readTaskDecisionActionLabel(action)}`
      : null;

    const transferToMemberId = readStringField(payload, 'transferToMemberId');

    return action === 'REJECTED' && comment
      ? [decisionLabel, `拒絕原因：${comment}`]
          .filter(isPresentText)
          .join(' · ')
      : action === 'APPROVED' && comment
        ? [decisionLabel, `同意說明：${comment}`]
            .filter(isPresentText)
            .join(' · ')
        : action === 'TRANSFERRED'
          ? [
              decisionLabel,
              `轉派給：${readMemberDisplayText(
                transferToMemberId,
                memberProfilesById,
              )}`,
            ]
              .filter(isPresentText)
              .join(' · ')
          : decisionLabel;
  }

  if (isFormMemberSkip(activityLog.eventType, payload)) {
    return `原因：${FORM_MEMBER_SKIP_REASON}`;
  }

  if (activityLog.eventType === 'TOKEN_ADVANCED') {
    const action = readStringField(payload, 'action');

    if (action) {
      return `流程結果：${readTaskDecisionActionLabel(action)}`;
    }

    const arrivedCount = readNumberField(payload, 'arrivedCount');
    const requiredCount = readNumberField(payload, 'requiredCount');

    if (arrivedCount !== null && requiredCount !== null) {
      return `等待匯合：${arrivedCount}/${requiredCount}`;
    }

    const fromNodeId = readStringField(payload, 'fromNodeId');
    const toNodeId = readStringField(payload, 'toNodeId');

    if (fromNodeId && toNodeId) {
      return `由 ${readNodeDisplayLabel(fromNodeId, workflow)} 前進至 ${readNodeDisplayLabel(toNodeId, workflow)}`;
    }
  }

  if (activityLog.eventType === 'ENGINE_PROCESS_REQUESTED') {
    const state = readStringField(payload, 'state');

    return state ? `案件狀態：${readInstanceStateLabel(state)}` : null;
  }

  return null;
}

export function readActivityDetailParts(
  activityLog: ActivityLogRecord,
  payload: Readonly<Record<string, unknown>>,
  workflow: WorkflowDefinition | null,
  taskDecisionsByTaskId: ReadonlyMap<string, TaskDecisionRecord>,
  signaturesById: ReadonlyMap<string, SignatureRecord>,
  signatureVerification: SignatureVerificationRecord | null,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
  formSchema: FormDefinitionSchema | null = null,
  taskDecisions: readonly TaskDecisionRecord[] | null = null,
): readonly ActivityStepDescriptionPart[] {
  if (activityLog.eventType === 'INSTANCE_RESUBMITTED') {
    return [
      readCommentDescriptionPart(
        '簽核意見',
        readStringField(payload, 'comment'),
      ),
    ].filter(isActivityDescriptionPart);
  }

  if (activityLog.eventType === 'INSTANCE_RECALLED') {
    return [
      readCommentDescriptionPart(
        '收回原因',
        readStringField(payload, 'comment'),
      ),
    ].filter(isActivityDescriptionPart);
  }

  if (activityLog.eventType === 'TASK_RECALLED') {
    return [
      readCommentDescriptionPart(
        '取回原因',
        readStringField(payload, 'comment'),
      ),
    ].filter(isActivityDescriptionPart);
  }

  if (activityLog.eventType !== 'TASK_DECIDED') {
    return [
      readTextDescriptionPart(
        readActivityDetail(
          activityLog,
          payload,
          workflow,
          memberProfilesById,
        ),
      ),
    ].filter(isActivityDescriptionPart);
  }

  const taskDecision = readLoggedTaskDecision(
    activityLog,
    payload,
    taskDecisionsByTaskId,
    taskDecisions,
  );
  const action =
    readStringField(payload, 'action') ?? taskDecision?.action ?? null;
  const comment =
    readStringField(payload, 'comment') ?? taskDecision?.comment ?? null;
  const transferToMemberId =
    readStringField(payload, 'transferToMemberId') ??
    taskDecision?.transferToMemberId ??
    null;
  const signatureId =
    readStringField(payload, 'signatureId') ??
    taskDecision?.signatureId ??
    null;
  const signature = signatureId ? signaturesById.get(signatureId) : null;
  const decisionLabel = action
    ? `決議：${readTaskDecisionActionLabel(action)}`
    : null;

  return [
    readTextDescriptionPart(decisionLabel),
    action === 'REJECTED'
      ? readCommentDescriptionPart('拒絕原因', comment ?? '-', 'danger')
      : null,
    action === 'APPROVED'
      ? readCommentDescriptionPart('同意說明', comment)
      : null,
    action === 'RETURNED'
      ? readCommentDescriptionPart('退回說明', comment ?? '-')
      : null,
    action === 'TRANSFERRED'
      ? readTextDescriptionPart(
          `轉派給：${readMemberDisplayText(
            transferToMemberId,
            memberProfilesById,
          )}`,
        )
      : null,
    action === 'TRANSFERRED'
      ? readCommentDescriptionPart('轉派說明', comment ?? '-')
      : null,
    readTextDescriptionPart(readChangedFieldsText(payload, formSchema)),
    signature
      ? readTextDescriptionPart(
          signatureVerification?.valid
            ? `簽章：已驗證（${readShortHash(signature.signedPayloadHash)}）`
            : `簽章：待檢查（${readShortHash(signature.signedPayloadHash)}）`,
        )
      : null,
  ].filter(isActivityDescriptionPart);
}

/**
 * The decision a `TASK_DECIDED` log records, for the fields its payload left
 * out. A sequential or countersign task has several signers, so the decision
 * must be this log's own: the one its `decisionId` names, or for a log written
 * without one (the rows `reset-demo-data` seeds), the same member's decision
 * made closest to the log. Otherwise one signer would show another's comment,
 * action, transfer target or signature.
 *
 * With the full list that holds for every signer. With only the newest decision
 * per task, a log that is not the newest on its task gets nothing.
 */
function readLoggedTaskDecision(
  activityLog: ActivityLogRecord,
  payload: Readonly<Record<string, unknown>>,
  taskDecisionsByTaskId: ReadonlyMap<string, TaskDecisionRecord>,
  taskDecisions: readonly TaskDecisionRecord[] | null,
): TaskDecisionRecord | null {
  const taskId = activityLog.taskId;

  if (!taskId) {
    return null;
  }

  const decisionId = readStringField(payload, 'decisionId');
  const isOwnDecision = (decision: TaskDecisionRecord): boolean =>
    decisionId
      ? decision.id === decisionId
      : decision.decidedByMemberId === activityLog.actorMemberId;

  if (!taskDecisions) {
    const latest = taskDecisionsByTaskId.get(taskId) ?? null;

    return latest && isOwnDecision(latest) ? latest : null;
  }

  return readDecisionClosestTo(
    taskDecisions.filter(
      (decision): boolean =>
        decision.taskId === taskId && isOwnDecision(decision),
    ),
    new Date(activityLog.createdAt).getTime(),
  );
}

function readDecisionClosestTo(
  decisions: readonly TaskDecisionRecord[],
  time: number,
): TaskDecisionRecord | null {
  const readDistance = (decision: TaskDecisionRecord): number =>
    Math.abs(readDecisionTime(decision) - time);
  const isCloser = (
    decision: TaskDecisionRecord,
    closest: TaskDecisionRecord,
  ): boolean => {
    const byDistance = readDistance(decision) - readDistance(closest);

    // NaN when the log time or both decision times do not parse.
    return byDistance < 0 ||
      (!(byDistance > 0) && compareTaskDecisionDesc(decision, closest) < 0);
  };

  return decisions.reduce<TaskDecisionRecord | null>(
    (closest, decision): TaskDecisionRecord =>
      !closest || isCloser(decision, closest) ? decision : closest,
    null,
  );
}

/**
 * 「補填 N 個欄位：<label>、<label>」 for an approval that filled in fields
 * (`TASK_DECIDED.payload.changedFieldKeys`); names only, never values.
 */
function readChangedFieldsText(
  payload: Readonly<Record<string, unknown>>,
  formSchema: FormDefinitionSchema | null,
): string | null {
  const changed = payload['changedFieldKeys'];

  if (!Array.isArray(changed)) {
    return null;
  }

  const fieldKeys = changed.filter(
    (fieldKey): fieldKey is string =>
      typeof fieldKey === 'string' && fieldKey !== '',
  );

  if (fieldKeys.length === 0) {
    return null;
  }

  const labels = fieldKeys.map(
    (fieldKey) =>
      formSchema?.fields.find((field) => field.fieldKey === fieldKey)?.label ||
      fieldKey,
  );

  return `補填 ${fieldKeys.length} 個欄位：${labels.join('、')}`;
}

export function isFutureTimelineNode(
  node: WorkflowNode,
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  instanceState: ApprovalInstanceRecord['state'],
  representedNodeIds: ReadonlySet<string>,
): boolean {
  if (node.type === 'startEvent' || representedNodeIds.has(node.id)) {
    return false;
  }

  if (instanceState === 'REJECTED') {
    return true;
  }

  const state = readNodeRuntimeState(node, tasks, tokens, instanceState);

  return state.tone === 'neutral' || state.tone === 'waiting';
}

export function readFutureTimelineNodes(
  workflow: WorkflowDefinition,
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  instanceState: ApprovalInstanceRecord['state'],
  representedNodeIds: ReadonlySet<string>,
): readonly WorkflowNode[] {
  if (instanceState !== 'RUNNING' && instanceState !== 'REJECTED') {
    return [];
  }

  const futureNodes = workflow.nodes.filter((node) =>
    isFutureTimelineNode(
      node,
      tasks,
      tokens,
      instanceState,
      representedNodeIds,
    ),
  );
  const reachableDistances = readReachableFutureNodeDistances(
    workflow,
    futureNodes,
    tasks,
    tokens,
    representedNodeIds,
  );
  const originalNodeIndexes = new Map(
    workflow.nodes.map((node, index) => [node.id, index]),
  );

  return futureNodes
    .filter((node) => reachableDistances.has(node.id))
    .sort((left, right) => {
      const leftDistance = reachableDistances.get(left.id) ?? 0;
      const rightDistance = reachableDistances.get(right.id) ?? 0;

      if (leftDistance !== rightDistance) {
        return leftDistance - rightDistance;
      }

      if (left.position.x !== right.position.x) {
        return left.position.x - right.position.x;
      }

      if (left.position.y !== right.position.y) {
        return left.position.y - right.position.y;
      }

      return (
        (originalNodeIndexes.get(left.id) ?? 0) -
        (originalNodeIndexes.get(right.id) ?? 0)
      );
    });
}

function readReachableFutureNodeDistances(
  workflow: WorkflowDefinition,
  futureNodes: readonly WorkflowNode[],
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  representedNodeIds: ReadonlySet<string>,
): ReadonlyMap<string, number> {
  const futureNodeIds = new Set(futureNodes.map((node) => node.id));
  const outgoingNodeIds = workflow.edges.reduce<
    ReadonlyMap<string, readonly string[]>
  >((groups, edge) => {
    const nextTargets = [...(groups.get(edge.source) ?? []), edge.target];

    return new Map(groups).set(edge.source, nextTargets);
  }, new Map());
  const frontierNodeIds = readFutureTimelineFrontierNodeIds(
    workflow,
    tasks,
    tokens,
    representedNodeIds,
  );

  return frontierNodeIds.reduce<ReadonlyMap<string, number>>(
    (distances, nodeId) =>
      mergeFutureNodeDistances(
        distances,
        readFutureNodeDistancesFrom(nodeId, outgoingNodeIds, futureNodeIds),
      ),
    new Map(),
  );
}

function readFutureTimelineFrontierNodeIds(
  workflow: WorkflowDefinition,
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  representedNodeIds: ReadonlySet<string>,
): readonly string[] {
  const tokenNodeIds = tokens
    .filter((token) => token.status === 'ACTIVE' || token.status === 'WAITING')
    .map((token) => token.currentNodeId);
  const pendingTaskNodeIds = tasks
    .filter(isPendingTask)
    .map((task) => task.nodeId);
  const representedFrontierNodeIds = workflow.nodes
    .filter((node) => representedNodeIds.has(node.id))
    .map((node) => node.id);
  const activeFrontierNodeIds = [
    ...new Set([
      ...tokenNodeIds,
      ...pendingTaskNodeIds,
      ...representedFrontierNodeIds,
    ]),
  ];
  const startNodeIds = workflow.nodes
    .filter((node) => node.type === 'startEvent')
    .map((node) => node.id);

  return activeFrontierNodeIds.length > 0
    ? activeFrontierNodeIds
    : startNodeIds;
}

function readFutureNodeDistancesFrom(
  startNodeId: string,
  outgoingNodeIds: ReadonlyMap<string, readonly string[]>,
  futureNodeIds: ReadonlySet<string>,
): ReadonlyMap<string, number> {
  const initialQueue: readonly {
    readonly distance: number;
    readonly nodeId: string;
  }[] = [{ distance: 0, nodeId: startNodeId }];

  return walkFutureNodeDistances(initialQueue, outgoingNodeIds, futureNodeIds);
}

function walkFutureNodeDistances(
  queue: readonly { readonly distance: number; readonly nodeId: string }[],
  outgoingNodeIds: ReadonlyMap<string, readonly string[]>,
  futureNodeIds: ReadonlySet<string>,
  visitedNodeIds: ReadonlySet<string> = new Set(),
  distances: ReadonlyMap<string, number> = new Map(),
): ReadonlyMap<string, number> {
  const [current, ...restQueue] = queue;

  if (!current) {
    return distances;
  }

  if (visitedNodeIds.has(current.nodeId)) {
    return walkFutureNodeDistances(
      restQueue,
      outgoingNodeIds,
      futureNodeIds,
      visitedNodeIds,
      distances,
    );
  }

  const nextVisitedNodeIds = new Set(visitedNodeIds).add(current.nodeId);
  const nextDistances = futureNodeIds.has(current.nodeId)
    ? new Map(distances).set(
        current.nodeId,
        Math.min(
          distances.get(current.nodeId) ?? current.distance,
          current.distance,
        ),
      )
    : distances;
  const nextQueue = [
    ...restQueue,
    ...(outgoingNodeIds.get(current.nodeId) ?? []).map((nodeId) => ({
      distance: current.distance + 1,
      nodeId,
    })),
  ];

  return walkFutureNodeDistances(
    nextQueue,
    outgoingNodeIds,
    futureNodeIds,
    nextVisitedNodeIds,
    nextDistances,
  );
}

function mergeFutureNodeDistances(
  currentDistances: ReadonlyMap<string, number>,
  nextDistances: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> {
  return [...nextDistances.entries()].reduce<ReadonlyMap<string, number>>(
    (mergedDistances, [nodeId, distance]) =>
      new Map(mergedDistances).set(
        nodeId,
        Math.min(mergedDistances.get(nodeId) ?? distance, distance),
      ),
    currentDistances,
  );
}

export function readFutureNodeStepTitle(node: WorkflowNode): string {
  if (node.type === 'userTask') return `未來簽核：${node.data.label}`;
  if (node.type === 'serviceTask') return `未來知會：${node.data.label}`;
  if (node.type === 'exclusiveGateway') return `未來分流：${node.data.label}`;
  if (node.type === 'parallelGateway') return `未來匯合：${node.data.label}`;
  if (node.type === 'endEvent') return `流程完成：${node.data.label}`;

  return `未來節點：${node.data.label}`;
}

export function readActivityStepRecords(
  activityLogs: readonly ActivityLogRecord[],
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  workflow: WorkflowDefinition | null,
  instanceState: ApprovalInstanceRecord['state'],
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
  taskDecisionsByTaskId: ReadonlyMap<string, TaskDecisionRecord>,
  signaturesById: ReadonlyMap<string, SignatureRecord>,
  signatureVerification: SignatureVerificationRecord | null,
  formSchema: FormDefinitionSchema | null = null,
  taskDecisions: readonly TaskDecisionRecord[] | null = null,
): ActivityStepRecord[] {
  // Grouped once, so each log searches only its own task's decisions.
  const decisionsByTaskId = taskDecisions
    ? groupTaskDecisionsByTaskId(taskDecisions)
    : null;
  const historySteps = activityLogs
    .filter(isUserMeaningfulActivity)
    .map((activityLog): ActivityStepRecord => {
      const payload = readActivityPayload(activityLog);
      const nodeLabel = activityLog.nodeId
        ? readNodeDisplayLabel(activityLog.nodeId, workflow)
        : null;
      const descriptionParts = [
        readTextDescriptionPart(
          nodeLabel ? `節點：${nodeLabel}` : '節點：全流程',
        ),
        readMemberDescriptionPart(
          '操作者',
          activityLog.actorMemberId,
          memberProfilesById,
          '系統',
          readStringField(payload, 'impersonatorMemberId'),
        ),
        readTextDescriptionPart(
          `時間：${formatActivityDateTime(activityLog.createdAt)}`,
        ),
        ...readActivityDetailParts(
          activityLog,
          payload,
          workflow,
          taskDecisionsByTaskId,
          signaturesById,
          signatureVerification,
          memberProfilesById,
          formSchema,
          decisionsByTaskId
            ? (decisionsByTaskId.get(activityLog.taskId ?? '') ?? [])
            : null,
        ),
      ].filter(isActivityDescriptionPart);

      return {
        descriptionParts,
        error: isActivityError(activityLog, payload),
        id: activityLog.id,
        title: readActivityEventLabel(activityLog.eventType, payload),
      };
    });
  const pendingTaskSteps = tasks.filter(isOpenTask).map(
    (task): ActivityStepRecord => ({
      descriptionParts: [
        readTextDescriptionPart(
          `節點：${readNodeDisplayLabel(task.nodeId, workflow)}`,
        ),
        readMemberDescriptionPart(
          '處理者',
          task.assigneeMemberId,
          memberProfilesById,
          '未指定',
        ),
        readOriginalAssigneeDescriptionPart(task, memberProfilesById),
        readTextDescriptionPart(
          `建立時間：${formatActivityDateTime(task.createdAt)}`,
        ),
      ].filter(isActivityDescriptionPart),
      error: false,
      id: `pending-task-${task.id}`,
      title:
        task.status === 'ON_HOLD'
          ? '等待加簽'
          : task.status === 'IN_PROGRESS'
            ? '簽核處理中'
            : '等待簽核處理',
    }),
  );
  const representedNodeIds = new Set(
    [
      ...activityLogs
        .filter(isUserMeaningfulActivity)
        .map((activityLog) => activityLog.nodeId),
      ...tasks.map((task) => task.nodeId),
    ].filter(isPresentText),
  );
  const futureNodeSteps = workflow
    ? readFutureTimelineNodes(
        workflow,
        tasks,
        tokens,
        instanceState,
        representedNodeIds,
      ).map(
        (node): ActivityStepRecord => ({
          descriptionParts: [
            readTextDescriptionPart(
              `${readNodeKindLabel(node.type)} · 尚未抵達`,
            ),
          ].filter(isActivityDescriptionPart),
          error: false,
          forcePending: true,
          id: `future-node-${node.id}`,
          title: readFutureNodeStepTitle(node),
        }),
      )
    : [];

  return [...historySteps, ...pendingTaskSteps, ...futureNodeSteps];
}

// ---------------------------------------------------------------------------
// Node runtime state (used by flow canvas AND history)
// ---------------------------------------------------------------------------

type RuntimeTone = 'cancelled' | 'completed' | 'current' | 'neutral' | 'waiting';

const END_EVENT_STATUS: Readonly<
  Record<string, Readonly<{ statusLabel: string; tone: RuntimeTone }>>
> = {
  APPROVED: { statusLabel: '已完成', tone: 'completed' },
  CANCELLED: { statusLabel: '已取消', tone: 'cancelled' },
  EXPIRED: { statusLabel: '已逾期終止', tone: 'cancelled' },
  REJECTED: { statusLabel: '已拒絕', tone: 'cancelled' },
};

export function readNodeRuntimeState(
  node: WorkflowNode,
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  instanceState: string,
  formMemberSkippedNodeIds: ReadonlySet<string> = new Set(),
): Readonly<{
  secondaryLabel: string;
  statusLabel: string;
  tone: RuntimeTone;
}> {
  const nodeTasks = tasks.filter((task) => task.nodeId === node.id);
  const pendingTask = nodeTasks.find(
    (task) => task.status === 'PENDING' || task.status === 'IN_PROGRESS',
  );
  const cancelledTask = nodeTasks.find((task) => task.status === 'CANCELLED');
  const completedTask = nodeTasks.find((task) => task.status === 'COMPLETED');
  const nodeTokens = tokens.filter((token) => token.currentNodeId === node.id);
  const activeToken = nodeTokens.find((token) => token.status === 'ACTIVE');
  const waitingToken = nodeTokens.find((token) => token.status === 'WAITING');

  if (pendingTask) {
    return {
      secondaryLabel: `處理者 ${readTaskAssigneeLabel(pendingTask)}`,
      statusLabel: '待處理',
      tone: 'current',
    };
  }

  // Ahead of the earlier rounds' tasks, which the skip replaced.
  if (formMemberSkippedNodeIds.has(node.id) && !activeToken && !waitingToken) {
    return {
      secondaryLabel: FORM_MEMBER_SKIP_REASON,
      statusLabel: '已略過',
      tone: 'completed',
    };
  }

  if (cancelledTask) {
    return {
      secondaryLabel: `已取消 ${readTaskAssigneeLabel(cancelledTask)}`,
      statusLabel: '已取消',
      tone: 'cancelled',
    };
  }

  if (completedTask) {
    return {
      secondaryLabel: `已完成 ${readTaskAssigneeLabel(completedTask)}`,
      statusLabel: '已完成',
      tone: 'completed',
    };
  }

  if (activeToken) {
    return {
      secondaryLabel: `token ${activeToken.id}`,
      statusLabel: '執行中',
      tone: 'current',
    };
  }

  if (waitingToken) {
    return {
      secondaryLabel: `token ${waitingToken.id}`,
      statusLabel: '等待前置',
      tone: 'waiting',
    };
  }

  if (node.type === 'startEvent') {
    return {
      secondaryLabel: '流程已發起',
      statusLabel: '已發起',
      tone: 'completed',
    };
  }

  const endEventStatus =
    node.type === 'endEvent' ? END_EVENT_STATUS[instanceState] : undefined;

  // Only a closed instance has an outcome to show on its end node. Every
  // non-running state used to read 已完成 here — a cancelled, expired or
  // returned case included.
  if (endEventStatus) {
    return { ...endEventStatus, secondaryLabel: instanceState };
  }

  return {
    secondaryLabel: readNodeKindLabel(node.type),
    statusLabel: '未抵達',
    tone: 'neutral',
  };
}
