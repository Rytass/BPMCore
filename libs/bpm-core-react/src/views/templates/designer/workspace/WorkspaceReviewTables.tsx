'use client';

import { type ReactElement, useMemo } from 'react';
import { Table, Typography } from '@mezzanine-ui/react';
import type { TableColumn } from '@mezzanine-ui/core/table';
import type { TemplateChangeItem } from './template-change-summary';
import { readWorkspaceTabLabel } from './workspace-issues';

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
