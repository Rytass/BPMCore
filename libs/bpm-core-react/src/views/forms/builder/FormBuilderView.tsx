'use client';

import { useCoarsePointer, useCompactViewport } from '../../../lib/responsive';
import {
  ChangeEvent,
  CSSProperties,
  Fragment,
  Key,
  MouseEvent,
  ReactElement,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DragDropContext,
  Draggable,
  DraggableProvided,
  DraggableStateSnapshot,
  DragStart,
  Droppable,
  DropResult,
} from '@hello-pangea/dnd';
import {
  CanvasDropItem,
  CanvasDropTarget,
  isSameCanvasDropTarget,
  readCanvasDropTarget,
  readCanvasMoveIndex,
} from './canvas-drop-target';
import {
  Accordion,
  Badge,
  Button,
  Checkbox,
  DatePicker,
  DateTimePicker,
  Input,
  Modal,
  RadioGroup,
  Select,
  Tab,
  TabItem,
  Table,
  Tag,
  Textarea,
  Toggle,
  Typography,
} from '@mezzanine-ui/react';
import {
  AlignLeftIcon,
  CalendarIcon,
  InfoFilledIcon,
  CheckedIcon,
  CheckedOutlineIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  CurrencyDollarIcon,
  DotGridIcon,
  FileAttachmentIcon,
  FileIcon,
  FolderIcon,
  ListIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from '@mezzanine-ui/icons';
import type { IconDefinition } from '@mezzanine-ui/icons';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import {
  BooleanFieldDefinition,
  DateAfterDefinition,
  DateFieldDefinition,
  DateEarliestDefinition,
  FORM_DATE_EARLIEST_MAX_DAYS_AGO,
  FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
  FORM_TABLE_MAX_ROWS,
  MEMBER_SELECTABLE_SOURCE_TYPES,
  FormDataSourceBinding,
  FormDataSourceBindingSource,
  FormDataSourceOptionFieldDefinition,
  FileUploadFieldDefinition,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  FormOptionFieldDefinition,
  FormStaticOptionFieldDefinition,
  FormUiSchema,
  MemberFieldDefinition,
  MemberSelectableSource,
  MemberSelectableSourceType,
  NumberFieldDefinition,
  StaticTextFieldDefinition,
  TableColumnDefinition,
  TableFieldDefinition,
  TableNoOverlapDefinition,
  TextFieldDefinition,
  TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH,
  TEXT_FIELD_PATTERN_MAX_LENGTH,
  compileTextFieldPattern,
  hasRepeatedTextFieldPatternGroup,
  isFormDataSourceFieldDefinition,
  isFormStaticOptionFieldDefinition,
  isFormDateRuleFieldType,
  isFormOptionFieldDefinition,
  isMemberFieldDefinition,
  isMemberSelectableSourceType,
  isOrgUnitFieldDefinition,
  isStaticTextFieldDefinition,
  isTableColumnFieldType,
  isTableFieldDefinition,
  readFormFieldSelectionMode,
  readMemberSelectableSourceTypes,
  retargetFormDateRules,
  STATIC_TEXT_MAX_LENGTH,
  syncTableDateRuleColumns,
  syncTableMasterDetailColumns,
  type FormLayoutItem,
} from '@rytass/bpm-core-shared/form';
import {
  describeFormCondition,
  isCaseTitlePartField,
  isFormDataValueEmpty,
  readFilterableFieldPaths,
  syncCaseTitleFieldKeys,
} from '@rytass/bpm-core-shared';
import {
  createFieldDefinition,
  createTableColumnDefinition,
  isFormDataSourceDescriptorCompatible,
  lintFormSchema,
  listFormDataSources,
  readCompatibleFormDataSourceBindingFields,
  readCompatibleFormTableColumnBindingFields,
  readCompatibleFormDataSourceDescriptors,
  readFormDataSourceBinding,
  readFormDataSourceBindingExpression,
  readFormDataSourceBindingValue,
  readFormSchemaLintMessage,
  readFormDataSourceBindingValueKind,
  readFormDataSourceFieldDependencyKeys,
  renameFormDataSourceFieldBindings,
  renameFormTableColumnBindings,
  upsertFormDataSourceFieldBinding,
  type FormDataSourceDescriptorRecord,
  type FormDataSourceParameterType,
} from '@rytass/bpm-core-client/form';
import {
  buildConditionExpression,
  buildFormRendererValues,
  clampOptionalNumber,
  formatDatePickerValue,
  formatDateTimePickerValue,
  FormRendererValues,
  isDateFieldDefinition,
  isNumberFieldDefinition,
  isSelectFieldDefinition,
  joinConditionClauses,
  parseConditionRules,
  type ParsedConditionRule,
  parseOptionalNumberInput,
  readConditionOperatorOption,
  readConditionOperatorOptions,
  readDatePickerValue,
  readDefaultConditionOperator,
  readDefaultConditionValue,
  readFieldOptionAsSelectOption,
  readFormTableRowBounds,
  readSelectOption,
} from '@rytass/bpm-core-client/form';
import {
  parseFormBindingExpressionLintLine,
  readFormBindingExpressionLintMessage,
} from '@rytass/bpm-core-client/template';
import {
  listFilterableFieldIssues,
  type FilterableFieldIssueResult,
} from '@rytass/bpm-core-client/workflow';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { BPMFormField } from '../../../components/bpm-form-field';
import { BPMInlineMessage } from '../../../components/bpm-inline-message';
import { AI_CHANGED_STYLE, AiChangedTag } from '../../ai-changed-mark';
import { FormRenderer } from '../renderer/FormRendererView';
import { readFileTypeChoice, readFileTypeMimeTypes } from './file-type-options';
import { JsonCodeEditor } from './json-code-editor';

type FieldType = FormFieldDefinition['type'];
type BuilderViewMode = 'design' | 'desktop' | 'mobile';
type SettingsTabKey = 'condition' | 'content' | 'validation';
/**
 * Which half of a type's settings a panel tab renders; a table column's
 * expanded row has no tabs and shows both.
 */
type SettingsSection = 'all' | 'content' | 'validation';
type FieldWidth = FormLayoutItem['width'];
type FieldOptionRow = Readonly<
  Record<string, unknown> & {
    index: number;
    key: string;
    label: string;
    value: string;
  }
>;

type FieldTypeOption = Readonly<{
  description: string;
  icon: IconDefinition;
  label: string;
  type: FieldType;
}>;

type TableColumnRow = Readonly<
  Record<string, unknown> & {
    fieldKey: string;
    index: number;
    key: string;
    label: string;
    type: TableColumnDefinition['type'];
  }
>;

type ConditionRuleTarget = 'readonlyWhen' | 'requiredWhen' | 'visibleWhen';

type ConditionRuleConfig = Readonly<{
  alwaysLabel: string;
  conditionalLabel: string;
  label: string;
  name: string;
  /**
   * A third choice that sets the field's `readonly` flag instead of an
   * expression: the rule holds for every value, so there is no condition row.
   * Only 「何時唯讀」 has one.
   */
  readonlyLabel?: string;
  target: ConditionRuleTarget;
}>;

type LibraryGroup = Readonly<{
  title: string;
  types: readonly FieldType[];
}>;

type DataSourceCatalogState = 'loading' | 'ready' | 'unavailable';
type FormDataSourceConstantValue = string | number | boolean | null;

/**
 * How a settings renderer hands back an edited field. Passing the whole next
 * field (rather than a patch) keeps one signature for every field type, and
 * lets the same renderer serve a top-level field or a table column — the caller
 * decides where the result is written (ADR 16 §3.9).
 */
type FieldCommit<TField extends FormFieldDefinition> = (
  nextField: TField,
) => void;

/**
 * A change that needs confirmation before it touches the schema, because it can
 * invalidate existing options, bindings or default values.
 */
type OptionFieldChangeRequester = (
  field: FormOptionFieldDefinition,
  nextField: FormOptionFieldDefinition,
  impact?: string,
) => void;

/**
 * Where an edited DataSource binding is written back, and which sibling columns
 * a `ROW_FIELD` binding may address. `rowColumns` is present only for a table
 * column — at the top level there is no row to read from (ADR 16 §3.4).
 */
type DataSourceBindingScope = Readonly<{
  commit: (nextField: FormDataSourceOptionFieldDefinition) => void;
  /**
   * Asks before a binding that depends on other values is written. Used when
   * such a binding would drop the field's `defaultValue` (ADR 27 §8); `impact`
   * tells the designer what is lost.
   */
  requestDependencyChange: (
    currentField: FormOptionFieldDefinition,
    nextField: FormDataSourceOptionFieldDefinition,
    impact: string,
  ) => void;
  rowColumns?: readonly TableColumnDefinition[];
}>;

/**
 * Shown when a dependency binding (FIELD, ROW_FIELD or EXPRESSION) is added to a
 * dynamic field that has a default. The default is dropped, because such a
 * source resolves only from the values it depends on (ADR 27 §8).
 */
const DEPENDENCY_CLEARS_DEFAULT_IMPACT =
  '選項來源改為依賴其他欄位的值後，目前的預設值會被清除，之後由使用者在表單中自行選擇。';

type PendingBuilderConfirmation =
  | Readonly<{
      affectedFieldKeys: readonly string[];
      kind: 'remove-field';
      fieldKey: string;
    }>
  | Readonly<{
      fieldKey: string;
      impact: string;
      kind: 'replace-field';
      nextField: FormFieldDefinition;
    }>
  | Readonly<{
      columnIndex: number;
      columnKey: string;
      fieldKey: string;
      kind: 'remove-column';
    }>
  | Readonly<{
      columnIndex: number;
      columnKey: string;
      fieldKey: string;
      impact: string;
      kind: 'replace-column';
      nextColumn: TableColumnDefinition;
    }>;

const FIELD_TYPE_OPTIONS: readonly FieldTypeOption[] = [
  {
    description: '單行文字、姓名、編號',
    icon: AlignLeftIcon,
    label: '文字',
    type: 'text',
  },
  {
    description: '多行補充內容',
    icon: FileIcon,
    label: '長文字',
    type: 'textarea',
  },
  {
    description: '金額、數量、分數',
    icon: CurrencyDollarIcon,
    label: '數字',
    type: 'number',
  },
  {
    description: '金額與費用',
    icon: CurrencyDollarIcon,
    label: '金額',
    type: 'money',
  },
  {
    description: '日期或到期日',
    icon: CalendarIcon,
    label: '日期',
    type: 'date',
  },
  {
    description: '日期與時間',
    icon: CalendarIcon,
    label: '日期時間',
    type: 'datetime',
  },
  {
    description: '是 / 否狀態',
    icon: CheckedIcon,
    label: '開關',
    type: 'boolean',
  },
  {
    description: '固定選項擇一',
    icon: ListIcon,
    label: '下拉選單',
    type: 'select',
  },
  {
    description: '可搜尋的固定選項',
    icon: ListIcon,
    label: '自動完成',
    type: 'autocomplete',
  },
  {
    description: '固定選項單選',
    icon: DotGridIcon,
    label: '單選',
    type: 'radio',
  },
  {
    description: '固定選項複選',
    icon: CheckedOutlineIcon,
    label: '複選',
    type: 'checkbox',
  },
  {
    description: '附件或佐證資料',
    icon: FileAttachmentIcon,
    label: '附件',
    type: 'file_upload',
  },
  {
    description: '從成員名單挑選一或多位人員',
    icon: UserIcon,
    label: '人員',
    type: 'member',
  },
  {
    description: '從組織圖挑選一個組織',
    icon: FolderIcon,
    label: '組織',
    type: 'org_unit',
  },
  {
    description: '多列多欄明細',
    icon: DotGridIcon,
    label: '表格',
    type: 'table',
  },
  {
    description: '只顯示的說明文字，可放連結',
    icon: InfoFilledIcon,
    label: '文字標籤',
    type: 'static_text',
  },
];

/**
 * Column types a table accepts (ADR 16 §3.10). `radio`, `checkbox`,
 * `file_upload` and a nested `table` are excluded, so the picker is built from
 * the field library minus those rather than from a second hand-kept list.
 */
const TABLE_COLUMN_TYPE_OPTIONS: readonly {
  readonly id: TableColumnDefinition['type'];
  readonly name: string;
}[] = FIELD_TYPE_OPTIONS.filter((option) =>
  isTableColumnFieldType(option.type),
).map((option) => ({
  id: option.type as TableColumnDefinition['type'],
  name: option.label,
}));

// Three panes: field library, canvas, field properties. The properties pane is
// a fixed width so a settings row never has to share a line with the canvas.
const BUILDER_LAYOUT_STYLE: CSSProperties = {
  alignItems: 'flex-start',
  display: 'flex',
  flexWrap: 'wrap',
  // The canvas toolbar's field count would otherwise run into the
  // properties pane.
  gap: 'var(--mzn-spacing-gap-spacious)',
};

// 220px beside the canvas (which outgrows it by far), the whole row once the
// canvas has wrapped below it.
const LIBRARY_PANE_STYLE: CSSProperties = {
  display: 'grid',
  flex: '1 0 220px',
  gap: 'var(--mzn-spacing-gap-tight)',
};

const CANVAS_PANE_STYLE: CSSProperties = {
  display: 'grid',
  flex: '9999 1 480px',
  gap: 'var(--mzn-spacing-gap-base)',
  minWidth: 0,
};

// Mezzanine's dropdown always opens downward — its Popper carries no flip or
// shift middleware — so a select sitting at the very bottom of the page has its
// menu clipped by the viewport with no way to scroll to it. Reserving room
// below the properties pane lets the page scroll far enough that the menu of
// the last control still fits (see `TYPE_MENU_MAX_HEIGHT`).
const SETTINGS_PANE_TRAILING_SPACE = 260;

const SETTINGS_PANE_STYLE: CSSProperties = {
  display: 'grid',
  alignContent: 'start',
  // Shrinks below 360px on a phone, where the pane is alone on its row.
  flex: '0 1 360px',
  gap: 'var(--mzn-spacing-gap-base)',
  // One track no wider than the pane, or a horizontal field label pushes the
  // whole settings form past the viewport edge.
  gridTemplateColumns: 'minmax(0, 1fr)',
  minWidth: 0,
  paddingBottom: SETTINGS_PANE_TRAILING_SPACE,
};

// Kept under the reserved space above so the whole menu fits once the page is
// scrolled to the end.
const TYPE_MENU_MAX_HEIGHT = 240;

const PARAMETER_TYPE_LABELS: Readonly<
  Record<FormDataSourceDescriptorRecord['parameters'][number]['type'], string>
> = {
  BOOLEAN: '開關',
  NUMBER: '數字',
  STRING: '文字或選單',
  STRING_ARRAY: '多選',
};

const LINT_MISSING_PARAMETER_PATTERN =
  /^schema\.fields\[(\d+)\](?:\.columns\[(\d+)\])?\.dataSource\.bindings missing required parameter: (.+)$/u;

/**
 * A cel-v2 lint line of an `EXPRESSION` binding
 * (`<path>.dataSource.bindings[<i>].from.expression: <code>[ <subject>]`).
 */
const LINT_UNKNOWN_PARAMETER_PATTERN =
  /^schema\.fields\[(\d+)\](?:\.columns\[(\d+)\])?\.dataSource\.bindings unknown parameter: (.+)$/u;

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
};

const LIBRARY_GRID_STYLE: CSSProperties = {
  display: 'grid',
  gap: 6,
  gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
};

const LIBRARY_BUTTON_STYLE: CSSProperties = {
  // A list of field types reads down a straight left edge, icon first.
  justifyContent: 'flex-start',
  minWidth: 0,
  whiteSpace: 'nowrap',
  width: '100%',
};

const CANVAS_TOOLBAR_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--mzn-spacing-gap-base)',
  justifyContent: 'space-between',
};

const CANVAS_PAPER_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  boxSizing: 'border-box',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  margin: '0 auto',
  // Room above the first row for the floating toolbar of a selected field.
  padding: '32px 24px 24px',
  width: '100%',
};

const CANVAS_MOBILE_WIDTH = 375;
const CANVAS_GAP = 8;

// Tall enough, with a card's 12px padding, for the part of a selected card's
// toolbar that rises above it.
const CANVAS_ROW_GAP = 26;

const CANVAS_FIELDS_STYLE: CSSProperties = {
  alignContent: 'flex-start',
  columnGap: CANVAS_GAP,
  display: 'flex',
  flexWrap: 'wrap',
  rowGap: CANVAS_ROW_GAP,
};

const FIELD_CARD_STYLE: CSSProperties = {
  borderRadius: 'var(--mzn-radius-base)',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'grid',
  flex: '0 0 auto',
  gap: 6,
  // A shrinkable track, so a wide preview cannot spill out of a ⅓ / ½ card.
  gridTemplateColumns: 'minmax(0, 1fr)',
  minWidth: 0,
  outline: '1px solid transparent',
  padding: 12,
  position: 'relative',
  userSelect: 'none',
};

// Selected field: tint the whole card with a light brand fill over the surface
// so the active field is obvious.
const FIELD_CARD_SELECTED_STYLE: CSSProperties = {
  backgroundColor:
    'color-mix(in srgb, var(--mzn-color-background-brand) 8%, var(--mzn-color-background-base))',
  outline: '2px solid var(--mzn-color-border-brand)',
};

// The card in the pointer's hand: opaque, so the fields it passes over do not
// show through it.
const FIELD_CARD_DRAGGING_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  boxShadow: 'var(--mzn-effect-shadow-floating)',
  outline: '1px solid var(--mzn-color-border-brand)',
};

const FIELD_CARD_TITLE_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
};

const FIELD_CARD_CONTROL_STYLE: CSSProperties = {
  alignItems: 'center',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  boxSizing: 'border-box',
  color: 'var(--mzn-color-text-neutral)',
  display: 'flex',
  fontSize: 13,
  minHeight: 36,
  padding: '0 10px',
};

// A one-line control keeps its placeholder on one line, as the real input does.
const FIELD_CARD_CONTROL_TEXT_STYLE: CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const FIELD_CARD_TALL_CONTROL_STYLE: CSSProperties = {
  ...FIELD_CARD_CONTROL_STYLE,
  alignItems: 'flex-start',
  minHeight: 64,
  paddingTop: 8,
};

const FIELD_TOOLBAR_STYLE: CSSProperties = {
  alignItems: 'center',
  background: 'var(--mzn-color-background-base)',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  boxShadow: 'var(--mzn-effect-shadow-floating)',
  display: 'flex',
  gap: 4,
  padding: 3,
  // Straddles the card's top edge, right-aligned: it dips 4px into the card's
  // 12px top padding, so it never reaches the label (a ⅓-wide card is narrower
  // than the toolbar, which then also spans its neighbours' tops), and rises
  // into the row gap above, never onto the field of the row before (see
  // `CANVAS_ROW_GAP`).
  bottom: 'calc(100% - 4px)',
  position: 'absolute',
  right: 0,
  whiteSpace: 'nowrap',
  zIndex: 2,
};

// Where a dragged field will land: a bar in the gap beside a card.
const DROP_INDICATOR_STYLE: CSSProperties = {
  background: 'var(--mzn-color-border-brand)',
  borderRadius: 2,
  bottom: 0,
  pointerEvents: 'none',
  position: 'absolute',
  top: 0,
  width: 3,
  // Above the dragged card (the drag library lifts it to 5000), which follows
  // the pointer and so usually covers the very gap the bar marks.
  zIndex: 5001,
};

const DROP_INDICATOR_OFFSET = -(CANVAS_GAP / 2 + 1.5);

// The slot a dragged canvas field leaves behind, so the rows keep their shape.
const FIELD_CARD_GHOST_STYLE: CSSProperties = {
  opacity: 0.4,
  outline: '1.5px dashed var(--mzn-color-border-neutral)',
  pointerEvents: 'none',
};

const DROP_ZONE_STYLE: CSSProperties = {
  alignItems: 'center',
  border: '1.5px dashed var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  color: 'var(--mzn-color-text-neutral)',
  display: 'flex',
  fontSize: 13,
  justifyContent: 'center',
  minHeight: 44,
};

const HIDDEN_STYLE: CSSProperties = { display: 'none' };

const FIELD_SUMMARY_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 'var(--mzn-radius-base)',
  marginTop: 'var(--mzn-spacing-gap-tight)',
  padding: '8px 10px',
};

const DROP_ZONE_ACTIVE_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-brand-ghost)',
  borderColor: 'var(--mzn-color-border-brand)',
  color: 'var(--mzn-color-text-brand)',
};

const EMPTY_CANVAS_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'grid',
  gap: 12,
  justifyItems: 'center',
  padding: 16,
  textAlign: 'center',
};

const EMPTY_CANVAS_ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  gap: 8,
  justifyContent: 'center',
};

const PREVIEW_FRAME_STYLE: CSSProperties = {
  ...CANVAS_PAPER_STYLE,
  padding: 24,
};

const SETTINGS_HEADER_STYLE: CSSProperties = {
  display: 'grid',
  gap: 6,
};

const CONDITION_GROUP_STYLE: CSSProperties = {
  display: 'grid',
  gap: 8,
};

const CONDITION_RULES_BOX_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-neutral-faint)',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  display: 'grid',
  gap: 8,
  padding: 12,
};

const CONDITION_RULE_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'grid',
  gap: 6,
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
};

const FIELD_SETTINGS_FORM_STYLE: CSSProperties = {
  display: 'grid',
  gap: 14,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

// `auto-fit` alone spread these settings across six columns on a wide screen,
// so a label and its input could sit 1,500px apart while the text inputs were
// squeezed narrower than their own placeholder. Two columns is the readable
// shape; rows that need the full width opt in with `gridColumn: 1 / -1`.
const FIELD_SETTINGS_SECTION_STYLE: CSSProperties = {
  display: 'grid',
  columnGap: 16,
  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 360px))',
  justifyContent: 'start',
  maxWidth: 736,
  rowGap: 8,
};

const FIELD_SETTINGS_HINT_STYLE: CSSProperties = {
  gridColumn: '1 / -1',
};

const FIELD_SETTINGS_ROW_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'block',
  width: '100%',
};

const FIELD_SETTINGS_ROW_WIDE_STYLE: CSSProperties = {
  ...FIELD_SETTINGS_ROW_STYLE,
  gridColumn: '1 / -1',
};

const FIELD_SETTINGS_VALUE_STYLE: CSSProperties = {
  minWidth: 0,
  width: '100%',
};

const FIELD_SETTINGS_TEXTAREA_STYLE: CSSProperties = {
  minWidth: '100%',
  width: '100%',
};

const ADVANCED_SCHEMA_FORM_STYLE: CSSProperties = {
  display: 'grid',
  gap: 14,
};

const ADVANCED_SCHEMA_ROW_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'block',
  width: '100%',
};

const ADVANCED_SCHEMA_VALUE_STYLE: CSSProperties = {
  minWidth: 0,
  width: '100%',
};

const ADVANCED_SCHEMA_MESSAGE_STYLE: CSSProperties = {
  gridColumn: '2 / -1',
};

const COMPACT_STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 8,
};

const OPTION_ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  gap: 12,
  justifyContent: 'flex-start',
};

const REQUIRED_ASTERISK_STYLE: CSSProperties = {
  color: 'var(--mzn-color-text-error)',
  fontSize: '0.72em',
  lineHeight: 0,
  marginLeft: 2,
  verticalAlign: 'super',
};

const DATA_SOURCE_SETTINGS_STYLE: CSSProperties = {
  display: 'grid',
  gap: 10,
  gridColumn: '1 / -1',
};

const DATA_SOURCE_LINT_RESULT_STYLE: CSSProperties = {
  display: 'grid',
  gap: 2,
};

const DATA_SOURCE_PARAMETERS_STYLE: CSSProperties = {
  display: 'grid',
  gap: 8,
};

// Left-aligned with the settings it checks, rather than pushed to the far edge
// of a panel whose other end holds the thing being checked.
const DATA_SOURCE_CHECK_ROW_STYLE: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-start',
};

const DATA_SOURCE_TRAIT_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 4,
};

const DATA_SOURCE_SUMMARY_STYLE: CSSProperties = {
  backgroundColor: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 6,
  display: 'grid',
  gap: 4,
  padding: 10,
};

// The settings of the column being edited render inside that column's own row,
// so the panel needs no heading of its own to say which column it belongs to.
// Nested under its own row, so it stays a single readable column instead of
// competing with the two-column grid above it.
const TABLE_COLUMN_NAME_STYLE: CSSProperties = {
  display: 'grid',
  minWidth: 0,
};

const TABLE_COLUMN_SETTINGS_STYLE: CSSProperties = {
  ...FIELD_SETTINGS_SECTION_STYLE,
  gridTemplateColumns: 'minmax(280px, 520px)',
  padding: '4px 0 8px',
};

const TABLE_COLUMNS_SECTION_STYLE: CSSProperties = {
  display: 'grid',
  gap: 8,
  gridColumn: '1 / -1',
};

const TABLE_COLUMNS_HEADER_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 12,
  justifyContent: 'space-between',
};

// One line: the name with a danger asterisk after it, rather than the name
// above a word that says the same thing.
const DATA_SOURCE_PARAMETER_NAME_STYLE: CSSProperties = {
  alignItems: 'baseline',
  display: 'flex',
  gap: 2,
};

const DATA_SOURCE_PARAMETER_CELL_STYLE: CSSProperties = {
  display: 'grid',
  gap: 4,
};

function applyFullWidthTextareaHost(element: HTMLDivElement | null): void {
  if (!element) {
    return;
  }

  element.style.width = '100%';
}

const EMPTY_SCHEMA: FormDefinitionSchema = {
  fields: [],
  schemaVersion: 1,
};

const EMPTY_UI_SCHEMA: FormUiSchema = {
  layout: [],
  schemaVersion: 1,
};

const STATIC_OPTION_SOURCE_ID = '__STATIC_OPTIONS__';
const CONSTANT_BINDING_ID = '__CONSTANT__';
const EXPRESSION_BINDING_ID = '__EXPRESSION__';
/** A binding whose source kind this version does not know (a newer schema). */
const UNSUPPORTED_BINDING_ID = '__UNSUPPORTED__';
const ROW_FIELD_BINDING_PREFIX = '__ROW_FIELD__:';
const UNBOUND_BINDING_ID = '__UNBOUND__';

const OPTION_SOURCE_KIND_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
}[] = [{ id: STATIC_OPTION_SOURCE_ID, name: '靜態選項' }];

const OPTION_MODE_OPTIONS: readonly {
  readonly id: 'multiple' | 'single';
  readonly name: string;
}[] = [
  { id: 'single', name: '單選' },
  { id: 'multiple', name: '複選' },
];

const TABLE_DISPLAY_GRID = 'grid';
const TABLE_DISPLAY_LIST = 'list';
const TABLE_DISPLAY_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
}[] = [
  { id: TABLE_DISPLAY_GRID, name: '直接在表格填寫' },
  { id: TABLE_DISPLAY_LIST, name: '清單加明細' },
];
/** How many columns the list starts with; the author picks from there. */
const DEFAULT_SUMMARY_COLUMN_COUNT = 3;

const MEMBER_SELECTABLE_MODE_ANYONE = 'anyone';
const MEMBER_SELECTABLE_MODE_LIMITED = 'limited';

const MEMBER_SELECTABLE_MODE_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
}[] = [
  { id: MEMBER_SELECTABLE_MODE_ANYONE, name: '不限制' },
  { id: MEMBER_SELECTABLE_MODE_LIMITED, name: '限定範圍' },
];

const MEMBER_SELECTABLE_SOURCE_LABELS: Readonly<
  Record<MemberSelectableSourceType, string>
> = {
  DIRECT_REPORTS: '填表人的直屬部屬',
  MANAGED_ORG_UNITS: '填表人管理的單位（含下層）',
  OWN_ORG_UNITS: '填表人任職的單位（含下層）',
  SELF: '填表人本人',
};

const MEMBER_SELECTABLE_HINT: SettingsFormRowHint = {
  severity: 'info',
  tooltip: true,
  text: '依組織圖的任職與主管設定；送出時伺服器會再檢查一次',
};

const BOOLEAN_DEFAULT_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
}[] = [
  { id: 'unset', name: '不預設' },
  { id: 'true', name: '是' },
  { id: 'false', name: '否' },
];

const BOOLEAN_CONDITION_VALUE_OPTIONS: readonly {
  readonly id: string;
  readonly name: string;
}[] = [
  { id: 'true', name: '是' },
  { id: 'false', name: '否' },
];

const CONDITION_RULE_CONFIGS: readonly ConditionRuleConfig[] = [
  {
    alwaysLabel: '一律顯示',
    conditionalLabel: '符合條件時才顯示',
    label: '何時顯示',
    name: 'fieldVisibleWhen',
    target: 'visibleWhen',
  },
  {
    alwaysLabel: '依「驗證」設定',
    conditionalLabel: '符合條件時才必填',
    label: '何時必填',
    name: 'fieldRequiredWhen',
    target: 'requiredWhen',
  },
  {
    alwaysLabel: '不唯讀',
    conditionalLabel: '符合條件時唯讀',
    label: '何時唯讀',
    name: 'fieldReadonlyWhen',
    readonlyLabel: '一律唯讀',
    target: 'readonlyWhen',
  },
];

const CONDITION_MODE_ALWAYS = 'always';
const CONDITION_MODE_CONDITIONAL = 'conditional';
const CONDITION_MODE_READONLY = 'readonly';

const LIBRARY_GROUPS: readonly LibraryGroup[] = [
  { title: '文字與數字', types: ['text', 'textarea', 'number', 'money'] },
  { title: '日期', types: ['date', 'datetime'] },
  {
    title: '選擇',
    types: ['select', 'radio', 'checkbox', 'boolean', 'autocomplete'],
  },
  { title: '人員與組織', types: ['member', 'org_unit'] },
  { title: '其他', types: ['file_upload', 'table', 'static_text'] },
];

/** The library in display order; a drag's source index addresses this list. */
const LIBRARY_ITEMS: readonly FieldTypeOption[] = LIBRARY_GROUPS.flatMap(
  (group) =>
    group.types.flatMap((type) =>
      FIELD_TYPE_OPTIONS.filter((option) => option.type === type),
    ),
);

const LIBRARY_DROPPABLE_ID = 'form-builder-library';
const CANVAS_DROPPABLE_ID = 'form-builder-fields';
const DROP_ZONE_DROPPABLE_ID = 'form-builder-drop-zone';
const LIBRARY_DRAGGABLE_PREFIX = 'library:';

const VIEW_MODE_OPTIONS: readonly {
  readonly id: BuilderViewMode;
  readonly name: string;
}[] = [
  { id: 'design', name: '設計' },
  { id: 'desktop', name: '預覽（桌機）' },
  { id: 'mobile', name: '預覽（手機）' },
];

const FIELD_WIDTH_OPTIONS: readonly {
  readonly id: FieldWidth;
  readonly name: string;
}[] = [
  { id: 'THIRD', name: '⅓ 寬' },
  { id: 'HALF', name: '½ 寬' },
  { id: 'FULL', name: '全寬' },
];

const SETTINGS_TAB_ITEMS: readonly {
  readonly key: SettingsTabKey;
  readonly label: string;
}[] = [
  { key: 'content', label: '內容' },
  { key: 'validation', label: '驗證' },
  { key: 'condition', label: '條件' },
];

export interface FormBuilderViewProps {
  /**
   * Initial (or controlled) schema value.
   * If omitted, the builder starts with empty schema / uiSchema.
   */
  readonly value?: {
    readonly schema: FormDefinitionSchema;
    readonly uiSchema: FormUiSchema;
  };

  /** Called whenever the schema or uiSchema changes. */
  readonly onChange?: (next: {
    readonly schema: FormDefinitionSchema;
    readonly uiSchema: FormUiSchema;
  }) => void;

  /**
   * Template and form version this schema belongs to. With either given, the
   * builder checks filterable fields against existing instances (ADR 25 §5.4)
   * and shows issues; it never blocks a draft.
   */
  readonly formDefinitionId?: string | null;
  readonly templateId?: string | null;

  /**
   * The field selected in the builder. Optional: the host (the template
   * workspace's AI assistant) mirrors it to select a field for the user and to
   * read what the user selected. Uncontrolled when omitted.
   */
  readonly selectedFieldKey?: string | null;
  readonly onSelectedFieldKeyChange?: (fieldKey: string | null) => void;
  /** The canvas view (設計／桌機預覽／手機預覽), mirrored like the selection. */
  readonly viewMode?: 'design' | 'desktop' | 'mobile';
  readonly onViewModeChange?: (
    viewMode: 'design' | 'desktop' | 'mobile',
  ) => void;
  /**
   * Field keys the assistant's latest turn added or changed: the design
   * canvas outlines them with an AI tag, like the flow canvas does for nodes.
   */
  readonly aiChangedFieldKeys?: ReadonlySet<string>;
}

const PRE_LINE_STYLE: CSSProperties = { whiteSpace: 'pre-line' };

const FILTERABLE_WARNING =
  '勾選後，此欄位的 key 與型別在之後的版本不能再改。HIDE／hidden 不是保密手段。';

export function FormBuilderView({
  formDefinitionId,
  onChange,
  onSelectedFieldKeyChange,
  onViewModeChange,
  selectedFieldKey: selectedFieldKeyProp,
  aiChangedFieldKeys,
  templateId,
  value,
  viewMode: viewModeProp,
}: FormBuilderViewProps): ReactElement {
  const compactViewport = useCompactViewport();
  const coarsePointer = useCoarsePointer();
  const touchReorder = compactViewport || coarsePointer;
  const initialSchema = value?.schema ?? EMPTY_SCHEMA;
  const initialUiSchema = value?.uiSchema ?? EMPTY_UI_SCHEMA;
  const [schema, setSchema] = useState<FormDefinitionSchema>(initialSchema);
  const [uiSchema, setUiSchema] = useState<FormUiSchema>(initialUiSchema);
  const [schemaJsonText, setSchemaJsonText] = useState(
    stringifyJson(initialSchema),
  );
  const [uiSchemaJsonText, setUiSchemaJsonText] = useState(
    stringifyJson(initialUiSchema),
  );
  const [previewValues, setPreviewValues] = useState<FormRendererValues>({});
  const [advancedSchemaMessage, setAdvancedSchemaMessage] = useState<
    string | null
  >(null);
  const [filterableIssues, setFilterableIssues] = useState<
    readonly FilterableFieldIssueResult[]
  >([]);
  const [filterableCheckError, setFilterableCheckError] = useState<
    string | null
  >(null);

  // Debounced: the schema changes on every keystroke in the JSON editor.
  // Cleanup cancels both the timer and any response still in flight.
  useEffect((): (() => void) => {
    // Issues only ever concern filterable fields, so a schema without one
    // needs no round trip.
    if (
      (!templateId && !formDefinitionId) ||
      readFilterableFieldPaths(schema).length === 0
    ) {
      setFilterableIssues([]);
      setFilterableCheckError(null);

      return (): void => undefined;
    }

    let cancelled = false;
    const timer = setTimeout((): void => {
      void listFilterableFieldIssues({
        formDefinitionId,
        schemaJson: stringifyJson(schema),
        templateId,
      })
        .then((issues): void => {
          if (!cancelled) {
            setFilterableIssues(issues);
            setFilterableCheckError(null);
          }
        })
        .catch((checkError: unknown): void => {
          if (!cancelled) {
            setFilterableIssues([]);
            setFilterableCheckError(
              checkError instanceof Error
                ? checkError.message
                : '無法檢查可篩選欄位。',
            );
          }
        });
    }, 400);

    return (): void => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [formDefinitionId, schema, templateId]);

  const filterableIssueByPath = useMemo(
    (): ReadonlyMap<string, string> =>
      new Map(filterableIssues.map((issue) => [issue.path, issue.message])),
    [filterableIssues],
  );
  const [viewMode, setViewMode] = useState<BuilderViewMode>(
    viewModeProp ?? 'design',
  );
  const [settingsTab, setSettingsTab] = useState<SettingsTabKey>('content');
  const [jsonOpen, setJsonOpen] = useState(false);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(
    selectedFieldKeyProp ?? null,
  );
  // Where the field being dragged would land (`null` off the canvas). A ref
  // mirrors it so the drop reads the last value the pointer produced.
  const [canvasDropTarget, setCanvasDropTarget] =
    useState<CanvasDropTarget | null>(null);
  const canvasDropTargetRef = useRef<CanvasDropTarget | null>(null);
  // The library item in the pointer's hand: the drag library stops rendering
  // it while its clone is dragged, so a stand-in keeps its slot.
  const [draggingLibraryType, setDraggingLibraryType] = useState<
    FieldTypeOption['type'] | null
  >(null);
  const canvasPaperRef = useRef<HTMLDivElement | null>(null);
  const stopDropTrackingRef = useRef<(() => void) | null>(null);
  // The drag library reports the start a frame late, so a quick drag can be
  // released before a listener added then sees any move: the last pointer
  // position is kept all along and decides the drop.
  const lastPointerRef = useRef<{ readonly x: number; readonly y: number }>({
    x: Number.NaN,
    y: Number.NaN,
  });

  useEffect((): (() => void) => {
    const rememberPointer = (event: PointerEvent): void => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    };

    window.addEventListener('pointermove', rememberPointer, true);
    window.addEventListener('pointerup', rememberPointer, true);

    return (): void => {
      window.removeEventListener('pointermove', rememberPointer, true);
      window.removeEventListener('pointerup', rememberPointer, true);
      // A drag that outlives the builder must not leave its listener behind.
      stopDropTrackingRef.current?.();
    };
  }, []);

  // Mirror the host's selection and view in, and report ours out.
  useEffect((): void => {
    if (selectedFieldKeyProp !== undefined) {
      setSelectedFieldKey(selectedFieldKeyProp);
    }
  }, [selectedFieldKeyProp]);
  useEffect((): void => {
    if (viewModeProp !== undefined) {
      setViewMode(viewModeProp);
    }
  }, [viewModeProp]);
  useEffect((): void => {
    onSelectedFieldKeyChange?.(selectedFieldKey);
  }, [onSelectedFieldKeyChange, selectedFieldKey]);
  useEffect((): void => {
    onViewModeChange?.(viewMode);
  }, [onViewModeChange, viewMode]);
  const [dataSourceCatalog, setDataSourceCatalog] = useState<
    readonly FormDataSourceDescriptorRecord[]
  >([]);
  const [dataSourceCatalogError, setDataSourceCatalogError] = useState<
    string | null
  >(null);
  const [dataSourceCatalogState, setDataSourceCatalogState] =
    useState<DataSourceCatalogState>('loading');
  const [dataSourceLint, setDataSourceLint] = useState<
    readonly string[] | null
  >(null);
  const [dataSourceLintLoading, setDataSourceLintLoading] = useState(false);
  const [pendingBuilderConfirmation, setPendingBuilderConfirmation] =
    useState<PendingBuilderConfirmation | null>(null);
  // By index, not by key: two columns can share a key mid-edit, and looking the
  // selection up by key would then follow the wrong row — unmounting the very
  // input being typed into, since the key is edited inside the expanded row.
  const [selectedColumnIndex, setSelectedColumnIndex] = useState<number | null>(
    null,
  );

  useEffect((): (() => void) => {
    let active = true;

    void listFormDataSources()
      .then((descriptors): void => {
        if (!active) {
          return;
        }

        setDataSourceCatalog(descriptors);
        setDataSourceCatalogError(null);
        setDataSourceCatalogState('ready');
      })
      .catch((requestError: unknown): void => {
        if (!active) {
          return;
        }

        setDataSourceCatalog([]);
        void requestError;
        setDataSourceCatalogError(
          '目前無法載入 DataSource Catalog，請稍後重試。',
        );
        setDataSourceCatalogState('unavailable');
      });

    return (): void => {
      active = false;
    };
  }, []);
  useEffect((): void => {
    const hasSelectedField = schema.fields.some(
      (field) => field.fieldKey === selectedFieldKey,
    );

    if (hasSelectedField) {
      return;
    }

    setSelectedFieldKey(schema.fields[0]?.fieldKey ?? null);
  }, [schema.fields, selectedFieldKey]);

  useEffect((): void => {
    setPreviewValues((currentValues) =>
      buildFormRendererValues(schema.fields, currentValues),
    );
  }, [schema.fields]);

  useEffect((): void => {
    // While the JSON dialog is open its text is the source being edited.
    if (jsonOpen) {
      return;
    }

    setSchemaJsonText(stringifyJson(schema));
    setUiSchemaJsonText(stringifyJson(uiSchema));
  }, [jsonOpen, schema, uiSchema]);

  const selectedField = useMemo(
    (): FormFieldDefinition | null =>
      schema.fields.find((field) => field.fieldKey === selectedFieldKey) ??
      schema.fields[0] ??
      null,
    [schema.fields, selectedFieldKey],
  );
  useEffect((): void => {
    onChange?.({ schema, uiSchema });
  }, [schema, uiSchema]);

  /**
   * Adds a field of `type` at `index` (the end by default). The library button
   * appends; a drag from the library lands where it was dropped.
   */
  function handleAddField(
    type: FieldType,
    index: number = schema.fields.length,
  ): void {
    const field = createFieldDefinition(type, schema.fields.length + 1);
    const position = Math.min(Math.max(index, 0), schema.fields.length);
    const layoutItem: FormLayoutItem = {
      fieldKey: field.fieldKey,
      // A table must be FULL width or the publish lint rejects it
      // (ADR 16 §3.7).
      width:
        type === 'textarea' ||
        type === 'file_upload' ||
        type === 'table' ||
        type === 'static_text'
          ? 'FULL'
          : 'HALF',
    };

    setSchema({
      ...schema,
      fields: insertAt(schema.fields, position, field),
    });
    setUiSchema({
      ...uiSchema,
      layout: insertAt(uiSchema.layout, position, layoutItem),
    });
    setSelectedFieldKey(field.fieldKey);
    setViewMode('design');
    setSettingsTab('content');
    setAdvancedSchemaMessage(null);
  }

  /** Inserts a copy right after the original, under a fresh key. */
  function handleDuplicateField(fieldKey: string): void {
    const index = schema.fields.findIndex(
      (candidate) => candidate.fieldKey === fieldKey,
    );
    const source = schema.fields[index];

    if (!source) {
      return;
    }

    const copyKey = readNextCopyFieldKey(
      schema.fields.map((candidate) => candidate.fieldKey),
      fieldKey,
    );
    // A filterable key is frozen after publish, so the copy starts without it
    // rather than silently promising that to a field nobody chose it for.
    const copy = {
      ...removeFieldKey(source, 'filterable'),
      fieldKey: copyKey,
      label: source.label ? `${source.label}（副本）` : '',
    } as FormFieldDefinition;
    const width = readFieldWidth(source.fieldKey);

    setSchema({
      ...schema,
      fields: insertAt(schema.fields, index + 1, copy),
    });
    setUiSchema({
      ...uiSchema,
      layout: insertAt(uiSchema.layout, index + 1, {
        fieldKey: copyKey,
        width,
      }),
    });
    setSelectedFieldKey(copyKey);
    setAdvancedSchemaMessage(null);
  }

  function handleFieldWidthChange(fieldKey: string, width: FieldWidth): void {
    setUiSchema({
      ...uiSchema,
      layout: uiSchema.layout.map((item) =>
        item.fieldKey === fieldKey ? { ...item, width } : item,
      ),
    });
    setAdvancedSchemaMessage(null);
  }

  function readFieldWidth(fieldKey: string): FieldWidth {
    return (
      uiSchema.layout.find((item) => item.fieldKey === fieldKey)?.width ??
      'FULL'
    );
  }

  function handleOpenJson(): void {
    setSchemaJsonText(stringifyJson(schema));
    setUiSchemaJsonText(stringifyJson(uiSchema));
    setAdvancedSchemaMessage(null);
    setJsonOpen(true);
  }

  function handleRemoveField(fieldKey: string): void {
    // Table columns can bind to a top-level field too, so the impact list has
    // to descend into them — otherwise deleting the field leaves a dangling
    // binding that only surfaces at publish time (ADR 16 §3.4).
    const affectedFieldKeys = schema.fields.flatMap((field) => {
      if (isTableFieldDefinition(field)) {
        return field.columns.flatMap((column) =>
          isFormDataSourceFieldDefinition(column) &&
          readFormDataSourceFieldDependencyKeys(column).includes(fieldKey)
            ? [`${field.fieldKey}.${column.fieldKey}`]
            : [],
        );
      }

      return isFormDataSourceFieldDefinition(field) &&
        readFormDataSourceFieldDependencyKeys(field).includes(fieldKey)
        ? [field.fieldKey]
        : [];
    });

    if (affectedFieldKeys.length > 0) {
      setPendingBuilderConfirmation({
        affectedFieldKeys,
        fieldKey,
        kind: 'remove-field',
      });

      return;
    }

    applyRemoveField(fieldKey);
  }

  function applyRemoveField(fieldKey: string): void {
    // A date field that had to come after the removed one has nothing left to
    // compare with.
    const remainingFields = retargetFormDateRules(
      schema.fields.filter((field) => field.fieldKey !== fieldKey),
      fieldKey,
      null,
    );

    setSchema({
      ...schema,
      fields: remainingFields,
    });
    setUiSchema({
      ...syncCaseTitleFieldKeys(uiSchema, remainingFields),
      layout: uiSchema.layout.filter((item) => item.fieldKey !== fieldKey),
    });
    setSelectedFieldKey(
      selectedFieldKey === fieldKey
        ? (remainingFields[0]?.fieldKey ?? null)
        : selectedFieldKey,
    );
    setAdvancedSchemaMessage(null);
    setDataSourceLint(null);
  }

  function updateCanvasDropTarget(next: CanvasDropTarget | null): void {
    if (isSameCanvasDropTarget(canvasDropTargetRef.current, next)) {
      return;
    }

    canvasDropTargetRef.current = next;
    setCanvasDropTarget(next);
  }

  /** The drop target for a pointer at (x, y), or `null` off the canvas. */
  function readPointerDropTarget(
    x: number,
    y: number,
    draggingFieldKey: string | null,
  ): CanvasDropTarget | null {
    const paper = canvasPaperRef.current;

    if (!paper) {
      return null;
    }

    const bounds = paper.getBoundingClientRect();

    if (
      x < bounds.left ||
      x > bounds.right ||
      y < bounds.top ||
      y > bounds.bottom
    ) {
      return null;
    }

    const items = Array.from(
      paper.querySelectorAll<HTMLElement>('[data-form-builder-field-index]'),
    )
      .filter(
        (element) =>
          element.dataset['formBuilderFieldKey'] !== draggingFieldKey,
      )
      .map((element): CanvasDropItem => ({
        fieldKey: element.dataset['formBuilderFieldKey'] ?? '',
        index: Number(element.dataset['formBuilderFieldIndex']),
        rect: element.getBoundingClientRect(),
      }));

    return readCanvasDropTarget({ x, y }, items, schema.fields.length);
  }

  // The canvas is a wrapping grid, which the drag-and-drop list models as a
  // single row: the drop point follows the pointer instead.
  function handleDragStart(start: DragStart): void {
    const fromLibrary = start.source.droppableId === LIBRARY_DROPPABLE_ID;
    const draggingFieldKey = fromLibrary ? null : start.draggableId;

    setDraggingLibraryType(
      fromLibrary
        ? (LIBRARY_ITEMS.find(
            (item) =>
              `${LIBRARY_DRAGGABLE_PREFIX}${item.type}` === start.draggableId,
          )?.type ?? null)
        : null,
    );
    const handlePointerMove = (event: PointerEvent): void =>
      updateCanvasDropTarget(
        readPointerDropTarget(event.clientX, event.clientY, draggingFieldKey),
      );

    stopDropTrackingRef.current?.();
    window.addEventListener('pointermove', handlePointerMove);
    stopDropTrackingRef.current = (): void => {
      window.removeEventListener('pointermove', handlePointerMove);
      stopDropTrackingRef.current = null;
    };
  }

  function handleDragEnd(result: DropResult): void {
    // A pointer drag lands where it was released; a keyboard drag ('SNAP')
    // moves through the list's own order, and a cancelled one goes nowhere.
    const pointerTarget =
      result.reason === 'DROP' && result.mode === 'FLUID'
        ? readPointerDropTarget(
            lastPointerRef.current.x,
            lastPointerRef.current.y,
            result.source.droppableId === LIBRARY_DROPPABLE_ID
              ? null
              : result.draggableId,
          )
        : null;

    stopDropTrackingRef.current?.();
    updateCanvasDropTarget(null);
    setDraggingLibraryType(null);

    if (result.reason !== 'DROP') {
      return;
    }

    if (pointerTarget) {
      handleCanvasDrop(result, pointerTarget);

      return;
    }

    const destination = result.destination;

    if (!destination || destination.droppableId === LIBRARY_DROPPABLE_ID) {
      return;
    }

    // The bottom drop zone appends, whether the drag came from the library or
    // from the canvas.
    const toEnd = destination.droppableId === DROP_ZONE_DROPPABLE_ID;

    if (result.source.droppableId === LIBRARY_DROPPABLE_ID) {
      const option = LIBRARY_ITEMS.find(
        (item) =>
          `${LIBRARY_DRAGGABLE_PREFIX}${item.type}` === result.draggableId,
      );

      if (option) {
        handleAddField(
          option.type,
          toEnd ? schema.fields.length : destination.index,
        );
      }

      return;
    }

    moveField(
      result.source.index,
      toEnd ? schema.fields.length - 1 : destination.index,
    );
  }

  function handleCanvasDrop(
    result: DropResult,
    target: CanvasDropTarget,
  ): void {
    if (result.source.droppableId === LIBRARY_DROPPABLE_ID) {
      const option = LIBRARY_ITEMS.find(
        (item) =>
          `${LIBRARY_DRAGGABLE_PREFIX}${item.type}` === result.draggableId,
      );

      if (option) {
        handleAddField(option.type, target.insertAt);
      }

      return;
    }

    moveField(
      result.source.index,
      readCanvasMoveIndex(result.source.index, target.insertAt),
    );
  }

  function moveField(fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex) {
      return;
    }

    setSchema((currentSchema) => ({
      ...currentSchema,
      fields: moveItemByIndex(currentSchema.fields, fromIndex, toIndex),
    }));
    setUiSchema((currentUiSchema) => ({
      ...currentUiSchema,
      layout: moveItemByIndex(currentUiSchema.layout, fromIndex, toIndex),
    }));
    setAdvancedSchemaMessage(null);
  }

  function updateSelectedField(
    patch: Partial<
      Pick<
        FormFieldDefinition,
        | 'defaultValue'
        | 'description'
        | 'fieldKey'
        | 'label'
        | 'placeholder'
        | 'readonlyWhen'
        | 'required'
        | 'requiredWhen'
        | 'visibleWhen'
      >
    >,
  ): void {
    updateSelectedFieldWith(
      (field) => ({ ...field, ...patch }) as FormFieldDefinition,
    );
  }

  function updateSelectedFieldWith(
    updater: (field: FormFieldDefinition) => FormFieldDefinition,
  ): void {
    if (!selectedField) {
      return;
    }

    const previousFieldKey = selectedField.fieldKey;
    const nextField = updater(selectedField);
    const nextFieldKey = nextField.fieldKey;

    const updatedSchema = {
      ...schema,
      fields: schema.fields.map((field): FormFieldDefinition =>
        field.fieldKey === previousFieldKey ? nextField : field,
      ),
    };
    const nextSchema =
      previousFieldKey === nextFieldKey
        ? updatedSchema
        : (() => {
            const renamedSchema = renameFormDataSourceFieldBindings(
              updatedSchema,
              previousFieldKey,
              nextFieldKey,
            );

            // A date field that must come after this one follows its new key.
            return {
              ...renamedSchema,
              fields: retargetFormDateRules(
                renamedSchema.fields,
                previousFieldKey,
                nextFieldKey,
              ),
            };
          })();

    setSchema(nextSchema);
    setUiSchema({
      ...syncCaseTitleFieldKeys(uiSchema, nextSchema.fields, {
        from: previousFieldKey,
        to: nextFieldKey,
      }),
      layout: uiSchema.layout.map((item) =>
        item.fieldKey === previousFieldKey
          ? { ...item, fieldKey: nextFieldKey }
          : item,
      ),
    });
    setSelectedFieldKey(nextFieldKey);
    setAdvancedSchemaMessage(null);
    setDataSourceLint(null);
  }

  /**
   * Commits a whole replacement field. Every type-specific settings renderer
   * takes a committer like this instead of closing over the selected field, so
   * one implementation can serve both a top-level field and a table column
   * (ADR 16 §3.9).
   */
  function commitSelectedField(nextField: FormFieldDefinition): void {
    updateSelectedFieldWith((): FormFieldDefinition => nextField);
  }

  function updateTableField(
    fieldKey: string,
    updater: (field: TableFieldDefinition) => TableFieldDefinition,
  ): void {
    setSchema((currentSchema) => ({
      ...currentSchema,
      fields: currentSchema.fields.map((field): FormFieldDefinition =>
        field.fieldKey === fieldKey && isTableFieldDefinition(field)
          ? updater(field)
          : field,
      ),
    }));
    setAdvancedSchemaMessage(null);
    setDataSourceLint(null);
  }

  /**
   * Writes an edited column back into its table. Renaming a column key rewrites
   * the sibling `ROW_FIELD` bindings that address it, exactly as a top-level
   * key rename rewrites `FIELD` bindings (ADR 16 §3.9).
   */
  function commitTableColumn(
    field: TableFieldDefinition,
    columnIndex: number,
    nextColumn: TableColumnDefinition,
  ): void {
    const previousColumnKey = field.columns[columnIndex]?.fieldKey;

    updateTableField(field.fieldKey, (currentField) => {
      const nextField: TableFieldDefinition = {
        ...currentField,
        columns: currentField.columns.map((column, index) =>
          index === columnIndex ? nextColumn : column,
        ),
      };

      return syncTableDateRuleColumns(
        syncTableMasterDetailColumns(
          typeof previousColumnKey === 'string' &&
            previousColumnKey !== nextColumn.fieldKey
            ? renameFormTableColumnBindings(
                nextField,
                previousColumnKey,
                nextColumn.fieldKey,
              )
            : nextField,
          currentField.columns,
        ),
        currentField.columns,
      );
    });
  }

  function handleAddTableColumn(field: TableFieldDefinition): void {
    const column = createTableColumnDefinition(field.columns, 'text');

    updateTableField(field.fieldKey, (currentField) => ({
      ...currentField,
      columns: [...currentField.columns, column],
    }));
    setSelectedColumnIndex(field.columns.length);
  }

  /**
   * By index, not by key: two columns can share a key mid-edit (the publish
   * lint catches that later), and filtering by key would delete both.
   */
  function applyRemoveTableColumn(fieldKey: string, columnIndex: number): void {
    updateTableField(fieldKey, (currentField) =>
      syncTableDateRuleColumns(
        syncTableMasterDetailColumns(
          {
            ...currentField,
            columns: currentField.columns.filter(
              (_, index) => index !== columnIndex,
            ),
          },
          currentField.columns,
        ),
        currentField.columns,
      ),
    );
    // Removing the open column leaves its neighbour open rather than closing
    // everything, so the panel does not collapse under the designer.
    setSelectedColumnIndex((current) =>
      current === null || current < columnIndex
        ? current
        : current === columnIndex
          ? null
          : current - 1,
    );
  }

  function handleReorderTableColumns(
    field: TableFieldDefinition,
    fromIndex: number,
    toIndex: number,
  ): void {
    updateTableField(field.fieldKey, (currentField) => ({
      ...currentField,
      columns: moveItemByIndex(currentField.columns, fromIndex, toIndex),
    }));
    // The selection follows the column it was on, not the position it left.
    setSelectedColumnIndex((current) =>
      current === null
        ? current
        : current === fromIndex
          ? toIndex
          : current > fromIndex && current <= toIndex
            ? current - 1
            : current < fromIndex && current >= toIndex
              ? current + 1
              : current,
    );
  }

  function handleOptionModeChange(
    field: FormOptionFieldDefinition,
    mode: 'multiple' | 'single',
    requestChange: OptionFieldChangeRequester,
  ): void {
    if (field.type !== 'select' && field.type !== 'autocomplete') {
      return;
    }

    if (readFormFieldSelectionMode(field) === mode) {
      return;
    }

    const currentDefaultValue = field.defaultValue;
    const defaultValue =
      mode === 'multiple'
        ? typeof currentDefaultValue === 'string'
          ? [currentDefaultValue]
          : currentDefaultValue
        : Array.isArray(currentDefaultValue)
          ? currentDefaultValue[0]
          : currentDefaultValue;

    requestChange(
      field,
      {
        ...field,
        defaultValue,
        mode,
      },
      '選擇模式變更可能轉換或捨棄既有預設值。',
    );
  }

  function requestDataSourceFieldChange(
    field: FormOptionFieldDefinition,
    nextField: FormFieldDefinition,
    impact = '此變更會替換目前選項來源；既有 options、dynamic reference 或 bindings 可能失效。',
  ): void {
    if (JSON.stringify(field) === JSON.stringify(nextField)) {
      return;
    }

    setPendingBuilderConfirmation({
      fieldKey: field.fieldKey,
      impact,
      kind: 'replace-field',
      nextField,
    });
  }

  /**
   * Applies straight away, with no confirmation. Picking a source is how a
   * designer explores what is available, and a prompt on every pick trains
   * people to dismiss prompts. Switching away from a configured source does
   * drop its bindings — see docs/17 for that trade.
   */
  function handleOptionSourceChange(
    field: FormOptionFieldDefinition,
    optionId: string | undefined,
    commit: FieldCommit<FormOptionFieldDefinition>,
  ): void {
    if (!optionId) {
      return;
    }

    if (optionId === STATIC_OPTION_SOURCE_ID) {
      if (!isFormDataSourceFieldDefinition(field)) {
        return;
      }

      const { dataSource, defaultValue, ...baseField } = field;
      void dataSource;
      void defaultValue;
      commit({
        ...baseField,
        options: [],
      } as FormOptionFieldDefinition);

      return;
    }

    const descriptor = dataSourceCatalog.find(
      (candidate) => readDataSourceDescriptorOptionId(candidate) === optionId,
    );

    if (!descriptor) {
      return;
    }

    if (isFormDataSourceFieldDefinition(field)) {
      const parameterKeys = new Set(
        descriptor.parameters.map((parameter) => parameter.key),
      );
      const nextBindings = field.dataSource.bindings.filter((binding) =>
        parameterKeys.has(binding.parameter),
      );

      commit({
        ...field,
        dataSource: {
          bindings: nextBindings,
          key: descriptor.key,
          version: descriptor.version,
        },
      });

      return;
    }

    // The default is kept: it may still resolve against the new source, and the
    // designer's publish check reports it when it does not. Only a dependency
    // binding clears it (ADR 27 §8).
    const { options, ...baseField } = field;
    void options;
    commit({
      ...baseField,
      dataSource: {
        bindings: [],
        key: descriptor.key,
        version: descriptor.version,
      },
    } as FormDataSourceOptionFieldDefinition);
  }

  function handleConfirmBuilderChange(): void {
    if (!pendingBuilderConfirmation) {
      return;
    }

    applyBuilderConfirmation(pendingBuilderConfirmation);
    setPendingBuilderConfirmation(null);
  }

  function applyBuilderConfirmation(
    confirmation: PendingBuilderConfirmation,
  ): void {
    if (confirmation.kind === 'remove-field') {
      applyRemoveField(confirmation.fieldKey);

      return;
    }

    if (confirmation.kind === 'remove-column') {
      applyRemoveTableColumn(confirmation.fieldKey, confirmation.columnIndex);

      return;
    }

    if (confirmation.kind === 'replace-column') {
      // The new type can leave a date rule with nothing to compare, so the
      // table's rules are brought in step with the columns it now has.
      updateTableField(confirmation.fieldKey, (currentField) =>
        syncTableDateRuleColumns(
          {
            ...currentField,
            columns: currentField.columns.map((column) =>
              column.fieldKey === confirmation.columnKey
                ? confirmation.nextColumn
                : column,
            ),
          },
          currentField.columns,
        ),
      );
      // A new type brings its own settings — options for a select, a range for
      // a number — so put the designer in front of them instead of leaving the
      // panel on whichever column was selected before.
      setSelectedColumnIndex(confirmation.columnIndex);

      return;
    }

    setSchema({
      ...schema,
      fields: schema.fields.map((field) =>
        field.fieldKey === confirmation.fieldKey
          ? confirmation.nextField
          : field,
      ),
    });
    setAdvancedSchemaMessage(null);
    setDataSourceLint(null);
  }

  async function handleLintDataSourceSchema(): Promise<void> {
    setDataSourceLintLoading(true);

    try {
      const result = await lintFormSchema(schema, uiSchema);
      // Lint lines carry stable `FORM_DATA_SOURCE_*` codes; show the designer
      // readable copy while keeping the field path.
      setDataSourceLint(result.errors.map(readLintDisplayMessage));
    } catch {
      setDataSourceLint(['目前無法完成 DataSource schema 驗證。']);
    } finally {
      setDataSourceLintLoading(false);
    }
  }

  /**
   * The backend lint speaks in schema paths and parameter keys
   * (`schema.fields[0].columns[1].dataSource.bindings missing required
   * parameter: plant`). The designer is looking at labels, so name the field,
   * the column and the parameter the way the settings panel does.
   */
  function readLintDisplayMessage(line: string): string {
    const missing = LINT_MISSING_PARAMETER_PATTERN.exec(line);

    if (missing?.[1] && missing[3]) {
      return `${readLintTargetLabel(missing[1], missing[2])}尚未指定必要參數「${readLintParameterLabel(missing[1], missing[2], missing[3])}」的來源`;
    }

    // `EXPR_*` lines get the shared per-code copy (the template designer's
    // wording), placed by the labels this panel shows.
    const expression = parseFormBindingExpressionLintLine(line);

    if (expression) {
      const fieldIndex = String(expression.fieldIndex);
      const columnIndex =
        expression.columnIndex === null
          ? undefined
          : String(expression.columnIndex);
      const field = schema.fields[expression.fieldIndex];
      const column = field ? readLintColumn(field, columnIndex) : undefined;
      const parameterKey =
        readLintBindingParameter(
          fieldIndex,
          columnIndex,
          String(expression.bindingIndex),
        ) ?? '';

      return readFormBindingExpressionLintMessage({
        code: expression.code,
        columnLabel: column ? column.label || column.fieldKey : null,
        fieldLabel: field ? field.label || field.fieldKey : '',
        parameterLabel: readLintParameterLabel(
          fieldIndex,
          columnIndex,
          parameterKey,
        ),
        subject: expression.subject,
      });
    }

    const unknown = LINT_UNKNOWN_PARAMETER_PATTERN.exec(line);

    if (unknown?.[1] && unknown[3]) {
      return `${readLintTargetLabel(unknown[1], unknown[2])}綁定了來源沒有的參數「${unknown[3]}」`;
    }

    return readFormSchemaLintMessage(line);
  }

  function readLintTargetLabel(
    fieldIndex: string,
    columnIndex: string | undefined,
  ): string {
    const field = schema.fields[Number(fieldIndex)];

    if (!field) {
      return '';
    }

    const fieldLabel = field.label || field.fieldKey;
    const column = readLintColumn(field, columnIndex);

    return column
      ? `「${fieldLabel}」表格的「${column.label || column.fieldKey}」欄`
      : `「${fieldLabel}」欄位`;
  }

  function readLintParameterLabel(
    fieldIndex: string,
    columnIndex: string | undefined,
    parameterKey: string,
  ): string {
    const field = schema.fields[Number(fieldIndex)];

    if (!field) {
      return parameterKey;
    }

    const target = readLintColumn(field, columnIndex) ?? field;
    const reference = isFormDataSourceFieldDefinition(target)
      ? target.dataSource
      : null;
    const descriptor = reference
      ? dataSourceCatalog.find(
          (candidate) =>
            candidate.key === reference.key &&
            candidate.version === reference.version,
        )
      : undefined;

    return (
      descriptor?.parameters.find((parameter) => parameter.key === parameterKey)
        ?.label || parameterKey
    );
  }

  function readLintBindingParameter(
    fieldIndex: string,
    columnIndex: string | undefined,
    bindingIndex: string,
  ): string | null {
    const field = schema.fields[Number(fieldIndex)];
    const target = field ? (readLintColumn(field, columnIndex) ?? field) : null;

    return target && isFormDataSourceFieldDefinition(target)
      ? (target.dataSource.bindings[Number(bindingIndex)]?.parameter ?? null)
      : null;
  }

  function readLintColumn(
    field: FormFieldDefinition,
    columnIndex: string | undefined,
  ): TableColumnDefinition | undefined {
    return typeof columnIndex === 'string' && isTableFieldDefinition(field)
      ? field.columns[Number(columnIndex)]
      : undefined;
  }

  function updatePreviewValues(values: FormRendererValues): void {
    setPreviewValues(values);
  }

  function updateFieldRequired(fieldKey: string, required: boolean): void {
    setSchema((currentSchema) => ({
      ...currentSchema,
      fields: currentSchema.fields.map((field): FormFieldDefinition =>
        field.fieldKey === fieldKey
          ? ({ ...field, required } as FormFieldDefinition)
          : field,
      ),
    }));
    setAdvancedSchemaMessage(null);
  }

  function updateSchemaJson(value: string): void {
    setSchemaJsonText(value);

    try {
      setSchema(JSON.parse(value) as FormDefinitionSchema);
      setAdvancedSchemaMessage(null);
    } catch {
      setAdvancedSchemaMessage('Form Schema JSON 格式不正確');
    }
  }

  function updateUiSchemaJson(value: string): void {
    setUiSchemaJsonText(value);

    try {
      setUiSchema(JSON.parse(value) as FormUiSchema);
      setAdvancedSchemaMessage(null);
    } catch {
      setAdvancedSchemaMessage('UI Schema JSON 格式不正確');
    }
  }

  return (
    <>
      {filterableCheckError ? (
        <BPMInlineMessage content={filterableCheckError} severity="warning" />
      ) : null}
      {filterableIssues.length > 0 ? (
        <Typography color="text-error" style={PRE_LINE_STYLE} variant="body">
          {filterableIssues.map((issue): string => issue.message).join('\n')}
        </Typography>
      ) : null}
      <DragDropContext onDragEnd={handleDragEnd} onDragStart={handleDragStart}>
        <div style={BUILDER_LAYOUT_STYLE}>
          {renderLibraryPane()}
          <div style={CANVAS_PANE_STYLE}>
            {renderCanvasToolbar()}
            {viewMode === 'design' ? renderCaseTitleSetting() : null}
            {viewMode === 'design' ? renderDesignCanvas() : renderPreview()}
          </div>
          {renderSettingsPane()}
        </div>
      </DragDropContext>
      {jsonOpen ? (
        <Modal
          confirmText="關閉"
          modalType="standard"
          onClose={(): void => setJsonOpen(false)}
          onConfirm={(): void => setJsonOpen(false)}
          open
          showCancelButton={false}
          showModalFooter
          showModalHeader
          size="wide"
          title="表單 JSON"
        >
          {renderAdvancedTab()}
        </Modal>
      ) : null}
      {pendingBuilderConfirmation ? (
        <Modal
          cancelText="返回"
          confirmText="確認變更"
          modalType="standard"
          onCancel={(): void => setPendingBuilderConfirmation(null)}
          onClose={(): void => setPendingBuilderConfirmation(null)}
          onConfirm={handleConfirmBuilderChange}
          open
          showModalFooter
          showModalHeader
          title={readBuilderConfirmationTitle(pendingBuilderConfirmation)}
        >
          {pendingBuilderConfirmation.kind === 'remove-field' ? (
            <div style={COMPACT_STACK_STYLE}>
              <Typography variant="body">
                此欄位仍被下列 DataSource binding
                使用；移除後請重新設定這些欄位。
              </Typography>
              <Typography color="text-warning" variant="body">
                {pendingBuilderConfirmation.affectedFieldKeys.join('、')}
              </Typography>
            </div>
          ) : pendingBuilderConfirmation.kind === 'remove-column' ? (
            <Typography variant="body">
              移除欄「{pendingBuilderConfirmation.columnKey}
              」後，既有案件仍保留原本的表單版本，但新版本的這一欄資料將不再被填寫。
            </Typography>
          ) : (
            <Typography variant="body">
              {pendingBuilderConfirmation.impact}
            </Typography>
          )}
        </Modal>
      ) : null}
    </>
  );

  /** Left pane: the field library, grouped; click to add or drag to the canvas. */
  function renderLibraryPane(): ReactElement {
    return (
      <aside aria-label="欄位元件" style={LIBRARY_PANE_STYLE}>
        <Typography component="h2" variant="label-primary">
          新增欄位
        </Typography>
        <Droppable
          droppableId={LIBRARY_DROPPABLE_ID}
          isDropDisabled
          renderClone={(provided, _snapshot, rubric): ReactElement =>
            renderLibraryItem(
              LIBRARY_ITEMS[rubric.source.index],
              rubric.source.index,
              provided,
              true,
            )
          }
        >
          {(droppableProvided): ReactElement => (
            <div
              {...droppableProvided.droppableProps}
              ref={droppableProvided.innerRef}
              style={COMPACT_STACK_STYLE}
            >
              {LIBRARY_GROUPS.map((group) => (
                <div key={group.title} style={COMPACT_STACK_STYLE}>
                  <Typography color="text-neutral" variant="caption">
                    {group.title}
                  </Typography>
                  <div style={LIBRARY_GRID_STYLE}>
                    {group.types.map((type): ReactElement | null => {
                      const index = LIBRARY_ITEMS.findIndex(
                        (item) => item.type === type,
                      );
                      const option = LIBRARY_ITEMS[index];

                      return option ? (
                        <Fragment key={type}>
                          <Draggable
                            disableInteractiveElementBlocking
                            draggableId={`${LIBRARY_DRAGGABLE_PREFIX}${type}`}
                            index={index}
                          >
                            {(draggableProvided): ReactElement =>
                              renderLibraryItem(
                                option,
                                index,
                                draggableProvided,
                                false,
                              )
                            }
                          </Draggable>
                          {draggingLibraryType === type ? (
                            <Button
                              disabled
                              icon={option.icon}
                              iconType="leading"
                              size="sub"
                              style={LIBRARY_BUTTON_STYLE}
                              type="button"
                              variant="base-secondary"
                            >
                              {option.label}
                            </Button>
                          ) : null}
                        </Fragment>
                      ) : null;
                    })}
                  </div>
                </div>
              ))}
              <div style={HIDDEN_STYLE}>{droppableProvided.placeholder}</div>
            </div>
          )}
        </Droppable>
      </aside>
    );
  }

  function renderLibraryItem(
    option: FieldTypeOption | undefined,
    index: number,
    draggableProvided: DraggableProvided,
    isClone: boolean,
  ): ReactElement {
    const providedStyle = draggableProvided.draggableProps.style;

    return (
      <div
        {...draggableProvided.draggableProps}
        {...(draggableProvided.dragHandleProps ?? {})}
        data-form-builder-library-item={option?.type}
        key={index}
        ref={draggableProvided.innerRef}
        // The drag handle defaults to role="button", which would nest a second
        // button around the one that adds the field on click.
        role="group"
        // The library is a palette, not a list: a button taken out of it is a
        // copy, so the rest stay where they are.
        style={
          isClone
            ? providedStyle
            : { ...providedStyle, transform: undefined, transition: undefined }
        }
      >
        {option ? (
          <Button
            icon={option.icon}
            iconType="leading"
            onClick={(): void => handleAddField(option.type)}
            size="sub"
            style={LIBRARY_BUTTON_STYLE}
            type="button"
            variant="base-secondary"
          >
            {option.label}
          </Button>
        ) : null}
      </div>
    );
  }

  function renderCanvasToolbar(): ReactElement {
    const conditionalCount = schema.fields.filter(hasConditionRules).length;

    return (
      <div style={CANVAS_TOOLBAR_STYLE}>
        <RadioGroup
          name="formBuilderViewMode"
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setViewMode(readViewMode(event.target.value))
          }
          options={[...VIEW_MODE_OPTIONS]}
          size="sub"
          type="segment"
          value={viewMode}
        />
        <Typography color="text-neutral" variant="caption">
          {schema.fields.length} 個欄位 · {conditionalCount} 個有條件
        </Typography>
      </div>
    );
  }

  /** 案件主旨: which fields' values name a case; see `caseTitleFieldKeys`. */
  function renderCaseTitleSetting(): ReactElement | null {
    const options = schema.fields.filter(isCaseTitlePartField).map((field) => ({
      id: field.fieldKey,
      name: field.label || field.fieldKey,
    }));

    if (options.length === 0) {
      return null;
    }

    // In the order they were picked, which is the order in the title.
    const picked = (uiSchema.caseTitleFieldKeys ?? []).flatMap((fieldKey) =>
      options.filter((option) => option.id === fieldKey),
    );

    return (
      <BPMFormField
        {...(picked.length > 0
          ? {
              hintText: `案件會叫做「${picked.map((option) => option.name).join(' - ')}」`,
            }
          : {})}
        label="案件主旨"
        layout={FormFieldLayout.VERTICAL}
        name="caseTitleFieldKeys"
      >
        <Select
          clearable
          fullWidth
          inputProps={{ 'aria-label': '案件主旨' }}
          mode="multiple"
          onChange={(selected): void => {
            const { caseTitleFieldKeys: _previous, ...rest } = uiSchema;

            setUiSchema(
              selected.length > 0
                ? {
                    ...rest,
                    caseTitleFieldKeys: selected.map((option) => option.id),
                  }
                : rest,
            );
            setAdvancedSchemaMessage(null);
          }}
          options={options}
          placeholder="選擇要組成主旨的欄位"
          value={picked}
        />
      </BPMFormField>
    );
  }

  function renderDesignCanvas(): ReactElement {
    return (
      <div
        ref={canvasPaperRef}
        // As wide as the design / preview bar above it.
        style={CANVAS_PAPER_STYLE}
      >
        {schema.fields.length === 0 ? (
          <div style={EMPTY_CANVAS_STYLE}>
            <div style={COMPACT_STACK_STYLE}>
              <Typography component="h3" variant="h3">
                尚未建立欄位
              </Typography>
              <Typography color="text-neutral" variant="body">
                從左側新增第一個欄位，或直接建立常用文字欄位開始設計。
              </Typography>
            </div>
            <div style={EMPTY_CANVAS_ACTIONS_STYLE}>
              <Button
                onClick={(): void => handleAddField('text')}
                variant="base-primary"
              >
                新增文字欄位
              </Button>
              <Button
                onClick={(): void => handleAddField('textarea')}
                variant="base-secondary"
              >
                新增長文字
              </Button>
            </div>
          </div>
        ) : null}
        <Droppable direction="horizontal" droppableId={CANVAS_DROPPABLE_ID}>
          {(droppableProvided): ReactElement => (
            <div
              {...droppableProvided.droppableProps}
              ref={droppableProvided.innerRef}
              style={CANVAS_FIELDS_STYLE}
            >
              {schema.fields.map((field, index) => (
                <Draggable
                  draggableId={field.fieldKey}
                  index={index}
                  key={field.fieldKey}
                >
                  {(draggableProvided, snapshot): ReactElement =>
                    renderFieldCard(field, index, draggableProvided, snapshot)
                  }
                </Draggable>
              ))}
              {/* Cards do not shift aside during a drag (see the drop
                  indicator), so the list's end-of-row spacer stays hidden. */}
              <div style={HIDDEN_STYLE}>{droppableProvided.placeholder}</div>
            </div>
          )}
        </Droppable>
        <Droppable droppableId={DROP_ZONE_DROPPABLE_ID}>
          {(droppableProvided): ReactElement => (
            <div
              {...droppableProvided.droppableProps}
              ref={droppableProvided.innerRef}
              style={{
                ...DROP_ZONE_STYLE,
                ...(canvasDropTarget?.side === 'end'
                  ? DROP_ZONE_ACTIVE_STYLE
                  : null),
              }}
            >
              {canvasDropTarget?.side === 'end'
                ? '放開以加到最後'
                : '拖曳欄位到這裡'}
              <div style={HIDDEN_STYLE}>{droppableProvided.placeholder}</div>
            </div>
          )}
        </Droppable>
      </div>
    );
  }

  function renderFieldCard(
    field: FormFieldDefinition,
    index: number,
    draggableProvided: DraggableProvided,
    snapshot: DraggableStateSnapshot,
  ): ReactElement {
    const isDragging = snapshot.isDragging;
    const selected = field.fieldKey === selectedField?.fieldKey;
    const width = readFieldWidth(field.fieldKey);
    // On a phone every card spans the row: ⅓ / ½ cards would be too narrow
    // to read, and the card toolbar would run off the screen.
    const widthStyle = readFieldWidthStyle(compactViewport ? 'FULL' : width);
    const providedStyle = draggableProvided.draggableProps.style;
    // Only the dragged card moves: the others hold still and the indicator
    // shows the drop point. The drop lands at once, not by sliding to the
    // slot the list would have picked.
    const motionStyle: CSSProperties = isDragging
      ? {
          ...providedStyle,
          ...(snapshot.isDropAnimating
            ? { transitionDuration: '0.001s' }
            : null),
        }
      : { ...providedStyle, transform: undefined, transition: undefined };
    const indicatorSide =
      canvasDropTarget?.fieldKey === field.fieldKey
        ? canvasDropTarget.side
        : null;

    const card = (
      <div
        {...draggableProvided.draggableProps}
        {...(draggableProvided.dragHandleProps ?? {})}
        data-form-builder-field-index={index}
        data-form-builder-field-key={field.fieldKey}
        onClick={(): void => setSelectedFieldKey(field.fieldKey)}
        ref={draggableProvided.innerRef}
        style={{
          ...FIELD_CARD_STYLE,
          ...widthStyle,
          ...(selected ? FIELD_CARD_SELECTED_STYLE : null),
          ...(aiChangedFieldKeys?.has(field.fieldKey)
            ? AI_CHANGED_STYLE
            : null),
          ...(isDragging ? FIELD_CARD_DRAGGING_STYLE : null),
          ...motionStyle,
        }}
        title="點擊選取，拖曳排序"
      >
        {indicatorSide === 'before' || indicatorSide === 'after' ? (
          <span
            aria-hidden
            style={{
              ...DROP_INDICATOR_STYLE,
              [indicatorSide === 'before' ? 'left' : 'right']:
                DROP_INDICATOR_OFFSET,
            }}
          />
        ) : null}
        {aiChangedFieldKeys?.has(field.fieldKey) ? <AiChangedTag /> : null}
        {renderFieldCardBody(field)}
        {selected && !isDragging ? (
          <div
            onClick={(event: MouseEvent<HTMLDivElement>): void =>
              event.stopPropagation()
            }
            style={FIELD_TOOLBAR_STYLE}
          >
            <RadioGroup
              name="formBuilderFieldWidth"
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                handleFieldWidthChange(
                  field.fieldKey,
                  readFieldWidthOption(event.target.value),
                )
              }
              options={FIELD_WIDTH_OPTIONS.map((option) => ({
                // A table must stay FULL width (ADR 16 §3.7).
                disabled: field.type === 'table' && option.id !== 'FULL',
                id: option.id,
                name: option.name,
              }))}
              size="sub"
              type="segment"
              value={width}
            />
            {/* Icon-only, named by their tooltips: a narrow toolbar fits a ⅓
                card. */}
            {/* A finger cannot drag a card and scroll the page at once, so a
                touch screen also gets step buttons for the order. */}
            {touchReorder ? (
              <>
                <Button
                  aria-label="上移"
                  disabled={index === 0}
                  icon={ChevronUpIcon}
                  iconType="icon-only"
                  onClick={(): void => moveField(index, index - 1)}
                  size="sub"
                  type="button"
                  variant="base-ghost"
                >
                  上移
                </Button>
                <Button
                  aria-label="下移"
                  disabled={index === schema.fields.length - 1}
                  icon={ChevronDownIcon}
                  iconType="icon-only"
                  onClick={(): void => moveField(index, index + 1)}
                  size="sub"
                  type="button"
                  variant="base-ghost"
                >
                  下移
                </Button>
              </>
            ) : null}
            <Button
              aria-label="複製"
              icon={CopyIcon}
              iconType="icon-only"
              onClick={(): void => handleDuplicateField(field.fieldKey)}
              size="sub"
              type="button"
              variant="base-ghost"
            >
              複製
            </Button>
            <Button
              aria-label="刪除"
              icon={TrashIcon}
              iconType="icon-only"
              onClick={(): void => handleRemoveField(field.fieldKey)}
              size="sub"
              type="button"
              variant="destructive-ghost"
            >
              刪除
            </Button>
          </div>
        ) : null}
      </div>
    );

    if (!isDragging) {
      return card;
    }

    return (
      <>
        {card}
        <div
          aria-hidden
          style={{
            ...FIELD_CARD_STYLE,
            ...widthStyle,
            ...FIELD_CARD_GHOST_STYLE,
          }}
        >
          {renderFieldCardBody(field)}
        </div>
      </>
    );
  }

  function renderFieldCardBody(field: FormFieldDefinition): ReactElement {
    return (
      <>
        <div style={FIELD_CARD_TITLE_STYLE}>
          <Typography component="span" variant="label-primary">
            {field.label}
            {field.required ? (
              <sup aria-label="必填" style={REQUIRED_ASTERISK_STYLE}>
                *
              </sup>
            ) : null}
          </Typography>
          {field.visibleWhen ? (
            <Badge size="sub" text="條件顯示" variant="dot-info" />
          ) : hasConditionRules(field) ? (
            <Badge size="sub" text="條件規則" variant="dot-info" />
          ) : null}
          {field.hidden ? (
            <Badge size="sub" text="只存不顯示" variant="dot-inactive" />
          ) : null}
          {field.readonly === true ? (
            <Badge size="sub" text="一律唯讀" variant="dot-inactive" />
          ) : null}
        </div>
        <div
          style={
            field.type === 'textarea'
              ? FIELD_CARD_TALL_CONTROL_STYLE
              : FIELD_CARD_CONTROL_STYLE
          }
        >
          {field.type === 'textarea' ? (
            readFieldPreviewText(field)
          ) : (
            <span style={FIELD_CARD_CONTROL_TEXT_STYLE}>
              {readFieldPreviewText(field)}
            </span>
          )}
        </div>
      </>
    );
  }

  function renderPreview(): ReactElement {
    return (
      <div
        style={{
          ...PREVIEW_FRAME_STYLE,
          maxWidth: viewMode === 'mobile' ? CANVAS_MOBILE_WIDTH : '100%',
        }}
      >
        <FormRenderer
          dataSourceContext={{ kind: 'preview' }}
          onChange={updatePreviewValues}
          schema={schema}
          uiSchema={uiSchema}
          value={previewValues}
        />
      </div>
    );
  }

  /** Right pane: the selected field's properties, in three sub tabs. */
  function renderSettingsPane(): ReactElement {
    return (
      <aside aria-label="欄位屬性" style={SETTINGS_PANE_STYLE}>
        {selectedField ? (
          renderFieldSettings(selectedField)
        ) : (
          <Typography color="text-neutral" variant="body">
            請先新增或選取欄位。
          </Typography>
        )}
      </aside>
    );
  }

  function renderFieldSettings(field: FormFieldDefinition): ReactElement {
    // A 文字標籤 has no value, so there is nothing to validate.
    const settingsTabItems = isStaticTextFieldDefinition(field)
      ? SETTINGS_TAB_ITEMS.filter((item) => item.key !== 'validation')
      : SETTINGS_TAB_ITEMS;
    const activeTab = settingsTabItems.some((item) => item.key === settingsTab)
      ? settingsTab
      : 'content';

    return (
      <div style={FIELD_SETTINGS_FORM_STYLE}>
        <div style={SETTINGS_HEADER_STYLE}>
          <Typography color="text-neutral" variant="caption">
            {readFieldTypeLabel(field.type)}
          </Typography>
          <Typography component="h2" variant="h3">
            {field.label || field.fieldKey}
          </Typography>
          {/* A standing summary, not a message: nothing to dismiss. */}
          <div data-form-builder-field-summary="" style={FIELD_SUMMARY_STYLE}>
            <Typography variant="body">
              {readFieldSummary(field, schema.fields)}
            </Typography>
          </div>
          {filterableIssueByPath.has(field.fieldKey) ? (
            <BPMInlineMessage
              content={filterableIssueByPath.get(field.fieldKey) ?? ''}
              severity="error"
            />
          ) : null}
        </div>
        <Tab
          activeKey={activeTab}
          onChange={(activeKey: Key): void =>
            setSettingsTab(activeKey as SettingsTabKey)
          }
          size="sub"
        >
          {settingsTabItems.map((item) => (
            <TabItem key={item.key}>{item.label}</TabItem>
          ))}
        </Tab>
        {activeTab === 'content'
          ? isStaticTextFieldDefinition(field)
            ? renderStaticTextSettings(field)
            : renderContentSettings(field)
          : null}
        {activeTab === 'validation' ? renderValidationSettings(field) : null}
        {activeTab === 'condition' ? renderConditionSettings(field) : null}
        {renderSystemSettings(field)}
      </div>
    );
  }

  function renderStaticTextSettings(
    field: StaticTextFieldDefinition,
  ): ReactElement {
    return (
      <div style={FIELD_SETTINGS_SECTION_STYLE}>
        {renderSettingsFormRow(
          '名稱',
          'fieldLabel',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateSelectedField({ label: event.target.value })
            }
            placeholder="例如：填寫說明"
            value={field.label}
            variant="base"
          />,
          false,
          { severity: 'info', text: '只在設計時辨識用，不會顯示在表單上。' },
        )}
        {renderSettingsFormRow(
          '顯示內容',
          'fieldStaticText',
          <Textarea
            maxLength={STATIC_TEXT_MAX_LENGTH}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
              const text = event.target.value;

              updateSelectedFieldWith((current) =>
                isStaticTextFieldDefinition(current)
                  ? { ...current, text }
                  : current,
              );
            }}
            placeholder="例如：請先閱讀 https://example.com/guide"
            rows={6}
            value={field.text}
          />,
          false,
          {
            severity: 'info',
            text: '可以換行。http://、https://、mailto: 開頭的網址會變成連結；不支援 HTML。',
          },
        )}
      </div>
    );
  }

  function renderContentSettings(field: FormFieldDefinition): ReactElement {
    return (
      <>
        <div style={FIELD_SETTINGS_SECTION_STYLE}>
          {renderSettingsFormRow(
            '標題',
            'fieldLabel',
            <Input
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                updateSelectedField({ label: event.target.value })
              }
              placeholder="例如：申請金額"
              value={field.label}
              variant="base"
            />,
          )}
          {/*
            A table has no single control to hint at — `FormTableField` never
            reads `placeholder` — so the input is hidden rather than left there
            doing nothing. Any value already stored is kept untouched.
          */}
          {isTableFieldDefinition(field)
            ? null
            : renderSettingsFormRow(
                '提示文字',
                'fieldPlaceholder',
                <Input
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    updateSelectedField({
                      placeholder: event.target.value || undefined,
                    })
                  }
                  placeholder="例如：請輸入申請金額"
                  value={field.placeholder ?? ''}
                  variant="base"
                />,
              )}
          {renderSettingsFormRow(
            '欄位說明',
            'fieldDescription',
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                updateSelectedField({
                  description: event.target.value || undefined,
                })
              }
              placeholder="例如：請填含稅金額，會顯示在欄位下方"
              rows={2}
              value={field.description ?? ''}
            />,
          )}
          {renderTypeSpecificSettings(
            field,
            commitSelectedField,
            requestDataSourceFieldChange,
            requestDataSourceFieldChange,
            undefined,
            'content',
          )}
          {isTextFieldDefinition(field)
            ? renderSettingsFormRow(
                '以連結顯示',
                'fieldDisplayAsLink',
                <Toggle
                  checked={field.displayAs === 'link'}
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    updateSelectedFieldWith((current) =>
                      event.target.checked
                        ? isTextFieldDefinition(current)
                          ? { ...current, displayAs: 'link' }
                          : current
                        : removeFieldKey(current, 'displayAs'),
                    )
                  }
                />,
              )
            : null}
        </div>
        {isTableFieldDefinition(field)
          ? renderTableColumnsSection(field)
          : null}
      </>
    );
  }

  function renderValidationSettings(field: FormFieldDefinition): ReactElement {
    return (
      <div style={FIELD_SETTINGS_SECTION_STYLE}>
        {renderSettingsFormRow(
          '必填',
          'fieldRequired',
          <Toggle
            checked={Boolean(field.required)}
            disabled={field.hidden === true}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateFieldRequired(field.fieldKey, event.target.checked)
            }
          />,
          false,
          field.hidden === true
            ? {
                severity: 'info',
                text: '只存資料、不顯示的欄位不能設為必填。',
              }
            : undefined,
        )}
        {renderSettingsFormRow(
          '未填時的提示',
          'fieldRequiredErrorMessage',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateSelectedFieldWith((current) =>
                event.target.value
                  ? { ...current, requiredErrorMessage: event.target.value }
                  : removeFieldKey(current, 'requiredErrorMessage'),
              )
            }
            placeholder={`預設為「${field.label || field.fieldKey}為必填欄位。」`}
            value={field.requiredErrorMessage ?? ''}
            variant="base"
          />,
        )}
        {renderTypeSpecificSettings(
          field,
          commitSelectedField,
          requestDataSourceFieldChange,
          requestDataSourceFieldChange,
          undefined,
          'validation',
        )}
      </div>
    );
  }

  /** The 「進階（系統整合）」 accordion at the foot of the properties pane. */
  function renderSystemSettings(field: FormFieldDefinition): ReactElement {
    return (
      <Accordion size="sub" title="進階（系統整合）">
        <div style={FIELD_SETTINGS_SECTION_STYLE}>
          {renderSettingsFormRow(
            '欄位 Key',
            'fieldKey',
            <Input
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                updateSelectedField({ fieldKey: event.target.value })
              }
              placeholder="例如：amount"
              value={field.fieldKey}
              variant="base"
            />,
          )}
          {isStaticTextFieldDefinition(field)
            ? null
            : renderStoredValueSettings(field)}
          <div style={FIELD_SETTINGS_HINT_STYLE}>
            <Button
              onClick={handleOpenJson}
              size="sub"
              type="button"
              variant="base-secondary"
            >
              檢視表單 JSON
            </Button>
          </div>
        </div>
      </Accordion>
    );
  }

  /** What only a field with a value has: search filtering and store-only. */
  function renderStoredValueSettings(field: FormFieldDefinition): ReactElement {
    return (
      <>
        {renderSettingsFormRow(
          '可在案件搜尋中篩選',
          'fieldFilterable',
          <Toggle
            checked={field.filterable === true}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              updateSelectedFieldWith((current) =>
                event.target.checked
                  ? { ...current, filterable: true }
                  : removeFieldKey(current, 'filterable'),
              )
            }
          />,
        )}
        {field.filterable === true ? (
          <Typography
            color="text-neutral"
            style={FIELD_SETTINGS_HINT_STYLE}
            variant="body"
          >
            {FILTERABLE_WARNING}
          </Typography>
        ) : null}
        {filterableIssueByPath.has(field.fieldKey) ? (
          <Typography
            color="text-error"
            style={FIELD_SETTINGS_HINT_STYLE}
            variant="body"
          >
            {filterableIssueByPath.get(field.fieldKey)}
          </Typography>
        ) : null}
        {renderSettingsFormRow(
          '只存資料、不顯示',
          'fieldHidden',
          <Toggle
            checked={field.hidden === true}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              // A hidden field can never be required (the publish lint
              // rejects the pair), so ticking it also clears 必填.
              updateSelectedFieldWith((current) =>
                event.target.checked
                  ? { ...current, hidden: true, required: false }
                  : removeFieldKey(current, 'hidden'),
              )
            }
          />,
        )}
        {field.hidden === true ? (
          <Typography
            color="text-neutral"
            style={FIELD_SETTINGS_HINT_STYLE}
            variant="body"
          >
            填寫、唯讀與重送畫面都不會顯示這個欄位，值仍會存下來； 透過 API
            仍然讀得到這個值，不是權限控管。
          </Typography>
        ) : null}
      </>
    );
  }

  function renderTypeSpecificSettings(
    field: FormFieldDefinition,
    commit: FieldCommit<FormFieldDefinition>,
    requestChange: OptionFieldChangeRequester,
    requestDependencyChange: DataSourceBindingScope['requestDependencyChange'],
    /**
     * The sibling columns a `ROW_FIELD` binding may address. Present only when
     * the field being edited is itself a table column (ADR 16 §3.4).
     */
    rowColumns?: readonly TableColumnDefinition[],
    section: SettingsSection = 'all',
  ): ReactElement | null {
    const showContent = section !== 'validation';
    const showValidation = section !== 'content';

    if (isTextFieldDefinition(field)) {
      return renderTextFieldSettings(field, commit, section);
    }

    if (isNumberFieldDefinition(field)) {
      return renderNumberFieldSettings(field, commit, section);
    }

    if (isDateFieldDefinition(field)) {
      return (
        <>
          {showContent ? renderDateFieldSettings(field, commit) : null}
          {showValidation
            ? renderDateRuleSettings(field, commit, rowColumns ?? schema.fields)
            : null}
        </>
      );
    }

    if (isFormOptionFieldDefinition(field)) {
      return showContent
        ? renderOptionFieldSettings(
            field,
            commit,
            requestChange,
            requestDependencyChange,
            rowColumns,
          )
        : null;
    }

    if (field.type === 'boolean') {
      return showContent ? renderBooleanFieldSettings(field, commit) : null;
    }

    if (field.type === 'file_upload') {
      return showValidation
        ? renderFileUploadFieldSettings(field, commit)
        : null;
    }

    if (isMemberFieldDefinition(field)) {
      return showContent ? renderMemberFieldSettings(field, commit) : null;
    }

    if (isTableFieldDefinition(field)) {
      return renderTableFieldSettings(field, section);
    }

    return null;
  }

  function renderTableFieldSettings(
    field: TableFieldDefinition,
    section: SettingsSection,
  ): ReactElement {
    const bounds = readFormTableRowBounds(field);

    return (
      <>
        {section !== 'content'
          ? renderSettingsFormRow(
              '最少列數',
              'fieldMinRows',
              renderNumberInput(
                field.minRows,
                (value): void =>
                  updateTableField(field.fieldKey, (currentField) => ({
                    ...currentField,
                    minRows: value,
                  })),
                '例如：1',
                { max: bounds.maxRows, min: 0 },
              ),
            )
          : null}
        {section !== 'content'
          ? renderSettingsFormRow(
              '最多列數',
              'fieldMaxRows',
              renderNumberInput(
                field.maxRows,
                (value): void =>
                  updateTableField(field.fieldKey, (currentField) => ({
                    ...currentField,
                    maxRows: value,
                  })),
                `未設定即為 ${FORM_TABLE_MAX_ROWS}`,
                { max: FORM_TABLE_MAX_ROWS, min: Math.max(bounds.minRows, 1) },
              ),
            )
          : null}
        {section !== 'content' ? renderNoOverlapSettings(field) : null}
        {section !== 'validation' ? renderMasterDetailSettings(field) : null}
        {section !== 'validation'
          ? renderSettingsFormRow(
              '新增列按鈕文字',
              'fieldAddRowLabel',
              <Input
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  updateTableField(field.fieldKey, (currentField) => ({
                    ...currentField,
                    addRowLabel: event.target.value || undefined,
                  }))
                }
                placeholder="預設為「新增一列」"
                value={field.addRowLabel ?? ''}
                variant="base"
              />,
            )
          : null}
      </>
    );
  }

  /**
   * 填寫方式: directly in the table, or a list of a few columns with an editor
   * for the picked row. The columns to list only show for the latter, and the
   * last one cannot be removed (the schema linter refuses an empty list).
   */
  function renderMasterDetailSettings(
    field: TableFieldDefinition,
  ): ReactElement {
    const summaryKeys = field.masterDetail?.summaryColumnKeys;
    const columnOptions = field.columns.map((column) => ({
      id: column.fieldKey,
      name: column.label || column.fieldKey,
    }));

    return (
      <>
        {renderSettingsFormRow(
          '填寫方式',
          'fieldTableDisplay',
          <Select
            clearable={false}
            fullWidth
            inputProps={{ 'aria-label': '填寫方式' }}
            onChange={(option): void => {
              const listed = option?.id === TABLE_DISPLAY_LIST;

              if (listed !== (summaryKeys !== undefined)) {
                updateTableField(field.fieldKey, (currentField) =>
                  withTableSummaryColumns(
                    currentField,
                    listed
                      ? currentField.columns
                          .slice(0, DEFAULT_SUMMARY_COLUMN_COUNT)
                          .map((column) => column.fieldKey)
                      : null,
                  ),
                );
              }
            }}
            options={[...TABLE_DISPLAY_OPTIONS]}
            placeholder="選擇填寫方式"
            value={readSelectOption(
              TABLE_DISPLAY_OPTIONS,
              summaryKeys === undefined
                ? TABLE_DISPLAY_GRID
                : TABLE_DISPLAY_LIST,
            )}
          />,
          false,
          summaryKeys === undefined
            ? undefined
            : { severity: 'info', text: '點清單上的一列，就能填寫完整內容。' },
        )}
        {summaryKeys === undefined
          ? null
          : renderSettingsFormRow(
              '清單顯示的欄',
              'fieldTableSummaryColumns',
              <Select
                clearable={false}
                fullWidth
                inputProps={{ 'aria-label': '清單顯示的欄' }}
                mode="multiple"
                onChange={(options): void => {
                  if (options.length > 0) {
                    updateTableField(field.fieldKey, (currentField) =>
                      withTableSummaryColumns(
                        currentField,
                        options.map((option) => option.id),
                      ),
                    );
                  }
                }}
                options={columnOptions}
                placeholder="選擇要顯示的欄"
                value={summaryKeys.flatMap((key) =>
                  columnOptions.filter((option) => option.id === key),
                )}
              />,
            )}
      </>
    );
  }

  /**
   * Rendered as a sibling of the settings grid rather than inside it: the grid
   * is capped at a readable two-column width, and this list wants the whole
   * panel. It is also deliberately not wrapped in a form field, because
   * Mezzanine caps a field's data entry at 640px — that cap is what squeezed
   * the list into a third of the panel while the settings beside it ran wide.
   */
  function renderTableColumnsSection(
    field: TableFieldDefinition,
  ): ReactElement {
    return (
      <div style={TABLE_COLUMNS_SECTION_STYLE}>
        <div style={TABLE_COLUMNS_HEADER_STYLE}>
          <Typography component="h3" variant="label-primary">
            欄（{field.columns.length}）
          </Typography>
          <Button
            icon={PlusIcon}
            iconType="leading"
            onClick={(): void => handleAddTableColumn(field)}
            size="sub"
            type="button"
            variant="base-secondary"
          >
            新增欄
          </Button>
        </div>
        {renderTableColumnsTable(field)}
      </div>
    );
  }

  function renderTableColumnsTable(field: TableFieldDefinition): ReactElement {
    const columnRows: TableColumnRow[] = field.columns.map((column, index) => ({
      fieldKey: column.fieldKey,
      index,
      // Keyed by position, not by column key: the key is what this row edits,
      // so keying on it remounts the input after the first character and drops
      // the caret. Reordering rewrites the whole array anyway, which is the
      // same reason the static option table keys by index.
      key: `${field.fieldKey}-column-${index}`,
      label: column.label,
      type: column.type,
    }));
    // The settings pane is 360px wide: four controls in a row left each one a
    // sliver, so a row only names the column and its settings open below it.
    const columns: TableColumn<TableColumnRow>[] = [
      {
        key: 'label',
        render: (row): ReactElement => (
          <div style={TABLE_COLUMN_NAME_STYLE}>
            <Typography ellipsis variant="body">
              {row.label || row.fieldKey}
            </Typography>
            <Typography color="text-neutral" ellipsis variant="caption">
              {[
                readTableColumnTypeLabel(row.type),
                ...(readTableColumn(field, row.index).required ? ['必填'] : []),
              ].join('・')}
            </Typography>
            {readTableColumnFilterIssue(field, row.index) ? (
              <Typography color="text-error" variant="caption">
                可篩選的設定有問題
              </Typography>
            ) : null}
          </div>
        ),
        title: '標題',
      },
    ];
    const actions: TableActions<TableColumnRow> = {
      render: (row): ReturnType<TableActions<TableColumnRow>['render']> => [
        {
          // A table with no columns cannot be published (ADR 16 §4), so the
          // last one stays.
          disabled: (): boolean => field.columns.length <= 1,
          icon: TrashIcon,
          iconType: 'leading',
          name: '移除此欄',
          onClick: (): void =>
            setPendingBuilderConfirmation({
              columnIndex: row.index,
              columnKey: row.fieldKey,
              fieldKey: field.fieldKey,
              kind: 'remove-column',
            }),
          variant: 'destructive-ghost',
        },
      ],
      width: 104,
    };
    const expandedRowKey =
      selectedColumnIndex === null
        ? undefined
        : columnRows[selectedColumnIndex]?.key;

    return (
      <Table
        actions={actions}
        columns={columns}
        dataSource={columnRows}
        draggable={{
          enabled: true,
          onDragEnd: (_rows, options): void =>
            handleReorderTableColumns(
              field,
              options.fromIndex,
              options.toIndex,
            ),
        }}
        // Expanding a row is what selects the column: the settings then sit
        // under the row they belong to, so there is nothing to guess about
        // which column is being edited.
        expandable={{
          expandedRowKeys: expandedRowKey ? [expandedRowKey] : [],
          expandedRowRender: (row): ReactNode =>
            renderTableColumnSettings(field, row.index),
          onExpand: (expanded, row): void =>
            setSelectedColumnIndex(expanded ? row.index : null),
        }}
        fullWidth
        // Two lines of text a row, one more than the compact default holds.
        rowHeightPreset="detailed"
        showHeader={false}
        size="sub"
      />
    );
  }

  function readTableColumnFilterIssue(
    field: TableFieldDefinition,
    columnIndex: number,
  ): string | undefined {
    const column = field.columns[columnIndex];

    return column
      ? filterableIssueByPath.get(`${field.fieldKey}.${column.fieldKey}`)
      : undefined;
  }

  function renderTableColumnSettings(
    field: TableFieldDefinition,
    columnIndex: number,
  ): ReactNode {
    const column = field.columns[columnIndex];

    if (!column) {
      return null;
    }

    const filterIssue = readTableColumnFilterIssue(field, columnIndex);

    return (
      <div style={TABLE_COLUMN_SETTINGS_STYLE}>
        {renderSettingsFormRow(
          '標題',
          'columnLabel',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitTableColumn(field, columnIndex, {
                ...column,
                label: event.target.value,
              })
            }
            placeholder="例如：數量"
            value={column.label}
            variant="base"
          />,
        )}
        {renderSettingsFormRow(
          '型別',
          'columnType',
          <Select
            clearable={false}
            fullWidth
            menuMaxHeight={TYPE_MENU_MAX_HEIGHT}
            onChange={(option): void =>
              handleTableColumnTypeChange(field, columnIndex, option?.id)
            }
            options={[...TABLE_COLUMN_TYPE_OPTIONS]}
            placeholder="選擇型別"
            value={readSelectOption(TABLE_COLUMN_TYPE_OPTIONS, column.type)}
          />,
        )}
        {renderSettingsFormRow(
          '必填',
          'columnRequired',
          <Toggle
            checked={column.required === true}
            inputProps={{
              'aria-label': `${column.label || column.fieldKey} 必填`,
            }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitTableColumn(field, columnIndex, {
                ...column,
                required: event.target.checked,
              })
            }
          />,
        )}
        {renderSettingsFormRow(
          '可篩選',
          'columnFilterable',
          <Toggle
            checked={column.filterable === true}
            inputProps={{
              'aria-label': `${column.label || column.fieldKey} 可篩選`,
            }}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitTableColumn(field, columnIndex, {
                ...column,
                filterable: event.target.checked,
              })
            }
          />,
          false,
          filterIssue
            ? { severity: 'error', text: filterIssue }
            : column.filterable === true
              ? { severity: 'info', text: FILTERABLE_WARNING }
              : undefined,
        )}
        {renderSettingsFormRow(
          '欄位 Key',
          'columnFieldKey',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitTableColumn(field, columnIndex, {
                ...column,
                fieldKey: event.target.value,
              })
            }
            placeholder="例如：qty"
            value={column.fieldKey}
            variant="base"
          />,
        )}
        {renderSettingsFormRow(
          '提示文字',
          'columnPlaceholder',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitTableColumn(field, columnIndex, {
                ...column,
                placeholder: event.target.value || undefined,
              })
            }
            placeholder="例如：請輸入數量"
            value={column.placeholder ?? ''}
            variant="base"
          />,
        )}
        {renderTypeSpecificSettings(
          column,
          (nextColumn): void => {
            if (isTableColumnFieldType(nextColumn.type)) {
              commitTableColumn(
                field,
                columnIndex,
                nextColumn as TableColumnDefinition,
              );
            }
          },
          // A column's option-source and selection-mode changes apply directly:
          // the confirmation modal is reserved for the two discrete destructive
          // column actions (delete, retype).
          (_column, nextColumn): void => {
            if (isTableColumnFieldType(nextColumn.type)) {
              commitTableColumn(
                field,
                columnIndex,
                nextColumn as TableColumnDefinition,
              );
            }
          },
          // A dependency binding drops the column's default, so it asks first.
          (currentColumn, nextColumn, impact): void =>
            setPendingBuilderConfirmation({
              columnIndex,
              columnKey: currentColumn.fieldKey,
              fieldKey: field.fieldKey,
              impact,
              kind: 'replace-column',
              nextColumn: nextColumn as TableColumnDefinition,
            }),
          field.columns,
        )}
      </div>
    );
  }

  function handleTableColumnTypeChange(
    field: TableFieldDefinition,
    columnIndex: number,
    optionId: string | undefined,
  ): void {
    const column = field.columns[columnIndex];
    const nextType = TABLE_COLUMN_TYPE_OPTIONS.find(
      (option) => option.id === optionId,
    )?.id;

    if (!column || !nextType || column.type === nextType) {
      return;
    }

    const nextColumn = convertTableColumnType(column, nextType);
    const discarded = [
      ...readDiscardedColumnSettings(column, nextType),
      ...(field.noOverlap &&
      (field.noOverlap.startColumnKey === column.fieldKey ||
        field.noOverlap.endColumnKey === column.fieldKey ||
        field.noOverlap.groupColumnKeys.includes(column.fieldKey))
        ? ['各列時間不可重疊的設定']
        : []),
    ];

    // Nothing configured yet means nothing to lose, and a confirmation that
    // warns about losing nothing only teaches people to dismiss confirmations.
    if (discarded.length === 0) {
      commitTableColumn(field, columnIndex, nextColumn);
      setSelectedColumnIndex(columnIndex);

      return;
    }

    setPendingBuilderConfirmation({
      columnIndex,
      columnKey: column.fieldKey,
      fieldKey: field.fieldKey,
      impact: `「${column.label || column.fieldKey}」改為${readTableColumnTypeLabel(nextType)}後，這一欄的${discarded.join('、')}會被捨棄。`,
      kind: 'replace-column',
      nextColumn,
    });
  }

  function readTableColumnTypeLabel(
    type: TableColumnDefinition['type'],
  ): string {
    return (
      TABLE_COLUMN_TYPE_OPTIONS.find((option) => option.id === type)?.name ??
      type
    );
  }

  function readTableColumn(
    field: TableFieldDefinition,
    columnIndex: number,
  ): TableColumnDefinition {
    const column = field.columns[columnIndex];

    if (!column) {
      throw new Error(
        `Table ${field.fieldKey} has no column at index ${columnIndex}.`,
      );
    }

    return column;
  }

  function renderTextFieldSettings(
    field: TextFieldDefinition,
    commit: FieldCommit<TextFieldDefinition>,
    section: SettingsSection,
  ): ReactElement {
    return (
      <>
        {section !== 'validation'
          ? renderSettingsFormRow(
              '預設值',
              'fieldDefaultValue',
              field.type === 'textarea' ? (
                renderSettingsTextarea({
                  name: 'fieldDefaultValue',
                  onChange: (value): void =>
                    commit({ ...field, defaultValue: value || undefined }),
                  placeholder: '輸入此欄位的預設文字',
                  rows: 3,
                  value: readStringDefaultValue(field.defaultValue),
                })
              ) : (
                <Input
                  onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                    commit({
                      ...field,
                      defaultValue: event.target.value || undefined,
                    })
                  }
                  placeholder="輸入此欄位的預設文字"
                  value={readStringDefaultValue(field.defaultValue)}
                  variant="base"
                />
              ),
            )
          : null}
        {section !== 'content' ? renderTextValidationRows(field, commit) : null}
      </>
    );
  }

  function renderTextValidationRows(
    field: TextFieldDefinition,
    commit: FieldCommit<TextFieldDefinition>,
  ): ReactElement {
    return (
      <>
        {renderSettingsFormRow(
          '最小長度',
          'fieldMinLength',
          renderNumberInput(
            field.minLength,
            (value): void => commit({ ...field, minLength: value }),
            '例如：2',
            { min: 0 },
          ),
        )}
        {renderSettingsFormRow(
          '最大長度',
          'fieldMaxLength',
          renderNumberInput(
            field.maxLength,
            (value): void => commit({ ...field, maxLength: value }),
            '例如：100',
            { min: 1 },
          ),
        )}
        {renderSettingsFormRow(
          '格式（正規表示式）',
          'fieldPattern',
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commit(withTextFieldPattern(field, event.target.value))
            }
            placeholder="例如：[0-9]{8}"
            value={field.pattern ?? ''}
            variant="base"
          />,
          false,
          readTextFieldPatternHint(field.pattern),
        )}
        {field.pattern
          ? renderSettingsFormRow(
              '格式錯誤訊息',
              'fieldPatternErrorMessage',
              <Input
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  commit(
                    withTextFieldPatternErrorMessage(field, event.target.value),
                  )
                }
                placeholder="例如：統一編號為 8 位數字。"
                value={field.patternErrorMessage ?? ''}
                variant="base"
              />,
              false,
              readTextFieldPatternErrorMessageHint(field.patternErrorMessage),
            )
          : null}
      </>
    );
  }

  function renderNumberFieldSettings(
    field: NumberFieldDefinition,
    commit: FieldCommit<NumberFieldDefinition>,
    section: SettingsSection,
  ): ReactElement {
    return (
      <>
        {section !== 'validation'
          ? renderSettingsFormRow(
              '預設值',
              'fieldDefaultValue',
              renderNumberInput(
                typeof field.defaultValue === 'number'
                  ? field.defaultValue
                  : undefined,
                (value): void => commit({ ...field, defaultValue: value }),
                field.type === 'money' ? '例如：1000' : '輸入預設數值',
                { max: field.maximum, min: field.minimum },
              ),
            )
          : null}
        {section !== 'content'
          ? renderSettingsFormRow(
              '最小值',
              'fieldMinimum',
              renderNumberInput(
                field.minimum,
                (value): void => commit({ ...field, minimum: value }),
                '例如：0',
              ),
            )
          : null}
        {section !== 'content'
          ? renderSettingsFormRow(
              '最大值',
              'fieldMaximum',
              renderNumberInput(
                field.maximum,
                (value): void => commit({ ...field, maximum: value }),
                '例如：999999',
              ),
            )
          : null}
      </>
    );
  }

  function renderDateFieldSettings(
    field: DateFieldDefinition,
    commit: FieldCommit<DateFieldDefinition>,
  ): ReactElement {
    return renderSettingsFormRow(
      '預設值',
      'fieldDefaultValue',
      renderDateValuePicker(
        field,
        readStringDefaultValue(field.defaultValue),
        (value): void => commit({ ...field, defaultValue: value }),
      ),
    );
  }

  /**
   * The date order and earliest-date rules of a date field. `siblings` are the
   * fields of the same level — the form's fields, or the columns of the table
   * the field sits in — which is where `after` may point, and only at a date
   * field of the same type.
   */
  function renderDateRuleSettings(
    field: DateFieldDefinition,
    commit: FieldCommit<DateFieldDefinition>,
    siblings: readonly (FormFieldDefinition | TableColumnDefinition)[],
  ): ReactElement {
    const after = field.after;
    const earliest = field.earliest;
    const targetOptions = [
      { id: DATE_RULE_NO_TARGET, name: '不限制' },
      ...siblings
        .filter(
          (sibling) =>
            sibling.fieldKey !== field.fieldKey && sibling.type === field.type,
        )
        .map((sibling) => ({
          id: sibling.fieldKey,
          name: sibling.label || sibling.fieldKey,
        })),
    ];
    const target = readSelectOption(
      targetOptions,
      after?.fieldKey ?? DATE_RULE_NO_TARGET,
    );
    const targetLabel = target?.name ?? after?.fieldKey ?? '';

    return (
      <>
        {renderSettingsFormRow(
          '必須晚於',
          'fieldAfter',
          <Select
            clearable={false}
            fullWidth
            inputProps={{ 'aria-label': '必須晚於' }}
            onChange={(option): void =>
              commit(
                withDateAfter(
                  field,
                  !option || option.id === DATE_RULE_NO_TARGET
                    ? undefined
                    : { ...after, fieldKey: option.id },
                ),
              )
            }
            options={targetOptions}
            value={target}
          />,
          false,
          after && !target
            ? { severity: 'error', text: '找不到這個欄位，請重新選擇。' }
            : {
                severity: 'info',
                text: `只能選同型的${field.type === 'date' ? '日期' : '日期時間'}欄。`,
              },
        )}
        {after
          ? renderSettingsFormRow(
              '可以相等',
              'fieldAfterAllowEqual',
              <Toggle
                checked={after.allowEqual === true}
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  commit(
                    withDateAfter(field, {
                      ...after,
                      allowEqual: event.target.checked,
                    }),
                  )
                }
              />,
              false,
              {
                severity: 'info',
                text: '預設必須嚴格晚於；打開後和對方相同也可以。',
              },
            )
          : null}
        {after
          ? renderSettingsFormRow(
              '必須晚於的錯誤訊息',
              'fieldAfterErrorMessage',
              <Input
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  commit(
                    withDateAfter(field, {
                      ...after,
                      errorMessage: event.target.value,
                    }),
                  )
                }
                placeholder={`預設為「${field.label || field.fieldKey}${
                  after.allowEqual === true ? '不可早於' : '必須晚於'
                }${targetLabel}。」`}
                value={after.errorMessage ?? ''}
                variant="base"
              />,
            )
          : null}
        {renderSettingsFormRow(
          '最早可選：幾個月前',
          'fieldEarliestMonthsAgo',
          renderNumberInput(
            earliest?.monthsAgo,
            (value): void =>
              commit(
                withDateEarliest(field, { ...earliest, monthsAgo: value }),
              ),
            '例如：2',
            { max: FORM_DATE_EARLIEST_MAX_MONTHS_AGO, min: 0 },
          ),
          false,
          {
            severity: 'info',
            text: '日期不可早於「今天往前推」這麼久；月數和天數都留空就不限制。',
          },
        )}
        {renderSettingsFormRow(
          '最早可選：幾天前',
          'fieldEarliestDaysAgo',
          renderNumberInput(
            earliest?.daysAgo,
            (value): void =>
              commit(withDateEarliest(field, { ...earliest, daysAgo: value })),
            '例如：7',
            { max: FORM_DATE_EARLIEST_MAX_DAYS_AGO, min: 0 },
          ),
        )}
        {earliest
          ? renderSettingsFormRow(
              '最早可選的錯誤訊息',
              'fieldEarliestErrorMessage',
              <Input
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  commit(
                    withDateEarliest(field, {
                      ...earliest,
                      errorMessage: event.target.value,
                    }),
                  )
                }
                placeholder={`預設為「${field.label || field.fieldKey}不可早於（最早可選日）。」，日期由今天往前推算`}
                value={earliest.errorMessage ?? ''}
                variant="base"
              />,
            )
          : null}
      </>
    );
  }

  /**
   * The table's 「各列時間不可重疊」 rule: rows of one group (for example the
   * same applicant) may not overlap between their start and end columns. The
   * rule needs two columns of one date type to compare, so it cannot be turned
   * on without them.
   */
  function renderNoOverlapSettings(field: TableFieldDefinition): ReactElement {
    const rule = field.noOverlap;
    const initialRule = readInitialNoOverlap(field.columns);
    const columnOptions = (
      columns: readonly TableColumnDefinition[],
    ): readonly { readonly id: string; readonly name: string }[] =>
      columns.map((column) => ({
        id: column.fieldKey,
        name: column.label || column.fieldKey,
      }));
    const startColumn = field.columns.find(
      (column) => column.fieldKey === rule?.startColumnKey,
    );
    const rangeTypeColumns = field.columns.filter(
      (column) => column.type === startColumn?.type,
    );
    const startOptions = columnOptions(
      field.columns.filter(
        (column) =>
          isFormDateRuleFieldType(column.type) &&
          field.columns.filter((other) => other.type === column.type).length >=
            2,
      ),
    );
    const endOptions = columnOptions(
      rangeTypeColumns.filter(
        (column) => column.fieldKey !== rule?.startColumnKey,
      ),
    );
    const groupOptions = columnOptions(
      field.columns.filter(
        (column) =>
          column.fieldKey !== rule?.startColumnKey &&
          column.fieldKey !== rule?.endColumnKey,
      ),
    );
    const commitRule = (next: TableNoOverlapDefinition | undefined): void =>
      updateTableField(field.fieldKey, (currentField) =>
        withTableNoOverlap(currentField, next),
      );

    return (
      <>
        {renderSettingsFormRow(
          '各列時間不可重疊',
          'fieldNoOverlap',
          <Toggle
            checked={rule !== undefined}
            disabled={rule === undefined && initialRule === undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commitRule(event.target.checked ? initialRule : undefined)
            }
          />,
          false,
          rule === undefined && initialRule === undefined
            ? {
                severity: 'info',
                text: '需要至少兩個同型的欄（都是日期，或都是日期時間）才能設定。',
              }
            : undefined,
        )}
        {rule
          ? renderSettingsFormRow(
              '分組欄',
              'fieldNoOverlapGroups',
              <Select
                clearable
                fullWidth
                inputProps={{ 'aria-label': '分組欄' }}
                mode="multiple"
                onChange={(options): void =>
                  commitRule({
                    ...rule,
                    groupColumnKeys: options.map((option) => option.id),
                  })
                }
                options={[...groupOptions]}
                placeholder="不選就是所有列互相比較"
                value={groupOptions.filter((option) =>
                  rule.groupColumnKeys.includes(option.id),
                )}
              />,
              false,
              {
                severity: 'info',
                text: '同一組（例如同一位申請人）的列才互相比較。',
              },
            )
          : null}
        {rule
          ? renderSettingsFormRow(
              '開始欄',
              'fieldNoOverlapStart',
              <Select
                clearable={false}
                fullWidth
                inputProps={{ 'aria-label': '開始欄' }}
                onChange={(option): void => {
                  if (option) {
                    commitRule(
                      withNoOverlapStart(field.columns, rule, option.id),
                    );
                  }
                }}
                options={[...startOptions]}
                value={readSelectOption(startOptions, rule.startColumnKey)}
              />,
            )
          : null}
        {rule
          ? renderSettingsFormRow(
              '結束欄',
              'fieldNoOverlapEnd',
              <Select
                clearable={false}
                fullWidth
                inputProps={{ 'aria-label': '結束欄' }}
                onChange={(option): void => {
                  if (option) {
                    commitRule({
                      ...rule,
                      endColumnKey: option.id,
                      groupColumnKeys: rule.groupColumnKeys.filter(
                        (key) => key !== option.id,
                      ),
                    });
                  }
                }}
                options={[...endOptions]}
                value={readSelectOption(endOptions, rule.endColumnKey)}
              />,
              false,
              {
                severity: 'info',
                text:
                  startColumn?.type === 'date'
                    ? '日期欄按整天算，同一天就算重疊。'
                    : '前一列的結束時間等於下一列的開始時間不算重疊。',
              },
            )
          : null}
        {rule
          ? renderSettingsFormRow(
              '錯誤訊息',
              'fieldNoOverlapErrorMessage',
              <Input
                onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                  commitRule({ ...rule, errorMessage: event.target.value })
                }
                placeholder={`預設為「${
                  startColumn?.label || rule.startColumnKey
                }與第 1 列的${
                  startColumn?.type === 'date' ? '日期' : '時間'
                }重疊。」`}
                value={rule.errorMessage ?? ''}
                variant="base"
              />,
              false,
              {
                severity: 'info',
                text: '重疊的兩列都會在開始欄顯示這則訊息。',
              },
            )
          : null}
      </>
    );
  }

  function renderOptionFieldSettings(
    field: FormOptionFieldDefinition,
    commit: FieldCommit<FormOptionFieldDefinition>,
    requestChange: OptionFieldChangeRequester,
    requestDependencyChange: DataSourceBindingScope['requestDependencyChange'],
    rowColumns?: readonly TableColumnDefinition[],
  ): ReactElement {
    const compatibleDescriptors = readCompatibleFormDataSourceDescriptors(
      field.type,
      dataSourceCatalog,
    );
    const bindingScope: DataSourceBindingScope = {
      commit: (nextField): void => commit(nextField),
      requestDependencyChange,
      rowColumns,
    };
    const currentSourceId = isFormDataSourceFieldDefinition(field)
      ? readDataSourceDescriptorOptionId(field.dataSource)
      : STATIC_OPTION_SOURCE_ID;
    const currentDescriptor = isFormDataSourceFieldDefinition(field)
      ? dataSourceCatalog.find(
          (descriptor) =>
            descriptor.key === field.dataSource.key &&
            descriptor.version === field.dataSource.version,
        )
      : null;
    const currentDescriptorIsCompatible = currentDescriptor
      ? compatibleDescriptors.some(
          (descriptor) =>
            descriptor.key === currentDescriptor.key &&
            descriptor.version === currentDescriptor.version,
        )
      : false;
    const sourceOptions = [
      ...OPTION_SOURCE_KIND_OPTIONS,
      ...compatibleDescriptors.map(readDataSourceDescriptorOption),
      ...(isFormDataSourceFieldDefinition(field) &&
      !currentDescriptorIsCompatible
        ? [
            {
              id: currentSourceId,
              name: `${field.dataSource.key} v${field.dataSource.version}（目前不可用或不支援）`,
            },
          ]
        : []),
    ];
    const mode = readFormFieldSelectionMode(field);
    const firstDescriptor = compatibleDescriptors[0];

    return (
      <>
        {field.type === 'select' || field.type === 'autocomplete'
          ? renderSettingsFormRow(
              '選擇模式',
              'fieldSelectionMode',
              <Select
                clearable={false}
                onChange={(option): void => {
                  if (option?.id === 'single' || option?.id === 'multiple') {
                    handleOptionModeChange(field, option.id, requestChange);
                  }
                }}
                options={[...OPTION_MODE_OPTIONS]}
                value={readSelectOption(OPTION_MODE_OPTIONS, mode)}
              />,
            )
          : renderSettingsFormRow(
              '選擇模式',
              'fieldSelectionMode',
              <Typography color="text-neutral" variant="body">
                {mode === 'multiple' ? '固定複選' : '固定單選'}
              </Typography>,
            )}
        {renderSettingsFormRow(
          '選項來源',
          'fieldOptionSource',
          <Select
            clearable={false}
            disabled={
              dataSourceCatalogState === 'loading' &&
              !isFormDataSourceFieldDefinition(field)
            }
            onChange={(option): void =>
              handleOptionSourceChange(field, option?.id, commit)
            }
            options={sourceOptions}
            placeholder="選擇選項來源"
            value={readSelectOption(sourceOptions, currentSourceId)}
          />,
        )}
        {isFormDataSourceFieldDefinition(field)
          ? renderDataSourceFieldSettings(
              field,
              compatibleDescriptors,
              bindingScope,
            )
          : renderStaticOptionFieldSettings(
              field,
              commit,
              firstDescriptor
                ? (): void =>
                    handleOptionSourceChange(
                      field,
                      readDataSourceDescriptorOptionId(firstDescriptor),
                      commit,
                    )
                : undefined,
            )}
      </>
    );
  }

  /**
   * Sets a fixed default for a dynamic source (ADR 27 §8). The options are not
   * known at design time, so the default is typed by value. A dependency
   * binding disables the row, because the default would be stale per row.
   */
  function renderDataSourceDefaultValueRow(
    field: FormDataSourceOptionFieldDefinition,
    scope: DataSourceBindingScope,
  ): ReactElement {
    const dependent = readHasDependencyBinding(field);
    const hint: SettingsFormRowHint | undefined = dependent
      ? {
          severity: 'info',
          text: '選項依賴其他欄位的值，不能設定固定預設值；由使用者自行選擇。',
        }
      : undefined;

    if (readFormFieldSelectionMode(field) === 'multiple') {
      const defaultValues = Array.isArray(field.defaultValue)
        ? field.defaultValue.filter(
            (item): item is string => typeof item === 'string',
          )
        : undefined;

      return renderSettingsFormRow(
        '預設值',
        'fieldDefaultValue',
        <DataSourceListDefaultInput
          // Remounts when a dependency appears or clears, so the draft text
          // cannot outlive the default it was typed for.
          key={`${field.fieldKey}:${String(dependent)}`}
          disabled={dependent}
          onCommit={(values): void =>
            scope.commit({
              ...field,
              defaultValue: values ? [...values] : undefined,
            })
          }
          value={defaultValues}
        />,
        true,
        hint,
      );
    }

    return renderSettingsFormRow(
      '預設值',
      'fieldDefaultValue',
      <Input
        // Mezzanine types Input's disabled as `true`, not boolean.
        disabled={dependent ? true : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          scope.commit({
            ...field,
            defaultValue: event.target.value || undefined,
          })
        }
        placeholder="輸入預設選項的值"
        value={readStringDefaultValue(field.defaultValue)}
      />,
      false,
      hint,
    );
  }

  function renderDataSourceFieldSettings(
    field: FormDataSourceOptionFieldDefinition,
    compatibleDescriptors: readonly FormDataSourceDescriptorRecord[],
    scope: DataSourceBindingScope,
  ): ReactElement {
    const descriptor = dataSourceCatalog.find(
      (candidate) =>
        candidate.key === field.dataSource.key &&
        candidate.version === field.dataSource.version,
    );
    const unsupportedCurrentSource =
      descriptor &&
      !isFormDataSourceDescriptorCompatible(descriptor, field.type);

    return (
      <div style={DATA_SOURCE_SETTINGS_STYLE}>
        {dataSourceCatalogState === 'loading' ? (
          <Typography color="text-neutral" variant="body">
            正在載入可用的選項來源…
          </Typography>
        ) : null}
        {dataSourceCatalogError ? (
          <Typography color="text-error" variant="body">
            {dataSourceCatalogError}
          </Typography>
        ) : null}
        {!descriptor ? (
          <Typography color="text-warning" variant="body">
            找不到目前設定的來源版本。設定會保留，但這張表單在來源恢復前無法發布。
          </Typography>
        ) : null}
        {unsupportedCurrentSource ? (
          <Typography color="text-error" variant="body">
            這個來源不支援目前的控制項，請改選其他來源。
          </Typography>
        ) : null}
        {descriptor ? renderDataSourceDescriptorSummary(descriptor) : null}
        {descriptor && descriptor.parameters.length > 0
          ? renderDataSourceParameterTable(field, descriptor, scope)
          : null}
        {descriptor ? renderDataSourceDefaultValueRow(field, scope) : null}
        {compatibleDescriptors.length === 0 && !dataSourceCatalogError ? (
          <Typography color="text-warning" variant="body">
            沒有支援目前控制項的已註冊來源。
          </Typography>
        ) : null}
        <div style={DATA_SOURCE_CHECK_ROW_STYLE}>
          {/*
            The handler lints the whole form, not this one source, so the label
            says so — and the loading state stays on the button rather than
            swapping the text and shifting everything beside it.
          */}
          <Button
            disabled={dataSourceLintLoading}
            loading={dataSourceLintLoading}
            onClick={(): void => void handleLintDataSourceSchema()}
            size="sub"
            type="button"
            variant="base-secondary"
          >
            檢查全部動態選項設定
          </Button>
        </div>
        {dataSourceLint ? (
          <div style={DATA_SOURCE_LINT_RESULT_STYLE}>
            {dataSourceLint.length > 0 ? (
              // One line each: joining them with a semicolon made a wall of
              // text out of what is really a checklist.
              dataSourceLint.map((message) => (
                <Typography color="text-error" key={message} variant="caption">
                  {message}
                </Typography>
              ))
            ) : (
              <Typography color="text-success" variant="caption">
                這張表單的動態選項設定都可以使用。
              </Typography>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  function renderDataSourceDescriptorSummary(
    descriptor: FormDataSourceDescriptorRecord,
  ): ReactElement {
    return (
      <div style={DATA_SOURCE_SUMMARY_STYLE}>
        {descriptor.description ? (
          <Typography variant="body">{descriptor.description}</Typography>
        ) : null}
        {/*
          What the source does, said as behaviour the designer can act on.
          Printing `supportedControls` and the revalidation enum told them the
          shape of our types, not what their form will do.
        */}
        <div style={DATA_SOURCE_TRAIT_ROW_STYLE}>
          {readDataSourceTraits(descriptor).map((trait) => (
            <Tag key={trait} label={trait} readOnly size="minor" />
          ))}
        </div>
        <Typography color="text-neutral" variant="caption">
          來源代號：{descriptor.key} · v{descriptor.version}
        </Typography>
      </div>
    );
  }

  /**
   * Every condition on one horizontal row. Stacked label/control/explanation
   * groups read as a list of unrelated controls once a source needs more than
   * one condition; a row keeps the condition, where its value comes from, and
   * what that means side by side.
   */
  function renderDataSourceParameterTable(
    field: FormDataSourceOptionFieldDefinition,
    descriptor: FormDataSourceDescriptorRecord,
    scope: DataSourceBindingScope,
  ): ReactElement {
    const rows = descriptor.parameters.map((parameter, index) => ({
      key: parameter.key,
      index,
      parameter,
    }));
    const columns: TableColumn<(typeof rows)[number]>[] = [
      {
        key: 'parameter',
        render: (row): ReactElement => (
          <div style={DATA_SOURCE_PARAMETER_NAME_STYLE}>
            <Typography variant="input">
              {row.parameter.label ?? row.parameter.key}
            </Typography>
            {row.parameter.required ? (
              <Typography color="text-error" variant="input">
                *
              </Typography>
            ) : null}
          </div>
        ),
        title: '條件',
        width: 100,
      },
      {
        key: 'binding',
        // A binding reads as「同列：費用類別」or a field label, which the
        // control's own intrinsic width clips. `minWidth` is only honoured by a
        // resizable table, so the room has to come from `width`.
        width: 268,
        render: (row): ReactElement =>
          renderDataSourceParameterBinding(field, row.parameter, scope),
        title: '值從哪裡來',
      },
      {
        key: 'constant',
        width: 140,
        // Its own column rather than a second control stacked inside the
        // binding cell: a fixed value belongs beside the choice that asked
        // for it, not under it.
        render: (row): ReactElement => {
          const kind = readFormDataSourceBindingValueKind(
            readFormDataSourceBinding(field, row.parameter.key),
          );

          if (kind === 'CONSTANT') {
            return renderDataSourceConstantEditor(
              field,
              row.parameter.key,
              row.parameter.type,
              readFormDataSourceBinding(field, row.parameter.key),
              scope,
            );
          }

          return (
            <Typography color="text-neutral" variant="caption">
              {kind === 'EXPRESSION' ? '見下方運算式' : '—'}
            </Typography>
          );
        },
        title: '固定值',
      },
      {
        key: 'meaning',
        render: (row): ReactElement => (
          <Typography color="text-neutral" variant="caption">
            {readBindingHint(
              readFormDataSourceBinding(field, row.parameter.key),
              row.parameter,
              scope,
              readCompatibleBindingCount(field, row.parameter, scope),
            )}
          </Typography>
        ),
        title: '填寫時的行為',
      },
    ];

    return (
      <div style={DATA_SOURCE_PARAMETERS_STYLE}>
        <Typography color="text-neutral" variant="label-secondary">
          這個來源需要的條件
        </Typography>
        <Table
          columns={columns}
          dataSource={rows}
          fullWidth
          showHeader
          size="sub"
        />
        {renderDataSourceExpressionEditors(field, descriptor, scope)}
      </div>
    );
  }

  /**
   * One text box per expression-bound condition, under the table: an
   * expression needs a line of its own, not a table cell. The text is only
   * edited here; the browser never parses or runs it (docs/24 §2.5). The
   * backend checks it with「檢查全部動態選項設定」and at publish.
   */
  function renderDataSourceExpressionEditors(
    field: FormDataSourceOptionFieldDefinition,
    descriptor: FormDataSourceDescriptorRecord,
    scope: DataSourceBindingScope,
  ): ReactElement | null {
    const parameters = descriptor.parameters.filter(
      (parameter) =>
        readFormDataSourceBindingValueKind(
          readFormDataSourceBinding(field, parameter.key),
        ) === 'EXPRESSION',
    );

    if (parameters.length === 0) {
      return null;
    }

    return (
      <div style={DATA_SOURCE_PARAMETERS_STYLE}>
        {parameters.map((parameter) => {
          const name = `${parameter.label ?? parameter.key} 的運算式`;

          return (
            <div
              data-data-source-expression={parameter.key}
              key={parameter.key}
              style={DATA_SOURCE_PARAMETERS_STYLE}
            >
              <Typography color="text-neutral" variant="label-secondary">
                {name}
              </Typography>
              {renderSettingsTextarea({
                name,
                onChange: (value): void =>
                  updateDataSourceExpression(
                    field,
                    parameter.key,
                    value,
                    scope,
                  ),
                placeholder: scope.rowColumns
                  ? '例如：row.plant == "" ? form.plant : row.plant'
                  : '例如：form.chargeTo == "OTHER" ? "TW02" : form.plant',
                rows: 2,
                value:
                  readFormDataSourceBindingExpression(field, parameter.key) ??
                  '',
              })}
              <Typography color="text-neutral" variant="caption">
                {scope.rowColumns
                  ? '以 form.欄位代號 讀表單欄位、row.欄位代號 讀同列欄位；只能使用內建函式，結果須符合條件的型別。'
                  : '以 form.欄位代號 讀表單欄位；只能使用內建函式，結果須符合條件的型別。'}
              </Typography>
            </div>
          );
        })}
      </div>
    );
  }

  function readCompatibleBindingCount(
    field: FormDataSourceOptionFieldDefinition,
    parameter: FormDataSourceDescriptorRecord['parameters'][number],
    scope: DataSourceBindingScope,
  ): number {
    return (
      readCompatibleFormDataSourceBindingFields(
        parameter.type,
        schema.fields,
        field.fieldKey,
      ).length +
      (scope.rowColumns
        ? readCompatibleFormTableColumnBindingFields(
            parameter.type,
            scope.rowColumns,
            field.fieldKey,
          ).length
        : 0)
    );
  }

  function renderDataSourceParameterBinding(
    field: FormDataSourceOptionFieldDefinition,
    parameter: FormDataSourceDescriptorRecord['parameters'][number],
    scope: DataSourceBindingScope,
  ): ReactElement {
    const binding = readFormDataSourceBinding(field, parameter.key);
    const bindingId = readDataSourceBindingOptionId(binding);
    // Sibling columns come first: inside a table, the row is the near context
    // and the form is the far one.
    const rowFieldOptions = scope.rowColumns
      ? readCompatibleFormTableColumnBindingFields(
          parameter.type,
          scope.rowColumns,
          field.fieldKey,
        ).map((option) => ({
          id: `${ROW_FIELD_BINDING_PREFIX}${option.id}`,
          name: `同列：${option.name}`,
        }))
      : [];
    const bindingOptions = [
      ...(parameter.required
        ? []
        : [{ id: UNBOUND_BINDING_ID, name: '未綁定' }]),
      ...rowFieldOptions,
      ...readCompatibleFormDataSourceBindingFields(
        parameter.type,
        schema.fields,
        field.fieldKey,
      ),
      ...(parameter.type === 'STRING_ARRAY'
        ? []
        : [
            { id: CONSTANT_BINDING_ID, name: '固定常數' },
            // An expression yields one value, never a list (ADR 22 §3.7).
            { id: EXPRESSION_BINDING_ID, name: '運算式' },
          ]),
      // Kept selectable only so the current choice can be shown; picking
      // anything else replaces it.
      ...(bindingId === UNSUPPORTED_BINDING_ID
        ? [{ id: UNSUPPORTED_BINDING_ID, name: '不支援的來源（請重新設定）' }]
        : []),
    ];

    return (
      <div
        data-data-source-parameter={parameter.key}
        style={DATA_SOURCE_PARAMETER_CELL_STYLE}
      >
        <Select
          clearable={false}
          // Fills the column it was given rather than its own intrinsic width,
          // which cut a binding name short.
          fullWidth
          // The column header names the control now that each condition is a
          // row rather than a labelled field of its own.
          // A long field label still outruns any column width, and a single
          // select has no overflow affordance of its own, so the full text
          // stays reachable on hover.
          inputProps={{
            'aria-label': `${parameter.label ?? parameter.key} 的值來源`,
            title: readSelectOption(bindingOptions, bindingId)?.name ?? '',
          }}
          onChange={(option): void =>
            handleDataSourceBindingChange(
              field,
              parameter.key,
              parameter.type,
              option?.id,
              scope,
            )
          }
          options={bindingOptions}
          placeholder="選擇欄位或常數"
          size="sub"
          value={readSelectOption(bindingOptions, bindingId)}
        />
      </div>
    );
  }

  function readParameterTypeLabel(
    type: FormDataSourceDescriptorRecord['parameters'][number]['type'],
  ): string {
    return PARAMETER_TYPE_LABELS[type];
  }

  function readBindingHint(
    binding: ReturnType<typeof readFormDataSourceBinding>,
    parameter: FormDataSourceDescriptorRecord['parameters'][number],
    scope: DataSourceBindingScope,
    compatibleFieldCount: number,
  ): string {
    const kind = readFormDataSourceBindingValueKind(binding);

    // Kept to a line: this is a table cell, and a paragraph in every row turns
    // the rhythm the table was introduced for back into a wall of text.
    if (kind === 'CONSTANT') {
      return '固定值，不隨填寫變動';
    }

    if (kind === 'FIELD') {
      return `隨欄位「${readBindingSourceLabel(binding, scope)}」變動`;
    }

    if (kind === 'ROW_FIELD') {
      return `隨同列「${readBindingSourceLabel(binding, scope)}」變動`;
    }

    if (kind === 'EXPRESSION') {
      return '由運算式計算，隨引用的欄位變動';
    }

    if (binding) {
      return '這個來源目前的版本不支援，選項無法載入';
    }

    if (!parameter.required) {
      return '未設定，不做這層篩選';
    }

    return compatibleFieldCount > 0
      ? '尚未設定，選項無法載入'
      : `沒有相容的${readParameterTypeLabel(parameter.type)}欄位，請改用固定值`;
  }

  /**
   * Binding hints name the source the way the designer named it, not by the
   * key the schema stores.
   */
  function readBindingSourceLabel(
    binding: ReturnType<typeof readFormDataSourceBinding>,
    scope: DataSourceBindingScope,
  ): string {
    const from = binding?.from;

    if (from?.kind === 'FIELD') {
      const source = schema.fields.find(
        (candidate) => candidate.fieldKey === from.fieldKey,
      );

      return source ? source.label || source.fieldKey : '';
    }

    if (from?.kind === 'ROW_FIELD') {
      const column = scope.rowColumns?.find(
        (candidate) => candidate.fieldKey === from.columnKey,
      );

      return column ? column.label || column.fieldKey : '';
    }

    return '';
  }

  function renderDataSourceConstantEditor(
    field: FormDataSourceOptionFieldDefinition,
    parameterKey: string,
    parameterType: FormDataSourceParameterType,
    binding: FormDataSourceBinding | null,
    scope: DataSourceBindingScope,
  ): ReactElement {
    return (
      <div data-data-source-constant={parameterKey}>
        {renderDataSourceConstantControl(
          field,
          parameterKey,
          parameterType,
          binding,
          scope,
        )}
      </div>
    );
  }

  function renderDataSourceConstantControl(
    field: FormDataSourceOptionFieldDefinition,
    parameterKey: string,
    parameterType: FormDataSourceParameterType,
    binding: FormDataSourceBinding | null,
    scope: DataSourceBindingScope,
  ): ReactElement {
    const value = readFormDataSourceBindingValue(field, parameterKey);

    if (parameterType === 'BOOLEAN') {
      const options = [
        { id: 'true', name: '是' },
        { id: 'false', name: '否' },
      ];

      return (
        <Select
          clearable={false}
          fullWidth
          onChange={(option): void =>
            updateDataSourceConstant(
              field,
              parameterKey,
              option?.id === 'true',
              scope,
            )
          }
          options={options}
          size="sub"
          value={readSelectOption(options, value === true ? 'true' : 'false')}
        />
      );
    }

    if (parameterType === 'STRING_ARRAY') {
      return (
        <Typography color="text-warning" variant="caption">
          這個條件要收多個值，請綁定一個複選欄位；不接受固定值。
        </Typography>
      );
    }

    return (
      <Input
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          updateDataSourceConstant(
            field,
            parameterKey,
            parameterType === 'NUMBER'
              ? (parseOptionalNumberInput(event.target.value) ?? 0)
              : event.target.value,
            scope,
          )
        }
        placeholder={parameterType === 'NUMBER' ? '輸入數字' : '輸入固定值'}
        value={readDataSourceConstantInputValue(binding, parameterType)}
        variant="base"
      />
    );
  }

  function handleDataSourceBindingChange(
    field: FormDataSourceOptionFieldDefinition,
    parameterKey: string,
    parameterType: FormDataSourceParameterType,
    optionId: string | undefined,
    scope: DataSourceBindingScope,
  ): void {
    // Re-picking the unsupported placeholder keeps the stored binding as is.
    if (optionId === UNSUPPORTED_BINDING_ID) {
      return;
    }

    commitDataSourceBinding(
      field,
      upsertFormDataSourceFieldBinding(
        field,
        parameterKey,
        readNextDataSourceBinding(parameterKey, parameterType, optionId),
      ),
      scope,
    );
  }

  function updateDataSourceExpression(
    field: FormDataSourceOptionFieldDefinition,
    parameterKey: string,
    expression: string,
    scope: DataSourceBindingScope,
  ): void {
    commitDataSourceBinding(
      field,
      upsertFormDataSourceFieldBinding(field, parameterKey, {
        from: { expression, kind: 'EXPRESSION' },
        parameter: parameterKey,
      }),
      scope,
    );
  }

  function updateDataSourceConstant(
    field: FormDataSourceOptionFieldDefinition,
    parameterKey: string,
    value: FormDataSourceConstantValue,
    scope: DataSourceBindingScope,
  ): void {
    commitDataSourceBinding(
      field,
      upsertFormDataSourceFieldBinding(field, parameterKey, {
        from: { kind: 'CONSTANT', value },
        parameter: parameterKey,
      }),
      scope,
    );
  }

  function renderStaticOptionFieldSettings(
    field: FormStaticOptionFieldDefinition,
    commit: FieldCommit<FormStaticOptionFieldDefinition>,
    onUseDataSource: (() => void) | undefined,
  ): ReactElement {
    const mode = readFormFieldSelectionMode(field);
    const defaultValues = Array.isArray(field.defaultValue)
      ? field.defaultValue
      : [];
    const options = field.options.map(readFieldOptionAsSelectOption);
    const selectedValues = options.filter((option) =>
      defaultValues.includes(option.id),
    );

    return (
      <>
        {renderSettingsFormRow(
          '選項',
          'fieldOptions',
          renderFieldOptionsTable(field, commit, onUseDataSource),
          true,
        )}
        {renderSettingsFormRow(
          '預設值',
          'fieldDefaultValue',
          mode === 'multiple' ? (
            <Select
              clearable
              mode="multiple"
              onChange={(nextOptions): void =>
                commit({
                  ...field,
                  defaultValue: nextOptions.length
                    ? nextOptions.map((option) => option.id)
                    : undefined,
                })
              }
              options={options}
              placeholder="選擇一或多個預設選項"
              value={selectedValues}
            />
          ) : (
            <Select
              clearable
              onChange={(option): void =>
                commit({ ...field, defaultValue: option?.id || undefined })
              }
              options={options}
              placeholder="選擇預設選項"
              value={
                typeof field.defaultValue === 'string'
                  ? readSelectOption(options, field.defaultValue)
                  : null
              }
            />
          ),
        )}
      </>
    );
  }

  function renderBooleanFieldSettings(
    field: BooleanFieldDefinition,
    commit: FieldCommit<BooleanFieldDefinition>,
  ): ReactElement {
    const defaultValue =
      typeof field.defaultValue === 'boolean'
        ? String(field.defaultValue)
        : 'unset';

    return renderSettingsFormRow(
      '預設值',
      'fieldDefaultValue',
      <Select
        clearable={false}
        onChange={(option): void =>
          commit({
            ...field,
            defaultValue:
              option?.id === 'true'
                ? true
                : option?.id === 'false'
                  ? false
                  : undefined,
          })
        }
        options={[...BOOLEAN_DEFAULT_OPTIONS]}
        placeholder="選擇預設狀態"
        value={readSelectOption(BOOLEAN_DEFAULT_OPTIONS, defaultValue)}
      />,
    );
  }

  function renderMemberFieldSettings(
    field: MemberFieldDefinition,
    commit: FieldCommit<MemberFieldDefinition>,
  ): ReactElement {
    return (
      <>
        {renderMemberMultipleRow(field, commit)}
        {renderMemberSelectableRow(field, commit)}
      </>
    );
  }

  /**
   * 「可選的人」: 不限制 saves no `selectableMembers`; 限定範圍 saves the ticked
   * sources. The last ticked source cannot be unticked (going back to 不限制 is
   * the explicit way out), so the setting never saves an empty list, which the
   * schema linter refuses.
   */
  function renderMemberSelectableRow(
    field: MemberFieldDefinition,
    commit: FieldCommit<MemberFieldDefinition>,
  ): ReactElement {
    const limited = field.selectableMembers !== undefined;
    const ticked =
      readMemberSelectableSourceTypes(field.selectableMembers) ?? [];

    return renderSettingsFormRow(
      '可選的人',
      'fieldMemberSelectable',
      <div style={STACK_STYLE}>
        <Select
          clearable={false}
          fullWidth
          inputProps={{ 'aria-label': '可選的人' }}
          onChange={(option): void =>
            commit(
              option?.id === MEMBER_SELECTABLE_MODE_LIMITED
                ? limited
                  ? field
                  : {
                      ...field,
                      selectableMembers: writeMemberSelectableSources(field, [
                        'SELF',
                      ]),
                    }
                : withoutSelectableMembers(field),
            )
          }
          options={[...MEMBER_SELECTABLE_MODE_OPTIONS]}
          value={readSelectOption(
            MEMBER_SELECTABLE_MODE_OPTIONS,
            limited
              ? MEMBER_SELECTABLE_MODE_LIMITED
              : MEMBER_SELECTABLE_MODE_ANYONE,
          )}
        />
        {limited
          ? MEMBER_SELECTABLE_SOURCE_TYPES.map((type): ReactElement => {
              const checked = ticked.includes(type);

              return (
                <Checkbox
                  checked={checked}
                  // The last ticked source stays: an empty list is not a limit.
                  disabled={checked && ticked.length === 1}
                  key={type}
                  label={MEMBER_SELECTABLE_SOURCE_LABELS[type]}
                  onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                    const next = event.target.checked
                      ? [...ticked, type]
                      : ticked.filter((entry) => entry !== type);

                    if (next.length === 0) {
                      return;
                    }

                    commit({
                      ...field,
                      selectableMembers: writeMemberSelectableSources(
                        field,
                        next,
                      ),
                    });
                  }}
                />
              );
            })
          : null}
      </div>,
      false,
      MEMBER_SELECTABLE_HINT,
    );
  }

  function renderMemberMultipleRow(
    field: MemberFieldDefinition,
    commit: FieldCommit<MemberFieldDefinition>,
  ): ReactElement {
    return renderSettingsFormRow(
      '可複選',
      'fieldMemberMultiple',
      <Toggle
        checked={field.multiple === true}
        label={field.multiple === true ? '可選多位' : '只能選一位'}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          // The stored shape changes with `multiple` (string vs. string[]), so
          // a default written for the other shape must not survive the switch.
          commit({
            ...field,
            defaultValue: undefined,
            multiple: event.target.checked || undefined,
          })
        }
        size="sub"
      />,
    );
  }

  function renderFileUploadFieldSettings(
    field: FileUploadFieldDefinition,
    commit: FieldCommit<FileUploadFieldDefinition>,
  ): ReactElement {
    const fileTypeChoice = readFileTypeChoice(field.acceptedMimeTypes);

    return (
      <>
        {renderSettingsFormRow(
          '檔案數',
          'fieldMaxFiles',
          renderNumberInput(
            field.maxFiles,
            (value): void => commit({ ...field, maxFiles: value }),
            '例如：1',
            { min: 1 },
          ),
        )}
        {renderSettingsFormRow(
          '可上傳的檔案類型',
          'fieldAcceptedMimeTypes',
          <Select
            clearable
            fullWidth
            inputProps={{ 'aria-label': '可上傳的檔案類型' }}
            mode="multiple"
            onChange={(options): void =>
              commit({
                ...field,
                acceptedMimeTypes: readFileTypeMimeTypes(
                  options.map((option) => option.id),
                ),
              })
            }
            options={[...fileTypeChoice.options]}
            placeholder="不選就是不限制"
            value={[...fileTypeChoice.selected]}
          />,
        )}
      </>
    );
  }

  function renderConditionSettings(field: FormFieldDefinition): ReactElement {
    // A member or organization id is an opaque directory key — there is
    // nothing sensible to compare it with in a form-level rule, so member and
    // org unit fields are not offered. A 文字標籤 has no value to compare, and
    // showing it is the only rule it can have itself.
    const ruleConfigs = isStaticTextFieldDefinition(field)
      ? CONDITION_RULE_CONFIGS.filter(
          (config) => config.target === 'visibleWhen',
        )
      : CONDITION_RULE_CONFIGS;
    const conditionFieldOptions = schema.fields.filter(
      (schemaField) =>
        schemaField.fieldKey !== field.fieldKey &&
        !isStaticTextFieldDefinition(schemaField) &&
        !isMemberFieldDefinition(schemaField) &&
        !isOrgUnitFieldDefinition(schemaField),
    );

    if (!conditionFieldOptions.length) {
      // 「一律唯讀」 needs no other field, so that choice stays available.
      return (
        <div style={FIELD_SETTINGS_FORM_STYLE}>
          <Typography color="text-neutral" variant="body">
            目前沒有其他欄位可作為條件來源。新增更多欄位後即可設定條件規則。
          </Typography>
          {ruleConfigs
            .filter((config) => config.readonlyLabel !== undefined)
            .map((config) =>
              renderConditionRule(field, config, conditionFieldOptions),
            )}
        </div>
      );
    }

    return (
      <div style={FIELD_SETTINGS_FORM_STYLE}>
        {ruleConfigs.map((config) =>
          renderConditionRule(field, config, conditionFieldOptions),
        )}
      </div>
    );
  }

  /**
   * One 「何時…」 group: an always / when-matched choice and, for the latter,
   * a 「當 [欄位][判斷方式][值]」 row per rule. Several rows are joined with
   * `&&`, so all of them must hold.
   */
  function renderConditionRule(
    field: FormFieldDefinition,
    config: ConditionRuleConfig,
    conditionFieldOptions: readonly FormFieldDefinition[],
  ): ReactElement {
    const alwaysReadonly =
      config.readonlyLabel !== undefined && field.readonly === true;
    const expression = alwaysReadonly ? undefined : field[config.target];
    const rules = expression ? parseConditionRules(expression) : null;
    const enabled = Boolean(expression);
    const unsupportedRule =
      enabled &&
      (!rules ||
        rules.some(
          (rule) =>
            !conditionFieldOptions.some(
              (conditionField) => conditionField.fieldKey === rule.fieldKey,
            ),
        ));
    const modeOptions = [
      { id: CONDITION_MODE_ALWAYS, name: config.alwaysLabel },
      ...(config.readonlyLabel === undefined
        ? []
        : [{ id: CONDITION_MODE_READONLY, name: config.readonlyLabel }]),
      ...(conditionFieldOptions.length
        ? [{ id: CONDITION_MODE_CONDITIONAL, name: config.conditionalLabel }]
        : []),
    ];
    const defaultRule = readDefaultConditionRule(conditionFieldOptions);

    return (
      <div key={config.target} style={CONDITION_GROUP_STYLE}>
        <Typography component="h3" variant="label-primary">
          {config.label}
        </Typography>
        <Select
          clearable={false}
          fullWidth
          inputProps={{ 'aria-label': config.label }}
          onChange={(option): void =>
            config.readonlyLabel === undefined
              ? updateSelectedConditionRule(
                  config.target,
                  option?.id === CONDITION_MODE_CONDITIONAL
                    ? buildConditionRules(field, conditionFieldOptions, [
                        defaultRule,
                      ])
                    : undefined,
                )
              : updateSelectedReadonlyMode(
                  option?.id,
                  buildConditionRules(field, conditionFieldOptions, [
                    defaultRule,
                  ]),
                )
          }
          options={modeOptions}
          value={readSelectOption(
            modeOptions,
            alwaysReadonly
              ? CONDITION_MODE_READONLY
              : enabled
                ? CONDITION_MODE_CONDITIONAL
                : CONDITION_MODE_ALWAYS,
          )}
        />
        {alwaysReadonly &&
        field.required &&
        // The same emptiness the publish lint refuses (null, '', []).
        isFormDataValueEmpty(field.defaultValue) ? (
          <Typography color="text-warning" variant="caption">
            這個欄位設為必填但沒有預設值，申請人無法填寫，表單會送不出去。請先設預設值，或取消必填。
          </Typography>
        ) : null}
        {enabled ? (
          unsupportedRule || !rules ? (
            <div style={CONDITION_RULES_BOX_STYLE}>
              <Typography color="text-warning" variant="body">
                這個規則不是目前 UI 支援的格式。重新選擇條件後會取代既有規則。
              </Typography>
              <div>
                <Button
                  onClick={(): void =>
                    updateSelectedConditionRule(
                      config.target,
                      buildConditionRules(field, conditionFieldOptions, [
                        defaultRule,
                      ]),
                    )
                  }
                  size="sub"
                  type="button"
                  variant="base-secondary"
                >
                  改用條件列
                </Button>
              </div>
            </div>
          ) : (
            <div style={CONDITION_RULES_BOX_STYLE}>
              {rules.map((rule, index) =>
                renderConditionRuleRow(
                  field,
                  config,
                  conditionFieldOptions,
                  rules,
                  rule,
                  index,
                ),
              )}
              <div>
                <Button
                  icon={PlusIcon}
                  iconType="leading"
                  onClick={(): void =>
                    updateSelectedConditionRule(
                      config.target,
                      buildConditionRules(field, conditionFieldOptions, [
                        ...rules,
                        defaultRule,
                      ]),
                    )
                  }
                  size="sub"
                  type="button"
                  variant="base-text-link"
                >
                  再加一個條件
                </Button>
              </div>
              {rules.length > 1 ? (
                <Typography color="text-neutral" variant="caption">
                  全部符合才成立（AND）。
                </Typography>
              ) : null}
            </div>
          )
        ) : null}
      </div>
    );
  }

  function renderConditionRuleRow(
    field: FormFieldDefinition,
    config: ConditionRuleConfig,
    conditionFieldOptions: readonly FormFieldDefinition[],
    rules: readonly ParsedConditionRule[],
    rule: ParsedConditionRule,
    index: number,
  ): ReactElement {
    const selectedConditionField =
      conditionFieldOptions.find(
        (conditionField) => conditionField.fieldKey === rule.fieldKey,
      ) ?? conditionFieldOptions[0];
    const conditionFieldSelectOptions = conditionFieldOptions.map(
      readFieldAsConditionSelectOption,
    );
    const conditionOperatorOptions = readConditionOperatorOptions(
      selectedConditionField,
    );
    const selectedOperator = conditionOperatorOptions.some(
      (option) => option.id === rule.operator,
    )
      ? rule.operator
      : readDefaultConditionOperator(selectedConditionField);
    const replaceRule = (nextRule: ParsedConditionRule): void =>
      updateSelectedConditionRule(
        config.target,
        buildConditionRules(
          field,
          conditionFieldOptions,
          rules.map((current, ruleIndex) =>
            ruleIndex === index ? nextRule : current,
          ),
        ),
      );

    return (
      <div
        data-condition-rule={`${config.target}-${index}`}
        key={`${config.target}-${index}`}
        style={COMPACT_STACK_STYLE}
      >
        <div style={CONDITION_RULE_ROW_STYLE}>
          <Typography color="text-neutral" variant="caption">
            當
          </Typography>
          <Select
            clearable={false}
            fullWidth
            inputProps={{
              'aria-label': `${config.label}的條件欄位 ${index + 1}`,
            }}
            onChange={(option): void => {
              const nextField =
                conditionFieldOptions.find(
                  (conditionField) => conditionField.fieldKey === option?.id,
                ) ?? selectedConditionField;

              replaceRule({
                fieldKey: nextField.fieldKey,
                operator: readDefaultConditionOperator(nextField),
                value: readDefaultConditionValue(nextField),
              });
            }}
            options={conditionFieldSelectOptions}
            placeholder="選擇欄位"
            value={readSelectOption(
              conditionFieldSelectOptions,
              selectedConditionField.fieldKey,
            )}
          />
          {rules.length > 1 ? (
            <Button
              icon={TrashIcon}
              iconType="icon-only"
              onClick={(): void =>
                updateSelectedConditionRule(
                  config.target,
                  buildConditionRules(
                    field,
                    conditionFieldOptions,
                    rules.filter((_, ruleIndex) => ruleIndex !== index),
                  ),
                )
              }
              size="sub"
              type="button"
              variant="destructive-ghost"
            >
              移除條件
            </Button>
          ) : (
            <span />
          )}
        </div>
        <Select
          clearable={false}
          fullWidth
          inputProps={{
            'aria-label': `${config.label}的判斷方式 ${index + 1}`,
          }}
          onChange={(option): void =>
            replaceRule({
              ...rule,
              operator:
                readConditionOperatorOption(option?.id) ?? selectedOperator,
            })
          }
          options={[...conditionOperatorOptions]}
          placeholder="判斷方式"
          value={readSelectOption(conditionOperatorOptions, selectedOperator)}
        />
        {renderConditionValueControl(
          selectedConditionField,
          rule.value,
          (nextValue): void =>
            replaceRule({
              ...rule,
              operator: selectedOperator,
              value: nextValue,
            }),
        )}
      </div>
    );
  }

  /** The first condition field with its default operator and value. */
  function readDefaultConditionRule(
    conditionFieldOptions: readonly FormFieldDefinition[],
  ): ParsedConditionRule {
    const first = conditionFieldOptions[0];

    return first
      ? {
          fieldKey: first.fieldKey,
          operator: readDefaultConditionOperator(first),
          value: readDefaultConditionValue(first),
        }
      : { fieldKey: '', operator: 'equals', value: '' };
  }

  function buildConditionRules(
    _field: FormFieldDefinition,
    conditionFieldOptions: readonly FormFieldDefinition[],
    rules: readonly ParsedConditionRule[],
  ): string | undefined {
    return joinConditionClauses(
      rules.flatMap((rule) => {
        const conditionField = conditionFieldOptions.find(
          (candidate) => candidate.fieldKey === rule.fieldKey,
        );

        return conditionField
          ? [
              buildConditionExpression(
                conditionField,
                rule.operator,
                rule.value,
              ),
            ]
          : [];
      }),
    );
  }

  function updateSelectedConditionRule(
    target: ConditionRuleTarget,
    expression: string | undefined,
  ): void {
    updateSelectedField({ [target]: expression });
  }

  /**
   * 「何時唯讀」: the three choices are exclusive, so each one writes its own
   * key and removes the other two. `readonly: false` is never written, so a
   * field that is not read-only saves exactly as it did before.
   */
  function updateSelectedReadonlyMode(
    mode: string | undefined,
    conditionalExpression: string | undefined,
  ): void {
    updateSelectedFieldWith((current) => {
      const cleared = removeFieldKey(
        removeFieldKey(current, 'readonly'),
        'readonlyWhen',
      );

      if (mode === CONDITION_MODE_READONLY) {
        return { ...cleared, readonly: true } as FormFieldDefinition;
      }

      return mode === CONDITION_MODE_CONDITIONAL &&
        conditionalExpression !== undefined
        ? ({
            ...cleared,
            readonlyWhen: conditionalExpression,
          } as FormFieldDefinition)
        : cleared;
    });
  }

  function renderConditionValueControl(
    conditionField: FormFieldDefinition,
    value: string,
    onChange: (value: string) => void,
  ): ReactElement {
    if (conditionField.type === 'boolean') {
      return (
        <Select
          clearable={false}
          onChange={(option): void => onChange(option?.id ?? 'true')}
          options={[...BOOLEAN_CONDITION_VALUE_OPTIONS]}
          placeholder="比較值"
          value={readSelectOption(
            BOOLEAN_CONDITION_VALUE_OPTIONS,
            value === 'false' ? 'false' : 'true',
          )}
        />
      );
    }

    if (isSelectFieldDefinition(conditionField)) {
      const options = conditionField.options.map(readFieldOptionAsSelectOption);

      return (
        <Select
          clearable={false}
          onChange={(option): void =>
            onChange(option?.id ?? options[0]?.id ?? '')
          }
          options={options}
          placeholder="比較值"
          value={readSelectOption(options, value)}
        />
      );
    }

    if (isNumberFieldDefinition(conditionField)) {
      return renderNumberInput(
        parseOptionalNumberInput(value),
        (nextValue): void => onChange(String(nextValue ?? 0)),
        '比較值',
      );
    }

    if (isDateFieldDefinition(conditionField)) {
      return renderDateValuePicker(conditionField, value, (nextValue): void =>
        onChange(nextValue ?? ''),
      );
    }

    return (
      <Input
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(event.target.value)
        }
        placeholder="比較值"
        value={value}
        variant="base"
      />
    );
  }

  function renderSettingsTextarea({
    name,
    onChange,
    placeholder,
    rows,
    value,
  }: {
    readonly name: string;
    readonly onChange: (value: string) => void;
    readonly placeholder: string;
    readonly rows: number;
    readonly value: string;
  }): ReactElement {
    return (
      <Textarea
        aria-label={name}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
          onChange(event.target.value)
        }
        placeholder={placeholder}
        ref={applyFullWidthTextareaHost}
        resize="vertical"
        rows={rows}
        style={FIELD_SETTINGS_TEXTAREA_STYLE}
        value={value}
      />
    );
  }

  function renderNumberInput(
    value: number | undefined,
    onChange: (value: number | undefined) => void,
    placeholder: string,
    options: {
      readonly max?: number;
      readonly min?: number;
      readonly step?: number;
    } = {},
  ): ReactElement {
    return (
      <Input
        max={options.max}
        min={options.min}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(
            clampOptionalNumber(
              parseOptionalNumberInput(event.target.value),
              options,
            ),
          )
        }
        placeholder={placeholder}
        showSpinner
        step={options.step ?? 1}
        value={typeof value === 'number' ? String(value) : ''}
        variant="measure"
      />
    );
  }

  function renderDateValuePicker(
    field: DateFieldDefinition,
    value: string,
    onChange: (value: string | undefined) => void,
  ): ReactElement {
    if (field.type === 'datetime') {
      return (
        <DateTimePicker
          formatDate="YYYY-MM-DD"
          formatTime="HH:mm"
          hideSecond
          onChange={(nextValue): void =>
            onChange(formatDateTimePickerValue(nextValue))
          }
          placeholderLeft="選擇日期"
          placeholderRight="選擇時間"
          value={readDatePickerValue(value)}
        />
      );
    }

    return (
      <DatePicker
        format="YYYY-MM-DD"
        onChange={(nextValue): void =>
          onChange(formatDatePickerValue(nextValue))
        }
        placeholder="選擇日期"
        value={readDatePickerValue(value)}
      />
    );
  }

  function renderFieldOptionsTable(
    field: FormStaticOptionFieldDefinition,
    commit: FieldCommit<FormStaticOptionFieldDefinition>,
    onUseDataSource: (() => void) | undefined,
  ): ReactElement {
    const optionRows: FieldOptionRow[] = field.options.map((option, index) => ({
      index,
      key: `${field.fieldKey}-${index}`,
      label: option.label,
      value: option.value,
    }));
    const optionColumns: TableColumn<FieldOptionRow>[] = [
      {
        key: 'label',
        render: (row): ReactElement => (
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commit({
                ...field,
                options: updateFieldOption(field.options, row.index, {
                  label: event.target.value,
                }),
              })
            }
            placeholder="例如：主管"
            size="sub"
            value={row.label}
            variant="base"
          />
        ),
        title: '顯示文字',
      },
      {
        key: 'value',
        render: (row): ReactElement => (
          <Input
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              commit({
                ...field,
                options: updateFieldOption(field.options, row.index, {
                  value: event.target.value,
                }),
              })
            }
            placeholder="例如：manager"
            size="sub"
            value={row.value}
            variant="base"
          />
        ),
        title: '儲存值',
      },
    ];
    const optionActions: TableActions<FieldOptionRow> = {
      render: (row): ReturnType<TableActions<FieldOptionRow>['render']> => [
        {
          disabled: (): boolean => field.options.length <= 1,
          icon: TrashIcon,
          iconType: 'icon-only',
          name: '移除選項',
          onClick: (): void =>
            commit({
              ...field,
              options: field.options.filter((_, index) => index !== row.index),
            }),
          variant: 'destructive-ghost',
        },
      ],
      width: 56,
    };

    return (
      <div style={COMPACT_STACK_STYLE}>
        <Table
          actions={optionActions}
          columns={optionColumns}
          dataSource={optionRows}
          draggable={{
            enabled: true,
            onDragEnd: (_rows, dragOptions): void =>
              commit({
                ...field,
                options: moveItemByIndex(
                  field.options,
                  dragOptions.fromIndex,
                  dragOptions.toIndex,
                ),
              }),
          }}
          showHeader
          size="sub"
        />
        <div style={OPTION_ACTIONS_STYLE}>
          <Button
            disabled={!onUseDataSource}
            onClick={onUseDataSource}
            type="button"
            variant="base-text-link"
          >
            改用資料來源
          </Button>
          <Button
            icon={PlusIcon}
            iconType="leading"
            onClick={(): void =>
              commit({
                ...field,
                options: [
                  ...field.options,
                  createNextFieldOption(field.options),
                ],
              })
            }
            variant="base-secondary"
          >
            新增選項
          </Button>
        </div>
      </div>
    );
  }

  /**
   * Settings rows lay out as `STRETCH`, not the admin default `HORIZONTAL`.
   * Horizontal sizes the data entry to the control's own intrinsic width, so a
   * number input with a spinner came out 204px wide against a text input's
   * 192px and every label shifted to compensate — measured, and the reason the
   * panel read as ragged. Stretch gives every control the same width and lines
   * both edges up.
   */
  function renderSettingsFormRow(
    label: string,
    name: string,
    control: ReactElement,
    wide = false,
    hint?: SettingsFormRowHint,
  ): ReactElement {
    return (
      <div
        style={wide ? FIELD_SETTINGS_ROW_WIDE_STYLE : FIELD_SETTINGS_ROW_STYLE}
      >
        <div style={FIELD_SETTINGS_VALUE_STYLE}>
          <BPMFormField
            label={label}
            layout={
              // The label sits above its control, as in the design: beside it,
              // a label column eats into a 360px pane, long labels wrap and
              // placeholders are cut off. A toggle keeps its label beside it,
              // in the shared label column so every switch lines up (STRETCH
              // pushed each one to the far end of a row of its own width).
              wide || control.type !== Toggle
                ? FormFieldLayout.VERTICAL
                : FormFieldLayout.HORIZONTAL
            }
            name={name}
            {...(hint && !hint.tooltip
              ? { hintText: hint.text, severity: hint.severity }
              : {})}
            {...(hint?.tooltip
              ? {
                  labelInformationIcon: InfoFilledIcon,
                  labelInformationText: hint.text,
                }
              : {})}
          >
            {control}
          </BPMFormField>
        </div>
      </div>
    );
  }

  function renderAdvancedTab(): ReactElement {
    return (
      <div style={STACK_STYLE}>
        <Typography component="h2" variant="h3">
          Schema
        </Typography>
        <div style={ADVANCED_SCHEMA_FORM_STYLE}>
          {renderAdvancedSchemaRow(
            'Form Schema',
            'schemaJson',
            <JsonCodeEditor
              height="360px"
              name="schemaJson"
              onChange={updateSchemaJson}
              placeholder="輸入 Form Schema JSON"
              value={schemaJsonText}
            />,
          )}
          {renderAdvancedSchemaRow(
            'UI Schema',
            'uiSchemaJson',
            <JsonCodeEditor
              height="240px"
              name="uiSchemaJson"
              onChange={updateUiSchemaJson}
              placeholder="輸入 UI Schema JSON"
              value={uiSchemaJsonText}
            />,
          )}
          {advancedSchemaMessage ? (
            <Typography
              color="text-error"
              style={ADVANCED_SCHEMA_MESSAGE_STYLE}
              variant="body"
            >
              {advancedSchemaMessage}
            </Typography>
          ) : null}
        </div>
      </div>
    );
  }

  function renderAdvancedSchemaRow(
    label: string,
    name: string,
    control: ReactElement,
  ): ReactElement {
    return (
      <div style={ADVANCED_SCHEMA_ROW_STYLE}>
        <div style={ADVANCED_SCHEMA_VALUE_STYLE}>
          <BPMFormField label={label} name={name}>
            {control}
          </BPMFormField>
        </div>
      </div>
    );
  }
}

function readFieldTypeLabel(type: FieldType): string {
  return (
    FIELD_TYPE_OPTIONS.find((option) => option.type === type)?.label ?? type
  );
}

function readDataSourceDescriptorOptionId(value: {
  readonly key: string;
  readonly version: number;
}): string {
  return `${value.key}@${value.version}`;
}

/**
 * The descriptor's capabilities, phrased as what the filler will experience.
 * `supportedControls` is deliberately absent: the picker only ever offers
 * sources that already support this field's control, so repeating it here
 * answers a question nobody asked.
 */
function readDataSourceTraits(
  descriptor: FormDataSourceDescriptorRecord,
): readonly string[] {
  return [
    // The length gate only rejects a search that is non-empty and shorter than
    // the minimum, so a minimum of 1 rejects nothing — saying「至少 1 字」there
    // would promise a threshold the source does not have.
    descriptor.supportsSearch
      ? `可輸入關鍵字搜尋${descriptor.minimumSearchLength > 1 ? `（至少 ${descriptor.minimumSearchLength} 字）` : ''}`
      : '不支援搜尋',
    descriptor.paginationMode === 'CURSOR'
      ? `捲動載入更多（每次 ${descriptor.pageSize} 筆）`
      : `一次載入完整清單（最多 ${descriptor.maximumResultCount} 筆）`,
    // What separates the two policies is whether a returned case can reuse the
    // labels it already stored, so the tag says that rather than naming them.
    descriptor.revalidationPolicy === 'ALWAYS'
      ? '退回重送時一律重新確認'
      : '值與條件未變時沿用上次結果',
  ];
}

function readDataSourceDescriptorOption(
  descriptor: FormDataSourceDescriptorRecord,
): { readonly id: string; readonly name: string } {
  return {
    id: readDataSourceDescriptorOptionId(descriptor),
    // The stored key and version identify the source when something breaks;
    // they are not how a designer picks one, so they live in the summary below
    // rather than in every line of the picker.
    name: descriptor.label,
  };
}

function readDataSourceBindingOptionId(
  binding: FormDataSourceBinding | null,
): string {
  if (!binding) {
    return UNBOUND_BINDING_ID;
  }

  const from: FormDataSourceBindingSource = binding.from;

  // Exhaustive: a source kind from a newer schema is shown as unsupported,
  // never as a constant it is not (docs/24 §2.8).
  switch (from.kind) {
    case 'FIELD':
      return from.fieldKey;
    case 'ROW_FIELD':
      return `${ROW_FIELD_BINDING_PREFIX}${from.columnKey}`;
    case 'CONSTANT':
      return CONSTANT_BINDING_ID;
    case 'EXPRESSION':
      return EXPRESSION_BINDING_ID;
    default:
      return readUnsupportedBindingOptionId(from);
  }
}

function readUnsupportedBindingOptionId(from: never): string {
  void from;
  return UNSUPPORTED_BINDING_ID;
}

function readDefaultDataSourceConstant(
  parameterType: FormDataSourceParameterType,
): FormDataSourceConstantValue {
  switch (parameterType) {
    case 'BOOLEAN':
      return false;
    case 'NUMBER':
      return 0;
    case 'STRING_ARRAY':
      return '';
    case 'STRING':
      return '';
    default:
      return '';
  }
}

function readDataSourceConstantInputValue(
  binding: FormDataSourceBinding | null,
  parameterType: FormDataSourceParameterType,
): string {
  const value = binding?.from.kind === 'CONSTANT' ? binding.from.value : '';

  if (parameterType === 'NUMBER') {
    return typeof value === 'number' ? String(value) : '';
  }

  return typeof value === 'string' ? value : '';
}

/**
 * Maps a binding picker option back to the binding it means. Row options carry
 * a prefix because a column key and a top-level field key can spell the same
 * thing — they live in separate namespaces (ADR 16 §3.1).
 */
function readNextDataSourceBinding(
  parameterKey: string,
  parameterType: FormDataSourceParameterType,
  optionId: string | undefined,
): FormDataSourceBinding | null {
  if (!optionId || optionId === UNBOUND_BINDING_ID) {
    return null;
  }

  if (optionId === EXPRESSION_BINDING_ID) {
    return {
      from: { expression: '', kind: 'EXPRESSION' },
      parameter: parameterKey,
    };
  }

  if (optionId === CONSTANT_BINDING_ID) {
    return {
      from: {
        kind: 'CONSTANT',
        value: readDefaultDataSourceConstant(parameterType),
      },
      parameter: parameterKey,
    };
  }

  if (optionId.startsWith(ROW_FIELD_BINDING_PREFIX)) {
    return {
      from: {
        columnKey: optionId.slice(ROW_FIELD_BINDING_PREFIX.length),
        kind: 'ROW_FIELD',
      },
      parameter: parameterKey,
    };
  }

  return {
    from: { fieldKey: optionId, kind: 'FIELD' },
    parameter: parameterKey,
  };
}

function readBuilderConfirmationTitle(
  confirmation: PendingBuilderConfirmation,
): string {
  if (confirmation.kind === 'remove-field') {
    return '確認移除 dependency 欄位';
  }

  if (confirmation.kind === 'remove-column') {
    return '確認移除表格欄';
  }

  return confirmation.kind === 'replace-column'
    ? '確認變更欄型別'
    : '確認變更選擇模式';
}

/**
 * Keeps identity and required-ness, drops everything the old type owned. A
 * `number` column's `minimum` means nothing to a `date` one, and carrying it
 * over would leave a schema the lint rejects for the wrong reason.
 */
const DEFAULT_COLUMN_OPTIONS: readonly FormFieldOption[] = [
  { label: '選項 A', value: 'option_a' },
  { label: '選項 B', value: 'option_b' },
];

/**
 * What retyping a column would throw away, named the way the settings panel
 * names it. Everything type-specific goes; identity, label, required,
 * description and placeholder survive (see {@link convertTableColumnType}).
 * An empty list means the confirmation has nothing to warn about, as between
 * the two text types, which share every setting.
 */
function readDiscardedColumnSettings(
  column: TableColumnDefinition,
  nextType: TableColumnDefinition['type'],
): readonly string[] {
  if (isTextFieldType(column.type) && isTextFieldType(nextType)) {
    return [];
  }

  const discarded: string[] = [];

  if (typeof column.defaultValue !== 'undefined') {
    discarded.push('預設值');
  }

  if (
    isTextFieldDefinition(column) &&
    (typeof column.minLength === 'number' ||
      typeof column.maxLength === 'number')
  ) {
    discarded.push('長度限制');
  }

  if (isTextFieldDefinition(column) && column.pattern) {
    discarded.push('格式');
  }

  if (
    (column.type === 'number' || column.type === 'money') &&
    (typeof column.minimum === 'number' || typeof column.maximum === 'number')
  ) {
    discarded.push('數值範圍');
  }

  if (
    isFormDateRuleFieldType(column.type) &&
    ((column as DateFieldDefinition).after ||
      (column as DateFieldDefinition).earliest)
  ) {
    discarded.push('日期限制');
  }

  if (isFormDataSourceFieldDefinition(column)) {
    discarded.push('選項來源設定');
  } else if (
    isFormStaticOptionFieldDefinition(column) &&
    !isDefaultColumnOptions(column.options)
  ) {
    discarded.push(`${column.options.length} 個選項`);
  }

  if (
    (column.type === 'select' || column.type === 'autocomplete') &&
    column.mode === 'multiple'
  ) {
    discarded.push('選擇模式');
  }

  return discarded;
}

/**
 * The pair a column is seeded with when it becomes a select. Untouched
 * boilerplate is not the designer's work, so losing it is not worth a
 * confirmation.
 */
function isDefaultColumnOptions(options: readonly FormFieldOption[]): boolean {
  return (
    options.length === DEFAULT_COLUMN_OPTIONS.length &&
    options.every(
      (option, index) =>
        option.label === DEFAULT_COLUMN_OPTIONS[index]?.label &&
        option.value === DEFAULT_COLUMN_OPTIONS[index]?.value,
    )
  );
}

interface SettingsFormRowHint {
  readonly severity: 'error' | 'info';
  readonly text: string;
  /**
   * Plain explanation of the field: shown in a tooltip beside the label.
   * Without it a hint is a state message (why a control is disabled, what is
   * wrong) and stays visible under the control.
   */
  readonly tooltip?: boolean;
}

/**
 * The `sources` of a member field's `selectableMembers` after the designer
 * ticked `types`: the known types once each in their fixed order, then the
 * entries this version does not understand, kept as they were. A template
 * saved by a newer version keeps its extra sources through an edit here, and
 * the schema linter, not a silent drop, is what reports them.
 */
function writeMemberSelectableSources(
  field: MemberFieldDefinition,
  types: readonly MemberSelectableSourceType[],
): MemberFieldDefinition['selectableMembers'] {
  const stored: unknown = field.selectableMembers?.sources;
  // Typed as the known sources although these are, by construction, the ones
  // that are not: they are only carried through, never read here.
  const unknownSources = (Array.isArray(stored)
    ? (stored as readonly unknown[])
    : []
  ).filter(
    (source): boolean =>
      !isMemberSelectableSourceType(
        typeof source === 'object' && source !== null
          ? (source as { type?: unknown }).type
          : undefined,
      ),
  ) as unknown as readonly MemberSelectableSource[];

  return {
    sources: [
      ...MEMBER_SELECTABLE_SOURCE_TYPES.filter((type) =>
        types.includes(type),
      ).map((type) => ({ type })),
      ...unknownSources,
    ],
  };
}

/** 不限制: the field saves without a `selectableMembers` key at all. */
function withoutSelectableMembers(
  field: MemberFieldDefinition,
): MemberFieldDefinition {
  return Object.fromEntries(
    Object.entries(field).filter(([key]) => key !== 'selectableMembers'),
  ) as MemberFieldDefinition;
}

/** The 「必須晚於」 option that clears the rule. */
const DATE_RULE_NO_TARGET = '__none__';

function withoutDateRule(
  field: DateFieldDefinition,
  key: 'after' | 'earliest',
): DateFieldDefinition {
  return Object.fromEntries(
    Object.entries(field).filter(([entryKey]) => entryKey !== key),
  ) as unknown as DateFieldDefinition;
}

/**
 * Sets (or clears, with `undefined`) a date field's `after`, keeping only the
 * keys that mean something so the saved JSON carries no `undefined`, `false`
 * or empty message.
 */
function withDateAfter(
  field: DateFieldDefinition,
  after: DateAfterDefinition | undefined,
): DateFieldDefinition {
  if (after === undefined) {
    return withoutDateRule(field, 'after');
  }

  return {
    ...withoutDateRule(field, 'after'),
    after: {
      fieldKey: after.fieldKey,
      ...(after.allowEqual === true ? { allowEqual: true } : {}),
      ...(after.errorMessage ? { errorMessage: after.errorMessage } : {}),
    },
  };
}

/**
 * Sets a date field's `earliest` from the typed span. Only whole numbers above
 * zero count, and a span past the most the schema allows is held to it; with
 * neither months nor days left there is no rule, and the field has no
 * `earliest` at all.
 */
function withDateEarliest(
  field: DateFieldDefinition,
  earliest: DateEarliestDefinition,
): DateFieldDefinition {
  const toSpan = (
    value: number | undefined,
    maximum: number,
  ): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) && Math.trunc(value) > 0
      ? Math.min(Math.trunc(value), maximum)
      : undefined;
  const monthsAgo = toSpan(
    earliest.monthsAgo,
    FORM_DATE_EARLIEST_MAX_MONTHS_AGO,
  );
  const daysAgo = toSpan(earliest.daysAgo, FORM_DATE_EARLIEST_MAX_DAYS_AGO);

  if (monthsAgo === undefined && daysAgo === undefined) {
    return withoutDateRule(field, 'earliest');
  }

  return {
    ...withoutDateRule(field, 'earliest'),
    earliest: {
      ...(monthsAgo === undefined ? {} : { monthsAgo }),
      ...(daysAgo === undefined ? {} : { daysAgo }),
      ...(earliest.errorMessage ? { errorMessage: earliest.errorMessage } : {}),
    },
  };
}

/**
 * The rule a table starts with when 「各列時間不可重疊」 is turned on: the first
 * two columns of the first date type that has two, no group. `undefined` when
 * the table has no two columns of one date type.
 */
function readInitialNoOverlap(
  columns: readonly TableColumnDefinition[],
): TableNoOverlapDefinition | undefined {
  const type = (['datetime', 'date'] as const).find(
    (candidate) =>
      columns.filter((column) => column.type === candidate).length >= 2,
  );
  const [start, end] = columns.filter((column) => column.type === type);

  return start && end
    ? {
        endColumnKey: end.fieldKey,
        groupColumnKeys: [],
        startColumnKey: start.fieldKey,
      }
    : undefined;
}

/**
 * Picks a new start column. The end column has to be of the same type, so a
 * start of another type brings its own end with it (the first other column of
 * that type), and the group never holds the start or end.
 */
function withNoOverlapStart(
  columns: readonly TableColumnDefinition[],
  rule: TableNoOverlapDefinition,
  startColumnKey: string,
): TableNoOverlapDefinition {
  const start = columns.find((column) => column.fieldKey === startColumnKey);
  const currentEnd = columns.find(
    (column) => column.fieldKey === rule.endColumnKey,
  );
  const endColumnKey =
    currentEnd &&
    currentEnd.type === start?.type &&
    currentEnd.fieldKey !== startColumnKey
      ? currentEnd.fieldKey
      : (columns.find(
          (column) =>
            column.type === start?.type && column.fieldKey !== startColumnKey,
        )?.fieldKey ?? rule.endColumnKey);

  return {
    ...rule,
    endColumnKey,
    groupColumnKeys: rule.groupColumnKeys.filter(
      (key) => key !== startColumnKey && key !== endColumnKey,
    ),
    startColumnKey,
  };
}

/** Lists the rows by these columns; `null` goes back to the plain table. */
function withTableSummaryColumns(
  field: TableFieldDefinition,
  summaryColumnKeys: readonly string[] | null,
): TableFieldDefinition {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { masterDetail: _previous, ...rest } = field;

  return summaryColumnKeys === null
    ? rest
    : { ...rest, masterDetail: { summaryColumnKeys } };
}

/**
 * Sets (or clears, with `undefined`) a table's `noOverlap`, keeping only the
 * keys that mean something.
 */
function withTableNoOverlap(
  field: TableFieldDefinition,
  noOverlap: TableNoOverlapDefinition | undefined,
): TableFieldDefinition {
  const rest = Object.fromEntries(
    Object.entries(field).filter(([key]) => key !== 'noOverlap'),
  ) as unknown as TableFieldDefinition;

  return noOverlap === undefined
    ? rest
    : {
        ...rest,
        noOverlap: {
          endColumnKey: noOverlap.endColumnKey,
          groupColumnKeys: noOverlap.groupColumnKeys,
          startColumnKey: noOverlap.startColumnKey,
          ...(noOverlap.errorMessage
            ? { errorMessage: noOverlap.errorMessage }
            : {}),
        },
      };
}

/**
 * Clearing the format also drops its error message: the schema linter refuses
 * a message without a pattern, so leaving it behind would block the save.
 */
function withTextFieldPattern(
  field: TextFieldDefinition,
  pattern: string,
): TextFieldDefinition {
  if (pattern) {
    return { ...field, pattern };
  }

  return Object.fromEntries(
    Object.entries(field).filter(
      ([key]) => key !== 'pattern' && key !== 'patternErrorMessage',
    ),
  ) as unknown as TextFieldDefinition;
}

/**
 * Drops the key rather than storing `undefined`: the schema linter checks the
 * key's presence, and an own `undefined` would read as a message that is not a
 * string.
 */
function withTextFieldPatternErrorMessage(
  field: TextFieldDefinition,
  patternErrorMessage: string,
): TextFieldDefinition {
  if (patternErrorMessage) {
    return { ...field, patternErrorMessage };
  }

  return Object.fromEntries(
    Object.entries(field).filter(([key]) => key !== 'patternErrorMessage'),
  ) as unknown as TextFieldDefinition;
}

/**
 * Tells the designer whether the format will be accepted on save, with the
 * same checks the schema linter runs.
 */
function readTextFieldPatternHint(
  pattern: string | undefined,
): SettingsFormRowHint {
  if (pattern && !pattern.trim()) {
    return {
      severity: 'error',
      text: '格式不能只有空白，儲存時會被拒絕。',
    };
  }

  if (pattern && pattern.length > TEXT_FIELD_PATTERN_MAX_LENGTH) {
    return {
      severity: 'error',
      text: `格式最多 ${TEXT_FIELD_PATTERN_MAX_LENGTH} 個字元，儲存時會被拒絕。`,
    };
  }

  if (pattern && !compileTextFieldPattern(pattern)) {
    return {
      severity: 'error',
      text: '這不是有效的正規表示式，儲存時會被拒絕。格式以 u 模式檢查，多餘的跳脫（例如在方括號 [ ] 外寫 \\-）也算錯誤。',
    };
  }

  if (pattern && hasRepeatedTextFieldPatternGroup(pattern)) {
    return {
      severity: 'error',
      text: '格式裡的括號群組後面不能接重複次數（例如 (ab)+、(\\w|\\d)*、(ab){2}），填寫的內容可能讓系統卡住，儲存時會被拒絕。請把重複的部分直接寫出來，或改用 [ ] 字元集合加次數。',
    };
  }

  return {
    severity: 'info',
    text: '填寫的內容要整段符合格式才能送出；留空表示不檢查格式。',
    tooltip: true,
  };
}

function readTextFieldPatternErrorMessageHint(
  message: string | undefined,
): SettingsFormRowHint | undefined {
  return message && message.length > TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH
    ? {
        severity: 'error',
        text: `錯誤訊息最多 ${TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH} 個字元，儲存時會被拒絕。`,
      }
    : undefined;
}

function convertTableColumnType(
  column: TableColumnDefinition,
  type: TableColumnDefinition['type'],
): TableColumnDefinition {
  if (isTextFieldDefinition(column) && isTextFieldType(type)) {
    return { ...column, type };
  }

  const base = {
    fieldKey: column.fieldKey,
    label: column.label,
    required: column.required,
    ...(column.description ? { description: column.description } : {}),
    ...(column.placeholder ? { placeholder: column.placeholder } : {}),
  };

  return type === 'select' || type === 'autocomplete'
    ? {
        ...base,
        mode: 'single' as const,
        options: [...DEFAULT_COLUMN_OPTIONS],
        type,
      }
    : ({ ...base, type } as TableColumnDefinition);
}

/**
 * Drops an optional display key so it is absent from the saved JSON instead of
 * lingering as `undefined`. Rebuilding the object from its entries loses the
 * union's type, hence the single cast back.
 */
function removeFieldKey(
  field: FormFieldDefinition,
  key:
    | 'displayAs'
    | 'filterable'
    | 'hidden'
    | 'readonly'
    | 'readonlyWhen'
    | 'requiredErrorMessage',
): FormFieldDefinition {
  return Object.fromEntries(
    Object.entries(field).filter(([entryKey]) => entryKey !== key),
  ) as unknown as FormFieldDefinition;
}

function hasConditionRules(field: FormFieldDefinition): boolean {
  return Boolean(field.visibleWhen || field.requiredWhen || field.readonlyWhen);
}

function readFieldAsConditionSelectOption(field: FormFieldDefinition): {
  readonly id: string;
  readonly name: string;
} {
  return {
    id: field.fieldKey,
    name: field.label,
  };
}

function isTextFieldType(
  type: FormFieldDefinition['type'],
): type is TextFieldDefinition['type'] {
  return type === 'text' || type === 'textarea';
}

function isTextFieldDefinition(
  field: FormFieldDefinition,
): field is TextFieldDefinition {
  return isTextFieldType(field.type);
}

function readStringDefaultValue(
  value: FormFieldDefinition['defaultValue'],
): string {
  return typeof value === 'string' ? value : '';
}

function parseStringList(value: string): readonly string[] | undefined {
  const values = value
    .split(/[\n,]/u)
    .map((item) => item.trim())
    .filter(Boolean);

  return values.length ? values : undefined;
}

function readStringListInput(value: readonly string[] | undefined): string {
  return value?.join('\n') ?? '';
}

/**
 * A binding that reads anything but a CONSTANT makes the source depend on other
 * values — `FIELD`, `ROW_FIELD`, `EXPRESSION`, or a kind this version does not
 * know (ADR 27 §8). Such a source cannot carry a `defaultValue`.
 */
function readHasDependencyBinding(
  field: FormDataSourceOptionFieldDefinition,
): boolean {
  return field.dataSource.bindings.some(
    (binding) => binding.from.kind !== 'CONSTANT',
  );
}

/**
 * Multi-value default for a dynamic source, one value per line or comma. It
 * commits on blur: reparsing each keystroke would drop a trailing newline.
 */
function DataSourceListDefaultInput({
  disabled,
  onCommit,
  value,
}: {
  readonly disabled: boolean;
  readonly onCommit: (values: readonly string[] | undefined) => void;
  readonly value: readonly string[] | undefined;
}): ReactElement {
  const [draft, setDraft] = useState<string>(readStringListInput(value));

  return (
    <Textarea
      aria-label="fieldDefaultValue"
      disabled={disabled}
      onBlur={(): void => onCommit(parseStringList(draft))}
      onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
        setDraft(event.target.value)
      }
      placeholder="每行或以逗號分隔一個預設值"
      ref={applyFullWidthTextareaHost}
      resize="vertical"
      rows={3}
      style={FIELD_SETTINGS_TEXTAREA_STYLE}
      value={draft}
    />
  );
}

/**
 * Writes a binding change. Adding the first dependency to a field that has a
 * default asks first, because the default is dropped with it (ADR 27 §8).
 */
function commitDataSourceBinding(
  field: FormDataSourceOptionFieldDefinition,
  nextField: FormDataSourceOptionFieldDefinition,
  scope: DataSourceBindingScope,
): void {
  if (
    field.defaultValue === undefined ||
    readHasDependencyBinding(field) ||
    !readHasDependencyBinding(nextField)
  ) {
    scope.commit(nextField);

    return;
  }

  const { defaultValue, ...withoutDefault } = nextField;
  void defaultValue;
  scope.requestDependencyChange(
    field,
    withoutDefault as FormDataSourceOptionFieldDefinition,
    DEPENDENCY_CLEARS_DEFAULT_IMPACT,
  );
}

function stringifyJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function updateFieldOption(
  options: readonly FormFieldOption[],
  targetIndex: number,
  patch: Partial<FormFieldOption>,
): readonly FormFieldOption[] {
  return options.map((option, index) =>
    index === targetIndex ? { ...option, ...patch } : option,
  );
}

function createNextFieldOption(
  options: readonly FormFieldOption[],
): FormFieldOption {
  const nextIndex = options.length + 1;

  return {
    label: `選項 ${nextIndex}`,
    value: readNextOptionValue(options, nextIndex),
  };
}

function readNextOptionValue(
  options: readonly FormFieldOption[],
  index: number,
): string {
  const value = `option_${index}`;

  return options.some((option) => option.value === value)
    ? readNextOptionValue(options, index + 1)
    : value;
}

function moveItemByIndex<TItem>(
  items: readonly TItem[],
  sourceIndex: number,
  destinationIndex: number,
): TItem[] {
  const sourceItem = items[sourceIndex];

  if (!sourceItem || sourceIndex === destinationIndex) {
    return [...items];
  }

  const remainingItems = items.filter((_, index) => index !== sourceIndex);

  return [
    ...remainingItems.slice(0, destinationIndex),
    sourceItem,
    ...remainingItems.slice(destinationIndex),
  ];
}

function insertAt<TItem>(
  items: readonly TItem[],
  index: number,
  item: TItem,
): TItem[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

/** A key for a duplicated field: `<key>Copy`, then `<key>Copy2`, … */
function readNextCopyFieldKey(
  existingKeys: readonly string[],
  fieldKey: string,
  attempt = 1,
): string {
  const candidate = `${fieldKey}Copy${attempt > 1 ? attempt : ''}`;

  return existingKeys.includes(candidate)
    ? readNextCopyFieldKey(existingKeys, fieldKey, attempt + 1)
    : candidate;
}

function readViewMode(value: string): BuilderViewMode {
  return value === 'desktop' || value === 'mobile' ? value : 'design';
}

function readFieldWidthOption(value: string): FieldWidth {
  return value === 'THIRD' || value === 'HALF' ? value : 'FULL';
}

/** Width of a canvas card in a row of `FULL` / `HALF` / `THIRD` slots. */
function readFieldWidthStyle(width: FieldWidth): CSSProperties {
  const slots: Readonly<Record<FieldWidth, number>> = {
    FULL: 1,
    HALF: 2,
    THIRD: 3,
  };
  const count = slots[width];

  return {
    width:
      count === 1
        ? '100%'
        : `calc((100% - ${CANVAS_GAP * (count - 1)}px) / ${count})`,
  };
}

/** What the control would show empty, drawn as text on the canvas card. */
function readFieldPreviewText(field: FormFieldDefinition): string {
  if (field.placeholder) {
    return field.placeholder;
  }

  switch (field.type) {
    case 'select':
    case 'autocomplete':
      return '請選擇 ▾';
    case 'radio':
      return '○ 單選';
    case 'checkbox':
      return '☐ 複選';
    case 'boolean':
      return '開關';
    case 'date':
      return 'YYYY/MM/DD';
    case 'datetime':
      return 'YYYY/MM/DD HH:mm';
    case 'number':
    case 'money':
      return '0';
    case 'member':
      return '選擇人員';
    case 'org_unit':
      return '選擇組織';
    case 'file_upload':
      return typeof field.maxFiles === 'number'
        ? `拖曳檔案或點擊上傳（最多 ${field.maxFiles} 個）`
        : '拖曳檔案或點擊上傳';
    case 'table':
      return `表格（${field.columns.length} 欄）`;
    case 'static_text':
      return field.text;
    default:
      return '';
  }
}

/** The one-line summary under the properties header, e.g. 必填 · 3 個選項 · 一律顯示. */
function readFieldSummary(
  field: FormFieldDefinition,
  fields: readonly FormFieldDefinition[],
): string {
  const parts: readonly string[] = [
    isStaticTextFieldDefinition(field)
      ? '只顯示文字'
      : field.hidden
        ? '只存資料'
        : field.required
          ? '必填'
          : '選填',
    ...(isFormStaticOptionFieldDefinition(field)
      ? [`${field.options.length} 個選項`]
      : isFormDataSourceFieldDefinition(field)
        ? ['動態選項']
        : []),
    ...(isNumberFieldDefinition(field) && typeof field.minimum === 'number'
      ? [`最小 ${field.minimum}`]
      : []),
    ...(isNumberFieldDefinition(field) && typeof field.maximum === 'number'
      ? [`最大 ${field.maximum}`]
      : []),
    ...(isTextFieldDefinition(field) && typeof field.maxLength === 'number'
      ? [`最多 ${field.maxLength} 字`]
      : []),
    ...(field.type === 'file_upload' && typeof field.maxFiles === 'number'
      ? [`最多 ${field.maxFiles} 個檔案`]
      : []),
    ...(isTableFieldDefinition(field) ? [`${field.columns.length} 欄`] : []),
    field.visibleWhen
      ? `${describeFormCondition(field.visibleWhen, fields)} 時顯示`
      : '一律顯示',
  ];

  return parts.join(' · ');
}
