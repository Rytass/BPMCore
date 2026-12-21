'use client';

import { useCompactViewport } from '../../../lib/responsive';
import {
  ChangeEvent,
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BaseCard,
  Filter,
  FilterArea,
  FilterLine,
  FormField,
  Input,
  Modal,
  PageHeader,
  Section,
  SectionGroup,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import type { TableActions } from '@mezzanine-ui/core/table';
import { formatMemberLabel } from '../../../lib/format-member-label';
import {
  BPMPageContainer,
  BPMResponsiveTable,
  type BPMResponsiveColumn,
  useContainerWidth,
} from '../../../lib/responsive';
import styles from './users.module.scss';
import { MemberTaskReassignModal } from './MemberTaskReassignModal';
import {
  listMemberDirectoryPage,
  MemberProfileRecord,
  resolveMembers,
} from '@rytass/bpm-core-client';
import {
  listMemberships,
  MembershipRecord,
  OrgUnitRecord,
  PositionRecord,
  readOrganizationDashboard,
  readResolvedManager,
  ResolvedManagerRecord,
} from '@rytass/bpm-core-client/organization';
import {
  type InactiveMemberWithOpenTasksRecord,
  listInactiveMembersWithOpenTasks,
} from '@rytass/bpm-core-client/workflow';

type MemberRow = Readonly<
  Record<string, unknown> &
    MemberProfileRecord & {
      key: string;
    }
>;

type InactiveMemberRow = Readonly<
  Record<string, unknown> &
    InactiveMemberWithOpenTasksRecord & {
      key: string;
    }
>;

const MEMBER_PAGE_SIZE_OPTIONS = [10, 20, 50];

export function AdminUsersView(): ReactElement {
  const [detailMember, setDetailMember] = useState<MemberProfileRecord | null>(
    null,
  );
  const [detailMemberships, setDetailMemberships] = useState<
    readonly MembershipRecord[]
  >([]);
  const [detailManagerProfile, setDetailManagerProfile] =
    useState<MemberProfileRecord | null>(null);
  const [detailResolvedManager, setDetailResolvedManager] =
    useState<ResolvedManagerRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inactiveMembers, setInactiveMembers] = useState<
    readonly InactiveMemberWithOpenTasksRecord[]
  >([]);
  const [inactiveMembersError, setInactiveMembersError] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [memberPage, setMemberPage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState(10);
  const [memberTotalCount, setMemberTotalCount] = useState(0);
  const [members, setMembers] = useState<readonly MemberProfileRecord[]>([]);
  const [orgUnits, setOrgUnits] = useState<readonly OrgUnitRecord[]>([]);
  const [positions, setPositions] = useState<readonly PositionRecord[]>([]);
  const [reassignMember, setReassignMember] =
    useState<MemberProfileRecord | null>(null);
  const [searchText, setSearchText] = useState('');

  const orgUnitsById = useMemo(
    (): ReadonlyMap<string, OrgUnitRecord> =>
      new Map(orgUnits.map((orgUnit) => [orgUnit.id, orgUnit])),
    [orgUnits],
  );
  const positionsById = useMemo(
    (): ReadonlyMap<string, PositionRecord> =>
      new Map(positions.map((position) => [position.id, position])),
    [positions],
  );

  const pageRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(pageRef);

  const refreshMembers = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);

    try {
      const [memberPageResult, organization] = await Promise.all([
        listMemberDirectoryPage({
          page: memberPage,
          pageSize: memberPageSize,
          searchText,
        }),
        readOrganizationDashboard(),
      ]);

      setMembers(memberPageResult.members);
      setMemberTotalCount(memberPageResult.totalCount);
      setOrgUnits(organization.orgUnits);
      setPositions(organization.positions);
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [memberPage, memberPageSize, searchText]);

  useEffect((): void => {
    void refreshMembers();
  }, [refreshMembers]);

  const latestInactiveRequestRef = useRef(0);

  // Loaded on its own so a failure here leaves the member directory usable.
  // Only the latest request may write: a reload started when the reassignment
  // closes must not be overwritten by an earlier one answering late.
  const refreshInactiveMembers = useCallback(async (): Promise<void> => {
    const request = latestInactiveRequestRef.current + 1;

    latestInactiveRequestRef.current = request;

    try {
      const loaded = await listInactiveMembersWithOpenTasks();

      if (latestInactiveRequestRef.current === request) {
        setInactiveMembers(loaded);
        setInactiveMembersError(null);
      }
    } catch (requestError: unknown) {
      if (latestInactiveRequestRef.current === request) {
        setInactiveMembersError(readErrorMessage(requestError));
      }
    }
  }, []);

  useEffect((): void => {
    void refreshInactiveMembers();
  }, [refreshInactiveMembers]);

  const inactiveMemberRows = useMemo(
    (): InactiveMemberRow[] =>
      inactiveMembers.map(
        (member): InactiveMemberRow => ({ ...member, key: member.memberId }),
      ),
    [inactiveMembers],
  );
  const inactiveMemberColumns = useMemo(
    (): BPMResponsiveColumn<InactiveMemberRow>[] => [
      { dataIndex: 'name', key: 'name', title: '姓名', width: 160 },
      // No width on 信箱: it takes whatever the table has left.
      { dataIndex: 'email', key: 'email', title: '信箱' },
      {
        dataIndex: 'openTaskCount',
        key: 'openTaskCount',
        title: '待簽數',
        width: 96,
      },
    ],
    [],
  );
  const inactiveMemberActions = useMemo(
    (): TableActions<InactiveMemberRow> => ({
      render: (): ReturnType<TableActions<InactiveMemberRow>['render']> => [
        {
          name: '改派待辦',
          onClick: (record): void => {
            setReassignMember({
              customFieldsJson: '{}',
              email: record.email,
              memberId: record.memberId,
              name: record.name,
            });
          },
        },
      ],
      variant: 'base-secondary',
      width: 112,
    }),
    [],
  );

  const rows = useMemo(
    (): MemberRow[] =>
      members.map((member) => ({
        ...member,
        key: member.memberId,
      })),
    [members],
  );

  const openDetail = useCallback(
    async (member: MemberProfileRecord): Promise<void> => {
      setDetailMember(member);
      setDetailManagerProfile(null);
      setError(null);

      try {
        const [memberships, resolvedManager] = await Promise.all([
          listMemberships({ memberId: member.memberId }),
          readResolvedManager(member.memberId),
        ]);

        setDetailMemberships(memberships);
        setDetailResolvedManager(resolvedManager);
        setDetailManagerProfile(
          (
            await resolveMembers(
              resolvedManager.managerMemberId
                ? [resolvedManager.managerMemberId]
                : [],
            )
          )[0] ?? null,
        );
      } catch (requestError: unknown) {
        setError(readErrorMessage(requestError));
      }
    },
    [],
  );

  const columns = useMemo(
    (): BPMResponsiveColumn<MemberRow>[] => [
      { dataIndex: 'name', key: 'name', title: '姓名', width: 160 },
      // No width on 信箱: it takes whatever the table has left.
      { dataIndex: 'email', key: 'email', title: '信箱' },
    ],
    [],
  );
  const tableActions = useMemo(
    (): TableActions<MemberRow> => ({
      render: (): ReturnType<TableActions<MemberRow>['render']> => [
        {
          name: '檢視',
          onClick: (record): void => {
            void openDetail(record);
          },
        },
        {
          name: '改派待辦',
          onClick: (record): void => {
            setReassignMember(record);
          },
        },
      ],
      variant: 'base-secondary',
      width: 176,
    }),
    [openDetail],
  );

  function closeDetail(): void {
    setDetailMember(null);
    setDetailManagerProfile(null);
    setDetailMemberships([]);
    setDetailResolvedManager(null);
  }

  return (
    <BPMPageContainer ref={pageRef}>
      <PageHeader>
        <ContentHeader
          title="會員對照"
        />
      </PageHeader>

      <SectionGroup>
        {inactiveMemberRows.length || inactiveMembersError ? (
          <Section
            contentHeader={
              <ContentHeader
                title="已停用、仍有待簽的會員"
              />
            }
          >
            <div data-inactive-members="">
              {inactiveMembersError ? (
                <Typography color="text-error" variant="body">
                  {inactiveMembersError}
                </Typography>
              ) : (
                <BPMResponsiveTable
                  actions={inactiveMemberActions}
                  columns={inactiveMemberColumns}
                  containerWidth={containerWidth}
                  dataSource={inactiveMemberRows}
                />
              )}
            </div>
          </Section>
        ) : null}
        <Section
          filterArea={
            <FilterArea className={styles.memberFilterArea}>
              <FilterLine>
                <Filter span={3}>
                  <FormField
                    fullWidth
                    layout={FormFieldLayout.VERTICAL}
                    name="memberSearchText"
                  >
                    <Input
                      fullWidth
                      onChange={(
                        event: ChangeEvent<HTMLInputElement>,
                      ): void => {
                        setSearchText(event.target.value);
                        setMemberPage(1);
                      }}
                      placeholder="搜尋姓名或信箱"
                      size="sub"
                      value={searchText}
                      variant="base"
                    />
                  </FormField>
                </Filter>
              </FilterLine>
            </FilterArea>
          }
        >
          {error ? (
            <Typography color="text-error" variant="body">
              {error}
            </Typography>
          ) : null}
          <BPMResponsiveTable
            actions={tableActions}
            columns={columns}
            containerWidth={containerWidth}
            dataSource={rows}
            loading={loading}
            pagination={{
              current: memberPage,
              onChange: (page): void => {
                setMemberPage(page);
              },
              onChangePageSize: (pageSize): void => {
                setMemberPage(1);
                setMemberPageSize(pageSize);
              },
              pageSize: memberPageSize,
              pageSizeLabel: '每頁筆數',
              pageSizeOptions: MEMBER_PAGE_SIZE_OPTIONS,
              renderResultSummary: (from, to, total): string =>
                `顯示 ${from}-${to} 筆，共 ${total} 筆`,
              showPageSizeOptions: true,
              total: memberTotalCount,
            }}
          />
        </Section>
      </SectionGroup>

      <MemberTaskReassignModal
        member={reassignMember}
        onClose={(): void => {
          setReassignMember(null);
          // A reassignment may have cleared someone off the list.
          void refreshInactiveMembers();
        }}
      />

      <MemberDetailModal
        managerProfile={detailManagerProfile}
        member={detailMember}
        memberships={detailMemberships}
        onClose={closeDetail}
        orgUnitsById={orgUnitsById}
        positionsById={positionsById}
        resolvedManager={detailResolvedManager}
      />
    </BPMPageContainer>
  );
}

function MemberDetailModal({
  managerProfile,
  member,
  memberships,
  onClose,
  orgUnitsById,
  positionsById,
  resolvedManager,
}: {
  readonly managerProfile: MemberProfileRecord | null;
  readonly member: MemberProfileRecord | null;
  readonly memberships: readonly MembershipRecord[];
  readonly onClose: () => void;
  readonly orgUnitsById: ReadonlyMap<string, OrgUnitRecord>;
  readonly positionsById: ReadonlyMap<string, PositionRecord>;
  readonly resolvedManager: ResolvedManagerRecord | null;
}): ReactElement {
  const compactViewport = useCompactViewport();

  return (
    <Modal
      fullScreen={compactViewport}
      cancelText="關閉"
      confirmText="關閉"
      modalType="standard"
      onCancel={onClose}
      onClose={onClose}
      onConfirm={onClose}
      open={Boolean(member)}
      showModalFooter
      showModalHeader
      size="regular"
      title={member?.name ?? '會員明細'}
    >
      {member ? (
        <div className={styles.detailFields}>
          <BaseCard title="基本資料">
            <div className={styles.detailSection}>
              <Typography variant="body">
                信箱：{member.email?.trim() ? member.email : '未設定'}
              </Typography>
            </div>
          </BaseCard>
          <BaseCard title="BPM 組織歸屬">
            <div className={styles.membershipList}>
              {memberships.length ? (
                memberships.map((membership) => (
                  <Typography key={membership.id} variant="body">
                    {readOrgUnitLabel(orgUnitsById.get(membership.orgUnitId))}
                    {' / '}
                    {membership.positionId
                      ? readPositionLabel(
                          positionsById.get(membership.positionId),
                        )
                      : '未指定職位'}
                    {' / '}
                    {membership.isPrimary ? '主要' : '一般'}
                  </Typography>
                ))
              ) : (
                <Typography color="text-neutral" variant="body">
                  尚未建立 BPM 組織歸屬
                </Typography>
              )}
            </div>
          </BaseCard>
          <BaseCard title="主管解析">
            <Typography variant="body">
              {resolvedManager?.managerMemberId
                ? readMemberLabel(managerProfile)
                : '尚未解析到主管'}
            </Typography>
          </BaseCard>
        </div>
      ) : null}
    </Modal>
  );
}

function readOrgUnitLabel(orgUnit: OrgUnitRecord | undefined): string {
  return orgUnit ? `${orgUnit.name} · ${orgUnit.code}` : '未知組織';
}

function readPositionLabel(position: PositionRecord | undefined): string {
  return position ? `${position.name} · ${position.code}` : '未知職位';
}

function readMemberLabel(member: MemberProfileRecord | null): string {
  return member
    ? formatMemberLabel(member.name, member.email, 'dot')
    : '主管資料尚未載入';
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '讀取會員資料失敗。';
}
