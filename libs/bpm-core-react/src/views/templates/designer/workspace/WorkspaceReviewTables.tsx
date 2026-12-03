'use client';

import { type ReactElement, useMemo } from 'react';
import { Badge, Table, Typography } from '@mezzanine-ui/react';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import type { TemplateChangeItem } from './template-change-summary';
import { readWorkspaceTabLabel, type WorkspaceIssue } from './workspace-issues';

type IssueRow = Readonly<
  Record<string, unknown> & {
    incomplete: boolean;
    issueId: string;
    key: string;
    message: string;
    tab: string;
  }
>;

export interface WorkspaceIssueTableProps {
  readonly issues: readonly WorkspaceIssue[];
  /** A publish was refused: what is not filled in yet now shows as an error. */
  readonly publishAttempted?: boolean;
  readonly onGo: (issue: WorkspaceIssue) => void;
}

/** The publish tab's 檢查結果: every issue, with 前往 to fix it in place. */
export function WorkspaceIssueTable({
  issues,
  onGo,
  publishAttempted = false,
}: WorkspaceIssueTableProps): ReactElement {
  const rows = useMemo(
    (): IssueRow[] =>
      issues.map((issue) => ({
        incomplete: issue.incomplete,
        issueId: issue.id,
        key: issue.id,
        message: issue.message,
        tab: readWorkspaceTabLabel(issue.tab),
      })),
    [issues],
  );
  const columns = useMemo(
    (): TableColumn<IssueRow>[] => [
      { dataIndex: 'tab', key: 'tab', title: '分頁', width: 120 },
      {
        key: 'message',
        render: (row): ReactElement => (
          <Badge
            text={row.message}
            variant={
              row.incomplete && !publishAttempted ? 'dot-inactive' : 'dot-error'
            }
          />
        ),
        title: '項目',
      },
    ],
    [publishAttempted],
  );
  const actions = useMemo(
    (): TableActions<IssueRow> => ({
      render: (row): ReturnType<TableActions<IssueRow>['render']> => [
        {
          name: '前往',
          onClick: (): void => {
            const issue = issues.find(
              (candidate) => candidate.id === row.issueId,
            );

            if (issue) {
              onGo(issue);
            }
          },
        },
      ],
      variant: 'base-text-link',
      width: 88,
    }),
    [issues, onGo],
  );

  if (issues.length === 0) {
    return <Badge text="沒有問題，可以發布" variant="dot-success" />;
  }

  return (
    <Table actions={actions} columns={columns} dataSource={rows} fullWidth />
  );
}

type ChangeRow = Readonly<
  Record<string, unknown> & {
    key: string;
    tab: string;
    text: string;
  }
>;

export interface TemplateChangeTableProps {
  /** Shown when there is nothing to list. */
  readonly emptyText: string;
  readonly items: readonly TemplateChangeItem[];
}

/** 這次變更 / a version comparison, grouped by tab. */
export function TemplateChangeTable({
  emptyText,
  items,
}: TemplateChangeTableProps): ReactElement {
  const rows = useMemo(
    (): ChangeRow[] =>
      items.map((item) => ({
        key: item.id,
        tab: readWorkspaceTabLabel(item.tab),
        text: item.text,
      })),
    [items],
  );
  const columns = useMemo(
    (): TableColumn<ChangeRow>[] => [
      { dataIndex: 'tab', key: 'tab', title: '分頁', width: 120 },
      { dataIndex: 'text', key: 'text', title: '變更' },
    ],
    [],
  );

  if (items.length === 0) {
    return (
      <Typography color="text-neutral" variant="body">
        {emptyText}
      </Typography>
    );
  }

  return <Table columns={columns} dataSource={rows} fullWidth />;
}
