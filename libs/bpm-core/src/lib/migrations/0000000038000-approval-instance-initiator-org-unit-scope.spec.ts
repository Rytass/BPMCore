import { QueryRunner } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from './index';
import { ApprovalInstanceInitiatorOrgUnitScope0000000038000 } from './0000000038000-approval-instance-initiator-org-unit-scope';

const runStatements = async (
  step: (queryRunner: QueryRunner) => Promise<void>,
): Promise<readonly string[]> => {
  const query = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

  await step({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]): string => sql);
};

describe('ApprovalInstanceInitiatorOrgUnitScope0000000038000', (): void => {
  const migration = new ApprovalInstanceInitiatorOrgUnitScope0000000038000();

  it('adds the nullable scope column without backfilling', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.up(queryRunner),
    );

    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain('ALTER TABLE "approval_instances"');
    expect(statements[0]).toContain(
      'ADD COLUMN IF NOT EXISTS "initiator_org_unit_scope_ids" jsonb NULL',
    );
  });

  it('drops the column on the way down', async (): Promise<void> => {
    const statements = await runStatements((queryRunner) =>
      migration.down(queryRunner),
    );

    expect(statements).toEqual([
      expect.stringContaining(
        'DROP COLUMN IF EXISTS "initiator_org_unit_scope_ids"',
      ),
    ]);
  });

  it('is registered', (): void => {
    expect(BPM_CORE_MIGRATIONS).toContain(
      ApprovalInstanceInitiatorOrgUnitScope0000000038000,
    );
  });
});
