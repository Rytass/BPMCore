'use client';

import {
  type CSSProperties,
  type ReactElement,
  useMemo,
  useState,
} from 'react';
import { Badge, Modal, Table, Typography } from '@mezzanine-ui/react';
import Drawer from '@mezzanine-ui/react/Drawer';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import type {
  ApprovalTemplateVersionRecord,
  TemplateDesignerRecord,
} from '@rytass/bpm-core-client/template';
import { formatDateTime } from '../../../../lib/format-date-time';
import {
  readTemplateChangeSummary,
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
    formVersion: string;
    key: string;
    publishedAt: string;
    status: ApprovalTemplateVersionRecord['status'];
    version: string;
    versionId: string;
  }
>;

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
    return <Badge text="草稿" variant="dot-warning" />;
  }

  if (isCurrent) {
    return <Badge text="使用中" variant="dot-success" />;
  }

  return <Badge text="已封存" variant="dot-info" />;
}

/** 版本紀錄: every version, a comparison with the draft, and 取代草稿. */
export function TemplateVersionsDrawer({
  draftContent,
  onClose,
  onReplaceDraft,
  open,
  record,
}: TemplateVersionsDrawerProps): ReactElement {
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [replaceVersionId, setReplaceVersionId] = useState<string | null>(null);
  const versions = useMemo(
    (): readonly ApprovalTemplateVersionRecord[] =>
      [...(record?.versions ?? [])].sort(
        (left, right) => right.version - left.version,
      ),
    [record],
  );
  const currentVersionId = record?.template.currentVersionId ?? null;
  const rows = useMemo(
    (): VersionRow[] =>
      versions.map((version) => {
        const formVersion = record?.formVersionIndex.find(
          (entry) => entry.id === version.formDefinitionVersionId,
        );

        return {
          formVersion: formVersion
            ? `${formVersion.formName} v${formVersion.version}`
            : '未綁定',
          key: version.id,
          publishedAt: version.publishedAt
            ? formatDateTime(version.publishedAt)
            : '—',
          status: version.status,
          version: `v${version.version}`,
          versionId: version.id,
        };
      }),
    [record, versions],
  );
  const columns = useMemo(
    (): TableColumn<VersionRow>[] => [
      { dataIndex: 'version', key: 'version', title: '版本', width: 80 },
      {
        key: 'status',
        render: (row): ReactElement =>
          readStatusBadge(row.status, row.versionId === currentVersionId),
        title: '狀態',
        width: 100,
      },
      { dataIndex: 'formVersion', key: 'formVersion', title: '表單' },
      {
        dataIndex: 'publishedAt',
        key: 'publishedAt',
        title: '發布時間',
        width: 180,
      },
    ],
    [currentVersionId],
  );
  const actions = useMemo(
    (): TableActions<VersionRow> => ({
      render: (row): ReturnType<TableActions<VersionRow>['render']> =>
        row.status === 'DRAFT'
          ? []
          : [
              {
                name: '與草稿比較',
                onClick: (): void => setCompareVersionId(row.versionId),
              },
              {
                name: '用這版取代草稿',
                onClick: (): void => setReplaceVersionId(row.versionId),
              },
            ],
      variant: 'base-text-link',
      width: 220,
    }),
    [],
  );
  const compareVersion =
    versions.find((version) => version.id === compareVersionId) ?? null;
  const replaceVersion =
    versions.find((version) => version.id === replaceVersionId) ?? null;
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
        headerTitle="版本紀錄"
        isHeaderDisplay
        onClose={onClose}
        open={open}
        size="wide"
      >
        <div style={BODY_STYLE}>
          <Table
            actions={actions}
            columns={columns}
            dataSource={rows}
            fullWidth
          />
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
        cancelText="不要"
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
        supportingText="目前草稿的內容會被這個版本取代（尚未儲存）。已發布的版本不受影響；儲存前都還能從版本紀錄找回。"
        title={
          replaceVersion === null
            ? '取代草稿'
            : `用 v${replaceVersion.version} 取代目前的草稿？`
        }
      />
    </>
  );
}
