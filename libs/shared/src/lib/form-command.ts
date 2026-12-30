import {
  DateAfterDefinition,
  DateEarliestDefinition,
  FORM_DATE_EARLIEST_MAX_DAYS_AGO,
  FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
  FORM_TABLE_MAX_ROWS,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  FormLayoutItem,
  FormUiSchema,
  MemberSelectableMembers,
  TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH,
  TEXT_FIELD_PATTERN_MAX_LENGTH,
  TableColumnDefinition,
  TableMasterDetailDefinition,
  TableNoOverlapDefinition,
  compileTextFieldPattern,
  hasRepeatedTextFieldPatternGroup,
  isFormDataSourceFieldDefinition,
  isFormDateRuleFieldType,
  isFormIdentifierKey,
  isFormOptionFieldDefinition,
  isMemberSelectableSourceType,
  isStaticTextFieldDefinition,
  STATIC_TEXT_MAX_LENGTH,
  isTableColumnFieldType,
  TABLE_COLUMN_FIELD_TYPES,
  isTableFieldDefinition,
  splitFormConditionClauses,
  syncTableDateRuleColumns,
  syncTableMasterDetailColumns,
} from './form';
import { syncCaseTitleFieldKeys } from './case-title';
import { isFormDataValueEmpty } from './field-access';

/**
 * The serialisable command layer for the form designer. Like
 * `applyWorkflowCommand` for the workflow, {@link applyFormCommand} is the
 * single pure reducer the LLM assistant drives the form through; it produces
 * the shapes the form builder produces (same default keys, widths, options and
 * condition expressions), so the builder can render any result.
 *
 * Never mutates its input and never throws for bad input: a refused command
 * returns the same state with a Traditional Chinese `error`.
 */

export interface FormDesignerState {
  readonly schema: FormDefinitionSchema;
  readonly uiSchema: FormUiSchema;
}

export type FormFieldType = FormFieldDefinition['type'];
export type FormTableColumnType = TableColumnDefinition['type'];
export type FormFieldWidth = FormLayoutItem['width'];

/** Every field type the designer can add, in the builder's palette order. */
export const FORM_FIELD_TYPES: readonly FormFieldType[] = [
  'text',
  'textarea',
  'number',
  'money',
  'date',
  'datetime',
  'boolean',
  'select',
  'autocomplete',
  'radio',
  'checkbox',
  'file_upload',
  'member',
  'org_unit',
  'table',
  'static_text',
];

export const FORM_FIELD_WIDTHS: readonly FormFieldWidth[] = [
  'FULL',
  'HALF',
  'THIRD',
];

/** Traditional Chinese names, the same ones the builder's palette shows. */
export const FORM_FIELD_TYPE_LABELS: Readonly<Record<FormFieldType, string>> = {
  autocomplete: '自動完成',
  boolean: '開關',
  checkbox: '複選',
  date: '日期',
  datetime: '日期時間',
  file_upload: '附件',
  member: '人員選擇',
  money: '金額',
  number: '數字',
  org_unit: '組織選擇',
  radio: '單選',
  select: '下拉選單',
  static_text: '文字標籤',
  table: '表格',
  text: '文字',
  textarea: '長文字',
};

const OPTION_TYPES: readonly FormFieldType[] = [
  'select',
  'autocomplete',
  'radio',
  'checkbox',
];

/** Types that, like the builder, start at `FULL` width. */
const FULL_WIDTH_TYPES: readonly FormFieldType[] = [
  'textarea',
  'file_upload',
  'table',
  'static_text',
];

export function readDefaultFormFieldWidth(type: FormFieldType): FormFieldWidth {
  return FULL_WIDTH_TYPES.includes(type) ? 'FULL' : 'HALF';
}

export interface FormFieldOptionInput {
  readonly label: string;
  /** Stored value; defaults to the label. */
  readonly value?: string;
}

export interface FormTableColumnInput {
  readonly key?: string;
  readonly label: string;
  /** `select` / `autocomplete` columns only; defaults to 選項 A / 選項 B. */
  readonly options?: readonly FormFieldOptionInput[];
  readonly required?: boolean;
  readonly type: FormTableColumnType;
}

/**
 * Per-type validation settings. `null` clears a setting. Which keys apply
 * depends on the field type — see {@link FORM_FIELD_VALIDATION_KEYS}.
 */
export interface FormFieldValidation {
  readonly acceptedMimeTypes?: readonly string[] | null;
  /** date / datetime only: must be later than another date field. */
  readonly after?: DateAfterDefinition | null;
  /** date / datetime only: not earlier than today minus a span. */
  readonly earliest?: DateEarliestDefinition | null;
  readonly maxFiles?: number | null;
  readonly maxLength?: number | null;
  readonly maxRows?: number | null;
  readonly maximum?: number | null;
  readonly minLength?: number | null;
  readonly minRows?: number | null;
  readonly minimum?: number | null;
  /** table only: rows of one group may not overlap in time. */
  readonly noOverlap?: TableNoOverlapDefinition | null;
  readonly pattern?: string | null;
  readonly patternErrorMessage?: string | null;
}

/** Validation keys each field type accepts. */
export const FORM_FIELD_VALIDATION_KEYS: Readonly<
  Partial<Record<FormFieldType, readonly (keyof FormFieldValidation)[]>>
> = {
  date: ['after', 'earliest'],
  datetime: ['after', 'earliest'],
  file_upload: ['maxFiles', 'acceptedMimeTypes'],
  money: ['minimum', 'maximum'],
  number: ['minimum', 'maximum'],
  table: ['minRows', 'maxRows', 'noOverlap'],
  text: ['minLength', 'maxLength', 'pattern', 'patternErrorMessage'],
  textarea: ['minLength', 'maxLength', 'pattern', 'patternErrorMessage'],
};

/**
 * Type-specific settings that are not validation. `null` clears one.
 *
 * - `hidden`: store-only field, never rendered (any type); cannot be required.
 * - `readonly`: always read-only on the form (any type); clears
 *   `readonlyWhen`, and cannot be required unless the field has a default.
 * - `displayAs`: `'link'` — text / textarea read-only display as a link.
 * - `mode`: `single` / `multiple` — select / autocomplete only.
 * - `multiple`: member picker takes several people.
 * - `selectableMembers`: member only; `{ sources }` limits who the picker
 *   offers and the server accepts (`SELF`, `OWN_ORG_UNITS`,
 *   `MANAGED_ORG_UNITS`, `DIRECT_REPORTS`, a non-empty list without repeats);
 *   `null` lifts the limit.
 * - `addRowLabel`: table's 新增列 button text.
 * - `masterDetail`: table only; `{ summaryColumnKeys }` shows the rows as a
 *   list of those columns with an editor for the picked row; `null` goes back
 *   to filling in the table directly.
 * - `text`: static_text only, and needed there; what the form shows. It cannot
 *   be cleared.
 */
export interface FormFieldProps {
  readonly addRowLabel?: string | null;
  readonly displayAs?: 'link' | null;
  readonly hidden?: boolean | null;
  readonly masterDetail?: TableMasterDetailDefinition | null;
  readonly mode?: 'multiple' | 'single' | null;
  readonly multiple?: boolean | null;
  readonly readonly?: boolean | null;
  readonly selectableMembers?: MemberSelectableMembers | null;
  readonly text?: string | null;
}

/** Props each field type accepts. */
export const FORM_FIELD_PROP_KEYS: Readonly<
  Record<FormFieldType, readonly (keyof FormFieldProps)[]>
> = {
  autocomplete: ['hidden', 'mode', 'readonly'],
  boolean: ['hidden', 'readonly'],
  checkbox: ['hidden', 'readonly'],
  date: ['hidden', 'readonly'],
  datetime: ['hidden', 'readonly'],
  file_upload: ['hidden', 'readonly'],
  member: ['hidden', 'multiple', 'readonly', 'selectableMembers'],
  money: ['hidden', 'readonly'],
  number: ['hidden', 'readonly'],
  org_unit: ['hidden', 'readonly'],
  radio: ['hidden', 'readonly'],
  select: ['hidden', 'mode', 'readonly'],
  static_text: ['text'],
  table: ['addRowLabel', 'hidden', 'masterDetail', 'readonly'],
  text: ['displayAs', 'hidden', 'readonly'],
  textarea: ['displayAs', 'hidden', 'readonly'],
};

/**
 * Comparison operators of a form field condition, in the symbols the builder
 * writes (`form.amount > 1000`). Only date / datetime / money / number fields
 * take the ordering ones.
 */
export const FORM_CONDITION_OPERATORS = [
  'equals',
  'notEquals',
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
] as const;

export type FormConditionOperator = (typeof FORM_CONDITION_OPERATORS)[number];

const OPERATOR_SYMBOLS: Readonly<Record<FormConditionOperator, string>> = {
  equals: '==',
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lessThan: '<',
  lessThanOrEqual: '<=',
  notEquals: '!=',
};

const OPERATOR_LABELS: Readonly<Record<FormConditionOperator, string>> = {
  equals: '等於',
  greaterThan: '大於',
  greaterThanOrEqual: '大於等於',
  lessThan: '小於',
  lessThanOrEqual: '小於等於',
  notEquals: '不等於',
};

const ORDERED_OPERATORS: readonly FormConditionOperator[] = [
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
];

/** "Show this field when `fieldKey` <operator> `value`". */
export interface FormVisibilityCondition {
  readonly fieldKey: string;
  readonly operator: FormConditionOperator;
  readonly value: boolean | number | string;
}

export type FormCondition = FormVisibilityCondition;

export interface FormFieldUpdate {
  /** Replaces the whole column list of a table (keep `key`s to keep columns). */
  readonly columns?: readonly FormTableColumnInput[];
  readonly description?: string | null;
  /** Replaces the static options of an option field. */
  readonly options?: readonly FormFieldOptionInput[];
  readonly placeholder?: string | null;
  readonly props?: FormFieldProps;
  readonly required?: boolean;
  readonly label?: string;
}

export type FormCommand =
  | {
      readonly type: 'addField';
      /** Insert after this field; omitted appends to the end. */
      readonly afterKey?: string | null;
      readonly columns?: readonly FormTableColumnInput[];
      readonly description?: string;
      readonly fieldType: FormFieldType;
      /** Generated from the label when omitted. */
      readonly key?: string;
      readonly label: string;
      readonly options?: readonly FormFieldOptionInput[];
      readonly placeholder?: string;
      readonly props?: FormFieldProps;
      readonly required?: boolean;
      readonly validation?: FormFieldValidation;
    }
  | {
      readonly key: string;
      readonly patch: FormFieldUpdate;
      readonly type: 'updateField';
    }
  | {
      readonly afterKey?: string;
      readonly key: string;
      /** 0-based index in the final order. Give exactly one of this and `afterKey`. */
      readonly toIndex?: number;
      readonly type: 'moveField';
    }
  | {
      readonly key: string;
      readonly type: 'setFieldWidth';
      readonly width: FormFieldWidth;
    }
  | {
      readonly key: string;
      readonly type: 'setFieldValidation';
      readonly validation: FormFieldValidation;
    }
  | {
      readonly condition: FormVisibilityCondition | null;
      readonly key: string;
      readonly type: 'setFieldVisibilityCondition';
    }
  | { readonly key: string; readonly type: 'deleteField' };

export interface FormCommandResult {
  readonly state: FormDesignerState;
  readonly changed: boolean;
  /** Traditional Chinese reason the command was refused, else null. */
  readonly error: string | null;
}

type Draft = Readonly<Record<string, unknown>>;
type Outcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly error: string; readonly ok: false };

const succeed = <T>(value: T): Outcome<T> => ({ ok: true, value });
const fail = (error: string): Outcome<never> => ({ error, ok: false });

function refuse(state: FormDesignerState, error: string): FormCommandResult {
  return { changed: false, error, state };
}

function commit(
  state: FormDesignerState,
  next: FormDesignerState,
): FormCommandResult {
  return {
    changed: JSON.stringify(state) !== JSON.stringify(next),
    error: null,
    state: next,
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Sets every non-null entry and drops every `null` one, without mutating. */
function applyEntries(
  base: Draft,
  entries: Readonly<Record<string, unknown>>,
): Draft {
  return Object.entries(entries).reduce<Draft>((draft, [key, value]) => {
    if (value === undefined) {
      return draft;
    }

    if (value === null) {
      return Object.fromEntries(
        Object.entries(draft).filter(([existing]) => existing !== key),
      );
    }

    return { ...draft, [key]: value };
  }, base);
}

const asField = (draft: Draft): FormFieldDefinition =>
  draft as unknown as FormFieldDefinition;

const asDraft = (field: FormFieldDefinition | TableColumnDefinition): Draft =>
  field as unknown as Draft;

function syncLayout(
  fields: readonly FormFieldDefinition[],
  layout: readonly FormLayoutItem[],
): readonly FormLayoutItem[] {
  return fields.map(
    (field) =>
      layout.find((item) => item.fieldKey === field.fieldKey) ?? {
        fieldKey: field.fieldKey,
        width: readDefaultFormFieldWidth(field.type),
      },
  );
}

function withFields(
  state: FormDesignerState,
  fields: readonly FormFieldDefinition[],
): FormDesignerState {
  return {
    schema: { ...state.schema, fields },
    uiSchema: {
      ...syncCaseTitleFieldKeys(state.uiSchema, fields),
      layout: syncLayout(fields, state.uiSchema.layout),
    },
  };
}

function findField(
  state: FormDesignerState,
  key: string,
): FormFieldDefinition | undefined {
  return state.schema.fields.find((field) => field.fieldKey === key);
}

const missingField = (key: string): string => `找不到欄位「${key}」。`;

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** The builder's condition parser only reads keys that start with a letter. */
const isConditionableKey = (key: string): boolean =>
  isFormIdentifierKey(key) && /^[A-Za-z]/u.test(key);

function slugifyLabel(label: string): string {
  const slug = label
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/gu, '_')
    .replace(/^_+|_+$/gu, '')
    .toLowerCase()
    .slice(0, 40)
    .replace(/_+$/u, '');

  return /^[a-z]/u.test(slug) ? slug : '';
}

/**
 * A unique, valid key. An ASCII label becomes its snake_case slug; a label
 * with no usable ASCII (Chinese, say) falls back to the builder's
 * `<type>_<n>`. A taken key gets `_2`, `_3`, … appended.
 */
export function generateFormFieldKey(
  label: string,
  type: string,
  existingKeys: readonly string[],
): string {
  const slug = slugifyLabel(label);
  const pick = (attempt: number): string => {
    const candidate =
      slug === ''
        ? `${type}_${existingKeys.length + 1 + attempt}`
        : attempt === 0
          ? slug
          : `${slug}_${attempt + 1}`;

    return existingKeys.includes(candidate) ? pick(attempt + 1) : candidate;
  };

  return pick(0);
}

const DEFAULT_OPTIONS: readonly FormFieldOption[] = [
  { label: '選項 A', value: 'option_a' },
  { label: '選項 B', value: 'option_b' },
];

function buildOptions(
  inputs: readonly FormFieldOptionInput[] | undefined,
  subject: string,
): Outcome<readonly FormFieldOption[]> {
  if (inputs === undefined) {
    return succeed(DEFAULT_OPTIONS);
  }

  if (!Array.isArray(inputs) || inputs.length === 0) {
    return fail(`${subject}至少要有一個選項。`);
  }

  if (!inputs.every((input) => isNonBlank(input?.label))) {
    return fail(`${subject}的每個選項都要有名稱。`);
  }

  const options = inputs.map((input) => ({
    label: input.label.trim(),
    value: isNonBlank(input.value) ? input.value.trim() : input.label.trim(),
  }));
  const duplicate = options.find(
    (option, index) =>
      options.findIndex((other) => other.value === option.value) !== index,
  );

  return duplicate
    ? fail(`${subject}的選項值「${duplicate.value}」重複。`)
    : succeed(options);
}

// ── Building fields ────────────────────────────────────────────────────────

function buildColumns(
  inputs: readonly FormTableColumnInput[],
): Outcome<readonly TableColumnDefinition[]> {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    return fail('表格至少要有一個欄。');
  }

  return inputs.reduce<Outcome<readonly TableColumnDefinition[]>>(
    (accumulated, input) => {
      if (accumulated.ok === false) {
        return accumulated;
      }

      const columns = accumulated.value;

      if (!isNonBlank(input?.label)) {
        return fail('表格的每一欄都要有名稱。');
      }

      if (!isTableColumnFieldType(input.type)) {
        return fail(
          `表格欄不支援型別「${String(input.type)}」，可用：${TABLE_COLUMN_FIELD_TYPES.join('、')}。`,
        );
      }

      const columnKeys = columns.map((column) => column.fieldKey);

      if (input.key !== undefined) {
        if (!isFormIdentifierKey(input.key)) {
          return fail(
            `欄 key「${input.key}」格式不正確，需為英數與底線且不以數字開頭。`,
          );
        }

        if (columnKeys.includes(input.key)) {
          return fail(`欄 key「${input.key}」重複。`);
        }
      }

      const key =
        input.key ?? generateFormFieldKey(input.label, input.type, columnKeys);
      const isChoice = input.type === 'select' || input.type === 'autocomplete';

      if (!isChoice && input.options !== undefined) {
        return fail(`「${input.type}」欄不能設定選項。`);
      }

      const options = isChoice
        ? buildOptions(input.options, `欄「${input.label}」`)
        : succeed<readonly FormFieldOption[]>([]);

      if (options.ok === false) {
        return options;
      }

      const column = {
        fieldKey: key,
        label: input.label.trim(),
        required: input.required === true,
        type: input.type,
        ...(isChoice ? { mode: 'single', options: options.value } : {}),
      } as unknown as TableColumnDefinition;

      return succeed([...columns, column]);
    },
    succeed([]),
  );
}

/**
 * Why a 文字標籤 cannot take these settings: it holds no value, so everything
 * about filling one in is refused, and it is nothing without its text.
 */
function readStaticTextError(
  settings: Pick<
    FormFieldUpdate,
    'description' | 'placeholder' | 'props' | 'required'
  >,
  text: unknown,
): string | null {
  if (settings.required === true) {
    return '文字標籤沒有值，不能設為必填。';
  }

  if (isNonBlank(settings.description) || isNonBlank(settings.placeholder)) {
    return '文字標籤沒有說明與提示文字，要顯示的內容請放 props.text。';
  }

  if (!isNonBlank(text)) {
    return '文字標籤要有內容，請用 props.text 提供。';
  }

  return text.length > STATIC_TEXT_MAX_LENGTH
    ? `文字標籤的內容最多 ${STATIC_TEXT_MAX_LENGTH} 個字元。`
    : null;
}

/** The prop keys a type refuses, as a readable error; null when all apply. */
function readPropsError(
  type: FormFieldType,
  props: FormFieldProps | undefined,
): string | null {
  const allowed = FORM_FIELD_PROP_KEYS[type];
  const refused = Object.entries(props ?? {})
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key]) => key)
    .filter((key) => !(allowed as readonly string[]).includes(key));

  return refused.length > 0
    ? `「${type}」欄位不支援設定：${refused.join('、')}。`
    : null;
}

function readPropsValueError(props: FormFieldProps | undefined): string | null {
  if (props === undefined) {
    return null;
  }

  if (
    props.displayAs !== undefined &&
    props.displayAs !== null &&
    props.displayAs !== 'link'
  ) {
    return 'displayAs 只能是 link。';
  }

  if (
    props.mode !== undefined &&
    props.mode !== null &&
    props.mode !== 'single' &&
    props.mode !== 'multiple'
  ) {
    return 'mode 只能是 single 或 multiple。';
  }

  return readSelectableMembersError(props.selectableMembers);
}

/**
 * `masterDetail` names the table's own columns, at least one and each once:
 * what the schema lint accepts.
 */
function readMasterDetailError(field: Draft, value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  const keys: unknown = isPlainRecord(value)
    ? value['summaryColumnKeys']
    : undefined;

  if (!Array.isArray(keys) || keys.length === 0) {
    return 'masterDetail 必須是 { summaryColumnKeys: [欄位 key] }，至少一欄。';
  }

  const columns = field['columns'];
  const columnKeys: readonly unknown[] = Array.isArray(columns)
    ? columns.map((column: unknown) =>
        isPlainRecord(column) ? column['fieldKey'] : undefined,
      )
    : [];
  const unknownKey = keys.find((key: unknown) => !columnKeys.includes(key));

  if (unknownKey !== undefined) {
    return `masterDetail.summaryColumnKeys 的「${String(unknownKey)}」不是這個表格的欄位。`;
  }

  return new Set(keys).size === keys.length
    ? null
    : 'masterDetail.summaryColumnKeys 不能重複。';
}

/**
 * `selectableMembers` is `{ sources }`, a non-empty list of `{ type }` of a
 * source type this version knows, each type once: what the schema lint
 * accepts, so a limit the assistant sets can always be saved.
 */
function readSelectableMembersError(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (!isPlainRecord(value) || !Array.isArray(value['sources'])) {
    return 'selectableMembers 必須是 { sources: [{ type }] }。';
  }

  const sources: readonly unknown[] = value['sources'];

  if (sources.length === 0) {
    return 'selectableMembers.sources 至少要有一個來源。';
  }

  const types = sources.map((source) =>
    isPlainRecord(source) ? source['type'] : undefined,
  );
  if (types.some((type) => !isMemberSelectableSourceType(type))) {
    return 'selectableMembers.sources 的 type 只能是 SELF、OWN_ORG_UNITS、MANAGED_ORG_UNITS 或 DIRECT_REPORTS。';
  }

  return types.some((type, index) => types.indexOf(type) !== index)
    ? 'selectableMembers.sources 的 type 不能重複。'
    : null;
}

function applyProps(
  field: Draft,
  type: FormFieldType,
  props: FormFieldProps | undefined,
): Outcome<Draft> {
  const error =
    readPropsError(type, props) ??
    readPropsValueError(props) ??
    readMasterDetailError(field, props?.masterDetail);

  if (error !== null) {
    return fail(error);
  }

  const next = applyEntries(field, {
    ...props,
    // Only `{ type }` is kept of each source, so a stray key is not saved.
    ...(isPlainRecord(props?.selectableMembers)
      ? {
          selectableMembers: {
            sources: (
              props.selectableMembers.sources as readonly {
                readonly type: string;
              }[]
            ).map(({ type }) => ({ type })),
          },
        }
      : {}),
  });

  // `multiple: false` / `hidden: false` / `readonly: false` are the defaults:
  // keep the JSON lean.
  const lean = Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) =>
        !(
          (key === 'multiple' || key === 'hidden' || key === 'readonly') &&
          value === false
        ),
    ),
  );

  if (lean['hidden'] === true && lean['required'] === true) {
    return fail('只存不顯示（hidden）的欄位不能設為必填。');
  }

  if (
    lean['readonly'] === true &&
    lean['required'] === true &&
    isFormDataValueEmpty(lean['defaultValue'])
  ) {
    return fail('一律唯讀（readonly）的欄位沒有預設值時不能設為必填。');
  }

  // Always read-only replaces the conditional one, as in the designer.
  return succeed(
    lean['readonly'] === true
      ? applyEntries(lean, { readonlyWhen: null })
      : lean,
  );
}

function isIntegerAtLeast(value: unknown, minimum: number): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= minimum
  );
}

function readValidationError(
  field: Draft,
  type: FormFieldType,
  siblings: readonly FormFieldDefinition[],
): string | null {
  const minLength = field['minLength'];
  const maxLength = field['maxLength'];
  const pattern = field['pattern'];
  const message = field['patternErrorMessage'];

  if (type === 'text' || type === 'textarea') {
    if (minLength !== undefined && !isIntegerAtLeast(minLength, 0)) {
      return 'minLength 必須是 0 以上的整數。';
    }

    if (maxLength !== undefined && !isIntegerAtLeast(maxLength, 1)) {
      return 'maxLength 必須是 1 以上的整數。';
    }

    if (
      typeof minLength === 'number' &&
      typeof maxLength === 'number' &&
      minLength > maxLength
    ) {
      return 'minLength 不能大於 maxLength。';
    }

    if (pattern !== undefined) {
      if (!isNonBlank(pattern)) {
        return 'pattern 不能是空字串。';
      }

      if (pattern.length > TEXT_FIELD_PATTERN_MAX_LENGTH) {
        return `pattern 最多 ${TEXT_FIELD_PATTERN_MAX_LENGTH} 個字元。`;
      }

      if (compileTextFieldPattern(pattern) === null) {
        return 'pattern 不是有效的正規表示式。';
      }

      if (hasRepeatedTextFieldPatternGroup(pattern)) {
        return 'pattern 不能重複群組（例如 (ab)+），請改寫成不重複群組的寫法。';
      }
    }

    if (message !== undefined) {
      if (pattern === undefined) {
        return '要先設定 pattern 才能設定 patternErrorMessage。';
      }

      if (
        typeof message !== 'string' ||
        message.length > TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH
      ) {
        return `patternErrorMessage 最多 ${TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH} 個字元。`;
      }
    }
  }

  if (type === 'number' || type === 'money') {
    const minimum = field['minimum'];
    const maximum = field['maximum'];

    if (
      (minimum !== undefined && !Number.isFinite(minimum)) ||
      (maximum !== undefined && !Number.isFinite(maximum))
    ) {
      return 'minimum / maximum 必須是數字。';
    }

    if (
      typeof minimum === 'number' &&
      typeof maximum === 'number' &&
      minimum > maximum
    ) {
      return 'minimum 不能大於 maximum。';
    }
  }

  if (type === 'file_upload') {
    const mimeTypes = field['acceptedMimeTypes'];

    if (
      field['maxFiles'] !== undefined &&
      !isIntegerAtLeast(field['maxFiles'], 1)
    ) {
      return 'maxFiles 必須是 1 以上的整數。';
    }

    if (
      mimeTypes !== undefined &&
      (!Array.isArray(mimeTypes) || !mimeTypes.every(isNonBlank))
    ) {
      return 'acceptedMimeTypes 必須是非空字串的陣列。';
    }
  }

  if (isFormDateRuleFieldType(type)) {
    const dateError =
      readDateAfterError(field, type, siblings) ?? readDateEarliestError(field);

    if (dateError !== null) {
      return dateError;
    }
  }

  if (type === 'table') {
    const noOverlapError = readNoOverlapError(field);

    if (noOverlapError !== null) {
      return noOverlapError;
    }

    const minRows = field['minRows'];
    const maxRows = field['maxRows'];

    if (minRows !== undefined && !isIntegerAtLeast(minRows, 0)) {
      return 'minRows 必須是 0 以上的整數。';
    }

    if (
      maxRows !== undefined &&
      (!isIntegerAtLeast(maxRows, 1) || maxRows > FORM_TABLE_MAX_ROWS)
    ) {
      return `maxRows 必須是 1 到 ${FORM_TABLE_MAX_ROWS} 的整數。`;
    }

    if (
      typeof minRows === 'number' &&
      minRows > (typeof maxRows === 'number' ? maxRows : FORM_TABLE_MAX_ROWS)
    ) {
      return 'minRows 不能大於 maxRows。';
    }
  }

  return null;
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRuleMessageError(
  rule: Readonly<Record<string, unknown>>,
  name: string,
): string | null {
  const message = rule['errorMessage'];

  return message === undefined ||
    (typeof message === 'string' &&
      message.length <= TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH)
    ? null
    : `${name}.errorMessage 必須是文字，最多 ${TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH} 個字元。`;
}

/** `after` names another top-level field of the same date type, not itself. */
function readDateAfterError(
  field: Draft,
  type: FormFieldType,
  siblings: readonly FormFieldDefinition[],
): string | null {
  const after = field['after'];

  if (after === undefined) {
    return null;
  }

  if (!isPlainRecord(after)) {
    return 'after 必須是 { fieldKey, allowEqual?, errorMessage? }。';
  }

  const target = after['fieldKey'];

  if (!isNonBlank(target)) {
    return 'after.fieldKey 不能是空字串。';
  }

  if (target === field['fieldKey']) {
    return 'after.fieldKey 不能指向欄位自己。';
  }

  const targetField = siblings.find((sibling) => sibling.fieldKey === target);

  if (targetField === undefined) {
    return `after.fieldKey「${target}」不是表單裡的欄位。`;
  }

  if (targetField.type !== type) {
    return `after.fieldKey「${target}」必須是 ${type} 欄位，和本欄同型。`;
  }

  if (
    after['allowEqual'] !== undefined &&
    typeof after['allowEqual'] !== 'boolean'
  ) {
    return 'after.allowEqual 必須是 true 或 false。';
  }

  return readRuleMessageError(after, 'after');
}

/**
 * `earliest` is a span of whole months and days, at least one above zero and
 * not past 1200 months or 36500 days.
 */
function readDateEarliestError(field: Draft): string | null {
  const earliest = field['earliest'];

  if (earliest === undefined) {
    return null;
  }

  if (!isPlainRecord(earliest)) {
    return 'earliest 必須是 { monthsAgo?, daysAgo?, errorMessage? }。';
  }

  const { daysAgo, monthsAgo } = earliest;

  if (
    (monthsAgo !== undefined && !isIntegerAtLeast(monthsAgo, 0)) ||
    (daysAgo !== undefined && !isIntegerAtLeast(daysAgo, 0))
  ) {
    return 'earliest.monthsAgo／daysAgo 必須是 0 以上的整數。';
  }

  // Narrow with typeof, not `?? 0`: apps/api compiles this file with
  // strict: false, where the isIntegerAtLeast guard does not reach `??`.
  const months = typeof monthsAgo === 'number' ? monthsAgo : 0;
  const days = typeof daysAgo === 'number' ? daysAgo : 0;

  if (
    months > FORM_DATE_EARLIEST_MAX_MONTHS_AGO ||
    days > FORM_DATE_EARLIEST_MAX_DAYS_AGO
  ) {
    return `earliest.monthsAgo 不可超過 ${FORM_DATE_EARLIEST_MAX_MONTHS_AGO}、daysAgo 不可超過 ${FORM_DATE_EARLIEST_MAX_DAYS_AGO}。`;
  }

  return months === 0 && days === 0
    ? 'earliest.monthsAgo 或 daysAgo 至少要有一個大於 0。'
    : readRuleMessageError(earliest, 'earliest');
}

/**
 * `noOverlap` names the table's own columns: a start and an end of one date
 * type, and distinct group columns that are neither.
 */
function readNoOverlapError(field: Draft): string | null {
  const noOverlap = field['noOverlap'];

  if (noOverlap === undefined) {
    return null;
  }

  if (!isPlainRecord(noOverlap)) {
    return 'noOverlap 必須是 { groupColumnKeys, startColumnKey, endColumnKey, errorMessage? }。';
  }

  const columns = Array.isArray(field['columns'])
    ? (field['columns'] as readonly TableColumnDefinition[])
    : [];
  const typeOf = (key: unknown): string | undefined =>
    columns.find((column) => column.fieldKey === key)?.type;
  const { endColumnKey, groupColumnKeys, startColumnKey } = noOverlap;

  for (const [name, key] of [
    ['startColumnKey', startColumnKey],
    ['endColumnKey', endColumnKey],
  ] as const) {
    if (!isNonBlank(key) || typeOf(key) === undefined) {
      return `noOverlap.${name} 必須是表格裡的欄位 key。`;
    }
  }

  const startType = typeOf(startColumnKey);

  if (startColumnKey === endColumnKey) {
    return 'noOverlap 的開始欄與結束欄不能是同一欄。';
  }

  if (
    !isFormDateRuleFieldType(startType) ||
    typeOf(endColumnKey) !== startType
  ) {
    return 'noOverlap 的開始欄與結束欄必須是同型的 date 或 datetime 欄。';
  }

  if (!Array.isArray(groupColumnKeys)) {
    return 'noOverlap.groupColumnKeys 必須是欄位 key 的陣列（可以是空的）。';
  }

  const badGroup = groupColumnKeys.find(
    (key, index) =>
      !isNonBlank(key) ||
      typeOf(key) === undefined ||
      key === startColumnKey ||
      key === endColumnKey ||
      groupColumnKeys.indexOf(key) !== index,
  );

  return badGroup === undefined
    ? readRuleMessageError(noOverlap, 'noOverlap')
    : `noOverlap.groupColumnKeys 的「${String(badGroup)}」必須是表格裡的欄位，不可重複，也不能是開始欄或結束欄。`;
}

function applyValidation(
  field: Draft,
  type: FormFieldType,
  validation: FormFieldValidation | undefined,
  siblings: readonly FormFieldDefinition[],
): Outcome<Draft> {
  const given = Object.entries(validation ?? {}).filter(
    ([, value]) => value !== undefined,
  );

  if (given.length === 0) {
    return succeed(field);
  }

  const allowed: readonly string[] = FORM_FIELD_VALIDATION_KEYS[type] ?? [];
  const refused = given
    .map(([key]) => key)
    .filter((key) => !allowed.includes(key));

  if (refused.length > 0) {
    return fail(
      allowed.length === 0
        ? `「${type}」欄位沒有可設定的驗證。`
        : `「${type}」欄位不支援驗證：${refused.join('、')}；可用：${allowed.join('、')}。`,
    );
  }

  const cleared = new Set(
    given.filter(([, value]) => value === null).map(([key]) => key),
  );
  // Clearing a pattern takes its message with it: a message alone is dead.
  const withMessage = cleared.has('pattern')
    ? { ...Object.fromEntries(given), patternErrorMessage: null }
    : Object.fromEntries(given);
  const next = applyEntries(field, withMessage);
  const error = readValidationError(next, type, siblings);

  return error === null ? succeed(next) : fail(error);
}

function buildField(
  command: Extract<FormCommand, { type: 'addField' }>,
  existingKeys: readonly string[],
  existingFields: readonly FormFieldDefinition[],
): Outcome<FormFieldDefinition> {
  const { fieldType: type } = command;

  if (!FORM_FIELD_TYPES.includes(type)) {
    return fail(
      `不支援的欄位型別「${String(type)}」，可用：${FORM_FIELD_TYPES.join('、')}。`,
    );
  }

  if (!isNonBlank(command.label)) {
    return fail('欄位名稱不可為空。');
  }

  if (command.key !== undefined) {
    if (!isConditionableKey(command.key)) {
      return fail(
        `欄位 key「${command.key}」格式不正確，需為英文字母開頭、僅含英數與底線。`,
      );
    }

    if (existingKeys.includes(command.key)) {
      return fail(`欄位 key「${command.key}」已被使用。`);
    }
  }

  const staticTextError =
    type === 'static_text'
      ? readStaticTextError(command, command.props?.text)
      : null;

  if (staticTextError !== null) {
    return fail(staticTextError);
  }

  const isOption = OPTION_TYPES.includes(type);

  if (!isOption && command.options !== undefined) {
    return fail(`「${type}」欄位不能設定選項。`);
  }

  if (type !== 'table' && command.columns !== undefined) {
    return fail(`只有表格欄位可以設定欄（columns）。`);
  }

  const options = isOption
    ? buildOptions(command.options, `欄位「${command.label}」`)
    : succeed<readonly FormFieldOption[]>([]);

  if (options.ok === false) {
    return options;
  }

  const columns =
    type === 'table'
      ? buildColumns(command.columns ?? [{ label: '文字 1', type: 'text' }])
      : succeed<readonly TableColumnDefinition[]>([]);

  if (columns.ok === false) {
    return columns;
  }

  const key =
    command.key ?? generateFormFieldKey(command.label, type, existingKeys);
  const base: Draft = {
    fieldKey: key,
    label: command.label.trim(),
    required: command.required === true,
    type,
    ...(isOption ? { options: options.value } : {}),
    ...(type === 'file_upload' ? { maxFiles: 1 } : {}),
    ...(type === 'table' ? { columns: columns.value, minRows: 1 } : {}),
    ...(isNonBlank(command.description)
      ? { description: command.description.trim() }
      : {}),
    ...(isNonBlank(command.placeholder)
      ? { placeholder: command.placeholder.trim() }
      : {}),
  };
  const withProps = applyProps(base, type, command.props);

  if (withProps.ok === false) {
    return withProps;
  }

  const withValidation = applyValidation(
    withProps.value,
    type,
    command.validation,
    existingFields,
  );

  return withValidation.ok === false
    ? withValidation
    : succeed(asField(withValidation.value));
}

// ── Conditions ─────────────────────────────────────────────────────────────

export interface ParsedFormCondition {
  readonly fieldKey: string;
  readonly operator: FormConditionOperator;
  readonly value: string;
}

const CONDITION_PATTERN =
  /^form\.([A-Za-z][A-Za-z0-9_]*)\s*(==|!=|>=|<=|>|<)\s*(.+)$/u;

/**
 * Reads a `visibleWhen` / `requiredWhen` / `readonlyWhen` expression the way
 * the form builder does; `null` for any other shape.
 */
export function parseFormConditionExpression(
  expression: string | undefined | null,
): ParsedFormCondition | null {
  // Several `&&` clauses are not one rule; `describeFormCondition` reads them.
  if (expression && splitFormConditionClauses(expression).length > 1) {
    return null;
  }

  const match = expression?.trim().match(CONDITION_PATTERN);

  if (!match) {
    return null;
  }

  const operator = FORM_CONDITION_OPERATORS.find(
    (candidate) => OPERATOR_SYMBOLS[candidate] === match[2],
  );
  const literal = match[3].trim();
  const quoted =
    (literal.startsWith('"') && literal.endsWith('"')) ||
    (literal.startsWith("'") && literal.endsWith("'"));

  return operator
    ? {
        fieldKey: match[1],
        operator,
        value: quoted ? literal.slice(1, -1) : literal,
      }
    : null;
}

/** A short Traditional Chinese sentence for a condition expression. */
export function describeFormCondition(
  expression: string,
  fields: readonly FormFieldDefinition[],
): string {
  const clauses = splitFormConditionClauses(expression);

  if (clauses.length > 1) {
    return clauses
      .map((clause) => describeFormCondition(clause, fields))
      .join(' 且 ');
  }

  const rule = parseFormConditionExpression(expression);
  const label = fields.find(
    (field) => field.fieldKey === rule?.fieldKey,
  )?.label;

  return rule
    ? `「${label ?? rule.fieldKey}」${OPERATOR_LABELS[rule.operator]} ${rule.value}`
    : expression;
}

function isOrderedField(field: FormFieldDefinition): boolean {
  return (
    field.type === 'date' ||
    field.type === 'datetime' ||
    field.type === 'money' ||
    field.type === 'number'
  );
}

function formatConditionLiteral(
  field: FormFieldDefinition,
  value: boolean | number | string,
): Outcome<string> {
  if (field.type === 'boolean') {
    return value === true || value === 'true'
      ? succeed('true')
      : value === false || value === 'false'
        ? succeed('false')
        : fail(`「${field.label}」是開關欄位，條件值只能是 true 或 false。`);
  }

  if (field.type === 'number' || field.type === 'money') {
    const numeric = typeof value === 'number' ? value : Number(value);

    return typeof value !== 'boolean' &&
      String(value).trim() !== '' &&
      Number.isFinite(numeric)
      ? succeed(String(numeric))
      : fail(`「${field.label}」是數字欄位，條件值必須是數字。`);
  }

  if (typeof value === 'boolean') {
    return fail(`「${field.label}」的條件值必須是文字。`);
  }

  return succeed(JSON.stringify(String(value)));
}

/**
 * Whether making `target` depend on `source` would loop: `source` (directly or
 * through its own conditions) is shown only when `target` has a value.
 */
function dependsOn(
  fields: readonly FormFieldDefinition[],
  source: string,
  target: string,
  seen: readonly string[] = [],
): boolean {
  if (source === target) {
    return true;
  }

  if (seen.includes(source)) {
    return false;
  }

  const next = parseFormConditionExpression(
    fields.find((field) => field.fieldKey === source)?.visibleWhen,
  )?.fieldKey;

  return next === undefined
    ? false
    : dependsOn(fields, next, target, [...seen, source]);
}

function buildVisibilityExpression(
  fields: readonly FormFieldDefinition[],
  target: FormFieldDefinition,
  condition: FormVisibilityCondition,
): Outcome<string> {
  const source = fields.find((field) => field.fieldKey === condition.fieldKey);

  if (!source) {
    return fail(`條件引用的欄位「${String(condition.fieldKey)}」不存在。`);
  }

  if (source.fieldKey === target.fieldKey) {
    return fail('欄位的顯示條件不能引用它自己。');
  }

  if (source.type === 'table') {
    return fail('表格欄位不能當作條件的判斷依據。');
  }

  if (isStaticTextFieldDefinition(source)) {
    return fail('文字標籤沒有值，不能當作條件的判斷依據。');
  }

  if (!FORM_CONDITION_OPERATORS.includes(condition.operator)) {
    return fail(
      `不支援的運算子「${String(condition.operator)}」，可用：${FORM_CONDITION_OPERATORS.join('、')}。`,
    );
  }

  if (
    ORDERED_OPERATORS.includes(condition.operator) &&
    !isOrderedField(source)
  ) {
    return fail(
      `「${source.label}」不是數字或日期欄位，只能用 equals 或 notEquals 判斷。`,
    );
  }

  if (!isConditionableKey(source.fieldKey)) {
    return fail(`欄位 key「${source.fieldKey}」不適用於顯示條件。`);
  }

  const literal = formatConditionLiteral(source, condition.value);

  if (literal.ok === false) {
    return literal;
  }

  if (
    isFormOptionFieldDefinition(source) &&
    Array.isArray(source.options) &&
    !source.options.some((option) => option.value === String(condition.value))
  ) {
    return fail(
      `「${source.label}」沒有值為「${String(condition.value)}」的選項，可用：${source.options.map((option) => option.value).join('、')}。`,
    );
  }

  return dependsOn(fields, source.fieldKey, target.fieldKey)
    ? fail('這個條件會造成欄位互相等待而永遠不顯示（循環依賴）。')
    : succeed(
        `form.${source.fieldKey} ${OPERATOR_SYMBOLS[condition.operator]} ${literal.value}`,
      );
}

// ── Reducer ────────────────────────────────────────────────────────────────

function replaceField(
  state: FormDesignerState,
  key: string,
  next: FormFieldDefinition,
): FormDesignerState {
  return withFields(
    state,
    state.schema.fields.map((field) => (field.fieldKey === key ? next : field)),
  );
}

function applyAddField(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'addField' }>,
): FormCommandResult {
  const existingKeys = state.schema.fields.map((field) => field.fieldKey);
  const afterIndex =
    command.afterKey === undefined || command.afterKey === null
      ? state.schema.fields.length - 1
      : existingKeys.indexOf(command.afterKey);

  if (command.afterKey && afterIndex === -1) {
    return refuse(state, missingField(command.afterKey));
  }

  const built = buildField(command, existingKeys, state.schema.fields);

  if (built.ok === false) {
    return refuse(state, built.error);
  }

  const fields = [
    ...state.schema.fields.slice(0, afterIndex + 1),
    built.value,
    ...state.schema.fields.slice(afterIndex + 1),
  ];

  return commit(state, withFields(state, fields));
}

function applyUpdateField(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'updateField' }>,
): FormCommandResult {
  const field = findField(state, command.key);
  const { patch } = command;

  if (!field) {
    return refuse(state, missingField(command.key));
  }

  if (patch.label !== undefined && !isNonBlank(patch.label)) {
    return refuse(state, '欄位名稱不可為空。');
  }

  const staticTextError = isStaticTextFieldDefinition(field)
    ? readStaticTextError(
        patch,
        patch.props?.text === undefined ? field.text : patch.props.text,
      )
    : null;

  if (staticTextError !== null) {
    return refuse(state, staticTextError);
  }

  if (patch.options !== undefined) {
    if (!isFormOptionFieldDefinition(field)) {
      return refuse(state, `「${field.type}」欄位不能設定選項。`);
    }

    if (isFormDataSourceFieldDefinition(field)) {
      return refuse(
        state,
        `欄位「${field.label}」的選項來自資料來源，無法在這裡修改。`,
      );
    }
  }

  if (patch.columns !== undefined && field.type !== 'table') {
    return refuse(state, '只有表格欄位可以設定欄（columns）。');
  }

  const options =
    patch.options === undefined
      ? succeed<readonly FormFieldOption[] | null>(null)
      : buildOptions(patch.options, `欄位「${field.label}」`);
  const columns =
    patch.columns === undefined
      ? succeed<readonly TableColumnDefinition[] | null>(null)
      : buildColumns(patch.columns);

  if (options.ok === false) {
    return refuse(state, options.error);
  }

  if (columns.ok === false) {
    return refuse(state, columns.error);
  }

  if (patch.required === true && asDraft(field)['hidden'] === true) {
    return refuse(state, '只存不顯示（hidden）的欄位不能設為必填。');
  }

  const optionValues = options.value?.map((option) => option.value);
  const currentDefault = asDraft(field)['defaultValue'];
  const staleDefault =
    optionValues !== undefined &&
    currentDefault !== undefined &&
    !(Array.isArray(currentDefault) ? currentDefault : [currentDefault]).every(
      (value) => optionValues.includes(String(value)),
    );
  const entries: Readonly<Record<string, unknown>> = {
    columns: columns.value ?? undefined,
    defaultValue: staleDefault ? null : undefined,
    description:
      typeof patch.description === 'string'
        ? patch.description.trim() || null
        : patch.description,
    label: patch.label?.trim(),
    options: options.value ?? undefined,
    placeholder:
      typeof patch.placeholder === 'string'
        ? patch.placeholder.trim() || null
        : patch.placeholder,
    required: patch.required,
  };
  const updated = applyEntries(asDraft(field), entries);
  const withProps = applyProps(updated, field.type, patch.props);

  if (withProps.ok === false) {
    return refuse(state, withProps.error);
  }

  const nextField = asField(withProps.value);

  // New columns can drop or rename a key the master-detail row list names, the
  // columns the no-overlap rule compares, or a column an `after` rule names —
  // kept in step the way the designer keeps them.
  return commit(
    state,
    replaceField(
      state,
      command.key,
      isTableFieldDefinition(field) && isTableFieldDefinition(nextField)
        ? syncTableDateRuleColumns(
            // A list given in this command already names the new columns.
            patch.props?.masterDetail
              ? nextField
              : syncTableMasterDetailColumns(nextField, field.columns),
            field.columns,
          )
        : nextField,
    ),
  );
}

function applyMoveField(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'moveField' }>,
): FormCommandResult {
  const fields = state.schema.fields;
  const from = fields.findIndex((field) => field.fieldKey === command.key);

  if (from === -1) {
    return refuse(state, missingField(command.key));
  }

  if ((command.toIndex === undefined) === (command.afterKey === undefined)) {
    return refuse(state, '移動欄位時，toIndex 與 afterKey 必須擇一提供。');
  }

  const rest = fields.filter((field) => field.fieldKey !== command.key);
  const moving = fields[from];
  const target =
    command.toIndex !== undefined
      ? command.toIndex
      : rest.findIndex((field) => field.fieldKey === command.afterKey) + 1;

  if (command.afterKey !== undefined && command.afterKey === command.key) {
    return refuse(state, '欄位不能移到它自己的後面。');
  }

  if (command.afterKey !== undefined && target === 0) {
    return refuse(state, missingField(command.afterKey));
  }

  if (!Number.isInteger(target) || target < 0 || target > rest.length) {
    return refuse(
      state,
      `toIndex 必須是 0 到 ${rest.length} 的整數（共 ${fields.length} 個欄位）。`,
    );
  }

  const next = [...rest.slice(0, target), moving, ...rest.slice(target)];

  return commit(state, withFields(state, next));
}

function applySetFieldWidth(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'setFieldWidth' }>,
): FormCommandResult {
  const field = findField(state, command.key);

  if (!field) {
    return refuse(state, missingField(command.key));
  }

  if (!FORM_FIELD_WIDTHS.includes(command.width)) {
    return refuse(state, `寬度只能是 ${FORM_FIELD_WIDTHS.join('、')}。`);
  }

  if (field.type === 'table' && command.width !== 'FULL') {
    return refuse(state, '表格欄位的寬度必須是 FULL，否則無法發布。');
  }

  const layout = syncLayout(state.schema.fields, state.uiSchema.layout).map(
    (item) =>
      item.fieldKey === command.key ? { ...item, width: command.width } : item,
  );

  return commit(state, {
    ...state,
    uiSchema: { ...state.uiSchema, layout },
  });
}

function applySetFieldValidation(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'setFieldValidation' }>,
): FormCommandResult {
  const field = findField(state, command.key);

  if (!field) {
    return refuse(state, missingField(command.key));
  }

  const next = applyValidation(
    asDraft(field),
    field.type,
    command.validation,
    state.schema.fields,
  );

  return next.ok === false
    ? refuse(state, next.error)
    : commit(state, replaceField(state, command.key, asField(next.value)));
}

function applySetVisibilityCondition(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'setFieldVisibilityCondition' }>,
): FormCommandResult {
  const field = findField(state, command.key);

  if (!field) {
    return refuse(state, missingField(command.key));
  }

  if (command.condition === null) {
    return commit(
      state,
      replaceField(
        state,
        command.key,
        asField(applyEntries(asDraft(field), { visibleWhen: null })),
      ),
    );
  }

  if (field.hidden === true) {
    return refuse(
      state,
      `欄位「${field.label}」是只存不顯示（hidden），顯示條件不會生效。`,
    );
  }

  const expression = buildVisibilityExpression(
    state.schema.fields,
    field,
    command.condition,
  );

  return expression.ok === false
    ? refuse(state, expression.error)
    : commit(
        state,
        replaceField(
          state,
          command.key,
          asField(
            applyEntries(asDraft(field), { visibleWhen: expression.value }),
          ),
        ),
      );
}

function applyDeleteField(
  state: FormDesignerState,
  command: Extract<FormCommand, { type: 'deleteField' }>,
): FormCommandResult {
  if (!findField(state, command.key)) {
    return refuse(state, missingField(command.key));
  }

  const dropDanglingConditions = (
    field: FormFieldDefinition,
  ): FormFieldDefinition => {
    const withoutConditions = (
      ['visibleWhen', 'requiredWhen', 'readonlyWhen'] as const
    ).reduce(
      (current, property) =>
        parseFormConditionExpression(current[property])?.fieldKey ===
        command.key
          ? asField(applyEntries(asDraft(current), { [property]: null }))
          : current,
      field,
    );

    // A date order rule that compares with the deleted field has nothing left
    // to compare with.
    return 'after' in withoutConditions &&
      withoutConditions.after?.fieldKey === command.key
      ? asField(applyEntries(asDraft(withoutConditions), { after: null }))
      : withoutConditions;
  };

  return commit(
    state,
    withFields(
      state,
      state.schema.fields
        .filter((field) => field.fieldKey !== command.key)
        .map(dropDanglingConditions),
    ),
  );
}

/**
 * Applies one form command. Pure and total: a refused command returns the
 * given state, `changed: false` and a Traditional Chinese `error`.
 */
export function applyFormCommand(
  state: FormDesignerState,
  command: FormCommand,
): FormCommandResult {
  switch (command.type) {
    case 'addField':
      return applyAddField(state, command);
    case 'updateField':
      return applyUpdateField(state, command);
    case 'moveField':
      return applyMoveField(state, command);
    case 'setFieldWidth':
      return applySetFieldWidth(state, command);
    case 'setFieldValidation':
      return applySetFieldValidation(state, command);
    case 'setFieldVisibilityCondition':
      return applySetVisibilityCondition(state, command);
    case 'deleteField':
      return applyDeleteField(state, command);
    default:
      return refuse(
        state,
        `未知的指令：${String((command as { type?: unknown }).type)}`,
      );
  }
}
