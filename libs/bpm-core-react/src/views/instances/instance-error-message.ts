import { readFormDataSourceErrorMessage } from '@rytass/bpm-core-client/form';
import { ATTACHMENT_NOT_BINDABLE_ERROR_CODE } from '@rytass/bpm-core-shared/form';
import {
  DEFAULT_BPM_LANGUAGE,
  type BPMLanguage,
} from '../../lib/language-provider';

const ATTACHMENT_NOT_BINDABLE_MESSAGE =
  '表單中有附件無法附加到這個案件（只能附加申請人為本案上傳的檔案），請移除後重新上傳再送出。';

/**
 * One sentence for both reasons on purpose: the server answers "not found" to
 * a member who may not read the case, so as not to reveal that it exists.
 */
export const INSTANCE_NOT_FOUND_MESSAGES: Readonly<
  Record<BPMLanguage, string>
> = {
  en: 'This case was not found, or you do not have permission to view it.',
  'zh-TW': '找不到這個案件，或你沒有權限查看。',
};

// The refusal carries no stable code, only this sentence. The engine's internal
// "… was not found after resubmit" is a different failure.
const INSTANCE_NOT_FOUND_PATTERN =
  /\bApproval instance \S+ was not found(?! after\b)/;

/** Whether the server could not find the case, or would not say it exists. */
export function isInstanceNotFoundError(error: unknown): boolean {
  return (
    error instanceof Error && INSTANCE_NOT_FOUND_PATTERN.test(error.message)
  );
}

/**
 * The message a case page shows for a failed request: a stable server code
 * or a case that was not found translated into words, otherwise the server's
 * own message. Only the not-found sentence follows `language` so far.
 */
export function readErrorMessage(
  error: unknown,
  language: BPMLanguage = DEFAULT_BPM_LANGUAGE,
): string {
  // DataSource failures arrive as stable codes so the backend never leaks
  // upstream transport detail; translate them instead of showing the raw code.
  const dataSourceMessage = readFormDataSourceErrorMessage(error);

  if (dataSourceMessage) {
    return dataSourceMessage;
  }

  if (isInstanceNotFoundError(error)) {
    return INSTANCE_NOT_FOUND_MESSAGES[language];
  }

  const message = error instanceof Error ? error.message : null;

  // Names the problem, not the attachment ids the server lists.
  if (message?.includes(ATTACHMENT_NOT_BINDABLE_ERROR_CODE)) {
    return ATTACHMENT_NOT_BINDABLE_MESSAGE;
  }

  return message ?? '發生未知錯誤';
}
