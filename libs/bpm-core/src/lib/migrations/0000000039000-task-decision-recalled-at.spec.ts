import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { TaskDecisionRecalledAt0000000039000 } from './0000000039000-task-decision-recalled-at';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('TaskDecisionRecalledAt0000000039000', (): void => {
  const migration = new TaskDecisionRecalledAt0000000039000();

  it('adds the nullable column, then fills it from the recall records', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain(
      'ADD COLUMN IF NOT EXISTS "recalled_at" timestamptz NULL',
    );
    expect(statements[1]).toContain('UPDATE "task_decisions"');
    expect(statements[1]).toContain(`'TASK_RECALLED'`);
    expect(statements[1]).toContain(`->> 'decisionId'`);
  });

  it('drops the column on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements).toEqual([
      expect.stringContaining('DROP COLUMN IF EXISTS "recalled_at"'),
    ]);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(TaskDecisionRecalledAt0000000039000);
  });
});
