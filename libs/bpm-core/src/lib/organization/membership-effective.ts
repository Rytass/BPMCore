import type { MembershipEntity } from './membership.entity';

/**
 * Whether a membership is in effect on `today`, a `YYYY-MM-DD` date in the
 * organization's time zone: it has started, and has no end or has not ended.
 * Both ends are inclusive.
 */
export function isMembershipEffectiveOn(
  membership: Pick<MembershipEntity, 'effectiveFrom' | 'effectiveTo'>,
  today: string,
): boolean {
  return (
    membership.effectiveFrom <= today &&
    (!membership.effectiveTo || membership.effectiveTo >= today)
  );
}
