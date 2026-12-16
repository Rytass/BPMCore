/**
 * Lower bounds, in CSS pixels, of the BPM responsive tiers. `compact` is the
 * upper bound of the compact tier (below it is compact); `regular` and `wide`
 * are the lower bounds of those tiers. The SCSS twin is `_breakpoints.scss`.
 */
export const BPM_BREAKPOINTS = {
  compact: 680,
  regular: 1080,
  wide: 1440,
} as const;

/** compact < 680, medium 680-1079, regular 1080-1439, wide >= 1440. */
export type BPMTier = 'compact' | 'medium' | 'regular' | 'wide';

/** Tiers from the narrowest to the widest. */
export const BPM_TIERS: readonly BPMTier[] = [
  'compact',
  'medium',
  'regular',
  'wide',
];

/** Tier used before the first measurement (server render, first paint). */
export const BPM_DEFAULT_TIER: BPMTier = 'regular';

/** Maps a width in CSS pixels to its tier. Non-finite widths give the default. */
export function resolveBPMTier(width: number): BPMTier {
  if (!Number.isFinite(width)) return BPM_DEFAULT_TIER;
  if (width < BPM_BREAKPOINTS.compact) return 'compact';
  if (width < BPM_BREAKPOINTS.regular) return 'medium';
  if (width < BPM_BREAKPOINTS.wide) return 'regular';
  return 'wide';
}

/** True when `tier` is the same as or narrower than `limit`. */
export function isBPMTierAtMost(tier: BPMTier, limit: BPMTier): boolean {
  return BPM_TIERS.indexOf(tier) <= BPM_TIERS.indexOf(limit);
}
