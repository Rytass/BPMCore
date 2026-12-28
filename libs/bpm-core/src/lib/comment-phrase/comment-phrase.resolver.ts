import { ParseUUIDPipe } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { CommentPhraseEntity } from './comment-phrase.entity';
import { CommentPhraseService } from './comment-phrase.service';

@Resolver(() => CommentPhraseEntity)
@BPMAuthenticated()
export class CommentPhraseResolver {
  constructor(private readonly commentPhraseService: CommentPhraseService) {}

  @Query(() => Boolean, {
    description:
      'Whether the host turned commentPhrasesEnabled on; while it is off the other phrase operations answer 403.',
  })
  commentPhrasesEnabled(): boolean {
    return this.commentPhraseService.enabled;
  }

  @Query(() => [CommentPhraseEntity], {
    description: 'The comments the signed-in member keeps to reuse.',
  })
  myCommentPhrases(
    @BPMCurrentMemberId() memberId: string,
  ): Promise<readonly CommentPhraseEntity[]> {
    return this.commentPhraseService.listPhrases(memberId);
  }

  @Mutation(() => CommentPhraseEntity)
  addCommentPhrase(
    @Args('phrase') phrase: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<CommentPhraseEntity> {
    return this.commentPhraseService.addPhrase(memberId, phrase);
  }

  @Mutation(() => Boolean, {
    description: 'Answers false when the member keeps no such phrase.',
  })
  deleteCommentPhrase(
    @Args('id', { type: () => ID }, ParseUUIDPipe) id: string,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<boolean> {
    return this.commentPhraseService.deletePhrase(memberId, id);
  }
}
