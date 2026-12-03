import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { BPMAiConversationEntity } from './ai-conversation.entity';
import { BPMAiConversationMutations } from './ai-conversation.mutations';
import { BPMAiConversationQueries } from './ai-conversation.queries';
import { BPMAiConversationService } from './ai-conversation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([BPMAiConversationEntity, ApprovalTemplateEntity]),
  ],
  providers: [
    BPMAiConversationMutations,
    BPMAiConversationQueries,
    BPMAiConversationService,
  ],
  exports: [BPMAiConversationService],
})
export class BPMAiConversationModule {}
