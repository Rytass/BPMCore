import type {
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { hasOverlappingFlowNodes } from './flow-node-overlap';

function node(
  id: string,
  type: WorkflowNode['type'],
  x: number,
  y: number,
): WorkflowNode {
  return {
    data: { label: id },
    id,
    position: { x, y },
    type,
  } as unknown as WorkflowNode;
}

function definition(nodes: readonly WorkflowNode[]): WorkflowDefinition {
  return { edges: [], nodes } as unknown as WorkflowDefinition;
}

describe('hasOverlappingFlowNodes', () => {
  it('finds cards saved closer together than the current card width', () => {
    expect(
      hasOverlappingFlowNodes(
        definition([
          node('start', 'startEvent', 0, 0),
          node('a', 'userTask', 200, 0),
        ]),
      ),
    ).toBe(true);
  });

  it('accepts cards laid out apart', () => {
    expect(
      hasOverlappingFlowNodes(
        definition([
          node('start', 'startEvent', 0, 0),
          node('a', 'userTask', 400, 0),
          node('end', 'endEvent', 800, 0),
        ]),
      ),
    ).toBe(false);
  });
});
