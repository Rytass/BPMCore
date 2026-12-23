import { BadRequestException } from '@nestjs/common';
import {
  assertWithinInboxHostColumnLimit,
  BPM_INBOX_HOST_COLUMN_ROW_LIMIT,
  filterInboxTaskRows,
  InboxTaskPageRow,
  parseInboxTaskPageQuery,
  sliceInboxTaskPage,
  sortInboxTaskRows,
} from './inbox-task-page';

const HOST_COLUMNS = [
  { key: 'vendor', type: 'TEXT' },
  { key: 'payOn', type: 'DATE' },
] as const;

const TIME_ZONE = 'Asia/Taipei';

function row(
  taskId: string,
  overrides: Partial<InboxTaskPageRow> = {},
): InboxTaskPageRow {
  return {
    arrivedAt: new Date('2026-01-01T00:00:00.000Z'),
    caseNumber: `instance-${taskId}`,
    caseTitle: `Case ${taskId}`,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    hostValues: new Map(),
    initiatorName: 'Alice',
    submittedAt: new Date('2026-01-01T00:00:00.000Z'),
    taskId,
    templateName: 'Purchase',
    ...overrides,
  };
}

function ids(rows: readonly InboxTaskPageRow[]): readonly string[] {
  return rows.map((item): string => item.taskId);
}

function sorted(
  rows: readonly InboxTaskPageRow[],
  field: string,
  direction: 'ASC' | 'DESC',
): readonly string[] {
  const { sort } = parseInboxTaskPageQuery(
    { direction, field },
    null,
    HOST_COLUMNS,
  );

  return ids(sortInboxTaskRows(rows, sort));
}

function filtered(
  rows: readonly InboxTaskPageRow[],
  ...filters: Parameters<typeof parseInboxTaskPageQuery>[1] & object
): readonly string[] {
  const { conditions } = parseInboxTaskPageQuery(null, filters, HOST_COLUMNS);

  return ids(filterInboxTaskRows(rows, conditions, TIME_ZONE));
}

describe('parseInboxTaskPageQuery', () => {
  it.each([
    ['an unknown sort field', { field: 'nope' }, []],
    ['an unknown filter field', null, [{ contains: 'a', field: 'nope' }]],
    ['a property name of Object', null, [{ field: 'constructor' }]],
    [
      'a range on a text field',
      null,
      [{ field: 'vendor', from: '2026-01-01' }],
    ],
    [
      'text on a date field',
      null,
      [{ contains: '2026', field: 'submittedAt' }],
    ],
    ['a malformed date', null, [{ field: 'payOn', from: '2026/01/01' }]],
    ['a day that does not exist', null, [{ field: 'payOn', to: '2026-02-30' }]],
    [
      'a reversed range',
      null,
      [{ field: 'arrivedAt', from: '2026-01-02', to: '2026-01-01' }],
    ],
  ])('refuses %s', (_name, sort, filters): void => {
    expect((): unknown =>
      parseInboxTaskPageQuery(sort, filters, HOST_COLUMNS),
    ).toThrow(BadRequestException);
  });

  it('knows no host field when no column is declared', (): void => {
    expect((): unknown =>
      parseInboxTaskPageQuery({ field: 'vendor' }, null, []),
    ).toThrow(BadRequestException);
  });

  it('drops a condition with nothing to match', (): void => {
    expect(
      parseInboxTaskPageQuery(
        null,
        [
          { contains: '   ', field: 'vendor' },
          { field: 'payOn', from: '', to: null },
        ],
        HOST_COLUMNS,
      ).conditions,
    ).toEqual([]);
  });

  it('defaults the sort direction to ascending', (): void => {
    expect(
      parseInboxTaskPageQuery({ field: 'arrivedAt' }, null, []).sort?.direction,
    ).toBe('ASC');
  });
});

describe('the size of a request', () => {
  const conditions = (
    count: number,
  ): readonly { contains: string; field: string }[] =>
    Array.from({ length: count }, () => ({ contains: 'a', field: 'vendor' }));
  const long = (length: number): string => 'x'.repeat(length);
  const parse = (
    sort: Parameters<typeof parseInboxTaskPageQuery>[0],
    filters: Parameters<typeof parseInboxTaskPageQuery>[1],
  ): unknown => parseInboxTaskPageQuery(sort, filters, HOST_COLUMNS);

  it('takes 20 conditions and the longest text', (): void => {
    expect(() => parse(null, conditions(20))).not.toThrow();
    expect(() =>
      parse(null, [{ contains: long(500), field: 'vendor' }]),
    ).not.toThrow();
  });

  it.each([
    ['21 conditions', null, conditions(21)],
    ['a long text', null, [{ contains: long(501), field: 'vendor' }]],
    ['a long start', null, [{ field: 'payOn', from: ' 2026-01-01' }]],
    ['a long end', null, [{ field: 'payOn', to: '2026-01-01 ' }]],
    ['a long filter field', null, [{ field: long(201) }]],
    ['a long sort field', { field: long(201) }, null],
  ])('refuses %s', (_name, sort, filters): void => {
    expect(() => parse(sort, filters)).toThrow(BadRequestException);
    // Refused for its size, so what was sent is not said back.
    expect(() => parse(sort, filters)).toThrow(/at most/u);
  });
});

describe('filterInboxTaskRows', () => {
  it('matches part of a text, trimmed and without regard to case', (): void => {
    const rows = [
      row('a', { hostValues: new Map([['vendor', 'Acme Supplies']]) }),
      row('b', { hostValues: new Map([['vendor', 'Globex']]) }),
      row('c'),
    ];

    expect(filtered(rows, { contains: '  aCmE ', field: 'vendor' })).toEqual([
      'a',
    ]);
  });

  it('requires every condition', (): void => {
    const rows = [
      row('a', { initiatorName: 'Alice', templateName: 'Leave' }),
      row('b', { initiatorName: 'Bob', templateName: 'Leave' }),
      row('c', { initiatorName: 'Alice', templateName: 'Purchase' }),
    ];

    expect(
      filtered(
        rows,
        { contains: 'alice', field: 'initiatorName' },
        { contains: 'leave', field: 'templateName' },
      ),
    ).toEqual(['a']);
  });

  it('takes whole days of the organization zone, both ends included', (): void => {
    // Asia/Taipei is UTC+8: 2026-03-02 runs from 03-01T16:00Z to 03-02T16:00Z.
    const at = (taskId: string, instant: string): InboxTaskPageRow =>
      row(taskId, { submittedAt: new Date(instant) });
    const rows = [
      at('before', '2026-03-01T15:59:59.999Z'),
      at('first', '2026-03-01T16:00:00.000Z'),
      at('last', '2026-03-02T15:59:59.999Z'),
      at('after', '2026-03-02T16:00:00.000Z'),
    ];

    expect(
      filtered(rows, {
        field: 'submittedAt',
        from: '2026-03-02',
        to: '2026-03-02',
      }),
    ).toEqual(['first', 'last']);
    expect(
      filtered(rows, { field: 'submittedAt', from: '2026-03-03' }),
    ).toEqual(['after']);
    expect(filtered(rows, { field: 'submittedAt', to: '2026-03-01' })).toEqual([
      'before',
    ]);
  });

  it('compares a host date as the calendar day it is, and skips rows without one', (): void => {
    const rows = [
      row('a', { hostValues: new Map([['payOn', '2026-03-02']]) }),
      row('b'),
    ];

    expect(filtered(rows, { field: 'payOn', to: '2026-03-02' })).toEqual(['a']);
  });
});

describe('the dates of a filtered list', () => {
  afterEach((): void => {
    jest.restoreAllMocks();
  });

  it('shares one formatter and reads each date of a row once', (): void => {
    // The method first: the spy on the constructor hides its prototype.
    const format = jest.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    const create = jest.spyOn(Intl, 'DateTimeFormat');
    const { conditions } = parseInboxTaskPageQuery(
      null,
      [
        { field: 'submittedAt', from: '2025-01-01' },
        { field: 'submittedAt', to: '2027-01-01' },
        { field: 'arrivedAt', from: '2025-01-01' },
      ],
      HOST_COLUMNS,
    );
    const rows = [row('a'), row('b'), row('c')];

    // A zone no other test uses, so nothing is cached for it yet.
    expect(
      ids(filterInboxTaskRows(rows, conditions, 'Pacific/Chatham')),
    ).toEqual(['a', 'b', 'c']);
    filterInboxTaskRows(rows, conditions, 'Pacific/Chatham');

    expect(create).toHaveBeenCalledTimes(1);
    // Two date fields by three rows, on each of the two calls.
    expect(format).toHaveBeenCalledTimes(12);
  });
});

describe('sortInboxTaskRows', () => {
  it('lists the newest task first without a sort', (): void => {
    const rows = [
      row('old', { createdAt: new Date('2026-01-01T00:00:00Z') }),
      row('new', { createdAt: new Date('2026-01-03T00:00:00Z') }),
      row('mid', { createdAt: new Date('2026-01-02T00:00:00Z') }),
    ];

    expect(ids(sortInboxTaskRows(rows, null))).toEqual(['new', 'mid', 'old']);
    // The input is left as it was.
    expect(ids(rows)).toEqual(['old', 'new', 'mid']);
  });

  it('puts empty values last in both directions', (): void => {
    const rows = [
      row('none'),
      row('b', { hostValues: new Map([['vendor', 'B']]) }),
      row('a', { hostValues: new Map([['vendor', 'A']]) }),
    ];

    expect(sorted(rows, 'vendor', 'ASC')).toEqual(['a', 'b', 'none']);
    expect(sorted(rows, 'vendor', 'DESC')).toEqual(['b', 'a', 'none']);
  });

  it('breaks ties by arrival, oldest first, then by task id', (): void => {
    const rows = [
      row('late', { arrivedAt: new Date('2026-02-02T00:00:00Z') }),
      row('z', { arrivedAt: new Date('2026-02-01T00:00:00Z') }),
      row('y', { arrivedAt: new Date('2026-02-01T00:00:00Z') }),
    ];

    expect(sorted(rows, 'templateName', 'ASC')).toEqual(['y', 'z', 'late']);
    expect(sorted(rows, 'templateName', 'DESC')).toEqual(['y', 'z', 'late']);
  });

  it('compares numbers inside text as numbers', (): void => {
    const rows = [
      row('ten', { caseTitle: 'PO-10' }),
      row('two', { caseTitle: 'PO-2' }),
    ];

    expect(sorted(rows, 'caseTitle', 'ASC')).toEqual(['two', 'ten']);
  });

  it('orders times by instant', (): void => {
    const rows = [
      row('b', { submittedAt: new Date('2026-01-02T00:00:00Z') }),
      row('a', { submittedAt: new Date('2026-01-01T00:00:00Z') }),
    ];

    expect(sorted(rows, 'submittedAt', 'ASC')).toEqual(['a', 'b']);
    expect(sorted(rows, 'submittedAt', 'DESC')).toEqual(['b', 'a']);
  });
});

describe('sliceInboxTaskPage', () => {
  const items = Array.from({ length: 45 }, (_, index): number => index);

  it('continues the second page where the first ended', (): void => {
    expect(sliceInboxTaskPage(items, 1, 10)).toEqual(items.slice(0, 10));
    expect(sliceInboxTaskPage(items, 2, 10)).toEqual(items.slice(10, 20));
  });

  it('takes the first 20 when nothing usable is given', (): void => {
    expect(sliceInboxTaskPage(items, null, undefined)).toEqual(
      items.slice(0, 20),
    );
    expect(sliceInboxTaskPage(items, 0, -1)).toEqual(items.slice(0, 20));
  });

  it('never takes more than 100', (): void => {
    expect(
      sliceInboxTaskPage(
        Array.from({ length: 150 }, (): number => 1),
        1,
        1000,
      ),
    ).toHaveLength(100);
  });
});

describe('assertWithinInboxHostColumnLimit', () => {
  it('lets exactly the limit through', (): void => {
    expect(BPM_INBOX_HOST_COLUMN_ROW_LIMIT).toBe(2000);
    expect((): void => assertWithinInboxHostColumnLimit(2000)).not.toThrow();
  });

  it('refuses one more, with its own code', (): void => {
    expect((): void => assertWithinInboxHostColumnLimit(2001)).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({
          code: 'BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED',
          statusCode: 400,
        }),
      }),
    );
  });
});
