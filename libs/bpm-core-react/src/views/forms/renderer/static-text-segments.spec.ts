import { readStaticTextSegments } from './static-text-segments';

const readLinks = (
  text: string,
): readonly (readonly [text: string, href: string])[] =>
  readStaticTextSegments(text).flatMap((segment) =>
    segment.href === null ? [] : [[segment.text, segment.href] as const],
  );

describe('readStaticTextSegments', () => {
  it('splits text and links, keeping every line break', () => {
    expect(
      readStaticTextSegments(
        '第一行\n詳見 https://example.com/a?b=1。\n第三行',
      ),
    ).toEqual([
      { href: null, text: '第一行\n詳見 ' },
      {
        href: 'https://example.com/a?b=1',
        text: 'https://example.com/a?b=1',
      },
      { href: null, text: '。\n第三行' },
    ]);
  });

  it.each([
    ['請看https://example.com/a，謝謝', 'https://example.com/a'],
    ['See http://example.com/a.', 'http://example.com/a'],
    ['(https://example.com/a)', 'https://example.com/a'],
    ['https://example.com/a_(b)', 'https://example.com/a_(b)'],
    ['「https://example.com/%E4%B8%AD」', 'https://example.com/%E4%B8%AD'],
    ['HTTPS://example.com/A', 'HTTPS://example.com/A'],
  ])('links the address in %s', (text, href) => {
    expect(readLinks(text)).toEqual([[href, href]]);
  });

  it('shows a mailto address without its scheme', () => {
    expect(
      readLinks(
        '來信 mailto:help@example.com 或 mailto:a.b@example.com?subject=Hi',
      ),
    ).toEqual([
      ['help@example.com', 'mailto:help@example.com'],
      ['a.b@example.com', 'mailto:a.b@example.com?subject=Hi'],
    ]);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '/approval/instances/1',
    '//example.com/a',
    'ftp://example.com/a',
    'https://',
    'https://user:pass@example.com/',
    'https://example.com\\@evil.example/',
    'mailto:',
    'mailto:not-an-address',
    'xhttps://example.com',
    '<b>粗體</b>',
  ])('leaves %s as plain text', (text) => {
    expect(readStaticTextSegments(text)).toEqual([{ href: null, text }]);
  });

  it('ends an address at a quote or an angle bracket', () => {
    expect(readLinks('<a href="https://example.com/a">x</a>')).toEqual([
      ['https://example.com/a', 'https://example.com/a'],
    ]);
  });
});
