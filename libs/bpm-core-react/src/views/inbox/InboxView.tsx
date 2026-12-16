'use client';

import {
  type CSSProperties,
  type Key,
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Badge,
  Section,
  SectionGroup,
  Tab,
  TabItem,
  Table,
  Typography,
} from '@mezzanine-ui/react';
import { PlusIcon } from '@mezzanine-ui/icons';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import {
  ApprovalInstanceRecord,
  type ApprovalInstancesPageResult,
  listApprovalHistoryTasksPage,
  listApprovalInstancesPage,
  listInboxTasksPage,
  type MemberTaskPage,
  listTaskDecisions,
  readApprovalInstance,
  readApprovalInstanceCaseTitle,
  TaskDecisionRecord,
  TaskRecord,
} from '@rytass/bpm-core-client/workflow';
import { formatDateTime } from '../../lib/format-date-time';
import { useAuth } from '../../lib/auth-provider';
import { readTaskNodeText } from '../../lib/task-node-label';
import { readLatestTaskDecision } from '../../lib/task-decision';
import { useRouterAdapter } from '../../lib/router-adapter';
import { useBPMRoutes } from '../../lib/routes-config';
import {
  BPMPageActions,
  BPMPageContainer,
  useContainerWidth,
  useResponsiveColumns,
  type BPMResponsiveColumn,
} from '../../lib/responsive';

type InboxTabKey = 'history' | 'pending' | 'tracking';

type InboxTaskRow = Readonly<
  Record<string, unknown> &
    TaskRecord & {
      caseTitle: string;
      key: string;
      nodeText: string;
      slaStatusColor: 'text-error' | 'text-neutral' | 'text-success';
      slaStatusText: string;
      statusLabel: string;
    }
>;

type ReturnedInstanceRow = Readonly<{
  caseTitle: string;
  id: string;
  key: string;
  startedAt: string | null;
}>;

/** The server caps a page at 100; more than that is left to 我發起的. */
const RETURNED_INSTANCE_PAGE_SIZE = 100;

const RETURNED_SECTION_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  marginBottom: 'var(--mzn-spacing-padding-vertical-spacious)',
};

type ApprovalHistoryRow = Readonly<
  Record<string, unknown> &
    TaskRecord & {
      caseTitle: string;
      decisionAction: TaskDecisionRecord['action'] | null;
      decisionComment: string | null;
      decisionCommentText: string;
      decisionLabel: string;
      decidedAt: string | null;
      instanceState: ApprovalInstanceRecord['state'] | null;
      instanceStateLabel: string;
      key: string;
      nodeText: string;
    }
>;

type TabPaging = Readonly<{ page: number; pageSize: number }>;

type TabPage<TRow> = Readonly<{
  loading: boolean;
  rows: readonly TRow[];
  total: number;
}>;

const PAGE_SIZE_OPTIONS = [10, 20, 50];

const FIRST_PAGE: TabPaging = { page: 1, pageSize: 20 };

/**
 * Framework-agnostic view for the BPM "我的待簽" inbox. Mechanical port of
 * `apps/client/src/app/inbox/page.tsx` — renders pending tasks, tracking,
 * and history tabs.
 */
export function InboxView(): ReactElement {
  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const { member } = useAuth();
  const currentMemberId = member?.memberId ?? null;
  const [activeTab, setActiveTab] = useState<InboxTabKey>('pending');
  const [error, setError] = useState<string | null>(null);
  const [pendingPaging, setPendingPaging] = useState<TabPaging>(FIRST_PAGE);
  const [trackingPaging, setTrackingPaging] =
    useState<TabPaging>(FIRST_PAGE);
  const [historyPaging, setHistoryPaging] = useState<TabPaging>(FIRST_PAGE);
  const pending = useTabPage<InboxTaskRow>(
    currentMemberId,
    { enabled: true, paging: pendingPaging, setPaging: setPendingPaging },
    setError,
    async (memberId, paging) => {
      const page = await listInboxTasksPage({
        assigneeMemberId: memberId,
        ...paging,
      });

      return readRows(page, readInboxTaskRows);
    },
  );
  // Tasks of instances still under way: the same history, narrowed on the
  // server so the badge and the pages count every such task, not one page.
  const tracking = useTabPage<ApprovalHistoryRow>(
    currentMemberId,
    { enabled: true, paging: trackingPaging, setPaging: setTrackingPaging },
    setError,
    async (memberId, paging) => {
      const page = await listApprovalHistoryTasksPage({
        assigneeMemberId: memberId,
        instanceState: 'RUNNING',
        ...paging,
      });

      return readRows(page, (tasks) => readApprovalHistoryRows(tasks, memberId));
    },
  );
  // History has no badge, so it is read only once its tab is opened.
  const history = useTabPage<ApprovalHistoryRow>(
    currentMemberId,
    {
      enabled: activeTab === 'history',
      paging: historyPaging,
      setPaging: setHistoryPaging,
    },
    setError,
    async (memberId, paging) => {
      const page = await listApprovalHistoryTasksPage({
        assigneeMemberId: memberId,
        ...paging,
      });

      return readRows(page, (tasks) => readApprovalHistoryRows(tasks, memberId));
    },
  );
  const [returnedRows, setReturnedRows] = useState<
    readonly ReturnedInstanceRow[]
  >([]);
  const [returnedTruncated, setReturnedTruncated] = useState(false);

  useEffect((): void => {
    if (!currentMemberId) {
      setReturnedRows([]);
      setReturnedTruncated(false);

      return;
    }

    void readReturnedInstances(currentMemberId).then(
      (returned): void => {
        setReturnedRows(returned?.rows ?? []);
        setReturnedTruncated(returned?.truncated ?? false);
      },
      (requestError: unknown): void => setError(readErrorMessage(requestError)),
    );
  }, [currentMemberId]);

  const pageRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(pageRef);
  const allPendingColumns = useMemo(
    (): readonly BPMResponsiveColumn<InboxTaskRow>[] => [
      // No width: the case title takes whatever the table has left. Priority 1
      // (案件, 狀態, 補填) fits the medium tier; the rest return from regular up.
      { dataIndex: 'caseTitle', key: 'caseTitle', title: '案件' },
      {
        dataIndex: 'nodeText',
        key: 'nodeText',
        priority: 2,
        title: '節點',
        width: 180,
      },
      {
        dataIndex: 'statusLabel',
        key: 'statusLabel',
        title: '狀態',
        width: 120,
      },
      {
        key: 'fill',
        // Approving one of these needs the case page, where the fill is entered.
        render: (record: InboxTaskRow): ReactElement | null =>
          record.hasFillableFields ? (
            <Badge size="sub" text="需補填" variant="dot-warning" />
          ) : null,
        title: '補填',
        width: 120,
      },
      {
        key: 'slaDueAt',
        render: (record: InboxTaskRow): ReactElement => (
          <Typography
            color={record.slaStatusColor}
            component="span"
            variant="body"
          >
            {record.slaStatusText}
          </Typography>
        ),
        priority: 2,
        title: 'SLA',
        width: 180,
      },
      {
        key: 'createdAt',
        render: (record: InboxTaskRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.createdAt)}
          </Typography>
        ),
        priority: 2,
        title: '建立時間',
        width: 180,
      },
    ],
    [],
  );
  const pendingResponsive = useResponsiveColumns(allPendingColumns, containerWidth, {
    actionsWidth: 88,
  });
  const pendingTableActions = useMemo(
    (): TableActions<InboxTaskRow> => ({
      render: (record): ReturnType<TableActions<InboxTaskRow>['render']> => [
        {
          name: '處理',
          onClick: (): void => router.push(routes.caseDetail(record.instanceId)),
        },
      ],
      variant: 'base-secondary',
      width: 88,
    }),
    [router, routes],
  );
  const returnedColumns = useMemo(
    (): TableColumn<ReturnedInstanceRow>[] => [
      // No width: the case title takes whatever the table has left.
      { dataIndex: 'caseTitle', key: 'caseTitle', title: '案件' },
      {
        key: 'startedAt',
        render: (record: ReturnedInstanceRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.startedAt)}
          </Typography>
        ),
        title: '發起時間',
        width: 220,
      },
    ],
    [],
  );
  const returnedTableActions = useMemo(
    (): TableActions<ReturnedInstanceRow> => ({
      render: (
        record,
      ): ReturnType<TableActions<ReturnedInstanceRow>['render']> => [
        {
          name: '重新送出',
          onClick: (): void => router.push(routes.caseDetail(record.id)),
        },
      ],
      variant: 'base-secondary',
      width: 120,
    }),
    [router, routes],
  );
  const allHistoryColumns = useMemo(
    (): readonly BPMResponsiveColumn<ApprovalHistoryRow>[] => [
      // No width: the case title takes whatever the table has left. Priority 1
      // (案件, 決議, 簽核時間) fits the medium tier.
      { dataIndex: 'caseTitle', key: 'caseTitle', title: '案件' },
      {
        dataIndex: 'nodeText',
        key: 'nodeText',
        priority: 2,
        title: '節點',
        width: 180,
      },
      {
        key: 'decisionLabel',
        render: (record: ApprovalHistoryRow): ReactElement => (
          <Typography
            color={readTaskDecisionColor(record.decisionAction)}
            component="span"
            variant="body"
          >
            {record.decisionLabel}
          </Typography>
        ),
        title: '決議',
        width: 120,
      },
      {
        key: 'decisionComment',
        render: (record: ApprovalHistoryRow): ReactElement => (
          <Typography component="span" variant="body">
            {record.decisionCommentText}
          </Typography>
        ),
        // No width: shares the leftover space with the case title.
        priority: 2,
        title: '意見',
      },
      {
        key: 'instanceStateLabel',
        render: (record: ApprovalHistoryRow): ReactElement => (
          <Typography
            color={readInstanceStateColor(record.instanceState)}
            component="span"
            variant="body"
          >
            {record.instanceStateLabel}
          </Typography>
        ),
        priority: 2,
        title: '流程狀態',
        width: 140,
      },
      {
        key: 'decidedAt',
        render: (record: ApprovalHistoryRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatHistoryDateTime(record.decidedAt)}
          </Typography>
        ),
        title: '簽核時間',
        width: 180,
      },
    ],
    [],
  );
  const historyResponsive = useResponsiveColumns(allHistoryColumns, containerWidth, {
    actionsWidth: 88,
  });
  const historyTableActions = useMemo(
    (): TableActions<ApprovalHistoryRow> => ({
      render: (
        record,
      ): ReturnType<TableActions<ApprovalHistoryRow>['render']> => [
        {
          name: '查看',
          onClick: (): void => router.push(routes.caseDetail(record.instanceId)),
        },
      ],
      variant: 'base-secondary',
      width: 88,
    }),
    [router, routes],
  );

  function handleTabChange(activeKey: Key): void {
    if (
      activeKey === 'history' ||
      activeKey === 'pending' ||
      activeKey === 'tracking'
    ) {
      setActiveTab(activeKey);
      return;
    }

    setActiveTab('pending');
  }

  return (
    <BPMPageContainer ref={pageRef}>
        <BPMPageActions
            actions={[
              {
                icon: PlusIcon,
                key: 'new-case',
                label: '發起簽核',
                onClick: (): void => router.push(routes.caseNew()),
                variant: 'base-primary',
              },
            ]}
            title="我的待簽"
          />

        <SectionGroup>
          <Section>
            {error ? (
              <Typography color="text-error" variant="body">
                {error}
              </Typography>
            ) : null}
            <Tab activeKey={activeTab} onChange={handleTabChange} size="sub">
              <TabItem
                badgeCount={pending.loading ? undefined : pending.total}
                key="pending"
              >
                待簽核
              </TabItem>
              <TabItem
                badgeCount={tracking.loading ? undefined : tracking.total}
                key="tracking"
              >
                已處理未結束
              </TabItem>
              <TabItem key="history">歷史簽核記錄</TabItem>
            </Tab>

            {/* A truncated page with none of the member's own cases still
                points to 我發起的: theirs may sit past the first page. */}
            {activeTab === 'pending' &&
            (returnedRows.length > 0 || returnedTruncated) ? (
              <div data-returned-instances="" style={RETURNED_SECTION_STYLE}>
                {/* Without rows there is nothing here to resubmit, only the
                    pointer to 我發起的. */}
                {returnedRows.length > 0 ? (
                  <Typography component="h2" variant="label-primary">
                    被退回待重送
                  </Typography>
                ) : null}
                <Typography color="text-neutral" variant="caption">
                  {readReturnedSectionHint(
                    returnedRows.length > 0,
                    returnedTruncated,
                  )}
                </Typography>
                {returnedRows.length > 0 ? (
                  <Table
                    actions={returnedTableActions}
                    columns={returnedColumns}
                    dataSource={[...returnedRows]}
                    fullWidth
                  />
                ) : null}
              </div>
            ) : null}
            {activeTab === 'pending' ? (
              <Table
                actions={pendingTableActions}
                columns={pendingResponsive.columns}
                dataSource={[...pending.rows]}
                expandable={pendingResponsive.expandable}
                fullWidth
                loading={pending.loading}
                pagination={readTablePagination(
                  pendingPaging,
                  pending.total,
                  setPendingPaging,
                )}
              />
            ) : null}
            {activeTab === 'tracking' ? (
              <Table
                actions={historyTableActions}
                columns={historyResponsive.columns}
                dataSource={[...tracking.rows]}
                expandable={historyResponsive.expandable}
                fullWidth
                loading={tracking.loading}
                pagination={readTablePagination(
                  trackingPaging,
                  tracking.total,
                  setTrackingPaging,
                )}
              />
            ) : null}
            {activeTab === 'history' ? (
              <Table
                actions={historyTableActions}
                columns={historyResponsive.columns}
                dataSource={[...history.rows]}
                expandable={historyResponsive.expandable}
                fullWidth
                loading={history.loading}
                pagination={readTablePagination(
                  historyPaging,
                  history.total,
                  setHistoryPaging,
                )}
              />
            ) : null}
          </Section>
        </SectionGroup>
      </BPMPageContainer>
  );
}

/**
 * One tab's rows for the current member and paging. Only the latest request
 * may write, so paging quickly cannot let an earlier page's late answer
 * replace the one asked for last. Nothing is read while `enabled` is false.
 * A page past the end (the list shrank since it was chosen) moves to the last
 * page instead of showing an empty table.
 */
function useTabPage<TRow>(
  memberId: string | null,
  {
    enabled,
    paging,
    setPaging,
  }: Readonly<{
    enabled: boolean;
    paging: TabPaging;
    setPaging: (paging: TabPaging) => void;
  }>,
  onError: (message: string | null) => void,
  load: (
    memberId: string,
    paging: TabPaging,
  ) => Promise<Readonly<{ rows: readonly TRow[]; total: number }>>,
): TabPage<TRow> {
  const [state, setState] = useState<TabPage<TRow>>({
    loading: true,
    rows: [],
    total: 0,
  });
  const latestRequestRef = useRef(0);
  const loadRef = useRef(load);

  loadRef.current = load;

  const refresh = useCallback(async (): Promise<void> => {
    const request = latestRequestRef.current + 1;

    latestRequestRef.current = request;

    if (!memberId) {
      setState({ loading: false, rows: [], total: 0 });

      return;
    }

    setState((previous) => ({ ...previous, loading: true }));

    try {
      const loaded = await loadRef.current(memberId, paging);

      if (latestRequestRef.current !== request) {
        return;
      }

      const lastPage = Math.max(1, Math.ceil(loaded.total / paging.pageSize));

      if (!loaded.rows.length && paging.page > lastPage) {
        setPaging({ ...paging, page: lastPage });

        return;
      }

      setState({ loading: false, ...loaded });
    } catch (requestError: unknown) {
      if (latestRequestRef.current === request) {
        onError(readErrorMessage(requestError));
        setState((previous) => ({ ...previous, loading: false }));
      }
    }
  }, [memberId, onError, paging, setPaging]);

  useEffect((): void => {
    if (enabled) {
      void refresh();
    }
  }, [enabled, refresh]);

  return state;
}

async function readRows<TRow>(
  page: MemberTaskPage,
  toRows: (tasks: readonly TaskRecord[]) => Promise<TRow[]>,
): Promise<Readonly<{ rows: readonly TRow[]; total: number }>> {
  return { rows: await toRows(page.tasks), total: page.totalCount };
}

function readTablePagination(
  paging: TabPaging,
  total: number,
  setPaging: (paging: TabPaging) => void,
): Readonly<{
  current: number;
  onChange: (page: number) => void;
  onChangePageSize: (pageSize: number) => void;
  pageSize: number;
  pageSizeLabel: string;
  pageSizeOptions: number[];
  renderResultSummary: (from: number, to: number, total: number) => string;
  showPageSizeOptions: boolean;
  total: number;
}> {
  return {
    current: paging.page,
    onChange: (page: number): void => setPaging({ ...paging, page }),
    onChangePageSize: (pageSize: number): void =>
      setPaging({ page: 1, pageSize }),
    pageSize: paging.pageSize,
    pageSizeLabel: '每頁筆數',
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    renderResultSummary: (from: number, to: number, count: number): string =>
      `顯示 ${from}-${to} 筆，共 ${count} 筆`,
    showPageSizeOptions: true,
    total,
  };
}

function readReturnedSectionHint(
  hasRows: boolean,
  truncated: boolean,
): string {
  if (!hasRows) {
    return `前 ${RETURNED_INSTANCE_PAGE_SIZE} 筆被退回的案件中沒有你發起的，可能還有其他被退回的案件，請到「我發起的」查看。`;
  }

  return truncated
    ? '你發起的案件被退回，請修改後重新送出。可能還有其他被退回的案件，請到「我發起的」查看。'
    : '你發起的案件被退回，請修改後重新送出。';
}

/**
 * Returned cases are a side list: a failure here, in the request or in reading
 * its rows, hides that section instead of taking the pending and history tasks
 * down with it.
 */
async function readReturnedInstances(
  currentMemberId: string,
): Promise<Readonly<{
  rows: readonly ReturnedInstanceRow[];
  truncated: boolean;
}> | null> {
  try {
    // SENT also lists cases filed on someone else's behalf; only the
    // initiator may resubmit, so those are filtered out here.
    const page: ApprovalInstancesPageResult = await listApprovalInstancesPage({
      page: 1,
      pageSize: RETURNED_INSTANCE_PAGE_SIZE,
      searchText: null,
      state: 'RETURNED',
      templateId: null,
      view: 'SENT',
    });

    return {
      rows: readReturnedInstanceRows(page.instances, currentMemberId),
      // The total includes cases filed for someone else, so compare it with
      // what this page fetched rather than with the rows kept.
      truncated: page.totalCount > page.instances.length,
    };
  } catch {
    return null;
  }
}

function readReturnedInstanceRows(
  instances: readonly ApprovalInstanceRecord[],
  currentMemberId: string,
): readonly ReturnedInstanceRow[] {
  return instances
    .filter(
      (instance): boolean => instance.initiatorMemberId === currentMemberId,
    )
    .map(
      (instance): ReturnedInstanceRow => ({
        caseTitle: readApprovalInstanceCaseTitle(instance),
        id: instance.id,
        key: instance.id,
        startedAt: instance.startedAt,
      }),
    );
}

async function readInboxTaskRows(
  tasks: readonly TaskRecord[],
): Promise<InboxTaskRow[]> {
  const instances = await readTaskInstances(tasks);

  return tasks.map(
    (task, index): InboxTaskRow => ({
      ...task,
      caseTitle: readTaskCaseTitle(task, instances[index] ?? null),
      key: task.id,
      nodeText: readTaskNodeText(task),
      slaStatusColor: readSlaStatusColor(task.slaDueAt),
      slaStatusText: readSlaStatusText(task.slaDueAt),
      statusLabel: readTaskStatusLabel(task.status),
    }),
  );
}

async function readApprovalHistoryRows(
  tasks: readonly TaskRecord[],
  currentMemberId: string,
): Promise<ApprovalHistoryRow[]> {
  const [decisionLists, instances] = await Promise.all([
    Promise.all(tasks.map((task) => listTaskDecisions(task.id))),
    readTaskInstances(tasks),
  ]);

  return tasks.map((task, index): ApprovalHistoryRow => {
    const decisions = decisionLists[index] ?? [];
    const decision = readLatestOwnTaskDecision(decisions, currentMemberId);
    const instance = instances[index] ?? null;

    return {
      ...task,
      caseTitle: readTaskCaseTitle(task, instance),
      decisionAction: decision?.action ?? null,
      decisionComment: decision?.comment ?? null,
      decisionCommentText: readDecisionCommentText(decision?.comment ?? null),
      decisionLabel: readTaskDecisionLabel(decision?.action ?? null),
      // completedAt is when the last signer finished, so it can stand in only
      // when the task has no decisions at all.
      decidedAt:
        decision?.decidedAt ??
        (decisions.length === 0 ? task.completedAt : null),
      instanceState: instance?.state ?? null,
      instanceStateLabel: readInstanceStateLabel(instance?.state ?? null),
      key: task.id,
      nodeText: readTaskNodeText(task),
    };
  });
}

async function readTaskInstances(
  tasks: readonly TaskRecord[],
): Promise<readonly (ApprovalInstanceRecord | null)[]> {
  return Promise.all(
    tasks.map(async (task): Promise<ApprovalInstanceRecord | null> => {
      try {
        return (await readApprovalInstance(task.instanceId)).instance;
      } catch {
        return null;
      }
    }),
  );
}

function readTaskCaseTitle(
  task: TaskRecord,
  instance: ApprovalInstanceRecord | null,
): string {
  return instance ? readApprovalInstanceCaseTitle(instance) : task.instanceId;
}

// A sequential or countersign task holds decisions from several signers, so
// the newest one on the task can be somebody else's. A delegate is the one
// recorded as deciding, and a principal never gets the delegated task in this
// list.
function readLatestOwnTaskDecision(
  decisions: readonly TaskDecisionRecord[],
  currentMemberId: string,
): TaskDecisionRecord | null {
  return readLatestTaskDecision(
    decisions.filter(
      (decision): boolean => decision.decidedByMemberId === currentMemberId,
    ),
  );
}

function readTaskDecisionLabel(
  action: TaskDecisionRecord['action'] | null,
): string {
  if (action === 'APPROVED') {
    return '同意';
  }

  if (action === 'REJECTED') {
    return '拒絕';
  }

  if (action === 'RETURNED') {
    return '退回';
  }

  if (action === 'TRANSFERRED') {
    return '轉派';
  }

  return '未記錄';
}

function readTaskDecisionColor(
  action: TaskDecisionRecord['action'] | null,
): 'text-error' | 'text-neutral' | 'text-success' {
  if (action === 'APPROVED') {
    return 'text-success';
  }

  if (action === 'REJECTED' || action === 'RETURNED') {
    return 'text-error';
  }

  return 'text-neutral';
}

function readInstanceStateLabel(
  state: ApprovalInstanceRecord['state'] | null,
): string {
  if (state === 'RUNNING') {
    return '進行中';
  }

  if (state === 'APPROVED') {
    return '已通過';
  }

  if (state === 'REJECTED') {
    return '已拒絕';
  }

  if (state === 'RETURNED') {
    return '已退回';
  }

  if (state === 'CANCELLED') {
    return '已取消';
  }

  if (state === 'EXPIRED') {
    return '已逾期';
  }

  if (state === 'DRAFT') {
    return '草稿';
  }

  return '-';
}

function readInstanceStateColor(
  state: ApprovalInstanceRecord['state'] | null,
): 'text-error' | 'text-neutral' | 'text-success' {
  if (state === 'APPROVED') {
    return 'text-success';
  }

  if (state === 'REJECTED' || state === 'CANCELLED' || state === 'EXPIRED') {
    return 'text-error';
  }

  return 'text-neutral';
}

function readDecisionCommentText(comment: string | null): string {
  const trimmedComment = comment?.trim() ?? '';

  return trimmedComment || '-';
}

function formatHistoryDateTime(value: string | null): string {
  return formatDateTime(value);
}

function readSlaStatusText(value: string | null): string {
  if (!value) {
    return '-';
  }

  const dueAt = new Date(value).getTime();
  const now = Date.now();
  const diffMs = Math.abs(dueAt - now);
  const label = formatDuration(diffMs);

  return dueAt < now ? `已逾期 ${label}` : `剩餘 ${label}`;
}

function readSlaStatusColor(
  value: string | null,
): 'text-error' | 'text-neutral' | 'text-success' {
  if (!value) {
    return 'text-neutral';
  }

  return new Date(value).getTime() < Date.now() ? 'text-error' : 'text-success';
}

function formatDuration(value: number): string {
  const totalMinutes = Math.max(1, Math.ceil(value / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}天 ${hours}小時`;
  }

  if (hours > 0) {
    return `${hours}小時 ${minutes}分鐘`;
  }

  return `${minutes}分鐘`;
}

function readTaskStatusLabel(status: TaskRecord['status']): string {
  if (status === 'PENDING') {
    return '待處理';
  }

  if (status === 'IN_PROGRESS') {
    return '處理中';
  }

  if (status === 'COMPLETED') {
    return '已完成';
  }

  if (status === 'TRANSFERRED') {
    return '已轉派';
  }

  if (status === 'CANCELLED') {
    return '已取消';
  }

  return status;
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '發生未知錯誤';
}
