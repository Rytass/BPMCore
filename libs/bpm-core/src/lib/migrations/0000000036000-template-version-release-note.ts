import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A free-text note the publisher can leave on a template version, shown in the
 * version history. Nullable: existing versions and drafts have none.
 */
export class TemplateVersionReleaseNote0000000036000
  implements MigrationInterface
{
  name = 'TemplateVersionReleaseNote0000000036000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "approval_template_versions" ADD COLUMN IF NOT EXISTS "release_note" text`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "approval_template_versions" DROP COLUMN IF EXISTS "release_note"`,
    );
  }
}
