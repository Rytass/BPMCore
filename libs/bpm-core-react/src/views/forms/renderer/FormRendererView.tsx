'use client';

import {
  ChangeEvent,
  CSSProperties,
  MouseEvent,
  ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { resolveBPMTier } from '../../../lib/responsive/breakpoints';
import {
  AutoComplete,
  Button,
  CheckboxGroup,
  DatePicker,
  DateTimePicker,
  Input,
  RadioGroup,
  Select,
  Table,
  Textarea,
  Toggle,
  Typography,
} from '@mezzanine-ui/react';
import { FormFieldDensity, FormFieldLayout } from '@mezzanine-ui/core/form';
import type { TableActions, TableColumn } from '@mezzanine-ui/core/table';
import { PlusIcon, TrashIcon } from '@mezzanine-ui/icons';
import {
  FormDataSourceOptionFieldDefinition,
  FormDataSourceValueSnapshots,
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
  FormFieldValue,
  FormTableRowValue,
  FormUiSchema,
  TableColumnDefinition,
  TableFieldDefinition,
  isFormDataSourceFieldDefinition,
  isFormStaticOptionFieldDefinition,
  isFormTableCellValue,
  isStaticTextFieldDefinition,
  isTableFieldDefinition,
  readFormFieldSelectionMode,
} from '@rytass/bpm-core-shared/form';
import {
  buildFormRendererValues,
  clampOptionalNumber,
  createFormTableRow,
  formatDatePickerValue,
  formatDateTimePickerValue,
  FormRendererValues,
  isFormRendererFieldReadonly,
  isFormRendererFieldRequired,
  parseOptionalNumberInput,
  readDatePickerValue,
  readFieldOptionAsSelectOption,
  readFormTableCellPath,
  readFormTableRowBounds,
  readFormTableRows,
  readSelectedFormDataSourceOptions,
  readSelectOption,
  readVisibleFormRendererFields,
} from '@rytass/bpm-core-client/form';
import type { ResolvedFieldAccess } from '@rytass/bpm-core-shared';
import { BPMFormField } from '../../../components/bpm-form-field';
import {
  FormDataSourceFieldState,
  FormRendererDataSourceContext,
  readFormDataSourceFieldStatusMessage,
  useFormDataSourceField,
} from './form-data-source-field';
import {
  FileUploadFieldControl,
  type FileUploadFieldState,
  type FormRendererAttachment,
} from './file-upload-field';
import { readStringArrayValue } from './form-value-readers';
import {
  EXTERNAL_LINK_CUE,
  EXTERNAL_LINK_TITLE,
  FORM_LINK_STYLE,
  resolveFormFieldLink,
} from './form-field-link';
import { LinkedOptions } from './linked-options';
import { StaticTextBlock } from './static-text-block';
import { FORM_CONTROL_MENU_MAX_HEIGHT } from './form-control-menu';
import { MemberFieldControl } from './member-field';
import { OrgUnitFieldControl } from './org-unit-field';

/**
 * What a viewer may do inside one table field, for approver fill in column mode
 * (ADR 27 §4(a)). Keyed by the table's `fieldKey` in `FormRendererProps.tableAccess`.
 */
export interface FormRendererTableAccess {
  /**
   * Column `fieldKey`s whose cells the viewer may edit. Every other column is
   * read-only in that table.
   */
  readonly editableColumns: readonly string[];
  /**
   * When true, the row actions and the add-row button are hidden, so the viewer
   * cannot add, remove or reorder rows.
   */
  readonly lockRows: boolean;
}

export interface FormRendererProps {
  readonly dataSourceContext?: FormRendererDataSourceContext;
  readonly dataSourceInitialValues?: FormRendererValues;
  /**
   * Attachments the form's `file_upload` values may refer to (for example the
   * instance's `listAttachments`). A field lists each id it holds by the name
   * and size found here.
   */
  readonly attachments?: readonly FormRendererAttachment[];
  readonly emptyText?: string;
  readonly errors?: Readonly<Record<string, string>>;
  /**
   * Per top-level field, what this viewer may see and edit (ADR 20 §3.3,
   * `resolveFieldAccess`). A field with `visible: false` is not rendered; one
   * with `editable: true` stays editable inside a `readonly` form, and one
   * with `editable: false` is read-only in an editable form. The form's own
   * rules (`hidden`, `visibleWhen`, `readonlyWhen`) still apply. A field the
   * map leaves out follows `readonly`; leaving the prop out changes nothing.
   */
  readonly fieldAccess?: Readonly<Record<string, ResolvedFieldAccess>>;
  /**
   * Per table field, which columns this viewer may edit and whether it may add
   * or remove rows (ADR 27 §4(a)). A table listed here takes its cell
   * editability from this map instead of `fieldAccess`, so a column-only grant
   * does not lock the whole table; `fieldAccess` still decides visibility. The
   * form's `readonly` prop still locks every cell. Tables left out follow
   * `fieldAccess` and `readonly` as before.
   */
  readonly tableAccess?: Readonly<Record<string, FormRendererTableAccess>>;
  /**
   * Short text shown after a field's label (Mezzanine `labelOptionalMarker`),
   * per top-level field — e.g. 「本關補填」 on the fields an approver fills.
   */
  readonly fieldLabelMarkers?: Readonly<Record<string, string>>;
  readonly maxWidth?: CSSProperties['maxWidth'];
  readonly onChange?: (values: FormRendererValues) => void;
  /**
   * `selectedOptions` holds the options behind a top-level field's value, as
   * far as the field knows them; a table cell reports none.
   */
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: Pick<
      FormDataSourceFieldState,
      'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
    > & { readonly selectedOptions?: readonly FormFieldOption[] },
  ) => void;
  /**
   * Called when a `file_upload` field starts or settles an upload. A host
   * that submits the form refuses to while any field reports a pending or
   * failed upload (`readFileUploadSubmissionBlockMessage`): those files are
   * listed but not in the value.
   */
  readonly onFileUploadStateChange?: (
    fieldKey: string,
    state: FileUploadFieldState,
  ) => void;
  /**
   * Opens an attachment a `file_upload` field lists. Without it, only files
   * picked in this form can be downloaded from the field.
   */
  readonly onDownloadAttachment?: (attachmentId: string) => void;
  /**
   * Uploads a file picked in a `file_upload` field and returns the attachment
   * id the value then holds. Without it a `file_upload` field cannot upload.
   */
  readonly onUploadAttachment?: (
    field: FormFieldDefinition,
    file: File,
  ) => Promise<{ readonly id: string }>;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly readonly?: boolean;
  readonly schema: FormDefinitionSchema;
  readonly singleColumn?: boolean;
  readonly uiSchema: FormUiSchema;
  readonly value?: FormRendererValues;
}

/**
 * Controls inside a table cell take the table's own `sub` size, so a row is
 * sized by its cells rather than by whichever control kept the default.
 * `DatePicker` and `DateTimePicker` accept no size, so a date column stays at
 * the default height — a Mezzanine limitation, not a choice.
 */
type ControlSize = 'main' | 'sub';

const FORM_RENDERER_GRID_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
};

/**
 * Below the compact tier (BPM_BREAKPOINTS.compact, 680px) a form stacks: one
 * field per row, label above the input. Two columns of horizontally labelled
 * fields no longer fit a phone, whether the form is on one or in the
 * builder's mobile preview.
 */

const FORM_RENDERER_EMPTY_STYLE: CSSProperties = {
  gridColumn: '1 / -1',
};

const FORM_RENDERER_FIELD_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 8,
  minWidth: 0,
};

const TEXTAREA_STYLE: CSSProperties = {
  minWidth: '100%',
  width: '100%',
};

const LINE_BREAK_PATTERN = /\r\n|\r|\n/;
// A read-only multi-line text value grows to its line count up to this many
// rows, then scrolls, so a value with hundreds of lines cannot stretch the
// case page.
const READONLY_TEXT_MAX_ROWS = 8;
const LONG_TEXT_ROWS = 3;
// What an empty read-only control shows instead of an input hint: the hint
// asks for input nobody can give there, and a blank box reads as missing.
const READONLY_EMPTY_PLACEHOLDER = '—';

function applyFullWidthTextareaHost(element: HTMLDivElement | null): void {
  if (!element) {
    return;
  }

  element.style.width = '100%';
}

/** What a `file_upload` control needs from the form it renders in. */
interface FormRendererFileUpload {
  readonly attachments: readonly FormRendererAttachment[] | undefined;
  readonly onDownloadAttachment: ((attachmentId: string) => void) | undefined;
  readonly onStateChange:
    ((fieldKey: string, state: FileUploadFieldState) => void) | undefined;
  readonly onUploadAttachment:
    | ((
        field: FormFieldDefinition,
        file: File,
      ) => Promise<{ readonly id: string }>)
    | undefined;
}

export function FormRenderer({
  attachments,
  dataSourceContext,
  dataSourceInitialValues,
  emptyText = '尚未建立欄位。',
  errors = {},
  fieldAccess,
  fieldLabelMarkers,
  maxWidth,
  onChange,
  onDataSourceStateChange,
  onDownloadAttachment,
  onFileUploadStateChange,
  onUploadAttachment,
  optionSnapshots,
  readonly = false,
  schema,
  singleColumn = false,
  tableAccess,
  uiSchema,
  value,
}: FormRendererProps): ReactElement {
  const fileUpload = useMemo(
    (): FormRendererFileUpload => ({
      attachments,
      onDownloadAttachment,
      onStateChange: onFileUploadStateChange,
      onUploadAttachment,
    }),
    [
      attachments,
      onDownloadAttachment,
      onFileUploadStateChange,
      onUploadAttachment,
    ],
  );
  const [internalValues, setInternalValues] = useState<FormRendererValues>(() =>
    buildFormRendererValues(schema.fields, value ?? {}),
  );
  const values = useMemo(
    (): FormRendererValues =>
      buildFormRendererValues(schema.fields, value ?? internalValues),
    [internalValues, schema.fields, value],
  );
  const valuesRef = useRef<FormRendererValues>(values);
  const visibleFields = useMemo(
    (): readonly FormFieldDefinition[] =>
      readVisibleFormRendererFields(schema, uiSchema, values).filter(
        (field) =>
          readOwnFieldAccess(fieldAccess, field.fieldKey)?.visible !== false,
      ),
    [fieldAccess, schema, uiSchema, values],
  );

  useEffect((): void => {
    valuesRef.current = values;
  }, [values]);

  useEffect((): void => {
    setInternalValues((currentValues) =>
      buildFormRendererValues(schema.fields, value ?? currentValues),
    );
  }, [schema.fields, value]);

  function updateValue(
    fieldKey: string,
    nextValue: FormFieldValue | undefined,
  ): void {
    const nextValues = {
      ...valuesRef.current,
      [fieldKey]: nextValue,
    };
    valuesRef.current = nextValues;

    if (!value) {
      setInternalValues(nextValues);
    }

    onChange?.(nextValues);
  }

  const gridRef = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  const hasVisibleFields = visibleFields.length > 0;

  // The form's own width decides, not the viewport's: the builder previews
  // a phone inside a desktop window.
  useEffect((): (() => void) | undefined => {
    const grid = gridRef.current;

    if (!grid || typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    const observer = new ResizeObserver((entries): void => {
      const width = entries[0]?.contentRect.width ?? 0;

      setNarrow(width > 0 && resolveBPMTier(width) === 'compact');
    });

    observer.observe(grid);

    return (): void => observer.disconnect();
  }, [hasVisibleFields]);

  const stacked = singleColumn || narrow;
  // A form that mixes ⅓ / ½ fields with full rows puts every label above its
  // input, so labels line up whatever the row holds, and lifts Mezzanine's
  // 640px input cap so a full row ends at the same edge as its neighbours.
  const mixedWidths =
    !stacked &&
    visibleFields.some(
      (field) =>
        !isTableFieldDefinition(field) &&
        readFieldColumnSpan(field, uiSchema) < 12,
    );

  if (!visibleFields.length) {
    return (
      <div style={FORM_RENDERER_GRID_STYLE}>
        <Typography
          color="text-neutral"
          style={FORM_RENDERER_EMPTY_STYLE}
          variant="body"
        >
          {schema.fields.length > 0 ? '目前條件下沒有可填寫欄位。' : emptyText}
        </Typography>
      </div>
    );
  }

  return (
    <div
      ref={gridRef}
      style={{
        ...FORM_RENDERER_GRID_STYLE,
        // `maxWidth` is applied per field rather than to the grid, so a table
        // field can use the full content width while every other field keeps
        // the single-column reading width (docs/17 P4).
        ...(stacked ? { width: '100%' } : {}),
      }}
    >
      {visibleFields.map((field) => {
        const style: CSSProperties = {
          ...FORM_RENDERER_FIELD_STYLE,
          gridColumn: `span ${
            stacked ? 12 : readFieldColumnSpan(field, uiSchema)
          }`,
          ...(stacked && !isTableFieldDefinition(field) ? { maxWidth } : {}),
          ...(mixedWidths ? UNCAPPED_INPUT_STYLE : {}),
        };

        return isStaticTextFieldDefinition(field) ? (
          <div
            data-form-field-key={field.fieldKey}
            key={field.fieldKey}
            style={style}
          >
            <StaticTextBlock text={field.text} />
          </div>
        ) : (
          <FormRendererField
            dataSourceContext={dataSourceContext}
            dataSourceInitialValues={dataSourceInitialValues}
            field={field}
            error={errors[field.fieldKey] ?? null}
            errors={errors}
            fields={schema.fields}
            key={field.fieldKey}
            narrow={narrow}
            labelMarker={
              fieldLabelMarkers !== undefined &&
              Object.prototype.hasOwnProperty.call(
                fieldLabelMarkers,
                field.fieldKey,
              )
                ? fieldLabelMarkers[field.fieldKey]
                : undefined
            }
            onChange={updateValue}
            fileUpload={fileUpload}
            onDataSourceStateChange={onDataSourceStateChange}
            optionSnapshots={optionSnapshots}
            readonly={readFieldRendererReadonly(
              field,
              readOwnFieldAccess(fieldAccess, field.fieldKey),
              readOwnTableAccess(tableAccess, field.fieldKey),
              readonly,
            )}
            schema={schema}
            stackLabel={
              // A ⅓ or ½ field has no room for a label column beside its
              // input, so once one is present every label goes above its
              // input. Below 600px every field is stacked.
              narrow || mixedWidths
            }
            tableAccess={readOwnTableAccess(tableAccess, field.fieldKey)}
            style={style}
            value={values[field.fieldKey]}
            values={values}
            uiSchema={uiSchema}
          />
        );
      })}
    </div>
  );
}

/** Own-property read: a field key like `constructor` must not hit the prototype. */
function readOwnFieldAccess(
  fieldAccess: Readonly<Record<string, ResolvedFieldAccess>> | undefined,
  fieldKey: string,
): ResolvedFieldAccess | undefined {
  return fieldAccess !== undefined &&
    Object.prototype.hasOwnProperty.call(fieldAccess, fieldKey)
    ? fieldAccess[fieldKey]
    : undefined;
}

function readFieldAccessReadonly(
  access: ResolvedFieldAccess | undefined,
  formReadonly: boolean,
): boolean {
  return access === undefined ? formReadonly : !access.editable;
}

function readOwnTableAccess(
  tableAccess: Readonly<Record<string, FormRendererTableAccess>> | undefined,
  fieldKey: string,
): FormRendererTableAccess | undefined {
  return tableAccess !== undefined &&
    Object.prototype.hasOwnProperty.call(tableAccess, fieldKey)
    ? tableAccess[fieldKey]
    : undefined;
}

/**
 * A table with a `tableAccess` entry is editable per cell, so its field-level
 * readonly follows the form's `readonly` alone; `fieldAccess` would otherwise
 * lock every cell of a column-only grant.
 */
function readFieldRendererReadonly(
  field: FormFieldDefinition,
  access: ResolvedFieldAccess | undefined,
  tableAccess: FormRendererTableAccess | undefined,
  formReadonly: boolean,
): boolean {
  if (tableAccess !== undefined && isTableFieldDefinition(field)) {
    return formReadonly;
  }

  return readFieldAccessReadonly(access, formReadonly);
}

function FormRendererField({
  dataSourceContext,
  dataSourceInitialValues,
  error,
  errors,
  field,
  fields,
  fileUpload,
  labelMarker,
  narrow = false,
  onChange,
  onDataSourceStateChange,
  optionSnapshots,
  readonly,
  schema,
  stackLabel = false,
  style,
  tableAccess,
  value,
  values,
  uiSchema,
}: {
  readonly dataSourceContext?: FormRendererDataSourceContext;
  readonly dataSourceInitialValues?: FormRendererValues;
  readonly error: string | null;
  /**
   * The whole error map, not just this field's line: a table addresses its
   * cells by instance path, so it needs the keys of its own rows too
   * (ADR 16 §3.3).
   */
  readonly errors: Readonly<Record<string, string>>;
  readonly field: FormFieldDefinition;
  readonly fields: readonly FormFieldDefinition[];
  readonly labelMarker?: string;
  /** The form is narrower than `NARROW_FORM_WIDTH`. */
  readonly narrow?: boolean;
  readonly onChange: (
    fieldKey: string,
    value: FormFieldValue | undefined,
  ) => void;
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: Pick<
      FormDataSourceFieldState,
      'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
    > & { readonly selectedOptions?: readonly FormFieldOption[] },
  ) => void;
  readonly fileUpload: FormRendererFileUpload;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly readonly: boolean;
  readonly schema: FormDefinitionSchema;
  /** The label sits above the input instead of in a column beside it. */
  readonly stackLabel?: boolean;
  readonly style: CSSProperties;
  readonly tableAccess?: FormRendererTableAccess;
  readonly uiSchema: FormUiSchema;
  readonly value: FormFieldValue | undefined;
  readonly values: FormRendererValues;
}): ReactElement {
  const required = isFormRendererFieldRequired(field, fields, values);
  const fieldReadonly =
    readonly || isFormRendererFieldReadonly(field, fields, values);
  const dataSourceState = useFormDataSourceField({
    context: dataSourceContext,
    field,
    formData: values,
    initialFormData: dataSourceInitialValues,
    initialValue: dataSourceInitialValues?.[field.fieldKey],
    optionSnapshots,
    readonly: fieldReadonly,
    schema,
    uiSchema,
  });
  const dataSourceStatusMessage =
    readFormDataSourceFieldStatusMessage(dataSourceState);
  const selectedOptions = readSelectedFormDataSourceOptions(
    value,
    dataSourceState.options,
  );
  const dataSourceStateSignature = JSON.stringify({
    selectedOptions,
    hasValue: dataSourceState.hasValue,
    invalidValues: dataSourceState.invalidValues,
    selectionExpired: dataSourceState.selectionExpired === true,
    status: dataSourceState.status,
  });

  useEffect((): void => {
    if (!isFormDataSourceFieldDefinition(field)) {
      return;
    }

    onDataSourceStateChange?.(field.fieldKey, {
      hasValue: dataSourceState.hasValue,
      invalidValues: dataSourceState.invalidValues,
      selectedOptions,
      selectionExpired: dataSourceState.selectionExpired === true,
      status: dataSourceState.status,
    });
  }, [dataSourceStateSignature, field.fieldKey, onDataSourceStateChange]);

  return (
    <div data-form-field-key={field.fieldKey} style={style}>
      <BPMFormField
        label={field.label}
        {...(labelMarker ? { labelOptionalMarker: labelMarker } : {})}
        {...(isTableFieldDefinition(field)
          ? TABLE_FORM_FIELD_LAYOUT
          : stackLabel
            ? { layout: FormFieldLayout.VERTICAL }
            : {})}
        name={field.fieldKey}
        required={required}
        // Filling-in help: a value that can only be read needs none.
        {...(field.description && !fieldReadonly
          ? { hintText: field.description }
          : {})}
      >
        {isTableFieldDefinition(field) &&
        readTableSummaryColumns(field) !== null ? (
          <FormTableMasterDetailField
            dataSourceContext={dataSourceContext}
            dataSourceInitialValues={dataSourceInitialValues}
            errors={errors}
            field={field}
            narrow={narrow}
            onChange={onChange}
            onDataSourceStateChange={onDataSourceStateChange}
            optionSnapshots={optionSnapshots}
            readonly={fieldReadonly}
            schema={schema}
            summaryColumns={readTableSummaryColumns(field) ?? []}
            tableAccess={tableAccess}
            uiSchema={uiSchema}
            value={value}
            values={values}
          />
        ) : isTableFieldDefinition(field) ? (
          <FormTableField
            dataSourceContext={dataSourceContext}
            dataSourceInitialValues={dataSourceInitialValues}
            errors={errors}
            field={field}
            onChange={onChange}
            onDataSourceStateChange={onDataSourceStateChange}
            optionSnapshots={optionSnapshots}
            readonly={fieldReadonly}
            schema={schema}
            tableAccess={tableAccess}
            uiSchema={uiSchema}
            value={value}
            values={values}
          />
        ) : (
          renderControl(
            field,
            value,
            fieldReadonly,
            onChange,
            fileUpload,
            dataSourceContext,
            dataSourceState,
          )
        )}
      </BPMFormField>
      {error ? (
        <Typography color="text-error" variant="caption">
          {error}
        </Typography>
      ) : null}
      {dataSourceStatusMessage ? (
        <div style={DATA_SOURCE_FEEDBACK_STYLE}>
          <Typography
            color={
              dataSourceState.status === 'INVALID' ||
              dataSourceState.status === 'UNAVAILABLE'
                ? 'text-error'
                : 'text-neutral'
            }
            variant="caption"
          >
            {dataSourceStatusMessage}
          </Typography>
          {dataSourceState.status === 'UNAVAILABLE' &&
          dataSourceState.canRetry ? (
            <Button
              onClick={dataSourceState.retry}
              size="sub"
              type="button"
              variant="base-ghost"
            >
              重試
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const DATA_SOURCE_FEEDBACK_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 8,
};

const TABLE_FIELD_STYLE: CSSProperties = {
  display: 'grid',
  gap: 8,
  minWidth: 0,
  width: '100%',
};

const TABLE_FIELD_ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-start',
};

// Mezzanine `Table` fills whatever box it is given and would keep shrinking
// its columns. Keeping the table out of the single-column reading width is
// what stops a control from overflowing its own cell; this per-column floor is
// the defence for tables wide enough that even the full width would squeeze
// them, and it is what makes the Table's own scroller scroll when that happens.
const TABLE_COLUMN_MIN_WIDTH = 160;
// Several lines need more room than one control before they read as text.
const TABLE_LONG_TEXT_COLUMN_MIN_WIDTH = 240;

// Mezzanine caps a field's input area at this container size (640px).
const UNCAPPED_INPUT_STYLE = {
  '--mzn-spacing-size-container-wide': 'none',
} as CSSProperties;

// Every other layout caps the input area at the wide container (640px), so a
// FULL-width table would scroll inside 640px of a much wider row. A stretch
// field without a density is the only Mezzanine layout with no cap; its label
// takes its own width instead of the shared label column.
const TABLE_FORM_FIELD_LAYOUT = {
  density: FormFieldDensity.BASE,
  layout: FormFieldLayout.STRETCH,
} as const;

const TABLE_CELL_STYLE: CSSProperties = {
  display: 'grid',
  gap: 4,
  minWidth: 0,
};

/** A read-only long-text cell shows its lines, within the shared limit. */
function readReadonlyCellRows(text: string): number {
  return Math.min(
    Math.max(text.split(LINE_BREAK_PATTERN).length, LONG_TEXT_ROWS),
    READONLY_TEXT_MAX_ROWS,
  );
}

function readTableColumnMinWidth(column: TableColumnDefinition): number {
  return column.type === 'textarea'
    ? TABLE_LONG_TEXT_COLUMN_MIN_WIDTH
    : TABLE_COLUMN_MIN_WIDTH;
}

type FormTableRowRecord = Readonly<
  Record<string, unknown> & {
    index: number;
    key: string;
  }
>;

/**
 * Rows carry no identity in `formData` — array order is display order
 * (ADR 16 §3.2) — so the React key and, from P3, the per-cell DataSource state
 * key come from an ephemeral id minted here and never written to the value.
 */
function FormTableField({
  dataSourceContext,
  dataSourceInitialValues,
  errors,
  field,
  onChange,
  onDataSourceStateChange,
  optionSnapshots,
  readonly,
  schema,
  tableAccess,
  uiSchema,
  value,
  values,
}: {
  readonly dataSourceContext?: FormRendererDataSourceContext;
  readonly dataSourceInitialValues?: FormRendererValues;
  readonly errors: Readonly<Record<string, string>>;
  readonly field: TableFieldDefinition;
  readonly onChange: (
    fieldKey: string,
    value: FormFieldValue | undefined,
  ) => void;
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: Pick<
      FormDataSourceFieldState,
      'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
    >,
  ) => void;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly readonly: boolean;
  readonly schema: FormDefinitionSchema;
  readonly tableAccess?: FormRendererTableAccess;
  readonly uiSchema: FormUiSchema;
  readonly value: FormFieldValue | undefined;
  readonly values: FormRendererValues;
}): ReactElement {
  const rows = readFormTableRows(value);
  const bounds = readFormTableRowBounds(field);
  const rowsLocked = tableAccess?.lockRows === true;
  const isColumnEditable = (columnKey: string): boolean =>
    tableAccess === undefined ||
    tableAccess.editableColumns.includes(columnKey);
  const rowIdSequenceRef = useRef(0);
  const [rowIds, setRowIds] = useState<readonly string[]>(() =>
    rows.map((): string => createRowId(rowIdSequenceRef)),
  );

  // The value can also change from outside (a parent reset, a returned case
  // loading its saved rows). Re-mint ids only then, so ordinary edits keep the
  // per-row identity stable.
  useEffect((): void => {
    if (rowIds.length === rows.length) {
      return;
    }

    setRowIds(rows.map((): string => createRowId(rowIdSequenceRef)));
  }, [rowIds.length, rows.length]);

  function commitRows(nextRows: readonly FormTableRowValue[]): void {
    onChange(field.fieldKey, nextRows);
  }

  function handleAddRow(): void {
    setRowIds([...rowIds, createRowId(rowIdSequenceRef)]);
    commitRows([...rows, createFormTableRow(field.columns)]);
  }

  function handleRemoveRow(rowIndex: number): void {
    setRowIds(rowIds.filter((_, index) => index !== rowIndex));
    commitRows(rows.filter((_, index) => index !== rowIndex));
  }

  function handleCellChange(
    rowIndex: number,
    columnKey: string,
    cellValue: FormFieldValue | undefined,
  ): void {
    commitRows(
      rows.map((row, index) =>
        index === rowIndex ? readNextTableRow(row, columnKey, cellValue) : row,
      ),
    );
  }

  const dataSource: readonly FormTableRowRecord[] = rows.map((row, index) => ({
    ...row,
    index,
    key: rowIds[index] ?? `row-${index}`,
  }));
  const columns: TableColumn<FormTableRowRecord>[] = field.columns.map(
    (column) => ({
      key: column.fieldKey,
      minWidth: readTableColumnMinWidth(column),
      render: (row): ReactElement => (
        <FormTableCell
          column={column}
          dataSourceContext={dataSourceContext}
          error={
            errors[
              readFormTableCellPath(field.fieldKey, row.index, column.fieldKey)
            ] ?? null
          }
          fieldPath={`${field.fieldKey}.${column.fieldKey}`}
          formData={values}
          initialFormData={dataSourceInitialValues}
          initialRowValues={readInitialTableRow(
            dataSourceInitialValues?.[field.fieldKey],
            row.index,
          )}
          // Keyed by the ephemeral row id, so a cell's DataSource state follows
          // its row rather than its position (ADR 16 §3.9).
          key={`${rowIds[row.index] ?? row.index}-${column.fieldKey}`}
          onChange={(cellValue): void =>
            handleCellChange(row.index, column.fieldKey, cellValue)
          }
          onDataSourceStateChange={onDataSourceStateChange}
          optionSnapshots={optionSnapshots}
          path={readFormTableCellPath(
            field.fieldKey,
            row.index,
            column.fieldKey,
          )}
          readonly={readonly || !isColumnEditable(column.fieldKey)}
          rowValues={rows[row.index] ?? {}}
          schema={schema}
          uiSchema={uiSchema}
        />
      ),
      title: column.label || column.fieldKey,
    }),
  );
  const actions: TableActions<FormTableRowRecord> | undefined =
    readonly || rowsLocked
      ? undefined
      : {
          render: (
            row,
          ): ReturnType<TableActions<FormTableRowRecord>['render']> => [
            {
              disabled: (): boolean => rows.length <= bounds.minRows,
              icon: TrashIcon,
              iconType: 'icon-only',
              name: '刪除此列',
              onClick: (): void => handleRemoveRow(row.index),
              variant: 'destructive-ghost',
            },
          ],
          fixed: 'end',
          width: 56,
        };

  return (
    <div style={TABLE_FIELD_STYLE}>
      {/*
        Mezzanine `Table` scrolls horizontally inside its own scroller once its
        columns' `minWidth` floors outgrow the box. It must own that scroller:
        the row actions are pinned with `fixed: 'end'`, and a pinned column
        only sticks to the Table's scroller, never to a wrapper around it.
      */}
      <Table
        {...(actions ? { actions } : {})}
        columns={columns}
        dataSource={[...dataSource]}
        // Cells carry form controls rather than text, so the row height
        // comes from the roomy container token, not the compact default.
        rowHeightPreset="roomy"
        showHeader
        size="sub"
      />
      {readonly || rowsLocked ? null : (
        <div style={TABLE_FIELD_ACTIONS_STYLE}>
          <Button
            disabled={rows.length >= bounds.maxRows}
            icon={PlusIcon}
            iconType="leading"
            onClick={handleAddRow}
            size="sub"
            type="button"
            variant="base-secondary"
          >
            {field.addRowLabel || '新增一列'}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The summary columns a table opts into master-detail display with, in the
 * order `masterDetail.summaryColumnKeys` lists them. `null` means the table
 * renders as the plain grid: no `masterDetail`, or none of its keys names a
 * column (the schema lint refuses that, so it only guards older or hand-made
 * schemas).
 */
function readTableSummaryColumns(
  field: TableFieldDefinition,
): readonly TableColumnDefinition[] | null {
  const summaryColumnKeys = field.masterDetail?.summaryColumnKeys;

  if (!Array.isArray(summaryColumnKeys)) {
    return null;
  }

  const columns = [...new Set(summaryColumnKeys)].flatMap(
    (columnKey): readonly TableColumnDefinition[] =>
      field.columns.filter((column) => column.fieldKey === columnKey),
  );

  return columns.length > 0 ? columns : null;
}

const MASTER_DETAIL_LIST_MAX_HEIGHT = 400;

const MASTER_DETAIL_EDITOR_STYLE: CSSProperties = {
  border: '1px solid var(--mzn-color-border-neutral-faint)',
  borderRadius: 8,
  display: 'grid',
  gap: 12,
  minWidth: 0,
  padding: 12,
};

const MASTER_DETAIL_EDITOR_HIDDEN_STYLE: CSSProperties = {
  display: 'none',
};

const MASTER_DETAIL_EDITOR_GRID_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  minWidth: 0,
};

const MASTER_DETAIL_EDITOR_NARROW_GRID_STYLE: CSSProperties = {
  ...MASTER_DETAIL_EDITOR_GRID_STYLE,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

const MASTER_DETAIL_SUMMARY_CELL_STYLE: CSSProperties = {
  display: 'grid',
  gap: 2,
  minWidth: 0,
  overflowWrap: 'anywhere',
  // A long-text column keeps its line breaks in the row list.
  whiteSpace: 'pre-line',
};

/**
 * A click on the row list picks the row, unless it lands on something that
 * acts on its own: a button (row actions), a link, or an input the viewer can
 * type in (the selection radio included — it has its own handler).
 */
function isRowPickIgnored(target: Element): boolean {
  if (target.closest('button, a, textarea, select') !== null) {
    return true;
  }

  const input = target.closest('input');

  return input !== null && !input.readOnly && !input.disabled;
}

/**
 * A table with `masterDetail`: the row list below shows the summary columns
 * only, and an editor above shows every column of the picked row. Display is
 * all that changes — the value, the per-cell paths and errors, the DataSource
 * state and the row rules (`minRows`, `maxRows`, `tableAccess`) are the plain
 * table's.
 *
 * Every row's editor stays mounted and only the picked one is shown. A cell
 * reports its DataSource state while mounted and clears it on unmount (so a
 * deleted row stops blocking the submit); mounting only the picked row would
 * clear a row's INVALID state the moment another row is picked.
 */
function FormTableMasterDetailField({
  dataSourceContext,
  dataSourceInitialValues,
  errors,
  field,
  narrow,
  onChange,
  onDataSourceStateChange,
  optionSnapshots,
  readonly,
  schema,
  summaryColumns,
  tableAccess,
  uiSchema,
  value,
  values,
}: {
  readonly dataSourceContext?: FormRendererDataSourceContext;
  readonly dataSourceInitialValues?: FormRendererValues;
  readonly errors: Readonly<Record<string, string>>;
  readonly field: TableFieldDefinition;
  readonly narrow: boolean;
  readonly onChange: (
    fieldKey: string,
    value: FormFieldValue | undefined,
  ) => void;
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: Pick<
      FormDataSourceFieldState,
      'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
    >,
  ) => void;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly readonly: boolean;
  readonly schema: FormDefinitionSchema;
  readonly summaryColumns: readonly TableColumnDefinition[];
  readonly tableAccess?: FormRendererTableAccess;
  readonly uiSchema: FormUiSchema;
  readonly value: FormFieldValue | undefined;
  readonly values: FormRendererValues;
}): ReactElement {
  const rows = readFormTableRows(value);
  const bounds = readFormTableRowBounds(field);
  const rowsLocked = tableAccess?.lockRows === true;
  const isColumnEditable = (columnKey: string): boolean =>
    tableAccess === undefined ||
    tableAccess.editableColumns.includes(columnKey);
  const rowIdSequenceRef = useRef(0);
  const [rowIds, setRowIds] = useState<readonly string[]>(() =>
    rows.map((): string => createRowId(rowIdSequenceRef)),
  );
  const [pickedRowId, setPickedRowId] = useState<string | null>(null);
  const [cellOptions, setCellOptions] = useState<
    Readonly<Record<string, readonly FormFieldOption[]>>
  >({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const scrollToRowIdRef = useRef<string | null>(null);

  // Same rule as the plain table: re-mint ids only when the value changes
  // from outside. The pick then no longer matches and falls back to row 1.
  useEffect((): void => {
    if (rowIds.length === rows.length) {
      return;
    }

    setRowIds(rows.map((): string => createRowId(rowIdSequenceRef)));
  }, [rowIds.length, rows.length]);

  const pickedIndex = readPickedRowIndex(rowIds, pickedRowId, rows.length);
  const rowHasError = (rowIndex: number): boolean =>
    field.columns.some((column) =>
      Object.prototype.hasOwnProperty.call(
        errors,
        readFormTableCellPath(field.fieldKey, rowIndex, column.fieldKey),
      ),
    );
  const errorRowIndexes = rows
    .map((_, rowIndex) => rowIndex)
    .filter((rowIndex) => rowHasError(rowIndex));
  const errorRowSignature = errorRowIndexes.join(',');

  // When a submit marks rows with errors and the picked row is not one of
  // them, show the first row that has one — once per change in which rows
  // have errors, so picking another row afterwards is not undone. The pick
  // waits for the row ids to match the rows: a host that replaces the value
  // and the errors together re-mints the ids in this same commit.
  const errorPickPendingRef = useRef(false);

  useEffect((): void => {
    errorPickPendingRef.current = true;
  }, [errorRowSignature]);

  useEffect((): void => {
    if (!errorPickPendingRef.current || rowIds.length !== rows.length) {
      return;
    }

    errorPickPendingRef.current = false;

    const firstErrorRowIndex = errorRowIndexes[0];

    if (
      firstErrorRowIndex === undefined ||
      errorRowIndexes.includes(pickedIndex)
    ) {
      return;
    }

    setPickedRowId(rowIds[firstErrorRowIndex] ?? null);
  }, [errorRowSignature, rowIds]);

  // Bring a newly added row into view inside the list's own scroller.
  useEffect((): void => {
    const rowId = scrollToRowIdRef.current;

    if (rowId === null) {
      return;
    }

    scrollToRowIdRef.current = null;
    listRef.current
      ?.querySelector(`[data-row-key="${rowId}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [rowIds]);

  function commitRows(nextRows: readonly FormTableRowValue[]): void {
    onChange(field.fieldKey, nextRows);
  }

  function handleAddRow(): void {
    const rowId = createRowId(rowIdSequenceRef);

    scrollToRowIdRef.current = rowId;
    setRowIds([...rowIds, rowId]);
    setPickedRowId(rowId);
    commitRows([...rows, createFormTableRow(field.columns)]);
  }

  function handleRemoveRow(rowIndex: number): void {
    if (rowIndex === pickedIndex) {
      setPickedRowId(rowIds[rowIndex + 1] ?? rowIds[rowIndex - 1] ?? null);
    }

    setRowIds(rowIds.filter((_, index) => index !== rowIndex));
    // Options are kept by cell path, and every row after the removed one
    // moves up a path. Shift them in the same update, so the row list never
    // names a moved row's value from the options of the row it replaced.
    setCellOptions((current) =>
      Object.fromEntries(
        rows.slice(0, -1).flatMap((_, index) =>
          field.columns.flatMap(
            (column): readonly [string, readonly FormFieldOption[]][] => {
              const options =
                current[
                  readFormTableCellPath(
                    field.fieldKey,
                    index < rowIndex ? index : index + 1,
                    column.fieldKey,
                  )
                ];

              return options === undefined
                ? []
                : [
                    [
                      readFormTableCellPath(
                        field.fieldKey,
                        index,
                        column.fieldKey,
                      ),
                      options,
                    ],
                  ];
            },
          ),
        ),
      ),
    );
    commitRows(rows.filter((_, index) => index !== rowIndex));
  }

  function handleCellChange(
    rowIndex: number,
    columnKey: string,
    cellValue: FormFieldValue | undefined,
  ): void {
    commitRows(
      rows.map((row, index) =>
        index === rowIndex ? readNextTableRow(row, columnKey, cellValue) : row,
      ),
    );
  }

  function handlePickRow(rowId: string | undefined | null): void {
    if (rowId && rowIds.includes(rowId)) {
      setPickedRowId(rowId);
    }
  }

  function handleListClick(event: MouseEvent<HTMLDivElement>): void {
    const target = event.target instanceof Element ? event.target : null;

    if (target === null || isRowPickIgnored(target)) {
      return;
    }

    handlePickRow(
      target.closest('[data-row-key]')?.getAttribute('data-row-key'),
    );
  }

  const handleOptionsChange = useCallback(
    (path: string, options: readonly FormFieldOption[]): void => {
      setCellOptions((current) => ({ ...current, [path]: options }));
    },
    [],
  );

  const dataSource: readonly FormTableRowRecord[] = rows.map((row, index) => ({
    ...row,
    index,
    key: rowIds[index] ?? `row-${index}`,
  }));
  const columns: TableColumn<FormTableRowRecord>[] = summaryColumns.map(
    (column, columnIndex) => ({
      key: column.fieldKey,
      minWidth: readTableColumnMinWidth(column),
      render: (row): ReactElement => {
        const path = readFormTableCellPath(
          field.fieldKey,
          row.index,
          column.fieldKey,
        );

        return (
          <div
            data-form-table-summary-cell={path}
            style={MASTER_DETAIL_SUMMARY_CELL_STYLE}
          >
            <Typography variant="body">
              {readTableCellDisplayText(
                column,
                readTableCellValue(rows[row.index], column.fieldKey),
                // The options the editor cell reported (they already include
                // its snapshot), then the snapshot itself for a cell that has
                // not reported yet.
                [
                  ...(cellOptions[path] ?? []),
                  ...(optionSnapshots?.[path]?.options ?? []),
                ],
              )}
            </Typography>
            {columnIndex === 0 && rowHasError(row.index) ? (
              <Typography color="text-error" variant="caption">
                此列有錯
              </Typography>
            ) : null}
          </div>
        );
      },
      title: column.label || column.fieldKey,
    }),
  );
  const actions: TableActions<FormTableRowRecord> | undefined =
    readonly || rowsLocked
      ? undefined
      : {
          render: (
            row,
          ): ReturnType<TableActions<FormTableRowRecord>['render']> => [
            {
              disabled: (): boolean => rows.length <= bounds.minRows,
              icon: TrashIcon,
              iconType: 'icon-only',
              name: '刪除此列',
              onClick: (): void => handleRemoveRow(row.index),
              variant: 'destructive-ghost',
            },
          ],
          fixed: 'end',
          width: 56,
        };

  return (
    <div
      data-form-table-master-detail={field.fieldKey}
      style={TABLE_FIELD_STYLE}
    >
      {rows.map((row, rowIndex) => {
        const rowId = rowIds[rowIndex] ?? `row-${rowIndex}`;

        return (
          <div
            data-form-table-row-editor={String(rowIndex)}
            hidden={rowIndex !== pickedIndex}
            key={rowId}
            // `hidden` alone is not enough: the inline `display: grid` of a
            // shown editor would override the user-agent `[hidden]` rule.
            style={
              rowIndex === pickedIndex
                ? MASTER_DETAIL_EDITOR_STYLE
                : MASTER_DETAIL_EDITOR_HIDDEN_STYLE
            }
          >
            <Typography variant="h3">第 {rowIndex + 1} 列</Typography>
            <div
              style={
                narrow
                  ? MASTER_DETAIL_EDITOR_NARROW_GRID_STYLE
                  : MASTER_DETAIL_EDITOR_GRID_STYLE
              }
            >
              {field.columns.map((column) => {
                const path = readFormTableCellPath(
                  field.fieldKey,
                  rowIndex,
                  column.fieldKey,
                );

                return (
                  <BPMFormField
                    key={`${rowId}-${column.fieldKey}`}
                    label={column.label || column.fieldKey}
                    layout={FormFieldLayout.VERTICAL}
                    name={path}
                    required={column.required}
                  >
                    <FormTableCell
                      column={column}
                      dataSourceContext={dataSourceContext}
                      error={errors[path] ?? null}
                      fieldPath={`${field.fieldKey}.${column.fieldKey}`}
                      formData={values}
                      initialFormData={dataSourceInitialValues}
                      initialRowValues={readInitialTableRow(
                        dataSourceInitialValues?.[field.fieldKey],
                        rowIndex,
                      )}
                      onChange={(cellValue): void =>
                        handleCellChange(rowIndex, column.fieldKey, cellValue)
                      }
                      onDataSourceStateChange={onDataSourceStateChange}
                      onOptionsChange={handleOptionsChange}
                      optionSnapshots={optionSnapshots}
                      path={path}
                      readonly={readonly || !isColumnEditable(column.fieldKey)}
                      rowValues={row}
                      schema={schema}
                      uiSchema={uiSchema}
                    />
                  </BPMFormField>
                );
              })}
            </div>
          </div>
        );
      })}
      {/* The click handler sits on a wrapper: Mezzanine `Table` has no row
          click prop, and its rows carry `data-row-key`. */}
      <div onClick={handleListClick} ref={listRef}>
        <Table
          {...(actions ? { actions } : {})}
          columns={columns}
          dataSource={[...dataSource]}
          rowSelection={{
            mode: 'radio',
            onChange: (rowKey): void => handlePickRow(rowKey),
            selectedRowKey: pickedIndex >= 0 ? rowIds[pickedIndex] : undefined,
          }}
          scroll={{ y: MASTER_DETAIL_LIST_MAX_HEIGHT }}
          showHeader
          size="sub"
        />
      </div>
      {readonly || rowsLocked ? null : (
        <div style={TABLE_FIELD_ACTIONS_STYLE}>
          <Button
            disabled={rows.length >= bounds.maxRows}
            icon={PlusIcon}
            iconType="leading"
            onClick={handleAddRow}
            size="sub"
            type="button"
            variant="base-secondary"
          >
            {field.addRowLabel || '新增一列'}
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The picked row's index: the picked id while it is still a row, otherwise
 * the first row; -1 when there are no rows.
 */
function readPickedRowIndex(
  rowIds: readonly string[],
  pickedRowId: string | null,
  rowCount: number,
): number {
  if (rowCount === 0) {
    return -1;
  }

  const index = pickedRowId === null ? -1 : rowIds.indexOf(pickedRowId);

  return index >= 0 && index < rowCount ? index : 0;
}

/**
 * A cell's value as plain text for the row list: option labels for a select
 * or autocomplete, 是／否 for a boolean, local date and time for a datetime
 * (as its picker shows it), digit grouping for a number or money.
 * A DataSource value is labelled from the options its editor cell has loaded
 * or from its saved snapshot; without either it shows the stored value.
 */
function readTableCellDisplayText(
  column: TableColumnDefinition,
  value: FormFieldValue | undefined,
  dataSourceOptions: readonly FormFieldOption[],
): string {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  if (column.type === 'boolean') {
    return value === true ? '是' : '否';
  }

  if (column.type === 'select' || column.type === 'autocomplete') {
    const options = isFormStaticOptionFieldDefinition(column)
      ? column.options
      : dataSourceOptions;
    const selectedValues = Array.isArray(value)
      ? value.map(String)
      : [String(value)];

    return selectedValues
      .map(
        (selectedValue) =>
          options.find((option) => option.value === selectedValue)?.label ??
          selectedValue,
      )
      .join('、');
  }

  if (column.type === 'datetime' && typeof value === 'string') {
    return formatLocalDateTime(value);
  }

  // Grouped as the instance summaries group a table's totals.
  if (
    (column.type === 'number' || column.type === 'money') &&
    typeof value === 'number' &&
    Number.isFinite(value)
  ) {
    // Every stored decimal is kept: the default would round to three.
    return value.toLocaleString('zh-TW', { maximumFractionDigits: 20 });
  }

  return String(value);
}

function formatLocalDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const pad = (part: number): string => String(part).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function FormTableCell({
  column,
  dataSourceContext,
  error,
  fieldPath,
  formData,
  initialFormData,
  initialRowValues,
  onChange,
  onDataSourceStateChange,
  onOptionsChange,
  optionSnapshots,
  path,
  readonly,
  rowValues,
  schema,
  uiSchema,
}: {
  readonly column: TableColumnDefinition;
  readonly dataSourceContext?: FormRendererDataSourceContext;
  readonly error: string | null;
  readonly fieldPath: string;
  readonly formData: FormRendererValues;
  readonly initialFormData?: FormRendererValues;
  readonly initialRowValues?: FormTableRowValue;
  readonly onChange: (value: FormFieldValue | undefined) => void;
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: Pick<
      FormDataSourceFieldState,
      'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
    >,
  ) => void;
  /**
   * Hears the options a DataSource cell has loaded, so another view of the
   * same cell (the master-detail row list) can label its value without a
   * query of its own. Only DataSource columns report.
   */
  readonly onOptionsChange?: (
    path: string,
    options: readonly FormFieldOption[],
  ) => void;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly path: string;
  readonly readonly: boolean;
  readonly rowValues: FormTableRowValue;
  readonly schema: FormDefinitionSchema;
  readonly uiSchema: FormUiSchema;
}): ReactElement {
  const value = readTableCellValue(rowValues, column.fieldKey);
  const dataSourceState = useFormDataSourceField({
    context: dataSourceContext,
    field: column,
    fieldPath,
    formData,
    initialFormData,
    initialValue: initialRowValues
      ? readTableCellValue(initialRowValues, column.fieldKey)
      : undefined,
    optionSnapshots,
    readonly,
    row: {
      initialValues: initialRowValues,
      values: rowValues,
    },
    schema,
    snapshotKey: path,
    uiSchema,
  });
  const statusMessage = readFormDataSourceFieldStatusMessage(dataSourceState);
  const stateSignature = JSON.stringify({
    hasValue: dataSourceState.hasValue,
    invalidValues: dataSourceState.invalidValues,
    selectionExpired: dataSourceState.selectionExpired === true,
    status: dataSourceState.status,
  });

  useEffect((): (() => void) | void => {
    if (!isFormDataSourceFieldDefinition(column)) {
      return;
    }

    onDataSourceStateChange?.(path, {
      hasValue: dataSourceState.hasValue,
      invalidValues: dataSourceState.invalidValues,
      selectionExpired: dataSourceState.selectionExpired === true,
      status: dataSourceState.status,
    });

    // A deleted row must stop blocking the submit it can no longer be fixed in.
    return (): void => {
      onDataSourceStateChange?.(path, {
        hasValue: false,
        invalidValues: [],
        status: 'IDLE',
      });
    };
  }, [onDataSourceStateChange, path, stateSignature]);

  const reportsOptions =
    onOptionsChange !== undefined && isFormDataSourceFieldDefinition(column);
  // Only serialised when someone listens: the plain table passes no
  // `onOptionsChange` and should not pay for it on every render.
  const optionsSignature = reportsOptions
    ? JSON.stringify(dataSourceState.options)
    : '';

  useEffect((): void => {
    if (!reportsOptions || !onOptionsChange) {
      return;
    }

    onOptionsChange(path, dataSourceState.options);
  }, [onOptionsChange, optionsSignature, path]);

  return (
    <div data-form-field-key={path} style={TABLE_CELL_STYLE}>
      {renderControl(
        column,
        value,
        readonly,
        (_columnKey, nextValue): void => onChange(nextValue),
        undefined,
        dataSourceContext,
        dataSourceState,
        'sub',
      )}
      {error ? (
        <Typography color="text-error" variant="caption">
          {error}
        </Typography>
      ) : null}
      {statusMessage ? (
        <div style={DATA_SOURCE_FEEDBACK_STYLE}>
          <Typography
            color={
              dataSourceState.status === 'INVALID' ||
              dataSourceState.status === 'UNAVAILABLE'
                ? 'text-error'
                : 'text-neutral'
            }
            variant="caption"
          >
            {statusMessage}
          </Typography>
          {dataSourceState.status === 'UNAVAILABLE' &&
          dataSourceState.canRetry ? (
            <Button
              onClick={dataSourceState.retry}
              size="sub"
              type="button"
              variant="base-ghost"
            >
              重試
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The row as it was loaded, used to tell a returned case's stored values from
 * edits. Absent when the table itself is new.
 */
function readInitialTableRow(
  value: FormFieldValue | undefined,
  rowIndex: number,
): FormTableRowValue | undefined {
  return readFormTableRows(value)[rowIndex];
}

function createRowId(sequenceRef: { current: number }): string {
  sequenceRef.current += 1;

  return `table-row-${sequenceRef.current}`;
}

/**
 * Clearing a cell removes the key instead of storing `undefined`: the row is
 * serialised to JSON, where `undefined` would vanish anyway, and an absent key
 * is what an untouched cell looks like.
 */
function readNextTableRow(
  row: FormTableRowValue,
  columnKey: string,
  value: FormFieldValue | undefined,
): FormTableRowValue {
  if (typeof value === 'undefined' || !isFormTableCellValue(value)) {
    return Object.fromEntries(
      Object.entries(row).filter(([key]) => key !== columnKey),
    );
  }

  return { ...row, [columnKey]: value };
}

function readTableCellValue(
  row: FormTableRowValue | undefined,
  columnKey: string,
): FormFieldValue | undefined {
  if (!row || !Object.prototype.hasOwnProperty.call(row, columnKey)) {
    return undefined;
  }

  return row[columnKey];
}

function renderControl(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  readonly: boolean,
  onChange: (fieldKey: string, value: FormFieldValue | undefined) => void,
  fileUpload: FormRendererFileUpload | undefined,
  dataSourceContext: FormRendererDataSourceContext | undefined,
  dataSourceState: FormDataSourceFieldState,
  size: ControlSize = 'main',
): ReactElement {
  if (isFormDataSourceFieldDefinition(field)) {
    return renderDynamicOptionControl(
      field,
      value,
      readonly,
      onChange,
      dataSourceContext,
      dataSourceState,
      size,
    );
  }

  return renderStaticControl(
    field,
    value,
    readonly,
    onChange,
    fileUpload,
    size,
  );
}

/**
 * Every control that does not depend on a DataSource. Split out of
 * {@link renderControl} so a table cell can reuse the same controls without
 * carrying a field-level DataSource state it has no use for (ADR 16 §3.9).
 */
function renderStaticControl(
  field: FormFieldDefinition,
  value: FormFieldValue | undefined,
  readonly: boolean,
  onChange: (fieldKey: string, value: FormFieldValue | undefined) => void,
  fileUpload: FormRendererFileUpload | undefined,
  size: ControlSize = 'main',
): ReactElement {
  const link =
    readonly &&
    (field.type === 'text' || field.type === 'textarea') &&
    field.displayAs === 'link'
      ? resolveFormFieldLink(value)
      : null;

  // Only a safe href becomes an anchor; anything else falls through to the
  // ordinary read-only control, i.e. plain text.
  if (link) {
    return (
      // Typography types its props as a paragraph's, so it cannot take `href`;
      // it supplies the brand colour and the anchor inherits it.
      <Typography color="text-brand" component="span" variant="body">
        <a
          href={link.href}
          style={FORM_LINK_STYLE}
          {...(link.external
            ? {
                // The cue lives in attributes, not in a child node, so
                // selecting or copying the link yields just the URL.
                'aria-label': `${link.href}${EXTERNAL_LINK_CUE}`,
                rel: 'noopener noreferrer',
                target: '_blank',
                title: EXTERNAL_LINK_TITLE,
              }
            : {})}
        >
          {link.href}
        </a>
      </Typography>
    );
  }

  // A native `<input>` drops line breaks from its value, so a read-only text
  // value that carries one (a host may write several lines into a text field)
  // would show its lines run together. Only that case swaps to the read-only
  // multi-line box the `textarea` branch uses; single-line values and every
  // editable text field keep the ordinary `<Input>`.
  if (readonly && field.type === 'text') {
    const text = readStringValue(value);

    if (LINE_BREAK_PATTERN.test(text)) {
      return (
        <Textarea
          readOnly
          ref={applyFullWidthTextareaHost}
          rows={Math.min(
            text.split(LINE_BREAK_PATTERN).length,
            READONLY_TEXT_MAX_ROWS,
          )}
          style={TEXTAREA_STYLE}
          value={text}
        />
      );
    }
  }

  if (field.type === 'textarea') {
    return (
      <Textarea
        onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
          onChange(field.fieldKey, event.target.value)
        }
        placeholder={readControlPlaceholder(field, readonly, '請輸入多行文字')}
        readOnly={readonly}
        ref={applyFullWidthTextareaHost}
        rows={
          readonly && size === 'sub'
            ? readReadonlyCellRows(readStringValue(value))
            : LONG_TEXT_ROWS
        }
        style={TEXTAREA_STYLE}
        value={readStringValue(value)}
      />
    );
  }

  if (field.type === 'boolean') {
    return (
      <Toggle
        checked={value === true}
        disabled={readonly}
        label="啟用"
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(field.fieldKey, event.target.checked)
        }
        size={size}
      />
    );
  }

  if (isFormStaticOptionFieldDefinition(field) && field.type === 'checkbox') {
    const options = field.options.map(readFieldOptionAsSelectOption);

    return (
      <Select
        menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
        mode="multiple"
        onChange={(options): void =>
          onChange(
            field.fieldKey,
            options?.length ? options.map((option) => option.id) : undefined,
          )
        }
        options={options}
        placeholder={readControlPlaceholder(
          field,
          readonly,
          '請選擇一或多個選項',
        )}
        readOnly={readonly}
        size={size}
        value={options.filter((option) =>
          readStringArrayValue(value).includes(option.id),
        )}
      />
    );
  }

  if (isFormStaticOptionFieldDefinition(field)) {
    const options = field.options.map(readFieldOptionAsSelectOption);

    return (
      <Select
        menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
        onChange={(option): void =>
          onChange(field.fieldKey, option?.id ?? undefined)
        }
        options={options}
        placeholder={readControlPlaceholder(field, readonly, '請選擇')}
        readOnly={readonly}
        size={size}
        value={readSelectOption(options, readStringValue(value))}
      />
    );
  }

  if (field.type === 'member') {
    return (
      <MemberFieldControl
        multiple={field.multiple === true}
        name={field.fieldKey}
        onChange={(nextValue): void => onChange(field.fieldKey, nextValue)}
        placeholder={readControlPlaceholder(field, readonly, undefined)}
        readonly={readonly}
        selectableMembers={field.selectableMembers}
        size={size}
        value={value}
      />
    );
  }

  if (field.type === 'org_unit') {
    return (
      <OrgUnitFieldControl
        name={field.fieldKey}
        onChange={(nextValue): void => onChange(field.fieldKey, nextValue)}
        placeholder={readControlPlaceholder(
          field,
          readonly,
          readInputPlaceholder(field.type),
        )}
        readonly={readonly}
        size={size}
        value={value}
      />
    );
  }

  if (field.type === 'file_upload') {
    return (
      <FileUploadFieldControl
        attachments={fileUpload?.attachments}
        field={field}
        onChange={(nextValue): void => onChange(field.fieldKey, nextValue)}
        onDownloadAttachment={fileUpload?.onDownloadAttachment}
        onStateChange={(state): void =>
          fileUpload?.onStateChange?.(field.fieldKey, state)
        }
        onUploadAttachment={fileUpload?.onUploadAttachment}
        readonly={readonly}
        value={value}
      />
    );
  }

  if (field.type === 'date') {
    return (
      <DatePicker
        format="YYYY-MM-DD"
        fullWidth
        onChange={(nextValue): void =>
          onChange(field.fieldKey, formatDatePickerValue(nextValue))
        }
        placeholder={readControlPlaceholder(
          field,
          readonly,
          readInputPlaceholder(field.type),
        )}
        readOnly={readonly}
        value={readDatePickerValue(value)}
      />
    );
  }

  if (field.type === 'datetime') {
    return (
      <DateTimePicker
        formatDate="YYYY-MM-DD"
        formatTime="HH:mm"
        fullWidth
        hideSecond
        onChange={(nextValue): void =>
          onChange(field.fieldKey, formatDateTimePickerValue(nextValue))
        }
        placeholderLeft={readonly ? READONLY_EMPTY_PLACEHOLDER : '選擇日期'}
        placeholderRight={readonly ? READONLY_EMPTY_PLACEHOLDER : '選擇時間'}
        readOnly={readonly}
        value={readDatePickerValue(value)}
      />
    );
  }

  if (field.type === 'number' || field.type === 'money') {
    return (
      <Input
        fullWidth
        max={field.maximum}
        min={field.minimum}
        size={size}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(
            field.fieldKey,
            clampOptionalNumber(parseOptionalNumberInput(event.target.value), {
              max: field.maximum,
              min: field.minimum,
            }),
          )
        }
        placeholder={readControlPlaceholder(
          field,
          readonly,
          readInputPlaceholder(field.type),
        )}
        {...(readonly ? { readonly: true as const } : {})}
        showSpinner
        value={readNumberInputValue(value)}
        variant="measure"
      />
    );
  }

  return (
    <Input
      fullWidth
      onChange={(event: ChangeEvent<HTMLInputElement>): void =>
        onChange(field.fieldKey, event.target.value)
      }
      placeholder={readControlPlaceholder(
        field,
        readonly,
        readInputPlaceholder(field.type),
      )}
      {...(readonly ? { readonly: true as const } : {})}
      size={size}
      value={readStringValue(value)}
      variant="base"
    />
  );
}

function renderDynamicOptionControl(
  field: FormDataSourceOptionFieldDefinition,
  value: FormFieldValue | undefined,
  readonly: boolean,
  onChange: (fieldKey: string, value: FormFieldValue | undefined) => void,
  dataSourceContext: FormRendererDataSourceContext | undefined,
  dataSourceState: FormDataSourceFieldState,
  size: ControlSize = 'main',
): ReactElement {
  const selectedFieldOptions = readSelectedFormDataSourceOptions(
    value,
    dataSourceState.options,
  );

  if (
    readonly &&
    selectedFieldOptions.some(
      (option) => resolveFormFieldLink(option.href) !== null,
    )
  ) {
    return <LinkedOptions options={selectedFieldOptions} />;
  }

  const options = dataSourceState.options.map(readFieldOptionAsSelectOption);
  const selectedOptions = selectedFieldOptions.map(
    readFieldOptionAsSelectOption,
  );
  const loading = dataSourceState.status === 'LOADING';
  // An async AutoComplete clears its list while loading; keep the loaded
  // options visible while the next page comes in.
  const autoCompleteLoading = loading && !dataSourceState.loadingNextPage;
  const waitingForDependencies =
    dataSourceState.status === 'WAITING_FOR_DEPENDENCIES';
  const interactiveSearch = Boolean(dataSourceContext) && !readonly;
  const optionControlDisabled = readonly || waitingForDependencies;
  // AutoComplete alone has no pre-query gate — it only learns a dependency is
  // missing from the answer to a search the filler already typed. Disabling it
  // at that point strands that text in a locked input with no way to clear it,
  // so it stays editable and reports the wait through the status line instead.
  const autoCompleteDisabled = readonly;

  if (field.type === 'autocomplete') {
    if (readFormFieldSelectionMode(field) === 'multiple') {
      return (
        <AutoComplete
          asyncData={interactiveSearch}
          clearSearchText
          disabled={autoCompleteDisabled}
          disabledOptionsFilter={interactiveSearch}
          globalPortal
          loading={autoCompleteLoading}
          menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
          mode="multiple"
          onChange={(nextOptions): void =>
            onChange(
              field.fieldKey,
              nextOptions.length
                ? nextOptions.map((option) => option.id)
                : undefined,
            )
          }
          onReachBottom={dataSourceState.onReachBottom}
          onSearch={interactiveSearch ? dataSourceState.onSearch : undefined}
          onVisibilityChange={(open: boolean): void => {
            if (open && interactiveSearch) {
              dataSourceState.onOpen();
            }
          }}
          options={options}
          placeholder={readControlPlaceholder(field, readonly, '請輸入或選擇')}
          readOnly={readonly}
          searchDebounceTime={300}
          size={size}
          value={selectedOptions}
        />
      );
    }

    return (
      <AutoComplete
        asyncData={interactiveSearch}
        clearSearchText
        disabled={autoCompleteDisabled}
        disabledOptionsFilter={interactiveSearch}
        globalPortal
        loading={autoCompleteLoading}
        menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
        mode="single"
        onChange={(nextOption): void =>
          onChange(field.fieldKey, nextOption?.id ?? undefined)
        }
        onReachBottom={dataSourceState.onReachBottom}
        onSearch={interactiveSearch ? dataSourceState.onSearch : undefined}
        onVisibilityChange={(open: boolean): void => {
          if (open && interactiveSearch) {
            dataSourceState.onOpen();
          }
        }}
        options={options}
        placeholder={readControlPlaceholder(field, readonly, '請輸入或選擇')}
        readOnly={readonly}
        searchDebounceTime={300}
        size={size}
        value={selectedOptions[0] ?? null}
      />
    );
  }

  if (field.type === 'radio') {
    return (
      <RadioGroup
        disabled={optionControlDisabled}
        name={field.fieldKey}
        onChange={(event): void =>
          onChange(field.fieldKey, event.target.value || undefined)
        }
        options={options}
        value={readStringValue(value)}
      />
    );
  }

  if (field.type === 'checkbox') {
    return (
      <CheckboxGroup
        disabled={optionControlDisabled}
        name={field.fieldKey}
        onChange={(event): void =>
          onChange(
            field.fieldKey,
            event.target.values.length ? event.target.values : undefined,
          )
        }
        options={options.map((option) => ({
          label: option.name,
          value: option.id,
        }))}
        value={[...readStringArrayValue(value)]}
      />
    );
  }

  if (readFormFieldSelectionMode(field) === 'multiple') {
    return (
      <Select
        disabled={optionControlDisabled}
        loading={loading}
        menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
        mode="multiple"
        onChange={(nextOptions): void =>
          onChange(
            field.fieldKey,
            nextOptions.length
              ? nextOptions.map((option) => option.id)
              : undefined,
          )
        }
        onReachBottom={dataSourceState.onReachBottom}
        options={options}
        placeholder={readControlPlaceholder(
          field,
          readonly,
          '請選擇一或多個選項',
        )}
        readOnly={readonly}
        size={size}
        value={selectedOptions}
      />
    );
  }

  return (
    <Select
      disabled={optionControlDisabled}
      loading={loading}
      menuMaxHeight={FORM_CONTROL_MENU_MAX_HEIGHT}
      onChange={(nextOption): void =>
        onChange(field.fieldKey, nextOption?.id ?? undefined)
      }
      onReachBottom={dataSourceState.onReachBottom}
      options={options}
      placeholder={readControlPlaceholder(field, readonly, '請選擇')}
      readOnly={readonly}
      size={size}
      value={selectedOptions[0] ?? null}
    />
  );
}

function readFieldColumnSpan(
  field: FormFieldDefinition,
  uiSchema: FormUiSchema,
): number {
  const width =
    uiSchema.layout.find((item) => item.fieldKey === field.fieldKey)?.width ??
    'FULL';
  const spans: Readonly<Record<typeof width, number>> = {
    FULL: 12,
    HALF: 6,
    THIRD: 4,
  };

  return spans[width];
}

function readStringValue(value: FormFieldValue | undefined): string {
  return typeof value === 'string' ? value : '';
}

function readNumberInputValue(value: FormFieldValue | undefined): string {
  return typeof value === 'number' ? String(value) : '';
}

/**
 * The placeholder a field's control shows: the field's own, else `fallback`.
 * A read-only control shows `READONLY_EMPTY_PLACEHOLDER` instead, even when
 * the field has a placeholder of its own: the hint asks for input the reader
 * cannot give, and on a printed case an empty field would read 請輸入文字.
 */
function readControlPlaceholder(
  field: { readonly placeholder?: string },
  readonly: boolean,
  fallback: string | undefined,
): string | undefined {
  if (readonly) {
    return READONLY_EMPTY_PLACEHOLDER;
  }

  return field.placeholder ?? fallback;
}

function readInputPlaceholder(type: FormFieldDefinition['type']): string {
  const placeholders: Readonly<Record<FormFieldDefinition['type'], string>> = {
    boolean: '',
    autocomplete: '請輸入或選擇',
    checkbox: '請選擇一或多個選項',
    date: '請選擇日期',
    datetime: '請選擇日期與時間',
    file_upload: '請上傳附件',
    member: '搜尋姓名或信箱',
    money: '請輸入金額',
    number: '請輸入數字',
    org_unit: '搜尋組織名稱',
    radio: '請選擇一個選項',
    select: '請選擇一個選項',
    static_text: '',
    table: '',
    text: '請輸入文字',
    textarea: '請輸入多行文字',
  };

  return placeholders[type];
}

export { FormRenderer as FormRendererView };
