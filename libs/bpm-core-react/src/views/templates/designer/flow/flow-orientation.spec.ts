import type {
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { isHorizontalFlowLayout } from './flow-orientation';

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

function definition(
  nodes: readonly WorkflowNode[],
  edges: readonly (readonly [string, string])[] = [],
): WorkflowDefinition {
  return {
    edges: edges.map(([source, target]) => ({
      id: `${source}-${target}`,
      source,
      target,
    })),
    nodes,
  } as unknown as WorkflowDefinition;
}

describe('isHorizontalFlowLayout', () => {
  it('detects a left-to-right chain', () => {
    expect(
      isHorizontalFlowLayout(
        definition(
          [
            node('start', 'startEvent', 0, 100),
            node('a', 'userTask', 400, 90),
            node('end', 'endEvent', 800, 110),
          ],
          [
            ['start', 'a'],
            ['a', 'end'],
          ],
        ),
      ),
    ).toBe(true);
  });

  it('rejects a top-to-bottom chain', () => {
    expect(
      isHorizontalFlowLayout(
        definition(
          [
            node('start', 'startEvent', 0, 0),
            node('a', 'userTask', 0, 200),
            node('end', 'endEvent', 60, 400),
          ],
          [
            ['start', 'a'],
            ['a', 'end'],
          ],
        ),
      ),
    ).toBe(false);
  });

  it('leaves a single node and an empty flow alone', () => {
    expect(
      isHorizontalFlowLayout(definition([node('start', 'startEvent', 0, 0)])),
    ).toBe(false);
    expect(isHorizontalFlowLayout(definition([]))).toBe(false);
  });

  it('answers false without a start event or edges', () => {
    expect(
      isHorizontalFlowLayout(
        definition(
          [node('a', 'userTask', 0, 0), node('b', 'userTask', 500, 0)],
          [['a', 'b']],
        ),
      ),
    ).toBe(false);
    expect(
      isHorizontalFlowLayout(
        definition([
          node('start', 'startEvent', 0, 0),
          node('end', 'endEvent', 500, 0),
        ]),
      ),
    ).toBe(false);
  });
});
