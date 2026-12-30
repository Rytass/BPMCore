import { validateOptions } from './form-data-source.validation';

describe('validateOptions href', () => {
  it.each([undefined, null, '/cases/1'])('accepts %s', (href): void => {
    const option = { href, label: 'Case 1', value: '1' };

    expect(validateOptions([option])).toEqual([option]);
  });

  it('refuses a href that is not a string', (): void => {
    expect(() =>
      validateOptions([{ href: 1, label: 'Case 1', value: '1' }]),
    ).toThrow('FORM_DATA_SOURCE_INVALID_PROVIDER_RESULT');
  });
});
