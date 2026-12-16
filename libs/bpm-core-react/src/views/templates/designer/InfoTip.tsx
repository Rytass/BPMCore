'use client';

import { type ReactElement, type RefCallback } from 'react';
import { Icon, Tooltip } from '@mezzanine-ui/react';
import { InfoFilledIcon } from '@mezzanine-ui/icons';

/**
 * An info icon whose tooltip carries the explanation of the label beside it,
 * so a label stays one line and the explanation is read on demand.
 */
export function InfoTip({ text }: { readonly text: string }): ReactElement {
  return (
    <Tooltip title={text}>
      {({ ref, ...tooltipProps }): ReactElement => (
        // Spread the whole payload, as `TooltipProps` asks: picking only the
        // mouse handlers drops `aria-describedby`.
        <Icon
          {...tooltipProps}
          aria-label="說明"
          color="neutral-light"
          icon={InfoFilledIcon}
          ref={ref as RefCallback<HTMLElement>}
          size={16}
        />
      )}
    </Tooltip>
  );
}
