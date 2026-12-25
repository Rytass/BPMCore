import { ModuleRef } from '@nestjs/core';
import { UnknownElementException } from '@nestjs/core/errors/exceptions/unknown-element.exception.js';
import { DataSource, FindOperator, Repository } from 'typeorm';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { IdentityService } from '../identity/identity.service';
import { MemberMetadataCacheEntity } from '../identity/member-metadata-cache.entity';
import { stubMemberCacheWrites } from '../testing/member-cache-writes.jest';
import { BPMMemberResolver } from '../identity/member-resolver.interface';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import { OrganizationDirectoryQueries } from './organization-directory.queries';
import { OrganizationQueries } from './organization.queries';
import { OrganizationService } from './organization.service';
import { PositionEntity } from './position.entity';

const createMember = (memberId: string, name: string): MemberMetadata => ({
  customFields: {},
  email: `${name.toLowerCase()}@example.com`,
  memberId,
  name,
});

// `member-4` is deliberately missing: the directory no longer knows them.
const DIRECTORY: ReadonlyMap<string, MemberMetadata> = new Map(
  [
    createMember('member-1', 'Alice'),
    createMember('member-2', 'Bob'),
    createMember('member-3', 'Alina'),
    createMember('member-5', 'Dave'),
  ].map((member): readonly [string, MemberMetadata] => [
    member.memberId,
    member,
  ]),
);

const createMembership = (
  id: string,
  memberId: string,
  orgUnitId: string,
  positionId: string,
  effectiveTo: string | null = null,
): MembershipEntity =>
  ({
    effectiveFrom: '2020-01-01',
    effectiveTo,
    id,
    memberId,
    orgUnitId,
    positionId,
  }) as MembershipEntity;

const MEMBERSHIPS: readonly MembershipEntity[] = [
  createMembership('m-1', 'member-1', 'unit-1', 'position-1'),
  createMembership('m-2', 'member-1', 'unit-2', 'position-2'),
  createMembership('m-3', 'member-2', 'unit-1', 'position-1'),
  createMembership('m-4', 'member-3', 'unit-1', 'position-1'),
  createMembership('m-5', 'member-3', 'unit-1', 'position-1', '2020-12-31'),
  createMembership('m-6', 'member-4', 'unit-2', 'position-1'),
  createMembership('m-7', 'member-5', 'unit-2', 'position-2'),
];

/** Reads the `where` shapes the service hands the repository. */
function matchesWhere(
  row: MembershipEntity,
  where: Readonly<Record<string, unknown>>,
): boolean {
  return Object.entries(where).every(([key, expected]): boolean => {
    const actual = row[key as keyof MembershipEntity] as string | null;

    if (!(expected instanceof FindOperator)) {
      return actual === expected;
    }

    switch (expected.type) {
      case 'in':
        return (expected.value as unknown as readonly string[]).includes(
          actual ?? '',
        );
      case 'isNull':
        return actual === null;
      case 'lessThanOrEqual':
        return actual !== null && actual <= String(expected.value);
      case 'moreThanOrEqual':
        return actual !== null && actual >= String(expected.value);
      default:
        throw new Error(`unexpected operator ${expected.type}`);
    }
  });
}

interface FindOptions {
  readonly skip?: number;
  readonly take?: number;
  readonly where:
    | Readonly<Record<string, unknown>>
    | readonly Readonly<Record<string, unknown>>[];
}

function selectRows({ where }: FindOptions): readonly MembershipEntity[] {
  const alternatives = Array.isArray(where) ? where : [where];

  return MEMBERSHIPS.filter((row): boolean =>
    alternatives.some((alternative): boolean => matchesWhere(row, alternative)),
  );
}

function createHarness({
  identity = true,
}: { readonly identity?: boolean } = {}): {
  readonly count: jest.Mock;
  readonly find: jest.Mock;
  readonly resolveMany: jest.Mock;
  readonly search: jest.Mock;
  readonly service: OrganizationService;
} {
  const find = jest.fn(
    async (options: FindOptions): Promise<readonly MembershipEntity[]> => {
      const rows = selectRows(options);
      const skip = options.skip ?? 0;

      return rows.slice(skip, options.take ? skip + options.take : undefined);
    },
  );
  const count = jest.fn(
    async (options: FindOptions): Promise<number> => selectRows(options).length,
  );
  const resolveMany = jest.fn(
    async (
      memberIds: readonly string[],
    ): Promise<ReadonlyMap<string, MemberMetadata>> =>
      new Map(
        memberIds.flatMap((memberId): [string, MemberMetadata][] => {
          const member = DIRECTORY.get(memberId);

          return member ? [[memberId, member]] : [];
        }),
      ),
  );
  // The host alone knows employee numbers.
  const search = jest.fn(
    async (searchText: string): Promise<readonly MemberMetadata[]> =>
      searchText === 'E-005' ? [createMember('member-5', 'Dave')] : [],
  );
  const resolver = {
    // Alina has left, and the picker would not offer her.
    resolveInactive: async (): Promise<readonly MemberMetadata[]> => [
      createMember('member-3', 'Alina'),
    ],
    resolveMany,
    resolveSelectable: async (): Promise<readonly string[]> => [],
    search,
  } as unknown as BPMMemberResolver;
  const identityService = new IdentityService(
    {
      find: async (): Promise<readonly MemberMetadataCacheEntity[]> => [],
      createQueryBuilder: stubMemberCacheWrites(),
    } as unknown as Repository<MemberMetadataCacheEntity>,
    resolver,
  );
  const moduleRef = {
    get: (): IdentityService => {
      if (!identity) {
        throw new UnknownElementException('IdentityService');
      }

      return identityService;
    },
  } as unknown as ModuleRef;
  const service = new OrganizationService(
    {} as DataSource,
    {} as Repository<OrgUnitEntity>,
    {} as Repository<PositionEntity>,
    { count, find } as unknown as Repository<MembershipEntity>,
    {} as Repository<ManagerResolutionEntity>,
    undefined,
    moduleRef,
  );

  return { count, find, resolveMany, search, service };
}

const readIds = (rows: readonly MembershipEntity[]): readonly string[] =>
  rows.map((row): string => row.id);

describe('OrganizationService membership search', () => {
  it.each([undefined, null, '', '   '])(
    'leaves the list and the count as they were for %p',
    async (searchText): Promise<void> => {
      const { count, find, resolveMany, search, service } = createHarness();

      await expect(
        service.listMemberships({ searchText }),
      ).resolves.toHaveLength(MEMBERSHIPS.length);
      await expect(service.countMemberships({ searchText })).resolves.toBe(
        MEMBERSHIPS.length,
      );
      expect(find).toHaveBeenCalledTimes(1);
      expect(find.mock.calls[0][0].where).toEqual({});
      expect(count).toHaveBeenCalledWith({ where: {} });
      expect(resolveMany).not.toHaveBeenCalled();
      expect(search).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      'part of a name, whatever its case',
      ' ALI ',
      ['m-1', 'm-2', 'm-4', 'm-5'],
    ],
    ['part of an email', 'bob@', ['m-3']],
    ['an employee number only the host search knows', 'E-005', ['m-7']],
    ['the id of a member the directory lost', 'member-4', ['m-6']],
    ['a deactivated member the picker leaves out', 'alina', ['m-4', 'm-5']],
  ])('finds %s', async (_case, searchText, expected): Promise<void> => {
    const { service } = createHarness();

    expect(readIds(await service.listMemberships({ searchText }))).toEqual(
      expected,
    );
    await expect(service.countMemberships({ searchText })).resolves.toBe(
      expected.length,
    );
  });

  it('combines with the unit, position and status filters, and pages', async (): Promise<void> => {
    const { service } = createHarness();
    const filter = {
      activeOnly: true,
      orgUnitId: 'unit-1',
      positionId: 'position-1',
      searchText: 'ali',
    };

    expect(readIds(await service.listMemberships(filter))).toEqual([
      'm-1',
      'm-4',
    ]);
    expect(
      readIds(
        await service.listMemberships({ ...filter, page: 2, pageSize: 1 }),
      ),
    ).toEqual(['m-4']);
    await expect(service.countMemberships(filter)).resolves.toBe(2);
  });

  it('stays within a given member', async (): Promise<void> => {
    const { service } = createHarness();

    await expect(
      service.countMemberships({ memberId: 'member-2', searchText: 'ali' }),
    ).resolves.toBe(0);
  });

  it('answers nothing without reading the memberships again when nobody matches', async (): Promise<void> => {
    const { count, find, service } = createHarness();

    await expect(
      service.listMemberships({ searchText: 'nobody' }),
    ).resolves.toEqual([]);
    await expect(
      service.countMemberships({ searchText: 'nobody' }),
    ).resolves.toBe(0);
    // Only the two reads of who holds a membership at all.
    expect(find).toHaveBeenCalledTimes(2);
    expect(count).not.toHaveBeenCalled();
  });

  it('resolves the members once for a list and a count running together', async (): Promise<void> => {
    const { resolveMany, search, service } = createHarness();

    await Promise.all([
      service.listMemberships({ searchText: 'ali' }),
      service.countMemberships({ searchText: 'ali' }),
    ]);

    expect(resolveMany).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledTimes(1);

    await service.countMemberships({ searchText: 'ali' });

    expect(search).toHaveBeenCalledTimes(2);
  });

  it('resolves the members once for two search texts running together', async (): Promise<void> => {
    const { find, resolveMany, service } = createHarness();

    const [first, second] = await Promise.all([
      service.listMemberships({ searchText: 'ali' }),
      service.listMemberships({ searchText: 'bob' }),
    ]);

    expect(readIds(first)).toEqual(['m-1', 'm-2', 'm-4', 'm-5']);
    expect(readIds(second)).toEqual(['m-3']);
    expect(resolveMany).toHaveBeenCalledTimes(1);
    // One read of who holds a membership, then one list per search.
    expect(find).toHaveBeenCalledTimes(3);
    expect(find.mock.calls[0][0]).toMatchObject({
      order: { memberId: 'ASC' },
    });
  });

  it.each([
    ['looking the members up', 'resolveMany'],
    ['the host search', 'search'],
  ] as const)(
    'reads again after %s failed',
    async (_case, failing): Promise<void> => {
      const harness = createHarness();

      harness[failing].mockRejectedValueOnce(new Error('directory is down'));

      await expect(
        harness.service.countMemberships({ searchText: 'ali' }),
      ).rejects.toThrow('directory is down');
      await expect(
        harness.service.countMemberships({ searchText: 'ali' }),
      ).resolves.toBe(4);
    },
  );

  it('matches the member id alone without the identity module', async (): Promise<void> => {
    const { search, service } = createHarness({ identity: false });

    await expect(
      service.countMemberships({ searchText: 'MEMBER-2' }),
    ).resolves.toBe(1);
    await expect(
      service.countMemberships({ searchText: 'alice' }),
    ).resolves.toBe(0);
    expect(search).not.toHaveBeenCalled();
  });

  it('takes searchText from both GraphQL queries', async (): Promise<void> => {
    const { service } = createHarness();
    const rows = await new OrganizationDirectoryQueries(service).memberships(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'bob',
    );

    expect(readIds(rows)).toEqual(['m-3']);
    await expect(
      new OrganizationQueries(service).membershipCount(
        undefined,
        undefined,
        undefined,
        undefined,
        'bob',
      ),
    ).resolves.toBe(1);
  });
});
