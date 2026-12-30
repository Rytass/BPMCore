import type { WorkflowDefinition } from '@rytass/bpm-core-shared';
import type {
  FormDataSourceValueSnapshot,
  FormDefinitionSchema,
  FormFieldDefinition,
  TableColumnDefinition,
} from '@rytass/bpm-core-shared/form';
import { readCaseCopy, type CaseCopy, type CaseCopyInput } from './case-copy';

const OPTIONS = [
  { label: '甲', value: 'a' },
  { label: '乙', value: 'b' },
];

function text(
  fieldKey: string,
  extra: Readonly<Record<string, unknown>> = {},
): FormFieldDefinition {
  return {
    fieldKey,
    label: `欄位 ${fieldKey}`,
    required: false,
    type: 'text',
    ...extra,
  } as FormFieldDefinition;
}

function field(
  fieldKey: string,
  type: FormFieldDefinition['type'],
  extra: Readonly<Record<string, unknown>> = {},
): FormFieldDefinition {
  return text(fieldKey, { type, ...extra });
}

function column(
  fieldKey: string,
  type: TableColumnDefinition['type'],
  extra: Readonly<Record<string, unknown>> = {},
): TableColumnDefinition {
  return field(fieldKey, type, extra) as TableColumnDefinition;
}

function table(
  columns: readonly TableColumnDefinition[],
  extra: Readonly<Record<string, unknown>> = {},
): FormFieldDefinition {
  return field('items', 'table', { columns, label: '明細', ...extra });
}

function schemaOf(
  fields: readonly FormFieldDefinition[],
): FormDefinitionSchema {
  return { fields, schemaVersion: 1 };
}

/** `columns` opens single table columns, as `[fieldKey, columnKey]`. */
function definitionFilling(
  fieldKeys: readonly string[],
  columns: readonly (readonly [string, string])[] = [],
): WorkflowDefinition {
  return {
    edges: [],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: {
          allowAddSigner: false,
          allowReject: true,
          allowTransfer: false,
          approverResolver: { memberIds: ['member-9'], type: 'DIRECT' },
          decisionPolicy: { type: 'SINGLE' },
          fieldAccess: [
            ...fieldKeys.map((fieldKey) => ({
              display: 'SHOW' as const,
              fieldKey,
              fill: 'OPTIONAL' as const,
            })),
            ...columns.map(([fieldKey, columnKey]) => ({
              columns: [{ columnKey, fill: 'OPTIONAL' as const }],
              display: 'SHOW' as const,
              fieldKey,
              fill: 'NONE' as const,
            })),
          ],
          label: 'finance',
          returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        },
        id: 'finance',
        position: { x: 0, y: 0 },
        type: 'userTask',
      },
    ],
  };
}

function copy(
  source: readonly FormFieldDefinition[],
  target: readonly FormFieldDefinition[],
  sourceData: CaseCopyInput['sourceData'],
  rest: Partial<CaseCopyInput> = {},
): CaseCopy {
  return readCaseCopy({
    definition: definitionFilling([]),
    schema: schemaOf(target),
    sourceData,
    sourceDefinition: definitionFilling([]),
    sourceSchema: schemaOf(source),
    sourceSnapshots: {},
    ...rest,
  });
}

function snapshot(dataSourceKey: string): FormDataSourceValueSnapshot {
  return {
    bindingHash: 'hash',
    dataSourceKey,
    dataSourceVersion: 1,
    options: [{ label: '供應商甲', value: 'v-1' }],
    validatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const DYNAMIC = { dataSource: { bindings: [], key: 'vendors', version: 1 } };

describe('readCaseCopy', () => {
  it('copies values of fields with the same key and type', (): void => {
    const fields = [
      text('note'),
      field('amount', 'money'),
      field('day', 'date'),
      field('urgent', 'boolean'),
      field('who', 'member', { multiple: true }),
      field('unit', 'org_unit'),
    ];

    const result = copy(fields, fields, {
      amount: 0,
      day: '2026-01-01',
      note: 'hello',
      unit: 'unit-1',
      urgent: false,
      who: ['member-1', 'member-2'],
    });

    expect(result.values).toEqual({
      amount: 0,
      day: '2026-01-01',
      note: 'hello',
      unit: 'unit-1',
      urgent: false,
      who: ['member-1', 'member-2'],
    });
    expect(result.changedLabels).toEqual([]);
    expect(result.attachmentLabels).toEqual([]);
  });

  it('leaves out a field whose type changed, and names it', (): void => {
    const result = copy([text('a')], [field('a', 'number')], { a: '12' });

    expect(result.values).toEqual({});
    expect(result.changedLabels).toEqual(['欄位 a']);
  });

  it('does not ask to fill in a field that became a static text', (): void => {
    const result = copy([text('a')], [field('a', 'static_text')], { a: 'x' });

    expect(result.values).toEqual({});
    expect(result.changedLabels).toEqual([]);
    expect(result.removedLabels).toEqual([]);
  });

  it.each([
    [
      'select',
      { options: OPTIONS },
      { mode: 'multiple', options: OPTIONS },
      'a',
    ],
    ['member', {}, { multiple: true }, 'member-1'],
    ['member', { multiple: true }, {}, ['member-1']],
  ] as const)(
    'leaves out a %s whose single / multiple shape changed',
    (type, before, after, value): void => {
      const result = copy(
        [field('a', type, before)],
        [field('a', type, after)],
        { a: value },
      );

      expect(result.values).toEqual({});
      expect(result.changedLabels).toEqual(['欄位 a']);
    },
  );

  it('keeps only the options the new version still offers', (): void => {
    const before = [
      field('one', 'radio', { options: OPTIONS }),
      field('many', 'checkbox', { options: OPTIONS }),
      field('none', 'checkbox', { options: OPTIONS }),
    ];
    const after = before.map((entry) =>
      field(entry.fieldKey, entry.type, { options: [OPTIONS[0]] }),
    );

    const result = copy(before, after, {
      many: ['a', 'b'],
      none: ['b'],
      one: 'b',
    });

    expect(result.values).toEqual({ many: ['a'] });
    expect(result.changedLabels).toEqual([
      '欄位 one',
      '欄位 many',
      '欄位 none',
    ]);
  });

  it('matches table columns by key and type, and drops the removed ones', (): void => {
    const result = copy(
      [
        table([
          column('name', 'text'),
          column('qty', 'text'),
          column('kind', 'select', { options: OPTIONS }),
          column('gone', 'text'),
        ]),
      ],
      [
        table([
          column('name', 'text'),
          column('qty', 'number'),
          column('kind', 'select', { options: [OPTIONS[0]] }),
          column('added', 'text', { defaultValue: 'new' }),
        ]),
      ],
      {
        items: [
          { gone: 'x', kind: 'b', name: 'pen', qty: '2' },
          { kind: 'a', name: 'ink' },
        ],
      },
    );

    expect(result.values).toEqual({
      items: [
        { added: 'new', name: 'pen' },
        { added: 'new', kind: 'a', name: 'ink' },
      ],
    });
    expect(result.changedLabels).toEqual(['明細／欄位 qty', '明細／欄位 kind']);
  });

  it('leaves a table alone when none of its cells carry over', (): void => {
    const result = copy(
      [table([column('qty', 'text')])],
      [table([column('qty', 'number')])],
      { items: [{ qty: '2' }] },
    );

    expect(result.values).toEqual({});
    expect(result.changedLabels).toEqual(['明細／欄位 qty']);
  });

  it('leaves a field added since to its default', (): void => {
    const result = copy(
      [text('a')],
      [text('a'), text('b', { defaultValue: 'x' })],
      { a: '1', b: 'stray' },
    );

    expect(result.values).toEqual({ a: '1' });
    expect(result.changedLabels).toEqual([]);
  });

  it('never copies attachments, and names the fields that had files', (): void => {
    const fields = [
      field('files', 'file_upload'),
      field('empty', 'file_upload'),
    ];

    const result = copy(fields, fields, {
      empty: [],
      files: ['attachment-1'],
    });

    expect(result.values).toEqual({});
    expect(result.attachmentLabels).toEqual(['欄位 files']);
    expect(result.changedLabels).toEqual([]);
  });

  it('never copies an attachment held in a table cell', (): void => {
    const fields = [
      table([
        column('name', 'text'),
        column('file', 'file_upload' as TableColumnDefinition['type']),
      ]),
    ];

    const result = copy(fields, fields, {
      items: [{ file: ['attachment-1'], name: 'pen' }],
    });

    expect(result.values).toEqual({ items: [{ name: 'pen' }] });
    expect(result.attachmentLabels).toEqual(['明細／欄位 file']);
  });

  it('skips the fields an approver fills, without naming them', (): void => {
    const fields = [text('a'), text('verdict')];

    const result = copy(
      fields,
      fields,
      { a: '1', verdict: 'ok' },
      { definition: definitionFilling(['verdict']) },
    );

    expect(result.values).toEqual({ a: '1' });
    expect(result.changedLabels).toEqual([]);
  });

  it.each([['readonly'], ['hidden']])(
    'skips a %s field, on either version, without naming it',
    (flag): void => {
      const result = copy(
        [
          text('was', { [flag]: true }),
          text('is'),
          table([column('name', 'text')], { [flag]: true }),
        ],
        [
          text('was'),
          text('is', { [flag]: true }),
          table([column('name', 'text')], { [flag]: true }),
        ],
        { is: '2', items: [{ name: 'pen' }], was: '1' },
      );

      expect(result.values).toEqual({});
      expect(result.changedLabels).toEqual([]);
    },
  );

  it('skips what an approver filled in the source version, without naming it', (): void => {
    const fields = [
      text('a'),
      text('verdict'),
      table([column('name', 'text'), column('checked', 'text')]),
    ];

    const result = copy(
      fields,
      fields,
      { a: '1', items: [{ checked: 'yes', name: 'pen' }], verdict: 'ok' },
      {
        sourceDefinition: definitionFilling(
          ['verdict'],
          [['items', 'checked']],
        ),
      },
    );

    expect(result.values).toEqual({ a: '1', items: [{ name: 'pen' }] });
    expect(result.changedLabels).toEqual([]);
    expect(result.removedLabels).toEqual([]);
  });

  it('leaves out a field the source case did not show, without naming it', (): void => {
    const fields = [
      text('kind'),
      text('shown', { visibleWhen: 'form.kind == "a"' }),
      text('unshown', { visibleWhen: 'form.kind == "b"' }),
    ];

    const result = copy(fields, fields, {
      kind: 'a',
      shown: '1',
      unshown: 'left over',
    });

    expect(result.values).toEqual({ kind: 'a', shown: '1' });
    expect(result.changedLabels).toEqual([]);
    expect(result.removedLabels).toEqual([]);
  });

  it('keeps a blank cell blank, and gives only an added column its default', (): void => {
    const before = [
      column('name', 'text'),
      column('note', 'text', { defaultValue: 'standard' }),
      column('flag', 'boolean'),
    ];
    const after = [...before, column('added', 'text', { defaultValue: 'new' })];

    const result = copy([table(before)], [table(after)], {
      items: [{ name: 'pen', note: '' }],
    });

    expect(result.values).toEqual({ items: [{ added: 'new', name: 'pen' }] });
  });

  it.each([['readonly'], ['hidden']])(
    'leaves out an option bound to a %s field, and names it',
    (flag): void => {
      const bound = (fieldKey: string): Readonly<Record<string, unknown>> => ({
        dataSource: {
          bindings: [{ from: { fieldKey, kind: 'FIELD' }, parameter: 'p' }],
          key: 'vendors',
          version: 1,
        },
      });
      const fields = [
        text('company', { [flag]: true }),
        text('region'),
        field('vendor', 'select', bound('company')),
        field('site', 'select', bound('region')),
        table([
          column('name', 'text'),
          column('vendor', 'select', bound('company')),
        ]),
      ];

      const result = copy(fields, fields, {
        company: 'c-1',
        items: [{ name: 'pen', vendor: 'v-1' }],
        region: 'r-1',
        site: 's-1',
        vendor: 'v-1',
      });

      expect(result.values).toEqual({
        items: [{ name: 'pen' }],
        region: 'r-1',
        site: 's-1',
      });
      expect(result.changedLabels).toEqual([
        '欄位 vendor',
        '明細／欄位 vendor',
      ]);
    },
  );

  it('names the removed fields that had a value', (): void => {
    const result = copy(
      [
        text('kept'),
        text('gone'),
        field('files', 'file_upload'),
        table([column('name', 'text')]),
        text('blank'),
        text('system', { readonly: true }),
        text('store', { hidden: true }),
        text('unshown', { visibleWhen: 'form.kept == "b"' }),
        text('verdict'),
      ],
      [text('kept')],
      {
        files: ['attachment-1'],
        gone: 'x',
        items: [{ name: 'pen' }],
        kept: 'a',
        store: 'x',
        system: 'x',
        unshown: 'x',
        verdict: 'ok',
      },
      { sourceDefinition: definitionFilling(['verdict']) },
    );

    expect(result.values).toEqual({ kept: 'a' });
    expect(result.removedLabels).toEqual(['欄位 gone', '欄位 files', '明細']);
    expect(result.changedLabels).toEqual([]);
    expect(result.attachmentLabels).toEqual([]);
  });

  it('does not name a changed field that had no value', (): void => {
    const result = copy(
      [text('a'), text('b'), field('c', 'file_upload')],
      [field('a', 'number'), field('b', 'date'), field('c', 'file_upload')],
      { a: '', c: [] },
    );

    expect(result.changedLabels).toEqual([]);
    expect(result.attachmentLabels).toEqual([]);
  });

  it('takes over option names only for the data-source values it copies', (): void => {
    const source = [
      field('vendor', 'select', DYNAMIC),
      field('moved', 'select', DYNAMIC),
      text('typed'),
      table([column('vendor', 'select', DYNAMIC)]),
    ];
    const target = [
      field('vendor', 'select', DYNAMIC),
      field('moved', 'select', {
        dataSource: { bindings: [], key: 'projects', version: 1 },
      }),
      field('typed', 'number'),
      table([column('vendor', 'select', DYNAMIC)]),
    ];

    const result = copy(
      source,
      target,
      {
        items: [{ vendor: 'v-1' }],
        moved: 'v-1',
        typed: 'v-1',
        vendor: 'v-1',
      },
      {
        sourceSnapshots: {
          'items[0].vendor': snapshot('vendors'),
          moved: snapshot('vendors'),
          typed: snapshot('vendors'),
          vendor: snapshot('vendors'),
        },
      },
    );

    expect(Object.keys(result.optionSnapshots).sort()).toEqual([
      'items[0].vendor',
      'vendor',
    ]);
  });

  it('does not change what it was given', (): void => {
    const fields = [table([column('name', 'text')])];
    const sourceData = { items: [{ name: 'pen' }] };

    copy(fields, fields, sourceData);

    expect(sourceData).toEqual({ items: [{ name: 'pen' }] });
  });
});
