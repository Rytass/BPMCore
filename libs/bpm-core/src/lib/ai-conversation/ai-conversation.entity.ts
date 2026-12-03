import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One saved conversation between a member and the template-workspace AI
 * assistant. `messagesJson` is opaque to the backend: the browser writes the
 * AI SDK `UIMessage[]` plus its own metadata, and the backend only checks that
 * it parses as JSON and stays under the size limit.
 */
@Entity('bpm_ai_conversations')
@Index('IDX_bpm_ai_conversations_template_member', ['templateId', 'memberId'])
@ObjectType('BPMAiConversation')
export class BPMAiConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id!: string;

  @Column('uuid', { name: 'template_id' })
  @Field(() => ID)
  templateId!: string;

  @Column('varchar', { name: 'member_id' })
  @Field()
  memberId!: string;

  @Column('varchar', { length: 200 })
  @Field()
  title!: string;

  @Column('text', { name: 'messages_json' })
  @Field({
    description:
      'Opaque JSON written by the browser. Not selected by the list query; ask for it only through bpmAiConversation.',
  })
  messagesJson!: string;

  @Column('int', { default: 0, name: 'change_count' })
  @Field(() => Int)
  changeCount!: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @Field()
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  @Field()
  updatedAt!: Date;
}
