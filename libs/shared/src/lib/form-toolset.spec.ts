import { FormDesignerState } from './form-command';
import {
  FORM_TOOLSET,
  FormToolResult,
  executeFormTool,
  readFormSnapshot,
} from './form-toolset';
import { WorkflowDefinition, WorkflowNode } from './workflow';

const empty = (): FormDesignerState => ({
  schema: { fields: [], schemaVersion: 1 },
  uiSchema: { layout: [], schemaVersion: 1 },
});

const NO_WORKFLOW = { workflowDefinition: null };

async function call(
  state: FormDesignerState,
  name: string,
  input: unknown,
  workflowDefinition: WorkflowDefinition | null = null,
): Promise<FormToolResult> {
  return executeFormTool(state, name, input, { workflowDefinition });
}

async function mutate(
  state: FormDesignerState,
  name: string,
  input: unknown,
): Promise<FormDesignerState> {
  const result = await call(state, name, input);

  if (!result.ok || result.kind !== 'mutation') {
    throw new Error(`unexpected ${JSON.stringify(result)}`);
  }

  return result.result.state;
}

const withFields = async (): Promise<FormDesignerState> => {
  const a = await mutate(empty(), 'add_form_field', {
    fieldType: 'number',
    key: 'amount',
    label: '金額',
  });
  const b = await mutate(a, 'add_form_field', {
    fieldType: 'text',
    key: 'note',
    label: '備註',
  });

  return mutate(b, 'add_form_field', {
    fieldType: 'select',
    key: 'kind',
    label: '類別',
    options: [{ label: 'A', value: 'a' }],
  });
};

const workflowUsing = (fieldKey: string): WorkflowDefinition => ({
  edges: [
    {
      data: { conditionFieldKey: fieldKey, label: '分流' },
      id: 'e1',
      source: 'a',
      target: 'b',
    },
  ],
  meta: {} as WorkflowDefinition['meta'],
  nodes: [] as readonly WorkflowNode[],
});

describe('FORM_TOOLSET', () => {
  it('has unique names, object schemas and strict top-level properties', () => {
    const names = FORM_TOOLSET.map((tool) => tool.name);

    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual([
      'list_field_types',
      'get_form',
      'add_form_field',
      'update_form_field',
      'move_form_field',
      'set_field_width',
      'set_field_validation',
      'set_field_visibility_condition',
      'delete_form_field',
    ]);

    FORM_TOOLSET.forEach((tool) => {
      expect(tool.inputSchema['type']).toBe('object');
      expect(tool.inputSchema['additionalProperties']).toBe(false);
      expect(['mutation', 'query']).toContain(tool.kind);
      expect(tool.description).toMatch(/[一-鿿]/u);
    });
  });

  it('gives the model no way to confirm a deletion itself', () => {
    const tool = FORM_TOOLSET.find((item) => item.name === 'delete_form_field');

    expect(
      Object.keys(
        (tool?.inputSchema as { properties: Record<string, unknown> })
          .properties,
      ),
    ).toEqual(['fieldKey']);
  });
});

describe('executeFormTool queries', () => {
  it('list_field_types describes every type', async () => {
    const result = await call(empty(), 'list_field_types', {});

    expect(result.ok && result.kind === 'query' && result.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowedAsTableColumn: true,
          defaultWidth: 'HALF',
          supportsOptions: false,
          type: 'text',
          validation: [
            'minLength',
            'maxLength',
            'pattern',
            'patternErrorMessage',
          ],
        }),
        expect.objectContaining({ defaultWidth: 'FULL', type: 'table' }),
        expect.objectContaining({ supportsOptions: true, type: 'radio' }),
      ]),
    );
  });

  it('get_form names the fields of the case title once one is set', () => {
    const state = empty();

    expect(readFormSnapshot(state)).not.toHaveProperty('caseTitleFieldKeys');
    expect(
      readFormSnapshot({
        ...state,
        uiSchema: { ...state.uiSchema, caseTitleFieldKeys: ['reason'] },
      }).caseTitleFieldKeys,
    ).toEqual(['reason']);
  });

  it('get_form summarises fields', async () => {
    const state = await mutate(
      await withFields(),
      'set_field_visibility_condition',
      {
        condition: { fieldKey: 'kind', operator: 'equals', value: 'a' },
        fieldKey: 'note',
      },
    );
    const result = await call(state, 'get_form', {});

    expect(result.ok && result.kind === 'query').toBe(true);

    const snapshot = readFormSnapshot(state);

    expect(snapshot.fieldCount).toBe(3);
    expect(snapshot.fields[1]).toMatchObject({
      key: 'note',
      visibility: '符合條件時才顯示：「類別」等於 a',
      visibleWhen: 'form.kind == "a"',
      width: 'HALF',
    });
    expect(snapshot.fields[2].options).toEqual([{ label: 'A', value: 'a' }]);
  });
});

describe('executeFormTool mutations', () => {
  it('returns state and snapshot', async () => {
    const result = await call(empty(), 'add_form_field', {
      fieldType: 'text',
      label: 'Title',
    });

    expect(
      result.ok && result.kind === 'mutation' && result.snapshot,
    ).toMatchObject({
      fieldCount: 1,
      fields: [{ key: 'title', type: 'text', width: 'HALF' }],
    });
  });

  it('runs update, move, width and validation through the reducer', async () => {
    const base = await withFields();
    const updated = await mutate(base, 'update_form_field', {
      fieldKey: 'note',
      label: '說明',
      placeholder: '請填',
      required: true,
    });
    const moved = await mutate(updated, 'move_form_field', {
      fieldKey: 'kind',
      toIndex: 0,
    });
    const widened = await mutate(moved, 'set_field_width', {
      fieldKey: 'kind',
      width: 'THIRD',
    });
    const validated = await mutate(widened, 'set_field_validation', {
      fieldKey: 'amount',
      validation: { maximum: 9, minimum: 1 },
    });

    expect(validated.schema.fields.map((field) => field.fieldKey)).toEqual([
      'kind',
      'amount',
      'note',
    ]);
    expect(validated.uiSchema.layout[0]).toEqual({
      fieldKey: 'kind',
      width: 'THIRD',
    });
    expect(validated.schema.fields[1]).toMatchObject({
      maximum: 9,
      minimum: 1,
    });
    expect(validated.schema.fields[2]).toMatchObject({
      label: '說明',
      placeholder: '請填',
      required: true,
    });
  });

  it('lists the date rules and noOverlap as settable validation, and shows them in the snapshot', async () => {
    const listed = await call(empty(), 'list_field_types', {});

    expect(listed.ok && listed.kind === 'query' && listed.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'datetime',
          validation: ['after', 'earliest'],
        }),
        expect.objectContaining({
          type: 'table',
          validation: ['minRows', 'maxRows', 'noOverlap'],
        }),
      ]),
    );

    const added = await mutate(empty(), 'add_form_field', {
      fieldType: 'datetime',
      key: 'from',
      label: '開始',
    });
    const withEnd = await mutate(added, 'add_form_field', {
      fieldType: 'datetime',
      key: 'to',
      label: '結束',
    });
    const result = await call(withEnd, 'set_field_validation', {
      fieldKey: 'to',
      validation: { after: { fieldKey: 'from' }, earliest: { monthsAgo: 2 } },
    });

    expect(
      result.ok && result.kind === 'mutation' && result.snapshot.fields[1],
    ).toMatchObject({
      key: 'to',
      validation: { after: { fieldKey: 'from' }, earliest: { monthsAgo: 2 } },
    });
  });

  it('sets always-read-only through props and shows it in the snapshot', async () => {
    const listed = await call(empty(), 'list_field_types', {});

    expect(listed.ok && listed.kind === 'query' && listed.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          props: expect.arrayContaining(['readonly']),
          type: 'text',
        }),
      ]),
    );

    const state = await mutate(await withFields(), 'update_form_field', {
      fieldKey: 'note',
      props: { readonly: true },
    });

    expect(readFormSnapshot(state).fields.map((item) => item.readonly)).toEqual(
      [false, true, false],
    );
  });

  it('limits who a member field offers through props and shows it in the snapshot', async () => {
    const listed = await call(empty(), 'list_field_types', {});

    expect(listed.ok && listed.kind === 'query' && listed.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          props: expect.arrayContaining(['selectableMembers']),
          type: 'member',
        }),
      ]),
    );

    const added = await mutate(empty(), 'add_form_field', {
      fieldType: 'member',
      key: 'proxy',
      label: '代理人',
    });
    const limited = await mutate(added, 'update_form_field', {
      fieldKey: 'proxy',
      props: {
        selectableMembers: {
          sources: [{ type: 'SELF' }, { type: 'DIRECT_REPORTS' }],
        },
      },
    });

    expect(readFormSnapshot(limited).fields[0]).toMatchObject({
      key: 'proxy',
      validation: {
        selectableMembers: {
          sources: [{ type: 'SELF' }, { type: 'DIRECT_REPORTS' }],
        },
      },
    });

    const refused = await call(added, 'update_form_field', {
      fieldKey: 'proxy',
      props: { selectableMembers: { sources: [] } },
    });

    expect(refused.ok).toBe(false);

    // Reverse control: a text field takes no such prop.
    const text = await mutate(empty(), 'add_form_field', {
      fieldType: 'text',
      key: 'note',
      label: '備註',
    });
    const onText = await call(text, 'update_form_field', {
      fieldKey: 'note',
      props: { selectableMembers: { sources: [{ type: 'SELF' }] } },
    });

    expect(onText.ok).toBe(false);
  });

  it('sets and clears a visibility condition', async () => {
    const base = await withFields();
    const set = await mutate(base, 'set_field_visibility_condition', {
      condition: { fieldKey: 'amount', operator: 'greaterThan', value: 5 },
      fieldKey: 'note',
    });

    expect(set.schema.fields[1].visibleWhen).toBe('form.amount > 5');

    const cleared = await mutate(set, 'set_field_visibility_condition', {
      condition: null,
      fieldKey: 'note',
    });

    expect(cleared.schema.fields[1].visibleWhen).toBeUndefined();
  });

  it('returns reducer errors as ok:false', async () => {
    const result = await call(await withFields(), 'set_field_width', {
      fieldKey: 'zzz',
      width: 'FULL',
    });

    expect(result).toEqual({ error: '找不到欄位「zzz」。', ok: false });
  });

  it('reports malformed input without throwing', async () => {
    const state = await withFields();

    expect(
      await call(state, 'add_form_field', { fieldType: 'text' }),
    ).toMatchObject({
      error: expect.stringContaining('label'),
      ok: false,
    });
    expect(
      await call(state, 'set_field_visibility_condition', {
        condition: 'x',
        fieldKey: 'note',
      }),
    ).toMatchObject({ ok: false });
    expect(
      await call(state, 'move_form_field', { fieldKey: 'note', toIndex: 'a' }),
    ).toMatchObject({
      ok: false,
    });
    expect(await call(state, 'add_form_field', 'junk')).toMatchObject({
      ok: false,
    });
    expect(await call(state, 'no_such_tool', {})).toMatchObject({
      error: expect.stringContaining('未知的工具'),
      ok: false,
    });
  });
});

describe('executeFormTool delete_form_field', () => {
  it('deletes an unreferenced field directly', async () => {
    const result = await call(await withFields(), 'delete_form_field', {
      fieldKey: 'note',
    });

    expect(
      result.ok && result.kind === 'mutation' && result.snapshot.fieldCount,
    ).toBe(2);
  });

  it('asks for confirmation when the workflow references the field', async () => {
    const state = await withFields();
    const result = await call(
      state,
      'delete_form_field',
      { fieldKey: 'amount' },
      workflowUsing('amount'),
    );

    expect(result).toMatchObject({
      confirmation: {
        action: 'delete_form_field',
        fieldKey: 'amount',
        fieldLabel: '金額',
        references: [{ edgeId: 'e1', kind: 'EDGE_CONDITION' }],
      },
      kind: 'confirmation',
      ok: true,
    });
  });

  it('asks for confirmation when another field depends on it', async () => {
    const state = await mutate(
      await withFields(),
      'set_field_visibility_condition',
      {
        condition: { fieldKey: 'amount', operator: 'greaterThan', value: 1 },
        fieldKey: 'note',
      },
    );
    const result = await call(state, 'delete_form_field', {
      fieldKey: 'amount',
    });

    expect(result).toMatchObject({
      confirmation: {
        references: [{ kind: 'FIELD_CONDITION', fieldKey: 'note' }],
      },
      kind: 'confirmation',
    });
  });

  it('deletes once the UI confirmed that field', async () => {
    const state = await withFields();
    const result = await executeFormTool(
      state,
      'delete_form_field',
      { fieldKey: 'amount' },
      {
        confirmedDeletions: new Set(['amount']),
        workflowDefinition: workflowUsing('amount'),
      },
    );

    expect(
      result.ok && result.kind === 'mutation' && result.snapshot.fieldCount,
    ).toBe(2);
  });

  it('ignores a confirmation the model puts in its input', async () => {
    const result = await call(
      await withFields(),
      'delete_form_field',
      { confirmed: true, fieldKey: 'amount' },
      workflowUsing('amount'),
    );

    expect(result).toMatchObject({ kind: 'confirmation' });
  });

  it('refuses an unknown field', async () => {
    expect(
      await call(await withFields(), 'delete_form_field', { fieldKey: 'zzz' }),
    ).toEqual({ error: '找不到欄位「zzz」。', ok: false });
    expect(NO_WORKFLOW.workflowDefinition).toBeNull();
  });
});
