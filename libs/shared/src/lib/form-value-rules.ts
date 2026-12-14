/**
 * The value checks of the declarative date rules — `TableFieldDefinition
 * .noOverlap`, `DateFieldDefinition.after` and `DateFieldDefinition.earliest`.
 * Pure and shared: the form renderer and the engine run these same functions,
 * so a value the filler may send is one the server takes. Each returns a
 * neutral result (which row, which limit); the caller words it as a screen
 * message or a `FormDataIssue`.
 *
 * Imports from `./form` are types only: `form.ts` re-exports this file, and a
 * runtime import back would be a cycle.
 */
import type {
  DateAfterDefinition,
  DateEarliestDefinition,
  TableColumnDefinition,
  TableNoOverlapDefinition,
} from './form';

type DateRuleFieldType = 'date' | 'datetime';

const DATE_VALUE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;
// `YYYY-MM-DDTHH:mm`, optional seconds and fraction, then `Z` or an offset: a
// stamp without either would be read in the zone of whoever runs the check.
const DATETIME_VALUE_PATTERN =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-](\d{2}):?(\d{2}))$/u;

export function isFormDateRuleFieldType(
  type: unknown,
): type is DateRuleFieldType {
  return type === 'date' || type === 'datetime';
}

/** The `YYYY-MM-DD` of an existing calendar day as UTC midnight, else `null`. */
function readCalendarDayTime(value: string): number | null {
  const matched = DATE_VALUE_PATTERN.exec(value);

  if (matched === null) {
    return null;
  }

  const [year, month, day] = [matched[1], matched[2], matched[3]].map(Number);
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? time
    : null;
}

/**
 * The instant of a standard `datetime` value, else `null`. Standard is ISO 8601
 * with a `Z` or an offset, a four-digit year from 1000, a calendar day that
 * exists and a clock time that exists. `Date.parse` alone would take much
 * more (`2026-02-30` rolls into March, a stamp without a zone is local time).
 */
function readStandardDatetimeTime(value: string): number | null {
  const matched = DATETIME_VALUE_PATTERN.exec(value);

  if (matched === null) {
    return null;
  }

  const [, day, hour, minute, second, offsetHour, offsetMinute] = matched;

  if (
    readCalendarDayTime(day) === null ||
    Number(day.slice(0, 4)) < 1000 ||
    Number(hour) > 23 ||
    Number(minute) > 59 ||
    Number(second ?? 0) > 59 ||
    Number(offsetHour ?? 0) > 23 ||
    Number(offsetMinute ?? 0) > 59
  ) {
    return null;
  }

  const time = Date.parse(value);

  return Number.isFinite(time) ? time : null;
}

/**
 * A stored date value as epoch milliseconds so two can be compared: a `date`
 * is its calendar day at UTC midnight, a `datetime` the instant of its ISO
 * string. `null` for an empty value or one that is not in the standard format
 * ({@link isFormDateRuleValueMalformed}), which no rule compares.
 */
export function readFormDateRuleTime(
  type: DateRuleFieldType,
  value: unknown,
): number | null {
  if (typeof value !== 'string') {
    return null;
  }

  return type === 'date'
    ? readCalendarDayTime(value)
    : readStandardDatetimeTime(value);
}

/**
 * Whether a date field's value is there but not in the standard format
 * (`YYYY-MM-DD` for a `date`; for a `datetime` ISO 8601 with `Z` or an
 * offset). An empty value (`undefined`, `null`, `''`) is not malformed: whether
 * it may be empty is the required check's business. The renderer only writes
 * the standard format, so a malformed value comes from a caller that writes the
 * form data itself, and the date rules cannot read it.
 */
export function isFormDateRuleValueMalformed(
  type: DateRuleFieldType,
  value: unknown,
): boolean {
  return (
    value !== undefined &&
    value !== null &&
    value !== '' &&
    readFormDateRuleTime(type, value) === null
  );
}

/** What the format of a date field's value must be, worded as a sentence ending. */
export function readFormDateRuleFormatText(type: DateRuleFieldType): string {
  return type === 'date'
    ? '必須是 YYYY-MM-DD 格式的日期'
    : '必須是含時區的 ISO 8601 日期時間（例如 2026-01-01T09:00:00+08:00）';
}

/**
 * The keys, among `siblings` (the top-level fields of a form, or the columns
 * of one table), of the date fields that take part in a date rule: one with an
 * `after` or `earliest`, one an `after` names, and, for a table, the start and
 * end columns of its `noOverlap`. Only these have their value format checked:
 * a date field no rule reads keeps whatever it holds.
 */
export function readFormDateRuleParticipantKeys(
  siblings: readonly {
    readonly after?: Pick<DateAfterDefinition, 'fieldKey'>;
    readonly earliest?: unknown;
    readonly fieldKey: string;
    readonly type: string;
  }[],
  noOverlap?: Pick<TableNoOverlapDefinition, 'endColumnKey' | 'startColumnKey'>,
): ReadonlySet<string> {
  const dateSiblings = siblings.filter((sibling) =>
    isFormDateRuleFieldType(sibling.type),
  );
  const ruleKeys = new Set(
    dateSiblings.flatMap((sibling): readonly string[] => [
      ...(sibling.after !== undefined || sibling.earliest !== undefined
        ? [sibling.fieldKey]
        : []),
      ...(sibling.after === undefined ? [] : [sibling.after.fieldKey]),
    ]),
  );

  if (noOverlap !== undefined) {
    ruleKeys.add(noOverlap.startColumnKey);
    ruleKeys.add(noOverlap.endColumnKey);
  }

  return new Set(
    dateSiblings
      .map((sibling) => sibling.fieldKey)
      .filter((fieldKey) => ruleKeys.has(fieldKey)),
  );
}

// ── noOverlap ───────────────────────────────────────────────────────────────

/** One refused row: it overlaps the first other row of its group. 0-based. */
export interface TableRowOverlap {
  readonly overlapsRowIndex: number;
  readonly rowIndex: number;
}

interface TableRowInterval {
  readonly endTime: number;
  readonly groupKey: string;
  readonly rowIndex: number;
  readonly startTime: number;
}

function readOwnCell(row: unknown, columnKey: string): unknown {
  return typeof row === 'object' &&
    row !== null &&
    Object.prototype.hasOwnProperty.call(row, columnKey)
    ? (row as Readonly<Record<string, unknown>>)[columnKey]
    : undefined;
}

/**
 * A group cell as a comparable string: text trimmed, anything else written out
 * the same way each time. `null` for an empty cell, which keeps the row out of
 * the comparison — nobody to compare it with.
 */
function readGroupCellKey(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();

    return trimmed === '' ? null : trimmed;
  }

  if (Array.isArray(value) && value.length === 0) {
    return null;
  }

  return JSON.stringify(value);
}

function readTableRowInterval(
  rule: TableNoOverlapDefinition,
  type: DateRuleFieldType,
  row: unknown,
  rowIndex: number,
): TableRowInterval | null {
  const startTime = readFormDateRuleTime(
    type,
    readOwnCell(row, rule.startColumnKey),
  );
  const endTime = readFormDateRuleTime(
    type,
    readOwnCell(row, rule.endColumnKey),
  );

  if (
    startTime === null ||
    endTime === null ||
    (type === 'datetime' ? endTime <= startTime : endTime < startTime)
  ) {
    return null;
  }

  const groupCells = rule.groupColumnKeys.map((columnKey) =>
    readGroupCellKey(readOwnCell(row, columnKey)),
  );

  return groupCells.some((cell) => cell === null)
    ? null
    : { endTime, groupKey: JSON.stringify(groupCells), rowIndex, startTime };
}

function readColumnType(
  columns: readonly TableColumnDefinition[],
  columnKey: string,
): DateRuleFieldType | null {
  const column = columns.find((candidate) => candidate.fieldKey === columnKey);

  return column !== undefined && isFormDateRuleFieldType(column.type)
    ? column.type
    : null;
}

/**
 * The rows of a table that overlap another row of the same group, under the
 * table's `noOverlap` rule. A datetime interval is half-open, so one that ends
 * when the next begins is fine; a date interval counts whole days, so two rows
 * on the same day overlap. Each refused row names the first other row (lowest
 * index) it overlaps, so a pair is reported from both sides, once each. A row
 * with an empty group cell, a missing or unreadable start or end, or an
 * interval that runs backwards is left out. A table without the rule, one whose
 * start and end columns are not of one date type, and a value that is not a
 * list of rows give nothing — the schema lint is what refuses a bad rule.
 */
export function findTableRowOverlaps(
  table: {
    readonly columns: readonly TableColumnDefinition[];
    readonly noOverlap?: TableNoOverlapDefinition;
  },
  rows: unknown,
): readonly TableRowOverlap[] {
  const rule = table.noOverlap;

  if (rule === undefined || !Array.isArray(rows)) {
    return [];
  }

  const type = readColumnType(table.columns, rule.startColumnKey);

  if (
    type === null ||
    readColumnType(table.columns, rule.endColumnKey) !== type
  ) {
    return [];
  }

  const intervals = rows.flatMap((row, index): readonly TableRowInterval[] => {
    const interval = readTableRowInterval(rule, type, row, index);

    return interval === null ? [] : [interval];
  });
  const overlaps = (
    left: TableRowInterval,
    right: TableRowInterval,
  ): boolean =>
    type === 'datetime'
      ? left.startTime < right.endTime && right.startTime < left.endTime
      : left.startTime <= right.endTime && right.startTime <= left.endTime;

  return intervals.flatMap((interval): readonly TableRowOverlap[] => {
    const other = intervals.find(
      (candidate) =>
        candidate.rowIndex !== interval.rowIndex &&
        candidate.groupKey === interval.groupKey &&
        overlaps(interval, candidate),
    );

    return other === undefined
      ? []
      : [{ overlapsRowIndex: other.rowIndex, rowIndex: interval.rowIndex }];
  });
}

// ── after ───────────────────────────────────────────────────────────────────

/**
 * Whether `value` breaks its field's `after` rule against `otherValue`, the
 * value of the field it must come after: strictly later by default, not
 * earlier with `allowEqual`. A `datetime` is compared as instants, a `date` by
 * calendar day. Either side empty or unreadable is not a violation.
 */
export function isDateAfterViolated(
  field: {
    readonly after?: Pick<DateAfterDefinition, 'allowEqual'>;
    readonly type: DateRuleFieldType;
  },
  value: unknown,
  otherValue: unknown,
): boolean {
  if (field.after === undefined) {
    return false;
  }

  const time = readFormDateRuleTime(field.type, value);
  const otherTime = readFormDateRuleTime(field.type, otherValue);

  if (time === null || otherTime === null) {
    return false;
  }

  return field.after.allowEqual === true ? time < otherTime : time <= otherTime;
}

// ── earliest ────────────────────────────────────────────────────────────────

/** Where the organization's calendar day of an instant falls. */
export interface FormDateRuleClock {
  /** Today as the organization sees it, `YYYY-MM-DD`. */
  readonly today: string;
  /** IANA time zone the organization's days are counted in. */
  readonly timeZone: string;
}

function formatUtcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** The most months back an `earliest` may reach (100 years). */
export const FORM_DATE_EARLIEST_MAX_MONTHS_AGO = 1200;

/** The most days back an `earliest` may reach (100 years). */
export const FORM_DATE_EARLIEST_MAX_DAYS_AGO = 36_500;

function isEarliestSpan(value: unknown): value is number | undefined {
  return (
    value === undefined || (typeof value === 'number' && Number.isFinite(value))
  );
}

/**
 * `today` minus `monthsAgo` months, then minus `daysAgo` days. Months are
 * subtracted on the calendar: a day that does not exist in the month reached
 * falls back to that month's last day (12-31 minus 2 months is 10-31, 05-31
 * minus 3 months is 02-28, or 02-29 in a leap year). `null` when `today` is not
 * a calendar day, and also when the span is not a number or reaches before the
 * year 1000: a limit that cannot be named means no limit, never an error, so a
 * form saved with a span the lint would refuse today cannot fail a submit.
 */
export function readEarliestAllowedDate(
  earliest: Pick<DateEarliestDefinition, 'daysAgo' | 'monthsAgo'>,
  today: string,
): string | null {
  const todayTime = readCalendarDayTime(today);

  if (
    todayTime === null ||
    !isEarliestSpan(earliest.monthsAgo) ||
    !isEarliestSpan(earliest.daysAgo)
  ) {
    return null;
  }

  const base = new Date(todayTime);
  const monthIndex = base.getUTCFullYear() * 12 + base.getUTCMonth();
  const targetIndex = monthIndex - (earliest.monthsAgo ?? 0);
  const targetYear = Math.floor(targetIndex / 12);
  const targetMonth = targetIndex - targetYear * 12;
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0),
  ).getUTCDate();
  const monthsBack = Date.UTC(
    targetYear,
    targetMonth,
    Math.min(base.getUTCDate(), lastDay),
  );
  const limitTime = monthsBack - (earliest.daysAgo ?? 0) * 86_400_000;

  // Out of range for a `Date` (NaN), or before year 1000, where the ISO text
  // is no longer four digits and the limit is not worth naming.
  return Number.isFinite(limitTime) &&
    new Date(limitTime).getUTCFullYear() >= 1000
    ? formatUtcDay(limitTime)
    : null;
}

/**
 * The calendar parts of `time` in `timeZone`, or `null` for a time zone `Intl`
 * does not know (it would throw `RangeError` on the submit path otherwise).
 */
function readDayParts(
  time: number,
  timeZone: string,
): readonly Intl.DateTimeFormatPart[] | null {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      day: '2-digit',
      month: '2-digit',
      timeZone,
      year: 'numeric',
    }).formatToParts(new Date(time));
  } catch {
    return null;
  }
}

/**
 * The `YYYY-MM-DD` a stored date value falls on: a `date` as it is, a
 * `datetime` as the calendar day of that instant in `timeZone`. `null` for an
 * empty or unreadable value, or a `timeZone` `Intl` does not know.
 */
export function readFormDateRuleDay(
  type: DateRuleFieldType,
  value: unknown,
  timeZone: string,
): string | null {
  const time = readFormDateRuleTime(type, value);

  if (time === null) {
    return null;
  }

  if (type === 'date') {
    return formatUtcDay(time);
  }

  const parts = readDayParts(time, timeZone);

  if (parts === null) {
    return null;
  }

  const byType = new Map(
    parts.map((part): readonly [string, string] => [part.type, part.value]),
  );

  return `${byType.get('year')}-${byType.get('month')}-${byType.get('day')}`;
}

/**
 * The earliest day the field's `earliest` rule lets `value` fall on when it
 * breaks the rule (`YYYY-MM-DD`), else `null`. The value's day is compared with
 * `clock.today` minus the rule; a day equal to the limit is allowed. The clock
 * is a parameter, not read here, so the same check runs on the server and in
 * the browser and can be tested at any date. `null` for a field without the
 * rule, an empty or unreadable value, or a `today` that is not a calendar day.
 */
export function readDateEarliestViolation(
  field: {
    readonly earliest?: Pick<DateEarliestDefinition, 'daysAgo' | 'monthsAgo'>;
    readonly type: DateRuleFieldType;
  },
  value: unknown,
  clock: FormDateRuleClock,
): string | null {
  if (field.earliest === undefined) {
    return null;
  }

  const limit = readEarliestAllowedDate(field.earliest, clock.today);
  const day = readFormDateRuleDay(field.type, value, clock.timeZone);

  // `YYYY-MM-DD` strings compare in calendar order.
  return limit !== null && day !== null && day < limit ? limit : null;
}
