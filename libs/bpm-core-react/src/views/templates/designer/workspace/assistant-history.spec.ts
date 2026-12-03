/**
 * @jest-environment node
 */
import {
  formatHistorySubtitle,
  groupHistory,
  readHistoryGroup,
} from './assistant-history';

const NOW = new Date(2026, 11, 4, 15, 30);

function at(day: number, hour = 9, minute = 5): string {
  return new Date(2026, 11, day, hour, minute).toISOString();
}

describe('assistant history', (): void => {
  it('puts today, the last week and older apart', (): void => {
    expect(readHistoryGroup(at(4, 1), NOW)).toBe('今天');
    expect(readHistoryGroup(at(1), NOW)).toBe('過去 7 天');
    expect(readHistoryGroup(at(20).replace('2026-12', '2026-11'), NOW)).toBe(
      '更早',
    );
  });

  it('groups in order and drops empty groups', (): void => {
    const items = [
      { id: 'a', updatedAt: at(4) },
      { id: 'b', updatedAt: new Date(2026, 9, 1).toISOString() },
    ];

    expect(
      groupHistory(items, NOW).map(([group, rows]) => [group, rows.length]),
    ).toEqual([
      ['今天', 1],
      ['更早', 1],
    ]);
  });

  it('writes the second line of a row', (): void => {
    expect(formatHistorySubtitle(3, at(4, 9, 5), NOW)).toBe('3 項變更 · 09:05');
    expect(formatHistorySubtitle(0, at(3), NOW)).toBe('0 項變更 · 昨天');
    expect(formatHistorySubtitle(1, at(1), NOW)).toBe('1 項變更 · 12/1');
  });
});
