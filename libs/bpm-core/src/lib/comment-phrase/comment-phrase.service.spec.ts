import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import type { BPMRootRuntimeOptions } from '../bpm/bpm-root-options';
import { CommentPhraseEntity } from './comment-phrase.entity';
import { CommentPhraseService } from './comment-phrase.service';

interface Harness {
  readonly deleteRow: jest.Mock;
  readonly insertValues: jest.Mock;
  readonly service: CommentPhraseService;
}

const createPhrase = (memberId: string, phrase: string): CommentPhraseEntity =>
  Object.assign(new CommentPhraseEntity(), {
    createdAt: new Date('2026-01-01T00:00:00Z'),
    id: `${memberId}/${phrase}`,
    memberId,
    phrase,
  });

const createHarness = (
  stored: readonly CommentPhraseEntity[] = [],
  options: BPMRootRuntimeOptions | null = { commentPhrasesEnabled: true },
): Harness => {
  let rows = stored;
  const insertValues = jest.fn();
  const deleteRow = jest.fn(
    ({ id, memberId }: { readonly id: string; readonly memberId: string }) => {
      const remaining = rows.filter(
        (row) => row.id !== id || row.memberId !== memberId,
      );
      const affected = rows.length - remaining.length;

      rows = remaining;

      return Promise.resolve({ affected });
    },
  );
  const builder = {
    execute: jest.fn(() => Promise.resolve()),
    insert: jest.fn(),
    orIgnore: jest.fn(),
    values: insertValues,
  };

  builder.insert.mockReturnValue(builder);
  builder.orIgnore.mockReturnValue(builder);
  insertValues.mockImplementation(
    (value: { readonly memberId: string; readonly phrase: string }) => {
      rows = [...rows, createPhrase(value.memberId, value.phrase)];

      return builder;
    },
  );

  return {
    deleteRow,
    insertValues,
    service: new CommentPhraseService({
      createQueryBuilder: jest.fn(() => builder),
      delete: deleteRow,
      find: jest.fn(
        ({ where }: { readonly where: { readonly memberId: string } }) =>
          Promise.resolve(
            rows.filter((row) => row.memberId === where.memberId),
          ),
      ),
      findOneByOrFail: jest.fn(
        (where: { readonly memberId: string; readonly phrase: string }) => {
          const row = rows.find(
            (item) =>
              item.memberId === where.memberId && item.phrase === where.phrase,
          );

          return row
            ? Promise.resolve(row)
            : Promise.reject(new Error('not found'));
        },
      ),
    } as unknown as Repository<CommentPhraseEntity>, options),
  };
};

describe('CommentPhraseService', (): void => {
  it.each([
    ['no host options', null],
    ['the option unset', {}],
    ['the option off', { commentPhrasesEnabled: false }],
  ])('refuses every read and write with %s', async (_, options) => {
    const kept = createPhrase('member-1', 'OK');
    const { deleteRow, insertValues, service } = createHarness([kept], options);

    expect(service.enabled).toBe(false);
    await expect(service.listPhrases('member-1')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.addPhrase('member-1', 'new')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.deletePhrase('member-1', kept.id)).rejects.toThrow(
      ForbiddenException,
    );
    expect(insertValues).not.toHaveBeenCalled();
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it('keeps a trimmed phrase for the member only', async (): Promise<void> => {
    const { service } = createHarness();

    await expect(
      service.addPhrase('member-1', '  同意 '),
    ).resolves.toMatchObject({ memberId: 'member-1', phrase: '同意' });
    await expect(service.listPhrases('member-1')).resolves.toHaveLength(1);
    await expect(service.listPhrases('member-2')).resolves.toEqual([]);
  });

  it('returns the kept phrase instead of storing it twice', async (): Promise<void> => {
    const kept = createPhrase('member-1', 'OK');
    const { insertValues, service } = createHarness([kept]);

    await expect(service.addPhrase('member-1', 'OK')).resolves.toBe(kept);
    expect(insertValues).not.toHaveBeenCalled();
  });

  it('refuses a blank phrase, one too long, and one too many', async (): Promise<void> => {
    const { insertValues, service } = createHarness(
      Array.from({ length: 30 }, (_, index) =>
        createPhrase('member-1', `phrase ${index}`),
      ),
    );

    await expect(service.addPhrase('member-2', '  ')).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.addPhrase('member-2', '字'.repeat(201)),
    ).rejects.toThrow('最多 200 字');
    await expect(service.addPhrase('member-1', 'one more')).rejects.toThrow(
      '最多存 30 句',
    );
    expect(insertValues).not.toHaveBeenCalled();
    // At the limit, a phrase already kept is still answered.
    await expect(
      service.addPhrase('member-1', 'phrase 3'),
    ).resolves.toMatchObject({ phrase: 'phrase 3' });
  });

  it("does not delete another member's phrase", async (): Promise<void> => {
    const kept = createPhrase('member-1', 'OK');
    const { service } = createHarness([kept]);

    await expect(service.deletePhrase('member-2', kept.id)).resolves.toBe(
      false,
    );
    await expect(service.listPhrases('member-1')).resolves.toHaveLength(1);
    await expect(service.deletePhrase('member-1', kept.id)).resolves.toBe(true);
    await expect(service.listPhrases('member-1')).resolves.toEqual([]);
  });
});
