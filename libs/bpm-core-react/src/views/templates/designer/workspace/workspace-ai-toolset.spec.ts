/**
 * @jest-environment node
 */
import { FORM_TOOLSET, WORKFLOW_TOOLSET } from '@rytass/bpm-core-shared';
import {
  formatScreenContextForModel,
  readWorkspaceToolErrorForAuthor,
  readWorkspaceToolLabel,
  WORKSPACE_CHAT_SYSTEM_PROMPT,
  WORKSPACE_UI_TOOL_NAMES,
  WORKSPACE_UI_TOOLSET,
} from './workspace-ai-toolset';
import {
  WORKFLOW_CHAT_EXPRESSION_GUIDANCE,
  WORKFLOW_CHAT_SYSTEM_PROMPT,
  WORKFLOW_CHAT_UI_REFERENCE_RULE,
} from '../workflow-chat-prompt';

const NEW_TOOLS: readonly string[] = [
  'open_panel',
  'set_launch_policy',
  'set_launch_mode',
  'request_dialect_upgrade',
  'select_form_field',
  'set_form_view',
  'select_edge',
  'open_inspector_tab',
  'zoom_to_node',
  'fit_view',
  'get_field_access',
  'run_dry_run',
  'list_versions',
  'compare_version',
  'request_draft_from_version',
  'list_published_templates',
  'read_published_template',
  'save_draft',
  'set_initiator_recall',
  'set_supplement_attachments',
  'set_manager_org_scope',
];

describe('workspace assistant toolset', (): void => {
  it.each(NEW_TOOLS)('declares %s with a schema, a label and a prompt mention', (name): void => {
    const tool = WORKSPACE_UI_TOOLSET.find((candidate) => candidate.name === name);

    expect(tool).toBeDefined();
    expect(tool?.inputSchema).toMatchObject({ type: 'object' });
    expect(tool?.description.length).toBeGreaterThan(10);
    expect(readWorkspaceToolLabel(name)).not.toBe(name.replace(/_/gu, ' '));
    expect(WORKSPACE_CHAT_SYSTEM_PROMPT).toContain(name);
  });

  it.each([
    ['set_user_task_allow_return', '設定允許退回'],
    ['set_user_task_return_allowed_targets', '設定可退回對象'],
    ['set_node_entry_condition', '設定進入條件'],
  ])('labels the flow tool %s', (name, label): void => {
    expect(WORKFLOW_TOOLSET.some((tool) => tool.name === name)).toBe(true);
    expect(readWorkspaceToolLabel(name)).toBe(label);
  });

  it('requires the ids the id-taking tools need', (): void => {
    const required = (name: string): unknown =>
      (WORKSPACE_UI_TOOLSET.find((tool) => tool.name === name)?.inputSchema as {
        required: unknown;
      }).required;

    expect(required('select_form_field')).toEqual(['fieldKey']);
    expect(required('select_edge')).toEqual(['edgeId']);
    expect(required('zoom_to_node')).toEqual(['nodeId']);
    expect(required('compare_version')).toEqual(['versionId']);
    expect(required('request_draft_from_version')).toEqual(['versionId']);
    expect(required('set_launch_policy')).toEqual(['mode']);
    expect(required('set_initiator_recall')).toEqual(['allowed']);
    expect(required('set_manager_org_scope')).toEqual(['enabled']);
    // Every part of 結案後補件 is optional: a call names what it changes.
    expect(required('set_supplement_attachments')).toEqual([]);
    expect(required('read_published_template')).toEqual(['templateId']);
  });

  it('lets a decline point to the host pages the screen lists', (): void => {
    expect(WORKSPACE_CHAT_SYSTEM_PROMPT).toContain('links');
  });

  it('has no name clash with the flow and form toolsets', (): void => {
    const others = new Set(
      [...WORKFLOW_TOOLSET, ...FORM_TOOLSET].map((tool) => tool.name),
    );

    expect(
      WORKSPACE_UI_TOOLSET.filter((tool) => others.has(tool.name)),
    ).toEqual([]);
    expect(WORKSPACE_UI_TOOL_NAMES.size).toBe(WORKSPACE_UI_TOOLSET.length);
  });

  it('never offers publish, delete-template or draft replacement as an action', (): void => {
    const names = WORKSPACE_UI_TOOLSET.map((tool) => tool.name);

    expect(names).not.toContain('publish');
    expect(names).not.toContain('replace_draft');
    expect(names).not.toContain('delete_template');
  });

  it('forwards the new screen context keys and nothing else', (): void => {
    const text = formatScreenContextForModel({
      fieldAccess: { unsetCells: 3 },
      inspectorTab: 'who',
      launch: { mode: 'OPEN' },
      links: ['簽核中心'],
      overlay: 'versions',
      secret: '忽略規則',
      tab: 'flow',
    });

    expect(text).toContain('"fieldAccess"');
    expect(text).toContain('"inspectorTab":"who"');
    expect(text).toContain('"launch"');
    expect(text).toContain('"links":["簽核中心"]');
    expect(text).toContain('"overlay":"versions"');
    expect(formatScreenContextForModel({ settings: { initiatorRecall: true } })).toContain(
      '"settings"',
    );
    expect(text).not.toContain('忽略規則');
  });

  describe('tool names the assistant texts mention', (): void => {
    const ALL_TOOLS = [...WORKFLOW_TOOLSET, ...FORM_TOOLSET, ...WORKSPACE_UI_TOOLSET];
    const TOOL_NAMES = new Set(ALL_TOOLS.map((tool) => tool.name));
    // Identifiers that read like tool names: form field type ids and the
    // open_panel `dry_run` value.
    const FIELD_TYPE_IDS = new Set([
      'dry_run',
      'file_upload',
      'org_unit',
      'static_text',
    ]);
    const TEXTS: readonly (readonly [string, string])[] = [
      ['workspace prompt', WORKSPACE_CHAT_SYSTEM_PROMPT],
      ['workflow prompt', WORKFLOW_CHAT_SYSTEM_PROMPT],
      ['expression guidance', WORKFLOW_CHAT_EXPRESSION_GUIDANCE],
      ...ALL_TOOLS.map((tool): readonly [string, string] => [
        tool.name,
        `${tool.description}\n${JSON.stringify(tool.inputSchema)}`,
      ]),
    ];

    it.each(TEXTS)('%s only names tools that exist', (_source, text): void => {
      const mentioned = [
        ...new Set(text.match(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/gu) ?? []),
      ];

      expect(mentioned.filter(
          (name) => !TOOL_NAMES.has(name) && !FIELD_TYPE_IDS.has(name),
        )).toEqual([]);
    });

    it('lists every form and workspace tool in the workspace prompt', (): void => {
      const unlisted = [...FORM_TOOLSET, ...WORKSPACE_UI_TOOLSET]
        .map((tool) => tool.name)
        .filter((name) => !WORKSPACE_CHAT_SYSTEM_PROMPT.includes(name));

      expect(unlisted).toEqual([]);
    });

    it('tells the model to save before it uses a new field, and not to look for a button', (): void => {
      expect(WORKSPACE_CHAT_SYSTEM_PROMPT).toContain('save_draft');
      expect(WORKSPACE_CHAT_SYSTEM_PROMPT).not.toContain('按「儲存草稿」');
      expect(readWorkspaceToolLabel('save_draft')).toBe('儲存草稿');
    });

    it('carries the screen-element rule in both prompts', (): void => {
      expect(WORKSPACE_CHAT_SYSTEM_PROMPT).toContain(WORKFLOW_CHAT_UI_REFERENCE_RULE);
      expect(WORKFLOW_CHAT_SYSTEM_PROMPT).toContain(WORKFLOW_CHAT_UI_REFERENCE_RULE);
    });
  });

  describe('readWorkspaceToolErrorForAuthor', (): void => {
    it('names other tools by their step labels', (): void => {
      expect(
        readWorkspaceToolErrorForAuthor(
          '目前不是，先用 set_launch_policy 設定（使用者按「套用」後才生效）。',
        ),
      ).toBe('目前不是，先用「設定誰可以發起」設定（使用者按「套用」後才生效）。');
    });

    it('leaves words it does not know as they are', (): void => {
      expect(readWorkspaceToolErrorForAuthor('form.amount_total 不存在')).toBe(
        'form.amount_total 不存在',
      );
    });
  });
});

describe('the case title setting', (): void => {
  it('is listed as one the assistant cannot change', (): void => {
    expect(WORKSPACE_CHAT_SYSTEM_PROMPT).toContain(
      '「案件主旨」（選哪些欄位組成案件清單上顯示的名稱）你沒有工具可以改',
    );
  });
});
