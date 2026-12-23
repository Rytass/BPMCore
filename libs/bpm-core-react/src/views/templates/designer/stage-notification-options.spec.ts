import {
  readStageNotificationChannels,
  readStageNotificationChoice,
} from './stage-notification-options';

describe('stage notification options', (): void => {
  it.each([
    [undefined, 'DEFAULT'],
    [[], 'DEFAULT'],
    [['IN_APP'], 'IN_APP'],
    [['EMAIL', 'IN_APP'], 'IN_APP_EMAIL'],
  ] as const)('reads %j as %s', (channels, id): void => {
    const choice = readStageNotificationChoice(channels);

    expect(choice.selected.id).toBe(id);
    expect(choice.options).toHaveLength(3);
  });

  it('lists a combination it has no option for as the current value', (): void => {
    const choice = readStageNotificationChoice(['EMAIL']);

    expect(choice.selected.id).toBe('CUSTOM');
    expect(choice.options).toHaveLength(4);
  });

  it('leaves the default to the host', (): void => {
    expect(readStageNotificationChannels('DEFAULT')).toBeNull();
    expect(readStageNotificationChannels('IN_APP_EMAIL')).toEqual([
      'IN_APP',
      'EMAIL',
    ]);
  });
});
