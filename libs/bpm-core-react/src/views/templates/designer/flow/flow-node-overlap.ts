import type {
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { readFlowNodeDimensions } from './FlowNodeCard';

interface NodeBox {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

function readNodeBox(node: WorkflowNode): NodeBox {
  const { height, width } = readFlowNodeDimensions(node);

  return {
    bottom: node.position.y + height,
    left: node.position.x,
    right: node.position.x + width,
    top: node.position.y,
  };
}

function boxesOverlap(a: NodeBox, b: NodeBox): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/**
 * Whether any two node cards would cover each other at their saved positions.
 * Drafts laid out for the older, smaller cards do; the designer re-runs the
 * layout for them on load instead of showing a pile of cards.
 */
export function hasOverlappingFlowNodes(
  definition: WorkflowDefinition,
): boolean {
  const boxes = definition.nodes.map(readNodeBox);

  return boxes.some((box, index) =>
    boxes.slice(index + 1).some((other) => boxesOverlap(box, other)),
  );
}
