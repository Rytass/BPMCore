import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { BPMAuthContext } from '../bpm-auth';
import type { BPMWorkflowReadPolicy } from './workflow-read-policy';
import {
  BPM_WORKFLOW_READ_POLICY_FAILED_CODE,
  BPM_WORKFLOW_READ_POLICY_TIMEOUT_CODE,
  BPM_WORKFLOW_READ_POLICY_DEFAULT_TIMEOUT_MS,
  readWorkflowReadPolicyExclusions,
  resolveWorkflowReadPolicyTimeoutMs,
  WorkflowReadPolicyLogger,
} from './workflow-read-policy.runner';

const ID_A = '2f6a1c1e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
const ID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

const scope: BPMAuthContext = {
  memberId: 'member-admin',
  metadata: {},
  permissions: [],
  roles: ['BPM_ADMIN'],
};

function createLogger(): {
  readonly error: jest.Mock<void, [string, string?]>;
  readonly logger: WorkflowReadPolicyLogger;
  readonly warn: jest.Mock<void, [string]>;
} {
  const error = jest.fn<void, [string, string?]>();
  const warn = jest.fn<void, [string]>();

  return { error, logger: { error, warn }, warn };
}

function policyAnswering(
  answer: () => Promise<readonly string[]> | readonly string[],
): BPMWorkflowReadPolicy {
  return { readAllExcludedTemplateIds: answer };
}

describe('readWorkflowReadPolicyExclusions', () => {
  it('returns what a policy answers, asynchronously or not', async () => {
    const { logger, warn } = createLogger();

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => Promise.resolve([ID_A, ID_B])),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([ID_A, ID_B]);
    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => [ID_A]),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([ID_A]);
    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => []),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('hands the policy the reader it was asked about', async () => {
    const { logger } = createLogger();
    const answer = jest.fn(() => [ID_A]);

    await readWorkflowReadPolicyExclusions(
      policyAnswering(answer),
      scope,
      1000,
      logger,
    );

    expect(answer).toHaveBeenCalledWith(scope);
  });

  it('lower-cases and de-duplicates the ids', async () => {
    const { logger } = createLogger();

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => [ID_A.toUpperCase(), ID_B, ID_A]),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([ID_A, ID_B]);
  });

  it('drops a value that is not a uuid, and says so in the log', async () => {
    const { logger, warn } = createLogger();

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => [
          'template-1',
          '',
          ID_A,
          `${ID_B}0`,
          `{${ID_B}}`,
          ID_B.replace(/-/g, ''),
        ]),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([ID_A]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('5 value(s)'));
  });

  it('accepts a uuid whatever its version digit', async () => {
    const { logger } = createLogger();
    const nilLike = '00000000-0000-0000-0000-000000000000';
    const version7 = '018f2d9e-7c3a-7b1d-9a4e-5f6a7b8c9d0e';

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => [nilLike, version7]),
        scope,
        1000,
        logger,
      ),
    ).resolves.toEqual([nilLike, version7]);
  });

  it('fails closed with 503 BPM_WORKFLOW_READ_POLICY_TIMEOUT when the policy is slow', async () => {
    const { error, logger } = createLogger();

    const failure: unknown = await readWorkflowReadPolicyExclusions(
      policyAnswering(
        () => new Promise<readonly string[]>((): void => undefined),
      ),
      scope,
      20,
      logger,
    ).catch((rejection: unknown): unknown => rejection);

    expect(failure).toBeInstanceOf(ServiceUnavailableException);
    expect((failure as ServiceUnavailableException).getResponse()).toEqual({
      code: BPM_WORKFLOW_READ_POLICY_TIMEOUT_CODE,
      error: 'Service Unavailable',
      message: 'Workflow read policy did not answer within 20 ms',
      statusCode: 503,
    });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('20 ms'));
  });

  it('turns an error into 503 BPM_WORKFLOW_READ_POLICY_FAILED, logging the cause but not returning it', async () => {
    const { error, logger } = createLogger();

    const failure: unknown = await readWorkflowReadPolicyExclusions(
      policyAnswering(() => Promise.reject(new Error('secret db detail'))),
      scope,
      1000,
      logger,
    ).catch((rejection: unknown): unknown => rejection);

    expect(failure).toBeInstanceOf(ServiceUnavailableException);
    expect((failure as ServiceUnavailableException).getResponse()).toEqual({
      code: BPM_WORKFLOW_READ_POLICY_FAILED_CODE,
      error: 'Service Unavailable',
      message: 'Workflow read policy failed',
      statusCode: 503,
    });
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('secret db detail'),
      expect.any(String),
    );
    expect(JSON.stringify(failure)).not.toContain('secret db detail');
  });

  it('turns a synchronous throw into 503 BPM_WORKFLOW_READ_POLICY_FAILED', async () => {
    const { logger } = createLogger();

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering((): never => {
          throw new Error('boom');
        }),
        scope,
        1000,
        logger,
      ),
    ).rejects.toMatchObject({
      response: { code: BPM_WORKFLOW_READ_POLICY_FAILED_CODE },
    });
  });

  it('does not let a thrown HttpException through: it is a 503 too', async () => {
    const { logger } = createLogger();

    await expect(
      readWorkflowReadPolicyExclusions(
        policyAnswering(() => Promise.reject(new BadRequestException('nope'))),
        scope,
        1000,
        logger,
      ),
    ).rejects.toMatchObject({
      response: { code: BPM_WORKFLOW_READ_POLICY_FAILED_CODE },
      status: 503,
    });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', ID_A],
    ['an object', { 0: ID_A, length: 1 }],
    ['an array holding a number', [ID_A, 7]],
    ['an array holding null', [ID_A, null]],
    ['an array holding an object', [{ id: ID_A }]],
  ])(
    'treats %s as an answer of the wrong shape',
    async (_label: string, answer: unknown) => {
      const { error, logger } = createLogger();

      await expect(
        readWorkflowReadPolicyExclusions(
          policyAnswering(() => answer as readonly string[]),
          scope,
          1000,
          logger,
        ),
      ).rejects.toMatchObject({
        response: { code: BPM_WORKFLOW_READ_POLICY_FAILED_CODE },
        status: 503,
      });
      expect(error).toHaveBeenCalledTimes(1);
    },
  );

  it('leaves no timer behind after an answer', async () => {
    jest.useFakeTimers();

    try {
      const { logger } = createLogger();
      const pending = readWorkflowReadPolicyExclusions(
        policyAnswering(() => [ID_A]),
        scope,
        60_000,
        logger,
      );

      await pending;

      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('resolveWorkflowReadPolicyTimeoutMs', () => {
  it('uses the default when omitted and keeps a valid value', () => {
    expect(resolveWorkflowReadPolicyTimeoutMs(undefined)).toBe(
      BPM_WORKFLOW_READ_POLICY_DEFAULT_TIMEOUT_MS,
    );
    expect(resolveWorkflowReadPolicyTimeoutMs(1)).toBe(1);
    expect(resolveWorkflowReadPolicyTimeoutMs(2_147_483_647)).toBe(
      2_147_483_647,
    );
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648])(
    'refuses %p, which setTimeout would fire at once',
    (value) => {
      expect(() => resolveWorkflowReadPolicyTimeoutMs(value)).toThrow(
        /workflowReadPolicyTimeoutMs must be an integer between 1 and 2147483647/,
      );
    },
  );
});
