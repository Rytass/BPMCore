/**
 * The settings of the pending tab of `InboxView`, and the rules that need no
 * React: what a column is called, what the search bar asks the server, which
 * sorts can be picked, and what a refused request says.
 */
import type {
  InboxTaskFilter,
  InboxTaskSort,
} from '@rytass/bpm-core-client/workflow';
import {
  INBOX_HOST_COLUMN_LIMIT_ERROR_CODE,
  INBOX_TASK_BUILT_IN_FIELDS,
  type InboxTaskBuiltInField,
  type InboxTaskColumnType,
} from '@rytass/bpm-core-shared';
import type { BPMColumnPriority } from '../../lib/responsive';

interface InboxViewColumnLayout {
  /**
   * Pins the column at the left of a table that scrolls sideways; read only
   * with `overflow: 'scroll'`.
   */
  readonly fixed?: 'start';
  /**
   * 1 (default) is always shown; 2 and 3 move into the expanded row when they
   * do not fit. Cards list every column. Not read with `overflow: 'scroll'`.
   */
  readonly priority?: BPMColumnPriority;
  /**
   * Width in px. Without one `caseTitle` takes what is left, or 240 with
   * `overflow: 'scroll'`.
   */
  readonly width?: number;
}

/** What the task itself knows; these cannot be sorted or searched. */
export type InboxViewTaskColumnKey =
  'caseNumber' | 'fill' | 'node' | 'sla' | 'status';

/** One column of the pending list, in display order. */
export type InboxViewColumn = InboxViewColumnLayout &
  Readonly<
    | {
        kind: 'builtIn';
        key: InboxTaskBuiltInField;
        sortable?: boolean;
        title?: string;
      }
    | {
        kind: 'host';
        /** A column key of the host's `BPMInboxColumnProvider`. */
        key: string;
        sortable?: boolean;
        title: string;
        /** `TEXT` when absent. */
        type?: InboxTaskColumnType;
      }
    | {
        kind: 'task';
        key: InboxViewTaskColumnKey;
        title?: string;
      }
  >;

/**
 * One control of the search bar. `TEXT` is a partial match, `DATE` a range of
 * whole days; `type` must be the type of the column on the server.
 */
export interface InboxViewSearchField {
  /** A built-in field code or a host column key. */
  readonly key: string;
  readonly placeholder: string;
  readonly type: InboxTaskColumnType;
}

export interface InboxViewPendingList {
  readonly columns: readonly InboxViewColumn[];
  /**
   * The sort on opening and after clearing; absent is newest task first. Name
   * a built-in column: the server refuses a sort by a host column it cannot
   * read, and the list would then not open at all.
   */
  readonly defaultSort?: InboxTaskSort;
  /**
   * What the table (680px and up) does with columns that do not fit.
   * `collapse` (default) folds them into the expanded row by `priority`.
   * `scroll` keeps every column at its width and scrolls sideways inside the
   * table, with the row actions pinned at the right.
   */
  readonly overflow?: 'collapse' | 'scroll';
  readonly searchFields?: readonly InboxViewSearchField[];
}

/** What one search control holds. */
export interface InboxSearchDraft {
  readonly from: string;
  readonly text: string;
  readonly to: string;
}

export const EMPTY_SEARCH_DRAFT: InboxSearchDraft = {
  from: '',
  text: '',
  to: '',
};

export interface InboxSortOption {
  readonly id: string;
  readonly name: string;
  readonly sort: InboxTaskSort | null;
}

const BUILT_IN_TITLES: Readonly<Record<InboxTaskBuiltInField, string>> = {
  arrivedAt: '到關時間',
  caseTitle: '案件',
  initiatorName: '發起人',
  submittedAt: '發起時間',
  templateName: '範本',
};

const TASK_TITLES: Readonly<Record<InboxViewTaskColumnKey, string>> = {
  caseNumber: '案件編號',
  fill: '補填',
  node: '節點',
  sla: 'SLA',
  status: '狀態',
};

const DIRECTION_NAMES: Readonly<
  Record<InboxTaskColumnType, Readonly<Record<'ASC' | 'DESC', string>>>
> = {
  DATE: { ASC: '舊到新', DESC: '新到舊' },
  TEXT: { ASC: '升冪', DESC: '降冪' },
};

// The two 503 codes are only declared by the server package.
const UNKNOWN_ERROR_MESSAGE =
  '待簽清單暫時無法讀取，請調整搜尋條件或稍後再試。';

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  [INBOX_HOST_COLUMN_LIMIT_ERROR_CODE]:
    '待簽筆數太多，無法直接用這個欄位排序或搜尋，請先用其他條件縮小範圍。',
  BPM_INBOX_HOST_COLUMNS_UNAVAILABLE:
    '部分欄位的資料暫時無法讀取，不能用它排序或搜尋。請改用其他欄位，或稍後再試。',
  BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE:
    '發起人姓名暫時無法讀取，不能用它排序或搜尋。請改用其他欄位，或稍後再試。',
};

export function readInboxColumnTitle(column: InboxViewColumn): string {
  if (column.kind === 'host') {
    return column.title;
  }

  return (
    column.title ??
    (column.kind === 'builtIn'
      ? BUILT_IN_TITLES[column.key]
      : TASK_TITLES[column.key])
  );
}

/** The conditions the search bar stands for; an empty control adds none. */
export function readInboxTaskFilters(
  searchFields: readonly InboxViewSearchField[],
  drafts: Readonly<Record<string, InboxSearchDraft>>,
): readonly InboxTaskFilter[] {
  return searchFields.flatMap((field): readonly InboxTaskFilter[] => {
    const { from, text, to } = drafts[field.key] ?? EMPTY_SEARCH_DRAFT;

    if (field.type === 'TEXT') {
      const contains = text.trim();

      return contains ? [{ contains, field: field.key }] : [];
    }

    return from || to
      ? [
          {
            field: field.key,
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
          },
        ]
      : [];
  });
}

/** The id of the sort option standing for `sort`. */
export function readInboxSortOptionId(sort: InboxTaskSort | null): string {
  return sort ? `${sort.direction ?? 'ASC'}:${sort.field}` : 'DEFAULT';
}

/**
 * Both directions of every sortable column. When the default sort is not one
 * of them, an entry leads back to it.
 */
export function readInboxSortOptions({
  columns,
  defaultSort,
}: InboxViewPendingList): readonly InboxSortOption[] {
  const options = columns.flatMap((column): readonly InboxSortOption[] => {
    if (column.kind === 'task' || !column.sortable) {
      return [];
    }

    const type =
      column.kind === 'host'
        ? (column.type ?? 'TEXT')
        : INBOX_TASK_BUILT_IN_FIELDS[column.key];

    return (['ASC', 'DESC'] as const).map((direction): InboxSortOption => {
      const sort = { direction, field: column.key };

      return {
        id: readInboxSortOptionId(sort),
        name: `${readInboxColumnTitle(column)}（${DIRECTION_NAMES[type][direction]}）`,
        sort,
      };
    });
  });
  const fallback = defaultSort ?? null;

  return options.some(({ id }) => id === readInboxSortOptionId(fallback))
    ? options
    : [
        {
          id: readInboxSortOptionId(fallback),
          name: '預設排序',
          sort: fallback,
        },
        ...options,
      ];
}

/**
 * The sort a header click asks for. `null` is the step after descending: back
 * to the default, or ascending on the default column itself, which would
 * otherwise never leave a descending default.
 */
export function readInboxHeaderSort(
  field: string,
  order: 'ascend' | 'descend' | null,
  defaultSort: InboxTaskSort | undefined,
): InboxTaskSort | null {
  if (order) {
    return { direction: order === 'ascend' ? 'ASC' : 'DESC', field };
  }

  return defaultSort?.field === field
    ? { direction: 'ASC', field }
    : (defaultSort ?? null);
}

/**
 * A refused request in words. Codes and the server's own messages, which are
 * in English, are not shown to people.
 */
export function readInboxErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  const known = Object.entries(ERROR_MESSAGES).find(([code]) =>
    message.startsWith(code),
  );

  return known ? known[1] : UNKNOWN_ERROR_MESSAGE;
}
