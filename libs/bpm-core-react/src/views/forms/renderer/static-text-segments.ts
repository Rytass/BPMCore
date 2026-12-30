import { resolveFormFieldLink } from './form-field-link';

export interface StaticTextSegment {
  /** Set when the segment is a link; `text` is then what the link shows. */
  readonly href: string | null;
  readonly text: string;
}

// An address is printable ASCII without quotes and angle brackets, so it ends
// where Chinese text or full-width punctuation starts: 「詳見 https://a.tw/x。」
// links `https://a.tw/x`. It may not start in the middle of a word.
const ADDRESS_PATTERN =
  /(?<![A-Za-z0-9+.-])(?:https?:\/\/|mailto:)[!#-;=?-_a-z~|{}]+/giu;
const MAILTO_PREFIX_PATTERN = /^mailto:/iu;
const MAILTO_PATTERN =
  /^mailto:[A-Za-z0-9.!#$%&'*+/=^_{|}~-]+@[A-Za-z0-9.-]+(?:\?.*)?$/iu;
const TRAILING_PUNCTUATION = ".,;:!?'";
const BRACKET_PAIRS: Readonly<Record<string, string>> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

/** Drops sentence punctuation, and a closing bracket the address never opened. */
function trimAddress(address: string): string {
  const last = address.slice(-1);
  const opening = BRACKET_PAIRS[last];
  const isUnopened =
    opening !== undefined &&
    address.split(last).length > address.split(opening).length;

  return last !== '' && (TRAILING_PUNCTUATION.includes(last) || isUnopened)
    ? trimAddress(address.slice(0, -1))
    : address;
}

function readAddressLink(address: string): StaticTextSegment | null {
  if (MAILTO_PREFIX_PATTERN.test(address)) {
    return MAILTO_PATTERN.test(address)
      ? {
          href: address,
          text: address.replace(MAILTO_PREFIX_PATTERN, '').split('?')[0],
        }
      : null;
  }

  const link = resolveFormFieldLink(address);

  return link === null ? null : { href: link.href, text: address };
}

/**
 * Splits a 文字標籤's text into plain text and links. Only `http://`,
 * `https://` and `mailto:` addresses become links; everything else, HTML
 * included, stays the text it is. A `mailto:` link shows the address alone.
 */
export function readStaticTextSegments(
  text: string,
): readonly StaticTextSegment[] {
  const links = [...text.matchAll(ADDRESS_PATTERN)].flatMap((match) => {
    const address = trimAddress(match[0]);
    const link = readAddressLink(address);

    return link === null
      ? []
      : [{ end: match.index + address.length, link, start: match.index }];
  });

  return [
    ...links.flatMap(({ link, start }, index): readonly StaticTextSegment[] => [
      { href: null, text: text.slice(links[index - 1]?.end ?? 0, start) },
      link,
    ]),
    { href: null, text: text.slice(links[links.length - 1]?.end ?? 0) },
  ].filter((segment) => segment.text !== '');
}
