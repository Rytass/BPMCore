'use client';

import { type CSSProperties, type ReactElement, useMemo, useRef } from 'react';
import {
  Badge,
  Description,
  DescriptionContent,
  Section,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { ChevronRightIcon } from '@mezzanine-ui/icons';
import { BPMInlineMessage } from '../../../../components/bpm-inline-message';
import { useContainerWidth } from '../../../../lib/responsive';
import { InfoTip } from '../InfoTip';
import { InlineDryRun, type InlineDryRunProps } from './InlineDryRun';
import type { TemplateChangeItem } from './template-change-summary';
import {
  WORKSPACE_TABS,
  readWorkspaceTabLabel,
  type WorkspaceIssue,
} from './workspace-issues';

export const RELEASE_NOTE_MAX_LENGTH = 500;

export interface PublishTabProps {
  readonly changes: readonly TemplateChangeItem[];
  /** `null` hides 試跑 (the host turned `showDryRun` off). */
  readonly dryRun: InlineDryRunProps | null;
  readonly issues: readonly WorkspaceIssue[];
  /** Flow node id → label, to title the issues that name a node. */
  readonly nodeLabels: Readonly<Record<string, string>>;
  readonly onGo: (issue: WorkspaceIssue) => void;
  readonly onReleaseNoteChange: (value: string) => void;
  /** A publish was refused: unfinished items now show as errors. */
  readonly publishRefused: boolean;
  /** Version the template is published at; `null` before the first publish. */
  readonly publishedVersion: number | null;
  readonly releaseNote: string;
  /** The version number 發布 will create. */
  readonly nextVersion: number;
}

const NOTICE_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 4,
};

const LAYOUT_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-calm)',
  // The checks are a short list of tab names, so their column stays narrow
  // and the dry run, the widest content, takes what is left. The publish
  // column keeps 300px so its one-line warning fits on a 1280px screen.
  gridTemplateColumns:
    'minmax(200px, 240px) minmax(340px, 1.6fr) minmax(300px, 1fr)',
};

// The three columns need about 940px; narrower, the checks, the dry run and
// the publish column stack.
const LAYOUT_STACK_STYLE: CSSProperties = {
  ...LAYOUT_STYLE,
  gridTemplateColumns: 'minmax(0, 1fr)',
};

const THREE_COLUMN_MIN_WIDTH = 940;

const COLUMN_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  rowGap: 'var(--mzn-spacing-gap-base)',
  minWidth: 0,
};

const GROUP_ISSUES_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  paddingInlineStart: 'var(--mzn-spacing-padding-horizontal-comfort)',
};

type GroupState = 'error' | 'pending' | 'pass';

function readIssueIsError(issue: WorkspaceIssue, refused: boolean): boolean {
  return !issue.incomplete || refused;
}

function readGroupState(
  issues: readonly WorkspaceIssue[],
  refused: boolean,
): GroupState {
  if (issues.some((issue) => readIssueIsError(issue, refused))) {
    return 'error';
  }

  return issues.length > 0 ? 'pending' : 'pass';
}

/**
 * 檢查與發布: checks on the left, 試跑 in the middle, 與 vN 相比 and the
 * release note on the right. The header's 發布 publishes: one button, one place.
 */
export function PublishTab({
  changes,
  dryRun,
  issues,
  nextVersion,
  nodeLabels,
  onGo,
  onReleaseNoteChange,
  publishRefused,
  publishedVersion,
  releaseNote,
}: PublishTabProps): ReactElement {
  const groups = useMemo(
    () =>
      WORKSPACE_TABS.filter((tab) => tab.key !== 'publish').map((tab) => ({
        issues: issues.filter((issue) => issue.tab === tab.key),
        key: tab.key,
        label: tab.label,
      })),
    [issues],
  );

  const layoutRef = useRef<HTMLDivElement | null>(null);
  const layoutWidth = useContainerWidth(layoutRef);

  return (
    <div
      ref={layoutRef}
      style={
        layoutWidth >= THREE_COLUMN_MIN_WIDTH
          ? LAYOUT_STYLE
          : LAYOUT_STACK_STYLE
      }
    >
      <Section contentHeader={<ContentHeader title="檢查" />}>
        <div style={COLUMN_STYLE}>
          {groups.map((group) => {
            const state = readGroupState(group.issues, publishRefused);

            return (
              <div data-testid={`publish-check-${group.key}`} key={group.key}>
                <Badge
                  text={
                    // A passing tab says so with its green dot alone.
                    state === 'pass'
                      ? group.label
                      : `${group.label} · ${group.issues.length} 個${
                          state === 'error' ? '錯誤' : '待處理'
                        }`
                  }
                  variant={
                    state === 'error'
                      ? 'dot-error'
                      : state === 'pending'
                        ? 'dot-warning'
                        : 'dot-success'
                  }
                />
                {group.issues.length > 0 ? (
                  <div style={GROUP_ISSUES_STYLE}>
                    {group.issues.map((issue) => (
                      <Description
                        key={issue.id}
                        orientation="vertical"
                        title={
                          (issue.nodeId
                            ? nodeLabels[issue.nodeId]
                            : undefined) ?? readWorkspaceTabLabel(issue.tab)
                        }
                      >
                        <DescriptionContent
                          icon={ChevronRightIcon}
                          onClickIcon={(): void => onGo(issue)}
                          variant="with-icon"
                        >
                          {issue.message}
                        </DescriptionContent>
                      </Description>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Section>

      {dryRun !== null ? (
        <Section contentHeader={<ContentHeader title="試跑" />}>
          <InlineDryRun {...dryRun} />
        </Section>
      ) : (
        <div />
      )}

      <Section
        contentHeader={
          <ContentHeader
            title={
              publishedVersion === null
                ? '首次發布'
                : `與 v${publishedVersion} 相比`
            }
          />
        }
      >
        <div style={COLUMN_STYLE}>
          {publishedVersion === null ? (
            <Typography color="text-neutral" variant="body">
              首次發布，以下都是新內容。
            </Typography>
          ) : null}
          {changes.length === 0 && publishedVersion !== null ? (
            <Typography color="text-neutral" variant="body">
              和已發布版本沒有差異。
            </Typography>
          ) : null}
          {changes.map((item) => (
            <Description key={item.id} title={readWorkspaceTabLabel(item.tab)}>
              <DescriptionContent>{item.text}</DescriptionContent>
            </Description>
          ))}
          <Typography variant="label-primary">發布說明（選填）</Typography>
          <Textarea
            maxLength={RELEASE_NOTE_MAX_LENGTH}
            onChange={(event): void => onReleaseNoteChange(event.target.value)}
            placeholder="例如：三天以上加部門主管"
            resize="vertical"
            rows={3}
            value={releaseNote}
          />
          <Typography color="text-neutral" variant="caption">
            {releaseNote.length}/{RELEASE_NOTE_MAX_LENGTH}
          </Typography>
          {issues.length > 0 ? (
            <BPMInlineMessage
              content={
                publishRefused
                  ? `還有 ${issues.length} 項未處理，處理完才能發布。`
                  : `還有 ${issues.length} 項待處理，發布前需要補齊。`
              }
              severity={publishRefused ? 'error' : 'warning'}
            />
          ) : null}
          {/* The message stays short; the reassurance about running cases is a tooltip. */}
          <div style={NOTICE_ROW_STYLE}>
            <BPMInlineMessage
              content={`發布後新案件改用 v${nextVersion}`}
              severity="warning"
            />
            <InfoTip text="進行中的案件不受影響" />
          </div>
        </div>
      </Section>
    </div>
  );
}
