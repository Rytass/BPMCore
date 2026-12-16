'use client';

import { useCompactViewport } from '../../../../lib/responsive';
import {
  type ChangeEvent,
  type CSSProperties,
  type ReactElement,
  useEffect,
  useState,
} from 'react';
import {
  Input,
  Section,
  Select,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import {
  type ApprovalTemplateRecord,
  listApprovalTemplateCategoriesPage,
} from '@rytass/bpm-core-client/template';
import { BPMFormField } from '../../../../components/bpm-form-field';
import type { TemplateInfoDraft } from './use-template-info-draft';

export interface TemplateInfoSectionProps {
  readonly info: TemplateInfoDraft;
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
};

// FormField caps its data entry at the `wide` container size; this field spans
// the same two columns as the row above it, so lift the cap for it alone.
const FULL_ROW_FIELD_STYLE = {
  '--mzn-spacing-size-container-wide': '100%',
} as CSSProperties;

const TWO_COLUMN_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-comfort)',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
};

const ONE_COLUMN_STYLE: CSSProperties = {
  ...TWO_COLUMN_STYLE,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

/**
 * 模板名稱、分類與說明. They are not versioned and save on their own
 * (`useTemplateInfoDraft`): after a quiet period, or at once on blur.
 */
export function TemplateInfoSection({
  info,
  template,
}: TemplateInfoSectionProps): ReactElement {
  const compactViewport = useCompactViewport();
  const [categories, setCategories] = useState<readonly CategoryOption[]>([]);
  const { autosave, setCategoryId, setDescription, setName, values } = info;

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

  const selectedCategory =
    categories.find((category) => category.id === values.categoryId) ??
    (values.categoryId !== null && template.categoryDetail
      ? { id: values.categoryId, name: template.categoryDetail.name }
      : null);
  const blurFlush = (): void => void autosave.flush();

  return (
    <Section contentHeader={<ContentHeader title="模板資訊" />}>
      <div style={FIELDS_STYLE}>
        <div style={compactViewport ? ONE_COLUMN_STYLE : TWO_COLUMN_STYLE}>
          <BPMFormField
            label="模板名稱"
            layout={FormFieldLayout.VERTICAL}
            name="templateName"
            required
          >
            <Input
              fullWidth
              onBlur={blurFlush}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                setName(event.target.value)
              }
              placeholder="請輸入模板名稱"
              value={values.name}
              variant="base"
            />
          </BPMFormField>
          <BPMFormField
            label="分類"
            layout={FormFieldLayout.VERTICAL}
            name="templateCategory"
          >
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
        </div>
        <BPMFormField
          label="說明"
          layout={FormFieldLayout.VERTICAL}
          name="templateDescription"
          style={FULL_ROW_FIELD_STYLE}
        >
          <Textarea
            fullWidth
            onBlur={blurFlush}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
              setDescription(event.target.value)
            }
            placeholder="顯示在發起清單"
            rows={3}
            value={values.description}
          />
        </BPMFormField>
        {autosave.status === 'error' && autosave.errorMessage ? (
          <Typography color="text-error" variant="body">
            {autosave.errorMessage}
          </Typography>
        ) : null}
      </div>
    </Section>
  );
}
