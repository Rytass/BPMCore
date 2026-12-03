/** A step of a finished tool call, as the progress list reads it. */
export interface ProgressSourceStep {
  readonly changed: boolean;
  readonly kind?: 'change' | 'confirm' | 'fail' | 'read';
  readonly label: string;
  readonly ok: boolean;
  /** The workspace tab's name (基本設定…), when the step belongs to one. */
  readonly tabLabel: string | null;
}

export type ProgressMark = 'done' | 'fail' | 'run' | 'wait';

export interface ProgressRow {
  readonly label: string;
  readonly mark: ProgressMark;
  readonly tabLabel: string | null;
}

export interface TurnProgress {
  /** Changes that landed. */
  readonly done: number;
  readonly rows: readonly ProgressRow[];
  /** The plan's size, or null when the turn had no plan card. */
  readonly total: number | null;
}

const TAB_PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/欄位權限|看得到|唯讀|可填/u, '欄位權限'],
  [/簽核流程|流程|關卡|節點|分流|簽核人|主管簽核|知會|連線/u, '簽核流程'],
  [/表單|欄位|檢核|驗證/u, '申請表單'],
  [/名稱|分類|說明|發起|基本設定/u, '基本設定'],
];

/** The tab a free-text plan step most likely belongs to, or null. */
export function inferPlanStepTabLabel(text: string): string | null {
  return TAB_PATTERNS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

function isListedStep(step: ProgressSourceStep): boolean {
  return step.changed || !step.ok || step.kind === 'confirm';
}

/**
 * The step list of a turn: what landed, what is running, and, when the turn
 * started from a plan card, what is still to do. Without a plan the total is
 * unknown and nothing is invented.
 */
export function buildTurnProgress({
  plan,
  runningLabel,
  steps,
}: {
  readonly plan: readonly string[] | null;
  readonly runningLabel: string | null;
  readonly steps: readonly ProgressSourceStep[];
}): TurnProgress {
  const listed = steps.filter(isListedStep);
  const rows: ProgressRow[] = listed.map((step) => ({
    label: step.label,
    mark: step.ok ? 'done' : 'fail',
    tabLabel: step.tabLabel,
  }));
  const done = listed.filter((step) => step.ok && step.changed).length;
  const failed = listed.filter((step) => !step.ok).length;
  const running = runningLabel !== null;

  if (running) {
    rows.push({
      label: runningLabel,
      mark: 'run',
      tabLabel: inferPlanStepTabLabel(runningLabel),
    });
  }

  if (plan === null) {
    return { done, rows, total: null };
  }

  const handled = done + failed + (running ? 1 : 0);

  rows.push(
    ...plan.slice(handled).map((label): ProgressRow => ({
      label,
      mark: 'wait',
      tabLabel: inferPlanStepTabLabel(label),
    })),
  );

  return { done, rows, total: Math.max(plan.length, handled) };
}

/** `執行中 · 2/5`, `完成 2/4`, or the count alone when the total is unknown. */
export function readProgressTitle(
  progress: TurnProgress,
  state: 'failed' | 'running',
): string {
  if (progress.total === null) {
    return state === 'running'
      ? `執行中 · 已完成 ${progress.done} 步`
      : `已完成 ${progress.done} 步`;
  }

  return state === 'running'
    ? `執行中 · ${progress.done}/${progress.total}`
    : `完成 ${progress.done}/${progress.total}`;
}
