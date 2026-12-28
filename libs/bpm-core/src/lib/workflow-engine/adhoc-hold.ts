/**
 * Where `target_value` keeps the member a pre-approval holds. It is engine
 * bookkeeping, not part of the target the requester picked.
 */
const HOLD_KEY = 'hold';

/** The `target_value` of a directive that holds `memberId`, on top of its target. */
export function withAdhocHeldMember(
  targetValue: Readonly<Record<string, unknown>>,
  memberId: string,
): Readonly<Record<string, unknown>> {
  return { ...targetValue, [HOLD_KEY]: { memberId } };
}

/** The `target_value` once the held member has the stage back. */
export function withAdhocHoldReleased(
  targetValue: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return {
    ...targetValue,
    [HOLD_KEY]: {
      memberId: readAdhocHeldMemberId(targetValue),
      released: true,
    },
  };
}

/** The member who waits now: `null` once the stage was handed back to them. */
export function readAdhocWaitingMemberId(
  targetValue: Readonly<Record<string, unknown>>,
): string | null {
  const hold = targetValue[HOLD_KEY] as
    Readonly<Record<string, unknown>> | undefined;

  return hold?.['released'] === true
    ? null
    : readAdhocHeldMemberId(targetValue);
}

/** The member a directive's `target_value` holds or held, `null` when nobody. */
export function readAdhocHeldMemberId(
  targetValue: Readonly<Record<string, unknown>>,
): string | null {
  const hold = targetValue[HOLD_KEY];
  const memberId =
    typeof hold === 'object' && hold !== null
      ? (hold as Readonly<Record<string, unknown>>)['memberId']
      : null;

  return typeof memberId === 'string' ? memberId : null;
}

/** `target_value` as the requester picked it, without the hold. */
export function readAdhocTargetOnly(
  targetValue: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(targetValue).filter(([key]) => key !== HOLD_KEY),
  );
}
