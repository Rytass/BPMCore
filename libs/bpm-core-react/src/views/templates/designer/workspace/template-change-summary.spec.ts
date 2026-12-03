import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  readTemplateChangeSummary,
  readTemplateContentOutline,
  type TemplateContentSnapshot,
} from './template-change-summary';
import { normalizeDesignerWorkflowDefinition } from '../flow/workflow-normalize';

function snapshot(
  fields: readonly string[],
  nodes: readonly { id: string; label: string; fieldAccess?: unknown }[],
  launchMode = 'OPEN',
): TemplateContentSnapshot {
  return {
    formSchema: {
      fields: fields.map((fieldKey) => ({
        fieldKey,
        label: fieldKey,
        type: 'text',
      })),
    } as unknown as FormDefinitionSchema,
    initiatorPolicyCel: null,
    launchMode,
    workflowDefinition: {
      edges: [],
      nodes: nodes.map((node) => ({
        data: { fieldAccess: node.fieldAccess, label: node.label },
        id: node.id,
        position: { x: 0, y: 0 },
        type: 'userTask',
      })),
    } as unknown as WorkflowDefinition,
  };
}

describe('readTemplateChangeSummary', () => {
  it('does not count the defaults the designer fills in on load', () => {
    const published = snapshot(['a'], [{ id: 'u1', label: '主管' }]);
    const draft: TemplateContentSnapshot = {
      ...published,
      workflowDefinition: normalizeDesignerWorkflowDefinition(
        published.workflowDefinition,
      ),
    };

    expect(draft.workflowDefinition).not.toEqual(published.workflowDefinition);
    expect(readTemplateChangeSummary(published, draft)).toEqual([]);
  });

  it('lists everything as new when nothing was published', () => {
    expect(
      readTemplateChangeSummary(
        null,
        snapshot(['a'], [{ id: 'u1', label: '主管' }]),
      ).map((item) => item.text),
    ).toEqual(['新增欄位「a」', '新增「主管」']);
  });

  it('separates form, flow, access and basics changes', () => {
    const before = snapshot(['a', 'b'], [{ id: 'u1', label: '主管' }]);
    const after = snapshot(
      ['a', 'c'],
      [{ fieldAccess: [{ fieldKey: 'a' }], id: 'u1', label: '主管' }],
      'PROXY',
    );

    expect(
      readTemplateChangeSummary(before, after).map((item) => [
        item.tab,
        item.text,
      ]),
    ).toEqual([
      ['basics', '修改發起方式'],
      ['form', '新增欄位「c」'],
      ['form', '刪除欄位「b」'],
      ['access', '修改「主管」的欄位權限'],
    ]);
  });

  it('reports nothing for identical content', () => {
    const same = snapshot(['a'], [{ id: 'u1', label: '主管' }]);

    expect(readTemplateChangeSummary(same, same)).toEqual([]);
  });
});

describe('readTemplateContentOutline', () => {
  it('lists field labels and stage labels', () => {
    expect(
      readTemplateContentOutline(
        snapshot(['amount', 'reason'], [{ id: 'u1', label: '主管簽核' }]),
      ),
    ).toEqual({ fields: ['amount', 'reason'], stages: ['主管簽核'] });
  });
});
