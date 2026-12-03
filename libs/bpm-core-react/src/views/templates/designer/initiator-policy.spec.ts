import type { OrgUnitRecord } from '@rytass/bpm-core-client/organization';
import {
  readInitiatorPolicyCel,
  readInitiatorPolicyDraft,
  readInitiatorPolicyIssue,
  readInitiatorPolicySummary,
  readInitiatorPolicyUiDraft,
  type InitiatorPolicyDraft,
} from './initiator-policy';

function org(id: string, path: string, name = id): OrgUnitRecord {
  return {
    code: id,
    createdAt: '',
    deletedAt: null,
    id,
    name,
    parentId: null,
    path,
    type: 'DEPARTMENT',
    updatedAt: '',
  } as OrgUnitRecord;
}

// hq
// ├─ mgmt
// │  └─ mgmt-hr
// └─ sales
const ORGS: readonly OrgUnitRecord[] = [
  org('hq', 'hq'),
  org('mgmt', 'hq.mgmt', '管理部'),
  org('mgmt-hr', 'hq.mgmt.hr', '人資組'),
  org('sales', 'hq.sales', '業務部'),
];

function orgDraft(
  orgUnitIds: readonly string[],
  includeDescendants: boolean,
): InitiatorPolicyDraft {
  return { includeDescendants, mode: 'ORG_UNIT', orgUnitIds, value: '' };
}

describe('readInitiatorPolicyCel', () => {
  it('is null for everyone and for an unfinished draft', () => {
    expect(
      readInitiatorPolicyCel({ mode: 'ALL', orgUnitIds: [], value: '' }, ORGS),
    ).toBeNull();
    expect(readInitiatorPolicyCel(orgDraft([], true), ORGS)).toBeNull();
    expect(
      readInitiatorPolicyCel(
        { mode: 'ORG_UNIT_POSITION', orgUnitIds: ['mgmt'], value: '' },
        ORGS,
      ),
    ).toBeNull();
  });

  it('keeps the single-organization text the old designer wrote', () => {
    expect(readInitiatorPolicyCel(orgDraft(['sales'], false), ORGS)).toBe(
      '("sales" in subject.orgUnitIds)',
    );
  });

  it('ORs several organizations inside one pair of parentheses', () => {
    expect(
      readInitiatorPolicyCel(orgDraft(['mgmt', 'sales'], false), ORGS),
    ).toBe('("mgmt" in subject.orgUnitIds || "sales" in subject.orgUnitIds)');
  });

  it('expands each organization to its subtree without duplicates', () => {
    expect(
      readInitiatorPolicyCel(
        orgDraft(['mgmt', 'mgmt-hr', 'sales'], true),
        ORGS,
      ),
    ).toBe(
      '("mgmt" in subject.orgUnitIds || "mgmt-hr" in subject.orgUnitIds || "sales" in subject.orgUnitIds)',
    );
  });

  it('ANDs the position after the organizations', () => {
    expect(
      readInitiatorPolicyCel(
        {
          includeDescendants: false,
          mode: 'ORG_UNIT_POSITION',
          orgUnitIds: ['mgmt'],
          positionId: 'chief',
          value: '',
        },
        ORGS,
      ),
    ).toBe('("mgmt" in subject.orgUnitIds) && "chief" in subject.positionIds');
  });
});

describe('readInitiatorPolicyDraft', () => {
  it('reads an empty expression as everyone', () => {
    expect(readInitiatorPolicyDraft(null).mode).toBe('ALL');
    expect(readInitiatorPolicyDraft('  ').mode).toBe('ALL');
  });

  it('reads a legacy single-organization expression', () => {
    expect(
      readInitiatorPolicyDraft('("sales" in subject.orgUnitIds)', ORGS),
    ).toMatchObject({
      includeDescendants: true,
      mode: 'ORG_UNIT',
      orgUnitIds: ['sales'],
    });
  });

  it('round-trips several organizations without descendants', () => {
    const cel = readInitiatorPolicyCel(
      orgDraft(['mgmt', 'sales'], false),
      ORGS,
    );

    // mgmt has a child that is not listed, so descendants stay off.
    expect(readInitiatorPolicyDraft(cel, ORGS)).toMatchObject({
      includeDescendants: false,
      mode: 'ORG_UNIT',
      orgUnitIds: ['mgmt', 'sales'],
    });
  });

  it('recovers the picked roots when descendants are included', () => {
    const cel = readInitiatorPolicyCel(orgDraft(['mgmt', 'sales'], true), ORGS);

    expect(readInitiatorPolicyDraft(cel, ORGS)).toMatchObject({
      includeDescendants: true,
      mode: 'ORG_UNIT',
      orgUnitIds: ['mgmt', 'sales'],
    });
  });

  it('keeps the listed ids while the organization tree is not loaded', () => {
    const cel = readInitiatorPolicyCel(orgDraft(['mgmt', 'sales'], true), ORGS);

    expect(readInitiatorPolicyDraft(cel)).toMatchObject({
      includeDescendants: false,
      orgUnitIds: ['mgmt', 'mgmt-hr', 'sales'],
    });
  });

  it('reads the organization and position form', () => {
    expect(
      readInitiatorPolicyDraft(
        '("mgmt" in subject.orgUnitIds) && "chief" in subject.positionIds',
        ORGS,
      ),
    ).toMatchObject({
      mode: 'ORG_UNIT_POSITION',
      orgUnitIds: ['mgmt'],
      positionId: 'chief',
    });
  });

  it('keeps a hand-written expression as an advanced expression', () => {
    const expression =
      '!("sales" in subject.orgUnitIds) && has(initiator.customFields.vip)';

    expect(readInitiatorPolicyDraft(expression, ORGS)).toEqual({
      mode: 'CUSTOM',
      orgUnitIds: [],
      value: expression,
    });
  });
});

describe('readInitiatorPolicyUiDraft', () => {
  it('uses the stored mode unless the author switched to another card', () => {
    const cel = '("sales" in subject.orgUnitIds)';

    expect(readInitiatorPolicyUiDraft(cel, null, ORGS).mode).toBe('ORG_UNIT');
    expect(
      readInitiatorPolicyUiDraft(cel, 'ORG_UNIT_POSITION', ORGS),
    ).toMatchObject({
      mode: 'ORG_UNIT_POSITION',
      orgUnitIds: [],
    });
  });
});

describe('readInitiatorPolicyIssue', () => {
  it('asks for what is missing', () => {
    expect(readInitiatorPolicyIssue(orgDraft([], true))).toBe(
      '指定組織發起時，需要選擇組織。',
    );
    expect(
      readInitiatorPolicyIssue({
        mode: 'ORG_UNIT_POSITION',
        orgUnitIds: ['mgmt'],
        value: '',
      }),
    ).toBe('指定職位發起時，需要選擇職位。');
    expect(readInitiatorPolicyIssue(orgDraft(['mgmt'], true))).toBeNull();
  });
});

describe('readInitiatorPolicySummary', () => {
  it('lists every picked organization', () => {
    expect(
      readInitiatorPolicySummary(orgDraft(['mgmt', 'sales'], true), ORGS, []),
    ).toBe('組織：管理部 · mgmt、業務部 · sales');
  });
});
