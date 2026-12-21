import { type ReactElement, useMemo } from 'react';
import { Button, Dropdown, PageHeader } from '@mezzanine-ui/react';
import ContentHeader, {
  type ContentHeaderProps,
} from '@mezzanine-ui/react/ContentHeader';
import { DotHorizontalIcon, type IconDefinition } from '@mezzanine-ui/icons';
import type { DropdownOption } from '@mezzanine-ui/core/dropdown';
import type {
  TableActionItem,
  TableActionItemButton,
  TableDataSource,
} from '@mezzanine-ui/core/table';

/** Header actions allowed before the rest move into the "更多" menu. */
export const BPM_PAGE_ACTIONS_MAX = 3;

/** Row actions allowed before the rest move into the "更多" menu. */
export const BPM_ROW_ACTIONS_MAX = 2;

const MORE_LABEL = '更多';

export interface BPMPageAction {
  readonly disabled?: boolean;
  readonly icon?: IconDefinition;
  readonly key: string;
  readonly label: string;
  readonly onClick: () => void;
  /** Header button style; `base-primary` marks the primary action. */
  readonly variant?:
    'base-primary' | 'base-secondary' | 'destructive-secondary';
}

/**
 * Splits `items` into the ones that stay visible and the ones that move into
 * the "更多" menu. With `items.length <= max` nothing moves. Otherwise the menu
 * takes one of the `max` slots, so `max - 1` items stay visible: primary
 * actions first (those where `isPrimary` is true), then declaration order.
 * Display order of the visible items is the declaration order.
 */
export function splitActions<T>(
  items: readonly T[],
  max: number,
  isPrimary: (item: T) => boolean,
): { readonly overflow: readonly T[]; readonly visible: readonly T[] } {
  if (items.length <= max) {
    return { overflow: [], visible: items };
  }

  const slots = Math.max(max - 1, 1);
  const ranked = [
    ...items.filter(isPrimary),
    ...items.filter((item) => !isPrimary(item)),
  ].slice(0, slots);

  return {
    overflow: items.filter((item) => !ranked.includes(item)),
    visible: items.filter((item) => ranked.includes(item)),
  };
}

export interface BPMPageActionsProps {
  readonly actions: readonly BPMPageAction[];
  /** Extra `ContentHeader` children, e.g. a filter or a back link. */
  readonly children?: ContentHeaderProps['children'];
  readonly description?: string;
  /** Visible actions before overflow. Default {@link BPM_PAGE_ACTIONS_MAX}. */
  readonly max?: number;
  readonly title: string;
}

/**
 * Page header (Mezzanine `PageHeader` with its `ContentHeader`) with action
 * buttons. Render it in place of `<PageHeader>`: Mezzanine's `PageHeader`
 * accepts only a `ContentHeader` as its child, so a wrapper cannot sit inside. Up to `max`
 * (default 3) actions are shown as buttons. More than that: the primary
 * action(s) stay, the rest go into a "更多" dropdown that takes the last slot.
 */
export function BPMPageActions({
  actions,
  children,
  description,
  max = BPM_PAGE_ACTIONS_MAX,
  title,
}: BPMPageActionsProps): ReactElement {
  const { overflow, visible } = useMemo(
    () =>
      splitActions(actions, max, (action) => action.variant === 'base-primary'),
    [actions, max],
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

  return (
    <PageHeader>
      <ContentHeader
        actions={visible.map((action) => ({
          children: action.label,
          disabled: action.disabled,
          icon: action.icon,
          iconType: action.icon ? ('leading' as const) : undefined,
          onClick: action.onClick,
          variant: action.variant ?? 'base-secondary',
        }))}
        description={description}
        title={title}
      >
        {[
          children,
          overflow.length > 0 ? (
            <Dropdown
              key="more"
              onSelect={(option): void =>
                overflow.find((action) => action.key === option.id)?.onClick()
              }
              options={options}
              placement="bottom-end"
            >
              <Button
                aria-label={MORE_LABEL}
                icon={DotHorizontalIcon}
                iconType="icon-only"
                title={MORE_LABEL}
                type="button"
              />
            </Dropdown>
          ) : null,
        ].flat()}
      </ContentHeader>
    </PageHeader>
  );
}

function isButtonItem<T extends TableDataSource>(
  item: TableActionItem<T>,
): item is TableActionItemButton<T> {
  return item.type === undefined || item.type === 'button';
}

/**
 * Row actions for a Mezzanine Table `actions.render`. With at most `max`
 * (default 2) items nothing changes. With more, the first `max - 1` stay as
 * buttons and the rest become one "更多" dropdown (Table row action
 * `type: 'dropdown'`); a disabled item stays listed but disabled.
 */
export function limitRowActions<T extends TableDataSource>(
  items: TableActionItem<T>[],
  record: T,
  max: number = BPM_ROW_ACTIONS_MAX,
): TableActionItem<T>[] {
  if (items.length <= max) return items;

  const keep = Math.max(max - 1, 1);
  const rest = items.slice(keep).filter(isButtonItem);
  const options: DropdownOption[] = rest.map((item, index) => ({
    disabled: item.disabled?.(record) ?? false,
    id: String(index),
    name: item.name ?? '',
  }));

  return [
    ...items.slice(0, keep),
    {
      iconType: 'icon-only',
      listboxLabel: MORE_LABEL,
      name: MORE_LABEL,
      onSelect: (option, target, index): void =>
        rest[Number(option.id)]?.onClick(target, index),
      options,
      type: 'dropdown',
    },
  ];
}
