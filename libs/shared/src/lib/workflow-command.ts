import { FormDefinitionSchema } from './form';
import { isFieldAccessEntryValid } from './field-access-lint';
import {
  ApproverResolver,
  DecisionPolicy,
  ExcludeInitiatorConfig,
  ExcludeFormMembersConfig,
  ExcludeNodeActorsConfig,
  FieldAccessEntry,
  NotificationChannel,
  NotificationOverride,
  ReturnBehavior,
  ReturnResubmitStrategy,
  ServiceAction,
  SlaConfig,
  WorkflowDefinition,
  WorkflowEdgeConditionOperator,
  WorkflowNodeTriggerMode,
  WorkflowEdge,
  WorkflowNode,
} from './workflow';
import {
  NodePaletteType,
  WorkflowEdgeIdFactory,
  createWorkflowEdge,
  createWorkflowNode,
  defaultWorkflowEdgeId,
  insertWorkflowNodeIntoDefinition,
  isDecisionPolicyUnsatisfiable,
  isExclusiveGatewaySourceEdge,
  isOrgManagerChainDecisionPolicyInvalid,
  isWorkflowConnectionValid,
  isWorkflowNodeOutputConnectable,
  isWorkflowNodeRemovable,
  normalizeDesignerWorkflowDefinition,
  readConditionExpression,
  readConditionField,
  readConditionLabel,
  readNextConditionOperator,
  readNextConditionValue,
  readNextWorkflowNodeIndex,
  readWorkflowDefinitionIssue,
  renameWorkflowNode,
  applyWorkflowNodeTriggerMode,
  hasWorkflowEntryCondition,
  setWorkflowNodeEntryCondition,
  WORKFLOW_OUTPUT_HANDLE_ID,
  WORKFLOW_INPUT_HANDLE_ID,
  convertConditionValue,
  readConditionOperatorIds,
  readConditionOperatorLabel,
  readConditionValueOptions,
  writeConditionValueList,
  type ConditionValueOption,
} from './workflow-graph';

/**
 * The serialisable command layer that the template designer — and the LLM
 * assistant — drive the workflow through. Every mutation a user can perform on
 * the canvas, node palette, or property form is expressed as one of these
 * commands, and {@link applyWorkflowCommand} is the single pure reducer that
 * applies them. The React controller and the LLM tool runtime both dispatch the
 * exact same commands, guaranteeing the assistant can do anything a user can.
 */

/** Everything the reducer needs as the single source of truth. */
export interface WorkflowDesignerState {
  /** Form schema bound to the template; needed to compile edge conditions. */
  readonly formSchema: FormDefinitionSchema | null;
  readonly definition: WorkflowDefinition;
  readonly editingEdgeId: string | null;
  readonly formDefinitionVersionId: string | null;
  readonly initiatorPolicyCel: string | null;
  readonly selectedEdgeIds: readonly string[];
  readonly selectedNodeId: string | null;
}

/** Where a newly added node should be wired in. */
export interface WorkflowNodeAnchor {
  /** Insert the node onto this edge, splitting it. */
  readonly edgeId?: string | null;
  /** Insert the node after this node. */
  readonly afterNodeId?: string | null;
}

export type WorkflowCommand =
  // ── Node primitives ──
  | {
      readonly type: 'addNode';
      readonly nodeType: NodePaletteType;
      readonly anchor?: WorkflowNodeAnchor;
    }
  | {
      readonly type: 'renameNode';
      readonly nodeId: string;
      readonly label: string;
    }
  | { readonly type: 'deleteNode'; readonly nodeId: string }
  | {
      /**
       * Copies a user task, service task or gateway with its settings and
       * wires the copy in right after the original, then selects it.
       */
      readonly type: 'duplicateNode';
      readonly nodeId: string;
    }
  | {
      readonly type: 'setNodeTriggerMode';
      readonly nodeId: string;
      readonly triggerMode: WorkflowNodeTriggerMode;
    }
  | {
      /**
       * Sets, or with blank text removes, the condition under which a user
       * task or service task runs; when it is not met the node is skipped.
       */
      readonly type: 'setNodeEntryCondition';
      readonly nodeId: string;
      readonly condition: string;
    }
  | {
      readonly type: 'setUserTaskApprover';
      readonly nodeId: string;
      readonly approverResolver: ApproverResolver;
    }
  | {
      /** Turns the 退回 action of this user task on or off. */
      readonly type: 'setUserTaskAllowReturn';
      readonly nodeId: string;
      readonly allowReturn: boolean;
    }
  | {
      readonly type: 'setUserTaskReturnAllowedTargets';
      readonly nodeId: string;
      readonly allowedTargets: ReturnBehavior['allowedTargets'];
      /**
       * `PREVIOUS` only: `true` returns to the nearest earlier stage someone
       * approved, `false` to the plain previous node. Omitted keeps the
       * stored flag; any other `allowedTargets` drops it when it is `false`.
       */
      readonly returnToLastApprovedStage?: boolean;
    }
  | {
      /**
       * Which channels tell the signers of this user task about it. `null`
       * goes back to the host's default channels.
       */
      readonly type: 'setUserTaskNotificationChannels';
      readonly nodeId: string;
      readonly channels: readonly NotificationChannel[] | null;
    }
  | {
      readonly type: 'setUserTaskReturnResubmitStrategy';
      readonly nodeId: string;
      readonly resubmitStrategy: ReturnResubmitStrategy;
    }
  | {
      readonly type: 'setUserTaskReturnRequireComment';
      readonly nodeId: string;
      readonly requireComment: boolean;
    }
  | {
      /**
       * Requires a comment whenever a person approves at this node. `false`
       * removes the key, which is the "unchanged behaviour" default.
       */
      readonly type: 'setUserTaskRequireApprovalComment';
      readonly nodeId: string;
      readonly requireApprovalComment: boolean;
    }
  | {
      /** Replaces the node SLA outright; `null` removes the SLA entirely. */
      readonly type: 'setUserTaskSla';
      readonly nodeId: string;
      readonly sla: SlaConfig | null;
    }
  | {
      /** Replaces how many of the resolved approvers have to decide. */
      readonly type: 'setUserTaskDecisionPolicy';
      readonly nodeId: string;
      readonly decisionPolicy: DecisionPolicy;
    }
  | {
      /**
       * Separation of duties: keeps the initiator out of this node's approvers.
       * `null` removes the setting entirely.
       */
      readonly type: 'setUserTaskExcludeInitiator';
      readonly nodeId: string;
      readonly excludeInitiator: ExcludeInitiatorConfig | null;
    }
  | {
      /**
       * Separation of duties between stages: keeps the people who approved the
       * listed earlier user tasks out of this node's approvers. `null` removes
       * the setting entirely.
       */
      readonly type: 'setUserTaskExcludeNodeActors';
      readonly nodeId: string;
      readonly excludeNodeActors: ExcludeNodeActorsConfig | null;
    }
  | {
      /**
       * Separation of duties against the form: keeps the people picked in the
       * listed member fields out of this node's approvers. `null` removes the
       * setting entirely.
       */
      readonly type: 'setUserTaskExcludeFormMembers';
      readonly nodeId: string;
      readonly excludeFormMembers: ExcludeFormMembersConfig | null;
    }
  | {
      readonly type: 'setUserTaskOptions';
      readonly nodeId: string;
      readonly allowAddSigner?: boolean;
      readonly allowReject?: boolean;
      readonly allowTransfer?: boolean;
      readonly description?: string;
    }
  | {
      /**
       * Writes the field access of every user task at once, the way the
       * designer's field access matrix applies: each node gets the entries
       * listed for it, in order, and a user task with none listed loses its
       * `fieldAccess` key. Pass the whole matrix, not a change set —
       * unless `nodeIds` is given: then only those user tasks are rewritten,
       * every other node keeps what it has, and an entry for a node outside
       * `nodeIds` is refused.
       */
      readonly type: 'setFieldAccessMatrix';
      readonly entries: readonly FieldAccessMatrixEntry[];
      readonly nodeIds?: readonly string[];
    }
  | {
      /**
       * Drops the deprecated `fieldPermissions` key from a user task. Nothing
       * is converted into `fieldAccess`: the old key was never enforced, so
       * what it held means nothing.
       */
      readonly type: 'removeLegacyFieldPermissions';
      readonly nodeId: string;
    }
  | {
      readonly type: 'setServiceAction';
      readonly nodeId: string;
      readonly action: ServiceAction;
    }
  | {
      readonly type: 'setEndState';
      readonly nodeId: string;
      readonly endState: 'APPROVED' | 'REJECTED';
    }
  // ── Edge primitives ──
  | {
      readonly type: 'connectEdge';
      readonly source: string;
      readonly target: string;
    }
  | { readonly type: 'deleteEdge'; readonly edgeId: string }
  | {
      readonly type: 'setEdgeCondition';
      readonly edgeId: string;
      readonly fieldKey?: string | null;
      readonly operator?: WorkflowEdgeConditionOperator | null;
      readonly value?: string | null;
      /**
       * The options of a `CONTAINS_ANY` condition, in place of `value`. The
       * command is rejected when the condition would not be `CONTAINS_ANY`, or
       * when one of them is not an option of the field.
       */
      readonly values?: readonly string[];
      /**
       * Names for values the form schema does not list: the org units, for an
       * `org_unit` field. Only the line's label reads them; an id without a
       * name is shown as it is.
       */
      readonly valueOptions?: readonly ConditionValueOption[];
    }
  | {
      readonly type: 'setEdgeDefault';
      readonly edgeId: string;
      readonly isDefault: boolean;
    }
  // ── Form / policy ──
  | {
      readonly type: 'bindForm';
      readonly formDefinitionVersionId: string | null;
      readonly formSchema: FormDefinitionSchema | null;
    }
  | {
      readonly type: 'setInitiatorPolicyCel';
      readonly cel: string | null;
    }
  // ── Selection ──
  | { readonly type: 'selectNode'; readonly nodeId: string | null }
  | { readonly type: 'selectEdges'; readonly edgeIds: readonly string[] }
  // ── Layout ──
  | { readonly type: 'autoLayout' };

/** One `fieldAccess` entry of `setFieldAccessMatrix`, with its node. */
export interface FieldAccessMatrixEntry extends FieldAccessEntry {
  readonly nodeId: string;
}

/** High-level intents that fold into a sequence of primitive commands. */
export type WorkflowMacroCommand =
  | {
      readonly type: 'insertApprovalStep';
      readonly approverResolver: ApproverResolver;
      readonly label?: string;
      readonly anchor?: WorkflowNodeAnchor;
    }
  | {
      readonly type: 'insertNotification';
      readonly action: ServiceAction;
      readonly label?: string;
      readonly anchor?: WorkflowNodeAnchor;
    }
  | {
      readonly type: 'insertConditionalBranch';
      readonly label?: string;
      readonly anchor?: WorkflowNodeAnchor;
    };

export type AnyWorkflowCommand = WorkflowCommand | WorkflowMacroCommand;

/** Side-effect hints for the React controller (pixel layout/viewport). */
export interface WorkflowCommandEffects {
  /** Topology changed — controller should re-run dagre layout + viewport. */
  readonly layout: boolean;
}

export interface WorkflowCommandResult {
  readonly state: WorkflowDesignerState;
  /** Whether the command actually changed state. */
  readonly changed: boolean;
  /** Human-facing reason the command was a no-op / rejected, else null. */
  readonly error: string | null;
  /** Post-apply validation issue (same text the Save button uses), else null. */
  readonly issue: string | null;
  readonly effects: WorkflowCommandEffects;
}

export interface WorkflowCommandOptions {
  /** Injectable edge id factory for deterministic runs (tests, replay). */
  readonly createEdgeId?: WorkflowEdgeIdFactory;
}

const NO_EFFECTS: WorkflowCommandEffects = { layout: false };
const LAYOUT_EFFECTS: WorkflowCommandEffects = { layout: true };

function finalize(
  state: WorkflowDesignerState,
  changed: boolean,
  effects: WorkflowCommandEffects,
  error: string | null = null,
): WorkflowCommandResult {
  return {
    changed,
    effects,
    error,
    issue: readWorkflowDefinitionIssue(state.definition),
    state,
  };
}

function reject(
  state: WorkflowDesignerState,
  error: string,
): WorkflowCommandResult {
  return finalize(state, false, NO_EFFECTS, error);
}

/**
 * Apply a single primitive command. Pure: same input → same output (given a
 * deterministic edge id factory). Topology-changing commands set
 * `effects.layout` so the controller can run dagre afterwards.
 */
export function applyWorkflowCommand(
  state: WorkflowDesignerState,
  command: WorkflowCommand,
  options: WorkflowCommandOptions = {},
): WorkflowCommandResult {
  const createEdgeId = options.createEdgeId ?? defaultWorkflowEdgeId;

  switch (command.type) {
    case 'addNode':
      return applyAddNode(state, command, createEdgeId);
    case 'renameNode':
      return applyRenameNode(state, command);
    case 'deleteNode':
      return applyDeleteNode(state, command);
    case 'duplicateNode':
      return applyDuplicateNode(state, command, createEdgeId);
    case 'setNodeTriggerMode':
      return applySetNodeTriggerMode(state, command);
    case 'setNodeEntryCondition':
      return applySetNodeEntryCondition(state, command);
    case 'setUserTaskApprover':
      return applySetUserTaskApprover(state, command);
    case 'setUserTaskAllowReturn':
      return mapNode(
        state,
        command.nodeId,
        (node) =>
          node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  returnBehavior: {
                    ...node.data.returnBehavior,
                    allowReturn: command.allowReturn,
                  },
                },
              }
            : node,
        'userTask',
      );
    case 'setUserTaskReturnAllowedTargets':
      return applySetUserTaskReturnAllowedTargets(state, command);
    case 'setUserTaskReturnResubmitStrategy':
      return applySetUserTaskReturnResubmitStrategy(state, command);
    case 'setUserTaskReturnRequireComment':
      return applySetUserTaskReturnRequireComment(state, command);
    case 'setUserTaskRequireApprovalComment':
      return applySetUserTaskRequireApprovalComment(state, command);
    case 'setUserTaskSla':
      return applySetUserTaskSla(state, command);
    case 'setUserTaskExcludeInitiator':
      return applySetUserTaskExcludeInitiator(state, command);
    case 'setUserTaskExcludeNodeActors':
      return applySetUserTaskExcludeNodeActors(state, command);
    case 'setUserTaskExcludeFormMembers':
      return applySetUserTaskExcludeFormMembers(state, command);
    case 'setUserTaskDecisionPolicy':
      return applySetUserTaskDecisionPolicy(state, command);
    case 'setUserTaskOptions':
      return applySetUserTaskOptions(state, command);
    case 'setFieldAccessMatrix':
      return applySetFieldAccessMatrix(state, command);
    case 'removeLegacyFieldPermissions':
      return mapNode(
        state,
        command.nodeId,
        (node) =>
          node.type === 'userTask'
            ? { ...node, data: omitKey(node.data, 'fieldPermissions') }
            : node,
        'userTask',
      );
    case 'setUserTaskNotificationChannels':
      return applySetUserTaskNotificationChannels(state, command);
    case 'setServiceAction':
      return applySetServiceAction(state, command);
    case 'setEndState':
      return applySetEndState(state, command);
    case 'connectEdge':
      return applyConnectEdge(state, command, createEdgeId);
    case 'deleteEdge':
      return applyDeleteEdge(state, command);
    case 'setEdgeCondition':
      return applySetEdgeCondition(state, command);
    case 'setEdgeDefault':
      return applySetEdgeDefault(state, command);
    case 'bindForm':
      return applyBindForm(state, command);
    case 'setInitiatorPolicyCel':
      return applySetInitiatorPolicyCel(state, command);
    case 'selectNode':
      return finalize(
        { ...state, selectedNodeId: command.nodeId, selectedEdgeIds: [] },
        true,
        NO_EFFECTS,
      );
    case 'selectEdges':
      return finalize(
        { ...state, selectedEdgeIds: command.edgeIds, selectedNodeId: null },
        true,
        NO_EFFECTS,
      );
    case 'autoLayout':
      return finalize(state, true, LAYOUT_EFFECTS);
    default:
      return assertNever(command);
  }
}

/**
 * Apply a high-level macro by expanding it into primitive commands. The added
 * node's id is deterministic (`<nodeType>_<nextIndex>`), so follow-up commands
 * can target it without depending on the post-insert selection.
 */
export function applyWorkflowMacroCommand(
  state: WorkflowDesignerState,
  command: WorkflowMacroCommand,
  options: WorkflowCommandOptions = {},
): WorkflowCommandResult {
  return applyWorkflowCommands(
    state,
    expandMacroCommand(state, command),
    options,
  );
}

/** Apply a batch of primitive commands in order, threading state. */
export function applyWorkflowCommands(
  state: WorkflowDesignerState,
  commands: readonly WorkflowCommand[],
  options: WorkflowCommandOptions = {},
): WorkflowCommandResult {
  return commands.reduce<WorkflowCommandResult>(
    (accumulator, command) => {
      const next = applyWorkflowCommand(accumulator.state, command, options);

      return {
        ...next,
        changed: accumulator.changed || next.changed,
        effects: {
          layout: accumulator.effects.layout || next.effects.layout,
        },
        // Keep the first hard error encountered.
        error: accumulator.error ?? next.error,
      };
    },
    finalize(state, false, NO_EFFECTS),
  );
}

/**
 * Expand a high-level macro into the primitive command sequence that realises
 * it. The next node id is derived from the same deterministic rule
 * {@link applyAddNode} uses, so post-add commands can target it directly.
 */
export function expandMacroCommand(
  state: WorkflowDesignerState,
  command: WorkflowMacroCommand,
): readonly WorkflowCommand[] {
  if (command.type === 'insertApprovalStep') {
    const nodeId = readNextWorkflowNodeId(state, 'userTask');

    return [
      { type: 'addNode', nodeType: 'userTask', anchor: command.anchor },
      {
        type: 'setUserTaskApprover',
        nodeId,
        approverResolver: command.approverResolver,
      },
      ...(command.label === undefined
        ? []
        : [{ type: 'renameNode', nodeId, label: command.label } as const]),
    ];
  }

  if (command.type === 'insertNotification') {
    const nodeId = readNextWorkflowNodeId(state, 'serviceTask');

    return [
      { type: 'addNode', nodeType: 'serviceTask', anchor: command.anchor },
      { type: 'setServiceAction', nodeId, action: command.action },
      ...(command.label === undefined
        ? []
        : [{ type: 'renameNode', nodeId, label: command.label } as const]),
    ];
  }

  const nodeId = readNextWorkflowNodeId(state, 'exclusiveGateway');

  return [
    { type: 'addNode', nodeType: 'exclusiveGateway', anchor: command.anchor },
    ...(command.label === undefined
      ? []
      : [{ type: 'renameNode', nodeId, label: command.label } as const]),
  ];
}

/** The id {@link applyAddNode} will assign to the next node of this type. */
function readNextWorkflowNodeId(
  state: WorkflowDesignerState,
  nodeType: NodePaletteType,
): string {
  return `${nodeType}_${readNextWorkflowNodeIndex(
    state.definition.nodes,
    nodeType,
  )}`;
}

// ── Node command handlers ──────────────────────────────────────────────────

function applyAddNode(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'addNode' }>,
  createEdgeId: WorkflowEdgeIdFactory,
): WorkflowCommandResult {
  const nodeIndex = readNextWorkflowNodeIndex(
    state.definition.nodes,
    command.nodeType,
  );
  const node = createWorkflowNode(command.nodeType, nodeIndex);
  // A named node wins over whatever edge happens to be selected.
  const selectedEdgeId =
    command.anchor?.edgeId ??
    (!command.anchor?.afterNodeId && state.selectedEdgeIds.length === 1
      ? state.selectedEdgeIds[0]
      : null);
  const selectedNodeId =
    command.anchor?.afterNodeId ??
    (command.anchor?.edgeId ? null : state.selectedNodeId);

  if (node.type === 'endEvent') {
    return applyAddEndNode(
      state,
      node,
      { edgeId: selectedEdgeId, nodeId: selectedNodeId },
      createEdgeId,
    );
  }

  const inserted = insertWorkflowNodeIntoDefinition({
    createId: createEdgeId,
    definition: state.definition,
    node,
    selectedEdgeId,
    selectedNodeId,
  });

  return finalize(
    {
      ...state,
      definition: normalizeDesignerWorkflowDefinition(inserted.definition),
      editingEdgeId: inserted.editingEdgeId,
      selectedEdgeIds: inserted.selectedEdgeIds,
      selectedNodeId: inserted.selectedNodeId,
    },
    true,
    LAYOUT_EFFECTS,
  );
}

const END_NODE_PLACE_ERROR =
  '「結束」要加在條件分流上：先新增「條件分流」，選取它再新增「結束」。';

/**
 * An end closes a path instead of sitting on it. After an ordinary stage that
 * already goes on somewhere it would open a second path that runs at the same
 * time, and on a path that is the only way to the next stage it would cut that
 * stage off, so both are refused.
 */
function applyAddEndNode(
  state: WorkflowDesignerState,
  node: WorkflowNode,
  anchor: Readonly<{ edgeId: string | null; nodeId: string | null }>,
  createEdgeId: WorkflowEdgeIdFactory,
): WorkflowCommandResult {
  const { edges, nodes } = state.definition;
  const anchorEdge = edges.find((edge) => edge.id === anchor.edgeId);
  const edgeSource = nodes.find(
    (candidate) => candidate.id === anchorEdge?.source,
  );
  const targetStaysReachable =
    anchorEdge !== undefined &&
    edges.some(
      (edge) => edge.id !== anchorEdge.id && edge.target === anchorEdge.target,
    );
  // A new gateway leaves its only branch selected: an end added then is one
  // more branch of that gateway.
  const anchorNode =
    anchorEdge !== undefined
      ? edgeSource
      : nodes.find((candidate) => candidate.id === anchor.nodeId);
  const commit = (
    nextEdges: readonly WorkflowEdge[],
    conditionEdgeId: string | null,
  ): WorkflowCommandResult =>
    finalize(
      {
        ...state,
        definition: normalizeDesignerWorkflowDefinition({
          ...state.definition,
          edges: nextEdges,
          nodes: [...nodes, node],
        }),
        editingEdgeId: conditionEdgeId,
        selectedEdgeIds: conditionEdgeId ? [conditionEdgeId] : [],
        selectedNodeId: conditionEdgeId ? null : node.id,
      },
      true,
      LAYOUT_EFFECTS,
    );

  // The path keeps its condition; only where it leads changes.
  if (anchorEdge && targetStaysReachable) {
    return commit(
      edges.map((edge) =>
        edge.id === anchorEdge.id ? { ...edge, target: node.id } : edge,
      ),
      null,
    );
  }

  if (!anchorNode) {
    return commit(edges, null);
  }

  const isGateway = anchorNode.type === 'exclusiveGateway';

  if (
    !isWorkflowNodeOutputConnectable(anchorNode) ||
    (!isGateway && edges.some((edge) => edge.source === anchorNode.id))
  ) {
    return reject(state, END_NODE_PLACE_ERROR);
  }

  const edge = createWorkflowEdge(anchorNode.id, node.id, {}, createEdgeId);

  return commit([...edges, edge], isGateway ? edge.id : null);
}

function applyRenameNode(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'renameNode' }>,
): WorkflowCommandResult {
  return mapNode(state, command.nodeId, (node) =>
    renameWorkflowNode(node, command.label),
  );
}

/** The designer has no screen for `stageMove`, so a deleted target leaves with its stage. */
function withoutStageMoveTarget(
  node: WorkflowNode,
  deletedNodeId: string,
): WorkflowNode {
  // A draft is not shape-checked: the setting may carry no list.
  const listed: unknown =
    node.type === 'userTask' ? node.data.stageMove?.targetNodeIds : undefined;

  if (
    node.type !== 'userTask' ||
    !Array.isArray(listed) ||
    !listed.includes(deletedNodeId)
  ) {
    return node;
  }

  const { stageMove, ...data } = node.data;
  const targetNodeIds = listed.filter((id) => id !== deletedNodeId);

  return {
    ...node,
    data:
      targetNodeIds.length > 0
        ? { ...data, stageMove: { ...stageMove, targetNodeIds } }
        : data,
  };
}

function applyDeleteNode(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'deleteNode' }>,
): WorkflowCommandResult {
  const node = state.definition.nodes.find(
    (candidate) => candidate.id === command.nodeId,
  );

  if (!node) {
    return reject(state, `找不到節點：${command.nodeId}`);
  }

  if (!isWorkflowNodeRemovable(node, state.definition.nodes)) {
    return reject(state, '開始節點與最後一個結束節點無法刪除。');
  }

  const definition = normalizeDesignerWorkflowDefinition({
    ...state.definition,
    edges: state.definition.edges.filter(
      (edge) => edge.source !== node.id && edge.target !== node.id,
    ),
    nodes: state.definition.nodes
      .filter((candidate) => candidate.id !== node.id)
      .map((candidate) => withoutStageMoveTarget(candidate, node.id)),
  });

  // Deleting preserves the remaining nodes' manual positions (matches the
  // original designer); tidying is an explicit `autoLayout` step.
  return finalize(
    {
      ...state,
      definition,
      editingEdgeId: null,
      selectedEdgeIds: [],
      selectedNodeId: 'start',
    },
    true,
    NO_EFFECTS,
  );
}

function applyDuplicateNode(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'duplicateNode' }>,
  createEdgeId: WorkflowEdgeIdFactory,
): WorkflowCommandResult {
  const source = state.definition.nodes.find(
    (candidate) => candidate.id === command.nodeId,
  );

  if (!source) {
    return reject(state, `找不到節點：${command.nodeId}`);
  }

  if (
    source.type === 'startEvent' ||
    source.type === 'endEvent' ||
    source.type === 'parallelGateway'
  ) {
    return reject(state, '這個節點無法複製。');
  }

  const nodeIndex = readNextWorkflowNodeIndex(
    state.definition.nodes,
    source.type,
  );
  const copy = {
    ...source,
    data: { ...source.data, label: `${source.data.label}（複本）` },
    id: `${source.type}_${nodeIndex}`,
    position: {
      x: source.position.x + 48,
      y: source.position.y + 42,
    },
  } as WorkflowDefinition['nodes'][number];
  const inserted = insertWorkflowNodeIntoDefinition({
    createId: createEdgeId,
    definition: state.definition,
    node: copy,
    selectedEdgeId: null,
    selectedNodeId: source.id,
  });

  return finalize(
    {
      ...state,
      definition: normalizeDesignerWorkflowDefinition(inserted.definition),
      editingEdgeId: inserted.editingEdgeId,
      selectedEdgeIds: inserted.selectedEdgeIds,
      selectedNodeId: inserted.selectedNodeId,
    },
    true,
    LAYOUT_EFFECTS,
  );
}

function applySetNodeEntryCondition(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setNodeEntryCondition' }>,
): WorkflowCommandResult {
  const node = state.definition.nodes.find((n) => n.id === command.nodeId);

  if (!node) {
    return reject(state, `找不到節點：${command.nodeId}`);
  }

  if (!hasWorkflowEntryCondition(node)) {
    return reject(state, '只有簽核關卡與系統節點可以設定進入條件。');
  }

  return finalize(
    {
      ...state,
      definition: setWorkflowNodeEntryCondition(
        state.definition,
        command.nodeId,
        command.condition,
      ),
    },
    true,
    NO_EFFECTS,
  );
}

function applySetNodeTriggerMode(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setNodeTriggerMode' }>,
): WorkflowCommandResult {
  const node = state.definition.nodes.find((n) => n.id === command.nodeId);

  if (node?.type === 'startEvent') {
    return reject(state, '開始節點沒有觸發模式。');
  }

  return mapNode(state, command.nodeId, (target) =>
    applyWorkflowNodeTriggerMode(target, command.triggerMode),
  );
}

/**
 * Changing the approver used to reset `decisionPolicy` to `SINGLE`
 * unconditionally, because a policy's meaning depends entirely on how many
 * approvers the node resolves to. That was a blunt safety net from when the
 * policy was not author-visible: losing a setting nobody had chosen cost
 * nothing.
 *
 * Now that the designer exposes the field, the reset is destructive, so it is
 * narrowed to the case it was actually protecting against — a policy the new
 * approver set can never satisfy, which would leave the task permanently
 * incomplete. A policy that still works is carried across.
 *
 * The check lives here rather than in the designer so that every path agrees:
 * the LLM toolset's `set_user_task_approver` runs this same reducer, and when
 * the rule lived in the React view an assistant asked to change an approver
 * destroyed an author's quorum while the same edit through the UI kept it.
 *
 * An `ORG_MANAGER_CHAIN` approver needs every manager on the chain to sign, so
 * a policy that lets one of them close the node is replaced by `SEQUENTIAL`
 * (the chain signs bottom-up, nearest manager first; `PARALLEL_ALL` is the
 * other chain-compatible option and is kept when the author already chose it)
 * in the same update.
 */
function applySetUserTaskApprover(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskApprover' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              approverResolver: command.approverResolver,
              decisionPolicy: isOrgManagerChainDecisionPolicyInvalid(
                command.approverResolver,
                node.data.decisionPolicy,
              )
                ? { type: 'SEQUENTIAL' }
                : isDecisionPolicyUnsatisfiable(
                      node.data.decisionPolicy,
                      command.approverResolver,
                    )
                  ? { type: 'SINGLE' }
                  : (node.data.decisionPolicy ?? { type: 'SINGLE' }),
            },
          }
        : node,
    'userTask',
  );
}

function applySetUserTaskReturnAllowedTargets(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskReturnAllowedTargets' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              returnBehavior: withReturnTarget(
                node.data.returnBehavior,
                command,
              ),
            },
          }
        : node,
    'userTask',
  );
}

/** `false` drops the flag, so a definition that never used it reads the same. */
function withReturnTarget(
  behavior: ReturnBehavior,
  {
    allowedTargets,
    returnToLastApprovedStage = behavior.returnToLastApprovedStage,
  }: Pick<ReturnBehavior, 'allowedTargets' | 'returnToLastApprovedStage'>,
): ReturnBehavior {
  return {
    ...omitKey(behavior, 'returnToLastApprovedStage'),
    allowedTargets,
    ...(returnToLastApprovedStage ? { returnToLastApprovedStage: true } : {}),
  };
}

function applySetUserTaskNotificationChannels(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskNotificationChannels' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      const customTemplate = node.data.notification?.customTemplate;
      const notification: NotificationOverride = {
        ...(command.channels?.length ? { channels: command.channels } : {}),
        ...(customTemplate === undefined ? {} : { customTemplate }),
      };

      return {
        ...node,
        data: {
          ...omitKey(node.data, 'notification'),
          ...(Object.keys(notification).length > 0 ? { notification } : {}),
        },
      };
    },
    'userTask',
  );
}

function applySetUserTaskReturnResubmitStrategy(
  state: WorkflowDesignerState,
  command: Extract<
    WorkflowCommand,
    { type: 'setUserTaskReturnResubmitStrategy' }
  >,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              returnBehavior: {
                ...node.data.returnBehavior,
                resubmitStrategy: command.resubmitStrategy,
              },
            },
          }
        : node,
    'userTask',
  );
}

/** Returns a copy of `value` without `key`, leaving the input untouched. */
function omitKey<TValue extends object, TKey extends keyof TValue & string>(
  value: TValue,
  key: TKey,
): Omit<TValue, TKey> {
  return Object.fromEntries(
    Object.entries(value).filter(([entryKey]) => entryKey !== key),
  ) as Omit<TValue, TKey>;
}

function applySetUserTaskReturnRequireComment(
  state: WorkflowDesignerState,
  command: Extract<
    WorkflowCommand,
    { type: 'setUserTaskReturnRequireComment' }
  >,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              returnBehavior: {
                ...node.data.returnBehavior,
                requireComment: command.requireComment,
              },
            },
          }
        : node,
    'userTask',
  );
}

function applySetUserTaskRequireApprovalComment(
  state: WorkflowDesignerState,
  command: Extract<
    WorkflowCommand,
    { type: 'setUserTaskRequireApprovalComment' }
  >,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      // Off drops the key entirely: an absent field is the "unchanged
      // behaviour" definition, and the saved JSON stays clean.
      if (!command.requireApprovalComment) {
        return {
          ...node,
          data: omitKey(node.data, 'requireApprovalComment'),
        };
      }

      return {
        ...node,
        data: { ...node.data, requireApprovalComment: true },
      };
    },
    'userTask',
  );
}

function applySetUserTaskDecisionPolicy(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskDecisionPolicy' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      return {
        ...node,
        data: { ...node.data, decisionPolicy: command.decisionPolicy },
      };
    },
    'userTask',
  );
}

function applySetUserTaskSla(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskSla' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      if (!command.sla) {
        // Drop the key entirely rather than storing `undefined`, so the saved
        // definition JSON stays clean for templates that never used an SLA.
        return { ...node, data: omitKey(node.data, 'sla') };
      }

      return { ...node, data: { ...node.data, sla: command.sla } };
    },
    'userTask',
  );
}

function applySetUserTaskExcludeInitiator(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskExcludeInitiator' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      // Off drops the key entirely: an absent field is the "unchanged
      // behaviour" definition, and the saved JSON stays clean.
      if (!command.excludeInitiator) {
        return { ...node, data: omitKey(node.data, 'excludeInitiator') };
      }

      return {
        ...node,
        data: { ...node.data, excludeInitiator: command.excludeInitiator },
      };
    },
    'userTask',
  );
}

function applySetUserTaskExcludeNodeActors(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskExcludeNodeActors' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      // Off drops the key entirely, like `excludeInitiator`: an absent field is
      // the "unchanged behaviour" definition.
      if (!command.excludeNodeActors) {
        return { ...node, data: omitKey(node.data, 'excludeNodeActors') };
      }

      return {
        ...node,
        data: { ...node.data, excludeNodeActors: command.excludeNodeActors },
      };
    },
    'userTask',
  );
}

function applySetUserTaskExcludeFormMembers(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskExcludeFormMembers' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) => {
      if (node.type !== 'userTask') {
        return node;
      }

      // Off drops the key entirely, like the other exclusions.
      if (!command.excludeFormMembers) {
        return { ...node, data: omitKey(node.data, 'excludeFormMembers') };
      }

      return {
        ...node,
        data: { ...node.data, excludeFormMembers: command.excludeFormMembers },
      };
    },
    'userTask',
  );
}

function applySetFieldAccessMatrix(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setFieldAccessMatrix' }>,
): WorkflowCommandResult {
  const userTaskIds = new Set(
    state.definition.nodes
      .filter((node) => node.type === 'userTask')
      .map((node) => node.id),
  );
  const notUserTask = command.entries.find(
    (entry) => !userTaskIds.has(entry.nodeId),
  );

  if (notUserTask) {
    return reject(state, `節點 ${notUserTask.nodeId} 不是簽核節點。`);
  }

  const scopeNodeIds =
    command.nodeIds === undefined ? null : new Set(command.nodeIds);
  const scopeNotUserTask = command.nodeIds?.find(
    (nodeId) => !userTaskIds.has(nodeId),
  );

  if (scopeNotUserTask !== undefined) {
    return reject(state, `節點 ${scopeNotUserTask} 不是簽核節點。`);
  }

  const outsideScope =
    scopeNodeIds === null
      ? undefined
      : command.entries.find((entry) => !scopeNodeIds.has(entry.nodeId));

  if (outsideScope) {
    return reject(
      state,
      `節點 ${outsideScope.nodeId} 不在這次要改寫的 nodeIds 裡。`,
    );
  }

  const malformed = command.entries.find(
    (entry): boolean => !isFieldAccessEntryValid(entry),
  );

  if (malformed) {
    return reject(
      state,
      `節點 ${malformed.nodeId} 的欄位設定格式不正確：${JSON.stringify(malformed)}`,
    );
  }

  const keys = command.entries.map(
    (entry) => `${entry.nodeId}\u0000${entry.fieldKey}`,
  );
  const duplicate = command.entries.find(
    (_, index) => keys.indexOf(keys[index]) !== index,
  );

  if (duplicate) {
    return reject(
      state,
      `節點 ${duplicate.nodeId} 的欄位 ${duplicate.fieldKey} 重複設定。`,
    );
  }

  const definition = {
    ...state.definition,
    nodes: state.definition.nodes.map((node) => {
      if (
        node.type !== 'userTask' ||
        (scopeNodeIds !== null && !scopeNodeIds.has(node.id))
      ) {
        return node;
      }

      const fieldAccess = command.entries
        .filter((entry) => entry.nodeId === node.id)
        .map(({ columns, display, fieldKey, fill }): FieldAccessEntry => ({
          display,
          fieldKey,
          fill,
          ...(columns === undefined
            ? {}
            : {
                columns: columns.map(({ columnKey, fill: columnFill }) => ({
                  columnKey,
                  fill: columnFill,
                })),
              }),
        }));

      return fieldAccess.length
        ? { ...node, data: { ...node.data, fieldAccess } }
        : { ...node, data: omitKey(node.data, 'fieldAccess') };
    }),
  };

  return finalize({ ...state, definition }, true, NO_EFFECTS);
}

function applySetUserTaskOptions(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setUserTaskOptions' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              ...(command.allowAddSigner === undefined
                ? {}
                : { allowAddSigner: command.allowAddSigner }),
              ...(command.allowReject === undefined
                ? {}
                : { allowReject: command.allowReject }),
              ...(command.allowTransfer === undefined
                ? {}
                : { allowTransfer: command.allowTransfer }),
              ...(command.description === undefined
                ? {}
                : { description: command.description }),
            },
          }
        : node,
    'userTask',
  );
}

function applySetServiceAction(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setServiceAction' }>,
): WorkflowCommandResult {
  const result = mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'serviceTask'
        ? {
            ...node,
            data: {
              ...node.data,
              action: readNextServiceAction(node.data.action, command.action),
            },
          }
        : node,
    'serviceTask',
  );

  if (!result.changed) {
    return result;
  }

  // Switching a service task to async NOTIFY drops its outgoing edges
  // (normalizeDesignerWorkflowDefinition). The original designer did not
  // relayout here, so neither do we — positions are preserved.
  return finalize(
    {
      ...result.state,
      definition: normalizeDesignerWorkflowDefinition(result.state.definition),
    },
    true,
    NO_EFFECTS,
  );
}

/**
 * A NOTIFY action whose `webhooks` is `undefined` — absent, or spread in as
 * `undefined` — keeps the node's existing ones. Both callers of
 * `setServiceAction` build the action from scratch — the designer's recipient
 * picker and the AI toolset's `set_service_action` — so replacing wholesale
 * would silently drop configured webhooks whenever someone edits the
 * recipients. Only an explicit list (`[]` included) replaces them.
 */
function readNextServiceAction(
  current: ServiceAction,
  next: ServiceAction,
): ServiceAction {
  if (
    next.type !== 'NOTIFY' ||
    current.type !== 'NOTIFY' ||
    next.webhooks !== undefined ||
    current.webhooks === undefined
  ) {
    return next;
  }

  return { ...next, webhooks: current.webhooks };
}

function applySetEndState(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setEndState' }>,
): WorkflowCommandResult {
  return mapNode(
    state,
    command.nodeId,
    (node) =>
      node.type === 'endEvent'
        ? { ...node, data: { ...node.data, endState: command.endState } }
        : node,
    'endEvent',
  );
}

// ── Edge command handlers ──────────────────────────────────────────────────

function applyConnectEdge(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'connectEdge' }>,
  createEdgeId: WorkflowEdgeIdFactory,
): WorkflowCommandResult {
  const connection = {
    source: command.source,
    sourceHandle: WORKFLOW_OUTPUT_HANDLE_ID,
    target: command.target,
    targetHandle: WORKFLOW_INPUT_HANDLE_ID,
  };

  if (!isWorkflowConnectionValid(connection, state.definition.nodes)) {
    return reject(
      state,
      `無法連線：${command.source} → ${command.target}（來源/目標不可連接或不存在）。`,
    );
  }

  const shouldOpenConditionSettings = state.definition.nodes.some(
    (node) => node.id === command.source && node.type === 'exclusiveGateway',
  );
  const nextEdge = createWorkflowEdge(
    command.source,
    command.target,
    {},
    createEdgeId,
  );
  const definition = normalizeDesignerWorkflowDefinition({
    ...state.definition,
    edges: [...state.definition.edges, nextEdge],
  });

  // Connecting two already-positioned nodes preserves their manual layout
  // (matches the original designer); the LLM/user can call `autoLayout` to tidy.
  return finalize(
    {
      ...state,
      definition,
      editingEdgeId: shouldOpenConditionSettings ? nextEdge.id : null,
      selectedEdgeIds: [nextEdge.id],
      selectedNodeId: null,
    },
    true,
    NO_EFFECTS,
  );
}

function applyDeleteEdge(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'deleteEdge' }>,
): WorkflowCommandResult {
  if (!state.definition.edges.some((edge) => edge.id === command.edgeId)) {
    return reject(state, `找不到連線：${command.edgeId}`);
  }

  const definition = normalizeDesignerWorkflowDefinition({
    ...state.definition,
    edges: state.definition.edges.filter(
      (edge) => edge.id !== command.edgeId,
    ),
  });

  return finalize(
    {
      ...state,
      definition,
      editingEdgeId:
        state.editingEdgeId === command.edgeId ? null : state.editingEdgeId,
      selectedEdgeIds: state.selectedEdgeIds.filter(
        (edgeId) => edgeId !== command.edgeId,
      ),
    },
    true,
    NO_EFFECTS,
  );
}

function applySetEdgeCondition(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setEdgeCondition' }>,
): WorkflowCommandResult {
  const targetEdge = state.definition.edges.find(
    (edge) => edge.id === command.edgeId,
  );

  if (!targetEdge) {
    return reject(state, `找不到連線：${command.edgeId}`);
  }

  const schema = state.formSchema;
  const nextFieldKey =
    command.fieldKey ?? targetEdge.data.conditionFieldKey ?? null;
  const field = readConditionField(schema, nextFieldKey);

  if (field?.type === 'static_text') {
    return reject(
      state,
      `「${field.label}」是文字標籤，沒有值，不能當條件；請選其他欄位。`,
    );
  }

  const nextOperator = readNextConditionOperator(
    field,
    command.operator ?? targetEdge.data.conditionOperator ?? null,
  );

  // Falling back to another operator or option, as a single value does, would
  // leave a finished condition that routes on something nobody asked for.
  if (
    field &&
    nextOperator !== 'CONTAINS_ANY' &&
    (command.operator === 'CONTAINS_ANY' || command.values)
  ) {
    return reject(
      state,
      readConditionOperatorIds(field).includes('CONTAINS_ANY')
        ? `一次比對多個${field.type === 'org_unit' ? '組織' : '選項'}時，判斷方式必須是「${readConditionOperatorLabel('CONTAINS_ANY', field)}」（CONTAINS_ANY）。`
        : `「${field.label}」不是多選欄位，不能用「包含任一個」；請每個值各拉一條連線。`,
    );
  }

  const options = readConditionValueOptions(field);
  const unknownValue = command.values?.find(
    (value) =>
      options.length > 0 && !options.some((option) => option.id === value),
  );

  if (field && unknownValue !== undefined) {
    return reject(state, `「${field.label}」沒有這個選項值：${unknownValue}`);
  }

  // An org unit id means nothing to another type of field, nor its value to an
  // org unit field, and neither side has options that would drop it. A field the
  // form no longer has may have been either.
  const storedField = readConditionField(
    schema,
    targetEdge.data.conditionFieldKey ?? null,
  );
  const keepsStoredValue =
    storedField !== null &&
    (storedField.type === 'org_unit') === (field?.type === 'org_unit');
  const nextValue = readNextConditionValue(
    field,
    nextOperator,
    (command.values ? writeConditionValueList(command.values) : undefined) ??
      command.value ??
      (keepsStoredValue
        ? convertConditionValue(
            targetEdge.data.conditionValue ?? null,
            targetEdge.data.conditionOperator,
            nextOperator,
          )
        : null),
  );
  const nextLabel = readConditionLabel(
    field,
    nextOperator,
    nextValue,
    command.valueOptions,
  );

  const definition = {
    ...state.definition,
    edges: state.definition.edges.map((edge) =>
      edge.id === command.edgeId
        ? {
            ...edge,
            data: {
              ...edge.data,
              condition: readConditionExpression(field, nextOperator, nextValue),
              conditionFieldKey: field?.fieldKey,
              conditionOperator: nextOperator,
              conditionValue: nextValue,
              isDefault: false,
              label: nextLabel,
            },
          }
        : edge,
    ),
  };

  return finalize({ ...state, definition }, true, NO_EFFECTS);
}

function applySetEdgeDefault(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setEdgeDefault' }>,
): WorkflowCommandResult {
  const targetEdge = state.definition.edges.find(
    (edge) => edge.id === command.edgeId,
  );

  if (!targetEdge) {
    return reject(state, `找不到連線：${command.edgeId}`);
  }

  const definition = {
    ...state.definition,
    edges: state.definition.edges.map((edge) => {
      if (
        command.isDefault &&
        edge.source === targetEdge.source &&
        edge.id !== targetEdge.id &&
        isExclusiveGatewaySourceEdge(edge, state.definition.nodes)
      ) {
        return { ...edge, data: { ...edge.data, isDefault: false } };
      }

      if (edge.id !== targetEdge.id) {
        return edge;
      }

      // Becoming the default ("其他情況") means it carries no condition; clear
      // any stale condition so the edge reads cleanly as the else path.
      return command.isDefault
        ? {
            ...edge,
            data: {
              ...edge.data,
              condition: undefined,
              conditionFieldKey: undefined,
              conditionOperator: undefined,
              conditionValue: undefined,
              isDefault: true,
              label: undefined,
            },
          }
        : { ...edge, data: { ...edge.data, isDefault: false } };
    }),
  };

  return finalize({ ...state, definition }, true, NO_EFFECTS);
}

// ── Form / policy handlers ─────────────────────────────────────────────────

function applyBindForm(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'bindForm' }>,
): WorkflowCommandResult {
  return finalize(
    {
      ...state,
      formDefinitionVersionId: command.formDefinitionVersionId,
      formSchema: command.formSchema,
    },
    true,
    NO_EFFECTS,
  );
}

function applySetInitiatorPolicyCel(
  state: WorkflowDesignerState,
  command: Extract<WorkflowCommand, { type: 'setInitiatorPolicyCel' }>,
): WorkflowCommandResult {
  return finalize(
    { ...state, initiatorPolicyCel: command.cel },
    true,
    NO_EFFECTS,
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

function mapNode(
  state: WorkflowDesignerState,
  nodeId: string,
  updater: (
    node: WorkflowDefinition['nodes'][number],
  ) => WorkflowDefinition['nodes'][number],
  expectedType?: WorkflowDefinition['nodes'][number]['type'],
): WorkflowCommandResult {
  const node = state.definition.nodes.find(
    (candidate) => candidate.id === nodeId,
  );

  if (!node) {
    return reject(state, `找不到節點：${nodeId}`);
  }

  if (expectedType && node.type !== expectedType) {
    return reject(
      state,
      `節點 ${nodeId} 的型別為 ${node.type}，預期為 ${expectedType}。`,
    );
  }

  const definition = {
    ...state.definition,
    nodes: state.definition.nodes.map((candidate) =>
      candidate.id === nodeId ? updater(candidate) : candidate,
    ),
  };

  return finalize({ ...state, definition }, true, NO_EFFECTS);
}

function assertNever(command: never): never {
  throw new Error(
    `未支援的 workflow command：${JSON.stringify(command)}`,
  );
}
