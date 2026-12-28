import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { SettingsNotificationsView } from './SettingsNotificationsView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// Mezzanine stays real here: what is under test is that its controls find the
// context they need.
jest.mock('../../../lib/auth-provider', () => ({
  useAuth: (): unknown => ({ member: { memberId: 'member-001' } }),
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  readNotificationEmailEnabled: async (): Promise<boolean> => true,
  readNotificationPreference: async (): Promise<unknown> => ({
    emailDigestMode: 'INSTANT',
    emailEnabled: true,
    inAppEnabled: true,
    memberId: 'member-001',
    quietHoursEnd: '08:00:00',
    quietHoursStart: '22:00:00',
    updatedAt: '2026-12-24T00:00:00.000Z',
  }),
}));

describe('SettingsNotificationsView in a host without <Providers>', () => {
  it('renders with no calendar provider around it', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async (): Promise<void> => {
      root.render(<SettingsNotificationsView />);
    });

    expect(
      container.querySelector<HTMLInputElement>(
        'input[aria-label="勿擾開始時間"]',
      )?.value,
    ).toBe('22:00');

    await act(async (): Promise<void> => root.unmount());
  });
});
