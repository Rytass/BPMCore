import type {
  FormFieldDefinition,
  FormFieldValue,
} from '@rytass/bpm-core-shared/form';
import type { FormRendererValues } from '@rytass/bpm-core-client/form';
import type {
  LaunchContext,
  LaunchFormDraftRecord,
  LaunchFormVersionRecord,
} from '@rytass/bpm-core-client/workflow';
import { readCaseCopy } from './case-copy';

export interface RestoredDraft {
  /** Labels of the fields that had a file which can no longer be submitted. */
  readonly attachmentLabels: readonly string[];
  readonly changedLabels: readonly string[];
  readonly removedLabels: readonly string[];
  readonly values: FormRendererValues;
}

/**
 * What the form is filled with from a draft. On the version it was kept on,
 * that is the draft as it is, without files that are gone. On a newer version
 * (`source` is the one it was kept on), only what still fits is taken, by the
 * same rules as a copy of an earlier case, and files are uploaded again.
 */
export function readRestoredDraft(
  draft: LaunchFormDraftRecord,
  context: LaunchContext,
  source: LaunchFormVersionRecord | null,
): RestoredDraft {
  if (source) {
    return readCaseCopy({
      definition: context.templateVersion.workflowDefinition,
      schema: context.formVersion.schema,
      sourceData: draft.formData,
      sourceDefinition: source.definition,
      sourceSchema: source.schema,
      sourceSnapshots: {},
    });
  }

  const usableIds = new Set(draft.attachments.map(({ id }) => id));
  const lostFields = context.formVersion.schema.fields.filter(
    (field) =>
      field.type === 'file_upload' &&
      readIds(draft.formData[field.fieldKey]).some((id) => !usableIds.has(id)),
  );
  const keptFiles = lostFields.map(
    ({ fieldKey }: FormFieldDefinition): readonly [string, FormFieldValue] => [
      fieldKey,
      readIds(draft.formData[fieldKey]).filter((id) => usableIds.has(id)),
    ],
  );

  return {
    attachmentLabels: lostFields.map((field) => field.label || field.fieldKey),
    changedLabels: [],
    removedLabels: [],
    values: { ...draft.formData, ...Object.fromEntries(keptFiles) },
  };
}

function readIds(value: FormFieldValue | undefined): readonly string[] {
  return Array.isArray(value)
    ? (value as readonly unknown[]).filter(
        (item): item is string => typeof item === 'string',
      )
    : [];
}
