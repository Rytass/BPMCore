import {
  isCaseTitlePartField,
  isFormDataCaseTitle,
  readApprovalInstanceCaseTitle,
  readFormDataCaseTitle,
  syncCaseTitleFieldKeys,
} from './case-title';
import type {
  FormDataSourceValueSnapshots,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormUiSchema,
} from './form';

const base = { label: '欄位', required: false } as const;
const fields: readonly FormFieldDefinition[] = [
  { ...base, fieldKey: 'subject', type: 'text' },
  { ...base, fieldKey: 'day', type: 'date' },
  {
    ...base,
    fieldKey: 'kind',
    options: [{ label: '差旅', value: 'trip' }],
    type: 'select',
  },
  {
    ...base,
    dataSource: { bindings: [], key: 'sites', version: 1 },
    fieldKey: 'site',
    type: 'select',
  },
  { ...base, fieldKey: 'secret', hidden: true, type: 'text' },
];
const schema: FormDefinitionSchema = { fields, schemaVersion: 1 };

function uiSchema(caseTitleFieldKeys?: readonly string[]): FormUiSchema {
  return {
    layout: fields.map((field) => ({
      fieldKey: field.fieldKey,
      width: 'FULL',
    })),
    schemaVersion: 1,
    ...(caseTitleFieldKeys ? { caseTitleFieldKeys } : {}),
  };
}

function title(
  formData: Readonly<Record<string, string>>,
  caseTitleFieldKeys?: readonly string[],
): string {
  return readFormDataCaseTitle({
    fallbackTitle: '範本名稱',
    formData,
    schema,
    uiSchema: uiSchema(caseTitleFieldKeys),
  });
}

describe('case title made of chosen fields', () => {
  it('joins the values in the chosen order, without their labels', () => {
    expect(
      title({ day: '2026-01-05', kind: 'trip', subject: '搬遷' }, [
        'kind',
        'subject',
        'day',
      ]),
    ).toBe('差旅 - 搬遷 - 2026-01-05');
  });

  it('leaves a blank field out with its separator', () => {
    expect(title({ day: '2026-01-05', subject: ' ' }, ['subject', 'day'])).toBe(
      '2026-01-05',
    );
  });

  it('puts a long, multi-line value on one shortened line', () => {
    expect(title({ subject: `甲\n乙${'丙'.repeat(60)}` }, ['subject'])).toBe(
      `甲 乙${'丙'.repeat(47)}…`,
    );
  });

  it('falls back to the first field when none is chosen or filled in', () => {
    expect(title({ subject: '搬遷' })).toBe('欄位：搬遷');
    expect(title({ subject: '搬遷' }, [])).toBe('欄位：搬遷');
    expect(title({ subject: '搬遷' }, ['day'])).toBe('欄位：搬遷');
  });

  it('never shows a hidden field, even when a stored form lists it', () => {
    expect(title({ secret: 'PO-1', subject: '搬遷' }, ['secret'])).toBe(
      '欄位：搬遷',
    );
  });

  it('shows the option label where the stored title has the raw value', () => {
    const formData = { site: 'S1', subject: '搬遷' };
    const optionSnapshots = {
      site: { options: [{ label: '台北', value: 'S1' }] },
    } as unknown as FormDataSourceValueSnapshots;
    const keys = ['subject', 'site'];
    const stored = title(formData, keys);

    const read = (storedTitle: string): string =>
      readApprovalInstanceCaseTitle({
        formData,
        formDataOptionSnapshot: optionSnapshots,
        formDefinitionSnapshot: { schema, uiSchema: uiSchema(keys) },
        id: 'case-1',
        title: storedTitle,
      });

    expect(read(stored)).toBe('搬遷 - 台北');
    expect(read('搬遷 - 台北')).toBe('搬遷 - 台北');
    expect(read('EXP-001 搬遷')).toBe('EXP-001 搬遷');
  });

  it('still knows a title once a field missing from it is filled in', () => {
    const keys = ['site', 'subject'];
    const stored = title({ site: 'S1' }, keys);
    const input = {
      formData: { site: 'S1', subject: 'OK' },
      optionSnapshots: {
        site: { options: [{ label: '台北', value: 'S1' }] },
      } as unknown as FormDataSourceValueSnapshots,
      schema,
      uiSchema: uiSchema(keys),
    };
    const read = (storedTitle: string): string =>
      readApprovalInstanceCaseTitle({
        formData: input.formData,
        formDataOptionSnapshot: input.optionSnapshots,
        formDefinitionSnapshot: { schema, uiSchema: input.uiSchema },
        id: 'case-1',
        title: storedTitle,
      });

    expect(stored).toBe('S1');
    expect(read(stored)).toBe('台北');
    expect(read('S1 - OK')).toBe('台北 - OK');
    expect(read('OK - S1')).toBe('OK - S1');
    expect(isFormDataCaseTitle({ ...input, title: stored })).toBe(true);
    expect(isFormDataCaseTitle({ ...input, title: 'S1 - 其他' })).toBe(false);
  });

  it('recognises such a title only with the form layout that made it', () => {
    const input = {
      formData: { day: '2026-01-05', subject: '搬遷' },
      schema,
      title: '搬遷 - 2026-01-05',
    };

    expect(
      isFormDataCaseTitle({ ...input, uiSchema: uiSchema(['subject', 'day']) }),
    ).toBe(true);
    expect(isFormDataCaseTitle(input)).toBe(false);
  });
});

describe('isCaseTitlePartField', () => {
  it('refuses what does not read as text on its own', () => {
    const allowed = (field: unknown): boolean =>
      isCaseTitlePartField(field as FormFieldDefinition);

    expect(fields.map(allowed)).toEqual([true, true, true, true, false]);
    expect(
      [
        'boolean',
        'datetime',
        'file_upload',
        'member',
        'org_unit',
        'table',
      ].filter((type) =>
        allowed({ ...base, columns: [], fieldKey: 'x', type }),
      ),
    ).toEqual([]);
  });
});

describe('syncCaseTitleFieldKeys', () => {
  it('follows a rename and drops a field that left or became hidden', () => {
    const current = uiSchema(['subject', 'day', 'kind']);
    const next = fields.flatMap((field): readonly FormFieldDefinition[] =>
      field.fieldKey === 'subject'
        ? [{ ...field, fieldKey: 'topic' }]
        : field.fieldKey === 'day'
          ? []
          : [field],
    );

    expect(
      syncCaseTitleFieldKeys(current, next, { from: 'subject', to: 'topic' })
        .caseTitleFieldKeys,
    ).toEqual(['topic', 'kind']);
    expect(syncCaseTitleFieldKeys(current, fields)).toBe(current);
    expect(syncCaseTitleFieldKeys(current, [])).not.toHaveProperty(
      'caseTitleFieldKeys',
    );
  });
});
