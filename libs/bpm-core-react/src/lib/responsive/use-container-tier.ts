'use client';

import { type RefObject, useEffect, useState } from 'react';
import { BPM_DEFAULT_TIER, type BPMTier, resolveBPMTier } from './breakpoints';

/**
 * Tracks the content width of the element behind `ref` and returns its BPM
 * tier. Renders `initialTier` on the server and for the first client render
 * (so hydration matches), then measures after mount and follows a
 * ResizeObserver. Without ResizeObserver the initial tier stays.
 *
 * Prefer CSS container queries (`bpm-container-below`) for styling; use this
 * hook only when the markup itself has to change with the width.
 */
export function useContainerTier(
  ref: RefObject<Element | null>,
  initialTier: BPMTier = BPM_DEFAULT_TIER,
): BPMTier {
  const [tier, setTier] = useState<BPMTier>(initialTier);

  useEffect((): (() => void) | void => {
    const element = ref.current;

    if (!element || typeof ResizeObserver === 'undefined') return;

    // Observing reports the current size once, in the same content-box
    // measure as every later report.
    const observer = new ResizeObserver((entries): void => {
      const entry = entries[entries.length - 1];

      if (!entry) return;

      setTier(resolveBPMTier(entry.contentRect.width));
    });

    observer.observe(element);

    return (): void => observer.disconnect();
  }, [ref]);

  return tier;
}
