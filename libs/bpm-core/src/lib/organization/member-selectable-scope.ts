import type { MemberSelectableSourceType } from '@rytass/bpm-core-shared/form';
import { EntityManager, In, IsNull } from 'typeorm';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import { isMembershipEffectiveOn } from './membership-effective';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import { ManagerResolutionScopeTypeEnum } from './organization.enums';

type EffectiveRow = Pick<MembershipEntity, 'effectiveFrom' | 'effectiveTo'>;

type ScopeMembershipRow = Pick<
  MembershipEntity,
  'effectiveFrom' | 'effectiveTo' | 'memberId' | 'orgUnitId'
>;

type ScopeManagerResolutionRow = Pick<
  ManagerResolutionEntity,
  'effectiveFrom' | 'effectiveTo' | 'scopeId' | 'scopeType'
>;

type ScopeOrgUnitRow = Pick<OrgUnitEntity, 'id' | 'path'>;

/**
 * The organization rows one scope read needs, loaded at most once each however
 * many sources ask for them.
 */
interface MemberSelectableScopeContext {
  readonly fillerMemberId: string;
  readonly today: string;
  /** The filler's memberships, effective or not. */
  readonly readFillerMemberships: () => Promise<readonly ScopeMembershipRow[]>;
  /** The manager resolutions naming the filler as manager, effective or not. */
  readonly readFillerManagerResolutions: () => Promise<
    readonly ScopeManagerResolutionRow[]
  >;
  /** Every org unit that is not soft-deleted. */
  readonly readLiveOrgUnits: () => Promise<readonly ScopeOrgUnitRow[]>;
  /** The memberships, effective or not, held in any of `orgUnitIds`. */
  readonly readOrgUnitMemberships: (
    orgUnitIds: readonly string[],
  ) => Promise<readonly ScopeMembershipRow[]>;
}

type MemberSelectableSourceReader = (
  context: MemberSelectableScopeContext,
) => Promise<readonly string[]>;

function isEffectiveOn(row: EffectiveRow, today: string): boolean {
  return isMembershipEffectiveOn(row, today);
}

/**
 * The live org units at or below any of `rootIds`. A root that is soft-deleted
 * (absent from `liveOrgUnits`) contributes nothing, not even its live
 * children. Read on the `ltree` path: a unit is below a root when its path is
 * the root's or starts with the root's followed by `.`, which is what
 * `path <@ root` answers.
 */
export function readLiveOrgUnitSubtreeIds(
  rootIds: readonly string[],
  liveOrgUnits: readonly ScopeOrgUnitRow[],
): readonly string[] {
  const rootIdSet = new Set(rootIds);
  const rootPaths = liveOrgUnits
    .filter((unit): boolean => rootIdSet.has(unit.id))
    .map((unit): string => unit.path);

  return liveOrgUnits
    .filter((unit): boolean =>
      rootPaths.some(
        (rootPath): boolean =>
          unit.path === rootPath || unit.path.startsWith(`${rootPath}.`),
      ),
    )
    .map((unit): string => unit.id);
}

/**
 * The members with a membership effective on `today` in any of the live org
 * units at or below `rootIds`.
 */
async function readOrgUnitSubtreeMemberIds(
  context: MemberSelectableScopeContext,
  rootIds: readonly string[],
): Promise<readonly string[]> {
  if (rootIds.length === 0) {
    return [];
  }

  const orgUnitIds = readLiveOrgUnitSubtreeIds(
    rootIds,
    await context.readLiveOrgUnits(),
  );

  if (orgUnitIds.length === 0) {
    return [];
  }

  const orgUnitIdSet = new Set(orgUnitIds);

  return (await context.readOrgUnitMemberships(orgUnitIds))
    .filter(
      (membership): boolean =>
        orgUnitIdSet.has(membership.orgUnitId) &&
        isEffectiveOn(membership, context.today),
    )
    .map((membership): string => membership.memberId);
}

/**
 * The scope ids of the filler's manager resolutions of `scopeType` that are
 * effective today. Priority is not read: any effective rule counts, unlike the
 * approver lookup, which only takes the highest one.
 */
async function readManagedScopeIds(
  context: MemberSelectableScopeContext,
  scopeType: ManagerResolutionScopeTypeEnum,
): Promise<readonly string[]> {
  return (await context.readFillerManagerResolutions())
    .filter(
      (resolution): boolean =>
        resolution.scopeType === scopeType &&
        isEffectiveOn(resolution, context.today),
    )
    .map((resolution): string => resolution.scopeId);
}

/**
 * How each source type this version knows is read. A `POSITION` manager
 * resolution is no source: it names the manager of a position, not a group of
 * people. A source type that carries settings of its own (a host-provided
 * list, say) is added here as one more entry.
 */
const MEMBER_SELECTABLE_SOURCE_READERS: ReadonlyMap<
  MemberSelectableSourceType,
  MemberSelectableSourceReader
> = new Map<MemberSelectableSourceType, MemberSelectableSourceReader>([
  [
    'SELF',
    (context): Promise<readonly string[]> =>
      Promise.resolve([context.fillerMemberId]),
  ],
  [
    'OWN_ORG_UNITS',
    async (context): Promise<readonly string[]> =>
      readOrgUnitSubtreeMemberIds(
        context,
        (await context.readFillerMemberships())
          .filter((membership): boolean =>
            isEffectiveOn(membership, context.today),
          )
          .map((membership): string => membership.orgUnitId),
      ),
  ],
  [
    'MANAGED_ORG_UNITS',
    async (context): Promise<readonly string[]> =>
      readOrgUnitSubtreeMemberIds(
        context,
        await readManagedScopeIds(
          context,
          ManagerResolutionScopeTypeEnum.ORG_UNIT,
        ),
      ),
  ],
  [
    'DIRECT_REPORTS',
    (context): Promise<readonly string[]> =>
      readManagedScopeIds(context, ManagerResolutionScopeTypeEnum.MEMBER),
  ],
]);

function memoize<T>(read: () => Promise<T>): () => Promise<T> {
  const cache: { value?: Promise<T> } = {};

  return (): Promise<T> => {
    cache.value = cache.value ?? read();

    return cache.value;
  };
}

/**
 * The member ids a member field limited to `sourceTypes` allows for
 * `fillerMemberId` on `today` (the organization's `YYYY-MM-DD`): the union of
 * the sources. Read from BPM's own organization tables only; the caller
 * intersects with the host directory where it lists people. A type without a
 * reader adds nobody, so the result can only be narrower than intended, never
 * wider. Reads through `manager`, so an engine transaction sees its own rows.
 *
 * Exported from the package for a host that publishes its own `searchMembers`
 * (`identityRegisterResolvers: false`): it reads the field's `selectableMembers`
 * from its argument (`readMemberSelectableSourceTypes`), passes the signed-in
 * member as `fillerMemberId` and `formatDateOnlyInTimeZone(new Date(),
 * organizationTimeZone)` as `today`, and searches only inside the returned set.
 * With no signed-in member the allowed people are nobody.
 */
export async function readMemberSelectableScopeMemberIds(
  manager: EntityManager,
  {
    fillerMemberId,
    sourceTypes,
    today,
  }: {
    readonly fillerMemberId: string;
    readonly sourceTypes: readonly MemberSelectableSourceType[];
    readonly today: string;
  },
): Promise<ReadonlySet<string>> {
  const membershipRepository = manager.getRepository(MembershipEntity);
  const context: MemberSelectableScopeContext = {
    fillerMemberId,
    readFillerManagerResolutions: memoize(
      (): Promise<readonly ScopeManagerResolutionRow[]> =>
        manager.getRepository(ManagerResolutionEntity).find({
          where: {
            managerMemberId: fillerMemberId,
            scopeType: In([
              ManagerResolutionScopeTypeEnum.MEMBER,
              ManagerResolutionScopeTypeEnum.ORG_UNIT,
            ]),
          },
        }),
    ),
    readFillerMemberships: memoize((): Promise<readonly ScopeMembershipRow[]> =>
      membershipRepository.find({ where: { memberId: fillerMemberId } }),
    ),
    readLiveOrgUnits: memoize((): Promise<readonly ScopeOrgUnitRow[]> =>
      manager.getRepository(OrgUnitEntity).find({
        select: { id: true, path: true },
        where: { deletedAt: IsNull() },
      }),
    ),
    readOrgUnitMemberships: (
      orgUnitIds: readonly string[],
    ): Promise<readonly ScopeMembershipRow[]> =>
      membershipRepository.find({
        where: { orgUnitId: In([...orgUnitIds]) },
      }),
    today,
  };
  const memberIdLists = await Promise.all(
    sourceTypes.map(
      (sourceType): Promise<readonly string[]> =>
        MEMBER_SELECTABLE_SOURCE_READERS.get(sourceType)?.(context) ??
        // A type this version has no reader for adds nobody.
        Promise.resolve([]),
    ),
  );

  return new Set(memberIdLists.flat());
}
