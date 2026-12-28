import { Field, ID, ObjectType } from '@nestjs/graphql';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * What a member had filled in on the launch page and kept for later, one per
 * template. It is not a case: it has no number, no approver and no history,
 * and nobody but `memberId` can read it. Created by
 * `LaunchFormDrafts0000000042000`.
 */
@Entity('launch_form_drafts')
@Unique('UQ_launch_form_drafts_member_template', ['memberId', 'templateId'])
@ObjectType('LaunchFormDraft')
export class LaunchFormDraftEntity {
  @PrimaryGeneratedColumn('uuid')
  @Field(() => ID)
  id!: string;

  @Column('text', { name: 'member_id' })
  memberId!: string;

  @Column('uuid', { name: 'template_id' })
  @Field()
  templateId!: string;

  /** The version whose form was filled in; the current one may be newer. */
  @Column('uuid', { name: 'template_version_id' })
  @Field()
  templateVersionId!: string;

  @Column('jsonb', { name: 'form_data' })
  formData!: Readonly<Record<string, unknown>>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Written by the service: a repeated save goes through an upsert. */
  @Column('timestamptz', { default: () => 'now()', name: 'updated_at' })
  @Field()
  updatedAt!: Date;
}
