import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { TemplateUpdatedBy0000000035000 } from './0000000035000-template-updated-by';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('TemplateUpdatedBy0000000035000', (): void => {
  const migration = new TemplateUpdatedBy0000000035000();

  it('adds the nullable column', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain('"approval_templates"');
    expect(statements[0]).toContain('"updated_by_member_id" text');
  });

  it('drops the column on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements[0]).toContain('DROP COLUMN IF EXISTS "updated_by_member_id"');
  });

  it('is registered last', (): void => {
    expect(BPM_CORE_MIGRATIONS[BPM_CORE_MIGRATIONS.length - 1]).toBe(
      TemplateUpdatedBy0000000035000,
    );
  });
});
