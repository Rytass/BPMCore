import { useCallback, useEffect, useRef, useState } from 'react';

export type DraftAutosaveStatus =
  'blocked' | 'error' | 'idle' | 'pending' | 'saved' | 'saving';

export const DRAFT_AUTOSAVE_DELAY_MS = 1800;

/**
 * How long `saveNow` waits before it judges the draft, so the render that
 * follows the caller's latest edit (or the end of a running save) has landed
 * and the refs below describe the draft as it is now.
 */
export const DRAFT_SAVE_NOW_SETTLE_MS = 100;

/** What `saveNow` did. */
export type DraftSaveNowResult =
  | { readonly status: 'saved' }
  | { readonly status: 'unchanged' }
  | { readonly status: 'blocked'; readonly reason: string }
  | { readonly status: 'error'; readonly message: string };

export interface UseDraftAutosaveOptions {
  /** Why saving must wait (a problem the author has to fix first), or `null`. */
  readonly blockedReason?: string | null;
  /** Quiet period after the last edit before saving. */
  readonly delayMs?: number;
  /** The working copy differs from what is stored. */
  readonly dirty: boolean;
  /** Off while loading, embedded, or while another writer (the assistant) runs. */
  readonly enabled?: boolean;
  /**
   * Changes on every edit. A save that finishes while the author kept typing
   * leaves `dirty` on with a newer revision, which schedules one more save;
   * a revision that already failed is not retried on its own.
   */
  readonly revision: unknown;
  /** Rejects with the failure; resolves once the stored copy is current. */
  readonly save: () => Promise<void>;
}

export interface DraftAutosave {
  readonly blockedReason: string | null;
  readonly errorMessage: string | null;
  /** Saves now instead of waiting for the quiet period (⌘S, leaving). */
  readonly flush: () => Promise<void>;
  /**
   * Saves what is stored out of date right now, even while `enabled` is off
   * (the assistant asks for it mid-turn). It joins the one running save
   * instead of starting a second, and refuses while `blockedReason` is set.
   */
  readonly saveNow: () => Promise<DraftSaveNowResult>;
  readonly retry: () => void;
  readonly savedAt: Date | null;
  readonly status: DraftAutosaveStatus;
}

interface Attempt {
  readonly revision: unknown;
}

function readErrorText(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : '自動儲存失敗';
}

/**
 * Debounced autosave. One save runs at a time; edits made while it runs are
 * saved by a second pass after it finishes. Nothing is saved while
 * `blockedReason` is set, and a failed revision waits for a new edit or an
 * explicit `retry` instead of looping.
 */
export function useDraftAutosave({
  blockedReason = null,
  delayMs = DRAFT_AUTOSAVE_DELAY_MS,
  dirty,
  enabled = true,
  revision,
  save,
}: UseDraftAutosaveOptions): DraftAutosave {
  const saveRef = useRef(save);
  const revisionRef = useRef(revision);
  const runningRef = useRef<Promise<void> | null>(null);
  const lastAttemptRef = useRef<Attempt | null>(null);
  const lastErrorRef = useRef<string | null>(null);
  const dirtyRef = useRef(dirty);
  const blockedReasonRef = useRef(blockedReason);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  saveRef.current = save;
  revisionRef.current = revision;
  dirtyRef.current = dirty;
  blockedReasonRef.current = blockedReason;

  const run = useCallback((): Promise<void> => {
    if (runningRef.current !== null) {
      return runningRef.current;
    }

    const attempt: Attempt = { revision: revisionRef.current };

    lastAttemptRef.current = attempt;
    setSaving(true);

    const running = (async (): Promise<void> => {
      try {
        await saveRef.current();
        lastErrorRef.current = null;
        setErrorMessage(null);
        setSavedAt(new Date());
      } catch (error: unknown) {
        lastErrorRef.current = readErrorText(error);
        setErrorMessage(lastErrorRef.current);
      } finally {
        runningRef.current = null;
        setSaving(false);
      }
    })();

    runningRef.current = running;

    return running;
  }, []);

  const attempted = lastAttemptRef.current;
  const alreadyTried =
    attempted !== null && Object.is(attempted.revision, revision);

  useEffect((): (() => void) | void => {
    if (!enabled || !dirty || blockedReason || saving || alreadyTried) {
      return undefined;
    }

    const timer = setTimeout((): void => {
      void run();
    }, delayMs);

    return (): void => clearTimeout(timer);
  }, [
    alreadyTried,
    blockedReason,
    delayMs,
    dirty,
    enabled,
    revision,
    run,
    saving,
  ]);

  const flush = useCallback(async (): Promise<void> => {
    if (runningRef.current !== null) {
      await runningRef.current;
    }

    if (enabled && dirty && !blockedReason) {
      await run();
    }
  }, [blockedReason, dirty, enabled, run]);

  const saveNow = useCallback(async (): Promise<DraftSaveNowResult> => {
    const settle = (): Promise<void> =>
      new Promise((resolve): void => {
        setTimeout(resolve, DRAFT_SAVE_NOW_SETTLE_MS);
      });

    await settle();

    // A save that is already out covers the edits made before it started:
    // wait for it, never write beside it.
    if (runningRef.current !== null) {
      await runningRef.current;
      await settle();
    }

    if (!dirtyRef.current) {
      return { status: 'unchanged' };
    }

    if (blockedReasonRef.current) {
      return { reason: blockedReasonRef.current, status: 'blocked' };
    }

    await run();

    return lastErrorRef.current === null
      ? { status: 'saved' }
      : { message: lastErrorRef.current, status: 'error' };
  }, [run]);

  const retry = useCallback((): void => {
    lastAttemptRef.current = null;
    setErrorMessage(null);
    void run();
  }, [run]);

  const failed = errorMessage !== null && dirty && alreadyTried;
  const status: DraftAutosaveStatus = saving
    ? 'saving'
    : dirty && blockedReason
      ? 'blocked'
      : failed
        ? 'error'
        : dirty && enabled
          ? 'pending'
          : savedAt !== null
            ? 'saved'
            : 'idle';

  return {
    blockedReason: dirty ? blockedReason : null,
    errorMessage: failed ? errorMessage : null,
    flush,
    retry,
    saveNow,
    savedAt,
    status,
  };
}
