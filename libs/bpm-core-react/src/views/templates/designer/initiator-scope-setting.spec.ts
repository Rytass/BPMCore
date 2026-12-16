import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import {
  readScopeManagersToInitiatorPolicyOrgUnits,
  withScopeManagersToInitiatorPolicyOrgUnits,
} from './initiator-scope-setting';

const DEFINITION: WorkflowDefinition = {
  edges: [],
  meta: { schemaVersion: 1 },
  nodes: [],
};

describe('initiator scope setting', (): void => {
  it('reads an absent key and false as off, true as on', (): void => {
    expect(readScopeManagersToInitiatorPolicyOrgUnits(DEFINITION)).toBe(false);
    expect(
      readScopeManagersToInitiatorPolicyOrgUnits({
        scopeManagersToInitiatorPolicyOrgUnits: false,
      }),
    ).toBe(false);
    expect(
      readScopeManagersToInitiatorPolicyOrgUnits({
        scopeManagersToInitiatorPolicyOrgUnits: true,
      }),
    ).toBe(true);
  });

  it('stores on, and drops the key when turned off', (): void => {
    const on = withScopeManagersToInitiatorPolicyOrgUnits(DEFINITION, true);

    expect(on.scopeManagersToInitiatorPolicyOrgUnits).toBe(true);
    expect(withScopeManagersToInitiatorPolicyOrgUnits(on, false)).toEqual(
      DEFINITION,
    );
  });
});
