'use client';

import type { ReactElement, RefCallback } from 'react';
import { Icon, Tooltip } from '@mezzanine-ui/react';
import { InfoOutlineIcon } from '@mezzanine-ui/icons';

/**
 * Info icon that shows `text` in a Mezzanine `<Tooltip>` on hover. Use it
 * next to a title or label instead of a grey explanatory paragraph.
 */
export function BPMInfoTip({ text }: { readonly text: string }): ReactElement {
  return (
    <Tooltip title={text}>
      {({ ref, ...tooltipProps }): ReactElement => (
        <Icon
          {...tooltipProps}
          aria-label={text}
          color="neutral-light"
          icon={InfoOutlineIcon}
          ref={ref as RefCallback<HTMLElement>}
          size={16}
        />
      )}
    </Tooltip>
  );
}
