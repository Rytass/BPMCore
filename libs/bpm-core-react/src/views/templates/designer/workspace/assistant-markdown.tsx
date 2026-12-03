import { type CSSProperties, type ReactElement } from 'react';
import { Typography } from '@mezzanine-ui/react';

/**
 * A small, safe markdown subset for assistant replies: headings, lists, bold,
 * inline code, tables and fenced code. Everything is rendered as React
 * elements (text is escaped by React); nothing is ever injected as HTML.
 */
export type MarkdownInline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bold'; readonly text: string }
  | { readonly kind: 'code'; readonly text: string };

export type MarkdownBlock =
  | {
      readonly kind: 'heading';
      readonly level: number;
      readonly inlines: readonly MarkdownInline[];
    }
  | { readonly kind: 'paragraph'; readonly inlines: readonly MarkdownInline[] }
  | {
      readonly kind: 'list';
      readonly ordered: boolean;
      readonly items: readonly (readonly MarkdownInline[])[];
    }
  | { readonly kind: 'code'; readonly language: string; readonly text: string }
  | {
      readonly kind: 'table';
      readonly header: readonly (readonly MarkdownInline[])[];
      readonly rows: readonly (readonly (readonly MarkdownInline[])[])[];
    };

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/u;
const HEADING = /^(#{1,4})\s+(.+)$/u;
const BULLET = /^\s*[-*•]\s+(.+)$/u;
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.+)$/u;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/u;

export function parseMarkdownInline(text: string): readonly MarkdownInline[] {
  return text
    .split(INLINE_PATTERN)
    .filter((part) => part !== '')
    .map((part): MarkdownInline => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return { kind: 'bold', text: part.slice(2, -2) };
      }

      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return { kind: 'code', text: part.slice(1, -1) };
      }

      return { kind: 'text', text: part };
    });
}

function splitTableRow(line: string): readonly string[] {
  return line
    .trim()
    .replace(/^\|/u, '')
    .replace(/\|$/u, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isBlockStart(line: string, next: string | undefined): boolean {
  return (
    line.trim().startsWith('```') ||
    HEADING.test(line) ||
    BULLET.test(line) ||
    NUMBERED.test(line) ||
    (line.includes('|') && next !== undefined && TABLE_SEPARATOR.test(next))
  );
}

export function parseMarkdown(text: string): readonly MarkdownBlock[] {
  const lines = text.replace(/\r\n?/gu, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    if (line.trim().startsWith('```')) {
      const language = line.trim().slice(3).trim();
      const body: string[] = [];

      index += 1;

      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        body.push(lines[index]);
        index += 1;
      }

      index += 1;
      blocks.push({ kind: 'code', language, text: body.join('\n') });
      continue;
    }

    const heading = HEADING.exec(line);

    if (heading) {
      blocks.push({
        inlines: parseMarkdownInline(heading[2]),
        kind: 'heading',
        level: heading[1].length,
      });
      index += 1;
      continue;
    }

    if (
      line.includes('|') &&
      index + 1 < lines.length &&
      TABLE_SEPARATOR.test(lines[index + 1])
    ) {
      const header = splitTableRow(line).map(parseMarkdownInline);
      const rows: (readonly (readonly MarkdownInline[])[])[] = [];

      index += 2;

      while (
        index < lines.length &&
        lines[index].includes('|') &&
        lines[index].trim() !== ''
      ) {
        rows.push(splitTableRow(lines[index]).map(parseMarkdownInline));
        index += 1;
      }

      blocks.push({ header, kind: 'table', rows });
      continue;
    }

    const ordered = NUMBERED.test(line);

    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? NUMBERED : BULLET;
      const items: (readonly MarkdownInline[])[] = [];

      while (index < lines.length) {
        const match = pattern.exec(lines[index]);

        if (!match) {
          break;
        }

        items.push(parseMarkdownInline(match[1]));
        index += 1;
      }

      blocks.push({ items, kind: 'list', ordered });
      continue;
    }

    const paragraph: string[] = [line.trim()];

    index += 1;

    while (
      index < lines.length &&
      lines[index].trim() !== '' &&
      !isBlockStart(lines[index], lines[index + 1])
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }

    blocks.push({
      inlines: parseMarkdownInline(paragraph.join('\n')),
      kind: 'paragraph',
    });
  }

  return blocks;
}

const BLOCK_STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
};

const INLINE_CODE_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 4,
  padding: '0 4px',
};

const CODE_BLOCK_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 'var(--mzn-radius-roomy)',
  margin: 0,
  overflowX: 'auto',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-cozy)',
};

const LIST_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-tiny)',
  margin: 0,
  paddingInlineStart: '1.4em',
};

const TABLE_WRAP_STYLE: CSSProperties = { overflowX: 'auto' };

const TABLE_STYLE: CSSProperties = {
  borderCollapse: 'collapse',
  width: '100%',
};

const CELL_STYLE: CSSProperties = {
  border: '1px solid var(--mzn-color-border-neutral-faint)',
  padding:
    'var(--mzn-spacing-padding-vertical-tight) var(--mzn-spacing-padding-horizontal-cozy)',
  textAlign: 'left',
  verticalAlign: 'top',
};

function renderInlines(
  inlines: readonly MarkdownInline[],
  keyPrefix: string,
): readonly ReactElement[] {
  return inlines.map((inline, index): ReactElement => {
    const key = `${keyPrefix}-${index}`;

    if (inline.kind === 'bold') {
      return <strong key={key}>{inline.text}</strong>;
    }

    if (inline.kind === 'code') {
      return (
        <code key={key} style={INLINE_CODE_STYLE}>
          {inline.text}
        </code>
      );
    }

    return <span key={key}>{inline.text}</span>;
  });
}

function renderBlock(block: MarkdownBlock, index: number): ReactElement {
  const key = `block-${index}`;

  switch (block.kind) {
    case 'heading':
      return (
        <Typography
          key={key}
          variant={block.level <= 2 ? 'h3' : 'body-highlight'}
        >
          {renderInlines(block.inlines, key)}
        </Typography>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';

      return (
        <Tag key={key} style={LIST_STYLE}>
          {block.items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`}>
              <Typography component="span" variant="body">
                {renderInlines(item, `${key}-${itemIndex}`)}
              </Typography>
            </li>
          ))}
        </Tag>
      );
    }
    case 'code':
      return (
        <pre key={key} style={CODE_BLOCK_STYLE}>
          <Typography component="span" variant="body-mono">
            {block.text}
          </Typography>
        </pre>
      );
    case 'table':
      return (
        <div key={key} style={TABLE_WRAP_STYLE}>
          <table style={TABLE_STYLE}>
            <thead>
              <tr>
                {block.header.map((cell, cellIndex) => (
                  <th key={`${key}-h${cellIndex}`} style={CELL_STYLE}>
                    <Typography component="span" variant="body-highlight">
                      {renderInlines(cell, `${key}-h${cellIndex}`)}
                    </Typography>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={`${key}-r${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`${key}-r${rowIndex}c${cellIndex}`}
                      style={CELL_STYLE}
                    >
                      <Typography component="span" variant="body">
                        {renderInlines(
                          cell,
                          `${key}-r${rowIndex}c${cellIndex}`,
                        )}
                      </Typography>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return (
        <Typography key={key} style={{ whiteSpace: 'pre-wrap' }} variant="body">
          {renderInlines(block.inlines, key)}
        </Typography>
      );
  }
}

export function AssistantMarkdown({
  text,
}: {
  readonly text: string;
}): ReactElement {
  return (
    <div style={BLOCK_STACK_STYLE}>{parseMarkdown(text).map(renderBlock)}</div>
  );
}
