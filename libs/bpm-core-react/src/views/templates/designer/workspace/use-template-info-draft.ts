import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ApprovalTemplateRecord,
  updateApprovalTemplate,
} from '@rytass/bpm-core-client/template';
import { type DraftAutosave, useDraftAutosave } from '../use-draft-autosave';

export interface TemplateInfoValues {
  readonly categoryId: string | null;
  readonly description: string;
  readonly name: string;
}

export interface TemplateInfoDraft {
  readonly autosave: DraftAutosave;
  readonly dirty: boolean;
  readonly setCategoryId: (categoryId: string | null) => void;
  readonly setDescription: (description: string) => void;
  readonly setName: (name: string) => void;
  readonly values: TemplateInfoValues;
}

function readValues(template: ApprovalTemplateRecord): TemplateInfoValues {
  return {
    categoryId: template.categoryId,
    description: template.description ?? '',
    name: template.name,
  };
}

export function isTemplateInfoDirty(
  values: TemplateInfoValues,
  template: ApprovalTemplateRecord,
): boolean {
  return (
    values.name.trim() !== template.name ||
    values.description.trim() !== (template.description ?? '') ||
    values.categoryId !== template.categoryId
  );
}

/**
 * 名稱、分類、說明 are not versioned: they save straight to the template
 * through `updateApprovalTemplate`, on a quiet period after the last edit (or
 * at once through `autosave.flush`, which the inputs call on blur). A change
 * made elsewhere (the assistant renaming the template) replaces the fields
 * only while they hold no edit of their own.
 */
export function useTemplateInfoDraft({
  enabled,
  onSaved,
  template,
}: {
  readonly enabled: boolean;
  readonly onSaved: (template: ApprovalTemplateRecord) => void;
  readonly template: ApprovalTemplateRecord | null;
}): TemplateInfoDraft | null {
  const [values, setValues] = useState<TemplateInfoValues | null>(
    template === null ? null : readValues(template),
  );
  const [revision, setRevision] = useState(0);
  const previousTemplateRef = useRef<ApprovalTemplateRecord | null>(template);
  const valuesRef = useRef(values);
  const templateRef = useRef(template);
  const onSavedRef = useRef(onSaved);

  valuesRef.current = values;
  templateRef.current = template;
  onSavedRef.current = onSaved;

  useEffect((): void => {
    const previous = previousTemplateRef.current;

    previousTemplateRef.current = template;

    if (template === null || template === previous) {
      return;
    }

    const current = valuesRef.current;

    if (
      current === null ||
      previous === null ||
      previous.id !== template.id ||
      !isTemplateInfoDirty(current, previous)
    ) {
      setValues(readValues(template));
    }
  }, [template]);

  const edit = useCallback((patch: Partial<TemplateInfoValues>): void => {
    setValues((current) =>
      current === null ? current : { ...current, ...patch },
    );
    setRevision((current) => current + 1);
  }, []);

  const save = useCallback(async (): Promise<void> => {
    const target = templateRef.current;
    const draft = valuesRef.current;

    if (target === null || draft === null) {
      return;
    }

    onSavedRef.current(
      await updateApprovalTemplate({
        categoryId: draft.categoryId,
        description: draft.description.trim() || null,
        id: target.id,
        name: draft.name.trim(),
      }),
    );
  }, []);

  const dirty =
    template !== null &&
    values !== null &&
    isTemplateInfoDirty(values, template);
  const blockedReason =
    values !== null && values.name.trim().length === 0
      ? '模板名稱不可空白'
      : null;
  const autosave = useDraftAutosave({
    blockedReason,
    dirty,
    enabled,
    revision,
    save,
  });

  const setName = useCallback((name: string): void => edit({ name }), [edit]);
  const setDescription = useCallback(
    (description: string): void => edit({ description }),
    [edit],
  );
  const setCategoryId = useCallback(
    (categoryId: string | null): void => edit({ categoryId }),
    [edit],
  );

  if (values === null) {
    return null;
  }

  return { autosave, dirty, setCategoryId, setDescription, setName, values };
}
