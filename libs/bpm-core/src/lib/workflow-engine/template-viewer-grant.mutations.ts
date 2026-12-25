import { Args, Mutation, Resolver } from '@nestjs/graphql';
import {
  BPMAdminOnly,
  BPMAuthContext,
  BPMCurrentAuthContext,
} from '../bpm-auth';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { AddApprovalTemplateViewerGrantInput } from './dto/approval-template-viewer-grant.input';
import { TemplateViewerGrantService } from './template-viewer-grant.service';

@Resolver()
@BPMAdminOnly()
export class TemplateViewerGrantMutations {
  constructor(
    private readonly templateViewerGrantService: TemplateViewerGrantService,
  ) {}

  @Mutation(() => ApprovalTemplateViewerGrantEntity)
  async addApprovalTemplateViewerGrant(
    @Args('input') input: AddApprovalTemplateViewerGrantInput,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ApprovalTemplateViewerGrantEntity> {
    return this.templateViewerGrantService.addGrant(input, authContext);
  }

  @Mutation(() => ApprovalTemplateViewerGrantEntity)
  async revokeApprovalTemplateViewerGrant(
    @Args('id', { type: () => String }) id: string,
    @BPMCurrentAuthContext() authContext: BPMAuthContext,
  ): Promise<ApprovalTemplateViewerGrantEntity> {
    return this.templateViewerGrantService.revokeGrant(id, authContext);
  }
}
