'use client';

import { useCallback, useEffect, useState } from 'react';
import { BPM_BREAKPOINTS } from '@rytass/bpm-core-react';

/**
 * How the host navigation is shown, from the viewport width: `expanded`
 * (>= 1080), `rail` (680-1079, icon rail) or `drawer` (< 680, top bar with a
 * drawer). Host chrome follows the viewport; library pages follow their own
 * container.
 */
export type HostNavigationMode = 'drawer' | 'expanded' | 'rail';

export const HOST_NAVIGATION_STORAGE_KEY = 'bpm-host-navigation-collapsed';

export function resolveHostNavigationMode(width: number): HostNavigationMode {
  if (!Number.isFinite(width) || width >= BPM_BREAKPOINTS.regular) {
    return 'expanded';
  }

  return width < BPM_BREAKPOINTS.compact ? 'drawer' : 'rail';
}

/**
 * Collapsed state of the side navigation. A choice the user made by hand
 * (`manual`) wins over the automatic one (`rail` collapses, `expanded`
 * expands). The drawer mode is never "collapsed": the drawer is the navigation.
 */
export function resolveNavigationCollapsed(
  mode: HostNavigationMode,
  manual: boolean | null,
): boolean {
  if (mode === 'drawer') return false;

  return manual ?? mode === 'rail';
}

export function readStoredCollapsed(
  storage: Pick<Storage, 'getItem'>,
): boolean | null {
  try {
    const stored = storage.getItem(HOST_NAVIGATION_STORAGE_KEY);

    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // Storage blocked (private mode, sandboxed frame): fall back to automatic.
  }

  return null;
}

export interface HostNavigationState {
  readonly collapsed: boolean;
  readonly mode: HostNavigationMode;
  /** Records the user's own choice and keeps it across visits. */
  readonly setCollapsed: (collapsed: boolean) => void;
}

/**
 * Follows the viewport with `matchMedia` and the stored manual choice. The
 * first render (server and hydration) is `expanded` with no manual choice;
 * the real values arrive after mount.
 */
export function useHostNavigationState(): HostNavigationState {
  const [mode, setMode] = useState<HostNavigationMode>('expanded');
  const [manual, setManual] = useState<boolean | null>(null);

  useEffect((): (() => void) => {
    setManual(readStoredCollapsed(window.localStorage));

    const update = (): void =>
      setMode(resolveHostNavigationMode(window.innerWidth));
    const queries = [
      window.matchMedia(`(max-width: ${BPM_BREAKPOINTS.compact - 1}px)`),
      window.matchMedia(`(max-width: ${BPM_BREAKPOINTS.regular - 1}px)`),
    ];

    update();
    queries.forEach((query) => query.addEventListener('change', update));

    return (): void =>
      queries.forEach((query) => query.removeEventListener('change', update));
  }, []);

  const setCollapsed = useCallback((collapsed: boolean): void => {
    setManual(collapsed);

    try {
      window.localStorage.setItem(
        HOST_NAVIGATION_STORAGE_KEY,
        String(collapsed),
      );
    } catch {
      // The choice still applies for this visit.
    }
  }, []);

  return {
    collapsed: resolveNavigationCollapsed(mode, manual),
    mode,
    setCollapsed,
  };
}
