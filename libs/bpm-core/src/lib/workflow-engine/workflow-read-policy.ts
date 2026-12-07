import { InjectionToken } from '@nestjs/common';
import type { BPMAuthContext } from '../bpm-auth';

/**
 * Narrows who may read **every** case (`BPM_ADMIN`, or a `bpm.workflow.read_all`
 * style permission) without touching anyone else's access.
 *
 * Some forms hold content not even an administrator should see, such as an
 * employee care record. For the templates this policy names, the read-all role
 * or permission does not apply to the reader: they read such a case only the
 * way any member does, by taking part in it (initiator, submitter, assignee,
 * candidate, decider, notification recipient, supplement position). The case
 * list, its counts and the dashboard hold them to the participation rule the
 * list applies to members without read-all, and every read that opens a case
 * first follows the single-case rule (tasks, decisions, tokens, activity,
 * ad-hoc directives, form data-source lookups). So does the administrator
 * cancel (`adminCancelApprovalInstance`), which hands the cancelled case back
 * whole: a case the administrator could not read is refused as not found.
 *
 * Not covered, because they never relied on read-all: attachment downloads,
 * which already check participation only. Also not covered: administrator
 * maintenance lists (`memberOpenTasks`, `stuckApprovalInstances`,
 * `inactiveMembersWithOpenTasks`, `approvalInstanceEvents`), which show a
 * case's title and ids but not its form data (so keep what must stay hidden
 * out of such a template's case title); and an administrator who reassigns a
 * task to themselves becomes its assignee and so a participant.
 *
 * Bound through `BPMRootRuntimeOptions.workflowReadPolicy`, or as a provider
 * for `BPM_WORKFLOW_READ_POLICY` (`workflowReadPolicyProvider`); the provider
 * wins when both are given. When none is bound, read-all applies to every
 * template, as before.
 */
export interface BPMWorkflowReadPolicy {
  /**
   * Ids of the templates whose cases `scope`'s read-all role or permission does
   * not open. Asked only for a reader who has read-all, once per read. Return
   * `[]` to leave read-all as it is.
   *
   * It fails closed, never open. If this throws (an `HttpException` too), does
   * not answer within `workflowReadPolicyTimeoutMs` (default 5000 ms), or
   * returns anything but an array of strings, the read fails with a 503
   * (`BPM_WORKFLOW_READ_POLICY_FAILED` or `BPM_WORKFLOW_READ_POLICY_TIMEOUT`);
   * the cause is logged, not returned. A string that is not a uuid is ignored
   * (and logged): it cannot name a template. Ids are compared case-insensitively.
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
