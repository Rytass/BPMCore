import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { CommentPhrases0000000041000 } from './0000000041000-comment-phrases';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('CommentPhrases0000000041000', (): void => {
  const migration = new CommentPhrases0000000041000();

  it('creates one table, a phrase once per member', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain(
      'CREATE TABLE IF NOT EXISTS "member_comment_phrases"',
    );
    expect(statements[0]).toContain('UNIQUE ("member_id", "phrase")');
  });

  it('drops the table on the way down', async (): Promise<void> => {
    await expect(
      runStatements((queryRunner) => migration.down(queryRunner)),
    ).resolves.toEqual(['DROP TABLE IF EXISTS "member_comment_phrases"']);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(CommentPhrases0000000041000);
  });
});
