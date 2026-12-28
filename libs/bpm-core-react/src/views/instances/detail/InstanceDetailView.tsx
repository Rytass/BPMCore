'use client';

import {
  CSSProperties,
  ReactElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge as FlowEdge,
  type Node as FlowNode,
  type NodeProps,
} from '@xyflow/react';
// xyflow v12 ships no runtime style injection — the stylesheet must be bundled
// or every ReactFlow surface renders unpositioned. See org-unit-tree-draft-editor.
import '@xyflow/react/dist/style.css';
import * as dagre from 'dagre';
import {
  Accordion,
  AccordionTitle,
  Button,
  Empty,
  Message,
  Modal,
  PageHeader,
  Section,
  SectionGroup,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import {
  CheckedIcon,
  CopyIcon,
  DangerousOutlineIcon,
  NotificationUnreadIcon,
  PlusIcon,
  RefreshCcwIcon,
  ReverseLeftIcon,
  ShareIcon,
  UserIcon,
} from '@mezzanine-ui/icons';
import {
  FormDataIssue,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
} from '@rytass/bpm-core-shared/form';
import {
  readNodeFillGrantFieldKeys,
  readTopLevelFieldKey,
  type ResolvedFieldAccess,
} from '@rytass/bpm-core-shared';
import {
  UserTaskNode,
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import {
  buildFormRendererValues,
  focusFormRendererField,
  validateFormRendererValuesInWorker,
} from '@rytass/bpm-core-client/form';
import {
  ActivityLogRecord,
  AdhocDirectiveRecord,
  AttachmentRecord,
  ApprovalInstanceRecord,
  MemberProfileRecord,
  SignatureRecord,
  SignatureVerificationRecord,
  cancelApprovalInstance,
  isFormDataCaseTitle,
  listAdhocDirectives,
  readAdhocHeldMemberIds,
  listAttachments,
  readApprovalInstance,
  readAttachmentDownloadUrl,
  readAttachmentPreviewUrl,
  readFormDataCaseTitle,
  readInstanceSignatures,
  readApprovalInstanceOrgUnitScope,
  readCanRecallApprovalInstance,
  readRecallableTaskId,
  listWorkflowWebhookDeliveries,
  resubmitApprovalInstance,
  retryWorkflowWebhookDelivery,
  TaskDecisionRecord,
  TaskRecord,
  WorkflowFormData,
  WorkflowTokenRecord,
  WorkflowWebhookDeliveryRecord,
  uploadAttachment,
} from '@rytass/bpm-core-client/workflow';
import { BPMFormField } from '../../../components/bpm-form-field';
import { formatDateTime } from '../../../lib/format-date-time';
import {
  BPMPageContainer,
  type BPMPageAction,
  useContainerWidth,
} from '../../../lib/responsive';
import { InstanceActionBar } from './InstanceActionBar';
import { useAuth } from '../../../lib/auth-provider';
import { useBPMLanguage } from '../../../lib/language-provider';
import { useReadFormDateRuleClock } from '../../../lib/use-form-date-rule-clock';
import { isBPMAdminMember } from '../../../lib/use-bpm-member';
import { useOrgUnitNames } from '../../../lib/use-org-unit-names';
import { readLatestTaskDecisionsByTaskId } from '../../../lib/task-decision';
import { PDFPreview } from '../../../components/pdf-preview';
import {
  INSTANCE_NOT_FOUND_MESSAGES,
  isInstanceNotFoundError,
} from '../instance-error-message';
import {
  readCaseTitleOmittableFieldKeys,
  readCaseTitleOptionNames,
  readCaseTitleValues,
} from '../case-title-values';
import {
  readActingTask,
  readErrorMessage,
  readInstanceStateLabel,
  readMemberProfilesForTimeline,
  readMissingSignerProfiles,
  readNodeRuntimeState,
  readTaskDecisionsForTasks,
} from './sections/container-helpers';
import { useResubmitCommentDraft } from './use-resubmit-comment-draft';
import { useCaseCopy } from './use-case-copy';
import { InitiatorRecallModal } from './InitiatorRecallModal';
import { SignerRecallModal } from './SignerRecallModal';
import { InstanceFormSection } from './sections/InstanceFormSection';
import { InstanceAttachmentsSection } from './sections/InstanceAttachmentsSection';
import {
  InstanceTasksSection,
  type InstanceTasksSectionFill,
  type InstanceTasksSectionHandle,
} from './sections/InstanceTasksSection';
import { InstanceSignaturesSection } from './sections/InstanceSignaturesSection';
import { InstanceHistorySection } from './sections/InstanceHistorySection';
import { InstanceWebhookDeliveriesSection } from './sections/InstanceWebhookDeliveriesSection';
import {
  isPresentText,
  readMemberDisplayText,
  readNodeDisplayLabel,
  readFormMemberSkippedNodeIds,
} from './sections/shared';
import { readConditionLineLabel } from '../../condition-line-label';
import { readInitiatorOrgUnitScopeLabel } from './initiator-org-unit-scope';
import { readSubmittedOnBehalfLabel } from './submitted-by';
import {
  FILL_TABLE_ROWS_LOCKED_CODE,
  isFillConflictMessage,
  readApplicantFormSchema,
  readApplicantSubmission,
  readFillColumnModeFieldKeys,
  readFillDisplaySchema,
  readFillFieldCount,
  readFillLabelMarkers,
  readFillChanges,
  readFillOpenColumns,
  readFillOrgUnitIds,
  readFillPayload,
  readFillServerErrors,
  readFillSummary,
  readFillValidationSchema,
  type FillFieldCount,
} from '../approver-filled-form';
import {
  readRevealedNodeIds,
  readViewerFieldAccess,
} from '../viewer-field-access';
import {
  readFormDataSourceSubmissionBlockMessage,
  type FormDataSourceFieldState,
} from '../../forms/renderer/form-data-source-field';
import { useFileUploadFieldStates } from '../../forms/renderer/file-upload-field';
import type { FormRendererTableAccess } from '../../forms/renderer/FormRendererView';

const TASKS_HISTORY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 24,
};

// Keeps the first sub-title off the 「任務與歷程」 title row.
const TASKS_HISTORY_FOLDABLE_STYLE: CSSProperties = {
  ...TASKS_HISTORY_STYLE,
  marginTop: 'var(--mzn-spacing-gap-calm)',
};

/** A section that reads on its own: not yet, read, or its last read failed. */
type SectionLoadState = 'failed' | 'loaded' | 'loading';

const FILL_TABLE_ROWS_LOCKED_MESSAGE =
  '補填時不能新增、刪除或調整明細列的順序，請只修改開放的欄位。';

function readSettled<T>(result: PromiseSettledResult<T>): T | undefined {
  return result.status === 'fulfilled' ? result.value : undefined;
}

/** Counts fields, not cells: a table with three bad cells is one field. */
function readFillIncompleteMessage(
  errors: Readonly<Record<string, string>>,
): string {
  const fieldCount = new Set(Object.keys(errors).map(readTopLevelFieldKey))
    .size;

  return `還有 ${fieldCount} 個補填欄位需要完成`;
}

// While a webhook delivery is queued or in flight the section re-reads the
// list, so a retry is seen landing without a manual reload. Bounded: backoff
// can push the next attempt far beyond what anyone watches the page for.
const WEBHOOK_DELIVERY_POLL_INTERVAL_MS = 3000;
const WEBHOOK_DELIVERY_POLL_LIMIT = 40;

const FLOW_NODE_LAYOUT_WIDTH = 184;
const FLOW_NODE_LAYOUT_HEIGHT = 96;

const FLOW_MODAL_BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const FLOW_CANVAS_STYLE: CSSProperties = {
  background: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  height: 'min(64vh, 620px)',
  minHeight: 440,
  overflow: 'hidden',
  width: 'min(80vw, 1040px)',
};

const NODE_STYLE: CSSProperties = {
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  boxShadow: '0 8px 18px rgba(15, 23, 42, 0.08)',
  display: 'grid',
  gap: 6,
  minHeight: 82,
  padding: 12,
  width: 184,
};

const NODE_STATUS_STYLE: CSSProperties = {
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  justifySelf: 'start',
  lineHeight: '18px',
  padding: '0 8px',
};

const NODE_SECONDARY_STYLE: CSSProperties = {
  color: '#64748b',
  fontSize: 12,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const NODE_HANDLE_STYLE: CSSProperties = {
  opacity: 0,
};

const EDGE_SUMMARY_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
};

const EDGE_SUMMARY_ITEM_STYLE: CSSProperties = {
  alignItems: 'center',
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 8,
  color: '#334155',
  display: 'inline-flex',
  fontSize: 12,
  fontWeight: 600,
  gap: 6,
  lineHeight: '20px',
  padding: '4px 8px',
};

const SECTION_BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const READONLY_FLOW_NODE_TYPES = {
  workflowRuntime: WorkflowRuntimeNodeCard,
};

/**
 * Container width under which the case actions leave the header for the bottom
 * bar. An approver can have eight header buttons (about 650px); below this
 * they squeeze the case title to a few characters a line.
 */
const ACTION_BAR_BELOW = 900;

type RuntimeTone =
  'cancelled' | 'completed' | 'current' | 'neutral' | 'waiting';

interface RuntimeNodeData extends Record<string, unknown> {
  readonly kindLabel: string;
  readonly label: string;
  readonly secondaryLabel: string;
  readonly statusLabel: string;
  readonly tone: RuntimeTone;
}

type RuntimeFlowNode = FlowNode<RuntimeNodeData, 'workflowRuntime'>;
type RuntimeFlowEdge = FlowEdge<
  Readonly<Record<string, unknown>>,
  'smoothstep'
>;

export interface InstanceDetailViewProps {
  /** Approval instance id (Next.js `params.id` resolved by the page shim). */
  readonly instanceId: string;
  /** Show the form snapshot section (default: true). */
  readonly showForm?: boolean;
  /** Show the attachments section (default: true). */
  readonly showAttachments?: boolean;
  /** Show the tasks section (default: true). */
  readonly showTasks?: boolean;
  /** Show the signatures section (default: true). */
  readonly showSignatures?: boolean;
  /** Show the history section (default: true). */
  readonly showHistory?: boolean;
  /**
   * Show the notify-node webhook deliveries section (default: true). Only
   * administrators ever see it, and only when the instance queued any.
   */
  readonly showWebhookDeliveries?: boolean;
}

/**
 * Framework-agnostic view for the BPM approval instance detail page.
 * Mechanical port of `apps/client/src/app/instances/[id]/page.tsx`. The
 * `instanceId` is provided by the host page wrapper (typically resolved
 * from `params.id` in the Next.js Server Component shim).
 */
export function InstanceDetailView({
  instanceId,
  showAttachments = true,
  showForm = true,
  showHistory = true,
  showSignatures = true,
  showTasks = true,
  showWebhookDeliveries = true,
}: InstanceDetailViewProps): ReactElement {
  const language = useBPMLanguage();
  const { member } = useAuth();
  const readFormDateRuleClock = useReadFormDateRuleClock();
  const currentMemberId = member?.memberId ?? null;
  const canViewWebhookDeliveries =
    showWebhookDeliveries && isBPMAdminMember(member);
  const [activityLogs, setActivityLogs] = useState<
    readonly ActivityLogRecord[]
  >([]);
  const [instance, setInstance] = useState<ApprovalInstanceRecord | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [taskDecisions, setTaskDecisions] = useState<
    readonly TaskDecisionRecord[]
  >([]);
  const [attachments, setAttachments] = useState<readonly AttachmentRecord[]>(
    [],
  );
  const [signatures, setSignatures] = useState<readonly SignatureRecord[]>([]);
  const [attachmentsState, setAttachmentsState] =
    useState<SectionLoadState>('loading');
  const [signaturesState, setSignaturesState] =
    useState<SectionLoadState>('loading');
  // The case on screen, and the number of the latest read of it: an answer
  // for a case that was left, or from a read since replaced, is dropped.
  const viewedInstanceIdRef = useRef(instanceId);
  const readSequenceRef = useRef(0);
  const latestReadRef = useRef<Promise<void>>(Promise.resolve());
  const [webhookDeliveries, setWebhookDeliveries] = useState<
    readonly WorkflowWebhookDeliveryRecord[]
  >([]);
  // The task whose approval the signed-in member could take back right now;
  // null when none, when the host has signer recall off, or when the server
  // does not know the query.
  const [recallableTaskId, setRecallableTaskId] = useState<string | null>(null);
  // The task the open recall window is for. Kept apart from the one above so a
  // reload behind the window cannot change what is being confirmed.
  const [recallWindowTaskId, setRecallWindowTaskId] = useState<string | null>(
    null,
  );
  // Whether the signed-in initiator could take this case back right now;
  // false when not, when its template does not allow it, or when the server
  // does not know the query.
  const [canInitiatorRecall, setCanInitiatorRecall] = useState(false);
  const [initiatorOrgUnitScopeIds, setInitiatorOrgUnitScopeIds] = useState<
    readonly string[] | null
  >(null);
  // The case the open initiator recall window is for, kept apart from the
  // flag above for the same reason as `recallWindowTaskId`.
  const [initiatorRecallWindowInstanceId, setInitiatorRecallWindowInstanceId] =
    useState<string | null>(null);
  const [signatureVerification, setSignatureVerification] =
    useState<SignatureVerificationRecord | null>(null);
  const [tasks, setTasks] = useState<readonly TaskRecord[]>([]);
  const [workflowTokens, setWorkflowTokens] = useState<
    readonly WorkflowTokenRecord[]
  >([]);
  const [memberProfiles, setMemberProfiles] = useState<
    readonly MemberProfileRecord[]
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deciding, setDeciding] = useState(false);
  const [checkingFill, setCheckingFill] = useState(false);
  const [taskSectionDeciding, setTaskSectionDeciding] = useState(false);
  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [cancelComment, setCancelComment] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [resubmitFormErrors, setResubmitFormErrors] = useState<
    Readonly<Record<string, string>>
  >({});
  const [resubmitFormData, setResubmitFormData] = useState<WorkflowFormData>(
    {},
  );
  const {
    clearAfterResubmit: clearResubmitCommentAfterResubmit,
    comment: resubmitComment,
    setComment: setResubmitComment,
  } = useResubmitCommentDraft(instanceId);
  const [resubmitDataSourceStates, setResubmitDataSourceStates] = useState<
    Readonly<
      Record<
        string,
        Pick<
          FormDataSourceFieldState,
          'hasValue' | 'selectionExpired' | 'status'
        > &
          { readonly selectedOptions?: readonly FormFieldOption[] }
      >
    >
  >({});
  const [previewAttachment, setPreviewAttachment] =
    useState<AttachmentRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [adhocDirectives, setAdhocDirectives] = useState<
    readonly AdhocDirectiveRecord[]
  >([]);

  const trimmedCancelComment = cancelComment.trim();

  // 「任務與歷程」 folds only when it holds both halves.
  const tasksHistoryCollapsible = showTasks && showHistory;
  const [tasksHistoryExpanded, setTasksHistoryExpanded] = useState(true);
  const tasksHistoryId = useId();
  const expandTasksHistory = useCallback(
    (): void => setTasksHistoryExpanded(true),
    [],
  );

  // Ref to the TasksSection imperative handle, used by PageHeader buttons.
  const tasksSectionRef = useRef<InstanceTasksSectionHandle>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(pageRef);
  const actionsAtBottom = containerWidth < ACTION_BAR_BELOW;
  const webhookDeliveryPollCountRef = useRef(0);
  const hasInFlightWebhookDelivery = webhookDeliveries.some(
    (delivery) =>
      delivery.status === 'PENDING' ||
      delivery.status === 'DELIVERY_IN_PROGRESS',
  );

  useEffect((): void => {
    if (viewedInstanceIdRef.current !== instanceId) {
      viewedInstanceIdRef.current = instanceId;
      clearCaseExtras();
    }

    void refreshInstance();
  }, [currentMemberId, instanceId]);

  useEffect((): (() => void) | undefined => {
    if (
      !canViewWebhookDeliveries ||
      !hasInFlightWebhookDelivery ||
      webhookDeliveryPollCountRef.current >= WEBHOOK_DELIVERY_POLL_LIMIT
    ) {
      return undefined;
    }

    const timer = setTimeout((): void => {
      webhookDeliveryPollCountRef.current += 1;
      void pollWebhookDeliveries();
    }, WEBHOOK_DELIVERY_POLL_INTERVAL_MS);

    return (): void => clearTimeout(timer);
  }, [canViewWebhookDeliveries, hasInFlightWebhookDelivery, webhookDeliveries]);

  useEffect((): void => {
    setResubmitFormData(instance?.formData ?? {});
    setResubmitDataSourceStates({});
  }, [instance]);

  const handleResubmitDataSourceStateChange = useCallback(
    (
      fieldKey: string,
      state: Pick<
        FormDataSourceFieldState,
        'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
      > & { readonly selectedOptions?: readonly FormFieldOption[] },
    ): void => {
      setResubmitDataSourceStates((currentStates) => {
        const currentState = currentStates[fieldKey];

        if (
          currentState?.hasValue === state.hasValue &&
          currentState.selectionExpired === (state.selectionExpired === true) &&
          currentState.status === state.status &&
          JSON.stringify(currentState.selectedOptions) ===
            JSON.stringify(state.selectedOptions)
        ) {
          return currentStates;
        }

        return {
          ...currentStates,
          [fieldKey]: {
            hasValue: state.hasValue,
            selectedOptions: state.selectedOptions,
            selectionExpired: state.selectionExpired === true,
            status: state.status,
          },
        };
      });
    },
    [],
  );

  // Derived from tasks (needed for PageHeader actions — read from ref for
  // deciding/hasCurrentTask, but we need these synchronously for rendering).
  const currentTask = useMemo(
    (): TaskRecord | null => readActingTask(tasks, currentMemberId),
    [currentMemberId, tasks],
  );
  const currentTaskNode = useMemo(
    (): WorkflowNode | null =>
      currentTask && instance
        ? (instance.workflowSnapshot.nodes.find(
            (node) => node.id === currentTask.nodeId,
          ) ?? null)
        : null,
    [currentTask, instance],
  );
  const canReturnCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.returnBehavior.allowReturn;
  const canRejectCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.allowReject !== false;
  const canTransferCurrentTask =
    currentTaskNode?.type === 'userTask' &&
    currentTaskNode.data.allowTransfer !== false;
  const canAddSignerCurrentTask =
    currentTaskNode?.type === 'userTask' && currentTaskNode.data.allowAddSigner;
  const canCancelInstance = Boolean(
    instance &&
    instance.initiatorMemberId === currentMemberId &&
    (instance.state === 'RUNNING' || instance.state === 'RETURNED'),
  );
  const canResubmitInstance = Boolean(
    instance &&
    instance.initiatorMemberId === currentMemberId &&
    instance.state === 'RETURNED',
  );
  // The viewer's own task at a node that lets its approver fill in fields;
  // an ad-hoc signer at that node only reads them (ADR 20 §3.3).
  const fillNode = useMemo(
    (): UserTaskNode | null =>
      currentTask &&
      !currentTask.isAdhoc &&
      currentTaskNode?.type === 'userTask' &&
      readNodeFillGrantFieldKeys(currentTaskNode).size > 0
        ? currentTaskNode
        : null,
    [currentTask, currentTaskNode],
  );
  const fillFieldCount = useMemo(
    (): FillFieldCount | null =>
      fillNode ? readFillFieldCount(fillNode) : null,
    [fillNode],
  );
  const fillTaskId = fillNode ? (currentTask?.id ?? null) : null;
  // The resubmit form and an approver-filled form each upload; only one of
  // them is on the page at a time.
  const fileUploads = useFileUploadFieldStates();
  const [fillDraft, setFillDraft] = useState<WorkflowFormData>({});
  const [fillErrors, setFillErrors] = useState<
    Readonly<Record<string, string>>
  >({});
  const [fillConflict, setFillConflict] = useState(false);
  // Names of files uploaded into an approver-filled field this session, for
  // the approve dialog: they are not in the instance's attachment list yet.
  const [uploadedFillNames, setUploadedFillNames] = useState<
    ReadonlyMap<string, string>
  >(new Map());

  // A draft belongs to one task: a new task (approved, transferred away)
  // starts empty, while reloading after a conflict keeps the same task and
  // so keeps what the approver typed.
  useEffect((): void => {
    setFillDraft({});
    setFillErrors({});
    setFillConflict(false);
    setUploadedFillNames(new Map());
  }, [fillTaskId]);

  const schemaSnapshot = instance?.formDefinitionSnapshot.schema ?? null;
  const fillSchema = useMemo(
    (): FormDefinitionSchema | null =>
      fillNode && schemaSnapshot
        ? readFillDisplaySchema(schemaSnapshot, fillNode)
        : null,
    [fillNode, schemaSnapshot],
  );
  // Seeded the way the renderer seeds it (a table starts at minRows), so the
  // page validates and sends exactly what it shows.
  const fillValues = useMemo(
    (): WorkflowFormData | null =>
      fillSchema && instance
        ? buildFormRendererValues(fillSchema.fields, {
            ...instance.formData,
            ...fillDraft,
          })
        : null,
    [fillDraft, fillSchema, instance],
  );
  const fillChanges = useMemo(
    (): WorkflowFormData =>
      fillNode && fillSchema && fillValues && instance
        ? readFillChanges({
            draft: fillDraft,
            node: fillNode,
            schema: fillSchema,
            stored: instance.formData,
            values: fillValues,
          })
        : {},
    [fillDraft, fillNode, fillSchema, fillValues, instance],
  );
  const viewerFieldAccess = useMemo(
    (): Readonly<Record<string, ResolvedFieldAccess>> | undefined =>
      instance
        ? readViewerFieldAccess({
            activityLogs,
            actingTask: currentTask,
            instance,
            tasks,
          })
        : undefined,
    [activityLogs, currentTask, instance, tasks],
  );
  // A column-only table lets the approver edit its open columns and nothing
  // else: the rows are the applicant's (ADR 27 §4(a)).
  const fillTableAccess = useMemo(
    (): Readonly<Record<string, FormRendererTableAccess>> | undefined =>
      fillNode
        ? Object.fromEntries(
            [...readFillColumnModeFieldKeys(fillNode)].map(
              (fieldKey): readonly [string, FormRendererTableAccess] => [
                fieldKey,
                {
                  editableColumns: [
                    ...readFillOpenColumns(fillNode, fieldKey).keys(),
                  ],
                  lockRows: true,
                },
              ],
            ),
          )
        : undefined,
    [fillNode],
  );
  const fillLabelMarkers = useMemo(
    (): Readonly<Record<string, string>> | undefined =>
      instance
        ? readFillLabelMarkers(
            instance.workflowSnapshot,
            fillNode,
            readRevealedNodeIds(activityLogs, tasks),
          )
        : undefined,
    [activityLogs, fillNode, instance, tasks],
  );
  const memberProfilesById = useMemo(
    (): ReadonlyMap<string, MemberProfileRecord> =>
      new Map(memberProfiles.map((profile) => [profile.memberId, profile])),
    [memberProfiles],
  );
  // The approve dialog names an org unit the approver filled in, so its id is
  // looked up as soon as it is picked rather than when the dialog opens.
  const fillOrgUnitIds = useMemo(
    (): readonly string[] =>
      schemaSnapshot ? readFillOrgUnitIds(schemaSnapshot, fillChanges) : [],
    [fillChanges, schemaSnapshot],
  );
  const fillOrgUnitNames = useOrgUnitNames(fillOrgUnitIds);
  const initiatorOrgUnitScopeNames = useOrgUnitNames(
    initiatorOrgUnitScopeIds ?? [],
  );
  const tasksSectionFill = useMemo(
    (): InstanceTasksSectionFill | null =>
      fillNode && fillValues && schemaSnapshot && instance?.formDataFingerprint
        ? {
            expectedFormDataFingerprint: instance.formDataFingerprint,
            formData: readFillPayload(fillChanges, fillNode, instance.formData),
            summary: readFillSummary(
              schemaSnapshot,
              fillNode,
              fillChanges,
              new Map(
                [...memberProfilesById.keys()].map((memberId) => [
                  memberId,
                  readMemberDisplayText(memberId, memberProfilesById),
                ]),
              ),
              fillOrgUnitNames,
              new Map([
                ...attachments.map((attachment): readonly [string, string] => [
                  attachment.id,
                  attachment.filename,
                ]),
                ...uploadedFillNames,
              ]),
            ),
          }
        : null,
    [
      attachments,
      fillChanges,
      fillNode,
      fillOrgUnitNames,
      fillValues,
      instance,
      memberProfilesById,
      schemaSnapshot,
      uploadedFillNames,
    ],
  );

  function handleFillChange(values: WorkflowFormData): void {
    if (!fillNode) {
      return;
    }

    // Grant keys, not only whole fields: a column-only table's open cells come
    // in through its top-level key.
    const fillableKeys = readNodeFillGrantFieldKeys(fillNode);
    // Only what the approver changed joins the draft: the renderer hands back
    // the whole form, defaults included, on every edit.
    const changed = Object.entries(values).filter(
      ([fieldKey, value]) =>
        fillableKeys.has(fieldKey) &&
        JSON.stringify(value) !== JSON.stringify(fillValues?.[fieldKey]),
    );

    setFillDraft((draft) => ({ ...draft, ...Object.fromEntries(changed) }));
    setFillErrors({});
  }

  // Checked before the approve dialog opens, against the same rules the
  // server applies, so the approver fixes fields instead of reading an error.
  async function handleApproveClick(): Promise<void> {
    // A file still uploading, or one that failed, would be left out of the
    // value the approval signs.
    if (fillNode && fileUploads.blockMessage) {
      Message.warning(fileUploads.blockMessage);

      return;
    }

    // Without the fingerprint the server would read any fill as a conflict,
    // and reloading could not fix it.
    if (fillNode && !instance?.formDataFingerprint) {
      Message.error('無法確認表單版本，請重新整理頁面後再同意。');

      return;
    }

    if (
      fillNode &&
      fillValues &&
      schemaSnapshot &&
      instance?.formDefinitionSnapshot.uiSchema
    ) {
      // Busy while the worker checks the formats, so a second click cannot
      // open the dialog twice.
      setCheckingFill(true);

      // The click handler discards this promise, so a validation that throws
      // has to be reported here or the approver sees nothing happen.
      const validation = await validateFormRendererValuesInWorker({
        clock: readFormDateRuleClock(),
        schema: readFillValidationSchema(schemaSnapshot, fillNode),
        uiSchema: instance.formDefinitionSnapshot.uiSchema,
        values: fillValues,
        // The schema above is only what this node lets the approver fill; the
        // engine compares their dates with the whole form (an applicant's
        // start date, the other columns of a table), so this does too.
        wholeForm: { schema: schemaSnapshot, values: fillValues },
      })
        .catch((validationError: unknown): null => {
          Message.error(readErrorMessage(validationError, language));

          return null;
        })
        .finally((): void => setCheckingFill(false));

      if (!validation) {
        return;
      }

      if (!validation.valid) {
        setFillErrors(validation.errors);

        if (validation.firstInvalidFieldKey) {
          focusFormRendererField(validation.firstInvalidFieldKey);
        }

        Message.warning(readFillIncompleteMessage(validation.errors));

        return;
      }
    }

    tasksSectionRef.current?.handleApprove();
  }

  function handleFillApproveError(
    message: string,
    formDataIssues: readonly FormDataIssue[] = [],
    code: string | null = null,
  ): boolean {
    if (!fillNode || !schemaSnapshot) {
      return false;
    }

    // The server's message is English; the code is what identifies it.
    if (code === FILL_TABLE_ROWS_LOCKED_CODE) {
      Message.warning(FILL_TABLE_ROWS_LOCKED_MESSAGE);

      return true;
    }

    if (isFillConflictMessage(message)) {
      setFillConflict(true);

      return true;
    }

    const serverErrors = readFillServerErrors(
      message,
      schemaSnapshot,
      fillNode,
      formDataIssues,
    );

    if (!serverErrors) {
      return false;
    }

    setFillErrors(serverErrors);
    focusFormRendererField(Object.keys(serverErrors)[0] ?? '');
    Message.warning(readFillIncompleteMessage(serverErrors));

    return true;
  }

  async function handleReloadAfterConflict(): Promise<void> {
    await refreshInstance();
    setFillConflict(false);
  }

  const taskDecisionsByTaskId = useMemo(
    (): ReadonlyMap<string, TaskDecisionRecord> =>
      readLatestTaskDecisionsByTaskId(taskDecisions),
    [taskDecisions],
  );
  const signaturesById = useMemo(
    (): ReadonlyMap<string, SignatureRecord> =>
      new Map(signatures.map((signature) => [signature.id, signature])),
    [signatures],
  );
  const layoutedWorkflowSnapshot = useMemo(
    (): WorkflowDefinition | null =>
      instance
        ? layoutRuntimeWorkflowDefinition(instance.workflowSnapshot)
        : null,
    [instance],
  );
  const flowNodes = useMemo(
    (): RuntimeFlowNode[] =>
      instance && layoutedWorkflowSnapshot
        ? readRuntimeFlowNodes(
            layoutedWorkflowSnapshot,
            tasks,
            workflowTokens,
            instance.state,
            activityLogs,
          )
        : [],
    [activityLogs, instance, layoutedWorkflowSnapshot, tasks, workflowTokens],
  );
  const flowEdges = useMemo(
    (): RuntimeFlowEdge[] =>
      layoutedWorkflowSnapshot
        ? readRuntimeFlowEdges(layoutedWorkflowSnapshot, schemaSnapshot)
        : [],
    [layoutedWorkflowSnapshot, schemaSnapshot],
  );
  const edgeSummaries = useMemo(
    (): readonly string[] =>
      instance ? readEdgeSummaries(instance.workflowSnapshot) : [],
    [instance],
  );

  // What the previous case left behind: nothing of it may show, or be acted
  // on, while the next one is read or when that read fails.
  function clearCaseExtras(): void {
    setInstance(null);
    setNotFound(false);
    setTasks([]);
    setActivityLogs([]);
    setWorkflowTokens([]);
    setResubmitFormErrors({});
    // Windows opened for that case would otherwise send to this one.
    setCancelModalOpen(false);
    setCancelComment('');
    setWorkflowModalOpen(false);
    setPreviewAttachment(null);
    setPreviewUrl(null);
    setRecallWindowTaskId(null);
    setInitiatorRecallWindowInstanceId(null);
    setAttachments([]);
    setAttachmentsState('loading');
    setSignatures([]);
    setSignatureVerification(null);
    setSignaturesState('loading');
    setAdhocDirectives([]);
    setTaskDecisions([]);
    setMemberProfiles([]);
    setWebhookDeliveries([]);
    setRecallableTaskId(null);
    setCanInitiatorRecall(false);
    setInitiatorOrgUnitScopeIds(null);
  }

  // Added to what is known, so a lookup that comes back short does not turn
  // names already on the page back into codes.
  function addMemberProfiles(profiles: readonly MemberProfileRecord[]): void {
    setMemberProfiles((current) => [
      ...new Map(
        [...current, ...profiles].map((profile) => [profile.memberId, profile]),
      ).values(),
    ]);
  }

  // Resolves once the newest read has: a caller that waits for its own, such
  // as a locked decision window, must not carry on with the old tasks because
  // another read replaced it.
  function refreshInstance(): Promise<void> {
    // A handler from before the page moved to another case.
    if (viewedInstanceIdRef.current !== instanceId) {
      return latestReadRef.current;
    }

    readSequenceRef.current += 1;

    const sequence = readSequenceRef.current;
    const read = readCase(sequence).then((): Promise<void> | undefined =>
      readSequenceRef.current === sequence ? undefined : latestReadRef.current,
    );

    latestReadRef.current = read;

    return read;
  }

  async function readCase(sequence: number): Promise<void> {
    const isLeft = (): boolean => readSequenceRef.current !== sequence;

    setLoading(true);
    setError(null);

    try {
      const nextRecord = await readApprovalInstance(instanceId);

      if (isLeft()) {
        return;
      }

      setActivityLogs(nextRecord.activityLogs);
      setInstance(nextRecord.instance);
      setNotFound(false);
      setTasks(nextRecord.tasks);
      setWorkflowTokens(nextRecord.workflowTokens);
      // From here each read stands on its own: one that fails keeps its last
      // value and does not hold back the others.
      // Attachments come first: their uploaders are named in the page.
      const [directivesResult, attachmentsResult] = await Promise.allSettled([
        readAdhocDirectivesWithHolds(nextRecord.instance.id),
        listAttachments(nextRecord.instance.id),
      ]);
      const [
        taskDecisionsResult,
        memberProfilesResult,
        signaturesResult,
        webhookDeliveriesResult,
        recallableTaskIdResult,
        canInitiatorRecallResult,
        orgUnitScopeResult,
      ] = await Promise.allSettled([
        readTaskDecisionsForTasks(nextRecord.tasks),
        readMemberProfilesForTimeline({
          ...nextRecord,
          adhocDirectives: readSettled(directivesResult) ?? [],
          attachments: readSettled(attachmentsResult) ?? [],
        }),
        readInstanceSignatures(nextRecord.instance.id),
        readWebhookDeliveries(nextRecord.instance.id),
        // Optional extra: a server that predates signer recall rejects the
        // query, and that must not take the page down.
        readRecallableTaskId(nextRecord.instance.id).catch((): null => null),
        // Same: only asked for the initiator's own running case, and a server
        // that predates initiator recall must not take the page down.
        nextRecord.instance.initiatorMemberId === currentMemberId &&
        nextRecord.instance.state === 'RUNNING'
          ? readCanRecallApprovalInstance(nextRecord.instance.id).catch(
              (): false => false,
            )
          : Promise.resolve(false),
        // Same: a server that predates submission scopes rejects the query.
        readApprovalInstanceOrgUnitScope(nextRecord.instance.id).catch(
          (): null => null,
        ),
      ]);

      if (isLeft()) {
        return;
      }

      if (taskDecisionsResult.status === 'fulfilled') {
        setTaskDecisions(taskDecisionsResult.value);
      }

      if (memberProfilesResult.status === 'fulfilled') {
        addMemberProfiles(memberProfilesResult.value);
      }

      if (attachmentsResult.status === 'fulfilled') {
        setAttachments(attachmentsResult.value);
        setAttachmentsState('loaded');
      } else {
        setAttachmentsState('failed');
      }

      if (signaturesResult.status === 'fulfilled') {
        setSignatures(signaturesResult.value.signatures);
        setSignatureVerification(signaturesResult.value.verification);
        setSignaturesState('loaded');
        // Not awaited: the page is drawn with codes, then the names land.
        void readMissingSignerProfiles(
          signaturesResult.value.signatures,
          readSettled(memberProfilesResult) ?? [],
        ).then((profiles): void => {
          if (!isLeft()) {
            addMemberProfiles(profiles);
          }
        });
      } else {
        setSignaturesState('failed');
      }

      if (directivesResult.status === 'fulfilled') {
        setAdhocDirectives(directivesResult.value);
      }

      if (webhookDeliveriesResult.status === 'fulfilled') {
        setWebhookDeliveries(webhookDeliveriesResult.value);
      }

      // These three answer for themselves when their query fails.
      setRecallableTaskId(readSettled(recallableTaskIdResult) ?? null);
      setCanInitiatorRecall(readSettled(canInitiatorRecallResult) ?? false);
      setInitiatorOrgUnitScopeIds(readSettled(orgUnitScopeResult) ?? null);

      const failed = [
        directivesResult,
        attachmentsResult,
        taskDecisionsResult,
        memberProfilesResult,
        signaturesResult,
      ].find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected',
      );

      if (failed) {
        setError(readErrorMessage(failed.reason, language));
      }
    } catch (requestError: unknown) {
      if (isLeft()) {
        return;
      }

      // The case may have moved on: a recall offered from the previous read
      // would only be refused, so hide both until a read succeeds.
      setRecallableTaskId(null);
      setCanInitiatorRecall(false);
      // Nor may the previous case's scope stay in the header.
      setInitiatorOrgUnitScopeIds(null);
      // Neither section was read now: what it has, if anything, is older.
      setAttachmentsState('failed');
      setSignaturesState('failed');
      setNotFound(isInstanceNotFoundError(requestError));
      setError(readErrorMessage(requestError, language));
    } finally {
      if (!isLeft()) {
        setLoading(false);
      }
    }
  }

  // The held member comes from a query of its own: a server that predates it
  // must not lose the directives, and only a pre-approval can hold anyone.
  async function readAdhocDirectivesWithHolds(
    targetInstanceId: string,
  ): Promise<readonly AdhocDirectiveRecord[]> {
    const directives = await listAdhocDirectives(targetInstanceId);

    if (!directives.some((directive) => directive.type === 'PRE_APPROVAL')) {
      return directives;
    }

    const heldMemberIds = await readAdhocHeldMemberIds(targetInstanceId).catch(
      (): ReadonlyMap<string, string> => new Map(),
    );

    return directives.map((directive): AdhocDirectiveRecord => {
      const heldMemberId = heldMemberIds.get(directive.id);

      return heldMemberId ? { ...directive, heldMemberId } : directive;
    });
  }

  async function readWebhookDeliveries(
    targetInstanceId: string,
  ): Promise<readonly WorkflowWebhookDeliveryRecord[]> {
    if (!canViewWebhookDeliveries) {
      return [];
    }

    // An administrator-only extra: a host without the webhook module, or a
    // role the server judges differently, must not take the page down.
    return listWorkflowWebhookDeliveries(targetInstanceId).catch(
      (): readonly WorkflowWebhookDeliveryRecord[] => [],
    );
  }

  async function handleRetryWebhookDelivery(
    delivery: WorkflowWebhookDeliveryRecord,
  ): Promise<void> {
    await retryWorkflowWebhookDelivery(delivery.id);
    webhookDeliveryPollCountRef.current = 0;
    await refreshInstance();
  }

  /**
   * Re-reads only the deliveries while any is in flight; once none is, the
   * whole instance is refreshed so the timeline picks up the outcome.
   */
  async function pollWebhookDeliveries(): Promise<void> {
    const sequence = readSequenceRef.current;
    const next = await readWebhookDeliveries(instanceId);

    if (readSequenceRef.current !== sequence) {
      return;
    }

    const settled = !next.some(
      (delivery) =>
        delivery.status === 'PENDING' ||
        delivery.status === 'DELIVERY_IN_PROGRESS',
    );

    if (settled) {
      await refreshInstance();
      return;
    }

    setWebhookDeliveries(next);
  }

  async function handleUploadAttachment(
    field: FormFieldDefinition,
    file: File,
  ): Promise<{ readonly id: string }> {
    if (!currentMemberId) {
      throw new Error('尚未登入，無法上傳附件');
    }

    // Uploaded unbound, like a submit: an approver's file is bound to this
    // case and their task by decideTask, which only lets the decider do that.
    // A file removed before deciding therefore never shows up in the case.
    const attachment = await uploadAttachment({
      file,
      formFieldPath: `form.${field.fieldKey}`,
    });

    if (fillTaskId && !canResubmitInstance) {
      setUploadedFillNames(
        (current): ReadonlyMap<string, string> =>
          new Map([...current, [attachment.id, attachment.filename]]),
      );
    }

    return { id: attachment.id };
  }

  // The attachments section, the preview and a form's file_upload field all
  // download through here, so a failed request is reported in one place.
  async function handleDownloadAttachment(attachmentId: string): Promise<void> {
    if (!currentMemberId) {
      return;
    }

    try {
      const url = await readAttachmentDownloadUrl({ id: attachmentId });

      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (requestError: unknown) {
      Message.error(readErrorMessage(requestError, language));
    }
  }

  async function handlePreviewAttachment(
    attachment: AttachmentRecord,
  ): Promise<void> {
    if (!currentMemberId) {
      return;
    }

    const url = await readAttachmentPreviewUrl({
      id: attachment.id,
    });

    if (viewedInstanceIdRef.current !== instanceId) {
      return;
    }

    setPreviewAttachment(attachment);
    setPreviewUrl(url);
  }

  async function handleCancelInstance(): Promise<void> {
    if (!currentMemberId || !instance || !canCancelInstance) {
      return;
    }

    setDeciding(true);
    setError(null);
    setResubmitFormErrors({});

    // Cancelling throws the case away, so an incomplete resubmit form is not a
    // reason to refuse it. The required-field check belongs to resubmit only.

    try {
      await cancelApprovalInstance({
        cancelledByMemberId: currentMemberId,
        comment: trimmedCancelComment || null,
        instanceId: instance.id,
      });
      // The window on screen may by now belong to another case.
      if (viewedInstanceIdRef.current === instanceId) {
        setCancelComment('');
        setCancelModalOpen(false);
      }

      await refreshInstance();
    } catch (requestError: unknown) {
      if (viewedInstanceIdRef.current === instanceId) {
        setError(readErrorMessage(requestError, language));
      } else {
        Message.error(
          `「${instance.title}」的取消沒有完成：${readErrorMessage(requestError, language)}`,
        );
      }
    } finally {
      setDeciding(false);
    }
  }

  async function handleResubmitInstance(): Promise<void> {
    if (!currentMemberId || !instance || !canResubmitInstance) {
      return;
    }

    setDeciding(true);
    setError(null);
    setResubmitFormErrors({});

    const dataSourceBlockMessage = readFormDataSourceSubmissionBlockMessage(
      Object.values(resubmitDataSourceStates),
    );

    if (dataSourceBlockMessage) {
      setError(dataSourceBlockMessage);
      setDeciding(false);

      return;
    }

    if (fileUploads.blockMessage) {
      setError(fileUploads.blockMessage);
      setDeciding(false);

      return;
    }

    // What the renderer shows, not just what has been touched: a table seeds
    // its `minRows` rows and a field can carry a `defaultValue`, and neither is
    // in this state until the filler edits something.
    // Approver-filled fields are not the applicant's to edit, so neither the
    // rendering nor the validation nor the payload carries them.
    const applicantSchema = instance.formDefinitionSnapshot.schema
      ? readApplicantFormSchema(
          instance.formDefinitionSnapshot.schema,
          instance.workflowSnapshot,
        )
      : null;
    const resubmittedValues = readApplicantSubmission(
      applicantSchema
        ? buildFormRendererValues(applicantSchema.fields, resubmitFormData)
        : resubmitFormData,
      instance.workflowSnapshot,
    );

    // Inside the `try`, so a validation that throws still clears `deciding`
    // and shows its error instead of leaving the buttons busy for good.
    try {
      // The DataSource gate only speaks for fields that still hold a value, so
      // a cleared required field has to be caught here rather than by the
      // backend.
      if (applicantSchema && instance.formDefinitionSnapshot.uiSchema) {
        const validation = await validateFormRendererValuesInWorker({
          clock: readFormDateRuleClock(),
          schema: applicantSchema,
          uiSchema: instance.formDefinitionSnapshot.uiSchema,
          values: resubmittedValues,
        });

        if (!validation.valid) {
          setResubmitFormErrors(validation.errors);
          setError('請先修正表單中標示的欄位。');

          if (validation.firstInvalidFieldKey) {
            focusFormRendererField(validation.firstInvalidFieldKey);
          }

          return;
        }
      }

      await resubmitApprovalInstance({
        comment: resubmitComment,
        formData: resubmittedValues,
        initiatorMemberId: currentMemberId,
        instanceId: instance.id,
        // A title the launch view built from the form follows the resubmitted
        // values, as it would on a new submission, so the list keeps telling
        // it apart from a title the submitter wrote. A written one is kept.
        title: isFormDataCaseTitle({
          formData: instance.formData,
          omittableFieldKeys: readCaseTitleOmittableFieldKeys(
            instance.formData,
            instance.formDefinitionSnapshot.schema ?? null,
            instance.workflowSnapshot,
          ),
          optionSnapshots: instance.formDataOptionSnapshot,
          schema: instance.formDefinitionSnapshot.schema ?? null,
          title: instance.title,
          uiSchema: instance.formDefinitionSnapshot.uiSchema ?? null,
        })
          ? readFormDataCaseTitle({
              fallbackTitle: instance.title,
              formData: readCaseTitleValues(
                resubmittedValues,
                applicantSchema,
                instance.formDefinitionSnapshot.uiSchema ?? null,
              ),
              optionSnapshots: readCaseTitleOptionNames(
                instance.formDefinitionSnapshot.uiSchema ?? null,
                resubmitDataSourceStates,
                instance.formDataOptionSnapshot,
              ),
              schema: applicantSchema,
              uiSchema: instance.formDefinitionSnapshot.uiSchema ?? null,
            })
          : instance.title,
      });
      clearResubmitCommentAfterResubmit(instance.id);
      await refreshInstance();
    } catch (requestError: unknown) {
      if (viewedInstanceIdRef.current === instanceId) {
        setError(readErrorMessage(requestError, language));
      } else {
        Message.error(
          `「${instance.title}」的重新送出沒有完成：${readErrorMessage(requestError, language)}`,
        );
      }
    } finally {
      setDeciding(false);
    }
  }

  function handleRecalled(): void {
    setRecallWindowTaskId(null);
    void refreshInstance();
  }

  // A refusal means the recall is no longer possible, so the page reloads to
  // stop offering it; a window closed untouched needs no reload.
  function handleRecallWindowClosed(refused: boolean): void {
    setRecallWindowTaskId(null);

    if (refused) {
      void refreshInstance();
    }
  }

  function handleInitiatorRecalled(): void {
    setInitiatorRecallWindowInstanceId(null);
    void refreshInstance();
  }

  function handleInitiatorRecallWindowClosed(refused: boolean): void {
    setInitiatorRecallWindowInstanceId(null);

    if (refused) {
      void refreshInstance();
    }
  }

  // A decision made in the tasks section disables the header buttons too.
  // Kept in state, not read off the ref: the ref would leave them disabled
  // once the decision settled, since nothing re-renders this view then.
  const combinedDeciding = deciding || taskSectionDeciding || checkingFill;

  const copyCase = useCaseCopy(instance, currentMemberId);
  const barActions: readonly BPMPageAction[] = [
    ...(currentTask && canReturnCurrentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: RefreshCcwIcon,
            key: 'task-return',
            label: '退回',
            onClick: (): void => tasksSectionRef.current?.openReturnModal(),
          },
        ]
      : []),
    ...(currentTask && canRejectCurrentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: DangerousOutlineIcon,
            key: 'task-reject',
            label: '拒絕',
            onClick: (): void => tasksSectionRef.current?.openRejectModal(),
            variant: 'destructive-secondary' as const,
          },
        ]
      : []),
    ...(currentTask && canTransferCurrentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: UserIcon,
            key: 'task-transfer',
            label: '轉派',
            onClick: (): void => tasksSectionRef.current?.openTransferModal(),
          },
        ]
      : []),
    ...(currentTask && canAddSignerCurrentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: PlusIcon,
            key: 'adhoc-countersign',
            label: '會簽',
            onClick: (): void =>
              tasksSectionRef.current?.openAdhocModal('COUNTERSIGN'),
          },
          {
            disabled: combinedDeciding,
            icon: PlusIcon,
            key: 'adhoc-pre-approval',
            label: '加簽',
            onClick: (): void =>
              tasksSectionRef.current?.openAdhocModal('PRE_APPROVAL'),
          },
        ]
      : []),
    ...(currentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: NotificationUnreadIcon,
            key: 'adhoc-notify',
            label: '通知設定',
            onClick: (): void =>
              tasksSectionRef.current?.openAdhocModal('STAGE_NOTIFY'),
          },
        ]
      : []),
    ...(instance && canInitiatorRecall
      ? [
          {
            disabled: combinedDeciding,
            icon: ReverseLeftIcon,
            key: 'initiator-recall',
            label: '收回修改',
            onClick: (): void =>
              setInitiatorRecallWindowInstanceId(instance.id),
          },
        ]
      : []),
    ...(instance && recallableTaskId
      ? [
          {
            disabled: combinedDeciding,
            icon: ReverseLeftIcon,
            key: 'task-recall',
            label: '取回重辦',
            onClick: (): void => setRecallWindowTaskId(recallableTaskId),
          },
        ]
      : []),
    ...(canCancelInstance
      ? [
          {
            disabled: combinedDeciding,
            icon: DangerousOutlineIcon,
            key: 'cancel-instance',
            label: '取消案件',
            onClick: (): void => setCancelModalOpen(true),
            variant: 'destructive-secondary' as const,
          },
        ]
      : []),
    ...(copyCase
      ? [
          {
            disabled: combinedDeciding,
            icon: CopyIcon,
            key: 'copy-case',
            label: '複製再發起',
            onClick: copyCase,
          },
        ]
      : []),
    ...(currentTask
      ? [
          {
            disabled: combinedDeciding,
            icon: CheckedIcon,
            key: 'task-approve',
            label: '同意',
            onClick: (): void => {
              void handleApproveClick();
            },
            variant: 'base-primary' as const,
          },
        ]
      : []),
  ];

  // Nothing was ever read of this case, so there are no sections to draw. One
  // that was read before stays on screen with the error above it.
  if (notFound && !instance) {
    return (
      <BPMPageContainer ref={pageRef}>
        <PageHeader>
          <ContentHeader title="簽核案件" />
        </PageHeader>
        <Section>
          <Empty title={INSTANCE_NOT_FOUND_MESSAGES[language]} type="result" />
        </Section>
      </BPMPageContainer>
    );
  }

  return (
    <BPMPageContainer ref={pageRef}>
      <PageHeader>
        <ContentHeader
          description={
            instance
              ? [
                  readInstanceStateLabel(instance.state),
                  formatDateTime(instance.startedAt),
                  readSubmittedOnBehalfLabel(instance, memberProfilesById),
                  readInitiatorOrgUnitScopeLabel(
                    initiatorOrgUnitScopeIds,
                    initiatorOrgUnitScopeNames,
                  ),
                ]
                  .filter(isPresentText)
                  .join(' · ')
              : '載入案件內容。'
          }
          title={instance?.title ?? '簽核案件'}
        >
          {instance ? (
            <Button
              aria-label="查看流程圖"
              icon={ShareIcon}
              iconType="icon-only"
              onClick={(): void => setWorkflowModalOpen(true)}
              title="查看流程圖"
              variant="base-secondary"
            >
              流程圖
            </Button>
          ) : null}
          {!actionsAtBottom && canCancelInstance ? (
            <Button
              disabled={combinedDeciding}
              icon={DangerousOutlineIcon}
              iconType="leading"
              onClick={(): void => setCancelModalOpen(true)}
              variant="destructive-secondary"
            >
              取消案件
            </Button>
          ) : null}
          {!actionsAtBottom && instance && canInitiatorRecall ? (
            <Button
              disabled={combinedDeciding}
              icon={ReverseLeftIcon}
              iconType="leading"
              onClick={(): void =>
                setInitiatorRecallWindowInstanceId(instance.id)
              }
              variant="base-secondary"
            >
              收回修改
            </Button>
          ) : null}
          {!actionsAtBottom && instance && recallableTaskId ? (
            <Button
              disabled={combinedDeciding}
              icon={ReverseLeftIcon}
              iconType="leading"
              onClick={(): void => setRecallWindowTaskId(recallableTaskId)}
              variant="base-secondary"
            >
              取回重辦
            </Button>
          ) : null}
          {!actionsAtBottom && copyCase ? (
            <Button
              disabled={combinedDeciding}
              icon={CopyIcon}
              iconType="leading"
              onClick={copyCase}
              variant="base-secondary"
            >
              複製再發起
            </Button>
          ) : null}
          {!actionsAtBottom && currentTask ? (
            <>
              {/* Stable keys keep these action buttons mounted while the
                  conditional ad-hoc buttons appear, so in-flight clicks are
                  not lost to re-created DOM nodes. */}
              {canAddSignerCurrentTask ? (
                <>
                  <Button
                    disabled={combinedDeciding}
                    icon={PlusIcon}
                    iconType="leading"
                    key="adhoc-countersign"
                    onClick={(): void =>
                      tasksSectionRef.current?.openAdhocModal('COUNTERSIGN')
                    }
                    variant="base-secondary"
                  >
                    會簽
                  </Button>
                  <Button
                    disabled={combinedDeciding}
                    icon={PlusIcon}
                    iconType="leading"
                    key="adhoc-pre-approval"
                    onClick={(): void =>
                      tasksSectionRef.current?.openAdhocModal('PRE_APPROVAL')
                    }
                    variant="base-secondary"
                  >
                    加簽
                  </Button>
                </>
              ) : null}
              <Button
                disabled={combinedDeciding}
                icon={NotificationUnreadIcon}
                iconType="leading"
                key="adhoc-notify"
                onClick={(): void =>
                  tasksSectionRef.current?.openAdhocModal('STAGE_NOTIFY')
                }
                variant="base-secondary"
              >
                通知設定
              </Button>
              {canReturnCurrentTask ? (
                <Button
                  disabled={combinedDeciding}
                  icon={RefreshCcwIcon}
                  iconType="leading"
                  key="task-return"
                  onClick={(): void =>
                    tasksSectionRef.current?.openReturnModal()
                  }
                  variant="base-secondary"
                >
                  退回
                </Button>
              ) : null}
              {canTransferCurrentTask ? (
                <Button
                  disabled={combinedDeciding}
                  icon={UserIcon}
                  iconType="leading"
                  key="task-transfer"
                  onClick={(): void =>
                    tasksSectionRef.current?.openTransferModal()
                  }
                  variant="base-secondary"
                >
                  轉派
                </Button>
              ) : null}
              {canRejectCurrentTask ? (
                <Button
                  disabled={combinedDeciding}
                  icon={DangerousOutlineIcon}
                  iconType="leading"
                  key="task-reject"
                  onClick={(): void =>
                    tasksSectionRef.current?.openRejectModal()
                  }
                  variant="destructive-secondary"
                >
                  拒絕
                </Button>
              ) : null}
              <Button
                disabled={combinedDeciding}
                icon={CheckedIcon}
                iconType="leading"
                key="task-approve"
                onClick={(): void => {
                  void handleApproveClick();
                }}
                variant="base-primary"
              >
                同意
              </Button>
            </>
          ) : null}
        </ContentHeader>
      </PageHeader>

      <SectionGroup>
        {showForm ? (
          <Section>
            <InstanceFormSection
              attachments={attachments}
              canResubmitInstance={canResubmitInstance}
              deciding={deciding}
              error={error}
              fieldAccess={viewerFieldAccess}
              fieldLabelMarkers={fillLabelMarkers}
              fill={
                fillSchema && fillValues && fillFieldCount
                  ? {
                      errors: fillErrors,
                      fieldCount: fillFieldCount.fillable,
                      onChange: handleFillChange,
                      requiredFieldCount: fillFieldCount.required,
                      schema: fillSchema,
                      tableAccess: fillTableAccess,
                      value: fillValues,
                    }
                  : null
              }
              instance={instance}
              loading={loading}
              onDataSourceStateChange={handleResubmitDataSourceStateChange}
              onDownloadAttachment={(attachmentId): void => {
                void handleDownloadAttachment(attachmentId);
              }}
              onFileUploadStateChange={fileUploads.onFileUploadStateChange}
              onReloadAfterConflict={
                fillConflict
                  ? (): void => void handleReloadAfterConflict()
                  : null
              }
              onResubmitFormChange={(values): void => {
                setResubmitFormData(values);
                setResubmitFormErrors({});
              }}
              onResubmitCommentChange={setResubmitComment}
              onResubmitInstance={(): void => void handleResubmitInstance()}
              onUploadAttachment={handleUploadAttachment}
              resubmitComment={resubmitComment}
              resubmitFormData={resubmitFormData}
              resubmitFormErrors={resubmitFormErrors}
            />
          </Section>
        ) : null}

        {showAttachments ? (
          <Section>
            <InstanceAttachmentsSection
              attachments={attachments}
              canSupplement={Boolean(instance?.viewerCanSupplementAttachments)}
              {...(instance ? { instanceId: instance.id } : {})}
              loadState={attachmentsState}
              memberProfilesById={memberProfilesById}
              onDownload={(attachment): void => {
                void handleDownloadAttachment(attachment.id);
              }}
              onPreview={(attachment): void => {
                void handlePreviewAttachment(attachment);
              }}
              onSupplemented={(): void => {
                void refreshInstance();
              }}
            />
          </Section>
        ) : null}

        {showSignatures ? (
          <Section>
            <InstanceSignaturesSection
              loadState={signaturesState}
              memberProfilesById={memberProfilesById}
              signatureVerification={signatureVerification}
              signatures={signatures}
            />
          </Section>
        ) : null}

        {canViewWebhookDeliveries && webhookDeliveries.length > 0 ? (
          <Section>
            <InstanceWebhookDeliveriesSection
              deliveries={webhookDeliveries}
              onRetry={handleRetryWebhookDelivery}
              readNodeLabel={(nodeId): string =>
                readNodeDisplayLabel(nodeId, instance?.workflowSnapshot ?? null)
              }
            />
          </Section>
        ) : null}

        {showTasks || showHistory ? (
          <Section>
            {tasksHistoryCollapsible ? (
              // The accordion draws `div`s, which an `h2` may not hold.
              <div aria-level={2} role="heading">
                <Accordion
                  expanded={tasksHistoryExpanded}
                  onChange={setTasksHistoryExpanded}
                >
                  <AccordionTitle id={tasksHistoryId}>
                    任務與歷程
                  </AccordionTitle>
                </Accordion>
              </div>
            ) : null}
            {/* Folding only hides: the decision windows and the ref the
                header buttons use live in the tasks section. */}
            <div
              aria-labelledby={
                tasksHistoryCollapsible ? tasksHistoryId : undefined
              }
              hidden={tasksHistoryCollapsible && !tasksHistoryExpanded}
              id={`${tasksHistoryId}-content`}
              role={tasksHistoryCollapsible ? 'region' : undefined}
            >
              <div
                style={
                  tasksHistoryCollapsible
                    ? TASKS_HISTORY_FOLDABLE_STYLE
                    : TASKS_HISTORY_STYLE
                }
              >
                {showTasks ? (
                  // One grid item: the section is a fragment, and the grid
                  // gap must not come between its own parts.
                  <div>
                    <InstanceTasksSection
                      activityLogs={activityLogs}
                      adhocDirectives={adhocDirectives}
                      currentMemberId={currentMemberId}
                      fill={tasksSectionFill}
                      instance={instance}
                      memberProfilesById={memberProfilesById}
                      onChanged={refreshInstance}
                      onDecidingChange={setTaskSectionDeciding}
                      onError={expandTasksHistory}
                      onFillApproveError={handleFillApproveError}
                      ref={tasksSectionRef}
                      tasks={tasks}
                      titleComponent={tasksHistoryCollapsible ? 'h3' : 'h2'}
                    />
                  </div>
                ) : null}
                {showHistory ? (
                  <InstanceHistorySection
                    activityLogs={activityLogs}
                    formSchema={schemaSnapshot}
                    instanceState={instance?.state ?? 'RUNNING'}
                    memberProfilesById={memberProfilesById}
                    // A result from an earlier read does not vouch for now.
                    signatureVerification={
                      signaturesState === 'failed'
                        ? null
                        : signatureVerification
                    }
                    signaturesById={signaturesById}
                    taskDecisions={taskDecisions}
                    taskDecisionsByTaskId={taskDecisionsByTaskId}
                    tasks={tasks}
                    titleComponent={tasksHistoryCollapsible ? 'h3' : 'h2'}
                    workflowSnapshot={instance?.workflowSnapshot ?? null}
                    workflowTokens={workflowTokens}
                  />
                ) : null}
              </div>
            </div>
          </Section>
        ) : null}
      </SectionGroup>

      {actionsAtBottom ? <InstanceActionBar actions={barActions} /> : null}

      {/* Workflow flow modal */}
      {instance ? (
        <Modal
          modalType="standard"
          onClose={(): void => setWorkflowModalOpen(false)}
          open={workflowModalOpen}
          showModalHeader
          size="wide"
          supportingText={`${readInstanceStateLabel(
            instance.state,
          )} · ${formatDateTime(instance.startedAt)}`}
          title="流程圖"
        >
          <div style={FLOW_MODAL_BODY_STYLE}>
            <div style={FLOW_CANVAS_STYLE}>
              <ReactFlow
                edges={flowEdges}
                fitView
                fitViewOptions={{ padding: 0.18 }}
                maxZoom={1.2}
                minZoom={0.2}
                nodes={flowNodes}
                nodesDraggable={false}
                nodesFocusable={false}
                nodeTypes={READONLY_FLOW_NODE_TYPES}
                panOnDrag
                proOptions={{ hideAttribution: true }}
              >
                <Background />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
            {edgeSummaries.length > 0 ? (
              <div style={EDGE_SUMMARY_STYLE}>
                {edgeSummaries.map((summary) => (
                  <span key={summary} style={EDGE_SUMMARY_ITEM_STYLE}>
                    {summary}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {/* PDF preview modal */}
      <Modal
        modalType="standard"
        onClose={(): void => {
          setPreviewAttachment(null);
          setPreviewUrl(null);
        }}
        open={Boolean(previewAttachment && previewUrl)}
        showModalHeader
        size="wide"
        supportingText={previewAttachment?.filename ?? undefined}
        title="PDF 預覽"
      >
        {previewUrl ? (
          <PDFPreview
            filename={previewAttachment?.filename ?? 'PDF 預覽'}
            fileUrl={previewUrl}
            onDownload={
              previewAttachment
                ? (): void =>
                    void handleDownloadAttachment(previewAttachment.id)
                : undefined
            }
          />
        ) : null}
      </Modal>

      {/* Cancel instance modal */}
      <Modal
        cancelText="保留案件"
        confirmButtonProps={{ variant: 'destructive-primary' }}
        confirmText="確認取消"
        loading={deciding}
        modalStatusType="error"
        modalType="standard"
        onCancel={(): void => setCancelModalOpen(false)}
        onClose={(): void => setCancelModalOpen(false)}
        onConfirm={(): void => void handleCancelInstance()}
        open={cancelModalOpen}
        showModalFooter
        showModalHeader
        supportingText="取消後會關閉目前待簽任務與候選簽核人。"
        title="取消案件"
      >
        <div style={SECTION_BODY_STYLE}>
          <Typography variant="body">
            確定要取消「{instance?.title ?? ''}」嗎？
          </Typography>
          <BPMFormField label="取消原因" name="cancelComment">
            <Textarea
              onChange={(event): void => setCancelComment(event.target.value)}
              placeholder="可填寫取消原因"
              resize="vertical"
              rows={3}
              value={cancelComment}
            />
          </BPMFormField>
        </div>
      </Modal>
      <InitiatorRecallModal
        instanceId={initiatorRecallWindowInstanceId}
        onClose={handleInitiatorRecallWindowClosed}
        onRecalled={handleInitiatorRecalled}
      />
      <SignerRecallModal
        onClose={handleRecallWindowClosed}
        onRecalled={handleRecalled}
        taskId={recallWindowTaskId}
      />
    </BPMPageContainer>
  );
}

// ---------------------------------------------------------------------------
// Container-local helper functions (flow canvas, labels)
// ---------------------------------------------------------------------------

function readEdgeLabel(edge: WorkflowDefinition['edges'][number]): string {
  if (edge.data.label) {
    return edge.data.label;
  }

  if (edge.data.isDefault) {
    return '其他情況';
  }

  return edge.data.condition ?? '';
}

function readEdgeSummaries(workflow: WorkflowDefinition): readonly string[] {
  return workflow.edges
    .map(readEdgeLabel)
    .filter((label) => label.trim().length > 0);
}

function readNodeKindLabel(type: WorkflowNode['type']): string {
  if (type === 'startEvent') return '開始';
  if (type === 'endEvent') return '完成';
  if (type === 'userTask') return '簽核節點';
  if (type === 'serviceTask') return '知會節點';
  if (type === 'exclusiveGateway') return '條件分流';

  return '平行處理';
}

function readRuntimeFlowNodes(
  workflow: WorkflowDefinition,
  tasks: readonly TaskRecord[],
  tokens: readonly WorkflowTokenRecord[],
  instanceState: string,
  activityLogs: readonly ActivityLogRecord[],
): RuntimeFlowNode[] {
  const formMemberSkippedNodeIds = readFormMemberSkippedNodeIds(activityLogs);

  return workflow.nodes.map((node): RuntimeFlowNode => {
    const state = readNodeRuntimeState(
      node,
      tasks,
      tokens,
      instanceState,
      formMemberSkippedNodeIds,
    );

    return {
      data: {
        kindLabel: readNodeKindLabel(node.type),
        label: node.data.label,
        secondaryLabel: state.secondaryLabel,
        statusLabel: state.statusLabel,
        tone: state.tone,
      },
      id: node.id,
      position: node.position,
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      type: 'workflowRuntime',
    };
  });
}

function layoutRuntimeWorkflowDefinition(
  workflow: WorkflowDefinition,
): WorkflowDefinition {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    nodesep: 56,
    rankdir: 'TB',
    ranksep: 72,
  });
  workflow.nodes.forEach((node): void => {
    graph.setNode(node.id, {
      height: FLOW_NODE_LAYOUT_HEIGHT,
      width: FLOW_NODE_LAYOUT_WIDTH,
    });
  });
  workflow.edges.forEach((edge): void => {
    graph.setEdge(edge.source, edge.target);
  });
  dagre.layout(graph);

  return {
    ...workflow,
    nodes: workflow.nodes.map((node): WorkflowNode => {
      const positionedNode = graph.node(node.id) as
        { readonly x: number; readonly y: number } | undefined;

      return positionedNode
        ? {
            ...node,
            position: {
              x: positionedNode.x - FLOW_NODE_LAYOUT_WIDTH / 2,
              y: positionedNode.y - FLOW_NODE_LAYOUT_HEIGHT / 2,
            },
          }
        : node;
    }),
  };
}

function readRuntimeFlowEdges(
  workflow: WorkflowDefinition,
  formSchema: FormDefinitionSchema | null,
): RuntimeFlowEdge[] {
  return workflow.edges.map((edge): RuntimeFlowEdge => {
    // The whole label is in the list under the diagram.
    const label =
      readConditionLineLabel(edge.data, formSchema) || readEdgeLabel(edge);

    return {
      animated: false,
      id: edge.id,
      label,
      labelBgBorderRadius: 6,
      labelBgPadding: [8, 4],
      labelBgStyle: {
        fill: edge.data.isDefault ? '#f8fafc' : '#eff6ff',
        stroke: edge.data.isDefault ? '#64748b' : '#2563eb',
        strokeWidth: 1,
      },
      labelShowBg: Boolean(label),
      labelStyle: {
        fill: edge.data.isDefault ? '#475569' : '#2563eb',
        fontSize: 12,
        fontWeight: 600,
      },
      source: edge.source,
      style: {
        stroke: '#475569',
        strokeWidth: 1.5,
      },
      target: edge.target,
      type: edge.type ?? 'smoothstep',
    };
  });
}

function readNodeStyle(tone: RuntimeTone): CSSProperties {
  if (tone === 'current') {
    return {
      ...NODE_STYLE,
      border: '1px solid var(--mzn-color-border-brand)',
      boxShadow: '0 0 0 3px rgba(0, 87, 255, 0.14)',
    };
  }

  if (tone === 'completed') {
    return {
      ...NODE_STYLE,
      border: '1px solid #16a34a',
    };
  }

  if (tone === 'cancelled') {
    return {
      ...NODE_STYLE,
      border: '1px solid #dc2626',
      opacity: 0.72,
    };
  }

  if (tone === 'waiting') {
    return {
      ...NODE_STYLE,
      border: '1px dashed #64748b',
    };
  }

  return NODE_STYLE;
}

function readNodeStatusStyle(tone: RuntimeTone): CSSProperties {
  const baseStyle = NODE_STATUS_STYLE;

  if (tone === 'current') {
    return { ...baseStyle, background: '#eff6ff', color: '#2563eb' };
  }

  if (tone === 'completed') {
    return { ...baseStyle, background: '#f0fdf4', color: '#15803d' };
  }

  if (tone === 'cancelled') {
    return { ...baseStyle, background: '#fef2f2', color: '#dc2626' };
  }

  if (tone === 'waiting') {
    return { ...baseStyle, background: '#f8fafc', color: '#475569' };
  }

  return { ...baseStyle, background: '#f1f5f9', color: '#64748b' };
}

function WorkflowRuntimeNodeCard({
  data,
}: NodeProps<RuntimeFlowNode>): ReactElement {
  return (
    <div style={readNodeStyle(data.tone)}>
      <Handle
        isConnectable={false}
        position={Position.Top}
        style={NODE_HANDLE_STYLE}
        type="target"
      />
      <Typography
        component="span"
        ellipsis
        title={data.label}
        variant="label-primary"
      >
        {data.label}
      </Typography>
      <span style={readNodeStatusStyle(data.tone)}>{data.statusLabel}</span>
      <span title={data.secondaryLabel} style={NODE_SECONDARY_STYLE}>
        {data.secondaryLabel || data.kindLabel}
      </span>
      <Handle
        isConnectable={false}
        position={Position.Bottom}
        style={NODE_HANDLE_STYLE}
        type="source"
      />
    </div>
  );
}
