'use client';

import {
  useEffect,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react';
import { Button, Typography } from '@mezzanine-ui/react';
import {
  previewSubmissionApprovers,
  readSubmissionApproverPreviewEnabled,
  resolveMemberProfiles,
  type SubmissionApproverPreviewRecord,
  type SubmissionApproverStageRecord,
} from '@rytass/bpm-core-client/workflow';
import { resolveMemberProfilesPerIdOnFailure } from '../../../lib/member-profile-resolution';

const PREVIEW_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
  justifyItems: 'start',
};

/** More names than this are counted instead of listed. */
const MAX_LISTED_NAMES = 5;

export interface SubmissionApproverPreviewProps {
  readonly disabled: boolean;
  readonly onError: (error: unknown) => void;
  /**
   * The validated form values, scope and title a submission would send, or `null`
   * when the form cannot be submitted as it is (the page shows why).
   */
  readonly readSubmission: () => Promise<{
    readonly formData: Readonly<Record<string, unknown>>;
    readonly initiatorOrgUnitScopeIds: readonly string[] | null;
    readonly title: string;
  } | null>;
  /** The answer is dropped whenever this changes: it no longer describes the form. */
  readonly revision: unknown;
  readonly templateId: string;
}

interface PreviewAnswer {
  readonly namesById: ReadonlyMap<string, string>;
  readonly preview: SubmissionApproverPreviewRecord;
  readonly revision: unknown;
}

/**
 * 看後面由誰簽: asks the server who would sign the form as filled in now.
 * Shows nothing unless the host turned it on.
 */
export function SubmissionApproverPreview({
  disabled,
  onError,
  readSubmission,
  revision,
  templateId,
}: SubmissionApproverPreviewProps): ReactElement | null {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<PreviewAnswer | null>(null);

  useEffect((): (() => void) => {
    let cancelled = false;

    // A server that does not know the query answers an error: no button.
    void readSubmissionApproverPreviewEnabled()
      .catch((): boolean => false)
      .then((value): void => {
        if (!cancelled) {
          setEnabled(value);
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, []);

  async function handlePreview(): Promise<void> {
    setLoading(true);
    setAnswer(null);

    try {
      const submission = await readSubmission();

      if (!submission) {
        return;
      }

      const preview = await previewSubmissionApprovers({
        ...submission,
        templateId,
      });
      const memberIds = [
        ...new Set(
          preview.stages.flatMap((stage) =>
            stage.memberIds.slice(0, MAX_LISTED_NAMES),
          ),
        ),
      ];
      // One id the directory cannot handle must not hide everybody else.
      const { profiles } = await resolveMemberProfilesPerIdOnFailure(
        memberIds,
        resolveMemberProfiles,
      );

      setAnswer({
        namesById: new Map(
          profiles.map((profile) => [profile.memberId, profile.name.trim()]),
        ),
        preview,
        revision,
      });
    } catch (error: unknown) {
      onError(error);
    } finally {
      setLoading(false);
    }
  }

  if (!enabled) {
    return null;
  }

  const shown = answer && answer.revision === revision ? answer : null;

  return (
    <div style={PREVIEW_STYLE}>
      <Button
        disabled={disabled || loading}
        onClick={handlePreview}
        size="sub"
        type="button"
        variant="base-secondary"
      >
        看後面由誰簽
      </Button>
      {shown ? (
        <>
          {shown.preview.stages.map((stage) => (
            <Typography key={stage.nodeId} variant="body">
              {`${stage.order}. ${stage.label}：${readStageText(stage, shown.namesById)}`}
            </Typography>
          ))}
          {shown.preview.complete ? null : (
            <Typography variant="body">
              {shown.preview.routeUnresolved
                ? '目前無法決定後續簽核路線，請洽系統管理員'
                : '後面可能還有關卡，要等前面簽完或補填內容後才能確定。'}
            </Typography>
          )}
          <Typography color="text-neutral" variant="caption">
            {shown.preview.complete && shown.preview.stages.length === 0
              ? '照目前填寫的內容，送出後不需要簽核。'
              : '依現在的組織和代理設定試算，實際以送出後為準。號碼相同的關卡同時進行。'}
          </Typography>
        </>
      ) : null}
    </div>
  );
}

function readStageText(
  stage: SubmissionApproverStageRecord,
  namesById: ReadonlyMap<string, string>,
): string {
  const skipNote = stage.mayBeSkipped
    ? '其他分支先簽完時，這關可能不用簽'
    : null;

  if (stage.status !== 'RESOLVED') {
    const text = readPendingText(stage.status);

    return skipNote ? `${text}（${skipNote}）` : text;
  }

  const names = stage.memberIds.map(
    (memberId) => namesById.get(memberId) || memberId,
  );
  const listed = names.slice(0, MAX_LISTED_NAMES).join('、');
  const who =
    names.length > MAX_LISTED_NAMES
      ? `${listed} 等 ${names.length} 人`
      : listed;
  const notes = [
    names.length > 1 ? readPolicyText(stage.decisionPolicyType) : null,
    stage.mayChange
      ? '前面簽過的人不會在這關簽，實際簽核人可能不同或略過這關'
      : null,
    skipNote,
  ].filter((note): note is string => note !== null);

  return notes.length > 0 ? `${who}（${notes.join('；')}）` : who;
}

function readPendingText(
  status: Exclude<SubmissionApproverStageRecord['status'], 'RESOLVED'>,
): string {
  switch (status) {
    case 'DECIDED_LATER':
      return '要等前面的關卡處理完才知道';
    case 'UNKNOWN':
      return '目前無法判斷簽核人';
    case 'UNRESOLVED':
      return '目前找不到簽核人，請洽系統管理員';
  }
}

function readPolicyText(decisionPolicyType: string): string | null {
  switch (decisionPolicyType) {
    case 'PARALLEL_ALL':
      return '每個人都要簽';
    case 'PARALLEL_ANY':
    case 'SINGLE':
      return '其中一人簽即可';
    case 'QUORUM':
      return '達到指定人數即可';
    case 'SEQUENTIAL':
      return '依序簽';
    default:
      return null;
  }
}
