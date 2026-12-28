import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { SettingsNotificationsView } from '../../../views/settings/notifications';

export const metadata: Metadata = {
  title: '通知設定 | BPM Admin',
  description: '調整通知方式與勿擾時段。',
};

export default function SettingsNotificationsPage(): ReactElement {
  return <SettingsNotificationsView />;
}
