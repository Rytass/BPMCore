'use client';

import { useCompactViewport } from '../../lib/responsive';
import type { ChangeEvent, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import {
  Input,
  Modal,
  Select,
  SelectionCard,
  Typography,
} from '@mezzanine-ui/react';
import {
  ApprovalTemplateRecord,
  listApprovalTemplates,
} from '@rytass/bpm-core-client/template';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { BPMFormField } from '../../components/bpm-form-field';
import { createTemplateDraft } from './create-template-draft';
import styles from './templates.module.scss';

export interface CreateTemplateCategoryOption {
  readonly categoryId: string | null;
  readonly id: string;
  readonly name: string;
}

export interface CreateTemplateModalProps {
  readonly categoryOptions: readonly CreateTemplateCategoryOption[];
  /** Opens the modal on 複製既有模板 with this template already chosen. */
  readonly initialSource?: {
    readonly id: string;
    readonly name: string;
  } | null;
  readonly onClose: () => void;
  /** Called with the new draft template's id. */
  readonly onCreated: (templateId: string) => void;
  readonly open: boolean;
}

type CreateSource = 'blank' | 'copy';

interface TemplateOption {
  readonly id: string;
  readonly name: string;
}

export function CreateTemplateModal({
  categoryOptions,
  initialSource = null,
  onClose,
  onCreated,
  open,
}: CreateTemplateModalProps): ReactElement {
  const compactViewport = useCompactViewport();

  const [name, setName] = useState('');
  // `undefined` = untouched: defaults to the first category, or 未分類 when
  // there is none. `null` = the user cleared it.
  const [category, setCategory] = useState<
    CreateTemplateCategoryOption | null | undefined
  >(undefined);
  const [source, setSource] = useState<CreateSource>('blank');
  const [sourceTemplate, setSourceTemplate] = useState<TemplateOption | null>(
    null,
  );
  const [templateOptions, setTemplateOptions] = useState<
    readonly TemplateOption[]
  >([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect((): void => {
    if (!open) {
      return;
    }

    setName('');
    setCategory(undefined);
    setSource(initialSource ? 'copy' : 'blank');
    setSourceTemplate(initialSource);
    setError(null);
    void listApprovalTemplates()
      .then((templates): void => {
        setTemplateOptions(templates.map(readTemplateOption));
      })
      .catch((): void => {
        setTemplateOptions([]);
      });
  }, [open]);

  const selectedCategory =
    category === undefined ? (categoryOptions[0] ?? null) : category;
  const trimmedName = name.trim();
  const canSubmit =
    trimmedName.length > 0 && (source === 'blank' || sourceTemplate !== null);

  const submit = async (): Promise<void> => {
    if (!canSubmit) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const templateId = await createTemplateDraft({
        categoryId: selectedCategory?.categoryId ?? null,
        name: trimmedName,
        sourceTemplateId:
          source === 'copy' ? (sourceTemplate?.id ?? null) : null,
      });

      onCreated(templateId);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : '建立失敗',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      fullScreen={compactViewport}
      cancelText="取消"
      confirmButtonProps={{ disabled: !canSubmit }}
      confirmText="建立並進入工作區"
      loading={saving}
      modalType="standard"
      onCancel={onClose}
      onClose={onClose}
      onConfirm={(): void => {
        void submit();
      }}
      open={open}
      showModalFooter
      showModalHeader
      size="regular"
      title="建立模板"
    >
      <div className={styles.templateModalFields}>
        <div className={styles.createNameCategoryRow}>
          <BPMFormField
            label="模板名稱"
            layout={FormFieldLayout.VERTICAL}
            name="createTemplateName"
            required
          >
            <Input
              fullWidth
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                setName(event.target.value)
              }
              placeholder="例如：加班申請"
              value={name}
              variant="base"
            />
          </BPMFormField>
          <BPMFormField
            label="分類"
            layout={FormFieldLayout.VERTICAL}
            name="createTemplateCategory"
          >
            <Select
              clearable
              fullWidth
              onChange={(option): void =>
                setCategory(readCategory(option, categoryOptions))
              }
              onClear={(): void => setCategory(null)}
              options={[...categoryOptions]}
              placeholder="未分類"
              value={selectedCategory}
            />
          </BPMFormField>
        </div>
        <BPMFormField
          label="內容"
          layout={FormFieldLayout.VERTICAL}
          name="createTemplateSource"
        >
          <div className={styles.createSourceCards}>
            <SelectionCard
              checked={source === 'blank'}
              name="createTemplateSource"
              onChange={(): void => setSource('blank')}
              selector="radio"
              text="空白模板"
              value="blank"
            />
            <SelectionCard
              checked={source === 'copy'}
              name="createTemplateSource"
              onChange={(): void => setSource('copy')}
              selector="radio"
              text="複製既有模板"
              value="copy"
            />
          </div>
        </BPMFormField>
        {source === 'copy' ? (
          <BPMFormField
            label="來源模板"
            layout={FormFieldLayout.VERTICAL}
            name="createTemplateSourceId"
            required
          >
            <Select
              clearable={false}
              fullWidth
              onChange={(option): void =>
                setSourceTemplate(readTemplate(option, templateOptions))
              }
              options={[...templateOptions]}
              placeholder="選擇要複製的模板"
              value={sourceTemplate}
            />
          </BPMFormField>
        ) : null}
        {error ? (
          <Typography color="text-error" variant="body">
            {error}
          </Typography>
        ) : null}
      </div>
    </Modal>
  );
}

function readTemplateOption(template: ApprovalTemplateRecord): TemplateOption {
  return { id: template.id, name: template.name };
}

function readOptionId(value: unknown): string | null {
  return typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string'
    ? value.id
    : null;
}

function readCategory(
  value: unknown,
  options: readonly CreateTemplateCategoryOption[],
): CreateTemplateCategoryOption | null {
  const id = readOptionId(value);

  return options.find((option) => option.id === id) ?? null;
}

function readTemplate(
  value: unknown,
  options: readonly TemplateOption[],
): TemplateOption | null {
  const id = readOptionId(value);

  return options.find((option) => option.id === id) ?? null;
}
