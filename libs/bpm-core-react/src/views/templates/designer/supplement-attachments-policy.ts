import type {
  WorkflowDefinition,
  WorkflowSupplementAttachmentsPolicy,
} from '@rytass/bpm-core-shared/workflow';

/** The policy every switch off: nobody may add attachments after the case closes. */
export const EMPTY_SUPPLEMENT_ATTACHMENTS_POLICY: WorkflowSupplementAttachmentsPolicy =
  { allowApprovers: false, allowInitiator: false, positionIds: [] };

/** What the settings show: a definition without the key reads as all off. */
export function readSupplementAttachmentsPolicy(
  definition: Pick<WorkflowDefinition, 'supplementAttachments'>,
): WorkflowSupplementAttachmentsPolicy {
  return definition.supplementAttachments ?? EMPTY_SUPPLEMENT_ATTACHMENTS_POLICY;
}

/** Whether the policy lets anybody add attachments (ADR 29 §2.1). */
export function isSupplementAttachmentsPolicyActive(
  policy: WorkflowSupplementAttachmentsPolicy,
): boolean {
  return (
    policy.allowInitiator ||
    policy.allowApprovers ||
    policy.positionIds.length > 0
  );
}

/**
 * The definition with `policy` set. A policy that lets nobody in is dropped
 * rather than stored, so a definition that never used the feature stays
 * byte-identical and a published version carries no empty setting.
 */
export function withSupplementAttachmentsPolicy(
  definition: WorkflowDefinition,
  policy: WorkflowSupplementAttachmentsPolicy,
): WorkflowDefinition {
  const withoutPolicy: WorkflowDefinition = Object.fromEntries(
    Object.entries(definition).filter(
      ([key]): boolean => key !== 'supplementAttachments',
    ),
  ) as unknown as WorkflowDefinition;

  return isSupplementAttachmentsPolicyActive(policy)
    ? { ...withoutPolicy, supplementAttachments: policy }
    : withoutPolicy;
}
