import { act, type ReactElement, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  BPM_DEFAULT_CONTAINER_WIDTH,
  useContainerWidth,
} from './use-container-width';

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
  const width = useContainerWidth(ref);

  return <div ref={ref}>{width}</div>;
}

describe('useContainerWidth', (): void => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    callbacks = [];
    disconnect.mockClear();
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver =
      FakeResizeObserver;
    host = document.createElement('div');
    root = createRoot(host);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    delete (globalThis as unknown as { ResizeObserver?: unknown })
      .ResizeObserver;
  });

  it('starts at the regular floor and follows the observer', (): void => {
    act((): void => root.render(<Probe />));
    expect(host.textContent).toBe(String(BPM_DEFAULT_CONTAINER_WIDTH));

    act((): void => callbacks[0]([{ contentRect: { width: 1039.6 } }]));
    expect(host.textContent).toBe('1040');
  });

  it('disconnects on unmount', (): void => {
    act((): void => root.render(<Probe />));
    act((): void => root.render(<div />));
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('keeps the initial width without ResizeObserver', (): void => {
    delete (globalThis as unknown as { ResizeObserver?: unknown })
      .ResizeObserver;
    act((): void => root.render(<Probe />));
    expect(host.textContent).toBe('1080');
  });
});
