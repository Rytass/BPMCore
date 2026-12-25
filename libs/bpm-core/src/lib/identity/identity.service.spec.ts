import { DataSource, InsertQueryBuilder, Repository } from 'typeorm';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { IdentityService } from './identity.service';
import {
  BPMMemberBaseDirectory,
  BPMMemberBaseResolverAdapter,
  BPMMemberBaseSearchPage,
} from './member-base.adapter';
import { MemberMetadataCacheEntity } from './member-metadata-cache.entity';
import { MemberResolver } from './member-resolver.interface';
import {
  MemberCacheRow,
  stubMemberCacheWrites,
} from '../testing/member-cache-writes.jest';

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
    createQueryBuilder: jest.fn(stubMemberCacheWrites()),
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
      createQueryBuilder: jest.fn(),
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
      createQueryBuilder: jest.fn(),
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

  it('backfills the per-id cache from a paged search, deduping ids and leaving row ids alone', async (): Promise<void> => {
    // A page that repeats member-0001 — the backfill must collapse it to one
    // row, the first one listed.
    const pageItems: readonly MemberMetadata[] = [
      readMemberMetadata('member-0001'),
      readMemberMetadata('member-0002'),
      { ...readMemberMetadata('member-0001'), name: 'Listed again' },
    ];
    const write = jest.fn<void, [readonly MemberCacheRow[]]>();
    const cacheRepository = {
      createQueryBuilder: stubMemberCacheWrites(write),
      find: jest.fn(),
      findOne: jest.fn(),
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

    expect(write).toHaveBeenCalledTimes(1);
    const [savedRows] = write.mock.calls[0];
    // Duplicate member-0001 collapsed → exactly two rows written.
    expect(savedRows.map((row) => row.memberId)).toEqual([
      'member-0001',
      'member-0002',
    ]);
    expect(savedRows[0]?.metadata).toEqual(readMemberMetadata('member-0001'));
    // An id here would overwrite the id of a row that already exists.
    savedRows.forEach((row) => expect(row).not.toHaveProperty('id'));
  });

  it('skips cache backfill entirely when a paged search returns no items', async (): Promise<void> => {
    const find = jest.fn<Promise<MemberMetadataCacheEntity[]>, []>(() =>
      Promise.resolve([]),
    );
    const createQueryBuilder = jest.fn();
    const cacheRepository = {
      createQueryBuilder,
      find,
      findOne: jest.fn(),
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
    expect(createQueryBuilder).not.toHaveBeenCalled();
  });

  it('uses configured member metadata cache TTL for refreshed members', async (): Promise<void> => {
    const write = jest.fn<void, [readonly MemberCacheRow[]]>();
    const cacheRepository = {
      createQueryBuilder: stubMemberCacheWrites(write),
      findOne: jest.fn<Promise<MemberMetadataCacheEntity | null>, []>(() =>
        Promise.resolve(null),
      ),
    } as unknown as Repository<MemberMetadataCacheEntity>;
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

    const [[savedRow]] = write.mock.calls[0];
    expect(
      savedRow.expiresAt.getTime() - savedRow.fetchedAt.getTime(),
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

/**
 * An empty cache table with its unique `member_id`: `save` of an entity without
 * an id is a plain insert, as in TypeORM, and is refused when the member already
 * has a row; the conditional upsert is not, and leaves a row fetched later
 * alone. Reads answer only once `readers` of them have
 * come in, so every request sees the table before any of them has written.
 * It stands for a table, so unlike the code under test it is mutable.
 */
function createContendedCache(readers: number): {
  readonly repository: Repository<MemberMetadataCacheEntity>;
  readonly rows: ReadonlyMap<string, MemberCacheRow>;
} {
  const rows = new Map<string, MemberCacheRow>();
  let waiting = 0;
  let release: () => void = () => undefined;
  const allRead = new Promise<void>((resolve) => {
    release = resolve;
  });
  const read = async <T>(empty: T): Promise<T> => {
    waiting += 1;

    if (waiting === readers) {
      release();
    }

    await allRead;

    return empty;
  };
  const toList = (
    input: MemberMetadataCacheEntity | readonly MemberMetadataCacheEntity[],
  ): readonly MemberMetadataCacheEntity[] =>
    Array.isArray(input) ? input : [input as MemberMetadataCacheEntity];

  return {
    repository: {
      createQueryBuilder: stubMemberCacheWrites((written): void => {
        written
          .filter((row): boolean => {
            const stored = rows.get(row.memberId);

            return !stored || stored.fetchedAt <= row.fetchedAt;
          })
          .forEach((row) => rows.set(row.memberId, row));
      }),
      find: () => read([]),
      findOne: () => read(null),
      save: async (
        input: MemberMetadataCacheEntity | readonly MemberMetadataCacheEntity[],
      ): Promise<void> => {
        toList(input).forEach((row) => {
          if (rows.has(row.memberId)) {
            throw new Error(
              'duplicate key value violates unique constraint "member_metadata_cache_member_id_key"',
            );
          }

          rows.set(row.memberId, row);
        });
      },
    } as unknown as Repository<MemberMetadataCacheEntity>,
    rows,
  };
}

describe('IdentityService cache writes by requests that overlap', () => {
  const pageItems = [
    readMemberMetadata('member-2'),
    readMemberMetadata('member-1'),
  ];
  const resolver: MemberResolver = {
    resolve: (memberId) => Promise.resolve(readMemberMetadata(memberId)),
    resolveMany: (memberIds) =>
      Promise.resolve(
        new Map(
          memberIds.map((memberId): readonly [string, MemberMetadata] => [
            memberId,
            readMemberMetadata(memberId),
          ]),
        ),
      ),
    searchPaged: () => Promise.resolve({ items: pageItems, total: 2 }),
  };

  it('answers both when they look up the same new member at once', async (): Promise<void> => {
    const { repository, rows } = createContendedCache(2);
    const service = new IdentityService(repository, resolver);

    await expect(
      Promise.all([
        service.resolveMember('member-1'),
        service.resolveMember('member-1'),
      ]),
    ).resolves.toEqual([
      readMemberMetadata('member-1'),
      readMemberMetadata('member-1'),
    ]);
    expect([...rows.keys()]).toEqual(['member-1']);
  });

  it('answers both when their batches share new members', async (): Promise<void> => {
    const { repository, rows } = createContendedCache(2);
    const service = new IdentityService(repository, resolver);

    await expect(
      Promise.all([
        service.resolveMembers(['member-1', 'member-2']),
        service.resolveMembers(['member-3', 'member-2']),
      ]),
    ).resolves.toEqual([
      [readMemberMetadata('member-1'), readMemberMetadata('member-2')],
      [readMemberMetadata('member-3'), readMemberMetadata('member-2')],
    ]);
    expect([...rows.keys()].sort()).toEqual([
      'member-1',
      'member-2',
      'member-3',
    ]);
  });

  it('answers a paged search while a lookup caches the same member', async (): Promise<void> => {
    // The search writes without reading the table first, so it is not counted.
    const { repository, rows } = createContendedCache(1);
    const service = new IdentityService(repository, resolver);

    const [page, member] = await Promise.all([
      service.searchMembers('', { page: 1, pageSize: 2 }),
      service.resolveMember('member-1'),
    ]);

    expect(page).toEqual(pageItems);
    expect(member).toEqual(readMemberMetadata('member-1'));
    expect([...rows.keys()].sort()).toEqual(['member-1', 'member-2']);
  });

  it('writes rows in member id order, whatever order they were asked in', async (): Promise<void> => {
    const { repository, rows } = createContendedCache(1);
    const service = new IdentityService(repository, resolver);

    await service.resolveMembers(['member-3', 'member-1', 'member-2']);

    expect([...rows.keys()]).toEqual(['member-1', 'member-2', 'member-3']);
  });

  it('keeps the newer metadata when a search that began earlier ends last', async (): Promise<void> => {
    jest.useFakeTimers({ now: 0 });

    try {
      const { repository, rows } = createContendedCache(1);
      const older = { ...readMemberMetadata('member-1'), name: 'Older' };
      const service = new IdentityService(repository, {
        ...resolver,
        searchPaged: () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ items: [older], total: 1 }), 1_000);
          }),
      });

      const slowSearch = service.searchMembers('', { page: 1, pageSize: 1 });
      await jest.advanceTimersByTimeAsync(500);
      await service.resolveMember('member-1');
      await jest.advanceTimersByTimeAsync(500);

      await expect(slowSearch).resolves.toEqual([older]);
      expect(rows.get('member-1')).toMatchObject({
        fetchedAt: new Date(500),
        metadata: readMemberMetadata('member-1'),
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    {
      lookUp: (service: IdentityService): Promise<unknown> =>
        service.resolveMember('member-1'),
      name: 'single lookup',
    },
    {
      lookUp: (service: IdentityService): Promise<unknown> =>
        service.resolveMembers(['member-1']),
      name: 'batch lookup',
    },
  ])(
    'keeps the newer metadata when a $name that began earlier ends last',
    async ({ lookUp }): Promise<void> => {
      jest.useFakeTimers({ now: 0 });

      try {
        // Both read the empty table: the slow lookup, then the quick one.
        const { repository, rows } = createContendedCache(1);
        const older = { ...readMemberMetadata('member-1'), name: 'Older' };
        const answerLate = <T>(answer: T): Promise<T> =>
          new Promise((resolve) => {
            setTimeout(() => resolve(answer), 1_000);
          });
        const slowService = new IdentityService(repository, {
          resolve: () => answerLate(older),
          resolveMany: () => answerLate(new Map([['member-1', older]])),
        });

        const slowLookup = lookUp(slowService);
        await jest.advanceTimersByTimeAsync(500);
        await new IdentityService(repository, resolver).resolveMember(
          'member-1',
        );
        await jest.advanceTimersByTimeAsync(500);
        await slowLookup;

        expect(rows.get('member-1')).toMatchObject({
          fetchedAt: new Date(500),
          metadata: readMemberMetadata('member-1'),
        });
      } finally {
        jest.useRealTimers();
      }
    },
  );

  // Only the SQL text is checked: no database is reached.
  it('overwrites a stored row only when it was not fetched later', async (): Promise<void> => {
    const dataSource = new DataSource({
      entities: [MemberMetadataCacheEntity],
      type: 'postgres',
    });
    // Metadata only; `initialize` would connect.
    await (
      dataSource as unknown as { buildMetadatas: () => Promise<void> }
    ).buildMetadatas();
    const repository = dataSource.getRepository(MemberMetadataCacheEntity);
    jest.spyOn(repository, 'findOne').mockResolvedValue(null);
    const execute = jest
      .spyOn(InsertQueryBuilder.prototype, 'execute')
      .mockResolvedValue({ generatedMaps: [], identifiers: [], raw: [] });

    try {
      await new IdentityService(repository, resolver).resolveMember('member-1');

      const [query] = execute.mock.contexts as [
        InsertQueryBuilder<MemberMetadataCacheEntity>,
      ];
      const sql = query.getQuery();

      // Under another alias, Postgres refuses the table name in the condition.
      expect(sql).toMatch(
        /^INSERT INTO "member_metadata_cache"(?: AS "member_metadata_cache")?\(/,
      );
      expect(sql).toContain(
        'ON CONFLICT ( "member_id" ) DO UPDATE SET "metadata" = EXCLUDED."metadata", "fetched_at" = EXCLUDED."fetched_at", "expires_at" = EXCLUDED."expires_at"',
      );
      expect(sql).toContain(
        '"member_metadata_cache"."fetched_at" <= EXCLUDED."fetched_at"',
      );
    } finally {
      execute.mockRestore();
    }
  });
});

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
    expect(cacheRepository.createQueryBuilder).not.toHaveBeenCalled();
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
    expect(cacheRepository.createQueryBuilder).not.toHaveBeenCalled();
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
