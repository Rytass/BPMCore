/** How a column of the inbox page is searched and sorted. */
export type InboxTaskColumnType = 'TEXT' | 'DATE';

/**
 * The columns every row of the inbox page has, by the field code a sort or a
 * filter names. A `TEXT` column takes `contains`; a `DATE` column takes `from`
 * and `to`. `caseNumber` is the instance id: a list shows its first
 * characters, and any part of it, or all of it, finds the case.
 */
export const INBOX_TASK_BUILT_IN_FIELDS = {
  arrivedAt: 'DATE',
  caseNumber: 'TEXT',
  caseTitle: 'TEXT',
  initiatorName: 'TEXT',
  submittedAt: 'DATE',
  templateName: 'TEXT',
} as const satisfies Readonly<Record<string, InboxTaskColumnType>>;

export type InboxTaskBuiltInField = keyof typeof INBOX_TASK_BUILT_IN_FIELDS;

/**
 * Leads the message of the 400 answered when a sort or a search on a host
 * column would have to resolve more rows than the server allows.
 */
export const INBOX_HOST_COLUMN_LIMIT_ERROR_CODE =
  'BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED';
