import { Args, Mutation, Resolver } from '@nestjs/graphql';
import {
  BPMAdminOnly,
  BPMAuthContext,
  BPMCurrentAuthContext,
} from '../bpm-auth';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import { OrganizationService } from './organization.service';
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
  CreateOrgUnitInput,
  UpdateOrgUnitInput,
} from './dto/org-unit.input';
import { OrgUnitTreeCommitResultObject } from './org-unit-tree-commit-result.object';
import {
  CreatePositionInput,
  UpdatePositionInput,
} from './dto/position.input';

@Resolver()
@BPMAdminOnly()
export class OrganizationMutations {
  constructor(private readonly organizationService: OrganizationService) {}

  @Mutation(() => OrgUnitEntity)
  async createOrgUnit(
    @Args('input') input: CreateOrgUnitInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<OrgUnitEntity> {
    return this.organizationService.createOrgUnit(input, {
      authContext,
    });
  }

  @Mutation(() => OrgUnitEntity)
  async updateOrgUnit(
    @Args('input') input: UpdateOrgUnitInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<OrgUnitEntity> {
    return this.organizationService.updateOrgUnit(input, {
      authContext,
    });
  }

  @Mutation(() => OrgUnitTreeCommitResultObject)
  async commitOrgUnitTreeDraft(
    @Args('input') input: CommitOrgUnitTreeDraftInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<OrgUnitTreeCommitResultObject> {
    return this.organizationService.commitOrgUnitTreeDraft(input, {
      authContext,
    });
  }

  @Mutation(() => Boolean, {
    description:
      'Retires an org unit (soft delete). Refused while live child units or live template viewer grants naming the unit remain, or while open memberships or ORG_UNIT manager rules remain and transferToOrgUnitId is not given; with it, open memberships move to that unit and the manager rules are ended.',
  })
  async deleteOrgUnit(
    @Args('id', { type: () => String }) id: string,
    @Args('transferToOrgUnitId', { nullable: true, type: () => String })
    transferToOrgUnitId: string | null | undefined,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.organizationService.deleteOrgUnit(id, {
      authContext,
      transferToOrgUnitId,
    });
  }

  @Mutation(() => PositionEntity)
  async createPosition(
    @Args('input') input: CreatePositionInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<PositionEntity> {
    return this.organizationService.createPosition(input, {
      authContext,
    });
  }

  @Mutation(() => PositionEntity)
  async updatePosition(
    @Args('input') input: UpdatePositionInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<PositionEntity> {
    return this.organizationService.updatePosition(input, {
      authContext,
    });
  }

  @Mutation(() => Boolean)
  async deletePosition(
    @Args('id', { type: () => String }) id: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.organizationService.deletePosition(id, {
      authContext,
    });
  }

  @Mutation(() => Boolean)
  async deleteMembership(
    @Args('id', { type: () => String }) id: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.organizationService.deleteMembership(id, {
      authContext,
    });
  }

  @Mutation(() => MembershipEntity)
  async createMembership(
    @Args('input') input: CreateMembershipInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<MembershipEntity> {
    return this.organizationService.createMembership(input, {
      authContext,
    });
  }

  @Mutation(() => MembershipEntity)
  async updateMembership(
    @Args('input') input: UpdateMembershipInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<MembershipEntity> {
    return this.organizationService.updateMembership(input, {
      authContext,
    });
  }

  @Mutation(() => ManagerResolutionEntity)
  async createManagerResolution(
    @Args('input') input: CreateManagerResolutionInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ManagerResolutionEntity> {
    return this.organizationService.createManagerResolution(input, {
      authContext,
    });
  }

  @Mutation(() => ManagerResolutionEntity)
  async updateManagerResolution(
    @Args('input') input: UpdateManagerResolutionInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ManagerResolutionEntity> {
    return this.organizationService.updateManagerResolution(input, {
      authContext,
    });
  }

  @Mutation(() => Boolean)
  async deleteManagerResolution(
    @Args('id', { type: () => String }) id: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.organizationService.deleteManagerResolution(id, {
      authContext,
    });
  }
}
