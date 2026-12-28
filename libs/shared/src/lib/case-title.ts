import {
  readApproverFilledFieldKeys,
  readFormFieldPathTopLevelKey,
} from './field-access';
import {
  FormDataSourceValueSnapshot,
  FormDataSourceValueSnapshots,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  FormFieldValue,
  FormStaticOptionFieldDefinition,
  FormUiSchema,
  isFormStaticOptionFieldDefinition,
  isMemberFieldDefinition,
  isOrgUnitFieldDefinition,
  isStaticTextFieldDefinition,
  isTableFieldDefinition,
} from './form';
import type { WorkflowDefinition } from './workflow';

/** Goes between the values of a title made of several fields. */
const CASE_TITLE_PART_SEPARATOR = ' - ';

/** Longest value one field adds to such a title, in characters. */
const CASE_TITLE_PART_MAX_LENGTH = 50;

/** A case's form values by field key, as far as its title needs them. */
export type CaseTitleFormData = Readonly<
  Record<string, FormFieldValue | undefined>
>;

/** The option names a title is built with, by field key. */
type CaseTitleOptionNames = Readonly<
  Record<
    string,
    Pick<FormDataSourceValueSnapshot, 'options'> | undefined
  >
>;

/**
 * What {@link readApprovalInstanceCaseTitle} reads of an approval instance. A
 * client record and a server entity both fit it.
 */
export interface CaseTitleInstance {
  readonly formData: CaseTitleFormData;
  readonly formDataOptionSnapshot: FormDataSourceValueSnapshots;
  readonly formDefinitionSnapshot: {
    readonly schema?: FormDefinitionSchema;
    readonly uiSchema?: FormUiSchema;
  };
  readonly id: string;
  readonly title: string;
  /**
   * The case's workflow. It says which title fields may have been filled in
   * after the title was made; without it a title lacking one is left as is.
   */
  readonly workflowSnapshot?: unknown;
}

/**
 * The title a list shows for a case. A title the submitter wrote (a host that
 * submits through the API usually names the case after its own document, such
 * as "Expense EX-001 Alice") is shown as it is. A title the launch view built
 * from the form (see `isFormDataCaseTitle`) is built again from the field it
 * was built from, so a data-source value is named from the option snapshot;
 * an approver-filled field that comes first in the snapshot does not take its
 * place. An empty title is built like the launch view builds one: from the
 * form's `caseTitleFieldKeys`, else the first field that can title a case.
 */
export function readApprovalInstanceCaseTitle(
  instance: CaseTitleInstance,
): string {
  const schema = instance.formDefinitionSnapshot.schema ?? null;
  const uiSchema = instance.formDefinitionSnapshot.uiSchema ?? null;
  const optionSnapshots = instance.formDataOptionSnapshot;

  if (instance.title.trim()) {
    // Named again with the snapshot labels, like a one-field title below.
    // A hidden-then field cannot be told apart from a written title here (no
    // expression is evaluated), so any conditional field may be missing.
    const parts = readTitledParts({
      formData: instance.formData,
      omittableFieldKeys: [
        ...readCaseTitleLaterFilledFieldKeys(instance.workflowSnapshot),
        ...(schema?.fields ?? [])
          .filter((field) => field.visibleWhen)
          .map((field) => field.fieldKey),
      ],
      optionSnapshots,
      schema,
      title: instance.title,
      uiSchema,
    });

    if (parts) {
      return joinCaseTitleParts(parts);
    }

    const titleField = readFormDataCaseTitleField({
      formData: instance.formData,
      optionSnapshots,
      schema,
      title: instance.title,
    });

    if (!titleField) {
      return instance.title;
    }

    const valueLabel = readFieldValueLabel(
      titleField,
      instance.formData[titleField.fieldKey],
      optionSnapshots[titleField.fieldKey]?.options,
    );

    return valueLabel ? `${titleField.label}：${valueLabel}` : instance.title;
  }

  return readFormDataCaseTitle({
    fallbackTitle: instance.id,
    formData: instance.formData,
    optionSnapshots,
    schema,
    uiSchema,
  });
}

/**
 * Whether a stored case title is the one `readFormDataCaseTitle` builds from
 * this form data: exactly `<field label>：<value>` for a field that can title
 * a case, with the value as the field holds it now. The value may be the
 * stored one (the launch view has no option snapshot, so it titles a vendor
 * field "廠商：V-001") or its snapshot label. A title that only starts with a
 * field label, such as "廠商：範例公司 採購單 PO-001", was written by the
 * submitter. Any field counts, not only the first one: the launch view builds
 * the title from the applicant's form, which leaves out approver-filled
 * fields. With `uiSchema`, a title made of its `caseTitleFieldKeys` counts too:
 * it has to hold every one of those fields that has a value now, except the
 * ones in `omittableFieldKeys` (filled in after the title was made, or not
 * shown then).
 */
export function isFormDataCaseTitle(input: {
  readonly formData: CaseTitleFormData;
  readonly omittableFieldKeys?: readonly string[];
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly schema: FormDefinitionSchema | null;
  readonly title: string;
  readonly uiSchema?: FormUiSchema | null;
}): boolean {
  return (
    readTitledParts({ ...input, uiSchema: input.uiSchema ?? null }) !== null ||
    readFormDataCaseTitleField(input) !== null
  );
}

/**
 * The fields a case can get a value for after it was submitted: the ones an
 * approver fills in and the ones a `SET_FORM_FIELD` service node writes.
 * Anything that is not a workflow definition gives none.
 */
export function readCaseTitleLaterFilledFieldKeys(
  definition: unknown,
): readonly string[] {
  const nodes = (definition as Partial<WorkflowDefinition> | null | undefined)
    ?.nodes;

  if (!Array.isArray(nodes)) {
    return [];
  }

  const written = (definition as WorkflowDefinition).nodes.flatMap(
    (node): readonly string[] => {
      const action =
        node.type === 'serviceTask' ? node.data?.action : undefined;
      const fieldKey =
        action?.type === 'SET_FORM_FIELD'
          ? readFormFieldPathTopLevelKey(action.fieldPath)
          : undefined;

      return fieldKey === undefined ? [] : [fieldKey];
    },
  );

  return [
    ...readApproverFilledFieldKeys(definition as WorkflowDefinition),
    ...written,
  ];
}

/**
 * Whether a field may be listed in `caseTitleFieldKeys`: one whose value reads
 * as text without its label. A table, member, org unit or attachment field
 * holds rows or ids, a date-time value has no time zone here to be shown in,
 * and a bare 是／否 says nothing.
 */
export function isCaseTitlePartField(field: FormFieldDefinition): boolean {
  return (
    isCaseTitleField(field) &&
    field.type !== 'boolean' &&
    field.type !== 'datetime' &&
    field.type !== 'file_upload'
  );
}

/**
 * Keeps `caseTitleFieldKeys` in step with the fields after an edit: a renamed
 * field keeps its place, and one that is gone or can no longer be part of a
 * title leaves. The same object comes back when nothing changes.
 */
export function syncCaseTitleFieldKeys(
  uiSchema: FormUiSchema,
  fields: readonly FormFieldDefinition[],
  renamed?: { readonly from: string; readonly to: string },
): FormUiSchema {
  const { caseTitleFieldKeys, ...rest } = uiSchema;

  if (!Array.isArray(caseTitleFieldKeys)) {
    return uiSchema;
  }

  const allowedKeys = new Set(
    fields.filter(isCaseTitlePartField).map((field) => field.fieldKey),
  );
  const nextKeys = caseTitleFieldKeys
    .map((key: string) => (key === renamed?.from ? renamed.to : key))
    .filter((key) => allowedKeys.has(key));

  if (
    nextKeys.length === caseTitleFieldKeys.length &&
    nextKeys.every((key, index) => key === caseTitleFieldKeys[index])
  ) {
    return uiSchema;
  }

  return nextKeys.length > 0 ? { ...rest, caseTitleFieldKeys: nextKeys } : rest;
}

interface CaseTitlePartsInput {
  readonly formData: CaseTitleFormData;
  readonly omittableFieldKeys?: readonly string[];
  readonly optionSnapshots?: CaseTitleOptionNames;
  readonly schema: FormDefinitionSchema | null;
  readonly uiSchema: FormUiSchema | null;
}

/** One field's piece of a title, named from the option snapshot and not. */
interface CaseTitlePart {
  readonly label: string;
  /** Whether a stored title may lack this part. */
  readonly omittable: boolean;
  readonly stored: string;
}

function readCaseTitlePartText(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  options?: readonly FormFieldOption[],
): string {
  const characters = [
    ...(readFieldValueLabel(field, value, options) ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
  ];

  return characters.length > CASE_TITLE_PART_MAX_LENGTH
    ? `${characters.slice(0, CASE_TITLE_PART_MAX_LENGTH).join('')}…`
    : characters.join('');
}

/** The filled-in fields of `caseTitleFieldKeys`, in that order. */
function readCaseTitleParts({
  formData,
  omittableFieldKeys,
  optionSnapshots,
  schema,
  uiSchema,
}: CaseTitlePartsInput): readonly CaseTitlePart[] {
  return (uiSchema?.caseTitleFieldKeys ?? []).flatMap(
    (fieldKey): readonly CaseTitlePart[] => {
      const field = schema?.fields.find((item) => item.fieldKey === fieldKey);

      if (!field || !isCaseTitlePartField(field)) {
        return [];
      }

      const value = formData[fieldKey];
      const stored = readCaseTitlePartText(field, value);
      const label = readCaseTitlePartText(
        field,
        value,
        optionSnapshots?.[fieldKey]?.options,
      );

      return stored && label
        ? [
            {
              label,
              omittable: omittableFieldKeys?.includes(fieldKey) ?? false,
              stored,
            },
          ]
        : [];
    },
  );
}

function joinCaseTitleParts(parts: readonly CaseTitlePart[]): string {
  return parts.map((part) => part.label).join(CASE_TITLE_PART_SEPARATOR);
}

/**
 * The parts, in order, that spell `title`; only omittable ones may be left out.
 * Each part may be written as its stored value or its label: the launch view
 * names the options it knows, and older titles hold the stored values.
 */
function matchCaseTitleParts(
  title: string,
  parts: readonly CaseTitlePart[],
): readonly CaseTitlePart[] | null {
  const [part, ...others] = parts;

  if (!part) {
    return null;
  }

  for (const text of new Set([part.stored, part.label])) {
    if (title === text && others.every((other) => other.omittable)) {
      return [part];
    }

    const start = `${text}${CASE_TITLE_PART_SEPARATOR}`;
    const rest = title.startsWith(start)
      ? matchCaseTitleParts(title.slice(start.length), others)
      : null;

    if (rest) {
      return [part, ...rest];
    }
  }

  return part.omittable ? matchCaseTitleParts(title, others) : null;
}

/**
 * The parts a stored title was made of, by stored value or by label, or `null`
 * when it was not made that way.
 */
function readTitledParts({
  title,
  ...input
}: CaseTitlePartsInput & { readonly title: string }):
  readonly CaseTitlePart[] | null {
  return matchCaseTitleParts(title, readCaseTitleParts(input));
}

/** The field a form-built case title was built from, if it was. */
function readFormDataCaseTitleField({
  formData,
  optionSnapshots,
  schema,
  title,
}: {
  readonly formData: CaseTitleFormData;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly schema: FormDefinitionSchema | null;
  readonly title: string;
}): FormFieldDefinition | null {
  return (
    (schema?.fields ?? []).find(
      (field): boolean =>
        isCaseTitleField(field) &&
        [
          readFieldValueLabel(field, formData[field.fieldKey]),
          readFieldValueLabel(
            field,
            formData[field.fieldKey],
            optionSnapshots?.[field.fieldKey]?.options,
          ),
        ].some(
          (valueLabel): boolean =>
            valueLabel !== null && title === `${field.label}：${valueLabel}`,
        ),
    ) ?? null
  );
}

export function readFormDataCaseTitle({
  fallbackTitle,
  formData,
  optionSnapshots,
  schema,
  uiSchema,
}: {
  readonly fallbackTitle: string;
  readonly formData: CaseTitleFormData;
  /**
   * The case's data-source option snapshots. A data-source field stores only
   * the option value, so without them the title would show that value (a
   * vendor id, say) instead of its name.
   */
  readonly optionSnapshots?: CaseTitleOptionNames;
  readonly schema: FormDefinitionSchema | null;
  readonly uiSchema: FormUiSchema | null;
}): string {
  const parts = readCaseTitleParts({
    formData,
    optionSnapshots,
    schema,
    uiSchema,
  });

  if (parts.length > 0) {
    return joinCaseTitleParts(parts);
  }

  const firstField = readFirstCaseTitleField(schema, uiSchema);

  if (!firstField) {
    return fallbackTitle;
  }

  const valueLabel = readFieldValueLabel(
    firstField,
    formData[firstField.fieldKey],
    optionSnapshots?.[firstField.fieldKey]?.options,
  );

  return valueLabel ? `${firstField.label}：${valueLabel}` : fallbackTitle;
}

function readFirstCaseTitleField(
  schema: FormDefinitionSchema | null,
  uiSchema: FormUiSchema | null,
): FormFieldDefinition | null {
  if (!schema?.fields.length) {
    return null;
  }

  const fieldsByKey = new Map(
    schema.fields.map((field) => [field.fieldKey, field]),
  );
  // A row count is a poor case title, so a table never becomes the title field
  // — the first non-table field takes its place (ADR 16 §3.8). A member or org
  // unit field holds raw ids, which are no better, so it is skipped the same
  // way. A hidden (store-only) field is never shown to people, so it cannot title a
  // case either, and a 文字標籤 has no value to title one with.
  const firstLayoutField = uiSchema?.layout
    ?.map((layoutItem) => fieldsByKey.get(layoutItem.fieldKey) ?? null)
    .find(
      (field): field is FormFieldDefinition =>
        field !== null && isCaseTitleField(field),
    );

  return firstLayoutField ?? schema.fields.find(isCaseTitleField) ?? null;
}

function isCaseTitleField(field: FormFieldDefinition): boolean {
  return (
    !isTableFieldDefinition(field) &&
    !isMemberFieldDefinition(field) &&
    !isOrgUnitFieldDefinition(field) &&
    !isStaticTextFieldDefinition(field) &&
    !field.hidden
  );
}

function readFieldValueLabel(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  snapshotOptions?: readonly FormFieldOption[],
): string | null {
  if (typeof value === 'undefined' || value === null) {
    return null;
  }

  // A table summarises as its row count; the rows themselves are records and
  // have no single-line label (ADR 16 §3.8). Defence in depth: the title field
  // picker above already skips tables, so this branch only matters if a future
  // caller asks for a summary of an arbitrary field.
  if (isTableFieldDefinition(field)) {
    const rowCount = Array.isArray(value) ? value.length : 0;

    return rowCount > 0 ? `${rowCount} 列` : null;
  }

  if (Array.isArray(value)) {
    return readArrayFieldValueLabel(field, value, snapshotOptions);
  }

  if (field.type === 'boolean') {
    return value === true ? '是' : '否';
  }

  if (isSelectFieldDefinition(field) && typeof value === 'string') {
    return readSelectOptionLabel(field, value);
  }

  if (snapshotOptions && typeof value === 'string') {
    return readOptionLabel(snapshotOptions, value) || null;
  }

  const valueLabel = String(value).trim();

  return valueLabel || null;
}

function readArrayFieldValueLabel(
  field: FormFieldDefinition,
  value: readonly string[],
  snapshotOptions?: readonly FormFieldOption[],
): string | null {
  const labels = isSelectFieldDefinition(field)
    ? value.map((item) => readSelectOptionLabel(field, item))
    : snapshotOptions
      ? value.map((item) => readOptionLabel(snapshotOptions, item))
      : value;
  const label = labels.filter((item) => item.trim()).join('、');

  return label || null;
}

function readSelectOptionLabel(
  field: FormStaticOptionFieldDefinition,
  value: string,
): string {
  return readOptionLabel(field.options, value);
}

/** The option's label, or the value itself when no option carries it. */
function readOptionLabel(
  options: readonly FormFieldOption[],
  value: string,
): string {
  return (
    options.find((option) => option.value === value)?.label ?? value
  ).trim();
}

function isSelectFieldDefinition(
  field: FormFieldDefinition,
): field is FormStaticOptionFieldDefinition {
  return isFormStaticOptionFieldDefinition(field);
}
