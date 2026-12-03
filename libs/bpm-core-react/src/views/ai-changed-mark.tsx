import type { CSSProperties, ReactElement } from 'react';
import { Badge } from '@mezzanine-ui/react';

/** The dashed frame around something the assistant's latest turn changed. */
export const AI_CHANGED_STYLE: CSSProperties = {
  outline: '2px dashed var(--mzn-color-border-brand)',
  outlineOffset: 3,
  position: 'relative',
};

const AI_CHANGED_TAG_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  borderRadius: 'var(--mzn-radius-full)',
  lineHeight: 1,
  padding: '0 var(--mzn-spacing-padding-horizontal-tiny)',
  position: 'absolute',
  right: -6,
  top: -12,
};

/** The small 「AI」 tag at the corner of a framed element. */
export function AiChangedTag(): ReactElement {
  return (
    <span style={AI_CHANGED_TAG_STYLE}>
      <Badge text="AI" variant="dot-info" />
    </span>
  );
}
