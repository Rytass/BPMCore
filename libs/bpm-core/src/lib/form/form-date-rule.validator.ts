import {
  DateFieldDefinition,
  FormDataIssue,
  FormDateRuleClock,
  FormFieldDefinition,
  TableColumnDefinition,
  TableFieldDefinition,
  findTableRowOverlaps,
  isDateAfterViolated,
  isFormDateRuleFieldType,
  isFormDateRuleValueMalformed,
  isTableFieldDefinition,
  readDateEarliestViolation,
  readFormDateRuleFormatText,
  readFormDateRuleParticipantKeys,
} from '@rytass/bpm-core-shared/form';
import {
  FormDataIssueLocation,
  createFormDataIssue,
  readCellIssueLocation,
  readFieldIssueLocation,
  readRowIssueLocation,
} from './form-data-issue';

function isDateRuleField(
  field: FormFieldDefinition | TableColumnDefinition,
): field is DateFieldDefinition {
  return isFormDateRuleFieldType(field.type);
}

/** Own-property read, so `constructor` and friends never come off the prototype. */
function readOwnValue(
  holder: Readonly<Record<string, unknown>>,
  key: string,
): unknown {
  return Object.prototype.hasOwnProperty.call(holder, key)
    ? holder[key]
    : undefined;
}

/**
 * Which values the `earliest` rule is held against. `earliest` is about when a
 * value is written (it counts from today), so it only judges a value this
 * action writes, never one that was already stored: otherwise a date the
 * applicant picked in time would fail the approver's step once the limit moved
 * past it, and nobody at that step could change it. Two conditions, both
 * needed, the same spirit as a member value the field already held:
 *
 * - the actor may write it: `mayWriteColumn` says so for a table column (a
 *   top-level field is the caller's business, it only passes the fields the
 *   actor may write); left out, every column may be written;
 * - it differs from what is stored: `previousFormData` is the stored form data,
 *   and a value equal to the one at the same place there (a top-level key, or
 *   a table cell at the same row position, the way the engine carries an open
 *   cell back onto a row) is not judged. Left out, nothing is stored yet (a
 *   first submission) and every value is judged.
 *
 * `after` and `noOverlap` do not depend on today, so they are not scoped.
 */
export interface FormDateEarliestScope {
  readonly mayWriteColumn?: (tableKey: string, columnKey: string) => boolean;
  readonly previousFormData?: Readonly<Record<string, unknown>>;
}

/** Whether `value` is not the stored `previousValue` (date values are strings). */
function isDateValueWrittenNow(
  value: unknown,
  previousValue: unknown,
): boolean {
  return !(typeof value === 'string' && value === previousValue);
}

/**
 * The stored value of a table cell: the cell at the same row position, as the
 * engine matches rows (`applyOpenColumnCells`: by position, there is no row
 * id). `undefined` when nothing is stored there.
 */
function readStoredCellValue(
  previousFormData: Readonly<Record<string, unknown>>,
  tableKey: string,
  rowIndex: number,
  columnKey: string,
): unknown {
  const storedRows = readOwnValue(previousFormData, tableKey);
  const storedRow = Array.isArray(storedRows)
    ? storedRows[rowIndex]
    : undefined;

  return typeof storedRow === 'object' &&
    storedRow !== null &&
    !Array.isArray(storedRow)
    ? readOwnValue(storedRow as Readonly<Record<string, unknown>>, columnKey)
    : undefined;
}

/**
 * The issues of one date value: a `TYPE` when the field takes part in a date
 * rule (`participantKeys`) and the value is not in the standard format, else
 * its `after` and, when `judgeEarliest`, its `earliest`. `siblings` are the
 * fields of the same level (the form's top-level fields, or the columns of the
 * table the value sits in) and `holder` the record holding their values.
 */
function readDateFieldRuleIssues(
  field: DateFieldDefinition,
  location: FormDataIssueLocation,
  holder: Readonly<Record<string, unknown>>,
  siblings: readonly (FormFieldDefinition | TableColumnDefinition)[],
  participantKeys: ReadonlySet<string>,
  clock: FormDateRuleClock,
  judgeEarliest: boolean,
): readonly FormDataIssue[] {
  const value = readOwnValue(holder, field.fieldKey);

  if (
    participantKeys.has(field.fieldKey) &&
    isFormDateRuleValueMalformed(field.type, value)
  ) {
    return [
      createFormDataIssue(
        location,
        'TYPE',
        readFormDateRuleFormatText(field.type),
      ),
    ];
  }

  const target = field.after
    ? siblings.find((sibling) => sibling.fieldKey === field.after?.fieldKey)
    : undefined;
  const afterIssues =
    field.after &&
    target &&
    isDateAfterViolated(
      field,
      value,
      readOwnValue(holder, field.after.fieldKey),
    )
      ? [
          createFormDataIssue(
            location,
            'NOT_AFTER',
            `${field.after.allowEqual === true ? '不可早於' : '必須晚於'}「${target.label || target.fieldKey}」`,
          ),
        ]
      : [];
  const limit = judgeEarliest
    ? readDateEarliestViolation(field, value, clock)
    : null;

  return [
    ...afterIssues,
    ...(limit === null
      ? []
      : [createFormDataIssue(location, 'TOO_EARLY', `不可早於 ${limit}`)]),
  ];
}

function readTableDateRuleIssues(
  table: TableFieldDefinition,
  rows: unknown,
  clock: FormDateRuleClock,
  scope: FormDateEarliestScope,
): readonly FormDataIssue[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  const participantKeys = readFormDateRuleParticipantKeys(
    table.columns,
    table.noOverlap,
  );
  const cellIssues = rows.flatMap((row, index): readonly FormDataIssue[] => {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return [];
    }

    const rowLocation = readRowIssueLocation(table, index);
    const cells = row as Readonly<Record<string, unknown>>;

    return table.columns
      .filter(isDateRuleField)
      .flatMap((column) =>
        readDateFieldRuleIssues(
          column,
          readCellIssueLocation(rowLocation, column),
          cells,
          table.columns,
          participantKeys,
          clock,
          (scope.mayWriteColumn?.(table.fieldKey, column.fieldKey) ?? true) &&
            (scope.previousFormData === undefined ||
              isDateValueWrittenNow(
                readOwnValue(cells, column.fieldKey),
                readStoredCellValue(
                  scope.previousFormData,
                  table.fieldKey,
                  index,
                  column.fieldKey,
                ),
              )),
        ),
      );
  });
  const startColumn = table.columns.find(
    (column) => column.fieldKey === table.noOverlap?.startColumnKey,
  );
  const overlapIssues = startColumn
    ? findTableRowOverlaps(table, rows).map((overlap) =>
        createFormDataIssue(
          readCellIssueLocation(
            readRowIssueLocation(table, overlap.rowIndex),
            startColumn,
          ),
          'OVERLAP',
          `與第 ${overlap.overlapsRowIndex + 1} 列的${
            startColumn.type === 'date' ? '日期' : '時間'
          }重疊`,
        ),
      )
    : [];

  return [...cellIssues, ...overlapIssues];
}

/**
 * The server half of the date rules (`DateFieldDefinition.after` / `earliest`
 * and `TableFieldDefinition.noOverlap`) over the date fields and tables among
 * `fields` — the ones the caller is about to hold to the filler-facing rules,
 * so a field nobody can fill in at this step is not passed. A top-level
 * `after` is compared with the field it names among `comparableFields`: one
 * that is not there (a field nobody can see, or one filled in later) is not
 * compared with, since the filler could not correct it. The same shared
 * functions the form renderer runs decide each case; `clock` is the
 * organization's today and time zone, read by the caller, never here.
 *
 * `context.earliestScope` limits `earliest` to the values this action writes;
 * see {@link FormDateEarliestScope}. Without it every value is judged.
 *
 * `schemaFields` are all of the form's top-level fields: they say which date
 * fields take part in a rule, since an `after` on a field filled in later
 * still makes its target one, and a field that takes part is held to the
 * standard value format (a `TYPE` issue), because a value the rules cannot
 * read would slip past them. A date field no rule reads is not checked.
 *
 * An empty value is not checked (that is the required check's business), and
 * the same goes for a table that is not a list of rows. The issue text is the
 * default one: a custom `errorMessage` is the renderer's, as with
 * `patternErrorMessage`.
 *
 * Internal helper, not exported from the package index.
 */
export function readSubmittedDateRuleErrors(
  fields: readonly FormFieldDefinition[],
  formData: Readonly<Record<string, unknown>>,
  context: {
    readonly clock: FormDateRuleClock;
    readonly comparableFields: readonly FormFieldDefinition[];
    readonly earliestScope?: FormDateEarliestScope;
    readonly schemaFields: readonly FormFieldDefinition[];
  },
): readonly FormDataIssue[] {
  const { clock, comparableFields, schemaFields } = context;
  const earliestScope = context.earliestScope ?? {};
  const participantKeys = readFormDateRuleParticipantKeys(schemaFields);

  return fields.flatMap((field): readonly FormDataIssue[] => {
    if (isDateRuleField(field)) {
      return readDateFieldRuleIssues(
        field,
        readFieldIssueLocation(field),
        formData,
        comparableFields,
        participantKeys,
        clock,
        earliestScope.previousFormData === undefined ||
          isDateValueWrittenNow(
            readOwnValue(formData, field.fieldKey),
            readOwnValue(earliestScope.previousFormData, field.fieldKey),
          ),
      );
    }

    return isTableFieldDefinition(field)
      ? readTableDateRuleIssues(
          field,
          readOwnValue(formData, field.fieldKey),
          clock,
          earliestScope,
        )
      : [];
  });
}
