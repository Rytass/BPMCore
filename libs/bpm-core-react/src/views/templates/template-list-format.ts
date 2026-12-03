import moment from 'moment';

/** `v3 · 2026/11/20`, or an em dash when the template was never published. */
export function formatLatestPublished(
  versionNumber: number | null | undefined,
  publishedAt: string | null | undefined,
): string {
  if (versionNumber == null || !publishedAt) {
    return '—';
  }

  return `v${versionNumber} · ${moment(publishedAt).format('YYYY/MM/DD')}`;
}

/**
 * `今天 14:32` / `昨天` / `11/12` (`2025/11/12` for another year), by calendar
 * day in local time.
 */
export function formatRelativeEditedAt(
  value: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!value) {
    return '—';
  }

  const edited = moment(value);
  const today = moment(now);

  if (edited.isSame(today, 'day')) {
    return `今天 ${edited.format('HH:mm')}`;
  }

  if (edited.isSame(today.clone().subtract(1, 'day'), 'day')) {
    return '昨天';
  }

  return edited.format(edited.isSame(today, 'year') ? 'MM/DD' : 'YYYY/MM/DD');
}

/** `編輯人 · 今天 14:32`; just the time part when the editor is unknown. */
export function formatLastEdited(
  editorName: string | null | undefined,
  editedAt: string | null | undefined,
  now: Date = new Date(),
): string {
  const when = formatRelativeEditedAt(editedAt, now);

  return editorName ? `${editorName} · ${when}` : when;
}
