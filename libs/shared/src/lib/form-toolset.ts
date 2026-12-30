import {
  FORM_FIELD_PROP_KEYS,
  FORM_FIELD_TYPES,
  FORM_FIELD_TYPE_LABELS,
  FORM_FIELD_VALIDATION_KEYS,
  FORM_FIELD_WIDTHS,
  FORM_CONDITION_OPERATORS,
  FormCommand,
  FormCommandResult,
  FormDesignerState,
  FormFieldType,
  FormFieldValidation,
  applyFormCommand,
  describeFormCondition,
  readDefaultFormFieldWidth,
} from './form-command';
import {
  FormFieldReference,
  FormFieldAccessSource,
  readFormFieldReferences,
} from './form-references';
import {
  isFormDataSourceFieldDefinition,
  isTableColumnFieldType,
} from './form';
import { WorkflowDefinition } from './workflow';
import { JsonSchema, WorkflowTool } from './workflow-toolset';

/**
 * The LLM-facing toolset for the form designer. It mirrors `WORKFLOW_TOOLSET`:
 * every mutation is a provider-agnostic tool (JSON Schema input) over the one
 * pure reducer {@link applyFormCommand}, plus read-only query tools.
 *
 * Argument naming: a tool that targets an existing field takes `fieldKey`;
 * `add_form_field` takes `key` for the key of the field it creates.
 */

function objectSchema(
  properties: Readonly<Record<string, JsonSchema>>,
  required: readonly string[],
): JsonSchema {
  return { additionalProperties: false, properties, required, type: 'object' };
}

const OPTION_INPUT_SCHEMA: JsonSchema = {
  description: '選項：label 顯示名稱，value 儲存值（省略時等於 label）。',
  items: objectSchema(
    { label: { type: 'string' }, value: { type: 'string' } },
    ['label'],
  ),
  type: 'array',
};

const COLUMN_INPUT_SCHEMA: JsonSchema = {
  description:
    '表格的欄。type 只能是 text、textarea、number、money、date、datetime、boolean、select、autocomplete；select／autocomplete 欄可帶 options。key 省略時自動產生。',
  items: objectSchema(
    {
      key: { type: 'string' },
      label: { type: 'string' },
      options: OPTION_INPUT_SCHEMA,
      required: { type: 'boolean' },
      type: {
        enum: [
          'text',
          'textarea',
          'number',
          'money',
          'date',
          'datetime',
          'boolean',
          'select',
          'autocomplete',
        ],
        type: 'string',
      },
    },
    ['label', 'type'],
  ),
  minItems: 1,
  type: 'array',
};

const PROPS_SCHEMA: JsonSchema = objectSchema(
  {
    addRowLabel: {
      description: '表格「新增列」按鈕文字（僅 table）。',
      type: ['string', 'null'],
    },
    displayAs: {
      description: "唯讀時以連結顯示（僅 text／textarea），'link'。",
      enum: ['link', null],
    },
    hidden: {
      description: '只存不顯示：值照存但畫面不渲染；不可同時必填。',
      type: ['boolean', 'null'],
    },
    masterDetail: {
      anyOf: [
        objectSchema(
          {
            summaryColumnKeys: {
              description: '清單上顯示的欄位 key，依序；至少一欄、不可重複。',
              items: { type: 'string' },
              minItems: 1,
              type: 'array',
            },
          },
          ['summaryColumnKeys'],
        ),
        { type: 'null' },
      ],
      description:
        '表格的填寫方式（僅 table）：給值＝「清單加明細」，清單只列這些欄，點一列在上方填完整內容，適合欄位多的表格；null＝「直接在表格填寫」。',
    },
    mode: {
      description: '單選或多選（僅 select／autocomplete）。',
      enum: ['single', 'multiple', null],
    },
    multiple: {
      description: '人員選擇可複選（僅 member）。',
      type: ['boolean', 'null'],
    },
    readonly: {
      description:
        '一律唯讀：填單與重送都不能改（例如系統自動帶入的欄位）；會清掉條件唯讀；沒有預設值時不可同時必填。',
      type: ['boolean', 'null'],
    },
    selectableMembers: {
      anyOf: [
        objectSchema(
          {
            sources: {
              description:
                '可選的人的來源，取聯集：SELF 填表人本人、OWN_ORG_UNITS 填表人任職的單位（含下層）、MANAGED_ORG_UNITS 填表人管理的單位（含下層）、DIRECT_REPORTS 填表人的直屬部屬。至少一個、不可重複。',
              items: objectSchema(
                {
                  type: {
                    enum: [
                      'SELF',
                      'OWN_ORG_UNITS',
                      'MANAGED_ORG_UNITS',
                      'DIRECT_REPORTS',
                    ],
                    type: 'string',
                  },
                },
                ['type'],
              ),
              minItems: 1,
              type: 'array',
            },
          },
          ['sources'],
        ),
        { type: 'null' },
      ],
      description:
        '限定可選的人（僅 member）：依組織圖的任職與主管設定，送出時伺服器會再檢查。null 表示不限制。',
    },
    text: {
      description:
        '文字標籤顯示的內容（僅 static_text，必填）：純文字，保留換行；http://、https://、mailto: 開頭的網址會變成連結，不支援 HTML。',
      type: 'string',
    },
  },
  [],
);

const NULLABLE_INTEGER: JsonSchema = { type: ['integer', 'null'] };

const VALIDATION_SCHEMA: JsonSchema = {
  ...objectSchema(
    {
      acceptedMimeTypes: {
        description:
          '允許的 MIME 類型（僅 file_upload），例如 application/pdf。',
        items: { type: 'string' },
        type: ['array', 'null'],
      },
      after: {
        anyOf: [
          objectSchema(
            {
              allowEqual: {
                description: '為 true 時相等也可以；預設必須嚴格晚於。',
                type: 'boolean',
              },
              errorMessage: { type: 'string' },
              fieldKey: {
                description: '要晚於的另一個同型日期欄位（date／datetime）。',
                type: 'string',
              },
            },
            ['fieldKey'],
          ),
          { type: 'null' },
        ],
        description:
          '日期順序（僅 date／datetime）：本欄必須晚於 fieldKey 指定的同型欄位，例如結束日期時間晚於開始日期時間。',
      },
      earliest: {
        anyOf: [
          objectSchema(
            {
              daysAgo: { type: 'integer' },
              errorMessage: { type: 'string' },
              monthsAgo: { type: 'integer' },
            },
            [],
          ),
          { type: 'null' },
        ],
        description:
          '最早可選日期（僅 date／datetime）：不可早於「今天往前推 monthsAgo 個月 daysAgo 天」，至少給一個且大於 0，monthsAgo 最多 1200、daysAgo 最多 36500。',
      },
      maxFiles: {
        ...NULLABLE_INTEGER,
        description: '附件數量上限（僅 file_upload）。',
      },
      maxLength: {
        ...NULLABLE_INTEGER,
        description: '字數上限（text／textarea）。',
      },
      maxRows: {
        ...NULLABLE_INTEGER,
        description: '最多列數（僅 table，不超過 100）。',
      },
      maximum: {
        description: '最大值（number／money）。',
        type: ['number', 'null'],
      },
      minLength: {
        ...NULLABLE_INTEGER,
        description: '字數下限（text／textarea）。',
      },
      minRows: { ...NULLABLE_INTEGER, description: '最少列數（僅 table）。' },
      minimum: {
        description: '最小值（number／money）。',
        type: ['number', 'null'],
      },
      noOverlap: {
        anyOf: [
          objectSchema(
            {
              endColumnKey: { type: 'string' },
              errorMessage: { type: 'string' },
              groupColumnKeys: {
                description:
                  '分組欄（例如申請人）；同一組的列才互相比較，空陣列＝所有列互比。',
                items: { type: 'string' },
                type: 'array',
              },
              startColumnKey: { type: 'string' },
            },
            ['groupColumnKeys', 'startColumnKey', 'endColumnKey'],
          ),
          { type: 'null' },
        ],
        description:
          '各列時間不可重疊（僅 table）：開始欄與結束欄必須是同型的 date／datetime 欄；首尾相接不算重疊。',
      },
      pattern: {
        description:
          '格式：整個值必須符合的正規表示式，不必寫 ^ 與 $，不可重複群組（text／textarea）。',
        type: ['string', 'null'],
      },
      patternErrorMessage: {
        description: '不符合 pattern 時顯示的訊息（需先有 pattern）。',
        type: ['string', 'null'],
      },
    },
    [],
  ),
  description:
    '要設定的驗證項目，只送要改的 key；null 表示清除。各型別可用的 key 見 list_field_types。',
};

export const FORM_TOOLSET: readonly WorkflowTool[] = [
  {
    description:
      '列出所有可新增的欄位型別，以及各型別可用的選項、驗證與設定項目、預設寬度。新增欄位前不確定型別時先呼叫。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
    name: 'list_field_types',
  },
  {
    description:
      '讀取目前表單的完整內容：每個欄位的 key、名稱、型別、是否必填、寬度（FULL／HALF／THIRD）、選項、驗證與顯示條件；有設定「案件主旨」時，caseTitleFieldKeys 依序列出組成主旨的欄位 key（這個工具組不能改它）。修改前先呼叫以確認欄位 key 與順序。',
    inputSchema: objectSchema({}, []),
    kind: 'query',
    name: 'get_form',
  },
  {
    description:
      '新增一個表單欄位。key 省略時依名稱自動產生；afterKey 指定插在哪個欄位之後，省略則加在最後。select／autocomplete／radio／checkbox 可帶 options（省略時預設兩個選項）；table 可帶 columns（省略時預設一個文字欄）。static_text（文字標籤）只顯示 props.text 的文字、沒有值，不能必填，也不能當條件；label 只是設計器裡的名稱，不會顯示在表單上。其他設定放 props，驗證放 validation。寬度預設與表單設計器相同：長文字、附件、表格、文字標籤為 FULL，其餘 HALF。',
    inputSchema: objectSchema(
      {
        afterKey: { type: ['string', 'null'] },
        columns: COLUMN_INPUT_SCHEMA,
        description: { type: 'string' },
        fieldType: { enum: [...FORM_FIELD_TYPES], type: 'string' },
        key: {
          description: '英文字母開頭，僅含英數與底線。',
          type: 'string',
        },
        label: { type: 'string' },
        options: OPTION_INPUT_SCHEMA,
        placeholder: { type: 'string' },
        props: PROPS_SCHEMA,
        required: { type: 'boolean' },
        validation: VALIDATION_SCHEMA,
      },
      ['fieldType', 'label'],
    ),
    kind: 'mutation',
    name: 'add_form_field',
  },
  {
    description:
      '修改既有欄位的名稱、說明、提示文字、是否必填、選項（整組取代，不含資料來源欄位）、表格的欄（整組取代，保留既有欄請帶回原 key）或 props。不能改欄位 key 與型別；要換型別請刪除後重新新增。description／placeholder 傳 null 清除。',
    inputSchema: objectSchema(
      {
        columns: COLUMN_INPUT_SCHEMA,
        description: { type: ['string', 'null'] },
        fieldKey: { type: 'string' },
        label: { type: 'string' },
        options: OPTION_INPUT_SCHEMA,
        placeholder: { type: ['string', 'null'] },
        props: PROPS_SCHEMA,
        required: { type: 'boolean' },
      },
      ['fieldKey'],
    ),
    kind: 'mutation',
    name: 'update_form_field',
  },
  {
    description:
      '移動欄位順序。toIndex 是移動後的位置（從 0 起算），afterKey 是要排在哪個欄位之後；兩者擇一。',
    inputSchema: objectSchema(
      {
        afterKey: { type: 'string' },
        fieldKey: { type: 'string' },
        toIndex: { type: 'integer' },
      },
      ['fieldKey'],
    ),
    kind: 'mutation',
    name: 'move_form_field',
  },
  {
    description:
      '設定欄位在表單上的寬度：FULL 整列、HALF 半列、THIRD 三分之一列。表格欄位必須是 FULL。',
    inputSchema: objectSchema(
      {
        fieldKey: { type: 'string' },
        width: { enum: [...FORM_FIELD_WIDTHS], type: 'string' },
      },
      ['fieldKey', 'width'],
    ),
    kind: 'mutation',
    name: 'set_field_width',
  },
  {
    description:
      '設定欄位的驗證規則：text／textarea 的 minLength、maxLength、pattern、patternErrorMessage；number／money 的 minimum、maximum；file_upload 的 maxFiles、acceptedMimeTypes；table 的 minRows、maxRows、noOverlap（各列時間不可重疊）；date／datetime 的 after（必須晚於另一個日期欄）、earliest（最早可選日期）。傳 null 清除該項。是否必填請用 update_form_field 的 required。',
    inputSchema: objectSchema(
      { fieldKey: { type: 'string' }, validation: VALIDATION_SCHEMA },
      ['fieldKey', 'validation'],
    ),
    kind: 'mutation',
    name: 'set_field_validation',
  },
  {
    description:
      '設定欄位的顯示條件：當另一個欄位（fieldKey）的值符合運算（operator）與 value 時才顯示本欄位；condition 傳 null 清除。大於／小於系列只能用在數字、金額、日期欄位；value 對選項欄位須是選項的儲存值，開關欄位用 true／false。不能引用自己、表格欄位，也不能造成循環。',
    inputSchema: objectSchema(
      {
        condition: {
          anyOf: [
            objectSchema(
              {
                fieldKey: { type: 'string' },
                operator: {
                  enum: [...FORM_CONDITION_OPERATORS],
                  type: 'string',
                },
                value: { type: ['string', 'number', 'boolean'] },
              },
              ['fieldKey', 'operator', 'value'],
            ),
            { type: 'null' },
          ],
        },
        fieldKey: { type: 'string' },
      },
      ['fieldKey', 'condition'],
    ),
    kind: 'mutation',
    name: 'set_field_visibility_condition',
  },
  {
    description:
      '刪除欄位。若流程的分流條件、簽核人、系統節點、欄位權限，或其他欄位的條件仍引用這個欄位，不會刪除，而是回傳需要使用者確認的清單，請把引用處告訴使用者並等待他在畫面上確認；確認後的刪除由畫面執行，你不需要也無法再呼叫一次。',
    inputSchema: objectSchema({ fieldKey: { type: 'string' } }, ['fieldKey']),
    kind: 'mutation',
    name: 'delete_form_field',
  },
];

export const FORM_TOOL_BY_NAME: ReadonlyMap<string, WorkflowTool> = new Map(
  FORM_TOOLSET.map((tool) => [tool.name, tool]),
);

// ── Snapshot ───────────────────────────────────────────────────────────────

export interface FormFieldSnapshot {
  readonly columns?: readonly {
    readonly key: string;
    readonly label: string;
    readonly required: boolean;
    readonly type: string;
  }[];
  readonly dataSource?: boolean;
  readonly description?: string;
  readonly hidden: boolean;
  readonly index: number;
  readonly key: string;
  readonly label: string;
  readonly options?: readonly {
    readonly label: string;
    readonly value: string;
  }[];
  readonly placeholder?: string;
  readonly readonly: boolean;
  readonly readonlyWhen: string | null;
  readonly required: boolean;
  readonly requiredWhen: string | null;
  readonly type: FormFieldType;
  /** Validation / table / file settings that are set, by key. */
  readonly validation: Readonly<Record<string, unknown>>;
  /** Plain-language summary of the visibility rule, or null when always shown. */
  readonly visibility: string | null;
  readonly visibleWhen: string | null;
  readonly width: string;
}

export interface FormSnapshot {
  /** The fields that make up a case title, in order; absent when none are set. */
  readonly caseTitleFieldKeys?: readonly string[];
  readonly fieldCount: number;
  readonly fields: readonly FormFieldSnapshot[];
}

export function readFormSnapshot(state: FormDesignerState): FormSnapshot {
  const fields = state.schema.fields;

  const { caseTitleFieldKeys } = state.uiSchema;

  return {
    ...(caseTitleFieldKeys?.length ? { caseTitleFieldKeys } : {}),
    fieldCount: fields.length,
    fields: fields.map((field, index): FormFieldSnapshot => {
      const record = field as unknown as Readonly<Record<string, unknown>>;
      const validationKeys = FORM_FIELD_VALIDATION_KEYS[field.type] ?? [];
      const validation = Object.fromEntries(
        [
          ...validationKeys,
          ...(field.type === 'select' || field.type === 'autocomplete'
            ? ['mode']
            : []),
          ...(field.type === 'member' ? ['multiple', 'selectableMembers'] : []),
          ...(field.type === 'table' ? ['addRowLabel', 'masterDetail'] : []),
          ...(field.type === 'text' || field.type === 'textarea'
            ? ['displayAs']
            : []),
          ...(field.type === 'static_text' ? ['text'] : []),
        ]
          .filter((key) => record[key] !== undefined)
          .map((key) => [key, record[key]]),
      );

      return {
        ...(field.type === 'table'
          ? {
              columns: field.columns.map((column) => ({
                key: column.fieldKey,
                label: column.label,
                required: column.required,
                type: column.type,
              })),
            }
          : {}),
        ...(isFormDataSourceFieldDefinition(field) ? { dataSource: true } : {}),
        ...(field.description ? { description: field.description } : {}),
        ...('options' in field && Array.isArray(field.options)
          ? { options: field.options }
          : {}),
        ...(field.placeholder ? { placeholder: field.placeholder } : {}),
        hidden: field.hidden === true,
        index,
        key: field.fieldKey,
        label: field.label,
        readonly: field.readonly === true,
        readonlyWhen: field.readonlyWhen ?? null,
        required: field.required,
        requiredWhen: field.requiredWhen ?? null,
        type: field.type,
        validation,
        visibility: field.visibleWhen
          ? `符合條件時才顯示：${describeFormCondition(field.visibleWhen, fields)}`
          : null,
        visibleWhen: field.visibleWhen ?? null,
        width:
          state.uiSchema.layout.find((item) => item.fieldKey === field.fieldKey)
            ?.width ?? readDefaultFormFieldWidth(field.type),
      };
    }),
  };
}

// ── Execution ──────────────────────────────────────────────────────────────

export interface FormToolConfirmation {
  readonly action: 'delete_form_field';
  readonly fieldKey: string;
  readonly fieldLabel: string;
  readonly references: readonly FormFieldReference[];
}

export type FormToolResult =
  | {
      readonly ok: true;
      readonly kind: 'mutation';
      readonly result: FormCommandResult;
      readonly snapshot: FormSnapshot;
    }
  | { readonly ok: true; readonly kind: 'query'; readonly data: unknown }
  | {
      readonly ok: true;
      readonly kind: 'confirmation';
      readonly confirmation: FormToolConfirmation;
    }
  | { readonly ok: false; readonly error: string };

export interface ExecuteFormToolOptions {
  /**
   * Field keys the user confirmed deleting in the UI. Only the host sets it,
   * after the user pressed confirm on the card a `confirmation` result asked
   * for; the model's input can never carry it.
   */
  readonly confirmedDeletions?: ReadonlySet<string>;
  /** Unsaved field access entries, read in addition to the definition's own. */
  readonly fieldAccess?: readonly FormFieldAccessSource[];
  /** The template's workflow; `null` when it has none yet. */
  readonly workflowDefinition: WorkflowDefinition | null;
}

type Input = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Input {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequiredString(input: Input, key: string): string {
  const value = input[key];

  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`缺少必要參數「${key}」（需為非空字串）。`);
  }

  return value;
}

function readOptionalString(input: Input, key: string): string | undefined {
  const value = input[key];

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new Error(`參數「${key}」必須是字串。`);
  }

  return value;
}

/** A nullable string: `undefined` = absent, `null` = clear. */
function readClearableString(
  input: Input,
  key: string,
): string | null | undefined {
  return input[key] === null ? null : readOptionalString(input, key);
}

function readOptionalBoolean(input: Input, key: string): boolean | undefined {
  const value = input[key];

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'boolean') {
    throw new Error(`參數「${key}」必須是 true 或 false。`);
  }

  return value;
}

function readObjectArray(
  input: Input,
  key: string,
): readonly Input[] | undefined {
  const value = input[key];

  if (value === undefined) {
    return undefined;
  }

  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`參數「${key}」必須是物件陣列。`);
  }

  return value;
}

function readOptions(
  input: Input,
): readonly { readonly label: string; readonly value?: string }[] | undefined {
  return readObjectArray(input, 'options')?.map((option) => ({
    label: readRequiredString(option, 'label'),
    ...(readOptionalString(option, 'value') === undefined
      ? {}
      : { value: readOptionalString(option, 'value') as string }),
  }));
}

function readColumns(input: Input): FormCommandColumns | undefined {
  return readObjectArray(input, 'columns')?.map((column) => {
    const type = readRequiredString(column, 'type');

    if (!isTableColumnFieldType(type as FormFieldType)) {
      throw new Error(`表格欄不支援型別「${type}」。`);
    }

    return {
      ...(readOptionalString(column, 'key') === undefined
        ? {}
        : { key: readOptionalString(column, 'key') as string }),
      label: readRequiredString(column, 'label'),
      ...(readOptions(column) === undefined
        ? {}
        : { options: readOptions(column) }),
      ...(readOptionalBoolean(column, 'required') === undefined
        ? {}
        : { required: readOptionalBoolean(column, 'required') }),
      type: type as FormCommandColumns[number]['type'],
    };
  });
}

type FormCommandColumns = NonNullable<
  Extract<FormCommand, { type: 'addField' }>['columns']
>;

function readPassThrough(
  input: Input,
  key: string,
): Readonly<Record<string, unknown>> | undefined {
  const value = input[key];

  if (value === undefined) {
    return undefined;
  }

  if (!isRecord(value)) {
    throw new Error(`參數「${key}」必須是物件。`);
  }

  return value;
}

function readProps(
  input: Input,
): Extract<FormCommand, { type: 'addField' }>['props'] {
  return readPassThrough(input, 'props') as Extract<
    FormCommand,
    { type: 'addField' }
  >['props'];
}

function readValidation(
  input: Input,
  key = 'validation',
): FormFieldValidation | undefined {
  return readPassThrough(input, key) as FormFieldValidation | undefined;
}

function buildCommand(name: string, input: Input): FormCommand {
  switch (name) {
    case 'add_form_field': {
      const fieldType = readRequiredString(input, 'fieldType') as FormFieldType;
      const afterKey = readClearableString(input, 'afterKey');
      const key = readOptionalString(input, 'key');
      const description = readOptionalString(input, 'description');
      const placeholder = readOptionalString(input, 'placeholder');
      const required = readOptionalBoolean(input, 'required');

      return {
        ...(afterKey === undefined ? {} : { afterKey }),
        ...(input['columns'] === undefined
          ? {}
          : { columns: readColumns(input) }),
        ...(description === undefined ? {} : { description }),
        fieldType,
        ...(key === undefined ? {} : { key }),
        label: readRequiredString(input, 'label'),
        ...(input['options'] === undefined
          ? {}
          : { options: readOptions(input) }),
        ...(placeholder === undefined ? {} : { placeholder }),
        ...(input['props'] === undefined ? {} : { props: readProps(input) }),
        ...(required === undefined ? {} : { required }),
        type: 'addField',
        ...(input['validation'] === undefined
          ? {}
          : { validation: readValidation(input) }),
      };
    }
    case 'update_form_field': {
      const label = readOptionalString(input, 'label');
      const description = readClearableString(input, 'description');
      const placeholder = readClearableString(input, 'placeholder');
      const required = readOptionalBoolean(input, 'required');

      return {
        key: readRequiredString(input, 'fieldKey'),
        patch: {
          ...(input['columns'] === undefined
            ? {}
            : { columns: readColumns(input) }),
          ...(description === undefined ? {} : { description }),
          ...(label === undefined ? {} : { label }),
          ...(input['options'] === undefined
            ? {}
            : { options: readOptions(input) }),
          ...(placeholder === undefined ? {} : { placeholder }),
          ...(input['props'] === undefined ? {} : { props: readProps(input) }),
          ...(required === undefined ? {} : { required }),
        },
        type: 'updateField',
      };
    }
    case 'move_form_field': {
      const afterKey = readOptionalString(input, 'afterKey');
      const rawToIndex = input['toIndex'];

      if (rawToIndex !== undefined && typeof rawToIndex !== 'number') {
        throw new Error('參數「toIndex」必須是整數。');
      }

      // Read explicitly: hosts that compile without strictNullChecks do not
      // narrow the check above.
      const toIndex: number | undefined =
        typeof rawToIndex === 'number' ? rawToIndex : undefined;

      return {
        ...(afterKey === undefined ? {} : { afterKey }),
        key: readRequiredString(input, 'fieldKey'),
        ...(toIndex === undefined ? {} : { toIndex }),
        type: 'moveField',
      };
    }
    case 'set_field_width':
      return {
        key: readRequiredString(input, 'fieldKey'),
        type: 'setFieldWidth',
        width: readRequiredString(input, 'width') as 'FULL' | 'HALF' | 'THIRD',
      };
    case 'set_field_validation': {
      const validation = readValidation(input);

      if (validation === undefined) {
        throw new Error('缺少必要參數「validation」。');
      }

      return {
        key: readRequiredString(input, 'fieldKey'),
        type: 'setFieldValidation',
        validation,
      };
    }
    case 'set_field_visibility_condition': {
      const rawCondition = input['condition'];

      if (rawCondition !== null && !isRecord(rawCondition)) {
        throw new Error('參數「condition」必須是物件或 null。');
      }

      const condition: Input | null = isRecord(rawCondition)
        ? rawCondition
        : null;

      return {
        condition:
          condition === null
            ? null
            : {
                fieldKey: readRequiredString(condition, 'fieldKey'),
                operator: readRequiredString(
                  condition,
                  'operator',
                ) as (typeof FORM_CONDITION_OPERATORS)[number],
                value: condition['value'] as boolean | number | string,
              },
        key: readRequiredString(input, 'fieldKey'),
        type: 'setFieldVisibilityCondition',
      };
    }
    default:
      throw new Error(`未知的工具：${name}`);
  }
}

function readFieldTypeCatalog(): readonly Readonly<Record<string, unknown>>[] {
  return FORM_FIELD_TYPES.map((type) => ({
    allowedAsTableColumn: isTableColumnFieldType(type),
    defaultWidth: readDefaultFormFieldWidth(type),
    label: FORM_FIELD_TYPE_LABELS[type],
    props: FORM_FIELD_PROP_KEYS[type],
    supportsOptions:
      type === 'select' ||
      type === 'autocomplete' ||
      type === 'radio' ||
      type === 'checkbox',
    type,
    validation: FORM_FIELD_VALIDATION_KEYS[type] ?? [],
  }));
}

function readToolError(error: unknown): string {
  return error instanceof Error ? error.message : '工具執行發生未知錯誤。';
}

function executeDelete(
  state: FormDesignerState,
  input: Input,
  options: ExecuteFormToolOptions,
): FormToolResult {
  const fieldKey = readRequiredString(input, 'fieldKey');
  const field = state.schema.fields.find((item) => item.fieldKey === fieldKey);

  if (!field) {
    return { error: `找不到欄位「${fieldKey}」。`, ok: false };
  }

  const references = readFormFieldReferences(fieldKey, {
    fieldAccess: options.fieldAccess,
    schema: state.schema,
    workflowDefinition: options.workflowDefinition,
  });

  if (
    references.length > 0 &&
    options.confirmedDeletions?.has(fieldKey) !== true
  ) {
    return {
      confirmation: {
        action: 'delete_form_field',
        fieldKey,
        fieldLabel: field.label,
        references,
      },
      kind: 'confirmation',
      ok: true,
    };
  }

  return finalize(
    applyFormCommand(state, { key: fieldKey, type: 'deleteField' }),
  );
}

function finalize(result: FormCommandResult): FormToolResult {
  return result.error
    ? { error: result.error, ok: false }
    : {
        kind: 'mutation',
        ok: true,
        result,
        snapshot: readFormSnapshot(result.state),
      };
}

/**
 * Runs one tool call against the form state. Mutations return the new state
 * plus a fresh snapshot; queries return read-only data; `delete_form_field` on
 * a referenced field returns a `confirmation` instead of deleting.
 */
export async function executeFormTool(
  state: FormDesignerState,
  toolName: string,
  rawInput: unknown,
  options: ExecuteFormToolOptions,
): Promise<FormToolResult> {
  const tool = FORM_TOOL_BY_NAME.get(toolName);

  if (!tool) {
    return { error: `未知的工具：${toolName}`, ok: false };
  }

  const input = isRecord(rawInput) ? rawInput : {};

  try {
    if (toolName === 'list_field_types') {
      return { data: readFieldTypeCatalog(), kind: 'query', ok: true };
    }

    if (toolName === 'get_form') {
      return { data: readFormSnapshot(state), kind: 'query', ok: true };
    }

    if (toolName === 'delete_form_field') {
      return executeDelete(state, input, options);
    }

    return finalize(applyFormCommand(state, buildCommand(toolName, input)));
  } catch (error: unknown) {
    return { error: readToolError(error), ok: false };
  }
}
