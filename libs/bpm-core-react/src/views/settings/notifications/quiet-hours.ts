/** Quiet hours as the page edits them: `HH:mm`, or `null` for an empty field. */
export interface QuietHours {
  readonly end: string | null;
  readonly start: string | null;
}

const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

/** Any day works: the picker only needs a date to hang the time on. */
const PICKER_DATE = '2000-01-01';

/** The API answers `HH:mm:ss`; the page shows and saves `HH:mm`. */
export function readTimeOfDay(value: string | null): string | null {
  const match = value ? TIME_OF_DAY_PATTERN.exec(value) : null;

  return match ? `${match[1]}:${match[2]}` : null;
}

export function readTimePickerValue(
  timeOfDay: string | null,
): string | undefined {
  return timeOfDay ? `${PICKER_DATE}T${timeOfDay}` : undefined;
}

/** The picker reports an instant (or an empty value once cleared). */
export function readPickedTimeOfDay(value: string | undefined): string | null {
  const date = value ? new Date(value) : null;

  if (!date || Number.isNaN(date.getTime())) {
    return null;
  }

  return [date.getHours(), date.getMinutes()]
    .map((part): string => String(part).padStart(2, '0'))
    .join(':');
}

export function isSameQuietHours(left: QuietHours, right: QuietHours): boolean {
  return left.start === right.start && left.end === right.end;
}

/**
 * Why these quiet hours cannot be saved, or `null` when they can. Both fields
 * empty turns quiet hours off, and an end before the start runs past midnight.
 * The API stores half a window or an empty one, but then ignores it.
 */
export function readQuietHoursError({ end, start }: QuietHours): string | null {
  if (Boolean(start) !== Boolean(end)) {
    return '請同時填寫開始與結束時間，或兩欄都清空以關閉勿擾時段。';
  }

  return start && start === end ? '開始與結束時間不能相同。' : null;
}
