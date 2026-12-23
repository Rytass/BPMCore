'use client';

import type { ReactElement } from 'react';
import { ApprovalInstanceListPage } from '../../components/approval-instance-list-page';


/**
 * Framework-agnostic view for the BPM case search page — list of all
 * instances the current member has visibility on. Mechanical port of
 * `apps/client/src/app/search/page.tsx`.
 */
export function SearchView(): ReactElement {
  return (
    <ApprovalInstanceListPage
      defaultState={null}
      emptyMessage="沒有符合的案件"
      searchPlaceholder="搜尋案件主旨、案件編號或發起人編號"
      title="案件搜尋"
      view="ALL"
    />
  );
}
