import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { ReactElement } from 'react';
import { SettingsNotificationsView } from '../../../views/settings/notifications';

export const metadata: Metadata = {
  title: '通知設定 | BPM Admin',
  description: '調整通知方式與勿擾時段。',
};

export default async function SettingsNotificationsPage(): Promise<ReactElement> {
  // This route has no params, so Next.js would prerender it and freeze the
  // variable below at its build-time value; waiting for a request reads the
  // running host's.
  await connection();

  // `BPM_EMAIL_NOTIFICATION_ENABLED=true` mirrors the API host's
  // `notificationEmailEnabled`, as on the designer page; without it the Email
  // choices are left out.
  return (
    <SettingsNotificationsView
      emailNotificationsEnabled={
        process.env.BPM_EMAIL_NOTIFICATION_ENABLED === 'true'
      }
    />
  );
}
