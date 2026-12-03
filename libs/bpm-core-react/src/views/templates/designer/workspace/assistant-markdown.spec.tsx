/**
 * @jest-environment node
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AssistantMarkdown,
  parseMarkdown,
  parseMarkdownInline,
} from './assistant-markdown';

describe('parseMarkdownInline', (): void => {
  it('splits bold and code from text', (): void => {
    expect(parseMarkdownInline('用 **粗體** 和 `code`')).toEqual([
      { kind: 'text', text: '用 ' },
      { kind: 'bold', text: '粗體' },
      { kind: 'text', text: ' 和 ' },
      { kind: 'code', text: 'code' },
    ]);
  });
});

describe('parseMarkdown', (): void => {
  it('reads headings, lists, code fences and tables', (): void => {
    const blocks = parseMarkdown(
      [
        '## 標題',
        '段落一',
        '段落二',
        '',
        '- 甲',
        '- 乙',
        '',
        '1. 一',
        '2. 二',
        '',
        '```ts',
        'const a = 1;',
        '```',
        '',
        '| 欄位 | 型別 |',
        '| --- | --- |',
        '| 金額 | 數字 |',
      ].join('\n'),
    );

    expect(blocks.map((block) => block.kind)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'code',
      'table',
    ]);
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: false });
    expect(blocks[3]).toMatchObject({ kind: 'list', ordered: true });
    expect(blocks[4]).toMatchObject({ language: 'ts', text: 'const a = 1;' });
    expect(blocks[5]).toMatchObject({
      header: [[{ text: '欄位' }], [{ text: '型別' }]],
      rows: [[[{ text: '金額' }], [{ text: '數字' }]]],
    });
  });
});

describe('AssistantMarkdown', (): void => {
  it('escapes HTML instead of injecting it', (): void => {
    const html = renderToStaticMarkup(
      createElement(AssistantMarkdown, {
        text: '<script>alert(1)</script> **ok**',
      }),
    );

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<strong>ok</strong>');
  });

  it('renders a table and a code block', (): void => {
    const html = renderToStaticMarkup(
      createElement(AssistantMarkdown, {
        text: '| a |\n| - - |\n| 1 |\n\n```\nx\n```',
      }),
    );

    expect(html).toContain('<pre');
  });
});
