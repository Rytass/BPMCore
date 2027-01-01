'use client';

import { useCompactViewport } from '../../../../lib/responsive';
import { type CSSProperties, type ReactElement, useMemo } from 'react';
import {
  Accordion,
  AutoComplete,
  Button,
  Checkbox,
  RadioGroup,
  Section,
  Select,
  SelectionCard,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import type {
  ApprovalTemplateLaunchMode,
  ApprovalTemplateRecord,
} from '@rytass/bpm-core-client/template';
import type {
  MembershipRecord,
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import {
  OrgUnitPicker,
  PositionPicker,
  readOrgUnitOption,
} from '../../../../components/admin-pickers';
import { BPMFormField } from '../../../../components/bpm-form-field';
import { BPMInlineMessage } from '../../../../components/bpm-inline-message';
import {
  readSelectedOrgUnitOption,
  readSelectedPositionOption,
} from '../approver-resolver-model';
import { ExpressionField } from '../expression/ExpressionField';
import type { InitiatorPolicyDraft } from '../initiator-policy';
import { LAUNCH_MODE_OPTIONS } from '../launch-mode';
import {
  readOrgPositionPickerState,
  readOrgScopedPositions,
} from '../position-scope';
import {
  SupplementAttachmentsSection,
  type SupplementAttachmentsSectionProps,
} from './SupplementAttachmentsSection';
import {
  InitiatorRecallSection,
  type InitiatorRecallSectionProps,
} from './InitiatorRecallSection';
import { InitiatorScopeCheckbox } from './InitiatorScopeCheckbox';
import { TemplateInfoSection } from './TemplateInfoSection';
import {
  TemplateViewerGrantsSection,
  type TemplateViewerGrantsSectionProps,
} from './TemplateViewerGrantsSection';
import type { TemplateInfoDraft } from './use-template-info-draft';
import type { WorkflowExpressionDialect } from '@rytass/bpm-core-shared/workflow';
import { useStableCallback } from '../../../../lib/use-stable-callback';

export type InitiatorChoice =
  'ALL' | 'CUSTOM' | 'ORG_UNIT' | 'ORG_UNIT_POSITION';
export type FormBindingChoice = 'OTHER' | 'OWN';

export interface FormVersionOption {
  readonly id: string;
  readonly name: string;
}

export interface BasicsTabProps {
  readonly advanced: {
    readonly dialect: WorkflowExpressionDialect;
    readonly disabled: boolean;
    readonly formBinding: FormBindingChoice;
    readonly formVersionLoading: boolean;
    readonly formVersionLocked: boolean;
    readonly formVersionOptions: readonly FormVersionOption[];
    readonly onFormBindingChange: (choice: FormBindingChoice) => void;
    readonly onFormVersionChange: (option: FormVersionOption | null) => void;
    readonly onFormVersionSearch: (searchText: string) => void;
    readonly onUpgradeDialect: () => void;
    readonly selectedFormVersion: FormVersionOption | null;
  };
  readonly info: TemplateInfoDraft | null;
  readonly initiator: {
    readonly cel: string | null;
    readonly dialect: WorkflowExpressionDialect;
    readonly draft: InitiatorPolicyDraft;
    readonly formDefinitionVersionId: string | null;
    readonly memberships: readonly MembershipRecord[];
    readonly onCelChange: (cel: string | null) => void;
    readonly onChange: (draft: InitiatorPolicyDraft) => void;
    readonly onChoose: (choice: InitiatorChoice) => void;
    readonly orgUnits: readonly OrgUnitRecord[];
    readonly positions: readonly PositionRecord[];
    /**
     * 主管只從這些組織找, under 指定組織 and 指定職位. Left out, the
     * checkbox is not shown.
     */
    readonly scope?: {
      readonly checked: boolean;
      /** The host's `initiatorOrgUnitScopeEnabled`. */
      readonly hostEnabled: boolean;
      readonly onChange: (checked: boolean) => void;
    };
    readonly today: string;
  };
  readonly launchMode: ApprovalTemplateLaunchMode;
  readonly onLaunchModeChange: (mode: ApprovalTemplateLaunchMode) => void;
  /** 結案後補件 settings (ADR 29); the section is left out without it. */
  readonly supplementAttachments?: SupplementAttachmentsSectionProps;
  readonly initiatorRecall?: InitiatorRecallSectionProps;
  readonly template: ApprovalTemplateRecord | null;
  /** 可查看的部門與職位; the section itself shows only to an administrator. */
  readonly viewerGrants?: TemplateViewerGrantsSectionProps;
}

const COLUMN_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  maxWidth: 880,
  rowGap: 'var(--mzn-spacing-gap-calm)',
  width: '100%',
};

const CARD_GRID_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
};

const CARD_GRID_COMPACT_STYLE: CSSProperties = {
  ...CARD_GRID_STYLE,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

// SelectionCard is content-box: at width 100% its padding and border would
// push it past its grid cell and over the card beside it.
const CARD_STYLE: CSSProperties = { boxSizing: 'border-box', width: '100%' };

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
};

const ORG_ROW_STYLE: CSSProperties = {
  alignItems: 'end',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-comfort)',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
};

const TWO_COLUMN_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-comfort)',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
};

const ONE_COLUMN_STYLE: CSSProperties = {
  ...TWO_COLUMN_STYLE,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

const UPGRADE_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-base)',
};

const ORG_POSITION_INACTIVE_HINT =
  '這個組織範圍內目前沒有擁有此職位的有效會員，請改選其他職位。';

const INITIATOR_CARDS: readonly {
  readonly choice: InitiatorChoice;
  readonly hint: string;
  readonly name: string;
}[] = [
  { choice: 'ALL', hint: '公司內任何人', name: '所有人' },
  { choice: 'ORG_UNIT', hint: '選擇部門，可含下層', name: '指定組織' },
  { choice: 'ORG_UNIT_POSITION', hint: '指定組織內的職位', name: '指定職位' },
  { choice: 'CUSTOM', hint: '以條件式判斷', name: '進階運算式' },
];

const FORM_BINDING_OPTIONS = [
  { id: 'OWN', name: '隨模板一起發布' },
  { id: 'OTHER', name: '改用其他已發布的表單版本' },
];

function readInitiatorChoice(
  draft: InitiatorPolicyDraft,
): InitiatorChoice | null {
  return draft.mode === 'NONE' ? null : draft.mode;
}

function InitiatorDetail({
  initiator,
}: {
  readonly initiator: BasicsTabProps['initiator'];
}): ReactElement | null {
  const { draft, orgUnits, positions } = initiator;
  const orgOptions = useMemo(() => orgUnits.map(readOrgUnitOption), [orgUnits]);
  const selectedOrgOptions = draft.orgUnitIds
    .map((id) => readSelectedOrgUnitOption(orgUnits, id))
    .filter((option): option is NonNullable<typeof option> => option !== null);
  const firstOrgUnitId = draft.orgUnitIds[0] ?? '';

  const scopeCheckbox = initiator.scope ? (
    <InitiatorScopeCheckbox
      checked={initiator.scope.checked}
      hostEnabled={initiator.scope.hostEnabled}
      onChange={initiator.scope.onChange}
    />
  ) : null;

  if (draft.mode === 'ORG_UNIT') {
    return (
      <div style={STACK_STYLE}>
        <div style={ORG_ROW_STYLE}>
          <BPMFormField
            label="組織"
            layout={FormFieldLayout.VERTICAL}
            name="initiatorOrgUnitIds"
            required
          >
            <Select
              clearable
              flip
              fullWidth
              menuMaxHeight={320}
              mode="multiple"
              onChange={(options): void =>
                initiator.onChange({
                  ...draft,
                  orgUnitIds: options.map((option) => option.id),
                })
              }
              options={[...orgOptions]}
              placeholder="選擇組織"
              value={selectedOrgOptions}
            />
          </BPMFormField>
          <Checkbox
            checked={Boolean(draft.includeDescendants)}
            label="包含下層組織"
            onChange={(event): void =>
              initiator.onChange({
                ...draft,
                includeDescendants: event.target.checked,
              })
            }
          />
        </div>
        {scopeCheckbox}
      </div>
    );
  }

  if (draft.mode === 'ORG_UNIT_POSITION') {
    const scopedPositions = readOrgScopedPositions({
      date: initiator.today,
      includeDescendants: Boolean(draft.includeDescendants),
      memberships: initiator.memberships,
      orgUnitId: firstOrgUnitId,
      orgUnits,
      positions,
    });
    const pickerState = readOrgPositionPickerState({
      orgUnitId: firstOrgUnitId,
      positionId: draft.positionId ?? '',
      positions,
      scopedPositions,
    });

    return (
      <div style={STACK_STYLE}>
        <div style={ORG_ROW_STYLE}>
          <BPMFormField
            label="組織"
            layout={FormFieldLayout.VERTICAL}
            name="initiatorOrgUnitId"
            required
          >
            <OrgUnitPicker
              name="initiatorOrgUnitId"
              onChange={(option): void =>
                initiator.onChange({
                  ...draft,
                  orgUnitIds: option ? [option.id] : [],
                  positionId: '',
                })
              }
              orgUnits={orgUnits}
              placeholder="選擇組織"
              value={readSelectedOrgUnitOption(orgUnits, firstOrgUnitId)}
            />
          </BPMFormField>
          <Checkbox
            checked={Boolean(draft.includeDescendants)}
            label="包含下層組織"
            onChange={(event): void =>
              initiator.onChange({
                ...draft,
                includeDescendants: event.target.checked,
                positionId: '',
              })
            }
          />
        </div>
        <BPMFormField
          hintText={
            pickerState.isInactive ? ORG_POSITION_INACTIVE_HINT : undefined
          }
          label="職位"
          layout={FormFieldLayout.VERTICAL}
          name="initiatorPositionId"
          required
        >
          <PositionPicker
            disabled={!firstOrgUnitId}
            name="initiatorPositionId"
            onChange={(option): void =>
              initiator.onChange({ ...draft, positionId: option?.id ?? '' })
            }
            placeholder={firstOrgUnitId ? '選擇職位' : '請先選擇組織'}
            positions={pickerState.options}
            value={readSelectedPositionOption(
              positions,
              draft.positionId ?? '',
            )}
          />
        </BPMFormField>
        {scopeCheckbox}
      </div>
    );
  }

  if (draft.mode === 'CUSTOM') {
    return (
      <ExpressionField
        dialect={initiator.dialect}
        formDefinitionVersionId={initiator.formDefinitionVersionId}
        hintText="可讀 subject（申請人的組織、職位）；空白代表所有人都能發起。"
        label="進階運算式"
        name="initiatorPolicyCel"
        onChange={(value): void =>
          initiator.onCelChange(value.trim() ? value : null)
        }
        usagePoint="INITIATOR_POLICY"
        value={initiator.cel ?? ''}
      />
    );
  }

  return null;
}

/** 基本設定: the template-level settings, one 880px column, left-aligned with the page header like every other tab. */
export function BasicsTab({
  advanced,
  info,
  initiator,
  launchMode,
  onLaunchModeChange,
  supplementAttachments,
  initiatorRecall,
  template,
  viewerGrants,
}: BasicsTabProps): ReactElement {
  const stableSearchFormVersions = useStableCallback(
    async (searchText: string): Promise<void> =>
      advanced.onFormVersionSearch(searchText),
  );
  const compactViewport = useCompactViewport();
  const activeChoice = readInitiatorChoice(initiator.draft);
  const legacyDialect = advanced.dialect === 'cel-legacy';

  return (
    <div style={COLUMN_STYLE}>
      {info !== null && template !== null ? (
        <TemplateInfoSection info={info} template={template} />
      ) : null}
      <Section contentHeader={<ContentHeader title="誰可以發起" />}>
        <div style={STACK_STYLE}>
          <div
            aria-label="發起對象"
            role="radiogroup"
            style={compactViewport ? CARD_GRID_COMPACT_STYLE : CARD_GRID_STYLE}
          >
            {INITIATOR_CARDS.map((card) => (
              <SelectionCard
                checked={activeChoice === card.choice}
                key={card.choice}
                name="initiatorChoice"
                onChange={(): void => initiator.onChoose(card.choice)}
                selector="radio"
                style={CARD_STYLE}
                supportingText={card.hint}
                text={card.name}
                value={card.choice}
              />
            ))}
          </div>
          <InitiatorDetail initiator={initiator} />
        </div>
      </Section>
      <Section contentHeader={<ContentHeader title="發起方式" />}>
        <div
          aria-label="發起方式"
          role="radiogroup"
          style={compactViewport ? CARD_GRID_COMPACT_STYLE : CARD_GRID_STYLE}
        >
          {LAUNCH_MODE_OPTIONS.map((option) => (
            <SelectionCard
              checked={launchMode === option.id}
              key={option.id}
              name="launchMode"
              onChange={(): void => onLaunchModeChange(option.id)}
              selector="radio"
              style={CARD_STYLE}
              supportingText={
                option.id === 'OPEN' ? '出現在發起清單' : '由外部系統呼叫'
              }
              text={option.name}
              value={option.id}
            />
          ))}
        </div>
      </Section>
      {supplementAttachments ? (
        <SupplementAttachmentsSection {...supplementAttachments} />
      ) : null}
      {initiatorRecall ? <InitiatorRecallSection {...initiatorRecall} /> : null}
      {viewerGrants ? <TemplateViewerGrantsSection {...viewerGrants} /> : null}
      <Section>
        <Accordion size="sub" title="進階">
          <div style={STACK_STYLE}>
            <BPMFormField
              hintText={
                advanced.formVersionLocked
                  ? '已設定條件分流條件。請先移除所有條件，才能更換綁定表單版本。'
                  : undefined
              }
              label="表單版本"
              layout={FormFieldLayout.VERTICAL}
              name="formBinding"
            >
              <RadioGroup
                disabled={advanced.disabled || advanced.formVersionLocked}
                name="formBinding"
                onChange={(event): void =>
                  advanced.onFormBindingChange(
                    event.target.value === 'OTHER' ? 'OTHER' : 'OWN',
                  )
                }
                options={FORM_BINDING_OPTIONS}
                value={advanced.formBinding}
              />
            </BPMFormField>
            {advanced.formBinding === 'OTHER' ? (
              <div
                style={compactViewport ? ONE_COLUMN_STYLE : TWO_COLUMN_STYLE}
              >
                <BPMFormField
                  label="已發布的表單版本"
                  layout={FormFieldLayout.VERTICAL}
                  name="formDefinitionVersionId"
                  required
                >
                  <AutoComplete
                    asyncData
                    disabled={advanced.disabled || advanced.formVersionLocked}
                    disabledOptionsFilter
                    emptyText="沒有符合的已發布表單版本"
                    loading={advanced.formVersionLoading}
                    loadingText="搜尋表單版本中..."
                    mode="single"
                    onChange={(option): void =>
                      advanced.onFormVersionChange(option ?? null)
                    }
                    onSearch={stableSearchFormVersions}
                    onVisibilityChange={(open): void => {
                      if (open) {
                        advanced.onFormVersionSearch('');
                      }
                    }}
                    options={[...advanced.formVersionOptions]}
                    placeholder="選擇已發布表單版本"
                    searchDebounceTime={300}
                    value={advanced.selectedFormVersion}
                  />
                </BPMFormField>
              </div>
            ) : null}
            {legacyDialect ? (
              <div style={UPGRADE_ROW_STYLE}>
                <BPMInlineMessage
                  content="運算式為舊版，升級後可使用新版函式。"
                  severity="warning"
                />
                <Button
                  disabled={advanced.disabled}
                  onClick={advanced.onUpgradeDialect}
                  size="sub"
                  variant="base-secondary"
                >
                  升級運算式
                </Button>
              </div>
            ) : null}
          </div>
        </Accordion>
      </Section>
    </div>
  );
}
