import { requestGraphQl } from '../graphql-client';

/** Whom a template viewer grant names. */
export type ApprovalTemplateViewerGrantTargetType = 'ORG_UNIT' | 'POSITION';

/**
 * An org unit or position that may read every case of one approval template.
 * A revoked grant stays, with `revokedAt` and `revokedByMemberId` set.
 */
export interface ApprovalTemplateViewerGrantRecord {
  readonly createdAt: string;
  readonly createdByMemberId: string;
  readonly id: string;
  /** Also members of the unit's sub-units; always false for a position. */
  readonly includeDescendants: boolean;
  readonly revokedAt: string | null;
  readonly revokedByMemberId: string | null;
  readonly targetId: string;
  readonly targetType: ApprovalTemplateViewerGrantTargetType;
  readonly templateId: string;
}

export interface ApprovalTemplateViewerGrantTargetInput {
  readonly includeDescendants?: boolean;
  readonly targetId: string;
  readonly targetType: ApprovalTemplateViewerGrantTargetType;
}

export interface AddApprovalTemplateViewerGrantInput extends ApprovalTemplateViewerGrantTargetInput {
  readonly templateId: string;
}

interface ApprovalTemplateViewerGrantsQueryData {
  readonly approvalTemplateViewerGrants: readonly ApprovalTemplateViewerGrantRecord[];
}

interface ApprovalTemplateViewerGrantsAllowedQueryData {
  readonly approvalTemplateViewerGrantsAllowed: boolean;
}

interface ApprovalTemplateViewerGrantMemberCountQueryData {
  readonly approvalTemplateViewerGrantMemberCount: number;
}

interface AddApprovalTemplateViewerGrantMutationData {
  readonly addApprovalTemplateViewerGrant: ApprovalTemplateViewerGrantRecord;
}

interface RevokeApprovalTemplateViewerGrantMutationData {
  readonly revokeApprovalTemplateViewerGrant: ApprovalTemplateViewerGrantRecord;
}

const VIEWER_GRANT_FIELDS = `createdAt
        createdByMemberId
        id
        includeDescendants
        revokedAt
        revokedByMemberId
        targetId
        targetType
        templateId`;

/** Administrator only. Oldest first; revoked grants only with `includeRevoked`. */
export async function listApprovalTemplateViewerGrants(
  templateId: string,
  { includeRevoked = false }: { readonly includeRevoked?: boolean } = {},
): Promise<readonly ApprovalTemplateViewerGrantRecord[]> {
  const data = await requestGraphQl<ApprovalTemplateViewerGrantsQueryData>(
    `query ApprovalTemplateViewerGrants(
      $templateId: String!
      $includeRevoked: Boolean
    ) {
      approvalTemplateViewerGrants(
        templateId: $templateId
        includeRevoked: $includeRevoked
      ) {
        ${VIEWER_GRANT_FIELDS}
      }
    }`,
    { includeRevoked, templateId },
  );

  return data.approvalTemplateViewerGrants;
}

/**
 * Administrator only. False when the workflow read policy excludes the
 * template, so a grant on it would give nothing.
 */
export async function readApprovalTemplateViewerGrantsAllowed(
  templateId: string,
): Promise<boolean> {
  const data =
    await requestGraphQl<ApprovalTemplateViewerGrantsAllowedQueryData>(
      `query ApprovalTemplateViewerGrantsAllowed($templateId: String!) {
      approvalTemplateViewerGrantsAllowed(templateId: $templateId)
    }`,
      { templateId },
    );

  return data.approvalTemplateViewerGrantsAllowed;
}

/**
 * Administrator only. How many distinct members grants to all of `targets`
 * together would name today.
 */
export async function readApprovalTemplateViewerGrantMemberCount(
  targets: readonly ApprovalTemplateViewerGrantTargetInput[],
): Promise<number> {
  const data =
    await requestGraphQl<ApprovalTemplateViewerGrantMemberCountQueryData>(
      `query ApprovalTemplateViewerGrantMemberCount(
      $targets: [ApprovalTemplateViewerGrantTargetInput!]!
    ) {
      approvalTemplateViewerGrantMemberCount(targets: $targets)
    }`,
      { targets },
    );

  return data.approvalTemplateViewerGrantMemberCount;
}

/** Administrator only. Takes effect at once, without publishing. */
export async function addApprovalTemplateViewerGrant(
  input: AddApprovalTemplateViewerGrantInput,
): Promise<ApprovalTemplateViewerGrantRecord> {
  const data = await requestGraphQl<AddApprovalTemplateViewerGrantMutationData>(
    `mutation AddApprovalTemplateViewerGrant(
      $input: AddApprovalTemplateViewerGrantInput!
    ) {
      addApprovalTemplateViewerGrant(input: $input) {
        ${VIEWER_GRANT_FIELDS}
      }
    }`,
    { input },
  );

  return data.addApprovalTemplateViewerGrant;
}

/** Administrator only. The row is kept, marked with who revoked it and when. */
export async function revokeApprovalTemplateViewerGrant(
  id: string,
): Promise<ApprovalTemplateViewerGrantRecord> {
  const data =
    await requestGraphQl<RevokeApprovalTemplateViewerGrantMutationData>(
      `mutation RevokeApprovalTemplateViewerGrant($id: String!) {
      revokeApprovalTemplateViewerGrant(id: $id) {
        ${VIEWER_GRANT_FIELDS}
      }
    }`,
      { id },
    );

  return data.revokeApprovalTemplateViewerGrant;
}
