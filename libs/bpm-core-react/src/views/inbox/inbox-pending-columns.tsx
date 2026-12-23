/** The table and card columns of a configured pending list. */
import type { ReactElement } from 'react';
import { Typography } from '@mezzanine-ui/react';
import type {
  InboxTaskPageItem,
  InboxTaskSort,
} from '@rytass/bpm-core-client/workflow';
import type { InboxTaskBuiltInField } from '@rytass/bpm-core-shared';
import { formatCaseNumber } from '../../lib/format-case-number';
import { formatDateTime } from '../../lib/format-date-time';
import type { BPMResponsiveColumn } from '../../lib/responsive';
import {
  readInboxColumnTitle,
  readInboxHeaderSort,
  type InboxViewColumn,
  type InboxViewPendingList,
  type InboxViewTaskColumnKey,
} from './inbox-pending-list';
import {
  readInboxTaskRow,
  renderFillCell,
  renderSlaCell,
  type InboxTaskRow,
} from './inbox-task-row';

export type InboxPendingRow = InboxTaskRow &
  Readonly<{
    arrivedAt: string;
    hostValues: ReadonlyMap<string, string | null>;
    initiatorName: string | null;
    submittedAt: string;
    templateName: string | null;
  }>;

type Column = BPMResponsiveColumn<InboxPendingRow>;

const BUILT_IN_WIDTHS: Readonly<
  Record<InboxTaskBuiltInField, number | undefined>
> = {
  arrivedAt: 180,
  caseNumber: 120,
  caseTitle: undefined,
  initiatorName: 120,
  submittedAt: 180,
  templateName: 180,
};

/** A table that scrolls has no leftover width for a column to take. */
const SCROLLING_CASE_TITLE_WIDTH = 240;

const TASK_WIDTHS: Readonly<Record<InboxViewTaskColumnKey, number>> = {
  fill: 120,
  node: 180,
  sla: 180,
  status: 120,
};

const HOST_WIDTH = 160;

export function readInboxPendingRow(item: InboxTaskPageItem): InboxPendingRow {
  return {
    ...readInboxTaskRow(item.task, item.caseTitle),
    arrivedAt: item.arrivedAt,
    hostValues: new Map(item.hostColumns.map(({ key, value }) => [key, value])),
    initiatorName: item.initiatorName,
    submittedAt: item.submittedAt,
    templateName: item.templateName,
  };
}

/** An empty value is shown the way every other BPM list shows one. */
function renderText(value: string | null | undefined): ReactElement {
  return (
    <Typography component="span" variant="body">
      {value?.trim() ? value : '-'}
    </Typography>
  );
}

function readCell(
  column: InboxViewColumn,
): Pick<Column, 'dataIndex' | 'render'> {
  if (column.kind === 'host') {
    return {
      render: (record: InboxPendingRow): ReactElement =>
        renderText(record.hostValues.get(column.key)),
    };
  }

  if (column.kind === 'task') {
    const renderers: Readonly<
      Record<
        InboxViewTaskColumnKey,
        (record: InboxPendingRow) => ReactElement | null
      >
    > = {
      fill: renderFillCell,
      node: (record) => renderText(record.nodeText),
      sla: renderSlaCell,
      status: (record) => renderText(record.statusLabel),
    };

    return { render: renderers[column.key] };
  }

  const { key } = column;

  // No renderer on the case title: a card only takes its title from plain text.
  if (key === 'caseTitle') {
    return { dataIndex: 'caseTitle' };
  }

  if (key === 'caseNumber') {
    return {
      render: (record: InboxPendingRow): ReactElement =>
        renderText(formatCaseNumber(record.instanceId)),
    };
  }

  return {
    render: (record: InboxPendingRow): ReactElement =>
      renderText(
        key === 'arrivedAt' || key === 'submittedAt'
          ? formatDateTime(record[key])
          : record[key],
      ),
  };
}

/**
 * The columns as configured, a header click reported through `onSort`. The
 * table key says where a column comes from, so a host key cannot clash with a
 * task column of the same name.
 */
export function readInboxTableColumns({
  columns,
  defaultSort,
  onSort,
  overflow,
  sort,
}: {
  readonly columns: readonly InboxViewColumn[];
  readonly defaultSort: InboxTaskSort | undefined;
  readonly onSort: (sort: InboxTaskSort | null) => void;
  readonly overflow: InboxViewPendingList['overflow'];
  readonly sort: InboxTaskSort | null;
}): readonly Column[] {
  const scrolls = overflow === 'scroll';

  return columns.map((column): Column => {
    const sortable = column.kind !== 'task' && column.sortable === true;
    const width =
      column.width ??
      (column.kind === 'builtIn'
        ? (BUILT_IN_WIDTHS[column.key] ??
          (scrolls ? SCROLLING_CASE_TITLE_WIDTH : undefined))
        : column.kind === 'task'
          ? TASK_WIDTHS[column.key]
          : HOST_WIDTH);
    const sortOrder =
      sort?.field !== column.key
        ? null
        : sort.direction === 'DESC'
          ? 'descend'
          : 'ascend';

    return {
      ...readCell(column),
      key:
        column.kind === 'builtIn' ? column.key : `${column.kind}:${column.key}`,
      title: readInboxColumnTitle(column),
      ...(width === undefined ? {} : { width }),
      // Columns fold by priority or are pinned where they scroll, never both.
      ...(scrolls
        ? column.fixed === undefined
          ? {}
          : { fixed: column.fixed }
        : column.priority === undefined
          ? {}
          : { priority: column.priority }),
      ...(sortable
        ? {
            onSort: (_key: string, order: 'ascend' | 'descend' | null): void =>
              onSort(readInboxHeaderSort(column.key, order, defaultSort)),
            sortOrder,
          }
        : {}),
    } as Column;
  });
}

/**
 * The columns of the card list: the case title first, because a card takes its
 * title from the first column, then every configured column.
 */
export function readInboxCardColumns(
  columns: readonly InboxViewColumn[],
  tableColumns: readonly Column[],
): readonly Column[] {
  const titleIndex = columns.findIndex(
    (column): boolean =>
      column.kind === 'builtIn' && column.key === 'caseTitle',
  );
  const title: Column = tableColumns[titleIndex] ?? {
    dataIndex: 'caseTitle',
    key: 'caseTitle',
    title: '案件',
  };

  return [
    title,
    ...tableColumns.filter((_column, index): boolean => index !== titleIndex),
  ];
}
