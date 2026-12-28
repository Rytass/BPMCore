import { isUUID } from 'class-validator';
import {
  FormDataIssue,
  FormFieldDefinition,
  isFormOrgUnitValue,
  isOrgUnitFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import { createFormDataIssue, readFieldIssueLocation } from './form-data-issue';

/**
 * Whether `value` is a unit id the engine can use: a non-blank string that is
 * a uuid (trimmed, as the engine does before its lookup). The one predicate
 * behind the submit check and the schema's default-value check.
 */
export function isSubmittableOrgUnitValue(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    isFormOrgUnitValue(value) &&
    isUUID(value.trim())
  );
}

/**
 * Shape errors for the org_unit fields among `fields` (the ones the caller is
 * about to accept). An org unit value is one organization unit id: a non-blank
 * string that is a uuid — the same rule the engine applies before it looks the
 * unit up for a `FORM_ORG_UNIT_MANAGER` node, so a bad value is refused here
 * instead of surfacing as a database error when the node starts.
 *
 * Absent / `null` is "no value" and is left to the required check. Whether the
 * unit exists is deliberately not looked up: the organization directory is the
 * host's, and a unit that stops resolving is a resolver-time concern.
 *
 * Internal helper, not exported from the package index.
 */
export function readSubmittedOrgUnitValueErrors(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
): readonly FormDataIssue[] {
  return fields.filter(isOrgUnitFieldDefinition).flatMap((field) => {
    const value = Object.prototype.hasOwnProperty.call(formData, field.fieldKey)
      ? formData[field.fieldKey]
      : undefined;

    if (typeof value === 'undefined' || value === null) {
      return [];
    }

    return isSubmittableOrgUnitValue(value)
      ? []
      : [
          createFormDataIssue(
            readFieldIssueLocation(field),
            'TYPE',
            '必須是組織單位 ID',
          ),
        ];
  });
}

/** An org unit id as the directory spells it. */
export function canonicalizeOrgUnitId(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * `formData` with the value of every org_unit field in the one spelling the
 * directory uses: trimmed, lower case. PostgreSQL finds the same unit under any
 * spelling, but a condition compares text, so another spelling would skip a
 * route while the case still shows the unit. A value the shape check refuses is
 * left as sent, for that check to report.
 *
 * Internal helper, not exported from the package index.
 */
export function canonicalizeOrgUnitValues(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const canonical = Object.fromEntries(
    fields.filter(isOrgUnitFieldDefinition).flatMap(({ fieldKey }) => {
      const value = Object.prototype.hasOwnProperty.call(formData, fieldKey)
        ? formData[fieldKey]
        : undefined;

      return typeof value === 'string' && isSubmittableOrgUnitValue(value)
        ? [[fieldKey, canonicalizeOrgUnitId(value)] as const]
        : [];
    }),
  );

  return { ...formData, ...canonical };
}
