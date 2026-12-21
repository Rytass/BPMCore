'use client';

import type { ChangeEvent, Key, ReactElement } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Filter,
  FilterArea,
  FilterLine,
  FormField,
  Input,
  Section,
  SectionGroup,
  Select,
  Tab,
  TabItem,
  Typography,
} from '@mezzanine-ui/react';
import { PlusIcon } from '@mezzanine-ui/icons';
import type { DropdownOption } from '@mezzanine-ui/core/dropdown/dropdown';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import type { TableActions } from '@mezzanine-ui/core/table';
import {
  defaultBrowserSearchParams,
  useRouterAdapter,
} from '../../lib/router-adapter';
import { useBPMRoutes } from '../../lib/routes-config';
import {
  BPMPageActions,
  BPMPageContainer,
  useContainerWidth,
  BPMResponsiveTable,
  type BPMResponsiveColumn,
} from '../../lib/responsive';
import {
  ApprovalTemplateListRecord,
  ApprovalTemplateListStatus,
  ApprovalTemplateRecord,
  ApprovalTemplateCategoryRecord,
  activateApprovalTemplate,
  deactivateApprovalTemplate,
  listApprovalTemplateCategoriesPage,
  listApprovalTemplatesPage,
  resolveMemberOptions,
} from '@rytass/bpm-core-client/template';
import { listLaunchableTemplates } from '@rytass/bpm-core-client/workflow';
import { CreateTemplateModal } from './CreateTemplateModal';
import styles from './templates.module.scss';
import {
  formatLastEdited,
  formatLatestPublished,
} from './template-list-format';

/** Query flag that opens the create modal; the removed `/templates/compose` route redirects here. */
export const CREATE_TEMPLATE_QUERY_PARAM = 'create';

const TEMPLATE_PAGE_SIZE_OPTIONS = [10, 20, 50];
const TEMPLATE_STATUS_TABS: readonly {
  readonly key: TemplateStatusTabKey;
  readonly label: string;
}[] = [
  { key: 'ALL', label: '全部' },
  { key: 'PUBLISHED', label: '已發布' },
  { key: 'UNPUBLISHED_CHANGES', label: '有未發布變更' },
  { key: 'DRAFT', label: '草稿' },
  { key: 'INACTIVE', label: '已停用' },
];

const TEMPLATE_CATEGORY_PAGE_SIZE = 100;

export interface TemplateCategoryOption {
  readonly categoryId: string | null;
  readonly id: string;
  readonly name: string;
}

/** `INACTIVE` filters on the activation flag; the others on the publication status. */
type TemplateStatusTabKey = 'ALL' | 'INACTIVE' | ApprovalTemplateListStatus;

type TemplateDisplayStatus = 'INACTIVE' | ApprovalTemplateListStatus;

type TemplateActionId = 'copy' | 'launch' | 'toggle' | 'versions';

type TemplateRow = Readonly<
  Record<string, unknown> &
    ApprovalTemplateRecord & {
      categoryLabel: string;
      key: string;
      lastEdited: string;
      latestPublished: string;
      status: TemplateDisplayStatus;
    }
>;

export function TemplatesView(): ReactElement {
  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const [templates, setTemplates] = useState<
    readonly ApprovalTemplateListRecord[]
  >([]);
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategoryOption>(
    UNCATEGORIZED_TEMPLATE_FILTER_OPTION,
  );
  const [categoryOptions, setCategoryOptions] = useState<
    readonly TemplateCategoryOption[]
  >([]);
  const [launchableTemplateIds, setLaunchableTemplateIds] = useState<
    ReadonlySet<string>
  >(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [templatePage, setTemplatePage] = useState(1);
  const [templatePageSize, setTemplatePageSize] = useState(10);
  const [templateSearchText, setTemplateSearchText] = useState('');
  const [searchTextDraft, setSearchTextDraft] = useState('');
  const [categoryDraft, setCategoryDraft] = useState<TemplateCategoryOption>(
    UNCATEGORIZED_TEMPLATE_FILTER_OPTION,
  );
  const [memberNames, setMemberNames] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const [copySource, setCopySource] = useState<TemplateSourceOption | null>(
    null,
  );
  const [templateStatus, setTemplateStatus] =
    useState<TemplateStatusTabKey>('ALL');
  const [templateTotalCount, setTemplateTotalCount] = useState(0);
  const [activationPendingTemplateId, setActivationPendingTemplateId] =
    useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const refreshRequestIdRef = useRef(0);

  useEffect((): void => {
    const searchParams = router.searchParams
      ? router.searchParams()
      : defaultBrowserSearchParams();

    if (searchParams.get(CREATE_TEMPLATE_QUERY_PARAM) === '1') {
      setCreateOpen(true);
      router.replace(routes.templates());
    }
  }, [router, routes]);

  const refreshTemplates = useCallback(async (): Promise<void> => {
    const requestId = refreshRequestIdRef.current + 1;
    refreshRequestIdRef.current = requestId;
    setLoading(true);
    setError(null);
    setLaunchableTemplateIds(new Set());

    void listLaunchableTemplates()
      .then((nextLaunchableTemplates): void => {
        if (requestId !== refreshRequestIdRef.current) {
          return;
        }

        setLaunchableTemplateIds(
          new Set(nextLaunchableTemplates.map((template) => template.id)),
        );
      })
      .catch((): void => {
        if (requestId === refreshRequestIdRef.current) {
          setLaunchableTemplateIds(new Set());
        }
      });

    try {
      const [templatePageResult, activeCategoryPageResult] = await Promise.all([
        listApprovalTemplatesPage({
          categoryId: categoryFilter.categoryId,
          page: templatePage,
          pageSize: templatePageSize,
          searchText: templateSearchText,
          activationStatus: templateStatus === 'INACTIVE' ? 'INACTIVE' : null,
          status:
            templateStatus === 'ALL' || templateStatus === 'INACTIVE'
              ? null
              : templateStatus,
        }),
        listApprovalTemplateCategoriesPage({
          page: 1,
          pageSize: TEMPLATE_CATEGORY_PAGE_SIZE,
          searchText: '',
          status: 'ACTIVE',
        }),
      ]);

      if (requestId !== refreshRequestIdRef.current) {
        return;
      }

      setCategoryOptions([
        ...activeCategoryPageResult.categories.map(readCategoryOption),
      ]);
      setTemplates(templatePageResult.templates);
      setTemplateTotalCount(templatePageResult.totalCount);

      const editorIds = [
        ...new Set(
          templatePageResult.templates.flatMap((template) =>
            template.updatedByMemberId ? [template.updatedByMemberId] : [],
          ),
        ),
      ];

      void resolveMemberOptions(editorIds)
        .then((members): void => {
          if (requestId === refreshRequestIdRef.current) {
            setMemberNames(
              new Map(members.map((member) => [member.memberId, member.name])),
            );
          }
        })
        .catch((): void => undefined);
    } catch (requestError: unknown) {
      if (requestId === refreshRequestIdRef.current) {
        setError(readErrorMessage(requestError));
      }
    } finally {
      if (requestId === refreshRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    categoryFilter,
    templatePage,
    templatePageSize,
    templateSearchText,
    templateStatus,
  ]);

  useEffect((): void => {
    void refreshTemplates();
  }, [refreshTemplates]);

  const toggleTemplateActivation = useCallback(
    async (template: ApprovalTemplateRecord): Promise<void> => {
      setActivationPendingTemplateId(template.id);
      setError(null);

      try {
        await (template.isActive
          ? deactivateApprovalTemplate(template.id)
          : activateApprovalTemplate(template.id));
        await refreshTemplates();
      } catch (requestError: unknown) {
        setError(readErrorMessage(requestError));
      } finally {
        setActivationPendingTemplateId(null);
      }
    },
    [refreshTemplates],
  );

  const rows = useMemo(
    (): TemplateRow[] =>
      templates.map((template) => ({
        ...template,
        categoryLabel: readTemplateCategoryLabel(template),
        key: template.id,
        lastEdited: formatLastEdited(
          template.updatedByMemberId
            ? memberNames.get(template.updatedByMemberId)
            : null,
          template.updatedAt,
        ),
        latestPublished: formatLatestPublished(
          template.currentVersionNumber,
          template.currentVersionPublishedAt,
        ),
        status: template.isActive
          ? readTemplateListStatus(template)
          : 'INACTIVE',
      })),
    [memberNames, templates],
  );
  const pageRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(pageRef);
  const allColumns = useMemo(
    (): readonly BPMResponsiveColumn<TemplateRow>[] => [
      // No width on 模板名稱: it takes whatever the table has left. Priority 1
      // (名稱, 狀態, 分類) fits the medium tier.
      {
        key: 'name',
        render: (record: TemplateRow): ReactElement => (
          <Button
            onClick={(): void =>
              router.push(routes.templateDesigner(record.id))
            }
            size="sub"
            variant="base-text-link"
          >
            {record.name}
          </Button>
        ),
        title: '模板名稱',
      },
      {
        key: 'status',
        render: (record: TemplateRow): ReactElement => (
          <TemplateStatusBadge status={record.status} />
        ),
        title: '狀態',
        width: 140,
      },
      {
        key: 'category',
        render: (record: TemplateRow): ReactElement => (
          <TemplateCategoryLabel record={record} />
        ),
        title: '分類',
        width: 140,
      },
      {
        dataIndex: 'latestPublished',
        key: 'latestPublished',
        priority: 2,
        title: '最近發布',
        width: 160,
      },
      {
        dataIndex: 'lastEdited',
        key: 'lastEdited',
        priority: 2,
        title: '最近編輯',
        width: 200,
      },
    ],
    [router, routes],
  );
  const tableActions = useMemo(
    (): TableActions<TemplateRow> => ({
      render: (record): ReturnType<TableActions<TemplateRow>['render']> => [
        {
          name: '編輯',
          onClick: (): void => router.push(routes.templateDesigner(record.id)),
          variant: 'base-text-link',
        },
        {
          disabled: (template): boolean =>
            activationPendingTemplateId === template.id,
          onSelect: (option): void => {
            switch (option.id as TemplateActionId) {
              case 'launch':
                router.push(routes.caseNew(record.id));
                break;
              case 'versions':
                router.push(routes.templateVersions(record.id));
                break;
              case 'copy':
                setCopySource({ id: record.id, name: record.name });
                setCreateOpen(true);
                break;
              case 'toggle':
                void toggleTemplateActivation(record);
                break;
            }
          },
          options: readTemplateActionOptions(
            record,
            launchableTemplateIds.has(record.id),
          ),
          type: 'dropdown',
          variant: 'base-text-link',
        },
      ],
      variant: 'base-text-link',
      width: 120,
    }),
    [
      activationPendingTemplateId,
      launchableTemplateIds,
      router,
      routes,
      toggleTemplateActivation,
    ],
  );

  return (
    <BPMPageContainer ref={pageRef}>
      <>
        <BPMPageActions
            actions={[
              {
                key: 'categories',
                label: '管理分類',
                onClick: (): void => router.push(routes.templateCategories()),
                variant: 'base-secondary',
              },
              {
                icon: PlusIcon,
                key: 'create',
                label: '建立模板',
                onClick: (): void => {
                  setCopySource(null);
                  setCreateOpen(true);
                },
                variant: 'base-primary',
              },
            ]}
            title="簽核模板"
          />

        <SectionGroup>
          <Section
            filterArea={
              <FilterArea
                className={styles.templatesListFilterArea}
                onReset={(): void => {
                  setSearchTextDraft('');
                  setCategoryDraft(UNCATEGORIZED_TEMPLATE_FILTER_OPTION);
                  setTemplateSearchText('');
                  setCategoryFilter(UNCATEGORIZED_TEMPLATE_FILTER_OPTION);
                  setTemplatePage(1);
                }}
                onSubmit={(): void => {
                  setTemplateSearchText(searchTextDraft);
                  setCategoryFilter(categoryDraft);
                  setTemplatePage(1);
                }}
                resetText="重設"
                size="sub"
                submitText="查詢"
              >
                <FilterLine>
                  <Filter span={3}>
                    <FormField
                      fullWidth
                      layout={FormFieldLayout.VERTICAL}
                      name="templateSearchText"
                    >
                      <Input
                        fullWidth
                        onChange={(
                          event: ChangeEvent<HTMLInputElement>,
                        ): void => {
                          setSearchTextDraft(event.target.value);
                        }}
                        placeholder="關鍵字：搜尋模板名稱、分類或描述"
                        size="sub"
                        value={searchTextDraft}
                        variant="base"
                      />
                    </FormField>
                  </Filter>
                  <Filter span={2}>
                    <FormField
                      fullWidth
                      layout={FormFieldLayout.VERTICAL}
                      name="templateCategoryFilter"
                    >
                      <Select
                        clearable={false}
                        fullWidth
                        onChange={(option): void => {
                          setCategoryDraft(
                            readCategoryFilterOption(option, categoryOptions),
                          );
                        }}
                        options={[
                          UNCATEGORIZED_TEMPLATE_FILTER_OPTION,
                          ...categoryOptions,
                        ]}
                        placeholder="分類"
                        renderValue={(value): string =>
                          `分類：${readTemplateCategoryFilterLabel(value)}`
                        }
                        size="sub"
                        value={categoryDraft}
                      />
                    </FormField>
                  </Filter>
                </FilterLine>
              </FilterArea>
            }
            tab={
              <Tab
                activeKey={templateStatus}
                onChange={(activeKey): void => {
                  setTemplateStatus(readTemplateStatusTabKey(activeKey));
                  setTemplatePage(1);
                }}
              >
                {TEMPLATE_STATUS_TABS.map((statusTab) => (
                  <TabItem key={statusTab.key}>{statusTab.label}</TabItem>
                ))}
              </Tab>
            }
          >
            {error ? (
              <Typography color="text-error" variant="body">
                {error}
              </Typography>
            ) : null}
            <BPMResponsiveTable
              actions={tableActions}
              actionsWidth={120}
              columns={allColumns}
              containerWidth={containerWidth}
              dataSource={rows}
              loading={loading}
              pagination={{
                current: templatePage,
                onChange: (page): void => {
                  setTemplatePage(page);
                },
                onChangePageSize: (pageSize): void => {
                  setTemplatePage(1);
                  setTemplatePageSize(pageSize);
                },
                pageSize: templatePageSize,
                pageSizeLabel: '每頁筆數',
                pageSizeOptions: TEMPLATE_PAGE_SIZE_OPTIONS,
                renderResultSummary: (from, to, total): string =>
                  `共 ${total} 筆`,
                showPageSizeOptions: true,
                total: templateTotalCount,
              }}
            />
          </Section>
        </SectionGroup>
      </>
      <CreateTemplateModal
        categoryOptions={categoryOptions}
        initialSource={copySource}
        onClose={(): void => setCreateOpen(false)}
        onCreated={(templateId): void => {
          setCreateOpen(false);
          router.push(routes.templateDesigner(templateId));
        }}
        open={createOpen}
      />
    </BPMPageContainer>
  );
}

interface TemplateSourceOption {
  readonly id: string;
  readonly name: string;
}

function readTemplateActionOptions(
  template: ApprovalTemplateRecord,
  launchable: boolean,
): DropdownOption[] {
  const options: readonly DropdownOption[] = [
    ...(launchable
      ? [{ id: 'launch' satisfies TemplateActionId, name: '發起測試申請' }]
      : []),
    { id: 'versions' satisfies TemplateActionId, name: '版本紀錄' },
    {
      id: 'copy' satisfies TemplateActionId,
      name: '複製為新模板',
      showUnderline: true,
    },
    {
      id: 'toggle' satisfies TemplateActionId,
      name: template.isActive ? '停用' : '重新啟用',
      validate: 'danger',
    },
  ];

  return [...options];
}

function readTemplateListStatus(
  template: ApprovalTemplateListRecord,
): ApprovalTemplateListStatus {
  if (!template.currentVersionId) {
    return 'DRAFT';
  }

  return template.hasDraftVersion ? 'UNPUBLISHED_CHANGES' : 'PUBLISHED';
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '發生未知錯誤';
}

function readTemplateStatusTabKey(activeKey: Key): TemplateStatusTabKey {
  if (
    activeKey === 'INACTIVE' ||
    activeKey === 'PUBLISHED' ||
    activeKey === 'UNPUBLISHED_CHANGES' ||
    activeKey === 'DRAFT'
  ) {
    return activeKey;
  }

  return 'ALL';
}

function TemplateStatusBadge({
  status,
}: {
  readonly status: TemplateDisplayStatus;
}): ReactElement {
  if (status === 'INACTIVE') {
    return <Badge size="sub" text="已停用" variant="dot-inactive" />;
  }

  if (status === 'PUBLISHED') {
    return <Badge size="sub" text="已發布" variant="dot-success" />;
  }

  if (status === 'UNPUBLISHED_CHANGES') {
    return <Badge size="sub" text="有未發布變更" variant="dot-warning" />;
  }

  return <Badge size="sub" text="草稿" variant="dot-info" />;
}

function TemplateCategoryLabel({
  record,
}: {
  readonly record: TemplateRow;
}): ReactElement {
  if (record.categoryDetail?.isActive === false) {
    return (
      <Badge
        size="sub"
        text={`${record.categoryLabel}（停用）`}
        variant="dot-inactive"
      />
    );
  }

  return (
    <Typography component="span" variant="body">
      {record.categoryLabel}
    </Typography>
  );
}

const UNCATEGORIZED_TEMPLATE_FILTER_OPTION: TemplateCategoryOption = {
  categoryId: null,
  id: 'ALL_CATEGORIES',
  name: '全部分類',
};

function readCategoryOption(
  category: ApprovalTemplateCategoryRecord,
): TemplateCategoryOption {
  return {
    categoryId: category.id,
    id: category.id,
    name: category.name,
  };
}

function readCategoryFilterOption(
  value: unknown,
  options: readonly TemplateCategoryOption[],
): TemplateCategoryOption {
  if (!isRecord(value)) {
    return UNCATEGORIZED_TEMPLATE_FILTER_OPTION;
  }

  const id = typeof value.id === 'string' ? value.id : null;

  if (id === UNCATEGORIZED_TEMPLATE_FILTER_OPTION.id) {
    return UNCATEGORIZED_TEMPLATE_FILTER_OPTION;
  }

  return (
    options.find((option) => option.id === id) ??
    UNCATEGORIZED_TEMPLATE_FILTER_OPTION
  );
}

function readTemplateCategoryFilterLabel(value: unknown): string {
  if (Array.isArray(value)) {
    return UNCATEGORIZED_TEMPLATE_FILTER_OPTION.name;
  }

  if (!isRecord(value)) {
    return UNCATEGORIZED_TEMPLATE_FILTER_OPTION.name;
  }

  return typeof value.name === 'string'
    ? value.name
    : UNCATEGORIZED_TEMPLATE_FILTER_OPTION.name;
}

function readTemplateCategoryLabel(template: ApprovalTemplateRecord): string {
  return template.categoryDetail?.name ?? template.category ?? '未分類';
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}
