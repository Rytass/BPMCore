'use client';

import type { ReactElement } from 'react';
import { FormField, type FormFieldProps } from '@mezzanine-ui/react';
import { InfoOutlineIcon } from '@mezzanine-ui/icons';
import { FormFieldDensity, FormFieldLayout } from '@mezzanine-ui/core/form';
import styles from './bpm-form-field.module.scss';

type BPMFormFieldProps = Omit<
  FormFieldProps,
  'density' | 'fullWidth' | 'layout'
> &
  Partial<Pick<FormFieldProps, 'density' | 'fullWidth' | 'layout'>> & {
    /** Rule or limit shown in a tooltip on an info icon beside the label. */
    readonly info?: string;
  };

/**
 * Mezzanine `<FormField>` pre-configured with the BPM admin defaults
 * (`TIGHT` density, `HORIZONTAL` layout, full width). Use everywhere a
 * label-aligned field is needed.
 */
export function BPMFormField({
  className,
  density = FormFieldDensity.TIGHT,
  fullWidth = true,
  info,
  layout = FormFieldLayout.HORIZONTAL,
  ...props
}: BPMFormFieldProps): ReactElement {
  return (
    <FormField
      className={className ? `${styles.host} ${className}` : styles.host}
      density={density}
      fullWidth={fullWidth}
      layout={layout}
      {...(info
        ? { labelInformationIcon: InfoOutlineIcon, labelInformationText: info }
        : {})}
      {...props}
    />
  );
}
