/**
 * @jest-environment node
 */
import {
  readReplyOptions,
  readReplyWithoutOptions,
  splitReplyOption,
} from './WorkspaceAssistantPanel';

describe('readReplyOptions', (): void => {
  it('offers each a. / b. line once, even when the model repeats its reply', (): void => {
    const reply = [
      '這個需求有兩種做法：',
      'a. 加一關總經理',
      'b. 改成會簽',
      '這個需求有兩種做法：',
      'a. 加一關總經理',
      'b. 改成會簽',
    ].join('\n');

    expect(readReplyOptions(reply)).toEqual(['a. 加一關總經理', 'b. 改成會簽']);
  });

  it('offers nothing when the reply has no option lines', (): void => {
    expect(readReplyOptions('已完成。\n請確認欄位設定。')).toEqual([]);
  });
});

describe('readReplyWithoutOptions', (): void => {
  it('keeps the question and drops the option lines shown as cards', (): void => {
    expect(
      readReplyWithoutOptions(
        '要用哪一種？\n\na. 部門主管\nb. 經理\n\n選好後我再調整。',
      ),
    ).toBe('要用哪一種？\n\n選好後我再調整。');
  });
});

describe('splitReplyOption', (): void => {
  it('splits an option into its title and the explanation after it', (): void => {
    expect(splitReplyOption('a. 部門主管：依申請人所屬部門找主管')).toEqual({
      supportingText: '依申請人所屬部門找主管',
      text: 'a. 部門主管',
    });
    expect(splitReplyOption('b. 同時簽核（請提供兩人姓名）')).toEqual({
      supportingText: '請提供兩人姓名',
      text: 'b. 同時簽核',
    });
    expect(splitReplyOption('c. 兩位一起簽，請提供姓名')).toEqual({
      supportingText: '請提供姓名',
      text: 'c. 兩位一起簽',
    });
    expect(splitReplyOption('d. 維持現狀')).toEqual({ text: 'd. 維持現狀' });
  });
});
