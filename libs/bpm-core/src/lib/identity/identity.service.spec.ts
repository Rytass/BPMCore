import { Repository } from 'typeorm';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { IdentityService } from './identity.service';
import {
  BPMMemberBaseDirectory,
  BPMMemberBaseResolverAdapter,
  BPMMemberBaseSearchPage,
} from './member-base.adapter';
import { MemberMetadataCacheEntity } from './member-metadata-cache.entity';
import { MemberResolver } from './member-resolver.interface';

interface DirectoryMember {
  readonly email: string;
  readonly id: string;
  readonly name: string;
}

function createDirectoryMembers(count: number): readonly DirectoryMember[] {
  return Array.from({ length: count }, (_unused, index): DirectoryMember => {
    const id = `member-${String(index + 1).padStart(4, '0')}`;

    return { email: `${id}@example.internal`, id, name: id };
  });
}

function matchDirectoryMembers(
  members: readonly DirectoryMember[],
  searchText: string,
): readonly DirectoryMember[] {
  const normalized = searchText.trim().toLocaleLowerCase();

  if (!normalized) {
    return members;
  }

  return members.filter((member) =>
    [member.email, member.id, member.name].some((value) =>
      value.toLocaleLowerCase().includes(normalized),
    ),
  );
}

function createCacheRepository(): Repository<MemberMetadataCacheEntity> {
  return {
    find: jest.fn<Promise<MemberMetadataCacheEntity[]>, []>(() =>
      Promise.resolve([]),
    ),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown): Promise<unknown> => Promise.resolve(entity)),
  } as unknown as Repository<MemberMetadataCacheEntity>;
}

describe('IdentityService', () => {
  it('returns fresh cache entries without calling resolver', async (): Promise<void> => {
    const cachedMetadata: MemberMetadata = {
      customFields: {},
      email: 'cached@example.internal',
      memberId: 'member-1',
      name: 'Cached Member',
    };
    const cacheRepository = {
      findOne: jest.fn<Promise<MemberMetadataCacheEntity | null>, []>(() =>
        Promise.resolve({
          expiresAt: new Date(Date.now() + 60_000),
          fetchedAt: new Date(),
          id: 'cache-1',
          memberId: 'member-1',
          metadata: cachedMetadata,
        }),
      ),
      save: jest.fn(),
    } as unknown as Repository<MemberMetadataCacheEntity>;
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
    };
    const service = new IdentityService(cacheRepository, resolver);

    await expect(service.resolveMember('member-1')).resolves.toEqual(
      cachedMetadata,
    );
    expect(resolver.resolve).not.toHaveBeenCalled();
  });

  it('paginates member search results while keeping a full count', async (): Promise<void> => {
    const members: readonly MemberMetadata[] = [
      readMemberMetadata('member-1'),
      readMemberMetadata('member-2'),
      readMemberMetadata('member-3'),
    ];
    const cacheRepository = {
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
    } as unknown as Repository<MemberMetadataCacheEntity>;
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
      search: jest.fn<Promise<readonly MemberMetadata[]>, [string]>(() =>
        Promise.resolve(members),
      ),
    };
    const service = new IdentityService(cacheRepository, resolver);

    await expect(
      service.searchMembers('', { page: 2, pageSize: 2 }),
    ).resolves.toEqual([members[2]]);
    await expect(service.countMembers('')).resolves.toBe(3);
  });

  it('delegates real pagination and total counting to a searchMembersPaged directory', async (): Promise<void> => {
    const directoryMembers = createDirectoryMembers(1000);
    const searchMembers = jest.fn<
      Promise<readonly DirectoryMember[]>,
      [string]
    >((searchText) =>
      Promise.resolve(matchDirectoryMembers(directoryMembers, searchText)),
    );
    const searchMembersPaged = jest.fn<
      Promise<BPMMemberBaseSearchPage<DirectoryMember>>,
      [string, { readonly page: number; readonly pageSize: number }]
    >((searchText, options) => {
      const matched = matchDirectoryMembers(directoryMembers, searchText);
      const offset = (options.page - 1) * options.pageSize;

      return Promise.resolve({
        items: matched.slice(offset, offset + options.pageSize),
        total: matched.length,
      });
    });
    const directory: BPMMemberBaseDirectory<DirectoryMember> = {
      resolveMember: (memberId): Promise<DirectoryMember | null> =>
        Promise.resolve(
          directoryMembers.find((member) => member.id === memberId) ?? null,
        ),
      searchMembers,
      searchMembersPaged,
    };
    const resolver = new BPMMemberBaseResolverAdapter<DirectoryMember>(
      directory,
    );
    const service = new IdentityService(createCacheRepository(), resolver);

    const firstPage = await service.searchMembers('', {
      page: 1,
      pageSize: 50,
    });
    expect(firstPage).toHaveLength(50);
    expect(firstPage[0]?.memberId).toBe('member-0001');
    expect(firstPage[49]?.memberId).toBe('member-0050');

    const secondPage = await service.searchMembers('', {
      page: 2,
      pageSize: 50,
    });
    expect(secondPage).toHaveLength(50);
    expect(secondPage[0]?.memberId).toBe('member-0051');

    const lastPage = await service.searchMembers('', {
      page: 20,
      pageSize: 50,
    });
    expect(lastPage).toHaveLength(50);
    expect(lastPage[49]?.memberId).toBe('member-1000');

    await expect(service.countMembers('')).resolves.toBe(1000);

    // The full ~50-cap picker search must never back the listing page.
    expect(searchMembers).not.toHaveBeenCalled();
  });

  it('stays backwards-compatible when the directory only implements the ~50-cap search', async (): Promise<void> => {
    const directoryMembers = createDirectoryMembers(1000);
    const cappedSearch = jest.fn<
      Promise<readonly DirectoryMember[]>,
      [string]
    >((searchText) =>
      Promise.resolve(
        matchDirectoryMembers(directoryMembers, searchText).slice(0, 50),
      ),
    );
    const directory: BPMMemberBaseDirectory<DirectoryMember> = {
      resolveMember: (memberId): Promise<DirectoryMember | null> =>
        Promise.resolve(
          directoryMembers.find((member) => member.id === memberId) ?? null,
        ),
      searchMembers: cappedSearch,
    };
    const resolver = new BPMMemberBaseResolverAdapter<DirectoryMember>(
      directory,
    );

    expect(resolver.searchPaged).toBeUndefined();

    const service = new IdentityService(createCacheRepository(), resolver);

    const firstPage = await service.searchMembers('', {
      page: 1,
      pageSize: 50,
    });
    expect(firstPage).toHaveLength(50);

    // Pre-0.5.0 behavior: pages beyond the ~50 cap are empty rather than
    // throwing, and the total is capped by whatever `search` returned.
    const secondPage = await service.searchMembers('', {
      page: 2,
      pageSize: 50,
    });
    expect(secondPage).toHaveLength(0);

    await expect(service.countMembers('')).resolves.toBe(50);
  });

  it('backfills the per-id cache from a paged search, deduping ids and reusing existing rows', async (): Promise<void> => {
    // A page that repeats member-0001 — the backfill must collapse it to one row.
    const pageItems: readonly MemberMetadata[] = [
      readMemberMetadata('member-0001'),
      readMemberMetadata('member-0002'),
      readMemberMetadata('member-0001'),
    ];
    const existingRow = {
      expiresAt: new Date(Date.now() - 60_000),
      fetchedAt: new Date(Date.now() - 120_000),
      id: 'existing-cache-row',
      memberId: 'member-0001',
      metadata: readMemberMetadata('member-0001'),
    } as MemberMetadataCacheEntity;
    const find = jest.fn<Promise<MemberMetadataCacheEntity[]>, []>(() =>
      Promise.resolve([existingRow]),
    );
    const save = jest.fn(
      (entities: unknown): Promise<unknown> => Promise.resolve(entities),
    );
    const cacheRepository = {
      find,
      findOne: jest.fn(),
      save,
    } as unknown as Repository<MemberMetadataCacheEntity>;
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
      searchPaged: jest.fn(() =>
        Promise.resolve({ items: pageItems, total: 2 }),
      ),
    };
    const service = new IdentityService(cacheRepository, resolver);

    await service.searchMembers('', { page: 1, pageSize: 50 });

    expect(save).toHaveBeenCalledTimes(1);
    const savedEntities = save.mock.calls[0]?.[0] as MemberMetadataCacheEntity[];
    // Duplicate member-0001 collapsed → exactly two rows written.
    expect(savedEntities).toHaveLength(2);
    expect(savedEntities.map((entity) => entity.memberId)).toEqual([
      'member-0001',
      'member-0002',
    ]);
    // Existing row reused by id (update, not insert); the new id has none.
    expect(savedEntities[0]?.id).toBe('existing-cache-row');
    expect(savedEntities[1]?.id).toBeUndefined();
  });

  it('skips cache backfill entirely when a paged search returns no items', async (): Promise<void> => {
    const find = jest.fn<Promise<MemberMetadataCacheEntity[]>, []>(() =>
      Promise.resolve([]),
    );
    const save = jest.fn();
    const cacheRepository = {
      find,
      findOne: jest.fn(),
      save,
    } as unknown as Repository<MemberMetadataCacheEntity>;
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
      searchPaged: jest.fn(() => Promise.resolve({ items: [], total: 0 })),
    };
    const service = new IdentityService(cacheRepository, resolver);

    await expect(
      service.searchMembers('no-match', { page: 1, pageSize: 50 }),
    ).resolves.toEqual([]);

    expect(find).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('uses configured member metadata cache TTL for refreshed members', async (): Promise<void> => {
    const cacheRepository = {
      findOne: jest.fn<Promise<MemberMetadataCacheEntity | null>, []>(() =>
        Promise.resolve(null),
      ),
      save: jest.fn(
        (
          entity: MemberMetadataCacheEntity,
        ): Promise<MemberMetadataCacheEntity> => Promise.resolve(entity),
      ),
    } as unknown as Repository<MemberMetadataCacheEntity> & {
      readonly save: jest.Mock;
    };
    const resolver: MemberResolver = {
      resolve: jest.fn<Promise<MemberMetadata>, [string]>((memberId) =>
        Promise.resolve(readMemberMetadata(memberId)),
      ),
      resolveMany: jest.fn(),
    };
    const service = new IdentityService(cacheRepository, resolver, {
      memberMetadataCacheTtlMs: 1_000,
    });

    await service.resolveMember('member-1');

    const savedEntity = cacheRepository.save.mock
      .calls[0]?.[0] as MemberMetadataCacheEntity;
    expect(
      savedEntity.expiresAt.getTime() - savedEntity.fetchedAt.getTime(),
    ).toBe(1_000);
  });
});

function readMemberMetadata(memberId: string): MemberMetadata {
  return {
    customFields: {},
    email: `${memberId}@example.internal`,
    memberId,
    name: memberId,
  };
}

describe('IdentityService.resolveInactiveMembers', () => {
  it('returns nothing, without asking, when the host resolver cannot tell', async (): Promise<void> => {
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
    };
    const cacheRepository = createCacheRepository();
    const service = new IdentityService(cacheRepository, resolver);

    await expect(
      service.resolveInactiveMembers(['member-1']),
    ).resolves.toEqual([]);
    // Neither the host nor the cache stands in for the missing method: a
    // cached profile cannot say whether the member was deactivated.
    expect(resolver.resolve).not.toHaveBeenCalled();
    expect(resolver.resolveMany).not.toHaveBeenCalled();
    expect(cacheRepository.find).not.toHaveBeenCalled();
    expect(cacheRepository.findOne).not.toHaveBeenCalled();
  });

  it('asks the host once per member, skipping empty ids, and skips the cache', async (): Promise<void> => {
    const cacheRepository = createCacheRepository();
    const resolveInactive = jest.fn(
      (memberIds: readonly string[]): Promise<readonly MemberMetadata[]> =>
        Promise.resolve(memberIds.slice(0, 1).map(readMemberMetadata)),
    );
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveInactive,
      resolveMany: jest.fn(),
    };
    const service = new IdentityService(cacheRepository, resolver);

    await expect(
      service.resolveInactiveMembers(['member-1', '', 'member-2', 'member-1']),
    ).resolves.toEqual([readMemberMetadata('member-1')]);
    expect(resolveInactive).toHaveBeenCalledWith(['member-1', 'member-2']);
    expect(cacheRepository.save).not.toHaveBeenCalled();
    expect(cacheRepository.findOne).not.toHaveBeenCalled();
  });

  it('does not ask the host for an empty list', async (): Promise<void> => {
    const resolveInactive = jest.fn(
      (): Promise<readonly MemberMetadata[]> => Promise.resolve([]),
    );
    const service = new IdentityService(createCacheRepository(), {
      resolve: jest.fn(),
      resolveInactive,
      resolveMany: jest.fn(),
    });

    await expect(service.resolveInactiveMembers([''])).resolves.toEqual([]);
    expect(resolveInactive).not.toHaveBeenCalled();
  });
});

describe('IdentityService.resolveSelectableMemberIds', () => {
  it('hands the ids back untouched when the host resolver has no resolveSelectable', async (): Promise<void> => {
    const resolver: MemberResolver = {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
    };
    const service = new IdentityService(createCacheRepository(), resolver);

    await expect(
      service.resolveSelectableMemberIds(['member-1', 'member-2']),
    ).resolves.toEqual(['member-1', 'member-2']);
    expect(resolver.resolveMany).not.toHaveBeenCalled();
  });

  it('answers what the host offers, skipping the cache', async (): Promise<void> => {
    const cacheRepository = createCacheRepository();
    const resolveSelectable = jest.fn(
      (memberIds: readonly string[]): Promise<readonly string[]> =>
        Promise.resolve(memberIds.slice(0, 1)),
    );
    const service = new IdentityService(cacheRepository, {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
      resolveSelectable,
    });

    await expect(
      service.resolveSelectableMemberIds(['member-1', 'member-2']),
    ).resolves.toEqual(['member-1']);
    expect(resolveSelectable).toHaveBeenCalledWith(['member-1', 'member-2']);
    expect(cacheRepository.find).not.toHaveBeenCalled();
    expect(cacheRepository.save).not.toHaveBeenCalled();
  });

  it('does not ask the host for an empty list', async (): Promise<void> => {
    const resolveSelectable = jest.fn(
      (): Promise<readonly string[]> => Promise.resolve([]),
    );
    const service = new IdentityService(createCacheRepository(), {
      resolve: jest.fn(),
      resolveMany: jest.fn(),
      resolveSelectable,
    });

    await expect(service.resolveSelectableMemberIds([])).resolves.toEqual([]);
    expect(resolveSelectable).not.toHaveBeenCalled();
  });
});

describe('IdentityService.searchMembersWithin', (): void => {
  const directory = createDirectoryMembers(60);
  const toMetadata = (member: DirectoryMember): MemberMetadata => ({
    customFields: {},
    email: member.email,
    memberId: member.id,
    name: member.name,
  });
  const createService = (): IdentityService =>
    new IdentityService(createCacheRepository(), {
      resolve: jest.fn(),
      resolveInactive: (
        memberIds: readonly string[],
      ): Promise<readonly MemberMetadata[]> =>
        Promise.resolve(
          directory
            .filter((member) => member.id === 'member-0003')
            .filter((member) => memberIds.includes(member.id))
            .map(toMetadata),
        ),
      resolveMany: (
        memberIds: readonly string[],
      ): Promise<ReadonlyMap<string, MemberMetadata>> =>
        Promise.resolve(
          new Map(
            directory
              .filter((member) => memberIds.includes(member.id))
              .map((member): readonly [string, MemberMetadata] => [
                member.id,
                toMetadata(member),
              ]),
          ),
        ),
      resolveSelectable: (
        memberIds: readonly string[],
      ): Promise<readonly string[]> =>
        Promise.resolve(memberIds.filter((id) => id !== 'member-0005')),
      // A host search capped at ten rows: a search that filtered its result
      // would lose the allowed people past the cap.
      search: (searchText: string): Promise<readonly MemberMetadata[]> =>
        Promise.resolve(
          matchDirectoryMembers(directory, searchText)
            .slice(0, 10)
            .map(toMetadata),
        ),
      searchPaged: jest.fn(),
    });
  // Every other member of the directory, plus ids the directory does not know.
  const allowed = [
    ...directory
      .filter((_member, index) => index % 2 === 0)
      .map((member) => member.id)
      .reverse(),
    'member-9999',
  ];

  it('pages inside the allowed people without losing anyone', async (): Promise<void> => {
    const service = createService();
    // 30 allowed, less the deactivated `member-0003` and the excluded
    // `member-0005`; the unknown id is not listed.
    const expected = directory
      .filter((_member, index) => index % 2 === 0)
      .map((member) => member.id)
      .filter((id) => id !== 'member-0003' && id !== 'member-0005');
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        service.searchMembersWithin(allowed, '', { page, pageSize: 10 }),
      ),
    );

    expect(pages.flat().map((member) => member.memberId)).toEqual(expected);
    await expect(service.countMembersWithin(allowed, '')).resolves.toBe(28);
  });

  it('matches the search text inside the allowed people', async (): Promise<void> => {
    const service = createService();

    await expect(
      service
        .searchMembersWithin(allowed, 'MEMBER-004')
        .then((members) => members.map((member) => member.memberId)),
    ).resolves.toEqual([
      'member-0041',
      'member-0043',
      'member-0045',
      'member-0047',
      'member-0049',
    ]);
    await expect(service.countMembersWithin([], '')).resolves.toBe(0);
  });
});
