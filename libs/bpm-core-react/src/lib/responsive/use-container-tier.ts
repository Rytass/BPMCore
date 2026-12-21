'use client';

import { type RefObject, useState } from 'react';
import { BPM_DEFAULT_TIER, type BPMTier, resolveBPMTier } from './breakpoints';
import { useObservedWidth } from './use-observed-width';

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

  useObservedWidth(ref, (width): void => setTier(resolveBPMTier(width)));

  return tier;
}
