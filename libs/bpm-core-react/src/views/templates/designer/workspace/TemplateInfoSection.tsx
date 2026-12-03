'use client';

import {
  type ChangeEvent,
  type CSSProperties,
  type ReactElement,
  useEffect,
  useState,
} from 'react';
import {
  Button,
  Input,
  Section,
  Select,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import {
  type ApprovalTemplateRecord,
  listApprovalTemplateCategoriesPage,
  updateApprovalTemplate,
} from '@rytass/bpm-core-client/template';
import { BPMFormField } from '../../../../components/bpm-form-field';

export interface TemplateInfoSectionProps {
  readonly onSaved: (template: ApprovalTemplateRecord) => void;
  readonly template: ApprovalTemplateRecord;
}

interface CategoryOption {
  readonly id: string;
  readonly name: string;
}

const CATEGORY_PAGE_SIZE = 200;

const FIELDS_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  maxWidth: 640,
};

const ACTIONS_STYLE: CSSProperties = {
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-base)',
};

/** 模板名稱、分類與說明, saved on their own (they are not versioned). */
export function TemplateInfoSection({
  onSaved,
  template,
}: TemplateInfoSectionProps): ReactElement {
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(
    template.categoryId,
  );
  const [categories, setCategories] = useState<readonly CategoryOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect((): void => {
    setName(template.name);
    setDescription(template.description ?? '');
    setCategoryId(template.categoryId);
  }, [template]);

  useEffect((): (() => void) => {
    let active = true;

    listApprovalTemplateCategoriesPage({
      page: 1,
      pageSize: CATEGORY_PAGE_SIZE,
      searchText: '',
      status: 'ACTIVE',
    })
      .then((page): void => {
        if (active) {
          setCategories(
            page.categories.map((category) => ({
              id: category.id,
              name: category.name,
            })),
          );
        }
      })
      .catch((): void => {
        if (active) {
          setCategories([]);
        }
      });

    return (): void => {
      active = false;
    };
  }, []);

  const trimmedName = name.trim();
  const dirty =
    trimmedName !== template.name ||
    description.trim() !== (template.description ?? '') ||
    categoryId !== template.categoryId;
  const selectedCategory =
    categories.find((category) => category.id === categoryId) ??
    (categoryId !== null && template.categoryDetail
      ? { id: categoryId, name: template.categoryDetail.name }
      : null);

  async function save(): Promise<void> {
    setSaving(true);
    setError(null);

    try {
      onSaved(
        await updateApprovalTemplate({
          categoryId,
          description: description.trim() || null,
          id: template.id,
          name: trimmedName,
        }),
      );
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : '儲存失敗',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section contentHeader={<ContentHeader title="模板資訊" />}>
      <div style={FIELDS_STYLE}>
        <BPMFormField label="模板名稱" name="templateName" required>
          <Input
            fullWidth
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setName(event.target.value)
            }
            value={name}
            variant="base"
          />
        </BPMFormField>
        <BPMFormField label="分類" name="templateCategory">
          <Select
            clearable
            fullWidth
            onChange={(option): void =>
              setCategoryId(
                categories.find(
                  (category) =>
                    typeof option === 'object' &&
                    option !== null &&
                    'id' in option &&
                    option.id === category.id,
                )?.id ?? null,
              )
            }
            onClear={(): void => setCategoryId(null)}
            options={[...categories]}
            placeholder="未分類"
            value={selectedCategory}
          />
        </BPMFormField>
        <BPMFormField label="說明" name="templateDescription">
          <Textarea
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
              setDescription(event.target.value)
            }
            placeholder="列表與發起頁會顯示這段說明"
            rows={3}
            value={description}
          />
        </BPMFormField>
        {error ? (
          <Typography color="text-error" variant="body">
            {error}
          </Typography>
        ) : null}
        <div style={ACTIONS_STYLE}>
          <Button
            disabled={!dirty || trimmedName.length === 0 || saving}
            loading={saving}
            onClick={(): void => void save()}
            variant="base-primary"
          >
            儲存模板資訊
          </Button>
        </div>
      </div>
    </Section>
  );
}
