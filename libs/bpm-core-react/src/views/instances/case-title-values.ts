import type {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  isFormRendererFieldVisible,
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
