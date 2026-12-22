import {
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
  isTableFieldDefinition,
} from './form';

/** A case's form values by field key, as far as its title needs them. */
export type CaseTitleFormData = Readonly<
  Record<string, FormFieldValue | undefined>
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
}

/**
 * The title a list shows for a case. A title the submitter wrote (a host that
 * submits through the API usually names the case after its own document, such
 * as "Expense EX-001 Alice") is shown as it is. A title the launch view built
 * from the form (see `isFormDataCaseTitle`) is built again from the field it
 * was built from, so a data-source value is named from the option snapshot;
 * an approver-filled field that comes first in the snapshot does not take its
 * place. An empty title is built from the first field that can title a case.
 */
export function readApprovalInstanceCaseTitle(
  instance: CaseTitleInstance,
): string {
  const schema = instance.formDefinitionSnapshot.schema ?? null;
  const optionSnapshots = instance.formDataOptionSnapshot;

  if (instance.title.trim()) {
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
    uiSchema: instance.formDefinitionSnapshot.uiSchema ?? null,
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
 * fields.
 */
export function isFormDataCaseTitle(input: {
  readonly formData: CaseTitleFormData;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly schema: FormDefinitionSchema | null;
  readonly title: string;
}): boolean {
  return readFormDataCaseTitleField(input) !== null;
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
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly schema: FormDefinitionSchema | null;
  readonly uiSchema: FormUiSchema | null;
}): string {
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
  // case either.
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
