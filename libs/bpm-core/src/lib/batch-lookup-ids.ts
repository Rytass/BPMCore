import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

/** The most ids one "by ids" query takes; the client splits longer lists. */
export const MAX_BATCH_LOOKUP_IDS = 100;

/**
 * The distinct ids of a "by ids" query. An id that a uuid column would refuse
 * is dropped rather than sent to it. `loose`, as PostgreSQL reads them: a
 * hand-written fixed id need not carry a version or variant digit.
 */
export function readBatchLookupIds(ids: readonly string[]): readonly string[] {
  if (ids.length > MAX_BATCH_LOOKUP_IDS) {
    throw new BadRequestException(
      `At most ${MAX_BATCH_LOOKUP_IDS} ids can be looked up at once`,
    );
  }

  return readDistinctLookupIds(ids);
}

/** The same ids for a read that splits a list of any length itself. */
export function readDistinctLookupIds(
  ids: readonly string[],
): readonly string[] {
  return [
    ...new Set(
      ids
        .filter((id) => isUUID(id, 'loose'))
        .map((id): string => id.toLowerCase()),
    ),
  ];
}
