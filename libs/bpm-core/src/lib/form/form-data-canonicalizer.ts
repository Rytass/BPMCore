import {
  FormFieldDefinition,
  isStaticTextFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import { canonicalizeOrgUnitValues } from './form-org-unit-value.validator';

/**
 * `formData` the way the engine stores it, applied on every write: org unit ids
 * in the directory's spelling, and no key for a 文字標籤, which holds no value
 * whatever a client sends for it.
 *
 * Internal helper, not exported from the package index.
 */
export function canonicalizeFormData(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const staticTextKeys = new Set(
    fields.filter(isStaticTextFieldDefinition).map((field) => field.fieldKey),
  );
  const canonical = canonicalizeOrgUnitValues(fields, formData);

  return staticTextKeys.size === 0
    ? canonical
    : Object.fromEntries(
        Object.entries(canonical).filter(([key]) => !staticTextKeys.has(key)),
      );
}
