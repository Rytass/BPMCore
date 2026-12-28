import { MigrationInterface, QueryRunner } from 'typeorm';

/** Launch forms a member keeps unfinished, one per member and template. */
export class LaunchFormDrafts0000000042000 implements MigrationInterface {
  name = 'LaunchFormDrafts0000000042000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "launch_form_drafts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "member_id" text NOT NULL,
        "template_id" uuid NOT NULL
          REFERENCES "approval_templates"("id") ON DELETE CASCADE,
        "template_version_id" uuid NOT NULL
          REFERENCES "approval_template_versions"("id") ON DELETE CASCADE,
        "form_data" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_launch_form_drafts_member_template"
          UNIQUE ("member_id", "template_id")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "launch_form_drafts"`);
  }
}
