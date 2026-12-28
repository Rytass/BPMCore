import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { TemplateViewerGrants0000000040000 } from './0000000040000-template-viewer-grants';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('TemplateViewerGrants0000000040000', (): void => {
  const migration = new TemplateViewerGrants0000000040000();

  it('creates the table, then the unique index over live rows', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain(
      'CREATE TABLE IF NOT EXISTS "approval_template_viewer_grants"',
    );
    expect(statements[0]).toContain('REFERENCES "approval_templates"("id")');
    expect(statements[0]).toContain(
      `CHECK ("target_type" IN ('ORG_UNIT', 'POSITION'))`,
    );
    expect(statements[0]).toContain(
      '"include_descendants" boolean NOT NULL DEFAULT false',
    );
    expect(statements[1]).toContain('CREATE UNIQUE INDEX IF NOT EXISTS');
    expect(statements[1]).toContain('WHERE "revoked_at" IS NULL');
  });

  it('drops the table on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements).toEqual([
      expect.stringContaining(
        'DROP TABLE IF EXISTS "approval_template_viewer_grants"',
      ),
    ]);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(TemplateViewerGrants0000000040000);
  });
});
