import type { EntityManager } from 'typeorm';
import type { BPMAuthContext } from '../bpm-auth';

/**
 * Every write of `OrganizationService`, by method name.
 */
export const BPM_ORGANIZATION_WRITE_OPERATIONS = [
  'createOrgUnit',
  'updateOrgUnit',
  'commitOrgUnitTreeDraft',
  'deleteOrgUnit',
  'createPosition',
  'updatePosition',
  'deletePosition',
  'createMembership',
  'updateMembership',
  'deleteMembership',
  'createManagerResolution',
  'updateManagerResolution',
  'deleteManagerResolution',
] as const;

export type BPMOrganizationWriteOperation =
  (typeof BPM_ORGANIZATION_WRITE_OPERATIONS)[number];

/** What `OrganizationService` hands the write hook. */
export interface BPMOrganizationWriteHookInput {
  /** The `OrganizationService` method that is about to write. */
  readonly operation: BPMOrganizationWriteOperation;

  /**
   * The caller. BPM's GraphQL mutations pass the signed-in member. `null` when
   * the service was called from code without an `authContext`.
   */
  readonly authContext: BPMAuthContext | null;

  /** The entity manager of the transaction this write runs in. */
  readonly manager: EntityManager;
}

/**
 * Host hook that runs inside the transaction of every organization write, for
 * work that must commit or roll back together with it (for example recording
 * who made the change).
 *
 * `beforeWrite` is called once per operation, as the first thing in the
 * transaction and before anything is written. A whole org unit tree draft is
 * one operation. A check the service makes before the transaction (a code
 * already used, a row that is not found) refuses the call without reaching the
 * hook; a check it makes inside (`deleteOrgUnit`, `commitOrgUnitTreeDraft`,
 * and the re-check of an org unit or position being deleted or assigned) runs
 * after the hook, and its refusal rolls back what the hook wrote through
 * `manager`. A draft with no moves writes nothing and calls no hook.
 *
 * A thrown error rolls the transaction back and reaches the caller unchanged.
 * There is no timeout, so keep it fast: the transaction stays open while it
 * runs.
 *
 * Use only the `manager` handed in. Your own repository or DataSource takes
 * another connection, and what it writes does not roll back with the write. Do
 * not swallow SQL errors: PostgreSQL aborts the transaction on one, and the
 * write after it then fails with a different error.
 *
 * To record who made a change, keep `authContext.impersonatorMemberId` as well:
 * when someone acts under another member's identity, it is the person actually
 * acting.
 *
 * A host that calls `OrganizationService` directly passes `authContext` itself.
 * A host that writes the organization tables through its own repositories does
 * not go through this hook.
 */
export interface BPMOrganizationWriteHook {
  beforeWrite(input: BPMOrganizationWriteHookInput): Promise<void>;
}
