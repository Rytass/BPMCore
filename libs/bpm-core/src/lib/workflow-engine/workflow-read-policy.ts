import { InjectionToken } from '@nestjs/common';
import type { BPMAuthContext } from '../bpm-auth';

/**
 * Narrows who may read **every** case, by read-all or by a template viewer
 * grant, without touching what taking part gives anyone.
 *
 * "Read-all" is exactly this set (`workflow-engine.service.ts`): the role
 * `BPM_ADMIN`, or any of the permissions `bpm:*`, `bpm.workflow.read_all`,
 * `bpm:workflow:read_all`, `workflow.read_all`. The admin guard strings
 * `bpm:admin`, `bpm.admin` and `bpm:admin:*` pass `@BPMAdminOnly()` but are
 * **not** read-all, so a reader holding only those reads cases like any member.
 *
 * Some forms hold content not even an administrator should see, such as an
 * employee care record. For the templates this policy names, the read-all role
 * or permission does not apply to the reader: they read such a case only the
 * way any member does, by taking part in it. A member takes part as the
 * initiator, the member who submitted on the initiator's behalf, an assignee
 * or original assignee, a candidate or original candidate, or a decider; the
 * single-case read also counts a notification recipient and a holder of a
 * supplement position, which the case list does not.
 *
 * The case list, its counts and the dashboard hold the reader to that
 * participation rule, and every read that opens a case first follows the
 * single-case rule (tasks, decisions, tokens, activity, ad-hoc directives, form
 * data-source lookups, and the `signatures` and `verifySignatureChain`
 * queries). The administrator cancel (`adminCancelApprovalInstance`) hands the
 * cancelled case back whole, so it asks the policy too, but only for that:
 * a case of a template the policy names is refused as not found unless the
 * administrator takes part in it. It does not ask whether the administrator
 * holds read-all, so an administrator who passes `@BPMAdminOnly()` without
 * read-all is not refused on a template the policy does not name, and a policy
 * that answers `[]` refuses nothing.
 *
 * A template named here also takes nothing from a viewer grant
 * (`ApprovalTemplateViewerGrantEntity`): the engine takes the exclusions off
 * the granted set, for cases and their attachments alike, so for a reader who
 * holds a grant the policy is asked whether or not they have read-all: a policy
 * that answers `[]` merely because the reader lacks read-all would open the
 * excluded template to them. When it fails there, the lists and the batch read
 * leave grants out, and the single case read answers 503 only for a case of a
 * granted template the reader takes no part in. Attachments (list, download,
 * preview) answer 503 only if the case's template is granted to the reader and
 * they are not a participant, read-all or not; otherwise as before.
 *
 * Not covered, because they never relied on read-all: attachment downloads,
 * which check participation (and viewer grants) only. Also not covered:
 *
 * - administrator maintenance lists (`memberOpenTasks`,
 *   `stuckApprovalInstances`, `inactiveMembersWithOpenTasks`,
 *   `approvalInstanceEvents`), which show a case's title and ids but not its
 *   form data, so keep what must stay hidden out of such a template's case
 *   title. `stuckApprovalInstances` still lists a case of an excluded template;
 *   cancelling it from there answers 404 for an administrator who takes no part;
 * - `workflowWebhookDeliveries`, an administrator query whose
 *   `lastErrorDetail` can echo the receiver's response;
 * - a participant seat an administrator can give themselves: reassigning a task
 *   to themselves makes them its assignee, and an administrator may create a
 *   delegation rule for any member (`createDelegationRule`), so tasks created
 *   afterwards reach them as the delegate;
 * - a viewer grant an administrator gives their own org unit or position: it
 *   opens cases and attachments of that template, read only, and never of a
 *   template named here.
 *
 * Bound through `BPMRootRuntimeOptions.workflowReadPolicy`, or as a provider
 * for `BPM_WORKFLOW_READ_POLICY` (`workflowReadPolicyProvider`); the provider
 * wins when both are given. When none is bound, read-all applies to every
 * template, as before.
 */
export interface BPMWorkflowReadPolicy {
  /**
   * Ids of the templates whose cases `scope`'s read-all role or permission does
   * not open, nor a viewer grant. Asked for a reader who has read-all, for a
   * reader a template viewer grant names (whose granted templates these ids are
   * taken off), by grant administration (only adding, copying and
   * "may this template have grants"; listing, revoking and counting do not
   * ask, so revoking works while the policy is down), and by
   * `adminCancelApprovalInstance`
   * for any operator who passed the administrator guard, read-all or not. So do
   * not assume `scope` has read-all, and do not return `[]` merely because it
   * lacks it. Return `[]` to leave read-all and grants as they are.
   *
   * Asked once for each service read, so a single GraphQL request may ask
   * several times (a case page reads the instance, its tasks, tokens and
   * activity, one read each). The engine does not cache the answer: if it is
   * costly, cache it per request on the host side.
   *
   * It fails closed, never open. If this throws (an `HttpException` too), does
   * not answer within `workflowReadPolicyTimeoutMs` (default 5000 ms), or
   * returns anything but an array of strings, the read fails with a 503
   * (`BPM_WORKFLOW_READ_POLICY_FAILED` or `BPM_WORKFLOW_READ_POLICY_TIMEOUT`);
   * the cause is logged, not returned. The single-case read is the one
   * exception to the 503: a reader who takes part in the case opens it anyway,
   * since the policy cannot take participation away; the lists of a read-all
   * reader, and a read-all reader who takes no part, still get the 503. For a
   * reader without read-all who holds a viewer grant, the lists and the batch
   * read leave grants out instead, and the single-case read answers 503 only
   * for a case of a granted template they take no part in. A string that
   * is not a uuid is ignored (and logged): it cannot name a template. Ids are
   * compared case-insensitively.
   *
   * Keep it fast and side-effect free. A call still running when the timeout
   * fires keeps running.
   */
  readAllExcludedTemplateIds(
    scope: BPMAuthContext,
  ): Promise<readonly string[]> | readonly string[];
}

/**
 * Optional host binding for {@link BPMWorkflowReadPolicy}. Without one,
 * read-all applies to every template, as it did before the policy existed.
 */
export const BPM_WORKFLOW_READ_POLICY: InjectionToken<BPMWorkflowReadPolicy> =
  Symbol('BPM_WORKFLOW_READ_POLICY');
