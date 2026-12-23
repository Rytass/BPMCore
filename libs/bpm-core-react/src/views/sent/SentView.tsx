'use client';

import type { ReactElement } from 'react';
import { ApprovalInstanceListPage } from '../../components/approval-instance-list-page';


/**
 * Framework-agnostic view for the BPM "sent" inbox — instances the current
 * member has initiated or submitted on someone's behalf. Mechanical port of
 * `apps/client/src/app/sent/page.tsx`.
 */
export function SentView(): ReactElement {
  return (
    <ApprovalInstanceListPage
      defaultState={null}
      emptyMessage="沒有案件"
      searchPlaceholder="搜尋案件主旨、案件編號或發起人編號"
      title="我發起的"
      view="SENT"
    />
  );
}
