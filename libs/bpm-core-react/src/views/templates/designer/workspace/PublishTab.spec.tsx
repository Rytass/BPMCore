/**
 * @jest-environment node
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PublishTab, type PublishTabProps } from './PublishTab';
import type { WorkspaceIssue } from './workspace-issues';

const ISSUE: WorkspaceIssue = {
  blocksSave: false,
  id: 'form-empty',
  incomplete: true,
  message: '申請表單至少要有一個欄位。',
  tab: 'form',
  target: null,
};

function render(overrides: Partial<PublishTabProps>): string {
  return renderToStaticMarkup(
    createElement(PublishTab, {
      changes: [],
      dryRun: null,
      issues: [],
      nextVersion: 2,
      nodeLabels: {},
      onGo: (): void => undefined,
      onPublish: (): void => undefined,
      onReleaseNoteChange: (): void => undefined,
      publishDisabled: false,
      publishLabel: '發布 v2',
      publishRefused: false,
      publishedVersion: null,
      releaseNote: 'abc',
      saving: false,
      ...overrides,
    }),
  );
}

describe('PublishTab', (): void => {
  it('marks a first publish and shows the note length', (): void => {
    const html = render({});

    expect(html).toContain('首次發布');
    expect(html).toContain('3/500');
    expect(html).toContain('發布 v2');
    expect(html).toContain('進行中的案件不受影響');
  });

  it('lists unfinished items under their tab and keeps publish enabled', (): void => {
    const html = render({ issues: [ISSUE], publishedVersion: 1 });

    expect(html).toContain('與 v1 相比');
    expect(html).toContain('申請表單 · 1 個待處理');
    expect(html).toContain('申請表單至少要有一個欄位。');
    expect(html).toContain('aria-disabled="false"');
  });

  it('turns unfinished items into errors once a publish was refused', (): void => {
    const html = render({ issues: [ISSUE], publishRefused: true });

    expect(html).toContain('申請表單 · 1 個錯誤');
  });
});
