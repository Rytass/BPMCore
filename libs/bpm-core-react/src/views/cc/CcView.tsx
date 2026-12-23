'use client';

import type { ReactElement } from 'react';
import { ApprovalInstanceListPage } from '../../components/approval-instance-list-page';


/**
 * Framework-agnostic view for the BPM "cc" inbox — instances the current
 * member is copied on. Mechanical port of
 * `apps/client/src/app/cc/page.tsx`.
 */
export function CcView(): ReactElement {
  return (
    <ApprovalInstanceListPage
      defaultState={null}
      emptyMessage="沒有案件"
      searchPlaceholder="搜尋案件主旨、案件編號或發起人編號"
      title="抄送給我"
      view="CC"
    />
  );
}
