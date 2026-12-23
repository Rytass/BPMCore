import { readReferencedPositionIds } from './position-references';

describe('readReferencedPositionIds', () => {
  it('finds each position once, wherever the definition names it', (): void => {
    const ids = readReferencedPositionIds({
      nodes: [
        { data: { approverResolver: { positionId: 'approver' } } },
        {
          data: { approverResolver: { fallback: { positionId: 'fallback' } } },
        },
        { data: { action: { recipients: { positionId: 'approver' } } } },
      ],
      supplementAttachments: { positionIds: ['supplement', 'approver'] },
    });

    expect([...ids].sort()).toEqual(['approver', 'fallback', 'supplement']);
  });

  it('skips values that are not ids', (): void => {
    expect(
      readReferencedPositionIds({ positionId: null, positionIds: [1] }).size,
    ).toBe(0);
    expect(readReferencedPositionIds(null).size).toBe(0);
  });
});
