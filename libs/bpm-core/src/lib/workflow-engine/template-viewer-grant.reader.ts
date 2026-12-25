import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { isMembershipEffectiveOn } from '../organization/membership-effective';
import { MembershipEntity } from '../organization/membership.entity';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';

/**
 * Which templates' viewer grants name a member. It reads grants and the
 * organization only: the read policy's exclusions are the engine's to take off.
 */
@Injectable()
export class TemplateViewerGrantReader {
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
    const memberUnits = memberships.flatMap(
      (membership) => unitsById.get(membership.orgUnitId) ?? [],
    );
    const positionIds = new Set(
      memberships.flatMap((membership) => membership.positionId ?? []),
    );
    const granted = grants.filter((grant): boolean => {
      if (grant.targetType === TemplateViewerGrantTargetTypeEnum.POSITION) {
        return positionIds.has(grant.targetId);
      }

      const target = unitsById.get(grant.targetId);

      return (
        target !== undefined &&
        memberUnits.some(
          (unit) =>
            unit.id === target.id ||
            (grant.includeDescendants &&
              unit.path.startsWith(`${target.path}.`)),
        )
      );
    });

    return [...new Set(granted.map((grant) => grant.templateId.toLowerCase()))];
  }

  private async readLiveOrgUnits(
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, OrgUnitEntity>> {
    const units = await this.orgUnitRepository.find({
      where: { id: In([...new Set(ids)]) },
    });

    return new Map(
      units.filter((unit) => !unit.deletedAt).map((unit) => [unit.id, unit]),
    );
  }
}
