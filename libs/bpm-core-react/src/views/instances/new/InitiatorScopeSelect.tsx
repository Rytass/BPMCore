'use client';

import type { ReactElement } from 'react';
import { Select } from '@mezzanine-ui/react';
import { InfoOutlineIcon } from '@mezzanine-ui/icons';
import type { InitiatorOrgUnitScopeOptionRecord } from '@rytass/bpm-core-client/workflow';
import { BPMFormField } from '../../../components/bpm-form-field';

export interface InitiatorScopeSelectProps {
  readonly disabled?: boolean;
  readonly onChange: (orgUnitId: string | null) => void;
  readonly options: readonly InitiatorOrgUnitScopeOptionRecord[];
  readonly value: string | null;
}

/**
 * 組織範圍: which of the organisation trees the applicant belongs to the case
 * looks for managers in. The page shows it only for a member in several
 * trees; cleared means no limit.
 */
export function InitiatorScopeSelect({
  disabled = false,
  onChange,
  options,
  value,
}: InitiatorScopeSelectProps): ReactElement {
  const choices = options.map((option) => ({
    id: option.orgUnitId,
    name: option.name,
  }));

  return (
    <BPMFormField
      label="組織範圍"
      labelInformationIcon={InfoOutlineIcon}
      labelInformationText="你同時屬於多個組織，選一個作為找主管的範圍；不選則不限。"
      name="initiatorOrgUnitScope"
    >
      <Select
        clearable
        disabled={disabled}
        fullWidth
        onChange={(option): void => onChange(option?.id ?? null)}
        options={choices}
        placeholder="不限"
        value={choices.find((choice) => choice.id === value) ?? null}
      />
    </BPMFormField>
  );
}
