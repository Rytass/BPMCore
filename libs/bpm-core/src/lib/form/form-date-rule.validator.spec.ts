import type { FormFieldDefinition } from '@rytass/bpm-core-shared/form';
import { readSubmittedDateRuleErrors } from './form-date-rule.validator';

const clock = { timeZone: 'Asia/Taipei', today: '2026-12-14' };

const fields: readonly FormFieldDefinition[] = [
  { fieldKey: 'from', label: '開始', required: false, type: 'date' },
  {
    after: { allowEqual: true, fieldKey: 'from' },
    earliest: { monthsAgo: 1 },
    fieldKey: 'to',
    label: '結束',
    required: false,
    type: 'date',
  },
  {
    columns: [
      { fieldKey: 'start', label: '起', required: false, type: 'date' },
      { fieldKey: 'end', label: '迄', required: false, type: 'date' },
    ],
    fieldKey: 'rows',
    label: '明細',
    noOverlap: {
      endColumnKey: 'end',
      groupColumnKeys: [],
      startColumnKey: 'start',
    },
    required: false,
    type: 'table',
  },
];

const read = (
  formData: Readonly<Record<string, unknown>>,
  comparableFields: readonly FormFieldDefinition[] = fields,
  checkedFields: readonly FormFieldDefinition[] = fields,
): ReturnType<typeof readSubmittedDateRuleErrors> =>
  readSubmittedDateRuleErrors(checkedFields, formData, {
    clock,
    comparableFields,
    schemaFields: fields,
  });

describe('readSubmittedDateRuleErrors', () => {
  it('reports an order and an earliest issue of one field, each with its own reason', () => {
    expect(read({ from: '2026-11-20', to: '2026-11-10' })).toEqual([
      {
        message: '欄位「結束」不可早於「開始」',
        path: 'to',
        reason: 'NOT_AFTER',
      },
      {
        message: '欄位「結束」不可早於 2026-11-14',
        path: 'to',
        reason: 'TOO_EARLY',
      },
    ]);
  });

  it('lets an equal date through when the rule allows it', () => {
    expect(read({ from: '2026-12-01', to: '2026-12-01' })).toEqual([]);
  });

  it('does not compare with a field that is not among the comparable ones', () => {
    expect(read({ from: '2026-12-05', to: '2026-12-01' }, [])).toEqual([]);
  });

  it('addresses a row issue by its row and cell, and an overlap by the start cell of each row', () => {
    expect(
      read({
        rows: [
          { end: '2026-12-03', start: '2026-12-01' },
          { end: '2026-12-05', start: '2026-12-03' },
        ],
      }),
    ).toEqual([
      {
        message: '「明細」第 1 列的「起」與第 2 列的日期重疊',
        path: 'rows[0].start',
        reason: 'OVERLAP',
      },
      {
        message: '「明細」第 2 列的「起」與第 1 列的日期重疊',
        path: 'rows[1].start',
        reason: 'OVERLAP',
      },
    ]);
  });

  it('skips a table value that is not a list of rows, and a row that is not an object', () => {
    expect(read({ rows: 'x' })).toEqual([]);
    expect(read({ rows: [null, 3] })).toEqual([]);
  });

  describe('the value format of a field that takes part in a rule', () => {
    const typeIssue = (path: string): unknown =>
      expect.objectContaining({ path, reason: 'TYPE' });

    it.each(['2026/01/01', '2026-1-1', '2026-02-30', '2026-01-01T00:00:00Z'])(
      'refuses %s in a date field with a rule',
      (value) => {
        expect(read({ from: value })).toEqual([typeIssue('from')]);
      },
    );

    it('words it like the other issues, naming the field and the format', () => {
      expect(read({ from: '2026/01/01' })).toEqual([
        {
          message: '欄位「開始」必須是 YYYY-MM-DD 格式的日期',
          path: 'from',
          reason: 'TYPE',
        },
      ]);
    });

    it('holds a field an `after` points at to the format, though it has no rule of its own', () => {
      // `from` carries no rule; `to.after` names it.
      expect(read({ from: 'soon', to: '2026-12-01' })).toEqual([
        typeIssue('from'),
      ]);
    });

    it('knows a field takes part from the whole schema, not only from the fields checked now', () => {
      // `to` (whose `after` names `from`) is filled in later, so only `from` is
      // checked at this step; it still takes part.
      expect(read({ from: 'soon' }, fields, [fields[0]])).toEqual([
        typeIssue('from'),
      ]);
    });

    it('leaves an empty value to the required check', () => {
      expect(read({ from: '', to: null })).toEqual([]);
    });

    it('refuses a value of another type than a string', () => {
      expect(read({ from: 20260101 })).toEqual([typeIssue('from')]);
    });

    it('does not check a date field no rule reads', () => {
      const lone: readonly FormFieldDefinition[] = [
        { fieldKey: 'memo', label: '備註日', required: false, type: 'date' },
      ];

      expect(
        readSubmittedDateRuleErrors(
          lone,
          { memo: '2026/01/01' },
          {
            clock,
            comparableFields: lone,
            schemaFields: lone,
          },
        ),
      ).toEqual([]);
    });

    describe('datetime', () => {
      const stamps: readonly FormFieldDefinition[] = [
        {
          earliest: { monthsAgo: 12 },
          fieldKey: 'at',
          label: '時間',
          required: false,
          type: 'datetime',
        },
      ];
      const readStamp = (value: unknown): ReturnType<typeof read> =>
        readSubmittedDateRuleErrors(
          stamps,
          { at: value },
          {
            clock,
            comparableFields: stamps,
            schemaFields: stamps,
          },
        );

      it.each([
        '2026-01-01 09:00',
        '2026-01-01T09:00:00',
        '0999-01-01T00:00:00Z',
        '2026-02-30T00:00:00Z',
        '2026-01-01T25:00:00Z',
        '2026-01-01',
        'soon',
      ])('refuses %s', (value) => {
        expect(readStamp(value)).toEqual([typeIssue('at')]);
      });

      it.each([
        '2026-12-01T09:00:00Z',
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T09:00:00+08:00',
        '2026-12-01T09:00Z',
      ])('takes %s', (value) => {
        expect(readStamp(value)).toEqual([]);
      });
    });

    it('checks the cells of a row for a column in the noOverlap rule and for one an `after` names', () => {
      const withTable: readonly FormFieldDefinition[] = [
        {
          columns: [
            { fieldKey: 'start', label: '起', required: false, type: 'date' },
            { fieldKey: 'end', label: '迄', required: false, type: 'date' },
            {
              fieldKey: 'note',
              label: '註記日',
              required: false,
              type: 'date',
            },
          ],
          fieldKey: 'rows',
          label: '明細',
          noOverlap: {
            endColumnKey: 'end',
            groupColumnKeys: [],
            startColumnKey: 'start',
          },
          required: false,
          type: 'table',
        },
      ];

      expect(
        readSubmittedDateRuleErrors(
          withTable,
          {
            rows: [{ end: '2026/12/03', note: 'x', start: '2026-12-01 ' }],
          },
          { clock, comparableFields: withTable, schemaFields: withTable },
        ),
      ).toEqual([
        expect.objectContaining({ path: 'rows[0].start', reason: 'TYPE' }),
        expect.objectContaining({ path: 'rows[0].end', reason: 'TYPE' }),
      ]);
    });
  });

  describe('earliestScope: earliest judges only what this action writes', () => {
    const limited: readonly FormFieldDefinition[] = [
      {
        earliest: { monthsAgo: 1 },
        fieldKey: 'day',
        label: '日期',
        required: false,
        type: 'date',
      },
      {
        columns: [
          {
            earliest: { monthsAgo: 1 },
            fieldKey: 'mine',
            label: '申請人欄',
            required: false,
            type: 'date',
          },
          {
            earliest: { monthsAgo: 1 },
            fieldKey: 'theirs',
            label: '簽核人欄',
            required: false,
            type: 'date',
          },
        ],
        fieldKey: 'rows',
        label: '明細',
        required: false,
        type: 'table',
      },
    ];
    // 2026-11-14 is the limit on 2026-12-14.
    const OLD = '2026-10-01';
    const RECENT = '2026-12-01';
    const readScoped = (
      formData: Readonly<Record<string, unknown>>,
      earliestScope: Parameters<
        typeof readSubmittedDateRuleErrors
      >[2]['earliestScope'],
    ): readonly unknown[] =>
      readSubmittedDateRuleErrors(limited, formData, {
        clock,
        comparableFields: limited,
        earliestScope,
        schemaFields: limited,
      }).map((issue) => `${issue.path}:${issue.reason}`);

    it('judges every value without a scope, as a first submission does', () => {
      expect(
        readScoped({ day: OLD, rows: [{ mine: OLD, theirs: OLD }] }, undefined),
      ).toEqual([
        'day:TOO_EARLY',
        'rows[0].mine:TOO_EARLY',
        'rows[0].theirs:TOO_EARLY',
      ]);
    });

    it('skips a value equal to the stored one at the same place, and judges one that differs', () => {
      const previousFormData = {
        day: OLD,
        rows: [{ mine: OLD, theirs: RECENT }],
      };

      expect(
        readScoped(
          { day: OLD, rows: [{ mine: OLD, theirs: OLD }] },
          { previousFormData },
        ),
      ).toEqual(['rows[0].theirs:TOO_EARLY']);
      // A row with no stored row at its position is all new.
      expect(
        readScoped(
          { day: OLD, rows: [{ mine: OLD, theirs: RECENT }, { mine: OLD }] },
          { previousFormData },
        ),
      ).toEqual(['rows[1].mine:TOO_EARLY']);
    });

    it('still judges a stored old date that a row inserted in front pushes down', () => {
      // The inserted row repeats the stored date at position 0 and is skipped,
      // but the stored row now sits where nothing was stored, so the old date
      // is judged there: the skipped values never outnumber the stored ones.
      expect(
        readScoped(
          { rows: [{ mine: OLD }, { mine: OLD }] },
          { previousFormData: { rows: [{ mine: OLD }] } },
        ),
      ).toEqual(['rows[1].mine:TOO_EARLY']);
    });

    it('skips the cells of a column the actor may not write, though they changed', () => {
      expect(
        readScoped(
          { rows: [{ mine: OLD, theirs: OLD }] },
          {
            mayWriteColumn: (_table, column) => column === 'theirs',
            previousFormData: { rows: [{ mine: RECENT, theirs: RECENT }] },
          },
        ),
      ).toEqual(['rows[0].theirs:TOO_EARLY']);
    });

    it('does not scope `after`, which does not depend on today', () => {
      const ordered: readonly FormFieldDefinition[] = [
        { fieldKey: 'from', label: '開始', required: false, type: 'date' },
        {
          after: { fieldKey: 'from' },
          fieldKey: 'to',
          label: '結束',
          required: false,
          type: 'date',
        },
      ];

      expect(
        readSubmittedDateRuleErrors(
          ordered,
          { from: '2026-12-05', to: '2026-12-01' },
          {
            clock,
            comparableFields: ordered,
            earliestScope: {
              previousFormData: { from: '2026-12-05', to: '2026-12-01' },
            },
            schemaFields: ordered,
          },
        ).map((issue) => issue.reason),
      ).toEqual(['NOT_AFTER']);
    });
  });
});
