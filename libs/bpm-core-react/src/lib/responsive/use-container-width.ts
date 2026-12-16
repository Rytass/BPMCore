'use client';

import { type RefObject, useEffect, useState } from 'react';
import { BPM_BREAKPOINTS } from './breakpoints';

/**
 * Width of the first render (server and hydration): the regular tier floor,
 * so the first paint is close to a laptop screen.
 */
export const BPM_DEFAULT_CONTAINER_WIDTH = BPM_BREAKPOINTS.regular;

/**
 * Tracks the content width, in CSS px, of the element behind `ref` through a
 * ResizeObserver. Renders `initialWidth` on the server and for the first
 * client render (so hydration matches), then measures after mount. Without
 * ResizeObserver the initial width stays. Widths are rounded to whole pixels.
 */
export function useContainerWidth(
  ref: RefObject<Element | null>,
  initialWidth: number = BPM_DEFAULT_CONTAINER_WIDTH,
): number {
  const [width, setWidth] = useState<number>(initialWidth);

  useEffect((): (() => void) | void => {
    const element = ref.current;

    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries): void => {
      const entry = entries[entries.length - 1];

      if (!entry) return;

      setWidth(Math.round(entry.contentRect.width));
    });

    observer.observe(element);

    return (): void => observer.disconnect();
  }, [ref]);

  return width;
}
