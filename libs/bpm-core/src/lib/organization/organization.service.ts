import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UnknownElementException } from '@nestjs/core/errors/exceptions/unknown-element.exception.js';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import {
  type MemberMetadata,
  readReferencedPositionIds,
} from '@rytass/bpm-core-shared';
import type { BPMAuthContext } from '../bpm-auth';
import {
  BPM_ROOT_OPTIONS,
  BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import {
  IdentityService,
  matchesMemberSearchText,
} from '../identity/identity.service';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateVersionStatusEnum } from '../template/template.enums';
import { AdhocDirectiveEntity } from '../workflow-engine/adhoc-directive.entity';
import {
  AdhocDirectiveStatusEnum,
  AdhocTargetKindEnum,
} from '../workflow-engine/adhoc.enums';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalTemplateViewerGrantEntity } from '../workflow-engine/approval-template-viewer-grant.entity';
import { TemplateViewerGrantTargetTypeEnum } from '../workflow-engine/template-viewer-grant.enums';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import { OrgUnitOptionObject } from './dto/org-unit-option.object';
import { OrgUnitRetirementImpactObject } from './org-unit-retirement-impact.object';
import {
  ManagerResolutionScopeTypeEnum,
  OrgUnitTypeEnum,
} from './organization.enums';
import { PositionEntity } from './position.entity';
import {
  CreateManagerResolutionInput,
  UpdateManagerResolutionInput,
} from './dto/manager-resolution.input';
import {
  CreateMembershipInput,
  UpdateMembershipInput,
} from './dto/membership.input';
import {
  CommitOrgUnitTreeDraftInput,
  CommitOrgUnitTreeDraftMoveInput,
  CreateOrgUnitInput,
  UpdateOrgUnitInput,
} from './dto/org-unit.input';
import { OrgUnitTreeCommitResultObject } from './org-unit-tree-commit-result.object';
import { CreatePositionInput, UpdatePositionInput } from './dto/position.input';
import { parseMetadataJson } from './json-metadata';
import { OrganizationSummaryObject } from './organization-summary.object';
import {
  formatDateOnlyInTimeZone,
  resolveBPMOrganizationTimeZone,
} from './organization-time-zone';
import type {
  BPMOrganizationWriteHook,
  BPMOrganizationWriteOperation,
} from './organization-write-hook';

const ROOT_PATH_PREFIX = 'org';

/** What narrows the memberships of a list or a count, besides a search. */
interface MembershipFilter {
  readonly activeOnly: boolean;
  readonly date: string;
  readonly memberId?: string | null;
  readonly orgUnitId?: string | null;
  readonly positionId?: string | null;
}

/** Who a membership search looks among, and their directory records. */
interface MembershipSearchCandidates {
  readonly memberIds: readonly string[];
  readonly members: readonly MemberMetadata[];
}

/**
 * Upper bound for a single paginated page. Callers that need the complete list
 * (org tree, id->name mapping, dropdowns) must instead opt in explicitly via
 * `all: true` (or, historically, by omitting `pageSize`), which bypasses this
 * cap. A `pageSize` larger than this is clamped and logged rather than silently
 * truncated.
 */
const MAX_PAGE_SIZE = 100;

const DEFAULT_ORG_UNIT_OPTION_LIMIT = 20;
const MAX_ORG_UNIT_OPTION_LIMIT = 50;
const MAX_ORG_UNIT_OPTION_IDS = 100;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const paginationLogger = new Logger('OrganizationPagination');
const positionDeletionLogger = new Logger('OrganizationPositionDeletion');
const viewerGrantLogger = new Logger('OrganizationViewerGrants');

/** What a membership holds once an update is applied. */
type PlannedMembership = Pick<
  MembershipEntity,
  | 'effectiveFrom'
  | 'effectiveTo'
  | 'isPrimary'
  | 'memberId'
  | 'orgUnitId'
  | 'positionId'
>;

@Injectable()
export class OrganizationService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(OrgUnitEntity)
    private readonly orgUnitRepository: Repository<OrgUnitEntity>,
    @InjectRepository(PositionEntity)
    private readonly positionRepository: Repository<PositionEntity>,
    @InjectRepository(MembershipEntity)
    private readonly membershipRepository: Repository<MembershipEntity>,
    @InjectRepository(ManagerResolutionEntity)
    private readonly managerResolutionRepository: Repository<ManagerResolutionEntity>,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    rootOptions?: BPMRootRuntimeOptions,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {
    this.organizationTimeZone = resolveBPMOrganizationTimeZone(
      rootOptions?.organizationTimeZone,
    );
    this.writeHook = rootOptions?.organizationWriteHook ?? null;
  }

  private readonly organizationTimeZone: string;
  private readonly writeHook: BPMOrganizationWriteHook | null;

  /** Membership searches still running, by their filters and search text. */
  private readonly membershipSearches = new Map<
    string,
    Promise<readonly string[]>
  >();

  /** Reads of who a search looks among still running, by the filters alone. */
  private readonly membershipCandidateReads = new Map<
    string,
    Promise<MembershipSearchCandidates>
  >();

  async createOrgUnit(
    input: CreateOrgUnitInput,
    options: OrganizationWriteOptions = {},
  ): Promise<OrgUnitEntity> {
    await this.assertOrgUnitCodeAvailable(input.code);

    if (input.parentId) {
      await this.getOrgUnitOrThrow(input.parentId);
    }

    const id = randomUUID();
    const metadata = parseMetadataJson(input.metadataJson);

    return this.runWrite('createOrgUnit', options, async (manager) => {
      const repository = manager.getRepository(OrgUnitEntity);

      await this.lockOrgUnitTree(manager);
      await this.assertOrgUnitCodeAvailable(input.code, undefined, repository);

      // Read under the lock: the parent may have been moved or deleted.
      const parent = input.parentId
        ? await this.getOrgUnitOrThrow(input.parentId, repository)
        : null;

      return repository.save(
        repository.create({
          code: input.code,
          id,
          metadata,
          name: input.name,
          parentId: input.parentId ?? null,
          path: this.buildOrgUnitPath(id, parent),
          type: input.type,
        }),
      );
    });
  }

  async updateOrgUnit(
    input: UpdateOrgUnitInput,
    options: OrganizationWriteOptions = {},
  ): Promise<OrgUnitEntity> {
    // Refuses early, before the hook; what is written is read again below.
    await this.readOrgUnitUpdate(input, this.orgUnitRepository);

    return this.runWrite(
      'updateOrgUnit',
      options,
      async (manager): Promise<OrgUnitEntity> => {
        await this.lockOrgUnitTree(manager);

        const { next, previousPath } = await this.readOrgUnitUpdate(
          input,
          manager.getRepository(OrgUnitEntity),
        );
        const saved = await manager.getRepository(OrgUnitEntity).save(next);

        if (saved.path !== previousPath) {
          const descendants = await manager
            .getRepository(OrgUnitEntity)
            .createQueryBuilder('orgUnit')
            .where('orgUnit.deleted_at IS NULL')
            .andWhere('orgUnit.path <@ :previousPath', { previousPath })
            .andWhere('orgUnit.id != :id', { id: saved.id })
            .getMany();

          await Promise.all(
            descendants.map((descendant): Promise<OrgUnitEntity> => {
              const updatedDescendant = manager
                .getRepository(OrgUnitEntity)
                .merge(descendant, {
                  path: descendant.path.replace(previousPath, saved.path),
                });

              return manager
                .getRepository(OrgUnitEntity)
                .save(updatedDescendant);
            }),
          );
        }

        return saved;
      },
    );
  }

  /** The unit as `input` leaves it, from what `repository` reads now. */
  private async readOrgUnitUpdate(
    input: UpdateOrgUnitInput,
    repository: Repository<OrgUnitEntity>,
  ): Promise<{
    readonly next: OrgUnitEntity;
    readonly previousPath: string;
  }> {
    const existing = await this.getOrgUnitOrThrow(input.id, repository);
    const nextParentId =
      input.parentId === undefined ? existing.parentId : input.parentId;
    const parent = nextParentId
      ? await this.getOrgUnitOrThrow(nextParentId, repository)
      : null;
    const nextCode = input.code ?? existing.code;

    if (nextParentId === existing.id) {
      throw new BadRequestException('Org unit cannot be its own parent');
    }

    if (parent && parent.path.startsWith(`${existing.path}.`)) {
      throw new BadRequestException(
        'Org unit cannot be moved under its descendant',
      );
    }

    await this.assertOrgUnitCodeAvailable(nextCode, existing.id, repository);

    const previousPath = existing.path;

    return {
      next: repository.merge(existing, {
        code: nextCode,
        metadata: input.metadataJson
          ? parseMetadataJson(input.metadataJson)
          : existing.metadata,
        name: input.name ?? existing.name,
        parentId: nextParentId,
        path: this.buildOrgUnitPath(existing.id, parent),
        type: input.type ?? existing.type,
      }),
      previousPath,
    };
  }

  private buildOrgUnitPath(id: string, parent: OrgUnitEntity | null): string {
    return `${parent ? parent.path : ROOT_PATH_PREFIX}.${this.buildPathSegment(id)}`;
  }

  async commitOrgUnitTreeDraft(
    input: CommitOrgUnitTreeDraftInput,
    options: OrganizationWriteOptions = {},
  ): Promise<OrgUnitTreeCommitResultObject> {
    if (!input.moves.length) {
      return { orgUnits: [] };
    }

    this.assertUniqueOrgUnitTreeMoves(input.moves);

    return this.runWrite(
      'commitOrgUnitTreeDraft',
      options,
      async (manager): Promise<OrgUnitTreeCommitResultObject> => {
        const repository = manager.getRepository(OrgUnitEntity);
        const orgUnitIds = collectOrgUnitTreeDraftIds(input.moves);

        await this.lockOrgUnitTree(manager);

        const orgUnits = await repository.find({
          where: { deletedAt: IsNull(), id: In(orgUnitIds) },
        });
        const orgUnitById = new Map(
          orgUnits.map((orgUnit): readonly [string, OrgUnitEntity] => [
            orgUnit.id,
            orgUnit,
          ]),
        );

        this.assertOrgUnitTreeDraftReferences(input.moves, orgUnitById);
        this.assertOrgUnitTreeDraftVersions(input.moves, orgUnitById);
        this.assertOrgUnitTreeDraftHierarchy(input.moves, orgUnitById);

        const affectedOrgUnits = new Map<string, OrgUnitEntity>();
        const sortedMoves = sortOrgUnitTreeDraftMoves(input.moves);

        for (const move of sortedMoves) {
          const existing = orgUnitById.get(move.id);

          if (!existing) {
            throw new NotFoundException(`Org unit ${move.id} was not found`);
          }

          // `CommitOrgUnitTreeDraftMoveInput.parentId` is required precisely
          // so a move always states its destination; this coalesce is only a
          // guard against a caller that bypassed validation. Writing
          // `undefined` through `merge` would read as "leave the column
          // alone", which is the one outcome a move must never produce.
          const nextParentId = move.parentId ?? null;
          const parent = nextParentId
            ? (orgUnitById.get(nextParentId) ?? null)
            : null;
          const previousPath = existing.path;

          // Paths here already carry the moves before this one, so this also
          // catches a cycle closed through units the draft does not move.
          if (parent?.path.startsWith(`${previousPath}.`)) {
            throw new BadRequestException(
              'Org unit tree draft cannot create a cycle',
            );
          }

          const nextPath = parent
            ? `${parent.path}.${this.buildPathSegment(existing.id)}`
            : `${ROOT_PATH_PREFIX}.${this.buildPathSegment(existing.id)}`;

          if (
            existing.parentId === nextParentId &&
            existing.path === nextPath
          ) {
            affectedOrgUnits.set(existing.id, existing);
            continue;
          }

          const saved = await repository.save(
            repository.merge(existing, {
              parentId: nextParentId,
              path: nextPath,
            }),
          );

          orgUnitById.set(saved.id, saved);
          affectedOrgUnits.set(saved.id, saved);

          const descendants = await repository
            .createQueryBuilder('orgUnit')
            .where('orgUnit.deleted_at IS NULL')
            .andWhere('orgUnit.path <@ :previousPath', { previousPath })
            .andWhere('orgUnit.id != :id', { id: saved.id })
            .getMany();

          for (const descendant of descendants) {
            const updatedDescendant = await repository.save(
              repository.merge(descendant, {
                path: descendant.path.replace(previousPath, saved.path),
              }),
            );

            orgUnitById.set(updatedDescendant.id, updatedDescendant);
            affectedOrgUnits.set(updatedDescendant.id, updatedDescendant);
          }
        }

        return {
          orgUnits: [...affectedOrgUnits.values()].sort(compareOrgUnitPath),
        };
      },
    );
  }

  /**
   * Counts what stands between an org unit and its retirement. See
   * {@link OrgUnitRetirementImpactObject} for what "open" means.
   */
  async readOrgUnitRetirementImpact(
    id: string,
  ): Promise<OrgUnitRetirementImpactObject> {
    await this.getOrgUnitOrThrow(id);
    const today = this.toDateOnly(new Date());
    const [
      childUnitCount,
      openMembershipCount,
      openManagerResolutionCount,
      viewerGrants,
    ] = await Promise.all([
      this.orgUnitRepository.count({
        where: { deletedAt: IsNull(), parentId: id },
      }),
      this.membershipRepository.count({
        where: createOpenRowWhere<MembershipEntity>({ orgUnitId: id }, today),
      }),
      this.managerResolutionRepository.count({
        where: createOpenRowWhere<ManagerResolutionEntity>(
          {
            scopeId: id,
            scopeType: ManagerResolutionScopeTypeEnum.ORG_UNIT,
          },
          today,
        ),
      }),
      this.readLiveViewerGrants(
        this.dataSource.manager,
        TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
        id,
      ),
    ]);

    return {
      childUnitCount,
      openManagerResolutionCount,
      openMembershipCount,
      templateViewerGrantCount: viewerGrants.length,
    };
  }

  /**
   * Retires an org unit (soft delete; ended memberships keep pointing at it as
   * history).
   *
   * A unit with live child units is always refused, and so is one that a live
   * template viewer grant names, successor or not. A unit that still has open
   * memberships or open `ORG_UNIT` manager rules is refused unless
   * `transferToOrgUnitId` names a live successor; then, in one transaction:
   *
   * - a membership that already started is ended yesterday and continued in
   *   the successor from today, so "who was in this unit" survives;
   * - a membership starting today or later has no history yet and is moved to
   *   the successor as it is;
   * - the unit's open manager rules are ended (or, if they have not started,
   *   removed) — the successor keeps its own manager rather than inheriting
   *   this one.
   *
   * Ended memberships and manager rules never block the delete.
   */
  async deleteOrgUnit(
    id: string,
    { authContext, transferToOrgUnitId }: DeleteOrgUnitOptions = {},
  ): Promise<boolean> {
    await this.getOrgUnitOrThrow(id);

    const write = async (manager: EntityManager): Promise<boolean> => {
      const orgUnitRepository = manager.getRepository(OrgUnitEntity);
      const membershipRepository = manager.getRepository(MembershipEntity);
      const managerResolutionRepository = manager.getRepository(
        ManagerResolutionEntity,
      );
      const today = this.toDateOnly(new Date());

      // Whatever is counted below cannot grow until this transaction ends.
      await this.lockOrgUnitTree(manager);
      await this.lockOrgUnitOrThrow(manager, id, 'pessimistic_write');

      const childCount = await orgUnitRepository.count({
        where: { deletedAt: IsNull(), parentId: id },
      });

      if (childCount > 0) {
        throw new BadRequestException(
          'Org unit with child units cannot be deleted',
        );
      }

      await this.assertUnnamedByViewerGrants(
        manager,
        TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
        id,
      );

      const successorId = transferToOrgUnitId?.trim() || null;

      if (successorId) {
        if (successorId === id) {
          throw new BadRequestException(
            'An org unit cannot be its own successor',
          );
        }

        // Exclusive: nobody may join the successor between the read of its
        // members below and the rows moved into it.
        await this.lockOrgUnitOrThrow(
          manager,
          successorId,
          'pessimistic_write',
        );
      }

      const openMembershipWhere = createOpenRowWhere<MembershipEntity>(
        { orgUnitId: id },
        today,
      );

      // Before the rows, as the membership writes do. No one can join this
      // unit any more, so the members read here cover every row locked next.
      await this.lockPrimaryMemberships(
        manager,
        (await membershipRepository.find({ where: openMembershipWhere })).map(
          (membership) => membership.memberId,
        ),
      );

      const openMemberships = await membershipRepository.find({
        lock: { mode: 'pessimistic_write' },
        where: openMembershipWhere,
      });
      const openManagerResolutions = await managerResolutionRepository.find({
        lock: { mode: 'pessimistic_write' },
        where: createOpenRowWhere<ManagerResolutionEntity>(
          {
            scopeId: id,
            scopeType: ManagerResolutionScopeTypeEnum.ORG_UNIT,
          },
          today,
        ),
      });

      if (
        !successorId &&
        (openMemberships.length > 0 || openManagerResolutions.length > 0)
      ) {
        // The leading sentence is the message this method has always thrown,
        // kept verbatim for hosts that match on it.
        throw new BadRequestException(
          `Org unit with memberships cannot be deleted: ${openMemberships.length} open membership(s) and ${openManagerResolutions.length} open manager rule(s) remain. Pass transferToOrgUnitId to move the memberships to a successor unit and end the manager rules.`,
        );
      }

      if (successorId) {
        const yesterday = shiftDateOnly(today, -1);
        // A member who already sits in the successor in the same position is
        // not given a second, overlapping row there (and would collide with
        // the (member, unit, position, effectiveFrom) key if it started on
        // the same day).
        const successorMemberships = await membershipRepository.find({
          where: createOpenRowWhere<MembershipEntity>(
            { orgUnitId: successorId },
            today,
          ),
        });
        const isAlreadyInSuccessor = (membership: MembershipEntity): boolean =>
          successorMemberships.some(
            (successorMembership) =>
              successorMembership.memberId === membership.memberId &&
              successorMembership.positionId === membership.positionId &&
              (successorMembership.effectiveFrom <= today ||
                successorMembership.effectiveFrom === membership.effectiveFrom),
          );
        const startedMemberships = openMemberships.filter(
          (membership) => membership.effectiveFrom < today,
        );
        const unstartedMemberships = openMemberships.filter(
          (membership) => membership.effectiveFrom >= today,
        );
        const duplicateUnstartedMembershipIds = unstartedMemberships
          .filter(isAlreadyInSuccessor)
          .map((membership) => membership.id);

        // Built before anything below merges into the started rows: `merge`
        // writes into the entity it is given, so reading `effectiveTo` after
        // ending a row would hand its continuation yesterday's date.
        const continuedMemberships = startedMemberships
          .filter((membership) => !isAlreadyInSuccessor(membership))
          .map((membership): MembershipEntity =>
            membershipRepository.create({
              effectiveFrom: today,
              effectiveTo: membership.effectiveTo,
              isPrimary: membership.isPrimary,
              memberId: membership.memberId,
              orgUnitId: successorId,
              positionId: membership.positionId,
            }),
          );

        await membershipRepository.save([
          ...startedMemberships.map((membership): MembershipEntity =>
            membershipRepository.merge(membership, {
              effectiveTo: yesterday,
            }),
          ),
          ...continuedMemberships,
          ...unstartedMemberships
            .filter((membership) => !isAlreadyInSuccessor(membership))
            .map((membership): MembershipEntity =>
              membershipRepository.merge(membership, {
                orgUnitId: successorId,
              }),
            ),
        ]);

        if (duplicateUnstartedMembershipIds.length > 0) {
          await membershipRepository.delete(duplicateUnstartedMembershipIds);
        }

        const startedManagerResolutions = openManagerResolutions.filter(
          (resolution) => resolution.effectiveFrom < today,
        );
        const unstartedManagerResolutionIds = openManagerResolutions
          .filter((resolution) => resolution.effectiveFrom >= today)
          .map((resolution) => resolution.id);

        await managerResolutionRepository.save(
          startedManagerResolutions.map((resolution): ManagerResolutionEntity =>
            managerResolutionRepository.merge(resolution, {
              effectiveTo: yesterday,
            }),
          ),
        );

        if (unstartedManagerResolutionIds.length > 0) {
          await managerResolutionRepository.delete(
            unstartedManagerResolutionIds,
          );
        }
      }

      await orgUnitRepository.softDelete(id);

      return true;
    };

    return this.runWrite('deleteOrgUnit', { authContext }, write);
  }

  async getOrgUnit(id: string): Promise<OrgUnitEntity> {
    return this.getOrgUnitOrThrow(id);
  }

  async listOrgUnits({
    all,
    page,
    pageSize,
    parentId,
    searchText,
    type,
  }: {
    readonly all?: boolean | null;
    readonly page?: number | null;
    readonly pageSize?: number | null;
    readonly parentId?: string | null;
    readonly searchText?: string | null;
    readonly type?: OrgUnitTypeEnum | null;
  } = {}): Promise<readonly OrgUnitEntity[]> {
    return this.orgUnitRepository.find({
      ...createPaginationFindOptions({ all, page, pageSize }),
      order: { path: 'ASC' },
      where: createOrgUnitWhere({ parentId, searchText, type }),
    });
  }

  /**
   * Live units whose code or name contains `searchText`, for the 組織選擇
   * picker. Retired units are never offered. A blank search lists the first
   * units in tree order, like `listOrgUnits`.
   */
  async searchOrgUnitOptions({
    limit,
    searchText,
  }: {
    readonly limit?: number | null;
    readonly searchText?: string | null;
  }): Promise<readonly OrgUnitOptionObject[]> {
    const units = await this.orgUnitRepository.find({
      order: { path: 'ASC' },
      take: normalizeOrgUnitOptionLimit(limit),
      where: createOrgUnitWhere({ searchText: escapeLikePattern(searchText) }),
    });

    return units.map(toOrgUnitOption);
  }

  /**
   * The units behind already-stored 組織選擇 values. Unlike
   * `searchOrgUnitOptions` this includes retired units (`deleted: true`), so a
   * submitted form can still show what was picked. An id that is not a uuid
   * cannot match a unit and is dropped rather than sent to the uuid column.
   */
  async listOrgUnitOptionsByIds(
    ids: readonly string[],
  ): Promise<readonly OrgUnitOptionObject[]> {
    if (ids.length > MAX_ORG_UNIT_OPTION_IDS) {
      throw new BadRequestException(
        `At most ${MAX_ORG_UNIT_OPTION_IDS} org unit ids can be resolved at once`,
      );
    }

    const uuids = [
      ...new Set(
        ids.filter((id) => UUID_PATTERN.test(id)).map((id) => id.toLowerCase()),
      ),
    ];

    if (!uuids.length) {
      return [];
    }

    const units = await this.orgUnitRepository.find({
      order: { path: 'ASC' },
      where: { id: In(uuids) },
      withDeleted: true,
    });

    return units.map(toOrgUnitOption);
  }

  async countOrgUnits({
    parentId,
    searchText,
    type,
  }: {
    readonly parentId?: string | null;
    readonly searchText?: string | null;
    readonly type?: OrgUnitTypeEnum | null;
  } = {}): Promise<number> {
    return this.orgUnitRepository.count({
      where: createOrgUnitWhere({ parentId, searchText, type }),
    });
  }

  async createPosition(
    input: CreatePositionInput,
    options: OrganizationWriteOptions = {},
  ): Promise<PositionEntity> {
    await this.assertPositionCodeAvailable(input.code);

    const entity = this.positionRepository.create({
      code: input.code,
      level: input.level,
      metadata: parseMetadataJson(input.metadataJson),
      name: input.name,
    });

    return this.runWrite('createPosition', options, async (manager) => {
      const repository = manager.getRepository(PositionEntity);

      await this.lockPositionCodes(manager);
      await this.assertPositionCodeAvailable(input.code, undefined, repository);

      return repository.save(entity);
    });
  }

  async updatePosition(
    input: UpdatePositionInput,
    options: OrganizationWriteOptions = {},
  ): Promise<PositionEntity> {
    const existing = await this.getPositionOrThrow(input.id);

    await this.assertPositionCodeAvailable(
      input.code ?? existing.code,
      existing.id,
    );

    const metadata = input.metadataJson
      ? parseMetadataJson(input.metadataJson)
      : null;

    return this.runWrite('updatePosition', options, async (manager) => {
      const repository = manager.getRepository(PositionEntity);

      if (input.code) {
        await this.lockPositionCodes(manager);
        await this.assertPositionCodeAvailable(
          input.code,
          input.id,
          repository,
        );
      }

      const current = await this.lockPositionOrThrow(
        manager,
        input.id,
        'pessimistic_write',
      );

      return repository.save(
        repository.merge(current, {
          code: input.code ?? current.code,
          level: input.level ?? current.level,
          metadata: metadata ?? current.metadata,
          name: input.name ?? current.name,
        }),
      );
    });
  }

  /**
   * Removes a position, refusing while anything still points at it.
   *
   * `PositionEntity` carries no `deleted_at`, so this is a hard delete —
   * unlike `deleteOrgUnit`, which soft-deletes. The referential guards below
   * are therefore the only thing standing between a mistyped position and
   * memberships or manager resolutions left pointing at a row that is gone.
   */
  async deletePosition(
    id: string,
    options: OrganizationWriteOptions = {},
  ): Promise<boolean> {
    // The row's own spelling of its id: the references checked below are text,
    // so an id sent in upper case would match none of them.
    const { id: positionId } = await this.getPositionOrThrow(id);

    await this.assertPositionUnreferenced(this.dataSource.manager, positionId);

    await this.runWrite('deletePosition', options, async (manager) => {
      // Checked again under the lock: a membership or manager rule naming this
      // position may have been committed since the check above.
      await this.lockPositionOrThrow(manager, positionId, 'pessimistic_write');
      await this.assertPositionUnreferenced(manager, positionId);
      await manager.getRepository(PositionEntity).delete(positionId);
    });

    return true;
  }

  /**
   * Locks a position row for the rest of the transaction. A write that points
   * a row at the position takes the shared lock and `deletePosition` the
   * exclusive one, so neither can slip between the other's check and write.
   * Publishing a template and recording an ad-hoc directive take the shared
   * lock too. Saving a template draft does not; publishing it checks again.
   */
  private async lockPositionOrThrow(
    manager: EntityManager,
    id: string,
    mode: 'pessimistic_read' | 'pessimistic_write',
  ): Promise<PositionEntity> {
    const entity = await manager
      .getRepository(PositionEntity)
      .findOne({ lock: { mode }, where: { id } });

    if (!entity) {
      throw new NotFoundException(`Position ${id} was not found`);
    }

    return entity;
  }

  /**
   * Runs the writes that shape the org unit tree one at a time. Each unit's
   * path is built from its ancestors' paths, so locking only the rows a write
   * touches would still let it build on a path another write is changing.
   */
  private async lockOrgUnitTree(manager: EntityManager): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'bpm-org-unit-tree',
    ]);
  }

  /**
   * The position lock's counterpart for an org unit: a write that puts a
   * member or a manager rule under it takes the shared lock, `deleteOrgUnit`
   * the exclusive one. A unit deleted in the meantime is not found.
   */
  private async lockOrgUnitOrThrow(
    manager: EntityManager,
    id: string,
    mode: 'pessimistic_read' | 'pessimistic_write',
  ): Promise<void> {
    const entity = await manager
      .getRepository(OrgUnitEntity)
      .findOne({ lock: { mode }, where: { deletedAt: IsNull(), id } });

    if (!entity) {
      throw new NotFoundException(`Org unit ${id} was not found`);
    }
  }

  /**
   * Runs `lockTarget`, which fails with 404 when the target was deleted. When
   * the row was moved off that target first, the caller's own read is what is
   * out of date, so it is told so (409) instead.
   */
  private async refuseMovedTarget(
    lockTarget: () => Promise<void>,
    isMoved: () => Promise<boolean>,
    message: string,
  ): Promise<void> {
    try {
      await lockTarget();
    } catch (error: unknown) {
      if (error instanceof NotFoundException && (await isMoved())) {
        throw new ConflictException(message);
      }

      throw error;
    }
  }

  /**
   * Runs the writes that decide a member's primary membership one at a time;
   * two inserts have no common row to lock. Every member is locked in one
   * order, after the org unit and position rows and before membership rows.
   */
  private async lockPrimaryMemberships(
    manager: EntityManager,
    memberIds: readonly string[],
  ): Promise<void> {
    if (!memberIds.length) {
      return;
    }

    await manager.query(
      `SELECT pg_advisory_xact_lock(hashtext('bpm-primary-membership'), "key")
       FROM (
         SELECT DISTINCT hashtext("member_id") AS "key"
         FROM unnest($1::text[]) AS "member_id"
         ORDER BY "key"
       ) AS "member_keys"`,
      [[...new Set(memberIds)]],
    );
  }

  /** Runs the writes that set a position code one at a time. */
  private async lockPositionCodes(manager: EntityManager): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'bpm-position-code',
    ]);
  }

  private async lockManagerResolutionScope(
    manager: EntityManager,
    scopeType: ManagerResolutionScopeTypeEnum,
    scopeId: string,
  ): Promise<void> {
    if (scopeType === ManagerResolutionScopeTypeEnum.ORG_UNIT) {
      await this.lockOrgUnitOrThrow(manager, scopeId, 'pessimistic_read');
    }

    if (scopeType === ManagerResolutionScopeTypeEnum.POSITION) {
      await this.lockPositionOrThrow(manager, scopeId, 'pessimistic_read');
    }
  }

  private async assertPositionUnreferenced(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    const membershipCount = await manager
      .getRepository(MembershipEntity)
      .count({ where: { positionId: id } });

    if (membershipCount > 0) {
      throw new BadRequestException(
        'Position with memberships cannot be deleted',
      );
    }

    const managerResolutionCount = await manager
      .getRepository(ManagerResolutionEntity)
      .count({
        where: {
          scopeId: id,
          scopeType: ManagerResolutionScopeTypeEnum.POSITION,
        },
      });

    if (managerResolutionCount > 0) {
      throw new BadRequestException(
        'Position with manager resolutions cannot be deleted',
      );
    }

    await this.assertUnnamedByViewerGrants(
      manager,
      TemplateViewerGrantTargetTypeEnum.POSITION,
      id,
    );
    await this.assertPositionUnreferencedByTemplates(manager, id);
    await this.assertPositionUnreferencedByAdhocDirectives(manager, id);
  }

  /** None, with a warning, when the grant table is not part of the schema. */
  private async readLiveViewerGrants(
    manager: EntityManager,
    targetType: TemplateViewerGrantTargetTypeEnum,
    targetId: string,
  ): Promise<readonly ApprovalTemplateViewerGrantEntity[]> {
    // As in `assertPositionUnreferencedByTemplates`: this module can be
    // mounted on its own.
    if (!this.dataSource.hasMetadata(ApprovalTemplateViewerGrantEntity)) {
      viewerGrantLogger.warn(
        'Template viewer grant metadata is not registered, so org units and positions cannot be checked against viewer grants.',
      );

      return [];
    }

    return manager
      .getRepository(ApprovalTemplateViewerGrantEntity)
      .find({ where: { revokedAt: IsNull(), targetId, targetType } });
  }

  /**
   * Refuses to delete an org unit or position that a live template viewer
   * grant names, naming the templates so the grants can be revoked.
   */
  private async assertUnnamedByViewerGrants(
    manager: EntityManager,
    targetType: TemplateViewerGrantTargetTypeEnum,
    targetId: string,
  ): Promise<void> {
    const grants = await this.readLiveViewerGrants(
      manager,
      targetType,
      targetId,
    );

    if (!grants.length) {
      return;
    }

    const templateIds = [...new Set(grants.map((grant) => grant.templateId))];
    const templates = this.dataSource.hasMetadata(ApprovalTemplateEntity)
      ? await manager.getRepository(ApprovalTemplateEntity).find({
          select: { id: true, name: true },
          where: { id: In(templateIds.slice(0, 3)) },
          withDeleted: true,
        })
      : [];
    const names = templateIds
      .slice(0, 3)
      .map(
        (templateId): string =>
          templates.find((template) => template.id === templateId)?.name ??
          templateId,
      )
      .join(', ');
    const suffix = templateIds.length > 3 ? ', …' : '';
    const subject =
      targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT
        ? 'Org unit'
        : 'Position';

    throw new BadRequestException(
      `${subject} is still named by the viewer grants of ${templateIds.length} approval template(s) (${names}${suffix}) and cannot be deleted. Revoke those grants first.`,
    );
  }

  /**
   * Refuses to delete a position that a live approval template still routes
   * through.
   *
   * A template node can resolve approvers by `POSITION` or
   * `ORG_UNIT_POSITION`, and a node's notification override names recipients
   * the same way. (Directives recorded on a *running* instance live in their
   * own table and are covered separately, below.)
   * `resolvePositionCandidates` throws `ConflictException` when
   * the position has no active membership, so an instance that reaches such a
   * node stops there. The membership guard above already covers a staffed
   * position; this covers the gap where a position is temporarily unstaffed —
   * deleting it then turns a re-staffable outage into a template that can only
   * be repaired by editing and republishing it, because the recreated position
   * gets a new id.
   *
   * Neither this reference nor the ad-hoc one below is a foreign key: both
   * live inside `jsonb`, so nothing in the database stops the delete.
   *
   * `ARCHIVED` versions are excluded: nothing new runs on them.
   */
  private async assertPositionUnreferencedByTemplates(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    // `OrganizationModule` can be mounted on its own (see the package README,
    // "Mounting a single domain module"), in which case the template tables
    // are not part of the schema and there is nothing to check. Say so: a data
    // integrity guard that disappears without a word is how a refactor turns
    // into corrupted references.
    if (!this.dataSource.hasMetadata(ApprovalTemplateVersionEntity)) {
      positionDeletionLogger.warn(
        'Approval template metadata is not registered, so deletePosition cannot check whether a template still routes approvers through this position.',
      );

      return;
    }

    // The `LIKE` is a cheap pre-filter, not the decision: a uuid that appears
    // structurally must also appear textually, so it can only over-select.
    // `readReferencedPositionIds` below is what actually decides, which keeps a
    // stray match on some unrelated field from blocking a delete.
    const versions = await manager
      .getRepository(ApprovalTemplateVersionEntity)
      .createQueryBuilder('version')
      .select([
        'version.id',
        'version.templateId',
        'version.version',
        'version.workflowDefinition',
      ])
      .where('version.status != :archived', {
        archived: ApprovalTemplateVersionStatusEnum.ARCHIVED,
      })
      .andWhere('lower(version.workflow_definition::text) LIKE :needle', {
        needle: `%${id.toLowerCase()}%`,
      })
      .getMany();
    const referencing = versions.filter((version): boolean =>
      [...readReferencedPositionIds(version.workflowDefinition)].some(
        (positionId) => positionId.toLowerCase() === id.toLowerCase(),
      ),
    );

    if (referencing.length) {
      const describe = referencing
        .slice(0, 3)
        .map((version): string => `${version.templateId} v${version.version}`)
        .join(', ');
      const suffix = referencing.length > 3 ? ', …' : '';

      throw new BadRequestException(
        `Position is still used as an approver source by ${referencing.length} approval template version(s) (${describe}${suffix}) and cannot be deleted`,
      );
    }
  }

  /**
   * Refuses to delete a position that a running instance still has a pending
   * ad-hoc directive against.
   *
   * A stage approver can countersign or notify a whole position on the single
   * instance they are deciding. `CONSUMED` and `CANCELLED` directives are
   * finished and cannot resolve anyone again; a `PENDING` one still will.
   *
   * Unlike the template scan, `target_kind` narrows this to a handful of rows,
   * so the `positionId` can be read straight out of the `jsonb` in SQL.
   */
  private async assertPositionUnreferencedByAdhocDirectives(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    if (!this.dataSource.hasMetadata(AdhocDirectiveEntity)) {
      positionDeletionLogger.warn(
        'Ad-hoc directive metadata is not registered, so deletePosition cannot check whether a running instance still targets this position.',
      );

      return;
    }

    const pendingCount = await manager
      .getRepository(AdhocDirectiveEntity)
      .createQueryBuilder('directive')
      .where('directive.status = :status', {
        status: AdhocDirectiveStatusEnum.PENDING,
      })
      .andWhere('directive.target_kind = :targetKind', {
        targetKind: AdhocTargetKindEnum.POSITION,
      })
      .andWhere(
        "lower(directive.target_value ->> 'positionId') = :positionId",
        {
          positionId: id.toLowerCase(),
        },
      )
      .getCount();

    if (pendingCount > 0) {
      throw new BadRequestException(
        `Position is still the target of ${pendingCount} pending ad-hoc directive(s) on running approval instances and cannot be deleted`,
      );
    }
  }

  async listPositions({
    page,
    pageSize,
    searchText,
  }: {
    readonly page?: number | null;
    readonly pageSize?: number | null;
    readonly searchText?: string | null;
  } = {}): Promise<readonly PositionEntity[]> {
    return this.positionRepository.find({
      ...createPaginationFindOptions({ page, pageSize }),
      order: { level: 'DESC', code: 'ASC' },
      where: createPositionWhere({ searchText }),
    });
  }

  async countPositions({
    searchText,
  }: {
    readonly searchText?: string | null;
  } = {}): Promise<number> {
    return this.positionRepository.count({
      where: createPositionWhere({ searchText }),
    });
  }

  async createMembership(
    input: CreateMembershipInput,
    options: OrganizationWriteOptions = {},
  ): Promise<MembershipEntity> {
    await this.assertMembershipReferences(input);
    await this.assertMembershipDateRange(
      input.effectiveFrom,
      input.effectiveTo,
    );

    return this.runWrite('createMembership', options, async (manager) => {
      const repository = manager.getRepository(MembershipEntity);

      await this.lockOrgUnitOrThrow(
        manager,
        input.orgUnitId,
        'pessimistic_read',
      );

      if (input.positionId) {
        await this.lockPositionOrThrow(
          manager,
          input.positionId,
          'pessimistic_read',
        );
      }

      if (input.isPrimary) {
        await this.lockPrimaryMemberships(manager, [input.memberId]);
        await this.clearPrimaryMemberships(manager, input.memberId);
      }

      return repository.save(repository.create(input));
    });
  }

  async updateMembership(
    input: UpdateMembershipInput,
    options: OrganizationWriteOptions = {},
  ): Promise<MembershipEntity> {
    const planned = this.readMembershipUpdate(
      input,
      await this.getMembershipOrThrow(input.id),
    );

    await this.assertMembershipReferences(planned);
    await this.assertMembershipDateRange(
      planned.effectiveFrom,
      planned.effectiveTo,
    );

    return this.runWrite('updateMembership', options, async (manager) => {
      const repository = manager.getRepository(MembershipEntity);

      const isMoved = (next: PlannedMembership): boolean =>
        next.orgUnitId !== planned.orgUnitId ||
        next.positionId !== planned.positionId;

      await this.refuseMovedTarget(
        async (): Promise<void> => {
          await this.lockOrgUnitOrThrow(
            manager,
            planned.orgUnitId,
            'pessimistic_read',
          );

          if (planned.positionId) {
            await this.lockPositionOrThrow(
              manager,
              planned.positionId,
              'pessimistic_read',
            );
          }
        },
        async (): Promise<boolean> => {
          const moved = await repository.findOne({ where: { id: input.id } });

          return (
            moved !== null && isMoved(this.readMembershipUpdate(input, moved))
          );
        },
        `Membership ${input.id} was moved by another request`,
      );

      // Taken even when this write leaves `isPrimary` alone: the row may have
      // become the primary one by the time it is read below.
      await this.lockPrimaryMemberships(manager, [planned.memberId]);

      const current = await repository.findOne({
        lock: { mode: 'pessimistic_write' },
        where: { id: input.id },
      });

      if (!current) {
        throw new NotFoundException(`Membership ${input.id} was not found`);
      }

      const next = this.readMembershipUpdate(input, current);

      if (isMoved(next)) {
        throw new ConflictException(
          `Membership ${input.id} was moved by another request`,
        );
      }

      await this.assertMembershipDateRange(
        next.effectiveFrom,
        next.effectiveTo,
      );

      if (next.isPrimary) {
        await this.clearPrimaryMemberships(manager, current.memberId, input.id);
      }

      return repository.save(repository.merge(current, next));
    });
  }

  /** The membership's values as `input` leaves them. */
  private readMembershipUpdate(
    input: UpdateMembershipInput,
    existing: MembershipEntity,
  ): PlannedMembership {
    return {
      effectiveFrom: input.effectiveFrom ?? existing.effectiveFrom,
      effectiveTo:
        input.effectiveTo === undefined
          ? existing.effectiveTo
          : input.effectiveTo,
      isPrimary: input.isPrimary ?? existing.isPrimary,
      memberId: existing.memberId,
      orgUnitId: input.orgUnitId ?? existing.orgUnitId,
      positionId:
        input.positionId === undefined ? existing.positionId : input.positionId,
    };
  }

  async deleteMembership(
    id: string,
    options: OrganizationWriteOptions = {},
  ): Promise<boolean> {
    await this.getMembershipOrThrow(id);
    await this.runWrite('deleteMembership', options, (manager) =>
      manager.getRepository(MembershipEntity).delete(id),
    );

    return true;
  }

  async listMemberships({
    activeOnly = false,
    memberId,
    orgUnitId,
    page,
    pageSize,
    positionId,
    searchText,
  }: {
    readonly activeOnly?: boolean;
    readonly memberId?: string | null;
    readonly orgUnitId?: string | null;
    readonly page?: number | null;
    readonly pageSize?: number | null;
    readonly positionId?: string | null;
    readonly searchText?: string | null;
  } = {}): Promise<readonly MembershipEntity[]> {
    const filter: MembershipFilter = {
      activeOnly,
      date: this.toDateOnly(new Date()),
      memberId,
      orgUnitId,
      positionId,
    };
    const memberIds = await this.findSearchedMemberIds(filter, searchText);

    if (memberIds && !memberIds.length) {
      return [];
    }

    return this.membershipRepository.find({
      ...createPaginationFindOptions({ page, pageSize }),
      order: { memberId: 'ASC', isPrimary: 'DESC', effectiveFrom: 'DESC' },
      where: createMembershipWhere({ ...filter, memberIds }),
    });
  }

  async countMemberships({
    activeOnly = false,
    memberId,
    orgUnitId,
    positionId,
    searchText,
  }: {
    readonly activeOnly?: boolean;
    readonly memberId?: string | null;
    readonly orgUnitId?: string | null;
    readonly positionId?: string | null;
    readonly searchText?: string | null;
  } = {}): Promise<number> {
    const filter: MembershipFilter = {
      activeOnly,
      date: this.toDateOnly(new Date()),
      memberId,
      orgUnitId,
      positionId,
    };
    const memberIds = await this.findSearchedMemberIds(filter, searchText);

    if (memberIds && !memberIds.length) {
      return 0;
    }

    return this.membershipRepository.count({
      where: createMembershipWhere({ ...filter, memberIds }),
    });
  }

  async createManagerResolution(
    input: CreateManagerResolutionInput,
    options: OrganizationWriteOptions = {},
  ): Promise<ManagerResolutionEntity> {
    await this.assertManagerResolutionReferences(input);
    await this.assertMembershipDateRange(
      input.effectiveFrom,
      input.effectiveTo,
    );

    return this.runWrite(
      'createManagerResolution',
      options,
      async (manager) => {
        const repository = manager.getRepository(ManagerResolutionEntity);

        await this.lockManagerResolutionScope(
          manager,
          input.scopeType,
          input.scopeId,
        );

        return repository.save(repository.create(input));
      },
    );
  }

  async updateManagerResolution(
    input: UpdateManagerResolutionInput,
    options: OrganizationWriteOptions = {},
  ): Promise<ManagerResolutionEntity> {
    const planned = this.readManagerResolutionUpdate(
      input,
      await this.getManagerResolutionOrThrow(input.id),
    );

    await this.assertManagerResolutionReferences(planned);
    await this.assertMembershipDateRange(
      planned.effectiveFrom,
      planned.effectiveTo,
    );

    return this.runWrite(
      'updateManagerResolution',
      options,
      async (manager) => {
        const repository = manager.getRepository(ManagerResolutionEntity);

        const isMoved = (
          next: Pick<ManagerResolutionEntity, 'scopeId' | 'scopeType'>,
        ): boolean =>
          next.scopeId !== planned.scopeId ||
          next.scopeType !== planned.scopeType;

        await this.refuseMovedTarget(
          (): Promise<void> =>
            this.lockManagerResolutionScope(
              manager,
              planned.scopeType,
              planned.scopeId,
            ),
          async (): Promise<boolean> => {
            const moved = await repository.findOne({ where: { id: input.id } });

            return (
              moved !== null &&
              isMoved(this.readManagerResolutionUpdate(input, moved))
            );
          },
          `Manager resolution ${input.id} was moved by another request`,
        );

        const current = await repository.findOne({
          lock: { mode: 'pessimistic_write' },
          where: { id: input.id },
        });

        if (!current) {
          throw new NotFoundException(
            `Manager resolution ${input.id} was not found`,
          );
        }

        const next = this.readManagerResolutionUpdate(input, current);

        if (isMoved(next)) {
          throw new ConflictException(
            `Manager resolution ${input.id} was moved by another request`,
          );
        }

        this.assertManagerIsNotScopedMember(next);

        await this.assertMembershipDateRange(
          next.effectiveFrom,
          next.effectiveTo,
        );

        return repository.save(repository.merge(current, next));
      },
    );
  }

  /** The manager rule's values as `input` leaves them. */
  private readManagerResolutionUpdate(
    input: UpdateManagerResolutionInput,
    existing: ManagerResolutionEntity,
  ): Pick<
    ManagerResolutionEntity,
    | 'effectiveFrom'
    | 'effectiveTo'
    | 'managerMemberId'
    | 'priority'
    | 'scopeId'
    | 'scopeType'
  > {
    return {
      effectiveFrom: input.effectiveFrom ?? existing.effectiveFrom,
      effectiveTo:
        input.effectiveTo === undefined
          ? existing.effectiveTo
          : input.effectiveTo,
      managerMemberId: input.managerMemberId ?? existing.managerMemberId,
      priority: input.priority ?? existing.priority,
      scopeId: input.scopeId ?? existing.scopeId,
      scopeType: input.scopeType ?? existing.scopeType,
    };
  }

  async deleteManagerResolution(
    id: string,
    options: OrganizationWriteOptions = {},
  ): Promise<boolean> {
    await this.getManagerResolutionOrThrow(id);
    await this.runWrite('deleteManagerResolution', options, (manager) =>
      manager.getRepository(ManagerResolutionEntity).delete(id),
    );

    return true;
  }

  async listManagerResolutions({
    activeOnly = false,
    page,
    pageSize,
    scopeId,
    scopeType,
  }: {
    readonly activeOnly?: boolean;
    readonly page?: number | null;
    readonly pageSize?: number | null;
    readonly scopeId?: string | null;
    readonly scopeType?: ManagerResolutionScopeTypeEnum | null;
  } = {}): Promise<readonly ManagerResolutionEntity[]> {
    const date = this.toDateOnly(new Date());

    return this.managerResolutionRepository.find({
      ...createPaginationFindOptions({ page, pageSize }),
      order: { priority: 'DESC', createdAt: 'DESC' },
      where: createManagerResolutionWhere({
        activeOnly,
        date,
        scopeId,
        scopeType,
      }),
    });
  }

  async countManagerResolutions({
    activeOnly = false,
    scopeId,
    scopeType,
  }: {
    readonly activeOnly?: boolean;
    readonly scopeId?: string | null;
    readonly scopeType?: ManagerResolutionScopeTypeEnum | null;
  } = {}): Promise<number> {
    const date = this.toDateOnly(new Date());

    return this.managerResolutionRepository.count({
      where: createManagerResolutionWhere({
        activeOnly,
        date,
        scopeId,
        scopeType,
      }),
    });
  }

  async readOrganizationSummary(): Promise<OrganizationSummaryObject> {
    const [
      orgUnitCount,
      positionCount,
      membershipCount,
      managerResolutionCount,
    ] = await Promise.all([
      this.orgUnitRepository.count({ where: { deletedAt: IsNull() } }),
      this.positionRepository.count(),
      this.membershipRepository.count(),
      this.managerResolutionRepository.count(),
    ]);

    return {
      managerResolutionCount,
      membershipCount,
      orgUnitCount,
      positionCount,
    };
  }

  async resolveManagerMemberId(
    memberId: string,
    effectiveAt = new Date(),
  ): Promise<string | null> {
    const date = this.toDateOnly(effectiveAt);
    const memberships = await this.findActiveMemberships(memberId, date);
    const orgUnits = await this.findMembershipOrgUnits(memberships);
    const positionIds = memberships
      .map((membership) => membership.positionId)
      .filter((positionId): positionId is string => Boolean(positionId));
    const candidatePairs = [
      { scopeId: memberId, scopeType: ManagerResolutionScopeTypeEnum.MEMBER },
      ...orgUnits.map((orgUnit) => ({
        scopeId: orgUnit.id,
        scopeType: ManagerResolutionScopeTypeEnum.ORG_UNIT,
      })),
      ...positionIds.map((positionId) => ({
        scopeId: positionId,
        scopeType: ManagerResolutionScopeTypeEnum.POSITION,
      })),
    ];
    const scopeIds = candidatePairs.map((pair) => pair.scopeId);
    const resolutions = scopeIds.length
      ? await this.managerResolutionRepository.find({
          where: {
            scopeId: In(scopeIds),
            scopeType: In([
              ManagerResolutionScopeTypeEnum.MEMBER,
              ManagerResolutionScopeTypeEnum.ORG_UNIT,
              ManagerResolutionScopeTypeEnum.POSITION,
            ]),
          },
        })
      : [];

    const active = resolutions
      .filter((resolution) =>
        candidatePairs.some(
          (pair) =>
            pair.scopeId === resolution.scopeId &&
            pair.scopeType === resolution.scopeType,
        ),
      )
      .filter((resolution) => this.isDateActive(resolution, date))
      .sort((left, right) => this.compareManagerResolution(left, right));

    return active[0]?.managerMemberId ?? null;
  }

  /**
   * The one way this service writes: a transaction in which the host's write
   * hook, if any, runs before `write`. `write` must go through the `manager`
   * it is given.
   *
   * Opened on `dataSource.manager`, not with `dataSource.transaction`: a host's
   * `typeorm-transactional` replaces the latter with one on another connection
   * while repositories stay on the outer transaction, so the hook and the write
   * would end up on different connections.
   */
  private async runWrite<T>(
    operation: BPMOrganizationWriteOperation,
    { authContext = null }: OrganizationWriteOptions,
    write: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.dataSource.manager.transaction(async (manager): Promise<T> => {
      await this.writeHook?.beforeWrite({ authContext, manager, operation });

      return write(manager);
    });
  }

  private assertUniqueOrgUnitTreeMoves(
    moves: readonly CommitOrgUnitTreeDraftMoveInput[],
  ): void {
    const moveIds = moves.map((move) => move.id);
    const uniqueMoveIds = new Set(moveIds);

    if (uniqueMoveIds.size !== moveIds.length) {
      throw new BadRequestException(
        'Org unit tree draft includes duplicate moves',
      );
    }
  }

  private assertOrgUnitTreeDraftReferences(
    moves: readonly CommitOrgUnitTreeDraftMoveInput[],
    orgUnitById: ReadonlyMap<string, OrgUnitEntity>,
  ): void {
    const missingId = collectOrgUnitTreeDraftIds(moves).find(
      (id) => !orgUnitById.has(id),
    );

    if (missingId) {
      throw new NotFoundException(`Org unit ${missingId} was not found`);
    }
  }

  private assertOrgUnitTreeDraftVersions(
    moves: readonly CommitOrgUnitTreeDraftMoveInput[],
    orgUnitById: ReadonlyMap<string, OrgUnitEntity>,
  ): void {
    const staleMove = moves.find((move) => {
      const orgUnit = orgUnitById.get(move.id);

      return orgUnit
        ? orgUnit.updatedAt.getTime() !== parseBaseUpdatedAt(move).getTime()
        : false;
    });

    if (staleMove) {
      throw new ConflictException(
        `Org unit ${staleMove.id} has changed since this draft was based`,
      );
    }
  }

  private assertOrgUnitTreeDraftHierarchy(
    moves: readonly CommitOrgUnitTreeDraftMoveInput[],
    orgUnitById: ReadonlyMap<string, OrgUnitEntity>,
  ): void {
    for (const move of moves) {
      if (move.id === move.parentId) {
        throw new BadRequestException('Org unit cannot be its own parent');
      }

      const existing = orgUnitById.get(move.id);
      const parent = move.parentId ? orgUnitById.get(move.parentId) : null;

      if (existing && parent?.path.startsWith(`${existing.path}.`)) {
        throw new BadRequestException(
          'Org unit cannot be moved under its descendant',
        );
      }
    }

    assertOrgUnitTreeDraftHasNoCycles(moves);
  }

  private async getOrgUnitOrThrow(
    id: string,
    repository: Repository<OrgUnitEntity> = this.orgUnitRepository,
  ): Promise<OrgUnitEntity> {
    const entity = await repository.findOne({
      where: { deletedAt: IsNull(), id },
    });

    if (!entity) {
      throw new NotFoundException(`Org unit ${id} was not found`);
    }

    return entity;
  }

  private async getPositionOrThrow(id: string): Promise<PositionEntity> {
    const entity = await this.positionRepository.findOne({ where: { id } });

    if (!entity) {
      throw new NotFoundException(`Position ${id} was not found`);
    }

    return entity;
  }

  private async assertOrgUnitCodeAvailable(
    code: string,
    exceptId?: string,
    repository: Repository<OrgUnitEntity> = this.orgUnitRepository,
  ): Promise<void> {
    const existing = await repository.findOne({
      where: {
        code,
        deletedAt: IsNull(),
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
    });

    if (existing) {
      throw new BadRequestException(`Org unit code ${code} is already used`);
    }
  }

  private async assertPositionCodeAvailable(
    code: string,
    exceptId?: string,
    repository: Repository<PositionEntity> = this.positionRepository,
  ): Promise<void> {
    const existing = await repository.findOne({
      where: {
        code,
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
    });

    if (existing) {
      throw new BadRequestException(`Position code ${code} is already used`);
    }
  }

  private async assertMembershipReferences(
    input: CreateMembershipInput,
  ): Promise<void> {
    await this.getOrgUnitOrThrow(input.orgUnitId);

    if (input.positionId) {
      await this.getPositionOrThrow(input.positionId);
    }
  }

  private assertManagerIsNotScopedMember({
    managerMemberId,
    scopeId,
    scopeType,
  }: Pick<
    ManagerResolutionEntity,
    'managerMemberId' | 'scopeId' | 'scopeType'
  >): void {
    if (
      scopeType === ManagerResolutionScopeTypeEnum.MEMBER &&
      scopeId === managerMemberId
    ) {
      throw new BadRequestException('Manager cannot be the scoped member');
    }
  }

  private async assertManagerResolutionReferences(
    input: CreateManagerResolutionInput,
  ): Promise<void> {
    this.assertManagerIsNotScopedMember(input);

    if (input.scopeType === ManagerResolutionScopeTypeEnum.ORG_UNIT) {
      await this.getOrgUnitOrThrow(input.scopeId);
    }

    if (input.scopeType === ManagerResolutionScopeTypeEnum.POSITION) {
      await this.getPositionOrThrow(input.scopeId);
    }
  }

  private async assertMembershipDateRange(
    effectiveFrom: string,
    effectiveTo: string | null | undefined,
  ): Promise<void> {
    if (effectiveTo && effectiveFrom > effectiveTo) {
      throw new BadRequestException(
        'Effective from cannot be after effective to',
      );
    }
  }

  private async clearPrimaryMemberships(
    manager: EntityManager,
    memberId: string,
    exceptId?: string,
  ): Promise<void> {
    await manager.getRepository(MembershipEntity).update(
      {
        isPrimary: true,
        memberId,
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
      { isPrimary: false },
    );
  }

  /**
   * The members whose memberships `searchText` keeps, among those holding a
   * membership that passes `filter`; `null` when there is no search, which
   * reads nothing.
   *
   * The `memberships` and `membershipCount` fields of one request run side by
   * side, and a new search text can arrive before the last one has answered.
   * So a running search is shared by its text, and the lookup of the members
   * under the same filters is shared whatever the text: two lookups resolving
   * the same uncached members at once would both insert the cache rows.
   */
  private async findSearchedMemberIds(
    filter: MembershipFilter,
    searchText: string | null | undefined,
  ): Promise<readonly string[] | null> {
    const trimmedSearchText = searchText?.trim();

    if (!trimmedSearchText) {
      return null;
    }

    const filterKey = [
      filter.activeOnly,
      filter.date,
      filter.memberId ?? null,
      filter.orgUnitId ?? null,
      filter.positionId ?? null,
    ];

    return shareWhileRunning(
      this.membershipSearches,
      JSON.stringify([...filterKey, trimmedSearchText]),
      async (): Promise<readonly string[]> =>
        this.matchSearchCandidates(
          await shareWhileRunning(
            this.membershipCandidateReads,
            JSON.stringify(filterKey),
            (): Promise<MembershipSearchCandidates> =>
              this.readSearchCandidates(filter),
          ),
          trimmedSearchText,
        ),
    );
  }

  /**
   * The members holding a membership that passes `filter`, with what the
   * directory knows of them.
   */
  private async readSearchCandidates(
    filter: MembershipFilter,
  ): Promise<MembershipSearchCandidates> {
    const memberships = await this.membershipRepository.find({
      order: { memberId: 'ASC' },
      select: { id: true, memberId: true },
      where: createMembershipWhere(filter),
    });
    const memberIds = [
      ...new Set(memberships.map((membership): string => membership.memberId)),
    ];
    const members =
      (await this.readIdentityService()?.resolveMembers(memberIds)) ?? [];

    return { memberIds, members };
  }

  private async matchSearchCandidates(
    { memberIds, members }: MembershipSearchCandidates,
    searchText: string,
  ): Promise<readonly string[]> {
    const identityService = this.readIdentityService();

    if (identityService) {
      return identityService.filterMemberIdsBySearch(
        memberIds,
        members,
        searchText,
      );
    }

    return memberIds.filter((memberId): boolean =>
      matchesMemberSearchText(
        { customFields: {}, email: '', memberId, name: '' },
        searchText,
      ),
    );
  }

  /**
   * Looked up at call time rather than injected: `IdentityModule` is a dynamic
   * module the root configures with the host's options, so this module cannot
   * import it (same as `WorkflowEngineQueries.readIdentityService`). `null`
   * when `OrganizationModule` is mounted without it.
   */
  private readIdentityService(): IdentityService | null {
    if (!this.moduleRef) {
      return null;
    }

    try {
      return this.moduleRef.get(IdentityService, { strict: false });
    } catch (error) {
      // Only "not registered" means no identity module; anything else is a
      // real failure and must not pass for a search by member id alone.
      if (error instanceof UnknownElementException) {
        return null;
      }

      throw error;
    }
  }

  private async getMembershipOrThrow(id: string): Promise<MembershipEntity> {
    const entity = await this.membershipRepository.findOne({ where: { id } });

    if (!entity) {
      throw new NotFoundException(`Membership ${id} was not found`);
    }

    return entity;
  }

  private async getManagerResolutionOrThrow(
    id: string,
  ): Promise<ManagerResolutionEntity> {
    const entity = await this.managerResolutionRepository.findOne({
      where: { id },
    });

    if (!entity) {
      throw new NotFoundException(`Manager resolution ${id} was not found`);
    }

    return entity;
  }

  private async findActiveMemberships(
    memberId: string,
    date: string,
  ): Promise<readonly MembershipEntity[]> {
    const memberships = await this.membershipRepository.find({
      where: { memberId },
    });

    return memberships.filter((membership) =>
      this.isDateActive(membership, date),
    );
  }

  private async findMembershipOrgUnits(
    memberships: readonly MembershipEntity[],
  ): Promise<readonly OrgUnitEntity[]> {
    const orgUnitIds = memberships.map((membership) => membership.orgUnitId);

    if (!orgUnitIds.length) {
      return [];
    }

    const directOrgUnits = await this.orgUnitRepository.find({
      where: { deletedAt: IsNull(), id: In(orgUnitIds) },
    });
    const ancestorGroups = await Promise.all(
      directOrgUnits.map((orgUnit) =>
        this.orgUnitRepository
          .createQueryBuilder('orgUnit')
          .where('orgUnit.deleted_at IS NULL')
          .andWhere('orgUnit.path @> :path', { path: orgUnit.path })
          .getMany(),
      ),
    );
    const flattened = ancestorGroups.flat();
    const byId = new Map(
      flattened.map((orgUnit): readonly [string, OrgUnitEntity] => [
        orgUnit.id,
        orgUnit,
      ]),
    );

    return [...byId.values()];
  }

  private buildPathSegment(id: string): string {
    return `n${id.replace(/-/g, '_')}`;
  }

  private toDateOnly(date: Date): string {
    return formatDateOnlyInTimeZone(date, this.organizationTimeZone);
  }

  private isDateActive(
    value: Pick<
      MembershipEntity | ManagerResolutionEntity,
      'effectiveFrom' | 'effectiveTo'
    >,
    date: string,
  ): boolean {
    return (
      value.effectiveFrom <= date &&
      (!value.effectiveTo || value.effectiveTo >= date)
    );
  }

  private compareManagerResolution(
    left: ManagerResolutionEntity,
    right: ManagerResolutionEntity,
  ): number {
    const priorityDiff = right.priority - left.priority;

    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    return (
      this.scopeRank(right.scopeType) - this.scopeRank(left.scopeType) ||
      right.effectiveFrom.localeCompare(left.effectiveFrom)
    );
  }

  private scopeRank(scopeType: ManagerResolutionScopeTypeEnum): number {
    const ranks: Readonly<Record<ManagerResolutionScopeTypeEnum, number>> = {
      [ManagerResolutionScopeTypeEnum.MEMBER]: 3,
      [ManagerResolutionScopeTypeEnum.ORG_UNIT]: 2,
      [ManagerResolutionScopeTypeEnum.POSITION]: 1,
    };

    return ranks[scopeType];
  }
}

function toOrgUnitOption(unit: OrgUnitEntity): OrgUnitOptionObject {
  return {
    code: unit.code,
    deleted: unit.deletedAt != null,
    id: unit.id,
    name: unit.name,
  };
}

function normalizeOrgUnitOptionLimit(limit?: number | null): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    return DEFAULT_ORG_UNIT_OPTION_LIMIT;
  }

  return Math.min(MAX_ORG_UNIT_OPTION_LIMIT, Math.max(1, Math.floor(limit)));
}

/**
 * Makes `%`, `_` and `\` in a user's search text match themselves under
 * `ILIKE`, whose default escape character is a backslash.
 */
function escapeLikePattern(
  searchText?: string | null,
): string | null | undefined {
  return searchText?.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function createOrgUnitWhere({
  parentId,
  searchText,
  type,
}: {
  readonly parentId?: string | null;
  readonly searchText?: string | null;
  readonly type?: OrgUnitTypeEnum | null;
}): FindOptionsWhere<OrgUnitEntity> | FindOptionsWhere<OrgUnitEntity>[] {
  const parentWhere: FindOptionsWhere<OrgUnitEntity> =
    parentId === undefined
      ? {}
      : { parentId: parentId === null ? IsNull() : parentId };
  const baseWhere: FindOptionsWhere<OrgUnitEntity> = {
    deletedAt: IsNull(),
    ...parentWhere,
    ...(type ? { type } : {}),
  };
  const trimmedSearchText = searchText?.trim();

  if (!trimmedSearchText) {
    return baseWhere;
  }

  const searchPattern = `%${trimmedSearchText}%`;

  return [
    { ...baseWhere, code: ILike(searchPattern) },
    { ...baseWhere, name: ILike(searchPattern) },
  ];
}

function createPositionWhere({
  searchText,
}: {
  readonly searchText?: string | null;
}): FindOptionsWhere<PositionEntity> | FindOptionsWhere<PositionEntity>[] {
  const trimmedSearchText = searchText?.trim();

  if (!trimmedSearchText) {
    return {};
  }

  const searchPattern = `%${trimmedSearchText}%`;

  return [{ code: ILike(searchPattern) }, { name: ILike(searchPattern) }];
}

export interface OrganizationWriteOptions {
  /**
   * The caller, handed to `BPMRootRuntimeOptions.organizationWriteHook` as it
   * is. The service does not read it and checks no permission with it.
   */
  readonly authContext?: BPMAuthContext | null;
}

export interface DeleteOrgUnitOptions extends OrganizationWriteOptions {
  /**
   * The live org unit that takes over the retired unit's open memberships.
   * Required when any remain; see `OrganizationService.deleteOrgUnit`.
   */
  readonly transferToOrgUnitId?: string | null;
}

/**
 * Rows that have not ended by `date`: `effectiveTo` empty or on/after it.
 * Unlike the `activeOnly` filters this does not look at `effectiveFrom`, so a
 * row that only starts later still counts.
 */
function createOpenRowWhere<T extends { effectiveTo: string | null }>(
  baseWhere: FindOptionsWhere<T>,
  date: string,
): FindOptionsWhere<T>[] {
  return [
    { ...baseWhere, effectiveTo: IsNull() } as FindOptionsWhere<T>,
    { ...baseWhere, effectiveTo: MoreThanOrEqual(date) } as FindOptionsWhere<T>,
  ];
}

/** Moves a `YYYY-MM-DD` date by whole days, calendar-wise. */
function shiftDateOnly(date: string, days: number): string {
  const dayInMs = 24 * 60 * 60 * 1000;

  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * dayInMs)
    .toISOString()
    .slice(0, 10);
}

/**
 * The promise already running under `key`, or a new one from `start`, which
 * is forgotten once it settles, so the next call reads afresh.
 */
function shareWhileRunning<TValue>(
  running: Map<string, Promise<TValue>>,
  key: string,
  start: () => Promise<TValue>,
): Promise<TValue> {
  const current = running.get(key);

  if (current) {
    return current;
  }

  const started = start().finally((): void => {
    running.delete(key);
  });

  running.set(key, started);

  return started;
}

/** `memberIds`, when given, replaces `memberId`: a search result within it. */
function createMembershipWhere({
  activeOnly,
  date,
  memberId,
  memberIds,
  orgUnitId,
  positionId,
}: MembershipFilter & {
  readonly memberIds?: readonly string[] | null;
}): FindOptionsWhere<MembershipEntity> | FindOptionsWhere<MembershipEntity>[] {
  const baseWhere: FindOptionsWhere<MembershipEntity> = {
    ...(memberId ? { memberId } : {}),
    ...(memberIds ? { memberId: In([...memberIds]) } : {}),
    ...(orgUnitId ? { orgUnitId } : {}),
    ...(positionId ? { positionId } : {}),
  };

  if (!activeOnly) {
    return baseWhere;
  }

  return [
    {
      ...baseWhere,
      effectiveFrom: LessThanOrEqual(date),
      effectiveTo: IsNull(),
    },
    {
      ...baseWhere,
      effectiveFrom: LessThanOrEqual(date),
      effectiveTo: MoreThanOrEqual(date),
    },
  ];
}

function createManagerResolutionWhere({
  activeOnly,
  date,
  scopeId,
  scopeType,
}: {
  readonly activeOnly: boolean;
  readonly date: string;
  readonly scopeId?: string | null;
  readonly scopeType?: ManagerResolutionScopeTypeEnum | null;
}):
  | FindOptionsWhere<ManagerResolutionEntity>
  | FindOptionsWhere<ManagerResolutionEntity>[] {
  const baseWhere: FindOptionsWhere<ManagerResolutionEntity> = {
    ...(scopeId ? { scopeId } : {}),
    ...(scopeType ? { scopeType } : {}),
  };

  if (!activeOnly) {
    return baseWhere;
  }

  return [
    {
      ...baseWhere,
      effectiveFrom: LessThanOrEqual(date),
      effectiveTo: IsNull(),
    },
    {
      ...baseWhere,
      effectiveFrom: LessThanOrEqual(date),
      effectiveTo: MoreThanOrEqual(date),
    },
  ];
}

function createPaginationFindOptions({
  all,
  page,
  pageSize,
}: {
  readonly all?: boolean | null;
  readonly page?: number | null;
  readonly pageSize?: number | null;
}): { readonly skip?: number; readonly take?: number } {
  if (all) {
    return {};
  }

  const normalizedPageSize = normalizePageSize(pageSize);

  if (!normalizedPageSize) {
    return {};
  }

  return {
    skip: (normalizePage(page) - 1) * normalizedPageSize,
    take: normalizedPageSize,
  };
}

function normalizePage(page?: number | null): number {
  if (typeof page !== 'number' || !Number.isFinite(page)) {
    return 1;
  }

  return Math.max(1, Math.floor(page));
}

function normalizePageSize(pageSize?: number | null): number | null {
  if (typeof pageSize !== 'number' || !Number.isFinite(pageSize)) {
    return null;
  }

  const flooredPageSize = Math.max(1, Math.floor(pageSize));

  if (flooredPageSize > MAX_PAGE_SIZE) {
    paginationLogger.warn(
      `Requested pageSize ${flooredPageSize} exceeds the maximum of ${MAX_PAGE_SIZE} and was clamped. ` +
        `To fetch the complete list, pass all: true (or omit pageSize) instead of an oversized pageSize.`,
    );
  }

  return Math.min(MAX_PAGE_SIZE, flooredPageSize);
}

function collectOrgUnitTreeDraftIds(
  moves: readonly CommitOrgUnitTreeDraftMoveInput[],
): readonly string[] {
  return [
    ...new Set(
      moves.flatMap((move) =>
        move.parentId ? [move.id, move.parentId] : [move.id],
      ),
    ),
  ];
}

function parseBaseUpdatedAt(move: CommitOrgUnitTreeDraftMoveInput): Date {
  const baseUpdatedAt = new Date(move.baseUpdatedAt);

  if (Number.isNaN(baseUpdatedAt.getTime())) {
    throw new BadRequestException(
      `Org unit ${move.id} baseUpdatedAt is invalid`,
    );
  }

  return baseUpdatedAt;
}

function assertOrgUnitTreeDraftHasNoCycles(
  moves: readonly CommitOrgUnitTreeDraftMoveInput[],
): void {
  const parentById = new Map(
    moves.map((move): readonly [string, string | null] => [
      move.id,
      move.parentId ?? null,
    ]),
  );

  for (const move of moves) {
    const visited = new Set<string>();
    let parentId = move.parentId;

    while (parentId && parentById.has(parentId)) {
      if (parentId === move.id || visited.has(parentId)) {
        throw new BadRequestException(
          'Org unit tree draft cannot create a cycle',
        );
      }

      visited.add(parentId);
      parentId = parentById.get(parentId) ?? null;
    }
  }
}

function sortOrgUnitTreeDraftMoves(
  moves: readonly CommitOrgUnitTreeDraftMoveInput[],
): readonly CommitOrgUnitTreeDraftMoveInput[] {
  const moveById = new Map(
    moves.map((move): readonly [string, CommitOrgUnitTreeDraftMoveInput] => [
      move.id,
      move,
    ]),
  );

  return [...moves].sort((left, right) => {
    const leftDepth = calculateOrgUnitTreeDraftMoveDepth(left, moveById);
    const rightDepth = calculateOrgUnitTreeDraftMoveDepth(right, moveById);

    return leftDepth - rightDepth || left.id.localeCompare(right.id);
  });
}

function calculateOrgUnitTreeDraftMoveDepth(
  move: CommitOrgUnitTreeDraftMoveInput,
  moveById: ReadonlyMap<string, CommitOrgUnitTreeDraftMoveInput>,
): number {
  let depth = 0;
  let parentId = move.parentId;

  while (parentId && moveById.has(parentId)) {
    depth += 1;
    parentId = moveById.get(parentId)?.parentId ?? null;
  }

  return depth;
}

function compareOrgUnitPath(left: OrgUnitEntity, right: OrgUnitEntity): number {
  return left.path.localeCompare(right.path);
}
