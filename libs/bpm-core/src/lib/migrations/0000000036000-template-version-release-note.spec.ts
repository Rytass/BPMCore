import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { TemplateVersionReleaseNote0000000036000 } from './0000000036000-template-version-release-note';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('TemplateVersionReleaseNote0000000036000', (): void => {
  const migration = new TemplateVersionReleaseNote0000000036000();

  it('adds a nullable release_note column', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain('"approval_template_versions"');
    expect(statements[0]).toContain('"release_note" text');
    expect(statements[0]).not.toContain('NOT NULL');
  });

  it('drops the column on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements[0]).toContain('DROP COLUMN IF EXISTS "release_note"');
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(
      TemplateVersionReleaseNote0000000036000,
    );
  });
});
