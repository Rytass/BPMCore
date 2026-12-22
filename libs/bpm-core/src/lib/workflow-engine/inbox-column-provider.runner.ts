import { isCanonicalDate } from '@rytass/bpm-core-shared';
import type { BPMAuthContext } from '../bpm-auth';
import type {
  BPMInboxColumn,
  BPMInboxColumnCase,
  BPMInboxColumnProvider,
} from './inbox-column-provider';
import { isInboxTaskBuiltInField } from './inbox-task-page';

/** Default for `inboxColumnsTimeoutMs`. */
export const BPM_INBOX_COLUMNS_DEFAULT_TIMEOUT_MS = 5000;

/** The largest delay `setTimeout` honours; above it Node fires at once. */
const MAX_TIMER_DELAY_MS = 2_147_483_647;

/** What the runner needs from a Nest `Logger`. */
export interface InboxColumnsLogger {
  error(message: string, stack?: string): void;
  warn(message: string): void;
}

/** By instance id, then by column key; only values that are not empty. */
export type InboxColumnValuesByCase = ReadonlyMap<
  string,
  ReadonlyMap<string, string>
>;

/** `inboxColumnsTimeoutMs` as given, or the default. Throws at boot. */
export function resolveInboxColumnsTimeoutMs(
  value: number | undefined,
): number {
  if (value === undefined) {
    return BPM_INBOX_COLUMNS_DEFAULT_TIMEOUT_MS;
  }

  if (!Number.isInteger(value) || value < 1 || value > MAX_TIMER_DELAY_MS) {
    throw new Error(
      `inboxColumnsTimeoutMs must be an integer between 1 and ${MAX_TIMER_DELAY_MS}, got ${String(value)}`,
    );
  }

  return value;
}

/** The declared columns, checked once at boot; none without a provider. */
export function readInboxColumnDefinitions(
  provider: BPMInboxColumnProvider | null,
): readonly BPMInboxColumn[] {
  if (!provider) {
    return [];
  }

  const columns = provider.columns();
  const seen = new Set<string>();

  return columns.map((column): BPMInboxColumn => {
    const { key, type } = column;

    if (typeof key !== 'string' || !key.trim()) {
      throw new Error('BPM inbox column keys must be non-empty strings');
    }

    if (isInboxTaskBuiltInField(key)) {
      throw new Error(`BPM inbox column "${key}" is a built-in field`);
    }

    if (seen.has(key)) {
      throw new Error(`BPM inbox column "${key}" is declared twice`);
    }

    if (type !== 'TEXT' && type !== 'DATE') {
      throw new Error(`BPM inbox column "${key}" must be TEXT or DATE`);
    }

    seen.add(key);

    return { key, type };
  });
}

function readValues(
  answer: ReadonlyMap<string, unknown>,
  columns: readonly BPMInboxColumn[],
  cases: readonly BPMInboxColumnCase[],
  logger: InboxColumnsLogger,
): InboxColumnValuesByCase {
  const malformedKeys: string[] = [];
  const values = new Map(
    cases.map(
      ({ instanceId }): readonly [string, ReadonlyMap<string, string>] => {
        const record = answer.get(instanceId);
        const entries = columns.flatMap(
          (column): readonly (readonly [string, string])[] => {
            const value: unknown =
              typeof record === 'object' &&
              record !== null &&
              Object.prototype.hasOwnProperty.call(record, column.key)
                ? (record as Readonly<Record<string, unknown>>)[column.key]
                : null;

            if (
              value === null ||
              value === undefined ||
              (typeof value === 'string' && !value.trim())
            ) {
              return [];
            }

            if (
              typeof value !== 'string' ||
              (column.type === 'DATE' && !isCanonicalDate(value))
            ) {
              malformedKeys.push(column.key);

              return [];
            }

            return [[column.key, value]];
          },
        );

        return [instanceId, new Map(entries)];
      },
    ),
  );

  if (malformedKeys.length) {
    // Keys and a count only: a value can carry form content.
    logger.warn(
      `Inbox column provider returned ${malformedKeys.length} malformed value(s) for column(s) ${[...new Set(malformedKeys)].join(', ')}; they were read as empty`,
    );
  }

  return values;
}

/**
 * Asks the host for the values of `cases`, or `null` when it gave no usable
 * answer: it threw, did not answer within `timeoutMs`, or answered with
 * something that is not a `Map`. The cause goes to the log only.
 */
export async function readInboxColumnValues(
  provider: BPMInboxColumnProvider,
  columns: readonly BPMInboxColumn[],
  cases: readonly BPMInboxColumnCase[],
  viewer: BPMAuthContext,
  timeoutMs: number,
  logger: InboxColumnsLogger,
): Promise<InboxColumnValuesByCase | null> {
  let timer: NodeJS.Timeout | undefined;

  try {
    const answer: unknown = await Promise.race([
      Promise.resolve().then(() => provider.resolve(cases, viewer)),
      new Promise<never>((_resolve, reject): void => {
        timer = setTimeout((): void => {
          reject(new Error(`did not answer within ${timeoutMs} ms`));
        }, timeoutMs);
      }),
    ]);

    if (!(answer instanceof Map)) {
      logger.error(
        `Inbox column provider returned an answer that is not a Map for member ${viewer.memberId}`,
      );

      return null;
    }

    return readValues(answer, columns, cases, logger);
  } catch (error: unknown) {
    logger.error(
      `Inbox column provider failed for member ${viewer.memberId}: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? error.stack : undefined,
    );

    return null;
  } finally {
    clearTimeout(timer);
  }
}
