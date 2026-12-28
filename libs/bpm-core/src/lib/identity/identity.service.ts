import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import {
  BPM_IDENTITY_OPTIONS,
  BPMResolvedIdentityOptions,
  DEFAULT_BPM_IDENTITY_OPTIONS,
} from './identity-options';
import { MemberMetadataCacheEntity } from './member-metadata-cache.entity';
import { MEMBER_RESOLVER, MemberResolver } from './member-resolver.interface';

const DEFAULT_MEMBER_PAGE = 1;
const DEFAULT_MEMBER_PAGE_SIZE = 10;
const MAX_MEMBER_PAGE_SIZE = 100;

interface SearchMembersOptions {
  readonly page?: number;
  readonly pageSize?: number;
}

const normalizePage = (page?: number): number =>
  Number.isInteger(page) && page !== undefined && page > 0
    ? page
    : DEFAULT_MEMBER_PAGE;

const normalizePageSize = (pageSize?: number): number => {
  if (!Number.isInteger(pageSize) || pageSize === undefined || pageSize <= 0) {
    return DEFAULT_MEMBER_PAGE_SIZE;
  }

  return Math.min(pageSize, MAX_MEMBER_PAGE_SIZE);
};

const paginateMembers = (
  members: readonly MemberMetadata[],
  options: SearchMembersOptions,
): readonly MemberMetadata[] => {
  const page = normalizePage(options.page);
  const pageSize = normalizePageSize(options.pageSize);
  const offset = (page - 1) * pageSize;

  return members.slice(offset, offset + pageSize);
};

/**
 * BPM's own match of a member against a search text, used where the host's
 * search is not asked or is not the only source of matches: case-insensitive,
 * on the name, email and member id.
 */
export function matchesMemberSearchText(
  metadata: MemberMetadata,
  searchText: string,
): boolean {
  const normalizedSearchText = searchText.trim().toLocaleLowerCase();

  return (
    !normalizedSearchText ||
    [metadata.email, metadata.memberId, metadata.name].some((value): boolean =>
      value.toLocaleLowerCase().includes(normalizedSearchText),
    )
  );
}

@Injectable()
export class IdentityService {
  constructor(
    @InjectRepository(MemberMetadataCacheEntity)
    private readonly cacheRepository: Repository<MemberMetadataCacheEntity>,
    @Inject(MEMBER_RESOLVER)
    private readonly memberResolver: MemberResolver,
    @Optional()
    @Inject(BPM_IDENTITY_OPTIONS)
    private readonly identityOptions: BPMResolvedIdentityOptions = DEFAULT_BPM_IDENTITY_OPTIONS,
  ) {}

  async resolveMember(memberId: string): Promise<MemberMetadata> {
    const now = new Date();
    const cached = await this.cacheRepository.findOne({ where: { memberId } });

    if (cached && cached.expiresAt > now) {
      return cached.metadata;
    }

    const metadata = await this.memberResolver.resolve(memberId);

    await this.writeCache(new Map([[memberId, metadata]]), now);

    return metadata;
  }

  async resolveMembers(
    memberIds: readonly string[],
  ): Promise<readonly MemberMetadata[]> {
    const uniqueMemberIds = [...new Set(memberIds)].filter(
      (memberId) => memberId.length > 0,
    );

    if (uniqueMemberIds.length === 0) {
      return [];
    }

    const now = new Date();
    const cachedRows = await this.cacheRepository.find({
      where: { memberId: In([...uniqueMemberIds]) },
    });
    const cachedMetadataByMemberId = new Map(
      cachedRows
        .filter((row): boolean => row.expiresAt > now)
        .map((row): readonly [string, MemberMetadata] => [
          row.memberId,
          row.metadata,
        ]),
    );
    const staleMemberIds = uniqueMemberIds.filter(
      (memberId): boolean => !cachedMetadataByMemberId.has(memberId),
    );
    const resolvedMetadataByMemberId =
      staleMemberIds.length > 0
        ? await this.memberResolver.resolveMany(staleMemberIds)
        : new Map<string, MemberMetadata>();
    const metadataToCache = new Map(
      staleMemberIds.flatMap(
        (memberId): readonly (readonly [string, MemberMetadata])[] => {
          const metadata = resolvedMetadataByMemberId.get(memberId);

          return metadata ? [[memberId, metadata]] : [];
        },
      ),
    );

    await this.writeCache(metadataToCache, now);

    return memberIds
      .map(
        (memberId): MemberMetadata | undefined =>
          cachedMetadataByMemberId.get(memberId) ??
          metadataToCache.get(memberId),
      )
      .filter((metadata): metadata is MemberMetadata => Boolean(metadata));
  }

  /**
   * Of `memberIds`, the members the host reports as deactivated; empty when
   * the host resolver does not implement `resolveInactive`. Not cached: a
   * cached profile cannot say whether the member was deactivated since.
   */
  async resolveInactiveMembers(
    memberIds: readonly string[],
  ): Promise<readonly MemberMetadata[]> {
    const uniqueMemberIds = [...new Set(memberIds)].filter(
      (memberId): boolean => memberId.length > 0,
    );

    if (!this.memberResolver.resolveInactive || !uniqueMemberIds.length) {
      return [];
    }

    return this.memberResolver.resolveInactive(uniqueMemberIds);
  }

  /**
   * Of `memberIds`, the ones the host's member picker may offer; every id when
   * the host resolver does not implement `resolveSelectable`. An empty list
   * never reaches the host. Not cached: the host's exclusion rule can change
   * at any time.
   */
  async resolveSelectableMemberIds(
    memberIds: readonly string[],
  ): Promise<readonly string[]> {
    if (!this.memberResolver.resolveSelectable || memberIds.length === 0) {
      return memberIds;
    }

    return this.memberResolver.resolveSelectable(memberIds);
  }

  async listCachedMembers(): Promise<readonly MemberMetadataCacheEntity[]> {
    return this.cacheRepository.find({ order: { memberId: 'ASC' } });
  }

  async countMembers(searchText: string): Promise<number> {
    if (this.memberResolver.searchPaged) {
      const page = await this.memberResolver.searchPaged(searchText, {
        page: DEFAULT_MEMBER_PAGE,
        pageSize: 1,
      });

      return page.total;
    }

    const members = await this.searchAllMembers(searchText);

    return members.length;
  }

  /**
   * Of `memberIds`, the ones an administrator's search for `searchText`
   * finds: those whose name, email or member id contains it
   * (case-insensitive), plus those the host's search returns for it, which
   * may match on what BPM cannot see (an employee number). A cap on the
   * host's search only means fewer of those extra matches. Unlike
   * {@link searchMembersWithin}, nobody is left out for being deactivated or
   * not offered by the picker (though the host's search may leave them out),
   * and an id the directory no longer resolves is still matched on the id
   * itself. `members` is what {@link resolveMembers} answers for
   * `memberIds`, so searches over the same people can share one lookup.
   * Keeps the order of `memberIds`.
   */
  async filterMemberIdsBySearch(
    memberIds: readonly string[],
    members: readonly MemberMetadata[],
    searchText: string,
  ): Promise<readonly string[]> {
    if (!memberIds.length) {
      return [];
    }

    const hostMatches = await this.searchMembers(searchText);
    const metadataByMemberId = new Map(
      members.map((member): readonly [string, MemberMetadata] => [
        member.memberId,
        member,
      ]),
    );
    const hostMatchIds = new Set(
      hostMatches.map((member): string => member.memberId),
    );

    return memberIds.filter(
      (memberId): boolean =>
        hostMatchIds.has(memberId) ||
        matchesMemberSearchText(
          metadataByMemberId.get(memberId) ?? {
            customFields: {},
            email: '',
            memberId,
            name: '',
          },
          searchText,
        ),
    );
  }

  async searchMembers(
    searchText: string,
    options: SearchMembersOptions = {},
  ): Promise<readonly MemberMetadata[]> {
    const wantsPagination =
      options.page !== undefined || options.pageSize !== undefined;

    if (wantsPagination && this.memberResolver.searchPaged) {
      const now = new Date();
      const page = await this.memberResolver.searchPaged(searchText, {
        page: normalizePage(options.page),
        pageSize: normalizePageSize(options.pageSize),
      });

      await this.cacheMemberMetadata(page.items, now);

      return page.items;
    }

    const members = await this.searchAllMembers(searchText);

    if (!wantsPagination) {
      return members;
    }

    return paginateMembers(members, options);
  }

  /**
   * Backfills the per-id `member_metadata_cache` rows for members
   * returned by a paged search, with the same TTL as `resolveMany`.
   * Unlike `resolveMany` (which only rewrites rows it had to re-fetch),
   * every returned member is refreshed here since a paged search always
   * carries authoritative host data. The page query itself is never
   * row-cached; only the individual member metadata is. A member listed
   * twice is cached as first listed. `fetchedAt` is when the search began.
   */
  private async cacheMemberMetadata(
    members: readonly MemberMetadata[],
    fetchedAt: Date,
  ): Promise<void> {
    await this.writeCache(
      new Map(
        // Reversed because a Map keeps the last entry of a repeated key.
        [...members]
          .reverse()
          .map((metadata): readonly [string, MemberMetadata] => [
            metadata.memberId,
            metadata,
          ]),
      ),
      fetchedAt,
    );
  }

  /**
   * Writes one row per member, keyed on the unique `member_id`: two requests
   * that both found no row for a member must not fail on the second insert.
   * No `id` is given, so a row that exists keeps its own. Rows go in member
   * id order, so overlapping batches lock them in the same order.
   *
   * `fetchedAt` is when the request began, before it asked the host. A row
   * from a request that began later is left as it is, so a slow lookup cannot
   * put older metadata back.
   */
  private async writeCache(
    metadataByMemberId: ReadonlyMap<string, MemberMetadata>,
    fetchedAt: Date,
  ): Promise<void> {
    if (metadataByMemberId.size === 0) {
      return;
    }

    const expiresAt = new Date(
      fetchedAt.getTime() + this.identityOptions.memberMetadataCacheTtlMs,
    );
    const rows = [...metadataByMemberId]
      .sort(([left], [right]): number => (left < right ? -1 : 1))
      .map(([memberId, metadata]) => ({
        expiresAt,
        fetchedAt,
        memberId,
        // The column is jsonb; TypeORM's deep partial type has no `unknown`.
        metadata: metadata as QueryDeepPartialEntity<MemberMetadata>,
      }));

    // Not `Repository.upsert`: it drops `overwriteCondition`.
    // TypeORM before 0.3.25 ignores the condition: the last write wins there.
    await this.cacheRepository
      // Aliased by its table name, which the condition below refers to.
      .createQueryBuilder('member_metadata_cache')
      .insert()
      .values(rows)
      .orUpdate(['metadata', 'fetched_at', 'expires_at'], ['member_id'], {
        overwriteCondition: {
          where:
            '"member_metadata_cache"."fetched_at" <= EXCLUDED."fetched_at"',
        },
      })
      // A row left as it is returns nothing to read back.
      .updateEntity(false)
      .execute();
  }

  /**
   * The members among `memberIds` (a member field's allowed people) that
   * match `searchText`, paged like {@link searchMembers}. The search runs
   * inside the allowed people rather than over the host's search, which is
   * capped (`search`) or paged by the host (`searchPaged`) and so would lose
   * allowed people that sit past the cap or on another page. Only members the
   * host directory still resolves, does not report as deactivated and lets the
   * picker offer (`resolveSelectable`) are listed. `searchText` is matched
   * case-insensitively against the name, email and member id, the same as the
   * search without a host `search`; sorted by name, then member id.
   */
  async searchMembersWithin(
    memberIds: readonly string[],
    searchText: string,
    options: SearchMembersOptions = {},
  ): Promise<readonly MemberMetadata[]> {
    const members = await this.listMembersWithin(memberIds, searchText);
    const wantsPagination =
      options.page !== undefined || options.pageSize !== undefined;

    return wantsPagination ? paginateMembers(members, options) : members;
  }

  /** How many members {@link searchMembersWithin} lists over all pages. */
  async countMembersWithin(
    memberIds: readonly string[],
    searchText: string,
  ): Promise<number> {
    return (await this.listMembersWithin(memberIds, searchText)).length;
  }

  private async listMembersWithin(
    memberIds: readonly string[],
    searchText: string,
  ): Promise<readonly MemberMetadata[]> {
    const resolved = await this.resolveMembers(memberIds);
    const inactiveIds = new Set(
      (
        await this.resolveInactiveMembers(
          resolved.map((member): string => member.memberId),
        )
      ).map((member): string => member.memberId),
    );
    const activeIds = resolved
      .map((member): string => member.memberId)
      .filter((memberId): boolean => !inactiveIds.has(memberId));
    const selectableIds = new Set(
      await this.resolveSelectableMemberIds(activeIds),
    );

    return resolved
      .filter(
        (member): boolean =>
          selectableIds.has(member.memberId) &&
          !inactiveIds.has(member.memberId) &&
          matchesMemberSearchText(member, searchText),
      )
      .sort(
        (left, right): number =>
          left.name.localeCompare(right.name) ||
          left.memberId.localeCompare(right.memberId),
      );
  }

  private async searchAllMembers(
    searchText: string,
  ): Promise<readonly MemberMetadata[]> {
    if (this.memberResolver.search) {
      return this.memberResolver.search(searchText);
    }

    const cachedMembers = await this.listCachedMembers();

    return cachedMembers
      .map((member) => member.metadata)
      .filter((metadata) => matchesMemberSearchText(metadata, searchText));
  }
}
