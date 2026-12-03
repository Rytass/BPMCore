import {
  readNodeFillUnits,
  readNodeFieldAccess,
  type FieldAccessChoice,
  type FieldAccessEffective,
  type FieldAccessFill,
  type FieldAccessIssue,
  type FieldAccessIssueCode,
  type FieldAccessMatrixColumn,
} from '@rytass/bpm-core-shared';
import type { UserTaskNode } from '@rytass/bpm-core-shared/workflow';

export const FIELD_ACCESS_CHOICE_LABELS: Readonly<
  Record<FieldAccessChoice, string>
> = {
  DEFAULT: '可見（預設）',
  FILL_OPTIONAL: '補填・選填',
  FILL_REQUIRED: '補填・必填',
  HIDE: '隱藏',
  SHOW: '可見',
  COLUMNS: '補填・逐欄',
};

/** The field type's short name, shown small after the field label. */
const FIELD_ACCESS_FIELD_TYPE_LABELS: Readonly<Record<string, string>> = {
  autocomplete: '自動完成',
  boolean: '開關',
  checkbox: '複選',
  date: '日期',
  datetime: '日期時間',
  file_upload: '附件',
  member: '人員',
  money: '金額',
  number: '數字',
  org_unit: '組織',
  radio: '單選',
  select: '下拉選單',
  table: '表格',
  text: '文字',
  textarea: '長文字',
};

export function readFieldAccessFieldTypeLabel(type: string): string {
  return FIELD_ACCESS_FIELD_TYPE_LABELS[type] ?? type;
}

export const FIELD_ACCESS_INLINE_WARNING =
  '「隱藏」只影響畫面，資料仍可被查詢，不能用來保密。';

export const FIELD_ACCESS_INLINE_FOOTNOTE =
  '附件與資料來源欄位只有「可見／隱藏」。知會關卡沒有欄位設定。';

/** The per-column fill choices under a table row in column mode. */
export const FIELD_ACCESS_COLUMN_FILL_LABELS: Readonly<
  Record<FieldAccessFill, string>
> = {
  NONE: '不可補填',
  OPTIONAL: '選填',
  REQUIRED: '必填',
};

export const FIELD_ACCESS_EFFECTIVE_LABELS: Readonly<
  Record<FieldAccessEffective, string>
> = {
  FILL: '填寫',
  FILL_COLUMNS: '逐欄補填',
  FILL_OPTIONAL: '補填（選填）',
  FILL_REQUIRED: '補填（必填）',
  HIDDEN: '隱藏',
  NOT_SHOWN: '不顯示',
  READ_ONLY: '唯讀',
};

/**
 * Why the form will not let an approver fill a field in, short enough for the
 * matrix's check column. The full lint line is shown once the field is
 * actually set to be filled in.
 */
export const FIELD_ACCESS_FILL_BLOCKER_LABELS: Readonly<
  Partial<Record<FieldAccessIssueCode, string>>
> = {
  approverFilledFieldDataSource: '選項來自資料來源，不能補填',
  approverFilledFieldFileUpload: '檔案上傳欄位不能補填',
  approverFilledFieldFormRule: '表單已設定必填、顯示或預設值等規則，不能補填',
  approverFilledTableDataSourceColumn:
    '此欄是其他資料來源欄的選項依據，相依欄也必須開放給同一節點補填',
};

export const FIELD_ACCESS_HIDE_NOTE =
  '「隱藏」只影響這一關的畫面，不是權限：資料查詢仍拿得到值，不能用來保密。';

export function readFieldAccessStageLabel(
  column: Pick<FieldAccessMatrixColumn, 'stage'>,
): string {
  return `關卡 ${column.stage}`;
}

export interface FieldAccessNodeCounts {
  readonly fill: number;
  readonly hidden: number;
  readonly required: number;
}

export function readFieldAccessNodeCounts(
  node: UserTaskNode,
): FieldAccessNodeCounts {
  const units = readNodeFillUnits(node);

  return {
    fill: units.length,
    hidden: readNodeFieldAccess(node).filter(
      (entry) => entry.fill === 'NONE' && entry.display === 'HIDE',
    ).length,
    required: units.filter((unit) => unit.fill === 'REQUIRED').length,
  };
}

/** The node card's tag, e.g. 「補填 2 · 隱藏 1」; `null` with nothing set. */
export function readFieldAccessNodeTag(node: UserTaskNode): string | null {
  const { fill, hidden } = readFieldAccessNodeCounts(node);
  const parts = [
    ...(fill > 0 ? [`補填 ${fill}`] : []),
    ...(hidden > 0 ? [`隱藏 ${hidden}`] : []),
  ];

  return parts.length ? parts.join(' · ') : null;
}

const FILL_CONFLICT_CODES: ReadonlySet<FieldAccessIssueCode> = new Set([
  'fieldAccessAutoApprove',
  'fieldAccessGroupPolicy',
  'fieldAccessManagerChainReached',
  'fieldAccessSkipNode',
]);

export function isFillConflictIssue(issue: FieldAccessIssue): boolean {
  return FILL_CONFLICT_CODES.has(issue.code);
}
