import type {
  ActivityLogRecord,
  MemberProfileRecord,
  TaskRecord,
} from '@rytass/bpm-core-client/workflow';
import { resolveMemberProfiles } from '@rytass/bpm-core-client/workflow';

import { readMemberProfilesForTimeline } from './container-helpers';

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  listTaskDecisionsByTaskIds: jest.fn(),
  resolveMemberProfiles: jest.fn(),
}));

describe('readMemberProfilesForTimeline', () => {
  it('loads profiles for member ids that only appear in sequential payloads', async () => {
    const resolve = jest.mocked(resolveMemberProfiles);

    resolve.mockResolvedValue([] as readonly MemberProfileRecord[]);

    await readMemberProfilesForTimeline({
      activityLogs: [
        {
          actorMemberId: null,
          eventType: 'TASK_CREATED',
          payloadJson: JSON.stringify({
            sequentialCandidateMemberIds: ['member-a', 'member-b'],
          }),
        },
        {
          actorMemberId: 'member-actor',
          eventType: 'TASK_CANDIDATE_ACTIVATED',
          payloadJson: JSON.stringify({
            candidateMemberId: 'member-b',
            previousMemberId: 'member-a',
          }),
        },
      ] as unknown as readonly ActivityLogRecord[],
      tasks: [],
    });

    expect(resolve).toHaveBeenCalledTimes(1);
    expect([...(resolve.mock.calls[0][0] as readonly string[])].sort()).toEqual(
      ['member-a', 'member-actor', 'member-b'],
    );
  });

  it('loads the member who acted as a decider, so the history can name them', async () => {
    const resolve = jest.mocked(resolveMemberProfiles);

    resolve.mockClear();
    resolve.mockResolvedValue([] as readonly MemberProfileRecord[]);

    await readMemberProfilesForTimeline({
      activityLogs: [
        {
          actorMemberId: 'member-approver',
          eventType: 'TASK_DECIDED',
          payloadJson: JSON.stringify({
            action: 'APPROVED',
            impersonatorMemberId: 'member-admin',
          }),
        },
      ] as unknown as readonly ActivityLogRecord[],
      tasks: [],
    });

    expect([...(resolve.mock.calls[0][0] as readonly string[])].sort()).toEqual(
      ['member-admin', 'member-approver'],
    );
  });

  it('loads the applicant and the member who filed on their behalf for the header', async () => {
    const resolve = jest.mocked(resolveMemberProfiles);

    resolve.mockClear();
    resolve.mockResolvedValue([] as readonly MemberProfileRecord[]);

    await readMemberProfilesForTimeline({
      activityLogs: [],
      instance: {
        initiatorMemberId: 'member-applicant',
        submittedByMemberId: 'member-assistant',
      },
      tasks: [],
    });

    expect([...(resolve.mock.calls[0][0] as readonly string[])].sort()).toEqual(
      ['member-applicant', 'member-assistant'],
    );
  });

  it('loads the previous seat holder of a group-node reassignment that never reached the task delegation chain', async () => {
    const resolve = jest.mocked(resolveMemberProfiles);

    resolve.mockClear();
    resolve.mockResolvedValue([] as readonly MemberProfileRecord[]);

    await readMemberProfilesForTimeline({
      activityLogs: [
        {
          actorMemberId: 'member-admin',
          eventType: 'TASK_REASSIGNED',
          payloadJson: JSON.stringify({
            actorMemberId: 'member-admin',
            assigneeChanged: false,
            fromMemberId: 'member-old-seat',
            toMemberId: 'member-new-seat',
          }),
        },
      ] as unknown as readonly ActivityLogRecord[],
      tasks: [
        {
          assigneeMemberId: null,
          candidateMemberIds: ['member-new-seat'],
          delegationChainJson: '[]',
          originalAssigneeMemberId: null,
        },
      ] as unknown as readonly TaskRecord[],
    });

    expect([...(resolve.mock.calls[0][0] as readonly string[])].sort()).toEqual(
      ['member-admin', 'member-new-seat', 'member-old-seat'],
    );
  });
});
