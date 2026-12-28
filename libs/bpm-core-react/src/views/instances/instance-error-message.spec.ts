import {
  isInstanceNotFoundError,
  readErrorMessage,
} from './instance-error-message';

describe('readErrorMessage', () => {
  it('names a refused attachment in words instead of listing its id', () => {
    const message = readErrorMessage(
      new Error(
        'ATTACHMENT_NOT_BINDABLE: attachments 11111111-2222-4333-8444-555555555555 cannot be attached to this case: only files its applicant uploaded for it can be',
      ),
    );

    expect(message).toContain('附件無法附加到這個案件');
    expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('translates a stale selected option into words', () => {
    expect(
      readErrorMessage(
        new Error('FORM_DATA_SOURCE_VALUE_NOT_RESOLVED: 選項已失效'),
      ),
    ).toBe('已選取的選項已失效，請重新選擇。');
  });

  it.each([
    [undefined, '找不到這個案件，或你沒有權限查看。'],
    ['zh-TW', '找不到這個案件，或你沒有權限查看。'],
    [
      'en',
      'This case was not found, or you do not have permission to view it.',
    ],
  ] as const)(
    'says a case was not found in %s without its id',
    (language, expected) => {
      expect(
        readErrorMessage(
          new Error('Approval instance case-1 was not found'),
          language,
        ),
      ).toBe(expected);
    },
  );

  it.each([
    'Approval template template-1 was not found',
    'Task task-1 was not found',
    'Approval instance case-1 was not found after resubmit',
  ])('does not take "%s" for a case that was not found', (message) => {
    expect(isInstanceNotFoundError(new Error(message))).toBe(false);
    expect(readErrorMessage(new Error(message))).toBe(message);
  });

  it('passes any other server message through', () => {
    expect(
      readErrorMessage(new Error('Approval template is deactivated')),
    ).toBe('Approval template is deactivated');
  });
});
