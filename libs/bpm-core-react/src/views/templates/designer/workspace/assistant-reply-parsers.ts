/** A plan the assistant proposed: `計畫：<summary>` then a numbered list. */
export interface AssistantPlan {
  readonly steps: readonly string[];
  readonly summary: string;
}

const PLAN_LINE = /^計畫[：:]\s*(.+)$/u;
const PLAN_STEP_LINE = /^\d{1,2}\s*[.)．、]\s*(.+)$/u;
const LINK_LINE = /^前往[：:]\s*(.+)$/u;

/**
 * Reads the plan format: a line `計畫：<摘要>` followed by a numbered list.
 * Returns null when there is no plan line or the list is empty.
 */
export function parsePlanReply(text: string): AssistantPlan | null {
  const lines = text.split('\n').map((line) => line.trim());
  const start = lines.findIndex((line) => PLAN_LINE.test(line));

  if (start < 0) {
    return null;
  }

  const summary = (PLAN_LINE.exec(lines[start]) as RegExpExecArray)[1].trim();
  const steps: string[] = [];

  for (const line of lines.slice(start + 1)) {
    if (line === '' && steps.length === 0) {
      continue;
    }

    const match = PLAN_STEP_LINE.exec(line);

    if (!match) {
      break;
    }

    steps.push(match[1].trim());
  }

  return steps.length > 0 ? { steps, summary } : null;
}

/** A reply without its plan block, which shows as a card. */
export function readReplyWithoutPlan(text: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => PLAN_LINE.test(line.trim()));

  if (start < 0 || parsePlanReply(text) === null) {
    return text;
  }

  let end = start + 1;

  while (end < lines.length) {
    const trimmed = lines[end].trim();

    if (trimmed === '' || PLAN_STEP_LINE.test(trimmed)) {
      end += 1;
    } else {
      break;
    }
  }

  return [...lines.slice(0, start), ...lines.slice(end)]
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

/** The labels of the `前往：<label>` lines a decline may carry. */
export function readReplyLinkLabels(text: string): readonly string[] {
  const labels = text
    .split('\n')
    .map((line) => LINK_LINE.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1].trim());

  return [...new Set(labels)];
}

/** A reply without its `前往：` lines, which show as buttons. */
export function readReplyWithoutLinks(text: string): string {
  return text
    .split('\n')
    .filter((line) => !LINK_LINE.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

/** The `前往：` labels the host offered a destination for. */
export function resolveReplyLinks(
  text: string,
  links: readonly { readonly href: string; readonly label: string }[],
): readonly { readonly href: string; readonly label: string }[] {
  return readReplyLinkLabels(text)
    .map((label) => links.find((link) => link.label === label))
    .filter(
      (link): link is { readonly href: string; readonly label: string } =>
        link !== undefined,
    );
}

/** A tool's name from a UI message part type (`tool-add_node` → `add_node`). */
export function readToolNameFromPartType(type: string): string | null {
  if (type.startsWith('tool-')) {
    return type.slice('tool-'.length);
  }

  return null;
}

/** The status line while a turn runs: the tool in flight, or 思考中. */
export function readRunningStatus(
  toolLabel: string | null,
  elapsedSeconds: number,
  slowAfterSeconds = 8,
  /** Where the turn stands in its plan, when it has one. */
  progress: { readonly current: number; readonly total: number } | null = null,
): string {
  if (elapsedSeconds >= slowAfterSeconds) {
    return `已經 ${elapsedSeconds} 秒，內容比較多…可以先去看別的分頁`;
  }

  if (!toolLabel) {
    return '思考中…';
  }

  return progress
    ? `正在${toolLabel}（${progress.current}/${progress.total}）…`
    : `正在${toolLabel}…`;
}

/** `分頁 · 選取` labels → the caption inserted when the context changed. */
export function describeContextChange(
  previous: string,
  next: string,
): string | null {
  if (previous === next) {
    return null;
  }

  const [previousTab, previousSelection] = previous.split(' · ');
  const [nextTab, nextSelection] = next.split(' · ');

  if (previousTab === nextTab && nextSelection) {
    return `你改選了「${nextSelection}」`;
  }

  if (previousTab === nextTab && previousSelection) {
    return `你取消選取了「${previousSelection}」`;
  }

  return `你剛從「${previous}」切到「${next}」`;
}
