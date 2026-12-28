'use client';

import {
  ChangeEvent,
  CSSProperties,
  ReactElement,
  useEffect,
  useState,
} from 'react';
import {
  Button,
  Filter,
  FilterArea,
  FilterLine,
  FormField,
  PageHeader,
  RadioGroup,
  Section,
  SectionGroup,
  TimePicker,
  Typography,
} from '@mezzanine-ui/react';
import { CalendarConfigProviderMoment } from '@mezzanine-ui/react/moment';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { BPMFormField } from '../../../components/bpm-form-field';
import { useAuth } from '../../../lib/auth-provider';
import { BPMPageContainer } from '../../../lib/responsive';
import {
  NotificationDigestMode,
  NotificationPreferenceRecord,
  readNotificationEmailEnabled,
  readNotificationPreference,
  updateNotificationPreference,
} from '@rytass/bpm-core-client/workflow';
import styles from './notification-settings.module.scss';
import {
  QuietHours,
  isSameQuietHours,
  readPickedTimeOfDay,
  readQuietHoursError,
  readTimeOfDay,
  readTimePickerValue,
} from './quiet-hours';

export interface SettingsNotificationsViewProps {
  /**
   * Whether this host sends notification emails. Left out, the Email choices
   * (Email 通知, Email 頻率) are shown, with a note when the API answers that it
   * sends no email. `true` shows them without asking, for a host that sends its
   * own emails from these preferences while BPM's are off. `false` hides them
   * and keeps the member's stored values.
   */
  readonly emailNotificationsEnabled?: boolean;
}

interface DigestOption {
  readonly id: NotificationDigestMode;
  readonly name: string;
}

type EnabledSegmentValue = 'OFF' | 'ON';

interface EnabledSegmentOption {
  readonly id: EnabledSegmentValue;
  readonly name: string;
}

const DIGEST_OPTIONS: readonly DigestOption[] = [
  { id: 'INSTANT', name: '即時通知' },
  { id: 'DAILY', name: '每日摘要' },
];

const ENABLED_SEGMENT_OPTIONS: readonly EnabledSegmentOption[] = [
  { id: 'ON', name: '開' },
  { id: 'OFF', name: '關' },
];

const DEFAULT_PREFERENCE: NotificationPreferenceRecord = {
  emailDigestMode: 'INSTANT',
  emailEnabled: true,
  inAppEnabled: true,
  memberId: '',
  quietHoursEnd: null,
  quietHoursStart: null,
  updatedAt: '',
};

export function SettingsNotificationsView({
  emailNotificationsEnabled,
}: SettingsNotificationsViewProps = {}): ReactElement {
  const { member } = useAuth();
  const currentMemberId = member?.memberId ?? null;
  const [preference, setPreference] =
    useState<NotificationPreferenceRecord>(DEFAULT_PREFERENCE);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  // Only a plain "no" counts: an API that cannot answer is not one without
  // email.
  const [apiEmailOff, setApiEmailOff] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Unsaved quiet hours; `null` while the fields show what is stored. Two
  // fields make one setting, so they are saved by a button, not on change.
  const [quietHoursDraft, setQuietHoursDraft] = useState<QuietHours | null>(
    null,
  );

  useEffect((): void => {
    if (!currentMemberId) {
      return;
    }

    setLoading(true);
    setLoaded(false);
    setError(null);
    setQuietHoursDraft(null);

    readNotificationPreference(currentMemberId)
      .then((nextPreference): void => {
        setPreference(nextPreference);
        setLoaded(true);
      })
      .catch((requestError: unknown): void => {
        setError(readErrorMessage(requestError));
      })
      .finally((): void => {
        setLoading(false);
      });
  }, [currentMemberId]);

  useEffect((): (() => void) | undefined => {
    if (!currentMemberId || emailNotificationsEnabled !== undefined) {
      return undefined;
    }

    let active = true;

    // A request of its own: an older API refuses the whole document it is in.
    readNotificationEmailEnabled()
      .catch((): boolean => true)
      .then((enabled): void => {
        if (active) {
          setApiEmailOff(!enabled);
        }
      });

    return (): void => {
      active = false;
    };
  }, [currentMemberId, emailNotificationsEnabled]);

  const showEmailChoices = emailNotificationsEnabled ?? true;
  const showEmailOffNote =
    emailNotificationsEnabled === undefined && apiEmailOff;

  async function handlePreferenceChange(
    nextPreference: NotificationPreferenceRecord,
  ): Promise<boolean> {
    if (!currentMemberId || saving) {
      return false;
    }

    const previousPreference = preference;
    setPreference(nextPreference);
    setSaving(true);
    setError(null);

    try {
      setPreference(
        await updateNotificationPreference({
          emailDigestMode: nextPreference.emailDigestMode,
          emailEnabled: nextPreference.emailEnabled,
          inAppEnabled: nextPreference.inAppEnabled,
          memberId: currentMemberId,
          quietHoursEnd: nextPreference.quietHoursEnd,
          quietHoursStart: nextPreference.quietHoursStart,
        }),
      );

      return true;
    } catch (requestError: unknown) {
      setPreference(previousPreference);
      setError(readErrorMessage(requestError));

      return false;
    } finally {
      setSaving(false);
    }
  }

  const storedQuietHours: QuietHours = {
    end: readTimeOfDay(preference.quietHoursEnd),
    start: readTimeOfDay(preference.quietHoursStart),
  };
  const quietHours = quietHoursDraft ?? storedQuietHours;
  const quietHoursChanged = !isSameQuietHours(quietHours, storedQuietHours);
  const quietHoursError = quietHoursChanged
    ? readQuietHoursError(quietHours)
    : null;

  async function handleQuietHoursSave(): Promise<void> {
    const saved = await handlePreferenceChange({
      ...preference,
      quietHoursEnd: quietHours.end,
      quietHoursStart: quietHours.start,
    });

    if (saved) {
      setQuietHoursDraft(null);
    }
  }

  // Every save sends the whole preference, so nothing may be saved before the
  // stored one is read: it would overwrite the rest with the defaults here.
  const controlsDisabled = loading || saving || !loaded;

  return (
    <BPMPageContainer>
      <PageHeader>
        <ContentHeader title="通知設定" />
      </PageHeader>

      <SectionGroup>
        <Section
          filterArea={
            <FilterArea className={styles.preferenceFilter} isDirty={false}>
              <FilterLine>
                {[
                  <Filter key="inAppEnabled" minWidth={190} span={2}>
                    <FormField
                      layout={FormFieldLayout.VERTICAL}
                      name="inAppEnabled"
                      style={FILTER_FIELD_STYLE}
                    >
                      <div className={styles.segmentFilterControl}>
                        <span className={styles.segmentFilterLabel}>
                          站內通知
                        </span>
                        <RadioGroup
                          disabled={controlsDisabled}
                          name="inAppEnabled"
                          onChange={(
                            event: ChangeEvent<HTMLInputElement>,
                          ): void => {
                            void handlePreferenceChange({
                              ...preference,
                              inAppEnabled: readEnabledSegmentValue(
                                event.target.value,
                              ),
                            });
                          }}
                          options={[...ENABLED_SEGMENT_OPTIONS]}
                          size="sub"
                          type="segment"
                          value={readEnabledSegmentValueId(
                            preference.inAppEnabled,
                          )}
                        />
                      </div>
                    </FormField>
                  </Filter>,
                  ...(showEmailChoices
                    ? [
                        <Filter key="emailEnabled" minWidth={200} span={2}>
                          <FormField
                            layout={FormFieldLayout.VERTICAL}
                            name="emailEnabled"
                            style={FILTER_FIELD_STYLE}
                          >
                            <div className={styles.segmentFilterControl}>
                              <span className={styles.segmentFilterLabel}>
                                Email 通知
                              </span>
                              <RadioGroup
                                disabled={controlsDisabled}
                                name="emailEnabled"
                                onChange={(
                                  event: ChangeEvent<HTMLInputElement>,
                                ): void => {
                                  void handlePreferenceChange({
                                    ...preference,
                                    emailEnabled: readEnabledSegmentValue(
                                      event.target.value,
                                    ),
                                  });
                                }}
                                options={[...ENABLED_SEGMENT_OPTIONS]}
                                size="sub"
                                type="segment"
                                value={readEnabledSegmentValueId(
                                  preference.emailEnabled,
                                )}
                              />
                            </div>
                          </FormField>
                        </Filter>,
                        <Filter key="emailDigestMode" minWidth={280} span={2}>
                          <FormField
                            fullWidth
                            layout={FormFieldLayout.VERTICAL}
                            name="emailDigestMode"
                            style={FILTER_FIELD_STYLE}
                          >
                            <div className={styles.segmentFilterControl}>
                              <span className={styles.segmentFilterLabel}>
                                Email 頻率
                              </span>
                              <RadioGroup
                                disabled={controlsDisabled}
                                name="emailDigestMode"
                                onChange={(
                                  event: ChangeEvent<HTMLInputElement>,
                                ): void => {
                                  void handlePreferenceChange({
                                    ...preference,
                                    emailDigestMode: readDigestMode(
                                      event.target.value,
                                    ),
                                  });
                                }}
                                options={[...DIGEST_OPTIONS]}
                                size="sub"
                                type="segment"
                                value={preference.emailDigestMode}
                              />
                            </div>
                          </FormField>
                        </Filter>,
                      ]
                    : []),
                ]}
              </FilterLine>
            </FilterArea>
          }
        >
          {error ? (
            <Typography
              className={styles.message}
              color="text-error"
              variant="body"
            >
              {error}
            </Typography>
          ) : null}
          {showEmailOffNote ? (
            <Typography
              className={styles.message}
              color="text-neutral"
              variant="body"
            >
              {EMAIL_OFF_NOTE}
            </Typography>
          ) : null}
          <div className={styles.quietHours}>
            <Typography component="h2" variant="h3">
              勿擾時段
            </Typography>
            <Typography color="text-neutral" variant="body">
              {showEmailChoices && !showEmailOffNote
                ? QUIET_HOURS_DESCRIPTION_WITH_EMAIL
                : QUIET_HOURS_DESCRIPTION}
            </Typography>
            {/* Its own provider: a host may render this view without
                <Providers>, and the time pickers throw without one. */}
            <CalendarConfigProviderMoment>
              <div className={styles.quietHoursFields}>
                <BPMFormField
                  disabled={controlsDisabled}
                  label="開始時間"
                  layout={FormFieldLayout.VERTICAL}
                  name="quietHoursStart"
                  severity={quietHoursError ? 'error' : 'info'}
                >
                  <TimePicker
                    disabled={controlsDisabled}
                    error={Boolean(quietHoursError)}
                    fullWidth
                    hideSecond
                    inputProps={{ 'aria-label': '勿擾開始時間' }}
                    onChange={(value): void =>
                      setQuietHoursDraft({
                        ...quietHours,
                        start: readPickedTimeOfDay(value),
                      })
                    }
                    placeholder="未設定"
                    value={readTimePickerValue(quietHours.start)}
                  />
                </BPMFormField>
                <BPMFormField
                  disabled={controlsDisabled}
                  label="結束時間"
                  layout={FormFieldLayout.VERTICAL}
                  name="quietHoursEnd"
                  severity={quietHoursError ? 'error' : 'info'}
                >
                  <TimePicker
                    disabled={controlsDisabled}
                    error={Boolean(quietHoursError)}
                    fullWidth
                    hideSecond
                    inputProps={{ 'aria-label': '勿擾結束時間' }}
                    onChange={(value): void =>
                      setQuietHoursDraft({
                        ...quietHours,
                        end: readPickedTimeOfDay(value),
                      })
                    }
                    placeholder="未設定"
                    value={readTimePickerValue(quietHours.end)}
                  />
                </BPMFormField>
              </div>
            </CalendarConfigProviderMoment>
            {quietHoursError ? (
              <Typography color="text-error" variant="body">
                {quietHoursError}
              </Typography>
            ) : null}
            <div>
              <Button
                disabled={
                  controlsDisabled ||
                  !quietHoursChanged ||
                  Boolean(quietHoursError)
                }
                onClick={(): void => {
                  void handleQuietHoursSave();
                }}
                type="button"
                variant="base-primary"
              >
                儲存勿擾時段
              </Button>
            </div>
          </div>
        </Section>
      </SectionGroup>
    </BPMPageContainer>
  );
}

const EMAIL_OFF_NOTE =
  '系統端目前未開啟 Email 通知。這裡的 Email 設定會保留，等系統端開啟後才會生效。';

const QUIET_HOURS_DESCRIPTION =
  '這段時間的站內通知仍會留在通知中心，只是不主動提醒。結束時間早於開始時間代表跨到隔天，例如 22:00 到 08:00；時間以系統設定的時區計算。兩欄都清空並儲存即可關閉。';

const QUIET_HOURS_DESCRIPTION_WITH_EMAIL =
  '這段時間的站內通知仍會留在通知中心，只是不主動提醒；Email 會延到時段結束後才寄出。結束時間早於開始時間代表跨到隔天，例如 22:00 到 08:00；時間以系統設定的時區計算。兩欄都清空並儲存即可關閉。';

const FILTER_FIELD_STYLE = {
  minWidth: 0,
  whiteSpace: 'nowrap',
} satisfies CSSProperties;

function readDigestMode(value: unknown): NotificationDigestMode {
  return value === 'DAILY' ? 'DAILY' : 'INSTANT';
}

function readEnabledSegmentValue(value: unknown): boolean {
  return value !== 'OFF';
}

function readEnabledSegmentValueId(enabled: boolean): EnabledSegmentValue {
  return enabled ? 'ON' : 'OFF';
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '發生未知錯誤';
}
