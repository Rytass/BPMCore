import { ParseUUIDPipe } from '@nestjs/common';
import {
  Args,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { AttachmentEntity } from '../attachment/attachment.entity';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { LaunchFormDraftEntity } from './launch-form-draft.entity';
import { LaunchFormDraftService } from './launch-form-draft.service';

@Resolver(() => LaunchFormDraftEntity)
@BPMAuthenticated()
export class LaunchFormDraftResolver {
  constructor(private readonly draftService: LaunchFormDraftService) {}

  @Query(() => Boolean, {
    description:
      'Whether the host turned launchFormDraftsEnabled on; while it is off the other draft operations answer 403.',
  })
  launchFormDraftsEnabled(): boolean {
    return this.draftService.enabled;
  }

  @Query(() => [LaunchFormDraftEntity], {
    description:
      'The launch forms the signed-in member kept unfinished, newest first; of one template when named.',
  })
  myLaunchFormDrafts(
    @BPMCurrentMemberId() memberId: string,
    @Args(
      'templateId',
      { nullable: true, type: () => String },
      new ParseUUIDPipe({ optional: true }),
    )
    templateId?: string | null,
  ): Promise<readonly LaunchFormDraftEntity[]> {
    return this.draftService.listDrafts(memberId, templateId ?? null);
  }

  @Mutation(() => LaunchFormDraftEntity, {
    description:
      "Keeps the form for later in place of the member's earlier draft of the template. Nothing is validated or submitted.",
  })
  saveLaunchFormDraft(
    @Args('templateId', { type: () => String }, ParseUUIDPipe)
    templateId: string,
    @Args('templateVersionId', { type: () => String }, ParseUUIDPipe)
    templateVersionId: string,
    @Args('formDataJson') formDataJson: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<LaunchFormDraftEntity> {
    return this.draftService.saveDraft({
      formDataJson,
      memberId,
      templateId,
      templateVersionId,
    });
  }

  @Mutation(() => Boolean, {
    description:
      'Answers false when the member keeps no such draft. With updatedAt, only the draft last saved then is deleted.',
  })
  deleteLaunchFormDraft(
    @Args('templateId', { type: () => String }, ParseUUIDPipe)
    templateId: string,
    @BPMCurrentMemberId() memberId: string,
    @Args('updatedAt', { nullable: true, type: () => String })
    updatedAt?: string | null,
  ): Promise<boolean> {
    return this.draftService.deleteDraft(
      memberId,
      templateId,
      updatedAt ?? null,
    );
  }

  @ResolveField(() => String)
  formDataJson(@Parent() draft: LaunchFormDraftEntity): string {
    return JSON.stringify(draft.formData);
  }

  @ResolveField(() => [AttachmentEntity], {
    description:
      'The files the draft names that can still be submitted; one missing here was deleted or is on a case already.',
  })
  attachments(
    @Parent() draft: LaunchFormDraftEntity,
  ): Promise<readonly AttachmentEntity[]> {
    return this.draftService.listUsableAttachments(draft);
  }
}
