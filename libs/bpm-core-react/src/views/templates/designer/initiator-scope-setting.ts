import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';

/** What the checkbox shows: a definition without the key reads as off. */
export function readScopeManagersToInitiatorPolicyOrgUnits(
  definition: Pick<
    WorkflowDefinition,
    'scopeManagersToInitiatorPolicyOrgUnits'
  >,
): boolean {
  return definition.scopeManagersToInitiatorPolicyOrgUnits === true;
}

/**
 * The definition with the setting changed. Off is dropped rather than stored,
 * so a definition that never used it stays byte-identical.
 */
export function withScopeManagersToInitiatorPolicyOrgUnits(
  definition: WorkflowDefinition,
  enabled: boolean,
): WorkflowDefinition {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { scopeManagersToInitiatorPolicyOrgUnits: _dropped, ...rest } =
    definition;

  return enabled
    ? { ...rest, scopeManagersToInitiatorPolicyOrgUnits: true }
    : rest;
}
