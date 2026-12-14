import { readFormDateRuleClock } from './use-form-date-rule-clock';

describe('readFormDateRuleClock', (): void => {
  it('reads today on the organization calendar, not the UTC one', (): void => {
    // 17:00 UTC is already the next day in Taipei.
    const instant = new Date('2026-12-13T17:00:00Z');

    expect(readFormDateRuleClock('Asia/Taipei', instant)).toEqual({
      timeZone: 'Asia/Taipei',
      today: '2026-12-14',
    });
    expect(readFormDateRuleClock('UTC', instant)).toEqual({
      timeZone: 'UTC',
      today: '2026-12-13',
    });
  });
});
