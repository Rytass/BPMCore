/**
 * @jest-environment node
 */
import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import type {
  ApprovalTemplateRecord,
  ApprovalTemplateVersionRecord,
  TemplateDesignerRecord,
} from '@rytass/bpm-core-client/template';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import { readAllowInitiatorRecall, withAllowInitiatorRecall } from '../initiator-recall-setting';
import {
  readScopeManagersToInitiatorPolicyOrgUnits,
  withScopeManagersToInitiatorPolicyOrgUnits,
} from '../initiator-scope-setting';
import { readInitiatorPolicyCel } from '../initiator-policy';
import {
  EMPTY_SUPPLEMENT_ATTACHMENTS_POLICY,
  readSupplementAttachmentsPolicy,
  withSupplementAttachmentsPolicy,
} from '../supplement-attachments-policy';
import type { WorkspaceIssue } from './workspace-issues';
import {
  buildWorkspaceScreenContext,
  parseFormViewInput,
  parseInspectorTabInput,
  parseLaunchModeInput,
  parseInitiatorRecallInput,
  parseLaunchPolicyInput,
  parseManagerOrgScopeInput,
  parseOpenPanelInput,
  parseSupplementAttachmentsInput,
  readAssistantContextLine,
  readFieldAccessOverview,
  readFieldAccessPreview,
  readPublishedTemplateList,
  readPublishedTemplateReference,
  readRequiredStringArg,
  readSupplementAttachmentsSummary,
  readVersionComparison,
  readVersionList,
  readWorkspaceLinks,
  readWorkspaceStartOptions,
  type StartOptionInput,
} from './workspace-ai-tools';

const FORM = {
  fields: [
    { fieldKey: 'reason', label: '事由', required: true, type: 'text' },
    { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
  ],
} as unknown as FormDefinitionSchema;

function flow(fieldAccess: readonly unknown[] = []): WorkflowDefinition {
  return {
    edges: [
      { data: {}, id: 'e1', source: 'start', target: 'u1' },
      { data: { isDefault: true }, id: 'e2', source: 'u1', target: 'end' },
    ],
    nodes: [
      { data: { label: '開始' }, id: 'start', position: { x: 0, y: 0 }, type: 'startEvent' },
      {
        data: { fieldAccess, label: '主管簽核' },
        id: 'u1',
        position: { x: 0, y: 0 },
        type: 'userTask',
      },
      { data: { label: '完成' }, id: 'end', position: { x: 0, y: 0 }, type: 'endEvent' },
    ],
  } as unknown as WorkflowDefinition;
}

const ORG_UNITS = [
  { id: 'o1', name: '財務部' },
  { id: 'o2', name: '人資部' },
] as unknown as readonly OrgUnitRecord[];
const POSITIONS = [{ id: 'p1', level: 3, name: '經理' }, { id: 'p2', level: 1, name: '專員' }] as unknown as readonly PositionRecord[];

describe('tool input parsers', (): void => {
  it('reads enums and required strings, and says why an input is refused', (): void => {
    expect(parseOpenPanelInput({ panel: 'versions' })).toEqual({ ok: true, value: 'versions' });
    expect(parseOpenPanelInput({ panel: 'x' }).ok).toBe(false);
    expect(parseFormViewInput({ view: 'mobile' })).toEqual({ ok: true, value: 'mobile' });
    expect(parseInspectorTabInput({ tab: 'sla' })).toEqual({ ok: true, value: 'sla' });
    expect(parseInspectorTabInput({ tab: 'nope' }).ok).toBe(false);
    expect(parseLaunchModeInput({ mode: 'HOST_ONLY' })).toEqual({ ok: true, value: 'HOST_ONLY' });
    expect(readRequiredStringArg({ fieldKey: ' amount ' }, 'fieldKey')).toEqual({
      ok: true,
      value: 'amount',
    });
    expect(readRequiredStringArg({}, 'fieldKey').ok).toBe(false);
    expect(readRequiredStringArg(null, 'fieldKey').ok).toBe(false);
  });
});

describe('parseLaunchPolicyInput', (): void => {
  it('maps 全公司 and 不開放 without organizations', (): void => {
    expect(parseLaunchPolicyInput({ mode: 'ALL' }, ORG_UNITS, POSITIONS)).toMatchObject({
      ok: true,
      value: { mode: 'ALL' },
    });
    expect(parseLaunchPolicyInput({ mode: 'NONE' }, ORG_UNITS, POSITIONS)).toMatchObject({
      ok: true,
      value: { mode: 'NONE' },
    });
  });

  it('builds a multi-organization policy that becomes one CEL', (): void => {
    const parsed = parseLaunchPolicyInput(
      { includeDescendants: false, mode: 'ORG_UNIT', orgUnitIds: ['o1', 'o2', 'o1'] },
      ORG_UNITS,
      POSITIONS,
    );

    expect(parsed.ok).toBe(true);

    if (parsed.ok) {
      expect(parsed.value.orgUnitIds).toEqual(['o1', 'o2']);
      expect(readInitiatorPolicyCel(parsed.value, ORG_UNITS)).toBe(
        '("o1" in subject.orgUnitIds || "o2" in subject.orgUnitIds)',
      );
    }
  });

  it('refuses an unknown organization, a missing one and a position without its organization', (): void => {
    expect(parseLaunchPolicyInput({ mode: 'ORG_UNIT', orgUnitIds: ['zz'] }, ORG_UNITS, POSITIONS).ok).toBe(false);
    expect(parseLaunchPolicyInput({ mode: 'ORG_UNIT' }, ORG_UNITS, POSITIONS).ok).toBe(false);
    expect(
      parseLaunchPolicyInput(
        { mode: 'ORG_UNIT_POSITION', orgUnitIds: ['o1', 'o2'], positionId: 'p1' },
        ORG_UNITS,
        POSITIONS,
      ).ok,
    ).toBe(false);
    expect(
      parseLaunchPolicyInput(
        { mode: 'ORG_UNIT_POSITION', orgUnitIds: ['o1'], positionId: 'nope' },
        ORG_UNITS,
        POSITIONS,
      ).ok,
    ).toBe(false);
    expect(
      parseLaunchPolicyInput(
        { mode: 'ORG_UNIT_POSITION', orgUnitIds: ['o1'], positionId: 'p1' },
        ORG_UNITS,
        POSITIONS,
      ),
    ).toMatchObject({ ok: true, value: { positionId: 'p1' } });
  });
});

const IDLE = { busy: false } as const;

describe('parseInitiatorRecallInput', (): void => {
  it('takes a boolean and writes it the way the checkbox does', (): void => {
    const on = parseInitiatorRecallInput({ allowed: true }, IDLE);
    const off = parseInitiatorRecallInput({ allowed: false }, IDLE);

    expect(on).toEqual({ ok: true, value: true });
    expect(off).toEqual({ ok: true, value: false });

    const enabled = withAllowInitiatorRecall(flow(), true);

    expect(readAllowInitiatorRecall(enabled)).toBe(true);
    // Off is dropped, not stored, like on the screen.
    expect(withAllowInitiatorRecall(enabled, false)).not.toHaveProperty(
      'allowInitiatorRecall',
    );
  });

  it('refuses a missing or non-boolean value and a workspace that is still saving', (): void => {
    expect(parseInitiatorRecallInput({}, IDLE).ok).toBe(false);
    expect(parseInitiatorRecallInput({ allowed: 'yes' }, IDLE).ok).toBe(false);
    expect(parseInitiatorRecallInput({ allowed: true }, { busy: true }).ok).toBe(false);
  });
});

describe('parseManagerOrgScopeInput', (): void => {
  const ready = { busy: false, hostEnabled: true, policyMode: 'ORG_UNIT' } as const;

  it('takes true and false under 指定組織 and 指定職位 when the host allows it', (): void => {
    expect(parseManagerOrgScopeInput({ enabled: true }, ready)).toEqual({
      ok: true,
      value: true,
    });
    expect(
      parseManagerOrgScopeInput({ enabled: false }, { ...ready, policyMode: 'ORG_UNIT_POSITION' }),
    ).toEqual({ ok: true, value: false });

    const scoped = withScopeManagersToInitiatorPolicyOrgUnits(flow(), true);

    expect(readScopeManagersToInitiatorPolicyOrgUnits(scoped)).toBe(true);
    expect(withScopeManagersToInitiatorPolicyOrgUnits(scoped, false)).not.toHaveProperty(
      'scopeManagersToInitiatorPolicyOrgUnits',
    );
  });

  it.each(['ALL', 'NONE', 'CUSTOM'] as const)(
    'says why when 誰可以發起 is %s, where the screen has no such box',
    (policyMode): void => {
      const result = parseManagerOrgScopeInput({ enabled: true }, { ...ready, policyMode });

      expect(result).toMatchObject({ ok: false });
      expect(result.ok ? '' : result.error).toContain('set_launch_policy');
    },
  );

  it('says the host has not turned it on, as the disabled box does', (): void => {
    const result = parseManagerOrgScopeInput({ enabled: true }, { ...ready, hostEnabled: false });

    expect(result.ok ? '' : result.error).toContain('initiatorOrgUnitScopeEnabled');
  });

  it('refuses a missing value and a workspace that is still saving', (): void => {
    expect(parseManagerOrgScopeInput({}, ready).ok).toBe(false);
    expect(parseManagerOrgScopeInput({ enabled: 1 }, ready).ok).toBe(false);
    expect(parseManagerOrgScopeInput({ enabled: true }, { ...ready, busy: true }).ok).toBe(false);
  });
});

describe('parseSupplementAttachmentsInput', (): void => {
  const none = EMPTY_SUPPLEMENT_ATTACHMENTS_POLICY;

  it('changes only the keys the call names', (): void => {
    const current = { allowApprovers: true, allowInitiator: false, positionIds: ['p1'] };

    expect(parseSupplementAttachmentsInput({ allowInitiator: true }, current, POSITIONS, IDLE)).toEqual({
      ok: true,
      value: { allowApprovers: true, allowInitiator: true, positionIds: ['p1'] },
    });
    expect(parseSupplementAttachmentsInput({ positionIds: ['p2', 'p2'] }, current, POSITIONS, IDLE)).toEqual({
      ok: true,
      value: { allowApprovers: true, allowInitiator: false, positionIds: ['p2'] },
    });
  });

  it('stores nothing once everybody is switched off again, as the section does', (): void => {
    const parsed = parseSupplementAttachmentsInput(
      { allowApprovers: false, allowInitiator: false, positionIds: [] },
      { allowApprovers: true, allowInitiator: true, positionIds: ['p1'] },
      POSITIONS,
      IDLE,
    );

    expect(parsed.ok).toBe(true);

    if (parsed.ok) {
      const written = withSupplementAttachmentsPolicy(
        withSupplementAttachmentsPolicy(flow(), { ...none, allowInitiator: true }),
        parsed.value,
      );

      expect(written).not.toHaveProperty('supplementAttachments');
      expect(readSupplementAttachmentsPolicy(written)).toEqual(none);
    }
  });

  it('refuses an unknown position, a bad shape, an empty call and a busy workspace', (): void => {
    expect(parseSupplementAttachmentsInput({ positionIds: ['nope'] }, none, POSITIONS, IDLE).ok).toBe(false);
    expect(parseSupplementAttachmentsInput({ positionIds: [''] }, none, POSITIONS, IDLE).ok).toBe(false);
    expect(parseSupplementAttachmentsInput({ positionIds: 'p1' }, none, POSITIONS, IDLE).ok).toBe(false);
    expect(parseSupplementAttachmentsInput({ allowInitiator: 'x' }, none, POSITIONS, IDLE).ok).toBe(false);
    expect(parseSupplementAttachmentsInput({}, none, POSITIONS, IDLE).ok).toBe(false);
    expect(parseSupplementAttachmentsInput({ allowInitiator: true }, none, POSITIONS, { busy: true }).ok).toBe(false);
  });

  it('summarises who may add attachments', (): void => {
    expect(readSupplementAttachmentsSummary(none, POSITIONS)).toBe('不開放補件');
    expect(
      readSupplementAttachmentsSummary(
        { allowApprovers: true, allowInitiator: true, positionIds: ['p1', 'gone'] },
        POSITIONS,
      ),
    ).toBe('申請人、簽核過的人、職位：經理、gone');
  });
});

describe('field access preview and overview', (): void => {
  const hidden = [{ display: 'HIDE', fieldKey: 'amount', fill: 'NONE' }];

  it('previews only the cells that would change, per stage', (): void => {
    const preview = readFieldAccessPreview(flow(), flow(hidden), FORM);

    expect(preview.cells).toEqual([{ choice: 'HIDE', fieldKey: 'amount', nodeId: 'u1' }]);
    expect(preview.lines).toEqual(['「主管簽核」：1 格']);
  });

  it('previews nothing when the result is the same as now', (): void => {
    expect(readFieldAccessPreview(flow(hidden), flow(hidden), FORM).cells).toEqual([]);
  });

  it('summarizes the matrix and counts the cells still on default', (): void => {
    const overview = readFieldAccessOverview(flow(hidden), FORM);

    expect(overview.columns).toEqual([{ label: '主管簽核', nodeId: 'u1' }]);
    expect(overview.rows.find((row) => row.fieldKey === 'amount')?.cells).toEqual({ u1: '隱藏' });
    expect(overview.unsetCells).toBe(1);
    expect(readFieldAccessOverview(flow(), FORM, { fieldKey: 'reason' }).rows).toHaveLength(1);
    expect(readFieldAccessOverview(flow(), FORM, { nodeId: 'other' }).columns).toEqual([]);
  });
});

describe('versions', (): void => {
  const version = (id: string, n: number, status: 'DRAFT' | 'PUBLISHED'): ApprovalTemplateVersionRecord =>
    ({
      formDefinitionVersionId: null,
      id,
      initiatorPolicyCel: null,
      launchMode: 'OPEN',
      publishedAt: status === 'DRAFT' ? null : '2026-01-01T00:00:00Z',
      releaseNote: n === 2 ? '加財務' : undefined,
      status,
      version: n,
      workflowDefinition: flow(),
    }) as unknown as ApprovalTemplateVersionRecord;
  const record = {
    template: { currentVersionId: 'v2' },
    versions: [version('v1', 1, 'PUBLISHED'), version('v2', 2, 'PUBLISHED'), version('v3', 3, 'DRAFT')],
  } as unknown as TemplateDesignerRecord;

  it('lists newest first and marks the live one', (): void => {
    expect(readVersionList(record).map((row) => [row.version, row.isCurrent, row.releaseNote])).toEqual([
      [3, false, null],
      [2, true, '加財務'],
      [1, false, null],
    ]);
  });

  it('compares a version with the draft by tab', (): void => {
    const content = { formSchema: FORM, initiatorPolicyCel: null, launchMode: 'OPEN', workflowDefinition: flow() };
    const comparison = readVersionComparison(
      version('v1', 1, 'PUBLISHED'),
      content,
      { ...content, workflowDefinition: flow([{ display: 'HIDE', fieldKey: 'amount', fill: 'NONE' }]) },
    );

    expect(comparison.version).toBe(1);
    expect(comparison.changes.some((change) => change.tab === 'access')).toBe(true);
  });
});

describe('assistant context caption and links', (): void => {
  it('names the tab, the selection and the overlay', (): void => {
    const base = { fieldLabel: '金額', nodeLabel: '第一關簽核', overlay: 'none' as const };

    expect(readAssistantContextLine({ ...base, tab: 'flow' })).toBe('正在看：簽核流程 · 第一關簽核');
    expect(readAssistantContextLine({ ...base, tab: 'form' })).toBe('正在看：申請表單 · 金額');
    expect(readAssistantContextLine({ ...base, tab: 'access' })).toBe('正在看：欄位權限');
    expect(readAssistantContextLine({ ...base, overlay: 'versions', tab: 'flow' })).toBe('正在看：版本紀錄');
    expect(readAssistantContextLine({ ...base, overlay: 'dry_run', tab: 'flow' })).toBe('正在看：試跑流程');
  });

  it('offers one link per tab, labelled with the tab name', (): void => {
    expect(readWorkspaceLinks((tab) => `#t:${tab}`)).toEqual([
      { href: '#t:basics', label: '基本設定' },
      { href: '#t:form', label: '申請表單' },
      { href: '#t:flow', label: '簽核流程' },
      { href: '#t:access', label: '欄位權限' },
      { href: '#t:publish', label: '檢查與發布' },
    ]);
  });
});

describe('readWorkspaceStartOptions', (): void => {
  const issue = (id: string, tab: WorkspaceIssue['tab'], message: string): WorkspaceIssue => ({
    blocksSave: false,
    id,
    incomplete: false,
    message,
    tab,
    target: null,
  });
  const base: StartOptionInput = {
    accessUnsetCells: 0,
    descriptionEmpty: false,
    fieldCount: 3,
    hasApproval: true,
    issues: [],
    lastDryRunMinutesAgo: null,
    launchPolicyUnset: false,
    overlay: 'none',
    publishedVersion: 3,
    selectedFieldLabel: null,
    selectedNodeLabel: null,
    tab: 'flow',
  };

  it('starts a blank template from one sentence, on any tab', (): void => {
    const options = readWorkspaceStartOptions({
      ...base,
      fieldCount: 0,
      hasApproval: false,
      launchPolicyUnset: true,
      tab: 'basics',
    });

    expect(options.map((item) => item.id)).toEqual(['blank-oneline', 'blank-similar', 'blank-launch']);
    expect(options[0].consequence).toBe('confirm');
  });

  it('suggests the missing launch setup on 基本設定', (): void => {
    const options = readWorkspaceStartOptions({
      ...base,
      descriptionEmpty: true,
      issues: [issue('initiator-policy', 'basics', '發起權限未設')],
      launchPolicyUnset: true,
      tab: 'basics',
    });

    expect(options.map((item) => item.id)).toEqual(['basics-issues', 'basics-launch-all', 'basics-launch-org']);
  });

  it('follows the selected field on 申請表單, or the whole form without one', (): void => {
    expect(
      readWorkspaceStartOptions({ ...base, selectedFieldLabel: '請假天數', tab: 'form' })[0].prompt,
    ).toContain('請假天數');
    expect(readWorkspaceStartOptions({ ...base, tab: 'form' }).map((item) => item.id)).toEqual([
      'form-review',
      'form-validate',
    ]);
  });

  it('suggests the selected stage and the flow problems on 簽核流程', (): void => {
    const ids = readWorkspaceStartOptions({
      ...base,
      issues: [issue('flow-x', 'flow', '缺預設路徑')],
      selectedNodeLabel: '第一關簽核',
    }).map((item) => item.id);

    expect(ids).toEqual(['flow-issues', 'flow-node', 'flow-branch']);
  });

  it('offers the preview-first matrix change on 欄位權限', (): void => {
    const options = readWorkspaceStartOptions({ ...base, accessUnsetCells: 4, tab: 'access' });

    expect(options[0].basis).toBe('4 格還是預設');
    expect(options.some((item) => item.consequence === 'confirm')).toBe(true);
  });

  it('turns the issue list into the first option on 檢查與發布', (): void => {
    const options = readWorkspaceStartOptions({
      ...base,
      issues: [issue('a', 'flow', '條件缺預設路徑'), issue('b', 'basics', '發起權限未設')],
      lastDryRunMinutesAgo: 10,
      tab: 'publish',
    });

    expect(options[0].prompt).toBe('修正 2 個問題');
    expect(options[1].basis).toBe('上次試跑 10 分鐘前');
    expect(options[2].basis).toBe('依這次和 v3 的差異整理');
  });

  it('keeps 版本紀錄 read-only except the draft replacement, which asks first', (): void => {
    const options = readWorkspaceStartOptions({ ...base, overlay: 'versions' });

    expect(options.map((item) => item.consequence)).toEqual(['view', 'view', 'confirm']);
  });
});

describe('buildWorkspaceScreenContext', (): void => {
  const input = {
    definition: flow([{ display: 'HIDE', fieldKey: 'amount', fill: 'NONE' }]),
    dialect: 'cel-v2' as const,
    dryRun: { errors: [], ranAt: 1_000_000, valid: true },
    formSchema: FORM,
    formSelectedFieldKey: 'amount',
    formView: 'mobile' as const,
    hasUnsavedChanges: false,
    inspectorTab: 'sla' as const,
    issues: [],
    launchMode: 'OPEN' as const,
    launchPolicySummary: '全公司員工可以發起',
    now: 1_000_000 + 10 * 60_000,
    overlay: 'versions' as const,
    publishedVersion: 3,
    selectedEdgeId: null,
    selectedNodeId: 'u1',
    settings: {
      initiatorRecall: true,
      managerOrgScope: null,
      supplementAttachments: '申請人',
      unavailableSlaTimeoutActions: ['自動核准'],
    },
    status: 'DRAFT' as const,
    tab: 'flow' as const,
    templateName: '請假',
  };

  it('carries the tab, inspector tab, overlay, selection, matrix and last dry run', (): void => {
    const context = buildWorkspaceScreenContext(input) as Record<string, unknown>;

    expect(context.tab).toBe('flow');
    expect(context.inspectorTab).toBe('sla');
    expect(context.overlay).toBe('versions');
    expect(context.selection).toEqual({ id: 'u1', kind: 'node', label: '主管簽核' });
    expect(context.lastDryRun).toEqual({ errors: [], minutesAgo: 10, valid: true });
    expect(context.fieldAccess).toMatchObject({
      fieldCount: 2,
      nonDefaultCells: [{ choice: 'HIDE', fieldKey: 'amount', nodeId: 'u1' }],
      unsetCells: 1,
    });
    expect(context.form).toMatchObject({ selectedFieldKey: 'amount', view: 'mobile' });
    expect(context.launch).toMatchObject({ dialect: 'cel-v2', mode: 'OPEN' });
    expect(context.settings).toEqual({
      initiatorRecall: true,
      managerOrgScope: null,
      supplementAttachments: '申請人',
      unavailableSlaTimeoutActions: ['自動核准'],
    });
  });

  it('selects an edge on the flow tab and a field on the form tab', (): void => {
    expect(
      (buildWorkspaceScreenContext({ ...input, selectedEdgeId: 'e2', selectedNodeId: null }) as { selection: unknown })
        .selection,
    ).toMatchObject({ id: 'e2', kind: 'edge' });
    expect(
      (buildWorkspaceScreenContext({ ...input, tab: 'form' }) as { selection: unknown }).selection,
    ).toEqual({ id: 'amount', kind: 'field', label: '金額' });
  });

  it('leaves out the inspector tab and the overlay when there is none', (): void => {
    const context = buildWorkspaceScreenContext({
      ...input,
      dryRun: null,
      overlay: 'none',
      selectedNodeId: null,
    }) as Record<string, unknown>;

    expect(context.inspectorTab).toBeNull();
    expect(context.overlay).toBeNull();
    expect(context.lastDryRun).toBeNull();
  });
});

describe('reference templates', (): void => {
  const template = (
    id: string,
    over: Record<string, unknown> = {},
  ): ApprovalTemplateRecord =>
    ({
      category: null,
      categoryDetail: { name: '人資' },
      currentVersionId: 'v',
      description: null,
      hostManaged: false,
      id,
      isActive: true,
      name: `模板 ${id}`,
      ...over,
    }) as unknown as ApprovalTemplateRecord;

  it('lists only published, active, designer-made templates but the open one', (): void => {
    const list = readPublishedTemplateList(
      [
        template('a'),
        template('draft-only', { currentVersionId: null }),
        template('off', { isActive: false }),
        template('host', { hostManaged: true }),
        template('self'),
      ],
      'self',
    );

    expect(list).toEqual([
      { category: '人資', description: null, id: 'a', name: '模板 a' },
    ]);
  });

  it('reads the published structure, not the draft', (): void => {
    const published = {
      formDefinitionVersionId: 'fv',
      id: 'v1',
      status: 'PUBLISHED',
      version: 2,
      workflowDefinition: flow(),
    };
    const draft = { ...published, id: 'v2', status: 'DRAFT', version: 3 };
    const record = {
      formVersionIndex: [{ id: 'fv', schema: FORM }],
      template: { currentVersionId: 'v1', description: '請假', name: '請假申請' },
      versions: [draft, published],
    } as unknown as TemplateDesignerRecord;

    expect(readPublishedTemplateReference(record)).toEqual({
      description: '請假',
      fields: [
        { fieldKey: 'reason', label: '事由', required: true, type: 'text' },
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
      ],
      name: '請假申請',
      stages: [{ label: '主管簽核', type: 'userTask' }],
      version: 2,
    });
  });

  it('is null without a published version', (): void => {
    expect(
      readPublishedTemplateReference({
        formVersionIndex: [],
        template: { currentVersionId: null },
        versions: [],
      } as unknown as TemplateDesignerRecord),
    ).toBeNull();
  });
});
