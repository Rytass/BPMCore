export type HistoryGroupName = '今天' | '過去 7 天' | '更早';

export const HISTORY_GROUP_ORDER: readonly HistoryGroupName[] = [
  '今天',
  '過去 7 天',
  '更早',
];

/** Which group a conversation belongs to, by its last update. */
export function readHistoryGroup(
  updatedAt: string,
  now: Date,
): HistoryGroupName {
  const updated = new Date(updatedAt);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const days = (startOfToday.getTime() - updated.getTime()) / 86_400_000;

  if (updated >= startOfToday) {
    return '今天';
  }

  return days < 7 ? '過去 7 天' : '更早';
}

/** Items split into 今天 / 過去 7 天 / 更早, empty groups left out. */
export function groupHistory<T extends { readonly updatedAt: string }>(
  items: readonly T[],
  now: Date,
): readonly (readonly [HistoryGroupName, readonly T[]])[] {
  return HISTORY_GROUP_ORDER.map(
    (group) =>
      [
        group,
        items.filter((item) => readHistoryGroup(item.updatedAt, now) === group),
      ] as const,
  ).filter(([, groupItems]) => groupItems.length > 0);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `14:05` for today, `昨天`, otherwise `M/D`. */
export function formatHistoryTime(updatedAt: string, now: Date): string {
  const updated = new Date(updatedAt);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );

  if (updated >= startOfToday) {
    return `${pad(updated.getHours())}:${pad(updated.getMinutes())}`;
  }

  const startOfYesterday = new Date(startOfToday.getTime() - 86_400_000);

  return updated >= startOfYesterday
    ? '昨天'
    : `${updated.getMonth() + 1}/${updated.getDate()}`;
}

/** The second line of a history row. */
export function formatHistorySubtitle(
  changeCount: number,
  updatedAt: string,
  now: Date,
): string {
  return `${changeCount} 項變更 · ${formatHistoryTime(updatedAt, now)}`;
}
