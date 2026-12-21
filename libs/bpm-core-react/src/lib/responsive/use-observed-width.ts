'use client';

import { type RefObject, useEffect, useRef } from 'react';

/**
 * Calls `onWidth` with the content width of the element behind `ref`, now and
 * on every resize. The element may mount, unmount or be replaced after the
 * component itself (a tab panel, a page behind a loading state): the ref is
 * checked again after every render. Does nothing without ResizeObserver.
 * `onWidth` has to be stable or cheap; the latest one is always used.
 */
export function useObservedWidth(
  ref: RefObject<Element | null>,
  onWidth: (width: number) => void,
): void {
  const observedRef = useRef<{
    readonly element: Element;
    readonly observer: ResizeObserver;
  } | null>(null);
  const onWidthRef = useRef(onWidth);

  useEffect((): void => {
    onWidthRef.current = onWidth;

    const element = ref.current;

    if (
      (observedRef.current?.element ?? null) === element ||
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }

    observedRef.current?.observer.disconnect();
    observedRef.current = null;

    if (!element) return;

    // Observing reports the current size once, in the same content-box
    // measure as every later report.
    const observer = new ResizeObserver((entries): void => {
      const entry = entries[entries.length - 1];

      if (entry) onWidthRef.current(entry.contentRect.width);
    });

    observer.observe(element);
    observedRef.current = { element, observer };
  });

  useEffect(
    () => (): void => {
      observedRef.current?.observer.disconnect();
      observedRef.current = null;
    },
    [],
  );
}
