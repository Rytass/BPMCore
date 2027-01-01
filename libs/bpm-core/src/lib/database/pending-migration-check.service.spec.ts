import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from '../migrations';
import {
  PendingMigrationCheckService,
  readPendingBPMMigrationNames,
} from './pending-migration-check.service';

const ALL_NAMES = BPM_CORE_MIGRATIONS.map((migration) => migration.name);
const LAST_NAME = ALL_NAMES[ALL_NAMES.length - 1];

function createDataSource(
  recorded: readonly string[] | null,
  options: Readonly<Record<string, unknown>> = {},
): { readonly dataSource: DataSource; readonly query: jest.Mock } {
  const query = jest.fn(async (sql: string): Promise<readonly unknown[]> =>
    sql.includes('to_regclass')
      ? [{ found: recorded !== null }]
      : (recorded ?? []).map((name) => ({ name })),
  );

  return {
    dataSource: {
      driver: { escape: (name: string): string => `"${name}"` },
      options,
      query,
    } as unknown as DataSource,
    query,
  };
}

describe('readPendingBPMMigrationNames', (): void => {
  it('names what is missing, in the order it runs', (): void => {
    const recorded = ALL_NAMES.filter(
      (name) => name !== LAST_NAME && name !== ALL_NAMES[5],
    );

    expect(readPendingBPMMigrationNames(recorded)).toEqual([
      ALL_NAMES[5],
      LAST_NAME,
    ]);
  });

  it('counts a migration recorded under its legacy name as run', (): void => {
    expect(
      readPendingBPMMigrationNames([
        ...ALL_NAMES.filter((name) => name !== 'TaskCandidates0000000009000'),
        'TaskCandidates2026051309000',
      ]),
    ).toEqual([]);
  });

  it('says nothing when BPM keeps its record elsewhere', (): void => {
    expect(readPendingBPMMigrationNames(['HostUsers1700000000000'])).toEqual(
      [],
    );
  });
});

describe('PendingMigrationCheckService', (): void => {
  let warn: jest.SpyInstance;

  beforeEach((): void => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  it('warns with the name of the migration a host missed', async (): Promise<void> => {
    const { dataSource } = createDataSource(ALL_NAMES.slice(0, -1));

    await new PendingMigrationCheckService(dataSource).onApplicationBootstrap();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(LAST_NAME);
  });

  it('stays silent when every migration has run or there is no record', async (): Promise<void> => {
    await new PendingMigrationCheckService(
      createDataSource(ALL_NAMES).dataSource,
    ).onApplicationBootstrap();
    await new PendingMigrationCheckService(
      createDataSource(null).dataSource,
    ).onApplicationBootstrap();
    await new PendingMigrationCheckService(null).onApplicationBootstrap();

    expect(warn).not.toHaveBeenCalled();
  });

  it('reads the table TypeORM is configured to use', async (): Promise<void> => {
    const { dataSource, query } = createDataSource(ALL_NAMES, {
      migrationsTableName: 'bpm_migrations',
      schema: 'app_staging',
    });

    await new PendingMigrationCheckService(dataSource).onApplicationBootstrap();

    expect(query).toHaveBeenLastCalledWith(
      'SELECT "name" FROM "app_staging"."bpm_migrations"',
    );
  });

  it('never stops the boot when the check itself fails', async (): Promise<void> => {
    const { dataSource, query } = createDataSource(ALL_NAMES);
    query.mockRejectedValue(new Error('permission denied'));

    await expect(
      new PendingMigrationCheckService(dataSource).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('permission denied');
  });
});
