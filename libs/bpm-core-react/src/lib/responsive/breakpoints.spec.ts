import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BPM_BREAKPOINTS,
  isBPMTierAtMost,
  resolveBPMTier,
} from './breakpoints';

describe('resolveBPMTier', (): void => {
  it.each([
    [0, 'compact'],
    [679, 'compact'],
    [680, 'medium'],
    [1079, 'medium'],
    [1080, 'regular'],
    [1439, 'regular'],
    [1440, 'wide'],
    [2560, 'wide'],
    [Number.NaN, 'regular'],
  ])('maps %p to %s', (width, tier): void => {
    expect(resolveBPMTier(width)).toBe(tier);
  });
});

describe('isBPMTierAtMost', (): void => {
  it('orders tiers from compact to wide', (): void => {
    expect(isBPMTierAtMost('compact', 'medium')).toBe(true);
    expect(isBPMTierAtMost('medium', 'medium')).toBe(true);
    expect(isBPMTierAtMost('regular', 'medium')).toBe(false);
  });
});

describe('_breakpoints.scss', (): void => {
  const source = readFileSync(join(__dirname, '_breakpoints.scss'), 'utf8');

  it('carries the same numbers as BPM_BREAKPOINTS', (): void => {
    const scss = Object.fromEntries(
      [...source.matchAll(/'(\w+)':\s*(\d+)px/g)].map(
        ([, name, value]): [string, number] => [name, Number(value)],
      ),
    );

    expect(scss).toEqual(BPM_BREAKPOINTS);
  });
});
