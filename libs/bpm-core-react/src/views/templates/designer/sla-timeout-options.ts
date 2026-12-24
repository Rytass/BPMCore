import type { SlaConfig } from '@rytass/bpm-core-shared/workflow';
import { SLA_TIMEOUT_ACTION_OPTIONS } from '@rytass/bpm-core-shared/workflow-graph';

type SlaTimeoutAction = SlaConfig['onTimeout'];

type SlaTimeoutOption = Readonly<{ id: SlaTimeoutAction; name: string }>;

/**
 * The timeout actions the API host runs; `null` while not known (still
 * loading, or an API too old to answer), when nothing is held back.
 */
export type EnabledSlaTimeoutActions = readonly SlaTimeoutAction[] | null;

export function isSlaTimeoutActionAvailable(
  action: SlaTimeoutAction,
  enabledActions: EnabledSlaTimeoutActions,
): boolean {
  return enabledActions === null || enabledActions.includes(action);
}

/** The timeout actions the host does not run, by their name on screen. */
export function readUnavailableSlaTimeoutActionNames(
  enabledActions: EnabledSlaTimeoutActions,
): readonly string[] {
  return SLA_TIMEOUT_ACTION_OPTIONS.filter(
    (option) => !isSlaTimeoutActionAvailable(option.id, enabledActions),
  ).map((option) => option.name);
}

/**
 * The 逾期後 select. An action the host does not run cannot be picked; one the
 * draft already stores stays listed, marked, so opening the panel never
 * rewrites it. The Mezzanine select has no disabled option, so the hint names
 * what is missing.
 */
export function readSlaTimeoutChoice(
  current: SlaTimeoutAction,
  enabledActions: EnabledSlaTimeoutActions,
): Readonly<{
  hint: string | undefined;
  options: readonly SlaTimeoutOption[];
  selected: SlaTimeoutOption | null;
}> {
  const options = SLA_TIMEOUT_ACTION_OPTIONS.flatMap(
    (option): readonly SlaTimeoutOption[] => {
      if (isSlaTimeoutActionAvailable(option.id, enabledActions)) {
        return [option];
      }

      return option.id === current
        ? [{ id: option.id, name: `${option.name}（系統端未開啟）` }]
        : [];
    },
  );
  const currentName = SLA_TIMEOUT_ACTION_OPTIONS.find(
    (option) => option.id === current,
  )?.name;
  const unavailableNames = readUnavailableSlaTimeoutActionNames(enabledActions);

  return {
    hint: !isSlaTimeoutActionAvailable(current, enabledActions)
      ? `系統端目前沒有開啟「${currentName ?? current}」，逾期時只會提醒。請改選其他處理方式，或請系統管理員開啟。`
      : unavailableNames.length > 0
        ? `${unavailableNames.join('、')}需由系統端開啟才能使用，目前未開啟。`
        : undefined,
    options,
    selected: options.find((option) => option.id === current) ?? null,
  };
}
