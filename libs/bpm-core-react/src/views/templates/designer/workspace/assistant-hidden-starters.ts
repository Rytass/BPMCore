/** The part of `Storage` the hidden-starter list needs. */
export interface StarterStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const HIDDEN_STARTERS_KEY = 'bpm.templateAssistant.hiddenStarters';

/** The start-option ids the user asked not to see again this session. */
export function readHiddenStarterIds(
  storage: StarterStorage | null,
): readonly string[] {
  if (storage === null) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(
      storage.getItem(HIDDEN_STARTERS_KEY) ?? '[]',
    );

    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

/** The list with `id` added; storage that refuses the write is ignored. */
export function hideStarterId(
  storage: StarterStorage | null,
  id: string,
): readonly string[] {
  const next = [...new Set([...readHiddenStarterIds(storage), id])];

  try {
    storage?.setItem(HIDDEN_STARTERS_KEY, JSON.stringify(next));
  } catch {
    // Storage may be blocked; the choice then lasts until the panel closes.
  }

  return next;
}

/** `sessionStorage`, or null where it is not reachable (SSR, blocked). */
export function readSessionStarterStorage(): StarterStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}
