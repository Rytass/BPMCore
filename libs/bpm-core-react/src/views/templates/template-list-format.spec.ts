import {
  formatLastEdited,
  formatLatestPublished,
  formatRelativeEditedAt,
} from './template-list-format';

describe('template list formatting', (): void => {
  const now = new Date(2026, 11, 4, 15, 0, 0);

  it('shows version and date, or a dash when never published', (): void => {
    expect(formatLatestPublished(3, new Date(2026, 10, 20, 9).toISOString())).toBe(
      'v3 · 2026/11/20',
    );
    expect(formatLatestPublished(null, null)).toBe('—');
  });

  it('uses relative days for today and yesterday, dates otherwise', (): void => {
    expect(
      formatRelativeEditedAt(new Date(2026, 11, 4, 14, 32).toISOString(), now),
    ).toBe('今天 14:32');
    expect(
      formatRelativeEditedAt(new Date(2026, 11, 3, 23, 59).toISOString(), now),
    ).toBe('昨天');
    expect(
      formatRelativeEditedAt(new Date(2026, 10, 12, 8).toISOString(), now),
    ).toBe('11/12');
    expect(
      formatRelativeEditedAt(new Date(2025, 10, 12, 8).toISOString(), now),
    ).toBe('2025/11/12');
  });

  it('prefixes the editor when known', (): void => {
    const at = new Date(2026, 11, 3, 10).toISOString();

    expect(formatLastEdited('林總經理', at, now)).toBe('林總經理 · 昨天');
    expect(formatLastEdited(null, at, now)).toBe('昨天');
  });
});
