'use client';

import { type CSSProperties, type ReactElement, useMemo } from 'react';
import {
  Badge,
  Button,
  Description,
  DescriptionContent,
  InlineMessage,
  Section,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { ChevronRightIcon } from '@mezzanine-ui/icons';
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
  readonly onPublish: () => void;
  readonly onReleaseNoteChange: (value: string) => void;
  readonly publishDisabled: boolean;
  /** Text of the main button, e.g. 發布 v4. */
  readonly publishLabel: string;
  /** A publish was refused: unfinished items now show as errors. */
  readonly publishRefused: boolean;
  /** Version the template is published at; `null` before the first publish. */
  readonly publishedVersion: number | null;
  readonly releaseNote: string;
  readonly saving: boolean;
  /** The version number 發布 will create. */
  readonly nextVersion: number;
}

const LAYOUT_STYLE: CSSProperties = {
  alignItems: 'start',
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-calm)',
  // The checks are a short list of tab names, so their column stays narrow
  // and the dry run, the widest content, takes what is left.
  gridTemplateColumns:
    'minmax(200px, 240px) minmax(360px, 1.6fr) minmax(280px, 1fr)',
};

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

/** 檢查與發布: checks on the left, 試跑 in the middle, 與 vN 相比 + 發布 right. */
export function PublishTab({
  changes,
  dryRun,
  issues,
  nextVersion,
  nodeLabels,
  onGo,
  onPublish,
  onReleaseNoteChange,
  publishDisabled,
  publishLabel,
  publishRefused,
  publishedVersion,
  releaseNote,
  saving,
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

  return (
    <div style={LAYOUT_STYLE}>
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
            <InlineMessage
              content={
                publishRefused
                  ? `還有 ${issues.length} 項未處理，處理完才能發布。`
                  : `還有 ${issues.length} 項待處理，發布前需要補齊。`
              }
              severity={publishRefused ? 'error' : 'warning'}
            />
          ) : null}
          <InlineMessage
            content={`發布後新案件改用 v${nextVersion}，進行中的案件不受影響。`}
            severity="warning"
          />
          <div>
            <Button
              disabled={publishDisabled}
              loading={saving}
              onClick={onPublish}
              variant="base-primary"
            >
              {publishLabel}
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}
