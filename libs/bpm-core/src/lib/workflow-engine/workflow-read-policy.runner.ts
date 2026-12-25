import { ServiceUnavailableException } from '@nestjs/common';
import type { BPMAuthContext } from '../bpm-auth';
import type { BPMWorkflowReadPolicy } from './workflow-read-policy';

/** Default for `workflowReadPolicyTimeoutMs`. */
export const BPM_WORKFLOW_READ_POLICY_DEFAULT_TIMEOUT_MS = 5000;

/**
 * The largest delay `setTimeout` honours. Above it (or for `NaN`) Node fires
 * the timer at once, which would fail every read-all read with a timeout.
 */
const MAX_TIMER_DELAY_MS = 2_147_483_647;

/**
 * `workflowReadPolicyTimeoutMs` as given, or the default when it is omitted.
 * Throws at boot for a value that is not a positive integer no larger than
 * `setTimeout` accepts, rather than letting every read-all read answer 503.
 */
export function resolveWorkflowReadPolicyTimeoutMs(
  value: number | undefined,
): number {
  if (value === undefined) {
    return BPM_WORKFLOW_READ_POLICY_DEFAULT_TIMEOUT_MS;
  }

  if (!Number.isInteger(value) || value < 1 || value > MAX_TIMER_DELAY_MS) {
    throw new Error(
      `workflowReadPolicyTimeoutMs must be an integer between 1 and ${MAX_TIMER_DELAY_MS}, got ${String(value)}`,
    );
  }

  return value;
}

export const BPM_WORKFLOW_READ_POLICY_TIMEOUT_CODE =
  'BPM_WORKFLOW_READ_POLICY_TIMEOUT';
export const BPM_WORKFLOW_READ_POLICY_FAILED_CODE =
  'BPM_WORKFLOW_READ_POLICY_FAILED';

/** What the runner needs from a Nest `Logger`. */
export interface WorkflowReadPolicyLogger {
  error(message: string, stack?: string): void;
  warn(message: string): void;
}

/**
 * Any version, any variant: template ids are `uuid` columns, which Postgres
 * accepts in this shape whatever the version digit. Deliberately not a
 * version-checking validator, since a stricter test would drop an id a real
 * template carries and so open that template back up.
 */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createPolicyUnavailable(
  code: string,
  message: string,
): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code,
    error: 'Service Unavailable',
    message,
    statusCode: 503,
  });
}

function describeCause(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Asks the host policy which templates `scope`'s read-all (or viewer grant)
 * does not open, and returns their ids ready to compare with
 * `approval_instances.template_id` and to bind to a `NOT IN` list: lower case,
 * unique, every one a uuid.
 *
 * Fails closed. Nobody may see a case because the policy could not answer, so
 * every way of not getting a usable answer is a 503 (which the caller may turn
 * into leaving viewer grants out), and the cause goes to the log only (a host
 * error message can carry its own internals):
 *
 * - no answer within `timeoutMs`: `BPM_WORKFLOW_READ_POLICY_TIMEOUT`
 * - any thrown error, including an `HttpException` (unlike the instance guard,
 *   which hands one back unchanged): `BPM_WORKFLOW_READ_POLICY_FAILED`
 * - an answer that is not an array of strings: `BPM_WORKFLOW_READ_POLICY_FAILED`
 *
 * A string that is not a uuid cannot name any template, and bound to a `uuid`
 * column it would fail the whole list query with a 500. It is dropped, and
 * logged so the host sees its policy returned something else.
 */
export async function readWorkflowReadPolicyExclusions(
  policy: BPMWorkflowReadPolicy,
  scope: BPMAuthContext,
  timeoutMs: number,
  logger: WorkflowReadPolicyLogger,
): Promise<readonly string[]> {
  const timeoutError = new Error(
    `BPM_WORKFLOW_READ_POLICY_TIMEOUT_${timeoutMs}MS`,
  );
  let timer: NodeJS.Timeout | undefined;

  let answer: unknown;

  try {
    answer = await Promise.race([
      Promise.resolve().then(
        (): Promise<readonly string[]> | readonly string[] =>
          policy.readAllExcludedTemplateIds(scope),
      ),
      new Promise<never>((_resolve, reject): void => {
        timer = setTimeout((): void => {
          reject(timeoutError);
        }, timeoutMs);
      }),
    ]);
  } catch (error: unknown) {
    if (error === timeoutError) {
      logger.error(
        `Workflow read policy did not answer within ${timeoutMs} ms for member ${scope.memberId}`,
      );

      throw createPolicyUnavailable(
        BPM_WORKFLOW_READ_POLICY_TIMEOUT_CODE,
        `Workflow read policy did not answer within ${timeoutMs} ms`,
      );
    }

    logger.error(
      `Workflow read policy failed for member ${scope.memberId}: ${describeCause(error)}`,
      error instanceof Error ? error.stack : undefined,
    );

    throw createPolicyUnavailable(
      BPM_WORKFLOW_READ_POLICY_FAILED_CODE,
      'Workflow read policy failed',
    );
  } finally {
    clearTimeout(timer);
  }

  if (
    !Array.isArray(answer) ||
    !answer.every(
      (value: unknown): value is string => typeof value === 'string',
    )
  ) {
    logger.error(
      `Workflow read policy returned an answer that is not an array of strings for member ${scope.memberId}`,
    );

    throw createPolicyUnavailable(
      BPM_WORKFLOW_READ_POLICY_FAILED_CODE,
      'Workflow read policy returned an answer of the wrong shape',
    );
  }

  const templateIds: readonly string[] = answer;
  const uuids = templateIds.filter((value: string): boolean =>
    UUID_PATTERN.test(value),
  );

  if (uuids.length !== templateIds.length) {
    logger.warn(
      `Workflow read policy returned ${templateIds.length - uuids.length} value(s) that are not template uuids; they were ignored`,
    );
  }

  return [
    ...new Set(uuids.map((value: string): string => value.toLowerCase())),
  ];
}
