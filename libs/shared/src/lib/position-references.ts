/**
 * Every position id named anywhere in a workflow definition, or in a part of
 * one.
 *
 * Deliberately a structural walk rather than a read of
 * `nodes[].data.approverResolver`: `positionId` also appears in a node's
 * notification recipients, and a new node or resolver shape would silently
 * escape a field-by-field reader — which is exactly the kind of miss that
 * leaves a live template pointing at a deleted position.
 *
 * It recognizes the keys `positionId` (one id) and `positionIds` (a list, as
 * in `supplementAttachments`) and nothing else. Extend this walk in the same
 * change that adds a field named differently.
 */
export function readReferencedPositionIds(value: unknown): ReadonlySet<string> {
  return new Set(collectPositionIds(value));
}

function collectPositionIds(value: unknown): readonly string[] {
  if (Array.isArray(value)) {
    return value.flatMap(collectPositionIds);
  }

  if (typeof value !== 'object' || value === null) {
    return [];
  }

  return Object.entries(value).flatMap(([key, entry]): readonly string[] => {
    if (key === 'positionId' && typeof entry === 'string') {
      return [entry];
    }

    return key === 'positionIds' && Array.isArray(entry)
      ? entry.filter((id): id is string => typeof id === 'string')
      : collectPositionIds(entry);
  });
}
