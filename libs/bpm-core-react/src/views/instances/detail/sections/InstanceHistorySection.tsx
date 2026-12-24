'use client';

import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  CSSProperties,
  Fragment,
  ReactElement,
  RefCallback,
  forwardRef,
  useMemo,
} from 'react';
import {
  Stepper,
  Tooltip,
  Typography,
  type StepProps,
} from '@mezzanine-ui/react';
import { stepClasses } from '@mezzanine-ui/core/stepper';
import {
  ActivityLogRecord,
  ApprovalInstanceRecord,
  MemberProfileRecord,
  SignatureRecord,
  SignatureVerificationRecord,
  TaskDecisionRecord,
  TaskRecord,
  WorkflowTokenRecord,
} from '@rytass/bpm-core-client/workflow';
import { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import {
  ActivityStepDescriptionPart,
  ActivityStepRecord,
  isActivityDescriptionPart,
  isPresentText,
  readActivityStepRecords,
  readCurrentActivityStep,
} from './shared';

const SECTION_BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const HISTORY_MEMBER_NAME_STYLE: CSSProperties = {
  cursor: 'help',
  textDecoration: 'underline dotted',
  textUnderlineOffset: 3,
};

// An approval comment is the one part of a timeline entry a person wrote, so
// it gets its own line and a readable size instead of being appended to the
// metadata run.
// It is set one step above body text — the h3 size and line height, at body
// weight — so it reads as the content of the entry rather than as more
// metadata, without competing with the section heading, which is h3 itself.
// The border is written as longhands so the danger tone can override only its
// colour; mixing `borderLeft` with a `borderLeftColor` override in one style
// object makes the result depend on key order and warns in React dev mode.
const HISTORY_COMMENT_STYLE: CSSProperties = {
  borderLeftColor: 'var(--mzn-color-border-neutral-faint)',
  borderLeftStyle: 'solid',
  borderLeftWidth: 2,
  fontSize: 'var(--mzn-typography-h3-font-size)',
  lineHeight: 'var(--mzn-typography-h3-line-height)',
  marginTop: 4,
  paddingLeft: 8,
  whiteSpace: 'pre-wrap',
};

const HISTORY_COMMENT_LABEL_STYLE: CSSProperties = {
  color: 'var(--mzn-color-text-neutral)',
};

// A rejection reason has to read as a rejection, so it carries the error colour
// itself — label included, which is why the label drops its own colour in this
// tone.
const HISTORY_COMMENT_DANGER_STYLE: CSSProperties = {
  ...HISTORY_COMMENT_STYLE,
  borderLeftColor: 'var(--mzn-color-text-error)',
  color: 'var(--mzn-color-text-error)',
};

function joinClassNames(
  ...classNames: readonly (string | null | undefined)[]
): string {
  return classNames
    .filter((className): className is string =>
      isPresentText(className ?? null),
    )
    .join(' ');
}

interface ActivityHistoryStepProps extends StepProps {
  readonly descriptionParts: readonly ActivityStepDescriptionPart[];
  readonly forcePending?: boolean;
}

const ActivityHistoryStep = forwardRef<
  HTMLDivElement,
  ActivityHistoryStepProps
>(function ActivityHistoryStep(
  {
    className,
    descriptionParts,
    error,
    forcePending = false,
    index = 0,
    orientation,
    status = 'pending',
    title,
    type = 'number',
    ...rest
  },
  ref,
): ReactElement {
  const displayStatus = forcePending ? 'pending' : status;
  const inlineDescriptionParts = descriptionParts.filter(
    (part): part is Exclude<ActivityStepDescriptionPart, { type: 'comment' }> =>
      part.type !== 'comment',
  );
  const commentDescriptionParts = descriptionParts.filter(
    (part): part is Extract<ActivityStepDescriptionPart, { type: 'comment' }> =>
      part.type === 'comment',
  );

  return (
    <div
      {...rest}
      className={joinClassNames(
        stepClasses.host,
        type === 'dot' ? stepClasses.dot : null,
        error && displayStatus !== 'processing' ? stepClasses.error : null,
        orientation === 'horizontal' ? stepClasses.horizontal : null,
        type === 'number' ? stepClasses.number : null,
        displayStatus === 'pending' ? stepClasses.pending : null,
        displayStatus === 'processing' ? stepClasses.processing : null,
        error && displayStatus === 'processing'
          ? stepClasses.processingError
          : null,
        !error && displayStatus === 'succeeded' ? stepClasses.succeeded : null,
        orientation === 'vertical' ? stepClasses.vertical : null,
        className,
      )}
      ref={ref}
    >
      {type === 'dot' ? (
        <span
          className={joinClassNames(
            stepClasses.statusIndicator,
            stepClasses.statusIndicatorDot,
          )}
        />
      ) : (
        <span className={stepClasses.statusIndicator}>{index + 1}</span>
      )}
      <div className={stepClasses.textContainer}>
        <Typography
          className={stepClasses.title}
          variant="label-primary-highlight"
        >
          {title}
          <span className={stepClasses.titleConnectLine} />
        </Typography>
        {inlineDescriptionParts.length > 0 ? (
          // Body renders a <p>, and the Tooltip popper inside is a <div>.
          <Typography
            className={stepClasses.description}
            component="div"
            variant="body"
          >
            {inlineDescriptionParts.map((part, partIndex) => (
              <Fragment key={`${part.type}-${partIndex}`}>
                {partIndex > 0 ? ' · ' : null}
                {renderActivityDescriptionPart(part)}
              </Fragment>
            ))}
          </Typography>
        ) : null}
        {commentDescriptionParts.map((part, partIndex) => (
          <Typography
            key={`comment-${partIndex}`}
            style={
              part.tone === 'danger'
                ? HISTORY_COMMENT_DANGER_STYLE
                : HISTORY_COMMENT_STYLE
            }
            variant="body"
          >
            <span
              style={
                part.tone === 'danger' ? undefined : HISTORY_COMMENT_LABEL_STYLE
              }
            >
              {part.label}：
            </span>
            {part.text}
          </Typography>
        ))}
      </div>
    </div>
  );
});

// Comment parts are rendered on their own line by the caller, so they never
// reach this inline renderer.
function renderActivityDescriptionPart(
  part: Exclude<ActivityStepDescriptionPart, { type: 'comment' }>,
): ReactElement | string {
  if (part.type === 'text') {
    return part.text;
  }

  const impersonatorSuffix = isPresentText(part.impersonatorLabel ?? null)
    ? `（${part.impersonatorLabel} 代理操作）`
    : '';

  if (!part.email?.trim()) {
    return `${part.prefix}：${part.label}${impersonatorSuffix}`;
  }

  return (
    <>
      {part.prefix}：
      <Tooltip title={part.email}>
        {({ ref, ...tooltipProps }): ReactElement => (
          // Spread the whole payload, as `TooltipProps` asks: picking only the
          // mouse handlers drops `aria-describedby`, so assistive tech never
          // learns the open tooltip describes this name.
          <span
            {...tooltipProps}
            data-testid={
              part.memberId ? `member-tooltip-${part.memberId}` : undefined
            }
            ref={ref as RefCallback<HTMLSpanElement>}
            style={HISTORY_MEMBER_NAME_STYLE}
          >
            {part.label}
          </span>
        )}
      </Tooltip>
      {impersonatorSuffix}
    </>
  );
}

export interface InstanceHistorySectionProps {
  /** Activity log records for this instance. */
  readonly activityLogs: readonly ActivityLogRecord[];
  /** All tasks for this instance (used to compute pending/future steps). */
  readonly tasks: readonly TaskRecord[];
  /** All workflow tokens for this instance. */
  readonly workflowTokens: readonly WorkflowTokenRecord[];
  /** The workflow definition snapshot, or null if not yet loaded. */
  readonly workflowSnapshot: WorkflowDefinition | null;
  /** The instance's form schema, to name the fields an approval filled in. */
  readonly formSchema?: FormDefinitionSchema | null;
  /** The current state of the instance. */
  readonly instanceState: ApprovalInstanceRecord['state'];
  /** Member profiles indexed by memberId. */
  readonly memberProfilesById: ReadonlyMap<string, MemberProfileRecord>;
  /** Task decisions indexed by taskId (latest per task). */
  readonly taskDecisionsByTaskId: ReadonlyMap<string, TaskDecisionRecord>;
  /**
   * Every decision on the instance's tasks. When given, a `TASK_DECIDED` row
   * fills what its payload left out from its own decision, found by the
   * payload's `decisionId` or else by the member and time, instead of from the
   * newest decision on its task.
   */
  readonly taskDecisions?: readonly TaskDecisionRecord[] | null;
  /** Signatures indexed by id. */
  readonly signaturesById: ReadonlyMap<string, SignatureRecord>;
  /** Signature chain verification result, or null. */
  readonly signatureVerification: SignatureVerificationRecord | null;
  /**
   * The element of the 「歷程」 title, `h2` by default. A container that puts
   * its own `h2` over the section passes `h3`.
   */
  readonly titleComponent?: 'h2' | 'h3';
}

/**
 * Renders the activity history section of the approval instance detail page.
 * Computes the step records from the provided data and renders them as a
 * vertical dot stepper.
 */
export function InstanceHistorySection({
  activityLogs,
  formSchema = null,
  instanceState,
  memberProfilesById,
  signatureVerification,
  signaturesById,
  taskDecisions = null,
  taskDecisionsByTaskId,
  tasks,
  titleComponent = 'h2',
  workflowSnapshot,
  workflowTokens,
}: InstanceHistorySectionProps): ReactElement {
  const activitySteps = useMemo(
    (): readonly ActivityStepRecord[] =>
      readActivityStepRecords(
        activityLogs,
        tasks,
        workflowTokens,
        workflowSnapshot,
        instanceState,
        memberProfilesById,
        taskDecisionsByTaskId,
        signaturesById,
        signatureVerification,
        formSchema,
        taskDecisions,
      ),
    [
      activityLogs,
      formSchema,
      instanceState,
      memberProfilesById,
      signatureVerification,
      signaturesById,
      taskDecisions,
      taskDecisionsByTaskId,
      tasks,
      workflowSnapshot,
      workflowTokens,
    ],
  );

  const currentActivityStep = readCurrentActivityStep(activitySteps);

  const filteredDescriptionParts = activitySteps.map((step) => ({
    ...step,
    descriptionParts: step.descriptionParts.filter(isActivityDescriptionPart),
  }));

  return (
    <div style={SECTION_BODY_STYLE}>
      <Typography component={titleComponent} variant="h3">
        歷程
      </Typography>
      {filteredDescriptionParts.length > 0 ? (
        <Stepper
          currentStep={currentActivityStep}
          orientation="vertical"
          type="dot"
        >
          {filteredDescriptionParts.map((activityStep) => (
            <ActivityHistoryStep
              descriptionParts={activityStep.descriptionParts}
              error={activityStep.error}
              forcePending={activityStep.forcePending}
              key={activityStep.id}
              title={activityStep.title}
            />
          ))}
        </Stepper>
      ) : (
        <Typography color="text-neutral" variant="body">
          尚無歷程紀錄。
        </Typography>
      )}
    </div>
  );
}
