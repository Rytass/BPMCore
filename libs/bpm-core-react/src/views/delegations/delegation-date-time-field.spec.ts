import {
  parseDelegationDateTimeTexts,
  readDelegationDateErrors,
  readDelegationDateTimeInput,
  readDelegationIsoValue,
} from './delegation-date-time-field';

jest.mock('@mezzanine-ui/react', () => ({}));
jest.mock('@mezzanine-ui/core/form', () => ({}));
jest.mock('../../components/bpm-form-field', () => ({}));
jest.mock('../../lib/responsive', () => ({}));

const EMPTY = parseDelegationDateTimeTexts(['', '']);

describe('parseDelegationDateTimeTexts', () => {
  it('reads untouched inputs, blank or showing the mask, as empty', () => {
    expect(EMPTY).toEqual({ status: 'EMPTY' });
    expect(parseDelegationDateTimeTexts(['YYYY-MM-DD', 'HH:mm'])).toEqual({
      status: 'EMPTY',
    });
  });

  it.each([
    ['2027-01-05', ''],
    ['2027-01-05', 'HH:mm'],
    ['', '09:30'],
    ['2027-01-DD', '09:30'],
    ['2027-02-31', '09:30'],
    ['2027-01-05', '24:00'],
  ])('reads %p with %p as incomplete', (date, time) => {
    expect(parseDelegationDateTimeTexts([date, time])).toEqual({
      status: 'INCOMPLETE',
    });
  });

  it('reads both halves as a local time', () => {
    expect(parseDelegationDateTimeTexts(['2027-01-05', '09:30'])).toEqual({
      isoValue: new Date(2027, 0, 5, 9, 30).toISOString(),
      status: 'COMPLETE',
    });
  });
});

describe('readDelegationDateTimeInput', () => {
  it('reads the inputs whatever their order', () => {
    const picker = document.createElement('div');

    picker.innerHTML =
      '<input value="09:30" /><input value="" /><input value="2027-01-05" />';

    expect(readDelegationDateTimeInput(picker)).toEqual(
      parseDelegationDateTimeTexts(['2027-01-05', '09:30']),
    );
  });

  it('does not take a picker it cannot read for an empty one', () => {
    expect(readDelegationDateTimeInput(null)).toEqual({ status: 'INCOMPLETE' });
  });
});

describe('readDelegationDateErrors', () => {
  const morning = parseDelegationDateTimeTexts(['2027-01-05', '09:30']);
  const evening = parseDelegationDateTimeTexts(['2027-01-05', '18:00']);
  const dateOnly = parseDelegationDateTimeTexts(['2027-01-05', '']);

  it('refuses a date without a time on the field it is missing from', () => {
    expect(readDelegationDateErrors(dateOnly, EMPTY)).toEqual({
      endAt: null,
      startAt: '請選擇完整的日期與時間',
    });
    expect(readDelegationDateErrors(EMPTY, dateOnly)).toEqual({
      endAt: '請選擇完整的日期與時間',
      startAt: null,
    });
  });

  it('refuses an end that is not after the start', () => {
    expect(readDelegationDateErrors(evening, morning)?.endAt).toBe(
      '結束時間必須晚於起始時間',
    );
    expect(readDelegationDateErrors(morning, morning)?.endAt).toBe(
      '結束時間必須晚於起始時間',
    );
  });

  it('accepts empty fields and a later end', () => {
    expect(readDelegationDateErrors(EMPTY, EMPTY)).toBeNull();
    expect(readDelegationDateErrors(morning, EMPTY)).toBeNull();
    expect(readDelegationDateErrors(morning, evening)).toBeNull();
  });
});

describe('readDelegationIsoValue', () => {
  it('sends null for an empty field', () => {
    expect(readDelegationIsoValue(EMPTY)).toBeNull();
  });
});
