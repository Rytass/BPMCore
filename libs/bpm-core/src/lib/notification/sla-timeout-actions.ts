import type { SlaConfig } from '@rytass/bpm-core-shared/workflow';
import type { BPMResolvedNotificationOptions } from './notification-options';

export type SlaTimeoutAction = SlaConfig['onTimeout'];

const SLA_TIMEOUT_ACTIONS: readonly SlaTimeoutAction[] = [
  'REMIND',
  'AUTO_APPROVE',
  'ESCALATE',
  'TERMINATE_INSTANCE',
];

/** Whether the SLA scan runs this timeout action on this host. */
export function isSlaTimeoutActionEnabled(
  action: SlaTimeoutAction,
  options: BPMResolvedNotificationOptions,
): boolean {
  if (action === 'AUTO_APPROVE') {
    return options.slaTimeoutAutoApproveEnabled;
  }

  if (action === 'ESCALATE') {
    return options.slaTimeoutEscalateEnabled;
  }

  if (action === 'TERMINATE_INSTANCE') {
    return options.slaTimeoutTerminateInstanceEnabled;
  }

  return options.slaTimeoutRemindEnabled;
}

/**
 * The timeout actions a template designer can offer on this host. `REMIND` is
 * always one of them: the overdue notice is created before the timeout action
 * runs, so it goes out even with `notificationSlaTimeoutRemindEnabled: false`.
 */
export function listDesignableSlaTimeoutActions(
  options: BPMResolvedNotificationOptions,
): readonly SlaTimeoutAction[] {
  return SLA_TIMEOUT_ACTIONS.filter(
    (action) =>
      action === 'REMIND' || isSlaTimeoutActionEnabled(action, options),
  );
}
