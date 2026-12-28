import { requestGraphQl } from '../graphql-client';

/**
 * - `RESOLVED`: `memberIds` would get the stage's task today;
 * - `DECIDED_LATER`: it depends on an earlier signer or on what an approver
 *   fills in;
 * - `UNRESOLVED`: nobody is found as things stand;
 * - `UNKNOWN`: the server ran out of time working it out.
 */
export type SubmissionApproverStageStatus =
  'DECIDED_LATER' | 'RESOLVED' | 'UNKNOWN' | 'UNRESOLVED';

export interface SubmissionApproverStageRecord {
  readonly decisionPolicyType: string;
  readonly label: string;
  /**
   * A later stage starts as soon as one of its branches arrives, which cancels
   * this one if it is still open.
   */
  readonly mayBeSkipped: boolean;
  /**
   * People who signed an earlier stage are left out here, so somebody else may
   * sign, or nobody.
   */
  readonly mayChange: boolean;
  readonly memberIds: readonly string[];
  readonly nodeId: string;
  /** From 1. Stages with the same number run side by side. */
  readonly order: number;
  readonly status: SubmissionApproverStageStatus;
}

export interface SubmissionApproverPreviewRecord {
  /** `false` when later stages may be missing from the list. */
  readonly complete: boolean;
  /** A route cannot be chosen at all as things stand. */
  readonly routeUnresolved: boolean;
  readonly stages: readonly SubmissionApproverStageRecord[];
}

/** Whether the host lets an applicant see who would sign before submitting. */
export async function readSubmissionApproverPreviewEnabled(): Promise<boolean> {
  const data = await requestGraphQl<{
    readonly submissionApproverPreviewEnabled: boolean;
  }>(
    `query SubmissionApproverPreviewEnabled {
      submissionApproverPreviewEnabled
    }`,
  );

  return data.submissionApproverPreviewEnabled;
}

/** Who would sign if the signed-in member submitted this form now. */
export async function previewSubmissionApprovers({
  formData,
  initiatorOrgUnitScopeIds,
  templateId,
  title,
}: {
  readonly formData: Readonly<Record<string, unknown>>;
  /** What the submission would carry; see `submitApprovalInstance`. */
  readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
  readonly templateId: string;
  /** What the submission would be titled; conditions may read it. */
  readonly title?: string | null;
}): Promise<SubmissionApproverPreviewRecord> {
  const data = await requestGraphQl<{
    readonly submissionApproverPreview: SubmissionApproverPreviewRecord;
  }>(
    `query SubmissionApproverPreview(
      $formDataJson: String!
      $initiatorOrgUnitScopeIds: [ID!]
      $templateId: String!
      $title: String
    ) {
      submissionApproverPreview(
        formDataJson: $formDataJson
        initiatorOrgUnitScopeIds: $initiatorOrgUnitScopeIds
        templateId: $templateId
        title: $title
      ) {
        complete
        routeUnresolved
        stages {
          decisionPolicyType
          label
          mayBeSkipped
          mayChange
          memberIds
          nodeId
          order
          status
        }
      }
    }`,
    {
      formDataJson: JSON.stringify(formData),
      initiatorOrgUnitScopeIds: initiatorOrgUnitScopeIds
        ? [...initiatorOrgUnitScopeIds]
        : null,
      templateId,
      title: title ?? null,
    },
  );

  return data.submissionApproverPreview;
}
