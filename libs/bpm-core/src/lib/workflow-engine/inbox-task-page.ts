/**
 * The rules of the inbox page that need no database: what a sort or a filter
 * may name, how rows are matched and ordered, and how a page is cut.
 */
import { BadRequestException } from '@nestjs/common';
import {
  INBOX_HOST_COLUMN_LIMIT_ERROR_CODE,
  INBOX_TASK_BUILT_IN_FIELDS,
  InboxTaskBuiltInField,
  InboxTaskColumnType,
  isCanonicalDate,
} from '@rytass/bpm-core-shared';
import { formatDateOnlyInTimeZone } from '../organization/organization-time-zone';

/**
 * The most rows a sort or a search on a host column resolves in one request.
 * Above it the request is refused rather than cut short, which would hide the
 * oldest tasks. Built-in columns have no such limit.
 */
export const BPM_INBOX_HOST_COLUMN_ROW_LIMIT = 2000;

/**
 * How much one request may send. The input types declare the same lengths, but
 * their decorators do not run on a nullable argument, so they are checked here.
 */
export const INBOX_TASK_MAX_CONDITIONS = 20;
export const INBOX_TASK_MAX_FIELD_LENGTH = 200;
export const INBOX_TASK_MAX_CONTAINS_LENGTH = 500;
export const INBOX_TASK_MAX_DAY_LENGTH = 10;

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/** One open task, as far as filtering and ordering read it. */
export interface InboxTaskPageRow {
  readonly arrivedAt: Date;
  /** The instance id. */
  readonly caseNumber: string;
  readonly caseTitle: string | null;
  readonly createdAt: Date;
  /** Only the values the host answered; a missing key is an empty value. */
  readonly hostValues: ReadonlyMap<string, string>;
  readonly initiatorName: string | null;
  readonly submittedAt: Date;
  readonly taskId: string;
  readonly templateName: string | null;
}

export interface InboxTaskPageColumn {
  readonly key: string;
  readonly type: InboxTaskColumnType;
}

export type InboxTaskPageField =
  | {
      readonly key: InboxTaskBuiltInField;
      readonly source: 'BUILT_IN';
      readonly type: InboxTaskColumnType;
    }
  | {
      readonly key: string;
      readonly source: 'HOST';
      readonly type: InboxTaskColumnType;
    };

export type InboxTaskPageCondition =
  | {
      readonly field: InboxTaskPageField;
      /** Lower case, trimmed, never empty. */
      readonly contains: string;
    }
  | {
      readonly field: InboxTaskPageField;
      /** `YYYY-MM-DD`, or `null` for an open end. */
      readonly from: string | null;
      readonly to: string | null;
    };

export interface InboxTaskPageSort {
  readonly direction: 'ASC' | 'DESC';
  readonly field: InboxTaskPageField;
}

export interface InboxTaskPageQuery {
  readonly conditions: readonly InboxTaskPageCondition[];
  readonly sort: InboxTaskPageSort | null;
}

export interface InboxTaskPageSortArgs {
  /** `DESC` for descending; anything else is ascending. */
  readonly direction?: string | null;
  readonly field: string;
}

export interface InboxTaskPageFilterArgs {
  readonly contains?: string | null;
  readonly field: string;
  readonly from?: string | null;
  readonly to?: string | null;
}

export function isInboxTaskBuiltInField(
  key: string,
): key is InboxTaskBuiltInField {
  return Object.prototype.hasOwnProperty.call(INBOX_TASK_BUILT_IN_FIELDS, key);
}

function assertLength(
  value: string | null | undefined,
  limit: number,
  name: string,
): void {
  if (value && value.length > limit) {
    throw new BadRequestException(
      `inbox ${name} takes at most ${limit} characters`,
    );
  }
}

function readField(
  key: string,
  hostColumns: readonly InboxTaskPageColumn[],
): InboxTaskPageField {
  assertLength(key, INBOX_TASK_MAX_FIELD_LENGTH, 'field');

  if (isInboxTaskBuiltInField(key)) {
    return { key, source: 'BUILT_IN', type: INBOX_TASK_BUILT_IN_FIELDS[key] };
  }

  const column = hostColumns.find((item): boolean => item.key === key);

  if (!column) {
    throw new BadRequestException(`unknown inbox field: ${key}`);
  }

  return { key, source: 'HOST', type: column.type };
}

function readDay(value: string, field: string): string | null {
  if (!value) {
    return null;
  }

  if (!isCanonicalDate(value)) {
    throw new BadRequestException(
      `inbox field ${field} takes dates as YYYY-MM-DD`,
    );
  }

  return value;
}

/** A condition with nothing to match reads as `null` and filters nothing. */
function readCondition(
  filter: InboxTaskPageFilterArgs,
  hostColumns: readonly InboxTaskPageColumn[],
): InboxTaskPageCondition | null {
  const field = readField(filter.field, hostColumns);

  assertLength(filter.contains, INBOX_TASK_MAX_CONTAINS_LENGTH, 'contains');
  assertLength(filter.from, INBOX_TASK_MAX_DAY_LENGTH, 'from');
  assertLength(filter.to, INBOX_TASK_MAX_DAY_LENGTH, 'to');

  const contains = filter.contains?.trim() ?? '';
  const from = filter.from?.trim() ?? '';
  const to = filter.to?.trim() ?? '';

  if (field.type === 'TEXT') {
    if (from || to) {
      throw new BadRequestException(
        `inbox field ${field.key} is searched with contains, not from / to`,
      );
    }

    return contains ? { contains: contains.toLocaleLowerCase(), field } : null;
  }

  if (contains) {
    throw new BadRequestException(
      `inbox field ${field.key} is searched with from / to, not contains`,
    );
  }

  const fromDay = readDay(from, field.key);
  const toDay = readDay(to, field.key);

  if (fromDay !== null && toDay !== null && fromDay > toDay) {
    throw new BadRequestException(
      `inbox field ${field.key} has a range that ends before it starts`,
    );
  }

  return fromDay === null && toDay === null
    ? null
    : { field, from: fromDay, to: toDay };
}

/**
 * Reads the arguments of one request. Throws a 400 for more conditions or
 * longer text than a request may send, a field neither built in nor declared
 * by the host, a search that does not fit the field's type, a date that is not
 * a real `YYYY-MM-DD` day, and a reversed range.
 */
export function parseInboxTaskPageQuery(
  sort: InboxTaskPageSortArgs | null | undefined,
  filters: readonly InboxTaskPageFilterArgs[] | null | undefined,
  hostColumns: readonly InboxTaskPageColumn[],
): InboxTaskPageQuery {
  if (filters && filters.length > INBOX_TASK_MAX_CONDITIONS) {
    throw new BadRequestException(
      `inbox takes at most ${INBOX_TASK_MAX_CONDITIONS} conditions`,
    );
  }

  return {
    conditions: (filters ?? []).flatMap(
      (filter): readonly InboxTaskPageCondition[] => {
        const condition = readCondition(filter, hostColumns);

        return condition ? [condition] : [];
      },
    ),
    sort: sort
      ? {
          direction: sort.direction === 'DESC' ? 'DESC' : 'ASC',
          field: readField(sort.field, hostColumns),
        }
      : null,
  };
}

/** The value of one field on a row; `null` when the row has none. */
function readRowValue(
  row: InboxTaskPageRow,
  field: InboxTaskPageField,
): Date | string | null {
  const value =
    field.source === 'HOST' ? row.hostValues.get(field.key) : row[field.key];

  if (typeof value === 'string') {
    return value.trim() ? value : null;
  }

  return value ?? null;
}

function matchesCondition(
  row: InboxTaskPageRow,
  condition: InboxTaskPageCondition,
  readDay: (value: Date) => string,
): boolean {
  const value = readRowValue(row, condition.field);

  if (value === null) {
    return false;
  }

  if ('contains' in condition) {
    return String(value).toLocaleLowerCase().includes(condition.contains);
  }

  // An instant belongs to the day it falls on in the organization's zone, so a
  // range runs from 00:00 of `from` up to 00:00 of the day after `to`.
  const day = value instanceof Date ? readDay(value) : value;

  return (
    (condition.from === null || day >= condition.from) &&
    (condition.to === null || day <= condition.to)
  );
}

/**
 * The day of an instant in `timeZone`, worked out once however many conditions
 * of a row ask for it.
 */
function createDayReader(timeZone: string): (value: Date) => string {
  const days = new Map<Date, string>();

  return (value: Date): string => {
    const day = days.get(value) ?? formatDateOnlyInTimeZone(value, timeZone);

    days.set(value, day);

    return day;
  };
}

/** The rows every condition matches. A row without the value never matches. */
export function filterInboxTaskRows<Row extends InboxTaskPageRow>(
  rows: readonly Row[],
  conditions: readonly InboxTaskPageCondition[],
  timeZone: string,
): readonly Row[] {
  return conditions.length
    ? rows.filter((row: Row): boolean => {
        const readDay = createDayReader(timeZone);

        return conditions.every((condition): boolean =>
          matchesCondition(row, condition, readDay),
        );
      })
    : rows;
}

function compareIds(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

/**
 * The rows in order, as a new array. Without a sort the newest task is first.
 * With one, empty values come last in either direction, and equal values go by
 * arrival, oldest first. The task id settles what is left, so no row moves
 * between two pages of the same data.
 */
export function sortInboxTaskRows<Row extends InboxTaskPageRow>(
  rows: readonly Row[],
  sort: InboxTaskPageSort | null,
): readonly Row[] {
  if (!sort) {
    return [...rows].sort(
      (left: Row, right: Row): number =>
        right.createdAt.getTime() - left.createdAt.getTime() ||
        compareIds(left.taskId, right.taskId),
    );
  }

  const collator = new Intl.Collator('zh-Hant', { numeric: true });
  const direction = sort.direction === 'DESC' ? -1 : 1;
  const compareValues = (
    left: Date | string | null,
    right: Date | string | null,
  ): number => {
    if (left === null || right === null) {
      return Number(left === null) - Number(right === null);
    }

    return (
      direction *
      (left instanceof Date && right instanceof Date
        ? left.getTime() - right.getTime()
        : collator.compare(String(left), String(right)))
    );
  };

  return [...rows].sort(
    (left: Row, right: Row): number =>
      compareValues(
        readRowValue(left, sort.field),
        readRowValue(right, sort.field),
      ) ||
      left.arrivedAt.getTime() - right.arrivedAt.getTime() ||
      compareIds(left.taskId, right.taskId),
  );
}

/** One page; 20 rows when no size is given, never more than 100. */
export function sliceInboxTaskPage<Item>(
  items: readonly Item[],
  page: number | null | undefined,
  pageSize: number | null | undefined,
): readonly Item[] {
  const size =
    Number.isInteger(pageSize) && Number(pageSize) > 0
      ? Math.min(Number(pageSize), MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;
  const number = Number.isInteger(page) && Number(page) > 0 ? Number(page) : 1;
  const offset = (number - 1) * size;

  return items.slice(offset, offset + size);
}

/** Refuses to resolve host columns for more rows than the limit. */
export function assertWithinInboxHostColumnLimit(rowCount: number): void {
  if (rowCount <= BPM_INBOX_HOST_COLUMN_ROW_LIMIT) {
    return;
  }

  throw new BadRequestException({
    code: INBOX_HOST_COLUMN_LIMIT_ERROR_CODE,
    error: 'Bad Request',
    message: `${INBOX_HOST_COLUMN_LIMIT_ERROR_CODE}: ${rowCount} tasks are too many to sort or search by this column (the limit is ${BPM_INBOX_HOST_COLUMN_ROW_LIMIT}). Narrow the list with another filter first.`,
    statusCode: 400,
  });
}
