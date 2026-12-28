import { isFormDateRuleFieldType } from './form-value-rules';

export interface FormDefinitionSchema {
  readonly fields: readonly FormFieldDefinition[];
  readonly schemaVersion: 1;
}

export type FormFieldDefinition =
  | TextFieldDefinition
  | NumberFieldDefinition
  | DateFieldDefinition
  | SelectFieldDefinition
  | AutoCompleteFieldDefinition
  | RadioFieldDefinition
  | CheckboxFieldDefinition
  | BooleanFieldDefinition
  | FileUploadFieldDefinition
  | MemberFieldDefinition
  | OrgUnitFieldDefinition
  | StaticTextFieldDefinition
  | TableFieldDefinition;

interface BaseFormFieldDefinition<TType extends string> {
  readonly defaultValue?: FormFieldValue;
  readonly description?: string;
  readonly fieldKey: string;
  /**
   * 可篩選：列表查詢可依此欄位篩選（頂層欄位另可排序），見 ADR 25。勾選後此
   * 欄位的 key 與型別在之後的版本不能再改，且值在每次寫入時都檢查型別
   * （{@link checkFilterableFieldValue}）。可用型別見
   * {@link isFilterableFieldType}；table 欄也可勾選。
   */
  readonly filterable?: boolean;
  /**
   * 只存不顯示：值照存進 `form_data`，填寫、唯讀、重送畫面都不渲染；供宿主
   * 系統放技術欄位（單據編號、版本等）。不是權限邊界 — API 回傳的 `formData`
   * 仍包含這個值。條件（`visibleWhen` 等）仍可引用它；與 `visibleWhen` 同時
   * 設定時以 `hidden` 為準；不可與 `required: true` 並用，也不支援 table 欄。
   */
  readonly hidden?: boolean;
  readonly label: string;
  readonly placeholder?: string;
  /**
   * 一律唯讀：申請人填單與退回重送時都不能改這個欄位的值（例如由系統自動帶入
   * 的欄位）。其餘行為與 `readonlyWhen` 成立時完全一樣：簽核人補填畫面也一併
   * 鎖住，所以被簽核關卡開成補填（`fieldAccess` FILL）的欄位不能設
   * `readonly: true`（發布時檢查，同 `readonlyWhen`）。不可與 `readonlyWhen`
   * 並用；不可與 `required: true` 並用，除非有 `defaultValue`（否則申請人填
   * 不了、必填又送不出去）。可以設在整個 table 欄位上（列不能增刪、格子不能
   * 改），但不能設在表格裡的單一欄（column）上。設計器不寫 `readonly: false`。
   *
   * 只是畫面上唯讀，不是權限邊界：與 `readonlyWhen` 一樣，伺服器不檢查，直接
   * 呼叫 API 的人仍可送出不同的值。
   */
  readonly readonly?: boolean;
  readonly readonlyWhen?: string;
  readonly required: boolean;
  /**
   * 未填必填欄位時顯示的提示；未設定時由渲染器使用預設文字
   * （「<標題>為必填欄位。」）。只影響填寫畫面的驗證訊息。
   */
  readonly requiredErrorMessage?: string;
  readonly requiredWhen?: string;
  readonly type: TType;
  readonly visibleWhen?: string;
}

/**
 * The value contract every non-table field keeps, and the only shape a table
 * cell may hold. Table rows are records of these primitives, so the "no
 * `{ value, label }` in stored form data" rule holds inside tables too.
 */
export type FormTableCellValue =
  boolean | number | string | readonly string[] | null;

/**
 * One table row. Keys are column keys; rows carry no identity of their own —
 * array order is display order (see ADR 16 §3.2).
 */
export type FormTableRowValue = Readonly<Record<string, FormTableCellValue>>;

export type FormFieldValue = FormTableCellValue | readonly FormTableRowValue[];

export type TextFieldDefinition = BaseFormFieldDefinition<
  'text' | 'textarea'
> & {
  /**
   * 唯讀畫面以連結呈現：值仍是字串，條件與驗證不變。只有站內相對路徑或
   * `http(s)://` 網址會變成連結，其他值照純文字顯示。不支援 table 欄。
   */
  readonly displayAs?: 'link';
  /** 字數上限，以字元（code point）計。送出時前後端都會檢查。 */
  readonly maxLength?: number;
  /** 字數下限，以字元（code point）計；空值交給 `required` 判斷。 */
  readonly minLength?: number;
  /**
   * 格式：整個值必須符合的正規表示式，不用自己寫 `^`／`$`（同 HTML `pattern`），
   * 以 `u` 旗標比對。送出時前後端都會檢查，空值不檢查。
   */
  readonly pattern?: string;
  /** 不符合 `pattern` 時給填寫者看的訊息；沒填時顯示預設訊息。 */
  readonly patternErrorMessage?: string;
};

export type NumberFieldDefinition = BaseFormFieldDefinition<
  'number' | 'money'
> & {
  readonly maximum?: number;
  readonly minimum?: number;
};

/**
 * 日期順序：此欄的值必須晚於同一層另一個日期欄的值（頂層欄指向頂層欄，
 * 表格欄指向同表的另一欄）。兩欄必須同型（都是 `date` 或都是 `datetime`），
 * 且不可指向自己。任一邊沒填或無法解析時不檢查，空值交給 `required`。
 * 送出時前後端都會檢查（{@link isDateAfterViolated}）。
 */
export interface DateAfterDefinition {
  /**
   * 同為 `true` 時相等可以過；預設嚴格晚於（同一天時開始時間不早於結束時間
   * 就擋）。
   */
  readonly allowEqual?: boolean;
  /** 不符合時給填寫者看的訊息；沒填時顯示預設訊息。 */
  readonly errorMessage?: string;
  /** 被比較的欄位 key。 */
  readonly fieldKey: string;
}

/**
 * 最早可選日期：值的日期不可早於「今天 − `monthsAgo` 個月 − `daysAgo` 天」。
 * 兩個都是非負整數，至少給一個且不全為 0。`datetime` 先換成組織時區的日期
 * 再比，`date` 直接用；月份相減遇月底取該月最後一天。送出、退回重送與簽核人
 * 補填都用當下的今天檢查（{@link readDateEarliestViolation}），但只檢查「這次動作
 * 寫進來的值」：要同時是這次的人能寫的欄格，而且跟已存的值不同。已存的日期、簽核人
 * 才能改的開放欄、申請人才能改的欄格，都不會因為限制日往後移而讓這一關過不去。
 */
export interface DateEarliestDefinition {
  readonly daysAgo?: number;
  /** 不符合時給填寫者看的訊息；沒填時顯示預設訊息。 */
  readonly errorMessage?: string;
  readonly monthsAgo?: number;
}

export type DateFieldDefinition = BaseFormFieldDefinition<
  'date' | 'datetime'
> & {
  /** 必須晚於同一層的另一個日期欄；見 {@link DateAfterDefinition}。 */
  readonly after?: DateAfterDefinition;
  /** 不可早於「今天往前推」的日期；見 {@link DateEarliestDefinition}。 */
  readonly earliest?: DateEarliestDefinition;
};

export type FormSelectionMode = 'multiple' | 'single';

export interface FormDataSourceReference {
  readonly bindings: readonly FormDataSourceBinding[];
  readonly key: string;
  readonly version: number;
}

export type FormDataSourceBindingSource =
  | {
      readonly fieldKey: string;
      readonly kind: 'FIELD';
    }
  | {
      readonly kind: 'CONSTANT';
      readonly value: boolean | number | string | null;
    }
  | {
      readonly columnKey: string;
      readonly kind: 'ROW_FIELD';
    }
  | {
      /**
       * A cel-v2 expression over `form` (and `row` inside a table column)
       * whose result fills the parameter (ADR 22 §3.7). Always cel-v2, built-in
       * functions only; evaluated only by the backend, from the stored schema.
       */
      readonly expression: string;
      readonly kind: 'EXPRESSION';
    };

/** Every `FormDataSourceBindingSource` kind this version understands. */
export const FORM_DATA_SOURCE_BINDING_KINDS = [
  'CONSTANT',
  'EXPRESSION',
  'FIELD',
  'ROW_FIELD',
] as const satisfies readonly FormDataSourceBindingSource['kind'][];

export type FormDataSourceBindingKind =
  (typeof FORM_DATA_SOURCE_BINDING_KINDS)[number];

/**
 * Whether `kind` is a binding source this version understands. A schema
 * written by a newer version may carry one it does not; readers must treat
 * that binding as unusable instead of guessing (docs/24 §2.8).
 */
export const isFormDataSourceBindingKind = (
  kind: unknown,
): kind is FormDataSourceBindingKind =>
  typeof kind === 'string' &&
  (FORM_DATA_SOURCE_BINDING_KINDS as readonly string[]).includes(kind);

export interface FormDataSourceBinding {
  readonly from: FormDataSourceBindingSource;
  readonly parameter: string;
}

export type FormFieldOptionSource =
  | {
      readonly dataSource?: never;
      readonly options: readonly FormFieldOption[];
    }
  | {
      readonly dataSource: FormDataSourceReference;
      readonly options?: never;
    };

export type SelectFieldDefinition = BaseFormFieldDefinition<'select'> &
  FormFieldOptionSource & {
    readonly mode?: FormSelectionMode;
  };

export type AutoCompleteFieldDefinition =
  BaseFormFieldDefinition<'autocomplete'> &
    FormFieldOptionSource & {
      readonly mode?: FormSelectionMode;
    };

export type RadioFieldDefinition = BaseFormFieldDefinition<'radio'> &
  FormFieldOptionSource;

export type CheckboxFieldDefinition = BaseFormFieldDefinition<'checkbox'> &
  FormFieldOptionSource;

export type FormOptionFieldDefinition =
  | SelectFieldDefinition
  | AutoCompleteFieldDefinition
  | RadioFieldDefinition
  | CheckboxFieldDefinition;

export interface FormFieldOption {
  /**
   * The page the option stands for, for example the case or document it names.
   * Only a DataSource sets it. Read-only pages show the chosen option as a link
   * to it when it is a site-relative path or an `http(s)` URL; anything else
   * stays plain text. It grants nothing: the page checks its own permission.
   */
  readonly href?: string | null;
  readonly label: string;
  readonly value: string;
}

export type FormDataSourceValueSnapshot = {
  readonly bindingHash: string;
  readonly dataSourceKey: string;
  readonly dataSourceVersion: number;
  readonly options: readonly FormFieldOption[];
  /**
   * The policy the source declared when this snapshot was written. Once the
   * source leaves the registry its descriptor is gone, so without this record
   * there is no way to tell whether reusing the snapshot would quietly skip an
   * `ALWAYS` revalidation. Optional because snapshots persisted before this
   * field existed must keep loading.
   */
  readonly revalidationPolicy?: 'ALWAYS' | 'WHEN_VALUE_OR_BINDINGS_CHANGE';
  readonly validatedAt: string;
};

export type FormDataSourceValueSnapshots = Readonly<
  Record<string, FormDataSourceValueSnapshot>
>;

export type BooleanFieldDefinition = BaseFormFieldDefinition<'boolean'>;

/**
 * Leads the message of a submission the server refuses because a
 * `file_upload` value names an attachment the case may not take: one uploaded
 * by someone other than its applicant, or one that belongs to another case.
 * A client matches it to show its own copy instead of the server's text.
 */
export const ATTACHMENT_NOT_BINDABLE_ERROR_CODE = 'ATTACHMENT_NOT_BINDABLE';

export type FileUploadFieldDefinition =
  BaseFormFieldDefinition<'file_upload'> & {
    readonly acceptedMimeTypes?: readonly string[];
    readonly maxFiles?: number;
  };

/**
 * 人員選擇. The stored value is a member id (`multiple` unset or `false`) or an
 * array of member ids (`multiple: true`) — ids only, never `{ id, name }`, so
 * the same value feeds a `DYNAMIC_FORM` approver resolver unchanged. Names are
 * resolved for display at render time. Not a table column type in V1.
 */
export type MemberFieldDefinition = BaseFormFieldDefinition<'member'> & {
  readonly multiple?: boolean;
  /**
   * Who the picker offers and the server accepts. Absent means anyone in the
   * host's directory (no restriction). When set, the allowed people are the
   * union of `sources`, read for the person filling the field in as of the
   * organization's today; a source of a type this version does not know adds
   * nobody, so a template saved by a newer version only ever narrows here.
   */
  readonly selectableMembers?: MemberSelectableMembers;
};

/**
 * One group of people a member field may offer, read for the filler:
 *
 * - `SELF`: the filler.
 * - `OWN_ORG_UNITS`: everyone with an effective membership in an org unit the
 *   filler has an effective membership in, or in any unit below it.
 * - `MANAGED_ORG_UNITS`: the same for the org units whose effective
 *   `ORG_UNIT` manager resolution names the filler (any priority).
 * - `DIRECT_REPORTS`: the members whose effective `MEMBER` manager resolution
 *   names the filler (any priority).
 *
 * An object rather than a string so that a source carrying its own settings
 * can be added later without changing the shape.
 */
export type MemberSelectableSource =
  | { readonly type: 'SELF' }
  | { readonly type: 'OWN_ORG_UNITS' }
  | { readonly type: 'MANAGED_ORG_UNITS' }
  | { readonly type: 'DIRECT_REPORTS' };

export type MemberSelectableSourceType = MemberSelectableSource['type'];

/** The `selectableMembers` setting of a member field. */
export interface MemberSelectableMembers {
  /** Not empty and without repeats (schema lint). */
  readonly sources: readonly MemberSelectableSource[];
}

/** Every `MemberSelectableSource['type']` this version understands. */
export const MEMBER_SELECTABLE_SOURCE_TYPES = [
  'SELF',
  'OWN_ORG_UNITS',
  'MANAGED_ORG_UNITS',
  'DIRECT_REPORTS',
] as const satisfies readonly MemberSelectableSourceType[];

/** Whether `value` names a source type this version understands. */
export function isMemberSelectableSourceType(
  value: unknown,
): value is MemberSelectableSourceType {
  return (
    typeof value === 'string' &&
    (MEMBER_SELECTABLE_SOURCE_TYPES as readonly string[]).includes(value)
  );
}

/**
 * The source types of a `selectableMembers` setting that this version
 * understands, without repeats, in their given order. A malformed setting or an
 * unknown type contributes none, so what is read here can only narrow the
 * people a field allows. `null` when the field sets no restriction at all.
 */
export function readMemberSelectableSourceTypes(
  selectableMembers: unknown,
): readonly MemberSelectableSourceType[] | null {
  if (typeof selectableMembers === 'undefined' || selectableMembers === null) {
    return null;
  }

  const sources =
    typeof selectableMembers === 'object' &&
    Array.isArray((selectableMembers as { sources?: unknown }).sources)
      ? (selectableMembers as { sources: readonly unknown[] }).sources
      : [];

  return sources.reduce<readonly MemberSelectableSourceType[]>(
    (types, source) => {
      const type =
        typeof source === 'object' && source !== null
          ? (source as { type?: unknown }).type
          : undefined;

      return isMemberSelectableSourceType(type) && !types.includes(type)
        ? [...types, type]
        : types;
    },
    [],
  );
}

/**
 * 組織選擇. The stored value is a single organization unit id (string) — id
 * only, so it feeds a `FORM_ORG_UNIT_MANAGER` approver resolver unchanged.
 * `multiple` is not supported and it is not a table column type.
 */
export type OrgUnitFieldDefinition = BaseFormFieldDefinition<'org_unit'>;

/**
 * 文字標籤: text shown on the form, for instructions and links. It holds no
 * value — nothing is submitted or stored for it, so it cannot be required,
 * compared with, filtered on, bound or filled in by an approver. `label` only
 * names it in the designer; the form shows `text`: plain text that keeps its
 * line breaks, where `http://`, `https://` and `mailto:` addresses become links
 * and HTML is shown as typed. Not a table column type.
 */
export type StaticTextFieldDefinition =
  BaseFormFieldDefinition<'static_text'> & {
    readonly text: string;
  };

/** Longest `text` of a `static_text` field, in characters. */
export const STATIC_TEXT_MAX_LENGTH = 2000;

/**
 * Field types a table column may use. `radio`, `checkbox`, `file_upload` and
 * nested `table` are intentionally excluded (ADR 16 §3.10); opening any of
 * them later is an additive change.
 */
export type TableColumnDefinition =
  | TextFieldDefinition
  | NumberFieldDefinition
  | DateFieldDefinition
  | SelectFieldDefinition
  | AutoCompleteFieldDefinition
  | BooleanFieldDefinition;

/**
 * The column types the structural lint accepts.
 */
export const TABLE_COLUMN_FIELD_TYPES: readonly TableColumnDefinition['type'][] =
  [
    'autocomplete',
    'boolean',
    'date',
    'datetime',
    'money',
    'number',
    'select',
    'text',
    'textarea',
  ];

/**
 * Hard ceiling on table rows, matching the 65,536 byte `formDataJson` GraphQL
 * input limit (ADR 14 §3.12). A table without `maxRows` is capped here.
 */
export const FORM_TABLE_MAX_ROWS = 100;

/**
 * Opt-in master-detail display for a table field. The table below lists only
 * the summary columns; picking a row shows every column of that row in an
 * editor above it. Only display changes: the value, validation and paths are
 * the same as the plain table's.
 */
export interface TableMasterDetailDefinition {
  /**
   * Column `fieldKey`s the row list shows, in this order. Must be non-empty,
   * each must name a column of the table, and none may repeat.
   */
  readonly summaryColumnKeys: readonly string[];
}

/**
 * 各列時間不可重疊：同一組（`groupColumnKeys` 的值都相同）的列，開始～結束的
 * 區間不能互相重疊。`startColumnKey`／`endColumnKey` 必須是本表同型的 `date`
 * 或 `datetime` 欄；`groupColumnKeys` 可以是空的（所有列互比），每個 key 都要
 * 是本表的欄，且不可與開始／結束欄重複。
 *
 * - `datetime`：半開區間 [開始, 結束)，首尾相接不算重疊，跨日照實際時間比。
 * - `date`：整天、含頭尾 [開始, 結束]，同一天算重疊。
 * - 分組格是空的、缺開始或結束、無法解析、結束不晚於開始（`datetime`）或結束
 *   早於開始（`date`）的列不參與，各自由必填與日期順序規則回報。
 *
 * 送出時前後端都會檢查（{@link findTableRowOverlaps}）。
 */
export interface TableNoOverlapDefinition {
  /** 不符合時給填寫者看的訊息；沒填時顯示預設訊息。 */
  readonly errorMessage?: string;
  readonly endColumnKey: string;
  /** 分組欄（例如申請人）；空陣列＝所有列互比。 */
  readonly groupColumnKeys: readonly string[];
  readonly startColumnKey: string;
}

export type TableFieldDefinition = BaseFormFieldDefinition<'table'> & {
  readonly addRowLabel?: string;
  readonly columns: readonly TableColumnDefinition[];
  /**
   * Prefilled rows are out of scope for V1; initial rows come from `minRows`
   * multiplied by each column's own `defaultValue`.
   */
  readonly defaultValue?: never;
  /**
   * Show the table as a row list plus an editor for the picked row. Without
   * it the table renders as one grid of editable cells, as before.
   */
  readonly masterDetail?: TableMasterDetailDefinition;
  readonly maxRows?: number;
  readonly minRows?: number;
  /** 各列時間不可重疊；見 {@link TableNoOverlapDefinition}。 */
  readonly noOverlap?: TableNoOverlapDefinition;
};

/**
 * Keeps `masterDetail.summaryColumnKeys` in step with a table's columns after
 * they change from `previousColumns` (default: the table's own columns) to
 * `field.columns`. Each summary entry follows its column, not its key: a
 * renamed column keeps its place in the list, a removed one leaves it, an
 * entry naming no column is dropped, two entries for one column collapse, and
 * a list left empty drops `masterDetail`, so the table renders as the plain
 * grid. Two columns may share a key mid-edit; their entries stay apart and
 * follow each column on, though while the keys are equal the two may trade
 * places in the list. A table without `masterDetail`, or whose list
 * already matches, is returned as given.
 */
export function syncTableMasterDetailColumns(
  field: TableFieldDefinition,
  previousColumns: readonly TableColumnDefinition[] = field.columns,
): TableFieldDefinition {
  const summaryColumnKeys = field.masterDetail?.summaryColumnKeys;

  if (!Array.isArray(summaryColumnKeys)) {
    return field;
  }

  const columnMap = mapTableColumns(previousColumns, field.columns);
  const nextIndexes = summaryColumnKeys.reduce<readonly number[]>(
    (picked, columnKey, entryIndex) => {
      const occurrence = summaryColumnKeys
        .slice(0, entryIndex)
        .filter((earlierKey) => earlierKey === columnKey).length;
      const previousIndex = previousColumns
        .map((column, index) => (column.fieldKey === columnKey ? index : -1))
        .filter((index) => index >= 0)[occurrence];
      const nextIndex =
        previousIndex === undefined ? undefined : columnMap[previousIndex];

      return nextIndex === undefined ||
        nextIndex === null ||
        picked.includes(nextIndex)
        ? picked
        : [...picked, nextIndex];
    },
    [],
  );
  const nextKeys = nextIndexes.map(
    (index) => field.columns[index]?.fieldKey ?? '',
  );

  if (
    nextKeys.length === summaryColumnKeys.length &&
    nextKeys.every((columnKey, index) => columnKey === summaryColumnKeys[index])
  ) {
    return field;
  }

  if (nextKeys.length === 0) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { masterDetail: _removed, ...rest } = field;

    return rest;
  }

  return {
    ...field,
    masterDetail: { ...field.masterDetail, summaryColumnKeys: nextKeys },
  };
}

/**
 * Where each previous column went, by index (`null`: removed). A column is
 * found by identity first (the designer keeps an untouched column's object),
 * then by key, then — when the count is unchanged — at its own position,
 * which is how an edited column, a rename included, is followed.
 */
function mapTableColumns(
  previous: readonly TableColumnDefinition[],
  next: readonly TableColumnDefinition[],
): readonly (number | null)[] {
  const assign = (
    current: readonly (number | null)[],
    match: (
      column: TableColumnDefinition,
      index: number,
      mapped: readonly (number | null)[],
    ) => number,
  ): readonly (number | null)[] =>
    previous.reduce<readonly (number | null)[]>((mapped, column, index) => {
      if (mapped[index] !== null) {
        return mapped;
      }

      const found = match(column, index, mapped);

      return found < 0 || mapped.includes(found)
        ? mapped
        : mapped.map((value, position) => (position === index ? found : value));
    }, current);
  const byIdentity = assign(
    previous.map((): number | null => null),
    (column) => next.indexOf(column),
  );
  const byKey = assign(byIdentity, (column, _, mapped) =>
    next.findIndex(
      (candidate, index) =>
        candidate.fieldKey === column.fieldKey && !mapped.includes(index),
    ),
  );

  return previous.length === next.length
    ? assign(byKey, (_, index) => index)
    : byKey;
}

function withoutKeys<T extends object>(value: T, keys: readonly string[]): T {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key)),
  ) as T;
}

/**
 * Keeps the date rules of a table in step with its columns after they change
 * from `previousColumns` (default: the table's own columns) to `field.columns`:
 * the columns `noOverlap` and a column's `after` name follow their column
 * through a rename (found as `syncTableMasterDetailColumns` finds a column), a
 * rule whose column is gone, or no longer a date column of the type it needs
 * (the start and end of `noOverlap` one type, an `after` target the type of its
 * own column), is dropped, a group column that is gone, or is now the start or
 * end, leaves the group, and `after` / `earliest` on a column that is no longer
 * a date column go. A table without these settings, or whose settings already
 * match, is returned as given.
 */
export function syncTableDateRuleColumns(
  field: TableFieldDefinition,
  previousColumns: readonly TableColumnDefinition[] = field.columns,
): TableFieldDefinition {
  const columnMap = mapTableColumns(previousColumns, field.columns);
  const followKey = (key: string): string | null => {
    const previousIndex = previousColumns.findIndex(
      (column) => column.fieldKey === key,
    );

    if (previousIndex < 0) {
      return field.columns.some((column) => column.fieldKey === key)
        ? key
        : null;
    }

    const nextIndex = columnMap[previousIndex];

    return typeof nextIndex === 'number'
      ? (field.columns[nextIndex]?.fieldKey ?? null)
      : null;
  };
  const typeOf = (key: string | null): string | undefined =>
    key === null
      ? undefined
      : field.columns.find((column) => column.fieldKey === key)?.type;
  const columns = field.columns.map((column): TableColumnDefinition => {
    if (!('after' in column) && !('earliest' in column)) {
      return column;
    }

    if (!isFormDateRuleFieldType(column.type)) {
      return withoutKeys(column, ['after', 'earliest']);
    }

    const after = (column as DateFieldDefinition).after;

    if (after === undefined) {
      return column;
    }

    const target = followKey(after.fieldKey);

    if (
      target === null ||
      target === column.fieldKey ||
      typeOf(target) !== column.type
    ) {
      return withoutKeys(column, ['after']);
    }

    return target === after.fieldKey
      ? column
      : ({
          ...column,
          after: { ...after, fieldKey: target },
        } as DateFieldDefinition);
  });
  const rule = field.noOverlap;
  const start = rule ? followKey(rule.startColumnKey) : null;
  const end = rule ? followKey(rule.endColumnKey) : null;
  const startType = typeOf(start);
  const noOverlap: TableNoOverlapDefinition | undefined =
    rule !== undefined &&
    start !== null &&
    end !== null &&
    start !== end &&
    isFormDateRuleFieldType(startType) &&
    typeOf(end) === startType
      ? {
          ...rule,
          endColumnKey: end,
          groupColumnKeys: rule.groupColumnKeys
            .map(followKey)
            .filter(
              (key, index, keys): key is string =>
                key !== null &&
                key !== start &&
                key !== end &&
                keys.indexOf(key) === index,
            ),
          startColumnKey: start,
        }
      : undefined;

  return columns.every((column, index) => column === field.columns[index]) &&
    JSON.stringify(noOverlap) === JSON.stringify(field.noOverlap)
    ? field
    : {
        ...withoutKeys(field, ['noOverlap']),
        columns,
        ...(noOverlap === undefined ? {} : { noOverlap }),
      };
}

/**
 * Keeps the top-level `after` rules in step with a field that was renamed to
 * `toKey`, or removed (`toKey` is `null`): a rule that names `fromKey` follows
 * the new key, or is dropped. Fields that name something else are returned as
 * given, and so is the list when nothing changes.
 */
export function retargetFormDateRules(
  fields: readonly FormFieldDefinition[],
  fromKey: string,
  toKey: string | null,
): readonly FormFieldDefinition[] {
  const names = (field: FormFieldDefinition): boolean =>
    isFormDateRuleFieldType(field.type) &&
    (field as DateFieldDefinition).after?.fieldKey === fromKey;

  return fields.some(names)
    ? fields.map((field): FormFieldDefinition => {
        if (!names(field)) {
          return field;
        }

        const after = (field as DateFieldDefinition).after;

        return (
          toKey === null || after === undefined
            ? withoutKeys(field, ['after'])
            : { ...field, after: { ...after, fieldKey: toKey } }
        ) as FormFieldDefinition;
      })
    : fields;
}

export interface FormUiSchema {
  /**
   * The fields whose values, in this order, make the title of a case started
   * from the launch page: "Office move - Taipei - 2026-01-05". Absent or empty:
   * the first field that can title a case does, with its label. Only fields
   * {@link isCaseTitlePartField} accepts may be listed.
   */
  readonly caseTitleFieldKeys?: readonly string[];
  readonly layout: readonly FormLayoutItem[];
  readonly schemaVersion: 1;
}

export interface FormLayoutItem {
  readonly fieldKey: string;
  readonly width: 'FULL' | 'HALF' | 'THIRD';
}

export function isFormOptionFieldDefinition(
  field: FormFieldDefinition,
): field is FormOptionFieldDefinition {
  return (
    field.type === 'select' ||
    field.type === 'autocomplete' ||
    field.type === 'radio' ||
    field.type === 'checkbox'
  );
}

export function isMemberFieldDefinition(
  field: FormFieldDefinition,
): field is MemberFieldDefinition {
  return field.type === 'member';
}

export function isOrgUnitFieldDefinition(
  field: FormFieldDefinition,
): field is OrgUnitFieldDefinition {
  return field.type === 'org_unit';
}

export function isStaticTextFieldDefinition(
  field: FormFieldDefinition,
): field is StaticTextFieldDefinition {
  return field.type === 'static_text';
}

/** Whether `value` is a well-formed stored org unit value: a non-blank string. */
export function isFormOrgUnitValue(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Whether `value` is a well-formed stored member value: a non-empty string
 * (`multiple` false) or an array of non-empty strings (`multiple` true). `[]`
 * is a well-formed multiple value — whether "nothing picked" is acceptable is
 * the caller's required check, not this shape guard's.
 */
export function isFormMemberValue(value: unknown, multiple: boolean): boolean {
  if (multiple) {
    return (
      Array.isArray(value) &&
      value.every((item) => typeof item === 'string' && item.trim().length > 0)
    );
  }

  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * The member ids held by a member field value, whichever shape it has. Anything
 * that is not a string or an array of strings yields no ids.
 */
export function readFormMemberIds(
  value: FormFieldValue | undefined,
): readonly string[] {
  if (typeof value === 'string') {
    return value.trim() ? [value] : [];
  }

  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === 'string' && item.trim().length > 0,
      )
    : [];
}

/**
 * Runs a compiled text field pattern on a value and answers whether it
 * matches. A test with a time budget throws when the budget runs out; the
 * error goes to the caller of {@link readTextFieldValueIssue}.
 */
export type TextFieldPatternTest = (pattern: RegExp, value: string) => boolean;

function readCompiledPatternMatch(
  pattern: string,
  value: string,
  testPattern: TextFieldPatternTest,
): boolean {
  const compiled = compileTextFieldPattern(pattern);

  return compiled !== null && testPattern(compiled, value);
}

export type TextFieldValueIssue =
  | Readonly<{ kind: 'maxLength'; limit: number }>
  | Readonly<{ kind: 'minLength'; limit: number }>
  | Readonly<{ kind: 'pattern'; message: string | null }>
  | Readonly<{ kind: 'type' }>;

/** How many compiled patterns {@link compileTextFieldPattern} keeps. */
const COMPILED_TEXT_FIELD_PATTERN_CACHE_SIZE = 256;

const compiledTextFieldPatterns = new Map<string, RegExp | null>();

/**
 * Compiles a text field `pattern` the way the value check applies it: the whole
 * value has to match, under the `u` flag. Returns `null` for a pattern that
 * does not compile, which the schema lint rejects at publish time.
 *
 * The pattern is compiled on its own first: wrapped in `^(?:…)$` straight
 * away, an unbalanced one such as `a)|(?:b` would close the wrapper early and
 * compile as `^(?:a)|(?:b)$`, which no longer anchors the whole value.
 *
 * Compiled once per pattern and reused, since a table checks the same pattern
 * on every row. The flags carry no `g` or `y`, so a shared `RegExp` keeps no
 * `lastIndex` between tests.
 */
export function compileTextFieldPattern(pattern: string): RegExp | null {
  const cached = compiledTextFieldPatterns.get(pattern);

  if (cached !== undefined) {
    return cached;
  }

  const compiled = compileAnchoredTextFieldPattern(pattern);

  if (
    compiledTextFieldPatterns.size >= COMPILED_TEXT_FIELD_PATTERN_CACHE_SIZE
  ) {
    // Designers write the patterns, so the set is open-ended: drop the oldest.
    compiledTextFieldPatterns.delete(
      compiledTextFieldPatterns.keys().next().value as string,
    );
  }

  compiledTextFieldPatterns.set(pattern, compiled);

  return compiled;
}

function compileAnchoredTextFieldPattern(pattern: string): RegExp | null {
  try {
    new RegExp(pattern, 'u');

    return new RegExp(`^(?:${pattern})$`, 'u');
  } catch {
    return null;
  }
}

/**
 * How long the text field patterns of one validation pass may spend matching,
 * together. A normal format check spends about a microsecond in the regular
 * expression, so even a full table of them uses a small part of it; a pass
 * that still runs past this is backtracking. The engine enforces it on submit
 * and fill, and the form renderer applies the same budget in a Web Worker
 * (`validateFormRendererValuesInWorker`), so the two agree on what times out.
 */
export const TEXT_FIELD_PATTERN_TIME_BUDGET_MS = 50;

/** Longest `pattern` the schema lint accepts. */
export const TEXT_FIELD_PATTERN_MAX_LENGTH = 500;

/** Longest `patternErrorMessage` the schema lint accepts. */
export const TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH = 200;

const REPEATING_QUANTIFIER = /^(?:([*+])|\{(\d+)(,(\d*))?\})\??/;
const BRACED_ESCAPE = /^\\[pPu]\{[^}]*\}/;
const FIXED_ESCAPE =
  /^\\(?:x[0-9A-Fa-f]{2}|u[0-9A-Fa-f]{4}|c[A-Za-z]|k<[^>]*>)/;

/**
 * Length of the quantifier at `index` when it lets the preceding atom repeat
 * (`*`, `+`, `{n,}`, `{n,m}` with m > 1, `{n}` with n > 1, each optionally
 * lazy), or 0. `?` and `{1}` do not repeat anything.
 */
function readRepeatingQuantifierLength(pattern: string, index: number): number {
  const match = REPEATING_QUANTIFIER.exec(pattern.slice(index));

  if (!match) {
    return 0;
  }

  const [quantifier, starOrPlus, minimum, range, maximum] = match;
  const repeats = starOrPlus
    ? true
    : range === undefined
      ? Number(minimum) > 1
      : maximum === '' || Number(maximum) > 1;

  return repeats ? quantifier.length : 0;
}

/** Length of the escape at `index`, so `\u{41}` or `\p{L}` is read as one atom. */
function readEscapeLength(pattern: string, index: number): number {
  const rest = pattern.slice(index);
  const match = BRACED_ESCAPE.exec(rest) ?? FIXED_ESCAPE.exec(rest);

  return match ? match[0].length : 2;
}

/**
 * Whether a text field `pattern` repeats a group: a `(...)` followed by `*`,
 * `+`, `{n,}`, `{n,m}` with m > 1 or `{n}` with n > 1. The engine runs the
 * pattern on whatever a filler sends, and a repeated group is the only way a
 * pattern's backtracking can grow exponentially with the length of the value:
 * `(a+)*`, `(\w|\d)+`, `(a?a?)+` and `(ab?|b)+` all take seconds on a few
 * dozen characters that almost match. A repeated character, class or escape
 * matches each character one way, so without repeated groups the cost grows
 * at most polynomially with the value. The degree grows with the pattern,
 * though: `\w*\w*\w*!` is slow on a few hundred characters, a dozen `\w*`
 * on a few dozen, and a long run of overlapping alternatives such as
 * `(?:a|a)(?:a|a)…` is slow on any value. The engine bounds all of that with a
 * time budget (see the `testPattern` option of {@link readTextFieldValueIssue})
 * and refuses the value as not checked; the form renderer applies the same
 * budget in a Web Worker (`validateFormRendererValuesInWorker`). This check
 * does not warn the designer about it.
 * Safe repeated groups are refused too, such as `(-[a-z]+)*` or `(ab){2}`;
 * the designer writes the repetition out or drops the group.
 */
export function hasRepeatedTextFieldPatternGroup(pattern: string): boolean {
  const scan = (index: number, inClass: boolean): boolean => {
    if (index >= pattern.length) {
      return false;
    }

    const char = pattern[index];

    if (char === '\\') {
      return scan(index + readEscapeLength(pattern, index), inClass);
    }

    if (inClass) {
      return scan(index + 1, char !== ']');
    }

    if (char === '[') {
      return scan(index + 1, true);
    }

    return (
      (char === ')' && readRepeatingQuantifierLength(pattern, index + 1) > 0) ||
      scan(index + 1, false)
    );
  };

  return scan(0, false);
}

/**
 * The first rule a filled-in text value breaks — length first, then format —
 * or `null` when it passes. The one check the form renderer and the engine
 * both run, so a value the filler is allowed to send is one the server takes.
 * An empty value is left to the required check. Any other value that is not a
 * string is a `type` issue when the field sets a length or a format, since
 * none of those rules can be applied to it; a field without rules keeps
 * accepting what it accepted before. A pattern that does not compile fails
 * closed: the lint keeps one from being published, and silently accepting
 * every value would be worse. `testPattern` runs the compiled pattern on the
 * value; the engine passes one with a time limit, since a pattern the lint
 * lets through can still backtrack long enough to stall a server.
 */
export function readTextFieldValueIssue(
  field: Pick<
    TextFieldDefinition,
    'maxLength' | 'minLength' | 'pattern' | 'patternErrorMessage'
  >,
  value: unknown,
  {
    testPattern = (pattern, text) => pattern.test(text),
  }: { readonly testPattern?: TextFieldPatternTest } = {},
): TextFieldValueIssue | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value !== 'string') {
    return typeof field.minLength === 'number' ||
      typeof field.maxLength === 'number' ||
      Boolean(field.pattern)
      ? { kind: 'type' }
      : null;
  }

  const length = Array.from(value).length;

  if (typeof field.minLength === 'number' && length < field.minLength) {
    return { kind: 'minLength', limit: field.minLength };
  }

  if (typeof field.maxLength === 'number' && length > field.maxLength) {
    return { kind: 'maxLength', limit: field.maxLength };
  }

  if (
    typeof field.pattern === 'string' &&
    field.pattern !== '' &&
    !readCompiledPatternMatch(field.pattern, value, testPattern)
  ) {
    return {
      kind: 'pattern',
      message: field.patternErrorMessage?.trim() || null,
    };
  }

  return null;
}

export function isTableFieldDefinition(
  field: FormFieldDefinition,
): field is TableFieldDefinition {
  return field.type === 'table';
}

export function isTableColumnFieldType(
  type: FormFieldDefinition['type'],
): type is TableColumnDefinition['type'] {
  return TABLE_COLUMN_FIELD_TYPES.includes(
    type as TableColumnDefinition['type'],
  );
}

export function isFormTableCellValue(
  value: unknown,
): value is FormTableCellValue {
  return (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'string' ||
    (Array.isArray(value) && value.every((item) => typeof item === 'string'))
  );
}

export function isFormTableRowValue(
  value: unknown,
): value is FormTableRowValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(isFormTableCellValue)
  );
}

/**
 * Note the inherent ambiguity of `[]`: an empty array satisfies both this
 * guard and the multi-select cell shape (`readonly string[]`). Callers that
 * hold the field definition should decide by `type === 'table'`; callers that
 * do not should treat `[]` as the primitive it has always been, which is what
 * {@link readFormTableCellValue} does.
 */
export function isFormTableRowValues(
  value: unknown,
): value is readonly FormTableRowValue[] {
  return Array.isArray(value) && value.every(isFormTableRowValue);
}

/**
 * Narrows a field value to the primitive contract the flat-field code paths
 * have always assumed, returning `undefined` for table row arrays. Use it
 * where "a table value does not apply here" is the correct answer.
 */
export function readFormTableCellValue(
  value: FormFieldValue | undefined,
): FormTableCellValue | undefined {
  return isFormTableCellValue(value) ? value : undefined;
}

/**
 * The identifier shape a table field key and every column key must take so
 * that `<tableKey>[<i>].<columnKey>` paths stay parseable (ADR 16 §3.3). It is
 * the same rule {@link readFormFieldReference} uses to decide between dot and
 * bracket access.
 */
export function isFormIdentifierKey(value: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/u.test(value);
}

export function isFormDataSourceFieldDefinition(
  field: FormFieldDefinition,
): field is FormDataSourceOptionFieldDefinition {
  return (
    isFormOptionFieldDefinition(field) &&
    'dataSource' in field &&
    typeof field.dataSource !== 'undefined'
  );
}

export function isFormStaticOptionFieldDefinition(
  field: FormFieldDefinition,
): field is FormStaticOptionFieldDefinition {
  return (
    isFormOptionFieldDefinition(field) &&
    'options' in field &&
    Array.isArray(field.options)
  );
}

export function readFormFieldSelectionMode(
  field: FormOptionFieldDefinition,
): FormSelectionMode {
  if (field.type === 'checkbox') {
    return 'multiple';
  }

  if (field.type === 'radio') {
    return 'single';
  }

  return field.mode ?? 'single';
}

export function normalizeFormDefinitionSchema(
  schema: FormDefinitionSchema,
): FormDefinitionSchema {
  return {
    ...schema,
    fields: schema.fields.map(normalizeFormFieldDefinition),
  };
}

export type FormDataSourceOptionFieldDefinition =
  | (SelectFieldDefinition & { readonly dataSource: FormDataSourceReference })
  | (AutoCompleteFieldDefinition & {
      readonly dataSource: FormDataSourceReference;
    })
  | (RadioFieldDefinition & { readonly dataSource: FormDataSourceReference })
  | (CheckboxFieldDefinition & {
      readonly dataSource: FormDataSourceReference;
    });

export type FormStaticOptionFieldDefinition =
  | (SelectFieldDefinition & { readonly options: readonly FormFieldOption[] })
  | (AutoCompleteFieldDefinition & {
      readonly options: readonly FormFieldOption[];
    })
  | (RadioFieldDefinition & { readonly options: readonly FormFieldOption[] })
  | (CheckboxFieldDefinition & {
      readonly options: readonly FormFieldOption[];
    });

function normalizeFormFieldDefinition(
  field: FormFieldDefinition,
): FormFieldDefinition {
  if (field.type === 'table') {
    return {
      ...field,
      columns: field.columns.map(normalizeTableColumnDefinition),
    };
  }

  if (field.type === 'select' || field.type === 'autocomplete') {
    return {
      ...field,
      mode: field.mode ?? 'single',
    };
  }

  return field;
}

function normalizeTableColumnDefinition(
  column: TableColumnDefinition,
): TableColumnDefinition {
  if (column.type === 'select' || column.type === 'autocomplete') {
    return {
      ...column,
      mode: column.mode ?? 'single',
    };
  }

  return column;
}

/**
 * Why a form data value was refused. Machine-readable: the Chinese `message`
 * of an issue is for display, the reason and `path` are what a client keys on.
 */
export const FORM_DATA_ISSUE_REASONS = [
  'REQUIRED',
  'TYPE',
  'MIN_LENGTH',
  'MAX_LENGTH',
  'PATTERN',
  'PATTERN_TIMEOUT',
  'MIN_ROWS',
  'MAX_ROWS',
  'UNKNOWN_COLUMN',
  'MAX_FILES',
  'HOST_RULE',
  'VALUE_NOT_RESOLVED',
  'OVERLAP',
  'NOT_AFTER',
  'TOO_EARLY',
  'OUT_OF_SCOPE',
] as const;

export type FormDataIssueReason = (typeof FORM_DATA_ISSUE_REASONS)[number];

/**
 * One refused form data value. `path` addresses it the way the form renderer
 * keys its errors: a top-level field key (`note`), a table row (`items[1]`),
 * or a table cell (`items[1].qty`). Rows are 0-based. `limit` is set for
 * MIN_LENGTH / MAX_LENGTH / MIN_ROWS / MAX_ROWS / MAX_FILES. `code` is set
 * for HOST_RULE (the host's own machine-readable reason, passed through
 * unchanged from the decision guard) and for VALUE_NOT_RESOLVED (the
 * `FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` error code).
 */
export interface FormDataIssue {
  readonly path: string;
  readonly reason: FormDataIssueReason;
  readonly message: string;
  readonly limit?: number;
  readonly code?: string;
}

export function isFormDataIssue(value: unknown): value is FormDataIssue {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const { path, message, reason, limit, code } = value as {
    readonly path?: unknown;
    readonly message?: unknown;
    readonly reason?: unknown;
    readonly limit?: unknown;
    readonly code?: unknown;
  };

  return (
    typeof path === 'string' &&
    typeof message === 'string' &&
    typeof reason === 'string' &&
    (FORM_DATA_ISSUE_REASONS as readonly string[]).includes(reason) &&
    (limit === undefined || typeof limit === 'number') &&
    (code === undefined || typeof code === 'string')
  );
}

/**
 * Splits a condition expression into its `&&` clauses (all must hold: AND).
 * A `&&` inside a quoted literal does not split, so a comparison value may
 * contain it. A single-rule expression returns one clause, which keeps every
 * schema written before multi-condition support readable.
 */
export function splitFormConditionClauses(
  expression: string,
): readonly string[] {
  const clauses: string[] = [];
  let quote: string | null = null;
  let current = '';

  for (let index = 0; index < expression.length; index += 1) {
    const char = expression.charAt(index);

    if (quote) {
      current += char;

      if (char === '\\' && index + 1 < expression.length) {
        index += 1;
        current += expression.charAt(index);
      } else if (char === quote) {
        quote = null;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
      current += char;
    } else if (char === '&' && expression.charAt(index + 1) === '&') {
      clauses.push(current.trim());
      current = '';
      index += 1;
    } else {
      current += char;
    }
  }

  clauses.push(current.trim());

  return clauses;
}

export * from './form-value-rules';
