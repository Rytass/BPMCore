import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import type { NotificationPreferenceRecord } from '@rytass/bpm-core-client/workflow';
import {
  SettingsNotificationsView,
  type SettingsNotificationsViewProps,
} from './SettingsNotificationsView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'tight' },
  FormFieldLayout: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));
jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <h2>{props.title as string}</h2>
  ),
}));
jest.mock('@mezzanine-ui/react', () => {
  const Container = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div>
      {props.contentHeader as ReactNode}
      {props.filterArea as ReactNode}
      {props.children as ReactNode}
    </div>
  );

  return {
    Button: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <button
        disabled={props.disabled as boolean}
        onClick={props.onClick as () => void}
        type="button"
      >
        {props.children as ReactNode}
      </button>
    ),
    Filter: Container,
    FilterArea: Container,
    FilterLine: Container,
    FormField: Container,
    PageHeader: Container,
    RadioGroup: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <div data-radio={props.name as string} data-value={props.value as string}>
        {(props.options as readonly { readonly id: string }[]).map(
          ({ id }): ReactElement => (
            <button
              disabled={props.disabled as boolean}
              key={id}
              onClick={(): void =>
                (props.onChange as (event: unknown) => void)({
                  target: { value: id },
                })
              }
              type="button"
            >
              {id}
            </button>
          ),
        )}
      </div>
    ),
    Section: Container,
    SectionGroup: Container,
    // Same contract as the real one: an instant out, an empty value on clear.
    TimePicker: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <input
        aria-label={
          (props.inputProps as Readonly<Record<string, string>>)['aria-label']
        }
        disabled={props.disabled as boolean}
        onChange={(event): void =>
          (props.onChange as (value: string | undefined) => void)(
            event.target.value
              ? new Date(`2026-12-24T${event.target.value}`).toISOString()
              : undefined,
          )
        }
        value={((props.value as string | undefined) ?? '').slice(11, 16)}
      />
    ),
    Typography: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <span>{props.children as ReactNode}</span>
    ),
  };
});
jest.mock('../../../lib/auth-provider', () => ({
  useAuth: (): unknown => ({ member: { memberId: 'member-001' } }),
}));
jest.mock('../../../lib/responsive', () => ({
  BPMPageContainer: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => <main>{props.children as ReactNode}</main>,
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  readNotificationEmailEnabled: jest.fn(),
  readNotificationPreference: jest.fn(),
  updateNotificationPreference: jest.fn(),
}));

const readEmailEnabled = jest.mocked(workflowApi.readNotificationEmailEnabled);
const readPreference = jest.mocked(workflowApi.readNotificationPreference);
const updatePreference = jest.mocked(workflowApi.updateNotificationPreference);

const STORED: NotificationPreferenceRecord = {
  emailDigestMode: 'DAILY',
  emailEnabled: false,
  inAppEnabled: true,
  memberId: 'member-001',
  quietHoursEnd: '08:00:00',
  quietHoursStart: '22:00:00',
  updatedAt: '2026-12-24T00:00:00.000Z',
};

describe('SettingsNotificationsView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    readEmailEnabled.mockReset().mockResolvedValue(false);
    readPreference.mockReset().mockResolvedValue(STORED);
    updatePreference
      .mockReset()
      .mockImplementation(
        async (input): Promise<NotificationPreferenceRecord> => ({
          ...STORED,
          ...input,
        }),
      );
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async (): Promise<void> => root.unmount());
    container.remove();
  });

  async function render(
    props: SettingsNotificationsViewProps = {},
  ): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(<SettingsNotificationsView {...props} />);
    });
  }

  function timeInput(label: string): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>(
      `input[aria-label="${label}"]`,
    );

    if (!input) {
      throw new Error(`No input ${label}`);
    }

    return input;
  }

  async function enter(label: string, value: string): Promise<void> {
    const input = timeInput(label);

    await act(async (): Promise<void> => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function saveButton(): HTMLButtonElement {
    const button = [...container.querySelectorAll('button')].find(
      ({ textContent }) => textContent === '儲存勿擾時段',
    );

    if (!button) {
      throw new Error('No save button');
    }

    return button;
  }

  async function click(button: HTMLButtonElement | null): Promise<void> {
    await act(async (): Promise<void> => button?.click());
  }

  function emailControls(): number {
    return container.querySelectorAll(
      '[data-radio="emailEnabled"], [data-radio="emailDigestMode"]',
    ).length;
  }

  const EMAIL_OFF_NOTE = '系統端目前未開啟 Email 通知';

  it('keeps the Email choices, with a note, when the API sends no email', async () => {
    await render();

    expect(emailControls()).toBe(2);
    expect(container.textContent).toContain(EMAIL_OFF_NOTE);
    expect(container.textContent).not.toContain('Email 會延到時段結束後');
  });

  it('offers them without a note when the API sends email', async () => {
    readEmailEnabled.mockResolvedValue(true);
    await render();

    expect(emailControls()).toBe(2);
    expect(container.textContent).not.toContain(EMAIL_OFF_NOTE);
    expect(container.textContent).toContain('Email 會延到時段結束後');
  });

  it('offers them without a note when the API is too old to answer', async () => {
    readEmailEnabled.mockRejectedValue(
      new Error('Cannot query field "notificationEmailEnabled"'),
    );
    await render();

    expect(emailControls()).toBe(2);
    expect(container.textContent).not.toContain(EMAIL_OFF_NOTE);
    expect(container.textContent).not.toContain('Cannot query field');
  });

  it.each([
    [true, 2],
    [false, 0],
  ])('follows the prop %s without asking', async (enabled, controls) => {
    await render({ emailNotificationsEnabled: enabled });

    expect(emailControls()).toBe(controls);
    expect(container.textContent).not.toContain(EMAIL_OFF_NOTE);
    expect(readEmailEnabled).not.toHaveBeenCalled();
  });

  it('stays usable when the API writes the member id its own way', async () => {
    readPreference.mockResolvedValue({ ...STORED, memberId: 'MEMBER-001' });
    await render();

    expect(timeInput('勿擾開始時間').disabled).toBe(false);
  });

  it('keeps the stored Email values when another setting is saved', async () => {
    await render();
    await click(
      container.querySelector(
        '[data-radio="inAppEnabled"] button:nth-of-type(2)',
      ),
    );

    expect(updatePreference).toHaveBeenCalledWith({
      emailDigestMode: 'DAILY',
      emailEnabled: false,
      inAppEnabled: false,
      memberId: 'member-001',
      quietHoursEnd: '08:00:00',
      quietHoursStart: '22:00:00',
    });
  });

  it('saves edited quiet hours only when asked to', async () => {
    await render();

    expect(timeInput('勿擾開始時間').value).toBe('22:00');
    expect(timeInput('勿擾結束時間').value).toBe('08:00');
    expect(saveButton().disabled).toBe(true);

    await enter('勿擾開始時間', '21:30');
    expect(updatePreference).not.toHaveBeenCalled();

    await click(saveButton());

    expect(updatePreference).toHaveBeenCalledWith(
      expect.objectContaining({
        quietHoursEnd: '08:00',
        quietHoursStart: '21:30',
      }),
    );
    expect(saveButton().disabled).toBe(true);
  });

  it('refuses half a window and an empty one', async () => {
    await render();

    await enter('勿擾結束時間', '');
    expect(container.textContent).toContain('請同時填寫開始與結束時間');
    expect(saveButton().disabled).toBe(true);

    await enter('勿擾結束時間', '22:00');
    expect(container.textContent).toContain('開始與結束時間不能相同');
    expect(saveButton().disabled).toBe(true);
  });

  it('turns quiet hours off when both fields are cleared', async () => {
    await render();
    await enter('勿擾開始時間', '');
    await enter('勿擾結束時間', '');
    await click(saveButton());

    expect(updatePreference).toHaveBeenCalledWith(
      expect.objectContaining({ quietHoursEnd: null, quietHoursStart: null }),
    );
  });

  it('keeps what was entered when the save fails', async () => {
    updatePreference.mockRejectedValueOnce(new Error('連線失敗'));
    await render();
    await enter('勿擾開始時間', '21:30');
    await click(saveButton());

    expect(container.textContent).toContain('連線失敗');
    expect(timeInput('勿擾開始時間').value).toBe('21:30');
    expect(saveButton().disabled).toBe(false);

    await click(saveButton());

    expect(container.textContent).not.toContain('連線失敗');
  });

  it('saves nothing when the stored preference could not be read', async () => {
    readPreference.mockRejectedValue(new Error('讀取失敗'));
    await render();

    expect(container.textContent).toContain('讀取失敗');
    expect(timeInput('勿擾開始時間').disabled).toBe(true);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-radio="inAppEnabled"] button',
      )?.disabled,
    ).toBe(true);
  });
});
