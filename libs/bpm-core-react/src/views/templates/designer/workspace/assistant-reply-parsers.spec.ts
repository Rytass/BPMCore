/**
 * @jest-environment node
 */
import {
  describeContextChange,
  parsePlanReply,
  readReplyLinkLabels,
  readReplyWithoutLinks,
  readReplyWithoutPlan,
  readRunningStatus,
  readToolNameFromPartType,
  resolveReplyLinks,
} from './assistant-reply-parsers';

describe('parsePlanReply', (): void => {
  it('reads the summary and numbered steps', (): void => {
    const reply = [
      '我會這樣做：',
      '計畫：加一關財務長',
      '1. 新增簽核關卡',
      '2) 設定簽核人',
      '3、檢查流程',
      '做完會給你變更摘要。',
    ].join('\n');

    expect(parsePlanReply(reply)).toEqual({
      steps: ['新增簽核關卡', '設定簽核人', '檢查流程'],
      summary: '加一關財務長',
    });
  });

  it('accepts a full-width colon and a blank line before the list', (): void => {
    expect(parsePlanReply('計畫：改欄位\n\n1. 一\n2. 二')?.steps).toEqual([
      '一',
      '二',
    ]);
  });

  it('is null without a plan line or without steps', (): void => {
    expect(parsePlanReply('1. 一\n2. 二')).toBeNull();
    expect(parsePlanReply('計畫：只有標題')).toBeNull();
  });
});

describe('readReplyWithoutPlan', (): void => {
  it('removes the plan block and keeps the text around it', (): void => {
    const reply = '前言\n計畫：摘要\n1. 甲\n2. 乙\n\n結尾';

    expect(readReplyWithoutPlan(reply)).toBe('前言\n結尾');
  });

  it('leaves a reply without a plan alone', (): void => {
    expect(readReplyWithoutPlan('1. 甲\n2. 乙')).toBe('1. 甲\n2. 乙');
  });
});

describe('reply links', (): void => {
  const reply =
    '這裡做不到。\n前往：簽核人員管理\n前往：簽核人員管理\n前往：不存在的頁面';

  it('lists each 前往 label once', (): void => {
    expect(readReplyLinkLabels(reply)).toEqual([
      '簽核人員管理',
      '不存在的頁面',
    ]);
  });

  it('keeps only labels the host has a destination for', (): void => {
    expect(
      resolveReplyLinks(reply, [{ href: '/members', label: '簽核人員管理' }]),
    ).toEqual([{ href: '/members', label: '簽核人員管理' }]);
  });

  it('removes the lines from the text', (): void => {
    expect(readReplyWithoutLinks(reply)).toBe('這裡做不到。');
  });
});

describe('running status', (): void => {
  it('names the tool in plain words', (): void => {
    expect(readRunningStatus('讀取流程', 2)).toBe('正在讀取流程…');
  });

  it('adds the plan position when the turn has a plan', (): void => {
    expect(
      readRunningStatus('新增欄位「金額」', 2, 8, { current: 3, total: 12 }),
    ).toBe('正在新增欄位「金額」（3/12）…');
  });

  it('says 思考中 without a tool', (): void => {
    expect(readRunningStatus(null, 0)).toBe('思考中…');
  });

  it('suggests looking elsewhere after 8 seconds', (): void => {
    expect(readRunningStatus('讀取流程', 12)).toBe(
      '已經 12 秒，內容比較多…可以先去看別的分頁',
    );
  });

  it('reads a tool name from a part type', (): void => {
    expect(readToolNameFromPartType('tool-add_node')).toBe('add_node');
    expect(readToolNameFromPartType('text')).toBeNull();
  });
});

describe('describeContextChange', (): void => {
  it('says which tab the user moved to', (): void => {
    expect(describeContextChange('簽核流程', '申請表單')).toBe(
      '你剛從「簽核流程」切到「申請表單」',
    );
  });

  it('says what the user selected on the same tab', (): void => {
    expect(describeContextChange('簽核流程', '簽核流程 · 財務長')).toBe(
      '你改選了「財務長」',
    );
  });

  it('is null when nothing changed', (): void => {
    expect(describeContextChange('簽核流程', '簽核流程')).toBeNull();
  });
});
