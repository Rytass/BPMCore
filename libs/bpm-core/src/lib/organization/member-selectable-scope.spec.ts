import type { MemberSelectableSourceType } from '@rytass/bpm-core-shared/form';
import { EntityManager, FindOperator } from 'typeorm';
import * as organization from './index';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import {
  readLiveOrgUnitSubtreeIds,
  readMemberSelectableScopeMemberIds,
} from './member-selectable-scope';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import { ManagerResolutionScopeTypeEnum } from './organization.enums';

/**
 * Not run against Postgres: the rows are held in memory and the repository
 * answers `find` by reading the `where` the production code builds (plain
 * equality, `In` and `IsNull`). The rules themselves (effective dates, the
 * subtree, soft-deleted units, which manager resolutions count) live in the
 * code under test, not in the query.
 */
type Row = Readonly<Record<string, unknown>>;

function matchesWhere(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, expected]): boolean => {
    const actual = row[key];

    if (expected instanceof FindOperator) {
      if (expected.type === 'in') {
        return (expected.value as readonly unknown[]).includes(actual);
      }

      if (expected.type === 'isNull') {
        return actual === null || actual === undefined;
      }

      throw new Error(`Unsupported operator ${expected.type}`);
    }

    return actual === expected;
  });
}

function createManager(tables: {
  readonly managerResolutions: readonly Row[];
  readonly memberships: readonly Row[];
  readonly orgUnits: readonly Row[];
}): EntityManager {
  const rowsByEntity = new Map<unknown, readonly Row[]>([
    [ManagerResolutionEntity, tables.managerResolutions],
    [MembershipEntity, tables.memberships],
    [OrgUnitEntity, tables.orgUnits],
  ]);

  return {
    getRepository: (entity: unknown): unknown => ({
      find: ({ where }: { readonly where: Row }): Promise<readonly Row[]> =>
        Promise.resolve(
          (rowsByEntity.get(entity) ?? []).filter((row) =>
            matchesWhere(row, where),
          ),
        ),
    }),
  } as unknown as EntityManager;
}

const TODAY = '2026-12-14';
const ALL: readonly MemberSelectableSourceType[] = [
  'SELF',
  'OWN_ORG_UNITS',
  'MANAGED_ORG_UNITS',
  'DIRECT_REPORTS',
];

const orgUnits: readonly Row[] = [
  { deletedAt: null, id: 'root', path: 'org' },
  { deletedAt: null, id: 'sales', path: 'org.sales' },
  { deletedAt: null, id: 'sales-north', path: 'org.sales.north' },
  { deletedAt: null, id: 'sales-north-a', path: 'org.sales.north.a' },
  { deletedAt: null, id: 'ops', path: 'org.ops' },
  { deletedAt: null, id: 'ops-plant', path: 'org.ops.plant' },
  { deletedAt: null, id: 'it', path: 'org.it' },
  { deletedAt: new Date('2026-01-01'), id: 'gone', path: 'org.gone' },
  { deletedAt: null, id: 'gone-child', path: 'org.gone.child' },
  // A sibling whose path starts like `org.sales` without being below it.
  { deletedAt: null, id: 'salesforce', path: 'org.salesforce' },
];

function membership(
  memberId: string,
  orgUnitId: string,
  effectiveFrom = '2026-01-01',
  effectiveTo: string | null = null,
): Row {
  return { effectiveFrom, effectiveTo, memberId, orgUnitId };
}

function resolution(
  scopeType: ManagerResolutionScopeTypeEnum,
  scopeId: string,
  managerMemberId: string,
  effectiveFrom = '2026-01-01',
  effectiveTo: string | null = null,
): Row {
  return { effectiveFrom, effectiveTo, managerMemberId, scopeId, scopeType };
}

const memberships: readonly Row[] = [
  membership('filler', 'sales'),
  // An ended membership of the filler does not open its old unit.
  membership('filler', 'it', '2025-01-01', '2026-06-30'),
  membership('sales-peer', 'sales'),
  membership('north-rep', 'sales-north'),
  membership('north-a-rep', 'sales-north-a'),
  membership('sales-expired', 'sales', '2025-01-01', '2026-12-13'),
  membership('sales-ends-today', 'sales', '2025-01-01', TODAY),
  membership('sales-future', 'sales', '2026-12-15'),
  membership('sales-starts-today', 'sales', TODAY),
  membership('ops-rep', 'ops'),
  membership('plant-rep', 'ops-plant'),
  membership('it-rep', 'it'),
  membership('gone-child-rep', 'gone-child'),
  membership('salesforce-rep', 'salesforce'),
  membership('root-rep', 'root'),
];

const managerResolutions: readonly Row[] = [
  resolution(ManagerResolutionScopeTypeEnum.ORG_UNIT, 'ops', 'filler'),
  resolution(ManagerResolutionScopeTypeEnum.MEMBER, 'report', 'filler'),
  // Ended and not yet started rules do not count.
  resolution(
    ManagerResolutionScopeTypeEnum.MEMBER,
    'old-report',
    'filler',
    '2025-01-01',
    '2026-12-13',
  ),
  resolution(
    ManagerResolutionScopeTypeEnum.ORG_UNIT,
    'it',
    'filler',
    '2026-12-15',
  ),
  // A position rule names no group of people.
  resolution(ManagerResolutionScopeTypeEnum.POSITION, 'pos-1', 'filler'),
  // A unit managed by the filler that has been soft-deleted: its live child
  // stays out.
  resolution(ManagerResolutionScopeTypeEnum.ORG_UNIT, 'gone', 'filler'),
  // Someone else's rule.
  resolution(ManagerResolutionScopeTypeEnum.MEMBER, 'other-report', 'boss'),
];

const manager = createManager({ managerResolutions, memberships, orgUnits });

async function readScope(
  sourceTypes: readonly MemberSelectableSourceType[],
  fillerMemberId = 'filler',
): Promise<readonly string[]> {
  return [
    ...(await readMemberSelectableScopeMemberIds(manager, {
      fillerMemberId,
      sourceTypes,
      today: TODAY,
    })),
  ].sort();
}

describe('readMemberSelectableScopeMemberIds', (): void => {
  it('reads SELF as the filler only', async (): Promise<void> => {
    await expect(readScope(['SELF'])).resolves.toEqual(['filler']);
  });

  it('reads OWN_ORG_UNITS as the effective members of the filler units and every unit below', async (): Promise<void> => {
    await expect(readScope(['OWN_ORG_UNITS'])).resolves.toEqual([
      'filler',
      'north-a-rep',
      'north-rep',
      'sales-ends-today',
      'sales-peer',
      'sales-starts-today',
    ]);
  });

  it('reads MANAGED_ORG_UNITS as the subtree of every unit the filler manages today', async (): Promise<void> => {
    // `it` starts tomorrow and `gone` is soft-deleted; the position rule
    // counts for nothing.
    await expect(readScope(['MANAGED_ORG_UNITS'])).resolves.toEqual([
      'ops-rep',
      'plant-rep',
    ]);
  });

  it('reads DIRECT_REPORTS as the members the filler manages today', async (): Promise<void> => {
    await expect(readScope(['DIRECT_REPORTS'])).resolves.toEqual(['report']);
  });

  it('unions the sources', async (): Promise<void> => {
    const scope = await readScope(ALL);

    expect(scope).toEqual([
      'filler',
      'north-a-rep',
      'north-rep',
      'ops-rep',
      'plant-rep',
      'report',
      'sales-ends-today',
      'sales-peer',
      'sales-starts-today',
    ]);
    // Other units, ended or not yet started memberships, a soft-deleted unit's
    // child, a path sibling and another manager's report stay out.
    [
      'it-rep',
      'sales-expired',
      'sales-future',
      'gone-child-rep',
      'salesforce-rep',
      'root-rep',
      'old-report',
      'other-report',
      'pos-1',
    ].forEach((memberId): void => {
      expect(scope).not.toContain(memberId);
    });
  });

  it('reads nobody but the filler for a member without memberships or rules', async (): Promise<void> => {
    await expect(readScope(ALL, 'stranger')).resolves.toEqual(['stranger']);
  });

  it('reads nobody for no source and for a type without a reader', async (): Promise<void> => {
    await expect(readScope([])).resolves.toEqual([]);
    await expect(
      readScope(['HOST_PROVIDED' as MemberSelectableSourceType]),
    ).resolves.toEqual([]);
  });

  it('does not open a unit the filler belonged to when that unit is soft-deleted', async (): Promise<void> => {
    const deletedOwnUnit = createManager({
      managerResolutions: [],
      memberships: [
        membership('filler', 'gone'),
        membership('gone-child-rep', 'gone-child'),
      ],
      orgUnits,
    });

    await expect(
      readMemberSelectableScopeMemberIds(deletedOwnUnit, {
        fillerMemberId: 'filler',
        sourceTypes: ['OWN_ORG_UNITS'],
        today: TODAY,
      }),
    ).resolves.toEqual(new Set());
  });
});

describe('readLiveOrgUnitSubtreeIds', (): void => {
  it('takes a unit and every unit below it, not a path sibling', (): void => {
    expect(
      readLiveOrgUnitSubtreeIds(
        ['sales'],
        orgUnits
          .filter((unit): boolean => unit['deletedAt'] === null)
          .map((unit) => ({
            id: String(unit['id']),
            path: String(unit['path']),
          })),
      ),
    ).toEqual(['sales', 'sales-north', 'sales-north-a']);
  });
});

describe('the organization barrel', (): void => {
  // A host that publishes its own `searchMembers` has no other way to compute
  // who a member field allows, so the package index has to carry it.
  it('exports readMemberSelectableScopeMemberIds for such a host', (): void => {
    expect(organization.readMemberSelectableScopeMemberIds).toBe(
      readMemberSelectableScopeMemberIds,
    );
  });
});
