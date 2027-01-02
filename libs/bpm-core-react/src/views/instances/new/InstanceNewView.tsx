'use client';

import {
  BPMResponsiveTable,
  useCompactViewport,
  type BPMResponsiveColumn,
} from '../../../lib/responsive';
import {
  CSSProperties,
  ReactElement,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Button,
  Modal,
  PageHeader,
  Section,
  SectionGroup,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { CheckedIcon } from '@mezzanine-ui/icons';
import type { TableActions } from '@mezzanine-ui/core/table';
import { BPMInlineMessage } from '../../../components/bpm-inline-message';
import {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormFieldOption,
} from '@rytass/bpm-core-shared/form';
import {
  buildFormRendererValues,
  focusFormRendererField,
  FormRendererValues,
  validateFormRendererValuesInWorker,
} from '@rytass/bpm-core-client/form';
import {
  InitiatorOrgUnitScopeOptionRecord,
  LaunchContext,
  LaunchableTemplateRecord,
  listInitiatorOrgUnitScopeOptions,
  listLaunchableTemplates,
  readFormDataCaseTitle,
  readLaunchContext,
  submitApprovalInstance,
  uploadAttachment,
} from '@rytass/bpm-core-client/workflow';
import {
  readApplicantFormSchema,
  readApplicantSubmission,
} from '../approver-filled-form';
import {
  readCaseTitleOptionNames,
  readCaseTitleValues,
} from '../case-title-values';
import { formatDateTime } from '../../../lib/format-date-time';
import { useAuth } from '../../../lib/auth-provider';
import { useBPMLanguage } from '../../../lib/language-provider';
import { useReadFormDateRuleClock } from '../../../lib/use-form-date-rule-clock';
import { useRouterAdapter } from '../../../lib/router-adapter';
import { useBPMRoutes } from '../../../lib/routes-config';
import { FormRenderer } from '../../forms/renderer/FormRendererView';
import {
  readFormDataSourceSubmissionBlockMessage,
  type FormDataSourceFieldState,
} from '../../forms/renderer/form-data-source-field';
import { useFileUploadFieldStates } from '../../forms/renderer/file-upload-field';
import { readErrorMessage } from '../instance-error-message';
import { InitiatorScopeSelect } from './InitiatorScopeSelect';
import { SubmissionApproverPreview } from './SubmissionApproverPreview';
import { useCaseCopyPrefill } from './use-case-copy-prefill';
import { useLaunchFormDraft } from './use-launch-form-draft';

/**
 * Nothing vouches for a data-source value in a draft: each is resolved against
 * its source again.
 */
const DRAFT_INITIAL_VALUES: FormRendererValues = {};

const FORM_SECTION_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

type LaunchableTemplateRow = Readonly<
  Record<string, unknown> &
    LaunchableTemplateRecord & {
      key: string;
      versionLabel: string;
    }
>;

export interface InstanceNewViewProps {
  /**
   * A case of the current member's to take the form's values from. The page
   * reads it from `?copyFrom=`. It only applies together with `templateId`,
   * and only for a case of that template; nothing is created until the
   * applicant submits.
   */
  readonly copyFromInstanceId?: string | null;
  /**
   * Optional template id pre-selected by the host. The Server Component
   * page should read `?templateId=` from its `searchParams` and pass the
   * value through this prop.
   */
  readonly templateId?: string | null;
  /**
   * For a host whose members can belong to more than one organisation tree:
   * the units the submission limits the initiator's memberships to when the
   * case looks for managers (each unit, everything below it and the units
   * above it; other branches and trees drop out). Absent or `null` submits
   * without a scope; the server refuses an empty list. A scope needs a
   * server whose host turned `initiatorOrgUnitScopeEnabled` on; otherwise
   * the submission answers 400.
   */
  readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
}

/**
 * Framework-agnostic view for the BPM "發起簽核" launch page. Mechanical port
 * of `apps/client/src/app/instances/new/page.tsx` — picks a launchable
 * template and submits the launch form.
 */
export function InstanceNewView(
  props: InstanceNewViewProps = {},
): ReactElement {
  return (
    <Suspense fallback={<NewApprovalInstanceLoading />}>
      <NewApprovalInstanceContent
        copyFromInstanceId={props.copyFromInstanceId ?? null}
        initiatorOrgUnitScopeIds={props.initiatorOrgUnitScopeIds ?? null}
        templateId={props.templateId ?? undefined}
      />
    </Suspense>
  );
}

function NewApprovalInstanceContent({
  copyFromInstanceId,
  initiatorOrgUnitScopeIds,
  templateId: templateIdProp,
}: {
  readonly copyFromInstanceId: string | null;
  readonly initiatorOrgUnitScopeIds: readonly string[] | null;
  readonly templateId?: string;
}): ReactElement {
  const language = useBPMLanguage();
  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const { member } = useAuth();
  const currentMemberId = member?.memberId ?? null;
  const templateId = templateIdProp ?? null;
  const [context, setContext] = useState<LaunchContext | null>(null);
  const [formValues, setFormValues] = useState<FormRendererValues>({});
  const [templates, setTemplates] = useState<
    readonly LaunchableTemplateRecord[]
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<
    Readonly<Record<string, string>>
  >({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const compactViewport = useCompactViewport();
  const [dataSourceStates, setDataSourceStates] = useState<
    Readonly<
      Record<
        string,
        Pick<FormDataSourceFieldState, 'hasValue' | 'selectionExpired' | 'status'> &
          { readonly selectedOptions?: readonly FormFieldOption[] }
      >
    >
  >({});
  // The organisation trees the applicant may choose between; empty (no
  // choice shown) unless the host allows scopes, the template leaves the scope
  // to the applicant, and the applicant sits in more than one tree. A host
  // that passes `initiatorOrgUnitScopeIds` has already chosen.
  const [scopeOptions, setScopeOptions] = useState<
    readonly InitiatorOrgUnitScopeOptionRecord[]
  >([]);
  const [scopeChoiceId, setScopeChoiceId] = useState<string | null>(null);
  const fileUploads = useFileUploadFieldStates();
  const readFormDateRuleClock = useReadFormDateRuleClock();
  const caseCopy = useCaseCopyPrefill({
    context,
    copyFromInstanceId,
    currentMemberId,
    onPrefill: setFormValues,
    templateId,
  });
  const draft = useLaunchFormDraft({
    context,
    copying: copyFromInstanceId !== null,
    onPrefill: setFormValues,
  });
  const prefillPending = caseCopy.pending || draft.pending;

  // The form the applicant sees: approver-filled fields are not theirs to fill
  // (the server drops them), so they are left out of everything below.
  const applicantSchema = useMemo(
    () =>
      context
        ? readApplicantFormSchema(
            context.formVersion.schema,
            context.templateVersion.workflowDefinition,
          )
        : null,
    [context],
  );

  const handleDataSourceStateChange = useCallback(
    (
      fieldKey: string,
      state: Pick<
        FormDataSourceFieldState,
        'hasValue' | 'invalidValues' | 'selectionExpired' | 'status'
      > & { readonly selectedOptions?: readonly FormFieldOption[] },
    ): void => {
      setDataSourceStates((currentStates) => {
        const currentState = currentStates[fieldKey];

        if (
          currentState?.hasValue === state.hasValue &&
          currentState.selectionExpired === (state.selectionExpired === true) &&
          currentState.status === state.status &&
          JSON.stringify(currentState.selectedOptions) ===
            JSON.stringify(state.selectedOptions)
        ) {
          return currentStates;
        }

        return {
          ...currentStates,
          [fieldKey]: {
            hasValue: state.hasValue,
            selectedOptions: state.selectedOptions,
            selectionExpired: state.selectionExpired === true,
            status: state.status,
          },
        };
      });
    },
    [],
  );

  const contextTemplateId = context?.template.id ?? null;

  useEffect((): (() => void) => {
    let cancelled = false;

    if (!contextTemplateId || initiatorOrgUnitScopeIds) {
      setScopeOptions([]);
      setScopeChoiceId(null);

      return (): void => undefined;
    }

    // A server that does not know the query answers an error: no choice.
    void listInitiatorOrgUnitScopeOptions(contextTemplateId)
      .catch((): readonly InitiatorOrgUnitScopeOptionRecord[] => [])
      .then((options): void => {
        if (!cancelled) {
          setScopeOptions(options);
          setScopeChoiceId(options[0]?.orgUnitId ?? null);
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, [contextTemplateId, initiatorOrgUnitScopeIds]);

  useEffect((): void => {
    if (!templateId) {
      void refreshTemplates();

      return;
    }

    void refreshContext(templateId);
  }, [templateId]);

  const rows = useMemo(
    (): LaunchableTemplateRow[] =>
      templates.map((template) => ({
        ...template,
        key: template.id,
        updatedAt: formatDateTime(template.updatedAt),
        versionLabel: `v${template.version}`,
      })),
    [templates],
  );
  const columns = useMemo(
    (): BPMResponsiveColumn<LaunchableTemplateRow>[] => [
      { dataIndex: 'name', key: 'name', title: '模板名稱' },
      {
        dataIndex: 'versionLabel',
        key: 'versionLabel',
        title: '發布版本',
        width: 120,
      },
      {
        dataIndex: 'updatedAt',
        key: 'updatedAt',
        title: '更新時間',
        width: 220,
      },
    ],
    [],
  );
  const tableActions = useMemo(
    (): TableActions<LaunchableTemplateRow> => ({
      render: (
        record,
      ): ReturnType<TableActions<LaunchableTemplateRow>['render']> => [
        {
          name: '發起',
          onClick: (): void =>
            router.push(routes.caseNew(record.id)),
          variant: 'base-primary',
        },
      ],
      variant: 'base-secondary',
      width: 88,
    }),
    [router],
  );

  async function refreshTemplates(): Promise<void> {
    setLoading(true);
    setError(null);
    setContext(null);
    setDataSourceStates({});

    try {
      setTemplates(await listLaunchableTemplates());
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setLoading(false);
    }
  }

  async function refreshContext(nextTemplateId: string): Promise<void> {
    setLoading(true);
    setError(null);
    setTemplates([]);
    setDataSourceStates({});

    try {
      setContext(await readLaunchContext(nextTemplateId));
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setLoading(false);
    }
  }

  const submissionScopeIds =
    initiatorOrgUnitScopeIds ?? (scopeChoiceId ? [scopeChoiceId] : null);
  // By content: a host may pass an equal list as a new array on every render.
  const submissionScopeKey = submissionScopeIds?.join('\n') ?? null;
  // A new object whenever what would be submitted changes, so an answer about
  // the form as it was is not shown beside the form as it is.
  const submissionRevision = useMemo(
    (): Readonly<Record<string, unknown>> => ({
      formValues,
      submissionScopeKey,
    }),
    [formValues, submissionScopeKey],
  );

  function readSubmittedTitle(
    launch: LaunchContext,
    schema: FormDefinitionSchema,
    formData: FormRendererValues,
  ): string {
    return readFormDataCaseTitle({
      fallbackTitle: launch.template.name,
      formData: readCaseTitleValues(
        formData,
        schema,
        launch.formVersion.uiSchema,
      ),
      // Data-source title fields are named, not shown as their values.
      optionSnapshots: readCaseTitleOptionNames(
        launch.formVersion.uiSchema,
        dataSourceStates,
      ),
      schema,
      uiSchema: launch.formVersion.uiSchema,
    });
  }

  /**
   * The values a submission sends, or `null` after showing what has to be
   * fixed first.
   */
  async function readSubmittedValues(
    launch: LaunchContext,
    schema: FormDefinitionSchema,
  ): Promise<FormRendererValues | null> {
    setError(null);
    setFormErrors({});

    const dataSourceBlockMessage = readFormDataSourceSubmissionBlockMessage(
      Object.values(dataSourceStates),
    );

    if (dataSourceBlockMessage) {
      setError(dataSourceBlockMessage);

      return null;
    }

    // A file still uploading, or one that failed, is listed in its field but
    // is not in the value; submitting now would leave it off the case.
    if (fileUploads.blockMessage) {
      setError(fileUploads.blockMessage);

      return null;
    }

    // What the renderer shows, not just what has been touched: a table seeds
    // its `minRows` rows and a field can carry a `defaultValue`, and neither
    // reaches this state until the filler edits something. Validating and
    // submitting the raw state would reject a table the user can plainly see
    // rows in — and submit a default the backend never receives.
    const submittedValues = readApplicantSubmission(
      buildFormRendererValues(schema.fields, formValues),
      launch.templateVersion.workflowDefinition,
    );
    // The format patterns run in a worker under the engine's time budget, so
    // a pattern that backtracks cannot freeze the page.
    const validation = await validateFormRendererValuesInWorker({
      clock: readFormDateRuleClock(),
      schema,
      uiSchema: launch.formVersion.uiSchema,
      values: submittedValues,
    });

    if (!validation.valid) {
      setFormErrors(validation.errors);
      setError('請先修正表單中標示的欄位。');

      if (validation.firstInvalidFieldKey) {
        focusFormRendererField(validation.firstInvalidFieldKey);
      }

      return null;
    }

    return submittedValues;
  }

  async function handleSubmit(): Promise<void> {
    if (!context || !applicantSchema || !currentMemberId || prefillPending) {
      return;
    }

    setSubmitting(true);

    // Inside the `try`, so a validation that throws still clears `submitting`
    // and shows its error instead of leaving the button busy for good.
    try {
      const submittedValues = await readSubmittedValues(
        context,
        applicantSchema,
      );

      if (!submittedValues) {
        return;
      }

      const instanceId = await submitApprovalInstance({
        formData: submittedValues,
        initiatorMemberId: currentMemberId,
        initiatorOrgUnitScopeIds: submissionScopeIds,
        templateId: context.template.id,
        title: readSubmittedTitle(context, applicantSchema, submittedValues),
      });

      await draft.forget();
      router.push(routes.caseDetail(instanceId));
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setSubmitting(false);
    }
  }

  async function runDraftAction(action: () => Promise<void>): Promise<void> {
    setDraftBusy(true);
    setError(null);

    try {
      await action();
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setDraftBusy(false);
    }
  }

  function handleSaveDraft(): Promise<void> {
    return runDraftAction(async (): Promise<void> => {
      if (!applicantSchema) {
        return;
      }

      // Not in the value yet: the draft would silently lack the file.
      if (fileUploads.blockMessage) {
        setError(fileUploads.blockMessage);

        return;
      }

      await draft.save(buildFormRendererValues(applicantSchema.fields, formValues));
    });
  }

  function handleDiscardDraft(): Promise<void> {
    return runDraftAction(async (): Promise<void> => {
      if (await draft.discard()) {
        caseCopy.dismiss();
        setFormErrors({});
        setDataSourceStates({});
      }
    });
  }

  async function handleUploadAttachment(
    field: FormFieldDefinition,
    file: File,
  ): Promise<{ readonly id: string }> {
    if (!currentMemberId) {
      throw new Error('尚未登入，無法上傳附件');
    }

    const attachment = await uploadAttachment({
      file,
      formFieldPath: `form.${field.fieldKey}`,
    });

    return { id: attachment.id };
  }

  return (
    <>
        <PageHeader>
          <ContentHeader
            description={
              context
                ? `${context.template.name} · 表單 v${context.formVersion.version}`
                : '選擇可發起的已發布模板後填寫表單內容。'
            }
            title="發起簽核"
          >
            {context && draft.available ? (
              <Button
                disabled={loading || submitting || draftBusy || prefillPending}
                onClick={handleSaveDraft}
                variant="base-secondary"
              >
                存草稿
              </Button>
            ) : null}
            {context ? (
              <Button
                disabled={loading || submitting || draftBusy || prefillPending}
                icon={CheckedIcon}
                iconType="leading"
                onClick={handleSubmit}
                variant="base-primary"
              >
                送出
              </Button>
            ) : null}
          </ContentHeader>
        </PageHeader>

        <SectionGroup>
          <Section>
            <div style={FORM_SECTION_STYLE}>
              {error ? (
                <Typography color="text-error" variant="body">
                  {error}
                </Typography>
              ) : null}

              {caseCopy.notice ? (
                <BPMInlineMessage
                  content={caseCopy.notice.content}
                  severity={caseCopy.notice.severity}
                />
              ) : null}

              {draft.notice ? (
                <BPMInlineMessage
                  content={draft.notice.content}
                  severity={draft.notice.severity}
                />
              ) : null}

              {draft.current ? (
                <div>
                  <Button
                    disabled={submitting || draftBusy}
                    onClick={(): void => setConfirmingDiscard(true)}
                    size="sub"
                    variant="destructive-secondary"
                  >
                    捨棄草稿，重新填寫
                  </Button>
                </div>
              ) : null}

              {loading || prefillPending ? (
                <Typography color="text-neutral" variant="body">
                  載入中...
                </Typography>
              ) : null}

              {context && scopeOptions.length > 0 ? (
                <InitiatorScopeSelect
                  disabled={submitting}
                  onChange={setScopeChoiceId}
                  options={scopeOptions}
                  value={scopeChoiceId}
                />
              ) : null}

              {context && applicantSchema && !prefillPending ? (
                <FormRenderer
                  attachments={draft.attachments}
                  dataSourceContext={{
                    kind: 'runtime',
                    templateId: context.template.id,
                  }}
                  dataSourceInitialValues={
                    caseCopy.dataSourceInitialValues ??
                    (draft.restored ? DRAFT_INITIAL_VALUES : undefined)
                  }
                  errors={formErrors}
                  key={caseCopy.key ?? draft.key}
                  onChange={(values): void => {
                    setFormValues(values);
                    setFormErrors({});
                  }}
                  onDataSourceStateChange={handleDataSourceStateChange}
                  onFileUploadStateChange={fileUploads.onFileUploadStateChange}
                  onUploadAttachment={handleUploadAttachment}
                  optionSnapshots={caseCopy.optionSnapshots}
                  schema={applicantSchema}
                  uiSchema={context.formVersion.uiSchema}
                  value={formValues}
                />
              ) : null}

              {context && applicantSchema && !prefillPending ? (
                <SubmissionApproverPreview
                  disabled={loading || submitting || draftBusy}
                  onError={(previewError): void =>
                    setError(readErrorMessage(previewError, language))
                  }
                  readSubmission={async () => {
                    const formData = await readSubmittedValues(
                      context,
                      applicantSchema,
                    );

                    return (
                      formData && {
                        formData,
                        initiatorOrgUnitScopeIds: submissionScopeIds,
                        title: readSubmittedTitle(
                          context,
                          applicantSchema,
                          formData,
                        ),
                      }
                    );
                  }}
                  revision={submissionRevision}
                  templateId={context.template.id}
                />
              ) : null}

              {!templateId && !loading ? (
                rows.length > 0 ? (
                  <BPMResponsiveTable
                    actions={tableActions}
                    columns={columns}
                    dataSource={rows}
                  />
                ) : (
                  <Typography color="text-neutral" variant="body">
                    目前沒有可發起的已發布模板。
                  </Typography>
                )
              ) : null}
            </div>
          </Section>
        </SectionGroup>

        <Modal
          cancelText="取消"
          confirmButtonProps={{ variant: 'destructive-primary' }}
          confirmText="捨棄"
          fullScreen={compactViewport}
          modalStatusType="error"
          modalType="standard"
          onCancel={(): void => setConfirmingDiscard(false)}
          onClose={(): void => setConfirmingDiscard(false)}
          onConfirm={(): void => {
            setConfirmingDiscard(false);
            void handleDiscardDraft();
          }}
          open={confirmingDiscard}
          showModalFooter
          showModalHeader
          size="regular"
          title="捨棄草稿"
        >
          <Typography color="text-neutral" variant="body">
            草稿與目前填寫的內容都會清除，無法復原。
          </Typography>
        </Modal>
      </>
  );
}

function NewApprovalInstanceLoading(): ReactElement {
  return (
    <>
        <PageHeader>
          <ContentHeader
            title="發起簽核"
          />
        </PageHeader>

        <SectionGroup>
          <Section>
            <Typography color="text-neutral" variant="body">
              載入中...
            </Typography>
          </Section>
        </SectionGroup>
      </>
  );
}

