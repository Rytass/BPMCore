import type { TableColumnDefinition, TableNoOverlapDefinition } from './form';
import {
  FORM_DATE_EARLIEST_MAX_DAYS_AGO,
  FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
  findTableRowOverlaps,
  isDateAfterViolated,
  isFormDateRuleValueMalformed,
  readDateEarliestViolation,
  readEarliestAllowedDate,
  readFormDateRuleDay,
  readFormDateRuleParticipantKeys,
  readFormDateRuleTime,
} from './form-value-rules';

const datetimeColumns: readonly TableColumnDefinition[] = [
  { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
  { fieldKey: 'start', label: '開始', required: false, type: 'datetime' },
  { fieldKey: 'end', label: '結束', required: false, type: 'datetime' },
];

const dateColumns: readonly TableColumnDefinition[] = [
  { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
  { fieldKey: 'start', label: '開始', required: false, type: 'date' },
  { fieldKey: 'end', label: '結束', required: false, type: 'date' },
];

const byWho: TableNoOverlapDefinition = {
  endColumnKey: 'end',
  groupColumnKeys: ['who'],
  startColumnKey: 'start',
};

const row = (
  who: unknown,
  start: unknown,
  end: unknown,
): Readonly<Record<string, unknown>> => ({ end, start, who });

describe('findTableRowOverlaps', () => {
  const find = (
    rows: unknown,
    noOverlap: TableNoOverlapDefinition = byWho,
    columns: readonly TableColumnDefinition[] = datetimeColumns,
  ): readonly (readonly [number, number])[] =>
    findTableRowOverlaps({ columns, noOverlap }, rows).map(
      (overlap) => [overlap.rowIndex, overlap.overlapsRowIndex] as const,
    );

  it('reports both rows of an overlapping pair, each naming the other', () => {
    expect(
      find([
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
        row('a', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
      ]),
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('does not count a datetime that starts exactly when the other ends', () => {
    expect(
      find([
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
        row('a', '2026-12-01T03:00:00.000Z', '2026-12-01T05:00:00.000Z'),
      ]),
    ).toEqual([]);
  });

  it('compares across midnight by the real instants', () => {
    const overnight = row(
      'a',
      '2026-12-01T22:00:00.000Z',
      '2026-12-02T02:00:00.000Z',
    );

    expect(
      find([
        overnight,
        row('a', '2026-12-02T01:00:00.000Z', '2026-12-02T03:00:00.000Z'),
      ]),
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
    expect(
      find([
        overnight,
        row('a', '2026-12-02T02:00:00.000Z', '2026-12-02T03:00:00.000Z'),
      ]),
    ).toEqual([]);
  });

  it('counts two date rows on the same day, end day included', () => {
    expect(
      find(
        [
          row('a', '2026-12-01', '2026-12-03'),
          row('a', '2026-12-03', '2026-12-04'),
        ],
        byWho,
        dateColumns,
      ),
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
    expect(
      find(
        [
          row('a', '2026-12-01', '2026-12-02'),
          row('a', '2026-12-03', '2026-12-04'),
        ],
        byWho,
        dateColumns,
      ),
    ).toEqual([]);
  });

  it('does not compare rows of different groups', () => {
    expect(
      find([
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
        row('b', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
      ]),
    ).toEqual([]);
  });

  it('trims text group values before comparing them', () => {
    expect(
      find([
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
        row('  a ', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
      ]),
    ).toHaveLength(2);
  });

  it('groups non-text values by their written form', () => {
    expect(
      find([
        row(
          ['m1', 'm2'],
          '2026-12-01T01:00:00.000Z',
          '2026-12-01T03:00:00.000Z',
        ),
        row(
          ['m1', 'm2'],
          '2026-12-01T02:00:00.000Z',
          '2026-12-01T04:00:00.000Z',
        ),
        row(['m1'], '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
      ]),
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('compares every row with every other when the rule has no group', () => {
    expect(
      find(
        [
          row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
          row('b', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        ],
        { endColumnKey: 'end', groupColumnKeys: [], startColumnKey: 'start' },
      ),
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('skips a row with an empty group cell, a missing or unreadable time, or a backwards interval', () => {
    const full = row(
      'a',
      '2026-12-01T01:00:00.000Z',
      '2026-12-01T05:00:00.000Z',
    );

    expect(
      find([
        full,
        row('', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        row('   ', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        row(null, '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        row('a', null, '2026-12-01T04:00:00.000Z'),
        row('a', '2026-12-01T02:00:00.000Z', undefined),
        row('a', 'not a time', '2026-12-01T04:00:00.000Z'),
        row('a', '2026-12-01T04:00:00.000Z', '2026-12-01T02:00:00.000Z'),
        row('a', '2026-12-01T02:00:00.000Z', '2026-12-01T02:00:00.000Z'),
        'not a row',
        null,
      ]),
    ).toEqual([]);
  });

  it('names only the lowest-numbered conflicting row for each row', () => {
    expect(
      find([
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T09:00:00.000Z'),
        row('a', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        row('a', '2026-12-01T03:00:00.000Z', '2026-12-01T05:00:00.000Z'),
      ]),
    ).toEqual([
      [0, 1],
      [1, 0],
      [2, 0],
    ]);
  });

  it('gives nothing without a rule, a list of rows, or two columns of one date type', () => {
    expect(
      findTableRowOverlaps({ columns: datetimeColumns }, [
        row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
      ]),
    ).toEqual([]);
    expect(find('nope')).toEqual([]);
    expect(
      find(
        [
          row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
          row('a', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        ],
        { ...byWho, endColumnKey: 'who' },
      ),
    ).toEqual([]);
  });

  it('does not read a column off the prototype chain', () => {
    expect(
      find(
        [
          row('a', '2026-12-01T01:00:00.000Z', '2026-12-01T03:00:00.000Z'),
          row('a', '2026-12-01T02:00:00.000Z', '2026-12-01T04:00:00.000Z'),
        ],
        {
          endColumnKey: 'end',
          groupColumnKeys: ['constructor'],
          startColumnKey: 'start',
        },
      ),
    ).toEqual([]);
  });
});

describe('isDateAfterViolated', () => {
  const field = { after: {}, type: 'datetime' as const };

  it('requires a strictly later value by default', () => {
    expect(
      isDateAfterViolated(
        field,
        '2026-12-01T10:00:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      isDateAfterViolated(
        field,
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(true);
    expect(
      isDateAfterViolated(
        field,
        '2026-12-01T08:00:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(true);
  });

  it('lets an equal value pass with allowEqual', () => {
    const lenient = { after: { allowEqual: true }, type: 'datetime' as const };

    expect(
      isDateAfterViolated(
        lenient,
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(false);
    expect(
      isDateAfterViolated(
        lenient,
        '2026-12-01T08:59:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(true);
  });

  it('compares a date by day', () => {
    const dated = { after: {}, type: 'date' as const };

    expect(isDateAfterViolated(dated, '2026-12-02', '2026-12-01')).toBe(false);
    expect(isDateAfterViolated(dated, '2026-12-01', '2026-12-01')).toBe(true);
  });

  it('does not check an empty or unreadable side, or a field without the rule', () => {
    expect(isDateAfterViolated(field, '', '2026-12-01T09:00:00.000Z')).toBe(
      false,
    );
    expect(isDateAfterViolated(field, '2026-12-01T09:00:00.000Z', null)).toBe(
      false,
    );
    expect(isDateAfterViolated(field, 'x', 'y')).toBe(false);
    expect(
      isDateAfterViolated(
        { type: 'datetime' },
        '2026-12-01T01:00:00.000Z',
        '2026-12-01T09:00:00.000Z',
      ),
    ).toBe(false);
  });
});

describe('readEarliestAllowedDate', () => {
  it('takes the last day of a shorter month', () => {
    expect(readEarliestAllowedDate({ monthsAgo: 2 }, '2026-12-31')).toBe(
      '2026-10-31',
    );
    expect(readEarliestAllowedDate({ monthsAgo: 3 }, '2026-05-31')).toBe(
      '2026-02-28',
    );
    expect(readEarliestAllowedDate({ monthsAgo: 3 }, '2028-05-31')).toBe(
      '2028-02-29',
    );
    expect(readEarliestAllowedDate({ monthsAgo: 1 }, '2026-03-31')).toBe(
      '2026-02-28',
    );
  });

  it('crosses a year boundary', () => {
    expect(readEarliestAllowedDate({ monthsAgo: 2 }, '2026-01-15')).toBe(
      '2025-11-15',
    );
    expect(readEarliestAllowedDate({ monthsAgo: 12 }, '2026-12-14')).toBe(
      '2025-12-14',
    );
    expect(readEarliestAllowedDate({ monthsAgo: 25 }, '2026-02-10')).toBe(
      '2024-01-10',
    );
  });

  it('subtracts the months first, then the days', () => {
    expect(
      readEarliestAllowedDate({ daysAgo: 10, monthsAgo: 2 }, '2026-12-14'),
    ).toBe('2026-10-04');
    expect(
      readEarliestAllowedDate({ daysAgo: 1, monthsAgo: 1 }, '2026-03-31'),
    ).toBe('2026-02-27');
    expect(readEarliestAllowedDate({ daysAgo: 30 }, '2026-03-01')).toBe(
      '2026-01-30',
    );
  });

  it('refuses a today that is not a calendar day', () => {
    expect(readEarliestAllowedDate({ monthsAgo: 1 }, '2026-02-30')).toBeNull();
    expect(readEarliestAllowedDate({ monthsAgo: 1 }, 'today')).toBeNull();
  });
  it('names no limit, and never throws, for a span no calendar can name', () => {
    // A form saved before the lint capped the span, or a tampered schema.
    expect(
      readEarliestAllowedDate({ monthsAgo: 1e9 }, '2026-12-14'),
    ).toBeNull();
    expect(readEarliestAllowedDate({ daysAgo: 1e12 }, '2026-12-14')).toBeNull();
    expect(
      readEarliestAllowedDate({ monthsAgo: 30_000 }, '2026-12-14'),
    ).toBeNull();
    expect(
      readEarliestAllowedDate({ monthsAgo: Number.NaN }, '2026-12-14'),
    ).toBeNull();
    expect(
      readEarliestAllowedDate(
        { monthsAgo: '3' as unknown as number },
        '2026-12-14',
      ),
    ).toBeNull();
    expect(
      readDateEarliestViolation(
        { earliest: { monthsAgo: 1e9 }, type: 'date' },
        '1990-01-01',
        { timeZone: 'Asia/Taipei', today: '2026-12-14' },
      ),
    ).toBeNull();
  });

  it('still names the limit at the largest span the lint allows', () => {
    expect(
      readEarliestAllowedDate(
        {
          daysAgo: FORM_DATE_EARLIEST_MAX_DAYS_AGO,
          monthsAgo: FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
        },
        '2026-12-14',
      ),
    ).toBe('1827-01-07');
  });
});

describe('readFormDateRuleDay', () => {
  it('turns an instant into the day it falls on in the organization time zone', () => {
    expect(
      readFormDateRuleDay(
        'datetime',
        '2026-10-13T16:30:00.000Z',
        'Asia/Taipei',
      ),
    ).toBe('2026-10-14');
    expect(
      readFormDateRuleDay('datetime', '2026-10-13T16:30:00.000Z', 'UTC'),
    ).toBe('2026-10-13');
    expect(
      readFormDateRuleDay(
        'datetime',
        '2026-10-14T03:00:00.000Z',
        'America/Los_Angeles',
      ),
    ).toBe('2026-10-13');
  });

  it('takes a date as it is, whatever the time zone', () => {
    expect(
      readFormDateRuleDay('date', '2026-10-14', 'America/Los_Angeles'),
    ).toBe('2026-10-14');
  });

  it('gives null instead of throwing for a time zone Intl does not know', () => {
    expect(
      readFormDateRuleDay('datetime', '2026-10-13T16:30:00.000Z', 'Not/AZone'),
    ).toBeNull();
  });

  it('gives null for an empty or unreadable value', () => {
    expect(readFormDateRuleDay('date', '', 'UTC')).toBeNull();
    expect(readFormDateRuleDay('datetime', 'soon', 'UTC')).toBeNull();
    expect(readFormDateRuleDay('date', '2026-02-30', 'UTC')).toBeNull();
    expect(readFormDateRuleDay('date', 20261014, 'UTC')).toBeNull();
  });
});

describe('readDateEarliestViolation', () => {
  const clock = { timeZone: 'Asia/Taipei', today: '2026-12-14' };
  const twoMonths = { earliest: { monthsAgo: 2 }, type: 'datetime' as const };

  it('names the limit day when the value is earlier', () => {
    expect(
      readDateEarliestViolation(twoMonths, '2026-10-13T10:00:00.000Z', clock),
    ).toBe('2026-10-14');
  });

  it('lets the limit day itself through', () => {
    expect(
      readDateEarliestViolation(twoMonths, '2026-10-14T00:00:00.000Z', clock),
    ).toBeNull();
  });

  it('reads the day in the organization time zone', () => {
    // 16:30 UTC on the 13th is 00:30 on the 14th in Taipei: the limit day.
    expect(
      readDateEarliestViolation(twoMonths, '2026-10-13T16:30:00.000Z', clock),
    ).toBeNull();
    // 15:30 UTC on the 13th is still the 13th in Taipei: one day too early.
    expect(
      readDateEarliestViolation(twoMonths, '2026-10-13T15:30:00.000Z', clock),
    ).toBe('2026-10-14');
    expect(
      readDateEarliestViolation(twoMonths, '2026-10-13T16:30:00.000Z', {
        ...clock,
        timeZone: 'UTC',
      }),
    ).toBe('2026-10-14');
  });

  it('checks a date value by its own day', () => {
    const dated = { earliest: { daysAgo: 7 }, type: 'date' as const };

    expect(readDateEarliestViolation(dated, '2026-12-06', clock)).toBe(
      '2026-12-07',
    );
    expect(readDateEarliestViolation(dated, '2026-12-07', clock)).toBeNull();
  });

  it('does not check an empty value, a field without the rule, or an unreadable today', () => {
    expect(readDateEarliestViolation(twoMonths, '', clock)).toBeNull();
    expect(readDateEarliestViolation(twoMonths, null, clock)).toBeNull();
    expect(
      readDateEarliestViolation({ type: 'date' }, '2000-01-01', clock),
    ).toBeNull();
    expect(
      readDateEarliestViolation(twoMonths, '2000-01-01T00:00:00.000Z', {
        ...clock,
        today: 'x',
      }),
    ).toBeNull();
  });
});

describe('isFormDateRuleValueMalformed', () => {
  it.each([
    ['date', '2026/01/01'],
    ['date', '2026-1-1'],
    ['date', '2026-02-30'],
    ['date', ' 2026-01-01'],
    ['date', '2026-01-01T00:00:00Z'],
    ['date', 20260101],
    ['date', true],
    ['datetime', '2026-01-01 09:00'],
    ['datetime', '2026-01-01T09:00:00'],
    ['datetime', '0999-01-01T00:00:00Z'],
    ['datetime', '2026-02-30T00:00:00Z'],
    ['datetime', '2026-01-01T24:00:00Z'],
    ['datetime', '2026-01-01T09:60:00Z'],
    ['datetime', '2026-01-01T09:00:00+24:00'],
    ['datetime', '2026-01-01'],
    ['datetime', 1767229200000],
  ] as const)('refuses %s %p', (type, value) => {
    expect(isFormDateRuleValueMalformed(type, value)).toBe(true);
    expect(readFormDateRuleTime(type, value)).toBeNull();
  });

  it.each([
    ['date', '2026-01-01'],
    ['date', '2024-02-29'],
    ['datetime', '2026-01-01T09:00:00Z'],
    ['datetime', '2026-01-01T01:00:00.000Z'],
    ['datetime', '2026-01-01T09:00:00+08:00'],
    ['datetime', '2026-01-01T09:00-0530'],
    ['datetime', '1000-01-01T00:00:00Z'],
  ] as const)('takes %s %p', (type, value) => {
    expect(isFormDateRuleValueMalformed(type, value)).toBe(false);
    expect(readFormDateRuleTime(type, value)).not.toBeNull();
  });

  it.each([undefined, null, ''])(
    'leaves the empty value %p to the required check',
    (value) => {
      expect(isFormDateRuleValueMalformed('date', value)).toBe(false);
      expect(isFormDateRuleValueMalformed('datetime', value)).toBe(false);
    },
  );
});

describe('readFormDateRuleParticipantKeys', () => {
  const date = (
    fieldKey: string,
    rule: Record<string, unknown> = {},
  ): TableColumnDefinition =>
    ({
      fieldKey,
      label: fieldKey,
      required: false,
      type: 'date',
      ...rule,
    }) as TableColumnDefinition;

  it('names a field with its own rule and the field an after points at', () => {
    expect(
      [
        ...readFormDateRuleParticipantKeys([
          date('from'),
          date('to', { after: { fieldKey: 'from' } }),
          date('limit', { earliest: { daysAgo: 1 } }),
          date('memo'),
        ]),
      ].sort(),
    ).toEqual(['from', 'limit', 'to']);
  });

  it('adds the start and end columns of a noOverlap rule', () => {
    expect(
      [
        ...readFormDateRuleParticipantKeys(
          [date('start'), date('end'), date('memo')],
          { endColumnKey: 'end', startColumnKey: 'start' },
        ),
      ].sort(),
    ).toEqual(['end', 'start']);
  });

  it('leaves out a field that is not a date, even one an after names', () => {
    expect([
      ...readFormDateRuleParticipantKeys([
        { fieldKey: 'note', type: 'text' },
        date('to', { after: { fieldKey: 'note' } }),
      ]),
    ]).toEqual(['to']);
  });
});
