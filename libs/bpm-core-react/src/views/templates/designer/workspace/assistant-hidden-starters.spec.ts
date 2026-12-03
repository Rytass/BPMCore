/**
 * @jest-environment node
 */
import {
  hideStarterId,
  readHiddenStarterIds,
  type StarterStorage,
} from './assistant-hidden-starters';

function memoryStorage(initial: string | null = null): StarterStorage {
  const data = new Map<string, string>();

  if (initial !== null) {
    data.set('bpm.templateAssistant.hiddenStarters', initial);
  }

  return {
    getItem: (key): string | null => data.get(key) ?? null,
    setItem: (key, value): void => {
      data.set(key, value);
    },
  };
}

describe('hidden starters', (): void => {
  it('starts empty and remembers what was hidden, once each', (): void => {
    const storage = memoryStorage();

    expect(readHiddenStarterIds(storage)).toEqual([]);
    hideStarterId(storage, 'flow-branch');
    hideStarterId(storage, 'flow-branch');
    hideStarterId(storage, 'flow-review');

    expect(readHiddenStarterIds(storage)).toEqual([
      'flow-branch',
      'flow-review',
    ]);
  });

  it('survives unusable storage', (): void => {
    expect(readHiddenStarterIds(null)).toEqual([]);
    expect(readHiddenStarterIds(memoryStorage('not json'))).toEqual([]);
    expect(readHiddenStarterIds(memoryStorage('{"a":1}'))).toEqual([]);
    expect(hideStarterId(null, 'x')).toEqual(['x']);
  });
});
