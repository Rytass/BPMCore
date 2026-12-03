/**
 * @jest-environment node
 */
import {
  readAssistantContextChip,
  readAssistantPlaceholder,
  type AssistantContextChipInput,
} from './workspace-ai-tools';

const base: AssistantContextChipInput = {
  accessSize: { fields: 0, stages: 0 },
  fieldCount: 0,
  isNewTemplate: false,
  issueCount: 0,
  launchPolicyUnset: false,
  nodeCount: 0,
  overlay: 'none',
  publishedVersion: null,
  selectedFieldLabel: null,
  selectedNodeLabel: null,
  tab: 'basics',
};

describe('readAssistantContextChip', (): void => {
  it('says what basics lacks', (): void => {
    expect(readAssistantContextChip({ ...base, isNewTemplate: true })).toBe(
      '基本設定 · 新模板',
    );
    expect(readAssistantContextChip({ ...base, launchPolicyUnset: true })).toBe(
      '基本設定 · 發起權限未設定',
    );
    expect(readAssistantContextChip(base)).toBe('基本設定');
  });

  it('names the selected field on the form tab', (): void => {
    const form = { ...base, fieldCount: 5, tab: 'form' as const };

    expect(
      readAssistantContextChip({ ...form, selectedFieldLabel: '請假天數' }),
    ).toBe('申請表單 · 已選：請假天數');
    expect(readAssistantContextChip(form)).toBe('申請表單 · 5 個欄位');
  });

  it('names the selected node, or counts nodes, on the flow tab', (): void => {
    const flow = { ...base, nodeCount: 6, tab: 'flow' as const };

    expect(
      readAssistantContextChip({ ...flow, selectedNodeLabel: '主管簽核' }),
    ).toBe('簽核流程 · 主管簽核');
    expect(readAssistantContextChip(flow)).toBe('簽核流程 · 6 個節點');
  });

  it('sizes the matrix and counts issues', (): void => {
    expect(
      readAssistantContextChip({
        ...base,
        accessSize: { fields: 7, stages: 4 },
        tab: 'access',
      }),
    ).toBe('欄位權限 · 7 × 4');
    expect(
      readAssistantContextChip({ ...base, issueCount: 3, tab: 'publish' }),
    ).toBe('檢查與發布 · 3 個問題');
    expect(readAssistantContextChip({ ...base, tab: 'publish' })).toBe(
      '檢查與發布',
    );
  });

  it('prefers the versions drawer over the tab', (): void => {
    expect(
      readAssistantContextChip({
        ...base,
        overlay: 'versions',
        publishedVersion: 3,
        tab: 'flow',
      }),
    ).toBe('版本紀錄 · v3');
  });
});

describe('readAssistantPlaceholder', (): void => {
  const input = {
    hasSelectedField: false,
    isBlank: false,
    overlay: 'none' as const,
    tab: 'flow' as const,
  };

  it('follows the tab', (): void => {
    expect(readAssistantPlaceholder(input)).toBe(
      '問這個模板的事，或交代一件事…',
    );
    expect(readAssistantPlaceholder({ ...input, tab: 'basics' })).toBe(
      '問這頁的事，或交代一件事…',
    );
    expect(readAssistantPlaceholder({ ...input, tab: 'access' })).toBe(
      '想怎麼設，直接說…',
    );
    expect(readAssistantPlaceholder({ ...input, tab: 'publish' })).toBe(
      '問這頁的事…',
    );
  });

  it('asks about the field when one is selected', (): void => {
    expect(
      readAssistantPlaceholder({
        ...input,
        hasSelectedField: true,
        tab: 'form',
      }),
    ).toBe('問這個欄位，或交代一件事…');
  });

  it('puts the versions drawer and a blank template first', (): void => {
    expect(readAssistantPlaceholder({ ...input, isBlank: true })).toBe(
      '描述這個流程…',
    );
    expect(
      readAssistantPlaceholder({
        ...input,
        isBlank: true,
        overlay: 'versions',
      }),
    ).toBe('問版本的事…');
  });
});
