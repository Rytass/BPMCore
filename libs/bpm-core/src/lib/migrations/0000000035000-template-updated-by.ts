import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds `approval_templates.updated_by_member_id`: the member who last created,
 * edited, saved a draft of or published the template, shown as the "last
 * edited by" column of the template list. Nullable and not backfilled; older
 * rows read as unknown. `down` drops the column.
 */
export class TemplateUpdatedBy0000000035000 implements MigrationInterface {
  name = 'TemplateUpdatedBy0000000035000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "approval_templates"
      ADD COLUMN IF NOT EXISTS "updated_by_member_id" text
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "approval_templates"
      DROP COLUMN IF EXISTS "updated_by_member_id"
    `);
  }
}
