import type {
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeTriggerMode,
} from '@rytass/bpm-core-shared';

// The designer's load-time normalization: defaults older templates never
// stored. Version comparisons run both sides through it, so opening a
// template does not read as a change.

export function applyWorkflowNodeTriggerMode(
  node: WorkflowNode,
  triggerMode: WorkflowNodeTriggerMode,
): WorkflowNode {
  if (node.type === 'startEvent') {
    return node;
  }

  if (node.type === 'endEvent') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'userTask') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'serviceTask') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  if (node.type === 'exclusiveGateway') {
    return { ...node, data: { ...node.data, triggerMode } };
  }

  return { ...node, data: { ...node.data, triggerMode } };
}

export function normalizeDesignerWorkflowDefinition(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const withEdgeData = normalizeDesignerEdgeData(definition);
  const withoutAsyncNotifyEdges = removeAsyncNotifyOutgoingEdges(withEdgeData);

  return normalizeSingleIncomingTriggerModes(
    normalizeUserTaskPolicies(withoutAsyncNotifyEdges),
  );
}

export function normalizeDesignerEdgeData(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const edges = definition.edges.map((edge): WorkflowEdge => {
    const data = edge.data ?? {};

    return edge.data === data ? edge : { ...edge, data };
  });
  const hasEdgeChanges = edges.some(
    (edge, index) => edge !== definition.edges[index],
  );

  return hasEdgeChanges ? { ...definition, edges } : definition;
}

export function normalizeUserTaskPolicies(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const nodes = definition.nodes.map((node) => {
    if (node.type !== 'userTask') {
      return node;
    }

    const allowAddSigner = node.data.allowAddSigner ?? false;
    const allowReject = node.data.allowReject ?? true;
    const allowTransfer = node.data.allowTransfer ?? true;
    // The schema types `decisionPolicy` as required, but templates authored
    // before the field existed carry no such key at runtime (see
    // `readDecisionPolicyType`). Only the read side tolerated that until now,
    // so the field stayed permanently blank-but-required in the publish
    // validator (`decisionPolicy is required`). Write the same default here,
    // and only when it is actually missing — an already-set policy (whatever
    // its value) must not be touched.
    const decisionPolicyIsMissing = !node.data.decisionPolicy;

    if (
      node.data.allowAddSigner === allowAddSigner &&
      node.data.allowReject === allowReject &&
      node.data.allowTransfer === allowTransfer &&
      !decisionPolicyIsMissing
    ) {
      return node;
    }

    return {
      ...node,
      data: {
        ...node.data,
        allowAddSigner,
        allowReject,
        allowTransfer,
        decisionPolicy: node.data.decisionPolicy ?? { type: 'SINGLE' },
      },
    };
  });

  const hasNodeChanges = nodes.some(
    (node, index) => node !== definition.nodes[index],
  );

  return hasNodeChanges ? { ...definition, nodes } : definition;
}

export function removeAsyncNotifyOutgoingEdges(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const asyncNotifyNodeIds = new Set(
    definition.nodes
      .filter((node) => isAsyncNotifyServiceTask(node))
      .map((node) => node.id),
  );
  const edges = definition.edges.filter(
    (edge) => !asyncNotifyNodeIds.has(edge.source),
  );

  return edges.length === definition.edges.length
    ? definition
    : { ...definition, edges };
}

export function normalizeSingleIncomingTriggerModes(
  definition: WorkflowDefinition,
): WorkflowDefinition {
  const incomingEdgeCounts = definition.edges.reduce<Record<string, number>>(
    (counts, edge) => ({
      ...counts,
      [edge.target]: (counts[edge.target] ?? 0) + 1,
    }),
    {},
  );
  const nodes = definition.nodes.map((node) => {
    if (node.type === 'startEvent') {
      return node;
    }

    const incomingEdgeCount = incomingEdgeCounts[node.id] ?? 0;

    return incomingEdgeCount < 2 && node.data.triggerMode !== 'AND'
      ? applyWorkflowNodeTriggerMode(node, 'AND')
      : node;
  });
  const hasNodeChanges = nodes.some(
    (node, index) => node !== definition.nodes[index],
  );

  return hasNodeChanges ? { ...definition, nodes } : definition;
}

export function isAsyncNotifyServiceTask(node: WorkflowNode): boolean {
  return node.type === 'serviceTask' && node.data.action.type === 'NOTIFY';
}
