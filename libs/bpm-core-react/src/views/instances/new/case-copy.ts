import {
  isFormDataValueEmpty,
  type WorkflowDefinition,
} from '@rytass/bpm-core-shared';
import {
  isFormDataSourceFieldDefinition,
  isFormOptionFieldDefinition,
  isFormStaticOptionFieldDefinition,
  isTableFieldDefinition,
  readFormFieldSelectionMode,
  type FormDataSourceValueSnapshots,
  type FormDefinitionSchema,
  type FormFieldDefinition,
  type FormFieldValue,
  type FormTableCellValue,
  type FormTableRowValue,
  type TableFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import {
  createFormTableRow,
  isFormRendererFieldVisible,
  readFormTableCellPath,
  readFormTableRows,
  type FormRendererValues,
} from '@rytass/bpm-core-client/form';
import type { WorkflowFormData } from '@rytass/bpm-core-client/workflow';
import { readApplicantFormSchema } from '../approver-filled-form';

export interface CaseCopyInput {
  /** The workflow the source case ran, its `workflowSnapshot`. */
  readonly sourceDefinition: WorkflowDefinition;
  /** The form schema the source case was submitted with. */
  readonly sourceSchema: FormDefinitionSchema;
  readonly sourceData: WorkflowFormData;
  /** The source case's data-source option snapshots. */
  readonly sourceSnapshots: FormDataSourceValueSnapshots;
  /** The form of the version published now. */
  readonly schema: FormDefinitionSchema;
  /** The workflow of the version published now. */
  readonly definition: WorkflowDefinition;
}

export interface CaseCopy {
  /** What to fill the new form with; a field left out keeps its default. */
  readonly values: FormRendererValues;
  /** The source's option names, only for the data-source values copied. */
  readonly optionSnapshots: FormDataSourceValueSnapshots;
  /** Labels of the attachment fields that had files; files are not copied. */
  readonly attachmentLabels: readonly string[];
  /**
   * Labels of the fields whose value was not copied, or not all of it, and
   * that are to be filled in again: the form has changed since the source
   * case, or the value is bound to a field the applicant cannot write.
   */
  readonly changedLabels: readonly string[];
  /** Labels of the fields that had a value and are no longer in the form. */
  readonly removedLabels: readonly string[];
}

type CaseCopyLoss = 'attachment' | 'changed';

interface ValueCopy {
  readonly loss: CaseCopyLoss | null;
  readonly value?: FormFieldValue;
}

interface FieldCopy {
  readonly attachmentLabels: readonly string[];
  readonly changedLabels: readonly string[];
  readonly fieldKey: string;
  /** Snapshot keys of the data-source values copied, with their source key. */
  readonly snapshotKeys: readonly (readonly [string, string])[];
  readonly value?: FormFieldValue;
}

const NOTHING: ValueCopy = { loss: null };
const CHANGED: ValueCopy = { loss: 'changed' };

/**
 * A field the applicant cannot write: a host system fills it (a document
 * number, a version), so a copy would repeat the source's.
 */
function isSystemField(field: FormFieldDefinition): boolean {
  return field.readonly === true || field.hidden === true;
}

/**
 * Whether a data-source field reads, through a `FIELD` binding, a field the
 * applicant cannot write. That field is not copied, so the value here could sit
 * in a control locked for want of its dependency.
 */
function readsSystemField(
  field: FormFieldDefinition,
  systemKeys: ReadonlySet<string>,
): boolean {
  return (
    isFormDataSourceFieldDefinition(field) &&
    field.dataSource.bindings.some(
      ({ from }) => from.kind === 'FIELD' && systemKeys.has(from.fieldKey),
    )
  );
}

/** `null` for a field type that has no single / multiple shape. */
function readIsMultiple(field: FormFieldDefinition): boolean | null {
  if (isFormOptionFieldDefinition(field)) {
    return readFormFieldSelectionMode(field) === 'multiple';
  }

  if (field.type === 'member') {
    return field.multiple === true;
  }

  return field.type === 'org_unit' ? false : null;
}

/** One field, or one table cell, against the same key in the new form. */
function copyValue(
  source: FormFieldDefinition,
  target: FormFieldDefinition,
  value: FormFieldValue | undefined,
  systemKeys: ReadonlySet<string>,
): ValueCopy {
  if (
    isFormDataValueEmpty(value) ||
    isSystemField(source) ||
    isSystemField(target) ||
    // Nothing to fill in again: a 文字標籤 takes no value.
    target.type === 'static_text'
  ) {
    return NOTHING;
  }

  if (source.type !== target.type || readsSystemField(target, systemKeys)) {
    return CHANGED;
  }

  if (target.type === 'file_upload') {
    return { loss: 'attachment' };
  }

  const multiple = readIsMultiple(target);

  if (
    multiple !== null &&
    (readIsMultiple(source) !== multiple || Array.isArray(value) !== multiple)
  ) {
    return CHANGED;
  }

  if (!isFormStaticOptionFieldDefinition(target)) {
    return { loss: null, value };
  }

  const offered = new Set(target.options.map((option) => option.value));
  const held = (
    Array.isArray(value) ? value : [value]
  ) as readonly FormTableCellValue[];
  const kept = held.filter(
    (item): item is string => typeof item === 'string' && offered.has(item),
  );

  if (kept.length === held.length) {
    return { loss: null, value };
  }

  return Array.isArray(value) && kept.length > 0
    ? { loss: 'changed', value: kept }
    : CHANGED;
}

function readSnapshotKeys(
  path: string,
  target: FormFieldDefinition,
  copy: ValueCopy,
): readonly (readonly [string, string])[] {
  return copy.value !== undefined && isFormDataSourceFieldDefinition(target)
    ? [[path, target.dataSource.key]]
    : [];
}

function copyTable(
  source: TableFieldDefinition,
  target: TableFieldDefinition,
  value: FormFieldValue | undefined,
  systemKeys: ReadonlySet<string>,
): FieldCopy {
  const sourceColumns = new Map(
    source.columns.map((column) => [column.fieldKey, column]),
  );
  // A column the source did not have takes its default, and only such a column:
  // a cell left blank in the source stays blank. A column the new form no
  // longer has is dropped with its cells.
  const added = target.columns.filter(
    (column) => !sourceColumns.has(column.fieldKey),
  );
  const rows = readFormTableRows(value).map((row) =>
    target.columns.flatMap((column) => {
      const from = sourceColumns.get(column.fieldKey);

      return from
        ? [
            {
              column,
              copy: copyValue(from, column, row[column.fieldKey], systemKeys),
            },
          ]
        : [];
    }),
  );
  const cells = rows.map((row): FormTableRowValue =>
    Object.fromEntries(
      row.flatMap(({ column, copy }) =>
        copy.value === undefined
          ? []
          : [[column.fieldKey, copy.value as FormTableCellValue]],
      ),
    ),
  );
  const readLabels = (loss: CaseCopyLoss): readonly string[] =>
    target.columns
      .filter((column) =>
        rows.some((row) =>
          row.some((cell) => cell.column === column && cell.copy.loss === loss),
        ),
      )
      .map(
        (column) =>
          `${target.label || target.fieldKey}／${column.label || column.fieldKey}`,
      );
  // Rows with nothing to carry would only add blank lines.
  const carried = cells.some((row) => Object.keys(row).length > 0);

  return {
    attachmentLabels: readLabels('attachment'),
    changedLabels: readLabels('changed'),
    fieldKey: target.fieldKey,
    snapshotKeys: carried
      ? rows.flatMap((row, rowIndex) =>
          row.flatMap(({ column, copy }) =>
            readSnapshotKeys(
              readFormTableCellPath(target.fieldKey, rowIndex, column.fieldKey),
              column,
              copy,
            ),
          ),
        )
      : [],
    ...(carried
      ? {
          value: cells.map((row) => ({
            ...createFormTableRow(added),
            ...row,
          })),
        }
      : {}),
  };
}

function copyField(
  source: FormFieldDefinition,
  target: FormFieldDefinition,
  value: FormFieldValue | undefined,
  systemKeys: ReadonlySet<string>,
): FieldCopy {
  if (
    isTableFieldDefinition(source) &&
    isTableFieldDefinition(target) &&
    !isSystemField(source) &&
    !isSystemField(target)
  ) {
    return copyTable(source, target, value, systemKeys);
  }

  const copy = copyValue(source, target, value, systemKeys);
  const label = target.label || target.fieldKey;

  return {
    attachmentLabels: copy.loss === 'attachment' ? [label] : [],
    changedLabels: copy.loss === 'changed' ? [label] : [],
    fieldKey: target.fieldKey,
    snapshotKeys: readSnapshotKeys(target.fieldKey, target, copy),
    ...(copy.value === undefined ? {} : { value: copy.value }),
  };
}

/** Whether a field of the source case held anything. */
function holdsValue(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
): boolean {
  return isTableFieldDefinition(field)
    ? readFormTableRows(value).some((row) =>
        field.columns.some(
          (column) => !isFormDataValueEmpty(row[column.fieldKey]),
        ),
      )
    : !isFormDataValueEmpty(value);
}

/**
 * What a new case of the version published now takes over from an earlier
 * case. Fields are matched by `fieldKey` and must keep their type and their
 * single / multiple shape; an option that is no longer offered is left out.
 * Never copied: attachments, fields an approver fills in either version, fields
 * that are `readonly` or `hidden`, fields the source case did not show
 * (`visibleWhen`), and data-source values bound to a `readonly` or `hidden`
 * field. Never mutates its input.
 */
export function readCaseCopy({
  definition,
  schema,
  sourceData,
  sourceDefinition,
  sourceSchema,
  sourceSnapshots,
}: CaseCopyInput): CaseCopy {
  // What the applicant was shown then, judged as the launch page judges it:
  // without the approver's fields, on the case's data.
  const applicantFields = readApplicantFormSchema(
    sourceSchema,
    sourceDefinition,
  ).fields;
  const shownFields = applicantFields.filter((field) =>
    isFormRendererFieldVisible(field, applicantFields, sourceData),
  );
  const sourceFields = new Map(
    shownFields.map((field) => [field.fieldKey, field]),
  );
  const systemKeys = new Set(
    schema.fields.filter(isSystemField).map((field) => field.fieldKey),
  );
  const formKeys = new Set(schema.fields.map((field) => field.fieldKey));
  const copies = readApplicantFormSchema(schema, definition).fields.flatMap(
    (target): readonly FieldCopy[] => {
      const source = sourceFields.get(target.fieldKey);

      return source
        ? [copyField(source, target, sourceData[target.fieldKey], systemKeys)]
        : [];
    },
  );

  return {
    attachmentLabels: copies.flatMap((copy) => copy.attachmentLabels),
    changedLabels: copies.flatMap((copy) => copy.changedLabels),
    removedLabels: shownFields
      .filter(
        (field) =>
          !formKeys.has(field.fieldKey) &&
          !isSystemField(field) &&
          holdsValue(field, sourceData[field.fieldKey]),
      )
      .map((field) => field.label || field.fieldKey),
    optionSnapshots: Object.fromEntries(
      copies
        .flatMap((copy) => copy.snapshotKeys)
        .flatMap(([path, dataSourceKey]) => {
          const snapshot = sourceSnapshots[path];

          // A field moved to another source must not be offered the old
          // source's options.
          return snapshot?.dataSourceKey === dataSourceKey
            ? [[path, snapshot] as const]
            : [];
        }),
    ),
    values: Object.fromEntries(
      copies.flatMap((copy) =>
        copy.value === undefined ? [] : [[copy.fieldKey, copy.value] as const],
      ),
    ),
  };
}
