import type { DraftAutosaveStatus } from './use-draft-autosave';

export interface WorkspaceSaveState {
  readonly blockedReason: string | null;
  readonly savedAt: Date | null;
  readonly status: DraftAutosaveStatus;
}

function formatClock(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');

  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const SAVE_STATE_PRIORITY: readonly DraftAutosaveStatus[] = [
  'saving',
  'error',
  'blocked',
  'pending',
  'saved',
  'idle',
];

/**
 * One state for the header from the several things that autosave (the
 * designer draft, the template info): the most urgent status wins, and a
 * `saved` status carries the latest save time of them all.
 */
export function mergeWorkspaceSaveStates(
  states: readonly WorkspaceSaveState[],
): WorkspaceSaveState {
  const top = [...states].sort(
    (a, b) =>
      SAVE_STATE_PRIORITY.indexOf(a.status) -
      SAVE_STATE_PRIORITY.indexOf(b.status),
  )[0];
  const latestSavedAt = states.reduce<Date | null>(
    (latest, state) =>
      state.savedAt !== null && (latest === null || state.savedAt > latest)
        ? state.savedAt
        : latest,
    null,
  );

  return top === undefined
    ? { blockedReason: null, savedAt: null, status: 'idle' }
    : {
        blockedReason: top.blockedReason,
        savedAt: latestSavedAt,
        status: top.status,
      };
}

/** The save half of the status line; `null` when there is nothing to say. */
export function readWorkspaceSaveText(
  state: WorkspaceSaveState,
): string | null {
  if (state.status === 'saving') {
    return '儲存中…';
  }

  if (state.status === 'error') {
    return '自動儲存失敗';
  }

  if (state.status === 'blocked') {
    return state.blockedReason ? '有問題，暫未儲存' : '暫未儲存';
  }

  if (state.status === 'saved' && state.savedAt !== null) {
    return `草稿已自動儲存 ${formatClock(state.savedAt)}`;
  }

  return null;
}

/**
 * The workspace header's sub line, e.g.
 * `已發布 v3 · 有未發布變更 · 草稿已自動儲存 14:32`. A template never
 * published says 尚未發布 and does not call its draft an unpublished change.
 */
export function readWorkspaceStatusLine(input: {
  hasPublishedVersion: boolean;
  hasUnpublishedChanges: boolean;
  publishedVersion: number | null;
  saveState: WorkspaceSaveState;
}): string {
  const publishedPart = input.hasPublishedVersion
    ? input.publishedVersion !== null
      ? `已發布 v${input.publishedVersion}`
      : '已發布'
    : '尚未發布';

  return [
    publishedPart,
    input.hasPublishedVersion && input.hasUnpublishedChanges
      ? '有未發布變更'
      : null,
    readWorkspaceSaveText(input.saveState),
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/** The bound form's version, labelled so it is not mistaken for the template's. */
export function readFormVersionLabel(
  formName: string,
  version: number,
): string {
  return `表單：${formName} v${version}`;
}
