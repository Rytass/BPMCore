import { useCallback } from 'react';
import type { FormDateRuleClock } from '@rytass/bpm-core-shared/form';
import { readTodayDateOnlyString } from '../views/templates/designer/position-scope';
import { useBPMOrganizationTimeZone } from './organization-time-zone-provider';

/**
 * The organization's today and zone at `now`, the clock the form's `earliest`
 * date rule counts from. `timeZone` must already be resolved
 * (`useBPMOrganizationTimeZone`).
 */
export function readFormDateRuleClock(
  timeZone: string,
  now: Date = new Date(),
): FormDateRuleClock {
  return { timeZone, today: readTodayDateOnlyString(now, timeZone) };
}

/**
 * A reader for the clock of a form check, on the host's `organizationTimeZone`
 * (the zone the engine counts the same rule in). Call the result when the
 * check runs, not while rendering, so a page left open past midnight checks
 * against the day it is submitted on.
 */
export function useReadFormDateRuleClock(): () => FormDateRuleClock {
  const timeZone = useBPMOrganizationTimeZone();

  return useCallback(
    (): FormDateRuleClock => readFormDateRuleClock(timeZone),
    [timeZone],
  );
}
