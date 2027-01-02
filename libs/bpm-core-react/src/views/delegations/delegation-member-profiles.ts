import { resolveMembers } from '@rytass/bpm-core-client';
import type {
  DelegationRuleRecord,
  MemberProfileRecord,
} from '@rytass/bpm-core-client/workflow';
import { resolveMemberProfilesPerIdOnFailure } from '../../lib/member-profile-resolution';

/**
 * Profiles of the members the listed rules name. A member search cannot serve
 * as the name table: hosts cap it, and it changes with what the user types.
 * Members that cannot be resolved are left out and show as their id.
 */
export async function resolveDelegationMemberProfiles(
  rules: readonly DelegationRuleRecord[],
): Promise<readonly MemberProfileRecord[]> {
  const memberIds = Array.from(
    new Set(
      rules.flatMap((rule) => [rule.principalMemberId, rule.agentMemberId]),
    ),
  );

  return memberIds.length === 0
    ? []
    : (await resolveMemberProfilesPerIdOnFailure(memberIds, resolveMembers))
        .profiles;
}
