/** How much of an instance id people read out or type to find a case. */
const CASE_NUMBER_LENGTH = 8;

/**
 * The 案件編號 a list shows: the first characters of the instance id. The
 * keyword of the case lists matches the instance id, so typing this number
 * finds the case (the pending list of `InboxView` cannot search it). It is
 * short, not unique: never use it as a key.
 */
export function formatCaseNumber(instanceId: string): string {
  return instanceId.slice(0, CASE_NUMBER_LENGTH);
}
