'use client';

import type { ReactElement } from 'react';
import { InlineMessage, type InlineMessageProps } from '@mezzanine-ui/react';
import styles from './bpm-inline-message.module.scss';

/**
 * Mezzanine `<InlineMessage>` whose text wraps. Mezzanine keeps it on one
 * line: up to react 1.14 a long message ran past its box, from 1.15 it is cut
 * with an ellipsis. Use it everywhere a message must be readable in full.
 *
 * Done in CSS rather than with 1.15's `multiline` prop, which older versions
 * (hosts may run any 1.x) would pass on to the DOM element.
 */
export function BPMInlineMessage({
  className,
  ...props
}: InlineMessageProps): ReactElement {
  return (
    <InlineMessage
      className={className ? `${styles.host} ${className}` : styles.host}
      {...props}
    />
  );
}
