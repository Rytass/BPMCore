/**
 * Makes `%`, `_` and `\` in a user's search text match themselves under
 * `ILIKE`, whose default escape character is a backslash.
 *
 * Internal to the package: it is deliberately not re-exported from any
 * barrel, so sharing it between the organization and workflow-engine
 * searches does not widen the public API.
 */
export function escapeLikePattern(searchText: string): string {
  return searchText.replace(/[\\%_]/g, (character) => `\\${character}`);
}
