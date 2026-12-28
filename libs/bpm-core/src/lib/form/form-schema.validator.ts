import {
  compileTextFieldPattern,
  hasRepeatedTextFieldPatternGroup,
  FORM_DATE_EARLIEST_MAX_DAYS_AGO,
  FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
  FORM_TABLE_MAX_ROWS,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormLayoutItem,
  FormUiSchema,
  isFormDateRuleFieldType,
  isFormIdentifierKey,
  isFormMemberValue,
  isMemberSelectableSourceType,
  isTableColumnFieldType,
  normalizeFormDefinitionSchema,
  TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH,
  TEXT_FIELD_PATTERN_MAX_LENGTH,
  STATIC_TEXT_MAX_LENGTH,
} from '@rytass/bpm-core-shared/form';
import {
  isCaseTitlePartField,
  isApprovalInstanceSortTimeField,
  isFilterableFieldType,
  isFormDataValueEmpty,
} from '@rytass/bpm-core-shared';
import { isSubmittableOrgUnitValue } from './form-org-unit-value.validator';
import {
  referencesFormField,
  referencesTableInternals,
} from './form-table-reference';
import { readExpressionBindingDependencies } from '../form-data-source/form-data-source.expression';

/** The longest `EXPRESSION` binding the runtime evaluates (ConditionService). */
const MAX_EXPRESSION_BINDING_LENGTH = 2000;

const SUPPORTED_FIELD_TYPES: readonly FormFieldDefinition['type'][] = [
  'boolean',
  'checkbox',
  'date',
  'datetime',
  'file_upload',
  'member',
  'money',
  'number',
  'org_unit',
  'autocomplete',
  'radio',
  'select',
  'static_text',
  'table',
  'text',
  'textarea',
];

const SELECT_FIELD_TYPES = new Set<FormFieldDefinition['type']>([
  'autocomplete',
  'checkbox',
  'radio',
  'select',
]);

const TEXT_FIELD_TYPES = new Set<FormFieldDefinition['type']>([
  'text',
  'textarea',
]);

const NUMBER_FIELD_TYPES = new Set<FormFieldDefinition['type']>([
  'money',
  'number',
]);

const DATE_FIELD_TYPES = new Set<FormFieldDefinition['type']>([
  'date',
  'datetime',
]);

const UI_WIDTHS = new Set<FormLayoutItem['width']>(['FULL', 'HALF', 'THIRD']);

const CONDITION_FIELD_KEYS: readonly string[] = [
  'visibleWhen',
  'requiredWhen',
  'readonlyWhen',
];

/**
 * Where a field definition sits, so binding rules can be enforced per level:
 * `FIELD` only reaches top-level scalar fields, `ROW_FIELD` only exists inside
 * a table column (ADR 16 §3.4).
 */
interface FieldReferenceScope {
  /** Column keys of the owning table, or `null` at the top level. */
  readonly columnKeys: ReadonlySet<string> | null;
  readonly scalarFieldKeys: ReadonlySet<string>;
  /**
   * `type` of every field at this level (a top-level field, or a column of the
   * owning table) by key, for the rules that name a sibling of one date type.
   */
  readonly siblingTypes: ReadonlyMap<string, unknown>;
  readonly staticTextFieldKeys: ReadonlySet<string>;
  readonly tableFieldKeys: ReadonlySet<string>;
}

export interface ParsedFormSchemas {
  readonly schema: FormDefinitionSchema;
  readonly uiSchema: FormUiSchema;
}

export interface FormSchemaLintResult {
  readonly errors: readonly string[];
  readonly valid: boolean;
}

export const EMPTY_FORM_SCHEMA: FormDefinitionSchema = {
  fields: [],
  schemaVersion: 1,
};

export const EMPTY_FORM_UI_SCHEMA: FormUiSchema = {
  layout: [],
  schemaVersion: 1,
};

export function parseAndValidateFormSchemas(
  schemaJson: string | null | undefined,
  uiSchemaJson: string | null | undefined,
): ParsedFormSchemas {
  const schema = schemaJson
    ? parseJsonValue(schemaJson, 'schemaJson')
    : EMPTY_FORM_SCHEMA;
  const uiSchema = uiSchemaJson
    ? parseJsonValue(uiSchemaJson, 'uiSchemaJson')
    : EMPTY_FORM_UI_SCHEMA;
  const result = lintFormSchemaValues(schema, uiSchema);

  if (!result.valid) {
    throw new Error(result.errors.join('; '));
  }

  return {
    schema: normalizeFormDefinitionSchema(schema as FormDefinitionSchema),
    uiSchema: uiSchema as FormUiSchema,
  };
}

export function lintFormSchemaJson(
  schemaJson: string,
  uiSchemaJson: string | null | undefined,
): FormSchemaLintResult {
  const schema = parseJsonForLint(schemaJson, 'schemaJson');
  const uiSchema = uiSchemaJson
    ? parseJsonForLint(uiSchemaJson, 'uiSchemaJson')
    : {
        errors: [],
        value: EMPTY_FORM_UI_SCHEMA,
      };
  const parseErrors = [...schema.errors, ...uiSchema.errors];

  if (parseErrors.length) {
    return {
      errors: parseErrors,
      valid: false,
    };
  }

  return lintFormSchemaValues(schema.value, uiSchema.value);
}

function parseJsonForLint(
  value: string,
  label: string,
): { readonly errors: readonly string[]; readonly value: unknown } {
  try {
    return {
      errors: [],
      value: JSON.parse(value) as unknown,
    };
  } catch (error: unknown) {
    return {
      errors: [`${label} is not valid JSON: ${readErrorMessage(error)}`],
      value: null,
    };
  }
}

function parseJsonValue(value: string, label: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch (error: unknown) {
    throw new Error(`${label} is not valid JSON: ${readErrorMessage(error)}`);
  }
}

function lintFormSchemaValues(
  schema: unknown,
  uiSchema: unknown,
): FormSchemaLintResult {
  const schemaErrors = lintDefinitionSchema(schema);
  const uiSchemaErrors = lintUiSchema(
    uiSchema,
    readFieldKeySet(schema),
    readTableFieldKeySet(schema),
    readCaseTitlePartFieldKeySet(schema),
  );
  const errors = [...schemaErrors, ...uiSchemaErrors];

  return {
    errors,
    valid: errors.length === 0,
  };
}

function lintDefinitionSchema(schema: unknown): readonly string[] {
  if (!isRecord(schema)) {
    return ['schema must be an object'];
  }

  const versionErrors =
    schema.schemaVersion === 1 ? [] : ['schema.schemaVersion must be 1'];
  const fields = schema.fields;

  if (!Array.isArray(fields)) {
    return [...versionErrors, 'schema.fields must be an array'];
  }

  const tableFieldKeys = readTableFieldKeySet(schema);
  const scope: FieldReferenceScope = {
    columnKeys: null,
    scalarFieldKeys: readScalarFieldKeySet(schema),
    siblingTypes: readFieldTypeMap(fields),
    staticTextFieldKeys: readStaticTextFieldKeySet(schema),
    tableFieldKeys,
  };
  const fieldErrors = fields.flatMap((field, index) =>
    lintFieldDefinition(field, index, scope),
  );
  const duplicateErrors = readDuplicateFieldKeyErrors(fields);
  const dependencyErrors = lintFieldDependencyGraph(fields);
  const hiddenSourceErrors = lintHiddenDataSourceDependencies(fields);

  return [
    ...versionErrors,
    ...fieldErrors,
    ...duplicateErrors,
    ...dependencyErrors,
    ...hiddenSourceErrors,
  ];
}

function lintFieldDefinition(
  field: unknown,
  index: number,
  scope: FieldReferenceScope,
): readonly string[] {
  if (!isRecord(field)) {
    return [`schema.fields[${index}] must be an object`];
  }

  const path = `schema.fields[${index}]`;
  const type = field.type;
  const basicErrors = [
    ...lintFieldIdentity(field, path),
    ...lintOptionalString(field.visibleWhen, `${path}.visibleWhen`),
    ...lintOptionalString(field.requiredWhen, `${path}.requiredWhen`),
    ...lintOptionalString(
      field.requiredErrorMessage,
      `${path}.requiredErrorMessage`,
    ),
    ...lintOptionalString(field.readonlyWhen, `${path}.readonlyWhen`),
    ...lintFieldRequiredFlag(field, path),
    ...lintFieldHiddenFlag(field, path),
    ...lintFieldReadonlyFlag(field, path),
    ...lintFilterableFlag(field, path, 'top-level'),
    ...(isSupportedFieldType(type) ? [] : [`${path}.type is not supported`]),
    ...lintConditionTableReferences(field, path, scope.tableFieldKeys),
    ...lintConditionStaticTextReferences(
      field,
      path,
      scope.staticTextFieldKeys,
    ),
  ];

  if (!isSupportedFieldType(type)) {
    return basicErrors;
  }

  return [
    ...basicErrors,
    ...lintDisplayAsTarget(field, type, path),
    ...lintDateRuleTargets(field, type, path),
    ...lintSelectableMembersTarget(field, type, path),
    ...lintFieldTypeSpecifics(field, type, path, scope),
  ];
}

/**
 * `selectableMembers` is a member-field option; any other type (a table column
 * included, which is never a member field) must not carry it, or a limit the
 * designer set would be silently ignored.
 */
function lintSelectableMembersTarget(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  return type === 'member' ||
    !Object.prototype.hasOwnProperty.call(field, 'selectableMembers')
    ? []
    : [`${path}.selectableMembers 只能用在人員欄位`];
}

/**
 * A member field's `selectableMembers`: an object whose `sources` is a
 * non-empty list of `{ type }` objects of known types, each type once. An
 * unknown type is refused here even though the engine reads it as adding
 * nobody: a template must not be saved with a source this version cannot
 * read.
 */
function lintSelectableMembers(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'selectableMembers')) {
    return [];
  }

  const selectableMembers = field.selectableMembers;
  const sourcesPath = `${path}.selectableMembers.sources`;

  if (!isRecord(selectableMembers)) {
    return [`${path}.selectableMembers must be an object`];
  }

  const sources = selectableMembers.sources;

  if (!Array.isArray(sources) || sources.length === 0) {
    return [`${sourcesPath} must be a non-empty array`];
  }

  return sources.flatMap((source: unknown, index): readonly string[] => {
    const type = isRecord(source) ? source.type : undefined;

    if (!isMemberSelectableSourceType(type)) {
      return [
        `${sourcesPath}[${index}].type must be SELF, OWN_ORG_UNITS, MANAGED_ORG_UNITS or DIRECT_REPORTS`,
      ];
    }

    return sources
      .slice(0, index)
      .some(
        (earlier: unknown): boolean =>
          isRecord(earlier) && earlier.type === type,
      )
      ? [`${sourcesPath}[${index}].type ${type} is repeated`]
      : [];
  });
}

/**
 * `after` and `earliest` are date-field options and `noOverlap` a table
 * option; any other type must not carry them, or a rule the designer set would
 * be silently ignored.
 */
function lintDateRuleTargets(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  return [
    ...(DATE_FIELD_TYPES.has(type)
      ? []
      : ['after', 'earliest']
          .filter((key) => Object.prototype.hasOwnProperty.call(field, key))
          .map((key) => `${path}.${key} 只能用在日期欄位`)),
    ...(type === 'table' ||
    !Object.prototype.hasOwnProperty.call(field, 'noOverlap')
      ? []
      : [`${path}.noOverlap 只能用在表格欄位`]),
  ];
}

/**
 * `displayAs`, `pattern` and `patternErrorMessage` are text-field options;
 * every other type must not carry them, or a format the designer set would be
 * silently ignored.
 */
function lintDisplayAsTarget(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  return lintTextOnlyKeys(field, type, path, [
    'displayAs',
    'pattern',
    'patternErrorMessage',
  ]);
}

function lintTextOnlyKeys(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
  keys: readonly string[],
): readonly string[] {
  return TEXT_FIELD_TYPES.has(type)
    ? []
    : keys
        .filter((key) => Object.prototype.hasOwnProperty.call(field, key))
        .map((key) => `${path}.${key} 只能用在文字欄位`);
}

function lintFieldTypeSpecifics(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (TEXT_FIELD_TYPES.has(type)) {
    return lintTextField(field, path);
  }

  if (NUMBER_FIELD_TYPES.has(type)) {
    return lintNumberField(field, path);
  }

  if (DATE_FIELD_TYPES.has(type)) {
    return lintDateField(field, path, scope);
  }

  if (SELECT_FIELD_TYPES.has(type)) {
    return lintSelectField(field, type, path, scope);
  }

  if (type === 'boolean') {
    return lintBooleanField(field, path);
  }

  if (type === 'member') {
    return lintMemberField(field, path);
  }

  if (type === 'org_unit') {
    return lintOrgUnitField(field, path);
  }

  if (type === 'table') {
    return lintTableField(field, path, scope);
  }

  if (type === 'static_text') {
    return lintStaticTextField(field, path);
  }

  return lintFileUploadField(field, path);
}

function lintFieldIdentity(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return [
    ...lintRequiredString(field.fieldKey, `${path}.fieldKey`),
    ...lintRequiredString(field.label, `${path}.label`),
    ...lintOptionalString(field.description, `${path}.description`),
    ...lintOptionalString(field.placeholder, `${path}.placeholder`),
  ];
}

function lintFieldRequiredFlag(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return typeof field.required === 'boolean'
    ? []
    : [`${path}.required must be a boolean`];
}

/**
 * `hidden` is store-only: nobody sees the field, so nobody can fill a required
 * value in. Combining it with `required: true` would make the form impossible
 * to submit, hence the hard error. `visibleWhen` stays legal — `hidden` wins.
 */
function lintFieldHiddenFlag(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'hidden')) {
    return [];
  }

  if (typeof field.hidden !== 'boolean') {
    return [`${path}.hidden 必須是布林值`];
  }

  return field.hidden && field.required === true
    ? [`${path}.hidden 為 true 時不可同時設為必填（required）`]
    : [];
}

/**
 * `readonly` is always read-only: the applicant cannot change the value, so it
 * is replaced by `readonlyWhen`, not combined with it, and a required one needs
 * a `defaultValue` that is not empty (not missing, `null`, blank text or an
 * empty list, as `isFormDataValueEmpty` reads it) or nobody could fill it in
 * and the form could not be submitted. `requiredWhen` stays legal, as it does beside `hidden`.
 */
function lintFieldReadonlyFlag(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'readonly')) {
    return [];
  }

  if (typeof field.readonly !== 'boolean') {
    return [`${path}.readonly 必須是布林值`];
  }

  if (!field.readonly) {
    return [];
  }

  return [
    ...(field.readonlyWhen === undefined
      ? []
      : [`${path}.readonly 為 true 時不可同時設定條件唯讀（readonlyWhen）`]),
    ...(field.required === true && isFormDataValueEmpty(field.defaultValue)
      ? [
          `${path}.readonly 為 true 時不可同時設為必填（required），除非有預設值`,
        ]
      : []),
  ];
}

/**
 * `filterable` (ADR 25 §5.2): a boolean, and only on a type the approval list
 * can filter on. A top-level field also may not reuse a sort-time key as its
 * fieldKey, because a sort request would then be ambiguous. Table columns are
 * never sorted, so the key rule does not reach them.
 */
function lintFilterableFlag(
  field: Readonly<Record<string, unknown>>,
  path: string,
  placement: 'column' | 'top-level',
): readonly string[] {
  if (field.filterable === undefined) {
    return [];
  }

  if (typeof field.filterable !== 'boolean') {
    return [`${path}.filterable 必須是布林值`];
  }

  if (!field.filterable) {
    return [];
  }

  const type = field.type;

  // An unsupported type is already reported by the caller.
  if (!isSupportedFieldType(type)) {
    return [];
  }

  const typeErrors = isFilterableFieldType(type, placement)
    ? []
    : [
        placement === 'column'
          ? `${path}.filterable 不支援 ${type} 型別的表格欄位`
          : `${path}.filterable 不支援 ${type} 型別的欄位`,
      ];
  const keyErrors =
    placement === 'top-level' &&
    typeof field.fieldKey === 'string' &&
    isApprovalInstanceSortTimeField(field.fieldKey)
      ? [`${path}.fieldKey 為保留字（${field.fieldKey}），不可宣告為可篩選欄位`]
      : [];

  return [...typeErrors, ...keyErrors];
}

/**
 * Form-level conditions cannot address a cell: neither the frontend nor the
 * backend condition parser understands bracket paths, so referencing table
 * internals is rejected outright instead of relying on a parse failure
 * (ADR 16 §3.8). Referencing the table itself stays legal — that is what the
 * IS_FILLED / IS_EMPTY operators compile to.
 */
function lintConditionTableReferences(
  field: Readonly<Record<string, unknown>>,
  path: string,
  tableFieldKeys: ReadonlySet<string>,
): readonly string[] {
  if (!tableFieldKeys.size) {
    return [];
  }

  return CONDITION_FIELD_KEYS.flatMap((conditionKey) => {
    const expression = field[conditionKey];

    if (typeof expression !== 'string') {
      return [];
    }

    return [...tableFieldKeys]
      .filter((tableKey) => referencesTableInternals(expression, tableKey))
      .map(
        (tableKey) =>
          `${path}.${conditionKey} must not reference table field internals: ${tableKey}`,
      );
  });
}

/** A 文字標籤 holds no value, so no condition of the form can read one. */
function lintConditionStaticTextReferences(
  field: Readonly<Record<string, unknown>>,
  path: string,
  staticTextFieldKeys: ReadonlySet<string>,
): readonly string[] {
  return CONDITION_FIELD_KEYS.flatMap((conditionKey) => {
    const expression = field[conditionKey];

    return typeof expression === 'string'
      ? [...staticTextFieldKeys]
          .filter((fieldKey) => referencesFormField(expression, fieldKey))
          .map(
            (fieldKey) =>
              `${path}.${conditionKey} 不可引用文字標籤欄位（沒有值）：${fieldKey}`,
          )
      : [];
  });
}

/** Settings about a value, or about filling one in: none apply to `static_text`. */
const STATIC_TEXT_REFUSED_KEYS: readonly string[] = [
  'defaultValue',
  'description',
  'placeholder',
  'readonlyWhen',
  'requiredErrorMessage',
  'requiredWhen',
];

/**
 * A 文字標籤 only shows `text`. `visibleWhen` is the one rule it takes:
 * `hidden` would leave a field that neither shows nor stores anything.
 */
function lintStaticTextField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return [
    ...lintRequiredString(field.text, `${path}.text`),
    ...(typeof field.text === 'string' &&
    field.text.length > STATIC_TEXT_MAX_LENGTH
      ? [`${path}.text 最多 ${STATIC_TEXT_MAX_LENGTH} 個字元`]
      : []),
    ...['hidden', 'readonly', 'required']
      .filter((key) => field[key] === true)
      .map((key) => `${path}.${key} 不支援文字標籤欄位`),
    ...STATIC_TEXT_REFUSED_KEYS.filter(
      (key) => field[key] !== undefined && field[key] !== null,
    ).map((key) => `${path}.${key} 不支援文字標籤欄位`),
  ];
}

function lintTextField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  const minLengthErrors = lintOptionalInteger(
    field.minLength,
    `${path}.minLength`,
    0,
  );
  const maxLengthErrors = lintOptionalInteger(
    field.maxLength,
    `${path}.maxLength`,
    1,
  );
  const lengthRangeErrors =
    typeof field.minLength === 'number' &&
    typeof field.maxLength === 'number' &&
    field.minLength > field.maxLength
      ? [`${path}.minLength must be less than or equal to ${path}.maxLength`]
      : [];

  const displayAsErrors =
    Object.prototype.hasOwnProperty.call(field, 'displayAs') &&
    field.displayAs !== 'link'
      ? [`${path}.displayAs 只支援 "link"`]
      : [];

  return [
    ...minLengthErrors,
    ...maxLengthErrors,
    ...lengthRangeErrors,
    ...displayAsErrors,
    ...lintTextFieldPattern(field, path),
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) => typeof value === 'string' || value === null,
    ),
  ];
}

/**
 * The pattern is compiled on every submit, server side included, so it has to
 * compile now — a broken one would fail every value — and stay short enough to
 * read. The engine runs it on whatever a filler sends, so a pattern that
 * repeats a group is refused too: that is the shape whose backtracking can
 * grow exponentially with the value and stall the server (see
 * `hasRepeatedTextFieldPatternGroup`). What is left grows at most
 * polynomially with the value, with a degree that grows with the pattern, and
 * the engine bounds it with one time budget shared by every pattern of a
 * submit, resubmit or fill.
 */
function lintTextFieldPattern(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  const hasPattern = Object.prototype.hasOwnProperty.call(field, 'pattern');
  const hasMessage = Object.prototype.hasOwnProperty.call(
    field,
    'patternErrorMessage',
  );
  const patternErrors = !hasPattern
    ? []
    : typeof field.pattern !== 'string' || field.pattern.trim() === ''
      ? [`${path}.pattern must be a non-empty string`]
      : field.pattern.length > TEXT_FIELD_PATTERN_MAX_LENGTH
        ? [
            `${path}.pattern must be at most ${TEXT_FIELD_PATTERN_MAX_LENGTH} characters`,
          ]
        : compileTextFieldPattern(field.pattern) === null
          ? [`${path}.pattern is not a valid regular expression`]
          : hasRepeatedTextFieldPatternGroup(field.pattern)
            ? [
                `${path}.pattern must not repeat a group, which can stall the server`,
              ]
            : [];
  const messageErrors = !hasMessage
    ? []
    : !hasPattern
      ? [`${path}.patternErrorMessage requires ${path}.pattern`]
      : typeof field.patternErrorMessage !== 'string'
        ? [`${path}.patternErrorMessage must be a string`]
        : field.patternErrorMessage.length >
            TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH
          ? [
              `${path}.patternErrorMessage must be at most ${TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH} characters`,
            ]
          : [];

  return [...patternErrors, ...messageErrors];
}

function lintNumberField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  const minimumErrors = lintOptionalNumber(field.minimum, `${path}.minimum`);
  const maximumErrors = lintOptionalNumber(field.maximum, `${path}.maximum`);
  const rangeErrors =
    typeof field.minimum === 'number' &&
    typeof field.maximum === 'number' &&
    field.minimum > field.maximum
      ? [`${path}.minimum must be less than or equal to ${path}.maximum`]
      : [];

  return [
    ...minimumErrors,
    ...maximumErrors,
    ...rangeErrors,
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) => typeof value === 'number' || value === null,
    ),
  ];
}

function lintDateField(
  field: Readonly<Record<string, unknown>>,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  return [
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) => typeof value === 'string' || value === null,
    ),
    ...lintDateAfter(field, path, scope),
    ...lintDateEarliest(field, path),
  ];
}

/** `errorMessage` of the date rules: a string no longer than a pattern's. */
function lintDateRuleErrorMessage(
  rule: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return typeof rule.errorMessage === 'undefined'
    ? []
    : typeof rule.errorMessage !== 'string'
      ? [`${path}.errorMessage must be a string`]
      : rule.errorMessage.length > TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH
        ? [
            `${path}.errorMessage must be at most ${TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH} characters`,
          ]
        : [];
}

/**
 * `after` names another date field of the same level (a top-level field, or a
 * column of the same table) of the same type, never the field itself. The
 * reason a missing target is an error and not a no-op: a renamed or removed
 * field would otherwise leave the rule checking nothing, silently.
 */
function lintDateAfter(
  field: Readonly<Record<string, unknown>>,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'after')) {
    return [];
  }

  const after = field.after;
  const afterPath = `${path}.after`;

  if (!isRecord(after)) {
    return [`${afterPath} must be an object`];
  }

  const target = after.fieldKey;
  const flagErrors =
    typeof after.allowEqual === 'undefined' ||
    typeof after.allowEqual === 'boolean'
      ? []
      : [`${afterPath}.allowEqual must be a boolean`];
  const messageErrors = lintDateRuleErrorMessage(after, afterPath);

  if (typeof target !== 'string' || target.trim() === '') {
    return [
      `${afterPath}.fieldKey must be a non-empty string`,
      ...flagErrors,
      ...messageErrors,
    ];
  }

  const targetErrors =
    target === field.fieldKey
      ? [`${afterPath}.fieldKey must not be the field itself`]
      : !scope.siblingTypes.has(target)
        ? [
            `${afterPath}.fieldKey refers to a ${
              scope.columnKeys === null ? 'field' : 'column'
            } that does not exist: ${target}`,
          ]
        : scope.siblingTypes.get(target) !== field.type
          ? [
              `${afterPath}.fieldKey must refer to a ${String(field.type)} ${
                scope.columnKeys === null ? 'field' : 'column'
              }: ${target}`,
            ]
          : [];

  return [...targetErrors, ...flagErrors, ...messageErrors];
}

/**
 * `earliest` is a span back from today: whole numbers of months and days,
 * at least one of them above zero (a span of nothing would only say "not in
 * the past", which is not what the settings read as), and not past a hundred
 * years (1200 months, 36500 days) — a span no calendar can name has no
 * limit to check.
 */
function lintDateEarliest(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'earliest')) {
    return [];
  }

  const earliest = field.earliest;
  const earliestPath = `${path}.earliest`;

  if (!isRecord(earliest)) {
    return [`${earliestPath} must be an object`];
  }

  const spanErrors = [
    ...lintOptionalInteger(
      earliest.monthsAgo,
      `${earliestPath}.monthsAgo`,
      0,
      FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
    ),
    ...lintOptionalInteger(
      earliest.daysAgo,
      `${earliestPath}.daysAgo`,
      0,
      FORM_DATE_EARLIEST_MAX_DAYS_AGO,
    ),
  ];
  const isEmptySpan =
    (earliest.monthsAgo ?? 0) === 0 && (earliest.daysAgo ?? 0) === 0;

  return [
    ...spanErrors,
    ...(spanErrors.length === 0 && isEmptySpan
      ? [
          `${earliestPath} must set monthsAgo or daysAgo to a number greater than 0`,
        ]
      : []),
    ...lintDateRuleErrorMessage(earliest, earliestPath),
  ];
}

function lintSelectField(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  const sourceErrors = lintOptionSource(field, type, path, scope);
  const hasDataSource = Object.prototype.hasOwnProperty.call(
    field,
    'dataSource',
  );

  return [
    ...sourceErrors,
    ...(hasDataSource
      ? lintDynamicDefaultValue(field, type, path)
      : lintSelectDefaultValue(field, type, path)),
  ];
}

function lintOptionSource(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  const hasOptions = Object.prototype.hasOwnProperty.call(field, 'options');
  const hasDataSource = Object.prototype.hasOwnProperty.call(
    field,
    'dataSource',
  );
  const sourceCount = Number(hasOptions) + Number(hasDataSource);
  const sourceShapeErrors =
    sourceCount === 1
      ? []
      : [`${path} must contain exactly one of options or dataSource`];
  const modeErrors = lintOptionMode(field, type, path);

  if (sourceCount !== 1) {
    return [...sourceShapeErrors, ...modeErrors];
  }

  if (hasOptions) {
    return [
      ...sourceShapeErrors,
      ...modeErrors,
      ...lintFieldOptions(field.options, `${path}.options`),
    ];
  }

  return [
    ...sourceShapeErrors,
    ...modeErrors,
    ...lintDataSourceReference(field.dataSource, `${path}.dataSource`, scope),
  ];
}

function lintOptionMode(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  const hasMode = Object.prototype.hasOwnProperty.call(field, 'mode');

  if (type === 'radio' || type === 'checkbox') {
    return hasMode
      ? [`${path}.mode is not supported for ${type}; mode is fixed`]
      : [];
  }

  if (!hasMode || typeof field.mode === 'undefined') {
    return [];
  }

  return field.mode === 'single' || field.mode === 'multiple'
    ? []
    : [`${path}.mode must be single or multiple`];
}

function lintDataSourceReference(
  value: unknown,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (!isRecord(value)) {
    return [`${path} must be an object`];
  }

  const referenceErrors = [
    ...lintRequiredString(value.key, `${path}.key`),
    ...lintRequiredInteger(value.version, `${path}.version`, 1),
  ];
  const bindings = value.bindings;

  if (!Array.isArray(bindings)) {
    return [...referenceErrors, `${path}.bindings must be an array`];
  }

  const bindingErrors = bindings.flatMap((binding, index) =>
    lintDataSourceBinding(binding, `${path}.bindings[${index}]`, scope),
  );
  const parameters = bindings
    .filter(isRecord)
    .map((binding) => binding.parameter)
    .filter((parameter): parameter is string => typeof parameter === 'string');
  const duplicateParameters = [
    ...new Set(
      parameters.filter(
        (parameter, index, allParameters) =>
          allParameters.indexOf(parameter) !== index,
      ),
    ),
  ];

  return [
    ...referenceErrors,
    ...bindingErrors,
    ...duplicateParameters.map(
      (parameter) => `${path}.bindings.parameter is duplicated: ${parameter}`,
    ),
  ];
}

function lintDataSourceBinding(
  value: unknown,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (!isRecord(value)) {
    return [`${path} must be an object`];
  }

  const errors = lintRequiredString(value.parameter, `${path}.parameter`);
  const from = value.from;

  if (!isRecord(from)) {
    return [...errors, `${path}.from must be an object`];
  }

  if (from.kind === 'FIELD') {
    return [
      ...errors,
      ...lintRequiredString(from.fieldKey, `${path}.from.fieldKey`),
      ...lintFieldBindingTarget(from.fieldKey, `${path}.from.fieldKey`, scope),
    ];
  }

  if (from.kind === 'CONSTANT') {
    return [...errors, ...lintConstantValue(from.value, `${path}.from.value`)];
  }

  if (from.kind === 'ROW_FIELD') {
    const columnKeys = scope.columnKeys;

    if (!columnKeys) {
      return [
        ...errors,
        `${path}.from.kind ROW_FIELD is only supported inside a table column`,
      ];
    }

    return [
      ...errors,
      ...lintRequiredString(from.columnKey, `${path}.from.columnKey`),
      ...(typeof from.columnKey === 'string' && !columnKeys.has(from.columnKey)
        ? [`${path}.from.columnKey does not match a table column`]
        : []),
    ];
  }

  // Only the shape here: a draft with a half-written expression must still
  // save. Its cel-v2 lint (roots, functions, field types, the parameter's
  // type) needs the DataSource descriptor and runs with the registry check at
  // publish (`FormDataSourceService.lintDefinitionSchemaEnvironment`).
  if (from.kind === 'EXPRESSION') {
    // A blank expression is a draft the designer has not written yet; the
    // publish lint refuses it (`EXPR_PARSE_FAILED`).
    return [
      ...errors,
      ...(typeof from.expression === 'string'
        ? []
        : [`${path}.from.expression must be a string`]),
      ...(typeof from.expression === 'string' &&
      from.expression.trim().length > MAX_EXPRESSION_BINDING_LENGTH
        ? [
            `${path}.from.expression must be ${MAX_EXPRESSION_BINDING_LENGTH} characters or fewer`,
          ]
        : []),
    ];
  }

  return [
    ...errors,
    `${path}.from.kind must be FIELD, CONSTANT, ROW_FIELD, or EXPRESSION`,
  ];
}

function lintFieldBindingTarget(
  fieldKey: unknown,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (typeof fieldKey !== 'string') {
    return [];
  }

  // A table value is a list of rows, so it can never stand in for a scalar
  // data source parameter — and cross-row references have no single-value
  // semantics in V1 (ADR 16 §3.4).
  if (scope.tableFieldKeys.has(fieldKey)) {
    return [`${path} must not reference a table field`];
  }

  if (scope.staticTextFieldKeys.has(fieldKey)) {
    return [`${path} must not reference a static_text field`];
  }

  return scope.scalarFieldKeys.has(fieldKey)
    ? []
    : [`${path} does not match a schema field`];
}

function lintConstantValue(value: unknown, path: string): readonly string[] {
  return value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
    ? []
    : [`${path} must be a primitive constant`];
}

/**
 * A dynamic data source may carry a default value only when its value cannot
 * change per filler or per row. FIELD, ROW_FIELD and EXPRESSION bindings make
 * the option set depend on other values, so a fixed default could go stale.
 * CONSTANT bindings and bindings-free sources are fixed and may use a default.
 */
function lintDynamicDefaultValue(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  if (typeof field.defaultValue === 'undefined') {
    return [];
  }

  const hasDependentBinding = readBindingSources(field).some(
    (from) => from.kind !== 'CONSTANT',
  );

  return hasDependentBinding
    ? [
        `${path}.defaultValue is not allowed when the dynamic data source depends on other values (FIELD, ROW_FIELD or EXPRESSION binding)`,
      ]
    : lintSelectDefaultValue(field, type, path);
}

function lintBooleanField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return lintOptionalDefaultValue(
    field.defaultValue,
    path,
    (value) => typeof value === 'boolean' || value === null,
  );
}

function lintMemberField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  const multipleErrors =
    typeof field.multiple === 'undefined' || typeof field.multiple === 'boolean'
      ? []
      : [`${path}.multiple must be a boolean`];

  return [
    ...multipleErrors,
    ...lintSelectableMembers(field, path),
    // Submit rejects blank member ids, so a default of `''` / `['']` would make
    // every untouched form unsubmittable.
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) =>
        value === null || isFormMemberValue(value, field.multiple === true),
    ),
  ];
}

function lintOrgUnitField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return [
    // One field holds one organization unit id: `FORM_ORG_UNIT_MANAGER` reads
    // a single value. `multiple: false` is what an editor writes for "off".
    ...(field.multiple === true
      ? [`${path}.multiple is not supported for org_unit fields`]
      : []),
    // Submit refuses anything that is not a unit id (a uuid), so a default
    // that is not one would make every untouched form unsubmittable.
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) => value === null || isSubmittableOrgUnitValue(value),
    ),
  ];
}

function lintTableField(
  field: Readonly<Record<string, unknown>>,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  const structureErrors = [
    ...lintIdentifierKey(field.fieldKey, `${path}.fieldKey`),
    ...lintOptionalString(field.addRowLabel, `${path}.addRowLabel`),
    ...lintTableRowBounds(field, path),
    ...(Object.prototype.hasOwnProperty.call(field, 'defaultValue')
      ? [`${path}.defaultValue is not supported for table fields`]
      : []),
  ];
  const columns = field.columns;

  if (!Array.isArray(columns) || columns.length === 0) {
    return [
      ...structureErrors,
      `${path}.columns must contain at least one column`,
      // Reported with the column error, so one publish shows both; whether a
      // key names a column waits until there are columns to name.
      ...lintTableMasterDetail(field, path, null),
      ...lintTableNoOverlap(field, path, null),
    ];
  }

  const columnKeys = columns
    .filter(isRecord)
    .map((column) => column.fieldKey)
    .filter((columnKey): columnKey is string => typeof columnKey === 'string');
  const columnScope: FieldReferenceScope = {
    ...scope,
    columnKeys: new Set(columnKeys),
    siblingTypes: readFieldTypeMap(columns),
  };
  const duplicatedColumnKeys = [
    ...new Set(
      columnKeys.filter(
        (columnKey, index) => columnKeys.indexOf(columnKey) !== index,
      ),
    ),
  ];

  return [
    ...structureErrors,
    ...columns.flatMap((column, index) =>
      lintTableColumn(column, `${path}.columns[${index}]`, columnScope),
    ),
    ...duplicatedColumnKeys.map(
      (columnKey) => `${path}.columns fieldKey is duplicated: ${columnKey}`,
    ),
    ...lintTableMasterDetail(field, path, new Set(columnKeys)),
    ...lintTableNoOverlap(field, path, readFieldTypeMap(columns)),
  ];
}

/**
 * `noOverlap` names columns of the table: a start and an end of one date type,
 * and any number of distinct group columns that are neither. `columnTypes` is
 * `null` when the table has no usable columns to check against.
 */
function lintTableNoOverlap(
  field: Readonly<Record<string, unknown>>,
  path: string,
  columnTypes: ReadonlyMap<string, unknown> | null,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'noOverlap')) {
    return [];
  }

  const noOverlap = field.noOverlap;
  const rulePath = `${path}.noOverlap`;

  if (!isRecord(noOverlap)) {
    return [`${rulePath} must be an object`];
  }

  const { endColumnKey, groupColumnKeys, startColumnKey } = noOverlap;
  const groupPath = `${rulePath}.groupColumnKeys`;
  const messageErrors = lintDateRuleErrorMessage(noOverlap, rulePath);
  const readColumnErrors = (
    key: unknown,
    keyPath: string,
  ): readonly string[] =>
    typeof key !== 'string' || key.trim() === ''
      ? [`${keyPath} must be a non-empty string`]
      : columnTypes === null
        ? []
        : !columnTypes.has(key)
          ? [`${keyPath} refers to a column that does not exist: ${key}`]
          : [];
  const rangeErrors = [
    ...readColumnErrors(startColumnKey, `${rulePath}.startColumnKey`),
    ...readColumnErrors(endColumnKey, `${rulePath}.endColumnKey`),
  ];
  const startType =
    typeof startColumnKey === 'string'
      ? columnTypes?.get(startColumnKey)
      : undefined;
  const endType =
    typeof endColumnKey === 'string'
      ? columnTypes?.get(endColumnKey)
      : undefined;
  const typeErrors =
    rangeErrors.length > 0 || columnTypes === null
      ? []
      : startColumnKey === endColumnKey
        ? [`${rulePath}.endColumnKey must differ from startColumnKey`]
        : !isFormDateRuleFieldType(startType)
          ? [
              `${rulePath}.startColumnKey must refer to a date or datetime column`,
            ]
          : endType !== startType
            ? [
                `${rulePath}.endColumnKey must refer to a ${startType} column, the same type as startColumnKey`,
              ]
            : [];

  if (!Array.isArray(groupColumnKeys)) {
    return [
      `${groupPath} must be an array of column keys`,
      ...rangeErrors,
      ...typeErrors,
      ...messageErrors,
    ];
  }

  const groupErrors = groupColumnKeys.flatMap(
    (columnKey, index): readonly string[] => {
      const keyPath = `${groupPath}[${index}]`;

      if (typeof columnKey !== 'string' || columnKey.trim() === '') {
        return [`${keyPath} must be a non-empty string`];
      }

      return columnTypes !== null && !columnTypes.has(columnKey)
        ? [`${keyPath} refers to a column that does not exist: ${columnKey}`]
        : columnKey === startColumnKey || columnKey === endColumnKey
          ? [`${keyPath} must not be the start or end column: ${columnKey}`]
          : groupColumnKeys.indexOf(columnKey) !== index
            ? [`${keyPath} is duplicated: ${columnKey}`]
            : [];
    },
  );

  return [...rangeErrors, ...typeErrors, ...groupErrors, ...messageErrors];
}

/**
 * `masterDetail` is optional. When set, its summary columns must name the
 * table's own columns: a renamed or removed column would otherwise leave the
 * row list showing nothing for it, so the error names the missing key.
 * `columnKeys` is `null` when the table has no usable columns to check against.
 */
function lintTableMasterDetail(
  field: Readonly<Record<string, unknown>>,
  path: string,
  columnKeys: ReadonlySet<string> | null,
): readonly string[] {
  if (!Object.prototype.hasOwnProperty.call(field, 'masterDetail')) {
    return [];
  }

  const masterDetail = field.masterDetail;
  const masterDetailPath = `${path}.masterDetail`;

  if (!isRecord(masterDetail)) {
    return [`${masterDetailPath} must be an object`];
  }

  const summaryColumnKeys = masterDetail.summaryColumnKeys;
  const summaryPath = `${masterDetailPath}.summaryColumnKeys`;

  if (!Array.isArray(summaryColumnKeys)) {
    return [`${summaryPath} must be an array of column keys`];
  }

  if (summaryColumnKeys.length === 0) {
    return [`${summaryPath} must contain at least one column key`];
  }

  const nonStringErrors = summaryColumnKeys.flatMap((columnKey, index) =>
    typeof columnKey === 'string'
      ? []
      : [`${summaryPath}[${index}] must be a string`],
  );
  const stringKeys = summaryColumnKeys.filter(
    (columnKey): columnKey is string => typeof columnKey === 'string',
  );
  const missingErrors = [...new Set(stringKeys)]
    .filter((columnKey) => columnKeys !== null && !columnKeys.has(columnKey))
    .map(
      (columnKey) =>
        `${summaryPath} refers to a column that does not exist: ${columnKey}`,
    );
  const duplicatedErrors = [
    ...new Set(
      stringKeys.filter(
        (columnKey, index) => stringKeys.indexOf(columnKey) !== index,
      ),
    ),
  ].map((columnKey) => `${summaryPath} is duplicated: ${columnKey}`);

  return [...nonStringErrors, ...missingErrors, ...duplicatedErrors];
}

function lintTableRowBounds(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  const minRowsErrors = lintOptionalInteger(
    field.minRows,
    `${path}.minRows`,
    0,
  );
  const maxRowsErrors = lintOptionalInteger(
    field.maxRows,
    `${path}.maxRows`,
    1,
  );
  const ceilingErrors =
    typeof field.maxRows === 'number' && field.maxRows > FORM_TABLE_MAX_ROWS
      ? [`${path}.maxRows must be less than or equal to ${FORM_TABLE_MAX_ROWS}`]
      : [];
  const rangeErrors =
    typeof field.minRows === 'number' &&
    typeof field.maxRows === 'number' &&
    field.minRows > field.maxRows
      ? [`${path}.minRows must be less than or equal to ${path}.maxRows`]
      : [];
  const implicitCeilingErrors =
    typeof field.minRows === 'number' &&
    typeof field.maxRows === 'undefined' &&
    field.minRows > FORM_TABLE_MAX_ROWS
      ? [`${path}.minRows must be less than or equal to ${FORM_TABLE_MAX_ROWS}`]
      : [];

  return [
    ...minRowsErrors,
    ...maxRowsErrors,
    ...ceilingErrors,
    ...rangeErrors,
    ...implicitCeilingErrors,
  ];
}

function lintTableColumn(
  column: unknown,
  path: string,
  scope: FieldReferenceScope,
): readonly string[] {
  if (!isRecord(column)) {
    return [`${path} must be an object`];
  }

  const type = column.type;
  const basicErrors = [
    ...lintFieldIdentity(column, path),
    ...lintIdentifierKey(column.fieldKey, `${path}.fieldKey`),
    ...CONDITION_FIELD_KEYS.filter((conditionKey) =>
      Object.prototype.hasOwnProperty.call(column, conditionKey),
    ).map(
      (conditionKey) =>
        `${path}.${conditionKey} is not supported for table columns`,
    ),
    ...lintFieldRequiredFlag(column, path),
    ...lintFilterableFlag(column, path, 'column'),
    ...(Object.prototype.hasOwnProperty.call(column, 'hidden')
      ? [`${path}.hidden 不支援表格欄位`]
      : []),
    ...(Object.prototype.hasOwnProperty.call(column, 'readonly')
      ? [`${path}.readonly 不支援表格欄位`]
      : []),
    ...(Object.prototype.hasOwnProperty.call(column, 'displayAs')
      ? [`${path}.displayAs 不支援表格欄位`]
      : []),
    ...lintTableColumnType(type, path),
  ];

  if (!isSupportedFieldType(type) || !isTableColumnFieldType(type)) {
    return basicErrors;
  }

  return [
    ...basicErrors,
    ...lintTextOnlyKeys(column, type, path, ['pattern', 'patternErrorMessage']),
    ...lintDateRuleTargets(column, type, path),
    ...lintSelectableMembersTarget(column, type, path),
    ...lintFieldTypeSpecifics(column, type, path, scope),
  ];
}

function lintTableColumnType(type: unknown, path: string): readonly string[] {
  if (type === 'table') {
    return [`${path}.type must not be a nested table`];
  }

  if (!isSupportedFieldType(type)) {
    return [`${path}.type is not supported`];
  }

  return isTableColumnFieldType(type)
    ? []
    : [`${path}.type is not supported for a table column`];
}

function lintIdentifierKey(value: unknown, path: string): readonly string[] {
  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  return isFormIdentifierKey(value)
    ? []
    : [`${path} must match /^[A-Za-z_][A-Za-z0-9_]*$/`];
}

function lintFileUploadField(
  field: Readonly<Record<string, unknown>>,
  path: string,
): readonly string[] {
  return [
    ...lintOptionalInteger(field.maxFiles, `${path}.maxFiles`, 1),
    ...lintOptionalStringArray(
      field.acceptedMimeTypes,
      `${path}.acceptedMimeTypes`,
    ),
    ...lintOptionalDefaultValue(
      field.defaultValue,
      path,
      (value) => isStringArray(value) || value === null,
    ),
  ];
}

function lintFieldOptions(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [`${path} must contain at least one option`];
  }

  const optionErrors = value.flatMap((option, index) =>
    lintFieldOption(option, `${path}[${index}]`),
  );
  const duplicatedValues = value
    .filter(isRecord)
    .map((option) => option.value)
    .filter(
      (optionValue): optionValue is string => typeof optionValue === 'string',
    )
    .filter(
      (optionValue, index, values) => values.indexOf(optionValue) !== index,
    );

  return [
    ...optionErrors,
    ...[...new Set(duplicatedValues)].map(
      (optionValue) => `${path}.value is duplicated: ${optionValue}`,
    ),
  ];
}

function lintFieldOption(option: unknown, path: string): readonly string[] {
  if (!isRecord(option)) {
    return [`${path} must be an object`];
  }

  return [
    ...lintRequiredString(option.label, `${path}.label`),
    ...lintRequiredString(option.value, `${path}.value`),
  ];
}

function lintSelectDefaultValue(
  field: Readonly<Record<string, unknown>>,
  type: FormFieldDefinition['type'],
  path: string,
): readonly string[] {
  const value = field.defaultValue;

  if (typeof value === 'undefined') {
    return [];
  }

  const isMultiple =
    type === 'checkbox' ||
    ((type === 'select' || type === 'autocomplete') &&
      field.mode === 'multiple');

  if (isMultiple) {
    return isStringArray(value) || value === null
      ? []
      : [`${path}.defaultValue must be an array of strings or null`];
  }

  return typeof value === 'string' || value === null
    ? []
    : [`${path}.defaultValue must be a string or null`];
}

function lintOptionalDefaultValue(
  value: unknown,
  path: string,
  predicate: (value: unknown) => boolean,
): readonly string[] {
  if (typeof value === 'undefined' || predicate(value)) {
    return [];
  }

  return [`${path}.defaultValue has invalid type for field type`];
}

function lintUiSchema(
  uiSchema: unknown,
  fieldKeys: ReadonlySet<string>,
  tableFieldKeys: ReadonlySet<string>,
  caseTitlePartFieldKeys: ReadonlySet<string>,
): readonly string[] {
  if (!isRecord(uiSchema)) {
    return ['uiSchema must be an object'];
  }

  const versionErrors =
    uiSchema.schemaVersion === 1 ? [] : ['uiSchema.schemaVersion must be 1'];
  const layout = uiSchema.layout;

  if (!Array.isArray(layout)) {
    return [...versionErrors, 'uiSchema.layout must be an array'];
  }

  return [
    ...versionErrors,
    ...layout.flatMap((item, index) =>
      lintLayoutItem(item, index, fieldKeys, tableFieldKeys),
    ),
    ...lintCaseTitleFieldKeys(
      uiSchema.caseTitleFieldKeys,
      fieldKeys,
      caseTitlePartFieldKeys,
    ),
  ];
}

function lintCaseTitleFieldKeys(
  value: unknown,
  fieldKeys: ReadonlySet<string>,
  caseTitlePartFieldKeys: ReadonlySet<string>,
): readonly string[] {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    return ['uiSchema.caseTitleFieldKeys must be an array of field keys'];
  }

  return value.flatMap((key: unknown, index): readonly string[] => {
    const path = `uiSchema.caseTitleFieldKeys[${index}]`;

    if (typeof key !== 'string' || !fieldKeys.has(key)) {
      return [`${path} does not match a schema field`];
    }

    if (value.indexOf(key) !== index) {
      return [`${path} is duplicated: ${key}`];
    }

    return caseTitlePartFieldKeys.has(key)
      ? []
      : [
          `${path} names a field that cannot be part of a case title (hidden, table, member, org unit, attachment, date-time or boolean): ${key}`,
        ];
  });
}

/** Read off an unchecked schema: only `type` and `hidden` decide. */
function readCaseTitlePartFieldKeySet(schema: unknown): ReadonlySet<string> {
  const fields =
    isRecord(schema) && Array.isArray(schema.fields) ? schema.fields : [];

  return new Set(
    fields.flatMap((field: unknown): readonly string[] =>
      isRecord(field) &&
      typeof field.fieldKey === 'string' &&
      isCaseTitlePartField(field as unknown as FormFieldDefinition)
        ? [field.fieldKey]
        : [],
    ),
  );
}

function lintLayoutItem(
  item: unknown,
  index: number,
  fieldKeys: ReadonlySet<string>,
  tableFieldKeys: ReadonlySet<string>,
): readonly string[] {
  if (!isRecord(item)) {
    return [`uiSchema.layout[${index}] must be an object`];
  }

  const fieldKey = item.fieldKey;
  const width = item.width;

  return [
    ...lintRequiredString(fieldKey, `uiSchema.layout[${index}].fieldKey`),
    ...(typeof fieldKey === 'string' && !fieldKeys.has(fieldKey)
      ? [`uiSchema.layout[${index}].fieldKey does not match a schema field`]
      : []),
    ...(isUiWidth(width)
      ? []
      : [`uiSchema.layout[${index}].width must be FULL, HALF, or THIRD`]),
    ...(typeof fieldKey === 'string' &&
    tableFieldKeys.has(fieldKey) &&
    width !== 'FULL'
      ? [`uiSchema.layout[${index}].width must be FULL for table fields`]
      : []),
  ];
}

function readDuplicateFieldKeyErrors(
  fields: readonly unknown[],
): readonly string[] {
  const keys = fields
    .filter(isRecord)
    .map((field) => field.fieldKey)
    .filter((fieldKey): fieldKey is string => typeof fieldKey === 'string');
  const duplicated = keys.filter((key, index) => keys.indexOf(key) !== index);
  const uniqueDuplicated = [...new Set(duplicated)];

  return uniqueDuplicated.map(
    (key) => `schema.fields fieldKey is duplicated: ${key}`,
  );
}

/**
 * Two layers in one graph (ADR 16 §3.4): top-level fields joined by `FIELD`
 * bindings, and each table's columns joined by `ROW_FIELD` bindings plus their
 * `FIELD` edges up to the top level. Node ids are prefixed so a top-level key
 * that happens to contain a dot cannot collide with a column node.
 */
function lintFieldDependencyGraph(
  fields: readonly unknown[],
): readonly string[] {
  const dependencies = new Map<string, readonly string[]>(
    fields.filter(isRecord).flatMap(readFieldDependencyEntries),
  );
  const cycles = [...dependencies.keys()]
    .map((node) => findDependencyCycle(node, dependencies, []))
    .filter((cycle): cycle is readonly string[] => Boolean(cycle))
    .map((cycle) => cycle.map(readDependencyNodeLabel).join(' -> '));
  const uniqueCycles = [...new Set(cycles)];

  return uniqueCycles.map(
    (cycle) => `schema.fields dependency cycle: ${cycle}`,
  );
}

/**
 * A hidden field is never rendered, so the client DataSource gate (which only
 * sees rendered fields) cannot wait on or resolve it; the server still does,
 * and a failure there would leave a resubmitter with no field to fix. A hidden
 * field may therefore only depend on other hidden fields (or nothing).
 */
function lintHiddenDataSourceDependencies(
  fields: readonly unknown[],
): readonly string[] {
  const records = fields.filter(isRecord);
  const visibleKeys = new Set(
    records
      .filter((field) => field.hidden !== true)
      .map((field) => field.fieldKey)
      .filter((fieldKey): fieldKey is string => typeof fieldKey === 'string'),
  );
  const message = (path: string, dependencyKey: string): string =>
    `${path}.dataSource 所屬欄位為 hidden，只能綁定同為 hidden 的欄位，不可綁定顯示中的欄位：${dependencyKey}`;
  const readVisibleDependencies = (
    owner: Readonly<Record<string, unknown>>,
  ): readonly string[] =>
    readBindingSources(owner)
      .flatMap(readTopLevelBindingDependencies)
      .filter(
        (dependencyKey): dependencyKey is string =>
          typeof dependencyKey === 'string' && visibleKeys.has(dependencyKey),
      );

  return fields.flatMap((field, index) => {
    if (!isRecord(field) || field.hidden !== true) {
      return [];
    }

    const path = `schema.fields[${index}]`;
    const columns =
      field.type === 'table' && Array.isArray(field.columns)
        ? field.columns
        : [];

    return [
      ...readVisibleDependencies(field).map((key) => message(path, key)),
      ...columns.flatMap((column, columnIndex) =>
        isRecord(column)
          ? readVisibleDependencies(column).map((key) =>
              message(`${path}.columns[${columnIndex}]`, key),
            )
          : [],
      ),
    ];
  });
}

function readFieldDependencyEntries(
  field: Readonly<Record<string, unknown>>,
): readonly (readonly [string, readonly string[]])[] {
  if (typeof field.fieldKey !== 'string') {
    return [];
  }

  const fieldKey = field.fieldKey;

  if (field.type === 'table') {
    return Array.isArray(field.columns)
      ? field.columns
          .filter(isRecord)
          .filter((column) => typeof column.fieldKey === 'string')
          .map(
            (column) =>
              [
                `col:${fieldKey}.${String(column.fieldKey)}`,
                readBindingSources(column).flatMap((from) =>
                  readColumnDependencyNode(from, fieldKey),
                ),
              ] as const,
          )
      : [];
  }

  return [
    [
      `top:${fieldKey}`,
      readBindingSources(field)
        .flatMap(readTopLevelBindingDependencies)
        .map((dependencyKey) => `top:${dependencyKey}`),
    ],
  ];
}

/**
 * The top-level fields a binding reads: a `FIELD`'s key, or every `form.<key>`
 * an `EXPRESSION` reads, from its AST (ADR 22 §3.7). The lint refuses dynamic
 * access, so this is the whole dependency set; an expression that does not
 * parse adds no edge here and is refused by the publish lint instead.
 */
function readTopLevelBindingDependencies(
  from: Readonly<Record<string, unknown>>,
): readonly string[] {
  if (from.kind === 'FIELD') {
    return typeof from.fieldKey === 'string' ? [from.fieldKey] : [];
  }

  if (from.kind === 'EXPRESSION' && typeof from.expression === 'string') {
    return (
      readExpressionBindingDependencies(from.expression)?.formFieldKeys ?? []
    );
  }

  return [];
}

function readColumnDependencyNode(
  from: Readonly<Record<string, unknown>>,
  tableKey: string,
): readonly string[] {
  if (from.kind === 'FIELD' && typeof from.fieldKey === 'string') {
    return [`top:${from.fieldKey}`];
  }

  if (from.kind === 'ROW_FIELD' && typeof from.columnKey === 'string') {
    return [`col:${tableKey}.${from.columnKey}`];
  }

  if (from.kind === 'EXPRESSION' && typeof from.expression === 'string') {
    const dependencies = readExpressionBindingDependencies(from.expression);

    return dependencies
      ? [
          ...dependencies.formFieldKeys.map((key) => `top:${key}`),
          ...dependencies.rowColumnKeys.map((key) => `col:${tableKey}.${key}`),
        ]
      : [];
  }

  return [];
}

function readBindingSources(
  field: Readonly<Record<string, unknown>>,
): readonly Readonly<Record<string, unknown>>[] {
  return isRecord(field.dataSource) && Array.isArray(field.dataSource.bindings)
    ? field.dataSource.bindings
        .filter(isRecord)
        .map((binding) => binding.from)
        .filter(isRecord)
    : [];
}

function readDependencyNodeLabel(node: string): string {
  return node.replace(/^(?:top|col):/u, '');
}

function findDependencyCycle(
  fieldKey: string,
  dependencies: ReadonlyMap<string, readonly string[]>,
  path: readonly string[],
): readonly string[] | null {
  const cycleStart = path.indexOf(fieldKey);

  if (cycleStart >= 0) {
    return [...path.slice(cycleStart), fieldKey];
  }

  const nextPath = [...path, fieldKey];
  const nextFields = dependencies.get(fieldKey) ?? [];

  for (const nextField of nextFields) {
    const cycle = findDependencyCycle(nextField, dependencies, nextPath);

    if (cycle) {
      return cycle;
    }
  }

  return null;
}

function readFieldKeySet(schema: unknown): ReadonlySet<string> {
  return readFieldKeySetBy(schema, () => true);
}

function readStaticTextFieldKeySet(schema: unknown): ReadonlySet<string> {
  return readFieldKeySetBy(schema, (field) => field.type === 'static_text');
}

function readTableFieldKeySet(schema: unknown): ReadonlySet<string> {
  return readFieldKeySetBy(schema, (field) => field.type === 'table');
}

/** `type` of each object in `items` by its `fieldKey`; the first of a repeated key wins. */
function readFieldTypeMap(
  items: readonly unknown[],
): ReadonlyMap<string, unknown> {
  return new Map(
    items
      .filter(isRecord)
      .filter(
        (item) => typeof item.fieldKey === 'string' && item.fieldKey !== '',
      )
      .reverse()
      .map((item): readonly [string, unknown] => [
        item.fieldKey as string,
        item.type,
      ]),
  );
}

function readScalarFieldKeySet(schema: unknown): ReadonlySet<string> {
  return readFieldKeySetBy(schema, (field) => field.type !== 'table');
}

function readFieldKeySetBy(
  schema: unknown,
  predicate: (field: Readonly<Record<string, unknown>>) => boolean,
): ReadonlySet<string> {
  if (!isRecord(schema) || !Array.isArray(schema.fields)) {
    return new Set();
  }

  return new Set(
    schema.fields
      .filter(isRecord)
      .filter(predicate)
      .map((field) => field.fieldKey)
      .filter((fieldKey): fieldKey is string => typeof fieldKey === 'string'),
  );
}

function lintRequiredString(value: unknown, path: string): readonly string[] {
  return typeof value === 'string' && value.trim()
    ? []
    : [`${path} is required`];
}

function lintOptionalString(value: unknown, path: string): readonly string[] {
  return typeof value === 'undefined' ||
    value === null ||
    typeof value === 'string'
    ? []
    : [`${path} must be a string`];
}

function lintOptionalNumber(value: unknown, path: string): readonly string[] {
  return typeof value === 'undefined' || typeof value === 'number'
    ? []
    : [`${path} must be a number`];
}

function lintOptionalInteger(
  value: unknown,
  path: string,
  minimum: number,
  maximum?: number,
): readonly string[] {
  if (typeof value === 'undefined') {
    return [];
  }

  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < minimum
  ) {
    return [`${path} must be an integer greater than or equal to ${minimum}`];
  }

  if (maximum !== undefined && value > maximum) {
    return [`${path} must be an integer less than or equal to ${maximum}`];
  }

  return [];
}

function lintRequiredInteger(
  value: unknown,
  path: string,
  minimum: number,
): readonly string[] {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum
    ? []
    : [`${path} must be an integer greater than or equal to ${minimum}`];
}

function lintOptionalStringArray(
  value: unknown,
  path: string,
): readonly string[] {
  if (typeof value === 'undefined') {
    return [];
  }

  return isStringArray(value) && value.every((item) => item.trim())
    ? []
    : [`${path} must be an array of non-empty strings`];
}

function isSupportedFieldType(
  value: unknown,
): value is FormFieldDefinition['type'] {
  return (
    typeof value === 'string' &&
    SUPPORTED_FIELD_TYPES.includes(value as FormFieldDefinition['type'])
  );
}

function isUiWidth(value: unknown): value is FormLayoutItem['width'] {
  return (
    typeof value === 'string' && UI_WIDTHS.has(value as FormLayoutItem['width'])
  );
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}
