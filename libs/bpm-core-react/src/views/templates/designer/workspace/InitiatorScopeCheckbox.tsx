'use client';

import { type CSSProperties, type ReactElement } from 'react';
import { Checkbox, Icon, Tooltip } from '@mezzanine-ui/react';
import { InfoOutlineIcon } from '@mezzanine-ui/icons';

export interface InitiatorScopeCheckboxProps {
  readonly checked: boolean;
  readonly disabled?: boolean;
  /** Whether the API host turned `initiatorOrgUnitScopeEnabled` on. */
  readonly hostEnabled: boolean;
  readonly onChange: (checked: boolean) => void;
}

const ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-base)',
};

const ENABLED_HINT =
  '發起時自動以上面選的組織（含下層）作為送出範圍，找主管只看發起人在這些組織內的歸屬。';
const HOST_OFF_HINT =
  '需由系統端開啟 initiatorOrgUnitScopeEnabled 才能使用，目前未開啟。';

/**
 * 主管只從這些組織找: writes the definition's
 * `scopeManagersToInitiatorPolicyOrgUnits`. Shown under 指定組織 and 指定職位.
 * The designer cannot read the host's `initiatorOrgUnitScopeEnabled`, so the
 * host passes it in; while it is off the box stays disabled and the tooltip
 * says why.
 */
export function InitiatorScopeCheckbox({
  checked,
  disabled = false,
  hostEnabled,
  onChange,
}: InitiatorScopeCheckboxProps): ReactElement {
  return (
    <div style={ROW_STYLE}>
      <Checkbox
        checked={checked}
        disabled={disabled || !hostEnabled}
        label="主管只從這些組織找"
        onChange={(event): void => onChange(event.target.checked)}
      />
      <Tooltip title={hostEnabled ? ENABLED_HINT : HOST_OFF_HINT}>
        {({ ref, ...tooltipProps }): ReactElement => (
          <span
            {...tooltipProps}
            aria-label="說明"
            ref={ref as (element: HTMLSpanElement | null) => void}
            style={{ display: 'inline-flex' }}
          >
            <Icon icon={InfoOutlineIcon} size={16} />
          </span>
        )}
      </Tooltip>
    </div>
  );
}
