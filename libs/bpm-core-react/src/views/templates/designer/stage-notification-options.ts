import type { NotificationChannel } from '@rytass/bpm-core-shared/workflow';

export type StageNotificationMode =
  'CUSTOM' | 'DEFAULT' | 'IN_APP' | 'IN_APP_EMAIL';

type StageNotificationOption = Readonly<{
  id: StageNotificationMode;
  name: string;
}>;

const STAGE_NOTIFICATION_OPTIONS: readonly StageNotificationOption[] = [
  { id: 'DEFAULT', name: '依系統設定' },
  { id: 'IN_APP', name: '只發站內通知' },
  { id: 'IN_APP_EMAIL', name: '站內通知和 Email' },
];

/**
 * The 通知方式 select of a 簽核關卡. A stored combination the select has no
 * option for (Email only, a webhook channel) is listed as 其他設定 while it is
 * the current value, so opening the panel never rewrites it.
 */
export function readStageNotificationChoice(
  channels: readonly NotificationChannel[] | undefined,
): Readonly<{
  options: readonly StageNotificationOption[];
  selected: StageNotificationOption;
}> {
  const key = [...new Set(channels ?? [])].sort().join(',');
  const known = STAGE_NOTIFICATION_OPTIONS.find(
    (option) =>
      [...(readStageNotificationChannels(option.id) ?? [])].sort().join(',') ===
      key,
  );

  if (known) {
    return { options: STAGE_NOTIFICATION_OPTIONS, selected: known };
  }

  const custom: StageNotificationOption = { id: 'CUSTOM', name: '其他設定' };

  return {
    options: [...STAGE_NOTIFICATION_OPTIONS, custom],
    selected: custom,
  };
}

/** The channels an option stores; `null` leaves it to the host's default. */
export function readStageNotificationChannels(
  mode: StageNotificationMode,
): readonly NotificationChannel[] | null {
  switch (mode) {
    case 'IN_APP':
      return ['IN_APP'];
    case 'IN_APP_EMAIL':
      return ['IN_APP', 'EMAIL'];
    default:
      return null;
  }
}
