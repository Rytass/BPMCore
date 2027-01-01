import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { BPM_CORE_MIGRATIONS } from '../migrations';
import { LEGACY_MIGRATION_RENAMES } from './reconcile-legacy-migrations';

const DEFAULT_MIGRATIONS_TABLE = 'migrations';

const LEGACY_NAME_BY_CURRENT_NAME: ReadonlyMap<string, string> = new Map(
  LEGACY_MIGRATION_RENAMES.map(([legacyName, currentName]) => [
    currentName,
    legacyName,
  ]),
);

/**
 * The BPM migrations `recordedNames` does not hold, in the order they run.
 * One recorded under its legacy name counts as run. Empty when none of them is
 * recorded: the database then keeps BPM's record somewhere else (or has no BPM
 * tables at all), and a list of every migration would say nothing true.
 */
export function readPendingBPMMigrationNames(
  recordedNames: readonly string[],
): readonly string[] {
  const recorded = new Set(recordedNames);
  const names = BPM_CORE_MIGRATIONS.map((migration): string => migration.name);
  const pending = names.filter(
    (name): boolean =>
      !recorded.has(name) &&
      !recorded.has(LEGACY_NAME_BY_CURRENT_NAME.get(name) ?? name),
  );

  return pending.length === names.length ? [] : pending;
}

/**
 * Warns at startup when the database has run some of `BPM_CORE_MIGRATIONS` but
 * not all: a host that keeps its own migration list and misses a new one boots
 * without an error, and only fails once the feature is used.
 *
 * Only ever reads and logs. It changes no schema, and a failure of its own
 * never stops the boot.
 */
@Injectable()
export class PendingMigrationCheckService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PendingMigrationCheckService.name);

  constructor(
    @Optional()
    @InjectDataSource()
    private readonly dataSource: DataSource | null,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const pending = readPendingBPMMigrationNames(
        await this.readRecordedNames(),
      );

      if (pending.length) {
        this.logger.warn(
          `${pending.length} BPM migration(s) have not been run on this database: ${pending.join(', ')}. ` +
            'Features that need them may fail. Run BPM_CORE_MIGRATIONS, or add them to your own migration list.',
        );
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Could not check for pending BPM migrations: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async readRecordedNames(): Promise<readonly string[]> {
    if (!this.dataSource) {
      return [];
    }

    const { driver, options } = this.dataSource;
    const schema = 'schema' in options ? options.schema : undefined;
    // The table TypeORM itself keeps the record in.
    const table = [
      schema,
      options.migrationsTableName ?? DEFAULT_MIGRATIONS_TABLE,
    ]
      .filter((part): part is string => Boolean(part))
      .map((part): string => driver.escape(part))
      .join('.');
    const [probe] = await this.dataSource.query<
      readonly { readonly found: boolean }[]
    >('SELECT to_regclass($1) IS NOT NULL AS "found"', [table]);

    if (!probe?.found) {
      return [];
    }

    const rows = await this.dataSource.query<
      readonly { readonly name: string }[]
    >(`SELECT "name" FROM ${table}`);

    return rows.map((row): string => row.name);
  }
}
