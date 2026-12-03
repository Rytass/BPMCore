import type {
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { readFlowNodeDimensions } from './FlowNodeCard';

/** A step counts as left-to-right when it is mostly sideways, not downward. */
const HORIZONTAL_STEP_MAX_SLOPE = 0.5;
/** Share of main-path steps that must run left-to-right to call it legacy. */
const HORIZONTAL_STEP_MIN_SHARE = 0.75;

interface Center {
  readonly x: number;
  readonly y: number;
}

function readNodeCenter(node: WorkflowNode): Center {
  const { height, width } = readFlowNodeDimensions(node);

  return {
    x: node.position.x + width / 2,
    y: node.position.y + height / 2,
  };
}

function isHorizontalStep(from: Center, to: Center): boolean {
  const dx = to.x - from.x;

  return dx > 0 && Math.abs(to.y - from.y) <= dx * HORIZONTAL_STEP_MAX_SLOPE;
}

/** Node ids from the start event, always following the first outgoing edge. */
function readMainPath(definition: WorkflowDefinition): readonly string[] {
  const start = definition.nodes.find((node) => node.type === 'startEvent');

  if (!start) {
    return [];
  }

  const walk = (path: readonly string[]): readonly string[] => {
    const current = path[path.length - 1];
    const next = definition.edges.find(
      (edge) => edge.source === current && !path.includes(edge.target),
    );

    return next ? walk([...path, next.target]) : path;
  };

  return walk([start.id]);
}

/**
 * Whether a saved flow was laid out left-to-right (the old canvas direction).
 * Walks the main path from the start event and checks that most steps run
 * sideways. Anything ambiguous (no start, no edges, a single node, a path that
 * is mostly vertical) answers false so the user's own positions stay put.
 */
export function isHorizontalFlowLayout(definition: WorkflowDefinition): boolean {
  const path = readMainPath(definition);
  const centers = path.map((id) => {
    const node = definition.nodes.find((candidate) => candidate.id === id);

    return node ? readNodeCenter(node) : null;
  });
  const steps = centers.slice(1).map((center, index) => {
    const from = centers[index];

    return from && center ? isHorizontalStep(from, center) : false;
  });

  return (
    steps.length > 0 &&
    steps.filter(Boolean).length / steps.length >= HORIZONTAL_STEP_MIN_SHARE
  );
}
