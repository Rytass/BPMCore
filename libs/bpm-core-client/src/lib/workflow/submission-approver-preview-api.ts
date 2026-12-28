import { requestGraphQl } from '../graphql-client';

/**
 * - `RESOLVED`: `memberIds` would get the stage's task today;
 * - `DECIDED_LATER`: it depends on an earlier signer or on what an approver
 *   fills in;
 * - `UNRESOLVED`: nobody is found as things stand.
 */
export type SubmissionApproverStageStatus =
  'DECIDED_LATER' | 'RESOLVED' | 'UNRESOLVED';

export interface SubmissionApproverStageRecord {
  readonly decisionPolicyType: string;
  readonly label: string;
  /** An earlier signature may still take somebody off this stage. */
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
}: {
  readonly formData: Readonly<Record<string, unknown>>;
  /** What the submission would carry; see `submitApprovalInstance`. */
  readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
  readonly templateId: string;
}): Promise<SubmissionApproverPreviewRecord> {
  const data = await requestGraphQl<{
    readonly submissionApproverPreview: SubmissionApproverPreviewRecord;
  }>(
    `query SubmissionApproverPreview(
      $formDataJson: String!
      $initiatorOrgUnitScopeIds: [ID!]
      $templateId: String!
    ) {
      submissionApproverPreview(
        formDataJson: $formDataJson
        initiatorOrgUnitScopeIds: $initiatorOrgUnitScopeIds
        templateId: $templateId
      ) {
        complete
        stages {
          decisionPolicyType
          label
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
    },
  );

  return data.submissionApproverPreview;
}
