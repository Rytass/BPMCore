import {
  mergeWorkspaceSaveStates,
  readFormVersionLabel,
  readWorkspaceSaveText,
  readWorkspaceStatusLine,
  type WorkspaceSaveState,
} from './designer-version-labels';

const IDLE: WorkspaceSaveState = {
  blockedReason: null,
  savedAt: null,
  status: 'idle',
};

describe('readWorkspaceStatusLine', () => {
  it('shows the published version, unpublished changes and the last autosave', () => {
    expect(
      readWorkspaceStatusLine({
        hasPublishedVersion: true,
        hasUnpublishedChanges: true,
        publishedVersion: 3,
        saveState: {
          blockedReason: null,
          savedAt: new Date(2026, 10, 12, 14, 32),
          status: 'saved',
        },
      }),
    ).toBe('已發布 v3 · 有未發布變更 · 草稿已自動儲存 14:32');
  });

  it('leaves out the unpublished part when nothing differs', () => {
    expect(
      readWorkspaceStatusLine({
        hasPublishedVersion: true,
        hasUnpublishedChanges: false,
        publishedVersion: 3,
        saveState: IDLE,
      }),
    ).toBe('已發布 v3');
  });

  it('says 尚未發布 for a template never published', () => {
    expect(
      readWorkspaceStatusLine({
        hasPublishedVersion: false,
        hasUnpublishedChanges: true,
        publishedVersion: null,
        saveState: IDLE,
      }),
    ).toBe('尚未發布');
  });

  it('keeps the generic wording when the published version cannot be found', () => {
    expect(
      readWorkspaceStatusLine({
        hasPublishedVersion: true,
        hasUnpublishedChanges: false,
        publishedVersion: null,
        saveState: IDLE,
      }),
    ).toBe('已發布');
  });
});

describe('readWorkspaceSaveText', () => {
  it('names each state', () => {
    expect(readWorkspaceSaveText({ ...IDLE, status: 'saving' })).toBe(
      '儲存中…',
    );
    expect(readWorkspaceSaveText({ ...IDLE, status: 'error' })).toBe(
      '自動儲存失敗',
    );
    expect(
      readWorkspaceSaveText({
        ...IDLE,
        blockedReason: '指定組織發起時，需要選擇組織。',
        status: 'blocked',
      }),
    ).toBe('有問題，暫未儲存');
    expect(readWorkspaceSaveText({ ...IDLE, status: 'pending' })).toBeNull();
    expect(readWorkspaceSaveText(IDLE)).toBeNull();
  });
});

describe('mergeWorkspaceSaveStates', () => {
  it('lets the most urgent status win and keeps the latest save time', () => {
    const early = new Date(2026, 10, 12, 14, 0);
    const late = new Date(2026, 10, 12, 14, 30);

    expect(
      mergeWorkspaceSaveStates([
        { blockedReason: null, savedAt: early, status: 'saved' },
        { blockedReason: null, savedAt: late, status: 'saved' },
      ]),
    ).toEqual({ blockedReason: null, savedAt: late, status: 'saved' });
    expect(
      mergeWorkspaceSaveStates([
        { blockedReason: null, savedAt: late, status: 'saved' },
        { blockedReason: null, savedAt: null, status: 'error' },
      ]).status,
    ).toBe('error');
    expect(mergeWorkspaceSaveStates([]).status).toBe('idle');
  });
});

describe('readFormVersionLabel', () => {
  it('prefixes the form part', () => {
    expect(readFormVersionLabel('請款單', 1)).toBe('表單：請款單 v1');
  });
});
