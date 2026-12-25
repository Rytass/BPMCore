import { Args, Int, Query, Resolver } from '@nestjs/graphql';
import {
  BPMAdminOnly,
  BPMAuthContext,
  BPMCurrentAuthContext,
} from '../bpm-auth';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { ApprovalTemplateViewerGrantTargetInput } from './dto/approval-template-viewer-grant.input';
import { TemplateViewerGrantService } from './template-viewer-grant.service';

@Resolver()
@BPMAdminOnly()
export class TemplateViewerGrantQueries {
  constructor(
    private readonly templateViewerGrantService: TemplateViewerGrantService,
  ) {}

  @Query(() => [ApprovalTemplateViewerGrantEntity])
  async approvalTemplateViewerGrants(
    @Args('templateId', { type: () => String }) templateId: string,
    @Args('includeRevoked', { nullable: true, type: () => Boolean })
    includeRevoked?: boolean | null,
  ): Promise<readonly ApprovalTemplateViewerGrantEntity[]> {
    return this.templateViewerGrantService.listGrants(templateId, {
      includeRevoked: includeRevoked === true,
    });
  }

  @Query(() => Boolean, {
    description:
      'False when the workflow read policy excludes the template, so it cannot have viewer grants.',
  })
  async approvalTemplateViewerGrantsAllowed(
    @Args('templateId', { type: () => String }) templateId: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.templateViewerGrantService.canHaveGrants(
      templateId,
      authContext,
    );
  }

  @Query(() => Int, {
    description:
      'How many distinct members viewer grants to these targets would name today.',
  })
  async approvalTemplateViewerGrantMemberCount(
    @Args('targets', { type: () => [ApprovalTemplateViewerGrantTargetInput] })
    targets: readonly ApprovalTemplateViewerGrantTargetInput[],
  ): Promise<number> {
    return this.templateViewerGrantService.countQualifiedMembers(
      targets.map((target) => ({
        includeDescendants: target.includeDescendants === true,
        targetId: target.targetId,
        targetType: target.targetType,
      })),
    );
  }
}
