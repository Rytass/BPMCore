/**
 * @jest-environment node
 */
import {
  readReplyNextStep,
  readReplyOptions,
  readReplyWithoutNextStep,
  readReplyWithoutOptions,
  splitReplyOption,
} from './WorkspaceAssistantPanel';

describe('readReplyOptions', (): void => {
  it('drops markdown emphasis from an option line', (): void => {
    expect(
      readReplyOptions('a. **採購請款**——常見的付款流程\nb. `請購`'),
    ).toEqual(['a. 採購請款——常見的付款流程', 'b. 請購']);
  });

  it('splits an option at an em dash pair', (): void => {
    expect(splitReplyOption('a. 採購請款——常見的付款流程')).toEqual({
      supportingText: '常見的付款流程',
      text: 'a. 採購請款',
    });
  });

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

describe('readReplyNextStep', (): void => {
  const reply = [
    '已加入「部門主管簽核」。',
    '',
    '下一步：幫「部門主管簽核」設 2 天逾時｜和「主管簽核」一致',
  ].join('\n');

  it('reads the suggested next step and its reason', (): void => {
    expect(readReplyNextStep(reply)).toEqual({
      reason: '和「主管簽核」一致',
      title: '幫「部門主管簽核」設 2 天逾時',
    });
    expect(readReplyNextStep('下一步: 試跑一次')).toEqual({
      reason: undefined,
      title: '試跑一次',
    });
    expect(readReplyNextStep('已完成。')).toBeNull();
  });

  it('leaves the line out of the reply text', (): void => {
    expect(readReplyWithoutNextStep(reply)).toBe('已加入「部門主管簽核」。');
    expect(readReplyWithoutOptions(reply)).toBe('已加入「部門主管簽核」。');
  });
});
