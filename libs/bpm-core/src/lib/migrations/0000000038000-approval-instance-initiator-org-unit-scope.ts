import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The organisation units a submission limits the initiator's memberships to
 * when the case looks for managers (`initiatorOrgUnitScopeIds`).
 *
 * NULL for every row written before the column existed and for every case
 * submitted without a scope, which both mean "all of the initiator's
 * memberships count", as before. Nothing is backfilled.
 */
export class ApprovalInstanceInitiatorOrgUnitScope0000000038000 implements MigrationInterface {
  name = 'ApprovalInstanceInitiatorOrgUnitScope0000000038000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "approval_instances"
      ADD COLUMN IF NOT EXISTS "initiator_org_unit_scope_ids" jsonb NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "approval_instances"
      DROP COLUMN IF EXISTS "initiator_org_unit_scope_ids"
    `);
  }
}
