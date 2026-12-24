import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import type {
  ApprovalTemplateLaunchMode,
  ApprovalTemplateRecord,
  ApprovalTemplateVersionRecord,
  TemplateDesignerRecord,
} from '@rytass/bpm-core-client/template';
import {
  readFieldAccessMatrix,
  type FieldAccessChoice,
} from '@rytass/bpm-core-shared';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type {
  WorkflowDefinition,
  WorkflowSupplementAttachmentsPolicy,
} from '@rytass/bpm-core-shared/workflow';
import type { FieldAccessPreviewCell } from '../field-access-matrix/FieldAccessMatrixDrawer';
import {
  readDefaultInitiatorPolicyDraft,
  type InitiatorPolicyDraft,
  type InitiatorPolicyMode,
} from '../initiator-policy';
import { isSupplementAttachmentsPolicyActive } from '../supplement-attachments-policy';
import {
  readTemplateChangeSummary,
  type TemplateChangeItem,
  type TemplateContentSnapshot,
} from './template-change-summary';
import {
  readWorkspaceTabLabel,
  WORKSPACE_TABS,
  type WorkspaceIssue,
  type WorkspaceTabKey,
} from './workspace-issues';
import { readEdgeEndpointsLabel } from '../designer-workflow-issue';

/** The result of reading a tool's input: a value, or why it is not usable. */
export type ToolInputResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

const fail = <T>(error: string): ToolInputResult<T> => ({ error, ok: false });
const succeed = <T>(value: T): ToolInputResult<T> => ({ ok: true, value });

function readArgs(input: unknown): Readonly<Record<string, unknown>> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? (input as Readonly<Record<string, unknown>>)
    : {};
}

/** A required, non-empty string argument. */
export function readRequiredStringArg(
  input: unknown,
  key: string,
): ToolInputResult<string> {
  const value = readArgs(input)[key];

  return typeof value === 'string' && value.trim() !== ''
    ? succeed(value.trim())
    : fail(`缺少 ${key}。`);
}

function readEnumArg<T extends string>(
  input: unknown,
  key: string,
  allowed: readonly T[],
): ToolInputResult<T> {
  const value = readArgs(input)[key];
  const match = allowed.find((candidate) => candidate === value);

  return match === undefined
    ? fail(`${key} 只能是：${allowed.join('、')}。`)
    : succeed(match);
}

export type WorkspacePanelName = 'dry_run' | 'none' | 'versions';

export function parseOpenPanelInput(
  input: unknown,
): ToolInputResult<WorkspacePanelName> {
  return readEnumArg(input, 'panel', ['versions', 'dry_run', 'none']);
}

export type FormViewName = 'design' | 'desktop' | 'mobile';

export function parseFormViewInput(
  input: unknown,
): ToolInputResult<FormViewName> {
  return readEnumArg(input, 'view', ['design', 'desktop', 'mobile']);
}

export type InspectorTabName = 'adv' | 'pass' | 'ret' | 'sla' | 'who';

export function parseInspectorTabInput(
  input: unknown,
): ToolInputResult<InspectorTabName> {
  return readEnumArg(input, 'tab', ['who', 'pass', 'ret', 'sla', 'adv']);
}

export function parseLaunchModeInput(
  input: unknown,
): ToolInputResult<ApprovalTemplateLaunchMode> {
  return readEnumArg<ApprovalTemplateLaunchMode>(input, 'mode', [
    'OPEN',
    'HOST_ONLY',
  ]);
}

/**
 * The 誰可以發起 draft a `set_launch_policy` call asks for, checked against
 * the organizations and positions the workspace knows. Several organizations
 * make a multi-organization policy; the draft's CEL is built by the caller
 * with `readInitiatorPolicyCel`.
 */
export function parseLaunchPolicyInput(
  input: unknown,
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
): ToolInputResult<InitiatorPolicyDraft> {
  const mode = readEnumArg(input, 'mode', [
    'ALL',
    'NONE',
    'ORG_UNIT',
    'ORG_UNIT_POSITION',
  ] as const);

  if (!mode.ok) {
    return mode;
  }

  if (mode.value === 'ALL' || mode.value === 'NONE') {
    return succeed(readDefaultInitiatorPolicyDraft(mode.value));
  }

  const args = readArgs(input);
  const rawIds: readonly unknown[] = Array.isArray(args.orgUnitIds)
    ? args.orgUnitIds
    : [];
  const orgUnitIds = [
    ...new Set(
      rawIds.filter(
        (id): id is string => typeof id === 'string' && id.trim() !== '',
      ),
    ),
  ];

  if (orgUnitIds.length === 0) {
    return fail('這個選項要用 orgUnitIds 指定至少一個組織（先用 list_org_units 查）。');
  }

  const unknownId = orgUnitIds.find(
    (id) => !orgUnits.some((unit) => unit.id === id),
  );

  if (unknownId !== undefined) {
    return fail(`找不到組織：${unknownId}。`);
  }

  const base = readDefaultInitiatorPolicyDraft(mode.value);
  const includeDescendants =
    typeof args.includeDescendants === 'boolean'
      ? args.includeDescendants
      : (base.includeDescendants ?? true);

  if (mode.value === 'ORG_UNIT') {
    return succeed({ ...base, includeDescendants, orgUnitIds });
  }

  if (orgUnitIds.length !== 1) {
    return fail('指定職位時只能選一個組織。');
  }

  const positionId = args.positionId;

  if (
    typeof positionId !== 'string' ||
    !positions.some((position) => position.id === positionId)
  ) {
    return fail('找不到 positionId，先用 list_positions 查。');
  }

  return succeed({ ...base, includeDescendants, orgUnitIds, positionId });
}

/** What the screen requires before a setting can be reached; see the parsers. */
export type SettingsGate = Readonly<{
  /** The workspace is still loading or saving, so its controls are disabled. */
  busy: boolean;
}>;

const BUSY_MESSAGE =
  '模板還在載入或儲存中，畫面上的這個設定現在不能改，請稍後再試。';

function readOptionalBooleanArg(
  input: unknown,
  key: string,
): ToolInputResult<boolean | undefined> {
  const value = readArgs(input)[key];

  if (value === undefined) {
    return succeed(undefined);
  }

  return typeof value === 'boolean'
    ? succeed(value)
    : fail(`${key} 只能是 true 或 false。`);
}

/** `set_initiator_recall`: the 申請人收回 checkbox, on or off. */
export function parseInitiatorRecallInput(
  input: unknown,
  gate: SettingsGate,
): ToolInputResult<boolean> {
  if (gate.busy) {
    return fail(BUSY_MESSAGE);
  }

  const allowed = readOptionalBooleanArg(input, 'allowed');

  if (!allowed.ok) {
    return allowed;
  }

  return allowed.value === undefined
    ? fail('缺少 allowed（true＝允許申請人收回，false＝不允許）。')
    : succeed(allowed.value);
}

/**
 * `set_manager_org_scope`: the 主管只從這些組織找 checkbox. The screen shows it
 * only under 指定組織 and 指定職位, and keeps it disabled until the host turns
 * `initiatorOrgUnitScopeEnabled` on; the tool refuses in the same cases, with
 * the reason, instead of writing something the screen would not let the user.
 */
export function parseManagerOrgScopeInput(
  input: unknown,
  gate: SettingsGate &
    Readonly<{ hostEnabled: boolean; policyMode: InitiatorPolicyMode }>,
): ToolInputResult<boolean> {
  if (
    gate.policyMode !== 'ORG_UNIT' &&
    gate.policyMode !== 'ORG_UNIT_POSITION'
  ) {
    return fail(
      '「主管只從這些組織找」只在「誰可以發起」是指定組織或指定職位時才有；目前不是，先用 set_launch_policy 設定（使用者按「套用」後才生效）。',
    );
  }

  if (!gate.hostEnabled) {
    return fail(
      '系統端沒有開啟 initiatorOrgUnitScopeEnabled，畫面上的「主管只從這些組織找」是停用的，無法設定；需要請使用者請系統管理員開啟。',
    );
  }

  if (gate.busy) {
    return fail(BUSY_MESSAGE);
  }

  const enabled = readOptionalBooleanArg(input, 'enabled');

  if (!enabled.ok) {
    return enabled;
  }

  return enabled.value === undefined
    ? fail('缺少 enabled（true＝勾選，false＝取消勾選）。')
    : succeed(enabled.value);
}

/**
 * `set_supplement_attachments`: the 結案後補件 section. Only the keys the call
 * names change; `positionIds` replaces the whole list and must name positions
 * that exist (the screen would keep a vanished one visible and removable, but
 * the assistant has no business adding one).
 */
export function parseSupplementAttachmentsInput(
  input: unknown,
  current: WorkflowSupplementAttachmentsPolicy,
  positions: readonly PositionRecord[],
  gate: SettingsGate,
): ToolInputResult<WorkflowSupplementAttachmentsPolicy> {
  if (gate.busy) {
    return fail(BUSY_MESSAGE);
  }

  const args = readArgs(input);
  const allowInitiator = readOptionalBooleanArg(input, 'allowInitiator');
  const allowApprovers = readOptionalBooleanArg(input, 'allowApprovers');

  if (!allowInitiator.ok) {
    return allowInitiator;
  }

  if (!allowApprovers.ok) {
    return allowApprovers;
  }

  const rawIds = args.positionIds;

  if (rawIds !== undefined && !Array.isArray(rawIds)) {
    return fail('positionIds 要是職位 id 的陣列（先用 list_positions 查）。');
  }

  const positionIds =
    rawIds === undefined
      ? undefined
      : [
          ...new Set(
            (rawIds as readonly unknown[]).map((id) =>
              typeof id === 'string' ? id.trim() : '',
            ),
          ),
        ];

  if (
    allowInitiator.value === undefined &&
    allowApprovers.value === undefined &&
    positionIds === undefined
  ) {
    return fail(
      '至少要傳 allowInitiator、allowApprovers、positionIds 其中一個。',
    );
  }

  const unknownId = positionIds?.find(
    (id) => id === '' || !positions.some((position) => position.id === id),
  );

  if (unknownId !== undefined) {
    return fail(
      `找不到職位：${unknownId || '(空白)'}，先用 list_positions 查。`,
    );
  }

  return succeed({
    allowApprovers: allowApprovers.value ?? current.allowApprovers,
    allowInitiator: allowInitiator.value ?? current.allowInitiator,
    positionIds: positionIds ?? current.positionIds,
  });
}

/** One line of what 結案後補件 allows, for the tool result and the step list. */
export function readSupplementAttachmentsSummary(
  policy: WorkflowSupplementAttachmentsPolicy,
  positions: readonly PositionRecord[],
): string {
  if (!isSupplementAttachmentsPolicyActive(policy)) {
    return '不開放補件';
  }

  const names = policy.positionIds.map(
    (id) => positions.find((position) => position.id === id)?.name ?? id,
  );

  return [
    ...(policy.allowInitiator ? ['申請人'] : []),
    ...(policy.allowApprovers ? ['簽核過的人'] : []),
    ...(names.length > 0 ? [`職位：${names.join('、')}`] : []),
  ].join('、');
}

/** What `set_field_access_matrix` would change, as the matrix's preview. */
export interface FieldAccessPreview {
  /** Only the cells whose choice would change. */
  readonly cells: readonly FieldAccessPreviewCell[];
  /** One line per stage, for the confirmation card. */
  readonly lines: readonly string[];
}

/**
 * The cells that differ between the definition now and the one a
 * `set_field_access_matrix` call would produce (run on a scratch state, not
 * committed), as the matrix's preview.
 */
export function readFieldAccessPreview(
  before: WorkflowDefinition,
  after: WorkflowDefinition,
  schema: FormDefinitionSchema | null,
): FieldAccessPreview {
  const current = readFieldAccessMatrix(before, schema);
  const next = readFieldAccessMatrix(after, schema);
  const currentChoices = new Map(
    current.rows.flatMap((row) =>
      row.cells.map((cell): [string, FieldAccessChoice] => [
        `${cell.nodeId}\u0000${row.fieldKey}`,
        cell.choice,
      ]),
    ),
  );
  const cells = next.rows.flatMap((row) =>
    row.cells
      .filter(
        (cell) =>
          currentChoices.get(`${cell.nodeId}\u0000${row.fieldKey}`) !==
          cell.choice,
      )
      .map(
        (cell): FieldAccessPreviewCell => ({
          choice: cell.choice,
          fieldKey: row.fieldKey,
          nodeId: cell.nodeId,
        }),
      ),
  );
  const lines = next.columns
    .map((column) => ({
      count: cells.filter((cell) => cell.nodeId === column.nodeId).length,
      label: column.label || column.nodeId,
    }))
    .filter((item) => item.count > 0)
    .map((item) => `「${item.label}」：${item.count} 格`);

  return { cells, lines };
}

const CHOICE_TEXT: Readonly<Record<FieldAccessChoice, string>> = {
  COLUMNS: '部分欄可補填',
  DEFAULT: '預設',
  FILL_OPTIONAL: '可補填（選填）',
  FILL_REQUIRED: '必須補填',
  HIDE: '隱藏',
  SHOW: '顯示',
};

/** What `get_field_access` returns: the matrix as short text, no JSON noise. */
export function readFieldAccessOverview(
  definition: WorkflowDefinition,
  schema: FormDefinitionSchema | null,
  filter: { readonly fieldKey?: string; readonly nodeId?: string } = {},
): {
  readonly columns: readonly { readonly label: string; readonly nodeId: string }[];
  readonly rows: readonly {
    readonly cells: Readonly<Record<string, string>>;
    readonly fieldKey: string;
    readonly label: string;
  }[];
  readonly unsetCells: number;
} {
  const matrix = readFieldAccessMatrix(definition, schema);
  const columns = matrix.columns
    .filter((column) => !filter.nodeId || column.nodeId === filter.nodeId)
    .map((column) => ({ label: column.label, nodeId: column.nodeId }));
  const rows = matrix.rows
    .filter((row) => !filter.fieldKey || row.fieldKey === filter.fieldKey)
    .map((row) => ({
      cells: Object.fromEntries(
        row.cells
          .filter((cell) => columns.some((column) => column.nodeId === cell.nodeId))
          .map((cell) => [cell.nodeId, CHOICE_TEXT[cell.choice]]),
      ),
      fieldKey: row.fieldKey,
      label: row.field.label,
    }));

  return {
    columns,
    rows,
    unsetCells: rows.reduce(
      (total, row) =>
        total +
        Object.values(row.cells).filter((text) => text === CHOICE_TEXT.DEFAULT)
          .length,
      0,
    ),
  };
}

/** One row of `list_published_templates`. */
export interface PublishedTemplateSummary {
  readonly category: string | null;
  readonly description: string | null;
  readonly id: string;
  readonly name: string;
}

/** The most templates `list_published_templates` hands the model. */
export const PUBLISHED_TEMPLATE_LIST_LIMIT = 30;

/**
 * The templates the assistant may look at for reference: published, active
 * and made in the designer (not host-managed), other than the one open.
 */
export function readPublishedTemplateList(
  templates: readonly ApprovalTemplateRecord[],
  currentTemplateId: string | null,
): readonly PublishedTemplateSummary[] {
  return templates
    .filter(
      (template) =>
        template.currentVersionId !== null &&
        template.isActive &&
        !template.hostManaged &&
        template.id !== currentTemplateId,
    )
    .slice(0, PUBLISHED_TEMPLATE_LIST_LIMIT)
    .map((template) => ({
      category: template.categoryDetail?.name ?? template.category,
      description: template.description,
      id: template.id,
      name: template.name,
    }));
}

/** What `read_published_template` returns: structure only, no settings. */
export interface PublishedTemplateReference {
  readonly description: string | null;
  readonly fields: readonly {
    readonly fieldKey: string;
    readonly label: string;
    readonly required: boolean;
    readonly type: string;
  }[];
  readonly name: string;
  readonly stages: readonly { readonly label: string; readonly type: string }[];
  readonly version: number;
}

/**
 * The structure of a template's published version (never its draft): the
 * form fields and the stages between start and end. `null` when it has no
 * published version.
 */
export function readPublishedTemplateReference(
  record: TemplateDesignerRecord,
): PublishedTemplateReference | null {
  const version = record.versions.find(
    (candidate) =>
      candidate.id === record.template.currentVersionId &&
      candidate.status === 'PUBLISHED',
  );

  if (!version) {
    return null;
  }

  const schema =
    record.formVersionIndex.find(
      (formVersion) => formVersion.id === version.formDefinitionVersionId,
    )?.schema ?? null;

  return {
    description: record.template.description,
    fields: (schema?.fields ?? []).map((field) => ({
      fieldKey: field.fieldKey,
      label: field.label,
      required: field.required,
      type: field.type,
    })),
    name: record.template.name,
    stages: version.workflowDefinition.nodes
      .filter((node) => node.type !== 'startEvent' && node.type !== 'endEvent')
      .map((node) => ({ label: node.data.label || node.id, type: node.type })),
    version: version.version,
  };
}

/** One row of `list_versions`. */
export interface WorkspaceVersionSummary {
  readonly id: string;
  readonly isCurrent: boolean;
  readonly publishedAt: string | null;
  readonly releaseNote: string | null;
  readonly status: ApprovalTemplateVersionRecord['status'];
  readonly version: number;
}

export function readVersionList(
  record: TemplateDesignerRecord,
): readonly WorkspaceVersionSummary[] {
  return [...record.versions]
    .sort((left, right) => right.version - left.version)
    .map((version) => ({
      id: version.id,
      isCurrent: version.id === record.template.currentVersionId,
      publishedAt: version.publishedAt,
      releaseNote: version.releaseNote ?? null,
      status: version.status,
      version: version.version,
    }));
}

/** What `compare_version` returns: how the draft differs from that version. */
export function readVersionComparison(
  version: ApprovalTemplateVersionRecord,
  versionContent: TemplateContentSnapshot,
  draftContent: TemplateContentSnapshot,
): {
  readonly changes: readonly Pick<TemplateChangeItem, 'tab' | 'text'>[];
  readonly version: number;
} {
  return {
    changes: readTemplateChangeSummary(versionContent, draftContent).map(
      (item) => ({ tab: item.tab, text: item.text }),
    ),
    version: version.version,
  };
}

/** The workspace's tabs as 前往 buttons: `前往：<分頁名>`. */
export function readWorkspaceLinks(
  buildHref: (tab: WorkspaceTabKey) => string,
): readonly { readonly href: string; readonly label: string }[] {
  return WORKSPACE_TABS.map((tab) => ({
    href: buildHref(tab.key),
    label: tab.label,
  }));
}

/** The line above the conversation: where the user is, and what is selected. */
export function readAssistantContextLine(input: {
  readonly fieldLabel: string | null;
  readonly nodeLabel: string | null;
  readonly overlay: WorkspacePanelName;
  readonly tab: WorkspaceTabKey;
}): string {
  if (input.overlay === 'versions') {
    return '正在看：版本紀錄';
  }

  if (input.overlay === 'dry_run') {
    return '正在看：試跑流程';
  }

  const tabLabel = readWorkspaceTabLabel(input.tab);
  const subject =
    input.tab === 'flow'
      ? input.nodeLabel
      : input.tab === 'form'
        ? input.fieldLabel
        : null;

  return subject ? `正在看：${tabLabel} · ${subject}` : `正在看：${tabLabel}`;
}

/** What the composer's context chip reads out of the workspace. */
export interface AssistantContextChipInput {
  readonly accessSize: { readonly fields: number; readonly stages: number };
  readonly fieldCount: number;
  readonly isNewTemplate: boolean;
  readonly issueCount: number;
  readonly launchPolicyUnset: boolean;
  readonly nodeCount: number;
  readonly overlay: WorkspacePanelName;
  readonly publishedVersion: number | null;
  readonly selectedFieldLabel: string | null;
  readonly selectedNodeLabel: string | null;
  readonly tab: WorkspaceTabKey;
}

/**
 * The chip above the composer: the tab plus what the assistant is looking at
 * there (the selected field, the node count, the open issues, the matrix
 * size). Display only; which context the conversation is in is decided by
 * ids elsewhere, so this text may follow what the user types.
 */
export function readAssistantContextChip(
  input: AssistantContextChipInput,
): string {
  if (input.overlay === 'versions') {
    return input.publishedVersion === null
      ? '版本紀錄'
      : `版本紀錄 · v${input.publishedVersion}`;
  }

  const tabLabel = readWorkspaceTabLabel(input.tab);

  switch (input.tab) {
    case 'basics':
      return input.isNewTemplate
        ? `${tabLabel} · 新模板`
        : input.launchPolicyUnset
          ? `${tabLabel} · 發起權限未設定`
          : tabLabel;
    case 'form':
      return input.selectedFieldLabel
        ? `${tabLabel} · 已選：${input.selectedFieldLabel}`
        : input.fieldCount > 0
          ? `${tabLabel} · ${input.fieldCount} 個欄位`
          : tabLabel;
    case 'access':
      return input.accessSize.fields > 0 && input.accessSize.stages > 0
        ? `${tabLabel} · ${input.accessSize.fields} × ${input.accessSize.stages}`
        : tabLabel;
    case 'publish':
      return input.issueCount > 0
        ? `${tabLabel} · ${input.issueCount} 個問題`
        : tabLabel;
    default:
      return input.selectedNodeLabel
        ? `${tabLabel} · ${input.selectedNodeLabel}`
        : input.nodeCount > 0
          ? `${tabLabel} · ${input.nodeCount} 個節點`
          : tabLabel;
  }
}

/** The composer's hint for the open tab, in the wording of the design. */
export function readAssistantPlaceholder(input: {
  readonly hasSelectedField: boolean;
  readonly isBlank: boolean;
  readonly overlay: WorkspacePanelName;
  readonly tab: WorkspaceTabKey;
}): string {
  if (input.overlay === 'versions') {
    return '問版本的事…';
  }

  if (input.isBlank) {
    return '描述這個流程…';
  }

  switch (input.tab) {
    case 'basics':
      return '問這頁的事，或交代一件事…';
    case 'form':
      return input.hasSelectedField
        ? '問這個欄位，或交代一件事…'
        : '問這張表單，或交代一件事…';
    case 'access':
      return '想怎麼設，直接說…';
    case 'publish':
      return '問這頁的事…';
    default:
      return '問這個模板的事，或交代一件事…';
  }
}

/** The inputs the start options are computed from. */
export interface StartOptionInput {
  readonly accessUnsetCells: number;
  readonly descriptionEmpty: boolean;
  readonly fieldCount: number;
  readonly hasApproval: boolean;
  readonly issues: readonly WorkspaceIssue[];
  readonly launchPolicyUnset: boolean;
  readonly lastDryRunMinutesAgo: number | null;
  readonly overlay: WorkspacePanelName;
  readonly publishedVersion: number | null;
  readonly selectedFieldLabel: string | null;
  readonly selectedNodeLabel: string | null;
  readonly tab: WorkspaceTabKey;
}

/** A suggestion, in the shape the assistant panel lists when it is empty. */
export interface StartOption {
  readonly basis: string;
  readonly consequence: 'confirm' | 'draft' | 'view';
  /** Replaces the default consequence badge text. */
  readonly consequenceText?: string;
  /** The card's second line, in place of 「建議依據：…」. */
  readonly detail?: string;
  /** The card's title, in place of the prompt that is sent. */
  readonly label?: string;
  readonly id: string;
  readonly prompt: string;
}

const option = (
  id: string,
  consequence: StartOption['consequence'],
  prompt: string,
  basis: string,
): StartOption => ({ basis, consequence, id, prompt });

/**
 * The suggestions shown at once when the panel is empty, by tab (no model
 * wait): a new template, 基本設定, 申請表單, 簽核流程, 欄位權限, 檢查與發布,
 * and 版本紀錄 while its drawer is open. At most three.
 */
export function readWorkspaceStartOptions(
  input: StartOptionInput,
): readonly StartOption[] {
  if (input.overlay === 'versions') {
    return [
      option(
        'versions-diff',
        'view',
        '草稿和已發布的版本差在哪？',
        '列出表單、流程、權限的差異',
      ),
      option(
        'versions-notes',
        'view',
        '前一版到目前發布的版本改了什麼？整理成發布說明的寫法',
        '依版本差異整理',
      ),
      option(
        'versions-restore',
        'confirm',
        '從前一個版本建立草稿',
        '會取代目前的草稿，先出確認卡',
      ),
    ];
  }

  const isBlank = input.fieldCount === 0 && !input.hasApproval;

  if (isBlank) {
    return [
      {
        ...option(
          'blank-oneline',
          'confirm',
          '我想從一句話建立流程，例如：出差申請，主管簽，超過 3 萬加財務',
          '先列出計畫，你同意才動手',
        ),
        consequenceText: '先列出計畫，你同意才動手',
        detail: '例：「出差申請，主管簽，超過 3 萬加財務」',
        label: '從一句話建立',
      },
      {
        ...option(
          'blank-similar',
          'confirm',
          '參考其他已發布的模板：先列出有哪些，再挑適合的，列出計畫建立這個模板的欄位與關卡',
          '先列出計畫，你同意才動手',
        ),
        consequenceText: '先列出計畫，你同意才動手',
        detail: '從已發布的模板沿用欄位與關卡',
        label: '參考其他模板',
      },
      ...(input.launchPolicyUnset
        ? [
            {
              ...option(
                'blank-launch',
                'draft',
                '先設定誰可以發起',
                '目前沒有設定，發布會被擋',
              ),
              detail: '目前沒有設定，發布會被擋',
              label: '先設定誰可以發起',
            },
          ]
        : []),
    ];
  }

  switch (input.tab) {
    case 'basics':
      return [
        ...(input.issues.length > 0
          ? [
              option(
                'basics-issues',
                'draft',
                '幫我補齊發布前還差的設定',
                `問題清單有 ${input.issues.length} 項`,
              ),
            ]
          : []),
        ...(input.launchPolicyUnset
          ? [
              option(
                'basics-launch-all',
                'draft',
                '設為「全公司員工」可發起',
                '發布前還差：誰可以發起',
              ),
              option(
                'basics-launch-org',
                'confirm',
                '只開放特定部門發起，先問我是哪些部門',
                '告訴我是哪些部門，我幫你選',
              ),
            ]
          : []),
        ...(input.descriptionEmpty
          ? [
              option(
                'basics-description',
                'draft',
                '幫我寫模板說明',
                '目前空白；列表與發起頁會顯示這段',
              ),
            ]
          : []),
      ].slice(0, 3);
    case 'form':
      return input.selectedFieldLabel
        ? [
            option(
              'form-field-auto',
              'draft',
              `「${input.selectedFieldLabel}」改成依其他欄位自動計算`,
              '目前要手動填',
            ),
            option(
              'form-field-validate',
              'draft',
              `幫「${input.selectedFieldLabel}」加上合理的檢核`,
              '依欄位類型與名稱判斷',
            ),
            option(
              'form-field-usage',
              'view',
              `看哪些地方用到「${input.selectedFieldLabel}」`,
              '流程條件與欄位權限',
            ),
          ]
        : [
            option(
              'form-review',
              'view',
              '看看這張表單還缺什麼欄位',
              `目前有 ${input.fieldCount} 個欄位`,
            ),
            option(
              'form-validate',
              'draft',
              '幫必要欄位補上檢核與必填',
              '依欄位類型判斷',
            ),
          ];
    case 'access':
      return [
        ...(input.accessUnsetCells > 0
          ? [
              option(
                'access-unset',
                'draft',
                '幫我設好還沒設定的欄位權限',
                `${input.accessUnsetCells} 格還是預設`,
              ),
            ]
          : []),
        option(
          'access-readonly',
          'confirm',
          '簽核的人都不能改申請內容，先給我預覽',
          '矩陣一次改很多格，用預覽再套用',
        ),
        option(
          'access-explain',
          'view',
          '說明現在每一關看得到、能填哪些欄位',
          '讀取目前的欄位權限',
        ),
      ].slice(0, 3);
    case 'publish':
      return [
        ...(input.issues.length > 0
          ? [
              option(
                'publish-fix',
                'draft',
                `修正 ${input.issues.length} 個問題`,
                input.issues
                  .slice(0, 3)
                  .map((issue) => issue.message)
                  .join('、'),
              ),
            ]
          : []),
        option(
          'publish-dryrun',
          'view',
          '幫我試跑一次流程',
          input.lastDryRunMinutesAgo === null
            ? '還沒試跑過'
            : `上次試跑 ${input.lastDryRunMinutesAgo} 分鐘前`,
        ),
        option(
          'publish-note',
          'draft',
          '幫我寫這次的發布說明',
          input.publishedVersion === null
            ? '第一次發布'
            : `依這次和 v${input.publishedVersion} 的差異整理`,
        ),
      ].slice(0, 3);
    default:
      return [
        ...(input.issues.some((issue) => issue.tab === 'flow')
          ? [
              option(
                'flow-issues',
                'draft',
                '修正簽核流程的問題',
                `${input.issues.filter((issue) => issue.tab === 'flow').length} 個流程問題`,
              ),
            ]
          : []),
        ...(input.selectedNodeLabel
          ? [
              option(
                'flow-node',
                'draft',
                `檢查「${input.selectedNodeLabel}」的簽核人、逾時與退回設定`,
                '目前選取的關卡',
              ),
            ]
          : []),
        option(
          'flow-branch',
          'draft',
          '金額超過 10 萬再加一關財務長',
          '常見的條件分流',
        ),
        option(
          'flow-review',
          'view',
          '幫我檢查這個流程還有什麼問題',
          '發布前看一遍',
        ),
      ]
        .slice(0, 3)
        .map((flowOption) => ({ ...flowOption, dismissible: true }));
  }
}

/** Everything `buildWorkspaceScreenContext` summarizes for the model. */
export interface ScreenContextInput {
  readonly definition: WorkflowDefinition;
  readonly dialect: 'cel-legacy' | 'cel-v2';
  readonly dryRun: {
    readonly errors: readonly string[];
    readonly ranAt: number;
    readonly valid: boolean;
  } | null;
  readonly formSchema: FormDefinitionSchema | null;
  readonly formSelectedFieldKey: string | null;
  readonly formView: FormViewName;
  readonly hasUnsavedChanges: boolean;
  readonly inspectorTab: InspectorTabName;
  readonly issues: readonly WorkspaceIssue[];
  readonly launchMode: ApprovalTemplateLaunchMode;
  readonly launchPolicySummary: string;
  /** Labels of the host pages a decline may point to (`前往：<label>`). */
  readonly hostLinkLabels?: readonly string[];
  readonly now: number;
  readonly overlay: WorkspacePanelName;
  readonly publishedVersion: number | null;
  readonly selectedEdgeId: string | null;
  readonly selectedNodeId: string | null;
  /** The basics-tab settings the assistant can change, as they stand now. */
  readonly settings: {
    readonly initiatorRecall: boolean;
    /** 主管只從這些組織找: `null` when the screen would not offer it. */
    readonly managerOrgScope: boolean | null;
    readonly supplementAttachments: string;
    /** 逾期後 choices the API host does not run, by their name on screen. */
    readonly unavailableSlaTimeoutActions: readonly string[];
  };
  readonly status: 'DRAFT' | 'PUBLISHED';
  readonly tab: WorkspaceTabKey;
  readonly templateName: string | null;
}

/** The most non-default access cells listed, to keep the context small. */
const MAX_ACCESS_CELLS = 60;

/**
 * What the assistant sees of the screen, sent with every message: where the
 * user is (tab, inspector sub-tab, open overlay), what is selected (node,
 * edge, form field), compact form and flow summaries, the field access
 * matrix, the issue list and the latest dry run. Compact on purpose: the
 * model reads full node settings itself through the `get_*` tools.
 */
export function buildWorkspaceScreenContext(
  input: ScreenContextInput,
): Readonly<Record<string, unknown>> {
  const node =
    input.definition.nodes.find(
      (candidate) => candidate.id === input.selectedNodeId,
    ) ?? null;
  const edge =
    input.definition.edges.find(
      (candidate) => candidate.id === input.selectedEdgeId,
    ) ?? null;
  const field =
    input.formSchema?.fields.find(
      (candidate) => candidate.fieldKey === input.formSelectedFieldKey,
    ) ?? null;
  const matrix = readFieldAccessMatrix(input.definition, input.formSchema);
  const nonDefaultCells = matrix.rows.flatMap((row) =>
    row.cells
      .filter((cell) => cell.choice !== 'DEFAULT')
      .map((cell) => ({
        choice: cell.choice,
        fieldKey: row.fieldKey,
        nodeId: cell.nodeId,
      })),
  );
  const unsetCells = matrix.rows.reduce(
    (total, row) =>
      total + row.cells.filter((cell) => cell.choice === 'DEFAULT').length,
    0,
  );
  const selection =
    input.tab === 'flow' && node
      ? { id: node.id, kind: 'node', label: node.data.label }
      : input.tab === 'flow' && edge
        ? {
            id: edge.id,
            kind: 'edge',
            label:
              edge.data.label ??
              readEdgeEndpointsLabel(edge, input.definition.nodes),
          }
        : input.tab === 'form' && field
          ? { id: field.fieldKey, kind: 'field', label: field.label }
          : null;

  return {
    fieldAccess: {
      columns: matrix.columns.map((column) => ({
        label: column.label,
        nodeId: column.nodeId,
      })),
      fieldCount: matrix.rows.length,
      nonDefaultCells: nonDefaultCells.slice(0, MAX_ACCESS_CELLS),
      unsetCells,
    },
    flow: {
      edges: input.definition.edges.map((candidate) => ({
        condition: candidate.data.isDefault
          ? '預設路徑'
          : (candidate.data.label ?? candidate.data.condition ?? null),
        from: candidate.source,
        id: candidate.id,
        to: candidate.target,
      })),
      nodes: input.definition.nodes.map((candidate) => ({
        id: candidate.id,
        label: candidate.data.label,
        type: candidate.type,
      })),
    },
    form: {
      fields: (input.formSchema?.fields ?? []).map((candidate) => ({
        key: candidate.fieldKey,
        label: candidate.label,
        required: candidate.required ?? false,
        type: candidate.type,
      })),
      selectedFieldKey: input.formSelectedFieldKey,
      view: input.formView,
    },
    inspectorTab: input.tab === 'flow' && node ? input.inspectorTab : null,
    issues: input.issues.map((issue) => ({
      id: issue.id,
      message: issue.message,
      tab: issue.tab,
    })),
    lastDryRun:
      input.dryRun === null
        ? null
        : {
            errors: input.dryRun.errors,
            minutesAgo: Math.max(
              0,
              Math.round((input.now - input.dryRun.ranAt) / 60_000),
            ),
            valid: input.dryRun.valid,
          },
    launch: {
      dialect: input.dialect,
      mode: input.launchMode,
      policy: input.launchPolicySummary,
    },
    links: input.hostLinkLabels ?? [],
    overlay: input.overlay === 'none' ? null : input.overlay,
    selection,
    settings: input.settings,
    tab: input.tab,
    template: {
      hasUnsavedChanges: input.hasUnsavedChanges,
      name: input.templateName,
      publishedVersion: input.publishedVersion,
      status: input.status,
    },
  };
}
