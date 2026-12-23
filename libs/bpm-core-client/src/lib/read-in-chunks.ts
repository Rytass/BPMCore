/** The most ids the server takes in one "by ids" query. */
const BATCH_LOOKUP_LIMIT = 100;

/**
 * Reads the records behind `ids` with as few requests as the server's limit
 * allows. Duplicate ids are asked for once; no request for an empty list.
 */
export async function readInChunks<TRecord>(
  ids: readonly string[],
  read: (chunk: readonly string[]) => Promise<readonly TRecord[]>,
): Promise<readonly TRecord[]> {
  const distinctIds = [...new Set(ids)];
  const chunks = Array.from(
    { length: Math.ceil(distinctIds.length / BATCH_LOOKUP_LIMIT) },
    (_, index) =>
      distinctIds.slice(
        index * BATCH_LOOKUP_LIMIT,
        (index + 1) * BATCH_LOOKUP_LIMIT,
      ),
  );

  return (await Promise.all(chunks.map(read))).flat();
}
