/** The pending tab of `InboxView` when it is given settings. */
import {
  type ChangeEvent,
  type CompositionEvent,
  type CSSProperties,
  type ReactElement,
  useMemo,
  useRef,
} from 'react';
import {
  DateRangePicker,
  Filter,
  FilterArea,
  FilterLine,
  FormField,
  Input,
  Select,
  Table,
  Typography,
  type FilterProps,
  type PaginationProps,
} from '@mezzanine-ui/react';
import {
  ControlFieldSlotLayout,
  FormFieldLayout,
} from '@mezzanine-ui/core/form';
import type { TableActions } from '@mezzanine-ui/core/table';
import { BPMInlineMessage } from '../../components/bpm-inline-message';
import { formatDatePickerValue } from '@rytass/bpm-core-client/form';
import {
  BPM_BREAKPOINTS,
  BPMResponsiveTable,
  selectResponsiveColumns,
} from '../../lib/responsive';
import {
  readInboxCardColumns,
  readInboxPendingRow,
  readInboxTableColumns,
  type InboxPendingRow,
} from './inbox-pending-columns';
import {
  EMPTY_SEARCH_DRAFT,
  readInboxSortOptionId,
  readInboxSortOptions,
  type InboxSearchDraft,
  type InboxViewPendingList,
  type InboxViewSearchField,
} from './inbox-pending-list';
import type { InboxPendingListState } from './use-inbox-pending-list';
import styles from './inbox-pending-list.module.scss';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

const LIST_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--mzn-spacing-gap-base)',
};

export function InboxPendingList({
  actions,
  config,
  containerWidth,
  state,
}: {
  readonly actions: TableActions<InboxPendingRow>;
  readonly config: InboxViewPendingList;
  readonly containerWidth: number;
  readonly state: InboxPendingListState;
}): ReactElement {
  const { loaded, setSort, sort } = state;
  const compact = containerWidth < BPM_BREAKPOINTS.compact;
  const rows = useMemo(
    (): InboxPendingRow[] => loaded?.items.map(readInboxPendingRow) ?? [],
    [loaded],
  );
  const tableColumns = readInboxTableColumns({
    columns: config.columns,
    defaultSort: config.defaultSort,
    onSort: setSort,
    overflow: config.overflow,
    sort,
  });
  const scrollingTable = !compact && config.overflow === 'scroll';
  // A sort without a header on screen needs the dropdown: cards have no
  // header, and a collapsing table folds some columns away.
  const columnsWithoutHeader = compact
    ? tableColumns
    : scrollingTable
      ? []
      : selectResponsiveColumns(tableColumns, containerWidth, {
          actionsWidth: actions.width ?? 0,
        }).hidden;
  const sortOptions = readInboxSortOptions(config);
  const searchFields = config.searchFields ?? [];
  const pagination: PaginationProps = {
    current: state.page,
    onChange: state.setPage,
    onChangePageSize: state.setPageSize,
    pageSize: state.pageSize,
    pageSizeLabel: '每頁筆數',
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    renderResultSummary: (from: number, to: number, total: number): string =>
      `顯示 ${from}-${to} 筆，共 ${total} 筆`,
    showPageSizeOptions: true,
    total: loaded?.totalCount ?? 0,
  };

  return (
    <div style={LIST_STYLE}>
      {state.error ? (
        <Typography color="text-error" variant="body">
          {state.error}
        </Typography>
      ) : null}
      {loaded?.hostColumnsUnavailable ? (
        <BPMInlineMessage
          content="部分欄位的資料暫時無法讀取，清單仍可照常處理。"
          severity="warning"
        />
      ) : null}
      {loaded?.initiatorNamesUnavailable ? (
        <BPMInlineMessage
          content="發起人姓名暫時無法讀取，清單仍可照常處理。"
          severity="warning"
        />
      ) : null}
      {searchFields.length > 0 ? (
        <FilterArea
          className={styles.searchArea}
          onReset={state.reset}
          onSubmit={state.submit}
          resetText="清除條件"
          rowAlign="end"
          size="sub"
          submitText="重新查詢"
        >
          {/* One line, which wraps: further lines would start folded away. */}
          <FilterLine>
            {searchFields.map((field): ReactElement<FilterProps> => (
              <Filter key={field.key} span={2}>
                <FormField
                  controlFieldSlotLayout={ControlFieldSlotLayout.SUB}
                  fullWidth
                  layout={FormFieldLayout.VERTICAL}
                  name={`inboxSearch-${field.key}`}
                >
                  {renderSearchControl(field, state)}
                </FormField>
              </Filter>
            ))}
          </FilterLine>
        </FilterArea>
      ) : null}
      {columnsWithoutHeader.some(({ onSort }) => onSort !== undefined) ? (
        <Select
          clearable={false}
          fullWidth
          onChange={(option): void => {
            const picked = sortOptions.find(({ id }) => id === option?.id);

            if (picked) {
              setSort(picked.sort);
            }
          }}
          options={sortOptions.map(({ id, name }) => ({ id, name }))}
          placeholder="排序"
          renderValue={(value): string =>
            `排序：${sortOptions.find(({ id }) => id === readSelectedId(value))?.name ?? ''}`
          }
          size="sub"
          value={
            sortOptions.find(({ id }) => id === readInboxSortOptionId(sort)) ??
            null
          }
        />
      ) : null}
      {scrollingTable ? (
        // Not BPMResponsiveTable: it folds columns, and takes the width off
        // the first one when every column has one. A table wider than the
        // page scrolls inside itself.
        <Table
          actions={{ ...actions, fixed: 'end' }}
          columns={[...tableColumns]}
          dataSource={rows}
          emptyProps={{ title: readEmptyTitle(state) }}
          fullWidth
          loading={state.loading}
          pagination={pagination}
        />
      ) : (
        <BPMResponsiveTable
          actions={actions}
          columns={
            compact
              ? readInboxCardColumns(config.columns, tableColumns)
              : tableColumns
          }
          containerWidth={containerWidth}
          dataSource={rows}
          emptyProps={{ title: readEmptyTitle(state) }}
          loading={state.loading}
          pagination={pagination}
        />
      )}
    </div>
  );
}

function readSelectedId(value: unknown): string | null {
  return typeof value === 'object' && value !== null && 'id' in value
    ? String(value.id)
    : null;
}

function readEmptyTitle({
  error,
  filtered,
  loaded,
}: InboxPendingListState): string {
  if (!loaded && error) {
    return '無法讀取待簽清單';
  }

  return filtered && loaded?.openCount ? '沒有符合條件的待簽' : '目前沒有待簽';
}

function TextSearchControl({
  draft,
  field,
  setDraft,
}: {
  readonly draft: InboxSearchDraft;
  readonly field: InboxViewSearchField;
  readonly setDraft: InboxPendingListState['setDraft'];
}): ReactElement {
  // The unfinished syllables of an input method are not what is searched for.
  const composingRef = useRef(false);
  const write = (text: string): void =>
    setDraft(
      field.key,
      { ...draft, text },
      composingRef.current ? 'hold' : 'after-pause',
    );

  return (
    <Input
      fullWidth
      inputProps={{
        onCompositionEnd: (event: CompositionEvent<HTMLInputElement>): void => {
          composingRef.current = false;
          write(event.currentTarget.value);
        },
        onCompositionStart: (): void => {
          composingRef.current = true;
          write(draft.text);
        },
      }}
      onChange={(event: ChangeEvent<HTMLInputElement>): void =>
        write(event.target.value)
      }
      placeholder={field.placeholder}
      size="sub"
      value={draft.text}
      variant="base"
    />
  );
}

function renderSearchControl(
  field: InboxViewSearchField,
  { clearCount, drafts, setDraft }: InboxPendingListState,
): ReactElement {
  const draft = drafts[field.key] ?? EMPTY_SEARCH_DRAFT;

  if (field.type === 'TEXT') {
    return (
      <TextSearchControl draft={draft} field={field} setDraft={setDraft} />
    );
  }

  // Once a range was picked the picker shows its own copy, which an empty
  // `value` does not clear.
  return (
    <DateRangePicker
      key={clearCount}
      clearable
      fullWidth
      inputFromPlaceholder={`${field.placeholder}：起`}
      inputToPlaceholder="迄"
      onChange={(target?: readonly (string | undefined)[]): void =>
        setDraft(
          field.key,
          {
            ...draft,
            from: formatDatePickerValue(target?.[0]) ?? '',
            to: formatDatePickerValue(target?.[1]) ?? '',
          },
          'now',
        )
      }
      size="sub"
      value={draft.from && draft.to ? [draft.from, draft.to] : []}
    />
  );
}
