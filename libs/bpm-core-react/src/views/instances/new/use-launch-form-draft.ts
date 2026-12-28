'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormRendererValues } from '@rytass/bpm-core-client/form';
import {
  deleteLaunchFormDraft,
  readLaunchFormDraftsEnabled,
  readLaunchFormVersion,
  readMyLaunchFormDraft,
  saveLaunchFormDraft,
  type LaunchContext,
  type LaunchFormDraftRecord,
  type LaunchFormVersionRecord,
} from '@rytass/bpm-core-client/workflow';
import { formatDateTime } from '../../../lib/format-date-time';
import {
  readRestoredDraft,
  type RestoredDraft,
} from './launch-form-draft-values';
import type { CaseCopyNotice } from './use-case-copy-prefill';

/** A draft not read by then counts as none, so the form is not held back. */
const DRAFT_LOOKUP_TIMEOUT_MS = 5000;

/** The launch page leaves once this is over, whatever the delete does. */
const DRAFT_DELETE_TIMEOUT_MS = 3000;

type DraftLookup =
  /** No drafts here: turned off, an older API, or a failed read. */
  | { readonly status: 'unavailable'; readonly templateId: string }
  | {
      readonly draft: LaunchFormDraftRecord | null;
      /** The version the draft was kept on; `null` when it cannot be read. */
      readonly source: LaunchFormVersionRecord | null;
      readonly status: 'ready';
      readonly templateId: string;
    };

interface DraftState {
  readonly attachments: LaunchFormDraftRecord['attachments'];
  /** The form on screen is the draft: submitting or discarding ends it. */
  readonly current: boolean;
  readonly key: string;
  readonly notice: CaseCopyNotice | null;
  /** `updatedAt` of the draft as this page read or last kept it. */
  readonly savedAt: string | null;
}

export interface LaunchFormDraftControl {
  readonly attachments: LaunchFormDraftRecord['attachments'];
  /** Whether drafts can be kept here. */
  readonly available: boolean;
  /** The form on screen came from, or was kept as, the draft. */
  readonly current: boolean;
  /** `false` when another form was opened meanwhile, which is left alone. */
  readonly discard: () => Promise<boolean>;
  /**
   * After a submission: the draft has become a case. A draft saved elsewhere
   * since stays. Never rejects.
   */
  readonly forget: () => Promise<void>;
  /** Remounts the form when a draft is put in or taken out. */
  readonly key: string | undefined;
  readonly notice: CaseCopyNotice | null;
  /** The form was filled from the draft, not only kept as it. */
  readonly restored: boolean;
  /** The draft is still being read: keep the form off screen. */
  readonly pending: boolean;
  readonly save: (values: FormRendererValues) => Promise<void>;
}

function readRestoredNotice(
  updatedAt: string,
  restored: RestoredDraft,
): CaseCopyNotice {
  const { attachmentLabels, changedLabels, removedLabels } = restored;

  return {
    content: [
      `已帶入 ${formatDateTime(updatedAt)} 存的草稿。`,
      ...(attachmentLabels.length > 0
        ? [`這些欄位的附件請重新上傳：${attachmentLabels.join('、')}。`]
        : []),
      ...(changedLabels.length > 0
        ? [`表單已改版，這些欄位請重新填寫：${changedLabels.join('、')}。`]
        : []),
      ...(removedLabels.length > 0
        ? [`這些欄位已不在目前的表單：${removedLabels.join('、')}。`]
        : []),
    ].join(''),
    severity:
      attachmentLabels.length + changedLabels.length + removedLabels.length > 0
        ? 'warning'
        : 'info',
  };
}

/** `fallback` when `task` has not settled in time; its answer is then ignored. */
function settleWithin<T>(
  task: Promise<T>,
  milliseconds: number,
  fallback: T,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return Promise.race([
    task,
    new Promise<T>((resolve): void => {
      timer = setTimeout((): void => resolve(fallback), milliseconds);
    }),
  ]).finally((): void => clearTimeout(timer));
}

async function lookUpDraft(context: LaunchContext): Promise<DraftLookup> {
  const templateId = context.template.id;

  try {
    // Asked first, so a host that left drafts off is never asked for one.
    if (!(await readLaunchFormDraftsEnabled())) {
      return { status: 'unavailable', templateId };
    }

    const draft = await readMyLaunchFormDraft(templateId);
    const source =
      draft && draft.templateVersionId !== context.templateVersion.id
        ? await readLaunchFormVersion(draft.templateVersionId).catch(
            (): null => null,
          )
        : null;

    return { draft, source, status: 'ready', templateId };
  } catch {
    return { status: 'unavailable', templateId };
  }
}

/**
 * The member's draft of the template on the launch page. It is put in once,
 * before the form is first shown, so nothing the applicant types is replaced.
 * A launch copied from a case is left alone and only told of the draft.
 */
export function useLaunchFormDraft({
  context,
  copying,
  onPrefill,
}: {
  readonly context: LaunchContext | null;
  readonly copying: boolean;
  readonly onPrefill: (values: FormRendererValues) => void;
}): LaunchFormDraftControl {
  const [lookup, setLookup] = useState<DraftLookup | null>(null);
  const [state, setState] = useState<DraftState | null>(null);
  const templateId = context?.template.id ?? null;
  // A copy and a plain launch of one template are two different forms.
  const scope = templateId ? `${templateId}/${copying ? 'copy' : 'new'}` : null;
  // The form on screen now: a slow answer about another one must not touch it.
  const scopeRef = useRef(scope);
  const discardCountRef = useRef(0);

  scopeRef.current = scope;

  useEffect((): (() => void) | undefined => {
    if (!context) {
      setLookup(null);

      return undefined;
    }

    let cancelled = false;

    setLookup(null);
    // Unavailable, not merely empty: saving would replace a draft not seen.
    void settleWithin<DraftLookup>(
      lookUpDraft(context),
      DRAFT_LOOKUP_TIMEOUT_MS,
      { status: 'unavailable', templateId: context.template.id },
    ).then((result): void => {
      if (!cancelled) {
        setLookup(result);
      }
    });

    return (): void => {
      cancelled = true;
    };
  }, [context, copying]);

  useEffect((): void => {
    if (!context || !scope || !lookup || state?.key.startsWith(`${scope}/`)) {
      return;
    }

    if (lookup.templateId !== context.template.id) {
      return;
    }

    const draft = lookup.status === 'ready' ? lookup.draft : null;
    const idle: DraftState = {
      attachments: [],
      current: false,
      key: `${scope}/blank`,
      notice: null,
      savedAt: null,
    };

    // Another template's form was here before: its values do not follow. A copy
    // fills the form itself.
    if (state && !copying) {
      onPrefill({});
    }

    if (!draft || lookup.status !== 'ready') {
      setState(idle);

      return;
    }

    const savedAt = formatDateTime(draft.updatedAt);

    if (copying) {
      setState({
        ...idle,
        notice: {
          content: `這個範本另有一份 ${savedAt} 存的草稿；在這裡存草稿會取代它。`,
          severity: 'info',
        },
      });

      return;
    }

    if (
      draft.templateVersionId !== context.templateVersion.id &&
      !lookup.source
    ) {
      setState({
        ...idle,
        notice: {
          content: `表單已改版，${savedAt} 存的草稿無法帶入；再存草稿會取代它。`,
          severity: 'warning',
        },
      });

      return;
    }

    const restored = readRestoredDraft(draft, context, lookup.source);

    onPrefill(restored.values);
    setState({
      attachments: draft.attachments,
      current: true,
      key: `${scope}/draft`,
      notice: readRestoredNotice(draft.updatedAt, restored),
      savedAt: draft.updatedAt,
    });
  }, [context, copying, lookup, scope, state]);

  const shown = scope && state?.key.startsWith(`${scope}/`) ? state : null;

  return {
    attachments: shown?.attachments ?? [],
    available: shown !== null && lookup?.status === 'ready',
    current: shown?.current ?? false,
    discard: async (): Promise<boolean> => {
      if (!templateId || !scope) {
        return false;
      }

      await deleteLaunchFormDraft(templateId);

      if (scopeRef.current !== scope) {
        return false;
      }

      discardCountRef.current += 1;
      onPrefill({});
      setState({
        attachments: [],
        current: false,
        key: `${scope}/discarded-${discardCountRef.current}`,
        notice: null,
        savedAt: null,
      });

      return true;
    },
    forget: async (): Promise<void> => {
      if (!templateId || !shown?.current) {
        return;
      }

      // The case exists either way; a draft left behind can be discarded.
      await settleWithin(
        deleteLaunchFormDraft(templateId, shown.savedAt).then(
          (): void => undefined,
          (): void => undefined,
        ),
        DRAFT_DELETE_TIMEOUT_MS,
        undefined,
      );
    },
    key: shown?.key,
    notice: shown?.notice ?? null,
    pending: context !== null && shown === null,
    restored: shown?.key === `${scope}/draft`,
    save: async (values): Promise<void> => {
      if (!context || !shown) {
        return;
      }

      const updatedAt = await saveLaunchFormDraft({
        formData: values,
        templateId: context.template.id,
        templateVersionId: context.templateVersion.id,
      });

      if (scopeRef.current !== scope) {
        return;
      }

      setState({
        ...shown,
        current: true,
        savedAt: updatedAt,
        notice: {
          content: `草稿已存（${formatDateTime(updatedAt)}），下次從這個範本發起會自動帶入。`,
          severity: 'info',
        },
      });
    },
  };
}
