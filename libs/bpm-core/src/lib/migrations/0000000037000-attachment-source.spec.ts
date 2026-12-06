import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { AttachmentSource0000000037000 } from './0000000037000-attachment-source';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('AttachmentSource0000000037000', (): void => {
  const migration = new AttachmentSource0000000037000();

  it('adds a source column that backfills FORM and a nullable note', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain('"attachments"');
    expect(statements[0]).toContain(`"source" text NOT NULL DEFAULT 'FORM'`);
    expect(statements[1]).toContain('"note" text');
    expect(statements[1]).not.toContain('NOT NULL');
  });

  it('drops both columns on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements).toEqual([
      expect.stringContaining('DROP COLUMN IF EXISTS "note"'),
      expect.stringContaining('DROP COLUMN IF EXISTS "source"'),
    ]);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(AttachmentSource0000000037000);
  });
});
