/**
 * 「歸屬範圍：{unit}、{unit}」 for a case submitted with
 * `initiatorOrgUnitScopeIds`, or `null` for one submitted without a scope.
 * `names` is what `useOrgUnitNames` gives: a unit it has no name for (unknown
 * to the server, or the lookup failed) shows as 「未知組織」, never as its id.
 */
export function readInitiatorOrgUnitScopeLabel(
  scopeIds: readonly string[] | null | undefined,
  names: ReadonlyMap<string, string>,
): string | null {
  if (!scopeIds?.length) {
    return null;
  }

  return `歸屬範圍：${scopeIds
    .map((scopeId) => names.get(scopeId) ?? '未知組織')
    .join('、')}`;
}
