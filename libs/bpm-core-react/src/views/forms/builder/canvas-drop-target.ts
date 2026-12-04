/**
 * Where a field dragged over the form canvas would land.
 *
 * The canvas wraps fields of ⅓, ½ and full width into rows, which a
 * single-axis drag-and-drop list cannot model: the drop point is worked out
 * from the pointer and the cards' boxes instead.
 */

export interface CanvasDropRect {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface CanvasDropItem {
  readonly fieldKey: string;
  /** The field's index in the schema. */
  readonly index: number;
  readonly rect: CanvasDropRect;
}

export type CanvasDropSide = 'after' | 'before' | 'end';

export interface CanvasDropTarget {
  /** The card the indicator sits beside; `null` at the end of the form. */
  readonly fieldKey: string | null;
  /** The schema index the field is inserted at, before any removal. */
  readonly insertAt: number;
  readonly side: CanvasDropSide;
}

/** Rows are matched with this much slack for sub-pixel layout. */
const ROW_TOLERANCE = 1;

function readVerticalDistance(y: number, rect: CanvasDropRect): number {
  if (y < rect.top) {
    return rect.top - y;
  }

  return y > rect.bottom ? y - rect.bottom : 0;
}

function readHorizontalDistance(x: number, rect: CanvasDropRect): number {
  if (x < rect.left) {
    return rect.left - x;
  }

  return x > rect.right ? x - rect.right : 0;
}

/**
 * The drop target for a pointer at `point`. `items` are the cards on the
 * canvas, without the one being dragged; `fieldCount` is the schema's length.
 */
export function readCanvasDropTarget(
  point: { readonly x: number; readonly y: number },
  items: readonly CanvasDropItem[],
  fieldCount: number,
): CanvasDropTarget {
  const end: CanvasDropTarget = {
    fieldKey: null,
    insertAt: fieldCount,
    side: 'end',
  };

  if (items.length === 0) {
    return end;
  }

  const lowestBottom = Math.max(...items.map((item) => item.rect.bottom));

  if (point.y > lowestBottom) {
    return end;
  }

  const nearestRowDistance = Math.min(
    ...items.map((item) => readVerticalDistance(point.y, item.rect)),
  );
  const row = items.filter(
    (item) =>
      readVerticalDistance(point.y, item.rect) <=
      nearestRowDistance + ROW_TOLERANCE,
  );
  const nearest = row.reduce((best, item) =>
    readHorizontalDistance(point.x, item.rect) <
    readHorizontalDistance(point.x, best.rect)
      ? item
      : best,
  );
  const before = point.x < (nearest.rect.left + nearest.rect.right) / 2;

  return {
    fieldKey: nearest.fieldKey,
    insertAt: before ? nearest.index : nearest.index + 1,
    side: before ? 'before' : 'after',
  };
}

/**
 * The index a field moved from `sourceIndex` ends at, when it is inserted at
 * `insertAt` of the list it is still part of.
 */
export function readCanvasMoveIndex(
  sourceIndex: number,
  insertAt: number,
): number {
  return insertAt > sourceIndex ? insertAt - 1 : insertAt;
}

export function isSameCanvasDropTarget(
  left: CanvasDropTarget | null,
  right: CanvasDropTarget | null,
): boolean {
  return (
    left?.fieldKey === right?.fieldKey &&
    left?.insertAt === right?.insertAt &&
    left?.side === right?.side
  );
}
