import { useCallback, useEffect, useRef } from 'react';

/**
 * A callback whose identity never changes but which always runs the latest
 * `callback`.
 *
 * Pass it to `AutoComplete`'s `onSearch`: that component debounces the search
 * and drops the pending one whenever `onSearch` changes identity, so a handler
 * recreated on every render loses the user's last keystrokes if anything
 * re-renders the page within the debounce.
 */
export function useStableCallback<Args extends readonly unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latestRef = useRef(callback);

  useEffect((): void => {
    latestRef.current = callback;
  });

  return useCallback((...args: Args): Result => latestRef.current(...args), []);
}
