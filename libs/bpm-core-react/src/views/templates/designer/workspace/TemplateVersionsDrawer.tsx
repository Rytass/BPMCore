'use client';

import {
  BPM_FIT_DRAWER_CLASS_NAME,
  useCompactViewport,
} from '../../../../lib/responsive';
import {
  type CSSProperties,
  type ReactElement,
  useMemo,
  useState,
} from 'react';
import {
  Badge,
  Button,
  Dropdown,
  Modal,
  Table,
  Typography,
} from '@mezzanine-ui/react';
import { DotHorizontalIcon } from '@mezzanine-ui/icons';
import type { DropdownOption } from '@mezzanine-ui/core/dropdown/dropdown';
import Drawer from '@mezzanine-ui/react/Drawer';
import type { TableColumn } from '@mezzanine-ui/core/table';
import type {
  ApprovalTemplateVersionRecord,
  TemplateDesignerRecord,
} from '@rytass/bpm-core-client/template';
import moment from 'moment';
import {
  readTemplateChangeSummary,
  readTemplateContentOutline,
  type TemplateContentSnapshot,
} from './template-change-summary';
import { TemplateChangeTable } from './WorkspaceReviewTables';

export interface TemplateVersionsDrawerProps {
  /** What the workspace holds now (the draft, saved or not). */
  readonly draftContent: TemplateContentSnapshot;
  readonly onClose: () => void;
  /** Loads `version` into the workspace in place of the draft (unsaved). */
  readonly onReplaceDraft: (version: ApprovalTemplateVersionRecord) => void;
  readonly open: boolean;
  readonly record: TemplateDesignerRecord | null;
}

type VersionRow = Readonly<
  Record<string, unknown> & {
    key: string;
    note: string;
    publishedAt: string;
    status: ApprovalTemplateVersionRecord['status'];
    version: string;
    versionId: string;
  }
>;

const MENU_OPTIONS: DropdownOption[] = [
  { id: 'view', name: '檢視' },
  { id: 'compare', name: '與草稿比較' },
  { id: 'replace', name: '以此版本建立草稿' },
];

const NOTE_STYLE: CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-calm)',
  gridTemplateColumns: 'minmax(0, 1fr)',
  padding:
    'var(--mzn-spacing-padding-vertical-spacious) var(--mzn-spacing-padding-horizontal-spacious)',
};

/** The content a stored version holds, in the shape the comparison reads. */
export function readVersionContent(
  record: TemplateDesignerRecord,
  version: ApprovalTemplateVersionRecord,
): TemplateContentSnapshot {
  return {
    formSchema:
      record.formVersionIndex.find(
        (formVersion) => formVersion.id === version.formDefinitionVersionId,
      )?.schema ?? null,
    initiatorPolicyCel: version.initiatorPolicyCel,
    launchMode: version.launchMode,
    workflowDefinition: version.workflowDefinition,
  };
}

function readStatusBadge(
  status: ApprovalTemplateVersionRecord['status'],
  isCurrent: boolean,
): ReactElement {
  if (status === 'DRAFT') {
    return <Badge text="未發布" variant="dot-info" />;
  }

  if (isCurrent) {
    return <Badge text="使用中" variant="dot-success" />;
  }

  return <Badge text="已取代" variant="dot-inactive" />;
}

function formatDate(value: string): string {
  return moment(value).format('YYYY/MM/DD');
}

function readChangeCountText(count: number): string {
  return count === 0 ? '無內容變更' : `${count} 項變更`;
}

/** 版本紀錄: every version, a comparison with the draft, and 取代草稿. */
export function TemplateVersionsDrawer({
  draftContent,
  onClose,
  onReplaceDraft,
  open,
  record,
}: TemplateVersionsDrawerProps): ReactElement {
  const compactViewport = useCompactViewport();

  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [replaceVersionId, setReplaceVersionId] = useState<string | null>(null);
  const [viewVersionId, setViewVersionId] = useState<string | null>(null);
  const versions = useMemo(
    (): readonly ApprovalTemplateVersionRecord[] =>
      [...(record?.versions ?? [])].sort(
        (left, right) => right.version - left.version,
      ),
    [record],
  );
  const currentVersionId = record?.template.currentVersionId ?? null;
  const currentVersion =
    versions.find((version) => version.id === currentVersionId) ?? null;
  const rows = useMemo((): VersionRow[] => {
    if (record === null) {
      return [];
    }

    return versions.map((version, index): VersionRow => {
      const releaseNote = version.releaseNote?.trim() ?? '';
      const previous = versions
        .slice(index + 1)
        .find((entry) => entry.status !== 'DRAFT');
      const autoNote =
        version.status === 'DRAFT'
          ? readChangeCountText(
              readTemplateChangeSummary(
                currentVersion === null
                  ? null
                  : readVersionContent(record, currentVersion),
                draftContent,
              ).length,
            )
          : previous === undefined
            ? '首次發布'
            : readChangeCountText(
                readTemplateChangeSummary(
                  readVersionContent(record, previous),
                  readVersionContent(record, version),
                ).length,
              );

      return {
        key: version.id,
        note: releaseNote.length > 0 ? releaseNote : autoNote,
        publishedAt: version.publishedAt
          ? formatDate(version.publishedAt)
          : '—',
        status: version.status,
        version: version.status === 'DRAFT' ? '草稿' : `v${version.version}`,
        versionId: version.id,
      };
    });
  }, [currentVersion, draftContent, record, versions]);
  const columns = useMemo(
    (): TableColumn<VersionRow>[] => [
      { dataIndex: 'version', key: 'version', title: '版本', width: 72 },
      {
        key: 'status',
        render: (row): ReactElement =>
          readStatusBadge(row.status, row.versionId === currentVersionId),
        title: '狀態',
        width: 96,
      },
      {
        dataIndex: 'publishedAt',
        key: 'publishedAt',
        title: '發布',
        width: 112,
      },
      {
        key: 'note',
        render: (row): ReactElement => (
          <span style={NOTE_STYLE} title={row.note}>
            {row.note}
          </span>
        ),
        title: '說明',
      },
      {
        key: 'menu',
        render: (row): ReactElement | null =>
          row.status === 'DRAFT' ? null : (
            <Dropdown
              onSelect={(option): void => {
                if (option.id === 'view') {
                  setViewVersionId(row.versionId);
                } else if (option.id === 'compare') {
                  setCompareVersionId(row.versionId);
                } else {
                  setReplaceVersionId(row.versionId);
                }
              }}
              options={MENU_OPTIONS}
              placement="bottom-end"
            >
              <Button
                icon={DotHorizontalIcon}
                iconType="icon-only"
                size="minor"
                variant="base-ghost"
              >
                更多操作
              </Button>
            </Dropdown>
          ),
        title: '',
        width: 56,
      },
    ],
    [currentVersionId],
  );
  const compareVersion =
    versions.find((version) => version.id === compareVersionId) ?? null;
  const replaceVersion =
    versions.find((version) => version.id === replaceVersionId) ?? null;
  const viewVersion =
    versions.find((version) => version.id === viewVersionId) ?? null;
  const outline =
    record !== null && viewVersion !== null
      ? readTemplateContentOutline(readVersionContent(record, viewVersion))
      : null;
  const comparison =
    record !== null && compareVersion !== null
      ? readTemplateChangeSummary(
          readVersionContent(record, compareVersion),
          draftContent,
        )
      : null;

  return (
    <>
      <Drawer
        className={BPM_FIT_DRAWER_CLASS_NAME}
        headerTitle="版本紀錄"
        isHeaderDisplay
        onClose={onClose}
        open={open}
        size="wide"
      >
        <div style={BODY_STYLE}>
          <Table columns={columns} dataSource={rows} fullWidth />
          {compareVersion !== null && comparison !== null ? (
            <>
              <Typography variant="h3">
                v{compareVersion.version} → 目前草稿
              </Typography>
              <TemplateChangeTable
                emptyText="和目前草稿沒有差異。"
                items={comparison}
              />
            </>
          ) : null}
        </div>
      </Drawer>
      <Modal
        fullScreen={compactViewport}
        confirmText="關閉"
        modalType="standard"
        onClose={(): void => setViewVersionId(null)}
        onConfirm={(): void => setViewVersionId(null)}
        open={viewVersion !== null}
        showCancelButton={false}
        showModalFooter
        showModalHeader
        size="regular"
        title={
          viewVersion === null ? '檢視版本' : `檢視 v${viewVersion.version}`
        }
      >
        {outline === null ? null : (
          <div style={BODY_STYLE}>
            <Typography variant="h3">
              表單欄位（{outline.fields.length}）
            </Typography>
            <Typography color="text-neutral" variant="body">
              {outline.fields.length === 0
                ? '沒有欄位。'
                : outline.fields.join('、')}
            </Typography>
            <Typography variant="h3">
              流程關卡（{outline.stages.length}）
            </Typography>
            <Typography color="text-neutral" variant="body">
              {outline.stages.length === 0
                ? '沒有關卡。'
                : outline.stages.join(' → ')}
            </Typography>
          </div>
        )}
      </Modal>
      <Modal
        fullScreen={compactViewport}
        cancelText="取消"
        modalStatusType="warning"
        confirmText="取代草稿"
        modalType="standard"
        onCancel={(): void => setReplaceVersionId(null)}
        onClose={(): void => setReplaceVersionId(null)}
        onConfirm={(): void => {
          if (replaceVersion !== null) {
            onReplaceDraft(replaceVersion);
          }

          setReplaceVersionId(null);
          onClose();
        }}
        open={replaceVersion !== null}
        showModalFooter
        showModalHeader
        size="regular"
        supportingText={
          currentVersion === null
            ? '目前草稿的修改會被取代。進行中的案件不受影響。'
            : `目前草稿的修改會被取代。已發布的 v${currentVersion.version} 與進行中的案件不受影響。`
        }
        title={
          replaceVersion === null
            ? '建立草稿'
            : `以 v${replaceVersion.version} 建立草稿？`
        }
      />
    </>
  );
}
