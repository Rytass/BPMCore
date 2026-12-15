import { readInitiatorOrgUnitScopeLabel } from './initiator-org-unit-scope';

describe('readInitiatorOrgUnitScopeLabel', (): void => {
  const names = new Map([
    ['unit-a', 'A 公司'],
    ['unit-b', 'B 公司'],
  ]);

  it.each([[null], [undefined], [[]]])(
    'shows nothing for a case without a scope (%j)',
    (scopeIds): void => {
      expect(readInitiatorOrgUnitScopeLabel(scopeIds, names)).toBeNull();
    },
  );

  it('names every unit of the scope, in the order submitted', (): void => {
    expect(readInitiatorOrgUnitScopeLabel(['unit-b', 'unit-a'], names)).toBe(
      '歸屬範圍：B 公司、A 公司',
    );
  });

  it('shows a unit without a name as 未知組織, never as its id', (): void => {
    expect(readInitiatorOrgUnitScopeLabel(['unit-b', 'unit-x'], names)).toBe(
      '歸屬範圍：B 公司、未知組織',
    );
  });
});
