/** A pending task as a table row, and the cells both pending lists draw. */
import type { ReactElement } from 'react';
import { Badge, Typography } from '@mezzanine-ui/react';
import type { TaskRecord } from '@rytass/bpm-core-client/workflow';
import { readTaskNodeText } from '../../lib/task-node-label';

export type InboxTaskRow = Readonly<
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

export function readInboxTaskRow(
  task: TaskRecord,
  caseTitle: string,
): InboxTaskRow {
  return {
    ...task,
    caseTitle,
    key: task.id,
    nodeText: readTaskNodeText(task),
    slaStatusColor: readSlaStatusColor(task.slaDueAt),
    slaStatusText: readSlaStatusText(task.slaDueAt),
    statusLabel: readTaskStatusLabel(task.status),
  };
}

/** Approving one of these needs the case page, where the fill is entered. */
export function renderFillCell(record: InboxTaskRow): ReactElement | null {
  return record.hasFillableFields ? (
    <Badge size="sub" text="需補填" variant="dot-warning" />
  ) : null;
}

export function renderSlaCell(record: InboxTaskRow): ReactElement {
  return (
    <Typography color={record.slaStatusColor} component="span" variant="body">
      {record.slaStatusText}
    </Typography>
  );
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

  if (status === 'ON_HOLD') {
    return '等待加簽';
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
