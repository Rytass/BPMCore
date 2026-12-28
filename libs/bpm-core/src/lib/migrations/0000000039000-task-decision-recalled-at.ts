import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When a signer took their approval back, on the decision row itself, so a
 * host no longer has to match decisions against `TASK_RECALLED` records.
 *
 * Recalls made before the column existed are filled in from those records,
 * which name the decision in `payload.decisionId`. NULL means the decision
 * stands.
 */
export class TaskDecisionRecalledAt0000000039000 implements MigrationInterface {
  name = 'TaskDecisionRecalledAt0000000039000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "task_decisions"
      ADD COLUMN IF NOT EXISTS "recalled_at" timestamptz NULL
    `);
    await queryRunner.query(`
      UPDATE "task_decisions" AS "decision"
      SET "recalled_at" = "log"."created_at"
      FROM "activity_logs" AS "log"
      WHERE "log"."event_type" = 'TASK_RECALLED'
        AND "log"."task_id" = "decision"."task_id"
        AND "log"."payload" ->> 'decisionId' = "decision"."id"::text
        AND "decision"."recalled_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "task_decisions"
      DROP COLUMN IF EXISTS "recalled_at"
    `);
  }
}
