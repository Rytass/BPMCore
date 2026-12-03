import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { AiConversations0000000034000 } from './0000000034000-ai-conversations';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('AiConversations0000000034000', (): void => {
  const migration = new AiConversations0000000034000();

  it('creates the table with a cascading template FK and the owner index', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain('"bpm_ai_conversations"');
    expect(statements[0]).toContain('ON DELETE CASCADE');
    expect(statements[1]).toContain('("template_id", "member_id")');
  });

  it('drops the table on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements).toEqual(['DROP TABLE IF EXISTS "bpm_ai_conversations"']);
  });

  it('is registered last', (): void => {
    expect(BPM_CORE_MIGRATIONS[BPM_CORE_MIGRATIONS.length - 1]).toBe(
      AiConversations0000000034000,
    );
  });
});
