import { connection } from 'next/server';
import SettingsNotificationsPage from './index';

jest.mock('next/server', () => ({
  connection: jest.fn(async (): Promise<void> => undefined),
}));
jest.mock('../../../views/settings/notifications', () => ({
  SettingsNotificationsView: (): null => null,
}));

describe('settings notifications page', () => {
  const original = process.env.BPM_EMAIL_NOTIFICATION_ENABLED;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.BPM_EMAIL_NOTIFICATION_ENABLED;
    } else {
      process.env.BPM_EMAIL_NOTIFICATION_ENABLED = original;
    }
  });

  it.each([
    [undefined, false],
    ['false', false],
    ['true', true],
  ])(
    'with BPM_EMAIL_NOTIFICATION_ENABLED=%s passes %s, read per request',
    async (value, expected) => {
      if (value === undefined) {
        delete process.env.BPM_EMAIL_NOTIFICATION_ENABLED;
      } else {
        process.env.BPM_EMAIL_NOTIFICATION_ENABLED = value;
      }

      const page = await SettingsNotificationsPage();

      expect(connection).toHaveBeenCalled();
      expect(page.props).toEqual({ emailNotificationsEnabled: expected });
    },
  );
});
