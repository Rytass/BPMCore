import {
  FormDesignerState,
  FormCommand,
  applyFormCommand,
  generateFormFieldKey,
  describeFormCondition,
  parseFormConditionExpression,
} from './form-command';
import { FormFieldDefinition } from './form';

const empty = (): FormDesignerState => ({
  schema: { fields: [], schemaVersion: 1 },
  uiSchema: { layout: [], schemaVersion: 1 },
});

const run = (
  state: FormDesignerState,
  ...commands: readonly FormCommand[]
): FormDesignerState =>
  commands.reduce((current, command) => {
    const result = applyFormCommand(current, command);

    expect(result.error).toBeNull();

    return result.state;
  }, state);

const keys = (state: FormDesignerState): readonly string[] =>
  state.schema.fields.map((field) => field.fieldKey);

const seeded = (): FormDesignerState =>
  run(
    empty(),
    { fieldType: 'text', key: 'name', label: '姓名', type: 'addField' },
    { fieldType: 'number', key: 'amount', label: '金額', type: 'addField' },
    {
      fieldType: 'select',
      key: 'kind',
      label: '類別',
      options: [{ label: '差旅', value: 'trip' }, { label: '其他' }],
      type: 'addField',
    },
    { fieldType: 'boolean', key: 'urgent', label: '急件', type: 'addField' },
  );

const field = (state: FormDesignerState, key: string): FormFieldDefinition => {
  const found = state.schema.fields.find((item) => item.fieldKey === key);

  if (!found) {
    throw new Error(`missing ${key}`);
  }

  return found;
};

describe('caseTitleFieldKeys', () => {
  it('drops a removed field from the case title', () => {
    const state = seeded();
    const next = run(
      {
        ...state,
        uiSchema: { ...state.uiSchema, caseTitleFieldKeys: ['kind', 'name'] },
      },
      { key: 'kind', type: 'deleteField' },
    );

    expect(next.uiSchema.caseTitleFieldKeys).toEqual(['name']);
  });
});

describe('applyFormCommand addField', () => {
  it('adds a field with builder defaults and a layout item', () => {
    const state = run(empty(), {
      fieldType: 'text',
      label: '備註',
      type: 'addField',
    });

    expect(state.schema.fields).toEqual([
      { fieldKey: 'text_1', label: '備註', required: false, type: 'text' },
    ]);
    expect(state.uiSchema.layout).toEqual([
      { fieldKey: 'text_1', width: 'HALF' },
    ]);
  });

  it('uses FULL width for textarea, file_upload and table like the builder', () => {
    const state = run(
      empty(),
      { fieldType: 'textarea', label: 'a', type: 'addField' },
      { fieldType: 'file_upload', label: 'b', type: 'addField' },
      { fieldType: 'table', label: 'c', type: 'addField' },
    );

    expect(state.uiSchema.layout.map((item) => item.width)).toEqual([
      'FULL',
      'FULL',
      'FULL',
    ]);
    expect(field(state, 'b')).toMatchObject({ maxFiles: 1 });
    expect(field(state, 'c')).toMatchObject({
      columns: [{ fieldKey: 'text_1', label: '文字 1', type: 'text' }],
      minRows: 1,
    });
  });

  it('gives option fields default options and honours custom ones', () => {
    const state = seeded();

    expect(field(state, 'kind')).toMatchObject({
      options: [
        { label: '差旅', value: 'trip' },
        { label: '其他', value: '其他' },
      ],
    });
    expect(
      field(
        run(empty(), { fieldType: 'radio', label: '性別', type: 'addField' }),
        'radio_1',
      ),
    ).toMatchObject({
      options: [
        { label: '選項 A', value: 'option_a' },
        { label: '選項 B', value: 'option_b' },
      ],
    });
  });

  it('generates ASCII slug keys and falls back to <type>_<n> for Chinese labels', () => {
    const state = run(
      empty(),
      { fieldType: 'text', label: 'Employee Name', type: 'addField' },
      { fieldType: 'text', label: 'Employee Name', type: 'addField' },
      { fieldType: 'text', label: '部門', type: 'addField' },
      { fieldType: 'text', label: '3rd', type: 'addField' },
    );

    expect(keys(state)).toEqual([
      'employee_name',
      'employee_name_2',
      'text_3',
      'text_4',
    ]);
    expect(generateFormFieldKey('x', 'text', ['x'])).toBe('x_2');
  });

  it('inserts after a given field and keeps layout in the same order', () => {
    const state = run(seeded(), {
      afterKey: 'name',
      fieldType: 'date',
      key: 'start',
      label: '起日',
      type: 'addField',
    });

    expect(keys(state)).toEqual(['name', 'start', 'amount', 'kind', 'urgent']);
    expect(state.uiSchema.layout.map((item) => item.fieldKey)).toEqual(
      keys(state),
    );
  });

  it('applies props and validation at creation', () => {
    const state = run(empty(), {
      fieldType: 'text',
      key: 'code',
      label: '代碼',
      props: { displayAs: 'link', hidden: true },
      required: false,
      type: 'addField',
      validation: { maxLength: 8, pattern: '[A-Z]+' },
    });

    expect(field(state, 'code')).toMatchObject({
      displayAs: 'link',
      hidden: true,
      maxLength: 8,
      pattern: '[A-Z]+',
    });
  });

  it('builds table columns with unique generated keys', () => {
    const state = run(empty(), {
      columns: [
        { label: 'Item', type: 'text' },
        { label: 'Item', type: 'text' },
        { label: '單位', options: [{ label: '個' }], type: 'select' },
      ],
      fieldType: 'table',
      label: '明細',
      type: 'addField',
    });
    const table = field(state, 'table_1');

    expect(
      table.type === 'table' && table.columns.map((c) => c.fieldKey),
    ).toEqual(['item', 'item_2', 'select_3']);
    expect(table.type === 'table' && table.columns[2]).toMatchObject({
      mode: 'single',
      options: [{ label: '個', value: '個' }],
    });
  });

  it.each<[string, FormCommand, string]>([
    [
      'blank label',
      { fieldType: 'text', label: ' ', type: 'addField' },
      '欄位名稱不可為空',
    ],
    [
      'unknown type',
      { fieldType: 'bogus' as never, label: 'x', type: 'addField' },
      '不支援的欄位型別',
    ],
    [
      'bad key',
      { fieldType: 'text', key: '1a', label: 'x', type: 'addField' },
      '格式不正確',
    ],
    [
      'duplicate key',
      { fieldType: 'text', key: 'name', label: 'x', type: 'addField' },
      '已被使用',
    ],
    [
      'unknown afterKey',
      { afterKey: 'zzz', fieldType: 'text', label: 'x', type: 'addField' },
      '找不到欄位',
    ],
    [
      'options on text',
      {
        fieldType: 'text',
        label: 'x',
        options: [{ label: 'a' }],
        type: 'addField',
      },
      '不能設定選項',
    ],
    [
      'duplicate option value',
      {
        fieldType: 'select',
        label: 'x',
        options: [{ label: 'a' }, { label: 'b', value: 'a' }],
        type: 'addField',
      },
      '重複',
    ],
    [
      'columns on text',
      {
        columns: [{ label: 'x', type: 'text' }],
        fieldType: 'text',
        label: 'x',
        type: 'addField',
      },
      '只有表格',
    ],
    [
      'textarea column',
      {
        columns: [{ label: 'x', type: 'textarea' as never }],
        fieldType: 'table',
        label: 'x',
        type: 'addField',
      },
      '不支援型別',
    ],
    [
      'unsupported prop',
      {
        fieldType: 'number',
        label: 'x',
        props: { displayAs: 'link' },
        type: 'addField',
      },
      '不支援設定',
    ],
    [
      'hidden and required',
      {
        fieldType: 'text',
        label: 'x',
        props: { hidden: true },
        required: true,
        type: 'addField',
      },
      '不能設為必填',
    ],
  ])('refuses %s', (_name, command, message) => {
    const before = seeded();
    const result = applyFormCommand(before, command);

    expect(result.error).toContain(message);
    expect(result.changed).toBe(false);
    expect(result.state).toBe(before);
  });
});

describe('applyFormCommand updateField', () => {
  it('patches label, description, placeholder and required', () => {
    const state = run(
      seeded(),
      {
        key: 'name',
        patch: {
          description: '申請人',
          label: '申請人姓名',
          placeholder: '請輸入',
          required: true,
        },
        type: 'updateField',
      },
      { key: 'name', patch: { description: null }, type: 'updateField' },
    );

    expect(field(state, 'name')).toEqual({
      fieldKey: 'name',
      label: '申請人姓名',
      placeholder: '請輸入',
      required: true,
      type: 'text',
    });
  });

  it('replaces options and drops a default value that no longer exists', () => {
    const base = seeded();
    const withDefault: FormDesignerState = {
      ...base,
      schema: {
        ...base.schema,
        fields: base.schema.fields.map((item) =>
          item.fieldKey === 'kind'
            ? ({ ...item, defaultValue: 'trip' } as FormFieldDefinition)
            : item,
        ),
      },
    };
    const state = run(withDefault, {
      key: 'kind',
      patch: { options: [{ label: '內勤', value: 'office' }] },
      type: 'updateField',
    });

    expect(field(state, 'kind')).toMatchObject({
      options: [{ label: '內勤', value: 'office' }],
    });
    expect(field(state, 'kind')).not.toHaveProperty('defaultValue');
  });

  it('keeps the key and type and the layout untouched', () => {
    const before = seeded();
    const after = run(before, {
      key: 'amount',
      patch: { label: '總額' },
      type: 'updateField',
    });

    expect(keys(after)).toEqual(keys(before));
    expect(after.uiSchema).toEqual(before.uiSchema);
    expect(field(after, 'amount').type).toBe('number');
  });

  it('sets props such as hidden and refuses required on a hidden field', () => {
    const hidden = run(seeded(), {
      key: 'name',
      patch: { props: { hidden: true } },
      type: 'updateField',
    });

    expect(field(hidden, 'name')).toMatchObject({ hidden: true });
    expect(
      applyFormCommand(hidden, {
        key: 'name',
        patch: { required: true },
        type: 'updateField',
      }).error,
    ).toContain('hidden');
    expect(
      field(
        run(hidden, {
          key: 'name',
          patch: { props: { hidden: false } },
          type: 'updateField',
        }),
        'name',
      ),
    ).not.toHaveProperty('hidden');
  });

  it('sets readonly, keeps readonly: false out of the JSON and drops readonlyWhen', () => {
    const withCondition: FormDesignerState = {
      ...seeded(),
      schema: {
        ...seeded().schema,
        fields: seeded().schema.fields.map((item) =>
          item.fieldKey === 'name'
            ? { ...item, readonlyWhen: 'form.urgent == true' }
            : item,
        ),
      },
    };
    const readonly = run(withCondition, {
      key: 'name',
      patch: { props: { readonly: true } },
      type: 'updateField',
    });

    expect(field(readonly, 'name')).toMatchObject({ readonly: true });
    expect(field(readonly, 'name')).not.toHaveProperty('readonlyWhen');

    const cleared = run(readonly, {
      key: 'name',
      patch: { props: { readonly: false } },
      type: 'updateField',
    });

    expect(field(cleared, 'name')).not.toHaveProperty('readonly');
    expect(
      field(
        run(seeded(), {
          key: 'amount',
          patch: { props: { readonly: false } },
          type: 'updateField',
        }),
        'amount',
      ),
    ).not.toHaveProperty('readonly');
  });

  it('refuses required on a readonly field without a default, and allows it with one', () => {
    const readonly = run(seeded(), {
      key: 'name',
      patch: { props: { readonly: true } },
      type: 'updateField',
    });

    expect(
      applyFormCommand(readonly, {
        key: 'name',
        patch: { required: true },
        type: 'updateField',
      }).error,
    ).toContain('readonly');
    expect(
      applyFormCommand(seeded(), {
        key: 'name',
        patch: { props: { readonly: true }, required: true },
        type: 'updateField',
      }).error,
    ).toContain('readonly');

    const withDefault: FormDesignerState = {
      ...readonly,
      schema: {
        ...readonly.schema,
        fields: readonly.schema.fields.map((item) =>
          item.fieldKey === 'name'
            ? ({ ...item, defaultValue: '系統帶入' } as FormFieldDefinition)
            : item,
        ),
      },
    };

    expect(
      field(
        run(withDefault, {
          key: 'name',
          patch: { required: true },
          type: 'updateField',
        }),
        'name',
      ),
    ).toMatchObject({ readonly: true, required: true });
  });

  it.each([[''], ['   '], [null]])(
    'counts the default %p as no default for a required readonly field',
    (defaultValue) => {
      const readonly = run(seeded(), {
        key: 'name',
        patch: { props: { readonly: true } },
        type: 'updateField',
      });
      const withEmptyDefault: FormDesignerState = {
        ...readonly,
        schema: {
          ...readonly.schema,
          fields: readonly.schema.fields.map((item) =>
            item.fieldKey === 'name'
              ? ({ ...item, defaultValue } as FormFieldDefinition)
              : item,
          ),
        },
      };

      expect(
        applyFormCommand(withEmptyDefault, {
          key: 'name',
          patch: { required: true },
          type: 'updateField',
        }).error,
      ).toContain('readonly');
    },
  );

  it('sets selectableMembers on a member field, keeps only { type }, and null lifts the limit', () => {
    const withMember = run(seeded(), {
      fieldType: 'member',
      key: 'proxy',
      label: '代理人',
      type: 'addField',
    });
    const limited = run(withMember, {
      key: 'proxy',
      patch: {
        props: {
          selectableMembers: {
            sources: [
              { type: 'OWN_ORG_UNITS' },
              { type: 'SELF', extra: 1 },
            ] as never,
          },
        },
      },
      type: 'updateField',
    });

    expect(field(limited, 'proxy')).toMatchObject({
      selectableMembers: {
        sources: [{ type: 'OWN_ORG_UNITS' }, { type: 'SELF' }],
      },
    });

    const lifted = run(limited, {
      key: 'proxy',
      patch: { props: { selectableMembers: null } },
      type: 'updateField',
    });

    expect(field(lifted, 'proxy')).not.toHaveProperty('selectableMembers');
  });

  it('refuses a selectableMembers the schema lint would refuse, and one on a field that is not a member', () => {
    const withMember = run(seeded(), {
      fieldType: 'member',
      key: 'proxy',
      label: '代理人',
      type: 'addField',
    });
    const refuse = (key: string, value: unknown): string | null =>
      applyFormCommand(withMember, {
        key,
        patch: { props: { selectableMembers: value as never } },
        type: 'updateField',
      }).error;

    expect(refuse('proxy', { sources: [] })).toContain('至少要有一個');
    expect(refuse('proxy', { sources: [{ type: 'EVERYONE' }] })).toContain(
      'type 只能是',
    );
    expect(refuse('proxy', { sources: ['SELF'] })).toContain('type 只能是');
    expect(
      refuse('proxy', { sources: [{ type: 'SELF' }, { type: 'SELF' }] }),
    ).toContain('不能重複');
    expect(refuse('proxy', 'SELF')).toContain('必須是');
    expect(refuse('proxy', {})).toContain('必須是');
    expect(refuse('name', { sources: [{ type: 'SELF' }] })).toContain(
      '不支援設定：selectableMembers',
    );

    // Reverse control: the same value on the member field is accepted.
    expect(
      refuse('proxy', { sources: [{ type: 'DIRECT_REPORTS' }] }),
    ).toBeNull();
  });

  it('refuses unknown fields, options on a non-option field and blank labels', () => {
    const state = seeded();

    expect(
      applyFormCommand(state, { key: 'zzz', patch: {}, type: 'updateField' })
        .error,
    ).toContain('找不到欄位');
    expect(
      applyFormCommand(state, {
        key: 'name',
        patch: { options: [{ label: 'a' }] },
        type: 'updateField',
      }).error,
    ).toContain('不能設定選項');
    expect(
      applyFormCommand(state, {
        key: 'name',
        patch: { label: '' },
        type: 'updateField',
      }).error,
    ).toContain('不可為空');
  });

  it('refuses to edit options that come from a data source', () => {
    const base = seeded();
    const state: FormDesignerState = {
      ...base,
      schema: {
        ...base.schema,
        fields: base.schema.fields.map((item) =>
          item.fieldKey === 'kind'
            ? ({
                fieldKey: 'kind',
                label: '類別',
                required: false,
                type: 'select',
                dataSource: { bindings: [], key: 'k', version: 1 },
              } as FormFieldDefinition)
            : item,
        ),
      },
    };

    expect(
      applyFormCommand(state, {
        key: 'kind',
        patch: { options: [{ label: 'a' }] },
        type: 'updateField',
      }).error,
    ).toContain('資料來源');
  });

  it('replaces table columns', () => {
    const state = run(
      empty(),
      { fieldType: 'table', key: 'rows', label: '明細', type: 'addField' },
      {
        key: 'rows',
        patch: { columns: [{ key: 'qty', label: '數量', type: 'number' }] },
        type: 'updateField',
      },
    );
    const table = field(state, 'rows');

    expect(table.type === 'table' && table.columns).toEqual([
      { fieldKey: 'qty', label: '數量', required: false, type: 'number' },
    ]);
  });

  it('drops master-detail summary keys the new columns no longer have', () => {
    const added = run(empty(), {
      fieldType: 'table',
      key: 'rows',
      label: '明細',
      type: 'addField',
    });
    const withMasterDetail: FormDesignerState = {
      ...added,
      schema: {
        ...added.schema,
        fields: added.schema.fields.map((current): FormFieldDefinition =>
          current.type === 'table'
            ? {
                ...current,
                columns: [
                  {
                    fieldKey: 'qty',
                    label: '數量',
                    required: false,
                    type: 'number',
                  },
                  {
                    fieldKey: 'memo',
                    label: '備註',
                    required: false,
                    type: 'text',
                  },
                ],
                masterDetail: { summaryColumnKeys: ['memo', 'qty'] },
              }
            : current,
        ),
      },
    };
    const state = run(withMasterDetail, {
      key: 'rows',
      patch: { columns: [{ key: 'qty', label: '數量', type: 'number' }] },
      type: 'updateField',
    });
    const table = field(state, 'rows');

    expect(table.type === 'table' && table.masterDetail).toEqual({
      summaryColumnKeys: ['qty'],
    });
  });

  it('follows a column the new columns rename in place', () => {
    const added = run(empty(), {
      fieldType: 'table',
      key: 'rows',
      label: '明細',
      type: 'addField',
    });
    const withMasterDetail: FormDesignerState = {
      ...added,
      schema: {
        ...added.schema,
        fields: added.schema.fields.map((current): FormFieldDefinition =>
          current.type === 'table'
            ? {
                ...current,
                columns: [
                  {
                    fieldKey: 'name',
                    label: '品名',
                    required: false,
                    type: 'text',
                  },
                  {
                    fieldKey: 'qty',
                    label: '數量',
                    required: false,
                    type: 'number',
                  },
                ],
                masterDetail: { summaryColumnKeys: ['name'] },
              }
            : current,
        ),
      },
    };
    const state = run(withMasterDetail, {
      key: 'rows',
      patch: {
        columns: [
          { key: 'title', label: '品名', type: 'text' },
          { key: 'qty', label: '數量', type: 'number' },
        ],
      },
      type: 'updateField',
    });
    const table = field(state, 'rows');

    expect(table.type === 'table' && table.masterDetail).toEqual({
      summaryColumnKeys: ['title'],
    });
  });
});

describe('applyFormCommand moveField', () => {
  it('moves to an index and keeps layout aligned', () => {
    const state = run(seeded(), {
      key: 'urgent',
      toIndex: 0,
      type: 'moveField',
    });

    expect(keys(state)).toEqual(['urgent', 'name', 'amount', 'kind']);
    expect(state.uiSchema.layout.map((item) => item.fieldKey)).toEqual(
      keys(state),
    );
  });

  it('moves after another field and preserves width', () => {
    const state = run(
      seeded(),
      { key: 'name', type: 'setFieldWidth', width: 'THIRD' },
      { afterKey: 'urgent', key: 'name', type: 'moveField' },
    );

    expect(keys(state)).toEqual(['amount', 'kind', 'urgent', 'name']);
    expect(state.uiSchema.layout.at(-1)).toEqual({
      fieldKey: 'name',
      width: 'THIRD',
    });
  });

  it('reports no change when the position stays the same', () => {
    const result = applyFormCommand(seeded(), {
      key: 'name',
      toIndex: 0,
      type: 'moveField',
    });

    expect(result.error).toBeNull();
    expect(result.changed).toBe(false);
  });

  it.each<[FormCommand, string]>([
    [{ key: 'zzz', toIndex: 0, type: 'moveField' }, '找不到欄位'],
    [{ key: 'name', type: 'moveField' }, '擇一'],
    [
      { afterKey: 'amount', key: 'name', toIndex: 1, type: 'moveField' },
      '擇一',
    ],
    [{ afterKey: 'zzz', key: 'name', type: 'moveField' }, '找不到欄位'],
    [{ afterKey: 'name', key: 'name', type: 'moveField' }, '自己'],
    [{ key: 'name', toIndex: 9, type: 'moveField' }, 'toIndex'],
    [{ key: 'name', toIndex: -1, type: 'moveField' }, 'toIndex'],
  ])('refuses %j', (command, message) => {
    expect(applyFormCommand(seeded(), command).error).toContain(message);
  });
});

describe('applyFormCommand setFieldWidth', () => {
  it('sets HALF, THIRD and FULL', () => {
    const state = run(seeded(), {
      key: 'name',
      type: 'setFieldWidth',
      width: 'THIRD',
    });

    expect(state.uiSchema.layout[0]).toEqual({
      fieldKey: 'name',
      width: 'THIRD',
    });
  });

  it('refuses a table that is not FULL, bad widths and unknown fields', () => {
    const state = run(seeded(), {
      fieldType: 'table',
      key: 'rows',
      label: '明細',
      type: 'addField',
    });

    expect(
      applyFormCommand(state, {
        key: 'rows',
        type: 'setFieldWidth',
        width: 'HALF',
      }).error,
    ).toContain('FULL');
    expect(
      applyFormCommand(state, {
        key: 'name',
        type: 'setFieldWidth',
        width: 'WIDE' as never,
      }).error,
    ).toContain('寬度');
    expect(
      applyFormCommand(state, {
        key: 'zzz',
        type: 'setFieldWidth',
        width: 'FULL',
      }).error,
    ).toContain('找不到欄位');
  });

  it('repairs a missing layout entry', () => {
    const state: FormDesignerState = {
      ...seeded(),
      uiSchema: { layout: [], schemaVersion: 1 },
    };
    const next = run(state, {
      key: 'name',
      type: 'setFieldWidth',
      width: 'FULL',
    });

    expect(next.uiSchema.layout).toHaveLength(4);
    expect(next.uiSchema.layout[0]).toEqual({
      fieldKey: 'name',
      width: 'FULL',
    });
  });
});

describe('applyFormCommand setFieldValidation', () => {
  it('sets and clears text validation', () => {
    const set = run(seeded(), {
      key: 'name',
      type: 'setFieldValidation',
      validation: {
        maxLength: 20,
        minLength: 2,
        pattern: '[A-Za-z]+',
        patternErrorMessage: '只能英文',
      },
    });

    expect(field(set, 'name')).toMatchObject({
      maxLength: 20,
      minLength: 2,
      pattern: '[A-Za-z]+',
      patternErrorMessage: '只能英文',
    });

    const cleared = run(set, {
      key: 'name',
      type: 'setFieldValidation',
      validation: { maxLength: null, pattern: null },
    });

    expect(field(cleared, 'name')).toEqual({
      fieldKey: 'name',
      label: '姓名',
      minLength: 2,
      required: false,
      type: 'text',
    });
  });

  it('sets number, file and table validation', () => {
    const state = run(
      seeded(),
      {
        key: 'amount',
        type: 'setFieldValidation',
        validation: { maximum: 100, minimum: 0 },
      },
      { fieldType: 'file_upload', key: 'att', label: '附件', type: 'addField' },
      {
        key: 'att',
        type: 'setFieldValidation',
        validation: { acceptedMimeTypes: ['application/pdf'], maxFiles: 3 },
      },
      { fieldType: 'table', key: 'rows', label: '明細', type: 'addField' },
      {
        key: 'rows',
        type: 'setFieldValidation',
        validation: { maxRows: 5, minRows: 2 },
      },
    );

    expect(field(state, 'amount')).toMatchObject({ maximum: 100, minimum: 0 });
    expect(field(state, 'att')).toMatchObject({
      acceptedMimeTypes: ['application/pdf'],
      maxFiles: 3,
    });
    expect(field(state, 'rows')).toMatchObject({ maxRows: 5, minRows: 2 });
  });

  it.each<[string, FormCommand, string]>([
    [
      'inapplicable key',
      {
        key: 'amount',
        type: 'setFieldValidation',
        validation: { pattern: 'a' },
      },
      '不支援驗證',
    ],
    [
      'no validation for type',
      { key: 'urgent', type: 'setFieldValidation', validation: { minimum: 1 } },
      '沒有可設定的驗證',
    ],
    [
      'min > max',
      {
        key: 'name',
        type: 'setFieldValidation',
        validation: { maxLength: 1, minLength: 5 },
      },
      '不能大於',
    ],
    [
      'bad regex',
      { key: 'name', type: 'setFieldValidation', validation: { pattern: '(' } },
      '正規表示式',
    ],
    [
      'repeated group',
      {
        key: 'name',
        type: 'setFieldValidation',
        validation: { pattern: '(ab)+' },
      },
      '重複群組',
    ],
    [
      'message without pattern',
      {
        key: 'name',
        type: 'setFieldValidation',
        validation: { patternErrorMessage: 'x' },
      },
      'pattern',
    ],
    [
      'fractional length',
      {
        key: 'name',
        type: 'setFieldValidation',
        validation: { maxLength: 1.5 },
      },
      '整數',
    ],
    [
      'number min > max',
      {
        key: 'amount',
        type: 'setFieldValidation',
        validation: { maximum: 1, minimum: 2 },
      },
      '不能大於',
    ],
    [
      'unknown field',
      { key: 'zzz', type: 'setFieldValidation', validation: {} },
      '找不到欄位',
    ],
  ])('refuses %s', (_name, command, message) => {
    expect(applyFormCommand(seeded(), command).error).toContain(message);
  });

  it('caps table rows at the hard limit', () => {
    const state = run(seeded(), {
      fieldType: 'table',
      key: 'rows',
      label: '明細',
      type: 'addField',
    });

    expect(
      applyFormCommand(state, {
        key: 'rows',
        type: 'setFieldValidation',
        validation: { maxRows: 101 },
      }).error,
    ).toContain('100');
  });
});

describe('applyFormCommand date rules and noOverlap', () => {
  const withDates = (): FormDesignerState =>
    run(
      seeded(),
      { fieldType: 'datetime', key: 'from', label: '開始', type: 'addField' },
      { fieldType: 'datetime', key: 'to', label: '結束', type: 'addField' },
      { fieldType: 'date', key: 'day', label: '日期', type: 'addField' },
    );
  const withTable = (): FormDesignerState =>
    run(seeded(), {
      columns: [
        { key: 'who', label: '申請人', type: 'text' },
        { key: 'start', label: '開始', type: 'datetime' },
        { key: 'end', label: '結束', type: 'datetime' },
        { key: 'day', label: '日期', type: 'date' },
      ],
      fieldType: 'table',
      key: 'rows',
      label: '明細',
      type: 'addField',
    });
  const noOverlap = {
    endColumnKey: 'end',
    groupColumnKeys: ['who'],
    startColumnKey: 'start',
  };

  it('sets and clears after and earliest on a date field', () => {
    const set = run(withDates(), {
      key: 'to',
      type: 'setFieldValidation',
      validation: {
        after: { fieldKey: 'from' },
        earliest: { monthsAgo: 2 },
      },
    });

    expect(field(set, 'to')).toMatchObject({
      after: { fieldKey: 'from' },
      earliest: { monthsAgo: 2 },
    });

    const cleared = run(set, {
      key: 'to',
      type: 'setFieldValidation',
      validation: { after: null, earliest: null },
    });

    expect(field(cleared, 'to')).not.toHaveProperty('after');
    expect(field(cleared, 'to')).not.toHaveProperty('earliest');
  });

  it('accepts the rules on addField', () => {
    const state = run(withDates(), {
      fieldType: 'datetime',
      key: 'end2',
      label: '結束二',
      type: 'addField',
      validation: { after: { allowEqual: true, fieldKey: 'to' } },
    });

    expect(field(state, 'end2')).toMatchObject({
      after: { allowEqual: true, fieldKey: 'to' },
    });
  });

  it.each<[string, FormCommand, string]>([
    [
      'after itself',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { after: { fieldKey: 'to' } },
      },
      '不能指向欄位自己',
    ],
    [
      'after a missing field',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { after: { fieldKey: 'zzz' } },
      },
      '不是表單裡的欄位',
    ],
    [
      'after a field of another date type',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { after: { fieldKey: 'day' } },
      },
      '必須是 datetime 欄位',
    ],
    [
      'an empty earliest',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { earliest: { daysAgo: 0 } },
      },
      '至少要有一個大於 0',
    ],
    [
      'an earliest past 1200 months',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { earliest: { monthsAgo: 1201 } },
      },
      '不可超過 1200',
    ],
    [
      'an earliest past 36500 days',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { earliest: { daysAgo: 36_501 } },
      },
      '不可超過 1200、daysAgo 不可超過 36500',
    ],
    [
      'a fractional earliest',
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { earliest: { monthsAgo: 1.5 } },
      },
      '整數',
    ],
    [
      'after on a text field',
      {
        key: 'name',
        type: 'setFieldValidation',
        validation: { after: { fieldKey: 'from' } },
      },
      '不支援驗證',
    ],
  ])('refuses %s', (_name, command, message) => {
    expect(applyFormCommand(withDates(), command).error).toContain(message);
  });

  it('sets and clears noOverlap on a table', () => {
    const set = run(withTable(), {
      key: 'rows',
      type: 'setFieldValidation',
      validation: { noOverlap },
    });

    expect(field(set, 'rows')).toMatchObject({ noOverlap });

    const cleared = run(set, {
      key: 'rows',
      type: 'setFieldValidation',
      validation: { noOverlap: null },
    });

    expect(field(cleared, 'rows')).not.toHaveProperty('noOverlap');
  });

  it.each<[string, unknown, string]>([
    ['a missing column', { ...noOverlap, endColumnKey: 'zzz' }, 'endColumnKey'],
    [
      'one column for both ends',
      { ...noOverlap, endColumnKey: 'start' },
      '不能是同一欄',
    ],
    ['ends of different types', { ...noOverlap, endColumnKey: 'day' }, '同型'],
    ['a text start column', { ...noOverlap, startColumnKey: 'who' }, '同型'],
    [
      'a group that is the start column',
      { ...noOverlap, groupColumnKeys: ['start'] },
      'groupColumnKeys',
    ],
    [
      'a repeated group column',
      { ...noOverlap, groupColumnKeys: ['who', 'who'] },
      'groupColumnKeys',
    ],
    [
      'no group list',
      { endColumnKey: 'end', startColumnKey: 'start' },
      'groupColumnKeys',
    ],
  ])('refuses noOverlap with %s', (_name, rule, message) => {
    expect(
      applyFormCommand(withTable(), {
        key: 'rows',
        type: 'setFieldValidation',
        validation: { noOverlap: rule as never },
      }).error,
    ).toContain(message);
  });

  it('drops an after rule when the field it compares with is deleted', () => {
    const state = run(
      withDates(),
      {
        key: 'to',
        type: 'setFieldValidation',
        validation: { after: { fieldKey: 'from' } },
      },
      { key: 'from', type: 'deleteField' },
    );

    expect(field(state, 'to')).not.toHaveProperty('after');
  });

  it('sets, refuses and clears the row list of a table', () => {
    const set = run(withTable(), {
      key: 'rows',
      patch: {
        props: { masterDetail: { summaryColumnKeys: ['day', 'who'] } },
      },
      type: 'updateField',
    });

    expect(field(set, 'rows')).toMatchObject({
      masterDetail: { summaryColumnKeys: ['day', 'who'] },
    });

    const cleared = run(set, {
      key: 'rows',
      patch: { props: { masterDetail: null } },
      type: 'updateField',
    });

    expect(field(cleared, 'rows')).not.toHaveProperty('masterDetail');
  });

  it.each([
    ['an empty list', { summaryColumnKeys: [] }, '至少一欄'],
    ['a missing column', { summaryColumnKeys: ['zzz'] }, 'zzz'],
    ['a repeated column', { summaryColumnKeys: ['who', 'who'] }, '重複'],
  ])('refuses a row list with %s', (_name, masterDetail, message) => {
    expect(
      applyFormCommand(withTable(), {
        key: 'rows',
        patch: { props: { masterDetail } },
        type: 'updateField',
      }).error,
    ).toContain(message);
  });

  it('lists a column added in the same update', () => {
    const next = run(withTable(), {
      key: 'rows',
      patch: {
        columns: [
          { key: 'who', label: '申請人', type: 'text' },
          { key: 'memo', label: '備註', type: 'text' },
        ],
        props: { masterDetail: { summaryColumnKeys: ['memo'] } },
      },
      type: 'updateField',
    });

    expect(field(next, 'rows')).toMatchObject({
      masterDetail: { summaryColumnKeys: ['memo'] },
    });
  });

  it('keeps noOverlap in step when the table columns are replaced', () => {
    const set = run(withTable(), {
      key: 'rows',
      type: 'setFieldValidation',
      validation: { noOverlap },
    });
    const ungrouped = run(set, {
      key: 'rows',
      patch: {
        columns: [
          { key: 'start', label: '開始', type: 'datetime' },
          { key: 'end', label: '結束', type: 'datetime' },
        ],
      },
      type: 'updateField',
    });
    const brokenEnds = run(set, {
      key: 'rows',
      patch: {
        columns: [
          { key: 'who', label: '申請人', type: 'text' },
          { key: 'start', label: '開始', type: 'datetime' },
          { key: 'end', label: '結束', type: 'date' },
        ],
      },
      type: 'updateField',
    });

    expect(field(ungrouped, 'rows')).toMatchObject({
      noOverlap: {
        endColumnKey: 'end',
        groupColumnKeys: [],
        startColumnKey: 'start',
      },
    });
    expect(field(brokenEnds, 'rows')).not.toHaveProperty('noOverlap');
  });

  it('follows a column the replaced columns rename, as the designer does', () => {
    const set = run(withTable(), {
      key: 'rows',
      type: 'setFieldValidation',
      validation: { noOverlap },
    });
    const renamed = run(set, {
      key: 'rows',
      patch: {
        columns: [
          { key: 'who', label: '申請人', type: 'text' },
          { key: 'begin', label: '開始', type: 'datetime' },
          { key: 'end', label: '結束', type: 'datetime' },
          { key: 'day', label: '日期', type: 'date' },
        ],
      },
      type: 'updateField',
    });

    expect(field(renamed, 'rows')).toMatchObject({
      noOverlap: {
        endColumnKey: 'end',
        groupColumnKeys: ['who'],
        startColumnKey: 'begin',
      },
    });
  });
});

describe('applyFormCommand setFieldVisibilityCondition', () => {
  it('writes the same expression the builder writes', () => {
    const state = run(
      seeded(),
      {
        condition: { fieldKey: 'amount', operator: 'greaterThan', value: 1000 },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      {
        condition: { fieldKey: 'kind', operator: 'equals', value: 'trip' },
        key: 'amount',
        type: 'setFieldVisibilityCondition',
      },
      {
        condition: { fieldKey: 'urgent', operator: 'equals', value: true },
        key: 'kind',
        type: 'setFieldVisibilityCondition',
      },
    );

    expect(field(state, 'name').visibleWhen).toBe('form.amount > 1000');
    expect(field(state, 'amount').visibleWhen).toBe('form.kind == "trip"');
    expect(field(state, 'kind').visibleWhen).toBe('form.urgent == true');
    expect(parseFormConditionExpression('form.kind == "trip"')).toEqual({
      fieldKey: 'kind',
      operator: 'equals',
      value: 'trip',
    });
  });

  it('treats an && expression as several rules, not one', () => {
    const expression = 'form.amount > 1000 && form.kind == "trip"';

    expect(parseFormConditionExpression(expression)).toBeNull();
    expect(
      describeFormCondition(expression, [
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
        { fieldKey: 'kind', label: '類型', required: false, type: 'text' },
      ]),
    ).toBe('「金額」大於 1000 且 「類型」等於 trip');
  });

  it('clears the condition with null', () => {
    const state = run(
      seeded(),
      {
        condition: { fieldKey: 'urgent', operator: 'equals', value: true },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      { condition: null, key: 'name', type: 'setFieldVisibilityCondition' },
    );

    expect(field(state, 'name')).not.toHaveProperty('visibleWhen');
  });

  it.each<[string, FormCommand, string]>([
    [
      'self reference',
      {
        condition: { fieldKey: 'name', operator: 'equals', value: 'a' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '自己',
    ],
    [
      'unknown source',
      {
        condition: { fieldKey: 'zzz', operator: 'equals', value: 'a' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '不存在',
    ],
    [
      'ordering on text',
      {
        condition: { fieldKey: 'kind', operator: 'greaterThan', value: 'a' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '只能用 equals',
    ],
    [
      'non numeric value',
      {
        condition: { fieldKey: 'amount', operator: 'equals', value: 'abc' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '數字',
    ],
    [
      'unknown option value',
      {
        condition: { fieldKey: 'kind', operator: 'equals', value: 'nope' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '沒有值為',
    ],
    [
      'bad boolean',
      {
        condition: { fieldKey: 'urgent', operator: 'equals', value: 'maybe' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      'true 或 false',
    ],
    [
      'bad operator',
      {
        condition: { fieldKey: 'amount', operator: 'like' as never, value: 1 },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      '運算子',
    ],
    [
      'unknown target',
      {
        condition: null,
        key: 'zzz',
        type: 'setFieldVisibilityCondition',
      },
      '找不到欄位',
    ],
  ])('refuses %s', (_name, command, message) => {
    expect(applyFormCommand(seeded(), command).error).toContain(message);
  });

  it('refuses a table as the condition source and a hidden target', () => {
    const withTable = run(
      seeded(),
      { fieldType: 'table', key: 'rows', label: '明細', type: 'addField' },
      { key: 'name', patch: { props: { hidden: true } }, type: 'updateField' },
    );

    expect(
      applyFormCommand(withTable, {
        condition: { fieldKey: 'rows', operator: 'equals', value: 'x' },
        key: 'amount',
        type: 'setFieldVisibilityCondition',
      }).error,
    ).toContain('表格');
    expect(
      applyFormCommand(withTable, {
        condition: { fieldKey: 'urgent', operator: 'equals', value: true },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      }).error,
    ).toContain('hidden');
  });

  it('refuses a circular dependency', () => {
    const state = run(
      seeded(),
      {
        condition: { fieldKey: 'amount', operator: 'greaterThan', value: 1 },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      {
        condition: { fieldKey: 'urgent', operator: 'equals', value: true },
        key: 'amount',
        type: 'setFieldVisibilityCondition',
      },
    );

    expect(
      applyFormCommand(state, {
        condition: { fieldKey: 'name', operator: 'equals', value: 'x' },
        key: 'urgent',
        type: 'setFieldVisibilityCondition',
      }).error,
    ).toContain('循環');
  });
});

describe('applyFormCommand deleteField', () => {
  it('removes the field and its layout item', () => {
    const state = run(seeded(), { key: 'amount', type: 'deleteField' });

    expect(keys(state)).toEqual(['name', 'kind', 'urgent']);
    expect(state.uiSchema.layout.map((item) => item.fieldKey)).toEqual(
      keys(state),
    );
  });

  it('drops conditions on other fields that pointed at the deleted one', () => {
    const state = run(
      seeded(),
      {
        condition: { fieldKey: 'urgent', operator: 'equals', value: true },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
      { key: 'urgent', type: 'deleteField' },
    );

    expect(field(state, 'name')).not.toHaveProperty('visibleWhen');
  });

  it('refuses an unknown field', () => {
    expect(
      applyFormCommand(seeded(), { key: 'zzz', type: 'deleteField' }).error,
    ).toContain('找不到欄位');
  });
});

describe('applyFormCommand purity', () => {
  it('never mutates the input state', () => {
    const before = seeded();
    const snapshot = JSON.stringify(before);

    applyFormCommand(before, { key: 'name', type: 'deleteField' });
    applyFormCommand(before, { key: 'name', toIndex: 2, type: 'moveField' });
    applyFormCommand(before, {
      key: 'name',
      type: 'setFieldWidth',
      width: 'FULL',
    });

    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('refuses an unknown command type without throwing', () => {
    expect(
      applyFormCommand(seeded(), { type: 'explode' } as unknown as FormCommand)
        .error,
    ).toContain('未知的指令');
  });
});
