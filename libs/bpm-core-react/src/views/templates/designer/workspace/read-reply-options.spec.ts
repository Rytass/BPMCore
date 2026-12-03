/**
 * @jest-environment node
 */
import { readReplyOptions } from './WorkspaceAssistantPanel';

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
