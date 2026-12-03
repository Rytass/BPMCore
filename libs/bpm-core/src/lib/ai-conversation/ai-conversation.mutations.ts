import { Args, ID, Int, Mutation, Resolver } from '@nestjs/graphql';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { BPMAiConversationEntity } from './ai-conversation.entity';
import { BPMAiConversationService } from './ai-conversation.service';

@Resolver(() => BPMAiConversationEntity)
@BPMAuthenticated()
export class BPMAiConversationMutations {
  constructor(private readonly conversationService: BPMAiConversationService) {}

  @Mutation(() => BPMAiConversationEntity)
  saveBPMAiConversation(
    @Args('id', { nullable: true, type: () => ID })
    id: string | null | undefined,
    @Args('templateId', { type: () => ID }) templateId: string,
    @Args('title') title: string,
    @Args('messagesJson') messagesJson: string,
    @Args('changeCount', { type: () => Int }) changeCount: number,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<BPMAiConversationEntity> {
    return this.conversationService.save({
      changeCount,
      id,
      memberId,
      messagesJson,
      templateId,
      title,
    });
  }

  @Mutation(() => BPMAiConversationEntity)
  renameBPMAiConversation(
    @Args('id', { type: () => ID }) id: string,
    @Args('title') title: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<BPMAiConversationEntity> {
    return this.conversationService.rename({ id, memberId, title });
  }

  @Mutation(() => Boolean)
  deleteBPMAiConversation(
    @Args('id', { type: () => ID }) id: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<boolean> {
    return this.conversationService.delete({ id, memberId });
  }
}
