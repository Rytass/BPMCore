import {
  type ReactElement,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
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

interface BarFrame {
  readonly height: number;
  readonly left: number;
  readonly width: number;
}

/**
 * Bottom action bar of the case page on a phone or tablet-width container. The
 * primary action and the first secondary one are buttons; the rest sit in the
 * 更多 menu.
 *
 * The bar is fixed to the viewport from a portal, not `position: sticky`: the
 * Mezzanine Layout wraps the page in `overflow: hidden` boxes while the
 * document scrolls, which turns sticky off. A spacer keeps its place at the end
 * of the page and gives the bar its left edge and width.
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

  const spacerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<BarFrame | null>(null);
  const empty = actions.length === 0;

  const measure = useCallback((): void => {
    const spacer = spacerRef.current?.getBoundingClientRect();

    if (!spacer) return;

    const next: BarFrame = {
      height: barRef.current?.offsetHeight ?? 0,
      left: spacer.left,
      width: spacer.width,
    };

    setFrame((current) =>
      current?.height === next.height &&
      current.left === next.left &&
      current.width === next.width
        ? current
        : next,
    );
  }, []);

  useLayoutEffect((): (() => void) | void => {
    if (empty) return;

    measure();
    window.addEventListener('resize', measure);

    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);

    if (spacerRef.current) observer?.observe(spacerRef.current);
    if (barRef.current) observer?.observe(barRef.current);

    return (): void => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [empty, measure]);

  if (empty) return null;

  const bar = (
    <div
      aria-label="簽核動作"
      className={styles.bar}
      data-instance-action-bar=""
      ref={barRef}
      role="toolbar"
      style={{ left: frame?.left ?? 0, width: frame?.width ?? '100%' }}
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

  return (
    <>
      <div
        aria-hidden="true"
        className={styles.spacer}
        ref={spacerRef}
        style={{ height: frame?.height ?? 0 }}
      />
      {createPortal(bar, document.body)}
    </>
  );
}
