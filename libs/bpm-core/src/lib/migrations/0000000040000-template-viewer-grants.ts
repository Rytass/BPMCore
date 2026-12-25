import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Org units and positions that may read every case of one approval template.
 * Rows are never deleted (a revoke stamps `revoked_at`), so the unique index
 * covers live rows only. `target_id` has no foreign key: it names an org unit
 * or a position, as `target_type` says.
 */
export class TemplateViewerGrants0000000040000 implements MigrationInterface {
  name = 'TemplateViewerGrants0000000040000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "approval_template_viewer_grants" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "template_id" uuid NOT NULL
          REFERENCES "approval_templates"("id"),
        "target_type" text NOT NULL
          CHECK ("target_type" IN ('ORG_UNIT', 'POSITION')),
        "target_id" uuid NOT NULL,
        "include_descendants" boolean NOT NULL DEFAULT false,
        "created_by_member_id" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "revoked_by_member_id" text NULL,
        "revoked_at" timestamptz NULL
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_approval_template_viewer_grants_live"
      ON "approval_template_viewer_grants" ("template_id", "target_type", "target_id")
      WHERE "revoked_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "approval_template_viewer_grants"`,
    );
  }
}
