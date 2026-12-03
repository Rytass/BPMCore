import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import {
  readOrgUnitDisplayName,
  readPositionDisplayName,
} from './approver-resolver-model';
import { readOrgUnitScopeIds } from './position-scope';

export type InitiatorPolicyMode =
  'ALL' | 'CUSTOM' | 'NONE' | 'ORG_UNIT' | 'ORG_UNIT_POSITION';

/**
 * What the 誰可以發起 cards edit. `orgUnitIds` are the organizations the
 * author picked; with `includeDescendants` the CEL covers each one's whole
 * subtree. `ORG_UNIT_POSITION` uses exactly one organization.
 */
export type InitiatorPolicyDraft = Readonly<{
  includeDescendants?: boolean;
  mode: InitiatorPolicyMode;
  orgUnitIds: readonly string[];
  positionId?: string;
  value: string;
}>;

const ORG_UNIT_OPERAND_PATTERN = /"([^"]+)" in subject\.orgUnitIds/gu;
const POSITION_OPERAND_PATTERN = /"([^"]+)" in subject\.positionIds/gu;

export function readInitiatorPolicyMode(
  value: string | null,
): Exclude<InitiatorPolicyMode, 'CUSTOM'> {
  if (
    value === 'ORG_UNIT' ||
    value === 'ORG_UNIT_POSITION' ||
    value === 'NONE'
  ) {
    return value;
  }

  return 'ALL';
}

export function readDefaultInitiatorPolicyDraft(
  mode: Exclude<InitiatorPolicyMode, 'CUSTOM'>,
): InitiatorPolicyDraft {
  return {
    includeDescendants: true,
    mode,
    orgUnitIds: [],
    positionId: '',
    value: '',
  };
}

function readCelStringListOperands(
  expression: string,
  pattern: RegExp,
): readonly string[] {
  return [...expression.matchAll(pattern)]
    .map((match) => match[1])
    .filter((value): value is string => Boolean(value));
}

function joinOrgUnitExpression(orgUnitIds: readonly string[]): string {
  return orgUnitIds
    .map((id) => `${JSON.stringify(id)} in subject.orgUnitIds`)
    .join(' || ');
}

function readExpandedOrgUnitIds(
  draft: InitiatorPolicyDraft,
  orgUnits: readonly OrgUnitRecord[],
): readonly string[] {
  const expanded = draft.orgUnitIds
    .map((id) => id.trim())
    .filter((id) => id.length > 0)
    .flatMap((id) =>
      readOrgUnitScopeIds(orgUnits, id, Boolean(draft.includeDescendants)),
    );

  return [...new Set(expanded)];
}

/**
 * The CEL a draft stands for, or `null` when it matches everyone or is not
 * complete yet. Several organizations are OR-ed inside one pair of
 * parentheses; a position is AND-ed after them:
 *
 *   ("a" in subject.orgUnitIds || "b" in subject.orgUnitIds)
 *   ("a" in subject.orgUnitIds) && "p" in subject.positionIds
 *
 * A single-organization policy therefore keeps the exact text the
 * single-select designer wrote.
 */
export function readInitiatorPolicyCel(
  draft: InitiatorPolicyDraft,
  orgUnits: readonly OrgUnitRecord[],
): string | null {
  if (draft.mode === 'ALL' || draft.mode === 'NONE') {
    return null;
  }

  const orgUnitExpression = joinOrgUnitExpression(
    readExpandedOrgUnitIds(draft, orgUnits),
  );

  if (!orgUnitExpression) {
    return null;
  }

  if (draft.mode === 'ORG_UNIT') {
    return `(${orgUnitExpression})`;
  }

  const positionId = draft.positionId?.trim() ?? '';

  return positionId
    ? `(${orgUnitExpression}) && ${JSON.stringify(positionId)} in subject.positionIds`
    : null;
}

/**
 * Reads the organizations back out of the CEL. The CEL holds the expanded
 * subtree, so with the organization tree the picked roots and the
 * 包含下層組織 flag are recovered: a root is an id with no picked ancestor,
 * and the flag is on when every root's whole subtree is listed. Anything else
 * (or no tree loaded yet) keeps the ids as listed, descendants off.
 */
function readOrgUnitSelection(
  listedIds: readonly string[],
  orgUnits: readonly OrgUnitRecord[],
): Pick<InitiatorPolicyDraft, 'includeDescendants' | 'orgUnitIds'> {
  const listed = [...new Set(listedIds)];
  const records = listed
    .map((id) => orgUnits.find((orgUnit) => orgUnit.id === id))
    .filter((orgUnit): orgUnit is OrgUnitRecord => orgUnit !== undefined);

  if (records.length !== listed.length) {
    return { includeDescendants: false, orgUnitIds: listed };
  }

  const roots = records.filter(
    (record) =>
      !records.some(
        (other) =>
          other.id !== record.id && record.path.startsWith(`${other.path}.`),
      ),
  );
  const covered = new Set(
    roots.flatMap((root) => readOrgUnitScopeIds(orgUnits, root.id, true)),
  );
  const coversExactly =
    covered.size === listed.length && listed.every((id) => covered.has(id));

  return coversExactly
    ? { includeDescendants: true, orgUnitIds: roots.map((root) => root.id) }
    : { includeDescendants: false, orgUnitIds: listed };
}

/**
 * The draft a stored CEL stands for. Only the two shapes
 * `readInitiatorPolicyCel` writes are read back as organization modes;
 * anything else (a hand-edited or legacy expression) stays `CUSTOM` so it is
 * never silently rewritten.
 */
export function readInitiatorPolicyDraft(
  initiatorPolicyCel: string | null,
  orgUnits: readonly OrgUnitRecord[] = [],
): InitiatorPolicyDraft {
  const expression = initiatorPolicyCel?.trim();

  if (!expression) {
    return { mode: 'ALL', orgUnitIds: [], value: '' };
  }

  const listedOrgUnitIds = readCelStringListOperands(
    expression,
    ORG_UNIT_OPERAND_PATTERN,
  );
  const positionIds = readCelStringListOperands(
    expression,
    POSITION_OPERAND_PATTERN,
  );
  const positionId = positionIds[0];

  if (listedOrgUnitIds.length > 0 && positionIds.length <= 1) {
    const mode = positionId ? 'ORG_UNIT_POSITION' : 'ORG_UNIT';
    const canonical = readInitiatorPolicyCel(
      {
        includeDescendants: false,
        mode,
        orgUnitIds: listedOrgUnitIds,
        positionId,
        value: '',
      },
      [],
    );

    if (canonical === expression) {
      const selection = readOrgUnitSelection(listedOrgUnitIds, orgUnits);

      return {
        ...selection,
        mode,
        positionId,
        value: selection.orgUnitIds[0] ?? '',
      };
    }
  }

  return { mode: 'CUSTOM', orgUnitIds: [], value: expression };
}

export function readInitiatorPolicyUiDraft(
  initiatorPolicyCel: string | null,
  modeDraft: Exclude<InitiatorPolicyMode, 'CUSTOM'> | null,
  orgUnits: readonly OrgUnitRecord[] = [],
): InitiatorPolicyDraft {
  const persistedDraft = readInitiatorPolicyDraft(initiatorPolicyCel, orgUnits);

  if (!modeDraft || modeDraft === 'ALL' || modeDraft === 'NONE') {
    return modeDraft === 'ALL' || modeDraft === 'NONE'
      ? { mode: modeDraft, orgUnitIds: [], value: '' }
      : persistedDraft;
  }

  return persistedDraft.mode === modeDraft
    ? persistedDraft
    : readDefaultInitiatorPolicyDraft(modeDraft);
}

export function readInitiatorPolicyIssue(
  policyDraft: InitiatorPolicyDraft,
): string | null {
  if (policyDraft.mode === 'NONE') {
    return '發起權限需要選擇誰可以發起。';
  }

  if (
    (policyDraft.mode === 'ORG_UNIT' ||
      policyDraft.mode === 'ORG_UNIT_POSITION') &&
    policyDraft.orgUnitIds.length === 0
  ) {
    return policyDraft.mode === 'ORG_UNIT'
      ? '指定組織發起時，需要選擇組織。'
      : '指定職位發起時，需要選擇組織。';
  }

  if (
    policyDraft.mode === 'ORG_UNIT_POSITION' &&
    !policyDraft.positionId?.trim()
  ) {
    return '指定職位發起時，需要選擇職位。';
  }

  return null;
}

export function readInitiatorPolicySummary(
  policyDraft: InitiatorPolicyDraft,
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
): string {
  if (policyDraft.mode === 'NONE') {
    return '未設定';
  }

  const orgNames = policyDraft.orgUnitIds
    .map((id) => readOrgUnitDisplayName(orgUnits, id))
    .join('、');

  if (policyDraft.mode === 'ORG_UNIT') {
    return orgNames ? `組織：${orgNames}` : '指定組織';
  }

  if (policyDraft.mode === 'ORG_UNIT_POSITION') {
    return orgNames && policyDraft.positionId
      ? `組織職位：${orgNames} / ${readPositionDisplayName(
          positions,
          policyDraft.positionId,
        )}`
      : '指定職位';
  }

  if (policyDraft.mode === 'CUSTOM') {
    return '進階運算式';
  }

  return '所有人';
}
