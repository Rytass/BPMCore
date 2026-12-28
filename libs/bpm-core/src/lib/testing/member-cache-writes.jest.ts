import type { MemberMetadataCacheEntity } from '../identity/member-metadata-cache.entity';

export type MemberCacheRow = Omit<MemberMetadataCacheEntity, 'id'>;

interface MemberCacheInsertStub {
  readonly execute: () => Promise<void>;
  readonly insert: () => MemberCacheInsertStub;
  readonly orUpdate: () => MemberCacheInsertStub;
  readonly updateEntity: () => MemberCacheInsertStub;
  readonly values: (rows: readonly MemberCacheRow[]) => MemberCacheInsertStub;
}

/**
 * Stands in for the `createQueryBuilder` of the member cache repository and
 * hands `write` the rows `IdentityService` stores. The SQL itself is checked
 * in `identity.service.spec.ts`.
 */
export function stubMemberCacheWrites(
  write: (rows: readonly MemberCacheRow[]) => void = (): void => undefined,
): () => MemberCacheInsertStub {
  const createStub = (
    rows: readonly MemberCacheRow[],
  ): MemberCacheInsertStub => ({
    execute: async (): Promise<void> => write(rows),
    insert: (): MemberCacheInsertStub => createStub(rows),
    orUpdate: (): MemberCacheInsertStub => createStub(rows),
    updateEntity: (): MemberCacheInsertStub => createStub(rows),
    values: (nextRows): MemberCacheInsertStub => createStub(nextRows),
  });

  return (): MemberCacheInsertStub => createStub([]);
}
