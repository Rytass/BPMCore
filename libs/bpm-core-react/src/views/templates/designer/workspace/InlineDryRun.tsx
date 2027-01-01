'use client';

import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AutoComplete,
  Button,
  Step,
  Stepper,
  Typography,
} from '@mezzanine-ui/react';
import { BPMInlineMessage } from '../../../../components/bpm-inline-message';
import type {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import type { FormRendererValues } from '@rytass/bpm-core-client/form';
import { FormRenderer } from '../../../forms/renderer/FormRendererView';
import type { MemberSelectOption } from '../approver-resolver-model';
import { readDryRunSampleFormData } from '../dry-run-sample-data';
import { useStableCallback } from '../../../../lib/use-stable-callback';

/** How one stage of the dry run ended, already worded for display. */
export interface DryRunStepView {
  readonly description: string;
  readonly id: string;
  readonly state: 'passed' | 'skipped' | 'stopped' | 'waiting';
  readonly title: string;
}

export interface InlineDryRunProps {
  /** The flow or the initiator policy is not valid yet: nothing to run. */
  readonly disabled: boolean;
  /** Result errors of the last run (engine-level, not per step). */
  readonly errors: readonly string[];
  /** The last request's failure. */
  readonly failure: string | null;
  /** Bumped by the page header's 試跑 button: scroll here and focus. */
  readonly focusSignal: number;
  readonly formSchema: FormDefinitionSchema | null;
  /** Who the run starts as before the author picks someone. */
  readonly initialInitiator: MemberSelectOption;
  readonly onRun: (input: {
    readonly formData: Readonly<Record<string, unknown>>;
    readonly initiatorMemberId: string;
  }) => Promise<void>;
  readonly running: boolean;
  readonly searchMembers: (
    query: string,
  ) => Promise<readonly MemberSelectOption[]>;
  /** `null` until a run finished. */
  readonly steps: readonly DryRunStepView[] | null;
  readonly uiSchema: FormUiSchema;
  readonly valid: boolean | null;
}

const COLUMN_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  rowGap: 'var(--mzn-spacing-gap-base)',
};

/**
 * 試跑, inline on the publish tab: pick who applies, fill the form, run the
 * current draft through the dry-run API and read the path as a timeline. No
 * case is created and nothing is sent.
 */
export function InlineDryRun({
  disabled,
  errors,
  failure,
  focusSignal,
  formSchema,
  initialInitiator,
  onRun,
  running,
  searchMembers,
  steps,
  uiSchema,
  valid,
}: InlineDryRunProps): ReactElement {
  const [initiator, setInitiator] =
    useState<MemberSelectOption>(initialInitiator);

  // The default applicant's name arrives after the first render; follow it
  // until the author picks someone else.
  useEffect((): void => {
    setInitiator((current) =>
      current.id === initialInitiator.id ? initialInitiator : current,
    );
  }, [initialInitiator.id, initialInitiator.name]);
  const [candidates, setCandidates] = useState<readonly MemberSelectOption[]>(
    [],
  );
  const [searching, setSearching] = useState(false);
  const fieldSignature = (formSchema?.fields ?? [])
    .map((field) => `${field.fieldKey}:${field.type}`)
    .join('|');
  const [values, setValues] = useState<FormRendererValues>(
    () => readDryRunSampleFormData(formSchema) as FormRendererValues,
  );
  const hostRef = useRef<HTMLDivElement | null>(null);
  const runButtonRef = useRef<HTMLButtonElement | null>(null);

  // A different form (fields added, removed or retyped) gets fresh sample
  // values; edits to the same fields keep what the author typed.
  useEffect((): void => {
    setValues(readDryRunSampleFormData(formSchema) as FormRendererValues);
  }, [fieldSignature]);

  useEffect((): void => {
    if (focusSignal === 0) {
      return;
    }

    hostRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    runButtonRef.current?.focus();
  }, [focusSignal]);

  const stableSearch = useStableCallback(handleSearch);

  async function handleSearch(query: string): Promise<void> {
    setSearching(true);

    try {
      setCandidates(await searchMembers(query));
    } finally {
      setSearching(false);
    }
  }

  const options = useMemo(
    (): readonly MemberSelectOption[] =>
      candidates.some((candidate) => candidate.id === initiator.id)
        ? candidates
        : [initiator, ...candidates],
    [candidates, initiator],
  );
  const currentStep = useMemo((): number => {
    if (steps === null) {
      return 0;
    }

    const open = steps.findIndex(
      (step) => step.state === 'waiting' || step.state === 'stopped',
    );

    return open === -1 ? steps.length : open;
  }, [steps]);

  return (
    <div ref={hostRef} style={COLUMN_STYLE}>
      <Typography variant="label-primary">申請人</Typography>
      <AutoComplete
        asyncData
        disabledOptionsFilter
        emptyText="沒有符合的成員"
        loading={searching}
        loadingText="搜尋成員中..."
        onChange={(option): void => {
          const picked = options.find(
            (candidate) => candidate.id === option?.id,
          );

          if (picked) {
            setInitiator(picked);
          }
        }}
        onSearch={stableSearch}
        onVisibilityChange={(open): void => {
          if (open) {
            void handleSearch('');
          }
        }}
        options={[...options]}
        placeholder="搜尋姓名或信箱"
        searchDebounceTime={300}
        value={initiator}
      />
      {formSchema !== null && formSchema.fields.length > 0 ? (
        <FormRenderer
          onChange={setValues}
          schema={formSchema}
          singleColumn
          uiSchema={uiSchema}
          value={values}
        />
      ) : (
        <Typography color="text-neutral" variant="body">
          表單還沒有欄位，以空白資料試跑。
        </Typography>
      )}
      <div>
        <Button
          disabled={disabled}
          loading={running}
          onClick={(): void =>
            void onRun({ formData: values, initiatorMemberId: initiator.id })
          }
          ref={runButtonRef}
          variant="base-secondary"
        >
          執行試跑
        </Button>
      </div>
      {failure ? <BPMInlineMessage content={failure} severity="error" /> : null}
      {steps !== null ? (
        <>
          <Typography
            color={valid ? 'text-success' : 'text-error'}
            variant="label-primary-highlight"
          >
            {valid ? '試跑通過' : '試跑失敗'}
          </Typography>
          {errors.map((message) => (
            <BPMInlineMessage
              content={message}
              key={message}
              severity="error"
            />
          ))}
          {steps.length > 0 ? (
            <Stepper
              currentStep={currentStep}
              orientation="vertical"
              type="dot"
            >
              {steps.map((step) => (
                <Step
                  description={step.description}
                  disabled={step.state === 'skipped'}
                  error={step.state === 'stopped'}
                  key={step.id}
                  title={step.title}
                />
              ))}
            </Stepper>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
