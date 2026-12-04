/**
 * @jest-environment node
 */
import {
  CanvasDropItem,
  isSameCanvasDropTarget,
  readCanvasDropTarget,
  readCanvasMoveIndex,
} from './canvas-drop-target';

// Two ½ fields on the first row, a full one on the second, then three ⅓.
const ITEMS: readonly CanvasDropItem[] = [
  {
    fieldKey: 'a',
    index: 0,
    rect: { bottom: 60, left: 0, right: 296, top: 0 },
  },
  {
    fieldKey: 'b',
    index: 1,
    rect: { bottom: 60, left: 304, right: 600, top: 0 },
  },
  {
    fieldKey: 'c',
    index: 2,
    rect: { bottom: 130, left: 0, right: 600, top: 70 },
  },
  {
    fieldKey: 'd',
    index: 3,
    rect: { bottom: 200, left: 0, right: 194, top: 140 },
  },
  {
    fieldKey: 'e',
    index: 4,
    rect: { bottom: 200, left: 202, right: 396, top: 140 },
  },
  {
    fieldKey: 'f',
    index: 5,
    rect: { bottom: 200, left: 404, right: 600, top: 140 },
  },
];

describe('readCanvasDropTarget', (): void => {
  it('drops before a card when the pointer is on its left half', (): void => {
    expect(readCanvasDropTarget({ x: 330, y: 30 }, ITEMS, 6)).toEqual({
      fieldKey: 'b',
      insertAt: 1,
      side: 'before',
    });
  });

  it('drops after a card when the pointer is on its right half', (): void => {
    expect(readCanvasDropTarget({ x: 350, y: 160 }, ITEMS, 6)).toEqual({
      fieldKey: 'e',
      insertAt: 5,
      side: 'after',
    });
  });

  it('reads the row, not just the horizontal position', (): void => {
    expect(readCanvasDropTarget({ x: 50, y: 100 }, ITEMS, 6)).toEqual({
      fieldKey: 'c',
      insertAt: 2,
      side: 'before',
    });
  });

  it('takes the nearest row when the pointer is in the gap between rows', (): void => {
    expect(readCanvasDropTarget({ x: 590, y: 64 }, ITEMS, 6)).toEqual({
      fieldKey: 'b',
      insertAt: 2,
      side: 'after',
    });
  });

  it('takes the nearest card when the pointer is between two cards', (): void => {
    expect(readCanvasDropTarget({ x: 299, y: 30 }, ITEMS, 6).fieldKey).toBe(
      'a',
    );
  });

  it('appends below the last row', (): void => {
    expect(readCanvasDropTarget({ x: 100, y: 260 }, ITEMS, 6)).toEqual({
      fieldKey: null,
      insertAt: 6,
      side: 'end',
    });
  });

  it('appends to an empty canvas', (): void => {
    expect(readCanvasDropTarget({ x: 0, y: 0 }, [], 0)).toEqual({
      fieldKey: null,
      insertAt: 0,
      side: 'end',
    });
  });
});

describe('readCanvasMoveIndex', (): void => {
  it('accounts for the dragged field leaving its slot', (): void => {
    expect(readCanvasMoveIndex(1, 4)).toBe(3);
    expect(readCanvasMoveIndex(4, 1)).toBe(1);
    // Next to its own slot: no move.
    expect(readCanvasMoveIndex(2, 2)).toBe(2);
    expect(readCanvasMoveIndex(2, 3)).toBe(2);
  });
});

describe('isSameCanvasDropTarget', (): void => {
  it('compares by value', (): void => {
    expect(
      isSameCanvasDropTarget(
        { fieldKey: 'a', insertAt: 0, side: 'before' },
        { fieldKey: 'a', insertAt: 0, side: 'before' },
      ),
    ).toBe(true);
    expect(
      isSameCanvasDropTarget(null, {
        fieldKey: null,
        insertAt: 0,
        side: 'end',
      }),
    ).toBe(false);
    expect(isSameCanvasDropTarget(null, null)).toBe(true);
  });
});
