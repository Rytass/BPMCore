import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';

/** What the switch shows: a definition without the key reads as off. */
export function readAllowInitiatorRecall(
  definition: Pick<WorkflowDefinition, 'allowInitiatorRecall'>,
): boolean {
  return definition.allowInitiatorRecall === true;
}

/**
 * The definition with the switch set. Off is dropped rather than stored, so a
 * definition that never used the feature stays byte-identical.
 */
export function withAllowInitiatorRecall(
  definition: WorkflowDefinition,
  allowed: boolean,
): WorkflowDefinition {
  const withoutSetting: WorkflowDefinition = Object.fromEntries(
    Object.entries(definition).filter(
      ([key]): boolean => key !== 'allowInitiatorRecall',
    ),
  ) as unknown as WorkflowDefinition;

  return allowed
    ? { ...withoutSetting, allowInitiatorRecall: true }
    : withoutSetting;
}
