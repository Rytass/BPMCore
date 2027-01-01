'use client';

import {
  BPM_BREAKPOINTS,
  BPM_FIT_DRAWER_CLASS_NAME,
  useCoarsePointer,
  useCompactViewport,
  useContainerWidth,
} from '../../../lib/responsive';
import {
  ChangeEvent,
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  ReactElement,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { formatMemberLabel } from '../../../lib/format-member-label';
import {
  defaultBrowserSearchParams,
  useRouterAdapter,
} from '../../../lib/router-adapter';
import {
  readFieldAccessMatrix,
  type WorkflowDirectory,
} from '@rytass/bpm-core-shared';
import {
  readDecisionPolicyHint,
} from './decision-policy-options';
import {
  buildDraftLaunchModeInput,
  DEFAULT_LAUNCH_MODE,
  readLaunchMode,
  readLaunchModeOption,
} from './launch-mode';
import {
  readSupplementAttachmentsPolicy,
  withSupplementAttachmentsPolicy,
} from './supplement-attachments-policy';
import {
  readAllowInitiatorRecall,
  withAllowInitiatorRecall,
} from './initiator-recall-setting';
import {
  readScopeManagersToInitiatorPolicyOrgUnits,
  withScopeManagersToInitiatorPolicyOrgUnits,
} from './initiator-scope-setting';
import { useWorkflowDesignerController } from './use-workflow-designer-controller';
import { WorkflowChatDrawer } from './workflow-chat-drawer';
import { FieldAccessMatrixDrawer } from './field-access-matrix/FieldAccessMatrixDrawer';
import { FieldAccessNodeSection } from './field-access-matrix/FieldAccessNodeSection';
import {
  WORKFLOW_INPUT_HANDLE_ID,
  WORKFLOW_OUTPUT_HANDLE_ID,
  WorkflowNodeCard,
  readFlowNodeDimensions,
  type FlowNode,
} from './flow/FlowNodeCard';
import {
  FlowEdgeInsertProvider,
  WorkflowEdgeLine,
  FLOW_INSERT_OPTIONS,
  type FlowInsertNodeType,
} from './flow/InsertOnEdge';
import {
  readFlowNodeKindLabel,
  readFlowNodeSentence,
  readSlaChipLabel,
} from './flow/flow-node-model';
import {
  ApproverSourcePicker,
  CapabilityCheckbox,
  DecisionPolicyRadios,
  ConditionAnyValuePicker,
  ConditionOrgUnitPicker,
  EntryConditionEditor,
  ExceptionSummaryList,
  GatewayRouteList,
  InspectorDetailCard,
  InspectorSectionTitle,
  NodeInspectorHeader,
  type ExceptionRow,
  type GatewayRoute,
} from './flow/NodeInspectorParts';
import { PositionScopeLimitField } from './flow/PositionScopeLimitField';
import {
  readFieldAccessNodeCounts,
  readFieldAccessNodeTag,
} from './field-access-matrix/field-access-copy';
import { FormBuilderView } from '../../forms/builder/FormBuilderView';
import {
  DEFAULT_WORKSPACE_TAB,
  WORKSPACE_TAB_QUERY_PARAM,
  WORKSPACE_TABS,
  countWorkspaceErrorsByTab,
  countWorkspaceIssuesByNode,
  countWorkspaceIssuesByTab,
  isWorkspaceTabKey,
  readWorkspaceTabLabel,
  readWorkspaceIssues,
  type WorkspaceIssue,
  type WorkspaceTabKey,
} from './workspace/workspace-issues';
import {
  readDraftLossSummary,
  readTemplateChangeSummary,
  type TemplateChangeItem,
  type TemplateContentSnapshot,
} from './workspace/template-change-summary';
import { BasicsTab, type InitiatorChoice } from './workspace/BasicsTab';
import { useTemplateInfoDraft } from './workspace/use-template-info-draft';
import {
  type InitiatorPolicyDraft,
  type InitiatorPolicyMode,
  readDefaultInitiatorPolicyDraft,
  readInitiatorPolicyCel,
  readInitiatorPolicyIssue,
  readInitiatorPolicySummary,
  readInitiatorPolicyUiDraft,
} from './initiator-policy';
import { type DraftSaveNowResult, useDraftAutosave } from './use-draft-autosave';
import { PublishTab } from './workspace/PublishTab';
import type { DryRunStepView } from './workspace/InlineDryRun';
import {
  TemplateVersionsDrawer,
  readVersionContent,
} from './workspace/TemplateVersionsDrawer';
import { readWorkspaceToolLabel } from './workspace/workspace-ai-toolset';
import {
  applyAttributionPatch,
  CASE_TITLE_KEY,
  describeAttributionKeys,
  diffAttributionSnapshots,
  FORM_ORDER_KEY,
  INITIATOR_POLICY_KEY,
  LAUNCH_MODE_KEY,
  mergeAttributedChanges,
  overlayAttributionKeys,
  readAttributionSnapshot,
  type AttributionParts,
  type AttributionSnapshot,
} from './workspace/assistant-attribution';
import {
  WorkspaceAssistantPanel,
  type AssistantQuickOption,
  type AssistantUndoReport,
} from './workspace/WorkspaceAssistantPanel';
import type {
  AssistantConfirmation,
  WorkspaceToolOutcome,
} from './workspace/use-workspace-chat';
import {
  executeFormTool,
  executeWorkflowTool,
  FORM_TOOL_BY_NAME,
  syncCaseTitleFieldKeys,
  WORKFLOW_TOOL_BY_NAME,
} from '@rytass/bpm-core-shared';
import type { FieldAccessPreviewCell } from './field-access-matrix/FieldAccessMatrixDrawer';
import {
  buildWorkspaceScreenContext,
  parseFormViewInput,
  parseInspectorTabInput,
  parseLaunchModeInput,
  parseInitiatorRecallInput,
  parseLaunchPolicyInput,
  parseManagerOrgScopeInput,
  parseOpenPanelInput,
  parseSupplementAttachmentsInput,
  readAssistantContextChip,
  readAssistantContextLine,
  readAssistantPlaceholder,
  readPublishedTemplateList,
  readPublishedTemplateReference,
  readFieldAccessOverview,
  readFieldAccessPreview,
  readRequiredStringArg,
  readSupplementAttachmentsSummary,
  readVersionComparison,
  readVersionList,
  readWorkspaceLinks,
  readWorkspaceStartOptions,
  type FormViewName,
  type WorkspacePanelName,
} from './workspace/workspace-ai-tools';
import { useBPMRoutes } from '../../../lib/routes-config';
import { useBPMLanguage } from '../../../lib/language-provider';
import {
  Background,
  ControlButton,
  Controls,
  Edge,
  EdgeTypes,
  MiniMap,
  NodeTypes,
  Panel,
  Position,
  ReactFlow,
  applyNodeChanges,
  Connection,
  ConnectionMode,
  getViewportForBounds,
  type Handle as FlowHandle,
  type Viewport,
} from '@xyflow/react';
// xyflow v12 ships no runtime style injection — the stylesheet must be bundled
// or every ReactFlow surface renders unpositioned. See org-unit-tree-draft-editor.
import '@xyflow/react/dist/style.css';
import * as dagre from 'dagre';
import { readDryRunSampleFormData } from './dry-run-sample-data';
import {
  applyWorkflowNodeTriggerMode,
  isAsyncNotifyServiceTask,
  normalizeDesignerWorkflowDefinition,
} from './flow/workflow-normalize';
import { hasOverlappingFlowNodes } from './flow/flow-node-overlap';
import { isHorizontalFlowLayout } from './flow/flow-orientation';
import {
  Accordion,
  AutoComplete,
  Badge,
  Breadcrumb,
  Button,
  Dropdown,
  FloatingButton,
  Icon,
  Message,
  Input,
  Modal,
  PageHeader,
  Section,
  SectionGroup,
  Select,
  Tab,
  TabItem,
  Textarea,
  Toggle,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import Drawer from '@mezzanine-ui/react/Drawer';
import {
  ClockIcon,
  DotGridIcon,
  InfoFilledIcon,
  PlusIcon,
  StarFilledIcon,
  StarOutlineIcon,
  TrashIcon,
} from '@mezzanine-ui/icons';
import {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormLayoutItem,
  FormUiSchema,
  isFormStaticOptionFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import {
  ApproverResolver,
  ApproverResolverFallback,
  DecisionPolicy,
  ExcludeInitiatorConfig,
  ExcludeInitiatorWhenEmpty,
  ExcludeFormMembersConfig,
  ExcludeNodeActorsConfig,
  NotifyWebhookTarget,
  readUnsupportedApproverFallbackType,
  ServiceAction,
  SlaCalendarMode,
  SlaConfig,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowEdgeConditionOperator,
  WorkflowEdgeData,
  WorkflowExpressionDialect,
  WorkflowNode,
  WorkflowNodeTriggerMode,
  ReturnBehavior,
  ReturnResubmitStrategy,
} from '@rytass/bpm-core-shared/workflow';
import {
  DEFAULT_QUORUM_THRESHOLD,
  DEFAULT_SLA_CONFIG,
  SLA_CALENDAR_MODE_OPTIONS,
  SLA_DURATION_UNIT_OPTIONS,
  SLA_TIMEOUT_ACTION_OPTIONS,
  SlaDurationParts,
  SlaDurationUnit,
  composeQuorumThreshold,
  composeSlaDuration,
  hasConfiguredConditionEdges,
  isDecisionPolicyUnsatisfiable,
  isExclusiveGatewaySourceEdge,
  isOrgManagerChainDecisionPolicyInvalid,
  readConditionOperator,
  readConditionOperatorOptionsForField,
  shouldConditionOperatorUseValue,
  readDesignTimeApproverCount,
  readNotifyWebhookTargets,
  readSlaDurationParts,
  readApproverResolverIssue,
  isWorkflowNodeRemovable,
  readInitiatorApproverExcludedIssue,
} from '@rytass/bpm-core-shared/workflow-graph';
import {
  previewResolveFormFieldOptions,
  readFormBuilder,
} from '@rytass/bpm-core-client/form';
import { readTemplateErrorMessage } from '../template-error-message';
import {
  OrgUnitPicker,
  PositionPicker,
} from '../../../components/admin-pickers';
import { BPMFormField } from '../../../components/bpm-form-field';
import { BPMInlineMessage } from '../../../components/bpm-inline-message';
import { ExcludeFormMembersPanel } from './ExcludeFormMembersPanel';
import {
  readExcludeFormMembersPublishIssues,
  readExcludeFormMembersState,
} from './exclude-form-members-options';
import {
  EXCLUDE_NODE_ACTORS_SKIPPABLE_STAGE_HINT,
  EXCLUDE_NODE_ACTORS_STAGE_HINT,
  NODE_ACTOR_STAGE_HINT,
  ORG_MANAGER_CHAIN_STAGE_HINT,
  readChainContinuationGraphIssues,
  readChainContinuationSourceChoice,
  readExcludeNodeActorsGraphIssues,
  readExcludeNodeActorStageChoice,
  readNodeActorGraphIssues,
  readNodeActorStageChoice,
  readOrgManagerChainStageChoice,
} from './node-actor-resolver-options';
import {
  isIncompleteConditionEdge,
  readDesignerWorkflowIssue,
  readEdgeCanvasLabel,
  readEdgeLabel,
  readEdgeEndpointsLabel,
} from './designer-workflow-issue';
import { readMinPositionLevelOptions } from './position-level-options';
import {
  isMembershipActiveOn,
  readActivePositionIds,
  readOrgPositionPickerState,
  readOrgScopedPositions,
  useOrganizationTodayDateOnlyString,
} from './position-scope';

const ORG_POSITION_INACTIVE_HINT =
  '這個組織範圍內目前沒有擁有此職位的有效會員，請改選其他職位。';
import {
  OrgUnitRecord,
  MembershipRecord,
  PositionRecord,
  readOrganizationDirectory,
} from '@rytass/bpm-core-client/organization';
import {
  ApprovalTemplateLaunchMode,
  ApprovalTemplateVersionRecord,
  WorkflowDryRunResultRecord,
  composeApprovalTemplateWithForm,
  dryRunApprovalWorkflow,
  forkApprovalTemplate,
  MemberProfileRecord,
  listApprovalTemplates,
  publishApprovalTemplateVersion,
  PublishedFormVersionOption,
  readTemplateDesigner,
  updateApprovalTemplate,
  readWorkflowLintMessage,
  resolveMemberOptions,
  listEnabledSlaTimeoutActions,
  listWorkflowWebhookEndpoints,
  searchMemberOptions,
  searchPublishedFormVersionOptions,
  TemplateDesignerRecord,
  updateApprovalTemplateDraft,
  WorkflowWebhookEndpointRecord,
} from '@rytass/bpm-core-client/template';
import {
  NotifyWebhookCatalogState,
  NotifyWebhookTargetsEditor,
} from './NotifyWebhookTargetsEditor';
import {
  MANAGER_LEVEL_OPTIONS,
  MemberSelectOption,
  NodeNameRecord,
  ORG_UNIT_SOURCE_OPTIONS,
  START_POSITION_LEVEL_HINT,
  buildApproverResolver,
  readApproverManagerRule,
  readApproverResolverEditorState,
  readApproverResolverMemberIds,
  readApproverResolverSummary,
  readApproverSourceChoice,
  readApproverSourcePick,
  readApproverSubjectChoice,
  readApproverSubjectPick,
  isOrgManagerChainSkipToggleDisabled,
  readFallbackMemberSelectOption,
  readManagerLevelOption,
  readManagerLevelOptionById,
  readMemberSelectOption,
  readOrgManagerChainContinuationNodeId,
  readOrgManagerChainFallbackHint,
  readOrgManagerChainSkipWhenStartReached,
  readOrgManagerChainStartChoice,
  readOrgManagerChainStartFormPath,
  readOrgManagerChainStartLevelChoice,
  readOrgManagerChainStartLevelPick,
  readOrgManagerChainStartLevelProblem,
  readOrgManagerChainStartMode,
  readOrgManagerChainStartNodeIds,
  readOrgManagerChainStartPick,
  readSelectedOrgUnitOption,
  readSelectedPositionOption,
  updateApproverResolverFallback,
  withPositionScopeLimit,
  withOrgManagerChainContinuationNodeId,
  withOrgManagerChainMinPositionLevel,
  withOrgManagerChainSkipWhenStartReached,
  withOrgManagerChainStartFormPath,
  withOrgManagerChainStartNodeIds,
  withOrgUnitSource,
  withPreferClosestOrgUnit,
} from './approver-resolver-model';
import messageStyles from './designer-messages.module.scss';
import {
  readNotifyRecipients,
  NOTIFY_NODE_ACTOR_STAGE_HINT,
  readNotifyRecipientSourceChoice,
  readNotifyRecipientSourcePick,
  readNotifySubjectChoice,
  readNotifySubjectPick,
  withNotifyFormPath,
  withNotifyIncludeDescendants,
  withNotifyNodeIds,
  isNotifyEmailOn,
  readNotifySubstituteMemberId,
  withNotifyEmail,
  withNotifyManagerLevel,
  withNotifyOrgSource,
  withNotifySubstitute,
  withNotifyTemplate,
  withNotifyOrgUnit,
  withNotifyPosition,
  withNotifyRecipients,
} from './notify-recipient-options';
import {
  type EnabledSlaTimeoutActions,
  readEnabledSlaTimeoutActions,
  readReportedOffSlaTimeoutActionNames,
  readSlaTimeoutChoice,
} from './sla-timeout-options';
import {
  readStageNotificationChannels,
  readStageNotificationChoice,
} from './stage-notification-options';
import { DialectUpgradeModal } from './expression/DialectUpgradeModal';
import { ExpressionField } from './expression/ExpressionField';
import { useWorkflowExpressionReferences } from './expression/use-workflow-expression-references';
import { createWorkflowExpressionTools } from './expression/workflow-expression-tools';
import {
  checkFormEditExpressionFields,
  hasWorkflowEntryCondition,
  isWorkflowEdgeExpressionCondition,
  readWorkflowEdgeSourceNodeType,
  setWorkflowEdgeExpressionCondition,
  setWorkflowNodeEntryCondition,
} from './expression/workflow-expression-edits';
import {
  DryRunAssigneeDirectory,
  readDryRunAssigneeLabel,
} from './dry-run-assignee-label';
import {
  readDynamicFormFieldChoice,
  readFormMemberManagerFieldChoice,
  readNotifyFormFieldChoice,
  readFormOrgUnitFieldChoice,
} from './dynamic-form-resolver-options';
import {
  mergeWorkspaceSaveStates,
  readFormVersionLabel,
  readWorkspaceStatusLine,
} from './designer-version-labels';
import {
  excludeFailedMemberIds,
  resolveMemberProfilesPerIdOnFailure,
} from '../../../lib/member-profile-resolution';
import {
  findNotifyWebhookEndpoint,
  isNotifyWebhookListEditable,
  readNotifyWebhookDesignerIssues,
  readNotifyWebhookEndpointOptionId,
} from './notify-webhook-designer';
import {
  readPublishDefaultValueNoticeMessage,
  readPublishDefaultValueNotices,
  type PublishDefaultValueNotice,
} from './publish-default-value-check';
import { useStableCallback } from '../../../lib/use-stable-callback';

type FlowNodeHandle = Omit<FlowHandle, 'nodeId'>;
type FlowEdgeData = Readonly<WorkflowEdgeData>;
type FlowEdge = Edge<FlowEdgeData>;
type FormVersionSelectOption = Readonly<{
  formDefinitionId: string;
  formName: string;
  id: string;
  name: string;
  schema: FormDefinitionSchema;
}>;
type ConditionFieldOption = Readonly<{
  fieldType: FormFieldDefinition['type'];
  id: string;
  name: string;
}>;
type ConditionValueOption = Readonly<{
  id: string;
  name: string;
}>;
type ReturnResubmitStrategyOption = Readonly<{
  id: ReturnResubmitStrategy;
  name: string;
}>;
/** A 可退回到 choice; `LAST_APPROVED` is `PREVIOUS` with its flag on. */
type ReturnTargetChoice = ReturnBehavior['allowedTargets'] | 'LAST_APPROVED';
type ReturnAllowedTargetsOption = Readonly<{
  id: ReturnTargetChoice;
  name: string;
}>;
type QuorumThresholdTypeOption = Readonly<{
  id: 'COUNT' | 'PERCENTAGE';
  name: string;
}>;
type ApproverFallbackMode = 'DIRECT' | 'NONE' | 'POSITION';
type ApproverFallbackModeOption = Readonly<{
  id: ApproverFallbackMode | 'UNSUPPORTED';
  name: string;
}>;
type ExcludeInitiatorWhenEmptyOption = Readonly<{
  id: ExcludeInitiatorWhenEmpty;
  name: string;
}>;
type WorkflowConnectionCandidate = Readonly<{
  source?: string | null;
  sourceHandle?: string | null;
  target?: string | null;
  targetHandle?: string | null;
}>;

const WORKSPACE_PAGE_STYLE: CSSProperties = {
  // The pinned assistant's width is added as padding; it must not widen the page.
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  rowGap: 'var(--mzn-spacing-gap-calm)',
  width: '100%',
};

// No inline padding here: a Section brings its own, the same as the page
// header's and the tab bar's, so a second one would indent every tab's text
// past them. Content that is not a Section takes `WORKSPACE_GUTTER_STYLE`.
const WORKSPACE_BODY_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  paddingBlockEnd: 'var(--mzn-spacing-padding-vertical-spacious)',
  rowGap: 'var(--mzn-spacing-gap-calm)',
};

const WORKSPACE_GUTTER_STYLE: CSSProperties = {
  paddingInline: 'var(--mzn-spacing-padding-horizontal-spacious)',
};

// The floating 助理 button is fixed bottom-right; the extra room lets the end
// of every tab scroll clear of it instead of sitting under it.
const WORKSPACE_BODY_WITH_FAB_STYLE: CSSProperties = {
  ...WORKSPACE_BODY_STYLE,
  paddingBlockEnd: 'calc(var(--mzn-spacing-padding-vertical-spacious) + 64px)',
};

const ASSISTANT_BANNER_STYLE: CSSProperties = {
  ...WORKSPACE_GUTTER_STYLE,
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-base)',
};

const WORKSPACE_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const TWO_COLUMN_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 16,
  gridTemplateColumns: 'minmax(0, 1fr) 400px',
};

const ONE_COLUMN_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 16,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

// The bottom is padded by the minimap's height so a fitted flow never ends up
// underneath it.
const FLOW_FIT_VIEW_OPTIONS = {
  maxZoom: 1,
  padding: { bottom: '140px', left: 0.2, right: 0.2, top: 0.2 },
} as const;
/**
 * Width of the flow tab under which the 400px properties panel leaves the page
 * for a drawer. A 1280px laptop with the open rail has about 1000px here and
 * keeps the panel.
 */
const FLOW_INSPECTOR_DRAWER_BELOW = 900;
// A phone canvas carries one button row above the flow and one below it.
const FLOW_COMPACT_FIT_PADDING = {
  bottom: '64px',
  left: '16px',
  right: '16px',
  top: '64px',
} as const;
const FLOW_MINIMAP_STYLE: CSSProperties = { height: 96, width: 144 };

const FLOW_CANVAS_STYLE: CSSProperties = {
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 6,
  height: 620,
  minWidth: 0,
  overflow: 'hidden',
};

// Phone widths: the canvas follows the viewport height instead of a fixed
// 620px, and leaves the page scrollable around it.
const FLOW_CANVAS_COMPACT_STYLE: CSSProperties = {
  ...FLOW_CANVAS_STYLE,
  height: 'min(70dvh, 620px)',
};

const SELECTION_DELETE_CONTROL_BUTTON_STYLE: CSSProperties = {
  alignItems: 'center',
  boxSizing: 'border-box',
  color: 'var(--mzn-color-text-error)',
  display: 'flex',
  height: 26,
  justifyContent: 'center',
  lineHeight: 0,
  padding: 0,
  width: 26,
};

const SELECTION_DELETE_CONTROL_ICON_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  height: '100%',
  justifyContent: 'center',
  width: '100%',
};

const SIDE_PANEL_CLASS_NAME = 'workflow-designer-side-panel';
const SIDE_PANEL_FORM_LABEL_WIDTH = 160;
const SIDE_PANEL_GLOBAL_STYLE = `
.${SIDE_PANEL_CLASS_NAME} .mzn-form-field--stretch .mzn-form-field__label-area,
.${SIDE_PANEL_CLASS_NAME} .mzn-form-field--horizontal .mzn-form-field__label-area {
  flex: 0 0 ${SIDE_PANEL_FORM_LABEL_WIDTH}px;
  white-space: nowrap;
  width: ${SIDE_PANEL_FORM_LABEL_WIDTH}px;
}

.${SIDE_PANEL_CLASS_NAME} .mzn-form-field--stretch .mzn-form-field__data-entry,
.${SIDE_PANEL_CLASS_NAME} .mzn-form-field--horizontal .mzn-form-field__data-entry {
  min-width: 0;
}
`;

const CONDITION_EDGE_COLOR = '#2563eb';
const DEFAULT_EDGE_COLOR = '#64748b';
const INCOMPLETE_CONDITION_EDGE_COLOR = 'var(--mzn-color-text-error, #dc2626)';
const SELECTED_EDGE_GLOW_FILTER =
  'drop-shadow(0 0 3px rgba(0, 87, 255, 0.85)) drop-shadow(0 0 9px rgba(0, 87, 255, 0.36))';
const FLOW_CANVAS_GLOBAL_STYLE = `
.workflow-selection-delete-control.react-flow__controls-button {
  align-items: center !important;
  display: flex !important;
  height: 26px !important;
  justify-content: center !important;
  padding: 0 !important;
  width: 26px !important;
}

.workflow-selection-delete-control .mzn-icon {
  align-items: center;
  display: flex;
  justify-content: center;
}

.workflow-selection-delete-control .mzn-icon svg {
  height: 16px !important;
  max-height: none !important;
  max-width: none !important;
  width: 16px !important;
}

.workflow-edge--selected .react-flow__edge-path,
.react-flow__edge-path.workflow-edge--selected {
  filter: ${SELECTED_EDGE_GLOW_FILTER};
  opacity: 1 !important;
  stroke: ${DEFAULT_EDGE_COLOR} !important;
  stroke-opacity: 1 !important;
  stroke-width: 1.5px !important;
}

.workflow-edge--selected {
  --xy-edge-stroke: ${DEFAULT_EDGE_COLOR};
  --xy-edge-stroke-selected: ${DEFAULT_EDGE_COLOR};
  --xy-edge-stroke-width: 1.5px;
}

`;

// The side panel sits in a fixed 420px grid column. A grid item's automatic
// minimum width is its widest content, so without `minWidth: 0` and a
// shrinkable track a long line in the edge condition form (the expression
// field and its catalog) widened the panel past the viewport's right edge.
const PANEL_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'minmax(0, 1fr)',
  minWidth: 0,
};

const INSPECTOR_PANEL_STYLE: CSSProperties = {
  ...PANEL_STYLE,
  alignContent: 'start',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 6,
  boxSizing: 'border-box',
  height: 620,
  overflowY: 'auto',
  padding: 'var(--mzn-spacing-padding-vertical-comfort) var(--mzn-spacing-padding-horizontal-comfort)',
};

const INSPECTOR_DRAWER_STYLE: CSSProperties = {
  ...PANEL_STYLE,
  alignContent: 'start',
  boxSizing: 'border-box',
  padding: 'var(--mzn-spacing-padding-vertical-comfort) var(--mzn-spacing-padding-horizontal-comfort)',
};

const FORM_STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'minmax(0, 1fr)',
  minWidth: 0,
};

// A tab strip wider than a phone scrolls sideways instead of widening the page.
const TAB_SCROLL_STYLE: CSSProperties = {
  maxWidth: '100%',
  overflowX: 'auto',
};

const BUTTON_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
};

const BUTTON_ROW_NOWRAP_STYLE: CSSProperties = {
  ...BUTTON_ROW_STYLE,
  alignItems: 'center',
  flexWrap: 'nowrap',
};

// Keep the form-version dropdown and the "編輯表單" button on a single line
// (dropdown grows, button hugs the right) to save vertical space.
const FORM_BIND_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 8,
};

const FORM_BIND_FIELD_STYLE: CSSProperties = {
  flex: '1 1 auto',
  minWidth: 0,
};

const FORM_BIND_BUTTON_STYLE: CSSProperties = {
  flex: '0 0 auto',
};

const FIELD_ACCESS_NO_FORM_REASON =
  '先綁定表單版本，才能設定欄位在各關的顯示與補填。';
const NODE_TYPE_LABELS: Readonly<Record<WorkflowNode['type'], string>> = {
  endEvent: '結束',
  exclusiveGateway: '條件分流',
  parallelGateway: '並行處理',
  serviceTask: '系統',
  startEvent: '開始',
  userTask: '簽核',
};

const NODE_TRIGGER_MODE_OPTIONS: readonly {
  readonly id: WorkflowNodeTriggerMode;
  readonly name: string;
}[] = [
  { id: 'AND', name: '全部前面關卡完成才進入' },
  { id: 'OR', name: '任一前面關卡完成就進入' },
];
const RETURN_ALLOWED_TARGETS_OPTIONS: readonly ReturnAllowedTargetsOption[] = [
  { id: 'INITIATOR', name: '退回申請人' },
  { id: 'PREVIOUS', name: '退回上一個節點' },
  { id: 'LAST_APPROVED', name: '退回最近一位同意的關卡' },
  { id: 'ANY', name: '由簽核者選擇（申請人或之前的簽核節點）' },
];
const END_STATE_OPTIONS: readonly {
  readonly id: 'APPROVED' | 'REJECTED';
  readonly name: string;
}[] = [
  { id: 'APPROVED', name: '核准' },
  { id: 'REJECTED', name: '拒絕' },
];
const RETURN_RESUBMIT_STRATEGY_OPTIONS: readonly ReturnResubmitStrategyOption[] =
  [
    { id: 'RESTART', name: '重新送出後從開始重跑' },
    { id: 'FROM_RETURN_POINT', name: '重新送出後回到退回節點' },
  ];
const SLA_WARNING_AT_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
  readonly value: number | null;
}[] = [
  { id: 'NONE', name: '不提醒', value: null },
  { id: '0.5', name: '過半時提醒', value: 0.5 },
  { id: '0.75', name: '剩四分之一時提醒', value: 0.75 },
  { id: '0.9', name: '剩十分之一時提醒', value: 0.9 },
];
const QUORUM_THRESHOLD_TYPE_OPTIONS: readonly QuorumThresholdTypeOption[] = [
  { id: 'COUNT', name: '人數' },
  { id: 'PERCENTAGE', name: '百分比' },
];
const APPROVER_FALLBACK_MODE_OPTIONS: readonly ApproverFallbackModeOption[] = [
  { id: 'NONE', name: '停止流程並提示' },
  { id: 'DIRECT', name: '固定改派' },
  { id: 'POSITION', name: '指定職位' },
];
// Shown only for a fallback type this build does not know (saved by a newer
// engine). It is a label, not a choice: picking it changes nothing.
const APPROVER_FALLBACK_UNSUPPORTED_OPTION: ApproverFallbackModeOption = {
  id: 'UNSUPPORTED',
  name: '不支援的備援設定',
};
const EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS: readonly ExcludeInitiatorWhenEmptyOption[] =
  [
    { id: 'INITIATOR_MANAGER', name: '改由申請人的直屬主管簽核' },
    { id: 'SKIP_NODE', name: '跳過此關' },
    { id: 'FAIL', name: '停止流程並提示' },
  ];
// Hints for a manager chain that does not start at the initiator.
const CHAIN_MAY_REACH_INITIATOR_HINT =
  '往上可能簽到申請人本人；若不允許，請開啟「申請人不可自簽」。';
const INITIATOR_MANAGER_IS_NOT_START_MANAGER_HINT =
  '「改由申請人的直屬主管簽核」是申請人的主管，不是主管鏈起點那一位的主管。';
const DEFAULT_EXCLUDE_INITIATOR_CONFIG: ExcludeInitiatorConfig = {
  whenEmpty: 'INITIATOR_MANAGER',
};
// Stopping loudly is the safe default for a stage-to-stage exclusion: handing
// the seat to the initiator's manager is a choice the author makes on purpose.
const DEFAULT_EXCLUDE_NODE_ACTORS_CONFIG: ExcludeNodeActorsConfig = {
  nodeIds: [],
  whenEmpty: 'FAIL',
};
const SERVICE_ACTION_TYPE_OPTIONS: readonly {
  readonly id: 'NOTIFY' | 'SET_FORM_FIELD';
  readonly name: string;
}[] = [
  { id: 'NOTIFY', name: '知會' },
  { id: 'SET_FORM_FIELD', name: '寫入表單欄位' },
];
const EMAIL_HOST_OFF_HINT = '系統端目前沒有開啟 Email 通知，不會寄出。';
const DRY_RUN_MEMBER_ID = 'member-001';

// Publish conflicts are multi-line (one line per conflicting version or
// instance); keep the line breaks instead of collapsing them into one line.
const PUBLISH_ERROR_STYLE: CSSProperties = {
  whiteSpace: 'pre-line',
};

const FORM_EDIT_DRAWER_BODY_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
};

const FORM_EDIT_DRAWER_CONTENT_STYLE: CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
};

const FORM_EDIT_DRAWER_FOOTER_STYLE: CSSProperties = {
  borderTop: '1px solid var(--mzn-color-border-neutral)',
  display: 'flex',
  gap: 8,
  paddingTop: 12,
};

const FORM_EDIT_EMPTY_SCHEMA: FormDefinitionSchema = {
  fields: [],
  schemaVersion: 1,
};

const FORM_EDIT_EMPTY_UI_SCHEMA: FormUiSchema = {
  layout: [],
  schemaVersion: 1,
};

type FormDraft = Readonly<{
  schema: FormDefinitionSchema;
  uiSchema: FormUiSchema;
}>;

type InspectorTabKey = 'adv' | 'pass' | 'ret' | 'sla' | 'who';

const INSPECTOR_TABS: readonly { readonly key: InspectorTabKey; readonly label: string }[] = [
  { key: 'who', label: '簽核人' },
  { key: 'pass', label: '通過方式' },
  { key: 'ret', label: '退回與權限' },
  { key: 'sla', label: '時效' },
  { key: 'adv', label: '進階' },
];

function readInspectorTab(key: unknown): InspectorTabKey {
  return INSPECTOR_TABS.find((tab) => tab.key === key)?.key ?? 'who';
}

const edgeTypes: EdgeTypes = { workflow: WorkflowEdgeLine };

const nodeTypes: NodeTypes = {
  endEvent: WorkflowNodeCard,
  exclusiveGateway: WorkflowNodeCard,
  parallelGateway: WorkflowNodeCard,
  serviceTask: WorkflowNodeCard,
  startEvent: WorkflowNodeCard,
  userTask: WorkflowNodeCard,
};

export interface TemplateDesignerViewProps {
  /**
   * Template id to load. Required in non-embedded mode; unused in embedded mode.
   */
  readonly templateId?: string;
  /**
   * When `true`, the component operates in embedded / wizard mode:
   * - No `readTemplateDesigner` call (no templateId needed).
   * - Only org data is loaded for approver pickers.
   * - PageHeader / ContentHeader, form-version binding, and dry-run are hidden.
   * - The AI assistant, when `showAiAssistant` is set, is offered through a
   *   button in the side "流程工具" panel (the PageHeader button it normally
   *   lives in is hidden here), and drives the same embedded canvas.
   * - Mutations flow out via `onWorkflowChange` / `onInitiatorPolicyChange`
   *   rather than save-draft / publish actions.
   * Default `false`.
   */
  readonly embedded?: boolean;
  /**
   * In embedded mode: the formSchema used for condition-edge compilation,
   * injected from outside (e.g. the wizard already knows the form). Replaces
   * the "bind form version" picker. Pass `null` to clear.
   */
  readonly formSchemaOverride?: FormDefinitionSchema | null;
  /**
   * In embedded mode: the initial workflow definition to seed the canvas.
   * Falls back to an empty start→end workflow when omitted.
   */
  readonly initialWorkflowDefinition?: WorkflowDefinition;
  /**
   * In embedded mode: the initial initiator-policy CEL expression.
   * Falls back to `null` (no policy) when omitted.
   */
  readonly initialInitiatorPolicyCel?: string | null;
  /**
   * In embedded mode: the initial 發起方式. Falls back to `OPEN` when omitted.
   */
  readonly initialLaunchMode?: ApprovalTemplateLaunchMode;
  /**
   * In embedded mode: called whenever the 發起方式 changes.
   */
  readonly onLaunchModeChange?: (
    launchMode: ApprovalTemplateLaunchMode,
  ) => void;
  /**
   * In embedded mode: called whenever the workflow definition changes so the
   * host can persist the current canvas state.
   */
  readonly onWorkflowChange?: (definition: WorkflowDefinition) => void;
  /**
   * In embedded mode: called whenever the initiator-policy CEL changes.
   */
  readonly onInitiatorPolicyChange?: (cel: string | null) => void;
  /**
   * Render the "試跑流程" (dry-run) button at all. Default `true`. Hosts can
   * pass `false` to hide it (e.g. deployments that don't expose dry-run).
   * Has no effect in embedded mode, where the PageHeader is hidden entirely.
   */
  readonly showDryRun?: boolean;
  /**
   * Render the AI assistant toggle at all. Default `false` — the feature is
   * hidden unless the host opts in (e.g. a deployment that has it configured).
   */
  readonly showAiAssistant?: boolean;
  /**
   * Whether the LLM backend is configured (e.g. the host has an API key set).
   * Default `true`. When `false`, the toggle is shown but disabled and labelled
   * as not configured — a placeholder rather than a broken feature.
   */
  readonly aiAssistantAvailable?: boolean;
  /**
   * Pass the API host's `BPMRootModule` `excludeNodeActorsAllowSkippableStages`
   * value. Default `false`: the 不可與前關同一人 picker offers only stages
   * that always have a signer. `true` offers stages that can be skipped too,
   * matching the publish check of a host that accepts them.
   */
  readonly excludeNodeActorsAllowSkippableStages?: boolean;
  /**
   * Pass the API host's `BPMRootModule` `initiatorOrgUnitScopeEnabled` value.
   * Default `false`: the 主管只從這些組織找 checkbox under 誰可以發起 is
   * shown disabled, with a tooltip saying the host has to turn it on. The
   * setting only takes effect on a host that has.
   */
  readonly initiatorOrgUnitScopeEnabled?: boolean;
  /**
   * Whether the API host sends notification emails (`BPMRootModule`
   * `notificationEmailEnabled`). Default `false`: the Email choices (同時寄
   * Email on 知會, 通知方式 on 簽核關卡) are left out, unless the definition
   * already uses them.
   */
  readonly emailNotificationsEnabled?: boolean;
  /**
   * Host pages the AI assistant may send the user to when it declines a
   * request that belongs elsewhere (e.g. 簽核中心 for approving an
   * application, 模板列表 for disabling a template). Each becomes a 前往
   * button under the decline; a label that matches a workspace tab name is
   * ignored. Default none.
   */
  readonly assistantLinks?: readonly {
    readonly href: string;
    readonly label: string;
  }[];
}

/** Resolve a React SetStateAction against the current value (no `any`). */
function resolveSetStateAction<T>(action: SetStateAction<T>, current: T): T {
  return typeof action === 'function'
    ? (action as (previous: T) => T)(current)
    : action;
}

export function TemplateDesignerView({
  aiAssistantAvailable = true,
  assistantLinks = [],
  emailNotificationsEnabled = false,
  embedded = false,
  excludeNodeActorsAllowSkippableStages = false,
  initiatorOrgUnitScopeEnabled = false,
  formSchemaOverride,
  initialInitiatorPolicyCel,
  initialLaunchMode,
  initialWorkflowDefinition,
  onInitiatorPolicyChange,
  onLaunchModeChange,
  onWorkflowChange,
  showAiAssistant = false,
  showDryRun = true,
  templateId,
}: TemplateDesignerViewProps): ReactElement {
  const compactViewport = useCompactViewport();

  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const language = useBPMLanguage();
  // "Today" in the host's organizationTimeZone, the day the engine judges
  // membership effective dates on; pickers and the dry run share it.
  const organizationToday = useOrganizationTodayDateOnlyString();
  const [record, setRecord] = useState<TemplateDesignerRecord | null>(null);
  const [draft, setDraft] = useState<ApprovalTemplateVersionRecord | null>(
    null,
  );
  const [loadedDesignerSnapshot, setLoadedDesignerSnapshot] = useState('');
  const [initiatorPolicyModeDraft, setInitiatorPolicyModeDraft] =
    useState<Exclude<InitiatorPolicyMode, 'CUSTOM'> | null>(null);
  const [initiatorPolicyDraftOverride, setInitiatorPolicyDraftOverride] =
    useState<InitiatorPolicyDraft | null>(null);
  // Phase 23 P4: the designer picked "自訂運算式" and edits the CEL directly,
  // even when it still parses as one of the standard modes.
  const [initiatorPolicyCustomDraft, setInitiatorPolicyCustomDraft] =
    useState(false);
  // The edge switched to a hand-written condition before any text was typed.
  const [expressionEdgeId, setExpressionEdgeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTabKey>('who');
  const [exceptionModal, setExceptionModal] = useState<
    'actors' | 'fallback' | 'formMembers' | 'initiator' | null
  >(null);
  const flowCanvasRef = useRef<HTMLDivElement | null>(null);
  const flowEditorRef = useRef<HTMLDivElement | null>(null);
  const flowEditorWidth = useContainerWidth(flowEditorRef);
  const inspectorInDrawer = flowEditorWidth < FLOW_INSPECTOR_DRAWER_BELOW;
  const coarsePointer = useCoarsePointer();
  const flowEditorCompact = flowEditorWidth < BPM_BREAKPOINTS.compact;
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [flowViewport, setFlowViewport] = useState<Viewport | undefined>(
    undefined,
  );

  // Org/position data is loaded further down; mirror it into refs so the stable
  // `directory` object below always reads the latest without re-creation.
  const orgUnitsRef = useRef<readonly OrgUnitRecord[]>([]);
  const positionsRef = useRef<readonly PositionRecord[]>([]);
  // Backs the assistant's member/org lookup query tools (search_members /
  // list_org_units / list_positions) — host data, injected into the toolset.
  const directory = useMemo<WorkflowDirectory>(
    () => ({
      listOrgUnits: async () =>
        orgUnitsRef.current.map((unit) => ({ id: unit.id, name: unit.name })),
      listPositions: async () =>
        positionsRef.current.map((position) => ({
          id: position.id,
          level: position.level,
          name: position.name,
        })),
      searchMembers: async (query) =>
        readMemberSelectOptions(await searchMemberOptions(query)).map(
          (member) => ({
            email: member.email,
            id: member.memberId,
            name: member.name,
          }),
        ),
    }),
    [],
  );

  // Which timeout actions the API reports as on. Stays `null` (nothing marked)
  // when an older API cannot answer.
  const [enabledSlaTimeoutActions, setEnabledSlaTimeoutActions] =
    useState<EnabledSlaTimeoutActions>(null);

  useEffect((): (() => void) => {
    let active = true;

    listEnabledSlaTimeoutActions()
      .then((actions): void => {
        if (active) {
          setEnabledSlaTimeoutActions(readEnabledSlaTimeoutActions(actions));
        }
      })
      .catch((): void => undefined);

    return (): void => {
      active = false;
    };
  }, []);

  // The pure command reducer (shared with the LLM toolset) owns the workflow
  // graph, selection, form binding, and initiator policy. Every logical
  // mutation flows through `controller.dispatch`; the dagre layout + viewport
  // are injected here so the pure layer stays free of DOM concerns.
  const controller = useWorkflowDesignerController({
    directory,
    expressionTools: createWorkflowExpressionTools,
    initiatorOrgUnitScopeEnabled,
    initialState: {
      definition:
        embedded && initialWorkflowDefinition != null
          ? relayoutLegacyWorkflowDefinition(
              normalizeDesignerWorkflowDefinition(initialWorkflowDefinition),
            )
          : readFallbackWorkflowDefinition(),
      editingEdgeId: null,
      formDefinitionVersionId: null,
      formSchema: null,
      initiatorPolicyCel:
        embedded && initialInitiatorPolicyCel !== undefined
          ? initialInitiatorPolicyCel
          : null,
      selectedEdgeIds: [],
      selectedNodeId:
        embedded && initialWorkflowDefinition != null
          ? (initialWorkflowDefinition.nodes[0]?.id ?? 'start')
          : 'start',
    },
    layout: layoutWorkflowDefinition,
    onLayout: (definition): void => {
      const nextViewport = readWorkflowViewport(
        definition,
        flowCanvasRef.current,
      );

      if (nextViewport) {
        setFlowViewport(nextViewport);
      }
    },
  });
  const workflowDefinition = controller.state.definition;
  const formDefinitionVersionId = controller.state.formDefinitionVersionId;
  const initiatorPolicyCel = controller.state.initiatorPolicyCel;
  const expressionDialect: WorkflowExpressionDialect =
    workflowDefinition.expressionDialect === 'cel-v2' ? 'cel-v2' : 'cel-legacy';
  const selectedNodeId = controller.state.selectedNodeId;
  const selectedEdgeIds = controller.state.selectedEdgeIds;
  const editingEdgeId = controller.state.editingEdgeId;
  const setWorkflowDefinition = (
    action: SetStateAction<WorkflowDefinition>,
  ): void =>
    controller.replaceState((current) => ({
      ...current,
      definition: resolveSetStateAction(action, current.definition),
    }));
  const setFormDefinitionVersionId = (
    action: SetStateAction<string | null>,
  ): void =>
    controller.replaceState((current) => ({
      ...current,
      formDefinitionVersionId: resolveSetStateAction(
        action,
        current.formDefinitionVersionId,
      ),
    }));
  const setInitiatorPolicyCel = (action: SetStateAction<string | null>): void =>
    controller.replaceState((current) => ({
      ...current,
      initiatorPolicyCel: resolveSetStateAction(
        action,
        current.initiatorPolicyCel,
      ),
    }));
  // Free-text expression edits the command layer has no primitive for (entry
  // conditions, hand-written edge conditions). Designer UI only.
  const updateWorkflowDefinitionDirectly = (
    update: (definition: WorkflowDefinition) => WorkflowDefinition,
  ): void =>
    controller.replaceState((current) => ({
      ...current,
      definition: update(current.definition),
    }));
  const setSelectedNodeId = (action: SetStateAction<string | null>): void =>
    controller.replaceState((current) => ({
      ...current,
      selectedNodeId: resolveSetStateAction(action, current.selectedNodeId),
    }));
  const setSelectedEdgeIds = (
    action: SetStateAction<readonly string[]>,
  ): void =>
    controller.replaceState((current) => ({
      ...current,
      selectedEdgeIds: resolveSetStateAction(action, current.selectedEdgeIds),
    }));
  const setEditingEdgeId = (action: SetStateAction<string | null>): void =>
    controller.replaceState((current) => ({
      ...current,
      editingEdgeId: resolveSetStateAction(action, current.editingEdgeId),
    }));
  const [error, setError] = useState<string | null>(null);
  // Non-blocking (ADR 27 §8): a publish that succeeded can still leave a
  // dynamic default the data source no longer offers. Shown after the publish,
  // never instead of it.
  const [defaultValueNotices, setDefaultValueNotices] = useState<
    readonly PublishDefaultValueNotice[]
  >([]);
  // Kept out of `error` on purpose. `error` is the request-failure banner, and
  // every request path clears it on entry — `handleSearchMembers` starts with
  // `setError(null)`, and editing a DIRECT approver list runs a member search
  // on the very next keystroke. Reporting a dropped decision policy through
  // `error` meant the notice was wiped before the author could read it, in
  // exactly the flow that produces it.
  const [policyNotice, setPolicyNotice] = useState<Readonly<{
    message: string;
    nodeId: string;
    // The policy the reducer replaced it with; the notice is only true while
    // the node still carries that policy.
    policyType: DecisionPolicy['type'];
  }> | null>(null);
  // A notice describes one editing moment on one node, so it must not outlive
  // that node staying selected. `nodeId` alone is not identity: node ids are
  // recycled — `readNextWorkflowNodeIndex` hands out the lowest unused index —
  // so deleting the node the notice was about and adding a fresh one mints the
  // same id, and the stale notice would reattach to a node it never described.
  // Every add and delete moves the selection (`applyDeleteNode` resets it to
  // `start`), so clearing here covers both without each dispatcher remembering.
  useEffect((): void => {
    setPolicyNotice(null);
  }, [selectedNodeId]);
  // 發起方式 lives beside the workflow state, not in the shared
  // WorkflowDesignerState, so the AI toolset cannot change it.
  const [launchMode, setLaunchMode] = useState<ApprovalTemplateLaunchMode>(
    (): ApprovalTemplateLaunchMode =>
      embedded ? readLaunchMode(initialLaunchMode) : DEFAULT_LAUNCH_MODE,
  );
  // The latest launch mode, for assistant calls that run between renders.
  const launchModeRef = useRef(launchMode);

  launchModeRef.current = launchMode;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formVersionLoading, setFormVersionLoading] = useState(false);
  // 進階 › 表單版本: which form the template publishes with. `OWN` is the form
  // the template was loaded with; picking another published version rebinds.
  const [formBindingChoice, setFormBindingChoice] = useState<'OTHER' | 'OWN'>(
    'OWN',
  );
  const ownFormVersionIdRef = useRef<string | null>(null);
  const [formVersionOptions, setFormVersionOptions] = useState<
    readonly FormVersionSelectOption[]
  >([]);
  const currentDesignerSnapshot = useMemo(
    (): string =>
      JSON.stringify({
        formDefinitionVersionId,
        initiatorPolicyCel,
        launchMode,
        workflowDefinition,
      }),
    [
      formDefinitionVersionId,
      initiatorPolicyCel,
      launchMode,
      workflowDefinition,
    ],
  );
  const hasUnsavedChanges =
    Boolean(loadedDesignerSnapshot) &&
    currentDesignerSnapshot !== loadedDesignerSnapshot;
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberOptions, setMemberOptions] = useState<
    readonly MemberSelectOption[]
  >([]);
  // `memberOptions` accumulates every member the designer has ever seen,
  // because it doubles as the id → display-name lookup for nodes elsewhere on
  // the canvas. The pickers must not offer that accumulation as search
  // results, so the latest response is tracked on its own.
  const [memberSearchResults, setMemberSearchResults] = useState<
    readonly MemberSelectOption[]
  >([]);
  // Guards `memberSearchResults` against out-of-order responses: typing
  // narrows a search text while a broader, slower request for an earlier
  // text is still in flight, and that stale response must not overwrite a
  // response for a more recent search. `memberOptions` accumulation is
  // order-insensitive (it only ever adds), so it does not need this guard.
  const memberSearchSequenceRef = useRef(0);
  // Guards a designer load the same way: only the latest `refreshDesigner()`
  // may seed the controller. Two loads overlap whenever the mount effect runs
  // twice (React's development double-invoke) or a save lands while an earlier
  // load is still out; the older answer arriving last used to reset the
  // selection to the start node — dropping the edge the user had just opened.
  const designerLoadSequenceRef = useRef(0);
  // Member ids the directory could not resolve, even asked for on their own.
  // They keep their 「未知會員」 placeholder and are not requested again for
  // the rest of the session, a transient failure included, unless a later
  // member search returns them (the merge then replaces the placeholder).
  const unresolvableMemberIdsRef = useRef<Set<string>>(new Set());
  const [orgUnits, setOrgUnits] = useState<readonly OrgUnitRecord[]>([]);
  const [positions, setPositions] = useState<readonly PositionRecord[]>([]);
  const [memberships, setMemberships] = useState<readonly MembershipRecord[]>(
    [],
  );
  // Keep the directory's refs pointed at the latest loaded org data.
  orgUnitsRef.current = orgUnits;
  positionsRef.current = positions;
  const [dryRunFocusSignal, setDryRunFocusSignal] = useState(0);
  const [releaseNote, setReleaseNote] = useState('');
  const [assistantBaselineNodes, setAssistantBaselineNodes] =
    useState<ReadonlyMap<string, string> | null>(null);
  // Field and field-permission signatures as the assistant's latest turn
  // found them, for the AI marks on the form and 欄位權限 tabs.
  const [assistantBaselineFields, setAssistantBaselineFields] =
    useState<ReadonlyMap<string, string> | null>(null);
  const [assistantBaselineAccess, setAssistantBaselineAccess] =
    useState<ReadonlyMap<string, string> | null>(null);
  const [dialectUpgradeOpen, setDialectUpgradeOpen] = useState(false);
  const [fieldAccessMatrixOpen, setFieldAccessMatrixOpen] = useState(false);
  const [dryRunRunning, setDryRunRunning] = useState(false);
  const [dryRunResult, setDryRunResult] =
    useState<WorkflowDryRunResultRecord | null>(null);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [webhookCatalog, setWebhookCatalog] = useState<
    readonly WorkflowWebhookEndpointRecord[]
  >([]);
  const [webhookCatalogState, setWebhookCatalogState] =
    useState<NotifyWebhookCatalogState>('loading');
  const [chatOpen, setChatOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTabKey>(
    DEFAULT_WORKSPACE_TAB,
  );
  const defaultWorkspaceTabAppliedRef = useRef(false);
  // Bumped when a load finishes so the canvas fits the whole flow once the
  // (possibly re-laid-out) nodes are in place.
  const [flowFitRequest, setFlowFitRequest] = useState(0);

  // Fit the whole flow whenever the 簽核流程 tab is entered, a load lands or
  // the canvas switches between its phone, tablet and desktop layouts.
  useEffect(() => {
    if (workspaceTab !== 'flow') {
      return undefined;
    }

    const timer = setTimeout((): void => {
      const nextViewport = readWorkflowViewport(
        controller.getState().definition,
        flowCanvasRef.current,
      );

      if (nextViewport) {
        setFlowViewport(nextViewport);
      }
    }, 60);

    return (): void => clearTimeout(timer);
  }, [workspaceTab, flowFitRequest, flowEditorCompact, inspectorInDrawer]);
  // 發布 was pressed while something was still not filled in: from then on
  // those items show as errors, not as the neutral to-do they start as.
  const [publishAttempted, setPublishAttempted] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  // The assistant's view of the form builder, and a field access change it
  // proposed that the user has not confirmed yet.
  const [formSelectedFieldKey, setFormSelectedFieldKey] = useState<
    string | null
  >(null);
  const [formViewMode, setFormViewMode] = useState<FormViewName>('design');
  const [accessPreviewCells, setAccessPreviewCells] = useState<
    readonly FieldAccessPreviewCell[]
  >([]);
  const [dryRunRanAt, setDryRunRanAt] = useState<number | null>(null);
  // The `set_field_access_matrix` call waiting for 套用 on the matrix preview.
  const pendingAccessInputRef = useRef<unknown>(null);
  // Launch settings the assistant proposed, applied only once confirmed.
  const pendingLaunchPolicyRef = useRef<InitiatorPolicyDraft | null>(null);
  const pendingLaunchModeRef = useRef<ApprovalTemplateLaunchMode | null>(null);

  // When the latest dry run finished, for the assistant's screen context.
  useEffect((): void => {
    setDryRunRanAt(dryRunResult === null ? null : Date.now());
  }, [dryRunResult]);
  const [assistantRunning, setAssistantRunning] = useState(false);
  const [assistantPinnedWidth, setAssistantPinnedWidth] = useState(0);
  const assistantStopRef = useRef<(() => void) | null>(null);
  const assistantUndoRef = useRef<(() => void) | null>(null);
  const [assistantUndoable, setAssistantUndoable] = useState(false);
  // Remounts the inline form builder whenever its value is replaced from
  // outside (a load, a save, an assistant edit), since it keeps its own copy.
  const [formBuilderKey, setFormBuilderKey] = useState(0);
  // The form as loaded, to tell a real edit from the builder's mount echo.
  const loadedFormDraftRef = useRef<string | null>(null);
  // The latest form copies, for assistant tool calls that run back to back
  // before React re-renders.
  const formDraftRef = useRef<FormDraft | null>(null);
  const appliedFormDraftRef = useRef<FormDraft | null>(null);
  const [formEditOpen, setFormEditOpen] = useState(false);
  const [formDraft, setFormDraft] = useState<FormDraft | null>(null);
  // The form edit last applied from the drawer and not saved yet. `formDraft`
  // is the drawer's working copy; only an applied copy reaches publish and
  // the field-removal check compares against it.
  const [appliedFormDraft, setAppliedFormDraft] = useState<FormDraft | null>(
    null,
  );
  const formDraftDirty = appliedFormDraft !== null;

  formDraftRef.current = formDraft;
  appliedFormDraftRef.current = appliedFormDraft;
  const [formDraftLoading, setFormDraftLoading] = useState(false);
  const [formEditChecking, setFormEditChecking] = useState(false);
  const nextPublishVersion =
    draft?.version ??
    (record?.versions.reduce(
      (highest, version) => Math.max(highest, version.version),
      0,
    ) ?? 0) + 1;
  const publishButtonText =
    draft || hasUnsavedChanges || formDraftDirty
      ? `發布 v${nextPublishVersion}`
      : '已發布';

  useEffect((): void => {
    if (embedded) {
      void loadOrganizationData();
    } else {
      void refreshDesigner();
    }
  }, [embedded, templateId]);

  useEffect((): void => {
    void resolveWorkflowMemberOptions(workflowDefinition);
  }, [workflowDefinition, memberOptions]);

  useEffect((): void => {
    setWorkflowDefinition((currentDefinition) =>
      normalizeDesignerWorkflowDefinition(currentDefinition),
    );
  }, [workflowDefinition.edges, workflowDefinition.nodes]);

  function handleBackToTemplates(): void {
    if (
      hasPendingSave &&
      !window.confirm('目前有尚未儲存的變更，確定要離開嗎？')
    ) {
      return;
    }

    router.push(routes.templates());
  }

  const selectedNode = useMemo(
    (): WorkflowNode | null =>
      workflowDefinition.nodes.find((node) => node.id === selectedNodeId) ??
      null,
    [selectedNodeId, workflowDefinition.nodes],
  );
  // Each node opens on its first inspector tab, with no exception editor open.
  useEffect((): void => {
    setInspectorTab('who');
    setExceptionModal(null);
  }, [selectedNodeId]);
  const selectedNodeCanDelete = selectedNode
    ? isWorkflowNodeRemovable(selectedNode, workflowDefinition.nodes)
    : false;
  const hasDeletableSelection =
    selectedEdgeIds.length > 0 || selectedNodeCanDelete;
  const removeSelectedWorkflowElements = useCallback((): void => {
    // Remove the selected edges first, then the selected node (which also drops
    // any edges still attached to it and resets selection). Both flow through
    // the same reducer the LLM toolset uses.
    controller
      .getState()
      .selectedEdgeIds.forEach((edgeId) =>
        controller.dispatch({ edgeId, type: 'deleteEdge' }),
      );

    if (
      selectedNode &&
      isWorkflowNodeRemovable(
        selectedNode,
        controller.getState().definition.nodes,
      )
    ) {
      controller.dispatch({ nodeId: selectedNode.id, type: 'deleteNode' });
    }
  }, [controller, selectedNode]);

  useEffect((): (() => void) | undefined => {
    if (!hasDeletableSelection) {
      return undefined;
    }

    function handleDeleteSelectedElements(event: KeyboardEvent): void {
      if (event.key !== 'Delete' && event.key !== 'Backspace') {
        return;
      }

      if (isEditableKeyboardTarget(event.target)) {
        return;
      }

      event.preventDefault();
      removeSelectedWorkflowElements();
    }

    window.addEventListener('keydown', handleDeleteSelectedElements);

    return (): void => {
      window.removeEventListener('keydown', handleDeleteSelectedElements);
    };
  }, [hasDeletableSelection, removeSelectedWorkflowElements]);

  const editingEdge = useMemo(
    (): WorkflowEdge | null =>
      workflowDefinition.edges.find((edge) => edge.id === editingEdgeId) ??
      null,
    [editingEdgeId, workflowDefinition.edges],
  );
  const selectedEdge = useMemo(
    (): WorkflowEdge | null =>
      selectedEdgeIds.length === 1
        ? (workflowDefinition.edges.find(
            (edge) => edge.id === selectedEdgeIds[0],
          ) ?? null)
        : null,
    [selectedEdgeIds, workflowDefinition.edges],
  );
  const selectedEdges = useMemo(
    (): readonly WorkflowEdge[] =>
      selectedEdgeIds
        .map(
          (edgeId) =>
            workflowDefinition.edges.find((edge) => edge.id === edgeId) ?? null,
        )
        .filter((edge): edge is WorkflowEdge => Boolean(edge)),
    [selectedEdgeIds, workflowDefinition.edges],
  );
  const hasInspectorSelection = selectedEdges.length > 0 || selectedNode !== null;
  const initiatorPolicyDraft = useMemo(
    (): InitiatorPolicyDraft =>
      initiatorPolicyCustomDraft
        ? { mode: 'CUSTOM', orgUnitIds: [], value: initiatorPolicyCel ?? '' }
        : (initiatorPolicyDraftOverride ??
          readInitiatorPolicyUiDraft(
            initiatorPolicyCel,
            initiatorPolicyModeDraft,
            orgUnits,
          )),
    [
      initiatorPolicyCel,
      initiatorPolicyCustomDraft,
      initiatorPolicyDraftOverride,
      initiatorPolicyModeDraft,
      orgUnits,
    ],
  );
  const selectedFormVersionOption = useMemo(
    (): FormVersionSelectOption | null =>
      readSelectOption(formVersionOptions, formDefinitionVersionId) ??
      readSelectOption(
        readFormVersionSelectOptions(record?.formVersions ?? []),
        formDefinitionVersionId,
      ) ??
      // A form version that was never published (a new template's own form)
      // is not among the published options; the index still knows it.
      readSelectOption(
        readFormVersionSelectOptions(
          (record?.formVersionIndex ?? []).map((entry) => ({
            ...entry,
            label: readFormVersionLabel(entry.formName, entry.version),
          })),
        ),
        formDefinitionVersionId,
      ),
    [
      formDefinitionVersionId,
      formVersionOptions,
      record?.formVersionIndex,
      record?.formVersions,
    ],
  );
  const flowEdges = useMemo(
    (): FlowEdge[] =>
      workflowDefinition.edges.map((edge) =>
        readFlowEdge(
          edge,
          workflowDefinition,
          selectedEdgeIds.includes(edge.id),
          selectedFormVersionOption?.schema ?? null,
        ),
      ),
    [selectedEdgeIds, selectedFormVersionOption, workflowDefinition],
  );
  const visibleFormVersionOptions = useMemo(
    (): readonly FormVersionSelectOption[] =>
      mergeSelectedOption(formVersionOptions, selectedFormVersionOption),
    [formVersionOptions, selectedFormVersionOption],
  );
  const selectedFormSchema = selectedFormVersionOption?.schema ?? null;

  // Keep the reducer's form schema in sync with the effective schema source:
  // - embedded mode: driven by `formSchemaOverride` (wizard owns the form).
  // - non-embedded mode: driven by the selected published form version.
  const effectiveFormSchema: FormDefinitionSchema | null = embedded
    ? (formSchemaOverride ?? null)
    : selectedFormSchema;

  useEffect((): void => {
    if (controller.getState().formSchema !== effectiveFormSchema) {
      controller.replaceState((current) => ({
        ...current,
        formSchema: effectiveFormSchema,
      }));
    }
  }, [controller, effectiveFormSchema]);
  const workflowIssue = useMemo(
    (): string | null => readDesignerWorkflowIssue(workflowDefinition),
    [workflowDefinition],
  );

  // Deprecated endpoints are loaded too: a draft that already points at one
  // must still show its name. The editor only offers active ones.
  useEffect((): (() => void) => {
    let active = true;

    listWorkflowWebhookEndpoints({ includeDeprecated: true })
      .then((endpoints): void => {
        if (active) {
          setWebhookCatalog(endpoints);
          setWebhookCatalogState('ready');
        }
      })
      .catch((): void => {
        if (active) {
          setWebhookCatalogState('unavailable');
        }
      });

    return (): void => {
      active = false;
    };
  }, []);

  // An applied but unsaved form edit is what publish sends, so webhook field
  // choices and the publish check read that schema rather than the bound one.
  const webhookFormSchema: FormDefinitionSchema | null =
    appliedFormDraft?.schema ?? effectiveFormSchema;
  // Phase 23 P4: which form fields the draft's expressions read (backend AST).
  const {
    references: expressionFieldReferences,
    resolveCurrentReferences: resolveExpressionFieldReferences,
  } = useWorkflowExpressionReferences(
    { formDefinitionVersionId, initiatorPolicyCel, workflowDefinition },
    !embedded && !loading,
  );
  const [formEditBlockedMessage, setFormEditBlockedMessage] = useState<
    string | null
  >(null);

  // Publish-only: an incomplete webhook can be saved as a draft, but the
  // backend would refuse to publish it (ADR 18 §4).
  const webhookPublishIssue = useMemo(
    (): string | null =>
      webhookCatalogState === 'ready'
        ? (readNotifyWebhookDesignerIssues({
            definition: workflowDefinition,
            endpoints: webhookCatalog,
            formFields: webhookFormSchema?.fields ?? [],
          })[0] ?? null)
        : null,
    [
      webhookCatalog,
      webhookCatalogState,
      webhookFormSchema,
      workflowDefinition,
    ],
  );
  // Publish-only as well: the field access matrix runs the publish lint's own
  // rules (ADR 20 §4), and a draft that breaks them can still be saved.
  const fieldAccessPublishIssue = useMemo((): string | null => {
    const [issue] = readFieldAccessMatrix(
      workflowDefinition,
      webhookFormSchema,
    ).issues;

    return issue
      ? readWorkflowLintMessage(issue.message, workflowDefinition, language)
      : null;
  }, [language, webhookFormSchema, workflowDefinition]);
  // Publish-only too: the backend publish lint refuses a 依前面關卡的簽核者 node
  // whose stages can be skipped, sit after it, or straddle a parallel split,
  // while the draft can still be saved with that unfinished.
  const nodeActorPublishIssue = useMemo(
    (): string | null =>
      readNodeActorGraphIssues(workflowDefinition)[0] ?? null,
    [workflowDefinition],
  );
  // Publish-only as well: every stage of 不可與前關同一人 must sit upstream
  // and be on every path to the node (and always signed, unless the host
  // allows stages that can be skipped).
  const excludeNodeActorsPublishIssue = useMemo(
    (): string | null =>
      readExcludeNodeActorsGraphIssues(
        workflowDefinition,
        excludeNodeActorsAllowSkippableStages,
      )[0] ?? null,
    [excludeNodeActorsAllowSkippableStages, workflowDefinition],
  );
  // Publish-only too: a manager chain that continues an earlier one needs that
  // stage to be sound, and a higher 簽到職等 than it.
  const chainContinuationPublishIssue = useMemo(
    (): string | null =>
      readChainContinuationGraphIssues(workflowDefinition)[0] ?? null,
    [workflowDefinition],
  );
  // Publish-only too: the picked fields must still be usable member fields.
  const excludeFormMembersPublishIssue = useMemo(
    (): string | null =>
      readExcludeFormMembersPublishIssues(
        workflowDefinition,
        webhookFormSchema,
      )[0] ?? null,
    [webhookFormSchema, workflowDefinition],
  );
  const publishIssue =
    webhookPublishIssue ??
    fieldAccessPublishIssue ??
    nodeActorPublishIssue ??
    excludeNodeActorsPublishIssue ??
    excludeFormMembersPublishIssue ??
    chainContinuationPublishIssue;
  // What the assistant's latest turn changed on the canvas, against the
  // nodes as they stood when that turn began. Positions are left out: an
  // auto-layout moves every node without changing what it does.
  const assistantChangedNodeIds = useMemo((): ReadonlySet<string> => {
    if (assistantBaselineNodes === null) {
      return new Set();
    }

    return new Set(
      workflowDefinition.nodes
        .filter(
          (node) =>
            assistantBaselineNodes.get(node.id) !==
            readAssistantNodeSignature(node),
        )
        .map((node) => node.id),
    );
  }, [assistantBaselineNodes, workflowDefinition.nodes]);
  const assistantChangedFieldKeys = useMemo(
    (): ReadonlySet<string> =>
      assistantBaselineFields === null || formDraft === null
        ? new Set()
        : new Set(
            formDraft.schema.fields
              .filter(
                (field) =>
                  assistantBaselineFields.get(field.fieldKey) !==
                  JSON.stringify(field),
              )
              .map((field) => field.fieldKey),
          ),
    [assistantBaselineFields, formDraft],
  );
  const assistantChangedAccessCells = useMemo((): ReadonlySet<string> => {
    if (assistantBaselineAccess === null) {
      return new Set();
    }

    const current = readAssistantAccessSignatures(workflowDefinition.nodes);

    return new Set(
      [...new Set([...assistantBaselineAccess.keys(), ...current.keys()])].filter(
        (key) => assistantBaselineAccess.get(key) !== current.get(key),
      ),
    );
  }, [assistantBaselineAccess, workflowDefinition.nodes]);
  const flowNodes = useMemo((): FlowNode[] => {
    // Stage names for the 依前面關卡的簽核者 cards, instead of a count.
    const nodeNames = workflowDefinition.nodes.map((candidate) => ({
      id: candidate.id,
      name: candidate.data.label || candidate.id,
    }));

    return workflowDefinition.nodes.map((node) =>
      readFlowNode(
        node,
        memberOptions,
        orgUnits,
        positions,
        node.id === selectedNodeId,
        initiatorPolicyDraft,
        webhookFormSchema,
        nodeNames,
        assistantChangedNodeIds.has(node.id),
        0,
      ),
    );
  }, [
    assistantChangedNodeIds,
    initiatorPolicyDraft,
    memberOptions,
    orgUnits,
    positions,
    selectedNodeId,
    webhookFormSchema,
    workflowDefinition.nodes,
  ]);
  const formVersionBindingLocked = useMemo(
    (): boolean => hasConfiguredConditionEdges(workflowDefinition),
    [workflowDefinition],
  );
  const initiatorPolicyIssue = useMemo(
    (): string | null => readInitiatorPolicyIssue(initiatorPolicyDraft),
    [initiatorPolicyDraft],
  );
  // The workspace's full issue list: every rule, not only the first one the
  // publish button reports, each placed on the tab that fixes it.
  const workspaceIssues = useMemo(
    (): readonly WorkspaceIssue[] =>
      readWorkspaceIssues({
        fieldAccessIssues: readFieldAccessMatrix(
          workflowDefinition,
          webhookFormSchema,
        ).issues.map((issue) => ({
          fieldKeys: issue.fieldKeys,
          message: readWorkflowLintMessage(
            issue.message,
            workflowDefinition,
            language,
          ),
        })),
        formEditIssue: formEditBlockedMessage,
        formSchema: webhookFormSchema,
        graphIssues: [
          ...readNodeActorGraphIssues(workflowDefinition),
          ...readExcludeNodeActorsGraphIssues(
            workflowDefinition,
            excludeNodeActorsAllowSkippableStages,
          ),
          ...readExcludeFormMembersPublishIssues(
            workflowDefinition,
            webhookFormSchema,
          ),
          ...readChainContinuationGraphIssues(workflowDefinition),
        ],
        initiatorPolicyIssue,
        templateName: record?.template.name ?? '',
        webhookIssues:
          webhookCatalogState === 'ready'
            ? readNotifyWebhookDesignerIssues({
                definition: workflowDefinition,
                endpoints: webhookCatalog,
                formFields: webhookFormSchema?.fields ?? [],
              })
            : [],
        workflowDefinition,
        workflowIssue,
      }),
    [
      excludeNodeActorsAllowSkippableStages,
      formEditBlockedMessage,
      initiatorPolicyIssue,
      language,
      record?.template.name,
      webhookCatalog,
      webhookCatalogState,
      webhookFormSchema,
      workflowDefinition,
      workflowIssue,
    ],
  );
  // The canvas cards, each told how many open issues name it.
  const displayedFlowNodes = useMemo((): FlowNode[] => {
    const issueCounts = countWorkspaceIssuesByNode(workspaceIssues);

    return flowNodes.map(
      (node): FlowNode => ({
        ...node,
        data: { ...node.data, issueCount: issueCounts.get(node.id) ?? 0 },
      }),
    );
  }, [flowNodes, workspaceIssues]);
  // Publish needs a form with a field and a flow with an approval step,
  // besides every rule the publish lint runs.
  const workspacePublishGateIssue = embedded
    ? null
    : (workspaceIssues.find(
        (issue) => issue.id === 'form-empty' || issue.id === 'flow-no-approval',
      )?.message ?? null);
  const publishRefused =
    publishAttempted && workspaceIssues.some((issue) => issue.incomplete);
  const draftContent = useMemo(
    (): TemplateContentSnapshot => ({
      formSchema: webhookFormSchema,
      initiatorPolicyCel,
      launchMode,
      workflowDefinition,
    }),
    [initiatorPolicyCel, launchMode, webhookFormSchema, workflowDefinition],
  );
  const publishedVersion =
    record?.versions.find(
      (version) => version.id === record.template.currentVersionId,
    ) ?? null;
  const changeSummary = useMemo(
    (): readonly TemplateChangeItem[] =>
      readTemplateChangeSummary(
        record !== null && publishedVersion !== null
          ? readVersionContent(record, publishedVersion)
          : null,
        draftContent,
      ),
    [draftContent, publishedVersion, record],
  );

  // Autosave: the designer draft (flow, form, policy, launch mode) and the
  // template info (name, category, description) each save on their own after
  // a quiet period; the header reports the merged state.
  const templateInfo = useTemplateInfoDraft({
    enabled: !embedded && !loading,
    onSaved: (template): void =>
      setRecord((current) =>
        current === null ? current : { ...current, template },
      ),
    template: record?.template ?? null,
  });
  const designerRevisionRef = useRef(0);
  const designerRevision = useMemo(
    (): number => ++designerRevisionRef.current,
    // A new revision per edit: the snapshot covers the flow, binding, policy
    // and launch mode, the applied copy covers the form.
    [currentDesignerSnapshot, appliedFormDraft],
  );
  const designerAutosave = useDraftAutosave({
    blockedReason: workflowIssue ?? initiatorPolicyIssue ?? null,
    dirty: hasUnsavedChanges || formDraftDirty,
    enabled:
      !embedded &&
      Boolean(templateId) &&
      !loading &&
      !saving &&
      record !== null &&
      !assistantRunning,
    revision: designerRevision,
    save: autosaveDesigner,
  });
  const workspaceSaveState = mergeWorkspaceSaveStates([
    designerAutosave,
    ...(templateInfo !== null ? [templateInfo.autosave] : []),
  ]);
  const hasPendingSave =
    hasUnsavedChanges || formDraftDirty || Boolean(templateInfo?.dirty);
  useEffect((): (() => void) => {
    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      if (!hasPendingSave) {
        return;
      }

      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', handleBeforeUnload);

    return (): void => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasPendingSave]);

  const autosaveFlushRef = useRef<() => Promise<void>>(async () => undefined);

  autosaveFlushRef.current = async (): Promise<void> => {
    await Promise.all([
      designerAutosave.flush(),
      templateInfo?.autosave.flush() ?? Promise.resolve(),
    ]);
  };

  // ⌘S / Ctrl+S saves now instead of waiting out the quiet period.
  useEffect((): (() => void) => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !embedded &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 's'
      ) {
        event.preventDefault();
        void autosaveFlushRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return (): void => window.removeEventListener('keydown', handleKeyDown);
  }, [embedded]);

  // 「完成 N 項」 beside the AI button when a turn finished with the panel
  // closed; N is the number of changes the turn made (from the panel).
  const [assistantDoneNote, setAssistantDoneNote] = useState<string | null>(
    null,
  );

  useEffect((): (() => void) | void => {
    if (assistantDoneNote === null) {
      return undefined;
    }

    const timer = setTimeout((): void => setAssistantDoneNote(null), 8000);

    return (): void => clearTimeout(timer);
  }, [assistantDoneNote]);

  // The open tab lives in `?tab=`, so a reload or a shared link keeps it.
  useEffect((): void => {
    if (embedded) {
      return;
    }

    const requested = (
      router.searchParams?.() ?? defaultBrowserSearchParams()
    ).get(WORKSPACE_TAB_QUERY_PARAM);

    if (isWorkspaceTabKey(requested)) {
      setWorkspaceTab(requested);
    }
    // Read once on mount; later changes come from the tabs themselves.
  }, []);

  // ⌘J / Ctrl+J opens and closes the assistant.
  useEffect((): (() => void) => {
    const toggle = (event: KeyboardEvent): void => {
      if (
        !embedded &&
        showAiAssistant &&
        aiAssistantAvailable &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'j'
      ) {
        event.preventDefault();
        setChatOpen((current) => !current);
      }
    };

    window.addEventListener('keydown', toggle);

    return (): void => window.removeEventListener('keydown', toggle);
  }, [aiAssistantAvailable, embedded, showAiAssistant]);

  // The workspace edits the template's own form inline, so it loads it as
  // soon as the template is known (and again after a save resets it).
  useEffect((): void => {
    if (
      !embedded &&
      !loading &&
      record !== null &&
      formDraft === null &&
      !formDraftLoading
    ) {
      void loadFormDraft();
    }
  }, [
    embedded,
    formDraft,
    loading,
    record,
    selectedFormVersionOption?.formDefinitionId,
  ]);

  // Embedded mode: propagate workflow / initiatorPolicy changes to the host.
  useEffect((): void => {
    if (embedded) {
      onWorkflowChange?.(workflowDefinition);
    }
    // onWorkflowChange is intentionally omitted from deps — we only track the
    // value change, not the callback identity.
  }, [embedded, workflowDefinition]);

  useEffect((): void => {
    if (embedded) {
      onInitiatorPolicyChange?.(initiatorPolicyCel);
    }
  }, [embedded, initiatorPolicyCel]);

  useEffect((): void => {
    if (embedded) {
      onLaunchModeChange?.(launchMode);
    }
  }, [embedded, launchMode]);

  /**
   * Embedded mode: load only the organisation data needed for approver pickers.
   * Does not touch the workflow / form-version / snapshot state.
   */
  async function loadOrganizationData(): Promise<void> {
    setLoading(true);
    setError(null);

    try {
      const organizationDirectory = await readOrganizationDirectory();

      setOrgUnits(organizationDirectory.orgUnits);
      setPositions(organizationDirectory.positions);
      setMemberships(organizationDirectory.memberships);
    } catch (requestError: unknown) {
      setError(readTemplateErrorMessage(requestError, language));
    } finally {
      setLoading(false);
    }
  }

  /**
   * Non-embedded mode: load both the template record and the organisation data,
   * then seed the controller with the draft / latest version.
   */
  async function refreshDesigner(): Promise<void> {
    const loadSequence = ++designerLoadSequenceRef.current;

    setLoading(true);
    setError(null);
    // The notice describes an unsaved edit to the definition being replaced.
    // This runs after every save and publish, and again whenever `templateId`
    // changes without the view remounting, so a surviving notice would either
    // linger past the edit it reported or surface against another template's
    // node — ids like `userTask_1` are not template-specific.
    setPolicyNotice(null);

    try {
      const [nextRecord, organizationDirectory] = await Promise.all([
        readTemplateDesigner(templateId as string),
        readOrganizationDirectory(),
      ]);

      if (loadSequence !== designerLoadSequenceRef.current) {
        return;
      }

      const nextDraft =
        nextRecord.versions.find((version) => version.status === 'DRAFT') ??
        null;
      const sourceVersion = nextDraft ?? nextRecord.versions[0] ?? null;

      setRecord(nextRecord);
      setDraft(nextDraft);
      setOrgUnits(organizationDirectory.orgUnits);
      setPositions(organizationDirectory.positions);
      setMemberships(organizationDirectory.memberships);
      setFormVersionOptions(
        readFormVersionSelectOptions(nextRecord.formVersions),
      );
      const normalizedWorkflowDefinition = normalizeDesignerWorkflowDefinition(
        sourceVersion?.workflowDefinition ?? readFallbackWorkflowDefinition(),
      );
      // Positions saved for the older, smaller cards, or for the old
      // left-to-right canvas, are laid out again rather than shown as is.
      const nextWorkflowDefinition = relayoutLegacyWorkflowDefinition(
        normalizedWorkflowDefinition,
      );
      const nextFormDefinitionVersionId =
        sourceVersion?.formDefinitionVersionId ??
        nextRecord.formVersions[0]?.id ??
        null;
      const nextInitiatorPolicyCel = sourceVersion?.initiatorPolicyCel ?? null;
      const nextLaunchMode = readLaunchMode(sourceVersion?.launchMode);

      ownFormVersionIdRef.current = nextFormDefinitionVersionId;
      setFormBindingChoice('OWN');
      setWorkflowDefinition(nextWorkflowDefinition);
      setFlowFitRequest((request) => request + 1);
      setFormDefinitionVersionId(nextFormDefinitionVersionId);
      setInitiatorPolicyCel(nextInitiatorPolicyCel);
      setLaunchMode(nextLaunchMode);
      setLoadedDesignerSnapshot(
        JSON.stringify({
          formDefinitionVersionId: nextFormDefinitionVersionId,
          initiatorPolicyCel: nextInitiatorPolicyCel,
          launchMode: nextLaunchMode,
          workflowDefinition: nextWorkflowDefinition,
        }),
      );
      // A template never published, with nothing drawn yet, opens on 基本設定
      // (its name and who may launch it come first); one already in use
      // opens on the flow. A `?tab=` in the URL wins over either.
      const isNewTemplate =
        sourceVersion !== null &&
        !nextRecord.template.currentVersionId &&
        isEmptyDesignerWorkflowDefinition(sourceVersion.workflowDefinition);

      if (!defaultWorkspaceTabAppliedRef.current) {
        defaultWorkspaceTabAppliedRef.current = true;

        const requestedTab = embedded
          ? null
          : (router.searchParams?.() ?? defaultBrowserSearchParams()).get(
              WORKSPACE_TAB_QUERY_PARAM,
            );

        if (!isWorkspaceTabKey(requestedTab) && isNewTemplate) {
          setWorkspaceTab('basics');
        }
      }

      // An empty initiator policy means 所有人; a new template starts there.
      setInitiatorPolicyModeDraft(null);
      setInitiatorPolicyDraftOverride(null);
      setInitiatorPolicyCustomDraft(false);
      setSelectedNodeId(
        sourceVersion?.workflowDefinition.nodes[0]?.id ?? 'start',
      );
      setSelectedEdgeIds([]);
      setEditingEdgeId(null);
      // Reset form draft so next open of the drawer reloads the latest version.
      setFormDraft(null);
      setAppliedFormDraft(null);
    } catch (requestError: unknown) {
      if (loadSequence === designerLoadSequenceRef.current) {
        setError(readTemplateErrorMessage(requestError, language));
      }
    } finally {
      if (loadSequence === designerLoadSequenceRef.current) {
        setLoading(false);
      }
    }
  }

  const stableSearchFormVersions = useStableCallback(handleSearchFormVersions);

  async function handleSearchFormVersions(searchText: string): Promise<void> {
    setFormVersionLoading(true);
    setError(null);

    try {
      const options = await searchPublishedFormVersionOptions(searchText);
      setFormVersionOptions(
        mergeSelectedOption(
          readFormVersionSelectOptions(options),
          selectedFormVersionOption,
        ),
      );
    } catch (requestError: unknown) {
      setError(readTemplateErrorMessage(requestError, language));
    } finally {
      setFormVersionLoading(false);
    }
  }

  const stableSearchMembers = useStableCallback(handleSearchMembers);

  async function handleSearchMembers(searchText: string): Promise<void> {
    setMemberLoading(true);
    setError(null);

    const searchSequence = ++memberSearchSequenceRef.current;

    try {
      const options = await searchMemberOptions(searchText);
      const nextOptions = readMemberSelectOptions(options);

      // The id → name accumulation takes every response, fresh or not: those
      // members exist regardless of which request asked for them, and the
      // canvas reads names out of it.
      setMemberOptions((currentOptions) =>
        mergeMemberOptions(currentOptions, nextOptions),
      );

      // Everything the picker *shows*, though, belongs to the freshest
      // request only.
      if (searchSequence === memberSearchSequenceRef.current) {
        setMemberSearchResults(nextOptions);
      }
    } catch (requestError: unknown) {
      // A superseded request must not paint the error banner either. The
      // newest request is still in flight and will report its own outcome.
      if (searchSequence === memberSearchSequenceRef.current) {
        setError(readTemplateErrorMessage(requestError, language));
      }
    } finally {
      // Same for the spinner: clearing it from a superseded request drops the
      // "搜尋成員中..." text while the newest one is still running, so the
      // picker shows "沒有符合的成員" over a list it has just cleared.
      if (searchSequence === memberSearchSequenceRef.current) {
        setMemberLoading(false);
      }
    }
  }

  async function resolveWorkflowMemberOptions(
    definition: WorkflowDefinition,
  ): Promise<void> {
    // The dry run's default applicant is named on 檢查與發布 too.
    await resolveMemberIds([
      ...new Set([
        ...readWorkflowDirectMemberIds(definition),
        DRY_RUN_MEMBER_ID,
      ]),
    ]);
  }

  async function resolveMemberIds(
    memberIds: readonly string[],
  ): Promise<void> {
    // An unresolved placeholder counts as missing, not as cached. It carries
    // the member id, so a plain presence check treats a failed fetch as a hit
    // and never asks again — the "未知會員" sentinel would then survive every
    // later definition load for the rest of the session.
    //
    // The exception is an id the directory already failed to resolve on its
    // own: it stays 「未知會員」 for the session. Counting it as missing again
    // would re-request it (and re-run the whole per-id retry) every time
    // `memberOptions` changes, which the placeholder merge itself triggers.
    const missingMemberIds = excludeFailedMemberIds(
      memberIds.filter(
        (memberId) =>
          !memberOptions.some(
            (option) => option.memberId === memberId && !option.unresolved,
          ),
      ),
      unresolvableMemberIdsRef.current,
    );

    if (missingMemberIds.length === 0) {
      return;
    }

    // One bad id (a foreign id stored in the template) makes the host fail the
    // whole batch, so a failed batch is retried per id: the members that do
    // resolve keep their names and only the failing ids show 「未知會員」.
    const { profiles, skippedIds } = await resolveMemberProfilesPerIdOnFailure(
      missingMemberIds,
      resolveMemberOptions,
    );
    const resolvedIds = new Set(profiles.map((profile) => profile.memberId));
    const unresolvableIds = missingMemberIds.filter(
      (memberId) =>
        !resolvedIds.has(memberId) && !skippedIds.includes(memberId),
    );

    // Ids the directory answered without (or failed on their own) are given
    // up on for this session; skipped ids were never asked and stay eligible.
    unresolvableIds.forEach((memberId) =>
      unresolvableMemberIdsRef.current.add(memberId),
    );

    setMemberOptions((currentOptions) =>
      mergeMemberOptions(currentOptions, [
        ...readMemberSelectOptions(profiles),
        ...[...unresolvableIds, ...skippedIds].map(
          readFallbackMemberSelectOption,
        ),
      ]),
    );
  }

  /**
   * Saves the draft (and publishes it when `publish`). `soft` is the
   * autosave: it keeps what the author is looking at (the selection, the open
   * form builder, edits made while the request was out) instead of reloading
   * the whole designer afterwards, and rethrows so the autosave can report the
   * failure.
   */
  async function commitDesigner(
    publish: boolean,
    options: { readonly soft?: boolean } = {},
  ): Promise<void> {
    const soft = options.soft === true;
    const savedWorkflowDefinition = workflowDefinition;
    const savedInitiatorPolicyCel = initiatorPolicyCel;
    const savedLaunchMode = launchMode;
    const savedAppliedFormDraft = appliedFormDraft;
    const note = publish ? releaseNote.trim() : '';

    setSaving(true);
    setError(null);
    setDefaultValueNotices([]);

    // The form the publish sends: an applied form edit, else the version
    // already on the template. Read before the branches replace either.
    const publishFormSchema: FormDefinitionSchema | null =
      appliedFormDraft?.schema ?? effectiveFormSchema;
    const publishUiSchema: FormUiSchema =
      appliedFormDraft?.uiSchema ?? FORM_EDIT_EMPTY_UI_SCHEMA;

    try {
      const validationIssue = readDesignerWorkflowIssue(workflowDefinition);
      const policyIssue = readInitiatorPolicyIssue(initiatorPolicyDraft);
      const blockingPublishIssue = publish
        ? (publishIssue ?? workspacePublishGateIssue)
        : null;

      if (validationIssue || policyIssue || blockingPublishIssue) {
        const issue =
          validationIssue ??
          policyIssue ??
          blockingPublishIssue ??
          '流程設定未完成';

        setError(issue);
        throw new Error(issue);
      }

      if (appliedFormDraft !== null && !embedded) {
        // The inline builder applies every edit at once, so the check the
        // drawer ran on 套用 runs here: an expression must not lose a field.
        const blockedMessage = await readFormEditBlockedMessage(
          effectiveFormSchema?.fields.map((field) => field.fieldKey) ?? [],
          appliedFormDraft.schema.fields.map((field) => field.fieldKey),
        );

        setFormEditBlockedMessage(blockedMessage);

        if (blockedMessage !== null) {
          if (!soft) {
            changeWorkspaceTab('form');
          }

          throw new Error(blockedMessage);
        }
      }

      if (appliedFormDraft !== null) {
        const composed = await composeApprovalTemplateWithForm({
          category: record?.template.category ?? null,
          categoryId: record?.template.categoryId ?? null,
          formDefinitionId: selectedFormVersionOption?.formDefinitionId ?? null,
          formDescription: null,
          formName:
            selectedFormVersionOption?.formName ??
            record?.template.name ??
            '表單',
          initiatorPolicyCel,
          launchMode,
          notificationConfig: null,
          // A release note rides on the separate publish call below: compose
          // has no field for it.
          publish: publish && note === '',
          schema: appliedFormDraft.schema,
          slaDefaults: null,
          templateDescription: null,
          templateId: templateId ?? null,
          templateName: record?.template.name ?? '模板',
          uiSchema: appliedFormDraft.uiSchema,
          workflowDefinition,
        });

        if (publish && note !== '') {
          await publishApprovalTemplateVersion(
            composed.templateVersion.id,
            note,
          );
        }

        if (soft) {
          await applySavedDesigner({
            appliedFormDraft: savedAppliedFormDraft,
            initiatorPolicyCel: savedInitiatorPolicyCel,
            launchMode: savedLaunchMode,
            workflowDefinition: savedWorkflowDefinition,
          });
        } else {
          setAppliedFormDraft(null);
          setFormDraft(null);
          await refreshDesigner();
        }
      } else {
        const targetDraft =
          draft ?? (await forkApprovalTemplate(templateId as string));

        const nextDraft = await updateApprovalTemplateDraft({
          formDefinitionVersionId,
          initiatorPolicyCel,
          versionId: targetDraft.id,
          workflowDefinition,
          ...buildDraftLaunchModeInput(launchMode),
        });

        setDraft(nextDraft);

        if (publish) {
          await publishApprovalTemplateVersion(nextDraft.id, note || undefined);
        }

        if (soft) {
          setRecord((current) =>
            current === null
              ? current
              : {
                  ...current,
                  versions: [
                    nextDraft,
                    ...current.versions.filter(
                      (version) => version.id !== nextDraft.id,
                    ),
                  ],
                },
          );
          setLoadedDesignerSnapshot(
            JSON.stringify({
              formDefinitionVersionId,
              initiatorPolicyCel: savedInitiatorPolicyCel,
              launchMode: savedLaunchMode,
              workflowDefinition: savedWorkflowDefinition,
            }),
          );
        } else {
          await refreshDesigner();
        }
      }

      if (publish) {
        setReleaseNote('');
      }

      // After the publish has succeeded: a warning only, it never fails it.
      if (publish && publishFormSchema !== null) {
        setDefaultValueNotices(
          await readPublishDefaultValueNotices({
            preview: previewResolveFormFieldOptions,
            schema: publishFormSchema,
            uiSchema: publishUiSchema,
          }),
        );
      }
    } catch (requestError: unknown) {
      // Shown on the page; the buttons call this fire-and-forget, so a
      // rethrow would only surface as an unhandled rejection.
      const message = readTemplateErrorMessage(
        requestError,
        language,
        workflowDefinition,
      );

      setError(message);

      if (soft) {
        throw new Error(message);
      }
    } finally {
      setSaving(false);
    }
  }

  /**
   * After an autosave that also wrote a new form version: adopts the server's
   * record and the new form binding, and marks what was saved as the baseline,
   * without touching the selection, the open form builder or newer edits.
   */
  async function applySavedDesigner(saved: {
    readonly appliedFormDraft: FormDraft | null;
    readonly initiatorPolicyCel: string | null;
    readonly launchMode: ApprovalTemplateLaunchMode;
    readonly workflowDefinition: WorkflowDefinition;
  }): Promise<void> {
    const nextRecord = await readTemplateDesigner(templateId as string);
    const nextDraft =
      nextRecord.versions.find((version) => version.status === 'DRAFT') ?? null;
    const nextFormDefinitionVersionId =
      nextDraft?.formDefinitionVersionId ??
      nextRecord.formVersions[0]?.id ??
      null;

    setRecord(nextRecord);
    setDraft(nextDraft);
    setFormVersionOptions(
      readFormVersionSelectOptions(nextRecord.formVersions),
    );
    setFormDefinitionVersionId(nextFormDefinitionVersionId);

    if (formBindingChoice === 'OWN') {
      ownFormVersionIdRef.current = nextFormDefinitionVersionId;
    }

    setLoadedDesignerSnapshot(
      JSON.stringify({
        formDefinitionVersionId: nextFormDefinitionVersionId,
        initiatorPolicyCel: saved.initiatorPolicyCel,
        launchMode: saved.launchMode,
        workflowDefinition: saved.workflowDefinition,
      }),
    );
    loadedFormDraftRef.current = JSON.stringify(saved.appliedFormDraft);
    // Only the copy that was saved is settled; a newer edit stays pending.
    setAppliedFormDraft((current) =>
      current === saved.appliedFormDraft ? null : current,
    );
  }

  /** The autosave's save; see `commitDesigner`. */
  async function autosaveDesigner(): Promise<void> {
    await commitDesigner(false, { soft: true });
  }

  const publishButtonDisabled =
    saving ||
    (!draft && !hasUnsavedChanges && !formDraftDirty) ||
    Boolean(workflowIssue) ||
    Boolean(initiatorPolicyIssue) ||
    Boolean(publishIssue);

  /** The header's and the publish tab's 發布 vN. */
  function requestPublish(): void {
    // Not filled in yet: say what is missing instead of a disabled button
    // that gives no reason.
    if (workspacePublishGateIssue) {
      setPublishAttempted(true);
      changeWorkspaceTab('publish');

      return;
    }

    void handlePublish();
  }

  async function handlePublish(): Promise<void> {
    await commitDesigner(true);
  }

  /** The header's 試跑: the publish tab, scrolled to and focused on 試跑. */
  function openDryRunModal(): void {
    changeWorkspaceTab('publish');
    setDryRunFocusSignal((current) => current + 1);
  }

  async function handleDryRun(input: {
    readonly formData: Readonly<Record<string, unknown>>;
    readonly initiatorMemberId: string;
  }): Promise<void> {
    setDryRunRunning(true);
    setDryRunError(null);
    setDryRunResult(null);

    try {
      const result = await dryRunApprovalWorkflow({
        formData: input.formData,
        formSchema: webhookFormSchema ?? undefined,
        initiatorMemberId: input.initiatorMemberId,
        initiatorMetadataSnapshot: readDryRunInitiatorMetadataSnapshot(
          input.initiatorMemberId,
          memberships,
          organizationToday,
        ),
        workflowDefinition,
      });

      setDryRunResult(result);
      // Dynamic approvers (直屬主管 and the like) are only known once the
      // dry run picks them: name them too.
      void resolveMemberIds([
        ...new Set(
          result.steps.flatMap((step) =>
            step.assigneeMemberId ? [step.assigneeMemberId] : [],
          ),
        ),
      ]);
    } catch (requestError: unknown) {
      setDryRunError(readTemplateErrorMessage(requestError, language));
    } finally {
      setDryRunRunning(false);
    }
  }

  async function openFormEditDrawer(): Promise<void> {
    setFormEditBlockedMessage(null);
    setFormEditOpen(true);

    if (formDraft !== null) {
      return;
    }

    await loadFormDraft();
  }

  /** Loads the bound form's working copy into `formDraft`. */
  async function loadFormDraft(): Promise<void> {
    const boundFormDefinitionId =
      selectedFormVersionOption?.formDefinitionId ?? null;

    if (!boundFormDefinitionId) {
      const emptyDraft = {
        schema: FORM_EDIT_EMPTY_SCHEMA,
        uiSchema: FORM_EDIT_EMPTY_UI_SCHEMA,
      };

      loadedFormDraftRef.current = JSON.stringify(emptyDraft);
      setFormDraft(emptyDraft);
      setFormBuilderKey((current) => current + 1);

      return;
    }

    setFormDraftLoading(true);

    try {
      const builderRecord = await readFormBuilder(boundFormDefinitionId);
      const draftVersion =
        builderRecord.versions.find((v) => v.status === 'DRAFT') ??
        builderRecord.versions.find(
          (v) => v.id === builderRecord.definition.currentVersionId,
        ) ??
        builderRecord.versions[0] ??
        null;

      const loadedDraft = {
        schema: draftVersion?.schema ?? FORM_EDIT_EMPTY_SCHEMA,
        uiSchema: draftVersion?.uiSchema ?? FORM_EDIT_EMPTY_UI_SCHEMA,
      };

      loadedFormDraftRef.current = JSON.stringify(loadedDraft);
      setFormDraft(loadedDraft);
      setFormBuilderKey((current) => current + 1);
    } catch (requestError: unknown) {
      setError(readTemplateErrorMessage(requestError, language));
    } finally {
      setFormDraftLoading(false);
    }
  }

  /**
   * Closes the form drawer without applying: the working copy falls back to
   * the last applied edit (or is reloaded on the next open), so a discarded
   * edit can neither be published nor become the baseline of the next
   * field-removal check.
   */
  function discardFormEdit(): void {
    setFormDraft(appliedFormDraft);
    setFormEditBlockedMessage(null);
    setFormEditOpen(false);
  }

  /** Why a form edit may not drop these fields yet, or `null` when it may. */
  async function readFormEditBlockedMessage(
    beforeFieldKeys: readonly string[],
    afterFieldKeys: readonly string[],
  ): Promise<string | null> {
    const check = await checkFormEditExpressionFields(
      beforeFieldKeys,
      afterFieldKeys,
      resolveExpressionFieldReferences,
    );

    if (check.kind === 'blocked') {
      return `運算式還在讀取這些欄位，不能改名或刪除：${check.fields
        .map((entry) => entry.fieldKey)
        .join('、')}。請先修改引用它們的運算式。`;
    }

    if (check.kind === 'unverified') {
      return `無法確認運算式是否還在讀取這些欄位：${check.fieldKeys.join(
        '、',
      )}。為避免運算式讀不到欄位，暫不套用改名或刪除，請稍後再試。`;
    }

    return null;
  }

  /**
   * The inline builder's edits apply at once (it also reports its value when
   * it mounts); saving checks them.
   */
  function changeInlineFormDraft(next: FormDraft): void {
    setFormDraft(next);

    // Unchanged only while it is what was loaded and that is still the bound
    // version: a form draft the bound version lacks is what the tab shows,
    // so it is what save, dry run and publish must use too.
    if (
      JSON.stringify(next) === loadedFormDraftRef.current &&
      JSON.stringify(next.schema) ===
        JSON.stringify(effectiveFormSchema ?? FORM_EDIT_EMPTY_SCHEMA)
    ) {
      setAppliedFormDraft(null);
      controller.replaceState((current) => ({
        ...current,
        formSchema: effectiveFormSchema,
      }));

      return;
    }

    setAppliedFormDraft(next);
    setFormEditBlockedMessage(null);
    controller.replaceState((current) => ({
      ...current,
      formSchema: next.schema,
    }));
  }

  /** The content 復原這次變更 judges, as it is right now. */
  function readAssistantParts(): AttributionParts<
    WorkflowNode,
    WorkflowEdge,
    FormFieldDefinition,
    FormLayoutItem
  > {
    const designer = controller.getState();
    const form = appliedFormDraftRef.current ?? formDraftRef.current;

    return {
      caseTitleFieldKeys: form?.uiSchema.caseTitleFieldKeys,
      edges: designer.definition.edges,
      formFields: form?.schema.fields ?? [],
      formLayout: form?.uiSchema.layout ?? [],
      initiatorPolicyCel: designer.initiatorPolicyCel,
      launchMode: launchModeRef.current,
      nodes: designer.definition.nodes,
    };
  }

  function captureAssistantCheckpoint(): AttributionSnapshot {
    return readAttributionSnapshot(readAssistantParts());
  }

  function createAssistantCheckpoint(): AttributionSnapshot {
    setAssistantBaselineNodes(
      new Map(
        controller
          .getState()
          .definition.nodes.map((node) => [
            node.id,
            readAssistantNodeSignature(node),
          ]),
      ),
    );

    const baselineForm = appliedFormDraftRef.current ?? formDraftRef.current;

    setAssistantBaselineFields(
      baselineForm === null
        ? null
        : new Map(
            baselineForm.schema.fields.map((field) => [
              field.fieldKey,
              JSON.stringify(field),
            ]),
          ),
    );
    setAssistantBaselineAccess(
      readAssistantAccessSignatures(controller.getState().definition.nodes),
    );

    return captureAssistantCheckpoint();
  }

  /**
   * 復原這次變更: puts back only what the assistant changed and the user has
   * not changed since, and names what it left alone.
   */
  function undoAssistantChanges(
    before: AttributionSnapshot,
    after: AttributionSnapshot,
  ): AssistantUndoReport {
    setAssistantBaselineNodes(null);
    setAssistantBaselineFields(null);
    setAssistantBaselineAccess(null);
    const merged = mergeAttributedChanges(
      before,
      after,
      captureAssistantCheckpoint(),
    );
    const patched = Object.keys(merged.patch);
    const current = readAssistantParts();
    const next = applyAttributionPatch(current, merged.patch);

    if (patched.some((key) => key.startsWith('node:') || key.startsWith('access:') || key.startsWith('edge:'))) {
      controller.replaceState((state) => ({
        ...state,
        definition: {
          ...state.definition,
          edges: next.edges,
          nodes: next.nodes,
        },
      }));
    }

    if (patched.includes(INITIATOR_POLICY_KEY)) {
      setInitiatorPolicyCustomDraft(false);
      setInitiatorPolicyDraftOverride(null);
      setInitiatorPolicyModeDraft(null);
      setInitiatorPolicyCel(next.initiatorPolicyCel);
    }

    if (patched.includes(LAUNCH_MODE_KEY)) {
      launchModeRef.current = readLaunchMode(next.launchMode);
      setLaunchMode(launchModeRef.current);
    }

    if (
      patched.some(
        (key) =>
          key.startsWith('field:') ||
          key === FORM_ORDER_KEY ||
          key === CASE_TITLE_KEY,
      )
    ) {
      const base = appliedFormDraftRef.current ??
        formDraftRef.current ?? {
          schema: FORM_EDIT_EMPTY_SCHEMA,
          uiSchema: FORM_EDIT_EMPTY_UI_SCHEMA,
        };

      applyAssistantFormDraft({
        schema: { ...base.schema, fields: next.formFields },
        // A field the undo takes away again may be in a title the user set.
        uiSchema: syncCaseTitleFieldKeys(
          {
            ...base.uiSchema,
            caseTitleFieldKeys: next.caseTitleFieldKeys,
            layout: next.formLayout,
          },
          next.formFields,
        ),
      });
    }

    const snapshots = [before, after, captureAssistantCheckpoint()];

    return {
      conflicts: describeAttributionKeys(merged.conflicts, snapshots),
      restoredCount: merged.restored.length,
    };
  }

  /** An assistant form edit: applied like a user's, and the builder remounts. */
  function applyAssistantFormDraft(next: FormDraft): void {
    formDraftRef.current = next;
    appliedFormDraftRef.current = next;
    setFormDraft(next);
    setAppliedFormDraft(next);
    setFormBuilderKey((current) => current + 1);
    controller.replaceState((current) => ({
      ...current,
      formSchema: next.schema,
    }));
  }

  async function runAssistantFormTool(
    name: string,
    input: unknown,
    confirmedDeletions?: ReadonlySet<string>,
  ): Promise<WorkspaceToolOutcome> {
    const state = appliedFormDraftRef.current ??
      formDraftRef.current ?? {
        schema: FORM_EDIT_EMPTY_SCHEMA,
        uiSchema: FORM_EDIT_EMPTY_UI_SCHEMA,
      };
    const result = await executeFormTool(state, name, input, {
      confirmedDeletions,
      workflowDefinition: controller.getState().definition,
    });

    if (!result.ok) {
      return result;
    }

    if (result.kind === 'confirmation') {
      return {
        confirmation: result.confirmation,
        ok: true,
        output: {
          status: 'needs_user_confirmation',
          ...result.confirmation,
        },
      };
    }

    if (result.kind === 'query') {
      return {
        changed: false,
        label: readWorkspaceToolLabel(name),
        ok: true,
        output: result.data,
        tab: null,
      };
    }

    if (result.result.changed) {
      applyAssistantFormDraft(result.result.state);
      // Show what changed, whether or not the model asks for the tab.
      changeWorkspaceTab('form');
    }

    return {
      changed: result.result.changed,
      label: readWorkspaceToolLabel(name, input),
      ok: true,
      output: result.snapshot,
      tab: 'form',
    };
  }

  /** Runs one assistant tool call against the workspace. */
  async function executeWorkspaceTool(
    name: string,
    input: unknown,
  ): Promise<WorkspaceToolOutcome> {
    const args: Readonly<Record<string, unknown>> =
      typeof input === 'object' && input !== null
        ? (input as Readonly<Record<string, unknown>>)
        : {};

    if (FORM_TOOL_BY_NAME.has(name)) {
      return runAssistantFormTool(name, input);
    }

    if (name === 'set_field_access_matrix') {
      return previewAssistantFieldAccess(input);
    }

    if (WORKFLOW_TOOL_BY_NAME.has(name)) {
      const editingBefore = controller.getState().editingEdgeId;
      const result = await controller.executeTool(name, input);

      // Some commands open an editor for the user who ran them (a new
      // branch opens 條件設定). For the assistant that dialog would cover
      // the canvas mid-turn, so the editor state is put back.
      if (controller.getState().editingEdgeId !== editingBefore) {
        setEditingEdgeId(editingBefore);
      }

      if (!result.ok) {
        return result;
      }

      const changed = result.kind !== 'query' && result.result.changed;

      const tab: WorkspaceTabKey | null = changed
        ? name.includes('field_access') || name.includes('field_permissions')
          ? 'access'
          : name === 'set_initiator_policy_cel'
            ? 'basics'
            : 'flow'
        : null;

      if (tab !== null) {
        changeWorkspaceTab(tab);
      }

      const nodesAfter = controller.getState().definition.nodes;

      return {
        changed,
        label: readWorkspaceToolLabel(name, input, {
          field: (fieldKey) =>
            webhookFormSchema?.fields.find(
              (field) => field.fieldKey === fieldKey,
            )?.label || null,
          node: (nodeId) =>
            nodesAfter.find((node) => node.id === nodeId)?.data.label || null,
        }),
        ok: true,
        output: result.kind === 'query' ? result.data : result.snapshot,
        tab,
      };
    }

    const view = (
      label: string,
      output: unknown,
      tab: WorkspaceTabKey | null = null,
    ): WorkspaceToolOutcome => ({
      changed: false,
      label,
      ok: true,
      output,
      tab,
    });

    switch (name) {
      case 'get_screen_context':
        return view('讀取目前畫面', readAssistantScreenContext());
      case 'list_issues':
        return view('讀取待修正問題', workspaceIssues);
      case 'get_change_summary':
        return view('讀取這次變更', changeSummary);
      case 'switch_tab': {
        if (!isWorkspaceTabKey(args.tab)) {
          return { error: `沒有這個分頁：${String(args.tab)}`, ok: false };
        }

        changeWorkspaceTab(args.tab);

        return view(`切到「${readWorkspaceTabLabel(args.tab)}」`, { ok: true });
      }
      case 'select_node': {
        const node = controller
          .getState()
          .definition.nodes.find((candidate) => candidate.id === args.nodeId);

        if (!node) {
          return { error: `找不到節點：${String(args.nodeId)}`, ok: false };
        }

        changeWorkspaceTab('flow');
        setSelectedEdgeIds([]);
        setSelectedNodeId(node.id);
        setInspectorOpen(true);

        return view(`選取「${node.data.label || node.id}」`, { ok: true });
      }
      case 'focus_issue': {
        const issue = workspaceIssues.find(
          (candidate) => candidate.id === args.issueId,
        );

        if (!issue) {
          return { error: `找不到問題：${String(args.issueId)}`, ok: false };
        }

        goToWorkspaceIssue(issue);

        return view(`帶到「${readWorkspaceTabLabel(issue.tab)}」`, issue);
      }
      case 'prepare_publish':
        changeWorkspaceTab('publish');

        return view('切到「檢查與發布」', {
          issues: workspaceIssues,
          note: '發布由使用者自己按。',
        });
      case 'open_panel': {
        const panel = parseOpenPanelInput(input);

        if (!panel.ok) {
          return { error: panel.error, ok: false };
        }

        return openAssistantPanel(panel.value, view);
      }
      case 'set_launch_policy': {
        const draft = parseLaunchPolicyInput(input, orgUnits, positions);

        if (!draft.ok) {
          return { error: draft.error, ok: false };
        }

        // Who may launch is an access setting: the assistant proposes it and
        // the member confirms on a card, as with field access.
        const before = readInitiatorPolicySummary(
          initiatorPolicyDraft,
          orgUnits,
          positions,
        );
        const after = readInitiatorPolicySummary(draft.value, orgUnits, positions);

        pendingLaunchPolicyRef.current = draft.value;
        changeWorkspaceTab('basics');

        return {
          ok: true,
          output: {
            note: '已在畫面出確認卡，使用者按確認後才會套用；不要重複呼叫。',
            status: 'needs_user_confirmation',
          },
          request: {
            confirmText: '套用',
            description: `誰可以發起：${before}可以發起 → ${after}可以發起。`,
            doneLabel: `已設定為${after}可以發起`,
            id: `launch-policy-${Date.now()}`,
            kind: 'apply-launch-policy',
            title: '變更誰可以發起？',
            tone: 'primary',
          },
        };
      }
      case 'set_launch_mode': {
        const mode = parseLaunchModeInput(input);

        if (!mode.ok) {
          return { error: mode.error, ok: false };
        }

        if (mode.value === launchMode) {
          return {
            changed: false,
            label: `發起方式已是${readLaunchModeOption(mode.value).name}`,
            ok: true,
            output: { mode: mode.value, note: '發起方式本來就是這個設定。' },
            tab: 'basics',
          };
        }

        pendingLaunchModeRef.current = mode.value;
        changeWorkspaceTab('basics');

        return {
          ok: true,
          output: {
            note: '已在畫面出確認卡，使用者按確認後才會套用；不要重複呼叫。',
            status: 'needs_user_confirmation',
          },
          request: {
            confirmText: '套用',
            description: `發起方式：${readLaunchModeOption(launchMode).name} → ${readLaunchModeOption(mode.value).name}。`,
            doneLabel: `已設定發起方式：${readLaunchModeOption(mode.value).name}`,
            id: `launch-mode-${Date.now()}`,
            kind: 'apply-launch-mode',
            title: '變更發起方式？',
            tone: 'primary',
          },
        };
      }
      case 'set_initiator_recall': {
        const allowed = parseInitiatorRecallInput(input, {
          busy: loading || saving,
        });

        if (!allowed.ok) {
          return { error: allowed.error, ok: false };
        }

        const unchanged =
          readAllowInitiatorRecall(controller.getState().definition) ===
          allowed.value;

        // The same edit the 申請人收回 checkbox makes.
        updateWorkflowDefinitionDirectly((definition) =>
          withAllowInitiatorRecall(definition, allowed.value),
        );

        return {
          changed: !unchanged,
          label: allowed.value ? '允許申請人收回' : '不允許申請人收回',
          ok: true,
          output: {
            allowed: allowed.value,
            note: allowed.value
              ? '已寫入草稿。只適用於發布後送出的案件，且系統端也要開放此功能才會生效。'
              : '已寫入草稿。',
            unchanged,
          },
          tab: 'basics',
        };
      }
      case 'set_supplement_attachments': {
        const current = readSupplementAttachmentsPolicy(
          controller.getState().definition,
        );
        const policy = parseSupplementAttachmentsInput(
          input,
          current,
          positions,
          { busy: loading || saving },
        );

        if (!policy.ok) {
          return { error: policy.error, ok: false };
        }

        const unchanged =
          policy.value.allowApprovers === current.allowApprovers &&
          policy.value.allowInitiator === current.allowInitiator &&
          policy.value.positionIds.length === current.positionIds.length &&
          policy.value.positionIds.every((id) =>
            current.positionIds.includes(id),
          );
        const summary = readSupplementAttachmentsSummary(
          policy.value,
          positions,
        );

        // The same edit the 結案後補件 section makes.
        updateWorkflowDefinitionDirectly((definition) =>
          withSupplementAttachmentsPolicy(definition, policy.value),
        );

        return {
          changed: !unchanged,
          label: `結案後補件：${summary}`,
          ok: true,
          output: {
            allowApprovers: policy.value.allowApprovers,
            allowInitiator: policy.value.allowInitiator,
            positionIds: policy.value.positionIds,
            summary,
            unchanged,
          },
          tab: 'basics',
        };
      }
      case 'set_manager_org_scope': {
        const enabled = parseManagerOrgScopeInput(input, {
          busy: loading || saving,
          hostEnabled: initiatorOrgUnitScopeEnabled,
          policyMode: initiatorPolicyDraft.mode,
        });

        if (!enabled.ok) {
          return { error: enabled.error, ok: false };
        }

        const unchanged =
          readScopeManagersToInitiatorPolicyOrgUnits(
            controller.getState().definition,
          ) === enabled.value;

        // The same edit the 主管只從這些組織找 checkbox makes.
        updateWorkflowDefinitionDirectly((definition) =>
          withScopeManagersToInitiatorPolicyOrgUnits(definition, enabled.value),
        );

        return {
          changed: !unchanged,
          label: enabled.value
            ? '主管只從這些組織找：開'
            : '主管只從這些組織找：關',
          ok: true,
          output: { enabled: enabled.value, unchanged },
          tab: 'basics',
        };
      }
      case 'request_dialect_upgrade': {
        if (expressionDialect === 'cel-v2') {
          return view('條件語法已是新版', { upgraded: false });
        }

        setDialectUpgradeOpen(true);

        return view('開啟語法升級確認', {
          note: '升級由使用者在確認視窗按下，你不能代按。',
          status: 'confirmation_opened',
        });
      }
      case 'select_form_field': {
        const fieldKey = readRequiredStringArg(input, 'fieldKey');
        const field = fieldKey.ok
          ? webhookFormSchema?.fields.find(
              (candidate) => candidate.fieldKey === fieldKey.value,
            )
          : undefined;

        if (!fieldKey.ok || !field) {
          return {
            error: `找不到欄位：${fieldKey.ok ? fieldKey.value : '(未提供)'}`,
            ok: false,
          };
        }

        changeWorkspaceTab('form');
        setFormSelectedFieldKey(field.fieldKey);

        return view(`選取欄位「${field.label}」`, { ok: true }, 'form');
      }
      case 'set_form_view': {
        const formView = parseFormViewInput(input);

        if (!formView.ok) {
          return { error: formView.error, ok: false };
        }

        changeWorkspaceTab('form');
        setFormViewMode(formView.value);

        return view('切換表單檢視', { view: formView.value }, 'form');
      }
      case 'select_edge': {
        const edgeId = readRequiredStringArg(input, 'edgeId');
        const edge = edgeId.ok
          ? controller
              .getState()
              .definition.edges.find((candidate) => candidate.id === edgeId.value)
          : undefined;

        if (!edgeId.ok || !edge) {
          return {
            error: `找不到連線：${edgeId.ok ? edgeId.value : '(未提供)'}`,
            ok: false,
          };
        }

        changeWorkspaceTab('flow');
        setSelectedNodeId(null);
        setSelectedEdgeIds([edge.id]);

        return view('選取連線', { ok: true }, 'flow');
      }
      case 'open_inspector_tab': {
        const inspector = parseInspectorTabInput(input);

        if (!inspector.ok) {
          return { error: inspector.error, ok: false };
        }

        const selected = controller
          .getState()
          .definition.nodes.find(
            (candidate) => candidate.id === controller.getState().selectedNodeId,
          );

        if (selected?.type !== 'userTask') {
          return { error: '先選取一個簽核關卡再切換屬性分頁。', ok: false };
        }

        changeWorkspaceTab('flow');
        setInspectorTab(inspector.value);

        return view('切換屬性分頁', { tab: inspector.value }, 'flow');
      }
      case 'zoom_to_node': {
        const nodeId = readRequiredStringArg(input, 'nodeId');
        const node = nodeId.ok
          ? controller
              .getState()
              .definition.nodes.find((candidate) => candidate.id === nodeId.value)
          : undefined;

        if (!nodeId.ok || !node) {
          return {
            error: `找不到節點：${nodeId.ok ? nodeId.value : '(未提供)'}`,
            ok: false,
          };
        }

        changeWorkspaceTab('flow');
        setSelectedEdgeIds([]);
        setSelectedNodeId(node.id);
        setInspectorOpen(true);
        await waitForFlowCanvas();

        const nextViewport = readWorkflowViewport(
          { ...controller.getState().definition, nodes: [node] },
          flowCanvasRef.current,
        );

        if (nextViewport) {
          setFlowViewport(nextViewport);
        }

        return view(`放大到「${node.data.label || node.id}」`, { ok: true }, 'flow');
      }
      case 'fit_view': {
        changeWorkspaceTab('flow');
        await waitForFlowCanvas();

        const nextViewport = readWorkflowViewport(
          controller.getState().definition,
          flowCanvasRef.current,
        );

        if (nextViewport) {
          setFlowViewport(nextViewport);
        }

        return view('縮放到整張流程', { ok: true }, 'flow');
      }
      case 'get_field_access':
        return view(
          '讀取欄位權限',
          readFieldAccessOverview(
            controller.getState().definition,
            webhookFormSchema,
            {
              fieldKey:
                typeof args.fieldKey === 'string' ? args.fieldKey : undefined,
              nodeId: typeof args.nodeId === 'string' ? args.nodeId : undefined,
            },
          ),
        );
      case 'run_dry_run':
        return runAssistantDryRun(args.formData, view);
      case 'list_published_templates': {
        try {
          const templates = await listApprovalTemplates();

          return view(
            '讀取已發布模板列表',
            readPublishedTemplateList(templates, templateId ?? null),
          );
        } catch (requestError: unknown) {
          return {
            error: readTemplateErrorMessage(requestError, language),
            ok: false,
          };
        }
      }
      case 'read_published_template': {
        const targetId = readRequiredStringArg(input, 'templateId');

        if (!targetId.ok) {
          return { error: targetId.error, ok: false };
        }

        if (targetId.value === templateId) {
          return {
            error: '這就是目前的模板，用 get_form、get_workflow_snapshot 讀。',
            ok: false,
          };
        }

        try {
          const reference = readPublishedTemplateReference(
            await readTemplateDesigner(targetId.value),
          );

          return reference === null
            ? { error: '這個模板還沒有已發布的版本。', ok: false }
            : view(`讀取已發布模板「${reference.name}」`, reference);
        } catch (requestError: unknown) {
          return {
            error: readTemplateErrorMessage(requestError, language),
            ok: false,
          };
        }
      }
      case 'list_versions':
        return record === null
          ? { error: '模板還沒載入。', ok: false }
          : view('讀取版本紀錄', readVersionList(record));
      case 'compare_version': {
        const versionId = readRequiredStringArg(input, 'versionId');
        const version =
          record !== null && versionId.ok
            ? record.versions.find((candidate) => candidate.id === versionId.value)
            : undefined;

        if (record === null || !version) {
          return { error: '找不到這個版本（先用 list_versions 查）。', ok: false };
        }

        setVersionsOpen(true);

        return view(
          `比較 v${version.version} 與草稿`,
          readVersionComparison(
            version,
            readVersionContent(record, version),
            draftContent,
          ),
        );
      }
      case 'request_draft_from_version': {
        const versionId = readRequiredStringArg(input, 'versionId');
        const version =
          record !== null && versionId.ok
            ? record.versions.find((candidate) => candidate.id === versionId.value)
            : undefined;

        if (!version) {
          return { error: '找不到這個版本（先用 list_versions 查）。', ok: false };
        }

        const lossSummary =
          record === null
            ? null
            : readDraftLossSummary(
                readTemplateChangeSummary(
                  readVersionContent(record, version),
                  draftContent,
                ),
              );
        const published = publishedVersion;

        return {
          ok: true,
          output: {
            note: '已在畫面出確認卡，由使用者決定；你不能自己取代草稿。',
            status: 'needs_user_confirmation',
          },
          request: {
            confirmText: '取代草稿',
            details: [
              lossSummary
                ? `目前草稿的變更會消失：${lossSummary}`
                : `目前草稿和 v${version.version} 相同，沒有會消失的變更`,
              ...(published
                ? [`v${published.version} 仍是已發布版本，不受影響`]
                : []),
            ],
            doneLabel: `已用 v${version.version} 取代草稿`,
            footnote: published
              ? `按下前可先「比較 v${version.version} 與草稿」；取代後仍可用版本紀錄找回 v${published.version}。`
              : `按下前可先「比較 v${version.version} 與草稿」。`,
            id: version.id,
            kind: 'replace-draft-from-version',
            title: `用 v${version.version} 取代目前的草稿`,
            tone: 'primary',
          },
        };
      }
      case 'save_draft':
        return saveDraftForAssistant();
      case 'set_template_info': {
        if (record === null) {
          return { error: '模板還沒載入。', ok: false };
        }

        const name =
          typeof args.name === 'string' && args.name.trim()
            ? args.name.trim()
            : record.template.name;
        const description =
          typeof args.description === 'string'
            ? args.description.trim() || null
            : record.template.description;

        try {
          const template = await updateApprovalTemplate({
            categoryId: record.template.categoryId,
            description,
            id: record.template.id,
            name,
          });

          setRecord((current) =>
            current === null ? current : { ...current, template },
          );

          return {
            changed: false,
            label: '修改模板資訊（已儲存）',
            ok: true,
            output: { description: template.description, name: template.name },
            tab: 'basics',
          };
        } catch (requestError: unknown) {
          return {
            error: readTemplateErrorMessage(requestError, language),
            ok: false,
          };
        }
      }
      default:
        return { error: `未知的工具：${name}`, ok: false };
    }
  }

  /**
   * `save_draft`: saves the working copy now, mid-turn, which the autosave
   * itself does not (it waits while the assistant runs). Both writers go
   * through the same hook, so a save that is already out is joined, never
   * doubled. The output names the form fields as `list_form_fields` reads them
   * once the save has landed (the binding to the new form version is updated
   * by `applySavedDesigner` before this resolves).
   */
  async function saveDraftForAssistant(): Promise<WorkspaceToolOutcome> {
    if (embedded || !templateId || loading || record === null) {
      return { error: '模板還沒載入，現在不能儲存。', ok: false };
    }

    // A publish writes through `saving` without the autosave: do not race it.
    if (saving && designerAutosave.status !== 'saving') {
      return { error: '正在發布或儲存中，請稍後再試。', ok: false };
    }

    const [designer, info] = await Promise.all([
      designerAutosave.saveNow(),
      templateInfo?.autosave.saveNow() ??
        Promise.resolve<DraftSaveNowResult>({ status: 'unchanged' }),
    ]);
    const results = [designer, info];
    const failure = results.find((result) => result.status === 'error');
    const blocked = results.find((result) => result.status === 'blocked');

    if (failure?.status === 'error') {
      return {
        error: `儲存失敗：${failure.message}`,
        ok: false,
      };
    }

    if (blocked?.status === 'blocked') {
      return {
        changed: false,
        label: '儲存草稿（有未完成的問題，沒有儲存）',
        ok: true,
        output: {
          note: '有未完成的問題，這次沒有儲存；把原因照實告訴使用者。',
          reason: blocked.reason,
          status: 'blocked',
        },
        tab: null,
      };
    }

    if (results.every((result) => result.status === 'unchanged')) {
      return {
        changed: false,
        label: '儲存草稿（已是最新）',
        ok: true,
        output: { note: '已是最新，沒有需要儲存的變更。', status: 'unchanged' },
        tab: null,
      };
    }

    return {
      changed: false,
      label: '儲存草稿',
      ok: true,
      output: {
        fields: (controller.getState().formSchema?.fields ?? []).map(
          (field) => ({
            fieldKey: field.fieldKey,
            label: field.label,
            required: field.required,
            type: field.type,
          }),
        ),
        status: 'saved',
      },
      tab: null,
    };
  }

  /** Which overlay is open over the workspace, for the assistant. */
  function readAssistantOverlay(): WorkspacePanelName {
    return versionsOpen ? 'versions' : 'none';
  }

  /** Waits a tick so a canvas that a tab switch just mounted has a size. */
  function waitForFlowCanvas(): Promise<void> {
    return new Promise((resolve): void => {
      setTimeout(resolve, 60);
    });
  }

  function openAssistantPanel(
    panel: WorkspacePanelName,
    view: (
      label: string,
      output: unknown,
      tab?: WorkspaceTabKey | null,
    ) => WorkspaceToolOutcome,
  ): WorkspaceToolOutcome {
    if (panel === 'versions') {
      setVersionsOpen(true);

      return view('打開版本紀錄', { panel });
    }

    if (panel === 'dry_run') {
      if (!showDryRun || workflowIssue || initiatorPolicyIssue) {
        return {
          error: '流程還有問題，修正後才能試跑；先看「檢查與發布」。',
          ok: false,
        };
      }

      setVersionsOpen(false);
      openDryRunModal();

      return view('打開試跑', { panel }, 'publish');
    }

    setVersionsOpen(false);

    return view('關閉面板', { panel });
  }

  /**
   * Dry-runs the flow with sample (or the given) form data and reports the
   * result; nothing is submitted. The result also shows on 檢查與發布.
   */
  async function runAssistantDryRun(
    formDataArg: unknown,
    view: (
      label: string,
      output: unknown,
      tab?: WorkspaceTabKey | null,
    ) => WorkspaceToolOutcome,
  ): Promise<WorkspaceToolOutcome> {
    if (!showDryRun) {
      return { error: '這個環境沒有開放試跑。', ok: false };
    }

    if (workflowIssue || initiatorPolicyIssue) {
      return {
        error: `流程還有問題，不能試跑：${workflowIssue ?? initiatorPolicyIssue}`,
        ok: false,
      };
    }

    try {
      const result = await dryRunApprovalWorkflow({
        formData: isPlainRecord(formDataArg)
          ? formDataArg
          : readDryRunSampleFormData(webhookFormSchema),
        formSchema: webhookFormSchema ?? undefined,
        initiatorMemberId: DRY_RUN_MEMBER_ID,
        initiatorMetadataSnapshot: readDryRunInitiatorMetadataSnapshot(
          DRY_RUN_MEMBER_ID,
          memberships,
          organizationToday,
        ),
        workflowDefinition: controller.getState().definition,
      });

      setDryRunResult(result);
      // Dynamic approvers (直屬主管 and the like) are only known once the
      // dry run picks them: name them too.
      void resolveMemberIds([
        ...new Set(
          result.steps.flatMap((step) =>
            step.assigneeMemberId ? [step.assigneeMemberId] : [],
          ),
        ),
      ]);

      return view(
        result.valid ? '試跑通過' : '試跑發現問題',
        {
          errors: result.errors,
          steps: result.steps.map((step) => ({
            message: step.message,
            node: step.nodeLabel,
            nodeId: step.nodeId,
          })),
          valid: result.valid,
        },
        'publish',
      );
    } catch (requestError: unknown) {
      return { error: readTemplateErrorMessage(requestError, language), ok: false };
    }
  }

  /**
   * Shows what a field access change would do as a preview on the matrix and
   * asks for confirmation; nothing is written until the user presses 套用.
   */
  async function previewAssistantFieldAccess(
    input: unknown,
  ): Promise<WorkspaceToolOutcome> {
    const before = controller.getState();
    const result = await executeWorkflowTool(
      before,
      'set_field_access_matrix',
      input,
      {},
    );

    if (!result.ok) {
      return result;
    }

    if (result.kind === 'query' || result.result.error) {
      return {
        error: result.kind === 'query' ? '無法預覽。' : (result.result.error ?? ''),
        ok: false,
      };
    }

    const preview = readFieldAccessPreview(
      before.definition,
      result.result.state.definition,
      webhookFormSchema,
    );

    if (preview.cells.length === 0) {
      return {
        changed: false,
        label: '欄位權限沒有需要變更的格子',
        ok: true,
        output: { changedCells: 0 },
        tab: 'access',
      };
    }

    pendingAccessInputRef.current = input;
    setAccessPreviewCells(preview.cells);
    changeWorkspaceTab('access');

    return {
      ok: true,
      output: {
        changedCells: preview.cells.length,
        note: '預覽已顯示在欄位權限矩陣，使用者按確認後才會套用；不要重複呼叫。',
        status: 'preview_shown',
      },
      request: {
        confirmText: '套用',
        description: '矩陣上的格子已先變成預覽狀態，確認後才會生效。',
        details: preview.lines,
        doneLabel: `已套用 ${preview.cells.length} 格欄位權限`,
        id: `field-access-${Date.now()}`,
        kind: 'apply-field-access',
        title: `欄位權限 · ${preview.cells.length} 格變更`,
        tone: 'primary',
      },
    };
  }

  /** Runs a confirmation card (other than a field deletion) after 確認. */
  async function confirmAssistantAction(
    confirmation: AssistantConfirmation,
  ): Promise<WorkspaceToolOutcome> {
    if (confirmation.kind === 'apply-field-access') {
      const pending = pendingAccessInputRef.current;

      pendingAccessInputRef.current = null;
      setAccessPreviewCells([]);

      if (pending === null) {
        return { error: '這個預覽已經失效，請重新提出。', ok: false };
      }

      const result = await controller.executeTool(
        'set_field_access_matrix',
        pending,
      );

      if (!result.ok) {
        return result;
      }

      return {
        changed: result.kind !== 'query' && result.result.changed,
        label: confirmation.doneLabel ?? '已套用欄位權限',
        ok: true,
        output: { applied: true },
        tab: 'access',
      };
    }

    if (confirmation.kind === 'apply-launch-policy') {
      const pending = pendingLaunchPolicyRef.current;

      pendingLaunchPolicyRef.current = null;

      if (pending === null) {
        return { error: '這個變更已經失效，請重新提出。', ok: false };
      }

      setInitiatorPolicyCustomDraft(false);
      updateInitiatorPolicyDraft(pending);

      return {
        changed: true,
        label: confirmation.doneLabel ?? '已設定誰可以發起',
        ok: true,
        output: { applied: true },
        tab: 'basics',
      };
    }

    if (confirmation.kind === 'apply-launch-mode') {
      const pending = pendingLaunchModeRef.current;

      pendingLaunchModeRef.current = null;

      if (pending === null) {
        return { error: '這個變更已經失效，請重新提出。', ok: false };
      }

      launchModeRef.current = pending;
      setLaunchMode(pending);

      return {
        changed: true,
        label: confirmation.doneLabel ?? '已設定發起方式',
        ok: true,
        output: { applied: true },
        tab: 'basics',
      };
    }

    if (confirmation.kind === 'replace-draft-from-version') {
      const version = record?.versions.find(
        (candidate) => candidate.id === confirmation.id,
      );

      if (!version) {
        return { error: '找不到這個版本。', ok: false };
      }

      replaceDraftWithVersion(version);
      setVersionsOpen(false);

      return {
        changed: true,
        label: confirmation.doneLabel ?? '已取代草稿',
        ok: true,
        output: { applied: true },
        tab: 'flow',
      };
    }

    return { error: '目前無法執行這項確認。', ok: false };
  }

  /** What the assistant sees of the screen (sent with every message). */
  function readAssistantScreenContext(): unknown {
    const state = controller.getState();
    const form = appliedFormDraftRef.current ?? formDraftRef.current;

    return buildWorkspaceScreenContext({
      definition: state.definition,
      dialect: expressionDialect === 'cel-v2' ? 'cel-v2' : 'cel-legacy',
      dryRun:
        dryRunResult === null || dryRunRanAt === null
          ? null
          : {
              errors: dryRunResult.errors,
              ranAt: dryRunRanAt,
              valid: dryRunResult.valid,
            },
      formSchema: (form?.schema ?? webhookFormSchema) ?? null,
      formSelectedFieldKey,
      formView: formViewMode,
      hasUnsavedChanges: hasUnsavedChanges || formDraftDirty,
      inspectorTab,
      issues: workspaceIssues,
      launchMode,
      launchPolicySummary: `${readInitiatorPolicySummary(
        initiatorPolicyDraft,
        orgUnits,
        positions,
      )}可以發起`,
      hostLinkLabels: assistantLinks.map((link) => link.label),
      now: Date.now(),
      overlay: readAssistantOverlay(),
      publishedVersion: publishedVersion?.version ?? null,
      selectedEdgeId: state.selectedEdgeIds[0] ?? null,
      selectedNodeId: state.selectedNodeId,
      settings: {
        initiatorRecall: readAllowInitiatorRecall(state.definition),
        managerOrgScope:
          initiatorOrgUnitScopeEnabled &&
          (initiatorPolicyDraft.mode === 'ORG_UNIT' ||
            initiatorPolicyDraft.mode === 'ORG_UNIT_POSITION')
            ? readScopeManagersToInitiatorPolicyOrgUnits(state.definition)
            : null,
        supplementAttachments: readSupplementAttachmentsSummary(
          readSupplementAttachmentsPolicy(state.definition),
          positions,
        ),
        slaTimeoutActionsOffOnApi: readReportedOffSlaTimeoutActionNames(
          enabledSlaTimeoutActions,
        ),
      },
      status: draft ? 'DRAFT' : 'PUBLISHED',
      tab: workspaceTab,
      templateName: record?.template.name ?? null,
    });
  }

  function readAssistantContextLabel(): string {
    const tabLabel = readWorkspaceTabLabel(workspaceTab);

    return workspaceTab === 'flow' && selectedNode
      ? `${tabLabel} · ${selectedNode.data.label || selectedNode.id}`
      : tabLabel;
  }

  /** 「正在看：簽核流程 · 第一關簽核」 above the conversation. */
  function readAssistantContextCaption(): string {
    const field = webhookFormSchema?.fields.find(
      (candidate) => candidate.fieldKey === formSelectedFieldKey,
    );

    return readAssistantContextLine({
      fieldLabel: field?.label ?? null,
      nodeLabel: selectedNode?.data.label || selectedNode?.id || null,
      overlay: readAssistantOverlay(),
      tab: workspaceTab,
    });
  }

  /** 前往：<分頁名> buttons; clicking one switches the tab in place. */
  function readAssistantLinks(): readonly { href: string; label: string }[] {
    const tabLinks = readWorkspaceLinks((tab) => `#workspace-tab:${tab}`);

    return [
      ...tabLinks,
      ...assistantLinks.filter(
        (link) => !tabLinks.some((tabLink) => tabLink.label === link.label),
      ),
    ];
  }

  /** The new-template state: no field yet and no approval stage. */
  function readAssistantIsBlank(): boolean {
    return (
      (webhookFormSchema?.fields.length ?? 0) === 0 &&
      !workflowDefinition.nodes.some((node) => node.type === 'userTask')
    );
  }

  function readAssistantComposerPlaceholder(): string {
    return readAssistantPlaceholder({
      hasSelectedField: formSelectedFieldKey !== null,
      isBlank: readAssistantIsBlank(),
      overlay: readAssistantOverlay(),
      tab: workspaceTab,
    });
  }

  /** The chip above the composer: the tab and what is picked on it. */
  function readAssistantChip(): string {
    const matrix = readFieldAccessOverview(
      workflowDefinition,
      webhookFormSchema,
    );
    const field = webhookFormSchema?.fields.find(
      (candidate) => candidate.fieldKey === formSelectedFieldKey,
    );

    return readAssistantContextChip({
      accessSize: { fields: matrix.rows.length, stages: matrix.columns.length },
      fieldCount: webhookFormSchema?.fields.length ?? 0,
      isNewTemplate: readAssistantIsBlank(),
      issueCount: workspaceIssues.length,
      launchPolicyUnset: workspaceIssues.some((issue) =>
        issue.id.includes('initiator'),
      ),
      nodeCount: workflowDefinition.nodes.length,
      overlay: readAssistantOverlay(),
      publishedVersion: publishedVersion?.version ?? null,
      selectedFieldLabel: field ? field.label || field.fieldKey : null,
      selectedNodeLabel: selectedNode
        ? selectedNode.data.label || selectedNode.id
        : null,
      tab: workspaceTab,
    });
  }

  /** Rule-based suggestions for the open tab, shown at once on an empty panel. */
  function readAssistantQuickOptions(): readonly AssistantQuickOption[] {
    const matrixOverview = readFieldAccessOverview(
      workflowDefinition,
      webhookFormSchema,
    );
    const selectedField = webhookFormSchema?.fields.find(
      (candidate) => candidate.fieldKey === formSelectedFieldKey,
    );

    return readWorkspaceStartOptions({
      accessUnsetCells: matrixOverview.unsetCells,
      descriptionEmpty: !record?.template.description,
      fieldCount: webhookFormSchema?.fields.length ?? 0,
      hasApproval: workflowDefinition.nodes.some(
        (node) => node.type === 'userTask',
      ),
      issues: workspaceIssues,
      lastDryRunMinutesAgo:
        dryRunRanAt === null
          ? null
          : Math.max(0, Math.round((Date.now() - dryRunRanAt) / 60_000)),
      launchPolicyUnset: workspaceIssues.some((issue) =>
        issue.id.includes('initiator'),
      ),
      overlay: readAssistantOverlay(),
      publishedVersion: publishedVersion?.version ?? null,
      selectedFieldLabel: selectedField?.label ?? null,
      // Only an approval stage has approvers, SLA and return settings.
      selectedNodeLabel:
        selectedNode?.type === 'userTask'
          ? selectedNode.data.label || selectedNode.id
          : null,
      tab: workspaceTab,
    });
  }

  function changeWorkspaceTab(next: WorkspaceTabKey): void {
    setWorkspaceTab(next);

    const params = new URLSearchParams(
      router.searchParams?.() ?? defaultBrowserSearchParams(),
    );

    params.set(WORKSPACE_TAB_QUERY_PARAM, next);
    router.replace(`${router.pathname ?? ''}?${params.toString()}`);
  }

  function goToWorkspaceIssue(issue: WorkspaceIssue): void {
    changeWorkspaceTab(issue.tab);
  }

  /** 版本紀錄 → 用這版取代草稿: the workspace takes that version's content. */
  function replaceDraftWithVersion(
    version: ApprovalTemplateVersionRecord,
  ): void {
    setWorkflowDefinition(
      relayoutLegacyWorkflowDefinition(
        normalizeDesignerWorkflowDefinition(version.workflowDefinition),
      ),
    );
    setFormDefinitionVersionId(version.formDefinitionVersionId);
    setInitiatorPolicyCel(version.initiatorPolicyCel);
    setLaunchMode(readLaunchMode(version.launchMode));
    setInitiatorPolicyDraftOverride(null);
    setInitiatorPolicyModeDraft(null);
    setSelectedEdgeIds([]);
    setSelectedNodeId(null);
    setAppliedFormDraft(null);
    setFormDraft(null);
    setFormEditBlockedMessage(null);
  }

  async function applyFormEdit(): Promise<void> {
    if (formDraft === null) {
      setFormEditOpen(false);

      return;
    }

    const nextDraft = formDraft;

    setFormEditChecking(true);

    try {
      const blockedMessage = await readFormEditBlockedMessage(
        webhookFormSchema?.fields.map((field) => field.fieldKey) ?? [],
        nextDraft.schema.fields.map((field) => field.fieldKey),
      );

      if (blockedMessage !== null) {
        setFormEditBlockedMessage(blockedMessage);

        return;
      }

      setFormEditBlockedMessage(null);
      setAppliedFormDraft(nextDraft);
      controller.replaceState((current) => ({
        ...current,
        formSchema: nextDraft.schema,
      }));
      setFormEditOpen(false);
    } finally {
      setFormEditChecking(false);
    }
  }

  function handleNodeChanges(
    changes: Parameters<typeof applyNodeChanges>[0],
  ): void {
    const nextFlowNodes = applyNodeChanges(changes, flowNodes);

    setWorkflowDefinition((currentDefinition) => ({
      ...currentDefinition,
      nodes: currentDefinition.nodes.map((node) => {
        const flowNode = nextFlowNodes.find(
          (candidate) => candidate.id === node.id,
        );

        return flowNode ? { ...node, position: flowNode.position } : node;
      }),
    }));
  }

  function handleConnect(connection: Connection): void {
    if (
      !isWorkflowConnectionValid(connection, workflowDefinition.nodes) ||
      !connection.source ||
      !connection.target
    ) {
      return;
    }

    controller.dispatch({
      source: connection.source,
      target: connection.target,
      type: 'connectEdge',
    });
  }

  function handleEdgeClick(event: ReactMouseEvent, edge: FlowEdge): void {
    event.stopPropagation();

    setSelectedEdgeIds((currentEdgeIds) =>
      event.shiftKey || event.metaKey || event.ctrlKey
        ? toggleSelectedEdgeId(currentEdgeIds, edge.id)
        : [edge.id],
    );
    setSelectedNodeId(null);
    setInspectorOpen(true);
  }

  function closeEdgeSettingsModal(): void {
    setEditingEdgeId(null);
  }

  function addWorkflowNode(type: FlowInsertNodeType): void {
    // The reducer derives the insertion anchor from the current selection and
    // flags `effects.layout`, so the controller re-runs dagre + viewport.
    const { error: refusal } = controller.dispatch({
      nodeType: type,
      type: 'addNode',
    });

    if (refusal) {
      Message.warning(refusal);
    }
  }

  function updateSelectedNodeLabel(label: string): void {
    if (!selectedNode) {
      return;
    }

    controller.dispatch({ label, nodeId: selectedNode.id, type: 'renameNode' });
  }

  function updateUserTaskResolver(approverResolver: ApproverResolver): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    const nodeId = selectedNode.id;
    const decisionPolicy = selectedNode.data.decisionPolicy;

    controller.dispatch({
      approverResolver,
      nodeId,
      type: 'setUserTaskApprover',
    });

    // `applySetUserTaskApprover` (libs/shared/workflow-command.ts) decides
    // whether the policy survives the new approver set, so that the assistant
    // gets the same answer as this form. All that is left here is explaining a
    // drop the author would otherwise have to notice on their own: the reducer
    // has no way to talk to them.
    //
    // Any approver change re-decides the question, so retire the previous
    // answer before working out the new one.
    setPolicyNotice(null);

    if (
      isOrgManagerChainDecisionPolicyInvalid(approverResolver, decisionPolicy)
    ) {
      setPolicyNotice({
        message: '主管鏈會依序加入多位主管，簽核方式已改為「依序簽核」。',
        nodeId,
        policyType: 'SEQUENTIAL',
      });

      return;
    }

    if (!isDecisionPolicyUnsatisfiable(decisionPolicy, approverResolver)) {
      return;
    }

    setPolicyNotice({
      message:
        `簽核者已變更為 ${readDesignTimeApproverCount(approverResolver)} 位，` +
        `不足原本設定的 ${decisionPolicy?.type === 'QUORUM' ? decisionPolicy.threshold : 0} 位門檻，` +
        '簽核政策已重設為單人簽核，請重新設定。',
      nodeId,
      policyType: 'SINGLE',
    });
  }

  function updateUserTaskAllowReturn(allowReturn: boolean): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      allowReturn,
      nodeId: selectedNode.id,
      type: 'setUserTaskAllowReturn',
    });
  }

  function updateUserTaskReturnAllowedTargets(
    choice: ReturnTargetChoice,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      allowedTargets: choice === 'LAST_APPROVED' ? 'PREVIOUS' : choice,
      nodeId: selectedNode.id,
      returnToLastApprovedStage: choice === 'LAST_APPROVED',
      type: 'setUserTaskReturnAllowedTargets',
    });
  }

  function updateUserTaskReturnResubmitStrategy(
    resubmitStrategy: ReturnResubmitStrategy,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      nodeId: selectedNode.id,
      resubmitStrategy,
      type: 'setUserTaskReturnResubmitStrategy',
    });
  }

  function updateUserTaskReturnRequireComment(requireComment: boolean): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      nodeId: selectedNode.id,
      requireComment,
      type: 'setUserTaskReturnRequireComment',
    });
  }

  function updateUserTaskRequireApprovalComment(
    requireApprovalComment: boolean,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      nodeId: selectedNode.id,
      requireApprovalComment,
      type: 'setUserTaskRequireApprovalComment',
    });
  }

  function updateUserTaskSla(sla: SlaConfig | null): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      nodeId: selectedNode.id,
      sla,
      type: 'setUserTaskSla',
    });
  }

  function updateUserTaskExcludeInitiator(
    excludeInitiator: ExcludeInitiatorConfig | null,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      excludeInitiator,
      nodeId: selectedNode.id,
      type: 'setUserTaskExcludeInitiator',
    });
  }

  function updateUserTaskExcludeNodeActors(
    excludeNodeActors: ExcludeNodeActorsConfig | null,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      excludeNodeActors,
      nodeId: selectedNode.id,
      type: 'setUserTaskExcludeNodeActors',
    });
  }

  function updateUserTaskExcludeFormMembers(
    excludeFormMembers: ExcludeFormMembersConfig | null,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      excludeFormMembers,
      nodeId: selectedNode.id,
      type: 'setUserTaskExcludeFormMembers',
    });
  }

  function updateUserTaskDecisionPolicy(decisionPolicy: DecisionPolicy): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    // The author has answered the notice by setting a policy themselves.
    setPolicyNotice(null);

    // Every `BPMFormField` that writes a `QUORUM` policy — the threshold
    // input, and the `quorumThresholdType` switch which carries the existing
    // `threshold` across unchanged when only the type toggles — funnels
    // through this one function. Re-sanitising `threshold` here, rather than
    // trusting each call site to have clamped it against the *new*
    // `thresholdType`, is what stops a `COUNT` value entered while
    // unbounded (e.g. 500) from surviving a switch to `PERCENTAGE` and
    // becoming an unreachable engine threshold; it also means a future
    // caller of this function does not need to remember to clamp on its own.
    const sanitisedDecisionPolicy: DecisionPolicy =
      decisionPolicy.type === 'QUORUM'
        ? {
            ...decisionPolicy,
            threshold: composeQuorumThreshold(
              decisionPolicy.threshold,
              decisionPolicy.thresholdType,
            ),
          }
        : decisionPolicy;

    controller.dispatch({
      decisionPolicy: sanitisedDecisionPolicy,
      nodeId: selectedNode.id,
      type: 'setUserTaskDecisionPolicy',
    });
  }

  function updateUserTaskOptions(
    options: Readonly<{
      allowAddSigner?: boolean;
      allowReject?: boolean;
      allowTransfer?: boolean;
    }>,
  ): void {
    if (!selectedNode || selectedNode.type !== 'userTask') {
      return;
    }

    controller.dispatch({
      ...options,
      nodeId: selectedNode.id,
      type: 'setUserTaskOptions',
    });
  }

  function updateServiceAction(action: ServiceAction): void {
    if (!selectedNode || selectedNode.type !== 'serviceTask') {
      return;
    }

    controller.dispatch({
      action,
      nodeId: selectedNode.id,
      type: 'setServiceAction',
    });
  }

  function updateInitiatorPolicyDraft(draft: InitiatorPolicyDraft): void {
    setInitiatorPolicyDraftOverride(
      draft.mode === 'ALL' || draft.mode === 'CUSTOM' ? null : draft,
    );
    setInitiatorPolicyModeDraft(
      draft.mode === 'ALL' || draft.mode === 'CUSTOM' ? null : draft.mode,
    );
    setInitiatorPolicyCel(readInitiatorPolicyCel(draft, orgUnits));
  }

  /** A 誰可以發起 card was picked. */
  function chooseInitiatorPolicy(choice: InitiatorChoice): void {
    // 主管只從這些組織找 reads the organizations of 指定組織 / 指定職位, so it
    // goes when the policy stops naming any.
    if (
      (choice === 'ALL' || choice === 'CUSTOM') &&
      readScopeManagersToInitiatorPolicyOrgUnits(workflowDefinition)
    ) {
      updateWorkflowDefinitionDirectly((definition) =>
        withScopeManagersToInitiatorPolicyOrgUnits(definition, false),
      );
    }

    if (choice === 'CUSTOM') {
      setInitiatorPolicyModeDraft(null);
      setInitiatorPolicyDraftOverride(null);
      setInitiatorPolicyCustomDraft(true);

      return;
    }

    setInitiatorPolicyCustomDraft(false);

    if (choice === 'ALL') {
      setInitiatorPolicyModeDraft(null);
      setInitiatorPolicyDraftOverride(null);
      setInitiatorPolicyCel(null);

      return;
    }

    const base = readDefaultInitiatorPolicyDraft(choice);
    // 指定組織 → 指定職位 keeps the first organization already picked.
    const next: InitiatorPolicyDraft =
      choice === 'ORG_UNIT_POSITION' && initiatorPolicyDraft.mode === 'ORG_UNIT'
        ? { ...base, orgUnitIds: initiatorPolicyDraft.orgUnitIds.slice(0, 1) }
        : choice === 'ORG_UNIT' &&
            initiatorPolicyDraft.mode === 'ORG_UNIT_POSITION'
          ? { ...base, orgUnitIds: initiatorPolicyDraft.orgUnitIds }
          : base;

    setInitiatorPolicyModeDraft(choice);
    setInitiatorPolicyDraftOverride(next);
    setInitiatorPolicyCel(readInitiatorPolicyCel(next, orgUnits));
  }

  /** 進階 › 改用其他已發布的表單版本: bind the picked version, reload the form. */
  function rebindFormVersion(versionId: string | null): void {
    if (formVersionBindingLocked || versionId === formDefinitionVersionId) {
      return;
    }

    if (
      formDraftDirty &&
      !window.confirm(
        '表單有尚未儲存的修改，改用其他表單版本會捨棄這些修改，確定嗎？',
      )
    ) {
      return;
    }

    setFormDefinitionVersionId(versionId);
    setAppliedFormDraft(null);
    setFormDraft(null);
    setFormEditBlockedMessage(null);
  }

  function changeFormBinding(choice: 'OTHER' | 'OWN'): void {
    setFormBindingChoice(choice);

    if (choice === 'OWN') {
      rebindFormVersion(ownFormVersionIdRef.current);
    }
  }

  function updateSelectedNodeTriggerMode(
    triggerMode: WorkflowNodeTriggerMode,
  ): void {
    if (!selectedNode || selectedNode.type === 'startEvent') {
      return;
    }

    controller.dispatch({
      nodeId: selectedNode.id,
      triggerMode,
      type: 'setNodeTriggerMode',
    });
  }

  function updateSelectedEdgeDefault(edgeId: string, checked: boolean): void {
    controller.dispatch({ edgeId, isDefault: checked, type: 'setEdgeDefault' });
  }

  function updateSelectedEdgeConditionState({
    edgeId,
    fieldKey,
    operator,
    value,
  }: {
    readonly edgeId: string;
    readonly fieldKey?: string | null;
    readonly operator?: WorkflowEdgeConditionOperator | null;
    readonly value?: string | null;
  }): void {
    // The reducer compiles the condition against the synced `formSchema`.
    controller.dispatch({
      edgeId,
      fieldKey,
      operator,
      type: 'setEdgeCondition',
      value,
      valueOptions: orgUnits.map(({ id, name }) => ({ id, name })),
    });
  }

  function applyAutoLayout(): void {
    controller.dispatch({ type: 'autoLayout' });
  }

  if (!embedded) {
    return renderWorkspace();
  }

  return (
    <>
      <style>{SIDE_PANEL_GLOBAL_STYLE}</style>

      <SectionGroup>
        <Section>
          <div style={WORKSPACE_STYLE}>
            {error ? (
              <Typography
                color="text-error"
                style={PUBLISH_ERROR_STYLE}
                variant="body"
              >
                {error}
              </Typography>
            ) : null}
            {defaultValueNotices.map((notice): ReactElement => (
              <Typography
                color="text-warning"
                key={`${notice.fieldKey}:${notice.status}`}
                variant="body"
              >
                {readPublishDefaultValueNoticeMessage(notice)}
              </Typography>
            ))}
            {/* Scoped to its node, and dropped as soon as that node carries
                  a policy again — the assistant can set one through the
                  toolset without going through `updateUserTaskDecisionPolicy`,
                  and a notice saying the policy was reset while the panel
                  shows a quorum is worse than no notice at all. */}
            {policyNotice &&
            policyNotice.nodeId === selectedNode?.id &&
            selectedNode.type === 'userTask' &&
            (selectedNode.data.decisionPolicy?.type ?? 'SINGLE') ===
              policyNotice.policyType ? (
              <Typography color="text-warning" variant="body">
                {policyNotice.message}
              </Typography>
            ) : null}
            {workflowIssue ? (
              <Typography color="text-error" variant="body">
                {workflowIssue}
              </Typography>
            ) : null}
            {initiatorPolicyIssue ? (
              <Typography color="text-error" variant="body">
                {initiatorPolicyIssue}
              </Typography>
            ) : null}
            {!workflowIssue && publishIssue ? (
              <Typography color="text-error" variant="body">
                發布前需修正：{publishIssue}
              </Typography>
            ) : null}
            {!embedded ? (
              <div style={FORM_STACK_STYLE}>
                <BPMFormField
                  hintText={
                    formVersionBindingLocked
                      ? '已設定條件分流條件。請先移除所有條件，才能更換綁定表單版本。'
                      : undefined
                  }
                  label="綁定表單版本"
                  name="formDefinitionVersionId"
                  required
                >
                  <div style={FORM_BIND_ROW_STYLE}>
                    <div style={FORM_BIND_FIELD_STYLE}>
                      <AutoComplete
                        asyncData
                        disabled={loading || formVersionBindingLocked}
                        disabledOptionsFilter
                        emptyText="沒有符合的已發布表單版本"
                        isForceClearable={
                          Boolean(formDefinitionVersionId) &&
                          !formVersionBindingLocked
                        }
                        loading={formVersionLoading}
                        loadingText="搜尋表單版本中..."
                        mode="single"
                        onChange={(option): void => {
                          if (!formVersionBindingLocked) {
                            setFormDefinitionVersionId(option?.id ?? null);
                          }
                        }}
                        onClear={(): void => {
                          if (!formVersionBindingLocked) {
                            setFormDefinitionVersionId(null);
                          }
                        }}
                        onSearch={stableSearchFormVersions}
                        onVisibilityChange={(open): void => {
                          if (open && !formVersionBindingLocked) {
                            void handleSearchFormVersions('');
                          }
                        }}
                        options={[...visibleFormVersionOptions]}
                        placeholder="選擇已發布表單版本"
                        searchDebounceTime={300}
                        value={selectedFormVersionOption}
                      />
                    </div>
                    <Button
                      disabled={loading}
                      onClick={(): void => {
                        void openFormEditDrawer();
                      }}
                      style={FORM_BIND_BUTTON_STYLE}
                      variant="base-secondary"
                    >
                      編輯表單
                    </Button>
                  </div>
                </BPMFormField>
              </div>
            ) : null}
            {renderFlowEditor()}
          </div>
        </Section>
      </SectionGroup>
      {renderEdgeSettingsModal(editingEdge)}
      {!embedded ? (
        <DialectUpgradeModal
          draft={{
            formDefinitionVersionId,
            initiatorPolicyCel,
            workflowDefinition,
          }}
          onCancel={(): void => setDialectUpgradeOpen(false)}
          onConfirm={(): void => {
            setDialectUpgradeOpen(false);
            updateWorkflowDefinitionDirectly((definition) => ({
              ...definition,
              expressionDialect: 'cel-v2',
            }));
          }}
          open={dialectUpgradeOpen}
        />
      ) : null}
      <FieldAccessMatrixDrawer
        definition={workflowDefinition}
        expressionReferences={expressionFieldReferences}
        formSchema={webhookFormSchema}
        language={language}
        onApply={(entries): string | null =>
          controller.dispatch({ entries, type: 'setFieldAccessMatrix' }).error
        }
        onClose={(): void => setFieldAccessMatrixOpen(false)}
        open={fieldAccessMatrixOpen}
      />
      {showAiAssistant && aiAssistantAvailable ? (
        <WorkflowChatDrawer
          controller={controller}
          onClose={(): void => setChatOpen(false)}
          open={chatOpen}
        />
      ) : null}
      {!embedded ? (
        <Drawer
          className={BPM_FIT_DRAWER_CLASS_NAME}
          headerTitle="編輯表單"
          isHeaderDisplay
          onClose={discardFormEdit}
          open={formEditOpen}
          size="wide"
        >
          <div style={FORM_EDIT_DRAWER_BODY_STYLE}>
            <div style={FORM_EDIT_DRAWER_CONTENT_STYLE}>
              {formDraftLoading ? (
                <Typography color="text-neutral" variant="body">
                  載入中…
                </Typography>
              ) : (
                <FormBuilderView
                  formDefinitionId={
                    selectedFormVersionOption?.formDefinitionId ?? null
                  }
                  onChange={(next): void => {
                    setFormDraft(next);
                  }}
                  templateId={templateId ?? null}
                  value={
                    formDraft ?? {
                      schema: FORM_EDIT_EMPTY_SCHEMA,
                      uiSchema: FORM_EDIT_EMPTY_UI_SCHEMA,
                    }
                  }
                />
              )}
            </div>
            {formEditBlockedMessage ? (
              <BPMInlineMessage
                content={formEditBlockedMessage}
                severity="error"
              />
            ) : null}
            <div style={FORM_EDIT_DRAWER_FOOTER_STYLE}>
              <Button
                disabled={formDraftLoading || formEditChecking}
                loading={formEditChecking}
                onClick={(): void => {
                  void applyFormEdit();
                }}
                variant="base-primary"
              >
                套用
              </Button>
              <Button
                disabled={formEditChecking}
                onClick={discardFormEdit}
                variant="base-secondary"
              >
                取消
              </Button>
            </div>
          </div>
        </Drawer>
      ) : null}
    </>
  );

  function renderPageHeader(): ReactElement {
    const statusLine = readWorkspaceStatusLine({
      hasPublishedVersion: Boolean(record?.template.currentVersionId),
      hasUnpublishedChanges: Boolean(draft) || hasPendingSave,
      publishedVersion: publishedVersion?.version ?? null,
      saveState: workspaceSaveState,
    });
    return (
      <PageHeader>
        <Breadcrumb
          items={[
            { href: routes.templates(), name: '簽核模板' },
            { current: true, name: record?.template.name ?? '流程設計器' },
          ]}
        />
        <ContentHeader
          description={statusLine}
          onBackClick={handleBackToTemplates}
          title={record?.template.name ?? '流程設計器'}
        >
          <Button
            aria-label="版本紀錄"
            disabled={loading}
            icon={ClockIcon}
            iconType="icon-only"
            onClick={(): void => setVersionsOpen(true)}
            title="版本紀錄"
            variant="base-secondary"
          />
          {showAiAssistant && assistantDoneNote ? (
            <Badge text={assistantDoneNote} variant="dot-success" />
          ) : null}
          <Button
            disabled={publishButtonDisabled}
            onClick={requestPublish}
            variant="base-primary"
          >
            {publishButtonText}
          </Button>
        </ContentHeader>
      </PageHeader>
    );
  }

  function renderWorkspace(): ReactElement {
    const issueCounts = countWorkspaceIssuesByTab(workspaceIssues);
    const errorCounts = countWorkspaceErrorsByTab(workspaceIssues);

    return (
      <div
        style={{
          ...WORKSPACE_PAGE_STYLE,
          paddingInlineEnd: assistantPinnedWidth || undefined,
        }}
      >
        <style>{SIDE_PANEL_GLOBAL_STYLE}</style>
        {renderPageHeader()}
        {showAiAssistant ? (
          // Bottom-right, off the header: the header keeps one primary action
          // (發布), and the assistant stays one click away on every tab.
          <FloatingButton
            aria-pressed={chatOpen}
            autoHideWhenOpen
            disabled={!aiAssistantAvailable}
            icon={assistantRunning ? StarFilledIcon : StarOutlineIcon}
            iconType="leading"
            onClick={(): void => setChatOpen((current) => !current)}
            open={chatOpen}
            title={
              !aiAssistantAvailable
                ? '尚未設定 AI 模型，請洽系統管理員'
                : assistantRunning
                  ? 'AI 助理 · 執行中（⌘J）'
                  : 'AI 助理（⌘J）'
            }
          >
            {assistantRunning ? 'AI 助理 · 執行中' : 'AI 助理'}
          </FloatingButton>
        ) : null}
        <Tab
          activeKey={workspaceTab}
          style={TAB_SCROLL_STYLE}
          onChange={(key): void => {
            if (isWorkspaceTabKey(key)) {
              changeWorkspaceTab(key);
            }
          }}
        >
          {WORKSPACE_TABS.map((tab) => (
            <TabItem
              badgeCount={issueCounts[tab.key] || undefined}
              error={
                errorCounts[tab.key] > 0 ||
                (publishRefused && issueCounts[tab.key] > 0)
              }
              key={tab.key}
            >
              {tab.label}
            </TabItem>
          ))}
        </Tab>
        <div
          style={
            showAiAssistant
              ? WORKSPACE_BODY_WITH_FAB_STYLE
              : WORKSPACE_BODY_STYLE
          }
        >
          {assistantRunning ? (
            <div style={ASSISTANT_BANNER_STYLE}>
              <BPMInlineMessage
                content={`AI 正在編輯「${
                  WORKSPACE_TABS.find((tab) => tab.key === workspaceTab)
                    ?.label ?? ''
                }」`}
                severity="info"
              />
              <Typography
                color="text-neutral"
                style={{ flex: 1 }}
                variant="caption"
              >
                你仍可操作，動到 AI 正在改的地方時它會先停下
              </Typography>
              <Button
                onClick={(): void => assistantStopRef.current?.()}
                size="sub"
                variant="base-secondary"
              >
                停止
              </Button>
            </div>
          ) : null}
          {renderWorkspaceMessages()}
          {workspaceTab === 'basics' ? renderBasicsTab() : null}
          {workspaceTab === 'form' ? renderFormTab() : null}
          {workspaceTab === 'flow' ? (
            <div style={WORKSPACE_GUTTER_STYLE}>{renderFlowEditor()}</div>
          ) : null}
          {workspaceTab === 'access' ? renderAccessTab() : null}
          {workspaceTab === 'publish' ? renderPublishTab() : null}
        </div>
        {renderEdgeSettingsModal(editingEdge)}
        <DialectUpgradeModal
          draft={{
            formDefinitionVersionId,
            initiatorPolicyCel,
            workflowDefinition,
          }}
          onCancel={(): void => setDialectUpgradeOpen(false)}
          onConfirm={(): void => {
            setDialectUpgradeOpen(false);
            updateWorkflowDefinitionDirectly((definition) => ({
              ...definition,
              expressionDialect: 'cel-v2',
            }));
          }}
          open={dialectUpgradeOpen}
        />
        <FieldAccessMatrixDrawer
          definition={workflowDefinition}
          expressionReferences={expressionFieldReferences}
          formSchema={webhookFormSchema}
          language={language}
          onApply={(entries): string | null =>
            controller.dispatch({ entries, type: 'setFieldAccessMatrix' }).error
          }
          onClose={(): void => setFieldAccessMatrixOpen(false)}
          open={fieldAccessMatrixOpen}
        />
        {showAiAssistant && aiAssistantAvailable && templateId ? (
          <WorkspaceAssistantPanel<AttributionSnapshot>
            confirmAction={confirmAssistantAction}
            confirmFormDeletion={(fieldKey): Promise<WorkspaceToolOutcome> =>
              runAssistantFormTool(
                'delete_form_field',
                { fieldKey },
                new Set([fieldKey]),
              )
            }
            contextChip={readAssistantChip()}
            isNewTemplate={
              readAssistantIsBlank() && readAssistantOverlay() === 'none'
            }
            contextLabel={readAssistantContextLabel()}
            contextKey={[
              workspaceTab,
              workspaceTab === 'flow' ? (selectedNode?.id ?? '') : '',
              workspaceTab === 'form' ? (formSelectedFieldKey ?? '') : '',
              readAssistantOverlay(),
            ].join(':')}
            contextLine={readAssistantContextCaption()}
            captureCheckpoint={captureAssistantCheckpoint}
            createCheckpoint={createAssistantCheckpoint}
            describeChanges={describeAttributionKeys}
            diffCheckpoints={diffAttributionSnapshots}
            execute={executeWorkspaceTool}
            getScreenContext={readAssistantScreenContext}
            onClose={(): void => {
              setChatOpen(false);
              setAssistantBaselineNodes(null);
              setAssistantBaselineFields(null);
              setAssistantBaselineAccess(null);
            }}
            onDryRun={
              showDryRun && !workflowIssue && !initiatorPolicyIssue
                ? openDryRunModal
                : undefined
            }
            links={readAssistantLinks()}
            onDismissAction={(confirmation): void => {
              if (confirmation.kind === 'apply-field-access') {
                pendingAccessInputRef.current = null;
                setAccessPreviewCells([]);
              }
            }}
            onLayoutChange={setAssistantPinnedWidth}
            onNavigate={(link): void => {
              const tab = link.href.replace('#workspace-tab:', '');

              if (link.href.startsWith('#workspace-tab:')) {
                if (isWorkspaceTabKey(tab)) {
                  changeWorkspaceTab(tab);
                }

                return;
              }

              router.push(link.href);
            }}
            onRunningChange={setAssistantRunning}
            onShowTab={changeWorkspaceTab}
            onTurnComplete={(changedCount): void => {
              if (!chatOpen && changedCount > 0) {
                setAssistantDoneNote(`完成 ${changedCount} 項`);
              }
            }}
            open={chatOpen}
            placeholder={readAssistantComposerPlaceholder()}
            quickOptions={readAssistantQuickOptions()}
            onUndoableChange={setAssistantUndoable}
            overlayCheckpoint={overlayAttributionKeys}
            undoChanges={undoAssistantChanges}
            undoRef={assistantUndoRef}
            stopRef={assistantStopRef}
            templateId={templateId}
          />
        ) : null}
        <TemplateVersionsDrawer
          draftContent={draftContent}
          onClose={(): void => setVersionsOpen(false)}
          onReplaceDraft={replaceDraftWithVersion}
          open={versionsOpen}
          record={record}
        />
      </div>
    );
  }

  function renderWorkspaceMessages(): ReactElement | null {
    // Why save or publish is disabled, said above the tab that can fix it
    // and on 檢查與發布. Elsewhere it could not be acted on, and the tab's
    // badge and the header's 「有問題，暫未儲存」 already point to it.
    const blockingIssueTab: WorkspaceTabKey = workflowIssue ? 'flow' : 'basics';
    const blockingIssue =
      workspaceTab === blockingIssueTab || workspaceTab === 'publish'
        ? (workflowIssue ?? initiatorPolicyIssue)
        : null;
    // Things not filled in yet are listed on 檢查與發布, not above every tab.
    const pendingPublishIssue = publishIssue;
    const messages = [
      ...(blockingIssue
        ? [
            {
              key: 'blocking',
              // An initiator choice not finished yet is not an error until
              // publish is refused; autosave simply waits for it.
              severity:
                !workflowIssue && !publishRefused
                  ? ('info' as const)
                  : ('error' as const),
              text:
                !workflowIssue && !publishRefused
                  ? `尚未完成：${blockingIssue}完成後會自動儲存。`
                  : blockingIssue,
            },
          ]
        : []),
      ...(!(workflowIssue ?? initiatorPolicyIssue) && pendingPublishIssue
        ? [
            {
              key: 'publish',
              severity: 'warning' as const,
              text: `發布前需修正：${pendingPublishIssue}`,
            },
          ]
        : []),
      ...(error
        ? [{ key: 'error', severity: 'error' as const, text: error }]
        : []),
      ...defaultValueNotices.map((notice) => ({
        key: `${notice.fieldKey}:${notice.status}`,
        severity: 'warning' as const,
        text: readPublishDefaultValueNoticeMessage(notice),
      })),
      ...(policyNotice &&
      policyNotice.nodeId === selectedNode?.id &&
      selectedNode.type === 'userTask' &&
      (selectedNode.data.decisionPolicy?.type ?? 'SINGLE') ===
        policyNotice.policyType
        ? [
            {
              key: 'policy',
              severity: 'warning' as const,
              text: policyNotice.message,
            },
          ]
        : []),
    ];

    if (messages.length === 0) {
      return null;
    }

    return (
      <div
        className={messageStyles.messages}
        style={{ ...FORM_STACK_STYLE, ...WORKSPACE_GUTTER_STYLE }}
      >
        {messages.map((message): ReactElement => (
          <BPMInlineMessage
            content={message.text}
            key={message.key}
            severity={message.severity}
          />
        ))}
      </div>
    );
  }

  function renderBasicsTab(): ReactElement {
    return (
      <BasicsTab
        advanced={{
          dialect: expressionDialect,
          disabled: loading || saving,
          formBinding: formBindingChoice,
          formVersionLoading,
          formVersionLocked: formVersionBindingLocked,
          formVersionOptions: visibleFormVersionOptions,
          onFormBindingChange: changeFormBinding,
          onFormVersionChange: (option): void =>
            rebindFormVersion(option?.id ?? null),
          onFormVersionSearch: (searchText): void => {
            void handleSearchFormVersions(searchText);
          },
          onUpgradeDialect: (): void => setDialectUpgradeOpen(true),
          selectedFormVersion: selectedFormVersionOption,
        }}
        info={templateInfo}
        initiator={{
          cel: initiatorPolicyCel,
          dialect: expressionDialect,
          draft: initiatorPolicyDraft,
          formDefinitionVersionId,
          memberships,
          onCelChange: setInitiatorPolicyCel,
          onChange: updateInitiatorPolicyDraft,
          onChoose: chooseInitiatorPolicy,
          orgUnits,
          positions,
          scope: {
            checked: readScopeManagersToInitiatorPolicyOrgUnits(
              workflowDefinition,
            ),
            hostEnabled: initiatorOrgUnitScopeEnabled,
            onChange: (enabled): void =>
              updateWorkflowDefinitionDirectly((definition) =>
                withScopeManagersToInitiatorPolicyOrgUnits(definition, enabled),
              ),
          },
          today: organizationToday,
        }}
        launchMode={launchMode}
        onLaunchModeChange={setLaunchMode}
        initiatorRecall={{
          allowed: readAllowInitiatorRecall(workflowDefinition),
          disabled: loading || saving,
          onChange: (allowed): void =>
            updateWorkflowDefinitionDirectly((definition) =>
              withAllowInitiatorRecall(definition, allowed),
            ),
        }}
        supplementAttachments={{
          disabled: loading || saving,
          onChange: (policy): void =>
            updateWorkflowDefinitionDirectly((definition) =>
              withSupplementAttachmentsPolicy(definition, policy),
            ),
          policy: readSupplementAttachmentsPolicy(workflowDefinition),
          positions,
        }}
        template={record?.template ?? null}
        viewerGrants={{
          orgUnits,
          positions,
          templateId: embedded ? null : (templateId ?? null),
        }}
      />
    );
  }

  function renderFormTab(): ReactElement {
    return (
      <Section
        contentHeader={
          <ContentHeader
            description={
              selectedFormVersionOption
                ? `${selectedFormVersionOption.formName} · 變更會自動儲存`
                : '這個模板還沒有表單，新增欄位後儲存即可建立'
            }
            title="申請表單"
          />
        }
      >
        <div style={FORM_STACK_STYLE}>
          {formEditBlockedMessage ? (
            <BPMInlineMessage
              content={formEditBlockedMessage}
              severity="error"
            />
          ) : null}
          {formDraftLoading || formDraft === null ? (
            <Typography color="text-neutral" variant="body">
              載入中…
            </Typography>
          ) : (
            <FormBuilderView
              aiChangedFieldKeys={assistantChangedFieldKeys}
              formDefinitionId={
                selectedFormVersionOption?.formDefinitionId ?? null
              }
              key={formBuilderKey}
              onChange={changeInlineFormDraft}
              onSelectedFieldKeyChange={setFormSelectedFieldKey}
              onViewModeChange={setFormViewMode}
              selectedFieldKey={formSelectedFieldKey}
              templateId={templateId ?? null}
              value={formDraft}
              viewMode={formViewMode}
            />
          )}
        </div>
      </Section>
    );
  }

  function renderAccessTab(): ReactElement {
    if (webhookFormSchema === null) {
      return (
        <Section>
          <Typography color="text-neutral" variant="body">
            {FIELD_ACCESS_NO_FORM_REASON}
          </Typography>
        </Section>
      );
    }

    return (
      <Section
        contentHeader={
          <ContentHeader
            title="欄位權限"
          />
        }
      >
        <FieldAccessMatrixDrawer
          aiChangedCells={assistantChangedAccessCells}
          definition={workflowDefinition}
          expressionReferences={expressionFieldReferences}
          formSchema={webhookFormSchema}
          language={language}
          onApply={(entries): string | null =>
            controller.dispatch({ entries, type: 'setFieldAccessMatrix' }).error
          }
          onClose={(): void => undefined}
          open
          presentation="inline"
          previewCells={accessPreviewCells}
        />
      </Section>
    );
  }

  function renderPublishTab(): ReactElement {
    const dryRunAssigneeDirectory: DryRunAssigneeDirectory = {
      formFields: webhookFormSchema?.fields ?? [],
      memberName: (memberId) => {
        const option = memberOptions.find(
          (candidate) => candidate.memberId === memberId,
        );

        // A member the directory does not know reads as such, not as an id.
        return option === undefined
          ? null
          : option.unresolved
            ? `未知會員（${memberId}）`
            : option.displayName;
      },
      nodes: workflowDefinition.nodes.map((node) => ({
        id: node.id,
        name: node.data.label || node.id,
      })),
      orgUnits,
      positions,
    };
    const dryRunSteps: readonly DryRunStepView[] | null =
      dryRunResult === null
        ? null
        : dryRunResult.steps.map((step) => ({
            description: [
              readWorkflowNodeTypeLabel(step.nodeType),
              ...(step.assigneeMemberId
                ? [
                    `簽核人：${readDryRunAssigneeLabel(
                      step.assigneeMemberId,
                      dryRunAssigneeDirectory,
                    )}`,
                  ]
                : []),
              // An unlabelled edge comes back as its id, and an unconditional
              // one only says so: neither tells the author anything.
              ...(step.edgeLabel &&
              !workflowDefinition.edges.some(
                (edge) => edge.id === step.edgeLabel,
              )
                ? [`走「${step.edgeLabel}」`]
                : []),
              ...(step.edgeReason && step.edgeReason !== '無條件路徑。'
                ? [step.edgeReason]
                : []),
              ...(step.entryCondition
                ? [
                    `進入條件${
                      step.entryConditionMatched ? '符合' : '不符合'
                    }：${step.entryCondition}`,
                  ]
                : []),
              step.message,
              ...(step.status === 'SKIPPED'
                ? []
                : readDryRunWebhookLabels(
                    workflowDefinition,
                    step.nodeId,
                    webhookCatalog,
                  ).map(
                    (webhookLabel) => `將送出 Webhook：${webhookLabel.label}`,
                  )),
            ]
              .map((part) => part.replace(/。$/u, ''))
              .filter((part) => part !== '')
              .join(' · '),
            id: step.id,
            state:
              step.status === 'SKIPPED'
                ? 'skipped'
                : step.status === 'STOPPED'
                  ? 'stopped'
                  : step.status === 'WAITING'
                    ? 'waiting'
                    : 'passed',
            title:
              step.status === 'SKIPPED'
                ? `${step.nodeLabel}（略過）`
                : `${step.nodeLabel} · ${readDryRunStatusLabel(step.status)}`,
          }));

    return (
      <PublishTab
        changes={changeSummary}
        dryRun={
          showDryRun
            ? {
                disabled:
                  loading ||
                  Boolean(workflowIssue) ||
                  Boolean(initiatorPolicyIssue),
                errors: dryRunResult?.errors ?? [],
                failure: dryRunError,
                focusSignal: dryRunFocusSignal,
                formSchema: webhookFormSchema,
                initialInitiator: memberOptions.find(
                  (option) =>
                    option.memberId === DRY_RUN_MEMBER_ID &&
                    !option.unresolved,
                ) ?? {
                  displayName: DRY_RUN_MEMBER_ID,
                  email: '',
                  id: DRY_RUN_MEMBER_ID,
                  memberId: DRY_RUN_MEMBER_ID,
                  name: DRY_RUN_MEMBER_ID,
                },
                onRun: handleDryRun,
                running: dryRunRunning,
                searchMembers: async (query) =>
                  readMemberSelectOptions(await searchMemberOptions(query)),
                steps: dryRunSteps,
                uiSchema:
                  appliedFormDraft?.uiSchema ?? FORM_EDIT_EMPTY_UI_SCHEMA,
                valid: dryRunResult?.valid ?? null,
              }
            : null
        }
        issues={workspaceIssues}
        nextVersion={nextPublishVersion}
        nodeLabels={Object.fromEntries(
          workflowDefinition.nodes.map((node) => [
            node.id,
            node.data.label || node.id,
          ]),
        )}
        onGo={goToWorkspaceIssue}
        onReleaseNoteChange={setReleaseNote}
        publishRefused={publishRefused}
        publishedVersion={publishedVersion?.version ?? null}
        releaseNote={releaseNote}
      />
    );
  }

  function renderFlowEditor(): ReactElement {
    return (
      <div
        ref={flowEditorRef}
        style={inspectorInDrawer ? ONE_COLUMN_STYLE : TWO_COLUMN_STYLE}
      >
        <div
          ref={flowCanvasRef}
          style={
            flowEditorCompact ? FLOW_CANVAS_COMPACT_STYLE : FLOW_CANVAS_STYLE
          }
        >
          <FlowEdgeInsertProvider value={insertNodeOnEdge}>
            <ReactFlow
              connectionMode={ConnectionMode.Strict}
              edges={flowEdges}
              edgeTypes={edgeTypes}
              fitView
              fitViewOptions={FLOW_FIT_VIEW_OPTIONS}
              isValidConnection={(connection): boolean =>
                isWorkflowConnectionValid(connection, workflowDefinition.nodes)
              }
              nodeTypes={nodeTypes}
              nodes={displayedFlowNodes}
              // Touch: a finger on the empty canvas pans it, two fingers
              // pinch to zoom, and a node is dragged by touching it. A wider
              // connection radius makes the small handles easier to hit.
              connectionRadius={coarsePointer ? 40 : 20}
              panOnDrag
              zoomOnDoubleClick
              zoomOnPinch
              deleteKeyCode={null}
              multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
              onConnect={handleConnect}
              onEdgeClick={handleEdgeClick}
              onNodeClick={(_, node): void => {
                setSelectedNodeId(node.id);
                setSelectedEdgeIds([]);
                setInspectorOpen(true);
              }}
              onNodesChange={handleNodeChanges}
              onPaneClick={(): void => {
                setSelectedNodeId(null);
                setSelectedEdgeIds([]);
              }}
              onViewportChange={setFlowViewport}
              viewport={flowViewport}
            >
              <Background />
              <style>{FLOW_CANVAS_GLOBAL_STYLE}</style>
              <Controls>
                {hasDeletableSelection ? (
                  <ControlButton
                    aria-label="刪除選取項目"
                    className="workflow-selection-delete-control"
                    onClick={removeSelectedWorkflowElements}
                    style={SELECTION_DELETE_CONTROL_BUTTON_STYLE}
                    title="刪除選取項目"
                  >
                    <span style={SELECTION_DELETE_CONTROL_ICON_STYLE}>
                      <Icon color="error" icon={TrashIcon} size={16} />
                    </span>
                  </ControlButton>
                ) : null}
              </Controls>
              <Panel position="top-left">
                <div style={BUTTON_ROW_STYLE}>
                  <Dropdown
                    onSelect={(option): void =>
                      addWorkflowNode(option.id as FlowInsertNodeType)
                    }
                    options={FLOW_INSERT_OPTIONS.map((option) => ({
                      ...option,
                    }))}
                    placement="bottom-start"
                  >
                    <Button
                      icon={PlusIcon}
                      iconType="leading"
                      size="sub"
                      variant="base-secondary"
                    >
                      新增關卡
                    </Button>
                  </Dropdown>
                  <Button
                    icon={DotGridIcon}
                    iconType="leading"
                    onClick={applyAutoLayout}
                    size="sub"
                    variant="base-secondary"
                  >
                    自動排版
                  </Button>
                  {showAiAssistant && aiAssistantAvailable ? (
                    <Button
                      disabled={!assistantUndoable}
                      onClick={(): void => assistantUndoRef.current?.()}
                      size="sub"
                      variant="base-secondary"
                    >
                      復原
                    </Button>
                  ) : null}
                  {embedded && showAiAssistant ? (
                    <Button
                      disabled={!aiAssistantAvailable}
                      onClick={(): void => setChatOpen((current) => !current)}
                      size="sub"
                      variant={chatOpen ? 'base-primary' : 'base-secondary'}
                    >
                      {aiAssistantAvailable ? 'AI 助理' : 'AI 助理（未設定）'}
                    </Button>
                  ) : null}
                </div>
              </Panel>
              <Panel position={flowEditorCompact ? 'bottom-center' : 'top-right'}>
                <div
                  style={
                    flowEditorCompact ? BUTTON_ROW_NOWRAP_STYLE : BUTTON_ROW_STYLE
                  }
                >
                  {inspectorInDrawer ? (
                    <Button
                      disabled={!hasInspectorSelection}
                      onClick={(): void => setInspectorOpen(true)}
                      size="sub"
                      variant="base-secondary"
                    >
                      屬性
                    </Button>
                  ) : null}
                  <Button
                    onClick={(): void => changeWorkspaceTab('publish')}
                    size="sub"
                    variant="base-secondary"
                  >
                    待處理問題
                  </Button>
                  {workspaceIssues.length > 0 ? (
                    <Badge count={workspaceIssues.length} variant="count-alert" />
                  ) : null}
                </div>
              </Panel>
              {flowEditorCompact ? null : (
                <MiniMap pannable style={FLOW_MINIMAP_STYLE} zoomable />
              )}
            </ReactFlow>
          </FlowEdgeInsertProvider>
        </div>
        {inspectorInDrawer ? (
          <Drawer
            className={BPM_FIT_DRAWER_CLASS_NAME}
            headerTitle="屬性"
            isHeaderDisplay
            onClose={(): void => setInspectorOpen(false)}
            open={inspectorOpen && hasInspectorSelection}
            size="medium"
          >
            <div className={SIDE_PANEL_CLASS_NAME} style={INSPECTOR_DRAWER_STYLE}>
              {renderInspectorContent()}
            </div>
          </Drawer>
        ) : (
          <div className={SIDE_PANEL_CLASS_NAME} style={INSPECTOR_PANEL_STYLE}>
            {renderInspectorContent()}
          </div>
        )}
      </div>
    );
  }

  function renderInspectorContent(): ReactElement {
    return (
      <>
        {selectedEdges.length > 1
          ? renderSelectedEdgesPanel(selectedEdges)
          : null}
        {selectedEdges.length === 1 && selectedEdge
          ? renderEdgePanel(selectedEdge)
          : null}
        {selectedEdges.length === 0 && selectedNode
          ? renderNodePanel(selectedNode)
          : null}
        {selectedEdges.length === 0 && !selectedNode ? (
          <Typography color="text-neutral" variant="body">
            點選畫布上的關卡或連線，在這裡編輯屬性；連線中間的「＋」可以插入關卡。
          </Typography>
        ) : null}
      </>
    );
  }

  function renderNodePanel(node: WorkflowNode): ReactElement {
    const nodeNames = workflowDefinition.nodes.map((candidate) => ({
      id: candidate.id,
      name: candidate.data.label || candidate.id,
    }));
    const approverSummary =
      node.type === 'serviceTask'
        ? (readNodeApproverLines(
            node,
            memberOptions,
            orgUnits,
            positions,
            webhookFormSchema,
            nodeNames,
          )?.join('、') ?? null)
        : readNodeApproverSummary(
            node,
            memberOptions,
            orgUnits,
            positions,
            webhookFormSchema,
            nodeNames,
          );
    const summary =
      node.type === 'startEvent'
        ? `${readInitiatorPolicySummary(
            initiatorPolicyDraft,
            orgUnits,
            positions,
          )}可以發起，${readLaunchModeOption(launchMode).name}。`
        : readFlowNodeSentence(
            node,
            approverSummary,
            enabledSlaTimeoutActions,
          );
    const fieldCounts =
      node.type === 'userTask' ? readFieldAccessNodeCounts(node) : null;
    const duplicable =
      node.type === 'userTask' ||
      node.type === 'serviceTask' ||
      node.type === 'exclusiveGateway';

    return (
      <div style={FORM_STACK_STYLE}>
        <NodeInspectorHeader
          accessLink={
            fieldCounts
              ? {
                  onOpen: (): void => changeWorkspaceTab('access'),
                  text: `欄位：補填 ${fieldCounts.fill}、隱藏 ${fieldCounts.hidden}`,
                }
              : undefined
          }
          kindLabel={readFlowNodeKindLabel(node.type)}
          name={node.data.label}
          onDelete={
            isWorkflowNodeRemovable(node, workflowDefinition.nodes)
              ? (): void =>
                  void controller.dispatch({
                    nodeId: node.id,
                    type: 'deleteNode',
                  })
              : undefined
          }
          onDuplicate={
            duplicable
              ? (): void =>
                  void controller.dispatch({
                    nodeId: node.id,
                    type: 'duplicateNode',
                  })
              : undefined
          }
          onRename={updateSelectedNodeLabel}
          summary={summary}
        />
        {node.type === 'startEvent' ? (
          <div>
            <Button
              onClick={(): void => changeWorkspaceTab('basics')}
              size="sub"
              variant="base-text-link"
            >
              到「基本設定」修改 →
            </Button>
          </div>
        ) : null}
        {node.type === 'userTask' ? renderUserTaskPanel(node) : null}
        {node.type === 'serviceTask' ? renderServiceTaskPanel(node) : null}
        {node.type === 'exclusiveGateway' ? renderGatewayPanel(node) : null}
        {node.type === 'endEvent' ? renderEndStateField(node) : null}
        {node.type === 'serviceTask' ||
        node.type === 'exclusiveGateway' ||
        node.type === 'parallelGateway' ||
        node.type === 'endEvent'
          ? renderNodeAdvancedAccordion(node)
          : null}
      </div>
    );
  }

  /**
   * 結案結果 only matters when a flow can end in more than one way, so a flow
   * with its one 核准 end keeps an empty panel. An end already set to 拒絕 (by
   * the assistant or an import) always shows it, so it can be set back.
   */
  function renderEndStateField(
    node: Extract<WorkflowNode, { type: 'endEvent' }>,
  ): ReactElement | null {
    const onlyEnd =
      workflowDefinition.nodes.filter(
        (candidate) => candidate.type === 'endEvent',
      ).length < 2;
    const rejected = node.data.endState === 'REJECTED';

    if (onlyEnd && !rejected) {
      return null;
    }

    return (
      <BPMFormField
        hintText={
          onlyEnd
            ? '流程只有這一個結束節點，所有案件都會以拒絕結案。'
            : undefined
        }
        label="結案結果"
        name="endState"
        required
        severity={onlyEnd ? 'warning' : undefined}
      >
        <Select
          clearable={false}
          onChange={(option): void =>
            void controller.dispatch({
              endState: option?.id === 'REJECTED' ? 'REJECTED' : 'APPROVED',
              nodeId: node.id,
              type: 'setEndState',
            })
          }
          options={[...END_STATE_OPTIONS]}
          placeholder="選擇結案結果"
          value={readSelectOption(
            END_STATE_OPTIONS,
            node.data.endState ?? 'APPROVED',
          )}
        />
      </BPMFormField>
    );
  }

  /** Where Email is off on the host, the choice only shows if already used. */
  function renderStageNotificationField(
    node: Extract<WorkflowNode, { type: 'userTask' }>,
  ): ReactElement | null {
    const channels = node.data.notification?.channels;

    if (!emailNotificationsEnabled && !channels?.length) {
      return null;
    }

    const choice = readStageNotificationChoice(channels);

    return (
      <BPMFormField
        hintText={
          !emailNotificationsEnabled && channels?.includes('EMAIL')
            ? EMAIL_HOST_OFF_HINT
            : undefined
        }
        label="通知方式"
        name="stageNotification"
      >
        <Select
          clearable={false}
          onChange={(option): void => {
            const picked = choice.options.find(({ id }) => id === option?.id);

            if (picked && picked.id !== choice.selected.id) {
              controller.dispatch({
                channels: readStageNotificationChannels(picked.id),
                nodeId: node.id,
                type: 'setUserTaskNotificationChannels',
              });
            }
          }}
          options={[...choice.options]}
          placeholder="選擇通知方式"
          value={choice.selected}
        />
      </BPMFormField>
    );
  }

  function renderNodeAdvancedAccordion(
    node: Exclude<WorkflowNode, { type: 'startEvent' | 'userTask' }>,
  ): ReactElement | null {
    if (!hasWorkflowEntryCondition(node) && !hasTriggerModeChoice(node)) {
      return null;
    }

    return (
      <Accordion size="sub" title="進階">
        <div style={FORM_STACK_STYLE}>
          {hasWorkflowEntryCondition(node) ? (
            <div style={FORM_STACK_STYLE}>
              <InspectorSectionTitle info="不符合時略過這一關；留空代表一律執行。">進入條件</InspectorSectionTitle>
              <EntryConditionEditor
                expression={node.data.entryCondition ?? ''}
                formSchema={webhookFormSchema}
                key={node.id}
                onChange={(condition): void =>
                  updateWorkflowDefinitionDirectly((definition) =>
                    setWorkflowNodeEntryCondition(definition, node.id, condition),
                  )
                }
                orgUnits={orgUnits}
                renderExpressionField={(): ReactElement => (
                  <ExpressionField
                    dialect={expressionDialect}
                    evaluable
                    formDefinitionVersionId={formDefinitionVersionId}
                    labelInformationText="不符合時略過這一關；留空代表一律執行。"
                    label="進入條件"
                    name="entryCondition"
                    onChange={(condition): void =>
                      updateWorkflowDefinitionDirectly((definition) =>
                        setWorkflowNodeEntryCondition(
                          definition,
                          node.id,
                          condition,
                        ),
                      )
                    }
                    usagePoint="ENTRY_CONDITION"
                    value={node.data.entryCondition ?? ''}
                  />
                )}
              />
            </div>
          ) : null}
          {renderNodeTriggerModePanel(node)}
        </div>
      </Accordion>
    );
  }

  function renderGatewayPanel(
    node: Extract<WorkflowNode, { type: 'exclusiveGateway' }>,
  ): ReactElement {
    const labelOf = (nodeId: string): string =>
      workflowDefinition.nodes.find((candidate) => candidate.id === nodeId)
        ?.data.label ?? nodeId;
    const outgoing = workflowDefinition.edges.filter(
      (edge) => edge.source === node.id,
    );
    const routes: readonly GatewayRoute[] = outgoing.map(
      (edge): GatewayRoute => ({
        condition: edge.data.isDefault
          ? '其他情況'
          : (readEdgeLabel(edge, workflowDefinition) ?? '尚未設定條件'),
        edgeId: edge.id,
        isDefault: Boolean(edge.data.isDefault),
        targetName: labelOf(edge.target),
      }),
    );
    const addTargets = workflowDefinition.nodes
      .filter(
        (candidate) =>
          candidate.id !== node.id &&
          isWorkflowNodeInputConnectable(candidate) &&
          !outgoing.some((edge) => edge.target === candidate.id),
      )
      .map((candidate) => ({
        id: candidate.id,
        name: candidate.data.label || candidate.id,
      }));

    return (
      <GatewayRouteList
        addTargets={addTargets}
        onAddTarget={(targetId): void =>
          void controller.dispatch({
            source: node.id,
            target: targetId,
            type: 'connectEdge',
          })
        }
        onEdit={(edgeId): void => setEditingEdgeId(edgeId)}
        onMove={moveGatewayRoute}
        routes={routes}
      />
    );
  }

  // The engine takes the first matching outgoing edge in stored order, so
  // moving a route swaps it with its neighbour in the edge list.
  function moveGatewayRoute(edgeId: string, direction: -1 | 1): void {
    updateWorkflowDefinitionDirectly((definition) => {
      const edge = definition.edges.find((candidate) => candidate.id === edgeId);

      if (!edge) {
        return definition;
      }

      const siblings = definition.edges.filter(
        (candidate) => candidate.source === edge.source,
      );
      const neighbour = siblings[siblings.indexOf(edge) + direction];

      return neighbour
        ? {
            ...definition,
            edges: definition.edges.map((candidate) =>
              candidate.id === edge.id
                ? neighbour
                : candidate.id === neighbour.id
                  ? edge
                  : candidate,
            ),
          }
        : definition;
    });
  }

  function insertNodeOnEdge(
    edgeId: string,
    nodeType: FlowInsertNodeType,
  ): void {
    const { error: refusal } = controller.dispatch({
      anchor: { edgeId },
      nodeType,
      type: 'addNode',
    });

    if (refusal) {
      Message.warning(refusal);
    }
  }

  /** 開始關卡 shows who may launch as a summary; it is edited in 基本設定. */
  function renderStartEventPanel(): ReactElement {
    return (
      <div style={FORM_STACK_STYLE}>
        <Typography color="text-neutral" variant="body">
          誰可以發起：
          {readInitiatorPolicySummary(
            initiatorPolicyDraft,
            orgUnits,
            positions,
          )}
        </Typography>
        <div>
          <Button
            onClick={(): void => changeWorkspaceTab('basics')}
            size="sub"
            variant="base-secondary"
          >
            到基本設定修改
          </Button>
        </div>
      </div>
    );
  }

  /** Only a node that several paths lead into has anything to choose here. */
  function hasTriggerModeChoice(node: WorkflowNode): boolean {
    return (
      workflowDefinition.edges.filter((edge) => edge.target === node.id)
        .length > 1
    );
  }

  function renderNodeTriggerModePanel(
    node: Exclude<WorkflowNode, { type: 'startEvent' }>,
  ): ReactElement | null {
    if (!hasTriggerModeChoice(node)) {
      return null;
    }

    return (
      <BPMFormField
        label="多條路徑匯入時"
        name="triggerMode"
        required
      >
        <Select
          clearable={false}
          onChange={(option): void =>
            updateSelectedNodeTriggerMode(
              readWorkflowNodeTriggerMode(option?.id ?? null),
            )
          }
          options={[...NODE_TRIGGER_MODE_OPTIONS]}
          placeholder="選擇進入方式"
          value={readSelectOption(
            NODE_TRIGGER_MODE_OPTIONS,
            node.data.triggerMode ?? 'AND',
          )}
        />
      </BPMFormField>
    );
  }

  function renderUserTaskPanel(
    node: Extract<WorkflowNode, { type: 'userTask' }>,
  ): ReactElement {
    const resolver = node.data.approverResolver;
    // The panel edits the screen state, not the JSON type: ②本人／主管 and
    // ①固定組織／表單欄位 are one option each, and a type this build does not
    // know is held read-only: no editor renders for it and the JSON is not
    // rewritten, but saving the draft is blocked (readApproverResolverIssue)
    // until the author picks another 簽核來源 or deletes the node.
    const editorState = readApproverResolverEditorState(resolver);
    const sourceChoice = readApproverSourceChoice(editorState);
    const subjectChoice = readApproverSubjectChoice(editorState);
    const managerRule = readApproverManagerRule(resolver);
    const selectedMembers =
      resolver.type === 'DIRECT'
        ? resolver.memberIds.map((memberId) =>
            readMemberSelectOption(memberOptions, memberId),
          )
        : [];
    const selectedOrgUnit =
      resolver.type === 'ORG_UNIT_MEMBER' ||
      resolver.type === 'ORG_UNIT_POSITION'
        ? readSelectedOrgUnitOption(orgUnits, resolver.orgUnitId)
        : null;
    const selectedPosition =
      resolver.type === 'POSITION' || resolver.type === 'ORG_UNIT_POSITION'
        ? readSelectedPositionOption(positions, resolver.positionId)
        : null;
    const orgScopedPositions =
      resolver.type === 'ORG_UNIT_POSITION'
        ? readOrgScopedPositions({
            date: organizationToday,
            includeDescendants: Boolean(resolver.includeDescendants),
            memberships,
            orgUnitId: resolver.orgUnitId,
            orgUnits,
            positions,
          })
        : [];
    const orgPositionPicker = readOrgPositionPickerState({
      orgUnitId:
        resolver.type === 'ORG_UNIT_POSITION' ? resolver.orgUnitId : '',
      positionId:
        resolver.type === 'ORG_UNIT_POSITION' ? resolver.positionId : '',
      positions,
      scopedPositions: orgScopedPositions,
    });
    const dynamicFormChoice =
      editorState.mode === 'DYNAMIC_FORM'
        ? editorState.levelsUp === null
          ? readDynamicFormFieldChoice(
              webhookFormSchema,
              editorState.formPath,
              node.data,
            )
          : readFormMemberManagerFieldChoice(
              webhookFormSchema,
              editorState.formPath,
              node.data,
            )
        : null;
    const orgFieldChoice =
      editorState.mode === 'ORG_UNIT_MANAGER' &&
      editorState.orgSource === 'FORM_FIELD'
        ? readFormOrgUnitFieldChoice(webhookFormSchema, editorState.formPath)
        : null;
    const selectedManagerOrgUnit =
      editorState.mode === 'ORG_UNIT_MANAGER' &&
      editorState.orgSource === 'FIXED'
        ? readSelectedOrgUnitOption(orgUnits, editorState.orgUnitId)
        : null;
    const nodeActorChoice =
      editorState.mode === 'NODE_ACTOR'
        ? readNodeActorStageChoice(
            workflowDefinition,
            node.id,
            editorState.nodeIds,
          )
        : null;
    const selectedManagerLevel =
      resolver.type === 'ORG_MANAGER'
        ? readManagerLevelOption(resolver.levelsUp)
        : MANAGER_LEVEL_OPTIONS[0];
    const fallback = managerRule?.fallback ?? { type: 'NONE' as const };
    const unsupportedFallbackType =
      readUnsupportedApproverFallbackType(fallback);
    const approverFallbackModeOptions =
      unsupportedFallbackType === null
        ? APPROVER_FALLBACK_MODE_OPTIONS
        : [
            ...APPROVER_FALLBACK_MODE_OPTIONS,
            APPROVER_FALLBACK_UNSUPPORTED_OPTION,
          ];
    // An empty `memberId` means no one has been picked yet (the just-switched
    // default). `readMemberSelectOption` never returns null, so without this
    // guard it would resolve to the "未知會員" sentinel and offer that
    // sentinel as a selectable, phantom row.
    const minPositionLevelOptions =
      resolver.type === 'ORG_MANAGER_CHAIN'
        ? readMinPositionLevelOptions(positions, resolver.minPositionLevel)
        : [];
    // The two settings that make a manager chain start somewhere other than
    // at the initiator, or sign only from some position level up.
    const chainResolver =
      resolver.type === 'ORG_MANAGER_CHAIN' ? resolver : null;
    const chainStartMode = chainResolver
      ? readOrgManagerChainStartMode(chainResolver)
      : null;
    // A chain that starts below or beside the initiator can climb to the
    // initiator, and "the initiator's manager" is then not the start's manager.
    const chainStartsAwayFromInitiator =
      chainStartMode !== null && chainStartMode !== 'INITIATOR';
    const chainStartChoice = chainResolver
      ? readOrgManagerChainStartChoice(chainResolver)
      : null;
    const chainFormChoice =
      chainResolver && chainStartMode === 'FORM_MEMBER'
        ? readFormMemberManagerFieldChoice(
            webhookFormSchema,
            readOrgManagerChainStartFormPath(chainResolver) ?? '',
            node.data,
          )
        : null;
    const chainStageChoice =
      chainResolver && chainStartMode === 'NODE_ACTOR'
        ? readOrgManagerChainStageChoice(
            workflowDefinition,
            node.id,
            readOrgManagerChainStartNodeIds(chainResolver) ?? [],
          )
        : null;
    const chainContinuationChoice =
      chainResolver && chainStartMode === 'CHAIN_CONTINUATION'
        ? readChainContinuationSourceChoice(
            workflowDefinition,
            node.id,
            readOrgManagerChainContinuationNodeId(chainResolver),
          )
        : null;
    const chainStartLevelChoice = chainResolver
      ? readOrgManagerChainStartLevelChoice(chainResolver, positions)
      : null;
    const chainStartLevelProblem = chainResolver
      ? readOrgManagerChainStartLevelProblem(chainResolver)
      : null;
    const fallbackMember =
      fallback.type === 'DIRECT' && fallback.memberId
        ? readMemberSelectOption(memberOptions, fallback.memberId)
        : null;
    const fallbackPosition =
      fallback.type === 'POSITION'
        ? readSelectedPositionOption(positions, fallback.positionId)
        : null;
    const resubmitStrategy =
      node.data.returnBehavior.resubmitStrategy ?? 'RESTART';
    const sla = node.data.sla ?? null;
    const excludeInitiator = node.data.excludeInitiator ?? null;
    const excludeNodeActors = node.data.excludeNodeActors ?? null;
    const excludeNodeActorChoice = excludeNodeActors
      ? readExcludeNodeActorStageChoice(
          workflowDefinition,
          node.id,
          excludeNodeActors.nodeIds,
          excludeNodeActors.whenEmpty,
          excludeNodeActorsAllowSkippableStages,
        )
      : null;
    const excludeFormMembers = node.data.excludeFormMembers ?? null;
    const excludeFormMembersState = excludeFormMembers
      ? readExcludeFormMembersState(
          workflowDefinition,
          node,
          webhookFormSchema,
          excludeFormMembers,
        )
      : null;
    // A hand-authored or AI-authored template may carry a mixed duration such
    // as `P1DT4H`, which this form cannot represent. Keep it visible and
    // read-only rather than silently rewriting it.
    const slaDurationParts = sla ? readSlaDurationParts(sla.duration) : null;
    const slaDurationUnit = slaDurationParts?.unit ?? 'DAY';
    const slaWarningAtOption = readSlaWarningAtOption(sla?.warningAt ?? null);
    const slaTimeoutChoice = sla
      ? readSlaTimeoutChoice(sla.onTimeout, enabledSlaTimeoutActions)
      : null;
    const slaEscalateLevel = readManagerLevelOption(sla?.escalateLevelsUp ?? 1);
    // The schema types `decisionPolicy` as required, but templates authored
    // before the field existed carry no such key at runtime, so every read goes
    // through helpers that tolerate `undefined` — same stance as
    // `readDecisionPolicyHint`.
    const decisionPolicyType = readDecisionPolicyType(node.data.decisionPolicy);
    const quorum = readQuorumParts(node.data.decisionPolicy);

    function renderApproverSubjectField(): ReactElement | null {
      if (!subjectChoice) {
        return null;
      }

      return (
        <BPMFormField
          hintText={
            subjectChoice.invalid
              ? '原本儲存的主管層級無效（需為第 1 層以上），請重新選擇；發布前必須修正。'
              : undefined
          }
          labelInformationIcon={InfoFilledIcon}
          labelInformationText={
            editorState.mode === 'NODE_ACTOR'
              ? '選主管則往上找簽核者的主管，不會是簽核者自己。'
              : '選主管則往上找欄位裡那個人的主管，不會是他自己。'
          }
          label="簽核人"
          name="approverSubject"
          required
        >
          <Select
            clearable={false}
            onChange={(option): void => {
              const next = readApproverSubjectPick(
                editorState,
                option?.id ?? null,
              );

              if (next) {
                updateUserTaskResolver(buildApproverResolver(next));
              }
            }}
            options={[...subjectChoice.options]}
            value={subjectChoice.selected}
          />
        </BPMFormField>
      );
    }

    const fallbackValue =
      unsupportedFallbackType !== null
        ? '較新版本的設定'
        : fallback.type === 'DIRECT'
          ? fallbackMember
            ? `改派給 ${fallbackMember.name}`
            : '尚未設定'
          : fallback.type === 'POSITION'
            ? fallbackPosition
              ? `改派給職位 ${fallbackPosition.name}`
              : '尚未設定'
            : '停止流程並提示';
    const exceptionRows: readonly ExceptionRow[] = [
      {
        onEdit:
          managerRule !== null ? (): void => setExceptionModal('fallback') : null,
        title: '找不到簽核人時',
        value: managerRule !== null ? fallbackValue : '這個來源不適用',
        warn: managerRule !== null && fallbackValue === '尚未設定',
      },
      {
        onEdit: (): void => setExceptionModal('initiator'),
        title: '申請人剛好是簽核人',
        value: excludeInitiator
          ? `不可自簽，${
              readSelectOption(
                EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS,
                excludeInitiator.whenEmpty,
              )?.name ?? ''
            }`
          : '可以自簽',
        warn: readInitiatorApproverExcludedIssue(node) !== null,
      },
      {
        onEdit: (): void => setExceptionModal('actors'),
        title: '簽過前面關卡的人',
        value: excludeNodeActors
          ? `不可再簽（${excludeNodeActors.nodeIds.length} 個關卡）`
          : '可以再簽',
        warn: Boolean(
          excludeNodeActorChoice && excludeNodeActorChoice.problems.length > 0,
        ),
      },
      {
        onEdit: (): void => setExceptionModal('formMembers'),
        title: '表單中的人員',
        value: excludeFormMembers
          ? `不可簽核（${excludeFormMembers.formPaths.length} 個欄位）`
          : '可以簽核',
        warn: Boolean(excludeFormMembersState?.problem),
      },
    ];
    const nodeIssueCount = workspaceIssues.filter(
      (issue) => issue.nodeId === node.id,
    ).length;
    const inspectorTabWarnings: Readonly<Record<InspectorTabKey, boolean>> = {
      adv: false,
      pass: false,
      ret: false,
      sla: Boolean(sla && !slaDurationParts),
      who:
        readApproverResolverIssue(resolver) !== null ||
        exceptionRows.some((row) => row.warn === true) ||
        nodeIssueCount > 0,
    };

    return (
      <>
        <Tab
          activeKey={inspectorTab}
          onChange={(key): void => setInspectorTab(readInspectorTab(key))}
          size="sub"
          style={TAB_SCROLL_STYLE}
        >
          {INSPECTOR_TABS.map((tab) => (
            <TabItem key={tab.key}>
              {tab.label}
              {inspectorTabWarnings[tab.key] ? (
                <Badge variant="dot-warning" />
              ) : null}
            </TabItem>
          ))}
        </Tab>
        {inspectorTab === 'who' ? (
          <>
            <ApproverSourcePicker
              onPick={(optionId): void => {
                // Re-picking the source already stored, or the read-only entry
                // of an unsupported type, writes nothing. An EXPRESSION
                // resolver is shown as 指定會員 but is not one, so picking
                // 指定會員 on it still switches (and replaces the expression).
                const next = readApproverSourcePick(
                  resolver,
                  optionId,
                  positions,
                );

                if (next) {
                  updateUserTaskResolver(next);
                }
              }}
              options={[...sourceChoice.options]}
              selectedId={sourceChoice.selected.id}
            />
            {sourceChoice.hint ? (
              <Typography color="text-neutral" variant="caption">
                {sourceChoice.hint}
              </Typography>
            ) : null}
            <InspectorDetailCard>
              {resolver.type === 'EXPRESSION' ? (
                <BPMInlineMessage
                  content="目前以運算式指定簽核人，這裡的設定不會生效；到「進階」調整。"
                  severity="warning"
                />
              ) : null}
        {resolver.type === 'DIRECT' ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText={readDecisionPolicyHint(node.data.decisionPolicy)}
            label="簽核者"
            name="memberId"
            required
          >
            <AutoComplete
              asyncData
              disabledOptionsFilter
              emptyText="沒有符合的成員"
              inputProps={{
                autoCapitalize: 'none',
                autoCorrect: 'off',
                name: 'workflow-approver-search',
                spellCheck: false,
              }}
              loading={memberLoading}
              loadingText="搜尋成員中..."
              mode="multiple"
              onChange={(options): void =>
                updateUserTaskResolver({
                  memberIds: options.map((option) => option.id),
                  type: 'DIRECT',
                })
              }
              onSearch={stableSearchMembers}
              onVisibilityChange={(open): void => {
                if (open) {
                  // Clear synchronously so the window between opening and the
                  // fetch landing never shows a different node's stale
                  // results.
                  setMemberSearchResults([]);
                  void handleSearchMembers('');
                }
              }}
              // Selected members are merged in so they stay untickable from
              // the dropdown: AutoComplete resolves a click back through
              // `options`, so an already-picked member missing from the list
              // could only be removed via its tag. The tags themselves render
              // from `value` and do not need this.
              options={[
                ...mergeMemberOptions(selectedMembers, memberSearchResults),
              ]}
              placeholder="搜尋姓名或信箱"
              searchDebounceTime={300}
              value={selectedMembers}
            />
          </BPMFormField>
        ) : null}
        {editorState.mode === 'DYNAMIC_FORM' ? (
          <>
            <BPMFormField
              hintText={dynamicFormChoice?.problem ?? undefined}
              label="表單欄位"
              name="approverFormPath"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateUserTaskResolver(
                    buildApproverResolver({
                      ...editorState,
                      formPath: option?.id ?? '',
                    }),
                  )
                }
                options={[...(dynamicFormChoice?.options ?? [])]}
                placeholder="選擇人員選擇欄位"
                value={dynamicFormChoice?.selected ?? undefined}
              />
            </BPMFormField>
            {renderApproverSubjectField()}
          </>
        ) : null}
        {resolver.type === 'ORG_MANAGER' ? (
          <BPMFormField
            label="主管層級"
            name="managerLevelsUp"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskResolver({
                  baseFromInitiator: true,
                  // Changing the level must not drop the fallback the user
                  // configured (or one this build cannot read).
                  ...(resolver.fallback ? { fallback: resolver.fallback } : {}),
                  levelsUp: readManagerLevelOptionById(option?.id ?? null)
                    .value,
                  type: 'ORG_MANAGER',
                })
              }
              options={[...MANAGER_LEVEL_OPTIONS]}
              value={selectedManagerLevel}
            />
          </BPMFormField>
        ) : null}
        {resolver.type === 'ORG_MANAGER_CHAIN' ? (
          <>
            <BPMFormField
              hintText={
                chainStartMode !== 'INITIATOR' &&
                chainStartsAwayFromInitiator &&
                !excludeInitiator
                  ? CHAIN_MAY_REACH_INITIATOR_HINT
                  : undefined
              }
              labelInformationIcon={InfoFilledIcon}
              labelInformationText="從起點的直屬主管往上，職等比前一位高的主管依序加入，到職等達此值為止；沒有職位的主管略過。"
              label="簽到職等"
              name="minPositionLevel"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateUserTaskResolver(
                    withOrgManagerChainMinPositionLevel(
                      resolver,
                      Number(option?.id ?? resolver.minPositionLevel),
                    ),
                  )
                }
                options={[...minPositionLevelOptions]}
                value={readSelectOption(
                  minPositionLevelOptions,
                  String(resolver.minPositionLevel),
                )}
              />
            </BPMFormField>
            {chainStartChoice ? (
              <BPMFormField
                hintText={chainStartChoice.hint}
                label="從誰的主管開始"
                name="orgManagerChainStart"
                required
              >
                <Select
                  clearable={false}
                  onChange={(option): void => {
                    const next = readOrgManagerChainStartPick(
                      resolver,
                      option?.id ?? null,
                    );

                    if (next) {
                      updateUserTaskResolver(next);
                    }
                  }}
                  options={[...chainStartChoice.options]}
                  value={chainStartChoice.selected}
                />
              </BPMFormField>
            ) : null}
            {chainFormChoice ? (
              <BPMFormField
                hintText={chainFormChoice.problem ?? undefined}
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="限單選的人員欄位，且要必填、不被條件隱藏。"
                label="表單欄位"
                name="orgManagerChainStartFormPath"
                required
              >
                <Select
                  clearable={false}
                  onChange={(option): void =>
                    updateUserTaskResolver(
                      withOrgManagerChainStartFormPath(
                        resolver,
                        option?.id ?? '',
                      ),
                    )
                  }
                  options={[...chainFormChoice.options]}
                  placeholder="選擇人員選擇欄位"
                  value={chainFormChoice.selected ?? undefined}
                />
              </BPMFormField>
            ) : null}
            {chainStageChoice ? (
              <BPMFormField
                hintText={
                  chainStageChoice.problems.length > 0
                    ? chainStageChoice.problems.join('；')
                    : undefined
                }
                labelInformationIcon={InfoFilledIcon}
                labelInformationText={ORG_MANAGER_CHAIN_STAGE_HINT}
                label="關卡"
                name="orgManagerChainStartNodeIds"
                required
              >
                <Select
                  clearable
                  mode="multiple"
                  onChange={(options): void =>
                    updateUserTaskResolver(
                      withOrgManagerChainStartNodeIds(
                        resolver,
                        options.map((option) => option.id),
                      ),
                    )
                  }
                  options={[...chainStageChoice.options]}
                  overflowStrategy="wrap"
                  placeholder="選擇前面的簽核關卡"
                  value={[...chainStageChoice.selected]}
                />
              </BPMFormField>
            ) : null}
            {chainContinuationChoice && chainResolver ? (
              <BPMFormField
                hintText={
                  chainContinuationChoice.problems.length > 0
                    ? chainContinuationChoice.problems.join('；')
                    : undefined
                }
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="只列每條路徑都會經過的主管鏈關卡；本關的簽到職等必須高於它。"
                label="接續哪一關"
                name="orgManagerChainContinuationNodeId"
                required
              >
                <Select
                  clearable={false}
                  onChange={(option): void =>
                    updateUserTaskResolver(
                      withOrgManagerChainContinuationNodeId(
                        chainResolver,
                        option?.id ?? '',
                      ),
                    )
                  }
                  options={[...chainContinuationChoice.options]}
                  placeholder="選擇前面的主管鏈關卡"
                  value={chainContinuationChoice.selected ?? undefined}
                />
              </BPMFormField>
            ) : null}
            {chainStartLevelChoice ? (
              <BPMFormField
                hintText={
                  chainStartLevelProblem ??
                  (chainStartLevelChoice.invalid
                    ? '原本儲存的起始職等無效，請重新選擇；發布前必須修正。'
                    : undefined)
                }
                labelInformationIcon={InfoFilledIcon}
                labelInformationText={START_POSITION_LEVEL_HINT}
                label="從職等幾開始簽"
                name="startPositionLevel"
              >
                <Select
                  clearable={false}
                  onChange={(option): void => {
                    const next = readOrgManagerChainStartLevelPick(
                      resolver,
                      option?.id ?? null,
                    );

                    if (next) {
                      updateUserTaskResolver(next);
                    }
                  }}
                  options={[...chainStartLevelChoice.options]}
                  value={chainStartLevelChoice.selected}
                />
              </BPMFormField>
            ) : null}
            {chainResolver ? (
              <BPMFormField
                hintText={
                  isOrgManagerChainSkipToggleDisabled(chainResolver)
                    ? '已選「接續前面某一段主管鏈」，不能同時使用；要用請先改選其他起點。'
                    : undefined
                }
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="起點本人的最高職等已達簽到職等時整關略過；沒有職等時不略過。"
                label="起點達職等即略過"
                name="orgManagerChainSkipWhenStartReached"
              >
                <Toggle
                  checked={readOrgManagerChainSkipWhenStartReached(
                    chainResolver,
                  )}
                  disabled={isOrgManagerChainSkipToggleDisabled(chainResolver)}
                  inputProps={{
                    id: 'orgManagerChainSkipWhenStartReached',
                    name: 'orgManagerChainSkipWhenStartReached',
                  }}
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    updateUserTaskResolver(
                      withOrgManagerChainSkipWhenStartReached(
                        chainResolver,
                        event.target.checked,
                      ),
                    )
                  }
                />
              </BPMFormField>
            ) : null}
          </>
        ) : null}
        {editorState.mode === 'ORG_UNIT_MANAGER' ? (
          <>
            <BPMFormField
              label="組織"
              name="orgUnitSource"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void => {
                  if (!option || option.id === editorState.orgSource) {
                    return;
                  }

                  updateUserTaskResolver(
                    buildApproverResolver(
                      withOrgUnitSource(
                        editorState,
                        option.id === 'FORM_FIELD' ? 'FORM_FIELD' : 'FIXED',
                      ),
                    ),
                  );
                }}
                options={[...ORG_UNIT_SOURCE_OPTIONS]}
                value={readSelectOption(
                  ORG_UNIT_SOURCE_OPTIONS,
                  editorState.orgSource,
                )}
              />
            </BPMFormField>
            {editorState.orgSource === 'FIXED' ? (
              <BPMFormField
                label="指定組織"
                name="orgUnitId"
                required
              >
                <OrgUnitPicker
                  name="orgUnitId"
                  onChange={(option): void =>
                    updateUserTaskResolver(
                      buildApproverResolver({
                        ...editorState,
                        orgUnitId: option?.id ?? '',
                      }),
                    )
                  }
                  orgUnits={orgUnits}
                  placeholder="選擇組織"
                  value={selectedManagerOrgUnit}
                />
              </BPMFormField>
            ) : (
              <BPMFormField
                hintText={orgFieldChoice?.problem ?? undefined}
                label="表單欄位"
                name="approverOrgFormPath"
                required
              >
                <Select
                  clearable={false}
                  onChange={(option): void =>
                    updateUserTaskResolver(
                      buildApproverResolver({
                        ...editorState,
                        formPath: option?.id ?? '',
                      }),
                    )
                  }
                  options={[...(orgFieldChoice?.options ?? [])]}
                  placeholder="選擇組織選擇欄位"
                  value={orgFieldChoice?.selected ?? undefined}
                />
              </BPMFormField>
            )}
          </>
        ) : null}
        {editorState.mode === 'NODE_ACTOR' ? (
          <>
            <BPMFormField
              hintText={
                nodeActorChoice && nodeActorChoice.problems.length > 0
                  ? nodeActorChoice.problems.join('；')
                  : undefined
              }
              labelInformationIcon={InfoFilledIcon}
              labelInformationText={NODE_ACTOR_STAGE_HINT}
              label="關卡"
              name="approverNodeIds"
              required
            >
              <Select
                clearable
                mode="multiple"
                onChange={(options): void =>
                  updateUserTaskResolver(
                    buildApproverResolver({
                      ...editorState,
                      nodeIds: options.map((option) => option.id),
                    }),
                  )
                }
                options={[...(nodeActorChoice?.options ?? [])]}
                overflowStrategy="wrap"
                placeholder="選擇前面的簽核關卡"
                value={[...(nodeActorChoice?.selected ?? [])]}
              />
            </BPMFormField>
            {renderApproverSubjectField()}
          </>
        ) : null}
        {resolver.type === 'ORG_UNIT_MEMBER' ||
        resolver.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField
            label="組織"
            name="orgUnitId"
            required
          >
            <OrgUnitPicker
              name="orgUnitId"
              onChange={(option): void =>
                updateUserTaskResolver(
                  resolver.type === 'ORG_UNIT_MEMBER'
                    ? {
                        includeDescendants: resolver.includeDescendants,
                        orgUnitId: option?.id ?? '',
                        type: 'ORG_UNIT_MEMBER',
                      }
                    : {
                        includeDescendants: resolver.includeDescendants,
                        orgUnitId: option?.id ?? '',
                        positionId: '',
                        type: 'ORG_UNIT_POSITION',
                      },
                )
              }
              orgUnits={orgUnits}
              placeholder="選擇組織"
              value={selectedOrgUnit}
            />
          </BPMFormField>
        ) : null}
              {managerRule !== null ? (
                <>
            {managerRule.showPreferClosestOrgUnit ? (
              <BPMFormField
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="開啟後只取離該員最近一層的主管規則；掛在上層單位、涵蓋範圍較大的規則不會再一併加入簽核人。"
                label="只取最近一層主管"
                name="preferClosestOrgUnit"
              >
                <Toggle
                  checked={managerRule.preferClosestOrgUnit}
                  inputProps={{
                    id: 'preferClosestOrgUnit',
                    name: 'preferClosestOrgUnit',
                  }}
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    updateUserTaskResolver(
                      withPreferClosestOrgUnit(resolver, event.target.checked),
                    )
                  }
                />
              </BPMFormField>
            ) : null}
                </>
              ) : null}
        {resolver.type === 'ORG_UNIT_MEMBER' ||
        resolver.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField label="包含下層" name="includeDescendants">
            <Toggle
              checked={Boolean(resolver.includeDescendants)}
              inputProps={{
                id: 'includeDescendants',
                name: 'includeDescendants',
              }}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                updateUserTaskResolver({
                  ...resolver,
                  includeDescendants: event.target.checked,
                  ...(resolver.type === 'ORG_UNIT_POSITION'
                    ? { positionId: '' }
                    : {}),
                })
              }
            />
          </BPMFormField>
        ) : null}
        {resolver.type === 'POSITION' ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="指派給目前有效歸屬中擁有此職位的會員；主要歸屬優先。"
            label="職位"
            name="positionId"
            required
          >
            <PositionPicker
              name="positionId"
              onChange={(option): void =>
                updateUserTaskResolver({
                  ...resolver,
                  positionId: option?.id ?? '',
                })
              }
              placeholder="選擇職位"
              positions={positions}
              value={selectedPosition}
            />
          </BPMFormField>
        ) : null}
        {resolver.type === 'POSITION' ? (
          <PositionScopeLimitField
            checked={resolver.limitToInitiatorOrgUnitScope === true}
            hostEnabled={initiatorOrgUnitScopeEnabled}
            name="limitToInitiatorOrgUnitScope"
            onChange={(enabled): void =>
              updateUserTaskResolver(withPositionScopeLimit(resolver, enabled))
            }
          />
        ) : null}
        {resolver.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField
            hintText={
              orgPositionPicker.isInactive
                ? ORG_POSITION_INACTIVE_HINT
                : undefined
            }
            label="職位"
            name="orgUnitPositionId"
            required
          >
            <PositionPicker
              disabled={!resolver.orgUnitId.trim()}
              name="orgUnitPositionId"
              onChange={(option): void =>
                updateUserTaskResolver({
                  includeDescendants: resolver.includeDescendants,
                  orgUnitId: resolver.orgUnitId,
                  positionId: option?.id ?? '',
                  type: 'ORG_UNIT_POSITION',
                })
              }
              placeholder={
                resolver.orgUnitId.trim() ? '選擇職位' : '請先選擇組織'
              }
              positions={orgPositionPicker.options}
              value={selectedPosition}
            />
          </BPMFormField>
        ) : null}
            </InspectorDetailCard>
            <ExceptionSummaryList rows={exceptionRows} />
          </>
        ) : null}
        {inspectorTab === 'pass' ? (
          <>
            <DecisionPolicyRadios
              allowedTypes={
                resolver.type === 'ORG_MANAGER_CHAIN'
                  ? ['SEQUENTIAL', 'PARALLEL_ALL']
                  : null
              }
              onPick={(type): void =>
                updateUserTaskDecisionPolicy(
                  readDecisionPolicyFromOptionId(type, node.data.decisionPolicy),
                )
              }
              policyType={decisionPolicyType}
            />
        {decisionPolicyType === 'QUORUM' ? (
          <>
            <BPMFormField
              label="門檻計算方式"
              name="quorumThresholdType"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateUserTaskDecisionPolicy({
                    threshold: quorum.threshold,
                    thresholdType: readQuorumThresholdType(option?.id ?? null),
                    type: 'QUORUM',
                  })
                }
                options={[...QUORUM_THRESHOLD_TYPE_OPTIONS]}
                value={readSelectOption(
                  QUORUM_THRESHOLD_TYPE_OPTIONS,
                  quorum.thresholdType,
                )}
              />
            </BPMFormField>
            <BPMFormField
              labelInformationIcon={InfoFilledIcon}
              labelInformationText={
                quorum.thresholdType === 'PERCENTAGE'
                  ? '達到簽核者總數的這個百分比即通過，換算人數時無條件進位；超過 100 會自動夾至 100。'
                  : '達到這個同意人數即通過；超過實際簽核者人數時，這一關永遠無法通過。'
              }
              label={
                quorum.thresholdType === 'PERCENTAGE'
                  ? '門檻百分比'
                  : '門檻人數'
              }
              name="quorumThreshold"
              required
            >
              <Input
                id="quorumThreshold"
                inputProps={
                  quorum.thresholdType === 'PERCENTAGE'
                    ? { max: 100, min: 1 }
                    : { min: 1 }
                }
                inputType="number"
                name="quorumThreshold"
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  updateUserTaskDecisionPolicy({
                    threshold: composeQuorumThreshold(
                      Number(event.target.value),
                      quorum.thresholdType,
                    ),
                    thresholdType: quorum.thresholdType,
                    type: 'QUORUM',
                  })
                }
                value={String(quorum.threshold)}
                variant="base"
              />
            </BPMFormField>
          </>
        ) : null}
        <BPMFormField
          labelInformationIcon={InfoFilledIcon}
          labelInformationText="開啟後，簽核者按下同意時必須填寫意見，未填寫會被擋下；逾時自動同意不受影響。"
          label="核准時意見必填"
          name="approvalRequireComment"
        >
          <Toggle
            checked={node.data.requireApprovalComment === true}
            // FormField renders `<label htmlFor={name}>`, so the control needs
            // the matching id for the label to be clickable.
            inputProps={{
              id: 'approvalRequireComment',
              name: 'approvalRequireComment',
            }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateUserTaskRequireApprovalComment(event.target.checked)
            }
          />
        </BPMFormField>
          </>
        ) : null}
        {inspectorTab === 'ret' ? (
          <>
            <BPMFormField
              label="允許退回"
              name="allowReturn"
            >
              <Toggle
                checked={node.data.returnBehavior.allowReturn}
                inputProps={{ id: 'allowReturn', name: 'allowReturn' }}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  updateUserTaskAllowReturn(event.target.checked)
                }
              />
            </BPMFormField>
        {node.data.returnBehavior.allowReturn ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="簽核者按下退回時，單子要回到哪裡。選「最近一位同意的關卡」時，被跳過或自動核准的關卡不算，都沒有人同意過就退回申請人。選「由簽核者選擇」時，可以退回申請人，或這一關之前任一個簽核節點。"
            label="可退回到"
            name="returnAllowedTargets"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskReturnAllowedTargets(
                  readReturnAllowedTargets(option?.id ?? null),
                )
              }
              options={[...RETURN_ALLOWED_TARGETS_OPTIONS]}
              value={readSelectOption(
                RETURN_ALLOWED_TARGETS_OPTIONS,
                readStoredReturnTarget(node.data.returnBehavior),
              )}
            />
          </BPMFormField>
        ) : null}
        {node.data.returnBehavior.allowReturn ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="退回發起人後，重新送出時要從流程開始重跑，或直接回到退回的簽核節點。"
            label="重送策略"
            name="returnResubmitStrategy"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskReturnResubmitStrategy(
                  readReturnResubmitStrategy(option?.id ?? null),
                )
              }
              options={[...RETURN_RESUBMIT_STRATEGY_OPTIONS]}
              value={readSelectOption(
                RETURN_RESUBMIT_STRATEGY_OPTIONS,
                resubmitStrategy,
              )}
            />
          </BPMFormField>
        ) : null}
        {node.data.returnBehavior.allowReturn ? (
          <BPMFormField
            label="退回時意見必填"
            name="returnRequireComment"
          >
            <Toggle
              checked={node.data.returnBehavior.requireComment === true}
              // FormField renders `<label htmlFor={name}>`, so the control needs
              // the matching id for the label to be clickable.
              inputProps={{
                id: 'returnRequireComment',
                name: 'returnRequireComment',
              }}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                updateUserTaskReturnRequireComment(event.target.checked)
              }
            />
          </BPMFormField>
        ) : null}
            <InspectorSectionTitle>簽核人在這一關可以</InspectorSectionTitle>
            <CapabilityCheckbox
              checked={node.data.allowReject}
              label="拒絕（結束案件）"
              name="allowReject"
              onChange={(checked): void =>
                updateUserTaskOptions({ allowReject: checked })
              }
            />
            <CapabilityCheckbox
              checked={node.data.allowTransfer}
              label="轉派給其他人"
              name="allowTransfer"
              onChange={(checked): void =>
                updateUserTaskOptions({ allowTransfer: checked })
              }
            />
            <CapabilityCheckbox
              checked={node.data.allowAddSigner}
              label="加簽"
              name="allowAddSigner"
              tip="臨時加入簽核人；會簽平行處理，加簽需等加入者簽完才往下"
              onChange={(checked): void =>
                updateUserTaskOptions({ allowAddSigner: checked })
              }
            />
          </>
        ) : null}
        {inspectorTab === 'sla' ? (
          <>
        <BPMFormField
          label="啟用時效"
          name="slaEnabled"
        >
          <Toggle
            checked={Boolean(sla)}
            inputProps={{ id: 'slaEnabled', name: 'slaEnabled' }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateUserTaskSla(
                event.target.checked ? DEFAULT_SLA_CONFIG : null,
              )
            }
          />
        </BPMFormField>
        {sla && !slaDurationParts ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="此期限混用了日與時，無法在表單中編輯。請改以單一單位設定，或透過 API 維護。"
            label="時效期限"
            name="slaDurationRaw"
          >
            <Input disabled value={sla.duration} variant="base" />
          </BPMFormField>
        ) : null}
        {sla && slaDurationParts ? (
          <>
            <BPMFormField label="時效期限" name="slaDurationValue" required>
              <Input
                id="slaDurationValue"
                inputProps={{ min: 1 }}
                inputType="number"
                name="slaDurationValue"
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  updateUserTaskSla(
                    withSlaDuration(sla, {
                      unit: slaDurationUnit,
                      value: Number(event.target.value),
                    }),
                  )
                }
                value={String(slaDurationParts.value)}
                variant="base"
              />
            </BPMFormField>
            <BPMFormField label="期限單位" name="slaDurationUnit" required>
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateUserTaskSla(
                    withSlaDuration(sla, {
                      unit: readSlaDurationUnit(option?.id ?? null),
                      value: slaDurationParts.value,
                    }),
                  )
                }
                options={[...SLA_DURATION_UNIT_OPTIONS]}
                value={readSelectOption(
                  SLA_DURATION_UNIT_OPTIONS,
                  slaDurationUnit,
                )}
              />
            </BPMFormField>
          </>
        ) : null}
        {sla && slaDurationUnit === 'DAY' ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="工作日會跳過週末與行事曆上的假日，補班日仍計為工作日；行事曆由系統管理者設定。"
            label="計算方式"
            name="slaCalendar"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskSla({
                  ...sla,
                  calendar: readSlaCalendarMode(option?.id ?? null),
                })
              }
              options={[...SLA_CALENDAR_MODE_OPTIONS]}
              value={readSelectOption(
                SLA_CALENDAR_MODE_OPTIONS,
                sla.calendar ?? 'CALENDAR',
              )}
            />
          </BPMFormField>
        ) : null}
        {sla ? (
          <BPMFormField
            label="到期前提醒"
            name="slaWarningAt"
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskSla(
                  withSlaWarningAt(
                    sla,
                    readSlaWarningAtOptionById(option?.id ?? null).value,
                  ),
                )
              }
              options={[...SLA_WARNING_AT_OPTIONS]}
              value={slaWarningAtOption}
            />
          </BPMFormField>
        ) : null}
        {sla ? (
          <BPMFormField
            hintText={slaTimeoutChoice?.hint}
            label="逾期後"
            name="slaOnTimeout"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskSla(
                  withSlaTimeoutAction(
                    sla,
                    readSlaTimeoutAction(option?.id ?? null),
                  ),
                )
              }
              options={[...(slaTimeoutChoice?.options ?? [])]}
              value={slaTimeoutChoice?.selected ?? null}
            />
          </BPMFormField>
        ) : null}
        {sla?.onTimeout === 'ESCALATE' ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="逾時後改派給簽核者的上層主管，只會升級一次。"
            label="升級層級"
            name="slaEscalateLevelsUp"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskSla({
                  ...sla,
                  escalateLevelsUp: readManagerLevelOptionById(
                    option?.id ?? null,
                  ).value,
                })
              }
              options={[...MANAGER_LEVEL_OPTIONS]}
              value={slaEscalateLevel}
            />
          </BPMFormField>
        ) : null}
          </>
        ) : null}
        {inspectorTab === 'adv' ? (
          <>
            {hasWorkflowEntryCondition(node) ? (
              <div style={FORM_STACK_STYLE}>
                <InspectorSectionTitle info="不符合時略過這一關；留空代表一律執行。">進入條件</InspectorSectionTitle>
                <EntryConditionEditor
                  expression={node.data.entryCondition ?? ''}
                  formSchema={webhookFormSchema}
                  key={node.id}
                  onChange={(condition): void =>
                    updateWorkflowDefinitionDirectly((definition) =>
                      setWorkflowNodeEntryCondition(
                        definition,
                        node.id,
                        condition,
                      ),
                    )
                  }
                  orgUnits={orgUnits}
                  renderExpressionField={(): ReactElement => (
                    <ExpressionField
                      dialect={expressionDialect}
                      evaluable
                      formDefinitionVersionId={formDefinitionVersionId}
                      labelInformationText="不符合時略過這一關；留空代表一律執行。"
                      label="進入條件"
                      name="entryCondition"
                      onChange={(condition): void =>
                        updateWorkflowDefinitionDirectly((definition) =>
                          setWorkflowNodeEntryCondition(
                            definition,
                            node.id,
                            condition,
                          ),
                        )
                      }
                      usagePoint="ENTRY_CONDITION"
                      value={node.data.entryCondition ?? ''}
                    />
                  )}
                />
              </div>
            ) : null}
            {renderNodeTriggerModePanel(node)}
            {renderStageNotificationField(node)}
            <InspectorSectionTitle>以運算式指定簽核人</InspectorSectionTitle>
        <BPMFormField
          labelInformationIcon={InfoFilledIcon}
          labelInformationText="以運算式算出簽核人 id；結果必須是會員 id 的清單。"
          label="以運算式指定"
          name="approverResolverExpressionMode"
        >
          <Toggle
            checked={resolver.type === 'EXPRESSION'}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              const next = event.target.checked
                ? ({ expression: '', type: 'EXPRESSION' } as const)
                : readApproverSourcePick(resolver, 'DIRECT', positions);

              if (next) {
                updateUserTaskResolver(next);
              }
            }}
          />
        </BPMFormField>
        {resolver.type === 'EXPRESSION' ? (
          <ExpressionField
            dialect={expressionDialect}
            formDefinitionVersionId={formDefinitionVersionId}
            label="簽核人運算式"
            name="approverResolverExpression"
            onChange={(expression): void =>
              updateUserTaskResolver({ expression, type: 'EXPRESSION' })
            }
            required
            usagePoint="APPROVER_RESOLVER"
            value={resolver.expression}
          />
        ) : null}
        <FieldAccessNodeSection
          definition={workflowDefinition}
          language={language}
          node={node}
          onOpenMatrix={(): void => setFieldAccessMatrixOpen(true)}
          onRemoveLegacy={(): void => {
            controller.dispatch({
              nodeId: node.id,
              type: 'removeLegacyFieldPermissions',
            });
          }}
          openDisabledReason={
            webhookFormSchema === null ? FIELD_ACCESS_NO_FORM_REASON : null
          }
        />
          </>
        ) : null}
        <Modal
          fullScreen={compactViewport}
          cancelText="關閉"
          confirmText="完成"
          modalType="standard"
          onCancel={(): void => setExceptionModal(null)}
          onClose={(): void => setExceptionModal(null)}
          onConfirm={(): void => setExceptionModal(null)}
          open={exceptionModal === 'fallback'}
          showModalFooter
          showModalHeader
          size="regular"
          title="找不到簽核人時"
        >
          <div style={FORM_STACK_STYLE}>
            <BPMFormField
              hintText={
                unsupportedFallbackType !== null
                  ? '此改派設定來自較新版本的 BPMCore，本版本無法執行也無法編輯；請升級後再編輯。這裡選擇其他模式會覆寫原設定。'
                  : undefined
              }
              labelInformationIcon={InfoFilledIcon}
              labelInformationText={
                resolver.type === 'ORG_MANAGER_CHAIN'
                  ? readOrgManagerChainFallbackHint(resolver)
                  : '預設停止流程並提示；設定固定人時，找不到主管會改派給該會員。'
              }
              label="無主管時"
              name="approverFallbackMode"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void => {
                  // The unsupported label is display-only; leave the saved
                  // definition untouched.
                  if (option?.id === 'UNSUPPORTED') {
                    return;
                  }

                  updateUserTaskResolver(
                    updateApproverResolverFallback(
                      resolver,
                      readApproverFallbackModeDraft(option?.id ?? null),
                    ),
                  );
                }}
                options={[...approverFallbackModeOptions]}
                value={
                  unsupportedFallbackType !== null
                    ? APPROVER_FALLBACK_UNSUPPORTED_OPTION
                    : readSelectOption(
                        APPROVER_FALLBACK_MODE_OPTIONS,
                        fallback.type,
                      )
                }
              />
            </BPMFormField>
            {fallback.type === 'DIRECT' ? (
              <>
                <BPMFormField
                  label="改派人員"
                  name="approverFallbackMemberId"
                  required
                >
                  <AutoComplete
                    asyncData
                    disabledOptionsFilter
                    emptyText="沒有符合的成員"
                    inputProps={{
                      autoCapitalize: 'none',
                      autoCorrect: 'off',
                      name: 'workflow-approver-fallback-search',
                      spellCheck: false,
                    }}
                    loading={memberLoading}
                    loadingText="搜尋成員中..."
                    mode="single"
                    onChange={(option): void =>
                      updateUserTaskResolver(
                        updateApproverResolverFallback(resolver, {
                          allowInitiatorSelfApproval:
                            fallback.allowInitiatorSelfApproval,
                          memberId: option?.id ?? '',
                          type: 'DIRECT',
                        }),
                      )
                    }
                    onSearch={stableSearchMembers}
                    onVisibilityChange={(open): void => {
                      if (open) {
                        // Clear synchronously so the window between opening
                        // and the fetch landing never shows a different
                        // node's stale results.
                        setMemberSearchResults([]);
                        void handleSearchMembers('');
                      }
                    }}
                    options={[
                      // The fallback member is pre-fetched by id on load (see
                      // `readApproverResolverMemberIds`), so its entry is a
                      // real profile rather than a sentinel. It is still
                      // merged in — and still second, so a fresh search hit
                      // wins the dedupe — so that it stays selectable when the
                      // current search does not happen to return it.
                      ...mergeMemberOptions(
                        memberSearchResults,
                        fallbackMember ? [fallbackMember] : [],
                      ),
                    ]}
                    placeholder="搜尋姓名或信箱"
                    searchDebounceTime={300}
                    value={fallbackMember}
                  />
                </BPMFormField>
                <BPMFormField
                  labelInformationIcon={InfoFilledIcon}
                  labelInformationText="預設禁止申請人簽自己的案件；只有此流程允許自簽時才開啟。"
                  label="允許自簽"
                  name="allowInitiatorSelfApproval"
                >
                  <Toggle
                    checked={Boolean(fallback.allowInitiatorSelfApproval)}
                    inputProps={{
                      id: 'allowInitiatorSelfApproval',
                      name: 'allowInitiatorSelfApproval',
                    }}
                    onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                      updateUserTaskResolver(
                        updateApproverResolverFallback(resolver, {
                          allowInitiatorSelfApproval: event.target.checked,
                          memberId: fallback.memberId,
                          type: 'DIRECT',
                        }),
                      )
                    }
                  />
                </BPMFormField>
              </>
            ) : null}
            {fallback.type === 'POSITION' ? (
              <>
                <BPMFormField
                  labelInformationIcon={InfoFilledIcon}
                  labelInformationText="指派給目前有效歸屬中擁有此職位的會員；主要歸屬優先。多人時全部成為簽核人，依上方的決策政策處理。"
                  label="改派職位"
                  name="approverFallbackPositionId"
                  required
                >
                  <PositionPicker
                    name="approverFallbackPositionId"
                    onChange={(option): void =>
                      updateUserTaskResolver(
                        updateApproverResolverFallback(resolver, {
                          ...fallback,
                          positionId: option?.id ?? '',
                        }),
                      )
                    }
                    placeholder="選擇職位"
                    positions={positions}
                    value={fallbackPosition}
                  />
                </BPMFormField>
                <BPMFormField
                  labelInformationIcon={InfoFilledIcon}
                  labelInformationText="預設禁止申請人簽自己的案件；只有此流程允許自簽時才開啟。"
                  label="允許自簽"
                  name="allowInitiatorSelfApproval"
                >
                  <Toggle
                    checked={Boolean(fallback.allowInitiatorSelfApproval)}
                    inputProps={{
                      id: 'allowInitiatorSelfApproval',
                      name: 'allowInitiatorSelfApproval',
                    }}
                    onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                      updateUserTaskResolver(
                        updateApproverResolverFallback(resolver, {
                          ...fallback,
                          allowInitiatorSelfApproval: event.target.checked,
                        }),
                      )
                    }
                  />
                </BPMFormField>
                <PositionScopeLimitField
                  checked={fallback.limitToInitiatorOrgUnitScope === true}
                  hostEnabled={initiatorOrgUnitScopeEnabled}
                  name="approverFallbackLimitToInitiatorOrgUnitScope"
                  onChange={(enabled): void =>
                    updateUserTaskResolver(
                      updateApproverResolverFallback(
                        resolver,
                        withPositionScopeLimit(fallback, enabled),
                      ),
                    )
                  }
                />
              </>
            ) : null}
          </div>
        </Modal>
        <Modal
          fullScreen={compactViewport}
          cancelText="關閉"
          confirmText="完成"
          modalType="standard"
          onCancel={(): void => setExceptionModal(null)}
          onClose={(): void => setExceptionModal(null)}
          onConfirm={(): void => setExceptionModal(null)}
          open={exceptionModal === 'initiator'}
          showModalFooter
          showModalHeader
          size="regular"
          title="申請人剛好是簽核人"
        >
          <div style={FORM_STACK_STYLE}>
        <BPMFormField
          labelInformationIcon={InfoFilledIcon}
          labelInformationText="開啟後，申請人本人（含其代理人）不會成為此關的簽核人，也不能被轉簽或加簽到此關。"
          label="申請人不可自簽"
          name="excludeInitiator"
        >
          <Toggle
            checked={Boolean(excludeInitiator)}
            inputProps={{ id: 'excludeInitiator', name: 'excludeInitiator' }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateUserTaskExcludeInitiator(
                event.target.checked ? DEFAULT_EXCLUDE_INITIATOR_CONFIG : null,
              )
            }
          />
        </BPMFormField>
        {excludeInitiator ? (
          <BPMFormField
            hintText={
              chainStartsAwayFromInitiator &&
              excludeInitiator.whenEmpty === 'INITIATOR_MANAGER'
                ? INITIATOR_MANAGER_IS_NOT_START_MANAGER_HINT
                : undefined
            }
            label="無人可簽時"
            name="excludeInitiatorWhenEmpty"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateUserTaskExcludeInitiator({
                  whenEmpty:
                    readSelectOption(
                      EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS,
                      option?.id ?? null,
                    )?.id ?? DEFAULT_EXCLUDE_INITIATOR_CONFIG.whenEmpty,
                })
              }
              options={[...EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS]}
              value={readSelectOption(
                EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS,
                excludeInitiator.whenEmpty,
              )}
            />
          </BPMFormField>
        ) : null}
          </div>
        </Modal>
        <Modal
          fullScreen={compactViewport}
          cancelText="關閉"
          confirmText="完成"
          modalType="standard"
          onCancel={(): void => setExceptionModal(null)}
          onClose={(): void => setExceptionModal(null)}
          onConfirm={(): void => setExceptionModal(null)}
          open={exceptionModal === 'actors'}
          showModalFooter
          showModalHeader
          size="regular"
          title="簽過前面關卡的人"
        >
          <div style={FORM_STACK_STYLE}>
        <BPMFormField
          labelInformationIcon={InfoFilledIcon}
          labelInformationText="開啟後，實際簽核過所選前面關卡的人（含其代理人）不會成為此關的簽核人，也不能被轉簽或加簽到此關。例：信管審核與會計審核不能是同一人。臨時加簽、會簽的同意者不在此限。"
          label="不可與前關同一人"
          name="excludeNodeActors"
        >
          <Toggle
            checked={Boolean(excludeNodeActors)}
            inputProps={{
              id: 'excludeNodeActors',
              name: 'excludeNodeActors',
            }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateUserTaskExcludeNodeActors(
                event.target.checked
                  ? DEFAULT_EXCLUDE_NODE_ACTORS_CONFIG
                  : null,
              )
            }
          />
        </BPMFormField>
        {excludeNodeActors && excludeNodeActorChoice ? (
          <>
            <BPMFormField
              hintText={
                excludeNodeActorChoice.problems.length > 0
                  ? excludeNodeActorChoice.problems.join('；')
                  : undefined
              }
              labelInformationIcon={InfoFilledIcon}
              labelInformationText={
                excludeNodeActorsAllowSkippableStages
                  ? EXCLUDE_NODE_ACTORS_SKIPPABLE_STAGE_HINT
                  : EXCLUDE_NODE_ACTORS_STAGE_HINT
              }
              label="要迴避的關卡"
              name="excludeNodeActorsNodeIds"
              required
            >
              <Select
                clearable
                mode="multiple"
                onChange={(options): void =>
                  updateUserTaskExcludeNodeActors({
                    ...excludeNodeActors,
                    nodeIds: options.map((option) => option.id),
                  })
                }
                options={[...excludeNodeActorChoice.options]}
                overflowStrategy="wrap"
                placeholder="選擇前面的簽核關卡"
                value={[...excludeNodeActorChoice.selected]}
              />
            </BPMFormField>
            <BPMFormField
              hintText={
                chainStartsAwayFromInitiator &&
                excludeNodeActors.whenEmpty === 'INITIATOR_MANAGER'
                  ? INITIATOR_MANAGER_IS_NOT_START_MANAGER_HINT
                  : undefined
              }
              label="無人可簽時"
              name="excludeNodeActorsWhenEmpty"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateUserTaskExcludeNodeActors({
                    ...excludeNodeActors,
                    whenEmpty:
                      readSelectOption(
                        EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS,
                        option?.id ?? null,
                      )?.id ?? DEFAULT_EXCLUDE_NODE_ACTORS_CONFIG.whenEmpty,
                  })
                }
                options={[...EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS]}
                value={readSelectOption(
                  EXCLUDE_INITIATOR_WHEN_EMPTY_OPTIONS,
                  excludeNodeActors.whenEmpty,
                )}
              />
            </BPMFormField>
          </>
        ) : null}
          </div>
        </Modal>
        <Modal
          fullScreen={compactViewport}
          cancelText="關閉"
          confirmText="完成"
          modalType="standard"
          onCancel={(): void => setExceptionModal(null)}
          onClose={(): void => setExceptionModal(null)}
          onConfirm={(): void => setExceptionModal(null)}
          open={exceptionModal === 'formMembers'}
          showModalFooter
          showModalHeader
          size="regular"
          title="表單中的人員"
        >
          <div style={FORM_STACK_STYLE}>
            <ExcludeFormMembersPanel
              definition={workflowDefinition}
              node={node}
              onChange={updateUserTaskExcludeFormMembers}
              schema={webhookFormSchema}
            />
          </div>
        </Modal>
      </>
    );
  }

  function renderServiceTaskPanel(
    node: Extract<WorkflowNode, { type: 'serviceTask' }>,
  ): ReactElement {
    const action = node.data.action;
    const recipients = readNotifyRecipients(action);
    const sourceChoice = readNotifyRecipientSourceChoice(recipients);
    // A source this panel does not edit shows what it currently resolves to,
    // so the author can read it without opening the template JSON.
    const sourceHint =
      sourceChoice.readOnly && sourceChoice.hint
        ? `目前知會對象為「${readApproverResolverSummary(
            recipients,
            memberOptions,
            orgUnits,
            positions,
            webhookFormSchema,
          )}${recipients.type === 'EXPRESSION' ? `：${recipients.expression}` : ''}」。${sourceChoice.hint}`
        : sourceChoice.hint;
    const selectedMembers = readServiceTaskMemberIds(action).map((memberId) =>
      readMemberSelectOption(memberOptions, memberId),
    );
    const selectedRecipientOrgUnit =
      recipients.type === 'ORG_UNIT_MEMBER' ||
      recipients.type === 'ORG_UNIT_POSITION' ||
      recipients.type === 'ORG_UNIT_MANAGER'
        ? readSelectedOrgUnitOption(orgUnits, recipients.orgUnitId)
        : null;
    const selectedRecipientPosition =
      recipients.type === 'POSITION' || recipients.type === 'ORG_UNIT_POSITION'
        ? readSelectedPositionOption(positions, recipients.positionId)
        : null;
    // The picker offers only positions someone holds through an effective
    // membership, the same set the engine can resolve. A stored position that
    // is no longer held stays selected, with a warning, so the author sees it.
    const activeRecipientPositionIds = readActivePositionIds(
      memberships,
      organizationToday,
    );
    const isRecipientPositionInactive =
      recipients.type === 'POSITION' &&
      Boolean(recipients.positionId) &&
      !activeRecipientPositionIds.has(recipients.positionId);
    const recipientPositionOptions = positions.filter(
      (position) =>
        activeRecipientPositionIds.has(position.id) ||
        (isRecipientPositionInactive && position.id === recipients.positionId),
    );
    const recipientOrgScopedPositions =
      recipients.type === 'ORG_UNIT_POSITION'
        ? readOrgScopedPositions({
            date: organizationToday,
            includeDescendants: Boolean(recipients.includeDescendants),
            memberships,
            orgUnitId: recipients.orgUnitId,
            orgUnits,
            positions,
          })
        : [];
    const recipientOrgPositionPicker = readOrgPositionPickerState({
      orgUnitId:
        recipients.type === 'ORG_UNIT_POSITION' ? recipients.orgUnitId : '',
      positionId:
        recipients.type === 'ORG_UNIT_POSITION' ? recipients.positionId : '',
      positions,
      scopedPositions: recipientOrgScopedPositions,
    });
    // The panel edits the screen state, as the 簽核來源 panel does: 本人／主管
    // and 固定組織／表單欄位 are one option each.
    const recipientState = readApproverResolverEditorState(recipients);
    const recipientSubjectChoice = readNotifySubjectChoice(recipients);
    const recipientFormChoice =
      recipientState.mode === 'DYNAMIC_FORM'
        ? recipientState.levelsUp === null
          ? readNotifyFormFieldChoice(
              webhookFormSchema,
              recipientState.formPath,
            )
          : readFormMemberManagerFieldChoice(
              webhookFormSchema,
              recipientState.formPath,
            )
        : null;
    const recipientOrgFieldChoice =
      recipientState.mode === 'ORG_UNIT_MANAGER' &&
      recipientState.orgSource === 'FORM_FIELD'
        ? readFormOrgUnitFieldChoice(webhookFormSchema, recipientState.formPath)
        : null;
    const recipientNodeActorChoice =
      recipientState.mode === 'NODE_ACTOR'
        ? readNodeActorStageChoice(
            workflowDefinition,
            node.id,
            recipientState.nodeIds,
          )
        : null;

    const substituteMemberId = readNotifySubstituteMemberId(recipients);
    const substituteMember = substituteMemberId
      ? readMemberSelectOption(memberOptions, substituteMemberId)
      : null;

    // Only the recipients change: channels, template and webhooks belong to
    // the same action and must survive a source or target being edited.
    function updateNotifyRecipients(next: ApproverResolver): void {
      updateServiceAction(withNotifyRecipients(action, next));
    }

    function updateNotifyWebhooks(
      webhooks: readonly NotifyWebhookTarget[],
    ): void {
      if (action.type === 'NOTIFY') {
        updateServiceAction({ ...action, webhooks });
      }
    }

    // Phase 23 P4: a SET_FORM_FIELD node gets its own editor, so the NOTIFY
    // pickers below can never rewrite its action into a notification.
    const actionTypePicker = (
      <BPMFormField label="動作" name="serviceActionType" required>
        <Select
          clearable={false}
          onChange={(option): void => {
            if (!option || option.id === action.type) {
              return;
            }

            updateServiceAction(
              option.id === 'SET_FORM_FIELD'
                ? { fieldPath: '', type: 'SET_FORM_FIELD', value: '' }
                : {
                    channels: ['IN_APP'],
                    recipients: { memberIds: [], type: 'DIRECT' },
                    type: 'NOTIFY',
                  },
            );
          }}
          options={[...SERVICE_ACTION_TYPE_OPTIONS]}
          value={readSelectOption(SERVICE_ACTION_TYPE_OPTIONS, action.type)}
        />
      </BPMFormField>
    );

    if (action.type === 'SET_FORM_FIELD') {
      const targetFieldOptions = readConditionFieldOptions(
        selectedFormVersionOption?.schema ?? null,
      );
      const targetFieldKey = action.fieldPath.replace(/^form\./u, '');

      return (
        <>
          {actionTypePicker}
          <BPMFormField label="寫入欄位" name="serviceFieldPath" required>
            <Select
              clearable={false}
              onChange={(option): void =>
                updateServiceAction({
                  ...action,
                  fieldPath: option?.id ?? '',
                })
              }
              options={[...targetFieldOptions]}
              placeholder={
                selectedFormVersionOption ? '選擇欄位' : '請先綁定表單版本'
              }
              value={readSelectOption(
                targetFieldOptions,
                targetFieldKey || null,
              )}
            />
          </BPMFormField>
          <ExpressionField
            dialect={expressionDialect}
            evaluable
            formDefinitionVersionId={formDefinitionVersionId}
            labelInformationText="運算結果會寫進上面的欄位；畫面上一律以文字顯示。"
            label="寫入的值"
            name="serviceFieldValue"
            onChange={(value): void =>
              updateServiceAction({ ...action, value })
            }
            required
            targetFieldKey={targetFieldKey || null}
            usagePoint="SERVICE_FORM_FIELD_VALUE"
            value={action.value}
          />
        </>
      );
    }

    function renderNotifySubjectField(): ReactElement | null {
      if (!recipientSubjectChoice) {
        return null;
      }

      return (
        <BPMFormField
          hintText={
            recipientSubjectChoice.invalid
              ? '原本儲存的主管層級無效（需為第 1 層以上），請重新選擇；發布前必須修正。'
              : undefined
          }
          labelInformationIcon={InfoFilledIcon}
          labelInformationText={`選主管則往上找${
            recipientState.mode === 'NODE_ACTOR'
              ? '簽核者'
              : '欄位裡那個人'
          }的主管，不會是他自己。${
            'levelsUp' in recipientState && recipientState.levelsUp !== null
              ? '沒有主管、也沒有設定替代人時，流程走到這個知會節點會送出失敗。'
              : ''
          }`}
          label="知會對象"
          name="notifySubject"
          required
        >
          <Select
            clearable={false}
            onChange={(option): void => {
              const next = readNotifySubjectPick(
                recipients,
                option?.id ?? null,
              );

              if (next) {
                updateNotifyRecipients(next);
              }
            }}
            options={[...recipientSubjectChoice.options]}
            value={recipientSubjectChoice.selected}
          />
        </BPMFormField>
      );
    }

    return (
      <>
        {actionTypePicker}
        <InspectorSectionTitle>知會對象</InspectorSectionTitle>
        <ApproverSourcePicker
          onPick={(optionId): void => {
            // Re-picking the source already stored, or the read-only entry
            // of a source this panel does not edit, writes nothing.
            const next = readNotifyRecipientSourcePick(
              recipients,
              optionId,
              positions,
            );

            if (next) {
              updateNotifyRecipients(next);
            }
          }}
          options={[...sourceChoice.options]}
          selectedId={sourceChoice.selected.id}
        />
        {sourceHint ? (
          <Typography color="text-neutral" variant="caption">
            {sourceHint}
          </Typography>
        ) : null}
        {recipients.type === 'DIRECT' ? (
          <BPMFormField
            labelInformationIcon={
              action.type === 'NOTIFY' ? InfoFilledIcon : undefined
            }
            labelInformationText={
              action.type === 'NOTIFY'
                ? '可只設定 Webhook，不指定知會對象。'
                : undefined
            }
            label="知會對象"
            name="notifyMemberIds"
          >
            <AutoComplete
              asyncData
              disabledOptionsFilter
              emptyText="沒有符合的成員"
              loading={memberLoading}
              loadingText="搜尋成員中..."
              mode="multiple"
              onChange={(options): void =>
                updateNotifyRecipients({
                  memberIds: options.map((option) => option.id),
                  type: 'DIRECT',
                })
              }
              onSearch={stableSearchMembers}
              onVisibilityChange={(open): void => {
                if (open) {
                  // Clear synchronously so the window between opening and the
                  // fetch landing never shows a different node's stale results.
                  setMemberSearchResults([]);
                  void handleSearchMembers('');
                }
              }}
              // As in the approver picker: merged so an already-picked member can
              // still be unticked from the dropdown, which AutoComplete resolves
              // through `options`.
              options={[
                ...mergeMemberOptions(selectedMembers, memberSearchResults),
              ]}
              overflowStrategy="wrap"
              placeholder="搜尋姓名或信箱"
              searchDebounceTime={300}
              value={[...selectedMembers]}
            />
          </BPMFormField>
        ) : null}
        {recipientState.mode === 'DYNAMIC_FORM' ? (
          <>
            <BPMFormField
              hintText={recipientFormChoice?.problem ?? undefined}
              labelInformationIcon={
                recipientState.levelsUp === null ? undefined : InfoFilledIcon
              }
              labelInformationText={
                recipientState.levelsUp === null
                  ? undefined
                  : '該人員沒有主管、也沒有設定替代人時，流程走到這個知會節點會送出失敗。'
              }
              label="表單欄位"
              name="notifyFormPath"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateNotifyRecipients(
                    withNotifyFormPath(recipients, option?.id ?? ''),
                  )
                }
                options={[...(recipientFormChoice?.options ?? [])]}
                placeholder="選擇人員選擇欄位"
                value={recipientFormChoice?.selected ?? undefined}
              />
            </BPMFormField>
            {renderNotifySubjectField()}
          </>
        ) : null}
        {recipientState.mode === 'NODE_ACTOR' ? (
          <>
            <BPMFormField
              hintText={
                recipientNodeActorChoice &&
                recipientNodeActorChoice.problems.length > 0
                  ? recipientNodeActorChoice.problems.join('；')
                  : undefined
              }
              labelInformationIcon={InfoFilledIcon}
              labelInformationText={NOTIFY_NODE_ACTOR_STAGE_HINT}
              label="關卡"
              name="notifyNodeIds"
              required
            >
              <Select
                clearable
                mode="multiple"
                onChange={(options): void =>
                  updateNotifyRecipients(
                    withNotifyNodeIds(
                      recipients,
                      options.map((option) => option.id),
                    ),
                  )
                }
                options={[...(recipientNodeActorChoice?.options ?? [])]}
                overflowStrategy="wrap"
                placeholder="選擇前面的簽核關卡"
                value={[...(recipientNodeActorChoice?.selected ?? [])]}
              />
            </BPMFormField>
            {renderNotifySubjectField()}
          </>
        ) : null}
        {recipientState.mode === 'ORG_UNIT_MANAGER' ? (
          <>
            <BPMFormField
              label="組織"
              name="notifyOrgUnitSource"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void => {
                  if (!option || option.id === recipientState.orgSource) {
                    return;
                  }

                  updateNotifyRecipients(
                    withNotifyOrgSource(
                      recipients,
                      option.id === 'FORM_FIELD' ? 'FORM_FIELD' : 'FIXED',
                    ),
                  );
                }}
                options={[...ORG_UNIT_SOURCE_OPTIONS]}
                value={readSelectOption(
                  ORG_UNIT_SOURCE_OPTIONS,
                  recipientState.orgSource,
                )}
              />
            </BPMFormField>
            {recipientState.orgSource === 'FIXED' ? (
              <BPMFormField
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="組織沒有主管、也沒有設定替代人時，流程走到這個知會節點會送出失敗。"
                label="指定組織"
                name="notifyOrgUnitId"
                required
              >
                <OrgUnitPicker
                  name="notifyOrgUnitId"
                  onChange={(option): void =>
                    updateNotifyRecipients(
                      withNotifyOrgUnit(recipients, option?.id ?? ''),
                    )
                  }
                  orgUnits={orgUnits}
                  placeholder="選擇組織"
                  value={selectedRecipientOrgUnit}
                />
              </BPMFormField>
            ) : (
              <BPMFormField
                hintText={recipientOrgFieldChoice?.problem ?? undefined}
                labelInformationIcon={InfoFilledIcon}
                labelInformationText="該組織沒有主管、也沒有設定替代人時，流程走到這個知會節點會送出失敗。"
                label="表單欄位"
                name="notifyOrgFormPath"
                required
              >
                <Select
                  clearable={false}
                  onChange={(option): void =>
                    updateNotifyRecipients(
                      withNotifyFormPath(recipients, option?.id ?? ''),
                    )
                  }
                  options={[...(recipientOrgFieldChoice?.options ?? [])]}
                  placeholder="選擇組織選擇欄位"
                  value={recipientOrgFieldChoice?.selected ?? undefined}
                />
              </BPMFormField>
            )}
          </>
        ) : null}
        {recipients.type === 'ORG_UNIT_MEMBER' ||
        recipients.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField
            label="組織"
            name="notifyOrgUnitId"
            required
          >
            <OrgUnitPicker
              name="notifyOrgUnitId"
              onChange={(option): void =>
                updateNotifyRecipients(
                  withNotifyOrgUnit(recipients, option?.id ?? ''),
                )
              }
              orgUnits={orgUnits}
              placeholder="選擇組織"
              value={selectedRecipientOrgUnit}
            />
          </BPMFormField>
        ) : null}
        {recipients.type === 'ORG_UNIT_MEMBER' ||
        recipients.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField label="包含下層" name="notifyIncludeDescendants">
            <Toggle
              checked={Boolean(recipients.includeDescendants)}
              inputProps={{
                id: 'notifyIncludeDescendants',
                name: 'notifyIncludeDescendants',
              }}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                updateNotifyRecipients(
                  withNotifyIncludeDescendants(
                    recipients,
                    event.target.checked,
                  ),
                )
              }
            />
          </BPMFormField>
        ) : null}
        {recipients.type === 'POSITION' ? (
          <BPMFormField
            hintText={
              isRecipientPositionInactive
                ? '這個職位目前沒有任何有效歸屬的會員，送出時會找不到收件人，請改選其他職位。'
                : undefined
            }
            label="職位"
            name="notifyPositionId"
            required
          >
            <PositionPicker
              name="notifyPositionId"
              onChange={(option): void =>
                updateNotifyRecipients(
                  withNotifyPosition(recipients, option?.id ?? ''),
                )
              }
              placeholder="選擇職位"
              positions={recipientPositionOptions}
              value={selectedRecipientPosition}
            />
          </BPMFormField>
        ) : null}
        {recipients.type === 'POSITION' ? (
          <PositionScopeLimitField
            checked={recipients.limitToInitiatorOrgUnitScope === true}
            hostEnabled={initiatorOrgUnitScopeEnabled}
            name="notifyLimitToInitiatorOrgUnitScope"
            onChange={(enabled): void =>
              updateNotifyRecipients(
                withPositionScopeLimit(recipients, enabled),
              )
            }
          />
        ) : null}
        {recipients.type === 'ORG_UNIT_POSITION' ? (
          <BPMFormField
            hintText={
              recipientOrgPositionPicker.isInactive
                ? ORG_POSITION_INACTIVE_HINT
                : undefined
            }
            label="職位"
            name="notifyOrgUnitPositionId"
            required
          >
            <PositionPicker
              disabled={!recipients.orgUnitId.trim()}
              name="notifyOrgUnitPositionId"
              onChange={(option): void =>
                updateNotifyRecipients(
                  withNotifyPosition(recipients, option?.id ?? ''),
                )
              }
              placeholder={
                recipients.orgUnitId.trim() ? '選擇職位' : '請先選擇組織'
              }
              positions={recipientOrgPositionPicker.options}
              value={selectedRecipientPosition}
            />
          </BPMFormField>
        ) : null}
        {recipients.type === 'ORG_MANAGER' ? (
          <BPMFormField
            label="主管層級"
            name="notifyManagerLevelsUp"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void =>
                updateNotifyRecipients(
                  withNotifyManagerLevel(
                    recipients,
                    readManagerLevelOptionById(option?.id ?? null).value,
                  ),
                )
              }
              options={[...MANAGER_LEVEL_OPTIONS]}
              placeholder="選擇主管層級"
              value={readManagerLevelOption(recipients.levelsUp)}
            />
          </BPMFormField>
        ) : null}
        {substituteMemberId !== null ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="沒有設定時，找不到主管會讓案件無法往下走。"
            label="找不到主管時改通知"
            name="notifySubstitute"
          >
            <AutoComplete
              asyncData
              disabledOptionsFilter
              emptyText="沒有符合的成員"
              loading={memberLoading}
              loadingText="搜尋成員中..."
              mode="single"
              onChange={(option): void =>
                updateNotifyRecipients(
                  withNotifySubstitute(recipients, option?.id ?? null),
                )
              }
              onSearch={stableSearchMembers}
              onVisibilityChange={(open): void => {
                if (open) {
                  // Cleared for the same reason as in the 知會對象 picker.
                  setMemberSearchResults([]);
                  void handleSearchMembers('');
                }
              }}
              options={[
                ...mergeMemberOptions(
                  memberSearchResults,
                  substituteMember ? [substituteMember] : [],
                ),
              ]}
              placeholder="搜尋姓名或信箱"
              searchDebounceTime={300}
              value={substituteMember}
            />
          </BPMFormField>
        ) : null}
        {action.type === 'NOTIFY' ? (
          <BPMFormField
            labelInformationIcon={InfoFilledIcon}
            labelInformationText="輸入 {{instanceTitle}} 會換成案件標題。"
            label="通知內容"
            name="notifyTemplate"
          >
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                updateServiceAction(
                  withNotifyTemplate(action, event.target.value),
                )
              }
              placeholder={`預設：案件（標題）的 ${node.data.label} 已送出通知。`}
              rows={3}
              value={action.template ?? ''}
            />
          </BPMFormField>
        ) : null}
        {emailNotificationsEnabled || isNotifyEmailOn(action) ? (
          <CapabilityCheckbox
            checked={isNotifyEmailOn(action)}
            label="同時寄 Email"
            name="notifyEmail"
            onChange={(checked): void =>
              updateServiceAction(withNotifyEmail(action, checked))
            }
            tip={emailNotificationsEnabled ? undefined : EMAIL_HOST_OFF_HINT}
          />
        ) : null}
        {action.type === 'NOTIFY' &&
        !isNotifyWebhookListEditable(action.webhooks) ? (
          <div style={FORM_STACK_STYLE}>
            <Typography color="text-warning" variant="body">
              這個節點的 Webhook 設定格式錯誤，無法在此編輯。清除後可重新新增。
            </Typography>
            <div>
              <Button
                onClick={(): void => updateNotifyWebhooks([])}
                variant="destructive-secondary"
              >
                清除 Webhook 設定
              </Button>
            </div>
          </div>
        ) : null}
        {action.type === 'NOTIFY' &&
        isNotifyWebhookListEditable(action.webhooks) ? (
          <Accordion
            defaultExpanded={readNotifyWebhookTargets(action).length > 0}
            size="sub"
            title="同時送到外部系統（Webhook）"
          >
            <NotifyWebhookTargetsEditor
              catalog={webhookCatalog}
              catalogState={webhookCatalogState}
              formFields={webhookFormSchema?.fields ?? null}
              onChange={updateNotifyWebhooks}
              targets={readNotifyWebhookTargets(action)}
            />
          </Accordion>
        ) : null}
      </>
    );
  }

  function renderSelectedEdgesPanel(
    edges: readonly WorkflowEdge[],
  ): ReactElement {
    return (
      <div style={FORM_STACK_STYLE}>
        <Typography component="h2" variant="h3">
          已選取線段
        </Typography>
        <Typography color="text-neutral" variant="body">
          已選取 {edges.length} 條線段，可使用 Delete 或控制面板刪除。
        </Typography>
      </div>
    );
  }

  function renderEdgePanel(edge: WorkflowEdge): ReactElement {
    const isConditionPath = isExclusiveGatewaySourceEdge(
      edge,
      workflowDefinition.nodes,
    );

    return (
      <div style={FORM_STACK_STYLE}>
        <Typography component="h2" variant="h3">
          {isConditionPath ? '條件設定' : '線段屬性'}
        </Typography>
        <Typography color="text-neutral" variant="body">
          {readEdgeEndpointsLabel(edge, workflowDefinition.nodes)}
        </Typography>
        {isConditionPath ? (
          renderConditionEdgeSettingsForm(edge)
        ) : (
          <Typography color="text-neutral" variant="body">
            這條線會直接把流程送到下一個節點。
          </Typography>
        )}
      </div>
    );
  }

  function renderEdgeSettingsModal(
    edge: WorkflowEdge | null,
  ): ReactElement | null {
    if (!edge) {
      return null;
    }

    const isConditionPath = isExclusiveGatewaySourceEdge(
      edge,
      workflowDefinition.nodes,
    );

    if (!isConditionPath) {
      return null;
    }

    return (
      <Modal
        fullScreen={compactViewport}
        cancelText="取消"
        confirmButtonProps={{
          disabled: isIncompleteConditionEdge(edge, workflowDefinition),
        }}
        confirmText="完成"
        modalType="standard"
        onCancel={closeEdgeSettingsModal}
        onClose={closeEdgeSettingsModal}
        onConfirm={closeEdgeSettingsModal}
        open={Boolean(editingEdgeId)}
        showModalFooter
        showModalHeader
        size="regular"
        title="條件設定"
      >
        {renderConditionEdgeSettingsForm(edge)}
      </Modal>
    );
  }

  function renderConditionEdgeSettingsForm(edge: WorkflowEdge): ReactElement {
    const pathLabelPreview = readEdgeCanvasLabel(
      edge,
      workflowDefinition,
      selectedFormVersionOption?.schema ?? null,
    );
    const conditionFieldOptions = readConditionFieldOptions(
      selectedFormVersionOption?.schema ?? null,
    );
    const selectedConditionField = readConditionField(
      selectedFormVersionOption?.schema ?? null,
      edge.data.conditionFieldKey ?? null,
    );
    const conditionOperatorOptions = readConditionOperatorOptionsForField(
      selectedConditionField,
    );
    const conditionValueOptions = readConditionValueOptions(
      selectedConditionField,
    );
    const selectedConditionOperator = readSelectOption(
      conditionOperatorOptions,
      edge.data.conditionOperator ?? null,
    );
    const pathLabelIsIncomplete = isIncompleteConditionEdge(
      edge,
      workflowDefinition,
    );
    const expressionCondition =
      !edge.data.isDefault &&
      (expressionEdgeId === edge.id || isWorkflowEdgeExpressionCondition(edge));

    return (
      <div style={FORM_STACK_STYLE}>
        {pathLabelPreview === undefined ? null : (
          <Typography color="text-neutral" variant="body">
            畫布上的這條線目前會顯示「
            <span
              style={{
                color: pathLabelIsIncomplete
                  ? INCOMPLETE_CONDITION_EDGE_COLOR
                  : undefined,
              }}
            >
              {pathLabelPreview}
            </span>
            」。
          </Typography>
        )}
        <Toggle
          checked={Boolean(edge.data.isDefault)}
          inputProps={{ 'aria-label': '其他情況走這條' }}
          label="其他情況走這條"
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            updateSelectedEdgeDefault(edge.id, event.target.checked)
          }
        />
        {edge.data.isDefault ? null : (
          <Toggle
            checked={expressionCondition}
            // Mezzanine renders the label beside the switch, not as its
            // <label>, so the input needs its own accessible name.
            inputProps={{ 'aria-label': '進階：自訂運算式' }}
            label="進階：自訂運算式"
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              if (event.target.checked) {
                setExpressionEdgeId(edge.id);
                updateWorkflowDefinitionDirectly((definition) =>
                  setWorkflowEdgeExpressionCondition(
                    definition,
                    edge.id,
                    edge.data.condition ?? '',
                  ),
                );

                return;
              }

              setExpressionEdgeId(null);
              updateSelectedEdgeConditionState({
                edgeId: edge.id,
                fieldKey: null,
                operator: null,
                value: null,
              });
            }}
          />
        )}
        {expressionCondition ? (
          <ExpressionField
            dialect={expressionDialect}
            edgeSourceNodeType={readWorkflowEdgeSourceNodeType(
              workflowDefinition,
              edge.id,
            )}
            evaluable
            formDefinitionVersionId={formDefinitionVersionId}
            labelInformationText="結構化條件（欄位＋判斷＋值）能表達時請優先使用；這裡的運算式由後端檢查。"
            label="條件運算式"
            name="edgeConditionExpression"
            onChange={(condition): void =>
              updateWorkflowDefinitionDirectly((definition) =>
                setWorkflowEdgeExpressionCondition(
                  definition,
                  edge.id,
                  condition,
                ),
              )
            }
            required
            usagePoint="FLOW_CONDITION"
            value={edge.data.condition ?? ''}
          />
        ) : null}
        {edge.data.isDefault ? (
          <Typography color="text-neutral" variant="body">
            其他條件都不符合時，流程會走這條線。
          </Typography>
        ) : expressionCondition ? null : (
          <>
            {!selectedFormVersionOption ? (
              <Typography color="text-neutral" variant="body">
                請先綁定表單版本，才能選擇條件欄位。
              </Typography>
            ) : null}
            <BPMFormField label="條件欄位" name="edgeConditionField" required>
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateSelectedEdgeConditionState({
                    edgeId: edge.id,
                    fieldKey: option?.id ?? null,
                    operator: null,
                    value: null,
                  })
                }
                options={[...conditionFieldOptions]}
                placeholder="選擇條件欄位"
                value={readSelectOption(
                  conditionFieldOptions,
                  edge.data.conditionFieldKey ?? null,
                )}
              />
            </BPMFormField>
            <BPMFormField
              label="條件判斷"
              name="edgeConditionOperator"
              required
            >
              <Select
                clearable={false}
                onChange={(option): void =>
                  updateSelectedEdgeConditionState({
                    edgeId: edge.id,
                    operator: readConditionOperator(option?.id ?? null),
                    value: null,
                  })
                }
                options={[...conditionOperatorOptions]}
                placeholder="選擇判斷方式"
                value={selectedConditionOperator}
              />
            </BPMFormField>
            {selectedConditionOperator &&
            shouldConditionOperatorUseValue(selectedConditionOperator.id) ? (
              <BPMFormField label="條件值" name="edgeConditionValue" required>
                {selectedConditionField?.type === 'org_unit' ? (
                  <ConditionOrgUnitPicker
                    multiple={selectedConditionOperator.id === 'CONTAINS_ANY'}
                    onChange={(value): void =>
                      updateSelectedEdgeConditionState({
                        edgeId: edge.id,
                        value,
                      })
                    }
                    orgUnits={orgUnits}
                    value={edge.data.conditionValue ?? ''}
                  />
                ) : selectedConditionOperator.id === 'CONTAINS_ANY' ? (
                  <ConditionAnyValuePicker
                    key={`${edge.id}:${edge.data.conditionFieldKey ?? ''}`}
                    onChange={(value): void =>
                      updateSelectedEdgeConditionState({
                        edgeId: edge.id,
                        value,
                      })
                    }
                    options={conditionValueOptions}
                    value={edge.data.conditionValue ?? ''}
                  />
                ) : conditionValueOptions.length > 0 ? (
                  <Select
                    clearable={false}
                    onChange={(option): void =>
                      updateSelectedEdgeConditionState({
                        edgeId: edge.id,
                        value: option?.id ?? null,
                      })
                    }
                    options={[...conditionValueOptions]}
                    placeholder="選擇條件值"
                    value={readSelectOption(
                      conditionValueOptions,
                      edge.data.conditionValue ?? null,
                    )}
                  />
                ) : (
                  <Input
                    onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                      updateSelectedEdgeConditionState({
                        edgeId: edge.id,
                        value: event.target.value,
                      })
                    }
                    placeholder="輸入要比對的值"
                    value={edge.data.conditionValue ?? ''}
                    variant="base"
                  />
                )}
              </BPMFormField>
            ) : null}
          </>
        )}
      </div>
    );
  }
}

/** What a node does, without where it sits. */
/** Per `nodeId\0fieldKey`, the stored field-permission entry as JSON. */
function readAssistantAccessSignatures(
  nodes: readonly WorkflowNode[],
): ReadonlyMap<string, string> {
  return new Map(
    nodes.flatMap((node) =>
      node.type === 'userTask'
        ? (node.data.fieldAccess ?? []).map(
            (entry) =>
              [`${node.id}\u0000${entry.fieldKey}`, JSON.stringify(entry)] as const,
          )
        : [],
    ),
  );
}

function readAssistantNodeSignature(node: WorkflowNode): string {
  return JSON.stringify({ data: node.data, type: node.type });
}

function readFlowNode(
  node: WorkflowNode,
  memberOptions: readonly MemberSelectOption[],
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
  selected: boolean,
  initiatorPolicyDraft: InitiatorPolicyDraft,
  formSchema: FormDefinitionSchema | null,
  nodes: readonly NodeNameRecord[],
  aiChanged: boolean,
  issueCount: number,
): FlowNode {
  const dimensions = readFlowNodeDimensions(node);
  const approverSummary = readNodeApproverSummary(
    node,
    memberOptions,
    orgUnits,
    positions,
    formSchema,
    nodes,
  );
  const approverLines = readNodeApproverLines(
    node,
    memberOptions,
    orgUnits,
    positions,
    formSchema,
    nodes,
  );
  const fieldAccessTag =
    node.type === 'userTask' ? readFieldAccessNodeTag(node) : null;
  const chips =
    node.type === 'userTask'
      ? [
          ...(approverSummary ? [approverSummary] : []),
          ...(readSlaChipLabel(node.data.sla)
            ? [readSlaChipLabel(node.data.sla) as string]
            : []),
          ...(fieldAccessTag ? [fieldAccessTag] : []),
        ]
      : node.type === 'serviceTask'
        ? (approverLines ?? [])
        : [];

  return {
    data: {
      aiChanged,
      chips,
      hasInput: isWorkflowNodeInputConnectable(node),
      hasOutput: isWorkflowNodeOutputConnectable(node),
      issueCount,
      label: node.data.label,
      nodeKind: node.type,
      eventSummary:
        node.type === 'startEvent'
          ? `${readInitiatorPolicySummary(
              initiatorPolicyDraft,
              orgUnits,
              positions,
            )} 可發起`
          : node.type === 'endEvent' && node.data.endState === 'REJECTED'
            ? '以拒絕結案'
            : null,
    },
    height: dimensions.height,
    handles: readFlowNodeHandles(node),
    id: node.id,
    initialHeight: dimensions.height,
    initialWidth: dimensions.width,
    position: node.position,
    selected,
    sourcePosition: Position.Bottom,
    targetPosition: Position.Top,
    type: node.type,
    width: dimensions.width,
  };
}

function readFlowNodeHandles(node: WorkflowNode): FlowNodeHandle[] {
  const dimensions = readFlowNodeDimensions(node);

  return [
    ...(isWorkflowNodeInputConnectable(node)
      ? [readTargetFlowNodeHandle(dimensions)]
      : []),
    ...(isWorkflowNodeOutputConnectable(node)
      ? [readSourceFlowNodeHandle(dimensions)]
      : []),
  ];
}

function readTargetFlowNodeHandle({
  width,
}: Readonly<{ height: number; width: number }>): FlowNodeHandle {
  const handleSize = 9;
  const centeredHandleX = width / 2 - handleSize / 2;

  return {
    height: handleSize,
    id: WORKFLOW_INPUT_HANDLE_ID,
    position: Position.Top,
    type: 'target',
    width: handleSize,
    x: centeredHandleX,
    y: -handleSize / 2,
  };
}

function readSourceFlowNodeHandle({
  height,
  width,
}: Readonly<{ height: number; width: number }>): FlowNodeHandle {
  const handleSize = 9;
  const centeredHandleX = width / 2 - handleSize / 2;

  return {
    height: handleSize,
    id: WORKFLOW_OUTPUT_HANDLE_ID,
    position: Position.Bottom,
    type: 'source',
    width: handleSize,
    x: centeredHandleX,
    y: height - handleSize / 2,
  };
}

function readFlowEdge(
  edge: WorkflowEdge,
  definition: Pick<WorkflowDefinition, 'edges' | 'nodes'>,
  selected: boolean,
  formSchema: FormDefinitionSchema | null,
): FlowEdge {
  const label = readEdgeCanvasLabel(edge, definition, formSchema);
  const isConditionEdge = isExclusiveGatewaySourceEdge(edge, definition.nodes);
  const incomplete = isIncompleteConditionEdge(edge, definition);
  const labelColor = incomplete
    ? INCOMPLETE_CONDITION_EDGE_COLOR
    : isConditionEdge
      ? CONDITION_EDGE_COLOR
      : '#475569';
  const labelBackgroundColor = incomplete
    ? '#fef2f2'
    : isConditionEdge
      ? '#eff6ff'
      : '#ffffff';
  const labelBorderColor = incomplete
    ? INCOMPLETE_CONDITION_EDGE_COLOR
    : isConditionEdge
      ? CONDITION_EDGE_COLOR
      : DEFAULT_EDGE_COLOR;

  return {
    className: selected ? 'workflow-edge--selected' : undefined,
    data: edge.data,
    id: edge.id,
    label,
    labelBgBorderRadius: 6,
    labelBgPadding: [8, 4],
    labelBgStyle: {
      fill: labelBackgroundColor,
      stroke: labelBorderColor,
      strokeWidth: 1,
    },
    labelShowBg: Boolean(label),
    labelStyle: {
      fill: labelColor,
      fontSize: 12,
      fontWeight: 600,
    },
    selected,
    source: edge.source,
    sourceHandle: edge.sourceHandle,
    style: {
      filter: selected ? SELECTED_EDGE_GLOW_FILTER : undefined,
      opacity: 1,
      stroke: DEFAULT_EDGE_COLOR,
      strokeOpacity: 1,
      strokeWidth: 1.5,
    },
    target: edge.target,
    targetHandle: edge.targetHandle,
    type: 'workflow',
  };
}







function readFallbackWorkflowDefinition(): WorkflowDefinition {
  // Phase 23 P4: a new template starts on cel-v2; an existing one keeps the
  // dialect it was saved with (no field means cel-legacy).
  return {
    edges: [],
    expressionDialect: 'cel-v2',
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 80, y: 40 },
        type: 'startEvent',
      },
      {
        data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
        id: 'end',
        position: { x: 140, y: 240 },
        type: 'endEvent',
      },
    ],
  };
}

function isEmptyDesignerWorkflowDefinition(
  definition: WorkflowDefinition,
): boolean {
  return (
    definition.edges.length === 0 &&
    definition.nodes.length === 2 &&
    definition.nodes.some((node) => node.type === 'startEvent') &&
    definition.nodes.some((node) => node.type === 'endEvent')
  );
}

/**
 * Saved flows are re-laid out once when they carry positions that no longer
 * fit the cards (overlapping) or the old left-to-right canvas direction.
 * Anything else keeps the user's own positions.
 */
function relayoutLegacyWorkflowDefinition(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  return hasOverlappingFlowNodes(definition) ||
    isHorizontalFlowLayout(definition)
    ? layoutWorkflowDefinition(definition)
    : definition;
}

function layoutWorkflowDefinition(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ nodesep: 56, rankdir: 'TB', ranksep: 96 });
  definition.nodes.forEach((node): void => {
    graph.setNode(node.id, readFlowNodeDimensions(node));
  });
  definition.edges.forEach((edge): void => {
    graph.setEdge(edge.source, edge.target);
  });
  dagre.layout(graph);

  return {
    ...definition,
    nodes: definition.nodes.map((node) => {
      const positionedNode = graph.node(node.id) as
        { readonly x: number; readonly y: number } | undefined;

      return positionedNode
        ? {
            ...node,
            position: {
              x: positionedNode.x - readFlowNodeDimensions(node).width / 2,
              y: positionedNode.y - readFlowNodeDimensions(node).height / 2,
            },
          }
        : node;
    }),
  };
}

function readSelectOption<TOption extends { readonly id: string }>(
  options: readonly TOption[],
  id: string | null,
): TOption | null {
  return id ? (options.find((option) => option.id === id) ?? null) : null;
}

function readWorkflowNodeTriggerMode(
  value: string | null,
): WorkflowNodeTriggerMode {
  return value === 'OR' ? 'OR' : 'AND';
}

function readReturnAllowedTargets(value: string | null): ReturnTargetChoice {
  return value === 'PREVIOUS' || value === 'LAST_APPROVED' || value === 'ANY'
    ? value
    : 'INITIATOR';
}

function readStoredReturnTarget(behavior: ReturnBehavior): ReturnTargetChoice {
  return behavior.allowedTargets === 'PREVIOUS' &&
    behavior.returnToLastApprovedStage === true
    ? 'LAST_APPROVED'
    : behavior.allowedTargets;
}

function readReturnResubmitStrategy(
  value: string | null,
): ReturnResubmitStrategy {
  return value === 'FROM_RETURN_POINT' ? 'FROM_RETURN_POINT' : 'RESTART';
}

function readDecisionPolicyType(
  policy: DecisionPolicy | undefined,
): DecisionPolicy['type'] {
  return policy?.type ?? 'SINGLE';
}

function readDecisionPolicyFromOptionId(
  id: string | null,
  current: DecisionPolicy | undefined,
): DecisionPolicy {
  if (id === 'QUORUM') {
    // Re-picking the option the node already uses must not discard the
    // threshold the user typed.
    return current?.type === 'QUORUM'
      ? current
      : {
          threshold: DEFAULT_QUORUM_THRESHOLD,
          thresholdType: 'COUNT',
          type: 'QUORUM',
        };
  }

  if (id === 'PARALLEL_ALL' || id === 'PARALLEL_ANY' || id === 'SEQUENTIAL') {
    return { type: id };
  }

  return { type: 'SINGLE' };
}

/**
 * Reads the quorum controls' state out of a stored policy.
 *
 * `threshold` and `thresholdType` get the same tolerance the rest of this read
 * path already grants `type` (see `readDecisionPolicyType` /
 * `readDecisionPolicyOption`): the publish validator only checks
 * `decisionPolicy?.type`, so an API-authored template can store a bare
 * `{ type: 'QUORUM' }`. Trusting the declared types there would put
 * `String(undefined)` into the number input (rendering blank, with the field
 * silently unusable) and would write `thresholdType: undefined` straight back
 * into the policy on the next threshold keystroke.
 *
 * Only the *shape* is repaired here — a stored out-of-range value (e.g. a
 * `PERCENTAGE` threshold of 500 written before `composeQuorumThreshold` capped
 * it) is shown as-is, so the panel never displays a number that differs from
 * what is actually stored.
 */
function readQuorumParts(policy: DecisionPolicy | undefined): Readonly<{
  threshold: number;
  thresholdType: 'COUNT' | 'PERCENTAGE';
}> {
  if (policy?.type !== 'QUORUM') {
    return { threshold: DEFAULT_QUORUM_THRESHOLD, thresholdType: 'COUNT' };
  }

  return {
    threshold: Number.isFinite(policy.threshold)
      ? policy.threshold
      : DEFAULT_QUORUM_THRESHOLD,
    thresholdType: readQuorumThresholdType(policy.thresholdType ?? null),
  };
}

function readQuorumThresholdType(value: string | null): 'COUNT' | 'PERCENTAGE' {
  return value === 'PERCENTAGE' ? 'PERCENTAGE' : 'COUNT';
}

function readSlaDurationUnit(value: string | null): SlaDurationUnit {
  return value === 'HOUR' ? 'HOUR' : 'DAY';
}

function readSlaCalendarMode(value: string | null): SlaCalendarMode {
  return value === 'BUSINESS_DAY' ? 'BUSINESS_DAY' : 'CALENDAR';
}

function readSlaTimeoutAction(value: string | null): SlaConfig['onTimeout'] {
  return (
    SLA_TIMEOUT_ACTION_OPTIONS.find((option) => option.id === value)?.id ??
    'REMIND'
  );
}

function readSlaWarningAtOption(
  value: number | null,
): (typeof SLA_WARNING_AT_OPTIONS)[number] {
  return (
    SLA_WARNING_AT_OPTIONS.find((option) => option.value === value) ??
    SLA_WARNING_AT_OPTIONS[0]
  );
}

function readSlaWarningAtOptionById(
  id: string | null,
): (typeof SLA_WARNING_AT_OPTIONS)[number] {
  return (
    SLA_WARNING_AT_OPTIONS.find((option) => option.id === id) ??
    SLA_WARNING_AT_OPTIONS[0]
  );
}

/**
 * Rewrites the SLA duration, dropping `BUSINESS_DAY` when the unit is no
 * longer days — a business calendar only advances whole days, so keeping the
 * mode on an hour-based SLA would claim a behaviour the engine does not apply.
 */
function withSlaDuration(sla: SlaConfig, parts: SlaDurationParts): SlaConfig {
  const value = Number.isFinite(parts.value) ? Math.trunc(parts.value) : 1;
  const duration = composeSlaDuration({ unit: parts.unit, value });

  return {
    ...sla,
    calendar: parts.unit === 'DAY' ? (sla.calendar ?? 'CALENDAR') : 'CALENDAR',
    duration,
  };
}

/** Keeps `escalateLevelsUp` only while the timeout action is `ESCALATE`. */
function withSlaTimeoutAction(
  sla: SlaConfig,
  onTimeout: SlaConfig['onTimeout'],
): SlaConfig {
  return onTimeout === 'ESCALATE'
    ? { ...sla, escalateLevelsUp: sla.escalateLevelsUp ?? 1, onTimeout }
    : { ...omitSlaKey(sla, 'escalateLevelsUp'), onTimeout };
}

function withSlaWarningAt(sla: SlaConfig, warningAt: number | null): SlaConfig {
  return warningAt === null
    ? omitSlaKey(sla, 'warningAt')
    : { ...sla, warningAt };
}

/**
 * Drops an optional SLA key rather than storing `undefined`, keeping the saved
 * workflow definition JSON free of dead settings.
 */
function omitSlaKey(
  sla: SlaConfig,
  key: 'escalateLevelsUp' | 'warningAt',
): SlaConfig {
  return Object.fromEntries(
    Object.entries(sla).filter(([entryKey]) => entryKey !== key),
  ) as SlaConfig;
}

function readApproverFallbackMode(value: string | null): ApproverFallbackMode {
  if (value === 'DIRECT' || value === 'POSITION') {
    return value;
  }

  return 'NONE';
}

// Switching the mode to a fixed member or a position starts it empty, so the
// user picks the target next; the self-approval flag starts off.
function readApproverFallbackModeDraft(
  value: string | null,
): ApproverResolverFallback {
  const mode = readApproverFallbackMode(value);

  if (mode === 'DIRECT') {
    return { memberId: '', type: 'DIRECT' };
  }

  if (mode === 'POSITION') {
    return { positionId: '', type: 'POSITION' };
  }

  return { type: 'NONE' };
}

function isWorkflowConnectionValid(
  connection: WorkflowConnectionCandidate,
  nodes: readonly WorkflowNode[],
): boolean {
  const sourceNode = connection.source
    ? (nodes.find((node) => node.id === connection.source) ?? null)
    : null;
  const targetNode = connection.target
    ? (nodes.find((node) => node.id === connection.target) ?? null)
    : null;

  return (
    Boolean(sourceNode) &&
    Boolean(targetNode) &&
    connection.source !== connection.target &&
    connection.sourceHandle === WORKFLOW_OUTPUT_HANDLE_ID &&
    connection.targetHandle === WORKFLOW_INPUT_HANDLE_ID &&
    Boolean(sourceNode && isWorkflowNodeOutputConnectable(sourceNode)) &&
    Boolean(targetNode && isWorkflowNodeInputConnectable(targetNode))
  );
}

function toggleSelectedEdgeId(
  edgeIds: readonly string[],
  edgeId: string,
): readonly string[] {
  return edgeIds.includes(edgeId)
    ? edgeIds.filter((currentEdgeId) => currentEdgeId !== edgeId)
    : [...edgeIds, edgeId];
}

function isWorkflowNodeInputConnectable(node: WorkflowNode): boolean {
  return node.type !== 'startEvent';
}

function isWorkflowNodeOutputConnectable(node: WorkflowNode): boolean {
  return node.type !== 'endEvent' && !isAsyncNotifyServiceTask(node);
}


function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    Boolean(target.closest('[contenteditable="true"]'))
  );
}

function readFormVersionSelectOptions(
  options: readonly PublishedFormVersionOption[],
): readonly FormVersionSelectOption[] {
  return options.map((option) => ({
    formDefinitionId: option.formDefinitionId,
    formName: option.formName,
    id: option.id,
    name: readFormVersionLabel(option.formName, option.version),
    schema: option.schema,
  }));
}

function readDryRunStatusLabel(status: string): string {
  if (status === 'COMPLETED') {
    return '完成';
  }

  if (status === 'PASSED') {
    return '通過';
  }

  if (status === 'SKIPPED') {
    return '略過';
  }

  if (status === 'STOPPED') {
    return '已停止';
  }

  if (status === 'WAITING') {
    return '將等待簽核';
  }

  return status;
}

function readWorkflowNodeTypeLabel(nodeType: string): string {
  return nodeType in NODE_TYPE_LABELS
    ? NODE_TYPE_LABELS[nodeType as WorkflowNode['type']]
    : nodeType;
}

function mergeSelectedOption(
  options: readonly FormVersionSelectOption[],
  selectedOption: FormVersionSelectOption | null,
): readonly FormVersionSelectOption[] {
  return selectedOption &&
    !options.some((option) => option.id === selectedOption.id)
    ? [selectedOption, ...options]
    : options;
}

function readMemberSelectOptions(
  options: readonly MemberProfileRecord[],
): readonly MemberSelectOption[] {
  return options.map((option) => ({
    displayName: option.name,
    email: option.email,
    id: option.memberId,
    memberId: option.memberId,
    name: formatMemberDisplayName(option.name, option.email),
  }));
}

function readDryRunInitiatorMetadataSnapshot(
  memberId: string,
  memberships: readonly MembershipRecord[],
  today: string,
): Readonly<Record<string, unknown>> {
  const activeMemberships = memberships.filter(
    (membership) =>
      membership.memberId === memberId &&
      isMembershipActiveOn(membership, today),
  );
  const primaryMembership = activeMemberships.reduce<MembershipRecord | null>(
    (currentPrimary, membership) =>
      currentPrimary && compareMembershipRecord(currentPrimary, membership) <= 0
        ? currentPrimary
        : membership,
    null,
  );

  return {
    customFields: {},
    managerMemberId: 'member-002',
    memberId,
    orgCode: 'HQ',
    orgUnitIds: readUniqueTexts(
      activeMemberships.map((membership) => membership.orgUnitId),
    ),
    positionId: primaryMembership?.positionId ?? null,
    positionIds: readUniqueTexts(
      activeMemberships.map((membership) => membership.positionId),
    ),
    primaryOrgUnitId: primaryMembership?.orgUnitId ?? null,
    roles: ['manager'],
  };
}

function compareMembershipRecord(
  left: MembershipRecord,
  right: MembershipRecord,
): number {
  if (left.isPrimary !== right.isPrimary) {
    return left.isPrimary ? -1 : 1;
  }

  return right.effectiveFrom.localeCompare(left.effectiveFrom);
}

function readUniqueTexts(
  values: readonly (string | null | undefined)[],
): readonly string[] {
  return values.reduce<readonly string[]>(
    (currentValues, value) =>
      value && !currentValues.includes(value)
        ? [...currentValues, value]
        : currentValues,
    [],
  );
}

/**
 * Appends the ids not seen yet, and — the one case an existing entry is
 * overwritten — upgrades an unresolved placeholder once the real profile
 * arrives. Without that upgrade a single failed profile fetch pinned the
 * "未知會員" sentinel for the whole session: the id counts as "seen", so
 * `resolveWorkflowMemberOptions` never asks for it again and every later
 * search result for that member was discarded as a duplicate.
 *
 * A resolved entry is never replaced by another resolved one, so a stale
 * search response still cannot overwrite a fresher name.
 *
 * Returns `currentOptions` itself when the merge is a no-op. The effect that
 * drives `resolveWorkflowMemberOptions` lists `memberOptions` in its
 * dependencies, so handing back a fresh array of identical entries re-runs it,
 * which re-requests the same ids, which merges the same entries again. A
 * failing profile fetch would loop on the API forever; identity is what stops
 * it, not the contents.
 */
function mergeMemberOptions(
  currentOptions: readonly MemberSelectOption[],
  nextOptions: readonly MemberSelectOption[],
): readonly MemberSelectOption[] {
  const resolvedById = new Map(
    nextOptions
      .filter((option) => !option.unresolved)
      .map((option) => [option.memberId, option] as const),
  );
  const currentOptionIds = new Set(
    currentOptions.map((option) => option.memberId),
  );
  const newOptions = nextOptions.filter(
    (option) => !currentOptionIds.has(option.memberId),
  );
  const upgradedOptions = currentOptions.map(
    (option) =>
      (option.unresolved ? resolvedById.get(option.memberId) : null) ?? option,
  );
  const changed =
    newOptions.length > 0 ||
    upgradedOptions.some((option, index) => option !== currentOptions[index]);

  return changed ? [...upgradedOptions, ...newOptions] : currentOptions;
}

function readWorkflowDirectMemberIds(
  definition: WorkflowDefinition,
): readonly string[] {
  return [
    ...new Set(
      definition.nodes.flatMap((node) => {
        if (node.type === 'userTask') {
          return readApproverResolverMemberIds(node.data.approverResolver);
        }

        if (node.type === 'serviceTask') {
          return node.data.action.type === 'NOTIFY'
            ? readApproverResolverMemberIds(node.data.action.recipients)
            : [];
        }

        return [];
      }),
    ),
  ];
}

function readNodeApproverSummary(
  node: WorkflowNode,
  memberOptions: readonly MemberSelectOption[],
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
  formSchema: FormDefinitionSchema | null,
  nodes: readonly NodeNameRecord[],
): string | null {
  if (node.type === 'userTask') {
    return readApproverResolverSummary(
      node.data.approverResolver,
      memberOptions,
      orgUnits,
      positions,
      formSchema,
      nodes,
    );
  }

  return null;
}

function readNodeApproverLines(
  node: WorkflowNode,
  memberOptions: readonly MemberSelectOption[],
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
  formSchema: FormDefinitionSchema | null,
  nodes: readonly NodeNameRecord[],
): readonly string[] | null {
  if (node.type !== 'serviceTask') {
    return null;
  }

  const action = node.data.action;
  const recipientLines =
    action.type === 'NOTIFY' && action.recipients.type !== 'DIRECT'
      ? [
          readApproverResolverSummary(
            action.recipients,
            memberOptions,
            orgUnits,
            positions,
            formSchema,
            nodes,
          ),
        ]
      : readServiceTaskMemberIds(action).map(
          (memberId) => readMemberSelectOption(memberOptions, memberId).name,
        );
  const webhookCount = readNotifyWebhookTargets(action).length;
  const lines = [
    ...recipientLines,
    ...(webhookCount ? [`Webhook ${webhookCount} 個`] : []),
  ];

  return lines.length ? lines : ['未指定知會對象'];
}

function readDryRunWebhookLabels(
  definition: WorkflowDefinition,
  nodeId: string,
  endpoints: readonly WorkflowWebhookEndpointRecord[],
): readonly Readonly<{ key: string; label: string }>[] {
  const node = definition.nodes.find((candidate) => candidate.id === nodeId);

  return node?.type === 'serviceTask' &&
    node.data.action.type === 'NOTIFY' &&
    isNotifyWebhookListEditable(node.data.action.webhooks)
    ? readNotifyWebhookTargets(node.data.action).map((target) => ({
        key: target.id,
        label:
          findNotifyWebhookEndpoint(endpoints, target.endpoint)?.label ??
          readNotifyWebhookEndpointOptionId(target.endpoint),
      }))
    : [];
}

function formatMemberDisplayName(name: string, email: string): string {
  return formatMemberLabel(name, email);
}

function readWorkflowViewport(
  definition: WorkflowDefinition,
  canvasElement: HTMLDivElement | null,
): Viewport | null {
  const canvasRect = canvasElement?.getBoundingClientRect();

  if (!canvasRect || definition.nodes.length === 0) {
    return null;
  }

  const bounds = definition.nodes.reduce(
    (currentBounds, node) => {
      const dimensions = readFlowNodeDimensions(node);

      return {
        maxX: Math.max(currentBounds.maxX, node.position.x + dimensions.width),
        maxY: Math.max(currentBounds.maxY, node.position.y + dimensions.height),
        minX: Math.min(currentBounds.minX, node.position.x),
        minY: Math.min(currentBounds.minY, node.position.y),
      };
    },
    {
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY,
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
    },
  );

  return getViewportForBounds(
    {
      height: bounds.maxY - bounds.minY,
      width: bounds.maxX - bounds.minX,
      x: bounds.minX,
      y: bounds.minY,
    },
    canvasRect.width,
    canvasRect.height,
    0.1,
    1,
    canvasRect.width < BPM_BREAKPOINTS.compact
      ? FLOW_COMPACT_FIT_PADDING
      : 0.2,
  );
}

/** The fields a condition can test or a service node can write: those with a value. */
function readConditionFieldOptions(
  schema: FormDefinitionSchema | null,
): readonly ConditionFieldOption[] {
  return (
    schema?.fields
      .filter((field) => field.type !== 'static_text')
      .map((field) => ({
        fieldType: field.type,
        id: field.fieldKey,
        name: `${field.label} (${field.fieldKey})`,
      })) ?? []
  );
}

function readConditionField(
  schema: FormDefinitionSchema | null,
  fieldKey: string | null,
): FormFieldDefinition | null {
  return fieldKey
    ? (schema?.fields.find((field) => field.fieldKey === fieldKey) ?? null)
    : null;
}

function readConditionValueOptions(
  field: FormFieldDefinition | null,
): readonly ConditionValueOption[] {
  if (!field) {
    return [];
  }

  if (field.type === 'boolean') {
    return [
      { id: 'true', name: '是' },
      { id: 'false', name: '否' },
    ];
  }

  if (isFormStaticOptionFieldDefinition(field)) {
    return field.options.map((option) => ({
      id: option.value,
      name: option.label,
    }));
  }

  return [];
}

function readServiceTaskMemberIds(action: ServiceAction): readonly string[] {
  return action.type === 'NOTIFY' && action.recipients.type === 'DIRECT'
    ? action.recipients.memberIds
    : [];
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
