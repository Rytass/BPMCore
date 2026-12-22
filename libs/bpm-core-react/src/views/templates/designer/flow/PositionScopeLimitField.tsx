'use client';

import { type ChangeEvent, type ReactElement } from 'react';
import { Toggle } from '@mezzanine-ui/react';
import { BPMFormField } from '../../../../components/bpm-form-field';
import {
  POSITION_SCOPE_LIMIT_HINT,
  POSITION_SCOPE_LIMIT_HOST_OFF_HINT,
  POSITION_SCOPE_LIMIT_STUCK_HINT,
} from '../approver-resolver-model';

export interface PositionScopeLimitFieldProps {
  readonly checked: boolean;
  /** Whether the API host turned `initiatorOrgUnitScopeEnabled` on. */
  readonly hostEnabled: boolean;
  readonly name: string;
  readonly onChange: (checked: boolean) => void;
}

/**
 * 限送件歸屬範圍 of a POSITION source, fallback or notify recipient. While the
 * host has the submission scope off no case can carry one, so the switch
 * cannot be turned on; one that is already on can still be turned off.
 */
export function PositionScopeLimitField({
  checked,
  hostEnabled,
  name,
  onChange,
}: PositionScopeLimitFieldProps): ReactElement {
  const hostOffHint = checked
    ? POSITION_SCOPE_LIMIT_STUCK_HINT
    : POSITION_SCOPE_LIMIT_HOST_OFF_HINT;

  return (
    <BPMFormField
      hintText={hostEnabled ? POSITION_SCOPE_LIMIT_HINT : hostOffHint}
      label="限送件歸屬範圍"
      name={name}
    >
      <Toggle
        checked={checked}
        disabled={!hostEnabled && !checked}
        inputProps={{ id: name, name }}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(event.target.checked)
        }
      />
    </BPMFormField>
  );
}
