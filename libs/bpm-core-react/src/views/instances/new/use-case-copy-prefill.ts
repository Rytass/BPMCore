'use client';

import { useEffect, useState } from 'react';
import type { FormDataSourceValueSnapshots } from '@rytass/bpm-core-shared/form';
import type { FormRendererValues } from '@rytass/bpm-core-client/form';
import {
  readApprovalInstance,
  readApprovalInstanceCaseTitle,
  type ApprovalInstanceRecord,
  type LaunchContext,
} from '@rytass/bpm-core-client/workflow';
import { readCaseCopy, type CaseCopy } from './case-copy';

export interface CaseCopyNotice {
  readonly content: string;
  readonly severity: 'info' | 'warning';
}

export interface CaseCopyPrefill {
  /**
   * Passed to the renderer with the copied values. An empty set of initial
   * values makes every data-source value count as changed, so each one is
   * resolved against its source again instead of being vouched for by the
   * old case's snapshot.
   */
  readonly dataSourceInitialValues?: FormRendererValues;
  /** Names the applied copy; `undefined` on a plain launch. */
  readonly key?: string;
  readonly notice: CaseCopyNotice | null;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  /** The source case is still being read: keep the form off screen. */
  readonly pending: boolean;
}

type AppliedCaseCopy = Omit<CaseCopyPrefill, 'key' | 'pending'> & {
  /** The applicant threw the copied values away. */
  readonly dismissed?: boolean;
  readonly key: string;
};

interface CaseCopySource {
  /** `null` when the case cannot be read. */
  readonly instance: ApprovalInstanceRecord | null;
  readonly instanceId: string;
}

const RECHECK_ALL: FormRendererValues = {};

const UNAVAILABLE_NOTICE: CaseCopyNotice = {
  content: '無法從原本的案件帶入內容，請直接填寫表單。',
  severity: 'warning',
};

function readCopiedNotice(title: string, copy: CaseCopy): CaseCopyNotice {
  return {
    content: [
      `內容從「${title}」帶入，送出前請確認。`,
      ...(copy.attachmentLabels.length > 0
        ? [`附件不會帶過來，請重新上傳：${copy.attachmentLabels.join('、')}。`]
        : []),
      ...(copy.changedLabels.length > 0
        ? [
            `這些欄位沒有帶過來，請重新填寫：${copy.changedLabels.join('、')}。`,
          ]
        : []),
      ...(copy.removedLabels.length > 0
        ? [`這些欄位已不在目前的表單：${copy.removedLabels.join('、')}。`]
        : []),
    ].join(''),
    severity: 'info',
  };
}

/**
 * Fills the launch form from an earlier case, once per case and template, and
 * before the form is first shown, so nothing the applicant types is replaced.
 * Only the applicant's own case of the same template is copied.
 */
export function useCaseCopyPrefill({
  context,
  copyFromInstanceId,
  currentMemberId,
  onPrefill,
  templateId,
}: {
  readonly context: LaunchContext | null;
  readonly copyFromInstanceId: string | null;
  readonly currentMemberId: string | null;
  readonly onPrefill: (values: FormRendererValues) => void;
  readonly templateId: string | null;
}): CaseCopyPrefill & { readonly dismiss: () => void } {
  const key =
    copyFromInstanceId && templateId
      ? `${templateId}/${copyFromInstanceId}`
      : null;
  const [source, setSource] = useState<CaseCopySource | null>(null);
  const [applied, setApplied] = useState<AppliedCaseCopy | null>(null);

  useEffect((): (() => void) | undefined => {
    if (!copyFromInstanceId) {
      return undefined;
    }

    let cancelled = false;

    void readApprovalInstance(copyFromInstanceId)
      .then(({ instance }): ApprovalInstanceRecord => instance)
      .catch((): null => null)
      .then((instance): void => {
        if (!cancelled) {
          setSource({ instance, instanceId: copyFromInstanceId });
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, [copyFromInstanceId]);

  useEffect((): void => {
    if (key === null) {
      // Back on a plain launch: the copied values do not follow.
      if (applied) {
        setApplied(null);
        onPrefill({});
      }

      return;
    }

    if (
      applied?.key === key ||
      !context ||
      context.template.id !== templateId ||
      source?.instanceId !== copyFromInstanceId ||
      !currentMemberId
    ) {
      return;
    }

    const instance = source.instance;
    const sourceSchema = instance?.formDefinitionSnapshot.schema;

    if (
      !instance ||
      !sourceSchema ||
      instance.initiatorMemberId !== currentMemberId ||
      instance.templateId !== templateId
    ) {
      onPrefill({});
      setApplied({ key, notice: UNAVAILABLE_NOTICE });

      return;
    }

    const copy = readCaseCopy({
      definition: context.templateVersion.workflowDefinition,
      schema: context.formVersion.schema,
      sourceData: instance.formData,
      sourceDefinition: instance.workflowSnapshot,
      sourceSchema,
      sourceSnapshots: instance.formDataOptionSnapshot,
    });

    onPrefill(copy.values);
    setApplied({
      dataSourceInitialValues: RECHECK_ALL,
      key,
      notice: readCopiedNotice(readApprovalInstanceCaseTitle(instance), copy),
      optionSnapshots: copy.optionSnapshots,
    });
  }, [applied, context, currentMemberId, key, source]);

  const current = key !== null && applied?.key === key ? applied : null;

  const shown = current?.dismissed ? null : current;

  return {
    dataSourceInitialValues: shown?.dataSourceInitialValues,
    dismiss: (): void =>
      setApplied((copy) => copy && { ...copy, dismissed: true }),
    key: shown?.key,
    notice: shown?.notice ?? null,
    optionSnapshots: shown?.optionSnapshots,
    pending: key !== null && context !== null && current === null,
  };
}
