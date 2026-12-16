import { type ReactElement, useMemo } from 'react';
import { Button, Dropdown } from '@mezzanine-ui/react';
import { DotHorizontalIcon } from '@mezzanine-ui/icons';
import type { DropdownOption } from '@mezzanine-ui/core/dropdown';
import {
  BPM_PAGE_ACTIONS_MAX,
  type BPMPageAction,
  splitActions,
} from '../../../lib/responsive';
import styles from './InstanceActionBar.module.scss';

export interface InstanceActionBarProps {
  /** Every action the viewer may take, primary one marked `base-primary`. */
  readonly actions: readonly BPMPageAction[];
}

/**
 * Bottom action bar of the case page on a phone or tablet-width container. The primary
 * action and the first secondary one are buttons; the rest sit in the 更多
 * menu. The bar sticks to the bottom of the scrolling area.
 */
export function InstanceActionBar({
  actions,
}: InstanceActionBarProps): ReactElement | null {
  const { overflow, visible } = useMemo(
    () =>
      splitActions(
        actions,
        BPM_PAGE_ACTIONS_MAX,
        (action) => action.variant === 'base-primary',
      ),
    [actions],
  );
  const options = useMemo(
    (): DropdownOption[] =>
      overflow.map((action) => ({
        disabled: action.disabled,
        id: action.key,
        name: action.label,
      })),
    [overflow],
  );

  if (actions.length === 0) return null;

  return (
    <div
      aria-label="簽核動作"
      className={styles.bar}
      data-instance-action-bar=""
      role="toolbar"
    >
      {overflow.length > 0 ? (
        <Dropdown
          onSelect={(option): void =>
            overflow.find((action) => action.key === option.id)?.onClick()
          }
          options={options}
          placement="top-start"
        >
          <Button
            aria-label="更多"
            icon={DotHorizontalIcon}
            iconType="icon-only"
            title="更多"
            type="button"
            variant="base-secondary"
          />
        </Dropdown>
      ) : null}
      {visible.map((action): ReactElement => (
        <Button
          className={styles.action}
          disabled={action.disabled}
          icon={action.icon}
          iconType={action.icon ? 'leading' : undefined}
          key={action.key}
          onClick={action.onClick}
          type="button"
          variant={action.variant ?? 'base-secondary'}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}
