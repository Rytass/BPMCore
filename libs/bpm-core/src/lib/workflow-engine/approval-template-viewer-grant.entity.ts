import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';

/**
 * An org unit or position that may read every case of one approval template.
 * Rows are never deleted: taking a grant away sets `revokedAt` and
 * `revokedByMemberId`. Created by `TemplateViewerGrants0000000040000`.
 */
@Index(
  'UQ_approval_template_viewer_grants_live',
  ['templateId', 'targetType', 'targetId'],
  { unique: true, where: '"revoked_at" IS NULL' },
)
@Entity('approval_template_viewer_grants')
export class ApprovalTemplateViewerGrantEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'template_id' })
  templateId!: string;

  @Column('text', { name: 'target_type' })
  targetType!: TemplateViewerGrantTargetTypeEnum;

  /** An `org_units` or `positions` id, as `targetType` says. */
  @Column('uuid', { name: 'target_id' })
  targetId!: string;

  /** Also members of the unit's sub-units; always false for a position. */
  @Column('boolean', { default: false, name: 'include_descendants' })
  includeDescendants!: boolean;

  @Column('text', { name: 'created_by_member_id' })
  createdByMemberId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column('text', { name: 'revoked_by_member_id', nullable: true })
  revokedByMemberId!: string | null;

  @Column('timestamptz', { name: 'revoked_at', nullable: true })
  revokedAt!: Date | null;
}
