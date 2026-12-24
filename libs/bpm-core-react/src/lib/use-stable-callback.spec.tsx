import { AutoComplete } from '@mezzanine-ui/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactElement } from 'react';
import { useStableCallback } from './use-stable-callback';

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

class ResizeObserverStub {
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();
}

describe('useStableCallback', () => {
  beforeAll((): void => {
    globalThis.ResizeObserver =
      ResizeObserverStub as unknown as typeof ResizeObserver;
  });

  beforeEach((): void => {
    jest.useFakeTimers();
  });

  afterEach((): void => {
    jest.useRealTimers();
  });

  it('keeps a pending search when the page re-renders within the debounce', (): void => {
    const onSearch = jest.fn();
    const { rerender } = render(<SearchBox onSearch={onSearch} tick={1} />);

    fireEvent.change(screen.getByPlaceholderText('搜尋'), {
      target: { value: 'chen' },
    });
    act((): void => {
      jest.advanceTimersByTime(100);
    });
    rerender(<SearchBox onSearch={onSearch} tick={2} />);
    act((): void => {
      jest.advanceTimersByTime(300);
    });

    // Runs once, with what the latest render knows.
    expect(onSearch.mock.calls.filter(([text]) => text === 'chen')).toEqual([
      ['chen', 2],
    ]);
  });
});
