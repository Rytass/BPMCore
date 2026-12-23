import { InjectionToken } from '@nestjs/common';
import type { InboxTaskColumnType } from '@rytass/bpm-core-shared';
import type { BPMAuthContext } from '../bpm-auth';

/** One column the host adds to the inbox page. */
export interface BPMInboxColumn {
  /**
   * The field code a sort or a filter names. It must not be a built-in one
   * (`INBOX_TASK_BUILT_IN_FIELDS`) or repeat another column's.
   */
  readonly key: string;
  readonly type: InboxTaskColumnType;
}

/** One case the host is asked about. */
export interface BPMInboxColumnCase {
  readonly businessKey: string | null;
  readonly formData: Readonly<Record<string, unknown>>;
  readonly initiatorMemberId: string;
  readonly instanceId: string;
  readonly templateId: string;
  readonly templateKey: string | null;
  /** Given for a template deleted since the case started, too. */
  readonly templateName: string | null;
  /** The title stored on the case, not the one a list builds from the form. */
  readonly title: string;
}

/**
 * The answer: by instance id, then by column key. A case or a key left out, a
 * `null` and a blank text are empty values. A `DATE` column takes
 * `YYYY-MM-DD`; anything else is read as empty and logged.
 */
export type BPMInboxColumnValues = ReadonlyMap<
  string,
  Readonly<Record<string, string | null | undefined>>
>;

/**
 * Fills the host's own columns of the inbox page (`inboxTaskPage`), for data
 * BPM does not hold, such as a number the host's document carries.
 *
 * Bound through `BPMRootRuntimeOptions.inboxColumns`, or as a provider for
 * `BPM_INBOX_COLUMN_PROVIDER` (`inboxColumnProvider`); the provider wins when
 * both are given. When none is bound the page has no host columns.
 */
export interface BPMInboxColumnProvider {
  /** Read once at boot; a column that clashes fails the boot. */
  columns(): readonly BPMInboxColumn[];

  /**
   * The values of a batch of cases, each given once. `cases` are only cases
   * `viewer` has an open task on: all of those left by the built-in filters
   * when the request sorts or searches by a host column (at most as many as
   * the server's row limit), else only the ones on the page.
   *
   * If this throws, does not answer within `inboxColumnsTimeoutMs` (default
   * 5000 ms) or answers with something that is not a `Map`, a request that
   * sorts or searches by a host column fails with a 503, and any other request
   * still lists the tasks, with the host columns empty and
   * `hostColumnsUnavailable` set. The cause is never returned, and the log
   * gets only its class, `code` and stack frames, since a message can quote
   * form content. A call still running when the timeout fires keeps running.
   */
  resolve(
    cases: readonly BPMInboxColumnCase[],
    viewer: BPMAuthContext,
  ): Promise<BPMInboxColumnValues> | BPMInboxColumnValues;
}

/** Optional host binding for {@link BPMInboxColumnProvider}. */
export const BPM_INBOX_COLUMN_PROVIDER: InjectionToken<BPMInboxColumnProvider> =
  Symbol('BPM_INBOX_COLUMN_PROVIDER');
