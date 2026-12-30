import {
  lintFormSchemaJson,
  parseAndValidateFormSchemas,
} from './form-schema.validator';

describe('form schema validator', () => {
  it('accepts supported fields and matching layout entries', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            defaultValue: 'A-001',
            fieldKey: 'amount',
            label: 'Amount',
            maxLength: 20,
            minLength: 1,
            placeholder: 'Enter amount',
            required: true,
            type: 'text',
            visibleWhen: "form.kind == 'general'",
          },
          {
            defaultValue: 100,
            fieldKey: 'total',
            label: 'Total',
            maximum: 1000,
            minimum: 0,
            required: false,
            type: 'money',
          },
          {
            defaultValue: true,
            fieldKey: 'enabled',
            label: 'Enabled',
            required: false,
            type: 'boolean',
          },
          {
            acceptedMimeTypes: ['application/pdf'],
            defaultValue: ['attachment-id'],
            fieldKey: 'receipt',
            label: 'Receipt',
            maxFiles: 3,
            required: false,
            type: 'file_upload',
          },
          {
            fieldKey: 'kind',
            label: 'Kind',
            options: [{ label: 'General', value: 'general' }],
            required: false,
            type: 'select',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({
        layout: [
          { fieldKey: 'amount', width: 'HALF' },
          { fieldKey: 'total', width: 'HALF' },
          { fieldKey: 'enabled', width: 'HALF' },
          { fieldKey: 'receipt', width: 'FULL' },
          { fieldKey: 'kind', width: 'HALF' },
        ],
        schemaVersion: 1,
      }),
    );

    expect(result).toEqual({ errors: [], valid: true });
  });

  it('rejects duplicated field keys and stale layout references', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            fieldKey: 'amount',
            label: 'Amount',
            required: true,
            type: 'text',
          },
          {
            fieldKey: 'amount',
            label: 'Amount 2',
            required: false,
            type: 'textarea',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({
        layout: [{ fieldKey: 'missing', width: 'FULL' }],
        schemaVersion: 1,
      }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'schema.fields fieldKey is duplicated: amount',
    );
    expect(result.errors).toContain(
      'uiSchema.layout[0].fieldKey does not match a schema field',
    );
  });

  describe('text field format', (): void => {
    function lintText(
      settings: Readonly<Record<string, unknown>>,
    ): readonly string[] {
      return lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'invoiceNo',
              label: '發票號碼',
              required: false,
              type: 'text',
              ...settings,
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'invoiceNo', width: 'HALF' }],
          schemaVersion: 1,
        }),
      ).errors;
    }

    it('accepts a pattern with its error message', (): void => {
      expect(
        lintText({
          pattern: '[A-Z]{2}[0-9]{8}',
          patternErrorMessage: '發票號碼為 2 碼英文加 8 碼數字',
        }),
      ).toEqual([]);
    });

    it('rejects a pattern that does not compile, is blank, or is too long', (): void => {
      expect(lintText({ pattern: '[A-Z' })).toContain(
        'schema.fields[0].pattern is not a valid regular expression',
      );
      // Would compile once wrapped, as `^(?:a)|(?:b)$`, and stop anchoring.
      expect(lintText({ pattern: 'a)|(?:b' })).toContain(
        'schema.fields[0].pattern is not a valid regular expression',
      );
      expect(lintText({ pattern: '  ' })).toContain(
        'schema.fields[0].pattern must be a non-empty string',
      );
      expect(lintText({ pattern: 'a'.repeat(501) })).toContain(
        'schema.fields[0].pattern must be at most 500 characters',
      );
    });

    it('rejects a pattern that repeats a group', (): void => {
      const message =
        'schema.fields[0].pattern must not repeat a group, which can stall the server';

      expect(lintText({ pattern: '([A-Za-z0-9]+\\s?)*' })).toContain(message);
      expect(lintText({ pattern: '(\\w|\\d)+' })).toContain(message);
      expect(lintText({ pattern: '(a?a?)+' })).toContain(message);
      expect(lintText({ pattern: '(ab?|b)+' })).toContain(message);
    });

    it('rejects a format on a field that is not text', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'amount',
              label: '金額',
              pattern: '[0-9]+',
              patternErrorMessage: '只能是數字',
              required: false,
              type: 'number',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'amount', width: 'HALF' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toEqual(
        expect.arrayContaining([
          'schema.fields[0].pattern 只能用在文字欄位',
          'schema.fields[0].patternErrorMessage 只能用在文字欄位',
        ]),
      );
    });

    it('rejects an error message without a pattern', (): void => {
      expect(lintText({ patternErrorMessage: '格式錯誤' })).toContain(
        'schema.fields[0].patternErrorMessage requires schema.fields[0].pattern',
      );
    });

    it('lints the pattern of a table text column too', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'invoiceNo',
                  label: '發票號碼',
                  pattern: '(',
                  required: false,
                  type: 'text',
                },
              ],
              fieldKey: 'invoices',
              label: '發票',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'invoices', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toContain(
        'schema.fields[0].columns[0].pattern is not a valid regular expression',
      );
    });

    it('rejects a format on a table column that is not text', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'qty',
                  label: '數量',
                  pattern: '[0-9]+',
                  patternErrorMessage: '只能是數字',
                  required: false,
                  type: 'number',
                },
              ],
              fieldKey: 'items',
              label: '明細',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toEqual(
        expect.arrayContaining([
          'schema.fields[0].columns[0].pattern 只能用在文字欄位',
          'schema.fields[0].columns[0].patternErrorMessage 只能用在文字欄位',
        ]),
      );
    });
  });

  it('rejects invalid type-specific field settings', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            defaultValue: 12,
            fieldKey: 'title',
            label: 'Title',
            maxLength: 1,
            minLength: 10,
            placeholder: 123,
            required: true,
            type: 'text',
          },
          {
            defaultValue: '100',
            fieldKey: 'amount',
            label: 'Amount',
            maximum: 1,
            minimum: 10,
            required: true,
            type: 'number',
          },
          {
            fieldKey: 'kind',
            label: 'Kind',
            options: [
              { label: 'General', value: 'general' },
              { label: 'General copy', value: 'general' },
            ],
            required: false,
            type: 'select',
          },
          {
            acceptedMimeTypes: [''],
            fieldKey: 'receipt',
            label: 'Receipt',
            maxFiles: 0,
            required: false,
            type: 'file_upload',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({
        layout: [
          { fieldKey: 'title', width: 'HALF' },
          { fieldKey: 'amount', width: 'HALF' },
          { fieldKey: 'kind', width: 'HALF' },
          { fieldKey: 'receipt', width: 'FULL' },
        ],
        schemaVersion: 1,
      }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'schema.fields[0].minLength must be less than or equal to schema.fields[0].maxLength',
    );
    expect(result.errors).toContain(
      'schema.fields[0].placeholder must be a string',
    );
    expect(result.errors).toContain(
      'schema.fields[0].defaultValue has invalid type for field type',
    );
    expect(result.errors).toContain(
      'schema.fields[1].minimum must be less than or equal to schema.fields[1].maximum',
    );
    expect(result.errors).toContain(
      'schema.fields[1].defaultValue has invalid type for field type',
    );
    expect(result.errors).toContain(
      'schema.fields[2].options.value is duplicated: general',
    );
    expect(result.errors).toContain(
      'schema.fields[3].maxFiles must be an integer greater than or equal to 1',
    );
    expect(result.errors).toContain(
      'schema.fields[3].acceptedMimeTypes must be an array of non-empty strings',
    );
  });

  it('normalizes legacy option fields and preserves static multiple values', (): void => {
    const parsed = parseAndValidateFormSchemas(
      JSON.stringify({
        fields: [
          {
            fieldKey: 'category',
            label: 'Category',
            options: [{ label: 'A', value: 'a' }],
            required: false,
            type: 'select',
          },
          {
            defaultValue: ['a'],
            fieldKey: 'tags',
            label: 'Tags',
            mode: 'multiple',
            options: [{ label: 'A', value: 'a' }],
            required: false,
            type: 'select',
          },
          {
            defaultValue: ['a'],
            fieldKey: 'flags',
            label: 'Flags',
            options: [{ label: 'A', value: 'a' }],
            required: false,
            type: 'checkbox',
          },
          {
            fieldKey: 'search',
            label: 'Search',
            mode: 'multiple',
            options: [{ label: 'A', value: 'a' }],
            required: false,
            type: 'autocomplete',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(parsed.schema.fields[0]).toMatchObject({ mode: 'single' });
    expect(parsed.schema.fields[1]).toMatchObject({
      defaultValue: ['a'],
      mode: 'multiple',
    });
    expect(parsed.schema.fields[2]).not.toHaveProperty('mode');
    expect(parsed.schema.fields[3]).toMatchObject({ mode: 'multiple' });
  });

  it('requires exactly one option source and rejects dynamic defaults', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            dataSource: {
              bindings: [],
              key: 'cost-centers',
              version: 1,
            },
            fieldKey: 'both',
            label: 'Both',
            options: [{ label: 'A', value: 'a' }],
            required: false,
            type: 'select',
          },
          {
            fieldKey: 'neither',
            label: 'Neither',
            required: false,
            type: 'select',
          },
          {
            dataSource: {
              bindings: [],
              key: 'vendors',
              version: 1,
            },
            defaultValue: 'vendor-1',
            fieldKey: 'dynamic',
            label: 'Dynamic',
            required: false,
            type: 'autocomplete',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'schema.fields[0] must contain exactly one of options or dataSource',
    );
    expect(result.errors).toContain(
      'schema.fields[1] must contain exactly one of options or dataSource',
    );
    expect(result.errors).not.toContain(
      'schema.fields[2].defaultValue is not allowed when the dynamic data source depends on other values (FIELD, ROW_FIELD or EXPRESSION binding)',
    );
  });

  it('allows defaults on dynamic sources without FIELD, ROW_FIELD or EXPRESSION bindings', (): void => {
    const schema = (fields: readonly unknown[]): string =>
      JSON.stringify({ fields, schemaVersion: 1 });
    const dataSource = (bindings: readonly unknown[]): unknown => ({
      bindings,
      key: 'vendors',
      version: 1,
    });

    const result = lintFormSchemaJson(
      schema([
        {
          dataSource: dataSource([]),
          defaultValue: 'vendor-1',
          fieldKey: 'no-bindings',
          label: 'No bindings',
          required: false,
          type: 'select',
        },
        {
          dataSource: dataSource([
            {
              from: { kind: 'CONSTANT', value: 'ACTIVE' },
              parameter: 'status',
            },
          ]),
          defaultValue: 'vendor-1',
          fieldKey: 'constant',
          label: 'Constant',
          required: false,
          type: 'autocomplete',
        },
        {
          dataSource: dataSource([]),
          defaultValue: ['vendor-1', 'vendor-2'],
          fieldKey: 'multi',
          label: 'Multi',
          mode: 'multiple',
          required: false,
          type: 'select',
        },
        {
          dataSource: dataSource([]),
          defaultValue: 42,
          fieldKey: 'wrong-type',
          label: 'Wrong type',
          required: false,
          type: 'select',
        },
      ]),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(result.errors).not.toContain(
      'schema.fields[0].defaultValue is not allowed when the dynamic data source depends on other values (FIELD, ROW_FIELD or EXPRESSION binding)',
    );
    expect(result.errors).not.toContain(
      'schema.fields[1].defaultValue is not allowed when the dynamic data source depends on other values (FIELD, ROW_FIELD or EXPRESSION binding)',
    );
    expect(result.errors).toContain(
      'schema.fields[3].defaultValue must be a string or null',
    );
  });

  it('rejects defaults on dynamic sources that depend on other values', (): void => {
    const reason =
      'depends on other values (FIELD, ROW_FIELD or EXPRESSION binding)';
    const field = (from: unknown, fieldKey: string): unknown => ({
      dataSource: {
        bindings: [{ from, parameter: 'p' }],
        key: 'vendors',
        version: 1,
      },
      defaultValue: 'vendor-1',
      fieldKey,
      label: fieldKey,
      required: false,
      type: 'select',
    });

    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          field({ fieldKey: 'company', kind: 'FIELD' }, 'by-field'),
          field({ columnKey: 'vendor', kind: 'ROW_FIELD' }, 'by-row'),
          field({ expression: 'true', kind: 'EXPRESSION' }, 'by-expression'),
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      `schema.fields[0].defaultValue is not allowed when the dynamic data source ${reason}`,
    );
    expect(result.errors).toContain(
      `schema.fields[1].defaultValue is not allowed when the dynamic data source ${reason}`,
    );
    expect(result.errors).toContain(
      `schema.fields[2].defaultValue is not allowed when the dynamic data source ${reason}`,
    );
  });

  it('validates direct bindings, duplicate parameters, and dependency cycles', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            dataSource: {
              bindings: [
                {
                  from: { fieldKey: 'missing', kind: 'FIELD' },
                  parameter: 'companyId',
                },
                {
                  from: { kind: 'CONSTANT', value: 'active' },
                  parameter: 'companyId',
                },
              ],
              key: 'vendors',
              version: 1,
            },
            fieldKey: 'vendor',
            label: 'Vendor',
            required: false,
            type: 'select',
          },
          {
            dataSource: {
              bindings: [
                {
                  from: { fieldKey: 'cycle-b', kind: 'FIELD' },
                  parameter: 'dependency',
                },
              ],
              key: 'cycle-a-source',
              version: 1,
            },
            fieldKey: 'cycle-a',
            label: 'Cycle A',
            required: false,
            type: 'select',
          },
          {
            dataSource: {
              bindings: [
                {
                  from: { fieldKey: 'cycle-a', kind: 'FIELD' },
                  parameter: 'dependency',
                },
              ],
              key: 'cycle-b-source',
              version: 1,
            },
            fieldKey: 'cycle-b',
            label: 'Cycle B',
            required: false,
            type: 'select',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'schema.fields[0].dataSource.bindings[0].from.fieldKey does not match a schema field',
    );
    expect(result.errors).toContain(
      'schema.fields[0].dataSource.bindings.parameter is duplicated: companyId',
    );
    expect(result.errors).toContain(
      'schema.fields dependency cycle: cycle-a -> cycle-b -> cycle-a',
    );
  });

  it('rejects malformed source versions and fixed-mode overrides', (): void => {
    const result = lintFormSchemaJson(
      JSON.stringify({
        fields: [
          {
            dataSource: { bindings: [], key: 'radio-source', version: 0 },
            fieldKey: 'radio',
            label: 'Radio',
            mode: 'multiple',
            required: false,
            type: 'radio',
          },
        ],
        schemaVersion: 1,
      }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      'schema.fields[0].dataSource.version must be an integer greater than or equal to 1',
    );
    expect(result.errors).toContain(
      'schema.fields[0].mode is not supported for radio; mode is fixed',
    );
  });

  it('keeps a table-free schema linting exactly as before', (): void => {
    const legacySchemaJson = JSON.stringify({
      fields: [
        {
          defaultValue: 'A-001',
          fieldKey: 'code',
          label: 'Code',
          maxLength: 20,
          required: true,
          type: 'text',
          visibleWhen: "form.kind == 'general'",
        },
        {
          dataSource: {
            bindings: [
              { from: { fieldKey: 'code', kind: 'FIELD' }, parameter: 'code' },
              {
                from: { kind: 'CONSTANT', value: 'active' },
                parameter: 'state',
              },
            ],
            key: 'vendors',
            version: 1,
          },
          fieldKey: 'vendor',
          label: 'Vendor',
          required: false,
          type: 'select',
        },
      ],
      schemaVersion: 1,
    });
    const uiSchemaJson = JSON.stringify({
      layout: [
        { fieldKey: 'code', width: 'HALF' },
        { fieldKey: 'vendor', width: 'THIRD' },
      ],
      schemaVersion: 1,
    });

    expect(lintFormSchemaJson(legacySchemaJson, uiSchemaJson)).toEqual({
      errors: [],
      valid: true,
    });
    expect(
      parseAndValidateFormSchemas(legacySchemaJson, uiSchemaJson).schema,
    ).toEqual({
      fields: [
        {
          defaultValue: 'A-001',
          fieldKey: 'code',
          label: 'Code',
          maxLength: 20,
          required: true,
          type: 'text',
          visibleWhen: "form.kind == 'general'",
        },
        {
          dataSource: {
            bindings: [
              { from: { fieldKey: 'code', kind: 'FIELD' }, parameter: 'code' },
              {
                from: { kind: 'CONSTANT', value: 'active' },
                parameter: 'state',
              },
            ],
            key: 'vendors',
            version: 1,
          },
          fieldKey: 'vendor',
          label: 'Vendor',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ],
      schemaVersion: 1,
    });
  });

  describe('table fields', () => {
    it('accepts a table with supported columns, row bounds, and row-scoped bindings', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'plant',
              label: 'Plant',
              options: [{ label: 'Plant A', value: 'a' }],
              required: true,
              type: 'select',
            },
            {
              addRowLabel: '新增明細',
              columns: [
                {
                  fieldKey: 'name',
                  label: 'Name',
                  maxLength: 40,
                  required: true,
                  type: 'text',
                },
                {
                  fieldKey: 'qty',
                  label: 'Quantity',
                  minimum: 1,
                  required: true,
                  type: 'number',
                },
                {
                  fieldKey: 'note',
                  label: 'Note',
                  maxLength: 500,
                  required: false,
                  type: 'textarea',
                },
                {
                  dataSource: {
                    bindings: [
                      {
                        from: { columnKey: 'name', kind: 'ROW_FIELD' },
                        parameter: 'name',
                      },
                      {
                        from: { fieldKey: 'plant', kind: 'FIELD' },
                        parameter: 'plant',
                      },
                    ],
                    key: 'cost-centers',
                    version: 1,
                  },
                  fieldKey: 'costCenter',
                  label: 'Cost Center',
                  required: false,
                  type: 'select',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              maxRows: 100,
              minRows: 1,
              required: true,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [
            { fieldKey: 'plant', width: 'HALF' },
            { fieldKey: 'items', width: 'FULL' },
          ],
          schemaVersion: 1,
        }),
      );

      expect(result).toEqual({ errors: [], valid: true });
    });

    it('normalizes select and autocomplete columns to a default mode', (): void => {
      const parsed = parseAndValidateFormSchemas(
        JSON.stringify({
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
                  fieldKey: 'note',
                  label: 'Note',
                  required: false,
                  type: 'text',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );
      const table = parsed.schema.fields[0];

      expect(table.type).toBe('table');
      expect(table.type === 'table' ? table.columns : []).toEqual([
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
          fieldKey: 'note',
          label: 'Note',
          required: false,
          type: 'text',
        },
      ]);
    });

    it('accepts case title fields that read as text, and names the ones that do not', (): void => {
      const lint = (
        caseTitleFieldKeys: unknown,
      ): ReturnType<typeof lintFormSchemaJson> =>
        lintFormSchemaJson(
          JSON.stringify({
            fields: [
              {
                fieldKey: 'subject',
                label: 'Subject',
                required: true,
                type: 'text',
              },
              { fieldKey: 'day', label: 'Day', required: true, type: 'date' },
              {
                fieldKey: 'owner',
                label: 'Owner',
                required: false,
                type: 'member',
              },
            ],
            schemaVersion: 1,
          }),
          JSON.stringify({
            caseTitleFieldKeys,
            layout: [
              { fieldKey: 'subject', width: 'FULL' },
              { fieldKey: 'day', width: 'FULL' },
              { fieldKey: 'owner', width: 'FULL' },
            ],
            schemaVersion: 1,
          }),
        );

      expect(lint(['day', 'subject'])).toEqual({ errors: [], valid: true });
      expect(lint([]).valid).toBe(true);
      expect(lint('subject').errors).toEqual([
        'uiSchema.caseTitleFieldKeys must be an array of field keys',
      ]);
      expect(lint(['subject', 'subject', 'gone', 'owner']).errors).toEqual([
        'uiSchema.caseTitleFieldKeys[1] is duplicated: subject',
        'uiSchema.caseTitleFieldKeys[2] does not match a schema field',
        'uiSchema.caseTitleFieldKeys[3] names a field that cannot be part of a case title (hidden, table, member, org unit, attachment, date-time or boolean): owner',
      ]);
    });

    it('rejects empty, unsupported, nested, and duplicated columns', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [],
              fieldKey: 'empty',
              label: 'Empty',
              required: false,
              type: 'table',
            },
            {
              columns: [
                {
                  fieldKey: 'memo',
                  label: 'Memo',
                  required: false,
                  type: 'radio',
                },
                {
                  fieldKey: 'receipt',
                  label: 'Receipt',
                  required: false,
                  type: 'file_upload',
                },
                {
                  columns: [],
                  fieldKey: 'nested',
                  label: 'Nested',
                  required: false,
                  type: 'table',
                },
                {
                  fieldKey: 'memo',
                  label: 'Memo again',
                  required: false,
                  type: 'text',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [
            { fieldKey: 'empty', width: 'FULL' },
            { fieldKey: 'items', width: 'FULL' },
          ],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields[0].columns must contain at least one column',
      );
      expect(result.errors).toContain(
        'schema.fields[1].columns[0].type is not supported for a table column',
      );
      expect(result.errors).toContain(
        'schema.fields[1].columns[1].type is not supported for a table column',
      );
      expect(result.errors).toContain(
        'schema.fields[1].columns[2].type must not be a nested table',
      );
      expect(result.errors).toContain(
        'schema.fields[1].columns fieldKey is duplicated: memo',
      );
    });

    it('rejects keys that are not plain identifiers', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'unit price',
                  label: 'Unit Price',
                  required: false,
                  type: 'number',
                },
              ],
              fieldKey: 'line-items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'line-items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields[0].fieldKey must match /^[A-Za-z_][A-Za-z0-9_]*$/',
      );
      expect(result.errors).toContain(
        'schema.fields[0].columns[0].fieldKey must match /^[A-Za-z_][A-Za-z0-9_]*$/',
      );
    });

    it('rejects row bounds outside the supported range', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                { fieldKey: 'a', label: 'A', required: false, type: 'text' },
              ],
              fieldKey: 'wide',
              label: 'Wide',
              maxRows: 101,
              minRows: -1,
              required: false,
              type: 'table',
            },
            {
              columns: [
                { fieldKey: 'a', label: 'A', required: false, type: 'text' },
              ],
              fieldKey: 'inverted',
              label: 'Inverted',
              maxRows: 2,
              minRows: 5,
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [
            { fieldKey: 'wide', width: 'FULL' },
            { fieldKey: 'inverted', width: 'FULL' },
          ],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields[0].minRows must be an integer greater than or equal to 0',
      );
      expect(result.errors).toContain(
        'schema.fields[0].maxRows must be less than or equal to 100',
      );
      expect(result.errors).toContain(
        'schema.fields[1].minRows must be less than or equal to schema.fields[1].maxRows',
      );
    });

    it('rejects table defaults and row-scoped conditions', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'qty',
                  label: 'Quantity',
                  readonlyWhen: 'form.qty > 1',
                  required: false,
                  requiredWhen: 'form.qty > 1',
                  type: 'number',
                  visibleWhen: 'form.qty > 1',
                },
              ],
              defaultValue: null,
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields[0].defaultValue is not supported for table fields',
      );
      expect(result.errors).toContain(
        'schema.fields[0].columns[0].visibleWhen is not supported for table columns',
      );
      expect(result.errors).toContain(
        'schema.fields[0].columns[0].requiredWhen is not supported for table columns',
      );
      expect(result.errors).toContain(
        'schema.fields[0].columns[0].readonlyWhen is not supported for table columns',
      );
    });

    it('rejects misplaced and unresolvable binding sources', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              dataSource: {
                bindings: [
                  {
                    from: { columnKey: 'qty', kind: 'ROW_FIELD' },
                    parameter: 'qty',
                  },
                ],
                key: 'vendors',
                version: 1,
              },
              fieldKey: 'vendor',
              label: 'Vendor',
              required: false,
              type: 'select',
            },
            {
              dataSource: {
                bindings: [
                  {
                    from: { fieldKey: 'items', kind: 'FIELD' },
                    parameter: 'items',
                  },
                ],
                key: 'plants',
                version: 1,
              },
              fieldKey: 'plant',
              label: 'Plant',
              required: false,
              type: 'select',
            },
            {
              columns: [
                {
                  dataSource: {
                    bindings: [
                      {
                        from: { columnKey: 'missing', kind: 'ROW_FIELD' },
                        parameter: 'missing',
                      },
                    ],
                    key: 'cost-centers',
                    version: 1,
                  },
                  fieldKey: 'costCenter',
                  label: 'Cost Center',
                  required: false,
                  type: 'select',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [
            { fieldKey: 'vendor', width: 'HALF' },
            { fieldKey: 'plant', width: 'HALF' },
            { fieldKey: 'items', width: 'FULL' },
          ],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields[0].dataSource.bindings[0].from.kind ROW_FIELD is only supported inside a table column',
      );
      expect(result.errors).toContain(
        'schema.fields[1].dataSource.bindings[0].from.fieldKey must not reference a table field',
      );
      expect(result.errors).toContain(
        'schema.fields[2].columns[0].dataSource.bindings[0].from.columnKey does not match a table column',
      );
    });

    it('rejects row-scoped dependency cycles', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  dataSource: {
                    bindings: [
                      {
                        from: { columnKey: 'b', kind: 'ROW_FIELD' },
                        parameter: 'dependency',
                      },
                    ],
                    key: 'a-source',
                    version: 1,
                  },
                  fieldKey: 'a',
                  label: 'A',
                  required: false,
                  type: 'select',
                },
                {
                  dataSource: {
                    bindings: [
                      {
                        from: { columnKey: 'a', kind: 'ROW_FIELD' },
                        parameter: 'dependency',
                      },
                    ],
                    key: 'b-source',
                    version: 1,
                  },
                  fieldKey: 'b',
                  label: 'B',
                  required: false,
                  type: 'select',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toContain(
        'schema.fields dependency cycle: items.a -> items.b -> items.a',
      );
    });

    it('rejects conditions that reach into table internals', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'qty',
                  label: 'Qty',
                  required: false,
                  type: 'number',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
            {
              fieldKey: 'note',
              label: 'Note',
              required: false,
              type: 'text',
              visibleWhen: 'form.items[0].qty > 1',
            },
            {
              fieldKey: 'summary',
              label: 'Summary',
              required: false,
              type: 'text',
              visibleWhen: 'size(form.items) > 0',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [
            { fieldKey: 'items', width: 'FULL' },
            { fieldKey: 'note', width: 'HALF' },
            { fieldKey: 'summary', width: 'HALF' },
          ],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([
        'schema.fields[1].visibleWhen must not reference table field internals: items',
      ]);
    });

    it('rejects a table laid out at less than full width', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'qty',
                  label: 'Qty',
                  required: false,
                  type: 'number',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'HALF' }],
          schemaVersion: 1,
        }),
      );

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([
        'uiSchema.layout[0].width must be FULL for table fields',
      ]);
    });
  });

  describe('table masterDetail', () => {
    function lintTableWithMasterDetail(masterDetail: unknown): {
      readonly errors: readonly string[];
      readonly valid: boolean;
    } {
      return lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'name',
                  label: 'Name',
                  required: true,
                  type: 'text',
                },
                {
                  fieldKey: 'qty',
                  label: 'Qty',
                  required: false,
                  type: 'number',
                },
                {
                  fieldKey: 'memo',
                  label: 'Memo',
                  required: false,
                  type: 'text',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              masterDetail,
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );
    }

    it('accepts summary columns that name the table columns', (): void => {
      const result = lintTableWithMasterDetail({
        summaryColumnKeys: ['qty', 'name'],
      });

      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('names the summary column that is not a column of the table', (): void => {
      const result = lintTableWithMasterDetail({
        summaryColumnKeys: ['name', 'amount'],
      });

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys refers to a column that does not exist: amount',
      ]);
    });

    it('rejects an empty, repeated or malformed summary list', (): void => {
      expect(
        lintTableWithMasterDetail({ summaryColumnKeys: [] }).errors,
      ).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys must contain at least one column key',
      ]);
      expect(lintTableWithMasterDetail({}).errors).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys must be an array of column keys',
      ]);
      expect(
        lintTableWithMasterDetail({ summaryColumnKeys: 'name' }).errors,
      ).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys must be an array of column keys',
      ]);
      expect(
        lintTableWithMasterDetail({ summaryColumnKeys: ['name', 'name'] })
          .errors,
      ).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys is duplicated: name',
      ]);
      expect(
        lintTableWithMasterDetail({ summaryColumnKeys: ['name', 3] }).errors,
      ).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys[1] must be a string',
      ]);
      expect(lintTableWithMasterDetail('name').errors).toEqual([
        'schema.fields[0].masterDetail must be an object',
      ]);
    });

    it('names a missing key once, even when it repeats', (): void => {
      expect(
        lintTableWithMasterDetail({ summaryColumnKeys: ['amount', 'amount'] })
          .errors,
      ).toEqual([
        'schema.fields[0].masterDetail.summaryColumnKeys refers to a column that does not exist: amount',
        'schema.fields[0].masterDetail.summaryColumnKeys is duplicated: amount',
      ]);
    });

    it('reports a malformed masterDetail beside a table without columns', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [],
              fieldKey: 'items',
              label: 'Items',
              masterDetail: { summaryColumnKeys: [] },
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toEqual(
        expect.arrayContaining([
          'schema.fields[0].columns must contain at least one column',
          'schema.fields[0].masterDetail.summaryColumnKeys must contain at least one column key',
        ]),
      );
    });
  });

  describe('display options (hidden, displayAs)', () => {
    const lintFields = (
      fields: readonly Record<string, unknown>[],
    ): ReturnType<typeof lintFormSchemaJson> =>
      lintFormSchemaJson(
        JSON.stringify({ fields, schemaVersion: 1 }),
        JSON.stringify({
          layout: fields.map((field) => ({
            fieldKey: field.fieldKey,
            width: 'FULL',
          })),
          schemaVersion: 1,
        }),
      );

    it('accepts hidden optional fields, hidden with visibleWhen, and link text', (): void => {
      const result = lintFields([
        {
          fieldKey: 'docId',
          hidden: true,
          label: 'Document id',
          required: false,
          type: 'text',
        },
        {
          fieldKey: 'kind',
          hidden: true,
          label: 'Kind',
          required: false,
          type: 'text',
          visibleWhen: "form.docId == 'x'",
        },
        {
          displayAs: 'link',
          fieldKey: 'source',
          hidden: false,
          label: 'Source',
          required: false,
          type: 'textarea',
        },
      ]);

      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('rejects hidden together with required', (): void => {
      const result = lintFields([
        {
          fieldKey: 'docId',
          hidden: true,
          label: 'Document id',
          required: true,
          type: 'text',
        },
      ]);

      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([
        'schema.fields[0].hidden 為 true 時不可同時設為必填（required）',
      ]);
    });

    it('rejects a non-boolean hidden', (): void => {
      const result = lintFields([
        {
          fieldKey: 'docId',
          hidden: 'yes',
          label: 'Document id',
          required: false,
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual(['schema.fields[0].hidden 必須是布林值']);
    });

    it('accepts readonly, and readonly: false, on optional fields and on a required one with a default', (): void => {
      const result = lintFields([
        {
          fieldKey: 'applicant',
          label: 'Applicant',
          readonly: true,
          required: false,
          type: 'text',
        },
        {
          defaultValue: 'HQ',
          fieldKey: 'site',
          label: 'Site',
          readonly: true,
          required: true,
          type: 'text',
        },
        {
          fieldKey: 'note',
          label: 'Note',
          readonly: false,
          required: true,
          type: 'text',
        },
        {
          fieldKey: 'reason',
          label: 'Reason',
          readonly: true,
          required: false,
          requiredWhen: "form.note == 'x'",
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('keeps readonly through parseAndValidateFormSchemas, the path a template save takes', (): void => {
      const parsed = parseAndValidateFormSchemas(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'applicant',
              label: 'Applicant',
              readonly: true,
              required: false,
              type: 'text',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'applicant', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(parsed.schema.fields[0]).toMatchObject({ readonly: true });
    });

    it('rejects a non-boolean readonly', (): void => {
      const result = lintFields([
        {
          fieldKey: 'applicant',
          label: 'Applicant',
          readonly: 'yes',
          required: false,
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual(['schema.fields[0].readonly 必須是布林值']);
    });

    it('rejects readonly together with readonlyWhen', (): void => {
      const result = lintFields([
        {
          fieldKey: 'flag',
          label: 'Flag',
          required: false,
          type: 'boolean',
        },
        {
          fieldKey: 'applicant',
          label: 'Applicant',
          readonly: true,
          readonlyWhen: 'form.flag == true',
          required: false,
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual([
        'schema.fields[1].readonly 為 true 時不可同時設定條件唯讀（readonlyWhen）',
      ]);
    });

    it('rejects readonly together with required unless the field has a default', (): void => {
      const result = lintFields([
        {
          fieldKey: 'applicant',
          label: 'Applicant',
          readonly: true,
          required: true,
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual([
        'schema.fields[0].readonly 為 true 時不可同時設為必填（required），除非有預設值',
      ]);
    });

    it.each([
      ['an empty string', ''],
      ['blank text', '   '],
      ['null', null],
      ['an empty list', []],
    ])(
      'counts %s as no default for a required readonly field',
      (_name, defaultValue): void => {
        const result = lintFields([
          {
            defaultValue,
            fieldKey: 'applicant',
            label: 'Applicant',
            readonly: true,
            required: true,
            type: 'text',
          },
        ]);

        expect(result.errors).toContainEqual(
          'schema.fields[0].readonly 為 true 時不可同時設為必填（required），除非有預設值',
        );
      },
    );

    it('takes a real default, even a falsy one, for a required readonly field', (): void => {
      expect(
        lintFields([
          {
            defaultValue: 'Alice',
            fieldKey: 'applicant',
            label: 'Applicant',
            readonly: true,
            required: true,
            type: 'text',
          },
        ]).errors,
      ).toEqual([]);
      expect(
        lintFields([
          {
            defaultValue: false,
            fieldKey: 'agreed',
            label: 'Agreed',
            readonly: true,
            required: true,
            type: 'boolean',
          },
        ]).errors,
      ).toEqual([]);
    });

    it('rejects readonly inside table columns', (): void => {
      const result = lintFields([
        {
          columns: [
            {
              fieldKey: 'ref',
              label: 'Ref',
              readonly: true,
              required: false,
              type: 'text',
            },
          ],
          fieldKey: 'items',
          label: 'Items',
          required: false,
          type: 'table',
        },
      ]);

      expect(result.errors).toEqual([
        'schema.fields[0].columns[0].readonly 不支援表格欄位',
      ]);
    });

    it('rejects displayAs on non-text fields and unknown displayAs values', (): void => {
      const result = lintFields([
        {
          displayAs: 'link',
          fieldKey: 'amount',
          label: 'Amount',
          required: false,
          type: 'number',
        },
        {
          displayAs: 'button',
          fieldKey: 'source',
          label: 'Source',
          required: false,
          type: 'text',
        },
      ]);

      expect(result.errors).toEqual([
        'schema.fields[0].displayAs 只能用在文字欄位',
        'schema.fields[1].displayAs 只支援 "link"',
      ]);
    });

    it('rejects a hidden DataSource field bound to a displayed field', (): void => {
      const source = (fieldKey: string): Record<string, unknown> => ({
        bindings: [
          { from: { fieldKey, kind: 'FIELD' }, parameter: 'companyId' },
        ],
        key: 'vendors',
        version: 1,
      });
      const result = lintFields([
        {
          fieldKey: 'company',
          label: 'Company',
          required: false,
          type: 'text',
        },
        {
          fieldKey: 'secret',
          hidden: true,
          label: 'Secret',
          required: false,
          type: 'text',
        },
        {
          dataSource: source('company'),
          fieldKey: 'vendorA',
          hidden: true,
          label: 'Vendor A',
          required: false,
          type: 'select',
        },
        {
          dataSource: source('secret'),
          fieldKey: 'vendorB',
          hidden: true,
          label: 'Vendor B',
          required: false,
          type: 'select',
        },
        {
          dataSource: {
            bindings: [
              { from: { kind: 'CONSTANT', value: 'x' }, parameter: 'p' },
            ],
            key: 'vendors',
            version: 1,
          },
          fieldKey: 'vendorC',
          hidden: true,
          label: 'Vendor C',
          required: false,
          type: 'select',
        },
        {
          dataSource: source('company'),
          fieldKey: 'vendorD',
          label: 'Vendor D',
          required: false,
          type: 'select',
        },
      ]);

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain('schema.fields[2].dataSource');
      expect(result.errors[0]).toContain('company');
    });

    it('rejects a hidden table whose column DataSource reads a displayed field', (): void => {
      const result = lintFields([
        {
          fieldKey: 'company',
          label: 'Company',
          required: false,
          type: 'text',
        },
        {
          columns: [
            {
              dataSource: {
                bindings: [
                  {
                    from: { fieldKey: 'company', kind: 'FIELD' },
                    parameter: 'companyId',
                  },
                ],
                key: 'vendors',
                version: 1,
              },
              fieldKey: 'vendor',
              label: 'Vendor',
              required: false,
              type: 'select',
            },
          ],
          fieldKey: 'items',
          hidden: true,
          label: 'Items',
          required: false,
          type: 'table',
        },
      ]);

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain(
        'schema.fields[1].columns[0].dataSource',
      );
    });

    it('rejects hidden and displayAs inside table columns', (): void => {
      const result = lintFields([
        {
          columns: [
            {
              displayAs: 'link',
              fieldKey: 'ref',
              hidden: true,
              label: 'Ref',
              required: false,
              type: 'text',
            },
          ],
          fieldKey: 'items',
          label: 'Items',
          required: false,
          type: 'table',
        },
      ]);

      expect(result.errors).toContain(
        'schema.fields[0].columns[0].hidden 不支援表格欄位',
      );
      expect(result.errors).toContain(
        'schema.fields[0].columns[0].displayAs 不支援表格欄位',
      );
    });
  });

  describe('member fields', () => {
    const layoutFor = (...fieldKeys: readonly string[]): string =>
      JSON.stringify({
        layout: fieldKeys.map((fieldKey) => ({ fieldKey, width: 'HALF' })),
        schemaVersion: 1,
      });

    it('accepts single and multiple member fields with matching defaults', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'reviewer',
              label: '審核人',
              required: true,
              type: 'member',
            },
            {
              defaultValue: 'member-1',
              fieldKey: 'owner',
              label: '負責人',
              multiple: false,
              required: false,
              type: 'member',
            },
            {
              defaultValue: ['member-1', 'member-2'],
              fieldKey: 'watchers',
              label: '關注者',
              multiple: true,
              required: false,
              type: 'member',
            },
            {
              defaultValue: null,
              fieldKey: 'backup',
              label: '備援',
              required: false,
              type: 'member',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('reviewer', 'owner', 'watchers', 'backup'),
      );

      expect(result).toEqual({ errors: [], valid: true });
    });

    it('rejects a non-boolean multiple flag', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'reviewer',
              label: '審核人',
              multiple: 'yes',
              required: false,
              type: 'member',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('reviewer'),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].multiple must be a boolean',
      ]);
    });

    it('rejects a default value whose shape does not match multiple', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              defaultValue: ['member-1'],
              fieldKey: 'owner',
              label: '負責人',
              required: false,
              type: 'member',
            },
            {
              defaultValue: 'member-1',
              fieldKey: 'watchers',
              label: '關注者',
              multiple: true,
              required: false,
              type: 'member',
            },
            {
              defaultValue: 42,
              fieldKey: 'backup',
              label: '備援',
              required: false,
              type: 'member',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('owner', 'watchers', 'backup'),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].defaultValue has invalid type for field type',
        'schema.fields[1].defaultValue has invalid type for field type',
        'schema.fields[2].defaultValue has invalid type for field type',
      ]);
    });

    it('rejects a blank member id in a default value', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              defaultValue: '',
              fieldKey: 'owner',
              label: '負責人',
              required: false,
              type: 'member',
            },
            {
              defaultValue: ['member-1', ' '],
              fieldKey: 'watchers',
              label: '關注者',
              multiple: true,
              required: false,
              type: 'member',
            },
            {
              defaultValue: [''],
              fieldKey: 'backup',
              label: '備援',
              multiple: true,
              required: false,
              type: 'member',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('owner', 'watchers', 'backup'),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].defaultValue has invalid type for field type',
        'schema.fields[1].defaultValue has invalid type for field type',
        'schema.fields[2].defaultValue has invalid type for field type',
      ]);
    });

    it('does not allow a member column inside a table in V1', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'who',
                  label: 'Who',
                  required: false,
                  type: 'member',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].columns[0].type is not supported for a table column',
      ]);
    });
  });
  describe('org_unit fields', () => {
    const layoutFor = (...fieldKeys: readonly string[]): string =>
      JSON.stringify({
        layout: fieldKeys.map((fieldKey) => ({ fieldKey, width: 'HALF' })),
        schemaVersion: 1,
      });

    it('accepts an org_unit field, required or not', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'unit',
              label: '申請部門',
              required: true,
              type: 'org_unit',
            },
            {
              fieldKey: 'backupUnit',
              label: '備援部門',
              required: false,
              type: 'org_unit',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('unit', 'backupUnit'),
      );

      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('accepts a null or uuid default and rejects anything else', (): void => {
      const field = (defaultValue: unknown, fieldKey: string): unknown => ({
        defaultValue,
        fieldKey,
        label: fieldKey,
        required: false,
        type: 'org_unit',
      });
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            field(null, 'a'),
            field('3f2b8c1e-5d4a-4b7e-9c0a-1d2e3f4a5b6c', 'b'),
            field('unit-1', 'c'),
            field('', 'd'),
            field(['3f2b8c1e-5d4a-4b7e-9c0a-1d2e3f4a5b6c'], 'e'),
            field(3, 'f'),
          ],
          schemaVersion: 1,
        }),
        layoutFor('a', 'b', 'c', 'd', 'e', 'f'),
      );

      expect(result.errors).toEqual([
        'schema.fields[2].defaultValue has invalid type for field type',
        'schema.fields[3].defaultValue has invalid type for field type',
        'schema.fields[4].defaultValue has invalid type for field type',
        'schema.fields[5].defaultValue has invalid type for field type',
      ]);
    });

    it('accepts multiple: false on an org_unit field (what an editor writes for off)', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'unit',
              label: '部門',
              multiple: false,
              required: false,
              type: 'org_unit',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('unit'),
      );

      expect(result.errors).toEqual([]);
    });

    it('rejects multiple: true on an org_unit field', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'unit',
              label: '部門',
              multiple: true,
              required: false,
              type: 'org_unit',
            },
          ],
          schemaVersion: 1,
        }),
        layoutFor('unit'),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].multiple is not supported for org_unit fields',
      ]);
    });

    it('does not allow an org_unit column inside a table', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'unit',
                  label: '部門',
                  required: false,
                  type: 'org_unit',
                },
              ],
              fieldKey: 'items',
              label: 'Items',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        }),
      );

      expect(result.errors).toEqual([
        'schema.fields[0].columns[0].type is not supported for a table column',
      ]);
    });

    it('still rejects a type that is not supported at all (反向控制)', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            { fieldKey: 'x', label: 'X', required: false, type: 'org_unitt' },
          ],
          schemaVersion: 1,
        }),
        layoutFor('x'),
      );

      expect(result.errors).toContain('schema.fields[0].type is not supported');
    });
  });
  describe('filterable fields (ADR 25 §5)', () => {
    const layoutFor = (...fieldKeys: readonly string[]): string =>
      JSON.stringify({
        layout: fieldKeys.map((fieldKey) => ({ fieldKey, width: 'HALF' })),
        schemaVersion: 1,
      });

    const tableLayout = JSON.stringify({
      layout: [{ fieldKey: 'items', width: 'FULL' }],
      schemaVersion: 1,
    });

    const lintOne = (field: Record<string, unknown>): readonly string[] =>
      lintFormSchemaJson(
        JSON.stringify({ fields: [field], schemaVersion: 1 }),
        layoutFor(String(field['fieldKey'])),
      ).errors;

    it('accepts a filterable top-level field of each allowed type', (): void => {
      const fields = [
        { fieldKey: 'a', label: 'A', required: false, type: 'text' },
        { fieldKey: 'b', label: 'B', required: false, type: 'textarea' },
        { fieldKey: 'c', label: 'C', required: false, type: 'number' },
        { fieldKey: 'd', label: 'D', required: false, type: 'money' },
        { fieldKey: 'e', label: 'E', required: false, type: 'date' },
        { fieldKey: 'f', label: 'F', required: false, type: 'datetime' },
        { fieldKey: 'g', label: 'G', required: false, type: 'boolean' },
        { fieldKey: 'h', label: 'H', required: false, type: 'org_unit' },
        {
          fieldKey: 'i',
          label: 'I',
          options: [{ label: 'X', value: 'x' }],
          required: false,
          type: 'select',
        },
      ].map((field) => ({ ...field, filterable: true }));

      for (const field of fields) {
        expect({ key: field.fieldKey, errors: lintOne(field) }).toEqual({
          errors: [],
          key: field.fieldKey,
        });
      }
    });

    it('rejects filterable on a top-level file_upload field (反向控制)', (): void => {
      expect(
        lintOne({
          acceptedMimeTypes: ['application/pdf'],
          fieldKey: 'receipt',
          filterable: true,
          label: 'Receipt',
          required: false,
          type: 'file_upload',
        }),
      ).toEqual(['schema.fields[0].filterable 不支援 file_upload 型別的欄位']);
    });

    it('rejects filterable on the table field itself', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'name',
                  label: '品項',
                  required: false,
                  type: 'text',
                },
              ],
              fieldKey: 'items',
              filterable: true,
              label: '明細',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        tableLayout,
      );

      expect(result.errors).toEqual([
        'schema.fields[0].filterable 不支援 table 型別的欄位',
      ]);
    });

    it.each(['submittedAt', 'updatedAt', 'completedAt'])(
      'rejects a filterable top-level field keyed %s, which sort uses',
      (fieldKey): void => {
        expect(
          lintOne({
            fieldKey,
            filterable: true,
            label: 'Time',
            required: false,
            type: 'datetime',
          }),
        ).toEqual([
          `schema.fields[0].fieldKey 為保留字（${fieldKey}），不可宣告為可篩選欄位`,
        ]);
      },
    );

    it('accepts the same sort-time key when the field is not filterable (反向控制)', (): void => {
      expect(
        lintOne({
          fieldKey: 'submittedAt',
          filterable: false,
          label: 'Time',
          required: false,
          type: 'datetime',
        }),
      ).toEqual([]);
    });

    it('rejects a non-boolean filterable flag', (): void => {
      expect(
        lintOne({
          fieldKey: 'amount',
          filterable: 'yes',
          label: 'Amount',
          required: false,
          type: 'money',
        }),
      ).toEqual(['schema.fields[0].filterable 必須是布林值']);
    });

    it('accepts filterable table columns, of any column type', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'name',
                  filterable: true,
                  label: '品項',
                  required: false,
                  type: 'text',
                },
                {
                  fieldKey: 'qty',
                  filterable: true,
                  label: '數量',
                  required: false,
                  type: 'number',
                },
                {
                  fieldKey: 'price',
                  filterable: true,
                  label: '單價',
                  required: false,
                  type: 'money',
                },
                {
                  fieldKey: 'submittedAt',
                  filterable: true,
                  label: '時間',
                  required: false,
                  type: 'datetime',
                },
              ],
              fieldKey: 'items',
              label: '明細',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        tableLayout,
      );

      expect(result.errors).toEqual([]);
    });

    it('rejects a filterable table column with a non-boolean flag', (): void => {
      const result = lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              columns: [
                {
                  fieldKey: 'qty',
                  filterable: 1,
                  label: '數量',
                  required: false,
                  type: 'number',
                },
              ],
              fieldKey: 'items',
              label: '明細',
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        }),
        tableLayout,
      );

      expect(result.errors).toEqual([
        'schema.fields[0].columns[0].filterable 必須是布林值',
      ]);
    });
  });
  describe('date rules and table noOverlap', () => {
    const dateColumns = [
      { fieldKey: 'who', label: 'Who', required: false, type: 'text' },
      { fieldKey: 'start', label: 'Start', required: false, type: 'datetime' },
      { fieldKey: 'end', label: 'End', required: false, type: 'datetime' },
      { fieldKey: 'day', label: 'Day', required: false, type: 'date' },
    ];

    function lintFields(fields: readonly unknown[]): readonly string[] {
      return lintFormSchemaJson(
        JSON.stringify({ fields, schemaVersion: 1 }),
        JSON.stringify({ layout: [], schemaVersion: 1 }),
      ).errors;
    }

    function lintTable(
      noOverlap: unknown,
      columns: readonly unknown[] = dateColumns,
    ): readonly string[] {
      return lintFields([
        {
          columns,
          fieldKey: 'items',
          label: 'Items',
          noOverlap,
          required: false,
          type: 'table',
        },
      ]);
    }

    function lintTopLevel(
      extra: Readonly<Record<string, unknown>>,
    ): readonly string[] {
      return lintFields([
        { fieldKey: 'from', label: 'From', required: false, type: 'datetime' },
        { fieldKey: 'day', label: 'Day', required: false, type: 'date' },
        { fieldKey: 'note', label: 'Note', required: false, type: 'text' },
        {
          fieldKey: 'to',
          label: 'To',
          required: false,
          type: 'datetime',
          ...extra,
        },
      ]);
    }

    it('accepts a noOverlap that names a same-type start and end and distinct group columns', (): void => {
      expect(
        lintTable({
          endColumnKey: 'end',
          errorMessage: 'Overlap',
          groupColumnKeys: ['who'],
          startColumnKey: 'start',
        }),
      ).toEqual([]);
      expect(
        lintTable({
          endColumnKey: 'end',
          groupColumnKeys: [],
          startColumnKey: 'start',
        }),
      ).toEqual([]);
    });

    it('names the noOverlap column that is missing, of the wrong type, or repeated', (): void => {
      expect(
        lintTable({
          endColumnKey: 'gone',
          groupColumnKeys: ['nope'],
          startColumnKey: 'start',
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.endColumnKey refers to a column that does not exist: gone',
        'schema.fields[0].noOverlap.groupColumnKeys[0] refers to a column that does not exist: nope',
      ]);
      expect(
        lintTable({
          endColumnKey: 'day',
          groupColumnKeys: [],
          startColumnKey: 'start',
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.endColumnKey must refer to a datetime column, the same type as startColumnKey',
      ]);
      expect(
        lintTable({
          endColumnKey: 'end',
          groupColumnKeys: [],
          startColumnKey: 'who',
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.startColumnKey must refer to a date or datetime column',
      ]);
      expect(
        lintTable({
          endColumnKey: 'start',
          groupColumnKeys: [],
          startColumnKey: 'start',
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.endColumnKey must differ from startColumnKey',
      ]);
      expect(
        lintTable({
          endColumnKey: 'end',
          groupColumnKeys: ['who', 'who', 'start'],
          startColumnKey: 'start',
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.groupColumnKeys[1] is duplicated: who',
        'schema.fields[0].noOverlap.groupColumnKeys[2] must not be the start or end column: start',
      ]);
    });

    it('rejects a malformed noOverlap', (): void => {
      expect(lintTable('x')).toEqual([
        'schema.fields[0].noOverlap must be an object',
      ]);
      expect(
        lintTable({ endColumnKey: 'end', startColumnKey: 'start' }),
      ).toEqual([
        'schema.fields[0].noOverlap.groupColumnKeys must be an array of column keys',
      ]);
      expect(
        lintTable({
          endColumnKey: '',
          groupColumnKeys: [3],
          startColumnKey: 'start',
          errorMessage: 4,
        }),
      ).toEqual([
        'schema.fields[0].noOverlap.endColumnKey must be a non-empty string',
        'schema.fields[0].noOverlap.groupColumnKeys[0] must be a non-empty string',
        'schema.fields[0].noOverlap.errorMessage must be a string',
      ]);
    });

    it('refuses noOverlap on a field that is not a table', (): void => {
      expect(
        lintFields([
          {
            fieldKey: 'note',
            label: 'Note',
            noOverlap: {
              endColumnKey: 'a',
              groupColumnKeys: [],
              startColumnKey: 'b',
            },
            required: false,
            type: 'text',
          },
        ]),
      ).toEqual(['schema.fields[0].noOverlap 只能用在表格欄位']);
    });

    it('accepts an after that names another field of the same type', (): void => {
      expect(
        lintTopLevel({
          after: { allowEqual: true, errorMessage: 'Later', fieldKey: 'from' },
        }),
      ).toEqual([]);
    });

    it('names an after that points at itself, nothing, or another type', (): void => {
      expect(lintTopLevel({ after: { fieldKey: 'to' } })).toEqual([
        'schema.fields[3].after.fieldKey must not be the field itself',
      ]);
      expect(lintTopLevel({ after: { fieldKey: 'gone' } })).toEqual([
        'schema.fields[3].after.fieldKey refers to a field that does not exist: gone',
      ]);
      expect(lintTopLevel({ after: { fieldKey: 'day' } })).toEqual([
        'schema.fields[3].after.fieldKey must refer to a datetime field: day',
      ]);
      expect(lintTopLevel({ after: { fieldKey: 'note' } })).toEqual([
        'schema.fields[3].after.fieldKey must refer to a datetime field: note',
      ]);
    });

    it('rejects a malformed after', (): void => {
      expect(lintTopLevel({ after: 'from' })).toEqual([
        'schema.fields[3].after must be an object',
      ]);
      expect(lintTopLevel({ after: { fieldKey: '' } })).toEqual([
        'schema.fields[3].after.fieldKey must be a non-empty string',
      ]);
      expect(
        lintTopLevel({
          after: { allowEqual: 'yes', errorMessage: 1, fieldKey: 'from' },
        }),
      ).toEqual([
        'schema.fields[3].after.allowEqual must be a boolean',
        'schema.fields[3].after.errorMessage must be a string',
      ]);
    });

    it('resolves a column after against the columns of the same table only', (): void => {
      const columns = (after: unknown): readonly unknown[] => [
        {
          fieldKey: 'start',
          label: 'Start',
          required: false,
          type: 'datetime',
        },
        {
          after,
          fieldKey: 'end',
          label: 'End',
          required: false,
          type: 'datetime',
        },
      ];
      const lintColumns = (after: unknown): readonly string[] =>
        lintFields([
          {
            fieldKey: 'outer',
            label: 'Outer',
            required: false,
            type: 'datetime',
          },
          {
            columns: columns(after),
            fieldKey: 'items',
            label: 'Items',
            required: false,
            type: 'table',
          },
        ]);

      expect(lintColumns({ fieldKey: 'start' })).toEqual([]);
      expect(lintColumns({ fieldKey: 'outer' })).toEqual([
        'schema.fields[1].columns[1].after.fieldKey refers to a column that does not exist: outer',
      ]);
    });

    it('accepts an earliest with a whole-number span', (): void => {
      expect(lintTopLevel({ earliest: { monthsAgo: 2 } })).toEqual([]);
      expect(
        lintTopLevel({
          earliest: { daysAgo: 10, errorMessage: 'Too old', monthsAgo: 0 },
        }),
      ).toEqual([]);
    });

    it('rejects an empty, negative, fractional or malformed earliest', (): void => {
      expect(lintTopLevel({ earliest: {} })).toEqual([
        'schema.fields[3].earliest must set monthsAgo or daysAgo to a number greater than 0',
      ]);
      expect(lintTopLevel({ earliest: { daysAgo: 0, monthsAgo: 0 } })).toEqual([
        'schema.fields[3].earliest must set monthsAgo or daysAgo to a number greater than 0',
      ]);
      expect(lintTopLevel({ earliest: { monthsAgo: -1 } })).toEqual([
        'schema.fields[3].earliest.monthsAgo must be an integer greater than or equal to 0',
      ]);
      expect(lintTopLevel({ earliest: { daysAgo: 1.5 } })).toEqual([
        'schema.fields[3].earliest.daysAgo must be an integer greater than or equal to 0',
      ]);
      expect(lintTopLevel({ earliest: 2 })).toEqual([
        'schema.fields[3].earliest must be an object',
      ]);
    });

    it('caps an earliest at 1200 months and 36500 days, and takes the cap itself', (): void => {
      expect(lintTopLevel({ earliest: { monthsAgo: 1201 } })).toEqual([
        'schema.fields[3].earliest.monthsAgo must be an integer less than or equal to 1200',
      ]);
      expect(lintTopLevel({ earliest: { daysAgo: 36_501 } })).toEqual([
        'schema.fields[3].earliest.daysAgo must be an integer less than or equal to 36500',
      ]);
      expect(
        lintTopLevel({ earliest: { daysAgo: 36_500, monthsAgo: 1200 } }),
      ).toEqual([]);
    });

    it('refuses after and earliest on a field that is not a date', (): void => {
      expect(
        lintFields([
          {
            after: { fieldKey: 'x' },
            earliest: { monthsAgo: 1 },
            fieldKey: 'note',
            label: 'Note',
            required: false,
            type: 'text',
          },
        ]),
      ).toEqual([
        'schema.fields[0].after 只能用在日期欄位',
        'schema.fields[0].earliest 只能用在日期欄位',
      ]);
    });
  });

  describe('member field selectableMembers', (): void => {
    function lintMember(
      extra: Readonly<Record<string, unknown>>,
    ): readonly string[] {
      return lintFormSchemaJson(
        JSON.stringify({
          fields: [
            {
              fieldKey: 'who',
              label: 'Who',
              required: false,
              type: 'member',
              ...extra,
            },
          ],
          schemaVersion: 1,
        }),
        JSON.stringify({ layout: [], schemaVersion: 1 }),
      ).errors;
    }

    it('accepts known sources, each once', (): void => {
      expect(
        lintMember({
          selectableMembers: {
            sources: [
              { type: 'SELF' },
              { type: 'OWN_ORG_UNITS' },
              { type: 'MANAGED_ORG_UNITS' },
              { type: 'DIRECT_REPORTS' },
            ],
          },
        }),
      ).toEqual([]);
      expect(lintMember({})).toEqual([]);
    });

    it('refuses an empty, unknown or repeated source', (): void => {
      expect(lintMember({ selectableMembers: { sources: [] } })).toEqual([
        'schema.fields[0].selectableMembers.sources must be a non-empty array',
      ]);
      expect(lintMember({ selectableMembers: 'SELF' })).toEqual([
        'schema.fields[0].selectableMembers must be an object',
      ]);
      expect(
        lintMember({
          selectableMembers: {
            sources: [
              { type: 'SELF' },
              { type: 'HOST_PROVIDED' },
              { type: 'SELF' },
            ],
          },
        }),
      ).toEqual([
        'schema.fields[0].selectableMembers.sources[1].type must be SELF, OWN_ORG_UNITS, MANAGED_ORG_UNITS or DIRECT_REPORTS',
        'schema.fields[0].selectableMembers.sources[2].type SELF is repeated',
      ]);
    });

    it('refuses the setting on a field that is not a member field', (): void => {
      expect(
        lintFormSchemaJson(
          JSON.stringify({
            fields: [
              {
                fieldKey: 'note',
                label: 'Note',
                required: false,
                selectableMembers: { sources: [{ type: 'SELF' }] },
                type: 'text',
              },
            ],
            schemaVersion: 1,
          }),
          JSON.stringify({ layout: [], schemaVersion: 1 }),
        ).errors,
      ).toEqual(['schema.fields[0].selectableMembers 只能用在人員欄位']);
    });
  });
});

describe('static_text field', () => {
  const NOTE = {
    fieldKey: 'note',
    label: '說明',
    required: false,
    text: '請先閱讀 https://example.com/guide',
    type: 'static_text',
  };
  const NAME = {
    fieldKey: 'name',
    label: '姓名',
    required: false,
    type: 'text',
  };
  const lint = (...fields: readonly unknown[]): readonly string[] =>
    lintFormSchemaJson(
      JSON.stringify({ fields, schemaVersion: 1 }),
      JSON.stringify({ layout: [], schemaVersion: 1 }),
    ).errors;

  it('is accepted with its text and a display condition', (): void => {
    expect(lint({ ...NOTE, visibleWhen: 'form.name == "x"' }, NAME)).toEqual(
      [],
    );
  });

  it.each([
    ['text', { text: '  ' }],
    ['text', { text: undefined }],
    ['text', { text: 'x'.repeat(2001) }],
    ['required', { required: true }],
    ['hidden', { hidden: true }],
    ['readonly', { readonly: true }],
    ['filterable', { filterable: true }],
    ['defaultValue', { defaultValue: 'x' }],
    ['placeholder', { placeholder: 'x' }],
    ['description', { description: 'x' }],
    ['requiredWhen', { requiredWhen: 'form.name == "x"' }],
    ['readonlyWhen', { readonlyWhen: 'form.name == "x"' }],
  ])('refuses a bad %s: %j', (key, patch): void => {
    const errors = lint({ ...NOTE, ...patch }, NAME);

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(`schema.fields[0].${key}`);
  });

  it('cannot be read by a condition of the form', (): void => {
    expect(lint(NOTE, { ...NAME, visibleWhen: 'form.note == "x"' })).toEqual([
      'schema.fields[1].visibleWhen 不可引用文字標籤欄位（沒有值）：note',
    ]);
  });

  it('cannot feed an option source', (): void => {
    expect(
      lint(NOTE, {
        dataSource: {
          bindings: [
            { from: { fieldKey: 'note', kind: 'FIELD' }, parameter: 'q' },
          ],
          key: 'demo',
          version: 1,
        },
        fieldKey: 'pick',
        label: '選項',
        required: false,
        type: 'select',
      }).some((error) =>
        error.endsWith('must not reference a static_text field'),
      ),
    ).toBe(true);
  });

  it('is not a table column', (): void => {
    expect(
      lint({
        columns: [NOTE],
        fieldKey: 'items',
        label: '明細',
        required: false,
        type: 'table',
      }),
    ).toEqual([
      'schema.fields[0].columns[0].type is not supported for a table column',
    ]);
  });
});
