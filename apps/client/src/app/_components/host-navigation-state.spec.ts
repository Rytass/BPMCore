import {
  HOST_NAVIGATION_STORAGE_KEY,
  readStoredCollapsed,
  resolveHostNavigationMode,
  resolveNavigationCollapsed,
} from './host-navigation-state';

describe('resolveHostNavigationMode', (): void => {
  it.each([
    [1440, 'expanded'],
    [1080, 'expanded'],
    [1079, 'rail'],
    [768, 'rail'],
    [680, 'rail'],
    [679, 'drawer'],
    [390, 'drawer'],
  ])('maps %p to %s', (width, mode): void => {
    expect(resolveHostNavigationMode(width)).toBe(mode);
  });
});

describe('resolveNavigationCollapsed', (): void => {
  it('follows the viewport without a manual choice', (): void => {
    expect(resolveNavigationCollapsed('expanded', null)).toBe(false);
    expect(resolveNavigationCollapsed('rail', null)).toBe(true);
  });

  it('lets the manual choice win', (): void => {
    expect(resolveNavigationCollapsed('expanded', true)).toBe(true);
    expect(resolveNavigationCollapsed('rail', false)).toBe(false);
  });

  it('never collapses the drawer content', (): void => {
    expect(resolveNavigationCollapsed('drawer', true)).toBe(false);
  });
});

describe('readStoredCollapsed', (): void => {
  const storageWith = (value: string | null): Pick<Storage, 'getItem'> => ({
    getItem: (key: string): string | null =>
      key === HOST_NAVIGATION_STORAGE_KEY ? value : null,
  });

  it('reads true, false and nothing', (): void => {
    expect(readStoredCollapsed(storageWith('true'))).toBe(true);
    expect(readStoredCollapsed(storageWith('false'))).toBe(false);
    expect(readStoredCollapsed(storageWith(null))).toBeNull();
    expect(readStoredCollapsed(storageWith('x'))).toBeNull();
  });

  it('survives a blocked storage', (): void => {
    expect(
      readStoredCollapsed({
        getItem: (): string | null => {
          throw new Error('blocked');
        },
      }),
    ).toBeNull();
  });
});
