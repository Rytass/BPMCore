import { Fragment, type CSSProperties, type ReactElement } from 'react';
import { Typography } from '@mezzanine-ui/react';
import {
  EXTERNAL_LINK_CUE,
  EXTERNAL_LINK_TITLE,
  FORM_LINK_STYLE,
} from './form-field-link';
import { readStaticTextSegments } from './static-text-segments';

const STATIC_TEXT_STYLE: CSSProperties = {
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
};

/** What a 文字標籤 shows: its text with line breaks kept and addresses linked. */
export function StaticTextBlock({
  text,
}: {
  readonly text: string;
}): ReactElement {
  return (
    <Typography component="div" style={STATIC_TEXT_STYLE} variant="body">
      {readStaticTextSegments(text).map((segment, index) =>
        segment.href === null ? (
          <Fragment key={index}>{segment.text}</Fragment>
        ) : (
          <Typography
            color="text-brand"
            component="span"
            key={index}
            variant="body"
          >
            <a
              href={segment.href}
              style={FORM_LINK_STYLE}
              {...(/^mailto:/iu.test(segment.href)
                ? {}
                : {
                    'aria-label': `${segment.text}${EXTERNAL_LINK_CUE}`,
                    rel: 'noopener noreferrer',
                    target: '_blank',
                    title: EXTERNAL_LINK_TITLE,
                  })}
            >
              {segment.text}
            </a>
          </Typography>
        ),
      )}
    </Typography>
  );
}
