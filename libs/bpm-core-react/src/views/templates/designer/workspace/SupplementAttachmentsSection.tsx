'use client';

import { type CSSProperties, type ReactElement, useMemo } from 'react';
import { Checkbox, Section, Select } from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { InfoFilledIcon } from '@mezzanine-ui/icons';
import type { WorkflowSupplementAttachmentsPolicy } from '@rytass/bpm-core-shared/workflow';
import type { PositionRecord } from '@rytass/bpm-core-client/organization';
import {
  PositionOption,
  readPositionOption,
} from '../../../../components/admin-picker-options';
import { BPMFormField } from '../../../../components/bpm-form-field';

export interface SupplementAttachmentsSectionProps {
  readonly disabled?: boolean;
  readonly onChange: (policy: WorkflowSupplementAttachmentsPolicy) => void;
  readonly policy: WorkflowSupplementAttachmentsPolicy;
  readonly positions: readonly PositionRecord[];
}

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
};

const UNKNOWN_POSITION_LABEL = '已不存在的職位';

/**
 * 結案後補件 (ADR 29 §2.1): who may add attachments to an approved or rejected
 * case. Reads and writes the definition's `supplementAttachments`; the host
 * stores the result with the rest of the workflow, so it follows the draft
 * autosave and the publish.
 */
export function SupplementAttachmentsSection({
  disabled = false,
  onChange,
  policy,
  positions,
}: SupplementAttachmentsSectionProps): ReactElement {
  const options = useMemo(
    (): PositionOption[] => positions.map(readPositionOption),
    [positions],
  );
  // An id the position list no longer has stays selected (and removable), so
  // the author sees it instead of publishing a setting that silently refers
  // to nothing; the server refuses it at publish.
  const selected = useMemo(
    (): PositionOption[] =>
      policy.positionIds.map(
        (id): PositionOption =>
          options.find((option) => option.id === id) ?? {
            id,
            name: `${UNKNOWN_POSITION_LABEL} · ${id}`,
          },
      ),
    [options, policy.positionIds],
  );

  return (
    <Section contentHeader={<ContentHeader title="結案後補件" />}>
      <div style={STACK_STYLE}>
        <Checkbox
          checked={policy.allowInitiator}
          disabled={disabled}
          label="申請人可補件"
          onChange={(event): void =>
            onChange({ ...policy, allowInitiator: event.target.checked })
          }
        />
        <Checkbox
          checked={policy.allowApprovers}
          disabled={disabled}
          label="簽核過的人可補件"
          onChange={(event): void =>
            onChange({ ...policy, allowApprovers: event.target.checked })
          }
        />
        <BPMFormField
          labelInformationIcon={InfoFilledIcon}
          labelInformationText="補件當下擔任這些職位的成員，即使沒參與簽核也能讀取並補件。案件核准或退件後才能補件，補件不能刪除或修改。"
          label="指定職位可補件"
          layout={FormFieldLayout.VERTICAL}
          name="supplementPositionIds"
        >
          <Select
            clearable
            disabled={disabled}
            flip
            fullWidth
            menuMaxHeight={320}
            mode="multiple"
            onChange={(next): void =>
              onChange({
                ...policy,
                positionIds: next.map((option) => option.id),
              })
            }
            options={options}
            placeholder="選擇職位"
            value={selected}
          />
        </BPMFormField>
      </div>
    </Section>
  );
}
