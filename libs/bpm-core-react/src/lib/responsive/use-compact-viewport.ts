'use client';

import { useEffect, useState } from 'react';
import { BPM_BREAKPOINTS } from './breakpoints';

/** Media query that matches the viewport widths of the compact tier. */
export const BPM_COMPACT_VIEWPORT_QUERY = `(max-width: ${BPM_BREAKPOINTS.compact - 1}px)`;

/** Media query that matches a touch screen as the primary pointer. */
export const BPM_COARSE_POINTER_QUERY = '(pointer: coarse)';

/**
 * Follows a media query through `matchMedia`. Renders `false` on the server
 * and for the first client render (so hydration matches), then follows the
 * query.
 */
function useMediaQueryMatch(queryText: string): boolean {
  const [matches, setMatches] = useState<boolean>(false);

  useEffect((): (() => void) | void => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const query = window.matchMedia(queryText);
    const sync = (): void => setMatches(query.matches);

    sync();
    query.addEventListener('change', sync);

    return (): void => query.removeEventListener('change', sync);
  }, [queryText]);

  return matches;
}

/**
 * True while the browser viewport is in the compact tier (< 680px).
 *
 * Modals and drawers render in a portal outside the page container, so they
 * cannot read the container width; they follow the viewport instead.
 */
export function useCompactViewport(): boolean {
  return useMediaQueryMatch(BPM_COMPACT_VIEWPORT_QUERY);
}

/** True while the primary pointer is a finger (a phone or a tablet). */
export function useCoarsePointer(): boolean {
  return useMediaQueryMatch(BPM_COARSE_POINTER_QUERY);
}
