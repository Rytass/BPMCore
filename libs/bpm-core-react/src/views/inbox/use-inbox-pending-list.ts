/** What a configured pending list asks the server, and what came back. */
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  readInboxTaskPage,
  type InboxTaskFilter,
  type InboxTaskPage,
  type InboxTaskSort,
} from '@rytass/bpm-core-client/workflow';
import {
  readInboxErrorMessage,
  readInboxSortOptionId,
  readInboxTaskFilters,
  type InboxSearchDraft,
  type InboxViewPendingList,
} from './inbox-pending-list';

/** How long typing has to pause before the text is searched. */
export const INBOX_SEARCH_DELAY_MS = 400;

/**
 * When a changed draft is searched: at once, after typing pauses, or not until
 * a later change says so.
 */
export type InboxSearchTiming = 'now' | 'after-pause' | 'hold';

interface Query {
  readonly filters: readonly InboxTaskFilter[];
  readonly page: number;
  readonly pageSize: number;
  readonly sort: InboxTaskSort | null;
}

interface Result {
  readonly error: string | null;
  /** Whether `loaded` was read with search conditions. */
  readonly filtered: boolean;
  readonly loaded: InboxTaskPage | null;
  readonly loading: boolean;
}

const INITIAL_RESULT: Result = {
  error: null,
  filtered: false,
  loaded: null,
  loading: true,
};

export interface InboxPendingListState extends Result {
  /**
   * How often the search was cleared. A control that keeps a value of its own
   * takes it as its `key`, so clearing draws a new one.
   */
  readonly clearCount: number;
  readonly drafts: Readonly<Record<string, InboxSearchDraft>>;
  readonly page: number;
  readonly pageSize: number;
  readonly sort: InboxTaskSort | null;
  /** Clears the search and returns to the default sort. */
  readonly reset: () => void;
  readonly setDraft: (
    key: string,
    draft: InboxSearchDraft,
    timing: InboxSearchTiming,
  ) => void;
  readonly setPage: (page: number) => void;
  readonly setPageSize: (pageSize: number) => void;
  readonly setSort: (sort: InboxTaskSort | null) => void;
  /** Searches what the controls hold now, reading again even if unchanged. */
  readonly submit: () => void;
}

/**
 * The state of a configured pending list; nothing is read while `config` is
 * absent. Every change of what is asked reads once, and only the latest
 * request may write, so a slow earlier answer cannot replace a later one.
 */
export function useInboxPendingList(
  memberId: string | null,
  config: InboxViewPendingList | undefined,
): InboxPendingListState {
  const [query, setQuery] = useState<Query>(() => ({
    filters: [],
    page: 1,
    pageSize: 20,
    sort: config?.defaultSort ?? null,
  }));
  const [drafts, setDrafts] = useState<
    Readonly<Record<string, InboxSearchDraft>>
  >({});
  const [result, setResult] = useState<Result>(INITIAL_RESULT);
  const [clearCount, setClearCount] = useState(0);
  const draftsRef = useRef(drafts);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestRequestRef = useRef(0);
  const enabled = config !== undefined;

  useEffect((): (() => void) => (): void => clearTimeout(timerRef.current), []);

  useEffect((): void => {
    if (!enabled) {
      return;
    }

    const request = latestRequestRef.current + 1;

    latestRequestRef.current = request;

    if (!memberId) {
      setResult({ ...INITIAL_RESULT, loading: false });

      return;
    }

    setResult((previous) => ({ ...previous, error: null, loading: true }));

    void readInboxTaskPage(query).then(
      (loaded): void => {
        if (latestRequestRef.current !== request) {
          return;
        }

        const lastPage = Math.max(
          1,
          Math.ceil(loaded.totalCount / query.pageSize),
        );

        // The list shrank since the page was chosen.
        if (!loaded.items.length && query.page > lastPage) {
          setQuery((previous) => ({ ...previous, page: lastPage }));

          return;
        }

        setResult({
          error: null,
          filtered: query.filters.length > 0,
          loaded,
          loading: false,
        });
      },
      (requestError: unknown): void => {
        if (latestRequestRef.current === request) {
          console.error('[BPM] the inbox list could not be read', requestError);
          setResult((previous) => ({
            ...previous,
            error: readInboxErrorMessage(requestError),
            loading: false,
          }));
        }
      },
    );
  }, [enabled, memberId, query]);

  function search(readAgain: boolean): void {
    clearTimeout(timerRef.current);

    const filters = readInboxTaskFilters(
      config?.searchFields ?? [],
      draftsRef.current,
    );

    setQuery((previous): Query => {
      const unchanged =
        JSON.stringify(filters) === JSON.stringify(previous.filters);

      if (unchanged) {
        return readAgain ? { ...previous } : previous;
      }

      return { ...previous, filters, page: 1 };
    });
  }

  function writeDrafts(next: Readonly<Record<string, InboxSearchDraft>>): void {
    draftsRef.current = next;
    setDrafts(next);
  }

  return {
    ...result,
    clearCount,
    drafts,
    page: query.page,
    pageSize: query.pageSize,
    sort: query.sort,
    reset: (): void => {
      const sort = config?.defaultSort ?? null;

      clearTimeout(timerRef.current);
      writeDrafts({});
      // Committed before the click goes on to `document`: a calendar still
      // open would take it as a click away and send its range again.
      flushSync((): void => setClearCount((previous) => previous + 1));
      setQuery((previous): Query =>
        !previous.filters.length &&
        readInboxSortOptionId(previous.sort) === readInboxSortOptionId(sort)
          ? previous
          : { ...previous, filters: [], page: 1, sort },
      );
    },
    setDraft: (key, draft, timing): void => {
      writeDrafts({ ...draftsRef.current, [key]: draft });
      clearTimeout(timerRef.current);

      if (timing === 'now') {
        search(false);
      } else if (timing === 'after-pause') {
        timerRef.current = setTimeout(
          (): void => search(false),
          INBOX_SEARCH_DELAY_MS,
        );
      }
    },
    setPage: (page): void => setQuery((previous) => ({ ...previous, page })),
    setPageSize: (pageSize): void =>
      setQuery((previous) => ({ ...previous, page: 1, pageSize })),
    setSort: (sort): void =>
      setQuery((previous): Query =>
        readInboxSortOptionId(previous.sort) === readInboxSortOptionId(sort)
          ? previous
          : { ...previous, page: 1, sort },
      ),
    submit: (): void => search(true),
  };
}
