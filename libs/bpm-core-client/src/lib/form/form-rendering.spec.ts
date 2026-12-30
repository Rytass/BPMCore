import {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormTableRowValue,
  FormUiSchema,
  TableFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import {
  buildConditionExpression,
  buildFormRendererValues,
  formatDatePickerValue,
  formatDateTimePickerValue,
  isFormRendererFieldReadonly,
  isFormRendererFieldRequired,
  isFormRendererFieldVisible,
  joinConditionClauses,
  parseConditionRule,
  parseConditionRules,
  readFormTableCellPath,
  readFormTableRowBounds,
  readFormTableRows,
  readVisibleFormRendererFields,
  validateFormRendererValues,
} from './form-rendering';

// Every expectation below is written for UTC+8, because the off-by-one-day bug
// these tests guard against only appears when the local calendar day differs
// from the UTC one. The zone is pinned in `jest.preset.js`, which the CLI loads
// before forking its workers — setting `process.env.TZ` from a `beforeAll` here
// looks like it works but does nothing, since the worker has already resolved
// its timezone by then.
//
// Assert the zone up front so removing that pin fails with the reason instead
// of an inscrutable one-day-off date mismatch.
describe('timezone assumption', () => {
  it('runs in UTC+8', (): void => {
    expect(new Date('2026-08-20T00:00:00Z').getTimezoneOffset()).toBe(-480);
  });
});

describe('formatDatePickerValue', () => {
  it('keeps the local calendar day for UTC values', (): void => {
    // 2026-08-19T16:00:00Z is 2026-08-20 00:00 in Asia/Taipei, which is what
    // the calendar adapter emits when the user picks the 20th.
    expect(formatDatePickerValue('2026-08-19T16:00:00.000Z')).toBe(
      '2026-08-20',
    );
  });

  it('keeps the local calendar day for offset-qualified values', (): void => {
    expect(formatDatePickerValue('2026-08-20T00:00:00+08:00')).toBe(
      '2026-08-20',
    );
    expect(formatDatePickerValue('2026-08-19T12:00:00-05:00')).toBe(
      '2026-08-20',
    );
  });

  it('treats zone-less values as local time', (): void => {
    expect(formatDatePickerValue('2026-08-20')).toBe('2026-08-20');
    expect(formatDatePickerValue('2026-08-20T09:30')).toBe('2026-08-20');
  });

  it('returns undefined for empty or unparsable values', (): void => {
    expect(formatDatePickerValue(undefined)).toBeUndefined();
    expect(formatDatePickerValue('')).toBeUndefined();
    expect(formatDatePickerValue('not-a-date')).toBeUndefined();
  });
});

describe('formatDateTimePickerValue', () => {
  it('preserves the instant for UTC values', (): void => {
    expect(formatDateTimePickerValue('2026-08-19T16:00:00.000Z')).toBe(
      '2026-08-19T16:00:00.000Z',
    );
  });

  it('preserves the instant for offset-qualified values', (): void => {
    expect(formatDateTimePickerValue('2026-08-20T00:00:00+08:00')).toBe(
      '2026-08-19T16:00:00.000Z',
    );
  });

  it('treats zone-less values as local time', (): void => {
    expect(formatDateTimePickerValue('2026-08-20T00:00')).toBe(
      '2026-08-19T16:00:00.000Z',
    );
  });

  it('returns undefined for empty or unparsable values', (): void => {
    expect(formatDateTimePickerValue(undefined)).toBeUndefined();
    expect(formatDateTimePickerValue('not-a-date')).toBeUndefined();
  });
});

describe('table values as condition operands', () => {
  const tableField: FormFieldDefinition = {
    columns: [
      { fieldKey: 'name', label: '品項', required: true, type: 'text' },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
  const dependentField: FormFieldDefinition = {
    fieldKey: 'note',
    label: '備註',
    required: false,
    type: 'text',
    visibleWhen: 'form.items == "Bolt"',
  };

  // Row records used to fall into the multi-select branch and get string
  // compared, so a condition could decide visibility by accident. A table is
  // not a comparable operand in V1, so the caller's fallback stands
  // (ADR 16 §3.8).
  it('falls back instead of string-comparing row records', (): void => {
    expect(
      isFormRendererFieldVisible(dependentField, [tableField, dependentField], {
        items: [{ name: 'Bolt' }],
      }),
    ).toBe(true);
    expect(
      isFormRendererFieldVisible(dependentField, [tableField, dependentField], {
        items: [{ name: 'Nut' }],
      }),
    ).toBe(true);
  });

  it('does not make a table operand satisfy a requiredWhen condition', (): void => {
    expect(
      isFormRendererFieldRequired(
        {
          fieldKey: 'note',
          label: '備註',
          required: false,
          requiredWhen: 'form.items != "Bolt"',
          type: 'text',
        },
        [tableField],
        { items: [{ name: 'Nut' }] },
      ),
    ).toBe(false);
  });

  it('keeps the flat multi-select condition behaviour unchanged', (): void => {
    const tagsField: FormFieldDefinition = {
      fieldKey: 'tags',
      label: '標籤',
      mode: 'multiple',
      options: [{ label: 'A', value: 'a' }],
      required: false,
      type: 'select',
    };

    expect(
      isFormRendererFieldVisible(
        {
          fieldKey: 'note',
          label: '備註',
          required: false,
          type: 'text',
          visibleWhen: 'form.tags == "a"',
        },
        [tagsField],
        { tags: ['a'] },
      ),
    ).toBe(true);
  });
});

describe('table field values', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      {
        columns: [
          { fieldKey: 'name', label: '品項', required: true, type: 'text' },
          { fieldKey: 'qty', label: '數量', required: false, type: 'number' },
          {
            defaultValue: true,
            fieldKey: 'inStock',
            label: '有庫存',
            required: false,
            type: 'boolean',
          },
        ],
        fieldKey: 'items',
        label: '請購明細',
        maxRows: 3,
        minRows: 1,
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [{ fieldKey: 'items', width: 'FULL' }],
    schemaVersion: 1,
  };

  it('seeds minRows rows from the column defaults', (): void => {
    expect(buildFormRendererValues(schema.fields, {}).items).toEqual([
      { inStock: true },
    ]);
  });

  it('leaves a column without a default absent rather than null', (): void => {
    const [row] = buildFormRendererValues(schema.fields, {})
      .items as readonly Readonly<Record<string, unknown>>[];

    expect(Object.prototype.hasOwnProperty.call(row, 'name')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(row, 'qty')).toBe(false);
  });

  it('reports a missing required cell by its instance path', (): void => {
    const result = validateFormRendererValues({
      schema,
      uiSchema,
      values: { items: [{ name: 'Bolt' }, { qty: 2 }] },
    });

    expect(result.errors).toEqual({ 'items[1].name': '品項為必填欄位。' });
    expect(result.firstInvalidFieldKey).toBe('items[1].name');
    expect(result.valid).toBe(false);
  });

  it('reports a row count problem on the table itself and stops there', (): void => {
    expect(
      validateFormRendererValues({ schema, uiSchema, values: { items: [] } })
        .errors,
    ).toEqual({ items: '請購明細至少需要 1 列。' });

    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { items: [{}, {}, {}, {}] },
      }).errors,
    ).toEqual({ items: '請購明細最多 3 列。' });
  });

  it('treats a required table as needing at least one row', (): void => {
    const tableField = schema.fields[0];

    if (!tableField || tableField.type !== 'table') {
      throw new Error('Expected the fixture to start with a table field.');
    }

    const requiredSchema: FormDefinitionSchema = {
      fields: [{ ...tableField, minRows: 0, required: true }],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({
        schema: requiredSchema,
        uiSchema,
        values: { items: [] },
      }).errors,
    ).toEqual({ items: '請購明細至少需要 1 列。' });
  });

  it('accepts rows that satisfy every required column', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { items: [{ name: 'Bolt', qty: 3 }] },
      }),
    ).toEqual({ errors: {}, firstInvalidFieldKey: null, valid: true });
  });

  // The launch and resubmit views hold their own copy of the values, which
  // stays empty until the filler edits something — while the renderer already
  // shows the seeded rows. Validating the untouched copy reported "at least 1
  // row" for a table with a visible row, so both views must compose these two
  // the way this test does.
  it('needs the seeded values to agree with what the renderer shows', (): void => {
    expect(
      validateFormRendererValues({ schema, uiSchema, values: {} }).errors,
    ).toEqual({ items: '請購明細至少需要 1 列。' });

    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: buildFormRendererValues(schema.fields, {}),
      }).errors,
    ).toEqual({ 'items[0].name': '品項為必填欄位。' });
  });

  // `constructor` and friends satisfy the column key identifier rule, so a
  // plain index read walks the prototype chain and calls an empty row filled —
  // passing a submission the backend then rejects. The backend guards this in
  // `readRowCellValue`; this is the matching frontend guard.
  it('does not read a required cell off the row prototype', (): void => {
    const prototypeSchema: FormDefinitionSchema = {
      fields: [
        {
          columns: [
            {
              fieldKey: 'constructor',
              label: '建構',
              required: true,
              type: 'text',
            },
            { fieldKey: 'toString', label: '字串', required: true, type: 'text' },
          ],
          fieldKey: 'items',
          label: '明細',
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({
        schema: prototypeSchema,
        uiSchema: {
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        },
        values: { items: [{}] },
      }).errors,
    ).toEqual({
      'items[0].constructor': '建構為必填欄位。',
      'items[0].toString': '字串為必填欄位。',
    });
  });

  it('builds a cell instance path', (): void => {
    expect(readFormTableCellPath('items', 2, 'qty')).toBe('items[2].qty');
  });

  it('reads rows only from a table-shaped value', (): void => {
    expect(readFormTableRows([{ name: 'Bolt' }])).toEqual([{ name: 'Bolt' }]);
    expect(readFormTableRows(['a', 'b'])).toEqual([]);
    expect(readFormTableRows('not-a-table')).toEqual([]);
    expect(readFormTableRows(undefined)).toEqual([]);
  });

  it('falls back to the hard ceiling when maxRows is absent', (): void => {
    expect(
      readFormTableRowBounds({
        columns: [],
        fieldKey: 'items',
        label: '明細',
        required: false,
        type: 'table',
      }),
    ).toEqual({ maxRows: 100, minRows: 0 });
  });
});

describe('hidden (store-only) fields', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'reason', label: '事由', required: true, type: 'text' },
      {
        fieldKey: 'sourceDocId',
        hidden: true,
        label: '來源單據',
        required: true,
        type: 'text',
      },
      {
        fieldKey: 'docVersion',
        hidden: true,
        label: '版本',
        required: false,
        type: 'number',
        visibleWhen: 'form.reason == "x"',
      },
    ],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [
      { fieldKey: 'sourceDocId', width: 'FULL' },
      { fieldKey: 'reason', width: 'FULL' },
    ],
    schemaVersion: 1,
  };

  it('is never visible, whatever visibleWhen says', (): void => {
    const [reason, sourceDocId, docVersion] = schema.fields;

    expect(isFormRendererFieldVisible(reason, schema.fields, {})).toBe(true);
    expect(isFormRendererFieldVisible(sourceDocId, schema.fields, {})).toBe(
      false,
    );
    expect(
      isFormRendererFieldVisible(docVersion, schema.fields, { reason: 'x' }),
    ).toBe(false);
  });

  it('is left out of the rendered field list', (): void => {
    expect(
      readVisibleFormRendererFields(schema, uiSchema, { reason: 'x' }).map(
        (field) => field.fieldKey,
      ),
    ).toEqual(['reason']);
  });

  it('is skipped by client validation even when marked required', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { reason: 'ok' },
      }),
    ).toEqual({ errors: {}, firstInvalidFieldKey: null, valid: true });
  });

  it('keeps its stored value in the values the renderer emits', (): void => {
    const emitted = buildFormRendererValues(schema.fields, {
      docVersion: 3,
      reason: 'ok',
      sourceDocId: 'PO-1',
    });

    expect(emitted).toMatchObject({
      docVersion: 3,
      reason: 'ok',
      sourceDocId: 'PO-1',
    });
  });
});

describe('member fields in the renderer', () => {
  const single: FormFieldDefinition = {
    fieldKey: 'reviewer',
    label: '審核人',
    required: true,
    type: 'member',
  };
  const multiple: FormFieldDefinition = {
    fieldKey: 'watchers',
    label: '關注者',
    multiple: true,
    required: true,
    type: 'member',
  };
  const schema: FormDefinitionSchema = {
    fields: [single, multiple],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [
      { fieldKey: 'reviewer', width: 'HALF' },
      { fieldKey: 'watchers', width: 'HALF' },
    ],
    schemaVersion: 1,
  };

  it('starts a single field empty and a multiple field as an empty list', (): void => {
    const values = buildFormRendererValues(schema.fields, {});

    expect(values.reviewer).toBeUndefined();
    expect(values.watchers).toEqual([]);
  });

  it('keeps a stored member value instead of resetting it', (): void => {
    expect(
      buildFormRendererValues(schema.fields, {
        reviewer: 'm1',
        watchers: ['m1', 'm2'],
      }),
    ).toEqual({ reviewer: 'm1', watchers: ['m1', 'm2'] });
  });

  it('reports a required member field that nobody was picked for', (): void => {
    const result = validateFormRendererValues({
      schema,
      uiSchema,
      values: buildFormRendererValues(schema.fields, {}),
    });

    expect(result.errors).toEqual({
      reviewer: '審核人為必填欄位。',
      watchers: '關注者為必填欄位。',
    });
  });

  it('accepts a required member field once someone is picked', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { reviewer: 'm1', watchers: ['m2'] },
      }).valid,
    ).toBe(true);
  });
});

describe('org unit fields in the renderer', () => {
  const field: FormFieldDefinition = {
    fieldKey: 'department',
    label: '申請部門',
    required: true,
    type: 'org_unit',
  };
  const schema: FormDefinitionSchema = { fields: [field], schemaVersion: 1 };
  const uiSchema: FormUiSchema = {
    layout: [{ fieldKey: 'department', width: 'HALF' }],
    schemaVersion: 1,
  };
  const UNIT_ID = '3f2b1c4e-0000-4000-8000-000000000001';

  it('starts empty and keeps a stored org unit id', (): void => {
    expect(buildFormRendererValues(schema.fields, {}).department).toBeUndefined();
    expect(
      buildFormRendererValues(schema.fields, { department: UNIT_ID }),
    ).toEqual({ department: UNIT_ID });
  });

  it('reports a required org unit field nobody picked', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: buildFormRendererValues(schema.fields, {}),
      }).errors,
    ).toEqual({ department: '申請部門為必填欄位。' });
  });

  it('accepts a required org unit field once a unit is picked', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { department: UNIT_ID },
      }).valid,
    ).toBe(true);
  });
});

describe('text length and format in the renderer', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      {
        fieldKey: 'taxId',
        label: '統一編號',
        maxLength: 8,
        minLength: 8,
        pattern: '[0-9]+',
        patternErrorMessage: '統一編號只能是數字。',
        required: false,
        type: 'text',
      },
      {
        fieldKey: 'code',
        label: '代碼',
        pattern: '[A-Z]{3}',
        required: false,
        type: 'text',
      },
      {
        columns: [
          {
            fieldKey: 'note',
            label: '備註',
            maxLength: 3,
            required: false,
            type: 'text',
          },
        ],
        fieldKey: 'items',
        label: '明細',
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [
      { fieldKey: 'taxId', width: 'HALF' },
      { fieldKey: 'code', width: 'HALF' },
      { fieldKey: 'items', width: 'FULL' },
    ],
    schemaVersion: 1,
  };

  it('accepts values that satisfy every rule, and empty optional fields', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { code: 'ABC', items: [{ note: 'ok' }], taxId: '12345678' },
      }).valid,
    ).toBe(true);
    expect(
      validateFormRendererValues({ schema, uiSchema, values: {} }).valid,
    ).toBe(true);
  });

  it('reports length before format, and the designer message for a mismatch', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { code: 'abc', taxId: '1234' },
      }).errors,
    ).toEqual({
      code: '代碼格式不正確。',
      taxId: '統一編號至少需要 8 個字。',
    });
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { taxId: '1234567A' },
      }).errors,
    ).toEqual({ taxId: '統一編號只能是數字。' });
  });

  it('reports an over-long table cell by its instance path', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: { items: [{ note: 'ok' }, { note: 'toolong' }] },
      }).errors,
    ).toEqual({ 'items[1].note': '備註最多 3 個字。' });
  });
});

describe('multi-rule conditions', () => {
  const daysField: FormFieldDefinition = {
    fieldKey: 'days',
    label: '請假天數',
    required: false,
    type: 'number',
  };
  const typeField: FormFieldDefinition = {
    fieldKey: 'leaveType',
    label: '假別',
    options: [
      { label: '特休', value: 'annual' },
      { label: '病假', value: 'sick' },
    ],
    required: false,
    type: 'select',
  };
  const expression = joinConditionClauses([
    buildConditionExpression(daysField, 'greaterThan', '1'),
    buildConditionExpression(typeField, 'equals', 'annual'),
  ]);

  it('joins clauses with && and reads them back', (): void => {
    expect(expression).toBe('form.days > 1 && form.leaveType == "annual"');
    expect(parseConditionRules(expression ?? '')).toEqual([
      { fieldKey: 'days', operator: 'greaterThan', value: '1' },
      { fieldKey: 'leaveType', operator: 'equals', value: 'annual' },
    ]);
    expect(joinConditionClauses([])).toBeUndefined();
  });

  it('still reads a single-rule expression written before multi support', (): void => {
    expect(parseConditionRules('form.days >= 2')).toEqual([
      { fieldKey: 'days', operator: 'greaterThanOrEqual', value: '2' },
    ]);
    expect(parseConditionRule('form.days >= 2')).toEqual({
      fieldKey: 'days',
      operator: 'greaterThanOrEqual',
      value: '2',
    });
  });

  it('is not one rule, and is unsupported when any clause is unreadable', (): void => {
    expect(parseConditionRule(expression ?? '')).toBeNull();
    expect(parseConditionRules('form.days > 1 && foo()')).toBeNull();
  });

  it('shows the field only when every rule holds', (): void => {
    const target: FormFieldDefinition = {
      fieldKey: 'agent',
      label: '代理人',
      required: false,
      type: 'text',
      visibleWhen: expression,
    };
    const fields = [daysField, typeField, target];

    expect(
      isFormRendererFieldVisible(target, fields, {
        days: 2,
        leaveType: 'annual',
      }),
    ).toBe(true);
    expect(
      isFormRendererFieldVisible(target, fields, {
        days: 2,
        leaveType: 'sick',
      }),
    ).toBe(false);
    expect(
      isFormRendererFieldVisible(target, fields, {
        days: 1,
        leaveType: 'annual',
      }),
    ).toBe(false);
  });

  it('requires the field only when every rule holds', (): void => {
    const target: FormFieldDefinition = {
      fieldKey: 'agent',
      label: '代理人',
      required: false,
      requiredWhen: expression,
      type: 'text',
    };
    const fields = [daysField, typeField, target];

    expect(
      isFormRendererFieldRequired(target, fields, {
        days: 3,
        leaveType: 'annual',
      }),
    ).toBe(true);
    expect(
      isFormRendererFieldRequired(target, fields, {
        days: 3,
        leaveType: 'sick',
      }),
    ).toBe(false);
  });
});

describe('read-only fields in the renderer', () => {
  const flagField: FormFieldDefinition = {
    fieldKey: 'flag',
    label: '旗標',
    required: false,
    type: 'boolean',
  };
  const field = (extra: Partial<FormFieldDefinition>): FormFieldDefinition =>
    ({
      fieldKey: 'site',
      label: '據點',
      required: false,
      type: 'text',
      ...extra,
    }) as FormFieldDefinition;

  it('locks a readonly field whatever the values are', (): void => {
    const target = field({ readonly: true });

    expect(isFormRendererFieldReadonly(target, [target], {})).toBe(true);
    expect(
      isFormRendererFieldReadonly(target, [flagField, target], {
        flag: true,
        site: 'x',
      }),
    ).toBe(true);
  });

  it('does not lock a field with readonly: false or no flag', (): void => {
    const off = field({ readonly: false });
    const absent = field({});

    expect(isFormRendererFieldReadonly(off, [off], {})).toBe(false);
    expect(isFormRendererFieldReadonly(absent, [absent], {})).toBe(false);
  });

  it('still locks a field by readonlyWhen only when the condition holds', (): void => {
    const target = field({ readonlyWhen: 'form.flag == true' });
    const fields = [flagField, target];

    expect(isFormRendererFieldReadonly(target, fields, { flag: true })).toBe(
      true,
    );
    expect(isFormRendererFieldReadonly(target, fields, { flag: false })).toBe(
      false,
    );
  });
});

describe('requiredErrorMessage in the renderer', () => {
  const uiSchema: FormUiSchema = {
    layout: [{ fieldKey: 'leaveType', width: 'FULL' }],
    schemaVersion: 1,
  };

  it('uses the designer message when the field is left empty', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'leaveType',
          label: '假別',
          required: true,
          requiredErrorMessage: '請選擇假別',
          type: 'text',
        },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({ schema, uiSchema, values: {} }).errors,
    ).toEqual({ leaveType: '請選擇假別' });
  });

  it('falls back to the default message when none is set', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        { fieldKey: 'leaveType', label: '假別', required: true, type: 'text' },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({ schema, uiSchema, values: {} }).errors,
    ).toEqual({ leaveType: '假別為必填欄位。' });
  });
});

describe('date rules in the renderer', () => {
  const clock = { timeZone: 'Asia/Taipei', today: '2026-12-14' };
  const schema: FormDefinitionSchema = {
    fields: [
      {
        earliest: { monthsAgo: 2 },
        fieldKey: 'startAt',
        label: '開始日期時間',
        required: false,
        type: 'datetime',
      },
      {
        after: { fieldKey: 'startAt' },
        fieldKey: 'endAt',
        label: '結束日期時間',
        required: false,
        type: 'datetime',
      },
      {
        columns: [
          { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
          {
            fieldKey: 'from',
            label: '開始日期時間',
            required: false,
            type: 'datetime',
          },
          {
            after: { allowEqual: true, fieldKey: 'from' },
            fieldKey: 'to',
            label: '結束日期時間',
            required: false,
            type: 'datetime',
          },
        ],
        fieldKey: 'items',
        label: '申請明細',
        noOverlap: {
          endColumnKey: 'to',
          groupColumnKeys: ['who'],
          startColumnKey: 'from',
        },
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [
      { fieldKey: 'startAt', width: 'HALF' },
      { fieldKey: 'endAt', width: 'HALF' },
      { fieldKey: 'items', width: 'FULL' },
    ],
    schemaVersion: 1,
  };
  const row = (who: string, from: string, to: string): FormTableRowValue => ({
    from,
    to,
    who,
  });

  it('words an end that is not after its start, and lets a later one pass', (): void => {
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: {
          endAt: '2026-12-10T09:00:00+08:00',
          startAt: '2026-12-10T09:00:00+08:00',
        },
      }).errors,
    ).toEqual({ endAt: '結束日期時間必須晚於開始日期時間。' });
    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: {
          endAt: '2026-12-10T09:00:01+08:00',
          startAt: '2026-12-10T09:00:00+08:00',
        },
      }).valid,
    ).toBe(true);
  });

  it('refuses a date value that is not in the standard format where a rule reads it, and only there', (): void => {
    const wordedType =
      '必須是含時區的 ISO 8601 日期時間（例如 2026-01-01T09:00:00+08:00）。';

    expect(
      validateFormRendererValues({
        schema,
        uiSchema,
        values: {
          endAt: '2026-12-11 09:00',
          items: [row('A', '2026-12-10T09:00:00', '2026-12-10T10:00:00+08:00')],
          startAt: '0999-01-01T00:00:00Z',
        },
      }).errors,
    ).toEqual({
      endAt: `結束日期時間${wordedType}`,
      'items[0].from': `開始日期時間${wordedType}`,
      startAt: `開始日期時間${wordedType}`,
    });
    // No rule reads `memo`, so whatever it holds is left alone.
    expect(
      validateFormRendererValues({
        schema: {
          ...schema,
          fields: [
            ...schema.fields,
            {
              fieldKey: 'memo',
              label: '備註日',
              required: false,
              type: 'date',
            },
          ],
        },
        uiSchema,
        values: { memo: '2026/01/01' },
      }).valid,
    ).toBe(true);
  });

  it('lets equal values pass with allowEqual and words a table cell by its path', (): void => {
    const result = validateFormRendererValues({
      schema,
      uiSchema,
      values: {
        items: [
          row('A', '2026-12-10T10:00:00+08:00', '2026-12-10T10:00:00+08:00'),
          row('A', '2026-12-11T10:00:00+08:00', '2026-12-11T09:00:00+08:00'),
        ],
      },
    });

    expect(result.errors).toEqual({
      'items[1].to': '結束日期時間不可早於開始日期時間。',
    });
    expect(result.firstInvalidFieldKey).toBe('items[1].to');
  });

  it('checks earliest only with a clock, from the organization today', (): void => {
    const values = { startAt: '2026-10-13T23:59:00+08:00' };

    expect(validateFormRendererValues({ schema, uiSchema, values }).valid).toBe(
      true,
    );
    expect(
      validateFormRendererValues({ clock, schema, uiSchema, values }).errors,
    ).toEqual({ startAt: '開始日期時間不可早於 2026-10-14。' });
    expect(
      validateFormRendererValues({
        clock,
        schema,
        uiSchema,
        values: { startAt: '2026-10-14T00:00:00+08:00' },
      }).valid,
    ).toBe(true);
  });

  it('marks both rows of an overlap on their start cell, per group', (): void => {
    const result = validateFormRendererValues({
      schema,
      uiSchema,
      values: {
        items: [
          row('A', '2026-12-10T09:00:00+08:00', '2026-12-10T12:00:00+08:00'),
          row('B', '2026-12-10T09:00:00+08:00', '2026-12-10T12:00:00+08:00'),
          row('A', '2026-12-10T11:00:00+08:00', '2026-12-10T13:00:00+08:00'),
          row('A', '2026-12-10T13:00:00+08:00', '2026-12-10T14:00:00+08:00'),
        ],
      },
    });

    expect(result.errors).toEqual({
      'items[0].from': '開始日期時間與第 3 列的時間重疊。',
      'items[2].from': '開始日期時間與第 1 列的時間重疊。',
    });
    expect(result.firstInvalidFieldKey).toBe('items[0].from');
  });

  it('uses the custom messages in place of the default text', (): void => {
    const customSchema: FormDefinitionSchema = {
      fields: [
        {
          earliest: { errorMessage: '不可補假超過兩個月。', monthsAgo: 2 },
          fieldKey: 'startAt',
          label: '開始日期時間',
          required: false,
          type: 'date',
        },
        {
          after: { errorMessage: '結束要在開始之後。', fieldKey: 'startAt' },
          fieldKey: 'endAt',
          label: '結束日期時間',
          required: false,
          type: 'date',
        },
        {
          columns: [
            { fieldKey: 'from', label: '開始', required: false, type: 'date' },
            { fieldKey: 'to', label: '結束', required: false, type: 'date' },
          ],
          fieldKey: 'items',
          label: '明細',
          noOverlap: {
            endColumnKey: 'to',
            errorMessage: '同一天不能申請兩次。',
            groupColumnKeys: [],
            startColumnKey: 'from',
          },
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({
        clock,
        schema: customSchema,
        uiSchema,
        values: {
          endAt: '2026-09-01',
          items: [
            { from: '2026-12-01', to: '2026-12-01' },
            { from: '2026-12-01', to: '2026-12-02' },
          ],
          startAt: '2026-09-02',
        },
      }).errors,
    ).toEqual({
      endAt: '結束要在開始之後。',
      'items[0].from': '同一天不能申請兩次。',
      'items[1].from': '同一天不能申請兩次。',
      startAt: '不可補假超過兩個月。',
    });
  });

  it('keeps a required or text error where the cell already has one', (): void => {
    const strictSchema: FormDefinitionSchema = {
      fields: [
        {
          columns: [
            { fieldKey: 'from', label: '開始', required: false, type: 'date' },
            {
              fieldKey: 'to',
              label: '結束',
              required: true,
              requiredErrorMessage: '請填結束日',
              type: 'date',
            },
          ],
          fieldKey: 'items',
          label: '明細',
          noOverlap: {
            endColumnKey: 'to',
            groupColumnKeys: [],
            startColumnKey: 'from',
          },
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({
        schema: strictSchema,
        uiSchema,
        values: { items: [{ from: '2026-12-01', to: '' }] },
      }).errors,
    ).toEqual({ 'items[0].to': '請填結束日' });
  });

  it('skips a hidden field, and the field it would be compared with', (): void => {
    const hiddenSchema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'startAt',
          label: '開始日期時間',
          required: false,
          type: 'datetime',
          visibleWhen: 'form.kind == "a"',
        },
        {
          fieldKey: 'kind',
          label: '種類',
          required: false,
          type: 'text',
        },
        {
          after: { fieldKey: 'startAt' },
          earliest: { daysAgo: 1 },
          fieldKey: 'endAt',
          label: '結束日期時間',
          required: false,
          type: 'datetime',
          visibleWhen: 'form.kind == "b"',
        },
      ],
      schemaVersion: 1,
    };
    const hiddenUi: FormUiSchema = {
      layout: hiddenSchema.fields.map((field) => ({
        fieldKey: field.fieldKey,
        width: 'HALF' as const,
      })),
      schemaVersion: 1,
    };
    const values = {
      endAt: '2026-01-01T09:00:00+08:00',
      kind: 'b',
      startAt: '2026-01-02T09:00:00+08:00',
    };

    // `endAt` is shown but its `after` target is not, so it is not compared;
    // `earliest` still holds it.
    expect(
      validateFormRendererValues({
        clock,
        schema: hiddenSchema,
        uiSchema: hiddenUi,
        values,
      }).errors,
    ).toEqual({ endAt: '結束日期時間不可早於 2026-12-13。' });
    expect(
      validateFormRendererValues({
        clock,
        schema: hiddenSchema,
        uiSchema: hiddenUi,
        values: { ...values, kind: 'c' },
      }).valid,
    ).toBe(true);
  });

  it('does not list cells of a table whose row count is already wrong', (): void => {
    const boundedSchema: FormDefinitionSchema = {
      fields: [
        {
          ...(schema.fields[2] as TableFieldDefinition),
          maxRows: 1,
        },
      ],
      schemaVersion: 1,
    };

    expect(
      validateFormRendererValues({
        schema: boundedSchema,
        uiSchema,
        values: {
          items: [
            row('A', '2026-12-10T09:00:00+08:00', '2026-12-10T12:00:00+08:00'),
            row('A', '2026-12-10T10:00:00+08:00', '2026-12-10T13:00:00+08:00'),
          ],
        },
      }).errors,
    ).toEqual({ items: '申請明細最多 1 列。' });
  });
});

// An approver's fill is checked against the part of the form they may write,
// while the engine compares with the whole form.
describe('date rules when the checked schema is a part of a form', () => {
  const whole: FormDefinitionSchema = {
    fields: [
      {
        fieldKey: 'startAt',
        label: '開始日期時間',
        required: false,
        type: 'datetime',
      },
      {
        after: { fieldKey: 'startAt' },
        fieldKey: 'endAt',
        label: '結束日期時間',
        required: false,
        type: 'datetime',
      },
      {
        columns: [
          { fieldKey: 'subject', label: '對象', required: false, type: 'text' },
          {
            fieldKey: 'from',
            label: '開始日期時間',
            required: false,
            type: 'datetime',
          },
          {
            after: { fieldKey: 'from' },
            fieldKey: 'to',
            label: '結束日期時間',
            required: false,
            type: 'datetime',
          },
          { fieldKey: 'memo', label: '備註', required: false, type: 'text' },
        ],
        fieldKey: 'entries',
        label: '明細',
        noOverlap: {
          endColumnKey: 'to',
          groupColumnKeys: ['subject'],
          startColumnKey: 'from',
        },
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
  const uiSchema: FormUiSchema = {
    layout: [
      { fieldKey: 'startAt', width: 'HALF' },
      { fieldKey: 'endAt', width: 'HALF' },
      { fieldKey: 'entries', width: 'FULL' },
    ],
    schemaVersion: 1,
  };
  // What a fill step may write: `endAt`, and of `entries` the columns given.
  const writable = (columnKeys: readonly string[]): FormDefinitionSchema => ({
    ...whole,
    fields: [
      whole.fields[1],
      {
        ...(whole.fields[2] as TableFieldDefinition),
        columns: (whole.fields[2] as TableFieldDefinition).columns.filter(
          (column) => columnKeys.includes(column.fieldKey),
        ),
      },
    ],
  });
  const row = (
    subject: string,
    from: string,
    to: string,
  ): FormTableRowValue => ({ from, memo: '', subject, to });
  const T09 = '2026-12-10T09:00:00+08:00';
  const T10 = '2026-12-10T10:00:00+08:00';
  const T11 = '2026-12-10T11:00:00+08:00';
  const T12 = '2026-12-10T12:00:00+08:00';
  const values = {
    endAt: T09,
    entries: [row('A', T09, T11), row('A', T10, T12)],
    startAt: T10,
  };

  it('compares an `after` with a field of the whole form the checked schema does not have', (): void => {
    const result = validateFormRendererValues({
      schema: writable(['memo']),
      uiSchema,
      values,
      wholeForm: { schema: whole, values },
    });

    expect(result.errors).toEqual({
      endAt: '結束日期時間必須晚於開始日期時間。',
    });
    expect(result.firstInvalidFieldKey).toBe('endAt');
    // Without the whole form the target is not found and the date passes.
    expect(
      validateFormRendererValues({
        schema: writable(['memo']),
        uiSchema,
        values,
      }).errors,
    ).toEqual({});
  });

  it('finds an overlap through columns the checked schema lacks, and marks the end cell it can write', (): void => {
    // The approver fills `to` only; `from` and `subject` are the applicant's.
    expect(
      validateFormRendererValues({
        schema: writable(['to']),
        uiSchema,
        values: { ...values, endAt: T12 },
        wholeForm: { schema: whole, values: { ...values, endAt: T12 } },
      }).errors,
    ).toEqual({
      'entries[0].to': '結束日期時間與第 2 列的時間重疊。',
      'entries[1].to': '結束日期時間與第 1 列的時間重疊。',
    });
    expect(
      validateFormRendererValues({
        schema: writable(['to']),
        uiSchema,
        values: { ...values, endAt: T12 },
      }).errors,
    ).toEqual({});
  });

  it('marks the start cell when the checked schema has it', (): void => {
    expect(
      validateFormRendererValues({
        schema: writable(['from', 'to']),
        uiSchema,
        values: { ...values, endAt: T12 },
        wholeForm: { schema: whole, values: { ...values, endAt: T12 } },
      }).errors,
    ).toEqual({
      'entries[0].from': '開始日期時間與第 2 列的時間重疊。',
      'entries[1].from': '開始日期時間與第 1 列的時間重疊。',
    });
  });

  it('compares a cell with a column of the whole table the checked schema lacks', (): void => {
    // `to` must be after `from`, which the approver does not fill.
    expect(
      validateFormRendererValues({
        schema: writable(['to']),
        uiSchema,
        values: {
          endAt: T12,
          entries: [row('A', T11, T10), row('B', T09, T10)],
          startAt: T09,
        },
        wholeForm: {
          schema: whole,
          values: {
            endAt: T12,
            entries: [row('A', T11, T10), row('B', T09, T10)],
            startAt: T09,
          },
        },
      }).errors,
    ).toEqual({ 'entries[0].to': '結束日期時間必須晚於開始日期時間。' });
  });

  it('marks nothing when the checked schema has neither the start nor the end of an overlap, and leaves it to the engine', (): void => {
    expect(
      validateFormRendererValues({
        schema: writable(['memo']),
        uiSchema,
        values: { ...values, endAt: T12 },
        wholeForm: { schema: whole, values: { ...values, endAt: T12 } },
      }).errors,
    ).toEqual({});
  });
});

describe('static_text field', () => {
  it('gets no key in the values, whatever was there', () => {
    const fields: readonly FormFieldDefinition[] = [
      {
        fieldKey: 'note',
        label: '說明',
        required: false,
        text: '請先閱讀',
        type: 'static_text',
      },
      { fieldKey: 'name', label: '姓名', required: false, type: 'text' },
    ];

    expect(
      Object.keys(buildFormRendererValues(fields, { name: 'A', note: 'x' })),
    ).toEqual(['name']);
  });
});
