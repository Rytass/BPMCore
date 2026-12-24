'use client';

import { BPMResponsiveTable } from '../../../../lib/responsive';
import {
  CSSProperties,
  ReactElement,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Button, Typography } from '@mezzanine-ui/react';
import { DownloadIcon, FileSearchIcon, PlusIcon } from '@mezzanine-ui/icons';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import {
  AttachmentRecord,
  MemberProfileRecord,
} from '@rytass/bpm-core-client/workflow';
import { formatDateTime } from '../../../../lib/format-date-time';
import {
  AttachmentRow,
  formatFileSize,
  readMemberDisplayText,
} from './shared';
import { SupplementAttachmentModal } from './SupplementAttachmentModal';

const SECTION_BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const HEADER_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 16,
  justifyContent: 'space-between',
};

const EMPTY_PROFILES: ReadonlyMap<string, MemberProfileRecord> = new Map();

export interface InstanceAttachmentsSectionProps {
  /** The list of attachments for this instance. */
  readonly attachments: readonly AttachmentRecord[];
  /**
   * Whether the viewer may add supplement attachments to this closed case
   * (`ApprovalInstance.viewerCanSupplementAttachments`). Needs `instanceId`
   * and `onSupplemented` too.
   */
  readonly canSupplement?: boolean;
  /** The case supplement attachments are added to. */
  readonly instanceId?: string;
  /**
   * Whether the attachments have been read (default `loaded`). While `loading`
   * or `failed`, an empty list is not reported as having none.
   */
  readonly loadState?: 'failed' | 'loaded' | 'loading';
  /** Names the uploader of each supplement attachment. */
  readonly memberProfilesById?: ReadonlyMap<string, MemberProfileRecord>;
  /** Called when the user clicks the download action for an attachment. */
  readonly onDownload: (attachment: AttachmentRecord) => void;
  /** Called when the user clicks the preview action for a PDF attachment. */
  readonly onPreview: (attachment: AttachmentRecord) => void;
  /** A supplement attachment was stored; the host reloads the list. */
  readonly onSupplemented?: () => void;
}

/**
 * Renders the attachments section of the approval instance detail page.
 * Attachments are grouped by `source` (ADR 29): 「表單附件」 from form fields
 * (the applicant's, and an approver's own at a fill node) and 「補充附件」
 * added after the case closed, each of those with who added it, when and why.
 * Both tables offer download and (for PDFs) preview.
 */
export function InstanceAttachmentsSection({
  attachments,
  canSupplement = false,
  instanceId,
  loadState = 'loaded',
  memberProfilesById = EMPTY_PROFILES,
  onDownload,
  onPreview,
  onSupplemented,
}: InstanceAttachmentsSectionProps): ReactElement {
  const [supplementOpen, setSupplementOpen] = useState(false);
  // A window opened for one case must not come back over another.
  useEffect((): void => setSupplementOpen(false), [instanceId]);
  const supplementEnabled = canSupplement && Boolean(instanceId);

  const { formRows, supplementRows } = useMemo((): {
    readonly formRows: readonly AttachmentRow[];
    readonly supplementRows: readonly AttachmentRow[];
  } => {
    const rows = attachments.map(
      (attachment): AttachmentRow => ({
        attachment,
        createdAt: attachment.createdAt,
        filename: attachment.filename,
        id: attachment.id,
        key: attachment.id,
        mimeType: attachment.mimeType,
        noteLabel: attachment.note?.trim() ?? '',
        sizeLabel: formatFileSize(Number(attachment.sizeBytes)),
        uploaderLabel: readMemberDisplayText(
          attachment.uploaderMemberId,
          memberProfilesById,
        ),
      }),
    );

    return {
      formRows: rows.filter((row) => row.attachment.source !== 'SUPPLEMENT'),
      supplementRows: rows.filter(
        (row) => row.attachment.source === 'SUPPLEMENT',
      ),
    };
  }, [attachments, memberProfilesById]);

  const formColumns = useMemo(
    (): TableColumn<AttachmentRow>[] => [
      { dataIndex: 'filename', key: 'filename', title: '檔名', width: 260 },
      { dataIndex: 'mimeType', key: 'mimeType', title: '類型', width: 180 },
      { dataIndex: 'sizeLabel', key: 'sizeLabel', title: '大小', width: 120 },
      {
        key: 'createdAt',
        render: (record: AttachmentRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.createdAt)}
          </Typography>
        ),
        title: '上傳時間',
        width: 220,
      },
    ],
    [],
  );

  const supplementColumns = useMemo(
    (): TableColumn<AttachmentRow>[] => [
      { dataIndex: 'filename', key: 'filename', title: '檔名', width: 220 },
      {
        dataIndex: 'uploaderLabel',
        key: 'uploaderLabel',
        title: '補件人',
        width: 200,
      },
      {
        key: 'createdAt',
        render: (record: AttachmentRow): ReactElement => (
          <Typography component="span" variant="body">
            {formatDateTime(record.createdAt)}
          </Typography>
        ),
        title: '補件時間',
        width: 180,
      },
      {
        key: 'noteLabel',
        render: (record: AttachmentRow): ReactElement => (
          <Typography component="span" variant="body">
            {record.noteLabel || '-'}
          </Typography>
        ),
        title: '說明',
        width: 220,
      },
      { dataIndex: 'sizeLabel', key: 'sizeLabel', title: '大小', width: 100 },
    ],
    [],
  );

  const attachmentActions = useMemo(
    (): TableActions<AttachmentRow> => ({
      render: (record): ReturnType<TableActions<AttachmentRow>['render']> => [
        ...(record.mimeType === 'application/pdf'
          ? [
              {
                icon: FileSearchIcon,
                iconType: 'leading' as const,
                name: '預覽',
                onClick: (): void => {
                  onPreview(record.attachment);
                },
              },
            ]
          : []),
        {
          icon: DownloadIcon,
          iconType: 'leading',
          name: '下載',
          onClick: (): void => {
            onDownload(record.attachment);
          },
        },
      ],
      variant: 'base-secondary',
      width: 160,
    }),
    [onDownload, onPreview],
  );

  const hasAny = formRows.length > 0 || supplementRows.length > 0;
  const showSupplementGroup = supplementRows.length > 0 || supplementEnabled;
  const unreadText =
    loadState === 'loaded'
      ? null
      : loadState === 'failed'
        ? '附件讀取失敗'
        : '附件載入中';

  return (
    <div style={SECTION_BODY_STYLE}>
      <div style={HEADER_ROW_STYLE}>
        <Typography component="h2" variant="h3">
          附件
        </Typography>
        {supplementEnabled ? (
          <Button
            icon={PlusIcon}
            iconType="leading"
            onClick={(): void => setSupplementOpen(true)}
            variant="base-secondary"
          >
            補充附件
          </Button>
        ) : null}
      </div>
      {!hasAny && (unreadText || !supplementEnabled) ? (
        <Typography color="text-neutral" variant="body">
          {unreadText ?? '尚無附件'}
        </Typography>
      ) : (
        <>
          {loadState === 'failed' ? (
            <Typography color="text-error" variant="body">
              附件讀取失敗，以下是上次讀到的清單。
            </Typography>
          ) : null}
          <div style={SECTION_BODY_STYLE}>
            <Typography component="h3" variant="label-primary-highlight">
              表單附件
            </Typography>
            {formRows.length > 0 ? (
              <BPMResponsiveTable
                actions={attachmentActions}
                columns={formColumns}
                dataSource={formRows}
              />
            ) : (
              <Typography color="text-neutral" variant="body">
                {unreadText ?? '沒有表單附件'}
              </Typography>
            )}
          </div>
          {showSupplementGroup ? (
            <div style={SECTION_BODY_STYLE}>
              <Typography component="h3" variant="label-primary-highlight">
                補充附件
              </Typography>
              {supplementRows.length > 0 ? (
                <BPMResponsiveTable
                  actions={attachmentActions}
                  columns={supplementColumns}
                  dataSource={supplementRows}
                />
              ) : (
                <Typography color="text-neutral" variant="body">
                  {unreadText ?? '尚無補充附件。'}
                </Typography>
              )}
            </div>
          ) : null}
        </>
      )}
      {supplementEnabled && instanceId ? (
        <SupplementAttachmentModal
          // A file and note picked for one case must not be sent to another.
          key={instanceId}
          instanceId={instanceId}
          onClose={(): void => setSupplementOpen(false)}
          onSupplemented={(): void => {
            setSupplementOpen(false);
            onSupplemented?.();
          }}
          open={supplementOpen}
        />
      ) : null}
    </div>
  );
}
