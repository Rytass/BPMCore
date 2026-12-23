import { readFileTypeChoice, readFileTypeMimeTypes } from './file-type-options';

describe('file type options', (): void => {
  it('reads nothing stored as no limit', (): void => {
    expect(readFileTypeChoice(undefined).selected).toEqual([]);
    expect(readFileTypeMimeTypes([])).toBeUndefined();
  });

  it('writes every MIME type of a preset and reads it back as one option', (): void => {
    const mimeTypes = readFileTypeMimeTypes(['pdf', 'word']);

    expect(mimeTypes).toHaveLength(3);
    expect(
      readFileTypeChoice(mimeTypes).selected.map((option) => option.name),
    ).toEqual(['PDF', 'Word']);
  });

  it('keeps a stored type no preset covers', (): void => {
    const choice = readFileTypeChoice(['application/pdf', 'image/png']);

    expect(choice.selected.map((option) => option.id)).toEqual([
      'pdf',
      'image/png',
    ]);
    expect(
      readFileTypeMimeTypes(choice.selected.map((option) => option.id)),
    ).toEqual(['application/pdf', 'image/png']);
  });

  it('lists half of a preset by its own name instead of the preset', (): void => {
    expect(
      readFileTypeChoice(['application/msword']).selected.map(({ id }) => id),
    ).toEqual(['application/msword']);
  });
});
