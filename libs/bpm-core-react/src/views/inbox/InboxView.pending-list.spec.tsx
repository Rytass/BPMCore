import {
  act,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import type {
  InboxTaskPage,
  InboxTaskPageItem,
  TaskRecord,
} from '@rytass/bpm-core-client/workflow';
import { formatDateTime } from '../../lib/format-date-time';
import type { InboxViewPendingList } from './inbox-pending-list';
import { InboxView } from './InboxView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let mockContainerWidth = 2400;

jest.mock('../../lib/responsive/use-container-width', () => ({
  useContainerWidth: (): number => mockContainerWidth,
}));
jest.mock('@mezzanine-ui/core/table', () => ({}));
jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <header>{props.children as ReactNode}</header>
  ),
}));

jest.mock('@mezzanine-ui/react', () => {
  type Props = Readonly<Record<string, unknown>>;
  type Column = Readonly<{
    dataIndex?: string;
    fixed?: string;
    key: string;
    onSort?: (key: string, order: 'ascend' | 'descend' | null) => void;
    render?: (row: unknown) => ReactNode;
    sortOrder?: 'ascend' | 'descend' | null;
    title: string;
    width?: number;
  }>;
  type PaginationLike = Readonly<{
    current: number;
    onChange: (page: number) => void;
    total: number;
  }>;

  const Container = (props: Props): ReactElement => (
    <div>{props.children as ReactNode}</div>
  );
  const Pagination = (props: PaginationLike): ReactElement => (
    <button
      data-next-page=""
      data-total={props.total}
      onClick={(): void => props.onChange(props.current + 1)}
      type="button"
    />
  );
  // The order Mezzanine asks for next: ascend, descend, none.
  const nextOrder = (column: Column): 'ascend' | 'descend' | null => {
    if (!column.sortOrder) return 'ascend';

    return column.sortOrder === 'ascend' ? 'descend' : null;
  };
  const Table = (props: Props): ReactElement => {
    const columns = props.columns as readonly Column[];
    const rows = props.dataSource as readonly Record<string, unknown>[];
    const pagination = props.pagination as PaginationLike | undefined;
    const emptyProps = props.emptyProps as
      Readonly<{ title?: string }> | undefined;

    const actions = props.actions as Readonly<{ fixed?: string }> | undefined;

    return (
      <div
        data-actions-fixed={actions?.fixed}
        data-expandable={props.expandable ? '' : undefined}
        data-table=""
      >
        {columns.map((column): ReactElement => (
          <div
            data-fixed={column.fixed}
            data-header={column.title}
            data-width={column.width}
            key={column.key}
          >
            {column.onSort ? (
              <button
                data-order={column.sortOrder ?? ''}
                data-sort={column.title}
                onClick={(): void =>
                  column.onSort?.(column.key, nextOrder(column))
                }
                type="button"
              />
            ) : null}
          </div>
        ))}
        {pagination ? <Pagination {...pagination} /> : null}
        {rows.length === 0 ? <p data-empty="">{emptyProps?.title}</p> : null}
        {rows.map((row): ReactElement => (
          <div data-row={row['key'] as string} key={row['key'] as string}>
            {columns.map((column): ReactElement => (
              <span data-column={column.title} key={column.key}>
                {column.render
                  ? column.render(row)
                  : (row[column.dataIndex ?? column.key] as ReactNode)}
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  };

  return {
    Badge: (props: Props): ReactElement => (
      <span>{props.text as ReactNode}</span>
    ),
    BaseCard: (props: Props): ReactElement => (
      <div data-card={props.title as string}>{props.children as ReactNode}</div>
    ),
    BaseCardSkeleton: (): ReactElement => <div data-skeleton="" />,
    Button: Container,
    DateRangePicker: (props: Props): ReactElement => (
      <button
        data-date-range={props.inputFromPlaceholder as string}
        onClick={(): void =>
          (props.onChange as (value: readonly string[]) => void)([
            '2026-05-01',
            '2026-05-31',
          ])
        }
        type="button"
      />
    ),
    Empty: (props: Props): ReactElement => (
      <p data-empty="">{props.title as ReactNode}</p>
    ),
    Filter: Container,
    FilterArea: (props: Props): ReactElement => (
      <div data-filter-area="">
        {props.children as ReactNode}
        <button
          data-search-submit=""
          onClick={props.onSubmit as () => void}
          type="button"
        />
        <button
          data-search-reset=""
          onClick={props.onReset as () => void}
          type="button"
        />
      </div>
    ),
    FilterLine: Container,
    FormField: Container,
    InlineMessage: (props: Props): ReactElement => (
      <p data-notice="">{props.content as ReactNode}</p>
    ),
    Input: (props: Props): ReactElement => (
      <input
        {...(props.inputProps as InputHTMLAttributes<HTMLInputElement>)}
        data-search={props.placeholder as string}
        onChange={props.onChange as () => void}
        value={props.value as string}
      />
    ),
    PageHeader: Container,
    Pagination,
    Section: Container,
    SectionGroup: Container,
    Select: (props: Props): ReactElement => (
      <div
        data-selected={
          (props.value as Readonly<{ name: string }> | null)?.name ?? ''
        }
        data-sort-select=""
      >
        {(
          props.options as readonly Readonly<{ id: string; name: string }>[]
        ).map((option): ReactElement => (
          <button
            data-option={option.name}
            key={option.id}
            onClick={(): void =>
              (props.onChange as (value: unknown) => void)(option)
            }
            type="button"
          />
        ))}
      </div>
    ),
    Tab: Container,
    TabItem: (props: Props): ReactElement => (
      <div data-badge-count={String(props.badgeCount ?? '')}>
        {props.children as ReactNode}
      </div>
    ),
    Table,
    Typography: (props: Props): ReactElement => (
      <span>{props.children as ReactNode}</span>
    ),
  };
});

jest.mock('../../lib/auth-provider', () => ({
  useAuth: (): { readonly member: { readonly memberId: string } } => ({
    member: { memberId: 'member-alice' },
  }),
}));
jest.mock('../../lib/router-adapter', () => ({
  useRouterAdapter: (): { readonly push: jest.Mock } => ({ push: jest.fn() }),
}));
jest.mock('../../lib/routes-config', () => ({
  useBPMRoutes: (): Readonly<Record<string, unknown>> => ({}),
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  listApprovalHistoryTasksPage: jest.fn(),
  listApprovalInstancesPage: jest.fn(),
  listInboxTasksPage: jest.fn(),
  listTaskDecisionsByTaskIds: jest.fn(),
  readApprovalInstanceTitles: jest.fn(),
  readApprovalInstanceCaseTitle: jest.fn(),
  readInboxTaskPage: jest.fn(),
}));

const api = workflowApi as jest.Mocked<typeof workflowApi>;

const CONFIG: InboxViewPendingList = {
  columns: [
    { key: 'docNo', kind: 'host', sortable: true, title: '單號' },
    { key: 'templateName', kind: 'builtIn', sortable: true },
    { key: 'initiatorName', kind: 'builtIn', priority: 2, title: '申請人' },
    {
      key: 'dueDate',
      kind: 'host',
      sortable: true,
      title: '到期日',
      type: 'DATE',
    },
    { key: 'submittedAt', kind: 'builtIn', sortable: true },
    { key: 'arrivedAt', kind: 'builtIn', sortable: true },
    { key: 'caseTitle', kind: 'builtIn', priority: 3 },
    { key: 'node', kind: 'task', priority: 3 },
    { key: 'fill', kind: 'task', priority: 3 },
  ],
  defaultSort: { direction: 'ASC', field: 'arrivedAt' },
  searchFields: [
    { key: 'docNo', placeholder: '搜尋單號', type: 'TEXT' },
    { key: 'submittedAt', placeholder: '申請日期', type: 'DATE' },
  ],
};

const DEFAULT_REQUEST = {
  filters: [],
  page: 1,
  pageSize: 20,
  sort: { direction: 'ASC', field: 'arrivedAt' },
};

function task(id: string, value: Partial<TaskRecord> = {}): TaskRecord {
  return {
    createdAt: '2026-10-01T00:00:00.000Z',
    hasFillableFields: false,
    id,
    instanceId: `instance-${id}`,
    nodeId: 'band-0',
    nodeLabel: '主管簽核',
    slaDueAt: null,
    status: 'PENDING',
    ...value,
  } as TaskRecord;
}

function item(
  id: string,
  value: Partial<InboxTaskPageItem> = {},
): InboxTaskPageItem {
  return {
    arrivedAt: '2026-10-02T01:00:00.000Z',
    caseTitle: `Acme ${id}`,
    hostColumns: [
      { key: 'docNo', value: `EX-${id}` },
      { key: 'dueDate', value: null },
    ],
    initiatorMemberId: 'member-bob',
    initiatorName: 'Bob',
    submittedAt: '2026-10-01T01:00:00.000Z',
    task: task(id),
    templateName: 'Expense',
    ...value,
  };
}

function page(value: Partial<InboxTaskPage> = {}): InboxTaskPage {
  const items = value.items ?? [item('1')];

  return {
    hostColumnsUnavailable: false,
    initiatorNamesUnavailable: false,
    items,
    openCount: items.length,
    totalCount: items.length,
    ...value,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach((): void => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  mockContainerWidth = 2400;
  jest.resetAllMocks();
  jest.useFakeTimers();
  api.listApprovalHistoryTasksPage.mockResolvedValue({
    tasks: [],
    totalCount: 0,
  });
  api.listApprovalInstancesPage.mockResolvedValue({
    instances: [],
    totalCount: 0,
  } as unknown as Awaited<
    ReturnType<typeof workflowApi.listApprovalInstancesPage>
  >);
  api.readInboxTaskPage.mockResolvedValue(page());
});

afterEach((): void => {
  act((): void => root.unmount());
  container.remove();
  jest.useRealTimers();
});

async function render(pendingList?: InboxViewPendingList): Promise<void> {
  await act(async (): Promise<void> => {
    root.render(<InboxView pendingList={pendingList} />);
  });
}

async function click(selector: string): Promise<void> {
  const element = container.querySelector<HTMLButtonElement>(selector);

  if (!element) {
    throw new Error(`nothing matches ${selector}`);
  }

  await act(async (): Promise<void> => {
    element.click();
  });
}

async function type(placeholder: string, value: string): Promise<void> {
  const input = container.querySelector<HTMLInputElement>(
    `[data-search="${placeholder}"]`,
  );
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;

  await act(async (): Promise<void> => {
    setValue?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function compose(
  placeholder: string,
  phase: 'compositionstart' | 'compositionend',
): Promise<void> {
  await act(async (): Promise<void> => {
    container
      .querySelector(`[data-search="${placeholder}"]`)
      ?.dispatchEvent(new CompositionEvent(phase, { bubbles: true }));
  });
}

async function wait(ms: number): Promise<void> {
  await act(async (): Promise<void> => {
    jest.advanceTimersByTime(ms);
  });
}

const lastRequest = (): unknown => api.readInboxTaskPage.mock.lastCall?.[0];
const cell = (row: string, column: string): string | undefined =>
  container.querySelector(`[data-row="${row}"] [data-column="${column}"]`)
    ?.textContent ?? undefined;
const badge = (): string | null | undefined =>
  container
    .querySelector('[data-badge-count]')
    ?.getAttribute('data-badge-count');
const notices = (): readonly (string | null)[] =>
  [...container.querySelectorAll('[data-notice]')].map(
    (notice): string | null => notice.textContent,
  );
const emptyText = (): string | null | undefined =>
  container.querySelector('[data-empty]')?.textContent;
const headers = (): readonly (string | null)[] =>
  [...container.querySelectorAll('[data-header]')].map(
    (header): string | null => header.getAttribute('data-header'),
  );
const headerAttribute = (title: string, name: string): string | null =>
  container.querySelector(`[data-header="${title}"]`)?.getAttribute(name) ??
  null;
const sortSelect = (): Element | null =>
  container.querySelector('[data-sort-select]');
const table = (): Element | null => container.querySelector('[data-table]');

/** At 1000px the due date column, which can be sorted, no longer fits. */
const FOLDING_CONFIG: InboxViewPendingList = {
  ...CONFIG,
  columns: CONFIG.columns.map((column) =>
    column.key === 'dueDate' ? { ...column, priority: 3 } : column,
  ),
};

const PINNED_CONFIG: InboxViewPendingList = {
  ...FOLDING_CONFIG,
  columns: FOLDING_CONFIG.columns.map((column) =>
    column.key === 'docNo' ? { ...column, fixed: 'start' } : column,
  ),
};

describe('InboxView without pendingList', (): void => {
  it('asks what it asked before and draws no search bar', async (): Promise<void> => {
    api.listInboxTasksPage.mockResolvedValue({
      tasks: [task('1')],
      totalCount: 1,
    });
    api.readApprovalInstanceTitles.mockRejectedValue(new Error('not needed'));

    await render();

    expect(api.readInboxTaskPage).not.toHaveBeenCalled();
    expect(api.listInboxTasksPage.mock.calls).toEqual([
      [{ assigneeMemberId: 'member-alice', page: 1, pageSize: 20 }],
    ]);
    expect(api.readApprovalInstanceTitles.mock.calls).toEqual([
      [['instance-1']],
    ]);
    expect(container.querySelector('[data-filter-area]')).toBeNull();
    expect(container.querySelector('[data-sort]')).toBeNull();
  });
});

describe('InboxView with pendingList', (): void => {
  it('reads one page with the default sort and no case per row', async (): Promise<void> => {
    await render(CONFIG);

    expect(api.readInboxTaskPage.mock.calls).toEqual([[DEFAULT_REQUEST]]);
    expect(api.listInboxTasksPage).not.toHaveBeenCalled();
    expect(api.readApprovalInstanceTitles).not.toHaveBeenCalled();
    expect(cell('1', '單號')).toBe('EX-1');
    expect(cell('1', '範本')).toBe('Expense');
    expect(cell('1', '申請人')).toBe('Bob');
    expect(cell('1', '案件')).toBe('Acme 1');
    expect(cell('1', '節點')).toBe('主管簽核');
    expect(cell('1', '到關時間')).toBe(
      formatDateTime('2026-10-02T01:00:00.000Z'),
    );
  });

  it('shows a column without a value as empty', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(
      page({
        items: [
          item('1', {
            hostColumns: [],
            initiatorName: null,
            templateName: null,
          }),
        ],
      }),
    );

    await render(CONFIG);

    expect(cell('1', '單號')).toBe('-');
    expect(cell('1', '到期日')).toBe('-');
    expect(cell('1', '申請人')).toBe('-');
    expect(cell('1', '範本')).toBe('-');
  });

  it('numbers each case by the start of its instance id', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(
      page({
        items: [
          item('9c1e4b7a-task', {
            task: task('9c1e4b7a-task', { instanceId: '3f2a9c10-instance' }),
          }),
          item('d50f8a23-task', {
            task: task('d50f8a23-task', { instanceId: 'b81d04e7-instance' }),
          }),
        ],
      }),
    );

    await render({
      ...CONFIG,
      columns: [...CONFIG.columns, { key: 'caseNumber', kind: 'builtIn' }],
    });

    expect(cell('9c1e4b7a-task', '案件編號')).toBe('3f2a9c10');
    expect(cell('d50f8a23-task', '案件編號')).toBe('b81d04e7');
  });

  it('cycles a column header through ascending, descending and the default', async (): Promise<void> => {
    await render(CONFIG);

    expect(container.querySelector('[data-sort="申請人"]')).toBeNull();

    await click('[data-sort="單號"]');
    expect(lastRequest()).toEqual({
      ...DEFAULT_REQUEST,
      sort: { direction: 'ASC', field: 'docNo' },
    });

    await click('[data-sort="單號"]');
    expect(lastRequest()).toEqual({
      ...DEFAULT_REQUEST,
      sort: { direction: 'DESC', field: 'docNo' },
    });

    await click('[data-sort="單號"]');
    expect(lastRequest()).toEqual(DEFAULT_REQUEST);
    expect(
      container
        .querySelector('[data-sort="到關時間"]')
        ?.getAttribute('data-order'),
    ).toBe('ascend');
  });

  it('can turn a descending default sort ascending', async (): Promise<void> => {
    await render({
      ...CONFIG,
      defaultSort: { direction: 'DESC', field: 'arrivedAt' },
    });

    await click('[data-sort="到關時間"]');

    expect(lastRequest()).toMatchObject({
      sort: { direction: 'ASC', field: 'arrivedAt' },
    });
  });

  it('goes back to the first page when the sort changes', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(page({ totalCount: 50 }));

    await render(CONFIG);
    await click('[data-next-page]');
    expect(lastRequest()).toMatchObject({ page: 2 });

    await click('[data-sort="單號"]');
    expect(lastRequest()).toMatchObject({ page: 1 });
  });

  it('sends typed text once, after a pause, from the first page', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(page({ totalCount: 50 }));

    await render(CONFIG);
    await click('[data-next-page]');
    api.readInboxTaskPage.mockClear();

    await type('搜尋單號', 'E');
    await wait(200);
    await type('搜尋單號', ' EX ');
    await wait(399);
    expect(api.readInboxTaskPage).not.toHaveBeenCalled();

    await wait(1);
    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [{ ...DEFAULT_REQUEST, filters: [{ contains: 'EX', field: 'docNo' }] }],
    ]);
  });

  it('searches by the case number', async (): Promise<void> => {
    await render({
      ...CONFIG,
      searchFields: [
        { key: 'caseNumber', placeholder: '搜尋案件編號', type: 'TEXT' },
      ],
    });
    api.readInboxTaskPage.mockClear();

    await type('搜尋案件編號', '3f2a9c10');
    await wait(400);

    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [
        {
          ...DEFAULT_REQUEST,
          filters: [{ contains: '3f2a9c10', field: 'caseNumber' }],
        },
      ],
    ]);
  });

  it('holds typed text while an input method is composing it', async (): Promise<void> => {
    await render(CONFIG);
    api.readInboxTaskPage.mockClear();

    await type('搜尋單號', 'EX');
    await compose('搜尋單號', 'compositionstart');
    await type('搜尋單號', 'EXㄉ');
    await wait(1000);
    await type('搜尋單號', 'EX單');
    await wait(1000);
    expect(api.readInboxTaskPage).not.toHaveBeenCalled();

    await compose('搜尋單號', 'compositionend');
    await wait(399);
    expect(api.readInboxTaskPage).not.toHaveBeenCalled();

    await wait(1);
    await wait(1000);
    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [{ ...DEFAULT_REQUEST, filters: [{ contains: 'EX單', field: 'docNo' }] }],
    ]);
  });

  it('still sends the earlier text when a composition is abandoned', async (): Promise<void> => {
    await render(CONFIG);
    api.readInboxTaskPage.mockClear();

    await type('搜尋單號', 'EX');
    await compose('搜尋單號', 'compositionstart');
    await compose('搜尋單號', 'compositionend');
    await wait(400);

    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [{ ...DEFAULT_REQUEST, filters: [{ contains: 'EX', field: 'docNo' }] }],
    ]);
  });

  it('sends a date range at once, together with text still waiting', async (): Promise<void> => {
    await render(CONFIG);
    api.readInboxTaskPage.mockClear();

    await type('搜尋單號', 'EX');
    await click('[data-date-range="申請日期：起"]');
    await wait(1000);

    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [
        {
          ...DEFAULT_REQUEST,
          filters: [
            { contains: 'EX', field: 'docNo' },
            { field: 'submittedAt', from: '2026-05-01', to: '2026-05-31' },
          ],
        },
      ],
    ]);
  });

  it('clears the search and the sort', async (): Promise<void> => {
    await render(CONFIG);
    await click('[data-sort="單號"]');
    await type('搜尋單號', 'EX');
    await wait(400);
    await type('搜尋單號', 'EX-2');
    await click('[data-search-reset]');
    await wait(1000);

    expect(lastRequest()).toEqual(DEFAULT_REQUEST);
    expect(
      container.querySelector<HTMLInputElement>('[data-search="搜尋單號"]')
        ?.value,
    ).toBe('');
  });

  it('reads again when asked to search with nothing changed', async (): Promise<void> => {
    await render(CONFIG);
    await click('[data-search-submit]');

    expect(api.readInboxTaskPage.mock.calls).toEqual([
      [DEFAULT_REQUEST],
      [DEFAULT_REQUEST],
    ]);
  });

  it('keeps the answer of the latest request when an older one arrives late', async (): Promise<void> => {
    let answerSlow: (value: InboxTaskPage) => void = (): void => undefined;

    await render(CONFIG);
    api.readInboxTaskPage
      .mockImplementationOnce(
        (): Promise<InboxTaskPage> =>
          new Promise((resolve): void => {
            answerSlow = resolve;
          }),
      )
      .mockResolvedValueOnce(page({ items: [item('new')] }));

    await type('搜尋單號', 'E');
    await wait(400);
    await type('搜尋單號', 'EX');
    await wait(400);
    await act(async (): Promise<void> => {
      answerSlow(page({ items: [item('old')] }));
    });

    expect(container.querySelector('[data-row="new"]')).not.toBeNull();
    expect(container.querySelector('[data-row="old"]')).toBeNull();
  });

  it('counts every open task in the badge while searching', async (): Promise<void> => {
    api.readInboxTaskPage
      .mockResolvedValueOnce(page({ openCount: 9, totalCount: 9 }))
      .mockResolvedValue(page({ openCount: 9, totalCount: 1 }));

    await render(CONFIG);
    expect(badge()).toBe('9');

    await type('搜尋單號', 'EX-1');
    await wait(400);

    expect(badge()).toBe('9');
    expect(
      container.querySelector('[data-next-page]')?.getAttribute('data-total'),
    ).toBe('1');
  });

  it('moves to the last page when the chosen one has emptied', async (): Promise<void> => {
    api.readInboxTaskPage
      .mockResolvedValueOnce(page({ totalCount: 25 }))
      .mockResolvedValueOnce(page({ items: [], totalCount: 15 }))
      .mockResolvedValue(page({ items: [item('9')], totalCount: 15 }));

    await render(CONFIG);
    await click('[data-next-page]');

    expect(
      api.readInboxTaskPage.mock.calls.map(([input]) => input.page),
    ).toEqual([1, 2, 1]);
    expect(container.querySelector('[data-row="9"]')).not.toBeNull();
  });

  it('tells nothing matched apart from nothing to sign', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(page({ items: [] }));

    await render(CONFIG);
    expect(emptyText()).toBe('目前沒有待簽');

    api.readInboxTaskPage.mockResolvedValue(
      page({ items: [], openCount: 4, totalCount: 0 }),
    );
    await type('搜尋單號', 'none');
    await wait(400);
    expect(emptyText()).toBe('沒有符合條件的待簽');
  });

  it('says what could not be read and still lists the tasks', async (): Promise<void> => {
    api.readInboxTaskPage.mockResolvedValue(
      page({
        hostColumnsUnavailable: true,
        initiatorNamesUnavailable: true,
      }),
    );

    await render(CONFIG);

    expect(notices()).toEqual([
      '部分欄位的資料暫時無法讀取，清單仍可照常處理。',
      '發起人姓名暫時無法讀取，清單仍可照常處理。',
    ]);
    expect(container.querySelector('[data-row="1"]')).not.toBeNull();
  });

  it.each([
    [
      'BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED',
      '待簽筆數太多，無法直接用這個欄位排序或搜尋，請先用其他條件縮小範圍。',
    ],
    [
      'BPM_INBOX_HOST_COLUMNS_UNAVAILABLE',
      '部分欄位的資料暫時無法讀取，不能用它排序或搜尋。請改用其他欄位，或稍後再試。',
    ],
    [
      'BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE',
      '發起人姓名暫時無法讀取，不能用它排序或搜尋。請改用其他欄位，或稍後再試。',
    ],
  ])(
    'explains %s without showing the code, until a request succeeds',
    async (code, message): Promise<void> => {
      await render(CONFIG);
      api.readInboxTaskPage.mockRejectedValueOnce(new Error(`${code}: detail`));

      await click('[data-sort="單號"]');

      expect(container.textContent).toContain(message);
      expect(container.textContent).not.toContain(code);
      expect(container.querySelector('[data-row="1"]')).not.toBeNull();

      await click('[data-sort="單號"]');

      expect(container.textContent).not.toContain(message);
    },
  );

  it('does not claim there is nothing to sign when the list cannot be read', async (): Promise<void> => {
    api.readInboxTaskPage.mockRejectedValue(new Error('boom'));

    await render(CONFIG);

    expect(container.textContent).toContain(
      '待簽清單暫時無法讀取，請調整搜尋條件或稍後再試。',
    );
    expect(container.textContent).not.toContain('boom');
    expect(emptyText()).toBe('無法讀取待簽清單');
    expect(badge()).toBe('');
  });

  describe('below the compact width', (): void => {
    beforeEach((): void => {
      mockContainerWidth = 390;
    });

    it('titles a card with the case title and lists every column', async (): Promise<void> => {
      await render(CONFIG);

      const card = container.querySelector('[data-card="Acme 1"]');

      expect(
        [...(card?.querySelectorAll('dt') ?? [])].map(
          (label): string | null => label.textContent,
        ),
      ).toEqual([
        '單號',
        '範本',
        '申請人',
        '到期日',
        '發起時間',
        '到關時間',
        '節點',
      ]);
    });

    it('sorts from a dropdown, one entry per column and direction', async (): Promise<void> => {
      await render(CONFIG);
      const select = (): Element | null =>
        container.querySelector('[data-sort-select]');

      expect(select()?.getAttribute('data-selected')).toBe(
        '到關時間（舊到新）',
      );
      expect(
        [...container.querySelectorAll('[data-option]')].map((option) =>
          option.getAttribute('data-option'),
        ),
      ).toEqual([
        '單號（升冪）',
        '單號（降冪）',
        '範本（升冪）',
        '範本（降冪）',
        '到期日（舊到新）',
        '到期日（新到舊）',
        '發起時間（舊到新）',
        '發起時間（新到舊）',
        '到關時間（舊到新）',
        '到關時間（新到舊）',
      ]);

      await click('[data-option="到期日（新到舊）"]');

      expect(lastRequest()).toEqual({
        ...DEFAULT_REQUEST,
        sort: { direction: 'DESC', field: 'dueDate' },
      });
      expect(select()?.getAttribute('data-selected')).toBe('到期日（新到舊）');
    });

    it('offers the newest-first order back when there is no default sort', async (): Promise<void> => {
      await render({ ...CONFIG, defaultSort: undefined });

      await click('[data-option="單號（升冪）"]');
      await click('[data-option="預設排序"]');

      expect(lastRequest()).toEqual({ ...DEFAULT_REQUEST, sort: null });
    });
  });

  it('has no sort dropdown where the headers can be clicked', async (): Promise<void> => {
    await render(CONFIG);

    expect(container.querySelector('[data-sort-select]')).toBeNull();
  });

  describe('a table too narrow for every column', (): void => {
    beforeEach((): void => {
      mockContainerWidth = 1000;
    });

    it('sorts a folded column from a dropdown that follows the headers', async (): Promise<void> => {
      await render(FOLDING_CONFIG);

      expect(headers()).not.toContain('到期日');
      expect(table()?.hasAttribute('data-expandable')).toBe(true);

      await click('[data-sort="單號"]');
      expect(sortSelect()?.getAttribute('data-selected')).toBe('單號（升冪）');

      await click('[data-option="到期日（新到舊）"]');
      expect(lastRequest()).toEqual({
        ...DEFAULT_REQUEST,
        sort: { direction: 'DESC', field: 'dueDate' },
      });
    });

    it('has no sort dropdown when only columns that cannot be sorted are folded', async (): Promise<void> => {
      await render(CONFIG);

      expect(headers()).not.toContain('節點');
      expect(sortSelect()).toBeNull();
    });

    it('folds by priority and pins nothing without overflow', async (): Promise<void> => {
      await render(PINNED_CONFIG);

      expect(headers()).not.toContain('到期日');
      expect(table()?.hasAttribute('data-expandable')).toBe(true);
      expect(table()?.hasAttribute('data-actions-fixed')).toBe(false);
      expect(headerAttribute('單號', 'data-fixed')).toBeNull();
    });

    it('shows every column in a table that scrolls, with pinned ends', async (): Promise<void> => {
      await render({ ...PINNED_CONFIG, overflow: 'scroll' });

      expect(headers()).toEqual([
        '單號',
        '範本',
        '申請人',
        '到期日',
        '發起時間',
        '到關時間',
        '案件',
        '節點',
        '補填',
      ]);
      expect(table()?.hasAttribute('data-expandable')).toBe(false);
      expect(sortSelect()).toBeNull();
      expect(headerAttribute('單號', 'data-fixed')).toBe('start');
      expect(headerAttribute('範本', 'data-fixed')).toBeNull();
      expect(table()?.getAttribute('data-actions-fixed')).toBe('end');
      // No column is left to share what is over, which could be nothing.
      expect(headerAttribute('單號', 'data-width')).toBe('160');
      expect(headerAttribute('案件', 'data-width')).toBe('240');

      await click('[data-sort="到期日"]');
      expect(lastRequest()).toEqual({
        ...DEFAULT_REQUEST,
        sort: { direction: 'ASC', field: 'dueDate' },
      });
    });

    it('is still cards with a sort dropdown below the compact width', async (): Promise<void> => {
      mockContainerWidth = 390;

      await render({ ...PINNED_CONFIG, overflow: 'scroll' });

      expect(table()).toBeNull();
      expect(container.querySelector('[data-card="Acme 1"]')).not.toBeNull();
      expect(sortSelect()).not.toBeNull();
    });
  });
});
