import {
  FormDataIssue,
  FormFieldDefinition,
  FormFieldValue,
  isFormMemberValue,
  isMemberFieldDefinition,
  MemberFieldDefinition,
  MemberSelectableSourceType,
  readFormMemberIds,
  readMemberSelectableSourceTypes,
} from '@rytass/bpm-core-shared/form';
import { createFormDataIssue, readFieldIssueLocation } from './form-data-issue';

/**
 * Shape errors for the member fields among `fields` (the visible ones the
 * caller is about to accept). A member value is a non-empty string, or — when
 * the field is `multiple` — an array of non-empty strings; ids only, never
 * `{ id, name }`, because a `DYNAMIC_FORM` approver resolver reads the value as
 * member ids.
 *
 * Absent / `null` is "no value" and is left to the required check, which
 * already treats a blank string and an empty array as missing. The member ids
 * are deliberately not looked up in the directory here: the directory is the
 * host's, and an id that stops resolving is a resolver-time concern.
 *
 * Internal helper, not exported from the package index.
 */
export function readSubmittedMemberValueErrors(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
): readonly FormDataIssue[] {
  return fields.filter(isMemberFieldDefinition).flatMap((field) => {
    const value = Object.prototype.hasOwnProperty.call(formData, field.fieldKey)
      ? formData[field.fieldKey]
      : undefined;

    if (typeof value === 'undefined' || value === null) {
      return [];
    }

    const multiple = field.multiple === true;

    return isFormMemberValue(value, multiple)
      ? []
      : [
          createFormDataIssue(
            readFieldIssueLocation(field),
            'TYPE',
            multiple ? '必須是成員 ID 清單' : '必須是成員 ID',
          ),
        ];
  });
}

/**
 * A member field limited by `selectableMembers` whose value names people the
 * scope check still has to judge.
 */
export interface MemberScopeCheck {
  readonly field: MemberFieldDefinition;
  /** The ids to judge: the value's, less any the previous value held. */
  readonly memberIds: readonly string[];
  /** The field's known source types; empty allows nobody. */
  readonly sourceTypes: readonly MemberSelectableSourceType[];
}

function readOwnFormValue(
  formData: Readonly<Record<string, unknown>>,
  fieldKey: string,
): FormFieldValue | undefined {
  return Object.prototype.hasOwnProperty.call(formData, fieldKey)
    ? (formData[fieldKey] as FormFieldValue)
    : undefined;
}

/**
 * The member fields among `fields` that set `selectableMembers` and hold an id
 * the scope check has to judge. An id the field already held in
 * `previousFormData` (the stored value of a returned case, or the value before
 * an approver's fill) is not judged again: it passed when it was written, and
 * the organization may have changed since without the person having picked
 * anyone new. Fields without the setting are never returned, so a schema that
 * does not use it never reaches the organization tables.
 *
 * Internal helper, not exported from the package index.
 */
export function readMemberScopeChecks(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
  previousFormData: Readonly<Record<string, unknown>> = {},
): readonly MemberScopeCheck[] {
  return fields.filter(isMemberFieldDefinition).flatMap((field) => {
    const sourceTypes = readMemberSelectableSourceTypes(
      field.selectableMembers,
    );

    if (sourceTypes === null) {
      return [];
    }

    const previousIds = new Set(
      readFormMemberIds(readOwnFormValue(previousFormData, field.fieldKey)),
    );
    const memberIds = [
      ...new Set(readFormMemberIds(readOwnFormValue(formData, field.fieldKey))),
    ].filter((memberId): boolean => !previousIds.has(memberId));

    return memberIds.length > 0 ? [{ field, memberIds, sourceTypes }] : [];
  });
}

/**
 * The refusal for a scope check whose ids are not all in `allowedMemberIds`:
 * one issue for the field, `欄位「A」不在可選範圍內`.
 *
 * Internal helper, not exported from the package index.
 */
export function readOutOfScopeMemberValueErrors(
  check: MemberScopeCheck,
  allowedMemberIds: ReadonlySet<string>,
): readonly FormDataIssue[] {
  return check.memberIds.every((memberId): boolean =>
    allowedMemberIds.has(memberId),
  )
    ? []
    : [
        createFormDataIssue(
          readFieldIssueLocation(check.field),
          'OUT_OF_SCOPE',
          '不在可選範圍內',
        ),
      ];
}
