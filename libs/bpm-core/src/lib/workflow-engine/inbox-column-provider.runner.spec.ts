import type { BPMAuthContext } from '../bpm-auth';
import type {
  BPMInboxColumnCase,
  BPMInboxColumnProvider,
} from './inbox-column-provider';
import { readInboxColumnValues } from './inbox-column-provider.runner';

/** What a form could hold, and what no log line may repeat. */
const FORM_VALUE = 'SECRET-form-value-9137';

const VIEWER = { memberId: 'viewer' } as BPMAuthContext;
const COLUMNS = [{ key: 'vendor', type: 'TEXT' }] as const;
const CASES = [
  { formData: { vendor: FORM_VALUE }, instanceId: 'case-a' },
  { formData: {}, instanceId: 'case-b' },
] as unknown as readonly BPMInboxColumnCase[];

interface Logged {
  readonly result: unknown;
  readonly text: string;
}

async function run(
  resolve: BPMInboxColumnProvider['resolve'],
  timeoutMs = 1000,
): Promise<Logged> {
  const logger = { error: jest.fn(), warn: jest.fn() };
  const result = await readInboxColumnValues(
    { columns: () => COLUMNS, resolve },
    COLUMNS,
    CASES,
    VIEWER,
    timeoutMs,
    logger,
  );

  return {
    result,
    text: [...logger.error.mock.calls, ...logger.warn.mock.calls]
      .flat()
      .map(String)
      .join('\n'),
  };
}

function databaseError(message: string): Error {
  return Object.assign(new TypeError(message), {
    cause: new Error(FORM_VALUE),
    code: '22P02',
    detail: `Key (id)=(${FORM_VALUE}) already exists.`,
  });
}

/** A message rewritten after the stack was captured. */
function rewrittenError(): Error {
  const error = new Error(`first ${FORM_VALUE}`);

  // Reading it makes the engine render the header with the message of now.
  void error.stack;
  error.message = 'second';

  return error;
}

describe('readInboxColumnValues logging a failing host', () => {
  const failures: readonly (readonly [string, () => unknown])[] = [
    [
      'an error quoting a value',
      (): Error =>
        databaseError(`invalid input syntax for type uuid: "${FORM_VALUE}"`),
    ],
    [
      'a message over several lines, one of them shaped like a frame',
      (): Error =>
        databaseError(
          `bad row\n${FORM_VALUE}\n    at ${FORM_VALUE} (/srv/a.js:1:1)`,
        ),
    ],
    ['a message rewritten after the stack was taken', rewrittenError],
    ['a string', (): string => FORM_VALUE],
    ['a plain object', (): object => ({ message: FORM_VALUE })],
    [
      'a code that is not a code',
      (): Error => Object.assign(new Error('x'), { code: `bad ${FORM_VALUE}` }),
    ],
  ];

  describe.each([
    [
      'thrown',
      (value: () => unknown): BPMInboxColumnProvider['resolve'] =>
        (): never => {
          throw value();
        },
    ],
    [
      'rejected',
      (value: () => unknown): BPMInboxColumnProvider['resolve'] =>
        (): Promise<never> =>
          Promise.reject(value()),
    ],
  ])('%s', (_how, fail) => {
    it.each(failures)(
      'keeps the value out of the log for %s',
      async (_name, value): Promise<void> => {
        const logged = await run(fail(value));

        expect(logged.result).toBeNull();
        expect(logged.text).toContain('Inbox column provider failed');
        expect(logged.text).toContain('cases: 2');
        expect(logged.text).not.toContain(FORM_VALUE);
      },
    );
  });

  it('records the class, the code and the frames of an error', async (): Promise<void> => {
    const { text } = await run((): never => {
      throw databaseError(`no ${FORM_VALUE}`);
    });

    expect(text).toContain('TypeError');
    expect(text).toContain('code: 22P02');
    expect(text).toMatch(/^\s+at .+inbox-column-provider\.runner\.spec/mu);
  });

  it('records its own message for a timeout', async (): Promise<void> => {
    const { result, text } = await run(
      (): Promise<never> => new Promise<never>(() => undefined),
      5,
    );

    expect(result).toBeNull();
    expect(text).toContain('did not answer within 5 ms');
  });
});
