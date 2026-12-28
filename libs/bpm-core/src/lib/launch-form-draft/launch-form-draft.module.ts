import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AttachmentEntity } from '../attachment/attachment.entity';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { LaunchFormDraftEntity } from './launch-form-draft.entity';
import { LaunchFormDraftResolver } from './launch-form-draft.resolver';
import { LaunchFormDraftService } from './launch-form-draft.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApprovalTemplateVersionEntity,
      AttachmentEntity,
      LaunchFormDraftEntity,
    ]),
  ],
  providers: [LaunchFormDraftResolver, LaunchFormDraftService],
  exports: [LaunchFormDraftService],
})
export class LaunchFormDraftModule {}
