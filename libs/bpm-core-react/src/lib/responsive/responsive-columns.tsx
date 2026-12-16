import { type ReactElement, type ReactNode, useMemo } from 'react';
import { Typography } from '@mezzanine-ui/react';
import type {
  TableColumn,
  TableDataSource,
  TableExpandable,
} from '@mezzanine-ui/core/table';
import { BPM_BREAKPOINTS, type BPMTier } from './breakpoints';
import styles from './responsive-columns.module.scss';

/**
 * Column priority. 1 = always shown, 2 = shown from the regular tier up,
 * 3 = shown only in the wide tier.
 */
export type BPMColumnPriority = 1 | 2 | 3;

/** A Mezzanine table column that may carry a `priority` (default 1). */
export type BPMResponsiveColumn<T extends TableDataSource> = TableColumn<T> & {
  readonly priority?: BPMColumnPriority;
};

/**
 * Highest priority shown in each tier:
 *
 * | tier    | container width | shown       |
 * | ------- | --------------- | ----------- |
 * | wide    | >= 1440         | 1, 2 and 3  |
 * | regular | 1080 - 1439     | 1 and 2     |
 * | medium  | 680 - 1079      | 1           |
 * | compact | < 680           | 1           |
 *
 * Compact shows the same columns as medium; the card style list for phones is
 * the P2 pass. The hidden columns stay reachable from the row's expand button.
 */
export const BPM_MAX_COLUMN_PRIORITY: Readonly<
  Record<BPMTier, BPMColumnPriority>
> = {
  compact: 1,
  medium: 1,
  regular: 2,
  wide: 3,
};

/**
 * Horizontal space between the page container edge and the table edge (the
 * Section padding, both sides; measured: container 1200px gives a 1168px table). The table can use at most
 * `lowerBound(tier) - BPM_TABLE_CHROME_PX`.
 */
export const BPM_TABLE_CHROME_PX = 32;

/** Minimum width the one flexible column (no `width`) must be able to keep. */
export const BPM_FLEXIBLE_COLUMN_MIN_PX = 160;

/** Width of the Mezzanine expand button column added by `expandable`. */
export const BPM_EXPAND_COLUMN_PX = 40;

/**
 * Smallest container width a tier can see, used as the width budget of its
 * columns. Compact has no lower bound of its own; it is budgeted at 360.
 */
export const BPM_TIER_MIN_WIDTH: Readonly<Record<BPMTier, number>> = {
  compact: 360,
  medium: BPM_BREAKPOINTS.compact,
  regular: BPM_BREAKPOINTS.regular,
  wide: BPM_BREAKPOINTS.wide,
};

export interface BPMColumnBudget {
  /** Width left for columns: tier minimum minus chrome. */
  readonly available: number;
  /** Sum of `width` over the fixed-width columns, actions column included. */
  readonly fixedWidth: number;
  /** Number of visible columns without a `width`. */
  readonly flexibleCount: number;
  /** True when fixed columns plus the flexible minimum fit the available width. */
  readonly fits: boolean;
}

export interface BPMResponsiveColumnsResult<T extends TableDataSource> {
  /** Columns to pass to `<Table columns>`. */
  readonly columns: TableColumn<T>[];
  /** Columns hidden at this tier. */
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

/**
 * Splits `columns` into the ones shown at `tier` and the ones hidden (see
 * {@link BPM_MAX_COLUMN_PRIORITY}). Order is kept. If every shown column has a
 * `width`, the first shown column loses its width, so exactly one column
 * absorbs the leftover space.
 */
export function selectResponsiveColumns<T extends TableDataSource>(
  columns: readonly BPMResponsiveColumn<T>[],
  tier: BPMTier,
): {
  readonly hidden: readonly BPMResponsiveColumn<T>[];
  readonly visible: TableColumn<T>[];
} {
  const max = BPM_MAX_COLUMN_PRIORITY[tier];
  const shown = columns.filter((column) => priorityOf(column) <= max);
  const hidden = columns.filter((column) => priorityOf(column) > max);
  const hasFlexible = shown.some((column) => column.width === undefined);
  const visible = shown.map((column, index): TableColumn<T> =>
    !hasFlexible && index === 0
      ? ({ ...stripPriority(column), width: undefined } as TableColumn<T>)
      : stripPriority(column),
  );

  return { hidden, visible };
}

/**
 * Width budget of a column set at `tier`. `actionsWidth` is the `width` of the
 * table's actions column (0 when there is none). With `expandable`, the expand
 * column is counted too.
 */
export function measureColumnBudget<T extends TableDataSource>(
  columns: readonly TableColumn<T>[],
  tier: BPMTier,
  options: {
    readonly actionsWidth?: number;
    readonly expandable?: boolean;
  } = {},
): BPMColumnBudget {
  const fixedWidth =
    columns.reduce((sum, column) => sum + (column.width ?? 0), 0) +
    (options.actionsWidth ?? 0) +
    (options.expandable ? BPM_EXPAND_COLUMN_PX : 0);
  const flexibleCount = columns.filter(
    (column) => column.width === undefined,
  ).length;
  const available = BPM_TIER_MIN_WIDTH[tier] - BPM_TABLE_CHROME_PX;
  const flexibleMin = flexibleCount > 0 ? BPM_FLEXIBLE_COLUMN_MIN_PX : 0;

  return {
    available,
    fits: fixedWidth + flexibleMin <= available,
    fixedWidth,
    flexibleCount,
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
 * Picks the table columns for a tier. Mark columns with `priority` (1 default,
 * 2, 3); the tier decides how many are shown, see {@link BPM_MAX_COLUMN_PRIORITY}.
 * Columns hidden at the tier come back in `hiddenColumns` and as an
 * `expandable` that shows them in the row's expanded area (Mezzanine Table
 * `expandable`), so narrowing the page never loses data.
 *
 * Keep exactly one column without a `width` (it absorbs the leftover space),
 * and keep the fixed widths of each tier's shown columns within
 * {@link measureColumnBudget}.
 *
 * @param columns Columns of one table, in display order, each with an optional `priority`.
 * @param tier Container tier from `useContainerTier`.
 */
export function useResponsiveColumns<T extends TableDataSource>(
  columns: readonly BPMResponsiveColumn<T>[],
  tier: BPMTier,
): BPMResponsiveColumnsResult<T> {
  return useMemo((): BPMResponsiveColumnsResult<T> => {
    const { hidden, visible } = selectResponsiveColumns(columns, tier);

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
  }, [columns, tier]);
}
