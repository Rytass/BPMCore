/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { FORM_TOOLSET, WORKFLOW_TOOLSET } from '@rytass/bpm-core-shared';
import {
  WORKFLOW_CHAT_EXPRESSION_GUIDANCE,
  WORKFLOW_CHAT_SYSTEM_PROMPT,
} from '../workflow-chat-prompt';
import {
  WORKSPACE_CHAT_SYSTEM_PROMPT,
  WORKSPACE_UI_TOOLSET,
} from './workspace-ai-toolset';
import { WORKSPACE_TABS } from './workspace-issues';

/**
 * The assistant tells the user to press, open or look at things by name. A
 * name that the designer no longer shows sends the user hunting for a button
 * that is gone (it once asked for 儲存草稿 after the button was removed). This
 * spec reads every 「…」 name out of the prompts and the tool descriptions and
 * requires it in the designer's own UI text, so renaming or removing a
 * control fails here until the prompt follows.
 *
 * The UI text is read from the source files (no mocked render): a name counts
 * as shown when it appears in a non-spec source file outside the files that
 * define the prompts and tools themselves.
 */

const LIBS_DIR = path.resolve(__dirname, '../../../../../..');
const UI_ROOTS: readonly string[] = [
  path.join(LIBS_DIR, 'bpm-core-react/src'),
  path.join(LIBS_DIR, 'shared/src/lib'),
];
const PROMPT_AND_TOOL_FILES: ReadonlySet<string> = new Set([
  'chrome-workflow-chat.ts',
  'form-toolset.ts',
  'workflow-chat-prompt.ts',
  'workflow-toolset.ts',
  'workspace-ai-toolset.ts',
]);

function listSourceFiles(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name === 'dist'
        ? []
        : listSourceFiles(full);
    }

    return /\.tsx?$/u.test(entry.name) &&
      !/\.(spec|test)\.tsx?$/u.test(entry.name) &&
      !PROMPT_AND_TOOL_FILES.has(entry.name)
      ? [full]
      : [];
  });
}

const UI_TEXT: string = UI_ROOTS.flatMap(listSourceFiles)
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

/** Every `description` string inside a tool's input schema. */
function readSchemaDescriptions(node: unknown): readonly string[] {
  if (Array.isArray(node)) {
    return node.flatMap(readSchemaDescriptions);
  }

  if (typeof node !== 'object' || node === null) {
    return [];
  }

  return Object.entries(node).flatMap(([key, value]) =>
    key === 'description' && typeof value === 'string'
      ? [value]
      : readSchemaDescriptions(value),
  );
}

const TOOLS = [...WORKFLOW_TOOLSET, ...FORM_TOOLSET, ...WORKSPACE_UI_TOOLSET];

/** Everything the model reads that can point the user at the screen. */
const ASSISTANT_TEXTS: readonly string[] = [
  WORKSPACE_CHAT_SYSTEM_PROMPT,
  WORKFLOW_CHAT_SYSTEM_PROMPT,
  WORKFLOW_CHAT_EXPRESSION_GUIDANCE,
  ...TOOLS.flatMap((tool) => [
    tool.description,
    ...readSchemaDescriptions(tool.inputSchema),
  ]),
];

const QUOTED_NAMES: readonly string[] = [
  ...new Set(
    ASSISTANT_TEXTS.flatMap((text) =>
      [...text.matchAll(/「([^」]+)」/gu)].map((match) => match[1]),
    ),
  ),
];

/**
 * Quoted text that is not a screen element, with why. Adding a name here is
 * the explicit decision that the assistant is not pointing at the screen.
 */
const NOT_A_SCREEN_ELEMENT: Readonly<Record<string, string>> = {
  '下一步：<要做的事>｜<一句理由>':
    'reply format template (parsed by assistant-reply-parsers)',
  '下一步：幫「總經理簽核': 'an example reply; the nested quote splits it',
  '前往：<分頁名>': 'reply format template (parsed by assistant-reply-parsers)',
  '前往：基本設定':
    'an example of the 前往 reply format, which renders as a button itself',
  '前往：<頁面名>': 'reply format template (parsed by assistant-reply-parsers)',
  '計畫：<一句話摘要>':
    'reply format template (parsed by assistant-reply-parsers)',
  'a. ': 'option format template',
  它: 'how a user refers to something, not a control',
  '像○○那樣': 'an example of what the user says',
  參考其他模板: 'an example of what the user says',
  '今天往前推 monthsAgo 個月 daysAgo 天': 'meaning of the tool arguments',
  '數量 + 單位': 'format of the tool argument',
  日: 'a unit word in an argument description (a single character matches anything)',
  包含: 'meaning of the EQUALS operator on a multi-select, not a control',
  不包含: 'meaning of the NOT_EQUALS operator on a multi-select, not a control',
  '缺簽核人/缺資料': 'a failure the prompt says does not happen',
  設計這個簽核流程: 'the scope the assistant stays within',
  讓這些欄位存起來:
    'an example of describing a purpose instead of naming a button',
  這個: 'how a user refers to something, not a control',
  這裡: 'how a user refers to something, not a control',
  點名: 'what the user does when naming a person, not a control',
  '我只能協助你設計這個簽核流程，需要我幫你新增關卡或設定條件嗎？':
    'an example reply',
  目前畫面: 'the name of the screen context data block, not a control',
  簽核模板工作區:
    'the page the assistant introduces itself in, never asked of the user',
  簽核流程設計器:
    'the page the assistant introduces itself in, never asked of the user',
};

/**
 * Screen names the prompts and descriptions use without quotes. They must
 * still exist, and still be written in the texts (so this list cannot rot).
 */
const UNQUOTED_SCREEN_NAMES: readonly string[] = [
  ...WORKSPACE_TABS.map((tab) => tab.label),
  '簽核人',
  '通過方式',
  '退回與權限',
  '時效',
  '進階',
  '預覽（桌機）',
  '預覽（手機）',
  '版本紀錄',
  '試跑',
  '模板資訊',
  '誰可以發起',
  '發起方式',
  '申請人收回',
  '結案後補件',
];

describe('names the assistant points the user at', (): void => {
  const screenNames = QUOTED_NAMES.filter(
    (name) => !(name in NOT_A_SCREEN_ELEMENT),
  );

  it('finds the quoted names it is meant to check', (): void => {
    expect(screenNames).toEqual(
      expect.arrayContaining(['發布', '開始建立', '套用', '其他情況']),
    );
  });

  it.each(screenNames)('shows 「%s」 on the designer', (name): void => {
    expect(UI_TEXT.includes(name)).toBe(true);
  });

  it('does not take the prompts and tool files as the designer UI', (): void => {
    // A control that exists only in a prompt must not count as shown.
    expect(UI_TEXT.includes('讓這些欄位存起來')).toBe(false);
    expect(UI_TEXT.includes('下一步：<要做的事>')).toBe(false);
  });

  it('does not send the user to a 儲存草稿 button the workspace no longer has', (): void => {
    expect(ASSISTANT_TEXTS.join('\n').includes('「儲存草稿」')).toBe(false);
  });

  it.each(Object.keys(NOT_A_SCREEN_ELEMENT))(
    'still quotes the allowed non-UI text 「%s」',
    (name): void => {
      expect(QUOTED_NAMES).toContain(name);
    },
  );

  it.each(UNQUOTED_SCREEN_NAMES)(
    'shows %s on the designer and in the assistant texts',
    (name): void => {
      expect(UI_TEXT.includes(name)).toBe(true);
      expect(ASSISTANT_TEXTS.join('\n').includes(name)).toBe(true);
    },
  );
});
