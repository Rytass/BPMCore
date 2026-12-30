import {
  BPM_FIT_DRAWER_CLASS_NAME,
  useCompactViewport,
} from '../../../../lib/responsive';
import {
  useMemo,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react';
import {
  Badge,
  Button,
  Checkbox,
  Dropdown,
  InlineMessage,
  Select,
  Table,
  Typography,
} from '@mezzanine-ui/react';
import Drawer from '@mezzanine-ui/react/Drawer';
import { InfoTip } from '../InfoTip';
import type { TableColumn } from '@mezzanine-ui/core/table';
import {
  FIELD_ACCESS_CHOICES,
  applyWorkflowCommand,
  isFieldAccessEntryValid,
  readFieldAccessEntryForChoice,
  readFieldAccessMatrix,
  readNodeFieldAccess,
  updateFieldAccessColumnFill,
  type FieldAccessChoice,
  type FieldAccessEntry,
  type FieldAccessFill,
  type FieldAccessMatrix,
  type FieldAccessMatrixCell,
  type FieldAccessMatrixColumn,
  type FieldAccessMatrixEntry,
  type FieldAccessMatrixRow,
  type FieldAccessMatrixTableColumn,
} from '@rytass/bpm-core-shared';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type {
  UserTaskNode,
  WorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow';
import { readWorkflowLintMessage } from '@rytass/bpm-core-client/template';
import type { BPMLanguage } from '../../../../lib/language-provider';
import { AI_CHANGED_STYLE, AiChangedTag } from '../../../ai-changed-mark';
import {
  FIELD_ACCESS_CHOICE_LABELS,
  FIELD_ACCESS_COLUMN_FILL_LABELS,
  FIELD_ACCESS_EFFECTIVE_LABELS,
  FIELD_ACCESS_FILL_BLOCKER_LABELS,
  FIELD_ACCESS_HIDE_NOTE,
  FIELD_ACCESS_INLINE_FOOTNOTE,
  FIELD_ACCESS_INLINE_WARNING,
  readFieldAccessFieldTypeLabel,
  readFieldAccessStageLabel,
} from './field-access-copy';

export interface FieldAccessMatrixDrawerProps {
  readonly definition: WorkflowDefinition;
  /**
   * Phase 23 P4: per field key, the labels of the expressions that read it
   * (from `analyzeWorkflowExpressions`). Such a field cannot be renamed or
   * deleted while they do; the matrix marks it.
   */
  readonly expressionReferences?: ReadonlyMap<string, readonly string[]>;
  readonly formSchema: FormDefinitionSchema | null;
  readonly language: BPMLanguage;
  /**
   * Called with the whole matrix, only when it differs from `definition`.
   * Answers why it could not be applied, or `null` once it was.
   */
  readonly onApply: (
    entries: readonly FieldAccessMatrixEntry[],
  ) => string | null;
  readonly onClose: () => void;
  readonly open: boolean;
  /**
   * `drawer` (default): a wide Drawer with 套用／取消. `inline`: the same
   * matrix rendered in place (the workspace's 欄位權限 tab), always open;
   * `open` and `onClose` are then ignored. Inline has no 套用／還原 and no
   * 檢查 column: every change is sent through `onApply` at once, and the
   * checks are shown elsewhere (see `readFieldAccessMatrix`).
   */
  readonly presentation?: 'drawer' | 'inline';
  /**
   * Cells to show as a not-yet-applied preview (an assistant proposal): the
   * Select shows `choice` and a 預覽 badge marks the cell. Nothing is written.
   */
  readonly previewCells?: readonly FieldAccessPreviewCell[];
  /**
   * Cells the assistant's latest turn changed, as `nodeId\u0000fieldKey`:
   * outlined with an AI tag, like the flow canvas does for nodes.
   */
  readonly aiChangedCells?: ReadonlySet<string>;
}

export interface FieldAccessPreviewCell {
  readonly choice: FieldAccessChoice;
  readonly fieldKey: string;
  readonly nodeId: string;
}

/** The choices a whole stage column can be set to in one go. */
const INFO_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 4,
};

const COLUMN_BULK_CHOICES: readonly FieldAccessChoice[] = [
  'DEFAULT',
  'HIDE',
  'FILL_OPTIONAL',
  'FILL_REQUIRED',
];

const COLUMN_BULK_LABELS: Readonly<Partial<Record<FieldAccessChoice, string>>> =
  { DEFAULT: '可見' };

const INLINE_HEADING_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--mzn-spacing-gap-comfort)',
  justifyContent: 'space-between',
};

const HEADER_CELL_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
};

const TYPE_SUFFIX_STYLE: CSSProperties = {
  marginLeft: 'var(--mzn-spacing-gap-base)',
};

// A type literal, not the row interface: Table wants an index signature.
type MatrixTableRow = {
  readonly key: string;
  readonly row: FieldAccessMatrixRow;
  // Set on a sub-row: one table column under a field in column mode.
  readonly tableColumn?: FieldAccessMatrixTableColumn;
};

const COLUMN_FILL_CHOICES: readonly FieldAccessFill[] = [
  'NONE',
  'OPTIONAL',
  'REQUIRED',
];

const COLUMN_FILL_OPTIONS: readonly {
  readonly id: FieldAccessFill;
  readonly name: string;
}[] = COLUMN_FILL_CHOICES.map((fill) => ({
  id: fill,
  name: FIELD_ACCESS_COLUMN_FILL_LABELS[fill],
}));

const EMPTY_COLUMN_MESSAGE = '逐欄補填沒有選任何欄位，請至少選一欄或改回預設。';

const BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  // Keeps the wide table inside the drawer, scrolling in its own area,
  // instead of stretching the column past the drawer's edge.
  gridTemplateColumns: 'minmax(0, 1fr)',
  padding:
    'var(--mzn-spacing-padding-vertical-spacious) var(--mzn-spacing-padding-horizontal-spacious)',
};

const INLINE_BODY_STYLE: CSSProperties = {
  ...BODY_STYLE,
  padding: 0,
};

const INLINE_STYLE: CSSProperties = {
  display: 'grid',
  gap: 12,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 4,
};

const FIELD_CELL_STYLE: CSSProperties = {
  display: 'grid',
};

/**
 * Every user task's entries in definition order, unknown field keys included:
 * the matrix only has rows for the form's fields, and applying must not drop
 * an entry nobody was shown. An entry the publish lint rejects (a blank field
 * key) is left out, so applying clears it instead of being refused for it.
 */
function readDefinitionEntries(
  definition: WorkflowDefinition,
): readonly FieldAccessMatrixEntry[] {
  return definition.nodes
    .filter((node): node is UserTaskNode => node.type === 'userTask')
    .flatMap((node) =>
      readNodeFieldAccess(node)
        .filter(isFieldAccessEntryValid)
        .map((entry): FieldAccessMatrixEntry => ({
          ...entry,
          nodeId: node.id,
        })),
    );
}

/**
 * Puts `next` in the place of the node's entry for the field, so untouched
 * nodes keep their order; a new one goes last and `null` removes it.
 */
function setFieldAccessDraftEntry(
  entries: readonly FieldAccessMatrixEntry[],
  nodeId: string,
  fieldKey: string,
  next: FieldAccessMatrixEntry | null,
): readonly FieldAccessMatrixEntry[] {
  const index = entries.findIndex(
    (candidate) =>
      candidate.nodeId === nodeId && candidate.fieldKey === fieldKey,
  );

  if (index === -1) {
    return next === null ? entries : [...entries, next];
  }

  return entries.flatMap((candidate, candidateIndex) =>
    candidateIndex === index ? (next === null ? [] : [next]) : [candidate],
  );
}

/** Sets one cell of the draft; `DEFAULT` removes its entry. */
export function updateFieldAccessDraft(
  entries: readonly FieldAccessMatrixEntry[],
  nodeId: string,
  fieldKey: string,
  choice: FieldAccessChoice,
): readonly FieldAccessMatrixEntry[] {
  const entry = readFieldAccessEntryForChoice(fieldKey, choice);

  return setFieldAccessDraftEntry(
    entries,
    nodeId,
    fieldKey,
    entry === null ? null : { ...entry, nodeId },
  );
}

/** Sets one table column's fill in column mode; `NONE` takes that column out. */
export function updateFieldAccessColumnDraft(
  entries: readonly FieldAccessMatrixEntry[],
  nodeId: string,
  fieldKey: string,
  columnKey: string,
  fill: FieldAccessFill,
): readonly FieldAccessMatrixEntry[] {
  const current =
    entries.find(
      (candidate) =>
        candidate.nodeId === nodeId && candidate.fieldKey === fieldKey,
    ) ?? null;
  const next = updateFieldAccessColumnFill(current, fieldKey, columnKey, fill);

  return setFieldAccessDraftEntry(entries, nodeId, fieldKey, {
    ...next,
    nodeId,
  });
}

/**
 * Sets every row of one node to `choice`, skipping the rows whose cell cannot
 * take it (a file upload cannot be filled in, and so on).
 */
export function updateFieldAccessColumnChoice(
  entries: readonly FieldAccessMatrixEntry[],
  rows: readonly FieldAccessMatrixRow[],
  nodeId: string,
  choice: FieldAccessChoice,
): readonly FieldAccessMatrixEntry[] {
  return rows.reduce(
    (current, row) =>
      row.cells.some(
        (cell) =>
          cell.nodeId === nodeId && !cell.disabledChoices.includes(choice),
      )
        ? updateFieldAccessDraft(current, nodeId, row.fieldKey, choice)
        : current,
    entries,
  );
}

/** Sub-rows are shown only under a field whose cell is in column mode. */
function readMatrixTableRows(
  rows: readonly FieldAccessMatrixRow[],
): readonly MatrixTableRow[] {
  return rows.flatMap((row): readonly MatrixTableRow[] => [
    { key: row.fieldKey, row },
    ...(row.cells.some((cell) => cell.choice === 'COLUMNS')
      ? row.tableColumns.map((tableColumn): MatrixTableRow => ({
          key: `${row.fieldKey}::${tableColumn.columnKey}`,
          row,
          tableColumn,
        }))
      : []),
  ]);
}

/** A column-mode cell that ends up with no fillable column. */
function readRowHasEmptyColumnMode(row: FieldAccessMatrixRow): boolean {
  return row.cells.some(
    (cell) => cell.choice === 'COLUMNS' && cell.columnFills.length === 0,
  );
}

function readHasEmptyColumnEntry(
  entries: readonly FieldAccessMatrixEntry[],
): boolean {
  return entries.some(
    (entry) => entry.columns !== undefined && entry.columns.length === 0,
  );
}

function readEntryKey(entry: FieldAccessMatrixEntry): string {
  return `${entry.nodeId}\u0000${entry.fieldKey}`;
}

/**
 * The cells edited in the drawer (`draft` against `initial`), laid onto the
 * entries the flow holds now. An undo or an assistant edit made while the
 * drawer was open keeps every cell the drawer did not touch, and a node that
 * stopped being a user task meanwhile is dropped.
 */
export function rebaseFieldAccessDraft(
  current: readonly FieldAccessMatrixEntry[],
  initial: readonly FieldAccessMatrixEntry[],
  draft: readonly FieldAccessMatrixEntry[],
  userTaskIds: ReadonlySet<string>,
): readonly FieldAccessMatrixEntry[] {
  const initialByKey = new Map(
    initial.map((entry) => [readEntryKey(entry), entry] as const),
  );
  const draftByKey = new Map(
    draft.map((entry) => [readEntryKey(entry), entry] as const),
  );
  const edited = [...initial, ...draft].filter(
    (entry, index, all) =>
      all.findIndex(
        (candidate) => readEntryKey(candidate) === readEntryKey(entry),
      ) === index &&
      JSON.stringify(initialByKey.get(readEntryKey(entry))) !==
        JSON.stringify(draftByKey.get(readEntryKey(entry))),
  );

  return edited
    .reduce(
      (entries, entry) =>
        setFieldAccessDraftEntry(
          entries,
          entry.nodeId,
          entry.fieldKey,
          draftByKey.get(readEntryKey(entry)) ?? null,
        ),
      current,
    )
    .filter((entry) => userTaskIds.has(entry.nodeId));
}

function readUserTaskIds(definition: WorkflowDefinition): ReadonlySet<string> {
  return new Set(
    definition.nodes
      .filter((node) => node.type === 'userTask')
      .map((node) => node.id),
  );
}

/** A column-mode entry with no fillable column; the command rejects it. */
function readIsEmptyColumnEntry(entry: FieldAccessMatrixEntry): boolean {
  return entry.columns !== undefined && entry.columns.length === 0;
}

/**
 * The definition with the draft applied. The command rejects a zero-column
 * entry (publish must not store one), so the preview writes those entries onto
 * their nodes afterwards; the cell then stays in column mode while the draft is
 * open. `套用` still dispatches the full command and its checks.
 */
function readDraftDefinition(
  definition: WorkflowDefinition,
  formSchema: FormDefinitionSchema | null,
  entries: readonly FieldAccessMatrixEntry[],
): WorkflowDefinition {
  const applied = applyWorkflowCommand(
    {
      definition,
      editingEdgeId: null,
      formDefinitionVersionId: null,
      formSchema,
      initiatorPolicyCel: null,
      selectedEdgeIds: [],
      selectedNodeId: null,
    },
    {
      entries: entries.filter((entry) => !readIsEmptyColumnEntry(entry)),
      type: 'setFieldAccessMatrix',
    },
  ).state.definition;
  const emptyColumnEntries = entries.filter(readIsEmptyColumnEntry);

  return {
    ...applied,
    nodes: applied.nodes.map((node) => {
      const pending = emptyColumnEntries.filter(
        (entry) => entry.nodeId === node.id,
      );

      if (node.type !== 'userTask' || pending.length === 0) {
        return node;
      }

      const pendingFieldKeys = new Set(pending.map((entry) => entry.fieldKey));
      const kept = (node.data.fieldAccess ?? []).filter(
        (entry) => !pendingFieldKeys.has(entry.fieldKey),
      );
      const added = pending.map(
        ({ columns, display, fieldKey, fill }): FieldAccessEntry => ({
          columns,
          display,
          fieldKey,
          fill,
        }),
      );

      return {
        ...node,
        data: { ...node.data, fieldAccess: [...kept, ...added] },
      };
    }),
  };
}

/**
 * Whether every user task stores exactly what the matrix reads. An entry the
 * reader repairs or skips (an unknown `fill`, a blank or repeated field key)
 * reads like a valid one, so only a rewrite clears what blocks publishing.
 */
function isStoredAsRead(definition: WorkflowDefinition): boolean {
  return definition.nodes.every(
    (node) =>
      node.type !== 'userTask' ||
      node.data.fieldAccess === undefined ||
      readStoredEntriesKey(node.data.fieldAccess) ===
        readStoredEntriesKey(
          readDefinitionEntries({ ...definition, nodes: [node] }),
        ),
  );
}

// Key order and extra keys are not a difference worth rewriting.
function readStoredEntriesKey(value: unknown): string {
  return JSON.stringify(
    Array.isArray(value) ? value.map(readStoredEntryKey) : value,
  );
}

function readStoredEntryKey(entry: unknown): unknown {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    return entry;
  }

  const { display, fieldKey, fill, columns } = entry as {
    readonly display?: unknown;
    readonly fieldKey?: unknown;
    readonly fill?: unknown;
    readonly columns?: unknown;
  };

  return [display, fieldKey, fill, readStoredColumnsKey(columns)];
}

// Column mode is `columns` being present at all, so `[]` and absent differ.
function readStoredColumnsKey(columns: unknown): unknown {
  if (!Array.isArray(columns)) {
    return columns ?? null;
  }

  return columns.map((column: unknown) => readStoredColumnKey(column));
}

function readStoredColumnKey(column: unknown): unknown {
  if (typeof column !== 'object' || column === null) {
    return column;
  }

  const { columnKey, fill } = column as {
    readonly columnKey?: unknown;
    readonly fill?: unknown;
  };

  return [columnKey, fill];
}

function isSameEntries(
  left: readonly FieldAccessMatrixEntry[],
  right: readonly FieldAccessMatrixEntry[],
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * One opening of the drawer: the entries it opened with, the draft, and the
 * rows the filter keeps however they read now — the rows that had a setting
 * or an issue on opening, and every row edited since, so a row set back to
 * 預設 does not vanish under the cursor.
 */
interface MatrixSession {
  readonly draft: readonly FieldAccessMatrixEntry[];
  readonly initial: readonly FieldAccessMatrixEntry[];
  readonly pinnedFieldKeys: ReadonlySet<string>;
}

const EMPTY_MATRIX: FieldAccessMatrix = { columns: [], issues: [], rows: [] };

function readMatrixSession(
  definition: WorkflowDefinition,
  formSchema: FormDefinitionSchema | null,
): MatrixSession {
  const entries = readDefinitionEntries(definition);

  return {
    draft: entries,
    initial: entries,
    pinnedFieldKeys: new Set(
      readFieldAccessMatrix(definition, formSchema)
        .rows.filter(isRowRelevant)
        .map((row) => row.fieldKey),
    ),
  };
}

function isRowRelevant(row: FieldAccessMatrixRow): boolean {
  return (
    row.cells.some((cell) => cell.explicit !== null) ||
    row.issues.length > 0 ||
    row.notices.length > 0
  );
}

/**
 * The choices a cell offers. Mezzanine's Select has no per-option disabled
 * state, so a choice the field or node cannot take is left out — except the
 * one already chosen, which an old draft may hold and which has to stay
 * readable (its check column says why it blocks publishing).
 */
function readCellOptions(
  cell: FieldAccessMatrixCell,
  selected: FieldAccessChoice = cell.choice,
): readonly { readonly id: FieldAccessChoice; readonly name: string }[] {
  return FIELD_ACCESS_CHOICES.filter(
    (choice) =>
      choice === selected ||
      choice === cell.choice ||
      // An explicit 可見 is the same as the default, so it is not offered.
      (choice !== 'SHOW' && !cell.disabledChoices.includes(choice)),
  ).map((choice) => ({
    id: choice,
    name: FIELD_ACCESS_CHOICE_LABELS[choice],
  }));
}

function readApplicantText(
  row: FieldAccessMatrixRow,
  columns: readonly FieldAccessMatrixColumn[],
): string {
  if (row.applicant.effective === 'FILL') {
    return FIELD_ACCESS_EFFECTIVE_LABELS.FILL;
  }

  const stages = row.fillNodeIds
    .map((nodeId) => columns.find((column) => column.nodeId === nodeId))
    .filter((column): column is FieldAccessMatrixColumn => Boolean(column))
    .map(readFieldAccessStageLabel)
    .join('、');

  return `${FIELD_ACCESS_EFFECTIVE_LABELS.NOT_SHOWN}（${stages} 補填）`;
}

/**
 * The 欄位與關卡總覽 (ADR 20 §3.3): one row per form field, one column per
 * user task in flow order, edited as a draft and written in one
 * `setFieldAccessMatrix` on 套用. The checks are recomputed from the draft
 * with the publish lint's own rules, so a conflict shows before applying.
 */
export function FieldAccessMatrixDrawer({
  aiChangedCells,
  definition,
  expressionReferences,
  formSchema,
  language,
  onApply,
  onClose,
  open: openProp,
  presentation = 'drawer',
  previewCells,
}: FieldAccessMatrixDrawerProps): ReactElement {
  const compactViewport = useCompactViewport();
  const inline = presentation === 'inline';
  const open = inline || openProp;
  const [session, setSession] = useState<MatrixSession | null>(null);
  const [onlyRelevant, setOnlyRelevant] = useState(true);
  const [applyError, setApplyError] = useState<string | null>(null);

  // Started while rendering the opening, not in an effect, so the first frame
  // already shows the draft. Rebuilt on every opening: an undo or an
  // assistant edit made while the drawer was closed is what it starts from,
  // and edits behind an open drawer do not reset it.
  if (open && session === null) {
    const opened = readMatrixSession(definition, formSchema);

    setSession(opened);
    // With nothing set yet the filter would hide every field and the matrix
    // would open empty, so it starts collapsed only once something is set.
    setOnlyRelevant(opened.pinnedFieldKeys.size > 0);
    setApplyError(null);
  }

  if (!open && session !== null) {
    setSession(null);
  }

  // What 套用 would write: the drawer's edits over the flow as it is now.
  const entries = useMemo(
    () =>
      session === null
        ? null
        : rebaseFieldAccessDraft(
            readDefinitionEntries(definition),
            session.initial,
            session.draft,
            readUserTaskIds(definition),
          ),
    [definition, session],
  );
  const draftDefinition = useMemo(
    () =>
      entries === null
        ? definition
        : readDraftDefinition(definition, formSchema, entries),
    [definition, entries, formSchema],
  );
  const matrix: FieldAccessMatrix = useMemo(
    () =>
      entries === null
        ? EMPTY_MATRIX
        : readFieldAccessMatrix(draftDefinition, formSchema),
    [draftDefinition, entries, formSchema],
  );
  const pinnedFieldKeys = session?.pinnedFieldKeys ?? new Set<string>();
  // Against the draft: an issue the draft raises names fill nodes the
  // applied flow does not have yet, and only the draft can translate them.
  const translate = (message: string): string =>
    readWorkflowLintMessage(message, draftDefinition, language);
  const previewByCell = new Map(
    (previewCells ?? []).map(
      (cell) => [`${cell.nodeId}\u0000${cell.fieldKey}`, cell.choice] as const,
    ),
  );
  const previewFieldKeys = new Set(
    (previewCells ?? []).map((cell) => cell.fieldKey),
  );
  const visibleRows = matrix.rows.filter(
    (row) =>
      !onlyRelevant ||
      pinnedFieldKeys.has(row.fieldKey) ||
      previewFieldKeys.has(row.fieldKey) ||
      isRowRelevant(row),
  );
  const collapsedCount = matrix.rows.length - visibleRows.length;
  const rowFieldKeys = new Set(matrix.rows.map((row) => row.fieldKey));
  // Issues no row can show: node-level ones and field keys the form lacks.
  const unplacedIssues = matrix.issues.filter(
    (issue) => !issue.fieldKeys.some((fieldKey) => rowFieldKeys.has(fieldKey)),
  );

  /**
   * Stores the next draft. Inline there is no 套用: the edited cells go to
   * `onApply` at once, and the session then starts from them, so a cell set
   * back to 預設 stays in view. A draft that cannot be written yet (column
   * mode with no column) waits in the session until it can.
   */
  function commitDraft(
    next: MatrixSession,
    touchedFieldKeys: readonly string[],
  ): void {
    const pinned = {
      ...next,
      pinnedFieldKeys: new Set([...next.pinnedFieldKeys, ...touchedFieldKeys]),
    };

    setApplyError(null);

    if (!inline) {
      setSession(pinned);

      return;
    }

    const nextEntries = rebaseFieldAccessDraft(
      readDefinitionEntries(definition),
      pinned.initial,
      pinned.draft,
      readUserTaskIds(definition),
    );

    if (readHasEmptyColumnEntry(nextEntries)) {
      setSession(pinned);

      return;
    }

    const error = readApplyError(nextEntries);

    if (error !== null) {
      setApplyError(error);
      setSession(pinned);

      return;
    }

    setSession({ ...pinned, initial: pinned.draft });
  }

  function changeCell(
    nodeId: string,
    fieldKey: string,
    choice: FieldAccessChoice,
  ): void {
    if (session === null) {
      return;
    }

    commitDraft(
      {
        ...session,
        draft: updateFieldAccessDraft(session.draft, nodeId, fieldKey, choice),
      },
      [fieldKey],
    );
  }

  function changeColumn(nodeId: string, choice: FieldAccessChoice): void {
    if (session === null) {
      return;
    }

    commitDraft(
      {
        ...session,
        draft: updateFieldAccessColumnChoice(
          session.draft,
          matrix.rows,
          nodeId,
          choice,
        ),
      },
      matrix.rows.map((row) => row.fieldKey),
    );
  }

  function changeColumnFill(
    nodeId: string,
    fieldKey: string,
    columnKey: string,
    fill: FieldAccessFill,
  ): void {
    if (session === null) {
      return;
    }

    commitDraft(
      {
        ...session,
        draft: updateFieldAccessColumnDraft(
          session.draft,
          nodeId,
          fieldKey,
          columnKey,
          fill,
        ),
      },
      [fieldKey],
    );
  }

  /** Why `entries` cannot be written, or `null` once `onApply` took them. */
  function readApplyError(
    next: readonly FieldAccessMatrixEntry[],
  ): string | null {
    return readHasEmptyColumnEntry(next)
      ? EMPTY_COLUMN_MESSAGE
      : isSameEntries(next, readDefinitionEntries(definition)) &&
          isStoredAsRead(definition)
        ? null
        : onApply(next);
  }

  function apply(): void {
    // A column-mode entry with no column would be stored as an empty list,
    // which the publish lint rejects, so it is refused here instead.
    const error = entries === null ? null : readApplyError(entries);

    if (error !== null) {
      // The drawer stays open on its draft, so nothing edited is lost.
      setApplyError(error);

      return;
    }

    onClose();
  }

  const columns: TableColumn<MatrixTableRow>[] = [
    {
      ellipsis: false,
      fixed: 'start',
      key: 'field',
      render: ({ row, tableColumn }): ReactElement => {
        if (tableColumn !== undefined) {
          return (
            <div style={FIELD_CELL_STYLE}>
              <Typography variant="body">{tableColumn.label}</Typography>
              <Typography color="text-neutral" variant="caption">
                {tableColumn.columnKey}
              </Typography>
            </div>
          );
        }

        return (
          <div style={FIELD_CELL_STYLE}>
            <div>
              <Typography variant="label-primary">{row.field.label}</Typography>
              <span style={TYPE_SUFFIX_STYLE}>
                <Typography color="text-neutral" variant="caption">
                  {readFieldAccessFieldTypeLabel(row.field.type)}
                </Typography>
              </span>
            </div>
            {inline ? null : (
              <Typography color="text-neutral" variant="caption">
                {row.fieldKey}
              </Typography>
            )}
            {expressionReferences?.get(row.fieldKey)?.length ? (
              <Badge
                text={`運算式引用 ${expressionReferences.get(row.fieldKey)?.length ?? 0}`}
                variant="dot-info"
              />
            ) : null}
          </div>
        );
      },
      title: '欄位',
      width: compactViewport ? 140 : 180,
    },
    {
      ellipsis: false,
      key: 'applicant',
      render: ({ row, tableColumn }): string | null =>
        tableColumn !== undefined
          ? null
          : row.field.type === 'static_text'
            ? FIELD_ACCESS_EFFECTIVE_LABELS.READ_ONLY
            : inline
              ? FIELD_ACCESS_EFFECTIVE_LABELS.FILL
              : readApplicantText(row, matrix.columns),
      title: '申請人',
      width: compactViewport ? 100 : 160,
    },
    ...matrix.columns.map(
      (column, columnIndex): TableColumn<MatrixTableRow> => ({
        ellipsis: false,
        key: `node:${column.nodeId}`,
        render: ({ row, tableColumn }): ReactElement | null => {
          const cell = row.cells[columnIndex];

          if (tableColumn !== undefined) {
            // Only a column-mode cell has per-column fills to set.
            if (cell.choice !== 'COLUMNS') {
              return null;
            }

            const fill =
              cell.columnFills.find(
                (candidate) => candidate.columnKey === tableColumn.columnKey,
              )?.fill ?? 'NONE';

            return (
              <Select
                clearable={false}
                inputProps={{
                  'aria-label': `${row.field.label} · ${tableColumn.label} 在${readFieldAccessStageLabel(column)}的補填設定`,
                }}
                onChange={(option): void =>
                  changeColumnFill(
                    column.nodeId,
                    row.fieldKey,
                    tableColumn.columnKey,
                    COLUMN_FILL_OPTIONS.find(
                      (candidate) => candidate.id === option?.id,
                    )?.id ?? 'NONE',
                  )
                }
                options={[...COLUMN_FILL_OPTIONS]}
                size="sub"
                value={
                  COLUMN_FILL_OPTIONS.find((option) => option.id === fill) ??
                  null
                }
              />
            );
          }

          const previewChoice = previewByCell.get(
            `${cell.nodeId}\u0000${row.fieldKey}`,
          );
          const shownChoice = previewChoice ?? cell.choice;
          const options = readCellOptions(cell, shownChoice);

          const aiChanged =
            aiChangedCells?.has(`${cell.nodeId}\u0000${row.fieldKey}`) ?? false;

          return (
            <div
              style={
                aiChanged
                  ? { ...STACK_STYLE, ...AI_CHANGED_STYLE }
                  : STACK_STYLE
              }
            >
              {aiChanged ? <AiChangedTag /> : null}
              <Select
                clearable={false}
                inputProps={{
                  'aria-label': `${row.field.label} 在${readFieldAccessStageLabel(column)}的設定`,
                }}
                onChange={(option): void =>
                  changeCell(
                    column.nodeId,
                    row.fieldKey,
                    options.find((candidate) => candidate.id === option?.id)
                      ?.id ?? 'DEFAULT',
                  )
                }
                options={[...options]}
                size="sub"
                value={
                  options.find((option) => option.id === shownChoice) ?? null
                }
              />
              {previewChoice === undefined ? null : (
                <Badge text="預覽" variant="dot-info" />
              )}
            </div>
          );
        },
        title: (
          <div style={HEADER_CELL_STYLE}>
            {inline ? (
              <Typography variant="label-primary">{column.label}</Typography>
            ) : (
              <div style={STACK_STYLE}>
                <Typography color="text-neutral" variant="caption">
                  {readFieldAccessStageLabel(column)}
                  {column.branchLabel ? ` · 分支：${column.branchLabel}` : ''}
                </Typography>
                <Typography variant="label-primary">{column.label}</Typography>
              </div>
            )}
            <Dropdown
              onSelect={(option): void =>
                changeColumn(column.nodeId, option.id as FieldAccessChoice)
              }
              options={COLUMN_BULK_CHOICES.map((choice) => ({
                id: choice,
                name: `整欄設為${COLUMN_BULK_LABELS[choice] ?? FIELD_ACCESS_CHOICE_LABELS[choice]}`,
              }))}
              placement="bottom-start"
            >
              <Button
                aria-label={`${column.label}整欄設定`}
                size="sub"
                variant="base-ghost"
              >
                ▾
              </Button>
            </Dropdown>
          </div>
        ),
        width: 224,
      }),
    ),
    ...(inline
      ? []
      : [
          {
            ellipsis: false,
            key: 'check',
            render: ({
              row,
              tableColumn,
            }: MatrixTableRow): ReactElement | null =>
              tableColumn === undefined ? renderCheck(row) : null,
            title: '檢查',
            width: 280,
          } satisfies TableColumn<MatrixTableRow>,
        ]),
  ];

  function renderCheck(row: FieldAccessMatrixRow): ReactElement {
    const warnings = row.issues.map((issue) => translate(issue.message));
    const notices = row.notices.map((notice) => {
      const column = matrix.columns.find(
        (candidate) => candidate.nodeId === notice.nodeId,
      );

      return `${column ? readFieldAccessStageLabel(column) : notice.nodeId} 會看到空白欄位：這一關之前還沒有人補填。`;
    });
    // Reasons a fill choice is unavailable; once the field is filled in
    // anyway, the warning above already names the same rule.
    const blockers =
      row.fillNodeIds.length === 0
        ? [
            ...row.fillBlockers.flatMap((issue) => {
              const label = FIELD_ACCESS_FILL_BLOCKER_LABELS[issue.code];

              return label ? [label] : [];
            }),
          ]
        : [];

    const emptyColumns = readRowHasEmptyColumnMode(row)
      ? [EMPTY_COLUMN_MESSAGE]
      : [];

    if (
      warnings.length +
        notices.length +
        blockers.length +
        emptyColumns.length ===
      0
    ) {
      return <Badge text="沒有問題" variant="dot-success" />;
    }

    return (
      <div style={STACK_STYLE}>
        {emptyColumns.map((text) => (
          <Badge key={`empty:${text}`} text={text} variant="dot-error" />
        ))}
        {warnings.map((text) => (
          <Badge key={`warning:${text}`} text={text} variant="dot-warning" />
        ))}
        {notices.map((text) => (
          <Badge key={`notice:${text}`} text={text} variant="dot-info" />
        ))}
        {[...new Set(blockers)].map((text) => (
          <Badge key={`blocker:${text}`} text={text} variant="dot-info" />
        ))}
      </div>
    );
  }

  const body = (
    // Inline, the tab's Section already pads the page: a second padding would
    // indent the table past the tab heading above it.
    <div style={inline ? INLINE_BODY_STYLE : BODY_STYLE}>
      {/* InlineMessage keeps to one line, so each headline is short and
          the detail goes underneath, where it can wrap. */}
      {applyError === null ? null : (
        <div style={STACK_STYLE}>
          <InlineMessage
            content="無法套用，編輯內容仍保留。"
            severity="error"
          />
          <Badge text={applyError} variant="dot-error" />
        </div>
      )}
      {inline ? (
        <>
          <div style={INLINE_HEADING_STYLE}>
            <Typography component="h3" variant="h3">
              每一關的欄位顯示與補填
            </Typography>
            <Checkbox
              checked={onlyRelevant}
              inputProps={{ 'aria-label': '只看有設定的欄位' }}
              label="只看有設定的欄位"
              onChange={(event): void => setOnlyRelevant(event.target.checked)}
              size="sub"
            />
          </div>
          {compactViewport ? (
            // InlineMessage keeps to one line; on a phone the sentence wraps
            // as a badge text instead of running past the screen.
            <Badge text={FIELD_ACCESS_INLINE_WARNING} variant="dot-warning" />
          ) : (
            <InlineMessage
              content={FIELD_ACCESS_INLINE_WARNING}
              severity="warning"
            />
          )}
        </>
      ) : (
        <>
          <div style={STACK_STYLE}>
            {matrix.issues.length > 0 ? (
              <>
                <InlineMessage
                  content={`有 ${matrix.issues.length} 個欄位設定問題，處理完才能發布。`}
                  severity="warning"
                />
                <Typography color="text-neutral" variant="caption">
                  問題標示在各欄位的「檢查」欄。
                </Typography>
              </>
            ) : (
              <div style={INFO_ROW_STYLE}>
                <InlineMessage
                  content="補填由該關的簽核人在核准時填寫。"
                  severity="info"
                />
                <InfoTip
                  text={`申請人送出時看不到補填欄位。${FIELD_ACCESS_HIDE_NOTE}發布時還會檢查條件是否在補填前就讀取這些欄位。`}
                />
              </div>
            )}
            {unplacedIssues.map((issue) => (
              <Badge
                key={issue.message}
                text={translate(issue.message)}
                variant="dot-warning"
              />
            ))}
          </div>
          <Checkbox
            checked={onlyRelevant}
            inputProps={{ 'aria-label': '只看有設定或有問題的欄位' }}
            label="只看有設定或有問題的欄位"
            onChange={(event): void => setOnlyRelevant(event.target.checked)}
            size="sub"
          />
        </>
      )}
      {collapsedCount > 0 ? (
        <Typography color="text-neutral" variant="caption">
          已收起 {collapsedCount} 個沒有設定也沒有問題的欄位。
        </Typography>
      ) : null}
      {formSchema === null ? (
        <Typography color="text-neutral" variant="body">
          尚未綁定表單，沒有可設定的欄位。
        </Typography>
      ) : (
        <Table
          columns={columns}
          dataSource={[...readMatrixTableRows(visibleRows)]}
          fullWidth
        />
      )}
      {inline ? (
        <Typography color="text-neutral" variant="caption">
          {FIELD_ACCESS_INLINE_FOOTNOTE}
        </Typography>
      ) : null}
    </div>
  );

  if (inline) {
    return <div style={INLINE_STYLE}>{body}</div>;
  }

  return (
    <Drawer
      className={BPM_FIT_DRAWER_CLASS_NAME}
      bottomGhostActionText="取消"
      bottomOnGhostActionClick={onClose}
      bottomOnPrimaryActionClick={apply}
      bottomPrimaryActionText="套用"
      headerTitle="欄位與關卡總覽"
      isBottomDisplay
      isHeaderDisplay
      onClose={onClose}
      open={open}
      size="wide"
    >
      {body}
    </Drawer>
  );
}
