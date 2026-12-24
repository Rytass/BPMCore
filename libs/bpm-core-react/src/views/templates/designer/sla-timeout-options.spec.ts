import {
  readSlaTimeoutChoice,
  readUnavailableSlaTimeoutActionNames,
} from './sla-timeout-options';

const ALL = [
  'REMIND',
  'AUTO_APPROVE',
  'ESCALATE',
  'TERMINATE_INSTANCE',
] as const;

describe('readSlaTimeoutChoice', () => {
  it.each([
    ['the host runs them all', ALL],
    ['the host has not answered', null],
  ])('offers every action without a hint when %s', (_label, enabled): void => {
    const choice = readSlaTimeoutChoice('ESCALATE', enabled);

    expect(choice.options.map(({ id }) => id)).toEqual(ALL);
    expect(choice.selected).toEqual({ id: 'ESCALATE', name: '升級主管' });
    expect(choice.hint).toBeUndefined();
  });

  it('leaves out what the host does not run and names it in the hint', (): void => {
    const choice = readSlaTimeoutChoice('REMIND', ['REMIND', 'ESCALATE']);

    expect(choice.options.map(({ id }) => id)).toEqual(['REMIND', 'ESCALATE']);
    expect(choice.hint).toBe(
      '自動核准、終止案件需由系統端開啟才能使用，目前未開啟。',
    );
  });

  it('keeps a stored action the host does not run, marked', (): void => {
    const choice = readSlaTimeoutChoice('AUTO_APPROVE', ['REMIND']);

    expect(choice.options.map(({ id }) => id)).toEqual([
      'REMIND',
      'AUTO_APPROVE',
    ]);
    expect(choice.selected).toEqual({
      id: 'AUTO_APPROVE',
      name: '自動核准（系統端未開啟）',
    });
    expect(choice.hint).toContain('逾期時只會提醒');
  });
});

describe('readUnavailableSlaTimeoutActionNames', () => {
  it('is empty while the host has not answered', (): void => {
    expect(readUnavailableSlaTimeoutActionNames(null)).toEqual([]);
  });
});
