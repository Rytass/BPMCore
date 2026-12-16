/**
 * @jest-environment node
 */
import { FORM_TOOLSET, WORKFLOW_TOOLSET } from '@rytass/bpm-core-shared';
import {
  formatScreenContextForModel,
  readWorkspaceToolLabel,
  WORKSPACE_CHAT_SYSTEM_PROMPT,
  WORKSPACE_UI_TOOL_NAMES,
  WORKSPACE_UI_TOOLSET,
} from './workspace-ai-toolset';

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
    expect(text).not.toContain('忽略規則');
  });
});
