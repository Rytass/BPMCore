import { readInitiatorPolicyOrgUnitIds } from './initiator-policy-org-units';

const A = '00000000-0000-4000-8000-00000000a000';
const B = '00000000-0000-4000-8000-00000000b000';

describe('readInitiatorPolicyOrgUnitIds', (): void => {
  it('reads one organisation', (): void => {
    expect(
      readInitiatorPolicyOrgUnitIds(`("${A}" in subject.orgUnitIds)`),
    ).toEqual([A]);
  });

  it('reads several organisations once each, lower-cased', (): void => {
    expect(
      readInitiatorPolicyOrgUnitIds(
        `("${A}" in subject.orgUnitIds || "${B.toUpperCase()}" in subject.orgUnitIds || "${A}" in subject.orgUnitIds)`,
      ),
    ).toEqual([A, B]);
  });

  it('reads the organisation of an organisation-and-position policy', (): void => {
    expect(
      readInitiatorPolicyOrgUnitIds(
        `("${A}" in subject.orgUnitIds) && "p-1" in subject.positionIds`,
      ),
    ).toEqual([A]);
  });

  it.each([
    [null],
    [undefined],
    [''],
    [`"${A}" in subject.orgUnitIds || subject.isAdmin`],
    [`("${A}" in subject.orgUnitIds) || "p" in subject.positionIds`],
    [`!("${A}" in subject.orgUnitIds)`],
    ['"p" in subject.positionIds'],
    ['("org-a" in subject.orgUnitIds)'],
  ])('reads nothing from %s', (value): void => {
    expect(readInitiatorPolicyOrgUnitIds(value)).toEqual([]);
  });
});
