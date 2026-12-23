/**
 * The calls the inbox page makes outside BPM (host columns, applicant names):
 * how long one is waited for, and what of its failure may be logged.
 */

/** A call given up on. Its message is BPM's own, so it can be logged. */
export class InboxCallTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`did not answer within ${timeoutMs} ms`);
    this.name = 'InboxCallTimeoutError';
  }
}

/**
 * The answer of `call`, or an `InboxCallTimeoutError` after `timeoutMs`. A
 * call still running then keeps running.
 */
export async function callWithinTimeout<T>(
  call: () => Promise<T> | T,
  timeoutMs: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      Promise.resolve().then(call),
      new Promise<never>((_resolve, reject): void => {
        timer = setTimeout((): void => {
          reject(new InboxCallTimeoutError(timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A class name; anything else is not repeated. */
const CLASS_NAME = /^[A-Za-z_$][\w$]{0,63}$/u;

/** An SQLSTATE such as `22P02`, or a constant such as `ECONNREFUSED`. */
const ERROR_CODE = /^(?:[0-9A-Z]{5}|[A-Z][A-Z0-9_]{1,63})$/u;

function readClassName(error: unknown): string {
  if (typeof error !== 'object' || error === null) {
    return error === null ? 'null' : typeof error;
  }

  const prototype = Object.getPrototypeOf(error) as {
    readonly constructor?: { readonly name?: unknown };
  } | null;
  const name = prototype?.constructor?.name;

  return typeof name === 'string' && CLASS_NAME.test(name) ? name : 'object';
}

function readCode(error: unknown): string | null {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : null;

  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null;
}

/**
 * The `at ` lines of a stack. A stack starts with the message, which may run
 * over lines shaped like frames, so the message is cut off first. A stack
 * whose header is not the present message yields nothing.
 */
function readFrames(error: unknown): string | undefined {
  if (!(error instanceof Error) || typeof error.stack !== 'string') {
    return undefined;
  }

  const { message, stack } = error;
  const start = message ? stack.indexOf(message) : -1;
  const rest = message
    ? start < 0
      ? ''
      : stack.slice(start + message.length)
    : // Without a message the header is the name alone.
      /^[^:\n]*(?=\n|$)/u.test(stack)
      ? stack
      : '';

  if (message && rest && !rest.startsWith('\n')) {
    return undefined;
  }

  const frames = rest
    .split('\n')
    .filter((line): boolean => /^\s+at /u.test(line));

  return frames.length ? frames.join('\n') : undefined;
}

/**
 * What the log may say about a failed call. The message, `cause` and `detail`
 * of a foreign error can quote form content (a database quotes the value it
 * refused), so only the class, the code and the frames are kept.
 */
export function describeInboxCallFailure(
  error: unknown,
  caseCount: number,
): { readonly frames: string | undefined; readonly summary: string } {
  const code = readCode(error);
  const reason = [
    readClassName(error),
    ...(error instanceof InboxCallTimeoutError ? [error.message] : []),
  ].join(': ');

  return {
    frames: readFrames(error),
    summary: `${reason}${code ? `, code: ${code}` : ''} (cases: ${caseCount})`,
  };
}
