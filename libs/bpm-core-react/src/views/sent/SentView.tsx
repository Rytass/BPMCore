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
      searchPlaceholder="關鍵字：搜尋案件、發起人、模板或狀態"
      title="我發起的"
      view="SENT"
    />
  );
}
