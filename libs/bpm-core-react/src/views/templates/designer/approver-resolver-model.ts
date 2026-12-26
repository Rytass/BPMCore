import {
  ApproverResolver,
  ApproverResolverFallback,
  OrgManagerChainStart,
  isFallbackCapableApproverResolverType,
  isOrgManagerChainContinuation,
  isOrgManagerChainSkippingWhenStartReached,
  isOrgManagerChainStartedFromInitiator,
  readOrgManagerChainStartPositionLevel,
  readUnsupportedApproverResolverType,
  readUnsupportedOrgManagerChainStartType,
} from '@rytass/bpm-core-shared/workflow';
import { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import {
  OrgUnitOption,
  PositionOption,
  readOrgUnitOption,
  readPositionOption,
} from '../../../components/admin-picker-options';
import {
  readDefaultMinPositionLevel,
  readMinPositionLevelOptions,
} from './position-level-options';
import {
  readDynamicFormSummary,
  readFormFieldDisplayName,
  readFormMemberManagerSummary,
  readFormOrgUnitManagerSummary,
} from './dynamic-form-resolver-options';

export type ApproverResolverMode = Extract<
  ApproverResolver['type'],
  | 'DIRECT'
  | 'DYNAMIC_FORM'
  | 'INITIATOR'
  | 'NODE_ACTOR'
  | 'ORG_MANAGER'
  | 'ORG_MANAGER_CHAIN'
  | 'ORG_UNIT_MANAGER'
  | 'ORG_UNIT_MEMBER'
  | 'ORG_UNIT_POSITION'
  | 'POSITION'
>;

export type ApproverResolverModeOption = Readonly<{
  id: ApproverResolverMode;
  name: string;
}>;

export type ManagerLevelOption = Readonly<{
  id: string;
  name: string;
  value: number;
}>;

export type MemberSelectOption = Readonly<{
  displayName: string;
  email: string;
  id: string;
  memberId: string;
  name: string;
  /**
   * Set on the placeholder written when a member's profile could not be
   * fetched. Marking it explicitly lets {@link mergeMemberOptions} replace the
   * placeholder once the real profile turns up, instead of the "未知會員"
   * sentinel sticking for the rest of the session.
   */
  unresolved?: boolean;
}>;

export const APPROVER_RESOLVER_MODE_OPTIONS: readonly ApproverResolverModeOption[] =
  [
    { id: 'DIRECT', name: '指定會員' },
    { id: 'DYNAMIC_FORM', name: '表單欄位指定' },
    { id: 'INITIATOR', name: '申請人本人' },
    { id: 'NODE_ACTOR', name: '前關簽核者' },
    { id: 'ORG_MANAGER', name: '發起人主管' },
    { id: 'ORG_MANAGER_CHAIN', name: '主管鏈' },
    { id: 'ORG_UNIT_MANAGER', name: '指定組織主管' },
    { id: 'ORG_UNIT_MEMBER', name: '組織任一人' },
    { id: 'ORG_UNIT_POSITION', name: '組織內職位' },
    { id: 'POSITION', name: '全公司職位' },
  ];

export const MANAGER_LEVEL_OPTIONS: readonly ManagerLevelOption[] = [
  { id: '1', name: '直屬主管', value: 1 },
  { id: '2', name: '第二層主管', value: 2 },
  { id: '3', name: '第三層主管', value: 3 },
];

export type NodeNameRecord = Readonly<{ id: string; name: string }>;

/**
 * The 簽核人 choices of the two sources that start from "someone": the person
 * the source names, or their manager one to three levels up. `value` 0 is the
 * person themselves; it is what the select stores for a source with no
 * manager level.
 */
export const FORM_MEMBER_SUBJECT_OPTIONS: readonly ManagerLevelOption[] = [
  { id: '0', name: '欄位裡的人', value: 0 },
  ...MANAGER_LEVEL_OPTIONS,
];
export const NODE_ACTOR_SUBJECT_OPTIONS: readonly ManagerLevelOption[] = [
  { id: '0', name: '關卡的簽核者', value: 0 },
  ...MANAGER_LEVEL_OPTIONS,
];

export type OrgUnitManagerSource = 'FIXED' | 'FORM_FIELD';

export const ORG_UNIT_SOURCE_OPTIONS: readonly Readonly<{
  id: OrgUnitManagerSource;
  name: string;
}>[] = [
  { id: 'FIXED', name: '固定組織' },
  { id: 'FORM_FIELD', name: '表單欄位' },
];

/**
 * The option for a stored level. A level this screen has no option for (a
 * hand-written or AI-written definition) is shown as itself rather than
 * mistaken for another one.
 */
export function readApproverSubjectOption(
  options: readonly ManagerLevelOption[],
  levelsUp: number,
): ManagerLevelOption {
  return (
    options.find((option) => option.value === levelsUp) ?? {
      id: String(levelsUp),
      name: `第 ${levelsUp} 層主管`,
      value: levelsUp,
    }
  );
}

/**
 * The option for the manager level a FORM_MEMBER_MANAGER / NODE_ACTOR_MANAGER
 * definition stores. Those types always name a manager, so a level below 1 (or
 * not a whole number) is a broken definition: it is shown as an invalid level
 * rather than as the option whose `value` happens to be 0 (本人). The stored
 * JSON is never touched by this read; the publish lint is what blocks it.
 */
export function readStoredManagerLevelOption(
  options: readonly ManagerLevelOption[],
  levelsUp: number,
): ManagerLevelOption {
  if (!Number.isInteger(levelsUp) || levelsUp < 1) {
    return {
      id: `invalid:${levelsUp}`,
      name: `第 ${levelsUp} 層主管（無效）`,
      value: levelsUp,
    };
  }

  return readApproverSubjectOption(options, levelsUp);
}

export function readApproverResolverMode(value: string): ApproverResolverMode {
  // The new sources share a screen option with the source they extend: 依表單
  // 欄位指定 holds the person's manager, 指定組織主管 the form-field org, and
  // 依前面關卡的簽核者 holds both of its 簽核人 choices.
  if (value === 'FORM_MEMBER_MANAGER') {
    return 'DYNAMIC_FORM';
  }

  if (value === 'FORM_ORG_UNIT_MANAGER') {
    return 'ORG_UNIT_MANAGER';
  }

  if (value === 'NODE_ACTOR_MANAGER') {
    return 'NODE_ACTOR';
  }

  return value === 'DYNAMIC_FORM' ||
    value === 'INITIATOR' ||
    value === 'NODE_ACTOR' ||
    value === 'ORG_MANAGER' ||
    value === 'ORG_MANAGER_CHAIN' ||
    value === 'ORG_UNIT_MANAGER' ||
    value === 'ORG_UNIT_MEMBER' ||
    value === 'ORG_UNIT_POSITION' ||
    value === 'POSITION'
    ? value
    : 'DIRECT';
}

export function readDefaultApproverResolver(
  value: string | null,
  positions: readonly PositionRecord[],
): ApproverResolver {
  const mode = readApproverResolverMode(value ?? 'DIRECT');

  if (mode === 'DYNAMIC_FORM') {
    return { formPath: '', type: 'DYNAMIC_FORM' };
  }

  if (mode === 'INITIATOR') {
    return { type: 'INITIATOR' };
  }

  if (mode === 'NODE_ACTOR') {
    return { nodeIds: [], type: 'NODE_ACTOR' };
  }

  if (mode === 'ORG_MANAGER') {
    return { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' };
  }

  if (mode === 'ORG_MANAGER_CHAIN') {
    return {
      minPositionLevel: readDefaultMinPositionLevel(positions),
      type: 'ORG_MANAGER_CHAIN',
    };
  }

  if (mode === 'ORG_UNIT_MANAGER') {
    return { orgUnitId: '', type: 'ORG_UNIT_MANAGER' };
  }

  if (mode === 'ORG_UNIT_MEMBER') {
    return {
      includeDescendants: false,
      orgUnitId: '',
      type: 'ORG_UNIT_MEMBER',
    };
  }

  if (mode === 'ORG_UNIT_POSITION') {
    return {
      includeDescendants: false,
      orgUnitId: '',
      positionId: '',
      type: 'ORG_UNIT_POSITION',
    };
  }

  if (mode === 'POSITION') {
    return { positionId: '', type: 'POSITION' };
  }

  return { memberIds: [], type: 'DIRECT' };
}

type FallbackCapableApproverResolver = Extract<
  ApproverResolver,
  { readonly fallback?: ApproverResolverFallback }
>;

// The shared table decides which types look a manager up; a type this build
// does not know is never one of them, so it passes through untouched.
function isFallbackCapableResolver(
  resolver: ApproverResolver,
): resolver is FallbackCapableApproverResolver {
  return isFallbackCapableApproverResolverType(resolver.type);
}

export function updateApproverResolverFallback(
  resolver: ApproverResolver,
  fallback: ApproverResolverFallback,
): ApproverResolver {
  if (isFallbackCapableResolver(resolver)) {
    return { ...resolver, fallback };
  }

  return resolver;
}

/** The hint of the 限送件歸屬範圍 toggle on a POSITION source or fallback. */
export const POSITION_SCOPE_LIMIT_HINT =
  '只派給職位歸屬在案件送件歸屬範圍內（範圍單位本身或其下層）的持有人；送件沒帶範圍時，走到這關會報錯（不會派給全部持有人）。';

/** The same hint while the API host has the submission scope off. */
export const POSITION_SCOPE_LIMIT_HOST_OFF_HINT =
  '需由系統端開啟 initiatorOrgUnitScopeEnabled 才能使用，目前未開啟。';

/** Shown when the switch is on although the host has the scope off. */
export const POSITION_SCOPE_LIMIT_STUCK_HINT =
  '系統端目前未開啟 initiatorOrgUnitScopeEnabled，案件走到這關會報錯，請關閉此設定或請系統管理員開啟。';

/**
 * Switches `limitToInitiatorOrgUnitScope` of a POSITION source or fallback.
 * Turning it off drops the key instead of writing `false`, so a definition
 * that never used it reads back exactly as saved.
 */
export function withPositionScopeLimit<
  T extends { readonly limitToInitiatorOrgUnitScope?: boolean },
>(value: T, limitToInitiatorOrgUnitScope: boolean): T {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { limitToInitiatorOrgUnitScope: _previous, ...rest } = value;

  return (
    limitToInitiatorOrgUnitScope
      ? { ...rest, limitToInitiatorOrgUnitScope: true }
      : rest
  ) as T;
}

export function readManagerLevelOption(levelsUp: number): ManagerLevelOption {
  return (
    MANAGER_LEVEL_OPTIONS.find((option) => option.value === levelsUp) ??
    MANAGER_LEVEL_OPTIONS[0]
  );
}

export function readManagerLevelOptionById(
  id: string | null,
): ManagerLevelOption {
  return (
    MANAGER_LEVEL_OPTIONS.find((option) => option.id === id) ??
    MANAGER_LEVEL_OPTIONS[0]
  );
}

/**
 * Every member id a resolver names outright, so the designer can pre-fetch
 * their display names on load.
 *
 * The manager resolvers' `DIRECT` fallback ("固定改派") counts: it is a member
 * the author picked and the property form renders it through
 * `readMemberSelectOption`, which falls back to the "未知會員" sentinel for any
 * id it cannot find. Leaving it out meant a saved fallback always rendered as
 * 未知會員 until an unrelated search happened to return that member.
 */
export function readApproverResolverMemberIds(
  resolver: ApproverResolver,
): readonly string[] {
  if (resolver.type === 'DIRECT') {
    return resolver.memberIds;
  }

  if (isFallbackCapableResolver(resolver)) {
    return resolver.fallback?.type === 'DIRECT' && resolver.fallback.memberId
      ? [resolver.fallback.memberId]
      : [];
  }

  return [];
}

export function readApproverResolverSummary(
  resolver: ApproverResolver,
  memberOptions: readonly MemberSelectOption[],
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
  formSchema: FormDefinitionSchema | null,
  nodes?: readonly NodeNameRecord[],
): string {
  if (resolver.type === 'DIRECT') {
    return readMemberEmailSummary(
      resolver.memberIds,
      memberOptions,
      '未指定簽核者',
    );
  }

  if (resolver.type === 'ORG_MANAGER') {
    return readManagerLevelOption(resolver.levelsUp).name;
  }

  if (resolver.type === 'ORG_MANAGER_CHAIN') {
    return readOrgManagerChainSummary(resolver, formSchema, nodes);
  }

  if (resolver.type === 'ORG_UNIT_MANAGER') {
    return `組織主管：${readOrgUnitDisplayName(orgUnits, resolver.orgUnitId)}`;
  }

  if (resolver.type === 'ORG_UNIT_MEMBER') {
    return `組織任一人：${readOrgUnitDisplayName(orgUnits, resolver.orgUnitId)}`;
  }

  if (resolver.type === 'ORG_UNIT_POSITION') {
    return `組織職位：${readOrgUnitDisplayName(
      orgUnits,
      resolver.orgUnitId,
    )} / ${readPositionDisplayName(positions, resolver.positionId)}`;
  }

  if (resolver.type === 'POSITION') {
    return `職位：${readPositionDisplayName(positions, resolver.positionId)}`;
  }

  if (resolver.type === 'DYNAMIC_FORM') {
    return readDynamicFormSummary(formSchema, resolver.formPath);
  }

  if (resolver.type === 'FORM_MEMBER_MANAGER') {
    return readFormMemberManagerSummary(
      formSchema,
      resolver.formPath,
      readStoredManagerLevelOption(
        FORM_MEMBER_SUBJECT_OPTIONS,
        resolver.levelsUp,
      ).name,
    );
  }

  if (resolver.type === 'FORM_ORG_UNIT_MANAGER') {
    return readFormOrgUnitManagerSummary(formSchema, resolver.formPath);
  }

  if (resolver.type === 'INITIATOR') {
    return '申請人本人';
  }

  if (resolver.type === 'NODE_ACTOR') {
    return `前面關卡的簽核者：${readStageSummary(resolver.nodeIds, nodes)}`;
  }

  if (resolver.type === 'NODE_ACTOR_MANAGER') {
    return `前面關卡簽核者的${
      readStoredManagerLevelOption(
        NODE_ACTOR_SUBJECT_OPTIONS,
        resolver.levelsUp,
      ).name
    }：${readStageSummary(resolver.nodeIds, nodes)}`;
  }

  if (resolver.type === 'EXPRESSION') {
    return '自訂表達式';
  }

  // A type saved by a newer BPMCore: say so rather than call it an expression.
  return readUnsupportedApproverSourceLabel(
    readUnsupportedApproverResolverType(resolver) ?? '',
  );
}

function readStageSummary(
  nodeIds: readonly string[],
  nodes: readonly NodeNameRecord[] | undefined,
): string {
  if (nodeIds.length === 0) {
    return '未指定關卡';
  }

  if (!nodes) {
    return `${nodeIds.length} 個關卡`;
  }

  const names = nodeIds.map(
    (nodeId) =>
      nodes.find((node) => node.id === nodeId)?.name ?? `${nodeId}（已不存在）`,
  );

  return names.length <= 2
    ? names.join('、')
    : `${names.slice(0, 2).join('、')} 等 ${names.length} 關`;
}

export function readMemberEmailSummary(
  memberIds: readonly string[],
  memberOptions: readonly MemberSelectOption[],
  emptyLabel: string,
): string {
  const memberLabels = memberIds.map(
    (memberId) => readMemberSelectOption(memberOptions, memberId).name,
  );

  if (memberLabels.length === 0) {
    return emptyLabel;
  }

  if (memberLabels.length <= 2) {
    return memberLabels.join('、');
  }

  return `${memberLabels.slice(0, 2).join('、')} 等 ${memberLabels.length} 人`;
}

export function readOrgUnitDisplayName(
  orgUnits: readonly OrgUnitRecord[],
  orgUnitId: string,
): string {
  return readSelectedOrgUnitOption(orgUnits, orgUnitId)?.name ?? '未指定組織';
}

export function readPositionDisplayName(
  positions: readonly PositionRecord[],
  positionId: string,
): string {
  return (
    readSelectedPositionOption(positions, positionId)?.name ?? '未指定職位'
  );
}

export function readSelectedOrgUnitOption(
  orgUnits: readonly OrgUnitRecord[],
  orgUnitId: string,
): OrgUnitOption | null {
  const orgUnit = orgUnits.find((candidate) => candidate.id === orgUnitId);

  return orgUnit ? readOrgUnitOption(orgUnit) : null;
}

export function readSelectedPositionOption(
  positions: readonly PositionRecord[],
  positionId: string,
): PositionOption | null {
  const position = positions.find((candidate) => candidate.id === positionId);

  return position ? readPositionOption(position) : null;
}

export function readMemberSelectOption(
  options: readonly MemberSelectOption[],
  memberId: string,
): MemberSelectOption {
  return (
    options.find((option) => option.memberId === memberId) ??
    readFallbackMemberSelectOption(memberId)
  );
}

export function readFallbackMemberSelectOption(
  memberId: string,
): MemberSelectOption {
  return {
    displayName: '未知會員',
    email: '',
    id: memberId,
    memberId,
    name: '未知會員',
    unresolved: true,
  };
}

/**
 * The one label for a resolver `type` this build does not know (a definition
 * saved by a newer BPMCore): the designer's read-only 簽核來源 entry, the node
 * summary and the compose review table all say it with this.
 */
export function readUnsupportedApproverSourceLabel(type: string): string {
  return `不支援的簽核來源（${type}）`;
}

/**
 * The short 簽核方式 label the compose review table shows for a user task.
 */
export function readApproverResolverDetail(resolver: ApproverResolver): string {
  switch (resolver.type) {
    case 'DIRECT':
      return '指定成員';
    case 'POSITION':
      return '指定職位';
    case 'ORG_UNIT_MEMBER':
      return '單位成員';
    case 'ORG_UNIT_POSITION':
      return '單位職位';
    case 'ORG_MANAGER':
      return '主管';
    case 'ORG_MANAGER_CHAIN':
      return '主管鏈';
    case 'ORG_UNIT_MANAGER':
      return '單位主管';
    case 'DYNAMIC_FORM':
      return '表單欄位指定';
    case 'EXPRESSION':
      return '運算式';
    case 'INITIATOR':
      return '申請人本人';
    case 'FORM_MEMBER_MANAGER':
      return '表單欄位人員的主管';
    case 'FORM_ORG_UNIT_MANAGER':
      return '表單欄位組織的主管';
    case 'NODE_ACTOR':
      return '前面關卡的簽核者';
    case 'NODE_ACTOR_MANAGER':
      return '前面關卡簽核者的主管';
    default:
      return readUnsupportedApproverSourceLabel(
        readUnsupportedApproverResolverType(resolver) ?? '',
      );
  }
}

// ---------------------------------------------------------------------------
// Screen state <-> JSON for the sources that share a screen option.
// ---------------------------------------------------------------------------

type ManagerRule = Readonly<{
  fallback?: ApproverResolverFallback;
  preferClosestOrgUnit?: boolean;
}>;

/**
 * What the 簽核來源 panel edits. The three sources with two stored types each
 * (本人／主管, 固定組織／表單欄位) carry the screen's own choice instead of the
 * JSON type; every other known type is held as saved and edited field by
 * field, and a type this build does not know is held as saved, read-only.
 *
 * `levelsUp` is `null` for the 本人 choice (no manager level), otherwise the
 * stored level.
 */
export type ApproverResolverEditorState =
  | (Readonly<{
      formPath: string;
      levelsUp: number | null;
      mode: 'DYNAMIC_FORM';
    }> &
      ManagerRule)
  | (Readonly<{
      formPath: string;
      mode: 'ORG_UNIT_MANAGER';
      orgSource: OrgUnitManagerSource;
      orgUnitId: string;
    }> &
      ManagerRule)
  | (Readonly<{
      levelsUp: number | null;
      mode: 'NODE_ACTOR';
      nodeIds: readonly string[];
    }> &
      ManagerRule)
  | Readonly<{ mode: 'AS_STORED'; resolver: ApproverResolver }>
  | Readonly<{
      mode: 'UNSUPPORTED';
      resolver: ApproverResolver;
      type: string;
    }>;

// Only the keys the definition actually has, so reading then building a saved
// resolver reproduces it exactly (no `undefined` keys, no invented defaults).
function readManagerRule(resolver: ManagerRule): ManagerRule {
  return {
    ...(resolver.fallback !== undefined ? { fallback: resolver.fallback } : {}),
    ...(resolver.preferClosestOrgUnit !== undefined
      ? { preferClosestOrgUnit: resolver.preferClosestOrgUnit }
      : {}),
  };
}

export function readApproverResolverEditorState(
  resolver: ApproverResolver,
): ApproverResolverEditorState {
  if (readUnsupportedApproverResolverType(resolver) !== null) {
    return { mode: 'UNSUPPORTED', resolver, type: resolver.type };
  }

  switch (resolver.type) {
    case 'DYNAMIC_FORM':
      return {
        formPath: resolver.formPath,
        levelsUp: null,
        mode: resolver.type,
      };
    case 'FORM_MEMBER_MANAGER':
      return {
        ...readManagerRule(resolver),
        formPath: resolver.formPath,
        levelsUp: resolver.levelsUp,
        mode: 'DYNAMIC_FORM',
      };
    case 'ORG_UNIT_MANAGER':
      return {
        ...readManagerRule(resolver),
        formPath: '',
        mode: resolver.type,
        orgSource: 'FIXED',
        orgUnitId: resolver.orgUnitId,
      };
    case 'FORM_ORG_UNIT_MANAGER':
      return {
        ...readManagerRule(resolver),
        formPath: resolver.formPath,
        mode: 'ORG_UNIT_MANAGER',
        orgSource: 'FORM_FIELD',
        orgUnitId: '',
      };
    case 'NODE_ACTOR':
      return { levelsUp: null, mode: resolver.type, nodeIds: resolver.nodeIds };
    case 'NODE_ACTOR_MANAGER':
      return {
        ...readManagerRule(resolver),
        levelsUp: resolver.levelsUp,
        mode: 'NODE_ACTOR',
        nodeIds: resolver.nodeIds,
      };
    default:
      return { mode: 'AS_STORED', resolver };
  }
}

/**
 * The JSON for a screen state. Only the fields that belong to the chosen type
 * are written, so a field left over from the choice the author switched away
 * from (the manager level after 回到欄位裡的人, the formPath after 改選固定組織)
 * never reaches the saved definition.
 */
export function buildApproverResolver(
  state: ApproverResolverEditorState,
): ApproverResolver {
  if (state.mode === 'AS_STORED' || state.mode === 'UNSUPPORTED') {
    return state.resolver;
  }

  if (state.mode === 'DYNAMIC_FORM') {
    return state.levelsUp === null
      ? { formPath: state.formPath, type: 'DYNAMIC_FORM' }
      : {
          ...readManagerRule(state),
          formPath: state.formPath,
          levelsUp: state.levelsUp,
          type: 'FORM_MEMBER_MANAGER',
        };
  }

  if (state.mode === 'ORG_UNIT_MANAGER') {
    return state.orgSource === 'FIXED'
      ? {
          ...readManagerRule(state),
          orgUnitId: state.orgUnitId,
          type: 'ORG_UNIT_MANAGER',
        }
      : {
          ...readManagerRule(state),
          formPath: state.formPath,
          type: 'FORM_ORG_UNIT_MANAGER',
        };
  }

  return state.levelsUp === null
    ? { nodeIds: state.nodeIds, type: 'NODE_ACTOR' }
    : {
        ...readManagerRule(state),
        levelsUp: state.levelsUp,
        nodeIds: state.nodeIds,
        type: 'NODE_ACTOR_MANAGER',
      };
}

/**
 * Applies the 簽核人 select: 0 is the person themselves, 1-3 their manager.
 * Sources with no such choice come back as the same state.
 */
export function withApproverSubject(
  state: ApproverResolverEditorState,
  value: number,
): ApproverResolverEditorState {
  if (state.mode === 'DYNAMIC_FORM' || state.mode === 'NODE_ACTOR') {
    return { ...state, levelsUp: value > 0 ? value : null };
  }

  return state;
}

/**
 * Applies the 組織 choice of 指定組織主管. A form-field org starts with 只取最近
 * 一層主管 on (SPEC 3.3) unless the author already chose; a fixed org keeps the
 * stored choice as it is. Switching back does not take the default off again:
 * the toggle keeps whatever value the resolver has, and stays visible.
 */
export function withOrgUnitSource(
  state: ApproverResolverEditorState,
  source: OrgUnitManagerSource,
): ApproverResolverEditorState {
  if (state.mode !== 'ORG_UNIT_MANAGER') {
    return state;
  }

  return {
    ...state,
    orgSource: source,
    ...(source === 'FORM_FIELD' && state.preferClosestOrgUnit === undefined
      ? { preferClosestOrgUnit: true }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Screen gating: what the 簽核來源 panel may show and write.
// ---------------------------------------------------------------------------

/** The id of the read-only entry an unknown resolver type is shown as. */
export const UNSUPPORTED_APPROVER_SOURCE_OPTION_ID = 'UNSUPPORTED';

/** Shown for 申請人本人, which has nothing to fill in, by both panels. */
export const INITIATOR_SOURCE_HINT =
  '由別人代送的單，仍是申請人本人，不是代送的人。';

const UNSUPPORTED_APPROVER_SOURCE_HINT =
  '此引擎版本不支援這種簽核來源；這裡選擇其他簽核來源會覆寫原設定';

export type ApproverSourceChoice = Readonly<{
  /** Hint under the select, `null` when nothing needs saying. */
  hint: string | null;
  options: readonly Readonly<{ id: string; name: string }>[];
  selected: Readonly<{ id: string; name: string }>;
}>;

/**
 * The 簽核來源 select: the source options, plus, for a type this build does
 * not know, a read-only entry carrying its name that is the current value: it
 * is shown, never edited, and nothing is written unless the author explicitly
 * picks a different source (which replaces the stored one).
 * `readApproverResolverMode` would call such a type 指定會員.
 */
export function readApproverSourceChoice(
  state: ApproverResolverEditorState,
): ApproverSourceChoice {
  if (state.mode === 'UNSUPPORTED') {
    const selected = {
      id: UNSUPPORTED_APPROVER_SOURCE_OPTION_ID,
      name: readUnsupportedApproverSourceLabel(state.type),
    };

    return {
      hint: UNSUPPORTED_APPROVER_SOURCE_HINT,
      options: [...APPROVER_RESOLVER_MODE_OPTIONS, selected],
      selected,
    };
  }

  const modeId =
    state.mode === 'AS_STORED'
      ? readApproverResolverMode(state.resolver.type)
      : state.mode;

  return {
    hint: null,
    options: APPROVER_RESOLVER_MODE_OPTIONS,
    selected:
      APPROVER_RESOLVER_MODE_OPTIONS.find((option) => option.id === modeId) ??
      APPROVER_RESOLVER_MODE_OPTIONS[0],
  };
}

/**
 * The resolver a 簽核來源 pick produces, or `null` when the pick must change
 * nothing: no option, an id that is not an option (the read-only unsupported
 * entry included), or the source already stored. Re-picking the shown source
 * used to rebuild a clean default and wipe what the author had filled in.
 *
 * "Already stored" is the state's own mode, not the displayed option: an
 * EXPRESSION resolver is displayed as 指定會員 but is not one, so picking 指定會員
 * still switches it.
 */
export function readApproverSourcePick(
  resolver: ApproverResolver,
  optionId: string | null,
  positions: readonly PositionRecord[],
): ApproverResolver | null {
  if (
    optionId === null ||
    !APPROVER_RESOLVER_MODE_OPTIONS.some((option) => option.id === optionId)
  ) {
    return null;
  }

  const state = readApproverResolverEditorState(resolver);
  const storedId =
    state.mode === 'AS_STORED'
      ? state.resolver.type
      : state.mode === 'UNSUPPORTED'
        ? null
        : state.mode;

  return optionId === storedId
    ? null
    : readDefaultApproverResolver(optionId, positions);
}

export type ApproverSubjectChoice = Readonly<{
  /** The stored level is below 1 (or fractional): shown, not offered again. */
  invalid: boolean;
  options: readonly ManagerLevelOption[];
  selected: ManagerLevelOption;
}>;

/**
 * The 簽核人 select of ② and ③. A stored manager level the list has no option
 * for (invalid, or a level above 3) is appended so the select can show it.
 */
export function readApproverSubjectChoice(
  state: ApproverResolverEditorState,
): ApproverSubjectChoice | null {
  if (state.mode !== 'DYNAMIC_FORM' && state.mode !== 'NODE_ACTOR') {
    return null;
  }

  const options =
    state.mode === 'DYNAMIC_FORM'
      ? FORM_MEMBER_SUBJECT_OPTIONS
      : NODE_ACTOR_SUBJECT_OPTIONS;

  if (state.levelsUp === null) {
    return { invalid: false, options, selected: options[0] };
  }

  const selected = readStoredManagerLevelOption(options, state.levelsUp);

  return {
    invalid: selected.id.startsWith('invalid:'),
    options: options.some((option) => option.id === selected.id)
      ? options
      : [...options, selected],
    selected,
  };
}

/**
 * The state a 簽核人 pick produces, or `null` for a no-op (the shown choice
 * picked again, the invalid-level entry, an id that is not an option).
 */
export function readApproverSubjectPick(
  state: ApproverResolverEditorState,
  optionId: string | null,
): ApproverResolverEditorState | null {
  const choice = readApproverSubjectChoice(state);
  const picked = choice?.options.find((option) => option.id === optionId);

  if (
    !choice ||
    !picked ||
    picked.id.startsWith('invalid:') ||
    picked.id === choice.selected.id
  ) {
    return null;
  }

  return withApproverSubject(state, picked.value);
}

export type ApproverManagerRuleView = Readonly<{
  fallback: ApproverResolverFallback;
  preferClosestOrgUnit: boolean;
  /** 主管鏈 has no 只取最近一層主管. */
  showPreferClosestOrgUnit: boolean;
}>;

/**
 * The 只取最近一層主管 / 無主管時 pair of a resolver that looks a manager up,
 * `null` for one that does not (so 本人 shows neither).
 */
export function readApproverManagerRule(
  resolver: ApproverResolver,
): ApproverManagerRuleView | null {
  if (!isFallbackCapableResolver(resolver)) {
    return null;
  }

  return {
    fallback: resolver.fallback ?? { type: 'NONE' },
    preferClosestOrgUnit:
      'preferClosestOrgUnit' in resolver
        ? Boolean(resolver.preferClosestOrgUnit)
        : false,
    showPreferClosestOrgUnit: resolver.type !== 'ORG_MANAGER_CHAIN',
  };
}

export function withPreferClosestOrgUnit(
  resolver: ApproverResolver,
  preferClosestOrgUnit: boolean,
): ApproverResolver {
  if (
    !isFallbackCapableResolver(resolver) ||
    resolver.type === 'ORG_MANAGER_CHAIN'
  ) {
    return resolver;
  }

  return { ...resolver, preferClosestOrgUnit };
}

// ---------------------------------------------------------------------------
// 主管鏈: where the chain starts and from which position level it signs.
// ---------------------------------------------------------------------------

type OrgManagerChainResolver = Extract<
  ApproverResolver,
  { readonly type: 'ORG_MANAGER_CHAIN' }
>;

export type OrgManagerChainStartMode = OrgManagerChainStart['type'];

export type OrgManagerChainStartOption = Readonly<{
  id: string;
  name: string;
}>;

/** The choices of 從誰的主管開始. Today's behaviour is the first one. */
export const ORG_MANAGER_CHAIN_START_OPTIONS: readonly Readonly<{
  id: OrgManagerChainStartMode;
  name: string;
}>[] = [
  { id: 'INITIATOR', name: '發起人' },
  { id: 'FORM_MEMBER', name: '表單欄位的人' },
  { id: 'NODE_ACTOR', name: '前面關卡的簽核者' },
  { id: 'CHAIN_CONTINUATION', name: '接續前面某一段主管鏈' },
];

/** The id of the read-only entry an unknown start is shown as. */
export const UNSUPPORTED_ORG_MANAGER_CHAIN_START_OPTION_ID = 'UNSUPPORTED';

const UNSUPPORTED_ORG_MANAGER_CHAIN_START_HINT =
  '此引擎版本不支援這種主管鏈起點；這裡選擇其他起點會覆寫原設定';

/** The 從職等幾開始簽 choice that leaves the setting out. */
export const NO_START_POSITION_LEVEL_OPTION_ID = 'NONE';

const NO_START_POSITION_LEVEL_OPTION: OrgManagerChainStartOption = {
  id: NO_START_POSITION_LEVEL_OPTION_ID,
  name: '不指定（從鏈上第一位有職等的主管開始簽）',
};

const INVALID_START_POSITION_LEVEL_OPTION_ID = 'invalid';

export const START_POSITION_LEVEL_HINT =
  '職等低於這裡的主管只會被略過、不簽核；留白則從鏈上第一位有職等的主管開始簽。不可高於「簽到職等」。';

export const START_POSITION_LEVEL_ABOVE_MIN_HINT =
  '起始職等不可高於簽到職等，發布前必須修正。';

const ORG_MANAGER_CHAIN_START_HINTS: Readonly<
  Record<OrgManagerChainStartMode, string>
> = {
  CHAIN_CONTINUATION:
    '只簽比那一段實際已簽到的職等更高的主管；那一段已簽到本關職等時，本關整關略過。',
  FORM_MEMBER: '依申請人送出表單時在該欄位選的人員，從他的主管開始往上簽。',
  INITIATOR: '從發起人的直屬主管開始往上簽。',
  NODE_ACTOR: '從所選前面關卡實際簽核的那一位開始，往上找他的主管。',
};

// The `type` of a start as saved, or `''` for anything that is not a start
// object (raw JSON nothing has linted): `readUnsupportedOrgManagerChainStartType`
// names that `（缺少型別）`.
function readStoredStartType(startFrom: unknown): string {
  const type =
    typeof startFrom === 'object' && startFrom !== null
      ? (startFrom as { readonly type?: unknown }).type
      : undefined;

  return typeof type === 'string' ? type : '';
}

/**
 * Where the chain starts, or `null` for a start this build does not know (a
 * definition saved by a newer BPMCore): shown read-only, never rewritten.
 * No `startFrom` is the initiator.
 */
export function readOrgManagerChainStartMode(
  resolver: OrgManagerChainResolver,
): OrgManagerChainStartMode | null {
  if (isOrgManagerChainStartedFromInitiator(resolver)) {
    return 'INITIATOR';
  }

  return readUnsupportedOrgManagerChainStartType({
    type: readStoredStartType(resolver.startFrom),
  }) === null
    ? (resolver.startFrom?.type ?? 'INITIATOR')
    : null;
}

const CHAIN_CONTINUATION_BLOCKED_BY_SKIP_SUFFIX =
  '（已勾選略過，不能同時使用）';

/**
 * `true` when 接續前面某一段主管鏈 cannot be picked because the stage already
 * has 起點本人已達簽到職等時略過 ticked: the two exclude each other (the publish
 * check refuses both together). A stage that already continues is not blocked:
 * its own option is the selected one.
 */
export function isOrgManagerChainContinuationPickDisabled(
  resolver: OrgManagerChainResolver,
): boolean {
  return (
    isOrgManagerChainSkippingWhenStartReached(resolver) &&
    !isOrgManagerChainContinuation(resolver)
  );
}

/**
 * `true` when the 起點本人已達簽到職等時略過 box cannot be ticked because the
 * stage continues an earlier chain. A stage that stores anything but "no
 * flag" next to the continuation stays unblocked, so the author can still
 * write the flag back to a valid value: `true` (both set) and a stored value
 * that is not a boolean (`'yes'`, which the box shows unticked while the shape
 * check keeps refusing it) would otherwise be impossible to clear.
 */
export function isOrgManagerChainSkipToggleDisabled(
  resolver: OrgManagerChainResolver,
): boolean {
  const skip: unknown = resolver.skipWhenStartReached;

  return (
    isOrgManagerChainContinuation(resolver) &&
    (skip === undefined || skip === null || skip === false)
  );
}

// The start options, with 接續前面某一段主管鏈 marked when the 略過 box blocks
// it (Mezzanine's Select cannot disable one option; picking it is refused by
// `readOrgManagerChainStartPick`).
function readOrgManagerChainStartOptions(
  resolver: OrgManagerChainResolver,
): readonly OrgManagerChainStartOption[] {
  return isOrgManagerChainContinuationPickDisabled(resolver)
    ? ORG_MANAGER_CHAIN_START_OPTIONS.map((option) =>
        option.id === 'CHAIN_CONTINUATION'
          ? {
              ...option,
              name: `${option.name}${CHAIN_CONTINUATION_BLOCKED_BY_SKIP_SUFFIX}`,
            }
          : option,
      )
    : ORG_MANAGER_CHAIN_START_OPTIONS;
}

export type OrgManagerChainStartChoice = Readonly<{
  /** Hint under the select: what the chosen start means. */
  hint: string;
  options: readonly OrgManagerChainStartOption[];
  selected: OrgManagerChainStartOption;
}>;

/**
 * The 從誰的主管開始 select. A start this build does not know is the current
 * value as an extra read-only entry; picking it writes nothing
 * ({@link readOrgManagerChainStartPick}).
 */
export function readOrgManagerChainStartChoice(
  resolver: OrgManagerChainResolver,
): OrgManagerChainStartChoice {
  const mode = readOrgManagerChainStartMode(resolver);

  if (mode === null) {
    const selected = {
      id: UNSUPPORTED_ORG_MANAGER_CHAIN_START_OPTION_ID,
      name: readUnsupportedOrgManagerChainStartLabel(resolver),
    };

    return {
      hint: UNSUPPORTED_ORG_MANAGER_CHAIN_START_HINT,
      options: [...readOrgManagerChainStartOptions(resolver), selected],
      selected,
    };
  }

  return {
    hint: ORG_MANAGER_CHAIN_START_HINTS[mode],
    options: readOrgManagerChainStartOptions(resolver),
    selected:
      ORG_MANAGER_CHAIN_START_OPTIONS.find((option) => option.id === mode) ??
      ORG_MANAGER_CHAIN_START_OPTIONS[0],
  };
}

function readUnsupportedOrgManagerChainStartLabel(
  resolver: OrgManagerChainResolver,
): string {
  const type =
    readUnsupportedOrgManagerChainStartType({
      type: readStoredStartType(resolver.startFrom),
    }) ?? '';

  // The shared name of a start with no type already carries its own brackets.
  return type.startsWith('（')
    ? `不支援的起點${type}`
    : `不支援的起點（${type}）`;
}

// A copy of the resolver without one key, so that no `undefined` key is written
// and whatever else the definition carries is kept as it is.
function omitOrgManagerChainKey(
  resolver: OrgManagerChainResolver,
  omitted: 'skipWhenStartReached' | 'startFrom' | 'startPositionLevel',
): OrgManagerChainResolver {
  return Object.fromEntries(
    Object.entries(resolver).filter(([key]) => key !== omitted),
  ) as OrgManagerChainResolver;
}

/**
 * The resolver after 從誰的主管開始 is set to `mode`: the initiator drops the
 * `startFrom` key (the same as never having set it), a form field or earlier
 * stages starts empty for the author to fill. The start level and the rest of
 * the resolver are kept.
 */
export function withOrgManagerChainStart(
  resolver: OrgManagerChainResolver,
  mode: OrgManagerChainStartMode,
): OrgManagerChainResolver {
  const base = omitOrgManagerChainKey(resolver, 'startFrom');

  if (mode === 'FORM_MEMBER') {
    return { ...base, startFrom: { formPath: '', type: 'FORM_MEMBER' } };
  }

  if (mode === 'NODE_ACTOR') {
    return { ...base, startFrom: { nodeIds: [], type: 'NODE_ACTOR' } };
  }

  if (mode === 'CHAIN_CONTINUATION') {
    // Continuing and skipping when the start already qualifies exclude each
    // other, so picking the one drops the other.
    return {
      ...omitOrgManagerChainKey(base, 'skipWhenStartReached'),
      startFrom: { nodeId: '', type: 'CHAIN_CONTINUATION' },
    };
  }

  return base;
}

/**
 * The resolver a 從誰的主管開始 pick produces, or `null` when the pick must
 * change nothing: no option, the read-only unsupported entry, or the start the
 * resolver already has (re-picking it used to clear the field or stages
 * already chosen).
 */
export function readOrgManagerChainStartPick(
  resolver: ApproverResolver,
  optionId: string | null,
): OrgManagerChainResolver | null {
  const picked = ORG_MANAGER_CHAIN_START_OPTIONS.find(
    (option) => option.id === optionId,
  );

  if (
    resolver.type !== 'ORG_MANAGER_CHAIN' ||
    !picked ||
    picked.id === readOrgManagerChainStartMode(resolver) ||
    (picked.id === 'CHAIN_CONTINUATION' &&
      isOrgManagerChainContinuationPickDisabled(resolver))
  ) {
    return null;
  }

  return withOrgManagerChainStart(resolver, picked.id);
}

/** The form field a `FORM_MEMBER` start names, else `null`. */
export function readOrgManagerChainStartFormPath(
  resolver: OrgManagerChainResolver,
): string | null {
  return resolver.startFrom?.type === 'FORM_MEMBER'
    ? resolver.startFrom.formPath
    : null;
}

/** The stages a `NODE_ACTOR` start names, else `null`. */
export function readOrgManagerChainStartNodeIds(
  resolver: OrgManagerChainResolver,
): readonly string[] | null {
  return resolver.startFrom?.type === 'NODE_ACTOR'
    ? resolver.startFrom.nodeIds
    : null;
}

/**
 * The resolver with the field of a `FORM_MEMBER` start set. Any other start
 * comes back as the same object: there is no field to write.
 */
export function withOrgManagerChainStartFormPath(
  resolver: OrgManagerChainResolver,
  formPath: string,
): OrgManagerChainResolver {
  return resolver.startFrom?.type === 'FORM_MEMBER'
    ? { ...resolver, startFrom: { formPath, type: 'FORM_MEMBER' } }
    : resolver;
}

/**
 * The resolver with the stages of a `NODE_ACTOR` start set. Any other start
 * comes back as the same object.
 */
export function withOrgManagerChainStartNodeIds(
  resolver: OrgManagerChainResolver,
  nodeIds: readonly string[],
): OrgManagerChainResolver {
  return resolver.startFrom?.type === 'NODE_ACTOR'
    ? { ...resolver, startFrom: { nodeIds, type: 'NODE_ACTOR' } }
    : resolver;
}

/** The stage a `CHAIN_CONTINUATION` start continues, else `null`. */
export function readOrgManagerChainContinuationNodeId(
  resolver: OrgManagerChainResolver,
): string | null {
  return resolver.startFrom?.type === 'CHAIN_CONTINUATION'
    ? resolver.startFrom.nodeId
    : null;
}

/**
 * The resolver with the stage a `CHAIN_CONTINUATION` start continues set. Any
 * other start comes back as the same object.
 */
export function withOrgManagerChainContinuationNodeId(
  resolver: OrgManagerChainResolver,
  nodeId: string,
): OrgManagerChainResolver {
  return resolver.startFrom?.type === 'CHAIN_CONTINUATION'
    ? { ...resolver, startFrom: { nodeId, type: 'CHAIN_CONTINUATION' } }
    : resolver;
}

/** Whether 起點本人已達簽到職等時略過此關 is ticked. */
export function readOrgManagerChainSkipWhenStartReached(
  resolver: OrgManagerChainResolver,
): boolean {
  return isOrgManagerChainSkippingWhenStartReached(resolver);
}

/**
 * The resolver after 起點本人已達簽到職等時略過此關 is ticked or unticked: ticked
 * writes `skipWhenStartReached: true`, unticked removes the key (never a
 * stored `false`, which reads the same but would show up as a change).
 */
export function withOrgManagerChainSkipWhenStartReached(
  resolver: OrgManagerChainResolver,
  skip: boolean,
): OrgManagerChainResolver {
  return skip
    ? { ...resolver, skipWhenStartReached: true }
    : omitOrgManagerChainKey(resolver, 'skipWhenStartReached');
}

// The stored start level when it is a whole number, `null` otherwise. The
// publish check (`readOrgManagerChainIssue`) refuses a level that is not an
// integer (2.5) the same as one that is not a number, so the designer reads
// both as one problem.
function readValidOrgManagerChainStartLevel(
  resolver: OrgManagerChainResolver,
): number | null {
  const level = readOrgManagerChainStartPositionLevel(resolver);

  return level !== null && Number.isInteger(level) ? level : null;
}

/**
 * The resolver after 簽到職等 is set to `minPositionLevel`: `startFrom`,
 * `startPositionLevel` and `fallback` stay as they were.
 */
export function withOrgManagerChainMinPositionLevel(
  resolver: OrgManagerChainResolver,
  minPositionLevel: number,
): OrgManagerChainResolver {
  return { ...resolver, minPositionLevel };
}

export type OrgManagerChainStartLevelChoice = Readonly<{
  /** The stored level is not a whole number: shown, not offered. */
  invalid: boolean;
  options: readonly OrgManagerChainStartOption[];
  selected: OrgManagerChainStartOption;
}>;

/**
 * The 從職等幾開始簽 select: 不指定 plus the position levels at or below
 * 簽到職等 (a start above it cannot be published, so it is not offered). A
 * stored level the directory has no position for, or one above 簽到職等, stays
 * in the list so the select can show it; a stored value that is not a number
 * is shown as invalid rather than as 不指定.
 */
export function readOrgManagerChainStartLevelChoice(
  resolver: OrgManagerChainResolver,
  positions: readonly PositionRecord[],
): OrgManagerChainStartLevelChoice {
  const level = readValidOrgManagerChainStartLevel(resolver);
  const stored: unknown = resolver.startPositionLevel;
  const levelOptions = readMinPositionLevelOptions(positions, level)
    .filter(
      (option) =>
        option.value <= resolver.minPositionLevel || option.value === level,
    )
    .map(({ id, name }) => ({ id, name }));
  const options = [NO_START_POSITION_LEVEL_OPTION, ...levelOptions];

  if (level !== null) {
    return {
      invalid: false,
      options,
      selected:
        levelOptions.find((option) => option.id === String(level)) ??
        NO_START_POSITION_LEVEL_OPTION,
    };
  }

  if (stored === undefined || stored === null) {
    return {
      invalid: false,
      options,
      selected: NO_START_POSITION_LEVEL_OPTION,
    };
  }

  const invalid = {
    id: INVALID_START_POSITION_LEVEL_OPTION_ID,
    name: '起始職等無效',
  };

  return { invalid: true, options: [...options, invalid], selected: invalid };
}

/**
 * The resolver a 從職等幾開始簽 pick produces, or `null` when the pick must
 * change nothing: no option, the invalid entry, or the level already stored.
 * 不指定 drops the `startPositionLevel` key (never writes `undefined`).
 */
export function readOrgManagerChainStartLevelPick(
  resolver: ApproverResolver,
  optionId: string | null,
): OrgManagerChainResolver | null {
  if (resolver.type !== 'ORG_MANAGER_CHAIN' || optionId === null) {
    return null;
  }

  const current = readOrgManagerChainStartPositionLevel(resolver);

  if (optionId === NO_START_POSITION_LEVEL_OPTION_ID) {
    return current === null && resolver.startPositionLevel === undefined
      ? null
      : omitOrgManagerChainKey(resolver, 'startPositionLevel');
  }

  const level = Number(optionId);

  return Number.isFinite(level) && level !== current
    ? { ...resolver, startPositionLevel: level }
    : null;
}

/**
 * Why the chosen 簽到職等 and 從職等幾開始簽 cannot be published together, or
 * `null`. The same rule as the publish check (`readOrgManagerChainIssue`),
 * said under the select as the author picks.
 */
export function readOrgManagerChainStartLevelProblem(
  resolver: OrgManagerChainResolver,
): string | null {
  const level = readValidOrgManagerChainStartLevel(resolver);

  return level !== null && level > resolver.minPositionLevel
    ? START_POSITION_LEVEL_ABOVE_MIN_HINT
    : null;
}

function readOrgManagerChainStartSummary(
  resolver: OrgManagerChainResolver,
  formSchema: FormDefinitionSchema | null,
  nodes: readonly NodeNameRecord[] | undefined,
): string | null {
  const mode = readOrgManagerChainStartMode(resolver);

  if (mode === null) {
    return readUnsupportedOrgManagerChainStartLabel(resolver);
  }

  if (mode === 'FORM_MEMBER') {
    const formPath = readOrgManagerChainStartFormPath(resolver) ?? '';

    return formPath.trim()
      ? `從表單欄位「${readFormFieldDisplayName(formSchema, formPath)}」的主管起算`
      : '從表單欄位（未指定）的主管起算';
  }

  if (mode === 'NODE_ACTOR') {
    const nodeIds = readOrgManagerChainStartNodeIds(resolver) ?? [];

    return nodeIds.length > 0
      ? `從前面關卡「${readStageSummary(nodeIds, nodes)}」簽核者的主管起算`
      : '從前面關卡（未指定）簽核者的主管起算';
  }

  if (mode === 'CHAIN_CONTINUATION') {
    const sourceId = readOrgManagerChainContinuationNodeId(resolver) ?? '';

    return sourceId.trim()
      ? `接續前一段主管鏈「${nodes?.find((node) => node.id === sourceId)?.name ?? sourceId}」`
      : '接續前一段主管鏈（未指定）';
  }

  return null;
}

// The 無主管時 hint a manager chain has always shown.
const ORG_MANAGER_CHAIN_FALLBACK_HINT =
  '預設會停止流程並提示；若設定固定人，主管鏈在達到簽核職等前就結束時，會再加上該會員作為最後一關。';

/**
 * The hint under 無主管時 for a manager chain. With neither the start nor the
 * start level set it is the text it always was. Otherwise it adds the two ways
 * the engine ends up at the fallback with nobody on the chain: no start person
 * (`resolveOrgManagerChainStart` returns no member) and no manager at or above
 * the start level (the chain stays empty and `resolveFallbackAssignees` runs).
 */
export function readOrgManagerChainFallbackHint(
  resolver: OrgManagerChainResolver,
): string {
  const mode = readOrgManagerChainStartMode(resolver);
  const emptyChainCases = [
    ...(mode === 'FORM_MEMBER' ? ['找不到起點（表單欄位沒選人）'] : []),
    ...(mode === 'NODE_ACTOR' ? ['找不到起點（前面關卡沒有同意紀錄）'] : []),
    ...(mode === 'CHAIN_CONTINUATION'
      ? ['找不到起點（接續的前一段主管鏈沒有起點）']
      : []),
    ...(readOrgManagerChainStartPositionLevel(resolver) !== null
      ? ['鏈上沒有人達到起始職等']
      : []),
  ];

  return emptyChainCases.length > 0
    ? `${ORG_MANAGER_CHAIN_FALLBACK_HINT.slice(0, -1)}；${emptyChainCases.join('，或')}時，則改派給該會員。`
    : ORG_MANAGER_CHAIN_FALLBACK_HINT;
}

/**
 * 主管鏈：簽到職等 N, with the start and the start level only when they are
 * set: 主管鏈：從表單欄位「X」的主管起算，簽到職等 N（從職等 M 開始）.
 * A chain with neither setting reads as it always did.
 */
function readOrgManagerChainSummary(
  resolver: OrgManagerChainResolver,
  formSchema: FormDefinitionSchema | null,
  nodes: readonly NodeNameRecord[] | undefined,
): string {
  const start = readOrgManagerChainStartSummary(resolver, formSchema, nodes);
  const startLevel = readOrgManagerChainStartPositionLevel(resolver);

  return `主管鏈：${start ? `${start}，` : ''}簽到職等 ${resolver.minPositionLevel}${
    startLevel === null ? '' : `（從職等 ${startLevel} 開始）`
  }${isOrgManagerChainSkippingWhenStartReached(resolver) ? '（起點本人已達簽到職等時略過此關）' : ''}`;
}
