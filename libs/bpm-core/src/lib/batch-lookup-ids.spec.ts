import { BadRequestException } from '@nestjs/common';
import { MAX_BATCH_LOOKUP_IDS, readBatchLookupIds } from './batch-lookup-ids';

const ID = 'a0000000-0000-4000-8000-00000000000a';

describe('readBatchLookupIds', () => {
  it('keeps each uuid once and drops anything else', (): void => {
    expect(readBatchLookupIds([ID, ID.toUpperCase(), 'instance-1'])).toEqual([
      ID,
    ]);
  });

  it('refuses more ids than one request may carry', (): void => {
    expect(() =>
      readBatchLookupIds(
        Array.from({ length: MAX_BATCH_LOOKUP_IDS + 1 }, (): string => ID),
      ),
    ).toThrow(BadRequestException);
  });
});
