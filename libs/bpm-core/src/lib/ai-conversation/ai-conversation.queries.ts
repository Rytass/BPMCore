import { Args, ID, Query, Resolver } from '@nestjs/graphql';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { BPMAiConversationEntity } from './ai-conversation.entity';
import { BPMAiConversationService } from './ai-conversation.service';

@Resolver(() => BPMAiConversationEntity)
@BPMAuthenticated()
export class BPMAiConversationQueries {
  constructor(private readonly conversationService: BPMAiConversationService) {}

  @Query(() => [BPMAiConversationEntity])
  bpmAiConversations(
    @Args('templateId', { type: () => ID }) templateId: string,
    @Args('search', { nullable: true, type: () => String })
    search: string | null | undefined,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<readonly BPMAiConversationEntity[]> {
    return this.conversationService.list({ memberId, search, templateId });
  }

  @Query(() => BPMAiConversationEntity, { nullable: true })
  bpmAiConversation(
    @Args('id', { type: () => ID }) id: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<BPMAiConversationEntity | null> {
    return this.conversationService.read({ id, memberId });
  }
}
