'use client';

import { useCompactViewport } from '../../../../lib/responsive';
import {
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { UIMessage } from 'ai';
import {
  Accordion,
  Badge,
  BaseCard,
  Button,
  Dropdown,
  Icon,
  Input,
  Modal,
  SelectionCard,
  Tag,
  Textarea,
  Tooltip,
  Typography,
} from '@mezzanine-ui/react';
import {
  CheckedFilledIcon,
  CheckedIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
  DotHorizontalIcon,
  EditIcon,
  ErrorFilledIcon,
  LongTailArrowLeftIcon,
  MaximizeIcon,
  MinimizeIcon,
  PinFilledIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchHistoryIcon,
  ShortTailArrowUpIcon,
  SpinnerIcon,
  type IconDefinition,
} from '@mezzanine-ui/icons';
import { BPMInlineMessage } from '../../../../components/bpm-inline-message';
import {
  type BPMAiConversationSummaryRecord,
  deleteBPMAiConversation,
  listBPMAiConversations,
  readBPMAiConversation,
  renameBPMAiConversation,
  saveBPMAiConversation,
} from '@rytass/bpm-core-client/ai-conversation';
import {
  type AssistantConfirmation,
  useWorkspaceChat,
  type WorkspaceToolExecutor,
  type WorkspaceToolOutcome,
} from './use-workspace-chat';
import { WORKSPACE_TABS, type WorkspaceTabKey } from './workspace-issues';
import {
  buildTurnProgress,
  readProgressTitle,
  type ProgressRow,
  type TurnProgress,
} from './assistant-progress';
import {
  readWorkspaceToolErrorForAuthor,
  readWorkspaceToolLabel,
} from './workspace-ai-toolset';
import { AssistantMarkdown } from './assistant-markdown';
import {
  describeContextChange,
  parsePlanReply,
  readReplyWithoutLinks,
  readReplyWithoutPlan,
  readRunningStatus,
  readToolNameFromPartType,
  resolveReplyLinks,
} from './assistant-reply-parsers';
import { formatHistorySubtitle, groupHistory } from './assistant-history';
import {
  hideStarterId,
  readHiddenStarterIds,
  readSessionStarterStorage,
} from './assistant-hidden-starters';

export type AssistantPanelMode = 'float' | 'pinned' | 'full';

/** A suggestion shown when the conversation is empty. */
export interface AssistantQuickOption {
  readonly id: string;
  /** What it will do, in the words sent as the prompt. */
  readonly prompt: string;
  /** Why it is suggested (依據). */
  readonly basis: string;
  readonly consequence: 'view' | 'draft' | 'confirm';
  /** Replaces the default consequence badge text. */
  readonly consequenceText?: string;
  /** The card's second line, in place of 「建議依據：…」. */
  readonly detail?: string;
  /** Shows 不要再建議這類; the choice is kept for the browser session. */
  readonly dismissible?: boolean;
  /** The card's title, in place of the prompt that is sent. */
  readonly label?: string;
}

/** A destination a decline reply can offer (`前往：<label>`). */
export interface AssistantLink {
  readonly href: string;
  readonly label: string;
}

export interface WorkspaceAssistantPanelProps<TCheckpoint> {
  readonly api?: string;
  /** Captured when a turn starts; the base of 復原這次變更. */
  readonly createCheckpoint: () => TCheckpoint;
  /** Reads the content as it is now, with no side effect. */
  readonly captureCheckpoint: () => TCheckpoint;
  /**
   * Undoes only what the assistant changed between `before` and `after` and
   * the user has not changed since, and says what it left alone.
   */
  readonly undoChanges: (
    before: TCheckpoint,
    after: TCheckpoint,
  ) => AssistantUndoReport;
  /** Keys of the objects that differ between two checkpoints. */
  readonly diffCheckpoints: (
    from: TCheckpoint,
    to: TCheckpoint,
  ) => readonly string[];
  /** Plain-words names of the objects behind `keys`. */
  readonly describeChanges: (
    keys: readonly string[],
    checkpoints: readonly TCheckpoint[],
  ) => readonly string[];
  /** `checkpoint` with only the objects named by `keys` taken from `source`. */
  readonly overlayCheckpoint: (
    checkpoint: TCheckpoint,
    source: TCheckpoint,
    keys: readonly string[],
  ) => TCheckpoint;
  /** Lets the parent undo the latest turn (the canvas toolbar's 復原). */
  readonly undoRef?: { current: (() => void) | null };
  /** Whether the latest turn can be undone now. */
  readonly onUndoableChange?: (undoable: boolean) => void;
  /** Runs a tool call against the workspace. */
  readonly execute: WorkspaceToolExecutor;
  /** Deletes a field after the user confirmed it on the card. */
  readonly confirmFormDeletion: (
    fieldKey: string,
  ) => Promise<WorkspaceToolOutcome>;
  /**
   * Runs any other confirmation a tool outcome asked for (`request`), after
   * the user pressed the card's confirm button.
   */
  readonly confirmAction?: (
    confirmation: AssistantConfirmation,
  ) => Promise<WorkspaceToolOutcome>;
  /** The user turned a confirmation down (不要), or moved on without it. */
  readonly onDismissAction?: (confirmation: AssistantConfirmation) => void;
  readonly getScreenContext: () => unknown;
  /** What the composer chip names (current tab and selection). */
  readonly contextLabel: string;
  /**
   * Which tab and object are in view, by id; defaults to `contextLabel`.
   * Renaming the selected node changes the label, not the context.
   */
  readonly contextKey?: string;
  /**
   * The text of the chip above the composer; defaults to `contextLabel`. It
   * may carry details that change as the user works (counts, the selected
   * field) because it takes no part in telling one context from another.
   */
  readonly contextChip?: string;
  /** A template with no field and no approval stage yet. */
  readonly isNewTemplate?: boolean;
  /** The caption above the conversation; defaults to `contextLabel`. */
  readonly contextLine?: string;
  /** Destinations a decline reply may offer as buttons. */
  readonly links?: readonly AssistantLink[];
  /** Called instead of leaving the page when a 前往 button is pressed. */
  readonly onNavigate?: (link: AssistantLink) => void;
  readonly onClose: () => void;
  /** Opens 試跑流程; omitted while the flow cannot be dry-run. */
  readonly onDryRun?: () => void;
  /** Reports the width the workspace must yield (0 unless pinned). */
  readonly onLayoutChange: (pinnedWidth: number) => void;
  readonly onRunningChange: (running: boolean) => void;
  /** 查看: shows the tab a change belongs to. */
  readonly onShowTab: (tab: WorkspaceTabKey) => void;
  /** A turn finished (also while the panel is closed). */
  readonly onTurnComplete?: (changedCount: number) => void;
  readonly open: boolean;
  readonly placeholder: string;
  readonly quickOptions: readonly AssistantQuickOption[];
  readonly templateId: string;
  /** Lets the parent stop the turn (the workspace banner's 停止). */
  readonly stopRef?: { current: (() => void) | null };
}

/** What 復原 did: how many objects went back, and what it left alone. */
export interface AssistantUndoReport {
  /** Plain-words names of what the user changed since and was not undone. */
  readonly conflicts: readonly string[];
  readonly restoredCount: number;
}

interface TurnStep {
  readonly changed: boolean;
  readonly id: string;
  /** 'read' steps are listed under 參考了; absent in older stored turns. */
  readonly kind?: 'change' | 'confirm' | 'fail' | 'read';
  readonly label: string;
  readonly ok: boolean;
  readonly tab: WorkspaceTabKey | null;
}

interface Turn<TCheckpoint> {
  /** The content as the assistant last left it this turn (undo's `after`). */
  readonly after?: TCheckpoint | null;
  readonly checkpoint: TCheckpoint | null;
  /** What 復原 left alone because the user changed it afterwards. */
  readonly conflicts?: readonly string[];
  /** What 重做 puts back: the content as the assistant left it. */
  readonly redoCheckpoint: TCheckpoint | null;
  /** Keys of the objects the assistant changed this turn. */
  readonly touched?: readonly string[];
  readonly steps: readonly TurnStep[];
  readonly undone: boolean;
}

/** An older reply of a turn, kept when it is regenerated or its prompt edited. */
interface ArchivedVersion {
  /** The prompt of that version when it was edited; null when unchanged. */
  readonly prompt: string | null;
  readonly steps: readonly TurnStep[];
  readonly text: string;
}

/**
 * What an archived reply left in the draft, kept in memory only (a saved
 * conversation does not carry snapshots), so 改用這一版 can put it back.
 */
interface ArchivedState<TCheckpoint> {
  /** The content as that reply left it. */
  readonly after: TCheckpoint;
  /** The content before the turn: the same for every version of a turn. */
  readonly checkpoint: TCheckpoint;
  readonly touched: readonly string[];
}

interface PendingConfirmation {
  readonly confirmation: AssistantConfirmation;
  /** 'field' runs `confirmFormDeletion`, 'request' runs `confirmAction`. */
  readonly source: 'field' | 'request';
  readonly turnIndex: number;
}

interface ContextEvent {
  readonly afterMessageCount: number;
  readonly caption: string;
}

interface StoredConversation {
  readonly archived?: Readonly<Record<string, readonly ArchivedVersion[]>>;
  readonly messages: readonly UIMessage[];
  readonly turns: readonly {
    readonly steps: readonly TurnStep[];
    readonly undone: boolean;
  }[];
}

const FLOAT_WIDTH = 400;
const MIN_PINNED_WIDTH = 360;
const MAX_PINNED_WIDTH = 560;
const FULL_WIDTH = 760;
/** Below the page header, so the header's buttons stay reachable. */
const PANEL_TOP = 119;
const MODE_STORAGE_KEY = 'bpm-core-react:workspace-assistant:mode';
const FOLLOW_UP_TEXT = '照這個計畫做';

const STOP_ICON: IconDefinition = {
  definition: { path: { d: 'M4 4h8v8H4z' }, svg: { viewBox: '0 0 16 16' } },
  name: 'assistant-stop',
};

const CONSEQUENCE_BADGE: Readonly<
  Record<
    AssistantQuickOption['consequence'],
    { text: string; variant: 'dot-info' | 'dot-warning' | 'dot-success' }
  >
> = {
  confirm: { text: '會先出確認卡', variant: 'dot-warning' },
  draft: { text: '改草稿 · 可一次復原', variant: 'dot-info' },
  view: { text: '只改畫面', variant: 'dot-success' },
};

function readStoredMode(): AssistantPanelMode | null {
  try {
    const value = window.localStorage.getItem(MODE_STORAGE_KEY);

    return value === 'float' || value === 'pinned' || value === 'full'
      ? value
      : null;
  } catch {
    return null;
  }
}

function writeStoredMode(mode: AssistantPanelMode): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Storage may be blocked; the mode simply is not remembered.
  }
}

function readStepKind(step: TurnStep): NonNullable<TurnStep['kind']> {
  if (step.kind) {
    return step.kind;
  }

  if (!step.ok) {
    return 'fail';
  }

  return step.changed ? 'change' : 'read';
}

function readMessageText(message: UIMessage): string {
  return message.parts
    .filter(
      (part): part is { type: 'text'; text: string } => part.type === 'text',
    )
    .map((part) => part.text)
    .join('');
}

const OPTION_LINE = /^[a-e][.)．、]\s*\S/u;

/** A reply without its option lines, which show as cards below it. */
export function readReplyWithoutOptions(text: string): string {
  return text
    .split('\n')
    .filter(
      (line) =>
        !OPTION_LINE.test(line.trim()) && !NEXT_STEP_LINE.test(line.trim()),
    )
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

const NEXT_STEP_LINE = /^下一步[：:]\s*(.+?)(?:\s*[｜|]\s*(.+))?$/u;

/** The `下一步：… ｜ …` line a reply may end with, offered as a card. */
export function readReplyNextStep(
  text: string,
): { readonly reason?: string; readonly title: string } | null {
  const match = text
    .split('\n')
    .map((line) => NEXT_STEP_LINE.exec(line.trim()))
    .find((candidate) => candidate !== null);

  return match ? { reason: match[2], title: match[1] } : null;
}

/** A reply without its `下一步：` line, which shows as a card. */
export function readReplyWithoutNextStep(text: string): string {
  return text
    .split('\n')
    .filter((line) => !NEXT_STEP_LINE.test(line.trim()))
    .join('\n')
    .trim();
}

/** `a. …` / `b) …` lines at the end of a reply, offered as cards. */
export function readReplyOptions(text: string): readonly string[] {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => OPTION_LINE.test(line))
    // The card shows plain text: emphasis markers would show as literal `**`.
    .map((line) => line.replace(/\*\*|__|`/gu, ''));

  // A model that repeats its reply would otherwise offer each option twice.
  return [...new Set(lines)];
}

/** `a. 部門主管：依申請人所屬部門找主管` → title and supporting text. */
export function splitReplyOption(option: string): {
  readonly supportingText?: string;
  readonly text: string;
} {
  const match = /^(.+?)(?:[：:，]\s*|\s*——\s*|[（(])(.+?)[）)]?$/u.exec(option);

  return match
    ? { supportingText: match[2], text: match[1] }
    : { text: option };
}

function readConversationTitle(messages: readonly UIMessage[]): string {
  const first = messages.find((message) => message.role === 'user');
  const text = first ? readMessageText(first).trim() : '';

  return text.length > 30 ? `${text.slice(0, 30)}…` : text || '新對話';
}

const SHELL_BASE_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  border: '1px solid var(--mzn-color-border-neutral-faint)',
  boxShadow: 'var(--mzn-effect-shadow-drawer)',
  display: 'flex',
  flexDirection: 'column',
  position: 'fixed',
  zIndex: 1000,
};

/** Keeps the content column at FULL_WIDTH in the full-screen mode. */
// Always a value: an `undefined` longhand next to a `padding` shorthand makes
// React drop that side, which left the float and pinned panels with no inline
// padding at all.
function readInlinePadding(mode: AssistantPanelMode, base: string): string {
  return mode === 'full'
    ? `max(${base}, calc((100% - ${FULL_WIDTH}px) / 2))`
    : base;
}

const HEADER_STYLE: CSSProperties = {
  alignItems: 'center',
  borderBottom: '1px solid var(--mzn-color-border-neutral-faint)',
  boxSizing: 'border-box',
  display: 'flex',
  flexShrink: 0,
  gap: 'var(--mzn-spacing-gap-tiny)',
  height: 48,
  padding:
    '0 var(--mzn-spacing-padding-horizontal-base) 0 var(--mzn-spacing-padding-horizontal-spacious)',
};

const TITLE_STYLE: CSSProperties = {
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

// A grid, not a flex column: BaseCard stretches as a direct flex child.
const BODY_STYLE: CSSProperties = {
  alignContent: 'start',
  display: 'grid',
  flex: 1,
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 'var(--mzn-spacing-gap-comfort)',
  minHeight: 0,
  overflowY: 'auto',
  padding:
    'var(--mzn-spacing-padding-vertical-spacious) var(--mzn-spacing-padding-horizontal-open)',
  position: 'relative',
};

const COMPOSER_STYLE: CSSProperties = {
  display: 'grid',
  flexShrink: 0,
  gap: 'var(--mzn-spacing-gap-slim)',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-comfort) var(--mzn-spacing-padding-vertical-comfort)',
};

const ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--mzn-spacing-gap-tight)',
};

const BETWEEN_STYLE: CSSProperties = {
  ...ROW_STYLE,
  justifyContent: 'space-between',
};

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-calm)',
};

const USER_BUBBLE_STYLE: CSSProperties = {
  justifySelf: 'end',
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: '14px 14px 4px 14px',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-comfort)',
  whiteSpace: 'pre-wrap',
};

const FADED_STYLE: CSSProperties = { opacity: 0.55 };

const CAPTION_CENTER_STYLE: CSSProperties = { textAlign: 'center' };

const OPTION_LIST_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-tight)',
  gridTemplateColumns: 'minmax(0, 1fr)',
};

const TURN_SUMMARY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-calm)',
};

/** A turn's steps: a bordered checklist, one line per tool call. */
const STEP_LIST_STYLE: CSSProperties = {
  border: '1px solid var(--mzn-color-border-neutral-faint)',
  borderRadius: 'var(--mzn-radius-roomy)',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-tiny)',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-cozy)',
};

const STEP_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  gridTemplateColumns: '16px minmax(0, 1fr) auto',
  minHeight: 26,
};

const HISTORY_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  cursor: 'pointer',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-tight)',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  borderRadius: 'var(--mzn-radius-base)',
  padding:
    'var(--mzn-spacing-padding-vertical-tight) var(--mzn-spacing-padding-horizontal-base)',
};

/** The conversation that is open, marked in the history list. */
const HISTORY_ROW_OPEN_STYLE: CSSProperties = {
  ...HISTORY_ROW_STYLE,
  backgroundColor: 'var(--mzn-color-background-neutral-faint)',
};

const RESIZE_HANDLE_STYLE: CSSProperties = {
  bottom: 0,
  cursor: 'col-resize',
  left: -3,
  position: 'absolute',
  top: 0,
  width: 6,
};

const JUMP_STYLE: CSSProperties = {
  bottom: 'var(--mzn-spacing-padding-vertical-base)',
  display: 'flex',
  justifyContent: 'center',
  left: 0,
  pointerEvents: 'none',
  position: 'sticky',
  right: 0,
};

function readShellStyle(
  mode: AssistantPanelMode,
  pinnedWidth: number,
): CSSProperties {
  if (mode === 'full') {
    // Edge to edge and without a backdrop: nothing is dimmed behind it.
    return {
      ...SHELL_BASE_STYLE,
      border: 'none',
      boxShadow: 'none',
      inset: 0,
    };
  }

  if (mode === 'pinned') {
    return {
      ...SHELL_BASE_STYLE,
      borderBottom: 'none',
      borderRight: 'none',
      borderTop: 'none',
      bottom: 0,
      boxShadow: 'none',
      right: 0,
      top: 0,
      width: pinnedWidth,
    };
  }

  return {
    ...SHELL_BASE_STYLE,
    borderBottom: 'none',
    borderRight: 'none',
    bottom: 0,
    right: 0,
    top: PANEL_TOP,
    width: FLOAT_WIDTH,
  };
}

/** The tool a reply is still waiting on, if any. */
function readRunningToolLabel(messages: readonly UIMessage[]): string | null {
  const last = messages[messages.length - 1];

  if (!last || last.role !== 'assistant') {
    return null;
  }

  const waiting = [...last.parts]
    .reverse()
    .map((part) => part as { type: string; state?: string; input?: unknown })
    .find(
      (part) =>
        readToolNameFromPartType(part.type) !== null &&
        part.state !== 'output-available' &&
        part.state !== 'output-error' &&
        part.state !== 'output-denied',
    );

  const name = waiting ? readToolNameFromPartType(waiting.type) : null;

  return name ? readWorkspaceToolLabel(name, waiting?.input) : null;
}

/** The reply text of the turn that starts at `userIndex`. */
function readTurnReplyText(
  messages: readonly UIMessage[],
  userIndex: number,
): string {
  const texts: string[] = [];

  for (let index = userIndex + 1; index < messages.length; index += 1) {
    if (messages[index].role === 'user') {
      break;
    }

    texts.push(readMessageText(messages[index]));
  }

  return texts.join('\n\n').trim();
}

/**
 * The plan a turn executes: the previous reply's plan card, when the user
 * started this turn with 開始建立. Null when the turn had no plan.
 */
function readTurnPlanSteps(
  messages: readonly UIMessage[],
  userIndexes: readonly number[],
  turnIndex: number,
): readonly string[] | null {
  const userIndex = userIndexes[turnIndex];

  if (
    turnIndex <= 0 ||
    userIndex === undefined ||
    readMessageText(messages[userIndex]).trim() !== FOLLOW_UP_TEXT
  ) {
    return null;
  }

  return (
    parsePlanReply(readTurnReplyText(messages, userIndexes[turnIndex - 1]))
      ?.steps ?? null
  );
}

function readTabLabel(tab: WorkspaceTabKey | null): string | null {
  return (
    WORKSPACE_TABS.find((candidate) => candidate.key === tab)?.label ?? null
  );
}

/**
 * The template workspace assistant: a float / pinned / full panel shell
 * (Mezzanine's Drawer always brings a backdrop, which a side-by-side
 * assistant cannot have), with Mezzanine components inside.
 */
export function WorkspaceAssistantPanel<TCheckpoint>({
  api,
  confirmAction,
  onDismissAction,
  confirmFormDeletion,
  contextLabel,
  contextChip,
  contextKey = contextLabel,
  isNewTemplate = false,
  contextLine,
  createCheckpoint,
  captureCheckpoint,
  undoChanges,
  diffCheckpoints,
  describeChanges,
  overlayCheckpoint,
  undoRef,
  onUndoableChange,
  execute,
  getScreenContext,
  links,
  onNavigate,
  onClose,
  onDryRun,
  onLayoutChange,
  onRunningChange,
  onShowTab,
  onTurnComplete,
  open,
  placeholder,
  quickOptions,
  stopRef,
  templateId,
}: WorkspaceAssistantPanelProps<TCheckpoint>): ReactElement | null {
  const compactViewport = useCompactViewport();

  const [chosenMode, setMode] = useState<AssistantPanelMode>('float');
  // On a phone the panel is always the full-screen sheet; the chosen mode
  // comes back when the window widens.
  const mode: AssistantPanelMode = compactViewport ? 'full' : chosenMode;
  const [pinnedWidth, setPinnedWidth] = useState(FLOAT_WIDTH);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [draftText, setDraftText] = useState('');
  const [queued, setQueued] = useState<readonly string[]>([]);
  const [turns, setTurns] = useState<readonly Turn<TCheckpoint>[]>([]);
  const turnsRef = useRef<readonly Turn<TCheckpoint>[]>([]);
  const [pending, setPendingState] = useState<PendingConfirmation | null>(null);
  const pendingRef = useRef<PendingConfirmation | null>(null);
  const [voided, setVoided] = useState<
    readonly { readonly id: string; readonly title: string }[]
  >([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chipDismissedFor, setChipDismissedFor] = useState<string | null>(null);
  const [oldChip, setOldChip] = useState<string | null>(null);
  const [contextEvents, setContextEvents] = useState<readonly ContextEvent[]>(
    [],
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [archived, setArchived] = useState<
    Readonly<Record<string, readonly ArchivedVersion[]>>
  >({});
  const [viewing, setViewing] = useState<Readonly<Record<string, number>>>({});
  const [hiddenStarters, setHiddenStarters] = useState<readonly string[]>(() =>
    readHiddenStarterIds(readSessionStarterStorage()),
  );
  const archivedStatesRef = useRef<
    Readonly<Record<string, readonly (ArchivedState<TCheckpoint> | null)[]>>
  >({});
  const [editing, setEditing] = useState<string | null>(null);
  const [userHovered, setUserHovered] = useState(false);
  const [regenPrompt, setRegenPrompt] = useState(false);
  const [history, setHistory] = useState<
    readonly BPMAiConversationSummaryRecord[]
  >([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);

  const updateTurns = useCallback(
    (
      update: (
        current: readonly Turn<TCheckpoint>[],
      ) => readonly Turn<TCheckpoint>[],
    ): void => {
      turnsRef.current = update(turnsRef.current);
      setTurns(turnsRef.current);
    },
    [],
  );

  const setPending = useCallback((next: PendingConfirmation | null): void => {
    pendingRef.current = next;
    setPendingState(next);
  }, []);

  // A card the user did not answer before changing direction stays as a
  // greyed note instead of vanishing.
  const voidPending = useCallback((): void => {
    const current = pendingRef.current;

    if (current) {
      setVoided((list) => [
        ...list,
        { id: current.confirmation.id, title: current.confirmation.title },
      ]);
      onDismissAction?.(current.confirmation);
      setPending(null);
    }
  }, [onDismissAction, setPending]);

  // Remember the mode across visits.
  useEffect((): void => {
    const stored = readStoredMode();

    if (stored) {
      setMode(stored);
    }
  }, []);

  const changeMode = useCallback(
    (next: (current: AssistantPanelMode) => AssistantPanelMode): void => {
      setMode((current) => {
        const value = next(current);

        writeStoredMode(value);

        return value;
      });
    },
    [],
  );

  const recordStep = useCallback(
    (step: TurnStep): void => {
      updateTurns((current) =>
        current.length === 0
          ? current
          : [
              ...current.slice(0, -1),
              {
                ...current[current.length - 1],
                steps: [...current[current.length - 1].steps, step],
              },
            ],
      );

      // The assistant is changing the screen: a full panel would hide it.
      if (step.changed) {
        setMode((current) => (current === 'full' ? 'pinned' : current));
      }
    },
    [updateTurns],
  );

  // 已暫停: the user changed something the assistant changed this turn, so
  // the next tool call waits for 繼續 or 停止.
  const [yielded, setYielded] = useState<{
    readonly labels: readonly string[];
  } | null>(null);
  const yieldResolveRef = useRef<
    ((choice: 'continue' | 'stop') => void) | null
  >(null);
  const toolQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const chatStopRef = useRef<() => void>((): void => undefined);

  const settleYield = useCallback((choice: 'continue' | 'stop'): void => {
    const resolve = yieldResolveRef.current;

    yieldResolveRef.current = null;
    setYielded(null);
    resolve?.(choice);
  }, []);

  // After a change the assistant made (a tool call or a confirmed card):
  // fold only the objects it changed into the turn's `after`, so the user's
  // own edits stay out of what 復原 undoes.
  const recordAssistantChange = useCallback(
    (preChange: TCheckpoint): void => {
      const postChange = captureCheckpoint();
      const keys = diffCheckpoints(preChange, postChange);

      if (keys.length === 0) {
        return;
      }

      updateTurns((current) =>
        current.length === 0
          ? current
          : [
              ...current.slice(0, -1),
              {
                ...current[current.length - 1],
                after:
                  (current[current.length - 1].after ??
                  current[current.length - 1].checkpoint)
                    ? overlayCheckpoint(
                        (current[current.length - 1].after ??
                          current[current.length - 1]
                            .checkpoint) as TCheckpoint,
                        postChange,
                        keys,
                      )
                    : null,
                touched: [
                  ...new Set([
                    ...(current[current.length - 1].touched ?? []),
                    ...keys,
                  ]),
                ],
              },
            ],
      );
    },
    [captureCheckpoint, diffCheckpoints, overlayCheckpoint, updateTurns],
  );

  // Runs one tool call, after waiting out a pause if the user changed
  // something the assistant changed earlier in this turn.
  async function runGuardedTool(
    name: string,
    input: unknown,
  ): Promise<WorkspaceToolOutcome> {
    const turn = turnsRef.current[turnsRef.current.length - 1];
    const touched = turn?.touched ?? [];

    if (turn?.after && touched.length > 0) {
      const userAfter = turn.after;
      const now = captureCheckpoint();
      const userKeys = diffCheckpoints(turn.after, now).filter((key) =>
        touched.includes(key),
      );

      if (userKeys.length > 0) {
        const labels = describeChanges(userKeys, [turn.after, now]);
        const choice = await new Promise<'continue' | 'stop'>((resolve) => {
          yieldResolveRef.current = resolve;
          setYielded({ labels });
        });

        if (choice === 'stop') {
          chatStopRef.current();

          return {
            error: `使用者改了「${labels.join('、')}」，並要求停止這一輪；請不要再繼續。`,
            ok: false,
          };
        }

        // 繼續: those objects are the user's now, not part of the undo.
        updateTurns((current) =>
          current.length === 0
            ? current
            : [
                ...current.slice(0, -1),
                {
                  ...current[current.length - 1],
                  after: turn.checkpoint
                    ? overlayCheckpoint(userAfter, turn.checkpoint, userKeys)
                    : userAfter,
                  touched: touched.filter((key) => !userKeys.includes(key)),
                },
              ],
        );
      }
    }

    const preChange = captureCheckpoint();
    const outcome = await execute(name, input);

    if (outcome.ok && 'changed' in outcome && outcome.changed) {
      recordAssistantChange(preChange);
    }

    return outcome;
  }

  const guardedExecute: WorkspaceToolExecutor = (name, input) => {
    const run = toolQueueRef.current.then((): Promise<WorkspaceToolOutcome> =>
      runGuardedTool(name, input),
    );

    toolQueueRef.current = run.catch((): void => undefined);

    return run;
  };

  const chat = useWorkspaceChat({
    api,
    execute: guardedExecute,
    getScreenContext,
    onToolOutcome: (toolCallId, name, outcome): void => {
      if (outcome.ok && 'confirmation' in outcome) {
        voidPending();
        setPending({
          confirmation: {
            confirmText: '確認刪除',
            description: `這些地方還在用它：${outcome.confirmation.references
              .map((reference) => reference.description)
              .join('；')}`,
            doneLabel: `已刪除欄位「${outcome.confirmation.fieldLabel}」`,
            id: outcome.confirmation.fieldKey,
            kind: 'delete-field',
            title: `刪除欄位「${outcome.confirmation.fieldLabel}」？`,
            tone: 'destructive',
          },
          source: 'field',
          turnIndex: turnsRef.current.length - 1,
        });
        recordStep({
          changed: false,
          id: toolCallId,
          kind: 'confirm',
          label: `等你確認：刪除「${outcome.confirmation.fieldLabel}」`,
          ok: true,
          tab: 'form',
        });

        return;
      }

      if (outcome.ok && 'request' in outcome) {
        voidPending();
        setPending({
          confirmation: outcome.request,
          source: 'request',
          turnIndex: turnsRef.current.length - 1,
        });
        recordStep({
          changed: false,
          id: toolCallId,
          kind: 'confirm',
          label: `等你確認：${outcome.request.title}`,
          ok: true,
          tab: null,
        });

        return;
      }

      const changed = outcome.ok && 'changed' in outcome && outcome.changed;

      recordStep({
        changed,
        id: toolCallId,
        kind: !outcome.ok ? 'fail' : changed ? 'change' : 'read',
        label: outcome.ok
          ? 'label' in outcome
            ? outcome.label
            : readWorkspaceToolLabel(name)
          : `${readWorkspaceToolLabel(name)}：${readWorkspaceToolErrorForAuthor(outcome.error)}`,
        ok: outcome.ok,
        tab: outcome.ok && 'tab' in outcome ? outcome.tab : null,
      });
    },
  });
  const {
    messages,
    sendMessage,
    setMessages,
    status,
    stop,
    regenerate,
    error,
  } = chat;
  const running = status === 'submitted' || status === 'streaming';

  chatStopRef.current = (): void => void stop();

  // A pause cannot outlive its turn (Esc, or the turn failed).
  useEffect((): void => {
    if (!running && yieldResolveRef.current) {
      settleYield('stop');
    }
  }, [running, settleYield]);

  useEffect((): void => {
    onRunningChange(running);
  }, [onRunningChange, running]);

  // A turn that ended well, even while the panel is closed, is reported so
  // the entry button can say how many changes it made.
  const wasRunningRef = useRef(false);

  useEffect((): void => {
    if (wasRunningRef.current && !running && !error) {
      const last = turnsRef.current[turnsRef.current.length - 1];

      onTurnComplete?.(
        last ? last.steps.filter((step) => step.ok && step.changed).length : 0,
      );
    }

    wasRunningRef.current = running;
  }, [error, onTurnComplete, running]);

  useEffect((): void => {
    if (stopRef) {
      stopRef.current = (): void => void stop();
    }
  }, [stop, stopRef]);

  useEffect((): void => {
    onLayoutChange(open && mode === 'pinned' ? pinnedWidth : 0);
  }, [mode, onLayoutChange, open, pinnedWidth]);

  // Seconds a turn has been running, for the 已經 N 秒 hint.
  useEffect((): (() => void) | void => {
    if (!running) {
      setElapsed(0);

      return undefined;
    }

    const timer = window.setInterval(
      (): void => setElapsed((seconds) => seconds + 1),
      1_000,
    );

    return (): void => window.clearInterval(timer);
  }, [running]);

  // The user moved to another tab or selection: say so in the conversation,
  // so a suggestion made before it is not mistaken for one about this page.
  const previousContextRef = useRef(contextLabel);
  const previousContextKeyRef = useRef(contextKey);

  useEffect((): void => {
    const previous = previousContextRef.current;
    const sameContext = previousContextKeyRef.current === contextKey;

    previousContextRef.current = contextLabel;
    previousContextKeyRef.current = contextKey;

    if (previous === contextLabel || sameContext) {
      return;
    }

    // The assistant itself switches tabs while it works.
    const caption = running
      ? null
      : describeContextChange(previous, contextLabel);

    if (caption && messages.length > 0) {
      setContextEvents((list) => [
        ...list,
        { afterMessageCount: messages.length, caption },
      ]);
      setOldChip(previous);
    }
  }, [contextKey, contextLabel, messages.length, running]);

  // Set as soon as a turn starts, before `status` catches up, so a second
  // click in the same moment (a double click on an option card) queues
  // instead of opening a second turn for one message.
  const startingRef = useRef(false);

  useEffect((): void => {
    // Submitted, streaming or failed: the turn has left the starting gate.
    if (status !== 'ready') {
      startingRef.current = false;
    }
  }, [status]);

  const startTurn = useCallback(
    (text: string, replaceMessageId?: string): void => {
      startingRef.current = true;
      const checkpoint = createCheckpoint();

      voidPending();
      updateTurns((current) => [
        ...current,
        {
          after: checkpoint,
          checkpoint,
          conflicts: [],
          redoCheckpoint: null,
          steps: [],
          touched: [],
          undone: false,
        },
      ]);
      setViewing({});
      setRegenPrompt(false);
      void sendMessage(
        replaceMessageId ? { messageId: replaceMessageId, text } : { text },
      );
    },
    [createCheckpoint, sendMessage, updateTurns, voidPending],
  );

  // A follow-up typed while a turn runs waits for it, then goes out.
  useEffect((): void => {
    if (!running && queued.length > 0 && pending === null) {
      const [next, ...rest] = queued;

      setQueued(rest);
      startTurn(next);
    }
  }, [pending, queued, running, startTurn]);

  // Persist after every finished turn.
  const lastSavedRef = useRef<string>('');

  useEffect((): void => {
    if (running || messages.length === 0) {
      return;
    }

    const stored: StoredConversation = {
      archived,
      messages,
      turns: turns.map((turn) => ({ steps: turn.steps, undone: turn.undone })),
    };
    const messagesJson = JSON.stringify(stored);

    if (messagesJson === lastSavedRef.current) {
      return;
    }

    lastSavedRef.current = messagesJson;
    saveBPMAiConversation({
      changeCount: turns.reduce(
        (total, turn) =>
          total +
          (turn.undone ? 0 : turn.steps.filter((step) => step.changed).length),
        0,
      ),
      id: conversationId,
      messagesJson,
      templateId,
      title: readConversationTitle(messages),
    })
      .then((saved): void => {
        setConversationId(saved.id);
        setSaveError(null);
      })
      .catch((): void =>
        setSaveError('對話紀錄沒有存到，下次開啟可能看不到這段對話。'),
      );
  }, [archived, conversationId, messages, running, templateId, turns]);

  // Follow the newest message unless the user scrolled up.
  useEffect((): void => {
    const body = bodyRef.current;

    if (body && atBottom) {
      body.scrollTop = body.scrollHeight;
    }
  }, [atBottom, messages, turns]);

  const refreshHistory = useCallback(
    async (search: string): Promise<void> => {
      try {
        setHistory(
          await listBPMAiConversations({ search: search || null, templateId }),
        );
        setHistoryError(null);
      } catch {
        setHistoryError('讀不到對話紀錄，請稍後再試。');
      }
    },
    [templateId],
  );

  useEffect((): void => {
    if (open && view === 'history') {
      void refreshHistory(historySearch);
    }
  }, [historySearch, open, refreshHistory, view]);

  const send = (text: string): void => {
    const trimmed = text.trim();

    if (!trimmed) {
      return;
    }

    setDraftText('');
    setAtBottom(true);

    if (running || startingRef.current) {
      setQueued((current) => [...current, trimmed]);

      return;
    }

    startTurn(trimmed);
  };

  function undoTurn(index: number): void {
    const turn = turnsRef.current[index];

    if (!turn || turn.checkpoint === null || turn.undone) {
      return;
    }

    // Only what the assistant changed and the user has not touched since
    // goes back; 重做 puts the assistant's version back the same way.
    const after = turn.after ?? captureCheckpoint();
    const report = undoChanges(turn.checkpoint, after);

    updateTurns((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === index
          ? {
              ...candidate,
              conflicts: report.conflicts,
              redoCheckpoint: after,
              undone: true,
            }
          : candidate,
      ),
    );
  }

  function redoTurn(index: number): void {
    const turn = turnsRef.current[index];

    if (
      !turn ||
      !turn.undone ||
      turn.redoCheckpoint === null ||
      turn.checkpoint === null
    ) {
      return;
    }

    const report = undoChanges(turn.redoCheckpoint, turn.checkpoint);

    updateTurns((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === index
          ? { ...candidate, conflicts: report.conflicts, undone: false }
          : candidate,
      ),
    );
  }

  function startNewConversation(): void {
    void stop();
    setMessages([]);
    updateTurns(() => []);
    setConversationId(null);
    setPending(null);
    setVoided([]);
    setQueued([]);
    setArchived({});
    archivedStatesRef.current = {};
    setViewing({});
    setContextEvents([]);
    setOldChip(null);
    setEditing(null);
    setRegenPrompt(false);
    lastSavedRef.current = '';
    setView('chat');
  }

  async function openConversation(id: string): Promise<void> {
    try {
      const record = await readBPMAiConversation(id);

      if (record === null) {
        setHistoryError('這段對話已不存在。');

        return;
      }

      const stored = JSON.parse(record.messagesJson) as StoredConversation;

      void stop();
      setMessages([...stored.messages]);
      // An old turn cannot be undone: its checkpoint was never stored.
      updateTurns(() =>
        stored.turns.map((turn) => ({
          checkpoint: null,
          conflicts: [],
          redoCheckpoint: null,
          steps: turn.steps,
          undone: turn.undone,
        })),
      );
      setArchived(stored.archived ?? {});
      archivedStatesRef.current = {};
      setViewing({});
      setVoided([]);
      setContextEvents([]);
      setOldChip(null);
      setEditing(null);
      lastSavedRef.current = record.messagesJson;
      setConversationId(record.id);
      setPending(null);
      setView('chat');
    } catch {
      setHistoryError('讀不到這段對話。');
    }
  }

  function archiveTurn(
    turnIndex: number,
    userIndex: number,
    prompt: string | null,
  ): void {
    const turn = turnsRef.current[turnIndex];
    const version: ArchivedVersion = {
      prompt,
      steps: turn ? turn.steps : [],
      text: readTurnReplyText(messages, userIndex),
    };

    archivedStatesRef.current = {
      ...archivedStatesRef.current,
      [turnIndex]: [
        ...(archivedStatesRef.current[turnIndex] ?? []),
        turn && turn.checkpoint !== null
          ? {
              after: turn.after ?? captureCheckpoint(),
              checkpoint: turn.checkpoint,
              touched: turn.touched ?? [],
            }
          : null,
      ],
    };
    setArchived((current) => ({
      ...current,
      [turnIndex]: [...(current[turnIndex] ?? []), version],
    }));
  }

  /**
   * Whether 改用這一版 can put archived reply `index` of the last turn back
   * reliably: nothing is running or waiting, the turn was never edited, its
   * snapshots are still in memory, and the draft is exactly as the turn left
   * it (so undoing the newer reply and redoing the older one cannot hit a
   * change the user made in between).
   */
  function canUseArchivedVersion(turnIndex: number, index: number): boolean {
    const turn = turnsRef.current[turnIndex];
    const versions = archived[turnIndex] ?? [];
    const state = archivedStatesRef.current[turnIndex]?.[index];

    if (
      running ||
      pending !== null ||
      turnIndex !== turnsRef.current.length - 1 ||
      !turn ||
      turn.checkpoint === null ||
      !state ||
      versions.some((version) => version.prompt !== null) ||
      state.checkpoint !== turn.checkpoint
    ) {
      return false;
    }

    const expected = turn.undone
      ? turn.checkpoint
      : (turn.after ?? turn.checkpoint);

    return diffCheckpoints(expected, captureCheckpoint()).length === 0;
  }

  // 改用這一版: undo the newer reply's changes (the same attribution undo as
  // 復原), redo the older reply's, and swap the two replies so the older one
  // is the live one and the newer one is reachable in the version switch.
  function adoptArchivedVersion(turnIndex: number, index: number): void {
    if (!canUseArchivedVersion(turnIndex, index)) {
      return;
    }

    const turn = turnsRef.current[turnIndex];
    const old = archived[turnIndex]?.[index];
    const oldState = archivedStatesRef.current[turnIndex]?.[index];
    const userIndex = messages
      .map((message) => message.role)
      .lastIndexOf('user');

    if (
      !turn ||
      turn.checkpoint === null ||
      !old ||
      !oldState ||
      userIndex < 0
    ) {
      return;
    }

    const latest: ArchivedVersion = {
      prompt: null,
      steps: turn.steps,
      text: readTurnReplyText(messages, userIndex),
    };
    const latestState: ArchivedState<TCheckpoint> = {
      after: turn.after ?? captureCheckpoint(),
      checkpoint: turn.checkpoint,
      touched: turn.touched ?? [],
    };

    if (!turn.undone) {
      undoTurn(turnIndex);
    }

    const report = undoChanges(oldState.after, oldState.checkpoint);

    updateTurns((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === turnIndex
          ? {
              after: oldState.after,
              checkpoint: oldState.checkpoint,
              conflicts: report.conflicts,
              redoCheckpoint: null,
              steps: old.steps,
              touched: oldState.touched,
              undone: false,
            }
          : candidate,
      ),
    );
    archivedStatesRef.current = {
      ...archivedStatesRef.current,
      [turnIndex]: (archivedStatesRef.current[turnIndex] ?? []).map(
        (state, stateIndex) => (stateIndex === index ? latestState : state),
      ),
    };
    setArchived((current) => ({
      ...current,
      [turnIndex]: (current[turnIndex] ?? []).map((version, versionIndex) =>
        versionIndex === index ? latest : version,
      ),
    }));
    setMessages([
      ...messages.slice(0, userIndex + 1),
      {
        id: `archived-${Date.now()}`,
        parts: [{ text: old.text, type: 'text' }],
        role: 'assistant',
      },
    ]);
    setViewing({});
  }

  // 重新產生: undo what the last turn changed, then ask again. The old
  // reply stays reachable through the version switch.
  function regenerateLast(): void {
    const lastIndex = turnsRef.current.length - 1;
    const userIndex = messages
      .map((message) => message.role)
      .lastIndexOf('user');

    archiveTurn(lastIndex, userIndex, null);
    undoTurn(lastIndex);
    updateTurns((current) =>
      current.map((turn, index) =>
        index === lastIndex
          ? {
              after: turn.checkpoint,
              checkpoint: turn.checkpoint,
              conflicts: [],
              redoCheckpoint: null,
              steps: [],
              touched: [],
              undone: false,
            }
          : turn,
      ),
    );
    setViewing({});
    setRegenPrompt(false);
    void regenerate();
  }

  function requestRegenerate(): void {
    const last = turnsRef.current[turnsRef.current.length - 1];
    const hasChanges =
      last !== undefined &&
      last.checkpoint !== null &&
      !last.undone &&
      last.steps.some((step) => step.ok && step.changed);

    if (hasChanges) {
      setRegenPrompt(true);

      return;
    }

    regenerateLast();
  }

  // 重試 after a failed turn keeps what was already done.
  function retryFailed(): void {
    void regenerate();
  }

  // 編輯: only the last prompt. Nothing is touched until it is sent; then
  // the turn is undone and the edited prompt replaces it.
  function submitEdit(): void {
    const text = (editing ?? '').trim();
    const userIndex = messages
      .map((message) => message.role)
      .lastIndexOf('user');

    if (!text || userIndex < 0) {
      return;
    }

    const turnIndex = turnsRef.current.length - 1;

    archiveTurn(turnIndex, userIndex, readMessageText(messages[userIndex]));
    undoTurn(turnIndex);
    updateTurns((current) => current.slice(0, -1));
    setEditing(null);
    startTurn(text, messages[userIndex].id);
  }

  async function confirmPending(): Promise<void> {
    if (pending === null) {
      return;
    }

    const { confirmation, source } = pending;

    setPending(null);

    const preChange = captureCheckpoint();
    const outcome: WorkspaceToolOutcome =
      source === 'field'
        ? await confirmFormDeletion(confirmation.id)
        : confirmAction
          ? await confirmAction(confirmation)
          : { error: '目前無法執行這項確認。', ok: false };
    const changed =
      outcome.ok && 'changed' in outcome ? outcome.changed : false;

    if (changed) {
      recordAssistantChange(preChange);
    }

    recordStep({
      changed,
      id: `confirm-${confirmation.id}`,
      kind: !outcome.ok ? 'fail' : changed ? 'change' : 'read',
      label: !outcome.ok
        ? `${confirmation.title.replace(/？$/u, '')}失敗：${readWorkspaceToolErrorForAuthor(outcome.error)}`
        : 'label' in outcome
          ? outcome.label
          : (confirmation.doneLabel ?? `已完成：${confirmation.title}`),
      ok: outcome.ok,
      tab:
        outcome.ok && 'tab' in outcome
          ? outcome.tab
          : source === 'field'
            ? 'form'
            : null,
    });
  }

  function startResize(event: ReactPointerEvent<HTMLDivElement>): void {
    event.preventDefault();

    const move = (moveEvent: PointerEvent): void => {
      setPinnedWidth(
        Math.min(
          MAX_PINNED_WIDTH,
          Math.max(MIN_PINNED_WIDTH, window.innerWidth - moveEvent.clientX),
        ),
      );
    };
    const up = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function handleComposerKeyDown(
    event: ReactKeyboardEvent<HTMLTextAreaElement>,
  ): void {
    // An IME confirming a word must not send the message.
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !composingRef.current &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      send(draftText);
    }
  }

  // Esc stops a running turn from anywhere inside the panel.
  function handleShellKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
    if (event.key === 'Escape' && running) {
      event.preventDefault();
      void stop();
    }
  }

  // The latest turn can be undone while it made changes and is not undone.
  const lastTurnIndex = turns.length - 1;
  const lastTurnForUndo = turns[lastTurnIndex];
  const undoable =
    !running &&
    lastTurnForUndo !== undefined &&
    lastTurnForUndo.checkpoint !== null &&
    !lastTurnForUndo.undone &&
    lastTurnForUndo.steps.some((step) => step.ok && step.changed);

  useEffect((): void => {
    onUndoableChange?.(undoable);
  }, [onUndoableChange, undoable]);

  // Returns whether there was a turn to undo.
  const undoLatestRef = useRef<() => boolean>((): boolean => false);

  undoLatestRef.current = (): boolean => {
    if (!undoable) {
      return false;
    }

    undoTurn(lastTurnIndex);

    return true;
  };

  useEffect((): void => {
    if (undoRef) {
      undoRef.current = (): void => void undoLatestRef.current();
    }
  }, [undoRef]);

  // ⌘Z / Ctrl+Z outside a text field undoes the whole latest turn, but only
  // while that turn is the latest change: after the user edited, ⌘Z is theirs.
  useEffect((): (() => void) => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.shiftKey ||
        event.altKey ||
        event.key.toLowerCase() !== 'z'
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;

      if (
        target &&
        (target.isContentEditable ||
          ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
      ) {
        return;
      }

      const turn = turnsRef.current[turnsRef.current.length - 1];

      if (
        !turn?.after ||
        diffCheckpoints(turn.after, captureCheckpoint()).length > 0
      ) {
        return;
      }

      if (undoLatestRef.current()) {
        event.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return (): void => window.removeEventListener('keydown', handleKeyDown);
  }, [captureCheckpoint, diffCheckpoints]);

  function focusComposer(): void {
    composerRef.current?.querySelector('textarea')?.focus();
  }

  async function copyMessage(message: UIMessage): Promise<void> {
    await navigator.clipboard.writeText(readMessageText(message));
    setCopiedId(message.id);

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    copyTimerRef.current = window.setTimeout((): void => {
      setCopiedId(null);
      copyTimerRef.current = null;
    }, 2_000);
  }

  // 現在就併入: the model cannot take a new line mid-turn, so the running
  // turn is stopped and the original request goes out again with it.
  function mergeQueued(index: number): void {
    const text = queued[index];
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const combined = lastUser
      ? `${readMessageText(lastUser)}\n\n（補充）${text}`
      : text;

    setQueued((current) => [
      combined,
      ...current.filter((_, candidate) => candidate !== index),
    ]);
    void stop();
  }

  function takeOverWithQueued(index: number): void {
    const text = queued[index];

    setQueued((current) => [
      text,
      ...current.filter((_, candidate) => candidate !== index),
    ]);
    void stop();
  }

  const groupedHistory = useMemo(
    () => groupHistory(history, new Date()),
    [history],
  );

  if (!open) {
    return null;
  }

  const now = new Date();
  const userIndexes = messages
    .map((message, index) => (message.role === 'user' ? index : -1))
    .filter((index) => index >= 0);
  const lastMessage = messages[messages.length - 1];
  const lastAssistantText =
    !running && lastMessage?.role === 'assistant'
      ? readMessageText(lastMessage)
      : '';
  const lastReplyOptions = lastAssistantText
    ? readReplyOptions(lastAssistantText)
    : [];
  const lastNextStep = lastAssistantText
    ? readReplyNextStep(lastAssistantText)
    : null;
  const showChip = chipDismissedFor !== contextKey;
  const stale = contextEvents.some(
    (event) => event.afterMessageCount >= messages.length,
  );
  const title =
    messages.length === 0 ? 'AI 助理' : readConversationTitle(messages);
  const lastTurn = turns[turns.length - 1];
  const composerPlaceholder = running
    ? '繼續說…'
    : lastReplyOptions.length > 0
      ? '或直接打字回答…'
      : placeholder;
  const sidePadding = readInlinePadding(
    mode,
    'var(--mzn-spacing-padding-horizontal-open)',
  );

  /** `n/total` of the running tool within its plan, when the turn has one. */
  function readRunningProgress(): { current: number; total: number } | null {
    const progress = readTurnProgressFor(turns.length - 1, '');

    return progress.total === null
      ? null
      : { current: progress.done + 1, total: progress.total };
  }

  function renderProgressList(
    progress: TurnProgress,
    state: 'failed' | 'running',
  ): ReactElement {
    const renderMark = (row: ProgressRow): ReactElement =>
      row.mark === 'done' ? (
        <Icon color="success" icon={CheckedFilledIcon} size={14} />
      ) : row.mark === 'fail' ? (
        <Icon color="error" icon={ErrorFilledIcon} size={14} />
      ) : row.mark === 'run' ? (
        <Icon color="brand" icon={SpinnerIcon} size={14} spin />
      ) : (
        <Typography color="text-neutral" component="span" variant="caption">
          ○
        </Typography>
      );

    return (
      <div style={STEP_LIST_STYLE}>
        <Typography variant="label-primary-highlight">
          {readProgressTitle(progress, state)}
        </Typography>
        {progress.rows.map((row, index): ReactElement => (
          <div key={`${index}:${row.label}`} style={STEP_ROW_STYLE}>
            {renderMark(row)}
            <Typography
              color={
                row.mark === 'wait'
                  ? 'text-neutral'
                  : row.mark === 'fail'
                    ? 'text-error'
                    : undefined
              }
              ellipsis
              title={row.label}
              variant="body"
            >
              {row.label}
            </Typography>
            {row.mark === 'fail' ? (
              <Badge size="sub" text="失敗" variant="dot-error" />
            ) : row.tabLabel ? (
              <Typography color="text-neutral" variant="caption">
                {row.tabLabel}
              </Typography>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
    );
  }

  function readTurnProgressFor(
    turnIndex: number,
    runningLabel: string | null,
  ): TurnProgress {
    return buildTurnProgress({
      plan: readTurnPlanSteps(messages, userIndexes, turnIndex),
      runningLabel,
      steps: (turns[turnIndex]?.steps ?? []).map((step) => ({
        changed: step.changed,
        kind: step.kind,
        label: step.label,
        ok: step.ok,
        tabLabel: readTabLabel(step.tab),
      })),
    });
  }

  function renderTurnSummary(turnIndex: number): ReactElement | null {
    const turn = turns[turnIndex];
    const isLast = turnIndex === turns.length - 1;

    if (!turn || turn.steps.length === 0) {
      return null;
    }

    const changes = turn.steps.filter((step) => step.changed && step.ok);
    const failed = turn.steps.filter((step) => !step.ok);
    const reads = turn.steps.filter((step) => readStepKind(step) === 'read');
    const runningNow = isLast && running;
    const failedTurn = isLast && Boolean(error);

    // A turn that only read the screen has nothing to report once it ends.
    if (
      !runningNow &&
      changes.length === 0 &&
      failed.length === 0 &&
      reads.length === 0 &&
      !turn.undone
    ) {
      return null;
    }

    const readLabels = [...new Set(reads.map((step) => step.label))];

    return (
      <div style={TURN_SUMMARY_STYLE}>
        {runningNow
          ? renderProgressList(
              readTurnProgressFor(turnIndex, readRunningToolLabel(messages)),
              'running',
            )
          : null}
        {!runningNow && !turn.undone && (failed.length > 0 || failedTurn)
          ? renderProgressList(readTurnProgressFor(turnIndex, null), 'failed')
          : null}
        {runningNow ? null : turn.undone ? (
          <BaseCard
            description={
              turn.conflicts && turn.conflicts.length > 0
                ? `這幾項你之後改過，沒有復原：${turn.conflicts.join('、')}`
                : '模板已回到這一輪開始前的樣子。'
            }
            readOnly
            title="這次變更已復原"
          >
            {turn.redoCheckpoint !== null ? (
              <div style={ROW_STYLE}>
                <Button
                  onClick={(): void => redoTurn(turnIndex)}
                  size="sub"
                  variant="base-secondary"
                >
                  重做
                </Button>
              </div>
            ) : null}
          </BaseCard>
        ) : changes.length > 0 && !failedTurn ? (
          <BaseCard
            description={
              changes.some((step) => step.tab === 'flow')
                ? '畫布上以虛線框標出 AI 改過的節點'
                : undefined
            }
            title={`這次變更 · ${changes.length} 項`}
          >
            <div style={STACK_STYLE}>
              <div
                style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-tiny)' }}
              >
                {changes.map((step): ReactElement => (
                  <div key={step.id} style={STEP_ROW_STYLE}>
                    <Icon color="success" icon={CheckedFilledIcon} size={14} />
                    <Typography ellipsis title={step.label} variant="body">
                      {step.label}
                    </Typography>
                    {step.tab ? (
                      <Button
                        aria-label={`查看：${step.label}`}
                        onClick={(): void =>
                          onShowTab(step.tab as WorkspaceTabKey)
                        }
                        size="minor"
                        variant="base-text-link"
                      >
                        查看
                      </Button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
              {turn.checkpoint !== null || (isLast && onDryRun) ? (
                <div style={ROW_STYLE}>
                  {turn.checkpoint !== null ? (
                    <Button
                      onClick={(): void => undoTurn(turnIndex)}
                      size="sub"
                      variant="base-secondary"
                    >
                      復原這次變更
                    </Button>
                  ) : null}
                  {isLast && onDryRun ? (
                    <Button
                      onClick={onDryRun}
                      size="sub"
                      variant="base-secondary"
                    >
                      試跑
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </BaseCard>
        ) : null}
        {!runningNow && readLabels.length > 0 ? (
          <Accordion
            size="sub"
            title={`參考了：${readLabels.slice(0, 2).join('、')}${
              readLabels.length > 2 ? ` 等 ${readLabels.length} 項` : ''
            }`}
          >
            <div
              style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-tiny)' }}
            >
              {readLabels.map((label) => (
                <Typography color="text-neutral" key={label} variant="caption">
                  {label}
                </Typography>
              ))}
            </div>
          </Accordion>
        ) : null}
        {!runningNow && failed.length > 0 && !turn.undone && !failedTurn ? (
          <>
            <BPMInlineMessage
              content={`有 ${failed.length} 個步驟沒有完成，已完成的保留著。`}
              severity="warning"
            />
            {isLast ? (
              <div style={ROW_STYLE}>
                <Button
                  onClick={(): void =>
                    send(`請重試剩下沒完成的 ${failed.length} 項。`)
                  }
                  size="sub"
                  variant="base-secondary"
                >
                  重試剩下的 {failed.length} 項
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  // 1/2 switch under a reply that has older versions.
  function renderVersionSwitch(turnIndex: number): ReactElement | null {
    const versions = archived[turnIndex] ?? [];

    if (versions.length === 0) {
      return null;
    }

    const total = versions.length + 1;
    const current = viewing[turnIndex] ?? versions.length;
    const go = (target: number): void =>
      setViewing((state) => {
        const rest = Object.fromEntries(
          Object.entries(state).filter(([key]) => key !== String(turnIndex)),
        );

        return target >= versions.length
          ? rest
          : { ...rest, [turnIndex]: target };
      });

    return (
      <div style={ROW_STYLE}>
        <Button
          aria-label="上一個版本"
          disabled={current <= 0}
          icon={ChevronLeftIcon}
          iconType="icon-only"
          onClick={(): void => go(current - 1)}
          size="minor"
          variant="base-ghost"
        />
        <Typography color="text-neutral" variant="caption">
          {current + 1} / {total}
        </Typography>
        <Button
          aria-label="下一個版本"
          disabled={current >= total - 1}
          icon={ChevronRightIcon}
          iconType="icon-only"
          onClick={(): void => go(current + 1)}
          size="minor"
          variant="base-ghost"
        />
        {current < total - 1 ? (
          <>
            <Typography color="text-neutral" variant="caption">
              舊版只供查看，沒有套用到模板
            </Typography>
            {canUseArchivedVersion(turnIndex, current) ? (
              <Button
                onClick={(): void => adoptArchivedVersion(turnIndex, current)}
                size="minor"
                variant="base-secondary"
              >
                改用這一版
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  function renderPlanCard(
    plan: NonNullable<ReturnType<typeof parsePlanReply>>,
    actionable: boolean,
  ): ReactElement {
    return (
      <BaseCard description={plan.summary} title="計畫" readOnly={!actionable}>
        <div style={STACK_STYLE}>
          <ol
            style={{
              display: 'grid',
              gap: 'var(--mzn-spacing-gap-tiny)',
              margin: 0,
              paddingInlineStart: '1.4em',
            }}
          >
            {plan.steps.map((step, index) => (
              <li key={`${index}:${step}`}>
                <Typography component="span" variant="body">
                  {step}
                </Typography>
              </li>
            ))}
          </ol>
          {actionable ? (
            <div style={ROW_STYLE}>
              <Button
                onClick={(): void => send(FOLLOW_UP_TEXT)}
                size="sub"
                variant="base-primary"
              >
                開始建立
              </Button>
              <Button
                onClick={focusComposer}
                size="sub"
                variant="base-secondary"
              >
                修改計畫
              </Button>
            </div>
          ) : null}
        </div>
      </BaseCard>
    );
  }

  function renderUserMessage(
    message: UIMessage,
    viewedPrompt: string | null,
  ): ReactElement {
    const isLastUser =
      message === messages[userIndexes[userIndexes.length - 1]];
    const canEdit = isLastUser && !running && viewedPrompt === null;

    if (editing !== null && isLastUser) {
      return (
        <div
          key={message.id}
          style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-tight)' }}
        >
          <Textarea
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
              setEditing(event.target.value)
            }
            rows={3}
            value={editing}
          />
          <div style={{ ...ROW_STYLE, justifyContent: 'flex-end' }}>
            <Button
              onClick={(): void => setEditing(null)}
              size="sub"
              variant="base-secondary"
            >
              取消
            </Button>
            <Button
              disabled={!editing.trim()}
              onClick={submitEdit}
              size="sub"
              variant="base-primary"
            >
              送出
            </Button>
          </div>
          <Typography color="text-neutral" variant="caption">
            送出時才會復原這輪的變更並重送，取消不影響任何東西。
          </Typography>
        </div>
      );
    }

    return (
      <div
        key={message.id}
        onBlur={(): void => setUserHovered(false)}
        onFocus={(): void => setUserHovered(true)}
        onMouseEnter={(): void => setUserHovered(true)}
        onMouseLeave={(): void => setUserHovered(false)}
        style={{
          justifySelf: 'end',
          display: 'grid',
          gap: 4,
          maxWidth: '85%',
        }}
      >
        <div style={USER_BUBBLE_STYLE}>
          <Typography variant="body">
            {viewedPrompt ?? readMessageText(message)}
          </Typography>
        </div>
        {canEdit ? (
          <div
            style={{
              ...ROW_STYLE,
              justifyContent: 'flex-end',
              opacity: userHovered ? 1 : 0,
            }}
          >
            <Button
              aria-label="編輯"
              icon={EditIcon}
              iconType="icon-only"
              onClick={(): void => setEditing(readMessageText(message))}
              size="minor"
              variant="base-ghost"
            />
          </div>
        ) : null}
      </div>
    );
  }

  function renderAssistantMessage(
    message: UIMessage,
    index: number,
  ): ReactElement {
    const isLast = index === messages.length - 1;
    const fullText = readMessageText(message);
    // The last reply's options show as cards, so their lines are not repeated.
    const withoutOptions =
      isLast && lastReplyOptions.length > 0
        ? readReplyWithoutOptions(fullText)
        : readReplyWithoutNextStep(fullText);
    const plan = isLast && running ? null : parsePlanReply(withoutOptions);
    const text = readReplyWithoutLinks(
      plan ? readReplyWithoutPlan(withoutOptions) : withoutOptions,
    );
    const replyLinks =
      isLast && !running ? resolveReplyLinks(fullText, links ?? []) : [];

    return (
      <div key={message.id} style={{ display: 'grid', gap: 4 }}>
        {text ? <AssistantMarkdown text={text} /> : null}
        {plan ? (
          <div style={stale && isLast ? FADED_STYLE : undefined}>
            {renderPlanCard(plan, isLast && !running && !stale)}
            {stale && isLast ? (
              <Typography color="text-neutral" variant="caption">
                來自上一頁
              </Typography>
            ) : null}
          </div>
        ) : null}
        {replyLinks.length > 0 ? (
          <div style={ROW_STYLE}>
            {replyLinks.map((link) => (
              <Button
                key={link.label}
                onClick={(): void =>
                  onNavigate
                    ? onNavigate(link)
                    : window.location.assign(link.href)
                }
                size="sub"
                variant="base-secondary"
              >
                {link.label}
              </Button>
            ))}
          </div>
        ) : null}
        {text && !(isLast && running) ? (
          <div style={ROW_STYLE}>
            <Button
              aria-label={copiedId === message.id ? '已複製' : '複製'}
              icon={copiedId === message.id ? CheckedIcon : CopyIcon}
              iconType="icon-only"
              onClick={(): void => void copyMessage(message)}
              size="minor"
              variant="base-ghost"
            />
            {copiedId === message.id ? (
              <Typography color="text-neutral" variant="caption">
                已複製
              </Typography>
            ) : null}
            {isLast ? (
              <Button
                aria-label="重新產生"
                icon={RefreshCwIcon}
                iconType="icon-only"
                onClick={requestRegenerate}
                size="minor"
                variant="base-ghost"
              />
            ) : null}
          </div>
        ) : null}
        {isLast && regenPrompt ? (
          <div style={STACK_STYLE}>
            <BPMInlineMessage
              content="重新產生會先復原這一輪已做的變更，再重新回答。"
              severity="info"
            />
            <div style={ROW_STYLE}>
              <Button
                onClick={regenerateLast}
                size="sub"
                variant="base-primary"
              >
                復原並重新產生
              </Button>
              <Button
                onClick={(): void => setRegenPrompt(false)}
                size="sub"
                variant="base-secondary"
              >
                取消
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // An older version of a turn: read-only, never applied.
  function renderArchivedReply(version: ArchivedVersion): ReactElement {
    const changes = version.steps.filter((step) => step.changed && step.ok);

    return (
      <div style={{ ...STACK_STYLE, ...FADED_STYLE }}>
        {version.text ? <AssistantMarkdown text={version.text} /> : null}
        {changes.length > 0 ? (
          <Typography color="text-neutral" variant="caption">
            這個版本曾做過 {changes.length} 項變更，已復原。
          </Typography>
        ) : null}
      </div>
    );
  }

  function renderContextEvent(event: ContextEvent, key: string): ReactElement {
    return (
      <Typography
        color="text-neutral"
        key={key}
        style={CAPTION_CENTER_STYLE}
        variant="caption"
      >
        {event.caption}
      </Typography>
    );
  }

  function renderConversation(): ReactElement {
    const contextCaption = (
      <Typography color="text-neutral" variant="caption">
        {contextLine ?? contextLabel}
      </Typography>
    );

    if (messages.length === 0) {
      return (
        <>
          {contextCaption}
          <div style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-base)' }}>
            {isNewTemplate ? (
              <div
                style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-tight)' }}
              >
                <Typography variant="h3">要建什麼樣的流程？</Typography>
                <Typography color="text-neutral" variant="body">
                  描述誰申請、填什麼、誰簽，我幫你把表單和流程建好。
                </Typography>
              </div>
            ) : (
              <Typography variant="h3">要我幫你做什麼？</Typography>
            )}
            {quickOptions
              .filter((option) => !hiddenStarters.includes(option.id))
              .map((option) => (
                <div
                  key={option.id}
                  style={{
                    display: 'grid',
                    gap: 'var(--mzn-spacing-gap-tight)',
                  }}
                >
                  <BaseCard
                    actionName="照這樣做"
                    description={option.detail ?? `建議依據：${option.basis}`}
                    onActionClick={(): void => send(option.prompt)}
                    title={option.label ?? option.prompt}
                    type="action"
                  >
                    <Badge
                      text={
                        option.consequenceText ??
                        CONSEQUENCE_BADGE[option.consequence].text
                      }
                      variant={CONSEQUENCE_BADGE[option.consequence].variant}
                    />
                  </BaseCard>
                  {option.dismissible ? (
                    <div style={{ justifySelf: 'end' }}>
                      <Button
                        onClick={(): void =>
                          setHiddenStarters(
                            hideStarterId(
                              readSessionStarterStorage(),
                              option.id,
                            ),
                          )
                        }
                        size="minor"
                        variant="base-text-link"
                      >
                        不要再建議這類
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            {quickOptions.length > 0 ? (
              <Typography color="text-neutral" variant="caption">
                {quickOptions.every((option) =>
                  hiddenStarters.includes(option.id),
                )
                  ? '這類建議已隱藏，這個瀏覽分頁內不會再出現。'
                  : '建議依據目前分頁與檢查結果產生。'}
              </Typography>
            ) : null}
          </div>
        </>
      );
    }

    const lastChanges = lastTurn
      ? lastTurn.steps.filter((step) => step.ok && step.changed).length
      : 0;

    // Each turn: its user message, the replies after it, then its summary.
    return (
      <>
        {contextCaption}
        {mode === 'full' && running ? (
          <BPMInlineMessage
            content="AI 改到畫面時，全螢幕會自動縮回釘選，讓你看得到變化；完成後可再展開。"
            severity="info"
          />
        ) : null}
        {messages.map((message, index) => {
          const turnIndex =
            userIndexes.filter((userIndex) => userIndex <= index).length - 1;
          const nextIsUser =
            index === messages.length - 1 ||
            messages[index + 1].role === 'user';
          const versions = archived[turnIndex] ?? [];
          const viewIndex = viewing[turnIndex];
          const viewed =
            viewIndex !== undefined && viewIndex < versions.length
              ? versions[viewIndex]
              : null;
          const firstAssistant =
            message.role === 'assistant' &&
            messages[index - 1]?.role === 'user';
          const events = contextEvents.filter(
            (event) => event.afterMessageCount === index,
          );

          return (
            <div
              key={message.id}
              style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-calm)' }}
            >
              {events.map((event, eventIndex) =>
                renderContextEvent(event, `event-${index}-${eventIndex}`),
              )}
              {message.role === 'user'
                ? renderUserMessage(message, viewed ? viewed.prompt : null)
                : viewed
                  ? firstAssistant
                    ? renderArchivedReply(viewed)
                    : null
                  : renderAssistantMessage(message, index)}
              {nextIsUser && message.role === 'assistant' && turnIndex >= 0 ? (
                <>
                  {viewed ? null : renderTurnSummary(turnIndex)}
                  {renderVersionSwitch(turnIndex)}
                </>
              ) : null}
            </div>
          );
        })}
        {contextEvents
          .filter((event) => event.afterMessageCount >= messages.length)
          .map((event, eventIndex) =>
            renderContextEvent(event, `event-tail-${eventIndex}`),
          )}
        {running ? (
          <div style={STEP_ROW_STYLE}>
            <Icon color="brand" icon={SpinnerIcon} size={14} spin />
            <Typography color="text-neutral" variant="body">
              {readRunningStatus(
                readRunningToolLabel(messages),
                elapsed,
                undefined,
                readRunningProgress(),
              )}
            </Typography>
            <span />
          </div>
        ) : null}
        {queued.map((text, index) => (
          <div
            key={`${index}:${text}`}
            style={{
              display: 'grid',
              gap: 4,
              justifySelf: 'end',
              maxWidth: '85%',
            }}
          >
            <div style={{ ...USER_BUBBLE_STYLE, ...FADED_STYLE }}>
              <Typography variant="body">{text}</Typography>
            </div>
            <div style={{ ...ROW_STYLE, justifyContent: 'flex-end' }}>
              <Typography color="text-neutral" variant="caption">
                等這輪結束後處理
              </Typography>
              <Button
                onClick={(): void => mergeQueued(index)}
                size="minor"
                variant="base-text-link"
              >
                現在就併入
              </Button>
              <Button
                onClick={(): void => takeOverWithQueued(index)}
                size="minor"
                variant="base-text-link"
              >
                停下來改做這個
              </Button>
              <Button
                onClick={(): void =>
                  setQueued((current) =>
                    current.filter((_, candidate) => candidate !== index),
                  )
                }
                size="minor"
                variant="base-text-link"
              >
                取消
              </Button>
            </div>
          </div>
        ))}
        {pending !== null || lastReplyOptions.length > 0 || lastNextStep ? (
          <div
            style={{
              ...STACK_STYLE,
              ...(stale ? FADED_STYLE : {}),
            }}
          >
            {stale ? (
              <Typography color="text-neutral" variant="caption">
                來自上一頁
              </Typography>
            ) : null}
            {pending !== null ? (
              <BaseCard
                description={pending.confirmation.description}
                title={pending.confirmation.title}
              >
                <div style={STACK_STYLE}>
                  {pending.confirmation.details &&
                  pending.confirmation.details.length > 0 ? (
                    <div
                      style={{
                        display: 'grid',
                        gap: 'var(--mzn-spacing-gap-tiny)',
                      }}
                    >
                      {pending.confirmation.details.map((detail) => (
                        <Typography key={detail} variant="body">
                          {detail}
                        </Typography>
                      ))}
                    </div>
                  ) : null}
                  <div style={ROW_STYLE}>
                    <Button
                      onClick={(): void => void confirmPending()}
                      size="sub"
                      variant={
                        pending.confirmation.tone === 'destructive'
                          ? 'destructive-primary'
                          : 'base-primary'
                      }
                    >
                      {pending.confirmation.confirmText ?? '確認'}
                    </Button>
                    <Button
                      onClick={(): void => {
                        onDismissAction?.(pending.confirmation);
                        setPending(null);
                      }}
                      size="sub"
                      variant="base-secondary"
                    >
                      不要
                    </Button>
                  </div>
                </div>
              </BaseCard>
            ) : null}
            {pending?.confirmation.footnote ? (
              <Typography color="text-neutral" variant="caption">
                {pending.confirmation.footnote}
              </Typography>
            ) : null}
            {lastReplyOptions.length > 0 ? (
              <BaseCard title="要用哪一種？">
                <div style={OPTION_LIST_STYLE}>
                  {lastReplyOptions.map((option, optionIndex) => {
                    const { supportingText, text } = splitReplyOption(option);

                    return (
                      <div
                        key={option}
                        style={{
                          display: 'grid',
                          gap: 'var(--mzn-spacing-gap-tiny)',
                        }}
                      >
                        {optionIndex === 0 ? (
                          <Badge text="推薦" variant="dot-success" />
                        ) : null}
                        <SelectionCard
                          checked={false}
                          name="assistant-reply-option"
                          onChange={(): void => send(option)}
                          selector="radio"
                          style={{ boxSizing: 'border-box', width: '100%' }}
                          supportingText={supportingText}
                          supportingTextMaxWidth="100%"
                          text={text}
                          textMaxWidth="100%"
                          value={option}
                        />
                      </div>
                    );
                  })}
                  <Typography color="text-neutral" variant="caption">
                    也可以直接在下方打字回答。
                  </Typography>
                </div>
              </BaseCard>
            ) : null}
            {lastNextStep !== null ? (
              <BaseCard
                actionName="照做"
                description={lastNextStep.reason}
                onActionClick={(): void => send(lastNextStep.title)}
                title={`建議下一步：${lastNextStep.title}`}
                type="action"
              >
                <Badge
                  text={CONSEQUENCE_BADGE.draft.text}
                  variant={CONSEQUENCE_BADGE.draft.variant}
                />
              </BaseCard>
            ) : null}
          </div>
        ) : null}
        {yielded ? (
          <BaseCard
            description="剩下的步驟會依你改過的內容繼續。"
            title={`你剛改了「${yielded.labels.join('、')}」，我先停下來`}
          >
            <div style={ROW_STYLE}>
              <Button
                onClick={(): void => settleYield('continue')}
                size="sub"
                variant="base-primary"
              >
                繼續
              </Button>
              <Button
                onClick={(): void => settleYield('stop')}
                size="sub"
                variant="base-secondary"
              >
                停止，保留目前的
              </Button>
            </div>
          </BaseCard>
        ) : null}
        {voided.map((item, index) => (
          <div key={`${item.id}-${index}`} style={FADED_STYLE}>
            <BaseCard
              readOnly
              title={`確認卡「${item.title}」已因改變方向取消`}
            />
          </div>
        ))}
        {error ? (
          <div style={STACK_STYLE}>
            <BPMInlineMessage
              content={
                lastChanges > 0
                  ? `助理沒有回應，已保留 ${lastChanges} 項完成的變更。`
                  : '助理沒有回應，這次沒有改到任何東西。'
              }
              severity="error"
            />
            <div style={ROW_STYLE}>
              <Button onClick={retryFailed} size="sub" variant="base-primary">
                重試
              </Button>
              {lastTurn &&
              lastTurn.checkpoint !== null &&
              !lastTurn.undone &&
              lastChanges > 0 ? (
                <Button
                  onClick={(): void => undoTurn(turns.length - 1)}
                  size="sub"
                  variant="base-secondary"
                >
                  復原這次變更
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </>
    );
  }

  function renderHistory(): ReactElement {
    return (
      <div style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-base)' }}>
        <Input
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setHistorySearch(event.target.value)
          }
          placeholder="搜尋這個模板的對話"
          value={historySearch}
          variant="search"
        />
        {historyError ? (
          <BPMInlineMessage content={historyError} severity="error" />
        ) : null}
        {groupedHistory.length === 0 ? (
          <Typography color="text-neutral" variant="body">
            這個模板還沒有對話紀錄。
          </Typography>
        ) : null}
        {groupedHistory.map(([group, items]) => (
          <div
            key={group}
            style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-tight)' }}
          >
            <Typography color="text-neutral" variant="caption">
              {group}
            </Typography>
            {items.map((item) => (
              <div
                key={item.id}
                onClick={(): void => void openConversation(item.id)}
                onKeyDown={(event): void => {
                  if (event.key === 'Enter') {
                    void openConversation(item.id);
                  }
                }}
                role="button"
                style={
                  item.id === conversationId
                    ? HISTORY_ROW_OPEN_STYLE
                    : HISTORY_ROW_STYLE
                }
                tabIndex={0}
              >
                <div style={{ display: 'grid', minWidth: 0 }}>
                  <Typography
                    ellipsis
                    variant={
                      item.id === conversationId ? 'body-highlight' : 'body'
                    }
                  >
                    {item.title}
                  </Typography>
                  <Typography color="text-neutral" variant="caption">
                    {formatHistorySubtitle(
                      item.changeCount,
                      item.updatedAt,
                      now,
                    )}
                  </Typography>
                </div>
                <span onClick={(event): void => event.stopPropagation()}>
                  <Dropdown
                    onSelect={(option): void => {
                      if (option.id === 'rename') {
                        setRenaming({ id: item.id, title: item.title });
                      } else {
                        setDeleting({ id: item.id, title: item.title });
                      }
                    }}
                    options={[
                      { id: 'rename', name: '重新命名' },
                      { id: 'delete', name: '刪除' },
                    ]}
                    placement="bottom-end"
                  >
                    <Button
                      aria-label="更多"
                      icon={DotHorizontalIcon}
                      iconType="icon-only"
                      size="minor"
                      variant="base-ghost"
                    />
                  </Dropdown>
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  const stopButton = running && !draftText.trim();

  return (
    <>
      <section
        aria-label="AI 助理"
        onKeyDown={handleShellKeyDown}
        style={readShellStyle(mode, pinnedWidth)}
      >
        {mode === 'pinned' ? (
          <div onPointerDown={startResize} style={RESIZE_HANDLE_STYLE} />
        ) : null}
        <div
          style={{
            ...HEADER_STYLE,
            paddingLeft: readInlinePadding(
              mode,
              'var(--mzn-spacing-padding-horizontal-spacious)',
            ),
            paddingRight: readInlinePadding(
              mode,
              'var(--mzn-spacing-padding-horizontal-base)',
            ),
          }}
        >
          {view === 'history' ? (
            <Button
              aria-label="返回對話"
              icon={LongTailArrowLeftIcon}
              iconType="icon-only"
              onClick={(): void => setView('chat')}
              size="sub"
              variant="base-ghost"
            />
          ) : null}
          <Typography style={TITLE_STYLE} variant="label-primary-highlight">
            {view === 'history' ? '對話紀錄' : title}
          </Typography>
          {view === 'chat' ? (
            <Button
              aria-label="對話紀錄"
              icon={SearchHistoryIcon}
              iconType="icon-only"
              onClick={(): void => setView('history')}
              size="sub"
              variant="base-ghost"
            />
          ) : null}
          <Button
            aria-label="新對話"
            icon={PlusIcon}
            iconType="icon-only"
            onClick={startNewConversation}
            size="sub"
            variant="base-ghost"
          />
          {view === 'chat' && mode !== 'full' ? (
            <Tooltip title={mode === 'pinned' ? '取消釘選' : '釘選到側邊'}>
              {(tooltipProps): ReactElement => (
                <Button
                  {...tooltipProps}
                  aria-label={mode === 'pinned' ? '取消釘選' : '釘選到側邊'}
                  icon={mode === 'pinned' ? PinFilledIcon : PinIcon}
                  iconType="icon-only"
                  onClick={(): void =>
                    changeMode((current) =>
                      current === 'pinned' ? 'float' : 'pinned',
                    )
                  }
                  size="sub"
                  variant="base-ghost"
                />
              )}
            </Tooltip>
          ) : null}
          {view === 'chat' && !compactViewport ? (
            <Button
              aria-label={mode === 'full' ? '縮回' : '全螢幕'}
              icon={mode === 'full' ? MinimizeIcon : MaximizeIcon}
              iconType="icon-only"
              onClick={(): void =>
                changeMode((current) => (current === 'full' ? 'float' : 'full'))
              }
              size="sub"
              variant="base-ghost"
            />
          ) : null}
          <Button
            aria-label="關閉"
            icon={CloseIcon}
            iconType="icon-only"
            onClick={onClose}
            size="sub"
            variant="base-ghost"
          />
        </div>
        <div
          onScroll={(event): void => {
            const target = event.currentTarget;

            setAtBottom(
              target.scrollHeight - target.scrollTop - target.clientHeight < 40,
            );
          }}
          ref={bodyRef}
          style={{
            ...BODY_STYLE,
            paddingLeft: sidePadding,
            paddingRight: sidePadding,
          }}
        >
          {view === 'history' ? renderHistory() : renderConversation()}
          {view === 'chat' && !atBottom ? (
            <div style={JUMP_STYLE}>
              <span style={{ pointerEvents: 'auto' }}>
                <Button
                  aria-label="跳到最新"
                  icon={ChevronDownIcon}
                  iconType="icon-only"
                  onClick={(): void => setAtBottom(true)}
                  size="sub"
                  variant="base-secondary"
                />
              </span>
            </div>
          ) : null}
        </div>
        {view === 'chat' ? (
          <div
            ref={composerRef}
            style={{
              ...COMPOSER_STYLE,
              paddingLeft: readInlinePadding(
                mode,
                'var(--mzn-spacing-padding-horizontal-comfort)',
              ),
              paddingRight: readInlinePadding(
                mode,
                'var(--mzn-spacing-padding-horizontal-comfort)',
              ),
            }}
          >
            {saveError ? (
              <BPMInlineMessage content={saveError} severity="warning" />
            ) : null}
            {showChip || (oldChip !== null && oldChip !== contextLabel) ? (
              <div style={ROW_STYLE}>
                {oldChip !== null && oldChip !== contextLabel ? (
                  <span style={FADED_STYLE}>
                    <Tag
                      label={oldChip}
                      onClose={(): void => setOldChip(null)}
                      type="dismissable"
                    />
                  </span>
                ) : null}
                {showChip ? (
                  <Tag
                    label={contextChip ?? contextLabel}
                    onClose={(): void => setChipDismissedFor(contextKey)}
                    type="dismissable"
                  />
                ) : null}
              </div>
            ) : null}
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
                setDraftText(event.target.value)
              }
              onCompositionEnd={(): void => {
                composingRef.current = false;
              }}
              onCompositionStart={(): void => {
                composingRef.current = true;
              }}
              onKeyDown={handleComposerKeyDown}
              placeholder={composerPlaceholder}
              rows={3}
              value={draftText}
            />
            <div style={BETWEEN_STYLE}>
              <Typography color="text-neutral" variant="caption">
                Enter 送出 · Shift+Enter 換行{running ? ' · Esc 停止' : ''}
              </Typography>
              {stopButton ? (
                <Button
                  aria-label="停止"
                  icon={STOP_ICON}
                  iconType="icon-only"
                  onClick={(): void => void stop()}
                  size="sub"
                  variant="base-secondary"
                />
              ) : (
                <Button
                  aria-label={running ? '排入' : '送出'}
                  disabled={!draftText.trim()}
                  icon={ShortTailArrowUpIcon}
                  iconType="icon-only"
                  onClick={(): void => send(draftText)}
                  size="sub"
                  variant="base-primary"
                />
              )}
            </div>
          </div>
        ) : null}
      </section>
      <Modal
        fullScreen={compactViewport}
        cancelText="取消"
        confirmText="儲存"
        modalType="standard"
        onCancel={(): void => setRenaming(null)}
        onClose={(): void => setRenaming(null)}
        onConfirm={(): void => {
          if (renaming !== null && renaming.title.trim()) {
            void renameBPMAiConversation(
              renaming.id,
              renaming.title.trim(),
            ).then((): Promise<void> => refreshHistory(historySearch));
          }

          setRenaming(null);
        }}
        open={renaming !== null}
        showModalFooter
        showModalHeader
        size="regular"
        title="重新命名對話"
      >
        <Input
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setRenaming((current) =>
              current === null
                ? null
                : { ...current, title: event.target.value },
            )
          }
          value={renaming?.title ?? ''}
          variant="base"
        />
      </Modal>
      <Modal
        fullScreen={compactViewport}
        cancelText="取消"
        confirmButtonProps={{ variant: 'destructive-primary' }}
        confirmText="刪除"
        modalStatusType="warning"
        modalType="standard"
        onCancel={(): void => setDeleting(null)}
        onClose={(): void => setDeleting(null)}
        onConfirm={(): void => {
          if (deleting !== null) {
            const target = deleting;

            void deleteBPMAiConversation(target.id).then((): Promise<void> => {
              if (target.id === conversationId) {
                startNewConversation();
                setView('history');
              }

              return refreshHistory(historySearch);
            });
          }

          setDeleting(null);
        }}
        open={deleting !== null}
        showModalFooter
        showModalHeader
        size="regular"
        supportingText="對話會從紀錄移除。這段對話對模板做的變更不受影響。"
        title={`刪除「${deleting?.title ?? ''}」？`}
      />
    </>
  );
}
