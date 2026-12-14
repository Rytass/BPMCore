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

describe('readSubmittedDateRuleErrors', () => {
  it('reports an order and an earliest issue of one field, each with its own reason', () => {
    expect(
      readSubmittedDateRuleErrors(
        fields,
        fields,
        { from: '2026-11-20', to: '2026-11-10' },
        clock,
      ),
    ).toEqual([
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
    expect(
      readSubmittedDateRuleErrors(
        fields,
        fields,
        { from: '2026-12-01', to: '2026-12-01' },
        clock,
      ),
    ).toEqual([]);
  });

  it('does not compare with a field that is not among the comparable ones', () => {
    expect(
      readSubmittedDateRuleErrors(
        fields,
        [],
        { from: '2026-12-05', to: '2026-12-01' },
        clock,
      ),
    ).toEqual([]);
  });

  it('addresses a row issue by its row and cell, and an overlap by the start cell of each row', () => {
    expect(
      readSubmittedDateRuleErrors(
        fields,
        fields,
        {
          rows: [
            { end: '2026-12-03', start: '2026-12-01' },
            { end: '2026-12-05', start: '2026-12-03' },
          ],
        },
        clock,
      ),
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
    expect(
      readSubmittedDateRuleErrors(fields, fields, { rows: 'x' }, clock),
    ).toEqual([]);
    expect(
      readSubmittedDateRuleErrors(fields, fields, { rows: [null, 3] }, clock),
    ).toEqual([]);
  });
});
