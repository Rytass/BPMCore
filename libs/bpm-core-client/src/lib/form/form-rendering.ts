import {
  DateFieldDefinition,
  FORM_TABLE_MAX_ROWS,
  FormDateRuleClock,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  FormFieldValue,
  FormTableCellValue,
  FormTableRowValue,
  FormUiSchema,
  NumberFieldDefinition,
  FormStaticOptionFieldDefinition,
  TableColumnDefinition,
  TableFieldDefinition,
  findTableRowOverlaps,
  isDateAfterViolated,
  isFormDateRuleFieldType,
  isFormDateRuleValueMalformed,
  isFormStaticOptionFieldDefinition,
  isFormTableCellValue,
  isFormTableRowValues,
  isStaticTextFieldDefinition,
  isTableFieldDefinition,
  readDateEarliestViolation,
  readFormDateRuleFormatText,
  readFormDateRuleParticipantKeys,
  readTextFieldValueIssue,
  splitFormConditionClauses,
  type TextFieldPatternTest,
} from '@rytass/bpm-core-shared/form';

export type ConditionOperator =
  | 'equals'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'notEquals';

export type ParsedConditionRule = Readonly<{
  fieldKey: string;
  operator: ConditionOperator;
  value: string;
}>;

export type FormRendererValues = Readonly<
  Record<string, FormFieldValue | undefined>
>;

export interface FormRendererValidationResult {
  readonly errors: Readonly<Record<string, string>>;
  readonly firstInvalidFieldKey: string | null;
  readonly valid: boolean;
}

export function buildFormRendererValues(
  fields: readonly FormFieldDefinition[],
  currentValues: FormRendererValues,
): FormRendererValues {
  // A 文字標籤 holds no value, so it never gets a key in what is submitted.
  const valueFields = fields.filter(
    (field) => !isStaticTextFieldDefinition(field),
  );

  return valueFields.reduce<FormRendererValues>(
    (values, field) => ({
      ...values,
      [field.fieldKey]:
        typeof currentValues[field.fieldKey] === 'undefined'
          ? readInitialFormRendererValue(field)
          : currentValues[field.fieldKey],
    }),
    {},
  );
}

export function readVisibleFormRendererFields(
  schema: FormDefinitionSchema,
  uiSchema: FormUiSchema,
  values: FormRendererValues,
): readonly FormFieldDefinition[] {
  const fieldsByKey = new Map(
    schema.fields.map((field) => [field.fieldKey, field]),
  );
  const orderedFields = [
    ...uiSchema.layout
      .map((item) => fieldsByKey.get(item.fieldKey))
      .filter((field): field is FormFieldDefinition => Boolean(field)),
    ...schema.fields.filter(
      (field) =>
        !uiSchema.layout.some((item) => item.fieldKey === field.fieldKey),
    ),
  ];

  return orderedFields.filter((field) =>
    isFormRendererFieldVisible(field, schema.fields, values),
  );
}

/**
 * Thrown by a `testPattern` that could not answer in time. The value is then
 * reported as not checked, never as not matching the format.
 */
export class FormRendererPatternTimeoutError extends Error {
  constructor() {
    super('The text field pattern could not be checked in time');
    this.name = 'FormRendererPatternTimeoutError';
  }
}

/**
 * Checks the values on the calling thread. `testPattern` runs each compiled
 * text field pattern; by default it is `RegExp#test` with no time limit, so a
 * pattern that backtracks blocks the caller. In a browser, prefer
 * `validateFormRendererValuesInWorker`, which runs the patterns in a Web
 * Worker under the engine's time budget.
 *
 * The date rules (`after`, `earliest`, a table's `noOverlap`) are held to the
 * same shared checks the engine runs, over the visible fields. `earliest`
 * counts from `clock`, the organization's today; without one it is not checked
 * here and the engine still refuses the value, since this function never reads
 * the time or a zone itself. A cell or field that already has a required or
 * text error keeps that one.
 *
 * `wholeForm` is for a `schema` that is only the part of a form the filler may
 * write (an approver's fill): the date rules look up what they compare with
 * (an `after` target, the columns of a `noOverlap` table) in the whole form,
 * with the whole form's values, the way the engine does, so a date the
 * applicant filled counts. The errors stay on the fields and cells of `schema`
 * — the ones the filler can change. An overlap is marked on the rule's start
 * cell, or its end cell when only that one is in `schema`, and not at all when
 * neither is: the engine still refuses it, and that refusal reaches the page
 * as the engine's issue.
 */
export function validateFormRendererValues({
  clock,
  schema,
  testPattern,
  uiSchema,
  values,
  wholeForm,
}: {
  readonly clock?: FormDateRuleClock;
  readonly schema: FormDefinitionSchema;
  readonly testPattern?: TextFieldPatternTest;
  readonly uiSchema: FormUiSchema;
  readonly values: FormRendererValues;
  readonly wholeForm?: FormRendererWholeForm;
}): FormRendererValidationResult {
  const visibleFields = readVisibleFormRendererFields(schema, uiSchema, values);
  const dateRules: FormRendererDateRuleContext = {
    clock,
    comparableFields: wholeForm ? wholeForm.schema.fields : visibleFields,
    holderValues: wholeForm ? wholeForm.values : values,
    participantKeys: readFormDateRuleParticipantKeys(
      (wholeForm ?? { schema }).schema.fields,
    ),
    wholeTables: wholeForm
      ? new Map(
          wholeForm.schema.fields
            .filter(isTableFieldDefinition)
            .map((table): readonly [string, TableFieldDefinition] => [
              table.fieldKey,
              table,
            ]),
        )
      : undefined,
  };
  const errors = visibleFields.reduce<Readonly<Record<string, string>>>(
    (currentErrors, field) => ({
      ...currentErrors,
      ...readFormRendererFieldErrors(
        field,
        schema,
        values,
        testPattern,
        dateRules,
      ),
    }),
    {},
  );

  return {
    errors,
    firstInvalidFieldKey: readFirstInvalidFieldKey(visibleFields, errors),
    valid: Object.keys(errors).length === 0,
  };
}

function readFormRendererFieldErrors(
  field: FormFieldDefinition,
  schema: FormDefinitionSchema,
  values: FormRendererValues,
  testPattern: TextFieldPatternTest | undefined,
  dateRules: FormRendererDateRuleContext,
): Readonly<Record<string, string>> {
  const required = isFormRendererFieldRequired(field, schema.fields, values);

  if (isTableFieldDefinition(field)) {
    return readFormTableErrors(
      field,
      values[field.fieldKey],
      required,
      testPattern,
      dateRules,
    );
  }

  if (required && !isFormRendererFieldValuePresent(values[field.fieldKey])) {
    return {
      [field.fieldKey]:
        field.requiredErrorMessage?.trim() ||
        `${field.label || field.fieldKey}為必填欄位。`,
    };
  }

  const textError = readTextValueErrorMessage(
    field,
    values[field.fieldKey],
    testPattern,
  );
  const error =
    textError ??
    (isDateRuleField(field)
      ? readDateFieldRuleErrorMessage(
          field,
          values[field.fieldKey],
          dateRules.holderValues,
          dateRules.comparableFields,
          dateRules.participantKeys,
          dateRules.clock,
        )
      : null);

  return error ? { [field.fieldKey]: error } : {};
}

/**
 * What the date rules need besides the value: the fields a top-level `after`
 * may be compared with, as on the server (the visible ones for an applicant,
 * who could not correct any other; the whole form for an approver's fill, the
 * `wholeForm` case), the top-level date fields that take part in a
 * rule (held to the standard value format), and the organization's today, when
 * the caller has one.
 */
interface FormRendererDateRuleContext {
  readonly clock: FormDateRuleClock | undefined;
  readonly comparableFields: readonly FormFieldDefinition[];
  /** Where a top-level `after` reads the value of the field it names. */
  readonly holderValues: FormRendererValues;
  readonly participantKeys: ReadonlySet<string>;
  /** The whole form's tables by key, when the checked schema is a part of it. */
  readonly wholeTables: ReadonlyMap<string, TableFieldDefinition> | undefined;
}

/**
 * The whole form a partial `schema` belongs to, with its values; see
 * {@link validateFormRendererValues}.
 */
export interface FormRendererWholeForm {
  readonly schema: FormDefinitionSchema;
  readonly values: FormRendererValues;
}

function isDateRuleField(
  field: FormFieldDefinition | TableColumnDefinition,
): field is DateFieldDefinition {
  return isFormDateRuleFieldType(field.type);
}

/**
 * The message of one date value breaking its date rules, worded for the
 * filler; the first that applies wins: a value not in the standard format when
 * the field takes part in a rule (`participantKeys`), then `after`, then
 * `earliest`. `siblings` are the fields of the same level and `holder` the
 * record holding their values. A custom `errorMessage` replaces the default
 * text, as `patternErrorMessage` does. `earliest` is skipped without a `clock`.
 */
function readDateFieldRuleErrorMessage(
  field: DateFieldDefinition,
  value: unknown,
  holder: Readonly<Record<string, unknown>>,
  siblings: readonly (FormFieldDefinition | TableColumnDefinition)[],
  participantKeys: ReadonlySet<string>,
  clock: FormDateRuleClock | undefined,
): string | null {
  const label = field.label || field.fieldKey;

  if (
    participantKeys.has(field.fieldKey) &&
    isFormDateRuleValueMalformed(field.type, value)
  ) {
    return `${label}${readFormDateRuleFormatText(field.type)}。`;
  }

  const target = field.after
    ? siblings.find((sibling) => sibling.fieldKey === field.after?.fieldKey)
    : undefined;

  if (
    field.after &&
    target &&
    isDateAfterViolated(field, value, readOwnRecordValue(holder, target))
  ) {
    return (
      field.after.errorMessage?.trim() ||
      `${label}${field.after.allowEqual === true ? '不可早於' : '必須晚於'}${
        target.label || target.fieldKey
      }。`
    );
  }

  const limit = clock ? readDateEarliestViolation(field, value, clock) : null;

  return limit === null
    ? null
    : field.earliest?.errorMessage?.trim() || `${label}不可早於 ${limit}。`;
}

function readOwnRecordValue(
  holder: Readonly<Record<string, unknown>>,
  field: Readonly<{ fieldKey: string }>,
): unknown {
  return Object.prototype.hasOwnProperty.call(holder, field.fieldKey)
    ? holder[field.fieldKey]
    : undefined;
}

/**
 * The date rule errors of a table's rows: each date cell's `after` and
 * `earliest`, and the `noOverlap` of the rows, which marks both rows of a pair
 * on their start cell. `whole` is the table as the whole form defines it when
 * `field` is only the part the filler may write: the rules read their columns
 * from it, and only the cells of `field` get an error.
 */
function readFormTableDateRuleErrors(
  field: TableFieldDefinition,
  whole: TableFieldDefinition,
  rows: readonly FormTableRowValue[],
  clock: FormDateRuleClock | undefined,
): Readonly<Record<string, string>> {
  const participantKeys = readFormDateRuleParticipantKeys(
    whole.columns,
    whole.noOverlap,
  );
  const cellErrors = rows.flatMap((row, rowIndex) =>
    field.columns.filter(isDateRuleField).flatMap((column) => {
      const message = readDateFieldRuleErrorMessage(
        column,
        readFormTableCellValue(row, column),
        row,
        whole.columns,
        participantKeys,
        clock,
      );

      return message
        ? [
            [
              readFormTableCellPath(field.fieldKey, rowIndex, column.fieldKey),
              message,
            ] as const,
          ]
        : [];
    }),
  );
  // The start cell carries the overlap; when the filler cannot write it, the
  // end cell does; when they can write neither there is no cell to mark.
  const markedColumn = [
    whole.noOverlap?.startColumnKey,
    whole.noOverlap?.endColumnKey,
  ]
    .map((columnKey) =>
      field.columns.find((column) => column.fieldKey === columnKey),
    )
    .find((column) => column !== undefined);
  const overlapErrors = markedColumn
    ? findTableRowOverlaps(whole, rows).map(
        (overlap) =>
          [
            readFormTableCellPath(
              field.fieldKey,
              overlap.rowIndex,
              markedColumn.fieldKey,
            ),
            whole.noOverlap?.errorMessage?.trim() ||
              `${markedColumn.label || markedColumn.fieldKey}與第 ${
                overlap.overlapsRowIndex + 1
              } 列的${markedColumn.type === 'date' ? '日期' : '時間'}重疊。`,
          ] as const,
      )
    : [];

  // A cell's own date rule outranks the overlap of its row.
  return Object.fromEntries([...overlapErrors, ...cellErrors]);
}

/**
 * The renderer half of the text length and format rules, worded for the filler;
 * the engine runs the same `readTextFieldValueIssue`, so passing here means the
 * submit is not refused for it. A pattern the worker could not finish in time
 * is worded as a timeout, as on the approver page, not as a format error.
 */
function readTextValueErrorMessage(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  testPattern: TextFieldPatternTest | undefined,
): string | null {
  if (field.type !== 'text' && field.type !== 'textarea') {
    return null;
  }

  const label = field.label || field.fieldKey;
  const issue = ((): ReturnType<typeof readTextFieldValueIssue> | 'timeout' => {
    try {
      return readTextFieldValueIssue(field, value, { testPattern });
    } catch (error) {
      if (error instanceof FormRendererPatternTimeoutError) {
        return 'timeout';
      }

      throw error;
    }
  })();

  if (!issue) {
    return null;
  }

  if (issue === 'timeout') {
    return `${label}的格式檢查逾時，請縮短內容後再試，或請表單設計者簡化格式。`;
  }

  if (issue.kind === 'minLength') {
    return `${label}至少需要 ${issue.limit} 個字。`;
  }

  if (issue.kind === 'maxLength') {
    return `${label}最多 ${issue.limit} 個字。`;
  }

  return (issue.kind === 'pattern' && issue.message) || `${label}格式不正確。`;
}

/**
 * Row bounds first, then per-row required columns. A wrong row count is fixed
 * by adding or deleting rows, so listing the cells of rows that should not
 * exist would only add noise (mirrors the backend order, ADR 16 §3.7).
 */
function readFormTableErrors(
  field: TableFieldDefinition,
  value: FormFieldValue | undefined,
  required: boolean,
  testPattern: TextFieldPatternTest | undefined,
  dateRules: FormRendererDateRuleContext,
): Readonly<Record<string, string>> {
  const rows = readFormTableRows(value);
  const bounds = readFormTableRowBounds(field);
  const minRows = required ? Math.max(bounds.minRows, 1) : bounds.minRows;
  const label = field.label || field.fieldKey;

  if (rows.length < minRows) {
    return { [field.fieldKey]: `${label}至少需要 ${minRows} 列。` };
  }

  if (rows.length > bounds.maxRows) {
    return { [field.fieldKey]: `${label}最多 ${bounds.maxRows} 列。` };
  }

  // The date rules wait for the required and text checks: a cell that already
  // has one of those keeps it.
  return rows.reduce<Readonly<Record<string, string>>>(
    (currentErrors, row, rowIndex) => ({
      ...currentErrors,
      ...readFormTableRowErrors(field, row, rowIndex, testPattern),
    }),
    readFormTableDateRuleErrors(
      field,
      dateRules.wholeTables?.get(field.fieldKey) ?? field,
      rows,
      dateRules.clock,
    ),
  );
}

function readFormTableRowErrors(
  field: TableFieldDefinition,
  row: FormTableRowValue,
  rowIndex: number,
  testPattern: TextFieldPatternTest | undefined,
): Readonly<Record<string, string>> {
  return field.columns.reduce<Readonly<Record<string, string>>>(
    (currentErrors, column) => {
      const value = readFormTableCellValue(row, column);
      const error =
        column.required && !isFormRendererFieldValuePresent(value)
          ? column.requiredErrorMessage?.trim() ||
            `${column.label || column.fieldKey}為必填欄位。`
          : readTextValueErrorMessage(column, value, testPattern);

      return error
        ? {
            ...currentErrors,
            [readFormTableCellPath(field.fieldKey, rowIndex, column.fieldKey)]:
              error,
          }
        : currentErrors;
    },
    {},
  );
}

/**
 * The first error in display order, so focusing it lands on the topmost
 * problem. A table contributes either its own key (row count) or a cell
 * instance path, both of which `focusFormRendererField` can address.
 */
function readFirstInvalidFieldKey(
  fields: readonly FormFieldDefinition[],
  errors: Readonly<Record<string, string>>,
): string | null {
  const errorKeys = Object.keys(errors);

  return (
    fields.flatMap((field) =>
      errorKeys.filter(
        (key) => key === field.fieldKey || key.startsWith(`${field.fieldKey}[`),
      ),
    )[0] ?? null
  );
}

/**
 * Own-property read, matching the backend's authoritative check.
 * `constructor`, `toString` and `valueOf` all satisfy the column key
 * identifier rule, so a plain index walks the prototype chain and reports an
 * empty row as filled — which would let the frontend pass a submission the
 * backend then rejects.
 */
function readFormTableCellValue(
  row: FormTableRowValue,
  column: TableColumnDefinition,
): FormTableCellValue | undefined {
  return Object.prototype.hasOwnProperty.call(row, column.fieldKey)
    ? row[column.fieldKey]
    : undefined;
}

/**
 * Instance path of one cell (ADR 16 §3.3). Used as the error map key and as the
 * `data-form-field-key` the focus helper looks for.
 */
export function readFormTableCellPath(
  tableKey: string,
  rowIndex: number,
  columnKey: string,
): string {
  return `${tableKey}[${rowIndex}].${columnKey}`;
}

/**
 * Narrows a field value to table rows. An empty array is ambiguous — it also
 * satisfies the multi-select shape — so only call this when the field
 * definition says `table`.
 */
export function readFormTableRows(
  value: FormFieldValue | undefined,
): readonly FormTableRowValue[] {
  return isFormTableRowValues(value) ? value : [];
}

export function readFormTableRowBounds(field: TableFieldDefinition): {
  readonly maxRows: number;
  readonly minRows: number;
} {
  return {
    maxRows:
      typeof field.maxRows === 'number' ? field.maxRows : FORM_TABLE_MAX_ROWS,
    minRows: typeof field.minRows === 'number' ? field.minRows : 0,
  };
}

/**
 * A fresh row seeded from each column's own `defaultValue`. Columns without one
 * are left absent rather than set to `null`, so an untouched cell reads exactly
 * like an untouched flat field.
 */
export function createFormTableRow(
  columns: readonly TableColumnDefinition[],
): FormTableRowValue {
  return columns.reduce<FormTableRowValue>((row, column) => {
    const value = readInitialFormTableCellValue(column);

    return typeof value === 'undefined'
      ? row
      : { ...row, [column.fieldKey]: value };
  }, {});
}

function readInitialFormTableCellValue(
  column: TableColumnDefinition,
): FormTableCellValue | undefined {
  if (typeof column.defaultValue !== 'undefined') {
    return isFormTableCellValue(column.defaultValue)
      ? column.defaultValue
      : undefined;
  }

  return column.type === 'boolean' ? false : undefined;
}

export function focusFormRendererField(fieldKey: string): void {
  const fieldElement = document.querySelector<HTMLElement>(
    `[data-form-field-key="${CSS.escape(fieldKey)}"]`,
  );
  const focusableElement = fieldElement?.querySelector<HTMLElement>(
    'input, textarea, button, [tabindex]:not([tabindex="-1"])',
  );

  focusableElement?.focus();
  fieldElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function isFormRendererFieldVisible(
  field: FormFieldDefinition,
  fields: readonly FormFieldDefinition[],
  values: FormRendererValues,
): boolean {
  // `hidden` is store-only: never rendered, never validated. Its value stays
  // in the emitted values (buildFormRendererValues walks every schema field).
  if (field.hidden) {
    return false;
  }

  return field.visibleWhen
    ? evaluateConditionExpression(field.visibleWhen, fields, values, true)
    : true;
}

export function isFormRendererFieldRequired(
  field: FormFieldDefinition,
  fields: readonly FormFieldDefinition[],
  values: FormRendererValues,
): boolean {
  return (
    field.required ||
    Boolean(
      field.requiredWhen
        ? evaluateConditionExpression(field.requiredWhen, fields, values, false)
        : false,
    )
  );
}

export function isFormRendererFieldReadonly(
  field: FormFieldDefinition,
  fields: readonly FormFieldDefinition[],
  values: FormRendererValues,
): boolean {
  // `readonly` is the unconditional form of `readonlyWhen`: the same lock, in
  // the same places, whatever the values are.
  if (field.readonly === true) {
    return true;
  }

  return field.readonlyWhen
    ? evaluateConditionExpression(field.readonlyWhen, fields, values, false)
    : false;
}

export function evaluateConditionExpression(
  expression: string,
  fields: readonly FormFieldDefinition[],
  values: FormRendererValues,
  fallback: boolean,
): boolean {
  // Several rules joined with `&&` hold only when every one does; a clause
  // that cannot be read decides with `fallback`, as a lone one always has.
  return splitFormConditionClauses(expression).every((clause) =>
    evaluateConditionClause(clause, fields, values, fallback),
  );
}

function evaluateConditionClause(
  expression: string,
  fields: readonly FormFieldDefinition[],
  values: FormRendererValues,
  fallback: boolean,
): boolean {
  const rule = parseConditionRule(expression);

  if (!rule) {
    return fallback;
  }

  const field = fields.find(
    (candidate) => candidate.fieldKey === rule.fieldKey,
  );

  if (!field) {
    return fallback;
  }

  // Mirrors the backend: a table value is a list of rows, so it is not a
  // comparable operand. Without this the row records fall into the array
  // branch and get string-compared, which decides visibility by accident
  // (ADR 16 §3.8).
  if (isTableFieldDefinition(field)) {
    return fallback;
  }

  return evaluateConditionRule(rule, field, values[field.fieldKey]);
}

/**
 * Reads an expression of one or more `&&`-joined rules (all must hold). `null`
 * when any clause is not a rule this UI can show, so a hand-written expression
 * is reported as unsupported rather than half-read.
 */
export function parseConditionRules(
  expression: string,
): readonly ParsedConditionRule[] | null {
  const rules = splitFormConditionClauses(expression).map(parseConditionRule);

  return rules.every((rule): rule is ParsedConditionRule => rule !== null)
    ? rules
    : null;
}

/** Joins built rule clauses with `&&`; `undefined` when there are none. */
export function joinConditionClauses(
  clauses: readonly string[],
): string | undefined {
  return clauses.length > 0 ? clauses.join(' && ') : undefined;
}

/** Reads one rule; an expression of several `&&` clauses is not one rule. */
export function parseConditionRule(
  expression: string,
): ParsedConditionRule | null {
  if (splitFormConditionClauses(expression).length > 1) {
    return null;
  }

  const match = expression
    .trim()
    .match(/^form\.([A-Za-z][A-Za-z0-9_]*)\s*(==|!=|>=|<=|>|<)\s*(.+)$/u);

  if (!match) {
    return null;
  }

  const operator = readConditionOperatorFromSymbol(match[2]);

  if (!operator) {
    return null;
  }

  return {
    fieldKey: match[1],
    operator,
    value: parseConditionLiteral(match[3]),
  };
}

export function buildConditionExpression(
  field: FormFieldDefinition,
  operator: ConditionOperator,
  value: string,
): string {
  return `form.${field.fieldKey} ${readConditionOperatorSymbol(operator)} ${formatConditionLiteral(field, value)}`;
}

export function readDefaultConditionOperator(
  field: FormFieldDefinition,
): ConditionOperator {
  return isComparableConditionField(field) ? 'greaterThan' : 'equals';
}

export function readDefaultConditionValue(field: FormFieldDefinition): string {
  if (field.type === 'boolean') {
    return 'true';
  }

  if (isFormStaticOptionFieldDefinition(field)) {
    return field.options[0]?.value ?? '';
  }

  return '';
}

export function readConditionOperatorOptions(
  field: FormFieldDefinition,
): readonly { readonly id: ConditionOperator; readonly name: string }[] {
  const operatorIds: readonly ConditionOperator[] = isComparableConditionField(
    field,
  )
    ? [
        'equals',
        'notEquals',
        'greaterThan',
        'greaterThanOrEqual',
        'lessThan',
        'lessThanOrEqual',
      ]
    : ['equals', 'notEquals'];

  return CONDITION_OPERATOR_OPTIONS.filter((option) =>
    operatorIds.includes(option.id),
  );
}

export function readConditionOperatorOption(
  value: string | undefined,
): ConditionOperator | null {
  return CONDITION_OPERATOR_OPTIONS.some((option) => option.id === value)
    ? (value as ConditionOperator)
    : null;
}

export function readDatePickerValue(
  value: FormFieldValue | string | undefined,
): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function formatDatePickerValue(
  value: string | undefined,
): string | undefined {
  const date = value ? parseDatePickerValue(value) : null;

  return date ? formatDateParts(date) : undefined;
}

export function formatDateTimePickerValue(
  value: string | undefined,
): string | undefined {
  const date = value ? parseDatePickerValue(value) : null;

  return date ? date.toISOString() : undefined;
}

export function isNumberFieldDefinition(
  field: FormFieldDefinition,
): field is NumberFieldDefinition {
  return field.type === 'number' || field.type === 'money';
}

export function isDateFieldDefinition(
  field: FormFieldDefinition,
): field is DateFieldDefinition {
  return field.type === 'date' || field.type === 'datetime';
}

export function isSelectFieldDefinition(
  field: FormFieldDefinition,
): field is FormStaticOptionFieldDefinition {
  return isFormStaticOptionFieldDefinition(field);
}

export function readSelectOption<TOption extends { readonly id: string }>(
  options: readonly TOption[],
  id: string,
): TOption | null {
  return options.find((option) => option.id === id) ?? null;
}

export function readFieldOptionAsSelectOption(option: FormFieldOption): {
  readonly id: string;
  readonly name: string;
} {
  return {
    id: option.value,
    name: option.label,
  };
}

export function parseOptionalNumberInput(value: string): number | undefined {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return undefined;
  }

  const nextValue = Number(trimmedValue);

  return Number.isFinite(nextValue) ? nextValue : undefined;
}

export function clampOptionalNumber(
  value: number | undefined,
  range: {
    readonly max?: number;
    readonly min?: number;
  },
): number | undefined {
  if (typeof value === 'undefined') {
    return undefined;
  }

  if (typeof range.min === 'number' && value < range.min) {
    return range.min;
  }

  if (typeof range.max === 'number' && value > range.max) {
    return range.max;
  }

  return value;
}

const CONDITION_OPERATOR_OPTIONS: readonly {
  readonly id: ConditionOperator;
  readonly name: string;
}[] = [
  { id: 'equals', name: '等於' },
  { id: 'notEquals', name: '不等於' },
  { id: 'greaterThan', name: '大於' },
  { id: 'greaterThanOrEqual', name: '大於等於' },
  { id: 'lessThan', name: '小於' },
  { id: 'lessThanOrEqual', name: '小於等於' },
];

function readInitialFormRendererValue(
  field: FormFieldDefinition,
): FormFieldValue | undefined {
  // Checked before `defaultValue`: a table has no default of its own (the type
  // says `never` and the lint rejects one), its initial rows come from
  // `minRows` × the column defaults (ADR 16 §3.1).
  if (isTableFieldDefinition(field)) {
    return Array.from({ length: readFormTableRowBounds(field).minRows }, () =>
      createFormTableRow(field.columns),
    );
  }

  if (typeof field.defaultValue !== 'undefined') {
    return field.defaultValue;
  }

  if (field.type === 'boolean') {
    return false;
  }

  if (
    field.type === 'checkbox' ||
    field.type === 'file_upload' ||
    (field.type === 'member' && field.multiple === true)
  ) {
    return [];
  }

  return undefined;
}

function isFormRendererFieldValuePresent(
  value: FormFieldValue | undefined,
): boolean {
  if (typeof value === 'undefined' || value === null) {
    return false;
  }

  if (typeof value === 'string') {
    return value.trim().length > 0;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return true;
}

function evaluateConditionRule(
  rule: ParsedConditionRule,
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
): boolean {
  if (Array.isArray(value)) {
    return evaluateArrayCondition(value, rule);
  }

  if (field.type === 'boolean') {
    return compareConditionValues(
      value === true ? 'true' : 'false',
      rule.value,
      rule.operator,
    );
  }

  if (isNumberFieldDefinition(field)) {
    return compareNumericCondition(value, rule);
  }

  return compareConditionValues(
    typeof value === 'undefined' || value === null ? '' : String(value),
    rule.value,
    rule.operator,
  );
}

function evaluateArrayCondition(
  value: readonly string[],
  rule: ParsedConditionRule,
): boolean {
  if (rule.operator === 'equals') {
    return value.includes(rule.value);
  }

  if (rule.operator === 'notEquals') {
    return !value.includes(rule.value);
  }

  return false;
}

function compareNumericCondition(
  value: FormFieldValue | undefined,
  rule: ParsedConditionRule,
): boolean {
  const actualValue = typeof value === 'number' ? value : Number(value);
  const expectedValue = Number(rule.value);

  if (!Number.isFinite(actualValue) || !Number.isFinite(expectedValue)) {
    return false;
  }

  return compareConditionValues(actualValue, expectedValue, rule.operator);
}

function compareConditionValues(
  actualValue: number | string,
  expectedValue: number | string,
  operator: ConditionOperator,
): boolean {
  if (operator === 'equals') {
    return actualValue === expectedValue;
  }

  if (operator === 'notEquals') {
    return actualValue !== expectedValue;
  }

  if (operator === 'greaterThan') {
    return actualValue > expectedValue;
  }

  if (operator === 'greaterThanOrEqual') {
    return actualValue >= expectedValue;
  }

  if (operator === 'lessThan') {
    return actualValue < expectedValue;
  }

  return actualValue <= expectedValue;
}

function readConditionOperatorFromSymbol(
  symbol: string | undefined,
): ConditionOperator | null {
  const operators: Readonly<Record<string, ConditionOperator>> = {
    '!=': 'notEquals',
    '<': 'lessThan',
    '<=': 'lessThanOrEqual',
    '==': 'equals',
    '>': 'greaterThan',
    '>=': 'greaterThanOrEqual',
  };

  return symbol ? (operators[symbol] ?? null) : null;
}

function readConditionOperatorSymbol(operator: ConditionOperator): string {
  const symbols: Readonly<Record<ConditionOperator, string>> = {
    equals: '==',
    greaterThan: '>',
    greaterThanOrEqual: '>=',
    lessThan: '<',
    lessThanOrEqual: '<=',
    notEquals: '!=',
  };

  return symbols[operator];
}

function parseConditionLiteral(value: string): string {
  const trimmedValue = value.trim();

  if (
    (trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) ||
    (trimmedValue.startsWith("'") && trimmedValue.endsWith("'"))
  ) {
    return trimmedValue.slice(1, -1);
  }

  return trimmedValue;
}

function formatConditionLiteral(
  field: FormFieldDefinition,
  value: string,
): string {
  if (field.type === 'boolean') {
    return value === 'false' ? 'false' : 'true';
  }

  if (isNumberFieldDefinition(field)) {
    return String(parseOptionalNumberInput(value) ?? 0);
  }

  return JSON.stringify(value);
}

function isComparableConditionField(field: FormFieldDefinition): boolean {
  return (
    field.type === 'date' ||
    field.type === 'datetime' ||
    field.type === 'money' ||
    field.type === 'number'
  );
}

const DATE_VALUE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const DATE_TIME_VALUE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u;
const ZONE_SUFFIX_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/u;

function parseDatePickerValue(value: string): Date | null {
  // Calendar adapters hand back zoned ISO strings (`CalendarMethodsMoment`
  // returns `moment(...).toISOString()`, i.e. UTC). Splitting those on `T`
  // would read the UTC calendar date and rebuild it as a local date, shifting
  // the result by a day for every user east of UTC. Let the runtime resolve
  // the offset instead, and keep the manual parse for zone-less input.
  if (ZONE_SUFFIX_PATTERN.test(value)) {
    const zonedDate = new Date(value);

    return Number.isNaN(zonedDate.getTime()) ? null : zonedDate;
  }

  if (DATE_TIME_VALUE_PATTERN.test(value)) {
    const [datePart = '', timePart = '00:00'] = value.split('T');
    const [year = 0, month = 1, day = 1] = datePart.split('-').map(Number);
    const [hour = 0, minute = 0] = timePart.split(':').map(Number);

    return new Date(year, month - 1, day, hour, minute);
  }

  if (DATE_VALUE_PATTERN.test(value)) {
    const [year = 0, month = 1, day = 1] = value.split('-').map(Number);

    return new Date(year, month - 1, day);
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateParts(date: Date): string {
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(
    date.getDate(),
  )}`;
}

function padDatePart(value: number): string {
  return String(value).padStart(2, '0');
}
