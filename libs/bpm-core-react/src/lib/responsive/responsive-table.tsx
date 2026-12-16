import {
  type ReactElement,
  type ReactNode,
  useMemo,
  useRef,
} from 'react';
import {
  BaseCard,
  BaseCardSkeleton,
  Button,
  Dropdown,
  Empty,
  Pagination,
  Table,
  Typography,
  type PaginationProps,
  type TableBaseProps,
} from '@mezzanine-ui/react';
import type {
  TableActionItem,
  TableActions,
  TableDataSource,
} from '@mezzanine-ui/core/table';
import { BPM_BREAKPOINTS } from './breakpoints';
import {
  BPM_TABLE_CHROME_PX,
  type BPMResponsiveColumn,
  useResponsiveColumns,
} from './responsive-columns';
import { useContainerWidth } from './use-container-width';
import styles from './responsive-table.module.scss';

/** Skeleton cards shown while a card list loads. */
export const BPM_CARD_SKELETON_COUNT = 3;

export interface BPMResponsiveTableProps<T extends TableDataSource> {
  /** Row actions; below the compact tier they sit at the foot of each card. */
  readonly actions?: TableActions<T>;
  /** `width` of the actions column, for the column budget (default `actions.width`). */
  readonly actionsWidth?: number;
  readonly className?: string;
  /**
   * Columns in display order. Same shape as `useResponsiveColumns`. The first
   * column is the card title (its value as text; a column without text
   * stays in the card body).
   */
  readonly columns: readonly BPMResponsiveColumn<T>[];
  /**
   * Content width of the page container (`useContainerWidth`). Omit it for a
   * table inside a section of a page that has no container of its own: the
   * table then measures its own wrapper (plus the 32px section padding).
   */
  readonly containerWidth?: number;
  readonly dataSource: readonly T[];
  readonly emptyProps?: TableBaseProps<T>['emptyProps'];
  readonly loading?: boolean;
  readonly pagination?: PaginationProps;
}

function readCardValue<T extends TableDataSource>(
  column: BPMResponsiveColumn<T>,
  record: T,
  index: number,
): ReactNode {
  if (column.render) return column.render(record, index);
  if (column.dataIndex === undefined) return null;

  const value = (record as Record<string, unknown>)[column.dataIndex];

  return value === undefined || value === null || value === ''
    ? '-'
    : String(value);
}

function readCardTitle<T extends TableDataSource>(
  column: BPMResponsiveColumn<T> | undefined,
  record: T,
): string | undefined {
  if (!column || column.render || column.dataIndex === undefined) {
    return undefined;
  }

  const value = (record as Record<string, unknown>)[column.dataIndex];

  return typeof value === 'string' && value !== '' ? value : undefined;
}

function CardAction<T extends TableDataSource>({
  index,
  item,
  record,
}: {
  readonly index: number;
  readonly item: TableActionItem<T>;
  readonly record: T;
}): ReactElement {
  const disabled = item.disabled?.(record) ?? false;

  if (item.type === 'dropdown') {
    return (
      <Dropdown
        onSelect={(option): void => item.onSelect(option, record, index)}
        options={item.options}
        placement="top-end"
      >
        <Button
          aria-label={item.name}
          disabled={disabled}
          icon={item.icon}
          iconType="icon-only"
          size="sub"
          title={item.name}
          type="button"
          variant={item.variant ?? 'base-secondary'}
        />
      </Dropdown>
    );
  }

  return (
    <Button
      disabled={disabled}
      icon={item.icon}
      iconType={item.iconType}
      onClick={(): void => item.onClick(record, index)}
      size="sub"
      type="button"
      variant={item.variant ?? 'base-secondary'}
    >
      {item.iconType === 'icon-only' ? undefined : item.name}
    </Button>
  );
}

function ResponsiveCardList<T extends TableDataSource>({
  actions,
  columns,
  dataSource,
  emptyProps,
  loading,
  pagination,
}: Pick<
  BPMResponsiveTableProps<T>,
  'actions' | 'columns' | 'dataSource' | 'emptyProps' | 'loading' | 'pagination'
>): ReactElement {
  const [titleColumn, ...restColumns] = columns;

  return (
    <div className={styles.cardList}>
      {loading ? (
        Array.from({ length: BPM_CARD_SKELETON_COUNT }, (_, index) => (
          <BaseCardSkeleton key={index} />
        ))
      ) : dataSource.length === 0 ? (
        <Empty title="" {...emptyProps} />
      ) : (
        <ul className={styles.cards}>
          {dataSource.map((record, index): ReactElement => {
            const title = readCardTitle(titleColumn, record);
            const bodyColumns = title === undefined ? columns : restColumns;
            const items = actions?.render(record, index) ?? [];

            return (
              <li className={styles.card} key={String(record.key)}>
                <BaseCard title={title} type="default">
                  <dl className={styles.fields}>
                    {bodyColumns.map((column): ReactElement | null => {
                      const value = readCardValue(column, record, index);

                      // An empty cell keeps a table aligned; a card has
                      // nothing to align, so the line is left out.
                      if (value === null || value === undefined) return null;

                      return (
                        <div className={styles.field} key={column.key}>
                          {column.title ? (
                            <dt className={styles.label}>
                              <Typography
                                color="text-neutral"
                                component="span"
                                variant="caption"
                              >
                                {column.title}
                              </Typography>
                            </dt>
                          ) : null}
                          <dd className={styles.value}>
                            <Typography component="div" variant="body">
                              {value}
                            </Typography>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  {items.length > 0 ? (
                    <div className={styles.actions}>
                      {items.map((item, itemIndex): ReactElement => (
                        <CardAction
                          index={index}
                          item={item}
                          key={itemIndex}
                          record={record}
                        />
                      ))}
                    </div>
                  ) : null}
                </BaseCard>
              </li>
            );
          })}
        </ul>
      )}
      {pagination ? (
        <div className={styles.pagination}>
          <Pagination
            {...pagination}
            showJumper={false}
            showPageSizeOptions={false}
            siblingCount={0}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Drop-in for a Mezzanine `Table` that follows the page container width. At
 * or above the compact breakpoint (680px) it is a `Table` whose columns come
 * from `useResponsiveColumns` (priority, expanded row). Below it the same data
 * is a list of cards (`BaseCard`): the first column is the title, the other
 * columns are `label: value` lines, the row actions are buttons at the foot,
 * and pagination is the Mezzanine `Pagination` without jumper and page-size
 * selector, fed by the same `pagination` state.
 */
export function BPMResponsiveTable<T extends TableDataSource>({
  actions,
  actionsWidth,
  className,
  columns,
  containerWidth: containerWidthProp,
  dataSource,
  emptyProps,
  loading,
  pagination,
}: BPMResponsiveTableProps<T>): ReactElement {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const measuredWidth = useContainerWidth(wrapperRef);
  const containerWidth =
    containerWidthProp ?? measuredWidth + BPM_TABLE_CHROME_PX;
  const responsive = useResponsiveColumns(columns, containerWidth, {
    actionsWidth: actionsWidth ?? actions?.width ?? 0,
  });
  const rows = useMemo((): T[] => [...dataSource], [dataSource]);

  const content =
    containerWidth < BPM_BREAKPOINTS.compact ? (
      <ResponsiveCardList
        actions={actions}
        columns={columns}
        dataSource={dataSource}
        emptyProps={emptyProps}
        loading={loading}
        pagination={pagination}
      />
    ) : (
      <Table
        actions={actions}
        className={className}
        columns={responsive.columns}
        dataSource={rows}
        emptyProps={emptyProps}
        expandable={responsive.expandable}
        fullWidth
        loading={loading}
        pagination={pagination}
      />
    );

  return containerWidthProp === undefined ? (
    <div className={styles.measure} ref={wrapperRef}>
      {content}
    </div>
  ) : (
    content
  );
}
