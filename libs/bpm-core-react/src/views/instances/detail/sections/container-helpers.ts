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
  SignatureRecord,
  TaskDecisionRecord,
  TaskRecord,
  listTaskDecisionsByTaskIds,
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
          directive.heldMemberId ?? null,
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

/**
 * The profiles of signers the timeline did not name (a delegate's signature,
 * older data). The signatures are read alongside the timeline's names, so
 * these are looked up after both are in.
 */
export async function readMissingSignerProfiles(
  signatures: readonly Pick<SignatureRecord, 'signerMemberId'>[],
  knownProfiles: readonly MemberProfileRecord[],
): Promise<readonly MemberProfileRecord[]> {
  const knownIds = new Set(knownProfiles.map((profile) => profile.memberId));
  const missingIds = [
    ...new Set(signatures.map((signature) => signature.signerMemberId)),
  ].filter((memberId) => isPresentText(memberId) && !knownIds.has(memberId));

  if (missingIds.length === 0) {
    return [];
  }

  try {
    return await resolveMemberProfiles(missingIds);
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
  return listTaskDecisionsByTaskIds(tasks.map((task) => task.id));
}
