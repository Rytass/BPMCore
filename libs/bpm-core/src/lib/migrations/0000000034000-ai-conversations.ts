import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Storage for the template-workspace AI assistant conversations: one template
 * can have many conversations per member. `messages_json` is an opaque JSON
 * string written by the browser. Rows go with their template.
 */
export class AiConversations0000000034000 implements MigrationInterface {
  name = 'AiConversations0000000034000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "bpm_ai_conversations" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "template_id" uuid NOT NULL
          REFERENCES "approval_templates"("id") ON DELETE CASCADE,
        "member_id" varchar NOT NULL,
        "title" varchar(200) NOT NULL,
        "messages_json" text NOT NULL,
        "change_count" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_bpm_ai_conversations_template_member"
      ON "bpm_ai_conversations" ("template_id", "member_id")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "bpm_ai_conversations"`);
  }
}
