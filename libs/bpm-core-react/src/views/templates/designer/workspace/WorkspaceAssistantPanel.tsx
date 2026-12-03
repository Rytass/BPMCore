'use client';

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
  Badge,
  BaseCard,
  Button,
  Icon,
  InlineMessage,
  Input,
  Modal,
  SelectionCard,
  Tag,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import {
  CheckedFilledIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  EditIcon,
  ErrorFilledIcon,
  MaximizeIcon,
  MinimizeIcon,
  PinFilledIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchHistoryIcon,
  ShortTailArrowUpIcon,
  SpinnerIcon,
  TrashIcon,
} from '@mezzanine-ui/icons';
import type { FormToolConfirmation } from '@rytass/bpm-core-shared';
import {
  type BPMAiConversationSummaryRecord,
  deleteBPMAiConversation,
  listBPMAiConversations,
  readBPMAiConversation,
  renameBPMAiConversation,
  saveBPMAiConversation,
} from '@rytass/bpm-core-client/ai-conversation';
import {
  useWorkspaceChat,
  type WorkspaceToolExecutor,
  type WorkspaceToolOutcome,
} from './use-workspace-chat';
import {
  readWorkspaceTabLabel,
  type WorkspaceTabKey,
} from './workspace-issues';
import { readWorkspaceToolLabel } from './workspace-ai-toolset';

export type AssistantPanelMode = 'float' | 'pinned' | 'full';

/** A suggestion shown when the conversation is empty. */
export interface AssistantQuickOption {
  readonly id: string;
  /** What it will do, in the words sent as the prompt. */
  readonly prompt: string;
  /** Why it is suggested (依據). */
  readonly basis: string;
  readonly consequence: 'view' | 'draft' | 'confirm';
}

export interface WorkspaceAssistantPanelProps<TCheckpoint> {
  readonly api?: string;
  /** Captured when a turn starts; restored by 復原這次變更. */
  readonly createCheckpoint: () => TCheckpoint;
  readonly restoreCheckpoint: (checkpoint: TCheckpoint) => void;
  /** Runs a tool call against the workspace. */
  readonly execute: WorkspaceToolExecutor;
  /** Deletes a field after the user confirmed it on the card. */
  readonly confirmFormDeletion: (
    fieldKey: string,
  ) => Promise<WorkspaceToolOutcome>;
  readonly getScreenContext: () => unknown;
  /** What the composer chip names (current tab and selection). */
  readonly contextLabel: string;
  readonly onClose: () => void;
  /** Opens 試跑流程; omitted while the flow cannot be dry-run. */
  readonly onDryRun?: () => void;
  /** Reports the width the workspace must yield (0 unless pinned). */
  readonly onLayoutChange: (pinnedWidth: number) => void;
  readonly onRunningChange: (running: boolean) => void;
  /** 查看: shows the tab a change belongs to. */
  readonly onShowTab: (tab: WorkspaceTabKey) => void;
  readonly open: boolean;
  readonly placeholder: string;
  readonly quickOptions: readonly AssistantQuickOption[];
  readonly templateId: string;
  /** Lets the parent stop the turn (the workspace banner's 停止). */
  readonly stopRef?: { current: (() => void) | null };
}

interface TurnStep {
  readonly changed: boolean;
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly tab: WorkspaceTabKey | null;
}

interface Turn<TCheckpoint> {
  readonly checkpoint: TCheckpoint | null;
  readonly steps: readonly TurnStep[];
  readonly undone: boolean;
}

interface PendingConfirmation {
  readonly confirmation: FormToolConfirmation;
  readonly turnIndex: number;
}

interface StoredConversation {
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
const SLOW_HINT_MS = 8_000;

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
    .filter((line) => OPTION_LINE.test(line));

  // A model that repeats its reply would otherwise offer each option twice.
  return [...new Set(lines)];
}

/** `a. 部門主管：依申請人所屬部門找主管` → title and supporting text. */
export function splitReplyOption(option: string): {
  readonly supportingText?: string;
  readonly text: string;
} {
  const match = /^(.+?)(?:[：:，]\s*|[（(])(.+?)[）)]?$/u.exec(option);

  return match
    ? { supportingText: match[2], text: match[1] }
    : { text: option };
}

function readConversationTitle(messages: readonly UIMessage[]): string {
  const first = messages.find((message) => message.role === 'user');
  const text = first ? readMessageText(first).trim() : '';

  return text.length > 30 ? `${text.slice(0, 30)}…` : text || '新對話';
}

function readHistoryGroup(updatedAt: string, now: Date): string {
  const updated = new Date(updatedAt);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const days = (startOfToday.getTime() - updated.getTime()) / 86_400_000;

  if (updated >= startOfToday) {
    return '今天';
  }

  return days < 7 ? '過去 7 天' : '更早';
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

const USER_BUBBLE_STYLE: CSSProperties = {
  justifySelf: 'end',
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: '14px 14px 4px 14px',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-comfort)',
  whiteSpace: 'pre-wrap',
};

const ASSISTANT_TEXT_STYLE: CSSProperties = { whiteSpace: 'pre-wrap' };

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

const BACKDROP_STYLE: CSSProperties = {
  background: 'rgba(0, 0, 0, 0.24)',
  inset: 0,
  position: 'fixed',
  zIndex: 999,
};

function readShellStyle(
  mode: AssistantPanelMode,
  pinnedWidth: number,
): CSSProperties {
  if (mode === 'full') {
    return {
      ...SHELL_BASE_STYLE,
      borderRadius: 12,
      bottom: 24,
      left: '50%',
      top: 24,
      transform: 'translateX(-50%)',
      width: `min(${FULL_WIDTH}px, calc(100vw - 48px))`,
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

/**
 * The template workspace assistant: a float / pinned / full panel shell
 * (Mezzanine's Drawer always brings a backdrop, which a side-by-side
 * assistant cannot have), with Mezzanine components inside.
 */
export function WorkspaceAssistantPanel<TCheckpoint>({
  api,
  confirmFormDeletion,
  contextLabel,
  createCheckpoint,
  execute,
  getScreenContext,
  onClose,
  onDryRun,
  onLayoutChange,
  onRunningChange,
  onShowTab,
  open,
  placeholder,
  quickOptions,
  restoreCheckpoint,
  stopRef,
  templateId,
}: WorkspaceAssistantPanelProps<TCheckpoint>): ReactElement | null {
  const [mode, setMode] = useState<AssistantPanelMode>('float');
  const [pinnedWidth, setPinnedWidth] = useState(FLOAT_WIDTH);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [draftText, setDraftText] = useState('');
  const [queued, setQueued] = useState<readonly string[]>([]);
  const [turns, setTurns] = useState<readonly Turn<TCheckpoint>[]>([]);
  const turnsRef = useRef<readonly Turn<TCheckpoint>[]>([]);
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chipDismissedFor, setChipDismissedFor] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [history, setHistory] = useState<
    readonly BPMAiConversationSummaryRecord[]
  >([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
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

  const chat = useWorkspaceChat({
    api,
    execute,
    getScreenContext,
    onToolOutcome: (toolCallId, name, outcome): void => {
      if (outcome.ok && 'confirmation' in outcome) {
        setPending({
          confirmation: outcome.confirmation,
          turnIndex: turnsRef.current.length - 1,
        });
        recordStep({
          changed: false,
          id: toolCallId,
          label: `等你確認：刪除「${outcome.confirmation.fieldLabel}」`,
          ok: true,
          tab: 'form',
        });

        return;
      }

      recordStep({
        changed: outcome.ok ? outcome.changed : false,
        id: toolCallId,
        label: outcome.ok
          ? outcome.label
          : `${readWorkspaceToolLabel(name)}：${outcome.error}`,
        ok: outcome.ok,
        tab: outcome.ok ? outcome.tab : null,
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

  useEffect((): void => {
    onRunningChange(running);
  }, [onRunningChange, running]);

  useEffect((): void => {
    if (stopRef) {
      stopRef.current = (): void => void stop();
    }
  }, [stop, stopRef]);

  useEffect((): void => {
    onLayoutChange(open && mode === 'pinned' ? pinnedWidth : 0);
  }, [mode, onLayoutChange, open, pinnedWidth]);

  // A hint when a turn takes long, so a slow model does not look stuck.
  useEffect((): (() => void) | void => {
    if (!running) {
      setSlow(false);

      return undefined;
    }

    const timer = window.setTimeout((): void => setSlow(true), SLOW_HINT_MS);

    return (): void => window.clearTimeout(timer);
  }, [running]);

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
    (text: string): void => {
      startingRef.current = true;
      const checkpoint = createCheckpoint();

      updateTurns((current) => [
        ...current,
        { checkpoint, steps: [], undone: false },
      ]);
      setPending(null);
      void sendMessage({ text });
    },
    [createCheckpoint, sendMessage, updateTurns],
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
  }, [conversationId, messages, running, templateId, turns]);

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

    restoreCheckpoint(turn.checkpoint);
    updateTurns((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === index ? { ...candidate, undone: true } : candidate,
      ),
    );
  }

  function startNewConversation(): void {
    void stop();
    setMessages([]);
    updateTurns(() => []);
    setConversationId(null);
    setPending(null);
    setQueued([]);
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
          steps: turn.steps,
          undone: turn.undone,
        })),
      );
      lastSavedRef.current = record.messagesJson;
      setConversationId(record.id);
      setPending(null);
      setView('chat');
    } catch {
      setHistoryError('讀不到這段對話。');
    }
  }

  // 重新產生: undo what the last turn changed, then ask again.
  function regenerateLast(): void {
    const lastIndex = turnsRef.current.length - 1;

    undoTurn(lastIndex);
    updateTurns((current) =>
      current.map((turn, index) =>
        index === lastIndex
          ? { checkpoint: turn.checkpoint, steps: [], undone: false }
          : turn,
      ),
    );
    void regenerate();
  }

  // 編輯: only the last prompt; its turn is undone and taken back.
  function editLastPrompt(): void {
    const lastUserIndex = messages
      .map((message) => message.role)
      .lastIndexOf('user');

    if (lastUserIndex < 0) {
      return;
    }

    undoTurn(turnsRef.current.length - 1);
    setDraftText(readMessageText(messages[lastUserIndex]));
    setMessages(messages.slice(0, lastUserIndex));
    updateTurns((current) => current.slice(0, -1));
  }

  async function confirmPending(): Promise<void> {
    if (pending === null) {
      return;
    }

    const { confirmation } = pending;
    const outcome = await confirmFormDeletion(confirmation.fieldKey);

    setPending(null);
    recordStep({
      changed:
        outcome.ok && !('confirmation' in outcome) ? outcome.changed : false,
      id: `confirm-${confirmation.fieldKey}`,
      label: outcome.ok
        ? `已刪除欄位「${confirmation.fieldLabel}」`
        : `刪除失敗：${outcome.error}`,
      ok: outcome.ok,
      tab: 'form',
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
    if (event.key === 'Escape' && running) {
      event.preventDefault();
      void stop();

      return;
    }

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

  async function copyMessage(message: UIMessage): Promise<void> {
    await navigator.clipboard.writeText(readMessageText(message));
    setCopiedId(message.id);
    window.setTimeout((): void => setCopiedId(null), 2_000);
  }

  const groupedHistory = useMemo((): readonly (readonly [
    string,
    readonly BPMAiConversationSummaryRecord[],
  ])[] => {
    const now = new Date();

    return ['今天', '過去 7 天', '更早']
      .map(
        (group) =>
          [
            group,
            history.filter(
              (item) => readHistoryGroup(item.updatedAt, now) === group,
            ),
          ] as const,
      )
      .filter(([, items]) => items.length > 0);
  }, [history]);

  if (!open) {
    return null;
  }

  const userIndexes = messages
    .map((message, index) => (message.role === 'user' ? index : -1))
    .filter((index) => index >= 0);
  const lastMessage = messages[messages.length - 1];
  const lastReplyOptions =
    !running && lastMessage?.role === 'assistant'
      ? readReplyOptions(readMessageText(lastMessage))
      : [];
  const lastNextStep =
    !running && lastMessage?.role === 'assistant'
      ? readReplyNextStep(readMessageText(lastMessage))
      : null;
  const showChip = chipDismissedFor !== contextLabel;
  const title =
    messages.length === 0 ? 'AI 助理' : readConversationTitle(messages);

  function renderTurnSummary(turnIndex: number): ReactElement | null {
    const turn = turns[turnIndex];
    const isLast = turnIndex === turns.length - 1;

    if (!turn || turn.steps.length === 0) {
      return null;
    }

    const changes = turn.steps.filter((step) => step.changed && step.ok);
    const failed = turn.steps.filter((step) => !step.ok);
    const runningNow = isLast && running;

    // A turn that only read the screen has nothing to report once it ends.
    if (
      !runningNow &&
      changes.length === 0 &&
      failed.length === 0 &&
      !turn.undone
    ) {
      return null;
    }

    // While running every step shows; afterwards only what changed or failed.
    const shownSteps = runningNow
      ? turn.steps
      : turn.steps.filter((step) => step.changed || !step.ok);

    return (
      <div style={TURN_SUMMARY_STYLE}>
        {turn.undone ||
        shownSteps.length + (runningNow ? 1 : 0) === 0 ? null : (
          <div style={STEP_LIST_STYLE}>
            <Typography variant="label-primary-highlight">
              {runningNow ? '執行中' : `已執行 ${shownSteps.length} 個動作`}
            </Typography>
            {shownSteps.map((step): ReactElement => (
              <div key={step.id} style={STEP_ROW_STYLE}>
                <Icon
                  color={step.ok ? 'success' : 'error'}
                  icon={step.ok ? CheckedFilledIcon : ErrorFilledIcon}
                  size={14}
                />
                <Typography ellipsis title={step.label} variant="body">
                  {step.label}
                </Typography>
                {step.tab ? (
                  <Button
                    onClick={(): void => onShowTab(step.tab as WorkspaceTabKey)}
                    size="minor"
                    variant="base-text-link"
                  >
                    {readWorkspaceTabLabel(step.tab)}
                  </Button>
                ) : (
                  <span />
                )}
              </div>
            ))}
            {runningNow ? (
              <div style={STEP_ROW_STYLE}>
                <Icon color="brand" icon={SpinnerIcon} size={14} spin />
                <Typography color="text-neutral" variant="body">
                  {slow ? '還在處理，內容較多時會久一點…' : '處理中…'}
                </Typography>
                <span />
              </div>
            ) : null}
          </div>
        )}
        {runningNow ? null : turn.undone ? (
          <BaseCard readOnly title="這次變更已復原" />
        ) : changes.length > 0 ? (
          <BaseCard
            description={
              changes.some((step) => step.tab === 'flow')
                ? '畫布上以虛線框標出 AI 改過的節點'
                : undefined
            }
            title={`這次變更 · ${changes.length} 項`}
          >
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
          </BaseCard>
        ) : null}
        {!runningNow && failed.length > 0 && !turn.undone ? (
          <>
            <InlineMessage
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

  function renderMessage(message: UIMessage, index: number): ReactElement {
    if (message.role === 'user') {
      const isLastUser = index === userIndexes[userIndexes.length - 1];

      return (
        <div
          key={message.id}
          style={{
            justifySelf: 'end',
            display: 'grid',
            gap: 4,
            maxWidth: '85%',
          }}
        >
          <div style={USER_BUBBLE_STYLE}>
            <Typography variant="body">{readMessageText(message)}</Typography>
          </div>
          {isLastUser && !running ? (
            <div style={{ ...ROW_STYLE, justifyContent: 'flex-end' }}>
              <Button
                aria-label="編輯"
                icon={EditIcon}
                iconType="icon-only"
                onClick={editLastPrompt}
                size="minor"
                variant="base-ghost"
              />
            </div>
          ) : null}
        </div>
      );
    }

    const isLast = index === messages.length - 1;
    const fullText = readMessageText(message);
    // The last reply's options show as cards, so their lines are not repeated.
    const text =
      isLast && lastReplyOptions.length > 0
        ? readReplyWithoutOptions(fullText)
        : readReplyWithoutNextStep(fullText);

    return (
      <div key={message.id} style={{ display: 'grid', gap: 4 }}>
        {text ? (
          <Typography style={ASSISTANT_TEXT_STYLE} variant="body">
            {text}
          </Typography>
        ) : null}
        {text && !(isLast && running) ? (
          <div style={ROW_STYLE}>
            <Button
              aria-label={copiedId === message.id ? '已複製' : '複製'}
              icon={CopyIcon}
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
                onClick={regenerateLast}
                size="minor"
                variant="base-ghost"
              />
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  function renderConversation(): ReactElement {
    if (messages.length === 0) {
      return (
        <div style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-base)' }}>
          <Typography variant="h3">要我幫你做什麼？</Typography>
          {quickOptions.map((option) => (
            <BaseCard
              actionName="照這樣做"
              description={`依據：${option.basis}`}
              key={option.id}
              onActionClick={(): void => send(option.prompt)}
              title={option.prompt}
              type="action"
            >
              <Badge
                text={CONSEQUENCE_BADGE[option.consequence].text}
                variant={CONSEQUENCE_BADGE[option.consequence].variant}
              />
            </BaseCard>
          ))}
          {quickOptions.length > 0 ? (
            <Typography color="text-neutral" variant="caption">
              建議依據目前分頁與檢查結果產生。
            </Typography>
          ) : null}
        </div>
      );
    }

    // Each turn: its user message, the replies after it, then its summary.
    return (
      <>
        {messages.map((message, index) => {
          const turnIndex =
            userIndexes.filter((userIndex) => userIndex <= index).length - 1;
          const nextIsUser =
            index === messages.length - 1 ||
            messages[index + 1].role === 'user';

          return (
            <div
              key={message.id}
              style={{ display: 'grid', gap: 'var(--mzn-spacing-gap-calm)' }}
            >
              {renderMessage(message, index)}
              {nextIsUser && message.role === 'assistant' && turnIndex >= 0
                ? renderTurnSummary(turnIndex)
                : null}
              {nextIsUser &&
              message.role === 'user' &&
              index === messages.length - 1 &&
              running ? (
                <Badge text="思考中…" variant="dot-info" />
              ) : null}
            </div>
          );
        })}
        {pending !== null ? (
          <BaseCard
            description={`這些地方還在用它：${pending.confirmation.references
              .map((reference) => reference.description)
              .join('；')}`}
            title={`刪除欄位「${pending.confirmation.fieldLabel}」？`}
          >
            <div style={ROW_STYLE}>
              <Button
                onClick={(): void => void confirmPending()}
                size="sub"
                variant="destructive-primary"
              >
                確認刪除
              </Button>
              <Button
                onClick={(): void => setPending(null)}
                size="sub"
                variant="base-secondary"
              >
                不要刪
              </Button>
            </div>
          </BaseCard>
        ) : null}
        {lastReplyOptions.length > 0 ? (
          <div style={OPTION_LIST_STYLE}>
            {lastReplyOptions.map((option) => {
              const { supportingText, text } = splitReplyOption(option);

              return (
                <SelectionCard
                  checked={false}
                  key={option}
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
              );
            })}
            <Typography color="text-neutral" variant="caption">
              也可以直接在下方打字回答。
            </Typography>
          </div>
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
        {error ? (
          <InlineMessage
            content="助理沒有回應，請稍後再試。"
            severity="error"
          />
        ) : null}
        {queued.map((text, index) => (
          <BaseCard
            description="排隊中，這一輪結束後送出"
            key={`${index}:${text}`}
            title={text}
          >
            <div style={ROW_STYLE}>
              <Button
                onClick={(): void => {
                  setQueued((current) =>
                    current.filter((_, candidate) => candidate !== index),
                  );
                  void stop();
                  setQueued((current) => [text, ...current]);
                }}
                size="sub"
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
                size="sub"
                variant="base-text-link"
              >
                取消
              </Button>
            </div>
          </BaseCard>
        ))}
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
          placeholder="搜尋對話"
          value={historySearch}
          variant="search"
        />
        {historyError ? (
          <InlineMessage content={historyError} severity="error" />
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
              <div key={item.id} style={BETWEEN_STYLE}>
                <Button
                  onClick={(): void => void openConversation(item.id)}
                  size="sub"
                  variant={
                    item.id === conversationId ? 'base-secondary' : 'base-ghost'
                  }
                >
                  {item.title}
                </Button>
                <div style={ROW_STYLE}>
                  <Button
                    aria-label="重新命名"
                    icon={EditIcon}
                    iconType="icon-only"
                    onClick={(): void =>
                      setRenaming({ id: item.id, title: item.title })
                    }
                    size="minor"
                    variant="base-ghost"
                  />
                  <Button
                    aria-label="刪除"
                    icon={TrashIcon}
                    iconType="icon-only"
                    onClick={(): void => setDeletingId(item.id)}
                    size="minor"
                    variant="base-ghost"
                  />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {mode === 'full' ? (
        <div onClick={(): void => setMode('pinned')} style={BACKDROP_STYLE} />
      ) : null}
      <section aria-label="AI 助理" style={readShellStyle(mode, pinnedWidth)}>
        {mode === 'pinned' ? (
          <div onPointerDown={startResize} style={RESIZE_HANDLE_STYLE} />
        ) : null}
        <div style={HEADER_STYLE}>
          <Typography style={TITLE_STYLE} variant="label-primary-highlight">
            {view === 'history' ? '對話紀錄' : title}
          </Typography>
          <Button
            aria-label="對話紀錄"
            icon={SearchHistoryIcon}
            iconType="icon-only"
            onClick={(): void =>
              setView((current) => (current === 'history' ? 'chat' : 'history'))
            }
            size="sub"
            variant={view === 'history' ? 'base-secondary' : 'base-ghost'}
          />
          <Button
            aria-label="新對話"
            icon={PlusIcon}
            iconType="icon-only"
            onClick={startNewConversation}
            size="sub"
            variant="base-ghost"
          />
          <Button
            aria-label={mode === 'pinned' ? '取消釘選' : '釘選'}
            icon={mode === 'pinned' ? PinFilledIcon : PinIcon}
            iconType="icon-only"
            onClick={(): void =>
              setMode((current) => (current === 'pinned' ? 'float' : 'pinned'))
            }
            size="sub"
            variant="base-ghost"
          />
          <Button
            aria-label={mode === 'full' ? '縮回' : '全螢幕'}
            icon={mode === 'full' ? MinimizeIcon : MaximizeIcon}
            iconType="icon-only"
            onClick={(): void =>
              setMode((current) => (current === 'full' ? 'float' : 'full'))
            }
            size="sub"
            variant="base-ghost"
          />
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
          style={BODY_STYLE}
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
          <div style={COMPOSER_STYLE}>
            {saveError ? (
              <InlineMessage content={saveError} severity="warning" />
            ) : null}
            {showChip ? (
              <div style={ROW_STYLE}>
                <Tag
                  label={contextLabel}
                  onClose={(): void => setChipDismissedFor(contextLabel)}
                  type="dismissable"
                />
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
              placeholder={placeholder}
              rows={3}
              value={draftText}
            />
            <div style={BETWEEN_STYLE}>
              <Typography color="text-neutral" variant="caption">
                Enter 送出 · Shift+Enter 換行{running ? ' · Esc 停止' : ''}
              </Typography>
              {running && !draftText.trim() ? (
                <Button
                  onClick={(): void => void stop()}
                  size="sub"
                  variant="base-secondary"
                >
                  停止
                </Button>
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
        cancelText="取消"
        confirmText="刪除"
        modalStatusType="warning"
        modalType="standard"
        onCancel={(): void => setDeletingId(null)}
        onClose={(): void => setDeletingId(null)}
        onConfirm={(): void => {
          if (deletingId !== null) {
            void deleteBPMAiConversation(deletingId).then((): Promise<void> => {
              if (deletingId === conversationId) {
                startNewConversation();
              }

              return refreshHistory(historySearch);
            });
          }

          setDeletingId(null);
        }}
        open={deletingId !== null}
        showModalFooter
        showModalHeader
        size="regular"
        supportingText="對話會從紀錄移除。這段對話對模板做的變更不受影響。"
        title="刪除這段對話？"
      />
    </>
  );
}
