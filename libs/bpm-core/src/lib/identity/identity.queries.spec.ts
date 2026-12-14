import { BadRequestException } from '@nestjs/common';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { DataSource, FindOperator } from 'typeorm';
import { MembershipEntity } from '../organization/membership.entity';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { IdentityQueries } from './identity.queries';
import { IdentityService } from './identity.service';

type Row = Readonly<Record<string, unknown>>;

/** In-memory organization rows; not Postgres (see member-selectable-scope.spec). */
function createDataSource(): DataSource {
  const rows = new Map<unknown, readonly Row[]>([
    [
      MembershipEntity,
      [
        {
          effectiveFrom: '2000-01-01',
          effectiveTo: null,
          memberId: 'me',
          orgUnitId: 'a',
        },
        {
          effectiveFrom: '2000-01-01',
          effectiveTo: null,
          memberId: 'peer',
          orgUnitId: 'a',
        },
        {
          effectiveFrom: '2000-01-01',
          effectiveTo: null,
          memberId: 'other',
          orgUnitId: 'b',
        },
      ],
    ],
    [
      OrgUnitEntity,
      [
        { deletedAt: null, id: 'a', path: 'org.a' },
        { deletedAt: null, id: 'b', path: 'org.b' },
      ],
    ],
  ]);
  const matches = (row: Row, where: Row): boolean =>
    Object.entries(where).every(([key, expected]): boolean =>
      expected instanceof FindOperator
        ? expected.type === 'in'
          ? (expected.value as readonly unknown[]).includes(row[key])
          : row[key] === null
        : row[key] === expected,
    );

  return {
    manager: {
      getRepository: (entity: unknown): unknown => ({
        find: ({ where }: { readonly where: Row }): Promise<readonly Row[]> =>
          Promise.resolve(
            (rows.get(entity) ?? []).filter((row) => matches(row, where)),
          ),
      }),
    },
  } as unknown as DataSource;
}

function metadata(memberId: string): MemberMetadata {
  return {
    customFields: {},
    email: `${memberId}@example.internal`,
    memberId,
    name: memberId,
  };
}

describe('IdentityQueries selectableMembersJson', (): void => {
  const identityService = {
    countMembers: jest.fn((): Promise<number> => Promise.resolve(99)),
    countMembersWithin: jest.fn(
      (memberIds: readonly string[]): Promise<number> =>
        Promise.resolve(memberIds.length),
    ),
    searchMembers: jest.fn((): Promise<readonly MemberMetadata[]> =>
      Promise.resolve([metadata('anyone')]),
    ),
    searchMembersWithin: jest.fn(
      (memberIds: readonly string[]): Promise<readonly MemberMetadata[]> =>
        Promise.resolve([...memberIds].sort().map(metadata)),
    ),
  };
  const queries = new IdentityQueries(
    identityService as unknown as IdentityService,
    createDataSource(),
  );
  const json = JSON.stringify({
    sources: [{ type: 'SELF' }, { type: 'OWN_ORG_UNITS' }],
  });

  it('searches the whole directory without the argument', async (): Promise<void> => {
    await expect(queries.searchMembers('', 1, 10, null, 'me')).resolves.toEqual(
      [expect.objectContaining({ memberId: 'anyone' })],
    );
    await expect(queries.memberCount('', null, 'me')).resolves.toBe(99);
  });

  it('searches and counts inside the people allowed for the signed-in member', async (): Promise<void> => {
    await expect(
      queries
        .searchMembers('', 2, 5, json, 'me')
        .then((members) => members.map((member) => member.memberId)),
    ).resolves.toEqual(['me', 'peer']);
    expect(identityService.searchMembersWithin).toHaveBeenLastCalledWith(
      expect.arrayContaining(['me', 'peer']),
      '',
      { page: 2, pageSize: 5 },
    );
    await expect(queries.memberCount('', json, 'me')).resolves.toBe(2);
  });

  it('allows nobody for unknown sources or without a signed-in member', async (): Promise<void> => {
    await expect(
      queries.searchMembers(
        '',
        null,
        null,
        '{"sources":[{"type":"HOST_PROVIDED"}]}',
        'me',
      ),
    ).resolves.toEqual([]);
    await expect(
      queries.searchMembers('', null, null, json, null),
    ).resolves.toEqual([]);
  });

  it('refuses text that is not JSON', async (): Promise<void> => {
    await expect(
      queries.searchMembers('', null, null, '{', 'me'),
    ).rejects.toThrow(BadRequestException);
  });
});
