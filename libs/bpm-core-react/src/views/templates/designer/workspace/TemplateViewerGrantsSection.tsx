'use client';

import {
  type CSSProperties,
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Button,
  Checkbox,
  InlineMessage,
  Modal,
  RadioGroup,
  Section,
  Typography,
} from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { resolveMembers } from '@rytass/bpm-core-client';
import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import {
  type ApprovalTemplateViewerGrantRecord,
  type ApprovalTemplateViewerGrantTargetInput,
  type ApprovalTemplateViewerGrantTargetType,
  addApprovalTemplateViewerGrant,
  listApprovalTemplateViewerGrants,
  readApprovalTemplateViewerGrantMemberCount,
  readApprovalTemplateViewerGrantsAllowed,
  revokeApprovalTemplateViewerGrant,
} from '@rytass/bpm-core-client/template';
import {
  OrgUnitPicker,
  PositionPicker,
  type OrgUnitOption,
  type PositionOption,
} from '../../../../components/admin-pickers';
import { BPMFormField } from '../../../../components/bpm-form-field';
import { useOptionalAuth } from '../../../../lib/auth-provider';
import { formatDateTime } from '../../../../lib/format-date-time';
import { formatMemberLabel } from '../../../../lib/format-member-label';
import { resolveMemberProfilesPerIdOnFailure } from '../../../../lib/member-profile-resolution';
import { useCompactViewport } from '../../../../lib/responsive';
import { isBPMAdminMember } from '../../../../lib/use-bpm-member';
import { useOrgUnitNames } from '../../../../lib/use-org-unit-names';
import { UNKNOWN_MEMBER_NAME } from '../../../forms/renderer/member-field-options';
import { UNKNOWN_ORG_UNIT_NAME } from '../../../forms/renderer/org-unit-field-options';

export interface TemplateViewerGrantsSectionProps {
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly positions: readonly PositionRecord[];
  /** `null` while the template has never been saved. */
  readonly templateId: string | null;
}

const SECTION_TITLE = '可查看的部門與職位';
const UNKNOWN_POSITION_NAME = '已不存在的職位';

const NOTES: readonly string[] = [
  '儲存後立刻生效，不用重新發布，以前的案件也看得到',
  '職位不分部門，選了就是全公司擔任這個職位的人',
  '只能查看，不能簽核或上傳',
  '表單上設為隱藏的欄位仍可能被取得，含敏感欄位的範本請不要開放',
  '能修改人員部門歸屬的人，可以把人加進名單上的部門',
];

const TARGET_TYPE_OPTIONS = [
  { id: 'ORG_UNIT', name: '部門' },
  { id: 'POSITION', name: '職位' },
];

const STACK_STYLE: CSSProperties = {
  display: 'grid',
  gap: 'var(--mzn-spacing-gap-base)',
};

const ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--mzn-spacing-gap-base)',
  justifyContent: 'space-between',
};

const ACTIONS_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--mzn-spacing-gap-base)',
};

const NOTES_STYLE: CSSProperties = { margin: 0 };

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '發生未知錯誤';
}

/** Display names of member ids; an id still being asked for reads 讀取中. */
function useMemberLabels(
  memberIds: readonly string[],
): (memberId: string) => string {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(new Map());
  const key = [...new Set(memberIds)].sort().join('\n');

  useEffect((): (() => void) => {
    const missingIds = (key ? key.split('\n') : []).filter(
      (id) => !labels.has(id),
    );
    let cancelled = false;

    if (missingIds.length) {
      void resolveMemberProfilesPerIdOnFailure(missingIds, resolveMembers).then(
        ({ profiles }): void => {
          if (cancelled) {
            return;
          }

          setLabels(
            (current) =>
              new Map([
                ...current,
                ...missingIds.map((id): readonly [string, string] => {
                  const profile = profiles.find(
                    (candidate) => candidate.memberId === id,
                  );

                  return [
                    id,
                    profile
                      ? formatMemberLabel(profile.name, profile.email, 'dot')
                      : UNKNOWN_MEMBER_NAME,
                  ];
                }),
              ]),
          );
        },
      );
    }

    return (): void => {
      cancelled = true;
    };
  }, [key, labels]);

  return (memberId: string): string => labels.get(memberId) ?? '讀取中…';
}

/** Names of grant targets, including units retired since they were named. */
function useTargetNames(
  grants: readonly ApprovalTemplateViewerGrantRecord[],
  orgUnits: readonly OrgUnitRecord[],
  positions: readonly PositionRecord[],
): (grant: ApprovalTemplateViewerGrantRecord) => string {
  const unlisted = useOrgUnitNames(
    grants
      .filter(
        (grant) =>
          grant.targetType === 'ORG_UNIT' &&
          !orgUnits.some((unit) => unit.id === grant.targetId),
      )
      .map((grant) => grant.targetId),
  );

  return (grant: ApprovalTemplateViewerGrantRecord): string => {
    if (grant.targetType === 'POSITION') {
      const position = positions.find((entry) => entry.id === grant.targetId);

      return `職位：${position?.name ?? UNKNOWN_POSITION_NAME}`;
    }

    const name =
      orgUnits.find((unit) => unit.id === grant.targetId)?.name ??
      unlisted.get(grant.targetId) ??
      UNKNOWN_ORG_UNIT_NAME;

    return `部門：${name}${grant.includeDescendants ? '（含下層單位）' : ''}`;
  };
}

interface MemberCount {
  readonly key: string;
  /** `null` when the count failed. */
  readonly value: number | null;
}

/**
 * The add form. The save button stays off until the count for exactly the
 * entries the save would leave has arrived.
 */
function AddViewerGrantForm({
  grants,
  onAdded,
  orgUnits,
  positions,
  templateId,
}: {
  readonly grants: readonly ApprovalTemplateViewerGrantRecord[];
  readonly onAdded: () => void;
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly positions: readonly PositionRecord[];
  readonly templateId: string;
}): ReactElement {
  const [targetType, setTargetType] =
    useState<ApprovalTemplateViewerGrantTargetType>('ORG_UNIT');
  const [orgUnit, setOrgUnit] = useState<OrgUnitOption | null>(null);
  const [position, setPosition] = useState<PositionOption | null>(null);
  const [includeDescendants, setIncludeDescendants] = useState(false);
  const [count, setCount] = useState<MemberCount | null>(null);
  const [countAttempt, setCountAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetId =
    (targetType === 'ORG_UNIT' ? orgUnit?.id : position?.id) ?? null;
  const target: ApprovalTemplateViewerGrantTargetInput | null = targetId
    ? {
        includeDescendants: targetType === 'ORG_UNIT' && includeDescendants,
        targetId,
        targetType,
      }
    : null;
  const countKey = target
    ? JSON.stringify([
        ...grants.map((grant): ApprovalTemplateViewerGrantTargetInput => ({
          includeDescendants: grant.includeDescendants,
          targetId: grant.targetId,
          targetType: grant.targetType,
        })),
        target,
      ])
    : null;
  const currentCount = count !== null && count.key === countKey ? count : null;
  const countReady = currentCount !== null && currentCount.value !== null;

  useEffect((): (() => void) => {
    let cancelled = false;

    setCount(null);

    if (countKey !== null) {
      readApprovalTemplateViewerGrantMemberCount(
        JSON.parse(countKey) as ApprovalTemplateViewerGrantTargetInput[],
      )
        .then((value): void => {
          if (!cancelled) {
            setCount({ key: countKey, value });
          }
        })
        .catch((): void => {
          if (!cancelled) {
            setCount({ key: countKey, value: null });
          }
        });
    }

    return (): void => {
      cancelled = true;
    };
  }, [countAttempt, countKey]);

  async function handleAdd(): Promise<void> {
    if (!target || !countReady) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await addApprovalTemplateViewerGrant({ ...target, templateId });
      setOrgUnit(null);
      setPosition(null);
      setIncludeDescendants(false);
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError));
    } finally {
      setSaving(false);
      // Also after a failure: someone else may have changed the list.
      onAdded();
    }
  }

  return (
    <div style={STACK_STYLE}>
      <BPMFormField
        label="新增對象"
        layout={FormFieldLayout.VERTICAL}
        name="viewerGrantTargetType"
      >
        <RadioGroup
          disabled={saving}
          name="viewerGrantTargetType"
          onChange={(event): void => {
            setTargetType(
              event.target.value === 'POSITION' ? 'POSITION' : 'ORG_UNIT',
            );
            setError(null);
          }}
          options={TARGET_TYPE_OPTIONS}
          value={targetType}
        />
      </BPMFormField>
      {targetType === 'ORG_UNIT' ? (
        <>
          <BPMFormField
            label="部門"
            layout={FormFieldLayout.VERTICAL}
            name="viewerGrantOrgUnitId"
          >
            <OrgUnitPicker
              disabled={saving}
              name="viewerGrantOrgUnitId"
              onChange={setOrgUnit}
              orgUnits={orgUnits}
              placeholder="選擇部門"
              value={orgUnit}
            />
          </BPMFormField>
          <Checkbox
            checked={includeDescendants}
            disabled={saving}
            label="含下層單位"
            onChange={(event): void =>
              setIncludeDescendants(event.target.checked)
            }
          />
        </>
      ) : (
        <BPMFormField
          label="職位"
          layout={FormFieldLayout.VERTICAL}
          name="viewerGrantPositionId"
        >
          <PositionPicker
            disabled={saving}
            name="viewerGrantPositionId"
            onChange={setPosition}
            placeholder="選擇職位"
            positions={positions}
            value={position}
          />
        </BPMFormField>
      )}
      {countKey !== null && currentCount === null ? (
        <Typography color="text-neutral" variant="body">
          正在計算名單涵蓋的人數…
        </Typography>
      ) : null}
      {currentCount !== null && currentCount.value !== null ? (
        <Typography color="text-neutral" variant="body">
          {`儲存後名單涵蓋 ${currentCount.value} 人`}
        </Typography>
      ) : null}
      {currentCount !== null && currentCount.value === null ? (
        <LoadError
          message="無法計算人數。"
          onRetry={(): void => setCountAttempt((attempt) => attempt + 1)}
        />
      ) : null}
      {error ? <InlineMessage content={error} severity="error" /> : null}
      <div style={ACTIONS_STYLE}>
        <Button
          disabled={!countReady || saving}
          loading={saving}
          onClick={(): void => void handleAdd()}
          size="sub"
          variant="base-primary"
        >
          儲存
        </Button>
      </div>
    </div>
  );
}

/** A failed read, with the way to ask again. */
function LoadError({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}): ReactElement {
  return (
    <div style={STACK_STYLE}>
      <InlineMessage content={message} severity="error" />
      <div style={ACTIONS_STYLE}>
        <Button onClick={onRetry} size="sub" variant="base-secondary">
          重試
        </Button>
      </div>
    </div>
  );
}

/** 紀錄: the revoked grants, with who added and who removed each. */
function ViewerGrantHistoryModal({
  onClose,
  orgUnits,
  positions,
  templateId,
}: {
  readonly onClose: () => void;
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly positions: readonly PositionRecord[];
  readonly templateId: string;
}): ReactElement {
  const compactViewport = useCompactViewport();
  const [revoked, setRevoked] = useState<
    readonly ApprovalTemplateViewerGrantRecord[] | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const targetName = useTargetNames(revoked ?? [], orgUnits, positions);
  const memberLabel = useMemberLabels(
    (revoked ?? []).flatMap((grant) => [
      grant.createdByMemberId,
      ...(grant.revokedByMemberId ? [grant.revokedByMemberId] : []),
    ]),
  );

  useEffect((): (() => void) => {
    let cancelled = false;

    listApprovalTemplateViewerGrants(templateId, { includeRevoked: true })
      .then((grants): void => {
        if (!cancelled) {
          setRevoked(grants.filter((grant) => grant.revokedAt !== null));
        }
      })
      .catch((requestError: unknown): void => {
        if (!cancelled) {
          setError(readErrorMessage(requestError));
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, [templateId]);

  return (
    <Modal
      fullScreen={compactViewport}
      modalType="standard"
      onClose={onClose}
      open
      showModalHeader
      size="regular"
      title="紀錄"
    >
      <div style={STACK_STYLE}>
        {error ? <InlineMessage content={error} severity="error" /> : null}
        {revoked === null && !error ? (
          <Typography color="text-neutral" variant="body">
            讀取中…
          </Typography>
        ) : null}
        {revoked?.length === 0 ? (
          <Typography color="text-neutral" variant="body">
            還沒有移除過的項目。
          </Typography>
        ) : null}
        {revoked?.map((grant) => (
          <div data-role="viewer-grant-history" key={grant.id}>
            <Typography variant="body">{targetName(grant)}</Typography>
            <Typography color="text-neutral" variant="caption">
              {`${memberLabel(grant.createdByMemberId)} 於 ${formatDateTime(grant.createdAt)} 新增`}
            </Typography>
            <br />
            <Typography color="text-neutral" variant="caption">
              {`${grant.revokedByMemberId ? memberLabel(grant.revokedByMemberId) : UNKNOWN_MEMBER_NAME} 於 ${formatDateTime(grant.revokedAt)} 移除`}
            </Typography>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function ViewerGrantsPanel({
  orgUnits,
  positions,
  templateId,
}: {
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly positions: readonly PositionRecord[];
  readonly templateId: string;
}): ReactElement {
  const compactViewport = useCompactViewport();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [allowedError, setAllowedError] = useState<string | null>(null);
  const [grants, setGrants] = useState<
    readonly ApprovalTemplateViewerGrantRecord[] | null
  >(null);
  const [listError, setListError] = useState<string | null>(null);
  const [removing, setRemoving] =
    useState<ApprovalTemplateViewerGrantRecord | null>(null);
  const [removeSaving, setRemoveSaving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const targetName = useTargetNames(grants ?? [], orgUnits, positions);
  const memberLabel = useMemberLabels(
    (grants ?? []).map((grant) => grant.createdByMemberId),
  );

  const listLoadSequenceRef = useRef(0);
  // Every add and remove reads the list again, so reads can overlap: only the
  // one asked for last may show, or a removed entry could come back.
  const loadGrants = useCallback(async (): Promise<void> => {
    const loadSequence = ++listLoadSequenceRef.current;

    setListError(null);

    try {
      const next = await listApprovalTemplateViewerGrants(templateId);

      if (loadSequence !== listLoadSequenceRef.current) {
        return;
      }

      setGrants(next.filter((grant) => grant.revokedAt === null));
    } catch (requestError: unknown) {
      if (loadSequence !== listLoadSequenceRef.current) {
        return;
      }

      // A list that may be out of date must not feed the count.
      setGrants(null);
      setListError(readErrorMessage(requestError));
    }
  }, [templateId]);

  const loadAllowed = useCallback(async (): Promise<void> => {
    setAllowedError(null);

    try {
      setAllowed(await readApprovalTemplateViewerGrantsAllowed(templateId));
    } catch (requestError: unknown) {
      setAllowedError(readErrorMessage(requestError));
    }
  }, [templateId]);

  useEffect((): void => {
    void loadGrants();
    void loadAllowed();
  }, [loadAllowed, loadGrants]);

  function closeRemove(): void {
    setRemoving(null);
    setRemoveError(null);
  }

  async function handleRemove(): Promise<void> {
    if (!removing) {
      return;
    }

    setRemoveSaving(true);
    setRemoveError(null);

    try {
      await revokeApprovalTemplateViewerGrant(removing.id);
      closeRemove();
    } catch (requestError: unknown) {
      setRemoveError(readErrorMessage(requestError));
    } finally {
      setRemoveSaving(false);
      await loadGrants();
    }
  }

  // Only the add form waits for this answer: removing and 紀錄 never ask the
  // read policy.
  function renderAddForm(): ReactElement | null {
    if (allowedError) {
      return (
        <LoadError
          message={allowedError}
          onRetry={(): void => void loadAllowed()}
        />
      );
    }

    if (allowed === null) {
      return (
        <Typography color="text-neutral" variant="body">
          讀取中…
        </Typography>
      );
    }

    if (!allowed) {
      return <InlineMessage content="這張範本不開放設定" severity="info" />;
    }

    return grants ? (
      <AddViewerGrantForm
        grants={grants}
        onAdded={(): void => void loadGrants()}
        orgUnits={orgUnits}
        positions={positions}
        templateId={templateId}
      />
    ) : null;
  }

  return (
    <div style={STACK_STYLE}>
      {listError ? (
        <LoadError
          message={listError}
          onRetry={(): void => void loadGrants()}
        />
      ) : null}
      {grants === null && !listError ? (
        <Typography color="text-neutral" variant="body">
          讀取中…
        </Typography>
      ) : null}
      {grants?.length === 0 ? (
        <Typography color="text-neutral" variant="body">
          目前沒有設定任何部門或職位。
        </Typography>
      ) : null}
      {grants?.map((grant) => (
        <div data-role="viewer-grant" key={grant.id} style={ROW_STYLE}>
          <div>
            <Typography variant="body">{targetName(grant)}</Typography>
            <Typography color="text-neutral" variant="caption">
              {`${memberLabel(grant.createdByMemberId)} 於 ${formatDateTime(grant.createdAt)} 新增`}
            </Typography>
          </div>
          <Button
            onClick={(): void => setRemoving(grant)}
            size="sub"
            variant="destructive-secondary"
          >
            移除
          </Button>
        </div>
      ))}
      {renderAddForm()}
      <div style={ACTIONS_STYLE}>
        <Button
          onClick={(): void => setHistoryOpen(true)}
          size="sub"
          variant="base-secondary"
        >
          紀錄
        </Button>
      </div>
      {historyOpen ? (
        <ViewerGrantHistoryModal
          onClose={(): void => setHistoryOpen(false)}
          orgUnits={orgUnits}
          positions={positions}
          templateId={templateId}
        />
      ) : null}
      <Modal
        cancelText="取消"
        confirmButtonProps={{ variant: 'destructive-primary' }}
        confirmText="移除"
        fullScreen={compactViewport}
        loading={removeSaving}
        modalStatusType="error"
        modalType="standard"
        onCancel={closeRemove}
        onClose={closeRemove}
        onConfirm={(): void => void handleRemove()}
        open={removing !== null}
        showModalFooter
        showModalHeader
        size="regular"
        title="移除查看設定"
      >
        <div style={STACK_STYLE}>
          <Typography color="text-neutral" variant="body">
            {removing
              ? `移除「${targetName(removing)}」後立刻生效，原本只靠這筆設定查看的人將看不到這張範本的案件。`
              : ''}
          </Typography>
          {removeError ? (
            <InlineMessage content={removeError} severity="error" />
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

/**
 * 可查看的部門與職位: who else may read every case of this template. Shown, and
 * its requests sent, only for a BPM administrator signed in through
 * `<AuthProvider>`. It saves through its own
 * mutations, apart from the template draft and its autosave.
 */
export function TemplateViewerGrantsSection({
  orgUnits,
  positions,
  templateId,
}: TemplateViewerGrantsSectionProps): ReactElement | null {
  // A host may mount the designer without `<AuthProvider>`: nobody is known to
  // be an administrator there, so the section stays hidden.
  const auth = useOptionalAuth();

  if (!isBPMAdminMember(auth?.member ?? null)) {
    return null;
  }

  return (
    <Section contentHeader={<ContentHeader title={SECTION_TITLE} />}>
      <div style={STACK_STYLE}>
        <ul style={NOTES_STYLE}>
          {NOTES.map((note) => (
            <li key={note}>
              <Typography color="text-neutral" variant="caption">
                {note}
              </Typography>
            </li>
          ))}
        </ul>
        {templateId === null ? (
          <InlineMessage content="範本儲存後才能設定。" severity="info" />
        ) : (
          <ViewerGrantsPanel
            key={templateId}
            orgUnits={orgUnits}
            positions={positions}
            templateId={templateId}
          />
        )}
      </div>
    </Section>
  );
}
