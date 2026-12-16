import { act, type ReactElement, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useContainerTier } from './use-container-tier';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

type ObserverCallback = (
  entries: readonly { contentRect: { width: number } }[],
) => void;

let callbacks: ObserverCallback[] = [];
const disconnect = jest.fn();

class FakeResizeObserver {
  constructor(callback: ObserverCallback) {
    callbacks.push(callback);
  }

  observe = jest.fn();

  disconnect = disconnect;
}

function Probe(): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const tier = useContainerTier(ref);

  return (
    <div data-testid="probe" ref={ref}>
      {tier}
    </div>
  );
}

describe('useContainerTier', (): void => {
  let host: HTMLDivElement;
  let root: Root;

  const text = (): string | null => host.textContent;

  beforeEach((): void => {
    callbacks = [];
    disconnect.mockClear();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver =
      FakeResizeObserver;
    jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ width: 900 }) as unknown as DOMRect);
    host = document.createElement('div');
    root = createRoot(host);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    jest.restoreAllMocks();
    delete (globalThis as unknown as { ResizeObserver?: unknown })
      .ResizeObserver;
  });

  it('measures after mount and follows the observer', (): void => {
    act((): void => root.render(<Probe />));
    expect(text()).toBe('medium');

    act((): void => callbacks[0]([{ contentRect: { width: 1500 } }]));
    expect(text()).toBe('wide');

    act((): void => callbacks[0]([{ contentRect: { width: 400 } }]));
    expect(text()).toBe('compact');
  });

  it('disconnects on unmount', (): void => {
    act((): void => root.render(<Probe />));
    act((): void => root.render(<div />));
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('keeps the initial tier without ResizeObserver', (): void => {
    delete (globalThis as unknown as { ResizeObserver?: unknown })
      .ResizeObserver;
    act((): void => root.render(<Probe />));
    expect(text()).toBe('regular');
  });
});
