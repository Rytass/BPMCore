import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  type DraftAutosave,
  useDraftAutosave,
  type UseDraftAutosaveOptions,
} from './use-draft-autosave';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const DELAY = 1000;

function deferred(): {
  readonly promise: Promise<void>;
  readonly resolve: () => void;
} {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });

  return { promise, resolve };
}

interface Harness {
  readonly latest: () => DraftAutosave;
  readonly render: (props: Partial<UseDraftAutosaveOptions>) => Promise<void>;
  readonly unmount: () => Promise<void>;
}

function setup(
  save: UseDraftAutosaveOptions['save'],
  initial: Partial<UseDraftAutosaveOptions> = {},
): Harness {
  let current: DraftAutosave | null = null;
  const root: Root = createRoot(document.createElement('div'));
  const base: UseDraftAutosaveOptions = {
    delayMs: DELAY,
    dirty: false,
    revision: 0,
    save,
    ...initial,
  };

  function Probe(props: UseDraftAutosaveOptions): ReactElement {
    current = useDraftAutosave(props);

    return <div />;
  }

  const render = async (
    props: Partial<UseDraftAutosaveOptions>,
  ): Promise<void> => {
    await act(async (): Promise<void> => {
      root.render(<Probe {...base} {...props} />);
    });
  };

  return {
    latest: (): DraftAutosave => {
      if (current === null) {
        throw new Error('not rendered');
      }

      return current;
    },
    render,
    unmount: async (): Promise<void> => {
      await act(async (): Promise<void> => root.unmount());
    },
  };
}

async function advance(ms: number): Promise<void> {
  await act(async (): Promise<void> => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('useDraftAutosave', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does nothing while the draft is clean', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({});
    await advance(DELAY * 3);

    expect(save).not.toHaveBeenCalled();
    expect(harness.latest().status).toBe('idle');
    await harness.unmount();
  });

  it('saves once after the quiet period and restarts it on each edit', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    expect(harness.latest().status).toBe('pending');
    await advance(DELAY - 100);
    await harness.render({ dirty: true, revision: 2 });
    await advance(DELAY - 100);

    expect(save).not.toHaveBeenCalled();

    await advance(200);

    expect(save).toHaveBeenCalledTimes(1);
    await harness.render({ dirty: false, revision: 2 });
    expect(harness.latest().status).toBe('saved');
    expect(harness.latest().savedAt).toBeInstanceOf(Date);
    await harness.unmount();
  });

  it('runs one save at a time and saves again for edits made meanwhile', async () => {
    const first = deferred();
    const save = jest
      .fn<Promise<void>, []>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    await advance(DELAY);

    expect(save).toHaveBeenCalledTimes(1);
    expect(harness.latest().status).toBe('saving');

    await harness.render({ dirty: true, revision: 2 });
    await advance(DELAY * 3);

    expect(save).toHaveBeenCalledTimes(1);

    await act(async (): Promise<void> => {
      first.resolve();
      await first.promise;
    });
    await advance(DELAY);

    expect(save).toHaveBeenCalledTimes(2);
    await harness.unmount();
  });

  it('does not save again for the same revision after a save', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    await advance(DELAY);
    await advance(DELAY * 3);

    expect(save).toHaveBeenCalledTimes(1);
    await harness.unmount();
  });

  it('holds back while blocked and reports the reason', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({
      blockedReason: '有問題，暫未儲存',
      dirty: true,
      revision: 1,
    });
    await advance(DELAY * 3);

    expect(save).not.toHaveBeenCalled();
    expect(harness.latest().status).toBe('blocked');
    expect(harness.latest().blockedReason).toBe('有問題，暫未儲存');

    await harness.render({ blockedReason: null, dirty: true, revision: 1 });
    await advance(DELAY);

    expect(save).toHaveBeenCalledTimes(1);
    await harness.unmount();
  });

  it('does not save while disabled', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, enabled: false, revision: 1 });
    await advance(DELAY * 3);

    expect(save).not.toHaveBeenCalled();
    await harness.unmount();
  });

  it('stops after a failure until the draft changes or the author retries', async () => {
    const save = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue(undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    await advance(DELAY);
    await advance(DELAY * 3);

    expect(save).toHaveBeenCalledTimes(1);
    expect(harness.latest().status).toBe('error');
    expect(harness.latest().errorMessage).toBe('network down');

    await act(async (): Promise<void> => {
      harness.latest().retry();
    });

    expect(save).toHaveBeenCalledTimes(2);
    await harness.render({ dirty: false, revision: 1 });
    expect(harness.latest().status).toBe('saved');
    expect(harness.latest().errorMessage).toBeNull();
    await harness.unmount();
  });

  it('retries on its own once the draft changes after a failure', async () => {
    const save = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    await advance(DELAY);
    await harness.render({ dirty: true, revision: 2 });

    expect(harness.latest().status).toBe('pending');
    await advance(DELAY);

    expect(save).toHaveBeenCalledTimes(2);
    await harness.unmount();
  });

  it('flush saves immediately', async () => {
    const save = jest.fn(async (): Promise<void> => undefined);
    const harness = setup(save);

    await harness.render({ dirty: true, revision: 1 });
    await act(async (): Promise<void> => {
      await harness.latest().flush();
    });

    expect(save).toHaveBeenCalledTimes(1);
    await harness.unmount();
  });
});
