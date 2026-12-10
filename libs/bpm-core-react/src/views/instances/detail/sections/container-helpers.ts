/**
 * Helper functions used by InstanceDetailView (the container) that do not
 * belong in any individual section component.
 */

import {
  ActivityLogRecord,
  AdhocDirectiveRecord,
  ApprovalInstanceRecord,
  AttachmentRecord,
  MemberProfileRecord,
  TaskDecisionRecord,
  TaskRecord,
  listTaskDecisions,
  resolveMemberProfiles,
} from '@rytass/bpm-core-client/workflow';
import {
  isPresentText,
  readActivityImpersonatorMemberId,
  readDelegationChain as _readDelegationChain,
  readSequentialActivityPayloadMemberIds,
} from './shared';

// Re-export shared helpers needed by the container
export {
  readActingTask,
  readErrorMessage,
  readInstanceStateLabel,
  readNodeRuntimeState,
} from './shared';

export async function readMemberProfilesForTimeline({
  activityLogs,
  adhocDirectives = [],
  attachments = [],
  instance,
  tasks,
}: {
  readonly activityLogs: readonly ActivityLogRecord[];
  readonly adhocDirectives?: readonly AdhocDirectiveRecord[];
  /** Their uploaders are named in the supplement attachments table. */
  readonly attachments?: readonly Pick<AttachmentRecord, 'uploaderMemberId'>[];
  readonly instance?: Pick<
    ApprovalInstanceRecord,
    'initiatorMemberId' | 'submittedByMemberId'
  >;
  readonly tasks: readonly TaskRecord[];
}): Promise<readonly MemberProfileRecord[]> {
  const memberIds = [
    ...new Set(
      [
        // The applicant and whoever filed on their behalf are named in the
        // page header even when the timeline does not mention them.
        instance?.initiatorMemberId ?? null,
        instance?.submittedByMemberId ?? null,
        ...activityLogs.map((activityLog) => activityLog.actorMemberId),
        // Named next to the actor when someone else acted as them.
        ...activityLogs.map(readActivityImpersonatorMemberId),
        ...attachments.map((attachment) => attachment.uploaderMemberId),
        ...activityLogs.flatMap(readSequentialActivityPayloadMemberIds),
        ...tasks.map((task) => task.assigneeMemberId),
        ...tasks.map((task) => task.originalAssigneeMemberId),
        ...tasks.flatMap((task) => task.candidateMemberIds),
        ...tasks.flatMap((task) =>
          _readDelegationChain(task.delegationChainJson).flatMap((step) => [
            step.from,
            step.to,
          ]),
        ),
        ...adhocDirectives.flatMap((directive) => [
          directive.createdByMemberId,
          ...readAdhocDirectiveTargetMemberIds(directive.targetValueJson),
        ]),
      ].filter(isPresentText),
    ),
  ];

  try {
    return await resolveMemberProfiles(memberIds);
  } catch {
    return [];
  }
}

function readAdhocDirectiveTargetMemberIds(
  targetValueJson: string,
): readonly string[] {
  try {
    const value = JSON.parse(targetValueJson) as {
      readonly memberIds?: readonly unknown[];
    };

    return (value.memberIds ?? []).filter(
      (memberId): memberId is string => typeof memberId === 'string',
    );
  } catch {
    return [];
  }
}

export async function readTaskDecisionsForTasks(
  tasks: readonly TaskRecord[],
): Promise<readonly TaskDecisionRecord[]> {
  const decisionLists = await Promise.all(
    tasks.map((task) => listTaskDecisions(task.id)),
  );

  return decisionLists.flat();
}
