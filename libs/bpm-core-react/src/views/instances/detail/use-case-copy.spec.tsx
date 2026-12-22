import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import {
  readLaunchContext,
  type ApprovalInstanceRecord,
} from '@rytass/bpm-core-client/workflow';
import { RouterAdapterProvider } from '../../../lib/router-adapter';
import {
  BPMRoutesProvider,
  createDefaultBPMRoutes,
  type BPMRoutes,
} from '../../../lib/routes-config';
import { useCaseCopy } from './use-case-copy';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  readLaunchContext: jest.fn(),
}));

const readLaunchContextMock = readLaunchContext as jest.MockedFunction<
  typeof readLaunchContext
>;

const INSTANCE = {
  id: 'case 1',
  initiatorMemberId: 'member-1',
  templateId: 'tpl-1',
} as ApprovalInstanceRecord;

const push = jest.fn();

function Probe({
  memberId,
}: {
  readonly memberId: string | null;
}): ReactElement | null {
  const copyCase = useCaseCopy(INSTANCE, memberId);

  return copyCase ? (
    <button onClick={copyCase} type="button">
      copy
    </button>
  ) : null;
}

/** Renders the hook, presses what it offers and returns where that led. */
async function followCopy({
  memberId = 'member-1',
  routes = createDefaultBPMRoutes(),
  withRouter = true,
}: {
  readonly memberId?: string | null;
  readonly routes?: BPMRoutes;
  readonly withRouter?: boolean;
} = {}): Promise<string | null> {
  const container = document.createElement('div');
  const root = createRoot(container);
  const probe = (
    <BPMRoutesProvider value={routes}>
      <Probe memberId={memberId} />
    </BPMRoutesProvider>
  );

  await act(async (): Promise<void> => {
    root.render(
      withRouter ? (
        <RouterAdapterProvider
          value={{ pathname: '/', push, replace: jest.fn() }}
        >
          {probe}
        </RouterAdapterProvider>
      ) : (
        probe
      ),
    );
  });
  await act(async (): Promise<void> => {
    container.querySelector('button')?.click();
  });
  act((): void => root.unmount());

  return (push.mock.calls[0]?.[0] as string | undefined) ?? null;
}

describe('useCaseCopy', () => {
  beforeEach((): void => {
    jest.clearAllMocks();
    readLaunchContextMock.mockResolvedValue(
      {} as Awaited<ReturnType<typeof readLaunchContext>>,
    );
  });

  it('leads the applicant to the launch page with the case to copy', async (): Promise<void> => {
    expect(await followCopy()).toBe(
      '/instances/new?templateId=tpl-1&copyFrom=case%201',
    );
    expect(readLaunchContextMock).toHaveBeenCalledWith('tpl-1');
  });

  it('follows a host that only overrides caseNew', async (): Promise<void> => {
    const routes: BPMRoutes = {
      ...createDefaultBPMRoutes(),
      caseNew: (templateId) => `/workspace/launch/${templateId}`,
    };

    expect(await followCopy({ routes })).toBe(
      '/workspace/launch/tpl-1?copyFrom=case%201',
    );
  });

  it('keeps the prefix of a host that wraps every route', async (): Promise<void> => {
    // Each entry is called detached from the object it came from.
    const routes = Object.fromEntries(
      Object.entries(createDefaultBPMRoutes()).map(([name, route]) => [
        name,
        (...args: readonly unknown[]): string =>
          `/workspace${(route as (...input: readonly unknown[]) => string)(...args)}`,
      ]),
    ) as unknown as BPMRoutes;

    expect(await followCopy({ routes })).toBe(
      '/workspace/instances/new?templateId=tpl-1&copyFrom=case%201',
    );
  });

  it('uses the route a host provides', async (): Promise<void> => {
    const routes: BPMRoutes = {
      ...createDefaultBPMRoutes(),
      caseCopy: ({ instanceId, templateId }) =>
        `/copy/${templateId}/${instanceId}`,
    };

    expect(await followCopy({ routes })).toBe('/copy/tpl-1/case 1');
  });

  it('offers nothing when the host routes have no caseCopy', async (): Promise<void> => {
    // A host that wrote the whole object before the method existed.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { caseCopy: _omitted, ...routes } = createDefaultBPMRoutes();

    expect(await followCopy({ routes })).toBeNull();
    expect(readLaunchContextMock).not.toHaveBeenCalled();
  });

  it.each([['member-2'], [null]])(
    'offers nothing to %s, and asks nothing',
    async (memberId): Promise<void> => {
      expect(await followCopy({ memberId })).toBeNull();
      expect(readLaunchContextMock).not.toHaveBeenCalled();
    },
  );

  it('offers nothing when the template cannot be launched or the query fails', async (): Promise<void> => {
    readLaunchContextMock.mockRejectedValue(new Error('not launchable'));

    expect(await followCopy()).toBeNull();
    expect(readLaunchContextMock).toHaveBeenCalledTimes(1);
  });

  it('offers nothing, and does not throw, without a router', async (): Promise<void> => {
    expect(await followCopy({ withRouter: false })).toBeNull();
    expect(readLaunchContextMock).not.toHaveBeenCalled();
  });
});
