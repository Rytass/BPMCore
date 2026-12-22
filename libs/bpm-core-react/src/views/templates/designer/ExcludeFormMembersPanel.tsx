import { InfoFilledIcon } from '@mezzanine-ui/icons';
import { Select, Toggle } from '@mezzanine-ui/react';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type {
  ExcludeFormMembersConfig,
  UserTaskNode,
  WorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow';
import type { ChangeEvent, ReactElement } from 'react';
import { BPMFormField } from '../../../components/bpm-form-field';
import {
  EXCLUDE_FORM_MEMBERS_DESCRIPTION,
  EXCLUDE_FORM_MEMBERS_LABEL,
  readDefaultExcludeFormMembers,
  readExcludeFormMembersState,
} from './exclude-form-members-options';

export interface ExcludeFormMembersPanelProps {
  readonly definition: WorkflowDefinition;
  readonly node: UserTaskNode;
  readonly onChange: (config: ExcludeFormMembersConfig | null) => void;
  readonly schema: FormDefinitionSchema | null;
}

/** 避開表單裡選的人: the toggle, the member fields and the empty-stage rule. */
export function ExcludeFormMembersPanel({
  definition,
  node,
  onChange,
  schema,
}: ExcludeFormMembersPanelProps): ReactElement {
  const config = node.data.excludeFormMembers ?? null;
  const state = config
    ? readExcludeFormMembersState(definition, node, schema, config)
    : null;

  return (
    <>
      <BPMFormField
        labelInformationIcon={InfoFilledIcon}
        labelInformationText={EXCLUDE_FORM_MEMBERS_DESCRIPTION}
        label={EXCLUDE_FORM_MEMBERS_LABEL}
        name="excludeFormMembers"
      >
        <Toggle
          checked={Boolean(config)}
          inputProps={{
            id: 'excludeFormMembers',
            name: 'excludeFormMembers',
          }}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange(
              event.target.checked
                ? readDefaultExcludeFormMembers(node.data.approverResolver)
                : null,
            )
          }
        />
      </BPMFormField>
      {config && state ? (
        <>
          <BPMFormField
            hintText={
              state.fieldHints.length > 0
                ? state.fieldHints.join('；')
                : undefined
            }
            label="不能簽核的人取自哪些欄位"
            name="excludeFormMembersFormPaths"
            required
          >
            <Select
              clearable
              mode="multiple"
              onChange={(options): void =>
                onChange({
                  ...config,
                  formPaths: options.map((option) => option.id),
                })
              }
              options={[...state.fieldOptions]}
              overflowStrategy="wrap"
              placeholder="選擇人員選擇欄位"
              value={[...state.selectedFields]}
            />
          </BPMFormField>
          <BPMFormField
            hintText={state.whenEmptyProblem ?? undefined}
            label="避開後沒有人可簽時"
            name="excludeFormMembersWhenEmpty"
            required
          >
            <Select
              clearable={false}
              onChange={(option): void => {
                const picked = state.whenEmptyOptions.find(
                  (candidate) => candidate.id === option?.id,
                );

                if (picked) {
                  onChange({ ...config, whenEmpty: picked.id });
                }
              }}
              options={[...state.whenEmptyOptions]}
              value={
                state.whenEmptyOptions.find(
                  (option) => option.id === config.whenEmpty,
                ) ?? null
              }
            />
          </BPMFormField>
        </>
      ) : null}
    </>
  );
}
