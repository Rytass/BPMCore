import type { WorkflowDefinition } from '@rytass/bpm-core-shared';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import { requestGraphQl } from '../graphql-client';
import type { WorkflowFormData } from './workflow-api';

/** A launch form the signed-in member kept unfinished. */
export interface LaunchFormDraftRecord {
  /** The files in `formData` that can still be submitted. */
  readonly attachments: readonly {
    readonly filename: string;
    readonly id: string;
    readonly sizeBytes: string;
  }[];
  readonly formData: WorkflowFormData;
  readonly id: string;
  readonly templateId: string;
  /** The version whose form was filled in; the current one may be newer. */
  readonly templateVersionId: string;
  readonly updatedAt: string;
}

/** The form and workflow of one template version, published now or before. */
export interface LaunchFormVersionRecord {
  readonly definition: WorkflowDefinition;
  readonly schema: FormDefinitionSchema;
}

/** Whether the host lets a member keep an unfinished launch form. */
export async function readLaunchFormDraftsEnabled(): Promise<boolean> {
  const data = await requestGraphQl<{
    readonly launchFormDraftsEnabled: boolean;
  }>(
    `query LaunchFormDraftsEnabled {
      launchFormDraftsEnabled
    }`,
  );

  return data.launchFormDraftsEnabled;
}

/** The member's draft of the template, or `null`. */
export async function readMyLaunchFormDraft(
  templateId: string,
): Promise<LaunchFormDraftRecord | null> {
  const data = await requestGraphQl<{
    readonly myLaunchFormDrafts: readonly (Omit<
      LaunchFormDraftRecord,
      'formData'
    > & { readonly formDataJson: string })[];
  }>(
    `query MyLaunchFormDraft($templateId: String!) {
      myLaunchFormDrafts(templateId: $templateId) {
        attachments {
          filename
          id
          sizeBytes
        }
        formDataJson
        id
        templateId
        templateVersionId
        updatedAt
      }
    }`,
    { templateId },
  );
  const draft = data.myLaunchFormDrafts[0];

  if (!draft) {
    return null;
  }

  const { formDataJson, ...rest } = draft;

  return { ...rest, formData: JSON.parse(formDataJson) as WorkflowFormData };
}

/** Replaces the member's draft of the template; answers when it was kept. */
export async function saveLaunchFormDraft(input: {
  readonly formData: WorkflowFormData;
  readonly templateId: string;
  readonly templateVersionId: string;
}): Promise<string> {
  const data = await requestGraphQl<{
    readonly saveLaunchFormDraft: { readonly updatedAt: string };
  }>(
    `mutation SaveLaunchFormDraft(
      $formDataJson: String!
      $templateId: String!
      $templateVersionId: String!
    ) {
      saveLaunchFormDraft(
        formDataJson: $formDataJson
        templateId: $templateId
        templateVersionId: $templateVersionId
      ) {
        id
        updatedAt
      }
    }`,
    {
      formDataJson: JSON.stringify(input.formData),
      templateId: input.templateId,
      templateVersionId: input.templateVersionId,
    },
  );

  return data.saveLaunchFormDraft.updatedAt;
}

/**
 * `false` when the member keeps no draft of the template. With `updatedAt`
 * only the draft last saved then is deleted.
 */
export async function deleteLaunchFormDraft(
  templateId: string,
  updatedAt?: string | null,
): Promise<boolean> {
  const data = await requestGraphQl<{
    readonly deleteLaunchFormDraft: boolean;
  }>(
    `mutation DeleteLaunchFormDraft($templateId: String!, $updatedAt: String) {
      deleteLaunchFormDraft(templateId: $templateId, updatedAt: $updatedAt)
    }`,
    { templateId, updatedAt: updatedAt ?? null },
  );

  return data.deleteLaunchFormDraft;
}

/** What a draft of an earlier version was filled in on. */
export async function readLaunchFormVersion(
  templateVersionId: string,
): Promise<LaunchFormVersionRecord> {
  const version = await requestGraphQl<{
    readonly approvalTemplateVersion: {
      readonly formDefinitionVersionId: string | null;
      readonly workflowDefinitionJson: string;
    };
  }>(
    `query LaunchDraftTemplateVersion($id: String!) {
      approvalTemplateVersion(id: $id) {
        formDefinitionVersionId
        workflowDefinitionJson
      }
    }`,
    { id: templateVersionId },
  );
  const { formDefinitionVersionId, workflowDefinitionJson } =
    version.approvalTemplateVersion;

  if (!formDefinitionVersionId) {
    throw new Error('草稿的範本版本沒有表單。');
  }

  const form = await requestGraphQl<{
    readonly formDefinitionVersion: { readonly schemaJson: string };
  }>(
    `query LaunchDraftFormVersion($id: String!) {
      formDefinitionVersion(id: $id) {
        schemaJson
      }
    }`,
    { id: formDefinitionVersionId },
  );

  return {
    definition: JSON.parse(workflowDefinitionJson) as WorkflowDefinition,
    schema: JSON.parse(
      form.formDefinitionVersion.schemaJson,
    ) as FormDefinitionSchema,
  };
}
