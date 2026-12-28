import {
  readEnabledSlaTimeoutActions,
  readReportedOffSlaTimeoutActionNames,
  readSlaTimeoutChoice,
} from './sla-timeout-options';

const ALL = [
  'REMIND',
  'AUTO_APPROVE',
  'ESCALATE',
  'TERMINATE_INSTANCE',
] as const;

describe('readSlaTimeoutChoice', () => {
  it.each([
    ['the API reports them all on', ALL],
    ['the API has not answered', null],
  ])('marks nothing when %s', (_label, enabled): void => {
    const choice = readSlaTimeoutChoice('ESCALATE', enabled);

    expect(choice.options.map(({ id }) => id)).toEqual(ALL);
    expect(choice.selected).toEqual({ id: 'ESCALATE', name: '升級主管' });
    expect(choice.hint).toBeUndefined();
  });

  it('still offers what the API reports off, marked', (): void => {
    const choice = readSlaTimeoutChoice('REMIND', ['REMIND', 'ESCALATE']);

    expect(choice.options.map(({ name }) => name)).toEqual([
      '提醒',
      '自動核准（此 API 未開啟）',
      '升級主管',
      '終止案件（此 API 未開啟）',
    ]);
    expect(choice.hint).toBeUndefined();
  });

  it('says the scanning process decides when the current action is reported off', (): void => {
    const choice = readSlaTimeoutChoice('AUTO_APPROVE', ['REMIND']);

    expect(choice.selected?.id).toBe('AUTO_APPROVE');
    expect(choice.hint).toContain('以該程序的設定為準');
  });
});

describe('readEnabledSlaTimeoutActions', () => {
  it('takes a response without the field as not known', (): void => {
    expect(readEnabledSlaTimeoutActions(undefined)).toBeNull();
    expect(readEnabledSlaTimeoutActions(null)).toBeNull();
    expect(readEnabledSlaTimeoutActions(['REMIND'])).toEqual(['REMIND']);
  });
});

describe('readReportedOffSlaTimeoutActionNames', () => {
  it('is empty while the API has not answered', (): void => {
    expect(readReportedOffSlaTimeoutActionNames(null)).toEqual([]);
  });
});
