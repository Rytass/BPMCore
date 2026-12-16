import { type ReactElement, type ReactNode, useMemo } from 'react';
import { Typography } from '@mezzanine-ui/react';
import type {
  TableColumn,
  TableDataSource,
  TableExpandable,
} from '@mezzanine-ui/core/table';
import { BPM_BREAKPOINTS } from './breakpoints';
import styles from './responsive-columns.module.scss';

/**
 * Column priority. 1 = always shown; 2 and 3 are shown only while they fit
 * the container (priority 2 columns are tried before priority 3 ones).
 */
export type BPMColumnPriority = 1 | 2 | 3;

/** A Mezzanine table column that may carry a `priority` (default 1). */
export type BPMResponsiveColumn<T extends TableDataSource> = TableColumn<T> & {
  readonly priority?: BPMColumnPriority;
};

/**
 * Horizontal space between the page container edge and the table edge (the
 * Section padding, both sides; measured: container 1200px gives a 1168px
 * table). The table can use at most `container width - BPM_TABLE_CHROME_PX`.
 */
export const BPM_TABLE_CHROME_PX = 32;

/** Minimum width the flexible column (no `width`) must be able to keep. */
export const BPM_FLEXIBLE_COLUMN_MIN_PX = 160;

/** Width of the Mezzanine expand button column added by `expandable`. */
export const BPM_EXPAND_COLUMN_PX = 40;

export interface BPMColumnBudgetOptions {
  /** `width` of the table's actions column; 0 or absent when there is none. */
  readonly actionsWidth?: number;
  /** Count the Mezzanine expand column. */
  readonly expandable?: boolean;
}

export interface BPMColumnBudget {
  /** Width left for columns: container width minus chrome. */
  readonly available: number;
  /** Sum of `width` over the fixed-width columns, actions column included. */
  readonly fixedWidth: number;
  /** Number of columns without a `width`. */
  readonly flexibleCount: number;
  /** True when fixed columns plus the flexible minimum fit the available width. */
  readonly fits: boolean;
}

export interface BPMResponsiveColumnsOptions {
  /** `width` of the table's actions column (default 0). */
  readonly actionsWidth?: number;
}

export interface BPMResponsiveColumnsResult<T extends TableDataSource> {
  /** Columns to pass to `<Table columns>`. */
  readonly columns: TableColumn<T>[];
  /** Columns that did not fit. */
  readonly hiddenColumns: readonly BPMResponsiveColumn<T>[];
  /**
   * Pass to `<Table expandable>`: the hidden columns of a row as an expanded
   * row. `undefined` when nothing is hidden.
   */
  readonly expandable: TableExpandable<T> | undefined;
}

function priorityOf<T extends TableDataSource>(
  column: BPMResponsiveColumn<T>,
): BPMColumnPriority {
  return column.priority ?? 1;
}

function stripPriority<T extends TableDataSource>(
  column: BPMResponsiveColumn<T>,
): TableColumn<T> {
  return Object.fromEntries(
    Object.entries(column).filter(([key]) => key !== 'priority'),
  ) as TableColumn<T>;
}

/** If no column is flexible, the first one gives up its width to be. */
function ensureFlexible<T extends TableDataSource>(
  columns: readonly TableColumn<T>[],
): TableColumn<T>[] {
  const hasFlexible = columns.some((column) => column.width === undefined);

  return columns.map((column, index): TableColumn<T> =>
    !hasFlexible && index === 0
      ? ({ ...column, width: undefined } as TableColumn<T>)
      : column,
  );
}

/**
 * Width budget of a column set in a container `containerWidth` wide.
 * `actionsWidth` is the `width` of the table's actions column (0 when there is
 * none). With `expandable`, the expand column is counted too.
 */
export function measureColumnBudget<T extends TableDataSource>(
  columns: readonly TableColumn<T>[],
  containerWidth: number,
  options: BPMColumnBudgetOptions = {},
): BPMColumnBudget {
  const fixedWidth =
    columns.reduce((sum, column) => sum + (column.width ?? 0), 0) +
    (options.actionsWidth ?? 0) +
    (options.expandable ? BPM_EXPAND_COLUMN_PX : 0);
  const flexibleCount = columns.filter(
    (column) => column.width === undefined,
  ).length;
  const available = containerWidth - BPM_TABLE_CHROME_PX;
  const flexibleMin = flexibleCount > 0 ? BPM_FLEXIBLE_COLUMN_MIN_PX : 0;

  return {
    available,
    fits: fixedWidth + flexibleMin <= available,
    fixedWidth,
    flexibleCount,
  };
}

/**
 * Picks the columns shown in a container `containerWidth` wide.
 *
 * - Below the compact breakpoint (680): priority 1 only.
 * - Otherwise priority 1 columns are always shown. Then every priority 2
 *   column, then every priority 3 column, each in its original order, is added
 *   one by one while "fixed widths + actions + 160 for the flexible column +
 *   32 chrome" stays within `containerWidth`. A column that does not fit is
 *   hidden; later (narrower) ones may still be added.
 * - While anything is hidden the 40px expand column is part of the budget; if
 *   every column fits without it, all columns are shown and there is no
 *   expand column.
 *
 * Order is kept. If no shown column is flexible, the first loses its width.
 */
export function selectResponsiveColumns<T extends TableDataSource>(
  columns: readonly BPMResponsiveColumn<T>[],
  containerWidth: number,
  options: BPMResponsiveColumnsOptions = {},
): {
  readonly hidden: readonly BPMResponsiveColumn<T>[];
  readonly visible: TableColumn<T>[];
} {
  const actionsWidth = options.actionsWidth ?? 0;
  const fits = (
    chosen: readonly BPMResponsiveColumn<T>[],
    expandable: boolean,
  ): boolean =>
    measureColumnBudget(
      ensureFlexible(chosen.map(stripPriority)),
      containerWidth,
      { actionsWidth, expandable },
    ).fits;
  const base = columns.filter((column) => priorityOf(column) === 1);
  const candidates = ([2, 3] as const).flatMap((priority) =>
    columns.filter((column) => priorityOf(column) === priority),
  );
  const chosen = candidates.reduce<readonly BPMResponsiveColumn<T>[]>(
    (current, column) => {
      const next = columns.filter(
        (item) => item === column || current.includes(item),
      );

      return fits(next, true) ? next : current;
    },
    base,
  );
  const shownColumns: readonly BPMResponsiveColumn<T>[] =
    containerWidth < BPM_BREAKPOINTS.compact
      ? base
      : fits(columns, false)
        ? columns
        : chosen;

  return {
    hidden: columns.filter((column) => !shownColumns.includes(column)),
    visible: ensureFlexible(shownColumns.map(stripPriority)),
  };
}

function readCell<T extends TableDataSource>(
  column: BPMResponsiveColumn<T>,
  record: T,
  index: number,
): ReactNode {
  if (column.render) return column.render(record, index);
  if (column.dataIndex === undefined) return null;

  const value = (record as Record<string, unknown>)[column.dataIndex];

  return value === undefined || value === null ? '-' : String(value);
}

function renderHiddenColumns<T extends TableDataSource>(
  hidden: readonly BPMResponsiveColumn<T>[],
  record: T,
): ReactElement {
  return (
    <div className={styles.hiddenColumns}>
      {hidden.map((column): ReactElement => (
        <div className={styles.hiddenColumn} key={column.key}>
          <Typography color="text-neutral" component="span" variant="caption">
            {column.title}
          </Typography>
          <Typography
            className={styles.hiddenColumnValue}
            component="span"
            variant="body"
          >
            {readCell(column, record, 0)}
          </Typography>
        </div>
      ))}
    </div>
  );
}

/**
 * Picks the table columns for the container width (`useContainerWidth`). Mark
 * columns with `priority` (1 default, 2, 3); the rule is on
 * {@link selectResponsiveColumns}: priority 1 always, then priority 2 and 3
 * columns as long as they fit, none of them below 680px. Columns that do not
 * fit come back in `hiddenColumns` and as an `expandable` that shows them in
 * the row's expanded area (Mezzanine Table `expandable`), so narrowing the
 * page never loses data.
 *
 * Keep one column without a `width` (it absorbs the leftover space).
 *
 * @param columns Columns of one table, in display order, each with an optional `priority`.
 * @param containerWidth Content width of the page container in CSS px.
 * @param options `actionsWidth`: the table's actions column width.
 */
export function useResponsiveColumns<T extends TableDataSource>(
  columns: readonly BPMResponsiveColumn<T>[],
  containerWidth: number,
  options: BPMResponsiveColumnsOptions = {},
): BPMResponsiveColumnsResult<T> {
  const actionsWidth = options.actionsWidth ?? 0;

  return useMemo((): BPMResponsiveColumnsResult<T> => {
    const { hidden, visible } = selectResponsiveColumns(
      columns,
      containerWidth,
      { actionsWidth },
    );

    return {
      columns: visible,
      expandable:
        hidden.length === 0
          ? undefined
          : {
              expandedRowRender: (record: T): ReactNode =>
                renderHiddenColumns(hidden, record),
            },
      hiddenColumns: hidden,
    };
  }, [actionsWidth, columns, containerWidth]);
}
