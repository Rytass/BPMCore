import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { isMembershipEffectiveOn } from '../organization/membership-effective';
import { MembershipEntity } from '../organization/membership.entity';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';

/** Whom a viewer grant names. */
export type TemplateViewerGrantTarget = Pick<
  ApprovalTemplateViewerGrantEntity,
  'includeDescendants' | 'targetId' | 'targetType'
>;

/**
 * Which templates' viewer grants name a member, and how many members a set of
 * targets names; both directions use one rule. It reads grants and the
 * organization only: the read policy's exclusions are the engine's to take off.
 */
@Injectable()
export class TemplateViewerGrantReader {
  private readonly logger = new Logger(TemplateViewerGrantReader.name);
  private missingEntityLogged = false;

  constructor(
    @InjectRepository(ApprovalTemplateViewerGrantEntity)
    private readonly grantRepository: Repository<ApprovalTemplateViewerGrantEntity>,
    @InjectRepository(MembershipEntity)
    private readonly membershipRepository: Repository<MembershipEntity>,
    @InjectRepository(OrgUnitEntity)
    private readonly orgUnitRepository: Repository<OrgUnitEntity>,
  ) {}

  /**
   * Lower-case ids of the templates with a live grant naming `memberId` on
   * `today` (`YYYY-MM-DD` in the organization time zone). Every membership in
   * effect counts, primary or not; a unit grant with `includeDescendants` also
   * names the members of its sub-units; a soft-deleted unit grants nothing.
   */
  async readGrantedTemplateIds(
    memberId: string,
    today: string,
  ): Promise<readonly string[]> {
    if (!this.isGrantEntityRegistered()) {
      return [];
    }

    const grants = await this.grantRepository.find({
      where: { revokedAt: IsNull() },
    });

    if (!grants.length) {
      return [];
    }

    const memberships = (
      await this.membershipRepository.find({ where: { memberId } })
    ).filter((membership) => isMembershipEffectiveOn(membership, today));

    if (!memberships.length) {
      return [];
    }

    const unitsById = await this.readLiveOrgUnits([
      ...memberships.map((membership) => membership.orgUnitId),
      ...grants
        .filter(
          (grant) =>
            grant.targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
        )
        .map((grant) => grant.targetId),
    ]);
    const granted = grants.filter((grant): boolean =>
      memberships.some((membership) =>
        namesMembership(grant, membership, unitsById),
      ),
    );

    return [...new Set(granted.map((grant) => grant.templateId.toLowerCase()))];
  }

  /**
   * Distinct members that grants to `targets` (lower-case ids) would name on
   * `today`, by the same rule as {@link readGrantedTemplateIds}.
   */
  async countNamedMembers(
    targets: readonly TemplateViewerGrantTarget[],
    today: string,
  ): Promise<number> {
    if (!targets.length) {
      return 0;
    }

    const unitsById = await this.readLiveOrgUnits();
    const unitIds = [...unitsById.values()]
      .filter((unit) =>
        targets.some(
          (target) =>
            target.targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT &&
            namesUnit(target, unit, unitsById),
        ),
      )
      .map((unit) => unit.id);
    const positionIds = targets
      .filter(
        (target) =>
          target.targetType === TemplateViewerGrantTargetTypeEnum.POSITION,
      )
      .map((target) => target.targetId);
    // Narrows the read only; `namesMembership` below decides.
    const where = [
      ...(unitIds.length ? [{ orgUnitId: In(unitIds) }] : []),
      ...(positionIds.length ? [{ positionId: In(positionIds) }] : []),
    ];

    if (!where.length) {
      return 0;
    }

    const memberships = await this.membershipRepository.find({ where });

    return new Set(
      memberships
        .filter(
          (membership) =>
            isMembershipEffectiveOn(membership, today) &&
            targets.some((target) =>
              namesMembership(target, membership, unitsById),
            ),
        )
        .map((membership) => membership.memberId),
    ).size;
  }

  /**
   * False, with one warning, when the host lists its TypeORM entities itself
   * and leaves the grant entity out: no grant can exist there, and case reads
   * must go on as they did before grants.
   */
  private isGrantEntityRegistered(): boolean {
    if (
      this.grantRepository.manager.connection.hasMetadata(
        ApprovalTemplateViewerGrantEntity,
      )
    ) {
      return true;
    }

    if (!this.missingEntityLogged) {
      this.missingEntityLogged = true;
      this.logger.warn(
        'ApprovalTemplateViewerGrantEntity is not registered with TypeORM, so template viewer grants open nothing.',
      );
    }

    return false;
  }

  /** The live units among `ids`, or every live unit when `ids` is omitted. */
  private async readLiveOrgUnits(
    ids?: readonly string[],
  ): Promise<ReadonlyMap<string, OrgUnitEntity>> {
    const units = await this.orgUnitRepository.find(
      ids ? { where: { id: In([...new Set(ids)]) } } : {},
    );

    return new Map(
      units.filter((unit) => !unit.deletedAt).map((unit) => [unit.id, unit]),
    );
  }
}

/** Whether a unit grant covers `unit`; `unitsById` holds live units only. */
function namesUnit(
  target: TemplateViewerGrantTarget,
  unit: OrgUnitEntity,
  unitsById: ReadonlyMap<string, OrgUnitEntity>,
): boolean {
  const named = unitsById.get(target.targetId);

  return (
    named !== undefined &&
    (unit.id === named.id ||
      (target.includeDescendants && unit.path.startsWith(`${named.path}.`)))
  );
}

/** Whether `target` names the holder of `membership`, already in effect. */
function namesMembership(
  target: TemplateViewerGrantTarget,
  membership: MembershipEntity,
  unitsById: ReadonlyMap<string, OrgUnitEntity>,
): boolean {
  if (target.targetType === TemplateViewerGrantTargetTypeEnum.POSITION) {
    return membership.positionId === target.targetId;
  }

  const unit = unitsById.get(membership.orgUnitId);

  return unit !== undefined && namesUnit(target, unit, unitsById);
}
