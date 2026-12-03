import { useCallback, useEffect, useRef, useState } from 'react';

export type DraftAutosaveStatus =
  'blocked' | 'error' | 'idle' | 'pending' | 'saved' | 'saving';

export const DRAFT_AUTOSAVE_DELAY_MS = 1800;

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
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  saveRef.current = save;
  revisionRef.current = revision;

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
        setErrorMessage(null);
        setSavedAt(new Date());
      } catch (error: unknown) {
        setErrorMessage(readErrorText(error));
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
    savedAt,
    status,
  };
}
