'use client';

import {
  ChangeEvent,
  CSSProperties,
  forwardRef,
  Fragment,
  ReactElement,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AutoComplete,
  Badge,
  Button,
  Checkbox,
  Description,
  DescriptionContent,
  Input,
  Message,
  Modal,
  Select,
  Table,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import type { TableColumn } from '@mezzanine-ui/core/table';
import {
  ActivityLogRecord,
  AdhocDirectiveRecord,
  AdhocPreApprovalRejectBehavior,
  ApprovalInstanceRecord,
  MemberProfileRecord,
  TaskRecord,
  cancelAdhocDirective,
  configureAdhocCompletionNotification,
  configureAdhocStageNotification,
  decideTask,
  listAdhocTargetCandidates,
  requestAdhocCountersign,
  requestAdhocPreApproval,
  searchAdhocTargetPositionOptions,
  searchMembers,
} from '@rytass/bpm-core-client/workflow';
import { readFormDataIssues, readRequestErrorCode } from '@rytass/bpm-core-client';
import { searchOrgUnitOptions } from '@rytass/bpm-core-client/organization';
import type { FormDataIssue } from '@rytass/bpm-core-shared/form';
import {
  TASK_ACTION_ERROR_CODES,
  TASK_ON_HOLD_ERROR_CODE,
} from '@rytass/bpm-core-shared/status';
import { formatDateTime } from '../../../../lib/format-date-time';
import {
  BPMResponsiveTable,
  type BPMResponsiveColumn,
} from '../../../../lib/responsive';
import { readTaskNodeText } from '../../../../lib/task-node-label';
import { BPMFormField } from '../../../../components/bpm-form-field';
import { BPMInlineMessage } from '../../../../components/bpm-inline-message';
import { CommentPhrasePicker } from '../../../../components/comment-phrase-picker';
import {
  readFillFieldCount,
  readFillFieldCountLabel,
  type FillFieldCountLabel,
  type FillSummaryItem,
} from '../../approver-filled-form';
import {
  ADHOC_MULTIPLE_SIGNERS_HINT,
  ADHOC_TARGET_LOOKUP_LABELS,
  AdhocBulkAddNotice,
  AdhocLookupMode,
  AdhocTargetLookupKind,
  MemberOption,
  TaskRow,
  mergeAdhocMemberOptions,
  readActingTask,
  readAdhocBulkAddNotice,
  readAdhocCandidateMemberOption,
  readAdhocGroupOptionLabel,
  readAdhocLookupResultOutcome,
  readAdhocTargetCandidatesArgs,
  readErrorMessage,
  readMemberDisplayText,
  readMemberOption,
  isHoldingPreApproval,
  isPresentMemberOption,
  readAdhocTargetDraft,
  readMemberOptionFromValue,
  readNodeDisplayLabel,
  isLastApprovedReturnNode,
  readReturnTargetOptions,
  readTaskAssigneeLabel,
  readTaskStatusText,
  readUniqueMemberOption,
} from './shared';
import { useBPMLanguage } from '../../../../lib/language-provider';
import { useStableCallback } from '../../../../lib/use-stable-callback';

const REJECT_REASON_FORM_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  width: '100%',
};

const REJECT_REASON_TEXTAREA_STYLE: CSSProperties = {
  minWidth: '100%',
  width: '100%',
};

const MODAL_FORM_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  width: '100%',
};

const SECTION_TABLE_STYLE: CSSProperties = {
  marginTop: 12,
};

const SECTION_SUBHEADING_STYLE: CSSProperties = {
  marginTop: 24,
};

const STALE_TABLE_ROW_STYLE: CSSProperties = {
  display: 'grid',
  gap: 4,
};

const STALE_TASK_MESSAGE = '這筆待辦已經處理過了';
// Only the page noticed: the case may have been withdrawn or the task moved to
// somebody else, so this does not say the task was dealt with.
const CHANGED_TASK_MESSAGE = '這筆待辦的狀態已經變了';
// Set on hold from another window: it was not dealt with, and comes back.
const HELD_TASK_MESSAGE = '這筆待辦正在等加簽的人先簽';
const ENDED_PRE_APPROVAL_MESSAGE = '這筆加簽已經結束，不能撤回了';
const STALE_TASK_WINDOW_NOTE =
  '，這次沒有送出。填過的內容還在，需要的話請先複製，再關閉視窗。';

const STALE_TASK_CODES: readonly string[] = [
  ...Object.values(TASK_ACTION_ERROR_CODES),
  TASK_ON_HOLD_ERROR_CODE,
];

/**
 * What an open decision window showed when the server said the task was
 * already dealt with. The reload that follows takes these off the current
 * task, so the window keeps its own copy.
 */
interface StaleDecision {
  readonly fillSummary: readonly FillSummaryItem[];
  readonly message: string;
  readonly returnTarget: Readonly<{ id: string; name: string }> | null;
}

/**
 * The task an open decision window was opened for, with what it last showed of
 * that task. A reload for any reason can move the page to another task, and
 * takes the filled values with it.
 */
interface DecisionWindow {
  readonly fillSummary: readonly FillSummaryItem[];
  readonly returnTarget: Readonly<{ id: string; name: string }> | null;
  readonly taskId: string | null;
}

/** The server refused because the task no longer waits for this member. */
function isStaleTaskError(requestError: unknown): boolean {
  const code = readRequestErrorCode(requestError);

  return code !== null && STALE_TASK_CODES.includes(code);
}

function readStaleTaskMessage(requestError: unknown): string {
  return readRequestErrorCode(requestError) === TASK_ON_HOLD_ERROR_CODE
    ? HELD_TASK_MESSAGE
    : STALE_TASK_MESSAGE;
}

function applyFullWidthTextareaHost(element: HTMLDivElement | null): void {
  if (!element) {
    return;
  }

  element.style.width = '100%';
}

/**
 * Imperative handle exposed by InstanceTasksSection via ref.
 * The container uses these to wire PageHeader action buttons to the
 * section's internal modal state without lifting state up.
 */
export type AdhocActionMode =
  | 'COMPLETION_NOTIFY'
  | 'COUNTERSIGN'
  | 'PRE_APPROVAL'
  | 'STAGE_NOTIFY';

export interface InstanceTasksSectionHandle {
  /** Whether a task action (decision) is currently in flight. */
  readonly deciding: boolean;
  /** Whether the current user has an actionable pending task. */
  readonly hasCurrentTask: boolean;
  /** Whether the current task's node allows a return action. */
  readonly canReturnCurrentTask: boolean;
  /** Whether the current task's node allows a reject action. */
  readonly canRejectCurrentTask: boolean;
  /** Whether the current task's node allows a transfer action. */
  readonly canTransferCurrentTask: boolean;
  /** Whether the current task's node allows ad-hoc countersign/pre-approval. */
  readonly canAddSignerCurrentTask: boolean;
  /** Opens the reject-reason modal. */
  openRejectModal(): void;
  /** Opens the return modal. */
  openReturnModal(): void;
  /** Opens the transfer modal. */
  openTransferModal(): void;
  /** Opens the ad-hoc action modal in the given mode. */
  openAdhocModal(mode: AdhocActionMode): void;
  /** Opens the approve-comment modal. */
  handleApprove(): void;
}

/** What approving the viewer's fill task sends along with the decision. */
export interface InstanceTasksSectionFill {
  /** `ApprovalInstance.formDataFingerprint` the fill was made against. */
  readonly expectedFormDataFingerprint: string;
  /** Every key the node lets the approver fill (`readFillPayload`). */
  readonly formData: Readonly<Record<string, unknown>>;
  /** One line per fill field, listed in the approve dialog. */
  readonly summary: readonly FillSummaryItem[];
}

export interface InstanceTasksSectionProps {
  /**
   * The activity logs of this instance, in write order. Only the return dialog
   * of a `PREVIOUS` node with `returnBehavior.returnToLastApprovedStage` reads
   * them, to show the stage the engine will return to; without them that
   * dialog shows 「系統判定：前面最近一位同意的關卡」 instead. The return of such
   * a node is sent with `returnToNodeId: null` either way, so the engine decides
   * the target and a missing or out-of-date `activityLogs` never causes a 409.
   */
  readonly activityLogs?: readonly ActivityLogRecord[];
  /**
   * Present when the viewer's task fills in fields: approving sends it, and
   * the approve dialog lists it. The container validates before opening.
   */
  readonly fill?: InstanceTasksSectionFill | null;
  /**
   * Gets the server's message when approving with `fill` fails. Returning
   * `true` means the container showed it (a conflict or field errors), so the
   * dialog closes instead of repeating it.
   */
  readonly onFillApproveError?: (
    message: string,
    formDataIssues?: readonly FormDataIssue[],
    code?: string | null,
  ) => boolean;
  /** All tasks for this instance. */
  readonly tasks: readonly TaskRecord[];
  /** Ad-hoc directives recorded on this instance. */
  readonly adhocDirectives: readonly AdhocDirectiveRecord[];
  /** The loaded approval instance (used to read workflowSnapshot node labels). */
  readonly instance: ApprovalInstanceRecord | null;
  /** Member profiles indexed by memberId, for displaying assignee labels. */
  readonly memberProfilesById: ReadonlyMap<string, MemberProfileRecord>;
  /** The currently authenticated member's id. */
  readonly currentMemberId: string | null;
  /**
   * Called after any task decision action (approve / reject / return /
   * transfer) completes successfully. The container should refresh data.
   */
  readonly onChanged: () => void | Promise<void>;
  /**
   * Called whenever a task decision starts or settles. A container that puts
   * the decision buttons outside this section keeps them disabled from this,
   * rather than from `InstanceTasksSectionHandle.deciding`: a ref does not
   * re-render the container when the decision settles.
   */
  readonly onDecidingChange?: (deciding: boolean) => void;
  /**
   * Called when the section has a new error to show. A container that can
   * fold the section away unfolds it here.
   */
  readonly onError?: () => void;
  /**
   * The element of the 「任務」 title, `h2` by default. A container that puts
   * its own `h2` over the section passes `h3`.
   */
  readonly titleComponent?: 'h2' | 'h3';
}

const ADHOC_MODE_LABELS: Readonly<Record<AdhocActionMode, string>> = {
  COMPLETION_NOTIFY: '結案通知',
  COUNTERSIGN: '臨時會簽',
  PRE_APPROVAL: '臨時加簽',
  STAGE_NOTIFY: '階段完成通知',
};

const ADHOC_MODE_SUPPORTING_TEXT: Readonly<Record<AdhocActionMode, string>> = {
  COMPLETION_NOTIFY: '案件結案（核准、拒絕、取消）後通知。',
  COUNTERSIGN: '併入下一層簽核，需全部完成才繼續。',
  PRE_APPROVAL: '須先完成加簽，本階段才會往下一層。',
  STAGE_NOTIFY: '本階段完成後（不論通過與否）通知。',
};

const ADHOC_ON_REJECT_OPTIONS: readonly {
  readonly id: AdhocPreApprovalRejectBehavior;
  readonly name: string;
}[] = [
  { id: 'REJECT_INSTANCE', name: '加簽拒絕時整單駁回' },
  { id: 'RETURN_TO_ORIGIN', name: '加簽拒絕時退回給我重新處理' },
];

const ADHOC_ORDER_OPTIONS: readonly {
  readonly id: 'HOLD' | 'TOGETHER';
  readonly name: string;
}[] = [
  { id: 'TOGETHER', name: '同時簽核，我可以先簽' },
  { id: 'HOLD', name: '對方先簽，簽完再回到我' },
];

const ADHOC_HOLD_SUPPORTING_TEXT =
  '對方簽完前，這筆不會在你的待辦；簽完會再通知你。';

const ADHOC_NOTIFY_TARGET_OPTIONS: readonly {
  readonly id: 'MEMBER' | 'WEBHOOK';
  readonly name: string;
}[] = [
  { id: 'MEMBER', name: '指定成員' },
  { id: 'WEBHOOK', name: 'Webhook' },
];

const ADHOC_LOOKUP_MODE_OPTIONS: readonly {
  readonly id: AdhocLookupMode;
  readonly name: string;
}[] = [
  { id: 'NAME', name: '姓名或信箱' },
  { id: 'ORG_UNIT', name: '依部門' },
  { id: 'POSITION', name: '依職位' },
];

const ADHOC_LOOKUP_MENU_MAX_HEIGHT = 320;

const ADHOC_LOOKUP_ACTIONS_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 12,
};

/** One org unit or position in the add-signer dialog's picker (`id` + `name` for AutoComplete). */
type AdhocGroupOption = Readonly<{ id: string; name: string }>;

type AdhocDirectiveRow = Readonly<
  Record<string, unknown> &
    AdhocDirectiveRecord & {
      createdByLabel: string;
      key: string;
      targetLabel: string;
      typeLabel: string;
    }
>;

/**
 * Renders the tasks section of the approval instance detail page.
 * Contains the task table plus all decision action modals
 * (reject, return, transfer). Approve is also handled here via the
 * imperative handle exposed through the forwarded ref.
 */
export const InstanceTasksSection = forwardRef<
  InstanceTasksSectionHandle,
  InstanceTasksSectionProps
>(function InstanceTasksSection(
  {
    activityLogs,
    adhocDirectives,
    currentMemberId,
    fill = null,
    instance,
    memberProfilesById,
    onChanged,
    onDecidingChange,
    onError,
    onFillApproveError,
    tasks,
    titleComponent = 'h2',
  }: InstanceTasksSectionProps,
  ref,
): ReactElement {
  const language = useBPMLanguage();
  const [deciding, setDeciding] = useState(false);
  const [error, setShownError] = useState<string | null>(null);
  // Set until the refused window closes. The reload may give this member the
  // next stage's task, and the old window must not be able to sign that one.
  // The ref is for a confirm that arrives before the buttons re-render.
  const [staleDecision, setStaleDecision] = useState<StaleDecision | null>(
    null,
  );
  const staleDecisionRef = useRef(false);
  // Goes up each time the section moves to another case.
  const caseGenerationRef = useRef(0);
  const decisionWindowRef = useRef<DecisionWindow | null>(null);

  function bindDecisionWindow(): void {
    releaseStaleDecision();
    decisionWindowRef.current = {
      fillSummary: [],
      returnTarget: null,
      taskId: currentTask?.id ?? null,
    };
  }

  function releaseStaleDecision(): void {
    staleDecisionRef.current = false;
    setStaleDecision(null);
  }

  useEffect((): void => {
    onDecidingChange?.(deciding);
  }, [deciding, onDecidingChange]);

  // Told on every report, not on a change of text: the same sentence again
  // still has to unfold a container that was folded in between.
  function setError(message: string | null): void {
    setShownError(message);

    if (message) {
      onError?.();
    }
  }

  // Approve modal — the comment is optional here, unlike the reject reason.
  // Approving used to submit straight from the header button, so the decision
  // comment could never be filled in even though the API has always taken one.
  const [approveComment, setApproveComment] = useState('');
  const [approveModalOpen, setApproveModalOpen] = useState(false);

  // Reject modal
  const [rejectReason, setRejectReason] = useState('');
  const [rejectReasonError, setRejectReasonError] = useState<string | null>(null);
  const [rejectReasonModalOpen, setRejectReasonModalOpen] = useState(false);

  // Return modal
  const [returnComment, setReturnComment] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnTargetNodeId, setReturnTargetNodeId] = useState<string | null>(null);

  // Transfer modal
  const [transferComment, setTransferComment] = useState('');
  const [transferMember, setTransferMember] = useState<MemberOption | null>(null);
  const [transferMemberLoading, setTransferMemberLoading] = useState(false);
  const [transferMemberOptions, setTransferMemberOptions] = useState<
    readonly MemberOption[]
  >([]);
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  // Ad-hoc modal (countersign / pre-approval / stage & completion notify)
  const [adhocComment, setAdhocComment] = useState('');
  const [adhocMembers, setAdhocMembers] = useState<readonly MemberOption[]>(
    [],
  );
  const [adhocMemberLoading, setAdhocMemberLoading] = useState(false);
  const [adhocMemberOptions, setAdhocMemberOptions] = useState<
    readonly MemberOption[]
  >([]);
  const [adhocModalOpen, setAdhocModalOpen] = useState(false);
  const [adhocMode, setAdhocMode] = useState<AdhocActionMode>('COUNTERSIGN');
  const [adhocOnReject, setAdhocOnReject] =
    useState<AdhocPreApprovalRejectBehavior>('REJECT_INSTANCE');
  const [adhocHoldRequester, setAdhocHoldRequester] = useState(false);
  const [adhocSubmitting, setAdhocSubmitting] = useState(false);
  const [adhocTargetKind, setAdhocTargetKind] = useState<'MEMBER' | 'WEBHOOK'>(
    'MEMBER',
  );
  const [adhocWebhookUrl, setAdhocWebhookUrl] = useState('');
  // Lookup mode of the add-signer dialog: how people are found, and the state
  // of the lookup that adds a whole group at once.
  const [adhocLookupMode, setAdhocLookupMode] =
    useState<AdhocLookupMode>('NAME');
  const [adhocLookupLoading, setAdhocLookupLoading] = useState(false);
  const [adhocLookupNotice, setAdhocLookupNotice] =
    useState<AdhocBulkAddNotice | null>(null);
  const [adhocOrgUnit, setAdhocOrgUnit] = useState<AdhocGroupOption | null>(
    null,
  );
  const [adhocOrgUnitOptions, setAdhocOrgUnitOptions] = useState<
    readonly AdhocGroupOption[]
  >([]);
  const [adhocOrgUnitLoading, setAdhocOrgUnitLoading] = useState(false);
  const [adhocIncludeDescendants, setAdhocIncludeDescendants] = useState(false);
  const [adhocPosition, setAdhocPosition] = useState<AdhocGroupOption | null>(
    null,
  );
  const [adhocPositionOptions, setAdhocPositionOptions] = useState<
    readonly AdhocGroupOption[]
  >([]);
  const [adhocPositionLoading, setAdhocPositionLoading] = useState(false);
  // Counts requests: a result is used only while its number is still the
  // latest, and closing the dialog, switching lookup mode or a newer request
  // all move it on.
  const adhocLookupRequestRef = useRef(0);
  const adhocOrgUnitSearchRef = useRef(0);
  const adhocPositionSearchRef = useRef(0);
  // The signer list as last written. Every change goes through
  // `replaceAdhocMembers`, so a lookup that comes back reads the same list it
  // merges into, and its added / already-listed counts match what is written.
  const adhocMembersRef = useRef<readonly MemberOption[]>([]);

  function replaceAdhocMembers(next: readonly MemberOption[]): void {
    adhocMembersRef.current = next;
    setAdhocMembers(next);
  }

  const trimmedRejectReason = rejectReason.trim();
  const trimmedApproveComment = approveComment.trim();
  const trimmedReturnComment = returnComment.trim();
  const trimmedTransferComment = transferComment.trim();

  const currentTask = useMemo(
    (): TaskRecord | null =>
      readActingTask(tasks, currentMemberId),
    [currentMemberId, tasks],
  );

  const currentTaskNode = useMemo(
    () =>
      currentTask && instance
        ? (instance.workflowSnapshot.nodes.find(
            (node) => node.id === currentTask.nodeId,
          ) ?? null)
        : null,
    [currentTask, instance],
  );

  const returnTargetOptions = useMemo(
    (): readonly { readonly id: string; readonly name: string }[] =>
      currentTaskNode && instance
        ? readReturnTargetOptions(
            instance.workflowSnapshot,
            currentTaskNode,
            activityLogs,
          )
        : [],
    [activityLogs, currentTaskNode, instance],
  );

  const canReturnCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.returnBehavior.allowReturn;

  // Older workflow snapshots may not carry these fields. Preserve their
  // historical behaviour and only disable an action when it is explicitly
  // set to false.
  const canRejectCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.allowReject !== false;
  const canTransferCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.allowTransfer !== false;

  // Mirrors the engine rule so the approver is stopped in the modal instead of
  // by a server error after submitting.
  const returnCommentRequired =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.returnBehavior.requireComment === true;

  // Same as above for a person's approval. An ad-hoc task runs on the main
  // node, so its signer is held to the same setting.
  const approveCommentRequired =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.requireApprovalComment === true;
  const approveCommentMissing = approveCommentRequired && !trimmedApproveComment;

  const canAddSignerCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.allowAddSigner;

  // What can still be withdrawn: directives waiting to take effect, and a
  // pre-approval that keeps its requester waiting.
  const pendingAdhocDirectives = useMemo(
    (): readonly AdhocDirectiveRecord[] =>
      adhocDirectives.filter(
        (directive) =>
          directive.status === 'PENDING' ||
          isHoldingPreApproval(directive, tasks),
      ),
    [adhocDirectives, tasks],
  );

  const selectedReturnTargetOption =
    returnTargetOptions.find((option) => option.id === returnTargetNodeId) ??
    returnTargetOptions[0] ??
    null;

  // The engine computes the target of a return to the last approved stage and
  // refuses a different one, so the dialog sends none for such a node: what it
  // shows can be out of date, or missing without activity logs.
  const returnTargetDecidedByEngine =
    currentTaskNode !== null && isLastApprovedReturnNode(currentTaskNode);

  const taskRows = useMemo(
    (): TaskRow[] =>
      tasks.map((task) => ({
        ...task,
        assigneeLabel: readTaskAssigneeLabel(task, memberProfilesById),
        fillLabel: readOpenTaskFillLabel(
          task,
          instance?.workflowSnapshot ?? null,
        ),
        key: task.id,
        // This view holds the snapshot, so it resolves the name itself rather
        // than trusting the server-sent `task.nodeLabel`.
        nodeLabel: readTaskNodeText({
          ...task,
          nodeLabel: readNodeDisplayLabel(
            task.nodeId,
            instance?.workflowSnapshot ?? null,
          ),
        }),
        statusLabel: readTaskStatusText(
          task,
          tasks,
          adhocDirectives,
          memberProfilesById,
        ),
      })),
    [adhocDirectives, instance, memberProfilesById, tasks],
  );

  const taskColumns = useMemo(
    (): BPMResponsiveColumn<TaskRow>[] => [
      { dataIndex: 'nodeLabel', key: 'nodeLabel', title: '節點' },
      {
        key: 'assigneeMemberId',
        title: '處理者',
        render: (record: TaskRow): ReactElement => (
          <Typography
            component="span"
            style={{ overflowWrap: 'anywhere' }}
            variant="body"
          >
            {record.assigneeLabel}
          </Typography>
        ),
        // Room for "name (email)", which broke mid-address in 180px. It is
        // stated so the narrower columns fold before the table scrolls.
        width: 240,
      },
      {
        dataIndex: 'statusLabel',
        key: 'statusLabel',
        title: '狀態',
        width: 120,
      },
      {
        key: 'fill',
        render: (record: TaskRow): ReactElement | null =>
          record.fillLabel !== null ? (
            <Badge
              size="sub"
              text={record.fillLabel.text}
              variant={
                record.fillLabel.optional ? 'dot-inactive' : 'dot-warning'
              }
            />
          ) : null,
        priority: 2,
        title: '補填',
        width: 140,
      },
      {
        key: 'createdAt',
        render: (record: TaskRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.createdAt)}
          </Typography>
        ),
        priority: 3,
        title: '建立時間',
        width: 180,
      },
    ],
    [],
  );

  const adhocDirectiveRows = useMemo(
    (): AdhocDirectiveRow[] =>
      pendingAdhocDirectives.map((directive) => ({
        ...directive,
        createdByLabel: readMemberDisplayText(
          directive.createdByMemberId,
          memberProfilesById,
        ),
        key: directive.id,
        targetLabel: readAdhocDirectiveTargetLabel(
          directive,
          memberProfilesById,
        ),
        typeLabel: ADHOC_MODE_LABELS[directive.type],
      })),
    [memberProfilesById, pendingAdhocDirectives],
  );

  const adhocDirectiveColumns = useMemo(
    (): TableColumn<AdhocDirectiveRow>[] => [
      {
        dataIndex: 'typeLabel',
        key: 'typeLabel',
        title: '類型',
        width: 180,
      },
      {
        key: 'targetLabel',
        render: (record: AdhocDirectiveRow): ReactElement => (
          <Typography component="span" variant="body">
            {record.targetLabel}
          </Typography>
        ),
        title: '對象',
        width: 220,
      },
      {
        key: 'createdByLabel',
        render: (record: AdhocDirectiveRow): ReactElement => (
          <Typography component="span" variant="body">
            {record.createdByLabel}
          </Typography>
        ),
        title: '設定者',
        width: 180,
      },
      {
        key: 'createdAt',
        render: (record: AdhocDirectiveRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.createdAt)}
          </Typography>
        ),
        title: '建立時間',
        width: 220,
      },
      {
        key: 'actions',
        render: (record: AdhocDirectiveRow): ReactElement =>
          (record.heldMemberId ?? record.createdByMemberId) ===
          currentMemberId ? (
            <Button
              disabled={adhocSubmitting}
              onClick={(): void =>
                void handleCancelAdhocDirective(record.id)
              }
              size="minor"
              variant="destructive-secondary"
            >
              撤回
            </Button>
          ) : (
            <></>
          ),
        title: '操作',
        width: 100,
      },
    ],
    [adhocSubmitting, currentMemberId, instance, onChanged],
  );

  // Kept up to date only while the page is still on the window's task.
  useEffect((): void => {
    const openWindow = decisionWindowRef.current;

    if (openWindow && openWindow.taskId === currentTask?.id) {
      decisionWindowRef.current = {
        ...openWindow,
        fillSummary: fill?.summary.length
          ? fill.summary
          : openWindow.fillSummary,
        returnTarget: selectedReturnTargetOption,
      };
    }
  });

  const windowTaskChanged = (): boolean =>
    decisionWindowRef.current !== null &&
    decisionWindowRef.current.taskId !== (currentTask?.id ?? null);

  /**
   * Whether the page has moved off the task the open window was opened for.
   * Nothing is sent then: the window is locked like one the server refused.
   */
  function refuseChangedTask(): boolean {
    if (staleDecisionRef.current) {
      return true;
    }

    if (!windowTaskChanged()) {
      return false;
    }

    void showStaleDecision(CHANGED_TASK_MESSAGE);

    return true;
  }

  /**
   * Taken when a request is sent: whether the section has since moved to
   * another case, whose windows and busy state the answer must not touch.
   */
  function watchCaseLeft(): () => boolean {
    const generation = caseGenerationRef.current;

    return (): boolean => caseGenerationRef.current !== generation;
  }

  // Said page-wide, naming the case: silence would read as having gone through.
  function reportUnfinished(
    caseTitle: string,
    action: string,
    requestError: unknown,
  ): void {
    Message.error(
      `「${caseTitle}」的${action}沒有完成：${
        isStaleTaskError(requestError)
          ? readStaleTaskMessage(requestError)
          : readErrorMessage(requestError, language)
      }`,
    );
  }

  async function handleDecision({
    action,
    comment,
    returnToNodeId = null,
    transferToMemberId = null,
  }: Readonly<{
    action: 'APPROVED' | 'REJECTED' | 'RETURNED' | 'TRANSFERRED';
    comment: string | null;
    returnToNodeId?: string | null;
    transferToMemberId?: string | null;
  }>): Promise<boolean> {
    if (!currentMemberId || !currentTask || refuseChangedTask()) {
      return false;
    }

    if (action === 'REJECTED' && !canRejectCurrentTask) {
      return false;
    }

    if (action === 'TRANSFERRED' && !canTransferCurrentTask) {
      return false;
    }

    setDeciding(true);
    setError(null);

    // Only the node's own task approves with a fill; rejecting, returning
    // and transferring never carry one (the server refuses them).
    const decisionFill =
      action === 'APPROVED' && fill !== null && !currentTask.isAdhoc
        ? {
            expectedFormDataFingerprint: fill.expectedFormDataFingerprint,
            formData: fill.formData,
          }
        : null;
    const isCaseLeft = watchCaseLeft();
    const caseTitle = instance?.title ?? '';

    try {
      await decideTask({
        action,
        comment,
        decidedByMemberId: currentMemberId,
        fill: decisionFill,
        returnToNodeId,
        taskId: currentTask.id,
        transferToMemberId,
      });

      if (isCaseLeft()) {
        return false;
      }

      setRejectReasonModalOpen(false);
      setReturnModalOpen(false);
      setTransferModalOpen(false);
      setRejectReason('');
      setReturnComment('');
      setTransferComment('');
      setTransferMember(null);
      setReturnTargetNodeId(null);
      setRejectReasonError(null);
    } catch (requestError: unknown) {
      if (isCaseLeft()) {
        reportUnfinished(caseTitle, '簽核', requestError);

        return false;
      }

      if (isStaleTaskError(requestError)) {
        await showStaleDecision(readStaleTaskMessage(requestError));

        return false;
      }

      setDeciding(false);

      if (
        decisionFill !== null &&
        requestError instanceof Error &&
        onFillApproveError?.(
          requestError.message,
          readFormDataIssues(requestError),
          readRequestErrorCode(requestError),
        ) === true
      ) {
        setApproveModalOpen(false);

        return false;
      }

      setError(readErrorMessage(requestError, language));

      return false;
    }

    try {
      await onChanged();
    } catch (requestError: unknown) {
      if (!isCaseLeft()) {
        setError(readErrorMessage(requestError, language));
      }
    } finally {
      if (!isCaseLeft()) {
        setDeciding(false);
      }
    }

    // False once the case was left: the window now open is not this one's.
    return !isCaseLeft();
  }

  /** Locks the open window, says why in Chinese, and reloads the case. */
  async function showStaleDecision(
    message: string = STALE_TASK_MESSAGE,
  ): Promise<void> {
    staleDecisionRef.current = true;
    // Keeps the window open until the reload is back, so that its end cannot
    // release the buttons of a later window.
    setDeciding(true);
    setStaleDecision({
      fillSummary: decisionWindowRef.current?.fillSummary ?? [],
      message,
      returnTarget: decisionWindowRef.current?.returnTarget ?? null,
    });
    setError(message);

    const isCaseLeft = watchCaseLeft();

    try {
      await onChanged();
    } catch {
      // The notice stays: it matters more than why the reload failed.
    } finally {
      if (!isCaseLeft()) {
        setDeciding(false);
      }
    }
  }

  // A window, and what was typed into it, belong to the case they were opened
  // on; the host moving to another case leaves them behind.
  const windowsCaseIdRef = useRef(instance?.id);

  useEffect((): void => {
    const previousCaseId = windowsCaseIdRef.current;

    windowsCaseIdRef.current = instance?.id;

    if (previousCaseId === undefined || previousCaseId === instance?.id) {
      return;
    }

    // What the previous case still has in flight no longer holds this one.
    caseGenerationRef.current += 1;
    setDeciding(false);
    setAdhocSubmitting(false);

    decisionWindowRef.current = null;
    releaseStaleDecision();
    setShownError(null);
    setApproveModalOpen(false);
    setApproveComment('');
    setRejectReasonModalOpen(false);
    setRejectReason('');
    setRejectReasonError(null);
    setReturnModalOpen(false);
    setReturnComment('');
    setReturnTargetNodeId(null);
    setTransferModalOpen(false);
    setTransferComment('');
    setTransferMember(null);
    setAdhocModalOpen(false);
    resetAdhocModalState();
  }, [instance?.id]);

  function openApproveModal(): void {
    if (!currentMemberId || !currentTask) {
      return;
    }

    // The comment is cleared on close and on success, not here, so one typed
    // before a fill conflict survives the reload and the second approve.
    setError(null);
    bindDecisionWindow();
    setApproveModalOpen(true);
  }

  function closeApproveModal(): void {
    if (deciding) {
      return;
    }

    releaseStaleDecision();
    setApproveModalOpen(false);
    setApproveComment('');
  }

  async function handleApproveConfirm(): Promise<void> {
    if (deciding || refuseChangedTask()) {
      return;
    }

    if (approveCommentMissing) {
      return;
    }

    const succeeded = await handleDecision({
      action: 'APPROVED',
      comment: trimmedApproveComment || null,
    });

    if (!succeeded) {
      return;
    }

    setApproveModalOpen(false);
    setApproveComment('');
  }

  function openRejectReasonModal(): void {
    if (!canRejectCurrentTask) {
      return;
    }

    setRejectReason('');
    setRejectReasonError(null);
    bindDecisionWindow();
    setRejectReasonModalOpen(true);
  }

  function closeRejectReasonModal(): void {
    if (deciding) {
      return;
    }

    releaseStaleDecision();
    setRejectReasonModalOpen(false);
    setRejectReason('');
    setRejectReasonError(null);
  }

  function openReturnModal(): void {
    setReturnComment('');
    setReturnTargetNodeId(returnTargetOptions[0]?.id ?? null);
    bindDecisionWindow();
    setReturnModalOpen(true);
  }

  function closeReturnModal(): void {
    if (deciding) {
      return;
    }

    releaseStaleDecision();
    setReturnModalOpen(false);
    setReturnComment('');
    setReturnTargetNodeId(null);
  }

  function openTransferModal(): void {
    if (!canTransferCurrentTask) {
      return;
    }

    setTransferComment('');
    setTransferMember(null);
    bindDecisionWindow();
    setTransferModalOpen(true);
    void handleSearchTransferMembers('');
  }

  function closeTransferModal(): void {
    if (deciding) {
      return;
    }

    releaseStaleDecision();
    setTransferModalOpen(false);
    setTransferComment('');
    setTransferMember(null);
  }

  const stableSearchTransferMembers = useStableCallback(handleSearchTransferMembers);

  async function handleSearchTransferMembers(
    searchText: string,
  ): Promise<void> {
    setTransferMemberLoading(true);

    try {
      setTransferMemberOptions(
        (await searchMembers(searchText))
          .filter(
            (searchedMember) => searchedMember.memberId !== currentMemberId,
          )
          .map(readMemberOption),
      );
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setTransferMemberLoading(false);
    }
  }

  async function handleRejectConfirm(): Promise<void> {
    if (refuseChangedTask() || !canRejectCurrentTask) {
      return;
    }

    if (!trimmedRejectReason) {
      setRejectReasonError('請輸入拒絕原因');

      return;
    }

    await handleDecision({
      action: 'REJECTED',
      comment: trimmedRejectReason,
    });
  }

  async function handleTransferConfirm(): Promise<void> {
    if (refuseChangedTask() || !canTransferCurrentTask) {
      return;
    }

    if (!transferMember) {
      setError('請選擇轉派對象');

      return;
    }

    await handleDecision({
      action: 'TRANSFERRED',
      comment: trimmedTransferComment || null,
      transferToMemberId: transferMember.id,
    });
  }

  async function handleReturnConfirm(): Promise<void> {
    if (refuseChangedTask()) {
      return;
    }

    await handleDecision({
      action: 'RETURNED',
      comment: trimmedReturnComment || null,
      returnToNodeId: returnTargetDecidedByEngine
        ? null
        : (selectedReturnTargetOption?.id ?? null),
    });
  }

  function resetAdhocLookupState(): void {
    adhocLookupRequestRef.current += 1;
    adhocOrgUnitSearchRef.current += 1;
    adhocPositionSearchRef.current += 1;
    setAdhocIncludeDescendants(false);
    setAdhocLookupLoading(false);
    setAdhocLookupNotice(null);
    setAdhocOrgUnit(null);
    setAdhocOrgUnitLoading(false);
    setAdhocOrgUnitOptions([]);
    setAdhocPosition(null);
    setAdhocPositionLoading(false);
    setAdhocPositionOptions([]);
  }

  function resetAdhocModalState(): void {
    resetAdhocLookupState();
    setAdhocComment('');
    setAdhocLookupMode('NAME');
    replaceAdhocMembers([]);
    setAdhocHoldRequester(false);
    setAdhocOnReject('REJECT_INSTANCE');
    setAdhocTargetKind('MEMBER');
    setAdhocWebhookUrl('');
  }

  function openAdhocModal(mode: AdhocActionMode): void {
    setAdhocMode(mode);
    resetAdhocModalState();
    bindDecisionWindow();
    setAdhocModalOpen(true);
    void handleSearchAdhocMembers('');
  }

  function closeAdhocModal(): void {
    if (adhocSubmitting || deciding) {
      return;
    }

    releaseStaleDecision();
    setAdhocModalOpen(false);
    resetAdhocModalState();
  }

  const stableSearchAdhocMembers = useStableCallback(handleSearchAdhocMembers);

  async function handleSearchAdhocMembers(searchText: string): Promise<void> {
    setAdhocMemberLoading(true);

    try {
      setAdhocMemberOptions(
        (await searchMembers(searchText)).map(readMemberOption),
      );
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setAdhocMemberLoading(false);
    }
  }

  // One entry per lookup kind: a new kind is a compile error until it has one.
  const adhocLookupGroups: Readonly<
    Record<AdhocTargetLookupKind, AdhocGroupOption | null>
  > = { ORG_UNIT: adhocOrgUnit, POSITION: adhocPosition };

  function handleAdhocLookupModeChange(nextMode: AdhocLookupMode): void {
    if (nextMode === adhocLookupMode) {
      return;
    }

    // Only the lookup is cleared: people already added stay on the list.
    resetAdhocLookupState();
    setAdhocLookupMode(nextMode);
  }

  const stableSearchAdhocOrgUnits = useStableCallback(handleSearchAdhocOrgUnits);

  async function handleSearchAdhocOrgUnits(searchText: string): Promise<void> {
    const requestId = adhocOrgUnitSearchRef.current + 1;

    adhocOrgUnitSearchRef.current = requestId;
    setAdhocOrgUnitLoading(true);

    try {
      const records = await searchOrgUnitOptions(searchText);

      if (adhocOrgUnitSearchRef.current === requestId) {
        setAdhocOrgUnitOptions(
          records.map(
            (record): AdhocGroupOption => ({
              id: record.id,
              name: readAdhocGroupOptionLabel(record),
            }),
          ),
        );
      }
    } catch (requestError: unknown) {
      if (adhocOrgUnitSearchRef.current === requestId) {
        setAdhocLookupNotice({
          severity: 'error',
          text: readErrorMessage(requestError, language),
        });
      }
    } finally {
      if (adhocOrgUnitSearchRef.current === requestId) {
        setAdhocOrgUnitLoading(false);
      }
    }
  }

  const stableSearchAdhocPositions = useStableCallback(handleSearchAdhocPositions);

  async function handleSearchAdhocPositions(searchText: string): Promise<void> {
    if (!currentTask || staleDecisionRef.current) {
      return;
    }

    const requestId = adhocPositionSearchRef.current + 1;

    adhocPositionSearchRef.current = requestId;
    setAdhocPositionLoading(true);

    try {
      const records = await searchAdhocTargetPositionOptions({
        searchText,
        taskId: currentTask.id,
      });

      if (adhocPositionSearchRef.current === requestId) {
        setAdhocPositionOptions(
          records.map(
            (record): AdhocGroupOption => ({
              id: record.id,
              name: readAdhocGroupOptionLabel(record),
            }),
          ),
        );
      }
    } catch (requestError: unknown) {
      if (adhocPositionSearchRef.current !== requestId) {
        return;
      }

      if (isStaleTaskError(requestError)) {
        await showStaleDecision(readStaleTaskMessage(requestError));
      } else {
        setAdhocLookupNotice(
          readAdhocBulkAddNotice({
            lookupKind: 'POSITION',
            outcome: { error: requestError, type: 'FAILED' },
          }),
        );
      }
    } finally {
      if (adhocPositionSearchRef.current === requestId) {
        setAdhocPositionLoading(false);
      }
    }
  }

  /** Adds everyone the picked org unit or position holds, in the current lookup mode. */
  async function handleAddAdhocMembersFromLookup(): Promise<void> {
    if (
      !currentTask ||
      adhocLookupMode === 'NAME' ||
      adhocLookupLoading ||
      staleDecisionRef.current
    ) {
      return;
    }

    const lookupKind: AdhocTargetLookupKind = adhocLookupMode;
    const group = adhocLookupGroups[lookupKind];

    if (!group) {
      return;
    }

    const requestId = adhocLookupRequestRef.current + 1;

    adhocLookupRequestRef.current = requestId;
    setAdhocLookupLoading(true);
    setAdhocLookupNotice(null);

    try {
      const result = await listAdhocTargetCandidates(
        readAdhocTargetCandidatesArgs({
          groupId: group.id,
          includeDescendants: adhocIncludeDescendants,
          lookupKind,
          taskId: currentTask.id,
        }),
      );

      if (adhocLookupRequestRef.current !== requestId) {
        return;
      }

      const incoming = result.truncated
        ? []
        : result.members.map(readAdhocCandidateMemberOption);

      // The list may have changed while the lookup ran (someone removed with
      // the ✕), so it is merged into the latest one, never into the copy
      // taken when the button was pressed; the counts come from that merge.
      const merge = mergeAdhocMemberOptions(adhocMembersRef.current, incoming);

      if (merge.addedCount > 0) {
        replaceAdhocMembers(merge.members);
      }

      setAdhocLookupNotice(
        readAdhocBulkAddNotice({
          lookupKind,
          outcome: readAdhocLookupResultOutcome(result, merge),
        }),
      );
    } catch (requestError: unknown) {
      if (adhocLookupRequestRef.current !== requestId) {
        return;
      }

      if (isStaleTaskError(requestError)) {
        await showStaleDecision(readStaleTaskMessage(requestError));
      } else {
        setAdhocLookupNotice(
          readAdhocBulkAddNotice({
            lookupKind,
            outcome: { error: requestError, type: 'FAILED' },
          }),
        );
      }
    } finally {
      if (adhocLookupRequestRef.current === requestId) {
        setAdhocLookupLoading(false);
      }
    }
  }

  async function handleAdhocConfirm(): Promise<void> {
    if (refuseChangedTask() || !currentTask || adhocLookupLoading) {
      return;
    }

    const isNotifyMode =
      adhocMode === 'STAGE_NOTIFY' || adhocMode === 'COMPLETION_NOTIFY';
    const useWebhookTarget = isNotifyMode && adhocTargetKind === 'WEBHOOK';
    const targetDraft = readAdhocTargetDraft({
      memberIds: adhocMembers.map((member) => member.id),
      useWebhookTarget,
      webhookUrl: adhocWebhookUrl,
    });

    if (!targetDraft.valid) {
      setError(targetDraft.error);

      return;
    }

    if (
      adhocMode === 'PRE_APPROVAL' &&
      adhocHoldRequester &&
      adhocMembers.every((member) => member.id === currentMemberId)
    ) {
      setError('先簽的人不能只有你自己');

      return;
    }

    const { target } = targetDraft;
    const trimmedAdhocComment = adhocComment.trim() || null;

    setAdhocSubmitting(true);
    setError(null);

    const isCaseLeft = watchCaseLeft();
    const caseTitle = instance?.title ?? '';
    let sent = false;

    try {
      if (adhocMode === 'COUNTERSIGN') {
        await requestAdhocCountersign({
          comment: trimmedAdhocComment,
          target,
          taskId: currentTask.id,
        });
      } else if (adhocMode === 'PRE_APPROVAL') {
        await requestAdhocPreApproval({
          comment: trimmedAdhocComment,
          holdRequester: adhocHoldRequester,
          onReject: adhocOnReject,
          target,
          taskId: currentTask.id,
        });
      } else if (adhocMode === 'STAGE_NOTIFY') {
        await configureAdhocStageNotification({
          target,
          taskId: currentTask.id,
        });
      } else {
        await configureAdhocCompletionNotification({
          target,
          taskId: currentTask.id,
        });
      }

      sent = true;

      if (isCaseLeft()) {
        return;
      }

      setAdhocModalOpen(false);
      resetAdhocModalState();
      await onChanged();
    } catch (requestError: unknown) {
      if (isCaseLeft()) {
        if (!sent) {
          reportUnfinished(
            caseTitle,
            isNotifyMode ? '知會設定' : '加簽',
            requestError,
          );
        }
      } else if (isStaleTaskError(requestError)) {
        await showStaleDecision(readStaleTaskMessage(requestError));
      } else {
        setError(readErrorMessage(requestError, language));
      }
    } finally {
      if (!isCaseLeft()) {
        setAdhocSubmitting(false);
      }
    }
  }

  async function handleCancelAdhocDirective(directiveId: string): Promise<void> {
    setAdhocSubmitting(true);
    setError(null);

    const isCaseLeft = watchCaseLeft();
    const caseTitle = instance?.title ?? '';
    let sent = false;

    try {
      await cancelAdhocDirective(directiveId);
      sent = true;
      await onChanged();
    } catch (requestError: unknown) {
      if (isCaseLeft()) {
        if (!sent) {
          reportUnfinished(caseTitle, '撤回加簽', requestError);
        }
      } else if (!sent && isStaleTaskError(requestError)) {
        // The added signer was faster: say so, and show where it stands now.
        setError(ENDED_PRE_APPROVAL_MESSAGE);
        await Promise.resolve(onChanged()).catch((): void => undefined);
      } else {
        setError(readErrorMessage(requestError, language));
      }
    } finally {
      if (!isCaseLeft()) {
        setAdhocSubmitting(false);
      }
    }
  }

  // Expose imperative handle so the container's PageHeader buttons can
  // trigger actions without lifting all modal state up.
  useImperativeHandle(
    ref,
    (): InstanceTasksSectionHandle => ({
      canAddSignerCurrentTask,
      canRejectCurrentTask,
      canReturnCurrentTask,
      canTransferCurrentTask,
      deciding,
      handleApprove: openApproveModal,
      hasCurrentTask: currentTask !== null,
      openAdhocModal,
      openRejectModal: openRejectReasonModal,
      openReturnModal,
      openTransferModal,
    }),
    [
      canAddSignerCurrentTask,
      canRejectCurrentTask,
      canReturnCurrentTask,
      canTransferCurrentTask,
      currentMemberId,
      currentTask,
      deciding,
    ],
  );

  const isAdhocNotifyMode =
    adhocMode === 'STAGE_NOTIFY' || adhocMode === 'COMPLETION_NOTIFY';
  const adhocConfirmDisabled =
    isAdhocNotifyMode && adhocTargetKind === 'WEBHOOK'
      ? !adhocWebhookUrl.trim()
      : adhocMembers.length === 0 || adhocLookupLoading;
  const showAdhocLookupModes = !isAdhocNotifyMode;
  const showAdhocOrgUnitLookup =
    showAdhocLookupModes && adhocLookupMode === 'ORG_UNIT';
  const showAdhocPositionLookup =
    showAdhocLookupModes && adhocLookupMode === 'POSITION';
  const adhocLookupKind =
    adhocLookupMode === 'NAME' ? null : adhocLookupMode;
  const adhocLookupGroup = adhocLookupKind
    ? adhocLookupGroups[adhocLookupKind]
    : null;
  const addAdhocMembersButton: ReactElement | null = adhocLookupKind ? (
    <Button
      disabled={!adhocLookupGroup || adhocLookupLoading || adhocSubmitting}
      loading={adhocLookupLoading}
      onClick={(): void => void handleAddAdhocMembersFromLookup()}
      variant="base-secondary"
    >
      {`加入這個${ADHOC_TARGET_LOOKUP_LABELS[adhocLookupKind]}的人`}
    </Button>
  ) : null;
  const selectedAdhocLookupModeOption =
    ADHOC_LOOKUP_MODE_OPTIONS.find((option) => option.id === adhocLookupMode) ??
    ADHOC_LOOKUP_MODE_OPTIONS[0];
  const selectedAdhocOnRejectOption =
    ADHOC_ON_REJECT_OPTIONS.find((option) => option.id === adhocOnReject) ??
    ADHOC_ON_REJECT_OPTIONS[0];
  const selectedAdhocOrderOption =
    ADHOC_ORDER_OPTIONS.find(
      (option) => (option.id === 'HOLD') === adhocHoldRequester,
    ) ?? ADHOC_ORDER_OPTIONS[0];
  const selectedAdhocNotifyTargetOption =
    ADHOC_NOTIFY_TARGET_OPTIONS.find(
      (option) => option.id === adhocTargetKind,
    ) ?? ADHOC_NOTIFY_TARGET_OPTIONS[0];

  const staleNotice = staleDecision ? (
    <Typography color="text-error" role="alert" variant="body">
      {staleDecision.message}
      {STALE_TASK_WINDOW_NOTE}
    </Typography>
  ) : null;
  // Every window carries the refused snapshot, table rows and all: the reload
  // has cleared the form those values were typed into.
  const staleFillSnapshot = staleDecision?.fillSummary.length ? (
    <div style={REJECT_REASON_FORM_STYLE}>
      <Typography variant="body">補填欄位</Typography>
      {staleDecision.fillSummary.map((item) => (
        <Fragment key={item.fieldKey}>
          <Description title={item.label}>
            <DescriptionContent>{item.text}</DescriptionContent>
          </Description>
          {item.rows?.map((cells, rowIndex) => (
            <div key={rowIndex} style={STALE_TABLE_ROW_STYLE}>
              <Typography variant="body">
                {`${item.label}第 ${rowIndex + 1} 列`}
              </Typography>
              {cells.map((cell) => (
                <Description key={cell.columnKey} title={cell.label}>
                  <DescriptionContent>{cell.text}</DescriptionContent>
                </Description>
              ))}
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  ) : null;
  const shownReturnTarget = staleDecision
    ? staleDecision.returnTarget
    : selectedReturnTargetOption;

  return (
    <>
      <Typography component={titleComponent} variant="h3">
        任務
      </Typography>
      {error ? (
        <Typography color="text-error" variant="body">
          {error}
        </Typography>
      ) : null}
      <div style={SECTION_TABLE_STYLE}>
        <BPMResponsiveTable
          columns={taskColumns}
          dataSource={taskRows}
        />
      </div>

      {pendingAdhocDirectives.length > 0 ? (
        <>
          <Typography
            component={titleComponent === 'h2' ? 'h3' : 'h4'}
            style={SECTION_SUBHEADING_STYLE}
            variant="h3"
          >
            待生效的臨時設定
          </Typography>
          <div style={SECTION_TABLE_STYLE}>
            <Table
              columns={adhocDirectiveColumns}
              dataSource={adhocDirectiveRows}
              fullWidth
            />
          </div>
        </>
      ) : null}

      {/* Approve modal — the comment is optional unless the node requires one */}
      <Modal
        cancelText="取消"
        confirmButtonProps={{
          disabled:
            staleDecision !== null ||
            (approveCommentMissing && !windowTaskChanged()),
        }}
        confirmText="送出同意"
        loading={deciding}
        modalType="standard"
        onCancel={closeApproveModal}
        onClose={closeApproveModal}
        onConfirm={(): void => void handleApproveConfirm()}
        open={approveModalOpen}
        showModalFooter
        showModalHeader
        size="regular"
        title="簽核意見"
      >
        {staleNotice ??
          (error ? (
            <Typography color="text-error" role="alert" variant="body">
              {error}
            </Typography>
          ) : null)}
        {staleDecision ? (
          staleFillSnapshot
        ) : fill !== null && fill.summary.length > 0 ? (
          <div style={REJECT_REASON_FORM_STYLE}>
            <Typography variant="body">補填欄位</Typography>
            {fill.summary.map((item) => (
              <Description key={item.fieldKey} title={item.label}>
                <DescriptionContent>{item.text}</DescriptionContent>
              </Description>
            ))}
          </div>
        ) : null}
        <div style={REJECT_REASON_FORM_STYLE}>
          <BPMFormField
            label="簽核意見"
            name="approveComment"
            required={approveCommentRequired}
          >
            <Textarea
              autoFocus
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                setApproveComment(event.target.value)
              }
              placeholder={
                approveCommentRequired
                  ? '請說明同意的原因或條件'
                  : '選填，例如補充核准的條件或提醒事項'
              }
              ref={applyFullWidthTextareaHost}
              resize="vertical"
              rows={4}
              style={REJECT_REASON_TEXTAREA_STYLE}
              value={approveComment}
            />
            <CommentPhrasePicker
              disabled={deciding}
              onChange={setApproveComment}
              value={approveComment}
            />
          </BPMFormField>
        </div>
      </Modal>

      {/* Reject modal */}
      <Modal
        cancelText="取消"
        confirmButtonProps={{
          disabled: !trimmedRejectReason || staleDecision !== null,
          variant: 'destructive-primary',
        }}
        confirmText="送出拒絕"
        loading={deciding}
        modalStatusType="error"
        modalType="standard"
        onCancel={closeRejectReasonModal}
        onClose={closeRejectReasonModal}
        onConfirm={(): void => void handleRejectConfirm()}
        open={rejectReasonModalOpen}
        showModalFooter
        showModalHeader
        size="regular"
        title="拒絕原因"
      >
        <div style={REJECT_REASON_FORM_STYLE}>
          {staleNotice}
          {staleFillSnapshot}
          <BPMFormField label="拒絕原因" name="rejectReason" required>
            <Textarea
              autoFocus
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
                setRejectReason(event.target.value);
                setRejectReasonError(null);
              }}
              placeholder="請說明拒絕原因"
              ref={applyFullWidthTextareaHost}
              resize="vertical"
              rows={4}
              style={REJECT_REASON_TEXTAREA_STYLE}
              type={rejectReasonError ? 'error' : 'default'}
              value={rejectReason}
            />
            <CommentPhrasePicker
              disabled={deciding}
              onChange={(nextReason): void => {
                setRejectReason(nextReason);
                setRejectReasonError(null);
              }}
              value={rejectReason}
            />
          </BPMFormField>
          {rejectReasonError ? (
            <Typography color="text-error" variant="body">
              {rejectReasonError}
            </Typography>
          ) : null}
        </div>
      </Modal>

      {/* Transfer modal */}
      <Modal
        cancelText="取消"
        confirmButtonProps={{
          disabled: !transferMember || staleDecision !== null,
        }}
        confirmText="送出轉派"
        loading={deciding}
        modalType="standard"
        onCancel={closeTransferModal}
        onClose={closeTransferModal}
        onConfirm={(): void => void handleTransferConfirm()}
        open={transferModalOpen}
        showModalFooter
        showModalHeader
        size="regular"
        title="轉派簽核"
      >
        <div style={MODAL_FORM_STYLE}>
          {staleNotice}
          {staleFillSnapshot}
          <BPMFormField label="轉派對象" name="transferToMemberId" required>
            <AutoComplete
              asyncData
              disabledOptionsFilter
              emptyText="沒有符合的成員"
              inputProps={{
                autoCapitalize: 'none',
                autoCorrect: 'off',
                name: 'transfer-member-search',
                spellCheck: false,
              }}
              loading={transferMemberLoading}
              loadingText="搜尋成員中..."
              mode="single"
              onChange={(option): void =>
                setTransferMember(readMemberOptionFromValue(option))
              }
              onSearch={stableSearchTransferMembers}
              onSearchTextChange={(searchText): void =>
                setTransferMember(
                  readUniqueMemberOption(searchText, transferMemberOptions),
                )
              }
              onVisibilityChange={(open): void => {
                if (open) {
                  void handleSearchTransferMembers('');
                }
              }}
              options={[...transferMemberOptions]}
              placeholder="搜尋姓名或信箱"
              searchDebounceTime={300}
              value={transferMember}
            />
          </BPMFormField>
          <BPMFormField label="轉派說明" name="transferComment">
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                setTransferComment(event.target.value)
              }
              placeholder="可補充轉派原因"
              ref={applyFullWidthTextareaHost}
              resize="vertical"
              rows={4}
              style={REJECT_REASON_TEXTAREA_STYLE}
              value={transferComment}
            />
            <CommentPhrasePicker
              disabled={deciding}
              onChange={setTransferComment}
              value={transferComment}
            />
          </BPMFormField>
        </div>
      </Modal>

      {/* Return modal */}
      <Modal
        cancelText="取消"
        confirmButtonProps={{
          disabled:
            staleDecision !== null ||
            (!windowTaskChanged() &&
              (!selectedReturnTargetOption ||
                (returnCommentRequired && !trimmedReturnComment))),
        }}
        confirmText="送出退回"
        loading={deciding}
        modalType="standard"
        onCancel={closeReturnModal}
        onClose={closeReturnModal}
        onConfirm={(): void => void handleReturnConfirm()}
        open={returnModalOpen}
        showModalFooter
        showModalHeader
        size="regular"
        title="退回簽核"
      >
        <div style={MODAL_FORM_STYLE}>
          {staleNotice}
          {staleFillSnapshot}
          <BPMFormField label="退回節點" name="returnTargetNodeId" required>
            <Select
              clearable={false}
              fullWidth
              onChange={(option): void =>
                setReturnTargetNodeId(option?.id ?? null)
              }
              options={[...returnTargetOptions]}
              placeholder="選擇退回節點"
              value={shownReturnTarget}
            />
          </BPMFormField>
          <BPMFormField
            label="退回說明"
            name="returnComment"
            required={returnCommentRequired}
          >
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                setReturnComment(event.target.value)
              }
              placeholder={
                returnCommentRequired
                  ? '請說明退回原因'
                  : '可補充需要修改的內容'
              }
              ref={applyFullWidthTextareaHost}
              resize="vertical"
              rows={4}
              style={REJECT_REASON_TEXTAREA_STYLE}
              value={returnComment}
            />
            <CommentPhrasePicker
              disabled={deciding}
              onChange={setReturnComment}
              value={returnComment}
            />
          </BPMFormField>
        </div>
      </Modal>

      {/* Ad-hoc countersign / pre-approval / notify modal */}
      <Modal
        cancelText="取消"
        confirmButtonProps={{
          disabled: adhocConfirmDisabled || staleDecision !== null,
        }}
        confirmText="送出"
        loading={adhocSubmitting}
        modalType="standard"
        onCancel={closeAdhocModal}
        onClose={closeAdhocModal}
        onConfirm={(): void => void handleAdhocConfirm()}
        open={adhocModalOpen}
        showModalFooter
        showModalHeader
        size="regular"
        supportingText={
          adhocMode === 'PRE_APPROVAL' && adhocHoldRequester
            ? ADHOC_HOLD_SUPPORTING_TEXT
            : ADHOC_MODE_SUPPORTING_TEXT[adhocMode]
        }
        title={ADHOC_MODE_LABELS[adhocMode]}
      >
        <div style={MODAL_FORM_STYLE}>
          {staleNotice}
          {staleFillSnapshot}
          {isAdhocNotifyMode ? (
            <BPMFormField label="通知時機" name="adhocNotifyMode" required>
              <Select
                clearable={false}
                fullWidth
                onChange={(option): void =>
                  setAdhocMode(
                    option?.id === 'COMPLETION_NOTIFY'
                      ? 'COMPLETION_NOTIFY'
                      : 'STAGE_NOTIFY',
                  )
                }
                options={[
                  { id: 'STAGE_NOTIFY', name: ADHOC_MODE_LABELS.STAGE_NOTIFY },
                  {
                    id: 'COMPLETION_NOTIFY',
                    name: ADHOC_MODE_LABELS.COMPLETION_NOTIFY,
                  },
                ]}
                value={{
                  id: adhocMode,
                  name: ADHOC_MODE_LABELS[adhocMode],
                }}
              />
            </BPMFormField>
          ) : null}
          {isAdhocNotifyMode ? (
            <BPMFormField label="通知對象類型" name="adhocTargetKind" required>
              <Select
                clearable={false}
                fullWidth
                onChange={(option): void =>
                  setAdhocTargetKind(
                    option?.id === 'WEBHOOK' ? 'WEBHOOK' : 'MEMBER',
                  )
                }
                options={[...ADHOC_NOTIFY_TARGET_OPTIONS]}
                value={selectedAdhocNotifyTargetOption}
              />
            </BPMFormField>
          ) : null}
          {showAdhocLookupModes ? (
            <BPMFormField label="查詢方式" name="adhocLookupMode">
              <Select
                clearable={false}
                fullWidth
                onChange={(option): void =>
                  handleAdhocLookupModeChange(readAdhocLookupMode(option?.id))
                }
                options={[...ADHOC_LOOKUP_MODE_OPTIONS]}
                value={selectedAdhocLookupModeOption}
              />
            </BPMFormField>
          ) : null}
          {showAdhocOrgUnitLookup ? (
            <>
              <BPMFormField label="部門" name="adhocOrgUnitId" required>
                <AutoComplete
                  asyncData
                  disabledOptionsFilter
                  emptyText="沒有符合的部門"
                  inputProps={{
                    autoCapitalize: 'none',
                    autoCorrect: 'off',
                    name: 'adhoc-org-unit-search',
                    spellCheck: false,
                  }}
                  loading={adhocOrgUnitLoading}
                  loadingText="搜尋部門中..."
                  menuMaxHeight={ADHOC_LOOKUP_MENU_MAX_HEIGHT}
                  mode="single"
                  onChange={(option): void =>
                    setAdhocOrgUnit(readAdhocGroupOptionFromValue(option))
                  }
                  onSearch={stableSearchAdhocOrgUnits}
                  onVisibilityChange={(open): void => {
                    if (open) {
                      void handleSearchAdhocOrgUnits('');
                    }
                  }}
                  options={[...adhocOrgUnitOptions]}
                  placeholder="搜尋部門名稱"
                  searchDebounceTime={300}
                  value={adhocOrgUnit}
                />
              </BPMFormField>
              <div style={ADHOC_LOOKUP_ACTIONS_STYLE}>
                <Checkbox
                  checked={adhocIncludeDescendants}
                  label="含下層部門"
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    setAdhocIncludeDescendants(event.target.checked)
                  }
                />
                {addAdhocMembersButton}
              </div>
            </>
          ) : null}
          {showAdhocPositionLookup ? (
            <>
              <BPMFormField label="職位" name="adhocPositionId" required>
                <AutoComplete
                  asyncData
                  disabledOptionsFilter
                  emptyText="沒有符合的職位"
                  inputProps={{
                    autoCapitalize: 'none',
                    autoCorrect: 'off',
                    name: 'adhoc-position-search',
                    spellCheck: false,
                  }}
                  loading={adhocPositionLoading}
                  loadingText="搜尋職位中..."
                  menuMaxHeight={ADHOC_LOOKUP_MENU_MAX_HEIGHT}
                  mode="single"
                  onChange={(option): void =>
                    setAdhocPosition(readAdhocGroupOptionFromValue(option))
                  }
                  onSearch={stableSearchAdhocPositions}
                  onVisibilityChange={(open): void => {
                    if (open) {
                      void handleSearchAdhocPositions('');
                    }
                  }}
                  options={[...adhocPositionOptions]}
                  placeholder="搜尋職位名稱或代碼"
                  searchDebounceTime={300}
                  value={adhocPosition}
                />
              </BPMFormField>
              <div style={ADHOC_LOOKUP_ACTIONS_STYLE}>
                {addAdhocMembersButton}
              </div>
            </>
          ) : null}
          {adhocLookupKind && showAdhocLookupModes && adhocLookupNotice ? (
            <BPMInlineMessage
              content={adhocLookupNotice.text}
              severity={adhocLookupNotice.severity}
            />
          ) : null}
          {isAdhocNotifyMode && adhocTargetKind === 'WEBHOOK' ? (
            <BPMFormField label="Webhook URL" name="adhocWebhookUrl" required>
              <Input
                fullWidth
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  setAdhocWebhookUrl(event.target.value)
                }
                placeholder="https://example.com/webhook"
                value={adhocWebhookUrl}
              />
            </BPMFormField>
          ) : (
            <BPMFormField
              hintText={
                showAdhocLookupModes && adhocMembers.length >= 2
                  ? ADHOC_MULTIPLE_SIGNERS_HINT
                  : undefined
              }
              label={isAdhocNotifyMode ? '通知對象' : '簽核對象'}
              name="adhocMemberId"
              required
            >
              <AutoComplete
                asyncData
                disabledOptionsFilter
                emptyText="沒有符合的成員"
                inputProps={{
                  autoCapitalize: 'none',
                  autoCorrect: 'off',
                  name: 'adhoc-member-search',
                  spellCheck: false,
                }}
                loading={adhocMemberLoading}
                loadingText="搜尋成員中..."
                menuMaxHeight={320}
                mode="multiple"
                onChange={(options): void =>
                  replaceAdhocMembers(
                    options
                      .map(readMemberOptionFromValue)
                      .filter(isPresentMemberOption),
                  )
                }
                onSearch={stableSearchAdhocMembers}
                onVisibilityChange={(open): void => {
                  if (open) {
                    void handleSearchAdhocMembers('');
                  }
                }}
                options={[...adhocMemberOptions]}
                overflowStrategy="wrap"
                placeholder="搜尋姓名或信箱，可加入多位"
                searchDebounceTime={300}
                value={[...adhocMembers]}
              />
            </BPMFormField>
          )}
          {adhocMode === 'PRE_APPROVAL' ? (
            <BPMFormField label="簽核順序" name="adhocOrder" required>
              <Select
                clearable={false}
                fullWidth
                onChange={(option): void =>
                  setAdhocHoldRequester(option?.id === 'HOLD')
                }
                options={[...ADHOC_ORDER_OPTIONS]}
                value={selectedAdhocOrderOption}
              />
            </BPMFormField>
          ) : null}
          {adhocMode === 'PRE_APPROVAL' ? (
            <BPMFormField label="拒簽處理方式" name="adhocOnReject" required>
              <Select
                clearable={false}
                fullWidth
                onChange={(option): void =>
                  setAdhocOnReject(
                    option?.id === 'RETURN_TO_ORIGIN'
                      ? 'RETURN_TO_ORIGIN'
                      : 'REJECT_INSTANCE',
                  )
                }
                options={[...ADHOC_ON_REJECT_OPTIONS]}
                value={selectedAdhocOnRejectOption}
              />
            </BPMFormField>
          ) : null}
          {!isAdhocNotifyMode ? (
            <BPMFormField label="說明" name="adhocComment">
              <Textarea
                onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                  setAdhocComment(event.target.value)
                }
                placeholder="可補充原因"
                ref={applyFullWidthTextareaHost}
                resize="vertical"
                rows={3}
                style={REJECT_REASON_TEXTAREA_STYLE}
                value={adhocComment}
              />
            </BPMFormField>
          ) : null}
        </div>
      </Modal>
    </>
  );
});

function readAdhocLookupMode(id: string | undefined): AdhocLookupMode {
  return id === 'ORG_UNIT' || id === 'POSITION' ? id : 'NAME';
}

function readAdhocGroupOptionFromValue(
  value: unknown,
): AdhocGroupOption | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const { id, name } = value as Readonly<Record<string, unknown>>;

  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
}

function readAdhocDirectiveTargetLabel(
  directive: AdhocDirectiveRecord,
  memberProfilesById: ReadonlyMap<string, MemberProfileRecord>,
): string {
  try {
    const value = JSON.parse(directive.targetValueJson) as {
      readonly memberIds?: readonly string[];
      readonly orgUnitId?: string;
      readonly positionId?: string;
      readonly webhookUrl?: string;
    };

    if (value.memberIds?.length) {
      return value.memberIds
        .map(
          (memberId) => readMemberDisplayText(memberId, memberProfilesById),
        )
        .join('、');
    }

    if (value.webhookUrl) {
      return value.webhookUrl;
    }

    if (value.positionId) {
      return `職位 ${value.positionId}`;
    }

    if (value.orgUnitId) {
      return `部門 ${value.orgUnitId}`;
    }
  } catch {
    // Fall through to the kind label below.
  }

  return directive.targetKind;
}

/**
 * The fill label of an open, non-ad-hoc task while it waits (需補填 counts only
 * required fields), `null` otherwise.
 */
function readOpenTaskFillLabel(
  task: TaskRecord,
  workflowSnapshot: ApprovalInstanceRecord['workflowSnapshot'] | null,
): FillFieldCountLabel | null {
  if (
    task.isAdhoc ||
    (task.status !== 'PENDING' &&
      task.status !== 'IN_PROGRESS' &&
      task.status !== 'ON_HOLD')
  ) {
    return null;
  }

  const node = workflowSnapshot?.nodes.find(
    (candidate) => candidate.id === task.nodeId,
  );

  return node?.type === 'userTask'
    ? readFillFieldCountLabel(readFillFieldCount(node))
    : null;
}
