import { MigrationInterface, QueryRunner } from 'typeorm';

/** The comments each member keeps to reuse when signing. */
export class CommentPhrases0000000041000 implements MigrationInterface {
  name = 'CommentPhrases0000000041000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "member_comment_phrases" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "member_id" text NOT NULL,
        "phrase" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_member_comment_phrases_member_phrase"
          UNIQUE ("member_id", "phrase")
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "member_comment_phrases"`);
  }
}
