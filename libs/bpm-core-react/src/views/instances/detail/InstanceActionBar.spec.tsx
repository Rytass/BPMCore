import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { BPMPageAction } from '../../../lib/responsive';
import { InstanceActionBar } from './InstanceActionBar';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe('InstanceActionBar', (): void => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    host.remove();
  });

  function action(
    key: string,
    label: string,
    onClick = jest.fn(),
    variant?: BPMPageAction['variant'],
  ): BPMPageAction {
    return { key, label, onClick, variant };
  }

  it('keeps 同意 and the first other action as buttons outside the page', (): void => {
    const approve = jest.fn();

    act((): void =>
      root.render(
        <InstanceActionBar
          actions={[
            action('task-return', '退回'),
            action('task-reject', '拒絕'),
            action('task-transfer', '轉派'),
            action('task-approve', '同意', approve, 'base-primary'),
          ]}
        />,
      ),
    );

    const bar = document.querySelector('[data-instance-action-bar]');
    const labels = Array.from(bar?.querySelectorAll('button') ?? []).map(
      (button) => button.getAttribute('aria-label') ?? button.textContent,
    );

    expect(host.contains(bar)).toBe(false);
    expect(labels).toEqual(['更多', '退回', '同意']);

    act((): void =>
      Array.from(bar?.querySelectorAll('button') ?? [])
        .at(-1)
        ?.click(),
    );
    expect(approve).toHaveBeenCalledTimes(1);
  });

  it('renders nothing without actions', (): void => {
    act((): void => root.render(<InstanceActionBar actions={[]} />));
    expect(document.querySelector('[data-instance-action-bar]')).toBeNull();
  });
});
