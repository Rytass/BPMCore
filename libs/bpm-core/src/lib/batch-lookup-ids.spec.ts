import { BadRequestException } from '@nestjs/common';
import {
  MAX_BATCH_LOOKUP_IDS,
  readBatchLookupIds,
  readDistinctLookupIds,
} from './batch-lookup-ids';

const ID = 'a0000000-0000-4000-8000-00000000000a';

describe('readBatchLookupIds', () => {
  it('keeps each uuid once and drops anything else', (): void => {
    expect(readBatchLookupIds([ID, ID.toUpperCase(), 'instance-1'])).toEqual([
      ID,
    ]);
  });

  it('keeps a fixed id that carries no uuid version', (): void => {
    const fixedId = '00000000-0000-0000-0000-000000000001';

    expect(readBatchLookupIds([fixedId])).toEqual([fixedId]);
  });

  it('refuses more ids than one request may carry', (): void => {
    expect(() =>
      readBatchLookupIds(
        Array.from({ length: MAX_BATCH_LOOKUP_IDS + 1 }, (): string => ID),
      ),
    ).toThrow(BadRequestException);
  });

  it('takes a list of any length when the reader splits it itself', (): void => {
    const ids = Array.from(
      { length: MAX_BATCH_LOOKUP_IDS + 1 },
      (_, index): string =>
        `a0000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );

    expect(readDistinctLookupIds([...ids, ids[0], 'instance-1'])).toEqual(ids);
  });
});
