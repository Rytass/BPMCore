import type { SlaConfig } from '@rytass/bpm-core-shared/workflow';
import { SLA_TIMEOUT_ACTION_OPTIONS } from '@rytass/bpm-core-shared/workflow-graph';

type SlaTimeoutAction = SlaConfig['onTimeout'];

type SlaTimeoutOption = Readonly<{ id: SlaTimeoutAction; name: string }>;

/**
 * The timeout actions the API process reports as on; `null` while not known
 * (still loading, or an API that cannot answer), when nothing is marked.
 *
 * An action missing here is not proof that it never runs: a host may run the
 * SLA scan in a separate worker with its own switches, which the API cannot
 * see. So the designer marks such an action and never holds it back.
 */
export type EnabledSlaTimeoutActions = readonly SlaTimeoutAction[] | null;

/** Anything but a list (a partial or mocked response) counts as not known. */
export function readEnabledSlaTimeoutActions(
  value: readonly SlaTimeoutAction[] | null | undefined,
): EnabledSlaTimeoutActions {
  return Array.isArray(value) ? value : null;
}

export function isSlaTimeoutActionReportedOff(
  action: SlaTimeoutAction,
  enabledActions: EnabledSlaTimeoutActions,
): boolean {
  return enabledActions !== null && !enabledActions.includes(action);
}

/** The timeout actions the API reports as off, by their name on screen. */
export function readReportedOffSlaTimeoutActionNames(
  enabledActions: EnabledSlaTimeoutActions,
): readonly string[] {
  return SLA_TIMEOUT_ACTION_OPTIONS.filter((option) =>
    isSlaTimeoutActionReportedOff(option.id, enabledActions),
  ).map((option) => option.name);
}

/** The 逾期後 select: every action can be picked, those reported off marked. */
export function readSlaTimeoutChoice(
  current: SlaTimeoutAction,
  enabledActions: EnabledSlaTimeoutActions,
): Readonly<{
  hint: string | undefined;
  options: readonly SlaTimeoutOption[];
  selected: SlaTimeoutOption | null;
}> {
  const options = SLA_TIMEOUT_ACTION_OPTIONS.map((option): SlaTimeoutOption =>
    isSlaTimeoutActionReportedOff(option.id, enabledActions)
      ? { id: option.id, name: `${option.name}（此 API 未開啟）` }
      : option,
  );

  return {
    hint: isSlaTimeoutActionReportedOff(current, enabledActions)
      ? '這個 API 未開啟此動作，逾期時可能只會提醒。若逾期掃描在其他程序執行，以該程序的設定為準；不確定時請洽系統管理員。'
      : undefined,
    options,
    selected: options.find((option) => option.id === current) ?? null,
  };
}
