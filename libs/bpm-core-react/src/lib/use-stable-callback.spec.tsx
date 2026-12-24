import { AutoComplete } from '@mezzanine-ui/react';
import { act, ReactElement } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { useStableCallback } from './use-stable-callback';

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

class ResizeObserverStub {
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();
}

function SearchBox({
  onSearch,
  tick,
}: {
  readonly onSearch: (searchText: string, tick: number) => void;
  readonly tick: number;
}): ReactElement {
  const search = useStableCallback((searchText: string): void =>
    onSearch(searchText, tick),
  );

  return (
    <AutoComplete
      asyncData
      disabledOptionsFilter
      mode="single"
      onSearch={search}
      options={[]}
      placeholder="搜尋"
      searchDebounceTime={300}
    />
  );
}

function typeInto(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('useStableCallback', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    jest.useFakeTimers();
    globalThis.ResizeObserver =
      ResizeObserverStub as unknown as typeof ResizeObserver;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    host.remove();
    jest.useRealTimers();
  });

  it('keeps a pending search when the page re-renders within the debounce', (): void => {
    const onSearch = jest.fn();

    act((): void => root.render(<SearchBox onSearch={onSearch} tick={1} />));

    const input = host.querySelector<HTMLInputElement>(
      'input[placeholder="搜尋"]',
    );

    if (!input) {
      throw new Error('The search input was not rendered.');
    }

    act((): void => typeInto(input, 'chen'));
    act((): void => {
      jest.advanceTimersByTime(100);
    });
    act((): void => root.render(<SearchBox onSearch={onSearch} tick={2} />));
    act((): void => {
      jest.advanceTimersByTime(300);
    });

    // Runs once, with what the latest render knows.
    expect(onSearch.mock.calls.filter(([text]) => text === 'chen')).toEqual([
      ['chen', 2],
    ]);
  });
});
