import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ADR 29 §2.3: where an attachment came from and, for a supplement added after
 * the case closed, the note that goes with it. Existing rows are form
 * attachments, which the column default backfills.
 */
export class AttachmentSource0000000037000 implements MigrationInterface {
  name = 'AttachmentSource0000000037000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'FORM'`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" ADD COLUMN IF NOT EXISTS "note" text`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP COLUMN IF EXISTS "note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attachments" DROP COLUMN IF EXISTS "source"`,
    );
  }
}
