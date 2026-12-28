import type {
  FormDataSourceValueSnapshots,
  FormDefinitionSchema,
  FormFieldOption,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  readCaseTitleLaterFilledFieldKeys,
  type WorkflowDefinition,
} from '@rytass/bpm-core-shared';
import {
  isFormRendererFieldVisible,
  mergeFormDataSourceOptions,
  type FormRendererValues,
} from '@rytass/bpm-core-client/form';

/**
 * The values a title made of `caseTitleFieldKeys` is built from: without the
 * fields `visibleWhen` hides now. Their values are kept and submitted, but a
 * title must not show what the form does not. A form that names no title
 * fields gets its values back as they are.
 */
export function readCaseTitleValues(
  values: FormRendererValues,
  schema: FormDefinitionSchema | null,
  uiSchema: FormUiSchema | null,
): FormRendererValues {
  if (!schema || !uiSchema?.caseTitleFieldKeys?.length) {
    return values;
  }

  const hiddenKeys = new Set(
    schema.fields
      .filter(
        (field) => !isFormRendererFieldVisible(field, schema.fields, values),
      )
      .map((field) => field.fieldKey),
  );

  return Object.fromEntries(
    Object.entries(values).filter(([fieldKey]) => !hiddenKeys.has(fieldKey)),
  );
}

/**
 * The title fields a stored title may lack although they hold a value now:
 * filled in after submission, or hidden by `visibleWhen` with these values.
 */
export function readCaseTitleOmittableFieldKeys(
  values: FormRendererValues,
  schema: FormDefinitionSchema | null,
  definition: WorkflowDefinition,
): readonly string[] {
  return [
    ...readCaseTitleLaterFilledFieldKeys(definition),
    ...(schema?.fields ?? [])
      .filter(
        (field) =>
          !isFormRendererFieldVisible(field, schema?.fields ?? [], values),
      )
      .map((field) => field.fieldKey),
  ];
}

/**
 * The option names a composed title uses: the case's stored ones, and over
 * them the ones the form's fields hold now. Only title fields get any, so the
 * single-field title stays as it was.
 */
export function readCaseTitleOptionNames(
  uiSchema: FormUiSchema | null,
  fieldStates: Readonly<
    Record<string, { readonly selectedOptions?: readonly FormFieldOption[] }>
  >,
  storedSnapshots: FormDataSourceValueSnapshots = {},
): Readonly<
  Record<string, { readonly options: readonly FormFieldOption[] }>
> {
  return Object.fromEntries(
    (uiSchema?.caseTitleFieldKeys ?? []).map((fieldKey) => [
      fieldKey,
      {
        options: mergeFormDataSourceOptions(
          storedSnapshots[fieldKey]?.options ?? [],
          fieldStates[fieldKey]?.selectedOptions ?? [],
        ),
      },
    ]),
  );
}
