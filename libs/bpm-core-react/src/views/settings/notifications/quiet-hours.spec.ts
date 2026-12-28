import {
  isSameQuietHours,
  readPickedTimeOfDay,
  readQuietHoursError,
  readTimeOfDay,
  readTimePickerValue,
} from './quiet-hours';

describe('quiet hours', () => {
  it('shows the stored HH:mm:ss as HH:mm', () => {
    expect(readTimeOfDay('22:00:00')).toBe('22:00');
    expect(readTimeOfDay('08:30')).toBe('08:30');
    expect(readTimeOfDay(null)).toBeNull();
    expect(readTimeOfDay('25:00')).toBeNull();
  });

  it('reads back the time it gave the picker', () => {
    expect(readPickedTimeOfDay(readTimePickerValue('00:05'))).toBe('00:05');
    expect(
      readPickedTimeOfDay(new Date(2026, 11, 24, 22, 0, 41).toISOString()),
    ).toBe('22:00');
    expect(readTimePickerValue(null)).toBeUndefined();
    expect(readPickedTimeOfDay(undefined)).toBeNull();
    expect(readPickedTimeOfDay('')).toBeNull();
    expect(readPickedTimeOfDay('not-a-time')).toBeNull();
  });

  it('accepts a full window, one past midnight and none at all', () => {
    expect(readQuietHoursError({ end: '05:00', start: '01:00' })).toBeNull();
    expect(readQuietHoursError({ end: '08:00', start: '22:00' })).toBeNull();
    expect(readQuietHoursError({ end: null, start: null })).toBeNull();
  });

  it('refuses the windows the API would store and then ignore', () => {
    expect(readQuietHoursError({ end: null, start: '22:00' })).toContain(
      '請同時填寫',
    );
    expect(readQuietHoursError({ end: '08:00', start: null })).toContain(
      '請同時填寫',
    );
    expect(readQuietHoursError({ end: '22:00', start: '22:00' })).toContain(
      '不能相同',
    );
  });

  it('compares both ends', () => {
    const stored = { end: '08:00', start: '22:00' };

    expect(isSameQuietHours(stored, { ...stored })).toBe(true);
    expect(isSameQuietHours(stored, { ...stored, end: '07:00' })).toBe(false);
  });
});
