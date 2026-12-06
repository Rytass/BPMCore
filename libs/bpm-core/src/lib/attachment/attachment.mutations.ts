import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { AttachmentEntity } from './attachment.entity';
import { AttachmentService } from './attachment.service';
import { SupplementInstanceAttachmentInput } from './dto/supplement-instance-attachment.input';
import { UploadAttachmentInput } from './dto/upload-attachment.input';

@Resolver()
@BPMAuthenticated()
export class AttachmentMutations {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Mutation(() => AttachmentEntity)
  async uploadAttachment(
    @Args('input') input: UploadAttachmentInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AttachmentEntity> {
    return this.attachmentService.uploadAttachment({
      ...input,
      uploaderMemberId: currentMemberId,
    });
  }

  /**
   * Adds an attachment to a closed case (ADR 29 §2). Who may is the template's
   * `supplementAttachments` policy; the service answers 403 or 409 otherwise.
   */
  @Mutation(() => AttachmentEntity)
  async supplementInstanceAttachment(
    @Args('input') input: SupplementInstanceAttachmentInput,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<AttachmentEntity> {
    return this.attachmentService.supplementInstanceAttachment(
      input,
      currentMemberId,
    );
  }
}
