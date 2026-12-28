import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { LaunchFormDrafts0000000042000 } from './0000000042000-launch-form-drafts';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('LaunchFormDrafts0000000042000', (): void => {
  const migration = new LaunchFormDrafts0000000042000();

  it('creates one table, one draft per member and template', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain(
      'CREATE TABLE IF NOT EXISTS "launch_form_drafts"',
    );
    expect(statements[0]).toContain('UNIQUE ("member_id", "template_id")');
  });

  it('drops the table on the way down', async (): Promise<void> => {
    await expect(
      runStatements((queryRunner) => migration.down(queryRunner)),
    ).resolves.toEqual(['DROP TABLE IF EXISTS "launch_form_drafts"']);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(LaunchFormDrafts0000000042000);
  });
});
