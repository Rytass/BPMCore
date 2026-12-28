import { Field, ID, ObjectType } from '@nestjs/graphql';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * A comment a member keeps to reuse when they approve, reject, return or
 * transfer. It is private to `memberId`: nobody else can list or delete it,
 * and it has no link to the decisions it was used in, so deleting it changes
 * no stored comment. Created by `CommentPhrases0000000041000`.
 */
@Entity('member_comment_phrases')
@Unique('UQ_member_comment_phrases_member_phrase', ['memberId', 'phrase'])
@ObjectType('CommentPhrase')
export class CommentPhraseEntity {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id!: string;

  @Column('text', { name: 'member_id' })
  memberId!: string;

  @Column('text')
  @Field()
  phrase!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @Field()
  createdAt!: Date;
}
