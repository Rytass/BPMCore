import { resolveMembers } from '@rytass/bpm-core-client';
import type { DelegationRuleRecord } from '@rytass/bpm-core-client/workflow';
import { resolveDelegationMemberProfiles } from './delegation-member-profiles';

jest.mock('@rytass/bpm-core-client', () => ({ resolveMembers: jest.fn() }));

const resolveMembersMock = jest.mocked(resolveMembers);

function rule(
  principalMemberId: string,
  agentMemberId: string,
): DelegationRuleRecord {
  return { agentMemberId, principalMemberId } as DelegationRuleRecord;
}

describe('resolveDelegationMemberProfiles', () => {
  beforeEach((): void => {
    resolveMembersMock.mockReset();
  });

  it('asks once for the members on the listed rules, without repeats', async () => {
    const profiles = [{ email: null, memberId: 'a', name: '林' }];

    resolveMembersMock.mockResolvedValue(profiles as never);

    await expect(
      resolveDelegationMemberProfiles([rule('a', 'b'), rule('a', 'c')]),
    ).resolves.toBe(profiles);
    expect(resolveMembersMock).toHaveBeenCalledTimes(1);
    expect(resolveMembersMock).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('asks for nobody when the list is empty', async () => {
    await expect(resolveDelegationMemberProfiles([])).resolves.toEqual([]);
    expect(resolveMembersMock).not.toHaveBeenCalled();
  });
});
