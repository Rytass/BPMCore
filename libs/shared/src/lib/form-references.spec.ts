import { FormDefinitionSchema } from './form';
import {
  expressionReferencesFormField,
  readFormFieldReferences,
} from './form-references';
import { WorkflowDefinition, WorkflowNode } from './workflow';

const schema: FormDefinitionSchema = {
  fields: [
    { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
    {
      fieldKey: 'note',
      label: '備註',
      required: false,
      type: 'text',
      visibleWhen: 'form.amount > 100',
    },
    {
      fieldKey: 'city',
      label: '城市',
      required: false,
      type: 'select',
      dataSource: {
        bindings: [
          { from: { fieldKey: 'amount', kind: 'FIELD' }, parameter: 'p' },
        ],
        key: 'cities',
        version: 1,
      },
    },
    {
      columns: [
        {
          fieldKey: 'qty',
          label: '數量',
          required: false,
          requiredWhen: 'form.amount > 5',
          type: 'number',
        },
      ],
      fieldKey: 'rows',
      label: '明細',
      required: false,
      type: 'table',
    },
    { fieldKey: 'unused', label: '沒用', required: false, type: 'text' },
  ],
  schemaVersion: 1,
};

const userTask = (id: string, data: Record<string, unknown>): WorkflowNode =>
  ({
    data: {
      allowAddSigner: false,
      allowReject: true,
      allowTransfer: false,
      approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
      decisionPolicy: { type: 'SINGLE' },
      label: `簽核 ${id}`,
      returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
      ...data,
    },
    id,
    position: { x: 0, y: 0 },
    type: 'userTask',
  }) as unknown as WorkflowNode;

const definition = (
  nodes: readonly WorkflowNode[],
  edges: WorkflowDefinition['edges'] = [],
): WorkflowDefinition => ({
  edges,
  meta: {} as WorkflowDefinition['meta'],
  nodes,
});

describe('expressionReferencesFormField', () => {
  it.each<[string, string, boolean]>([
    ['form.amount > 1', 'amount', true],
    ['form["amount"] > 1', 'amount', true],
    ["form['amount'] > 1", 'amount', true],
    ['formData.amount > 1', 'amount', true],
    ['form.amounts > 1', 'amount', false],
    ['xform.amount > 1', 'amount', false],
    ['form.rows[0].qty > 1', 'rows', true],
    ['form.a_b == 1', 'a', false],
    ['has(form.amount) && form.x', 'amount', true],
  ])('%s -> %s', (expression, key, expected) => {
    expect(expressionReferencesFormField(expression, key)).toBe(expected);
  });

  it('is false for empty input and escapes regex characters', () => {
    expect(expressionReferencesFormField(undefined, 'a')).toBe(false);
    expect(expressionReferencesFormField('form["a.b"] == 1', 'a.b')).toBe(true);
    expect(expressionReferencesFormField('form.axb == 1', 'a.b')).toBe(false);
  });
});

describe('readFormFieldReferences', () => {
  it('is empty for an unreferenced field and a missing workflow', () => {
    expect(
      readFormFieldReferences('unused', {
        schema,
        workflowDefinition: definition([]),
      }),
    ).toEqual([]);
    expect(
      readFormFieldReferences('unused', {
        schema: null,
        workflowDefinition: null,
      }),
    ).toEqual([]);
  });

  it('finds edge conditions by field key and by expression', () => {
    const references = readFormFieldReferences('amount', {
      workflowDefinition: definition(
        [],
        [
          {
            data: { conditionFieldKey: 'amount', label: '大額' },
            id: 'e1',
            source: 'a',
            target: 'b',
          },
          {
            data: { condition: 'form.amount < 10' },
            id: 'e2',
            source: 'a',
            target: 'c',
          },
          {
            data: { condition: 'form.other < 10' },
            id: 'e3',
            source: 'a',
            target: 'd',
          },
        ],
      ),
    });

    expect(
      references.map((reference) => [reference.kind, reference.edgeId]),
    ).toEqual([
      ['EDGE_CONDITION', 'e1'],
      ['EDGE_CONDITION', 'e2'],
    ]);
  });

  it('finds entry conditions, approver resolvers and field access on user tasks', () => {
    const references = readFormFieldReferences('amount', {
      workflowDefinition: definition([
        userTask('u1', { entryCondition: 'form.amount > 1' }),
        userTask('u2', {
          approverResolver: { formPath: 'amount', type: 'DYNAMIC_FORM' },
        }),
        userTask('u3', {
          approverResolver: {
            expression: 'form.amount > 0 ? "a" : "b"',
            type: 'EXPRESSION',
          },
        }),
        userTask('u4', {
          approverResolver: {
            minPositionLevel: 3,
            startFrom: { formPath: 'amount', type: 'FORM_MEMBER' },
            type: 'ORG_MANAGER_CHAIN',
          },
        }),
        userTask('u5', {
          fieldAccess: [
            { display: 'SHOW', fieldKey: 'amount', fill: 'OPTIONAL' },
          ],
        }),
        userTask('u6', {}),
        userTask('u7', {
          stageMove: { formFieldKeys: ['amount'], targetNodeIds: ['u6'] },
        }),
      ]),
    });

    expect(
      references.map((reference) => [reference.nodeId, reference.kind]),
    ).toEqual([
      ['u1', 'NODE_ENTRY_CONDITION'],
      ['u2', 'APPROVER_RESOLVER'],
      ['u3', 'APPROVER_RESOLVER'],
      ['u4', 'APPROVER_RESOLVER'],
      ['u5', 'FIELD_ACCESS'],
      ['u7', 'FIELD_ACCESS'],
    ]);
    expect(references[0].description).toContain('簽核 u1');
  });

  it('reads unsaved field access entries', () => {
    const references = readFormFieldReferences('amount', {
      fieldAccess: [
        {
          entries: [{ display: 'HIDE', fieldKey: 'amount', fill: 'NONE' }],
          nodeId: 'u1',
        },
      ],
      workflowDefinition: definition([userTask('u1', {})]),
    });

    expect(references).toHaveLength(1);
    expect(references[0].kind).toBe('FIELD_ACCESS');
  });

  it('finds service task actions: SET_FORM_FIELD path and value, notify recipients and webhooks', () => {
    const service = (id: string, action: unknown): WorkflowNode =>
      ({
        data: { action, label: id },
        id,
        position: { x: 0, y: 0 },
        type: 'serviceTask',
      }) as unknown as WorkflowNode;
    const references = readFormFieldReferences('amount', {
      workflowDefinition: definition([
        service('s1', {
          fieldPath: 'form.amount',
          type: 'SET_FORM_FIELD',
          value: '1',
        }),
        service('s2', {
          fieldPath: 'note',
          type: 'SET_FORM_FIELD',
          value: 'form.amount * 2',
        }),
        service('s3', {
          channels: ['EMAIL'],
          recipients: { formPath: 'amount', type: 'DYNAMIC_FORM' },
          type: 'NOTIFY',
        }),
        service('s4', {
          channels: [],
          recipients: { memberIds: [], type: 'DIRECT' },
          type: 'NOTIFY',
          webhooks: [
            {
              bindings: [
                { from: { fieldKey: 'amount', kind: 'FIELD' }, parameter: 'p' },
              ],
              endpoint: { key: 'k', version: 1 },
              id: 'w1',
            },
          ],
        }),
        service('s5', {
          fieldPath: 'note',
          type: 'SET_FORM_FIELD',
          value: '1',
        }),
      ]),
    });

    expect(
      references.map((reference) => [reference.nodeId, reference.kind]),
    ).toEqual([
      ['s1', 'SERVICE_ACTION'],
      ['s2', 'SERVICE_ACTION'],
      ['s3', 'SERVICE_ACTION'],
      ['s4', 'SERVICE_ACTION'],
    ]);
  });

  it('finds conditions and data source bindings on other fields and table columns', () => {
    const references = readFormFieldReferences('amount', {
      schema,
      workflowDefinition: null,
    });

    expect(
      references.map((reference) => [reference.kind, reference.fieldKey]),
    ).toEqual([
      ['FIELD_CONDITION', 'note'],
      ['DATA_SOURCE_BINDING', 'city'],
      ['FIELD_CONDITION', 'rows'],
    ]);
    expect(references[2].description).toContain('qty');
  });

  it('does not count the field referencing itself', () => {
    expect(
      readFormFieldReferences('note', {
        schema: {
          ...schema,
          fields: [
            {
              fieldKey: 'note',
              label: 'n',
              required: false,
              type: 'text',
              visibleWhen: 'form.note == "a"',
            },
          ],
        },
        workflowDefinition: null,
      }),
    ).toEqual([]);
  });
});

describe('readFormFieldReferences — excludeFormMembers', () => {
  it('reports the field a stage keeps out of its approvers', () => {
    const references = readFormFieldReferences('applicant', {
      workflowDefinition: definition([
        userTask('a', {
          excludeFormMembers: {
            formPaths: ['applicant', 'other'],
            whenEmpty: 'FAIL',
          },
        }),
      ]),
    });

    expect(references).toEqual([
      {
        description: '節點「簽核 a」：不可簽核的人員取自這個欄位',
        kind: 'APPROVER_RESOLVER',
        nodeId: 'a',
      },
    ]);
  });
});
