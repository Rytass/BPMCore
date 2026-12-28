import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommentPhraseEntity } from './comment-phrase.entity';
import { CommentPhraseResolver } from './comment-phrase.resolver';
import { CommentPhraseService } from './comment-phrase.service';

@Module({
  imports: [TypeOrmModule.forFeature([CommentPhraseEntity])],
  providers: [CommentPhraseResolver, CommentPhraseService],
  exports: [CommentPhraseService],
})
export class CommentPhraseModule {}
