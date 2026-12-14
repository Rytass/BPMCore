import {
  compileTextFieldPattern,
  FormDefinitionSchema,
  FormFieldDefinition,
  isFormDataIssue,
  isFormIdentifierKey,
  isFormMemberValue,
  isFormTableCellValue,
  isFormTableRowValue,
  isFormTableRowValues,
  isMemberFieldDefinition,
  isOrgUnitFieldDefinition,
  isFormOrgUnitValue,
  isTableColumnFieldType,
  isTableFieldDefinition,
  normalizeFormDefinitionSchema,
  readFormMemberIds,
  readMemberSelectableSourceTypes,
  retargetFormDateRules,
  readFormTableCellValue,
  hasRepeatedTextFieldPatternGroup,
  readTextFieldValueIssue,
  splitFormConditionClauses,
  syncTableDateRuleColumns,
  syncTableMasterDetailColumns,
  TableColumnDefinition,
  TableFieldDefinition,
  TABLE_COLUMN_FIELD_TYPES,
} from './form';

describe('form table contracts', () => {
  it('normalizes select and autocomplete columns inside a table', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          columns: [
            {
              fieldKey: 'kind',
              label: 'Kind',
              options: [{ label: 'A', value: 'a' }],
              required: false,
              type: 'select',
            },
            {
              fieldKey: 'vendor',
              label: 'Vendor',
              mode: 'multiple',
              options: [{ label: 'A', value: 'a' }],
              required: false,
              type: 'autocomplete',
            },
            {
              fieldKey: 'qty',
              label: 'Quantity',
              required: true,
              type: 'number',
            },
          ],
          fieldKey: 'items',
          label: 'Items',
          required: true,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };
    const normalized = normalizeFormDefinitionSchema(schema);
    const table = normalized.fields[0];

    expect(table && isTableFieldDefinition(table)).toBe(true);
    expect(table && isTableFieldDefinition(table) ? table.columns : []).toEqual(
      [
        {
          fieldKey: 'kind',
          label: 'Kind',
          mode: 'single',
          options: [{ label: 'A', value: 'a' }],
          required: false,
          type: 'select',
        },
        {
          fieldKey: 'vendor',
          label: 'Vendor',
          mode: 'multiple',
          options: [{ label: 'A', value: 'a' }],
          required: false,
          type: 'autocomplete',
        },
        {
          fieldKey: 'qty',
          label: 'Quantity',
          required: true,
          type: 'number',
        },
      ],
    );
  });

  it('leaves a table-free schema byte-identical after normalization', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          defaultValue: 'A-001',
          fieldKey: 'code',
          label: 'Code',
          required: true,
          type: 'text',
        },
        {
          fieldKey: 'kind',
          label: 'Kind',
          mode: 'single',
          options: [{ label: 'A', value: 'a' }],
          required: false,
          type: 'select',
        },
      ],
      schemaVersion: 1,
    };

    expect(normalizeFormDefinitionSchema(schema)).toEqual(schema);
  });

  it('reports which field types a column may use', (): void => {
    expect(isTableColumnFieldType('text')).toBe(true);
    expect(isTableColumnFieldType('select')).toBe(true);
    expect(isTableColumnFieldType('textarea')).toBe(false);
    expect(isTableColumnFieldType('radio')).toBe(false);
    expect(isTableColumnFieldType('checkbox')).toBe(false);
    expect(isTableColumnFieldType('file_upload')).toBe(false);
    expect(isTableColumnFieldType('table')).toBe(false);
    expect(TABLE_COLUMN_FIELD_TYPES).not.toContain('textarea');
  });

  it('separates cell values from row values', (): void => {
    expect(isFormTableCellValue('a')).toBe(true);
    expect(isFormTableCellValue(['a', 'b'])).toBe(true);
    expect(isFormTableCellValue(null)).toBe(true);
    expect(isFormTableCellValue({ qty: 1 })).toBe(false);
    expect(isFormTableRowValue({ name: 'a', qty: 1, tags: ['x'] })).toBe(true);
    expect(isFormTableRowValue({ nested: { qty: 1 } })).toBe(false);
    expect(isFormTableRowValue(['a'])).toBe(false);
    expect(isFormTableRowValues([{ qty: 1 }, { qty: 2 }])).toBe(true);
    expect(isFormTableRowValues(['a'])).toBe(false);
    expect(isFormTableRowValues('a')).toBe(false);
  });

  it('treats an empty array as the primitive it has always been', (): void => {
    // `[]` is both an empty multi-select value and an empty table; without a
    // field definition the primitive reading is the compatible one.
    expect(isFormTableRowValues([])).toBe(true);
    expect(readFormTableCellValue([])).toEqual([]);
  });

  it('narrows table row values away from primitive read paths', (): void => {
    expect(readFormTableCellValue('a')).toBe('a');
    expect(readFormTableCellValue(42)).toBe(42);
    expect(readFormTableCellValue(null)).toBeNull();
    expect(readFormTableCellValue(undefined)).toBeUndefined();
    expect(readFormTableCellValue([{ qty: 1 }])).toBeUndefined();
  });

  it('accepts only plain identifiers as table and column keys', (): void => {
    expect(isFormIdentifierKey('items')).toBe(true);
    expect(isFormIdentifierKey('_items2')).toBe(true);
    expect(isFormIdentifierKey('2items')).toBe(false);
    expect(isFormIdentifierKey('line-items')).toBe(false);
    expect(isFormIdentifierKey('items.qty')).toBe(false);
    expect(isFormIdentifierKey('')).toBe(false);
  });
});

describe('member field contracts', () => {
  it('recognises a member field and keeps it out of table columns', () => {
    expect(
      isMemberFieldDefinition({
        fieldKey: 'reviewer',
        label: 'Reviewer',
        required: false,
        type: 'member',
      }),
    ).toBe(true);
    expect(
      isMemberFieldDefinition({
        fieldKey: 'note',
        label: 'Note',
        required: false,
        type: 'text',
      }),
    ).toBe(false);
    expect(isTableColumnFieldType('member')).toBe(false);
  });

  it('normalizes a schema holding a member field without touching it', () => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'watchers',
          label: 'Watchers',
          multiple: true,
          required: false,
          type: 'member',
        },
      ],
      schemaVersion: 1,
    };

    expect(normalizeFormDefinitionSchema(schema)).toEqual(schema);
  });

  it('accepts a non-empty string for a single field and ids for a multiple one', () => {
    expect(isFormMemberValue('m1', false)).toBe(true);
    expect(isFormMemberValue(['m1', 'm2'], true)).toBe(true);
    expect(isFormMemberValue([], true)).toBe(true);
  });

  it('rejects the wrong shape for the field mode', () => {
    expect(isFormMemberValue('', false)).toBe(false);
    expect(isFormMemberValue('  ', false)).toBe(false);
    expect(isFormMemberValue(['m1'], false)).toBe(false);
    expect(isFormMemberValue('m1', true)).toBe(false);
    expect(isFormMemberValue([''], true)).toBe(false);
    expect(isFormMemberValue(['m1', 2], true)).toBe(false);
    expect(isFormMemberValue(null, false)).toBe(false);
    expect(isFormMemberValue({ id: 'm1' }, false)).toBe(false);
  });

  it('reads member ids out of either stored shape', () => {
    expect(readFormMemberIds('m1')).toEqual(['m1']);
    expect(readFormMemberIds(['m1', '', 'm2'])).toEqual(['m1', 'm2']);
    expect(readFormMemberIds('   ')).toEqual([]);
    expect(readFormMemberIds(undefined)).toEqual([]);
    expect(readFormMemberIds(null)).toEqual([]);
    expect(readFormMemberIds(true)).toEqual([]);
    expect(readFormMemberIds([{ qty: 1 }])).toEqual([]);
  });
});

describe('hasRepeatedTextFieldPatternGroup', () => {
  it('flags a group followed by a repeating quantifier', () => {
    // Repeats inside, overlapping alternatives, optional atoms: every
    // exponential shape needs a repeated group.
    [
      '(a+)*',
      '([A-Za-z0-9]+\\s?)*',
      '(\\w|\\d)+',
      '(.|\\s)*@',
      '(a|ab)*',
      '(a?a?)+',
      '(aa?)+',
      '(ab?|b)+',
      '([0-9][0-9]?)+',
      '(?:[A-Z][A-Z]?-?)+',
      '(?<n>ab?|b)+',
      '(?:ab)*',
      '(ab){2}',
      '(ab){2,}',
      '(ab){0,3}',
      '(ab)+?',
    ].forEach((pattern) => {
      expect(hasRepeatedTextFieldPatternGroup(pattern)).toBe(true);
    });
  });

  it('accepts groups that do not repeat and repeated single atoms', () => {
    [
      '[A-Z]{2}[0-9]{8}',
      '\\d{8}|[A-Z]{2}\\d{8}',
      '(foo|bar)?',
      '(ab){1}',
      '(ab){0,1}',
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}',
      '\\w*\\w*\\w*!',
    ].forEach((pattern) => {
      expect(hasRepeatedTextFieldPatternGroup(pattern)).toBe(false);
    });
  });

  it('reads an escaped or bracketed parenthesis as a literal', () => {
    expect(hasRepeatedTextFieldPatternGroup('\\(a\\)+')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('[)]+')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('[\\])]+')).toBe(false);
    // A `)+` inside a class is two literal characters.
    expect(hasRepeatedTextFieldPatternGroup('[)+]')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('[\\])+]')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('[(]a)+')).toBe(true);
  });

  it('reads braced and fixed-width escapes as one atom', () => {
    // A `)` inside an escape's braces or name is not a group end, so the
    // quantifier after it does not repeat a group.
    expect(hasRepeatedTextFieldPatternGroup('\\p{L)+}')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('\\u{4)+}')).toBe(false);
    expect(hasRepeatedTextFieldPatternGroup('(?<a>x)\\k<a)+>')).toBe(false);
    expect(
      hasRepeatedTextFieldPatternGroup('\\u{41}+\\x41+\\u0041+\\cA+'),
    ).toBe(false);
  });

  it('is conservative: it also refuses repeated groups that are safe', () => {
    expect(hasRepeatedTextFieldPatternGroup('[a-z]+(-[a-z]+)*')).toBe(true);
    expect(hasRepeatedTextFieldPatternGroup('(\\d{3},)*\\d{3}')).toBe(true);
  });
});

describe('readTextFieldValueIssue', () => {
  const invoiceNumber = {
    pattern: '[A-Z]{2}[0-9]{8}',
    patternErrorMessage: '發票號碼為 2 碼英文加 8 碼數字',
  };

  it('accepts a value that matches the whole pattern', () => {
    expect(readTextFieldValueIssue(invoiceNumber, 'AB12345678')).toBeNull();
  });

  it('rejects a value that only contains a match, with the configured message', () => {
    expect(readTextFieldValueIssue(invoiceNumber, 'xAB12345678')).toEqual({
      kind: 'pattern',
      message: '發票號碼為 2 碼英文加 8 碼數字',
    });
    expect(readTextFieldValueIssue(invoiceNumber, 'AB123456789')).toEqual({
      kind: 'pattern',
      message: '發票號碼為 2 碼英文加 8 碼數字',
    });
  });

  it('falls back to no message when none is configured', () => {
    expect(
      readTextFieldValueIssue(
        { pattern: '[0-9]+', patternErrorMessage: '  ' },
        'abc',
      ),
    ).toEqual({ kind: 'pattern', message: null });
  });

  it('counts characters, not UTF-16 units, against the length limits', () => {
    expect(readTextFieldValueIssue({ maxLength: 2 }, '台灣')).toBeNull();
    expect(readTextFieldValueIssue({ maxLength: 2 }, '😀😀')).toBeNull();
    expect(readTextFieldValueIssue({ maxLength: 2 }, '台灣好')).toEqual({
      kind: 'maxLength',
      limit: 2,
    });
    expect(readTextFieldValueIssue({ minLength: 3 }, '台灣')).toEqual({
      kind: 'minLength',
      limit: 3,
    });
  });

  it('checks length before format', () => {
    expect(
      readTextFieldValueIssue(
        { ...invoiceNumber, maxLength: 10 },
        'AB123456789',
      ),
    ).toEqual({ kind: 'maxLength', limit: 10 });
  });

  it('leaves an empty value to the required check', () => {
    expect(
      readTextFieldValueIssue({ ...invoiceNumber, minLength: 10 }, ''),
    ).toBeNull();
    expect(
      readTextFieldValueIssue({ ...invoiceNumber, minLength: 10 }, null),
    ).toBeNull();
    expect(
      readTextFieldValueIssue({ ...invoiceNumber, minLength: 10 }, undefined),
    ).toBeNull();
  });

  it('reports a value that is not text when the field has a rule to apply', () => {
    expect(readTextFieldValueIssue(invoiceNumber, 1234567890)).toEqual({
      kind: 'type',
    });
    expect(readTextFieldValueIssue({ maxLength: 3 }, ['ab'])).toEqual({
      kind: 'type',
    });
    expect(readTextFieldValueIssue({ minLength: 1 }, true)).toEqual({
      kind: 'type',
    });
    // A field without rules accepts what it accepted before.
    expect(readTextFieldValueIssue({}, 1234567890)).toBeNull();
  });

  it('runs the pattern through the given test, failing when it does not pass', () => {
    const seen: string[] = [];
    const refuse = (pattern: RegExp, text: string): boolean => {
      seen.push(`${pattern.source}:${text}`);

      return false;
    };

    expect(
      readTextFieldValueIssue(invoiceNumber, 'AB12345678', {
        testPattern: refuse,
      }),
    ).toEqual({ kind: 'pattern', message: '發票號碼為 2 碼英文加 8 碼數字' });
    expect(seen).toEqual(['^(?:[A-Z]{2}[0-9]{8})$:AB12345678']);
  });

  it('fails closed on a pattern that does not compile', () => {
    expect(compileTextFieldPattern('[')).toBeNull();
    expect(readTextFieldValueIssue({ pattern: '[' }, 'anything')).toEqual({
      kind: 'pattern',
      message: null,
    });
  });

  it('cannot be widened by an alternation in the pattern', () => {
    expect(readTextFieldValueIssue({ pattern: 'a|b' }, 'ab')).toEqual({
      kind: 'pattern',
      message: null,
    });
    expect(readTextFieldValueIssue({ pattern: 'a|b' }, 'b')).toBeNull();
  });

  // Wrapped as is, `a)|(?:b` would compile to `^(?:a)|(?:b)$` and let "ab"
  // through on the anchored `a` alone.
  it('refuses a pattern whose parentheses close the anchoring early', () => {
    expect(compileTextFieldPattern('a)|(?:b')).toBeNull();
    expect(readTextFieldValueIssue({ pattern: 'a)|(?:b' }, 'ab')).toEqual({
      kind: 'pattern',
      message: null,
    });
  });

  it('compiles a pattern once and reuses it', () => {
    const compiled = compileTextFieldPattern('[A-Z]{3}');

    expect(compiled).not.toBeNull();
    expect(compileTextFieldPattern('[A-Z]{3}')).toBe(compiled);
    expect(compileTextFieldPattern('a)|(?:b')).toBe(
      compileTextFieldPattern('a)|(?:b'),
    );
  });
});

describe('org unit field contracts', () => {
  it('recognises an org unit field and keeps it out of table columns', () => {
    expect(
      isOrgUnitFieldDefinition({
        fieldKey: 'dept',
        label: 'Dept',
        required: false,
        type: 'org_unit',
      }),
    ).toBe(true);
    expect(
      isOrgUnitFieldDefinition({
        fieldKey: 'reviewer',
        label: 'Reviewer',
        required: false,
        type: 'member',
      }),
    ).toBe(false);
    expect(isTableColumnFieldType('org_unit')).toBe(false);
  });

  it('accepts only a non-blank string as a stored org unit value', () => {
    expect(isFormOrgUnitValue('ou-1')).toBe(true);
    expect(isFormOrgUnitValue('')).toBe(false);
    expect(isFormOrgUnitValue(' ')).toBe(false);
    expect(isFormOrgUnitValue(['a'])).toBe(false);
    expect(isFormOrgUnitValue(1)).toBe(false);
    expect(isFormOrgUnitValue(null)).toBe(false);
  });
});

describe('isFormDataIssue', () => {
  it('accepts a HOST_RULE issue with a host code', (): void => {
    expect(
      isFormDataIssue({
        path: 'amount',
        reason: 'HOST_RULE',
        message: '金額超過上限',
        code: 'AMOUNT_LIMIT',
      }),
    ).toBe(true);
  });

  it('accepts an issue without a code, as every older reason is', (): void => {
    expect(
      isFormDataIssue({ path: 'note', reason: 'REQUIRED', message: '為必填' }),
    ).toBe(true);
  });

  it('rejects a code that is not a string', (): void => {
    expect(
      isFormDataIssue({
        path: 'amount',
        reason: 'HOST_RULE',
        message: '金額超過上限',
        code: 42,
      }),
    ).toBe(false);
  });

  it('rejects an unknown reason', (): void => {
    expect(
      isFormDataIssue({ path: 'amount', reason: 'HOST_UNKNOWN', message: 'x' }),
    ).toBe(false);
  });
});

describe('splitFormConditionClauses', () => {
  it('returns a single-rule expression as one clause', (): void => {
    expect(splitFormConditionClauses('form.days > 1')).toEqual([
      'form.days > 1',
    ]);
  });

  it('splits rules joined with && and trims each clause', (): void => {
    expect(
      splitFormConditionClauses('form.days > 1 &&  form.type == "annual"'),
    ).toEqual(['form.days > 1', 'form.type == "annual"']);
  });

  it('does not split on && inside a quoted literal', (): void => {
    expect(
      splitFormConditionClauses('form.note == "a && b" && form.days >= 2'),
    ).toEqual(['form.note == "a && b"', 'form.days >= 2']);
    expect(splitFormConditionClauses("form.note == 'x && y'")).toEqual([
      "form.note == 'x && y'",
    ]);
  });

  it('keeps an escaped quote inside a literal', (): void => {
    expect(
      splitFormConditionClauses('form.note == "say \\"&&\\"" && form.a == 1'),
    ).toEqual(['form.note == "say \\"&&\\""', 'form.a == 1']);
  });
});

describe('requiredErrorMessage', () => {
  it('survives schema normalization', (): void => {
    const schema = normalizeFormDefinitionSchema({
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
    });

    expect(schema.fields[0]?.requiredErrorMessage).toBe('請選擇假別');
  });
});

describe('syncTableMasterDetailColumns', () => {
  const column = (fieldKey: string): TableColumnDefinition => ({
    fieldKey,
    label: fieldKey,
    required: false,
    type: 'text',
  });
  const table = (
    columns: readonly TableColumnDefinition[],
    summaryColumnKeys?: readonly string[],
  ): TableFieldDefinition => ({
    columns,
    fieldKey: 'items',
    label: 'Items',
    required: false,
    type: 'table',
    ...(summaryColumnKeys ? { masterDetail: { summaryColumnKeys } } : {}),
  });
  const renameAt = (
    field: TableFieldDefinition,
    columnIndex: number,
    fieldKey: string,
  ): TableFieldDefinition =>
    syncTableMasterDetailColumns(
      {
        ...field,
        columns: field.columns.map((current, index) =>
          index === columnIndex ? { ...current, fieldKey } : current,
        ),
      },
      field.columns,
    );

  it('returns a table without masterDetail, or with a matching list, as given', () => {
    const plain = table([column('a'), column('b')]);
    const matching = table([column('a'), column('b')], ['b', 'a']);

    expect(syncTableMasterDetailColumns(plain)).toBe(plain);
    expect(syncTableMasterDetailColumns(matching)).toBe(matching);
  });

  it('keeps a renamed column in its place', () => {
    expect(
      renameAt(table([column('a'), column('b')], ['b', 'a']), 1, 'c')
        .masterDetail,
    ).toEqual({ summaryColumnKeys: ['c', 'a'] });
  });

  it('keeps both entries apart when a key is typed through another column', () => {
    const start = table([column('name'), column('qty')], ['name', 'qty']);
    const clashing = renameAt(start, 1, 'name');
    const passed = renameAt(clashing, 1, 'namex');
    const restored = renameAt(clashing, 1, 'qty');

    expect(clashing.masterDetail).toEqual({
      summaryColumnKeys: ['name', 'name'],
    });
    expect(passed.masterDetail).toEqual({
      summaryColumnKeys: ['name', 'namex'],
    });
    expect(restored.masterDetail).toEqual({
      summaryColumnKeys: ['name', 'qty'],
    });
  });

  it('drops the entry of a removed column', () => {
    const columns = [column('a'), column('b'), column('c')];

    expect(
      syncTableMasterDetailColumns(
        table([columns[0], columns[2]] as TableColumnDefinition[], [
          'c',
          'b',
          'a',
        ]),
        columns,
      ).masterDetail,
    ).toEqual({ summaryColumnKeys: ['c', 'a'] });
  });

  it('drops an entry naming no column and collapses repeats', () => {
    expect(
      syncTableMasterDetailColumns(
        table([column('a'), column('b')], ['a', 'gone', 'b', 'a']),
      ).masterDetail,
    ).toEqual({ summaryColumnKeys: ['a', 'b'] });
  });

  it('drops masterDetail once no summary column is left', () => {
    const synced = syncTableMasterDetailColumns(table([column('a')], ['gone']));

    expect(synced).not.toHaveProperty('masterDetail');
    expect(synced.columns.map((current) => current.fieldKey)).toEqual(['a']);
  });
});

describe('syncTableDateRuleColumns', () => {
  const dateColumn = (
    fieldKey: string,
    type: 'date' | 'datetime' = 'datetime',
    extra: Readonly<Record<string, unknown>> = {},
  ): TableColumnDefinition =>
    ({
      fieldKey,
      label: fieldKey,
      required: false,
      type,
      ...extra,
    }) as TableColumnDefinition;
  const textColumn = (fieldKey: string): TableColumnDefinition => ({
    fieldKey,
    label: fieldKey,
    required: false,
    type: 'text',
  });
  const table = (
    columns: readonly TableColumnDefinition[],
    noOverlap?: TableFieldDefinition['noOverlap'],
  ): TableFieldDefinition => ({
    columns,
    fieldKey: 'items',
    label: 'Items',
    required: false,
    type: 'table',
    ...(noOverlap ? { noOverlap } : {}),
  });
  const rule = {
    endColumnKey: 'to',
    groupColumnKeys: ['who'],
    startColumnKey: 'from',
  };
  const replaceColumn = (
    field: TableFieldDefinition,
    index: number,
    column: TableColumnDefinition,
  ): TableFieldDefinition => ({
    ...field,
    columns: field.columns.map((current, position) =>
      position === index ? column : current,
    ),
  });

  it('returns a table whose settings already match as given', () => {
    const plain = table([textColumn('who'), dateColumn('from')]);
    const matching = table(
      [textColumn('who'), dateColumn('from'), dateColumn('to')],
      rule,
    );

    expect(syncTableDateRuleColumns(plain)).toBe(plain);
    expect(syncTableDateRuleColumns(matching)).toBe(matching);
  });

  it('follows a renamed start, end and group column', () => {
    const field = table(
      [textColumn('who'), dateColumn('from'), dateColumn('to')],
      rule,
    );

    expect(
      syncTableDateRuleColumns(
        replaceColumn(field, 1, dateColumn('begin')),
        field.columns,
      ).noOverlap,
    ).toEqual({ ...rule, startColumnKey: 'begin' });
    expect(
      syncTableDateRuleColumns(
        replaceColumn(field, 0, textColumn('person')),
        field.columns,
      ).noOverlap,
    ).toEqual({ ...rule, groupColumnKeys: ['person'] });
  });

  it('drops the group column that is gone and the rule that lost an end', () => {
    const field = table(
      [textColumn('who'), dateColumn('from'), dateColumn('to')],
      rule,
    );
    const withoutWho = { ...field, columns: field.columns.slice(1) };
    const withoutTo = { ...field, columns: field.columns.slice(0, 2) };

    expect(
      syncTableDateRuleColumns(withoutWho, field.columns).noOverlap,
    ).toEqual({ ...rule, groupColumnKeys: [] });
    expect(
      syncTableDateRuleColumns(withoutTo, field.columns),
    ).not.toHaveProperty('noOverlap');
  });

  it('drops the rule once an end is retyped to another date type or to text', () => {
    const field = table(
      [textColumn('who'), dateColumn('from'), dateColumn('to')],
      rule,
    );

    expect(
      syncTableDateRuleColumns(
        replaceColumn(field, 2, dateColumn('to', 'date')),
        field.columns,
      ),
    ).not.toHaveProperty('noOverlap');
    expect(
      syncTableDateRuleColumns(
        replaceColumn(field, 2, textColumn('to')),
        field.columns,
      ),
    ).not.toHaveProperty('noOverlap');
  });

  it('moves a column after rule with its target, and drops it when the target goes or changes type', () => {
    const field = table([
      dateColumn('from'),
      dateColumn('to', 'datetime', { after: { fieldKey: 'from' } }),
    ]);
    const renamed = syncTableDateRuleColumns(
      replaceColumn(field, 0, dateColumn('begin')),
      field.columns,
    );
    const removed = syncTableDateRuleColumns(
      { ...field, columns: field.columns.slice(1) },
      field.columns,
    );
    const retyped = syncTableDateRuleColumns(
      replaceColumn(field, 0, dateColumn('from', 'date')),
      field.columns,
    );

    expect(renamed.columns[1]).toMatchObject({ after: { fieldKey: 'begin' } });
    expect(removed.columns[0]).not.toHaveProperty('after');
    expect(retyped.columns[1]).not.toHaveProperty('after');
  });

  it('drops after and earliest from a column that is no longer a date', () => {
    const field = table([
      dateColumn('from'),
      dateColumn('to', 'datetime', {
        after: { fieldKey: 'from' },
        earliest: { daysAgo: 3 },
      }),
    ]);
    const synced = syncTableDateRuleColumns(
      replaceColumn(field, 1, textColumn('to')),
      field.columns,
    );

    expect(synced.columns[1]).toEqual(textColumn('to'));
  });
});

describe('retargetFormDateRules', () => {
  const date = (
    fieldKey: string,
    extra: Readonly<Record<string, unknown>> = {},
  ): FormFieldDefinition =>
    ({
      fieldKey,
      label: fieldKey,
      required: false,
      type: 'datetime',
      ...extra,
    }) as FormFieldDefinition;

  it('follows a renamed target and drops the rule of a removed one', () => {
    const fields = [
      date('startAt'),
      date('endAt', { after: { allowEqual: true, fieldKey: 'startAt' } }),
    ];

    expect(
      retargetFormDateRules(fields, 'startAt', 'beginAt')[1],
    ).toMatchObject({
      after: { allowEqual: true, fieldKey: 'beginAt' },
    });
    expect(retargetFormDateRules(fields, 'startAt', null)[1]).toEqual(
      date('endAt'),
    );
  });

  it('returns the list as given when no rule names the field', () => {
    const fields = [
      date('startAt'),
      date('endAt', { after: { fieldKey: 'x' } }),
    ];

    expect(retargetFormDateRules(fields, 'startAt', 'beginAt')).toBe(fields);
  });
});

describe('readMemberSelectableSourceTypes', (): void => {
  it('reads no restriction when the field sets none', (): void => {
    expect(readMemberSelectableSourceTypes(undefined)).toBeNull();
    expect(readMemberSelectableSourceTypes(null)).toBeNull();
  });

  it('keeps the known types once each, in order', (): void => {
    expect(
      readMemberSelectableSourceTypes({
        sources: [
          { type: 'DIRECT_REPORTS' },
          { type: 'SELF' },
          { type: 'DIRECT_REPORTS' },
        ],
      }),
    ).toEqual(['DIRECT_REPORTS', 'SELF']);
  });

  it('only narrows on an unknown or malformed source', (): void => {
    expect(
      readMemberSelectableSourceTypes({
        sources: [
          { key: 'x', type: 'HOST_PROVIDED', version: 1 },
          'SELF',
          null,
          { type: 'constructor' },
          { type: 'OWN_ORG_UNITS' },
        ],
      }),
    ).toEqual(['OWN_ORG_UNITS']);
    expect(readMemberSelectableSourceTypes({ sources: [] })).toEqual([]);
    expect(readMemberSelectableSourceTypes({})).toEqual([]);
    expect(readMemberSelectableSourceTypes('SELF')).toEqual([]);
  });
});
