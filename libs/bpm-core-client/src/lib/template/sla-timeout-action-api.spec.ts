import { listEnabledSlaTimeoutActions } from './sla-timeout-action-api';

describe('listEnabledSlaTimeoutActions', () => {
  const originalFetch = global.fetch;

  afterEach((): void => {
    global.fetch = originalFetch;
  });

  it('returns the actions the host runs', async (): Promise<void> => {
    const fetchMock = jest.fn(
      async (): Promise<Response> =>
        new Response(
          JSON.stringify({
            data: { enabledSlaTimeoutActions: ['REMIND', 'ESCALATE'] },
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        ),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(listEnabledSlaTimeoutActions()).resolves.toEqual([
      'REMIND',
      'ESCALATE',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
