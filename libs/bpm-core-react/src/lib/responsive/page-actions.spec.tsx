import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { TableActionItem } from '@mezzanine-ui/core/table';
import {
  BPM_PAGE_ACTIONS_MAX,
  BPM_ROW_ACTIONS_MAX,
  BPMPageActions,
  type BPMPageAction,
  limitRowActions,
  splitActions,
} from './page-actions';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

type Row = Readonly<Record<string, unknown> & { key: string }>;

const noop = (): void => undefined;
const action = (
  key: string,
  variant?: BPMPageAction['variant'],
): BPMPageAction => ({
  key,
  label: key,
  onClick: noop,
  variant,
});

describe('splitActions', (): void => {
  const primary = (item: BPMPageAction): boolean =>
    item.variant === 'base-primary';

  it('keeps everything at or below the limit', (): void => {
    const items = [action('a'), action('b'), action('c', 'base-primary')];

    expect(splitActions(items, 3, primary)).toEqual({
      overflow: [],
      visible: items,
    });
  });

  it('moves the surplus into the menu and keeps the primary action', (): void => {
    const items = [
      action('a'),
      action('b'),
      action('c'),
      action('d', 'base-primary'),
    ];
    const { overflow, visible } = splitActions(items, 3, primary);

    expect(visible.map((item) => item.key)).toEqual(['a', 'd']);
    expect(overflow.map((item) => item.key)).toEqual(['b', 'c']);
  });
});

describe('limits', (): void => {
  it('are 3 for headers and 2 for rows', (): void => {
    expect(BPM_PAGE_ACTIONS_MAX).toBe(3);
    expect(BPM_ROW_ACTIONS_MAX).toBe(2);
  });
});

describe('limitRowActions', (): void => {
  const record: Row = { key: 'r1' };
  const clicks: string[] = [];
  const item = (name: string, disabled = false): TableActionItem<Row> => ({
    disabled: (): boolean => disabled,
    name,
    onClick: (): void => {
      clicks.push(name);
    },
  });

  beforeEach((): void => {
    clicks.length = 0;
  });

  it('leaves two actions alone', (): void => {
    const items = [item('編輯'), item('刪除')];

    expect(limitRowActions(items, record)).toBe(items);
  });

  it('folds the third action into a 更多 dropdown', (): void => {
    const result = limitRowActions(
      [item('編輯'), item('停用'), item('刪除', true)],
      record,
    );

    expect(result).toHaveLength(2);

    const more = result[1];

    expect(more.type).toBe('dropdown');
    if (more.type !== 'dropdown') return;

    expect(more.name).toBe('更多');
    expect(more.options).toEqual([
      { disabled: false, id: '0', name: '停用' },
      { disabled: true, id: '1', name: '刪除' },
    ]);

    more.onSelect({ id: '0', name: '停用' }, record, 0);
    expect(clicks).toEqual(['停用']);
  });
});

describe('BPMPageActions', (): void => {
  it('renders all actions as buttons up to the limit', (): void => {
    const host = document.createElement('div');
    const root = createRoot(host);

    act((): void =>
      root.render(
        (
          <BPMPageActions
            actions={[action('一'), action('二'), action('三', 'base-primary')]}
            title="標題"
          />
        ) as ReactElement,
      ),
    );

    expect(host.querySelectorAll('button')).toHaveLength(3);
    expect(host.querySelector('[aria-label="更多"]')).toBeNull();
    act((): void => root.unmount());
  });

  it('shows two buttons and a 更多 menu for four actions', (): void => {
    const host = document.createElement('div');
    const root = createRoot(host);

    act((): void =>
      root.render(
        <BPMPageActions
          actions={[
            action('一'),
            action('二'),
            action('三'),
            action('四', 'base-primary'),
          ]}
          title="標題"
        />,
      ),
    );

    expect(host.querySelector('[aria-label="更多"]')).not.toBeNull();
    expect(host.textContent).toContain('四');
    expect(host.textContent).not.toContain('三');
    act((): void => root.unmount());
  });
});
