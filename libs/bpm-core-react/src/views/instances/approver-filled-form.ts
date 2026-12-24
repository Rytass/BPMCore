import {
  isFormDataValueEmpty,
  omitFormDataKeys,
  readNodeFillableFieldKeys,
  readNodeFillGrantFieldKeys,
  readNodeFillUnits,
  readNodeRequiredFieldKeys,
  type FieldAccessFillUnit,
  type UserTaskNode,
  type WorkflowDefinition,
} from '@rytass/bpm-core-shared';
import {
  isFormStaticOptionFieldDefinition,
  isOrgUnitFieldDefinition,
  isTableFieldDefinition,
  type FormDefinitionSchema,
  type FormFieldDefinition,
  type FormFieldValue,
  type FormDataIssue,
  type FormDataIssueReason,
  type FormTableCellValue,
  type FormTableRowValue,
  type TableColumnDefinition,
} from '@rytass/bpm-core-shared/form';
import { readFormTableRows } from '@rytass/bpm-core-client/form';
import type { WorkflowFormData } from '@rytass/bpm-core-client/workflow';

const hasOwn = (target: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(target, key);

/** A fill grant on one column: the open cell's fill. */
type ColumnFill = FieldAccessFillUnit['fill'];

/**
 * Every top-level field the approver fills as a whole, across all user tasks.
 * A field granted per column only is not here; see `readApproverOpenColumnKeys`.
 */
function readApproverWholeFilledKeys(
  definition: WorkflowDefinition,
): ReadonlySet<string> {
  return new Set(
    userTaskNodes(definition).flatMap((node) => [
      ...readNodeFillableFieldKeys(node),
    ]),
  );
}

/**
 * The columns each table opens to some approver, across all user tasks: a
 * table's `fieldKey` to the `columnKey`s an approver fills. Only column units
 * count; whole grants are `readApproverWholeFilledKeys`.
 */
function readApproverOpenColumnKeys(
  definition: WorkflowDefinition,
): ReadonlyMap<string, ReadonlySet<string>> {
  return userTaskNodes(definition)
    .flatMap((node) => readNodeFillUnits(node))
    .flatMap((unit): readonly (readonly [string, string])[] =>
      unit.columnKey === null ? [] : [[unit.fieldKey, unit.columnKey]],
    )
    .reduce<ReadonlyMap<string, ReadonlySet<string>>>(
      (grouped, [fieldKey, columnKey]) =>
        new Map([
          ...grouped,
          [fieldKey, new Set([...(grouped.get(fieldKey) ?? []), columnKey])],
        ]),
      new Map(),
    );
}

/**
 * The form as the applicant sees it: without the fields some approver fills in
 * as a whole, and without the columns some approver fills per column. A table
 * keeps its other columns, and is dropped when none remain. The server drops
 * those keys from a submission, so rendering one would swallow what the
 * applicant types, and a `minRows` or `required` on it would block a launch
 * nobody can complete. Never mutates its input.
 */
export function readApplicantFormSchema(
  schema: FormDefinitionSchema,
  definition: WorkflowDefinition,
): FormDefinitionSchema {
  const wholeKeys = readApproverWholeFilledKeys(definition);
  const openColumns = readApproverOpenColumnKeys(definition);

  return {
    ...schema,
    fields: schema.fields.flatMap((field): readonly FormFieldDefinition[] => {
      if (wholeKeys.has(field.fieldKey)) {
        return [];
      }

      const open = openColumns.get(field.fieldKey);

      if (open === undefined) {
        return [field];
      }

      if (!isTableFieldDefinition(field)) {
        return [];
      }

      const columns = field.columns.filter(
        (column) => !open.has(column.fieldKey),
      );

      return columns.length === 0 ? [] : [{ ...field, columns }];
    }),
  };
}

/**
 * The payload the applicant may send: `values` without the keys an approver
 * fills as a whole, and without the open cells of the tables an approver fills
 * per column. A table left with no applicant cell at all is omitted, so the
 * server keeps the approver's cells as they are.
 *
 * Known limit: the schema is not passed in, so a table whose every column is
 * approver-filled is recognised by its rows, not by its columns. A table that
 * had no rows is omitted for the same reason.
 */
export function readApplicantSubmission(
  values: WorkflowFormData,
  definition: WorkflowDefinition,
): WorkflowFormData {
  const wholeKeys = readApproverWholeFilledKeys(definition);
  const openColumns = readApproverOpenColumnKeys(definition);

  return Object.fromEntries(
    Object.entries(omitFormDataKeys(values, wholeKeys)).flatMap(
      ([fieldKey, value]): readonly (readonly [string, unknown])[] => {
        const open = openColumns.get(fieldKey);

        if (open === undefined) {
          return [[fieldKey, value]];
        }

        // A non-table value reads as no rows, so an approver's non-table
        // per-column field is dropped with the table case.
        const rows = readFormTableRows(value as FormFieldValue).map((row) =>
          omitFormDataKeys(row, open),
        );

        return rows.length === 0 ||
          rows.every((row) => Object.keys(row).length === 0)
          ? []
          : [[fieldKey, rows]];
      },
    ),
  ) as WorkflowFormData;
}

/** How many top-level fields a node asks its approver to fill in. */
export interface FillFieldCount {
  /**
   * Fields the approver must fill before approving: granted whole at
   * `REQUIRED`, or a table with at least one `REQUIRED` column.
   */
  readonly required: number;
  /** Every field the node lets its approver fill, optional ones included. */
  readonly fillable: number;
}

/**
 * The fill counts every "需補填 N 欄" label reads, so the tasks table and the
 * form section never count differently. Optional fields and tables that are
 * only open to edits are fillable but not required.
 */
export function readFillFieldCount(node: UserTaskNode): FillFieldCount {
  const units = readNodeFillUnits(node);

  return {
    fillable: new Set(units.map((unit) => unit.fieldKey)).size,
    required: new Set(
      units
        .filter((unit) => unit.fill === 'REQUIRED')
        .map((unit) => unit.fieldKey),
    ).size,
  };
}

/** The fill badge of a task row; `optional` when no field is required. */
export interface FillFieldCountLabel {
  readonly optional: boolean;
  readonly text: string;
}

/**
 * The fill badge for a task row: 需補填 with the required count, or — when
 * every field is optional — 選填 with the fillable count. `null` when nothing
 * fills.
 */
export function readFillFieldCountLabel(
  count: FillFieldCount,
): FillFieldCountLabel | null {
  if (count.required > 0) {
    return { optional: false, text: `需補填 ${count.required} 欄` };
  }

  return count.fillable > 0
    ? { optional: true, text: `選填 ${count.fillable} 欄` }
    : null;
}

/**
 * Top-level fields this node lets its approver fill only per column (ADR 27
 * §4(a)). A field the node also grants whole is not in this set.
 */
export function readFillColumnModeFieldKeys(
  node: UserTaskNode,
): ReadonlySet<string> {
  const wholeKeys = readNodeFillableFieldKeys(node);

  return new Set(
    readNodeFillUnits(node)
      .filter(
        (unit) => unit.columnKey !== null && !wholeKeys.has(unit.fieldKey),
      )
      .map((unit) => unit.fieldKey),
  );
}

/**
 * The columns of `fieldKey` this node opens to its approver, each with its
 * fill. Empty when the node opens none of them.
 */
export function readFillOpenColumns(
  node: UserTaskNode,
  fieldKey: string,
): ReadonlyMap<string, ColumnFill> {
  return new Map(
    readNodeFillUnits(node).flatMap(
      (unit): readonly (readonly [string, ColumnFill])[] =>
        unit.fieldKey === fieldKey && unit.columnKey !== null
          ? [[unit.columnKey, unit.fill]]
          : [],
    ),
  );
}

/**
 * The approver's view of a column-only table: its open columns, each required
 * exactly when the node says `REQUIRED`. The row bounds go, since the applicant
 * owns the row count; the closed columns go too, since the approver may not
 * fill them. Other fields, and tables the node opens whole, come back as is.
 */
function readFillColumnOnlyTable(
  field: FormFieldDefinition,
  node: UserTaskNode,
  keepClosedColumns: boolean,
): FormFieldDefinition | null {
  if (!isTableFieldDefinition(field)) {
    return null;
  }

  const open = readFillOpenColumns(node, field.fieldKey);
  const columns = field.columns
    .filter((column) => keepClosedColumns || open.has(column.fieldKey))
    .map((column): TableColumnDefinition => ({
      ...column,
      // The node alone decides; the form's rule for the column is ignored.
      required: open.get(column.fieldKey) === 'REQUIRED',
      requiredWhen: undefined,
    }));

  return columns.length === 0
    ? null
    : {
        ...field,
        columns,
        maxRows: undefined,
        minRows: undefined,
        required: false,
        requiredWhen: undefined,
      };
}

/**
 * The part of `field` the node's approver fills in, or `null` when they fill
 * none of it: a whole fillable field as it is, a column-only table as its open
 * columns. Never mutates its input.
 */
function readFillApproverField(
  field: FormFieldDefinition,
  node: UserTaskNode,
): FormFieldDefinition | null {
  if (readNodeFillableFieldKeys(node).has(field.fieldKey)) {
    return field;
  }

  return readFillColumnModeFieldKeys(node).has(field.fieldKey)
    ? readFillColumnOnlyTable(field, node, false)
    : null;
}

/**
 * The form an approver's fill is validated against: only what `node` lets them
 * fill in, each whole field required exactly when the node says `REQUIRED`,
 * and each column-only table reduced to its open columns. A required table
 * needs at least one row, the rule `validateFormRendererValues` already
 * applies, so the result agrees with the server's fill check. Never mutates its
 * input.
 */
export function readFillValidationSchema(
  schema: FormDefinitionSchema,
  node: UserTaskNode,
): FormDefinitionSchema {
  const displaySchema = readFillDisplaySchema(schema, node);

  // Derived from the display schema so the check and the asterisk read the
  // same rule.
  return {
    ...displaySchema,
    fields: displaySchema.fields.flatMap((field) => {
      const approverField = readFillApproverField(field, node);

      return approverField === null ? [] : [approverField];
    }),
  };
}

/**
 * The schema the fill node's approver sees: every field as the form defines
 * it, except that the node's fillable fields are required exactly when the
 * node says `REQUIRED`, so the asterisk matches what approving will check. A
 * column-only table keeps every column, so the closed ones still show; their
 * requirement is cleared, and the open ones follow the node.
 */
export function readFillDisplaySchema(
  schema: FormDefinitionSchema,
  node: UserTaskNode,
): FormDefinitionSchema {
  const fillableKeys = readNodeFillableFieldKeys(node);
  const requiredKeys = readNodeRequiredFieldKeys(node);
  const columnModeKeys = readFillColumnModeFieldKeys(node);

  return {
    ...schema,
    fields: schema.fields.map((field) => {
      if (fillableKeys.has(field.fieldKey)) {
        return {
          ...field,
          required: requiredKeys.has(field.fieldKey),
          // The node alone decides; the server ignores the form's rule.
          requiredWhen: undefined,
        };
      }

      return columnModeKeys.has(field.fieldKey)
        ? (readFillColumnOnlyTable(field, node, true) ?? field)
        : field;
    }),
  };
}

const userTaskNodes = (
  definition: WorkflowDefinition,
): readonly UserTaskNode[] =>
  definition.nodes.filter(
    (node): node is UserTaskNode => node.type === 'userTask',
  );

/**
 * The marker shown after each approver-filled field's label: 「本關補填」 on
 * the fields `viewerFillNode` lets the viewer fill, 「<node>補填」 on every
 * other approver-filled field.
 *
 * Several nodes may fill the same field when they sit on mutually exclusive
 * branches (one per station, say, plus a fallback). The marker then names the
 * first of them in the definition that this case has reached
 * (`reachedNodeIds`, from `readRevealedNodeIds`), so it names the node that
 * filled or will fill the field rather than a branch the case never took.
 * When none of them has been reached, or no reached set is given, it names
 * the first node in the definition that fills the field.
 */
export function readFillLabelMarkers(
  definition: WorkflowDefinition,
  viewerFillNode: UserTaskNode | null,
  reachedNodeIds: ReadonlySet<string> = new Set<string>(),
): Readonly<Record<string, string>> {
  const viewerKeys =
    viewerFillNode === null
      ? new Set<string>()
      : readNodeFillGrantFieldKeys(viewerFillNode);
  const fillers = userTaskNodes(definition).flatMap((node) =>
    [...readNodeFillGrantFieldKeys(node)].map(
      (fieldKey) => [fieldKey, node] as const,
    ),
  );
  const fieldKeys = [...new Set(fillers.map(([fieldKey]) => fieldKey))];

  return Object.fromEntries(
    fieldKeys.map((fieldKey): readonly [string, string] => {
      if (viewerKeys.has(fieldKey)) return [fieldKey, '本關補填'];

      const nodes = fillers
        .filter(([key]) => key === fieldKey)
        .map(([, node]) => node);
      const named =
        nodes.find((node) => reachedNodeIds.has(node.id)) ?? nodes[0];

      return [fieldKey, `${named.data.label || named.id}補填`];
    }),
  );
}

/**
 * What approving sends as `fill.formData`: the keys of `values` that `node`
 * lets its approver fill, and nothing else (the server refuses any other key).
 * `values` is the fill changes from `readFillChanges`, not the rendered form:
 * a renderer default the approver never touched (a table's empty rows, an
 * OPTIONAL boolean's `false`) is not theirs to sign and stays out. A REQUIRED
 * boolean is the exception; its shown value is sent, see `readFillChanges`.
 */
export function readFillPayload(
  values: WorkflowFormData,
  node: UserTaskNode,
  stored: WorkflowFormData = {},
): Readonly<Record<string, unknown>> {
  const columnModeKeys = readFillColumnModeFieldKeys(node);
  const wholeEntries = [...readNodeFillableFieldKeys(node)]
    .filter((fieldKey) => hasOwn(values, fieldKey))
    // A cleared field reads `undefined`, which JSON drops, and the server
    // would keep the old value; `null` clears it.
    .map((fieldKey): readonly [string, unknown] => [
      fieldKey,
      values[fieldKey] ?? null,
    ]);
  const columnEntries = [...columnModeKeys]
    .filter((fieldKey) => hasOwn(values, fieldKey))
    .map((fieldKey): readonly [string, unknown] => [
      fieldKey,
      readFillColumnModeRows(
        readFormTableRows(stored[fieldKey]),
        readFormTableRows(values[fieldKey]),
        [...readFillOpenColumns(node, fieldKey).keys()],
      ),
    ]);

  return Object.fromEntries([...wholeEntries, ...columnEntries]);
}

/**
 * The rows a column-mode fill sends (ADR 27 §4(a)): one per stored row, in the
 * stored order, each carrying the applicant's cells unchanged and the open
 * cells as the approver left them. `null` when nothing is stored, since the
 * server has no row to settle against. The row count and order never come
 * from the draft.
 */
function readFillColumnModeRows(
  storedRows: readonly FormTableRowValue[],
  draftRows: readonly FormTableRowValue[],
  openColumnKeys: readonly string[],
): readonly FormTableRowValue[] | null {
  if (storedRows.length === 0) {
    return null;
  }

  return storedRows.map((storedRow, index) => {
    const draftRow = draftRows[index] ?? {};

    return {
      ...storedRow,
      ...Object.fromEntries(
        openColumnKeys.map(
          (columnKey): readonly [string, FormTableCellValue] => [
            columnKey,
            draftRow[columnKey] ?? null,
          ],
        ),
      ),
    };
  });
}

/**
 * What the approver's fill amounts to: the fields they changed (`draft`), plus
 * each fill table the page seeds with `minRows` rows that the case does not
 * store yet, and each REQUIRED boolean fill field at the value the page shows.
 * The page shows those rows and values and validates them, so they are sent
 * too. Left out, the server would refuse the approval for a missing row, and
 * for a missing `false` that the approver can see on screen: a boolean that
 * is never sent reads as empty, while `false` is a value. Changed values
 * override the displayed ones.
 */
export function readFillChanges({
  draft,
  node,
  schema,
  stored,
  values,
}: {
  readonly draft: WorkflowFormData;
  readonly node: UserTaskNode;
  readonly schema: FormDefinitionSchema;
  readonly stored: WorkflowFormData;
  readonly values: WorkflowFormData;
}): WorkflowFormData {
  const fillableKeys = readNodeFillableFieldKeys(node);
  const seededTables = schema.fields.filter((field) => {
    const seeded = values[field.fieldKey];

    return (
      isTableFieldDefinition(field) &&
      fillableKeys.has(field.fieldKey) &&
      !Object.prototype.hasOwnProperty.call(stored, field.fieldKey) &&
      Array.isArray(seeded) &&
      seeded.length > 0
    );
  });

  const requiredBooleanKeys = [...readNodeRequiredFieldKeys(node)].filter(
    (fieldKey) =>
      fillableKeys.has(fieldKey) && typeof values[fieldKey] === 'boolean',
  );

  return {
    ...Object.fromEntries(
      seededTables.map((field) => [field.fieldKey, values[field.fieldKey]]),
    ),
    ...Object.fromEntries(
      requiredBooleanKeys.map((fieldKey) => [fieldKey, values[fieldKey]]),
    ),
    ...draft,
  };
}

/** The server message of a fill against form data someone else changed. */
export function isFillConflictMessage(message: string): boolean {
  return message.includes('form data changed; refresh and retry');
}

/**
 * The stable code the server answers when an approver's fill adds, removes or
 * reorders rows of a column-only table (ADR 27 §4(a)). Its message is English;
 * callers show their own copy from this code.
 */
export const FILL_TABLE_ROWS_LOCKED_CODE =
  'FORM_FIELD_ACCESS_TABLE_ROWS_LOCKED';

// The server names a field by its label: `欄位「標籤」`, a table row as
// `「表格」第 N 列` (1-based), and a cell as `「表格」第 N 列的「欄位」`.
// Each part of a message is separated by `；`. This is the fallback for a
// response that carries no `formDataIssues`: labels are not unique, so the
// issues, which address each value by its path, are the primary route.
const TOP_LEVEL_REF_PATTERN = /^欄位「(.+?)」(.+)$/;
const TABLE_REF_PATTERN = /^「(.+?)」第 (\d+) 列(?:的「(.+?)」)?(.+)$/;
const MISSING_FIELDS_PREFIX = '缺少必填欄位：';

/** The field, or table column, a server error names, with its renderer key. */
interface FillErrorTarget {
  readonly key: string;
  readonly settings: FormFieldDefinition | TableColumnDefinition | undefined;
  readonly topLevel: boolean;
}

/** The sentence a refused value shows, by its reason. */
function readFillIssueText(
  reason: FormDataIssueReason,
  limit: number | undefined,
  target: FillErrorTarget,
): string {
  const name = target.settings?.label || target.settings?.fieldKey || '';

  switch (reason) {
    case 'REQUIRED':
      return target.topLevel && name !== ''
        ? `${name}為必填欄位。`
        : '此欄為必填。';
    case 'MIN_LENGTH':
      return `至少需要 ${limit ?? 0} 個字。`;
    case 'MAX_LENGTH':
      return `最多 ${limit ?? 0} 個字。`;
    case 'MIN_ROWS':
      return `至少需要 ${limit ?? 0} 列。`;
    case 'MAX_ROWS':
      return `最多 ${limit ?? 0} 列。`;
    case 'MAX_FILES':
      return `最多 ${limit ?? 0} 個檔案。`;
    case 'PATTERN': {
      const message =
        target.settings &&
        (target.settings.type === 'text' || target.settings.type === 'textarea')
          ? target.settings.patternErrorMessage?.trim()
          : undefined;

      return message || '格式不正確。';
    }
    // The server ran out of time on the format check; the value may be fine.
    case 'PATTERN_TIMEOUT':
      return '格式檢查逾時，請縮短內容後再試，或請表單設計者簡化格式。';
    default:
      return '此欄內容不正確。';
  }
}

/** The reason a message sentence stands for, for the message fallback. */
function readFillReasonFromSentence(sentence: string): {
  readonly limit?: number;
  readonly reason: FormDataIssueReason;
} {
  const atLeastRows = /^至少需要 (\d+) 列$/.exec(sentence);
  const atMostRows = /^最多 (\d+) 列$/.exec(sentence);
  const shortest = /^至少需要 (\d+) 個字$/.exec(sentence);
  const longest = /^最多 (\d+) 個字$/.exec(sentence);
  const mostFiles = /^最多 (\d+) 個檔案$/.exec(sentence);

  if (sentence === '為必填') {
    return { reason: 'REQUIRED' };
  }

  if (atLeastRows) {
    return { limit: Number(atLeastRows[1]), reason: 'MIN_ROWS' };
  }

  if (atMostRows) {
    return { limit: Number(atMostRows[1]), reason: 'MAX_ROWS' };
  }

  if (shortest) {
    return { limit: Number(shortest[1]), reason: 'MIN_LENGTH' };
  }

  if (longest) {
    return { limit: Number(longest[1]), reason: 'MAX_LENGTH' };
  }

  if (mostFiles) {
    return { limit: Number(mostFiles[1]), reason: 'MAX_FILES' };
  }

  if (sentence === '格式不正確') {
    return { reason: 'PATTERN' };
  }

  if (sentence === '無法在時限內完成格式檢查') {
    return { reason: 'PATTERN_TIMEOUT' };
  }

  return { reason: 'TYPE' };
}

/**
 * The renderer key of the value an issue path addresses, among the fields
 * `fields` lets the approver fill. `items` is a table, `items[1]` a row,
 * `items[1].qty` a cell. `null` when the path names nothing fillable.
 */
function readFillIssueTarget(
  path: string,
  fields: readonly FormFieldDefinition[],
): FillErrorTarget | null {
  const field = fields.find(
    (candidate) =>
      path === candidate.fieldKey ||
      (isTableFieldDefinition(candidate) &&
        path.startsWith(`${candidate.fieldKey}[`)),
  );

  if (!field) {
    return null;
  }

  if (path === field.fieldKey) {
    return { key: path, settings: field, topLevel: true };
  }

  if (!isTableFieldDefinition(field)) {
    return null;
  }

  const rowPath = /^\[(\d+)\](?:\.(.+))?$/u.exec(
    path.slice(field.fieldKey.length),
  );

  if (!rowPath) {
    return null;
  }

  const rowKey = `${field.fieldKey}[${rowPath[1]}]`;
  const columnKey = rowPath[2];

  if (columnKey === undefined) {
    return { key: rowKey, settings: undefined, topLevel: false };
  }

  const column = field.columns.find(
    (candidate) => candidate.fieldKey === columnKey,
  );

  return column
    ? { key: `${rowKey}.${column.fieldKey}`, settings: column, topLevel: false }
    : null;
}

function readFillErrorsFromIssues(
  issues: readonly FormDataIssue[],
  fields: readonly FormFieldDefinition[],
): Readonly<Record<string, string>> | null {
  const entries = issues.map((issue): readonly [string, string] | null => {
    const target = readFillIssueTarget(issue.path, fields);

    return target === null
      ? null
      : [target.key, readFillIssueText(issue.reason, issue.limit, target)];
  });

  if (entries.length === 0 || entries.some((entry) => entry === null)) {
    return null;
  }

  return Object.fromEntries(
    entries.filter(
      (entry): entry is readonly [string, string] => entry !== null,
    ),
  );
}

function readFillErrorTarget(
  part: string,
  fields: readonly FormFieldDefinition[],
): { readonly target: FillErrorTarget; readonly reason: string } | null {
  const topLevel = TOP_LEVEL_REF_PATTERN.exec(part);

  if (topLevel) {
    const field = fields.find(
      (candidate) => (candidate.label || candidate.fieldKey) === topLevel[1],
    );

    return field
      ? {
          reason: topLevel[2],
          target: { key: field.fieldKey, settings: field, topLevel: true },
        }
      : null;
  }

  const tableRef = TABLE_REF_PATTERN.exec(part);

  if (!tableRef) {
    return null;
  }

  const table = fields.find(
    (candidate) =>
      isTableFieldDefinition(candidate) &&
      (candidate.label || candidate.fieldKey) === tableRef[1],
  );

  if (!table || !isTableFieldDefinition(table)) {
    return null;
  }

  const rowKey = `${table.fieldKey}[${Number(tableRef[2]) - 1}]`;
  const columnLabel = tableRef[3];

  if (columnLabel === undefined) {
    return {
      reason: tableRef[4],
      target: { key: rowKey, settings: undefined, topLevel: false },
    };
  }

  const column = table.columns.find(
    (candidate) => (candidate.label || candidate.fieldKey) === columnLabel,
  );

  return column
    ? {
        reason: tableRef[4],
        target: {
          key: `${rowKey}.${column.fieldKey}`,
          settings: column,
          topLevel: false,
        },
      }
    : null;
}

/**
 * Turns the server's fill validation refusal (docs/08 §8.5, error table 2)
 * into field errors keyed the way `FormRenderer` addresses them, so a check
 * the page missed still lands on the field. `formDataIssues` is the refusal's
 * structured list and wins when it is present: each issue names its value by
 * path, so two fields sharing a label stay apart. Without it, the Chinese
 * `message` is parsed. `null` when any part does not resolve to a fillable
 * field — the caller then shows the message as it is.
 */
export function readFillServerErrors(
  message: string,
  schema: FormDefinitionSchema,
  node: UserTaskNode,
  formDataIssues: readonly FormDataIssue[] = [],
): Readonly<Record<string, string>> | null {
  const fillableFields = readFillValidationSchema(schema, node).fields;

  if (formDataIssues.length > 0) {
    return readFillErrorsFromIssues(formDataIssues, fillableFields);
  }

  if (message.startsWith(MISSING_FIELDS_PREFIX)) {
    // Labels may hold commas, so match each fillable field's label (or key)
    // against the list rather than splitting it.
    const listed = `, ${message.slice(MISSING_FIELDS_PREFIX.length)}, `;
    const missing = fillableFields.filter((field) =>
      listed.includes(`, ${field.label || field.fieldKey}, `),
    );

    return missing.length > 0
      ? Object.fromEntries(
          missing.map((field) => [
            field.fieldKey,
            `${field.label || field.fieldKey}為必填欄位。`,
          ]),
        )
      : null;
  }

  const parts = message
    .split('；')
    .map((part) => readFillErrorTarget(part, fillableFields));

  if (parts.length === 0 || parts.some((part) => part === null)) {
    return null;
  }

  return Object.fromEntries(
    parts.flatMap((part) => {
      if (part === null) {
        return [];
      }

      const { limit, reason } = readFillReasonFromSentence(part.reason);

      return [[part.target.key, readFillIssueText(reason, limit, part.target)]];
    }),
  );
}

export interface FillSummaryCell {
  readonly columnKey: string;
  readonly label: string;
  readonly text: string;
}

export interface FillSummaryItem {
  readonly fieldKey: string;
  readonly label: string;
  /** A table field's rows, every cell; absent on any other field. */
  readonly rows?: readonly (readonly FillSummaryCell[])[];
  readonly text: string;
}

export const UNKNOWN_FILL_ORG_UNIT_TEXT = '未知組織';
const UNKNOWN_FILL_ATTACHMENT_TEXT = '附件';

/**
 * The org unit ids among `values`, once each and in form order, so the caller
 * can look up their names before building the summary.
 */
export function readFillOrgUnitIds(
  schema: FormDefinitionSchema,
  values: WorkflowFormData,
): readonly string[] {
  return [
    ...new Set(
      schema.fields
        .filter(isOrgUnitFieldDefinition)
        .map((field) => values[field.fieldKey])
        .filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
        ),
    ),
  ];
}

function readFillValueText(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  memberNames: ReadonlyMap<string, string>,
  orgUnitNames: ReadonlyMap<string, string>,
  attachmentNames: ReadonlyMap<string, string>,
): string {
  if (isTableFieldDefinition(field)) {
    const rows = readFormTableRows(value);
    const totals = field.columns
      .filter((column) => column.type === 'number' || column.type === 'money')
      .map((column) => ({
        label: column.label || column.fieldKey,
        total: rows.reduce(
          (sum, row) =>
            typeof row[column.fieldKey] === 'number' &&
            Number.isFinite(row[column.fieldKey])
              ? sum + (row[column.fieldKey] as number)
              : sum,
          0,
        ),
      }));

    return [
      `${rows.length} 列`,
      ...(rows.length > 0
        ? totals.map(
            ({ label, total }) =>
              `${label}合計 ${total.toLocaleString('zh-TW')}`,
          )
        : []),
    ].join('，');
  }

  if (isFormDataValueEmpty(value)) {
    return '未填寫';
  }

  if (typeof value === 'boolean') {
    return value ? '是' : '否';
  }

  if (isOrgUnitFieldDefinition(field)) {
    // `orgUnitNames` (`useOrgUnitNames`) maps an id still being looked up to
    // a loading text; an id the lookup did not name is 「未知組織」. Never the
    // raw id.
    return typeof value === 'string'
      ? (orgUnitNames.get(value) ?? UNKNOWN_FILL_ORG_UNIT_TEXT)
      : UNKNOWN_FILL_ORG_UNIT_TEXT;
  }

  if (field.type === 'file_upload') {
    // The value holds attachment ids; the approver reads file names.
    return (Array.isArray(value) ? value : [value])
      .map((item) =>
        typeof item === 'string'
          ? (attachmentNames.get(item) ?? UNKNOWN_FILL_ATTACHMENT_TEXT)
          : String(item),
      )
      .join('、');
  }

  const items = Array.isArray(value) ? value : [value];
  const optionLabels = isFormStaticOptionFieldDefinition(field)
    ? new Map(field.options.map((option) => [option.value, option.label]))
    : field.type === 'member'
      ? memberNames
      : new Map<string, string>();

  return items
    .map((item) =>
      typeof item === 'string'
        ? (optionLabels.get(item) ?? item)
        : String(item),
    )
    .join('、');
}

function readFillTableRowCells(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
): readonly (readonly FillSummaryCell[])[] | null {
  if (!isTableFieldDefinition(field)) {
    return null;
  }

  return readFormTableRows(value).map((row) =>
    field.columns.map(
      (column): FillSummaryCell => ({
        columnKey: column.fieldKey,
        label: column.label || column.fieldKey,
        // A column holds no member, org unit or file, so it needs no names.
        text: readFillValueText(
          column,
          row[column.fieldKey],
          new Map(),
          new Map(),
          new Map(),
        ),
      }),
    ),
  );
}

/**
 * One line per field `node` lets its approver fill, in form order, for the
 * approve dialog: what will be sent along with the approval. A member field
 * names each member found in `memberNames` and shows the id otherwise; an org
 * unit field names its unit from `orgUnitNames` and shows 「未知組織」 otherwise;
 * a `file_upload` field lists its file names from `attachmentNames`. A table
 * field's line is its row count and totals; `rows` holds each cell.
 */
export function readFillSummary(
  schema: FormDefinitionSchema,
  node: UserTaskNode,
  values: WorkflowFormData,
  memberNames: ReadonlyMap<string, string> = new Map(),
  orgUnitNames: ReadonlyMap<string, string> = new Map(),
  attachmentNames: ReadonlyMap<string, string> = new Map(),
): readonly FillSummaryItem[] {
  return readFillValidationSchema(schema, node).fields.flatMap(
    (field): readonly FillSummaryItem[] => {
      if (!hasOwn(values, field.fieldKey)) {
        return [];
      }

      const rows = readFillTableRowCells(field, values[field.fieldKey]);

      return [
        {
          fieldKey: field.fieldKey,
          label: field.label || field.fieldKey,
          text: readFillValueText(
            field,
            values[field.fieldKey],
            memberNames,
            orgUnitNames,
            attachmentNames,
          ),
          ...(rows ? { rows } : {}),
        },
      ];
    },
  );
}
