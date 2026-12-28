import type { ReactElement } from 'react';
import { Typography } from '@mezzanine-ui/react';
import type { FormFieldOption } from '@rytass/bpm-core-shared/form';
import {
  EXTERNAL_LINK_CUE,
  EXTERNAL_LINK_TITLE,
  FORM_LINK_STYLE,
  resolveFormFieldLink,
} from './form-field-link';

/**
 * The chosen options of a read-only DataSource field, one per line, each a link
 * when its `href` is safe. Always a new tab, a site-relative path included: the
 * reader is usually an approver with a half-written comment on this page.
 */
export function LinkedOptions({
  options,
}: {
  readonly options: readonly FormFieldOption[];
}): ReactElement {
  return (
    <div>
      {options.map((option) => {
        const link = resolveFormFieldLink(option.href);

        return (
          <div key={option.value}>
            <Typography
              color={link ? 'text-brand' : 'text-neutral-solid'}
              component="span"
              variant="body"
            >
              {link ? (
                <a
                  aria-label={`${option.label}${EXTERNAL_LINK_CUE}`}
                  href={link.href}
                  rel="noopener noreferrer"
                  style={FORM_LINK_STYLE}
                  target="_blank"
                  title={EXTERNAL_LINK_TITLE}
                >
                  {option.label}
                </a>
              ) : (
                option.label
              )}
            </Typography>
          </div>
        );
      })}
    </div>
  );
}
