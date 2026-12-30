import {
  createWorkflowNode,
  readFallbackWorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow-graph';
import type { WorkflowDefinition, WorkflowNode } from '@rytass/bpm-core-shared/workflow';
import type {
  ActivityLogRecord,
  ApprovalInstanceRecord,
  MemberProfileRecord,
  TaskDecisionRecord,
  TaskRecord,
} from '@rytass/bpm-core-client/workflow';

import { readLatestTaskDecisionsByTaskId } from '../../../../lib/task-decision';
import {
  canMemberActOnTask,
  isAdhocMemberDirectoryUnavailable,
  isLastApprovedReturnNode,
  isActivityError,
  isUserMeaningfulActivity,
  readActivityDetailParts,
  readActivityEventLabel,
  readActingTask,
  readActivityStepRecords,
  mergeAdhocMemberOptions,
  readAdhocBulkAddNotice,
  readAdhocCandidateMemberOption,
  readAdhocGroupOptionLabel,
  readAdhocTargetCandidatesArgs,
  readAdhocLookupResultOutcome,
  readAdhocTargetDraft,
  readMemberDisplayText,
  readNodeRuntimeState,
  readFormMemberSkippedNodeIds,
  readReturnTargetOptions,
  readTaskAssigneeLabel,
  readSequentialActivityPayloadMemberIds,
  SYSTEM_DECIDED_RETURN_TARGET_ID,
  type MemberOption,
} from './shared';

function createDecisionActivityLog(): ActivityLogRecord {
  return {
    actorMemberId: 'member-approver',
    createdAt: '2026-09-07T08:44:45.000Z',
    eventType: 'TASK_DECIDED',
    id: 'activity-1',
    instanceId: 'instance-1',
    nodeId: 'userTask_1',
    payloadJson: '{}',
    taskId: 'task-1',
  } as unknown as ActivityLogRecord;
}

function readParts(
  payload: Readonly<Record<string, unknown>>,
): readonly ReturnType<typeof readActivityDetailParts>[number][] {
  return readActivityDetailParts(
    createDecisionActivityLog(),
    payload,
    null,
    new Map(),
    new Map(),
    null,
    new Map(),
  );
}

describe('readActivityDetailParts', () => {
  it('keeps an approval comment out of the inline metadata run', () => {
    const parts = readParts({ action: 'APPROVED', comment: '請注意交期' });

    // The comment must not be folded into a `text` part: those are joined with
    // " · " alongside the node, actor, timestamp and signature hash, which is
    // what made a written comment unreadable in the timeline.
    expect(parts).toContainEqual({
      label: '同意說明',
      text: '請注意交期',
      tone: 'neutral',
      type: 'comment',
    });
    expect(
      parts.filter((part) => part.type === 'text' && part.text.includes('請注意交期')),
    ).toHaveLength(0);
  });

  it('marks a rejection reason as a danger comment', () => {
    const parts = readParts({ action: 'REJECTED', comment: '金額有誤' });

    expect(parts).toContainEqual({
      label: '拒絕原因',
      text: '金額有誤',
      tone: 'danger',
      type: 'comment',
    });
  });

  it('keeps the decision label inline', () => {
    const parts = readParts({ action: 'APPROVED', comment: '請注意交期' });

    expect(parts).toContainEqual({ text: '決議：同意', type: 'text' });
  });

  it('emits no comment part when an approval carries no comment', () => {
    const parts = readParts({ action: 'APPROVED', comment: null });

    expect(parts.filter((part) => part.type === 'comment')).toHaveLength(0);
  });

  it('still shows a placeholder for a rejection with no comment', () => {
    const parts = readParts({ action: 'REJECTED', comment: null });

    expect(parts).toContainEqual({
      label: '拒絕原因',
      text: '-',
      tone: 'danger',
      type: 'comment',
    });
  });
});

describe('approver-filled fields in the timeline', () => {
  const parts = (
    payload: Readonly<Record<string, unknown>>,
  ): readonly ReturnType<typeof readActivityDetailParts>[number][] =>
    readActivityDetailParts(
      createDecisionActivityLog(),
      payload,
      null,
      new Map(),
      new Map(),
      null,
      new Map(),
      {
        fields: [
          { fieldKey: 'invoiceNo', label: '發票號碼', required: false, type: 'text' },
        ],
        schemaVersion: 1,
      },
    );

  it('names the filled fields by label and falls back to the key', () => {
    expect(
      parts({ action: 'APPROVED', changedFieldKeys: ['invoiceNo', 'gone'] }),
    ).toContainEqual({ text: '補填 2 個欄位：發票號碼、gone', type: 'text' });
  });

  it('adds nothing when no field was filled', () => {
    expect(
      parts({ action: 'APPROVED', changedFieldKeys: [] }).filter(
        (part) => part.type === 'text' && part.text.startsWith('補填'),
      ),
    ).toHaveLength(0);
  });
});

describe('readAdhocTargetDraft', () => {
  it('sends every selected member, not just the first', () => {
    expect(
      readAdhocTargetDraft({
        memberIds: ['member-a', 'member-b', 'member-c'],
        useWebhookTarget: false,
        webhookUrl: '',
      }),
    ).toEqual({
      target: {
        kind: 'MEMBER',
        memberIds: ['member-a', 'member-b', 'member-c'],
      },
      valid: true,
    });
  });

  it('refuses an empty member selection', () => {
    expect(
      readAdhocTargetDraft({
        memberIds: [],
        useWebhookTarget: false,
        webhookUrl: '',
      }),
    ).toEqual({ error: '請選擇對象成員', valid: false });
  });

  it('trims a webhook url', () => {
    expect(
      readAdhocTargetDraft({
        memberIds: [],
        useWebhookTarget: true,
        webhookUrl: '  https://example.com/hook  ',
      }),
    ).toEqual({
      target: { kind: 'WEBHOOK', webhookUrl: 'https://example.com/hook' },
      valid: true,
    });
  });

  it('refuses a blank webhook url', () => {
    expect(
      readAdhocTargetDraft({
        memberIds: ['member-a'],
        useWebhookTarget: true,
        webhookUrl: '   ',
      }),
    ).toEqual({ error: '請輸入 Webhook URL', valid: false });
  });

  it('ignores selected members once the webhook target is chosen', () => {
    expect(
      readAdhocTargetDraft({
        memberIds: ['member-a'],
        useWebhookTarget: true,
        webhookUrl: 'https://example.com/hook',
      }),
    ).toEqual({
      target: { kind: 'WEBHOOK', webhookUrl: 'https://example.com/hook' },
      valid: true,
    });
  });
});

describe('readAdhocCandidateMemberOption', () => {
  it('shows name, org unit and position', () => {
    expect(
      readAdhocCandidateMemberOption({
        memberId: 'member-a',
        name: '王小明 (0042)',
        orgUnitName: '業務部',
        positionName: '經理',
      }),
    ).toEqual({
      email: null,
      id: 'member-a',
      name: '王小明 (0042)（業務部・經理）',
    });
  });

  it.each([null, '', '  '])(
    'leaves the position out when it is %j',
    (positionName) => {
      expect(
        readAdhocCandidateMemberOption({
          memberId: 'member-a',
          name: '王小明',
          orgUnitName: '業務部',
          positionName,
        }).name,
      ).toBe('王小明（業務部）');
    },
  );
});

describe('readAdhocGroupOptionLabel', () => {
  it('shows the name with its code', (): void => {
    expect(readAdhocGroupOptionLabel({ code: 'FIN', name: '財務部' })).toBe(
      '財務部（FIN）',
    );
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['spaces', '   '],
  ] as const)('shows only the name when the code is %s', (_label, code): void => {
    expect(readAdhocGroupOptionLabel({ code, name: '經理' })).toBe('經理');
  });

  it('trims the code but keeps the name as it is', (): void => {
    expect(readAdhocGroupOptionLabel({ code: ' MGR ', name: '經理' })).toBe(
      '經理（MGR）',
    );
  });
});

describe('readAdhocTargetCandidatesArgs', () => {
  it('asks for an org unit with the sub-unit flag', (): void => {
    expect(
      readAdhocTargetCandidatesArgs({
        groupId: 'org-1',
        includeDescendants: true,
        lookupKind: 'ORG_UNIT',
        taskId: 'task-1',
      }),
    ).toEqual({
      includeDescendants: true,
      orgUnitId: 'org-1',
      taskId: 'task-1',
    });
  });

  it('asks for a position without any sub-unit flag, even when it is ticked', (): void => {
    const args = readAdhocTargetCandidatesArgs({
      groupId: 'pos-1',
      includeDescendants: true,
      lookupKind: 'POSITION',
      taskId: 'task-1',
    });

    expect(args).toEqual({ positionId: 'pos-1', taskId: 'task-1' });
    expect(args).not.toHaveProperty('includeDescendants');
    expect(args).not.toHaveProperty('orgUnitId');
  });

  it('throws for a kind it does not know, instead of sending it as another kind', (): void => {
    expect(() =>
      readAdhocTargetCandidatesArgs({
        groupId: 'x-1',
        includeDescendants: false,
        lookupKind: 'TEAM' as never,
        taskId: 'task-1',
      }),
    ).toThrow('TEAM');
  });
});

describe('mergeAdhocMemberOptions', () => {
  const option = (id: string, name = id): MemberOption => ({
    email: null,
    id,
    name,
  });

  it('appends new people and counts them', () => {
    expect(
      mergeAdhocMemberOptions([option('a')], [option('b'), option('c')]),
    ).toEqual({
      addedCount: 2,
      existingCount: 0,
      members: [option('a'), option('b'), option('c')],
    });
  });

  it('keeps the entry someone already has and counts them as existing', () => {
    const merged = mergeAdhocMemberOptions(
      [option('a', '手動搜尋的 A')],
      [option('a', '帶入的 A'), option('b')],
    );

    expect(merged.members).toEqual([option('a', '手動搜尋的 A'), option('b')]);
    expect(merged.addedCount).toBe(1);
    expect(merged.existingCount).toBe(1);
  });

  it('adds a person who appears twice in the incoming list once', () => {
    const merged = mergeAdhocMemberOptions([], [option('a'), option('a')]);

    expect(merged.members).toEqual([option('a')]);
    expect(merged.addedCount).toBe(1);
    expect(merged.existingCount).toBe(0);
  });

  it('adds nobody when everyone is on the list already', () => {
    expect(
      mergeAdhocMemberOptions([option('a'), option('b')], [option('b')]),
    ).toEqual({
      addedCount: 0,
      existingCount: 1,
      members: [option('a'), option('b')],
    });
  });

  it('does not change the lists it is given', () => {
    const previous = [option('a')];

    mergeAdhocMemberOptions(previous, [option('b')]);

    expect(previous).toEqual([option('a')]);
  });
});

describe('readAdhocBulkAddNotice', () => {
  const notice = (
    outcome: Parameters<typeof readAdhocBulkAddNotice>[0]['outcome'],
  ): ReturnType<typeof readAdhocBulkAddNotice> =>
    readAdhocBulkAddNotice({ lookupKind: 'ORG_UNIT', outcome });

  it('says how many people were added', () => {
    expect(notice({ addedCount: 5, existingCount: 0, type: 'ADDED' })).toEqual(
      { severity: 'info', text: '已加入 5 人' },
    );
  });

  it('adds how many were on the list already', () => {
    expect(notice({ addedCount: 3, existingCount: 2, type: 'ADDED' })).toEqual(
      { severity: 'info', text: '已加入 3 人（2 人原本就在名單中）' },
    );
  });

  it('says everyone was on the list already when nobody was added', () => {
    expect(notice({ addedCount: 0, existingCount: 2, type: 'ADDED' })).toEqual(
      { severity: 'info', text: '這個部門的 2 人都已在名單中' },
    );
  });

  it('says nobody was found', () => {
    expect(notice({ type: 'EMPTY' })).toEqual({
      severity: 'warning',
      text: '這個部門目前沒有可加簽的人',
    });
  });

  it('asks for a smaller org unit when the lookup was too big', () => {
    expect(notice({ limit: 200, type: 'TRUNCATED' })).toEqual({
      severity: 'warning',
      text: '符合的人超過 200 位，請改選範圍較小的部門',
    });
  });

  it('names the position, not the org unit, in a position lookup', () => {
    const positionNotice = (
      outcome: Parameters<typeof readAdhocBulkAddNotice>[0]['outcome'],
    ): ReturnType<typeof readAdhocBulkAddNotice> =>
      readAdhocBulkAddNotice({ lookupKind: 'POSITION', outcome });

    expect(positionNotice({ type: 'EMPTY' }).text).toBe(
      '這個職位目前沒有可加簽的人',
    );
    expect(positionNotice({ limit: 200, type: 'TRUNCATED' }).text).toBe(
      '符合的人超過 200 位，請改選範圍較小的職位',
    );
  });

  it('shows a fixed text when the host has no member directory', () => {
    expect(
      notice({
        error: new Error('member directory is not available'),
        type: 'FAILED',
      }),
    ).toEqual({ severity: 'error', text: '無法取得人員資料' });
  });

  it('still recognises the 503 text when other errors are joined to it', () => {
    expect(
      notice({
        error: new Error('Boom; member directory is not available'),
        type: 'FAILED',
      }).text,
    ).toBe('無法取得人員資料');
  });

  it('shows the server message for any other failure', () => {
    expect(
      notice({ error: new Error('Task task-1 is not pending'), type: 'FAILED' }),
    ).toEqual({ severity: 'error', text: 'Task task-1 is not pending' });
  });
});

describe('isAdhocMemberDirectoryUnavailable', () => {
  it('only matches an Error that carries the 503 message', () => {
    expect(
      isAdhocMemberDirectoryUnavailable(
        new Error('member directory is not available'),
      ),
    ).toBe(true);
    expect(isAdhocMemberDirectoryUnavailable(new Error('other'))).toBe(false);
    expect(
      isAdhocMemberDirectoryUnavailable('member directory is not available'),
    ).toBe(false);
  });
});

describe('readAdhocLookupResultOutcome', () => {
  const merge = { addedCount: 2, existingCount: 1, members: [] };

  it('is TRUNCATED, with the limit, when the server found too many', () => {
    expect(
      readAdhocLookupResultOutcome(
        { limit: 200, members: [], truncated: true },
        merge,
      ),
    ).toEqual({ limit: 200, type: 'TRUNCATED' });
  });

  it('is EMPTY when the server found nobody', () => {
    expect(
      readAdhocLookupResultOutcome(
        { limit: 200, members: [], truncated: false },
        merge,
      ),
    ).toEqual({ type: 'EMPTY' });
  });

  it('carries the merge counts when people were found', () => {
    expect(
      readAdhocLookupResultOutcome(
        {
          limit: 200,
          members: [
            { memberId: 'a', name: 'A', orgUnitName: '部', positionName: null },
          ],
          truncated: false,
        },
        merge,
      ),
    ).toEqual({ addedCount: 2, existingCount: 1, type: 'ADDED' });
  });
});

describe('notify webhook timeline entries', () => {
  function webhookLog(
    eventType: string,
    payload: Readonly<Record<string, unknown>>,
  ): ActivityLogRecord {
    return {
      actorMemberId: null,
      createdAt: '2026-09-15T10:00:00.000Z',
      eventType,
      id: `log-${eventType}`,
      instanceId: 'instance-1',
      nodeId: 'notify',
      payloadJson: JSON.stringify(payload),
      taskId: null,
    } as unknown as ActivityLogRecord;
  }

  const sent = {
    action: 'NOTIFY_WEBHOOK',
    endpointKey: 'demo.ok',
    endpointLabel: '示範：採購核准',
    errorCode: null,
  };

  it('puts webhook outcomes and retries on the timeline, but no other service task', () => {
    expect(
      isUserMeaningfulActivity(webhookLog('SERVICE_TASK_EXECUTED', sent)),
    ).toBe(true);
    expect(
      isUserMeaningfulActivity(
        webhookLog('WEBHOOK_DELIVERY_RETRIED', { ...sent }),
      ),
    ).toBe(true);
    expect(
      isUserMeaningfulActivity(
        webhookLog('SERVICE_TASK_EXECUTED', { action: 'WEBHOOK' }),
      ),
    ).toBe(false);
  });

  it('names the endpoint, falling back to its key on logs written without a label', () => {
    expect(readActivityEventLabel('SERVICE_TASK_EXECUTED', sent)).toBe(
      '已通知外部系統：示範：採購核准',
    );
    expect(
      readActivityEventLabel('SERVICE_TASK_FAILED', {
        action: 'NOTIFY_WEBHOOK',
        endpointKey: 'demo.flaky',
      }),
    ).toBe('通知外部系統失敗：demo.flaky');
    expect(readActivityEventLabel('WEBHOOK_DELIVERY_RETRIED', sent)).toBe(
      '管理者重新傳送外部系統通知：示範：採購核准',
    );
  });

  it('marks a failed delivery as an error without exposing its error code', () => {
    const failed = { ...sent, errorCode: 'WEBHOOK_HTTP_503' };
    const log = webhookLog('SERVICE_TASK_FAILED', failed);

    expect(isActivityError(log, failed)).toBe(true);
    expect(
      isActivityError(webhookLog('SERVICE_TASK_EXECUTED', sent), sent),
    ).toBe(false);
    expect(
      JSON.stringify(
        readActivityDetailParts(
          log,
          failed,
          null,
          new Map(),
          new Map(),
          null,
          new Map(),
        ),
      ),
    ).not.toContain('WEBHOOK_HTTP_503');
  });
});

function readEventParts(
  eventType: string,
  payload: Readonly<Record<string, unknown>>,
): readonly ReturnType<typeof readActivityDetailParts>[number][] {
  const profiles = new Map<string, MemberProfileRecord>(
    ['alice', 'bob', 'carol'].map((id) => [
      id,
      { email: `${id}@example.com`, id, name: id.toUpperCase() } as MemberProfileRecord,
    ]),
  );

  return readActivityDetailParts(
    { ...createDecisionActivityLog(), eventType } as ActivityLogRecord,
    payload,
    null,
    new Map(),
    new Map(),
    null,
    profiles,
  );
}

describe('sequential signing in the timeline', () => {
  it('lists the whole signing order on a SEQUENTIAL TASK_CREATED', () => {
    expect(
      readEventParts('TASK_CREATED', {
        assigneeMemberId: 'alice',
        candidateMemberIds: ['alice'],
        sequentialCandidateMemberIds: ['alice', 'bob', 'carol'],
      }),
    ).toEqual([
      {
        text: '簽核順序：ALICE（alice@example.com） → BOB（bob@example.com） → CAROL（carol@example.com）',
        type: 'text',
      },
    ]);
  });

  it('keeps 候選簽核人 for a task that is not sequential', () => {
    expect(
      readEventParts('TASK_CREATED', {
        assigneeMemberId: null,
        candidateMemberIds: ['alice', 'bob'],
      }),
    ).toEqual([
      {
        text: '候選簽核人：ALICE（alice@example.com）、BOB（bob@example.com）',
        type: 'text',
      },
    ]);
  });

  it('labels and describes a candidate being activated', () => {
    expect(readActivityEventLabel('TASK_CANDIDATE_ACTIVATED', {})).toBe(
      '輪到下一位簽核',
    );
    expect(
      readEventParts('TASK_CANDIDATE_ACTIVATED', {
        candidateMemberId: 'bob',
        previousMemberId: 'alice',
      }),
    ).toEqual([
      {
        text: '輪到：BOB（bob@example.com）（前一位：ALICE（alice@example.com））',
        type: 'text',
      },
    ]);
  });
});

describe('canMemberActOnTask', () => {
  function task(overrides: Partial<TaskRecord>): TaskRecord {
    return {
      assigneeMemberId: 'alice',
      candidateMemberIds: ['alice', 'bob'],
      ...overrides,
    } as TaskRecord;
  }

  it('lets the active candidate act but not one still waiting their turn', () => {
    const sequential = task({ openCandidateMemberIds: ['alice'] });

    expect(canMemberActOnTask(sequential, 'alice')).toBe(true);
    expect(canMemberActOnTask(sequential, 'bob')).toBe(false);
  });

  it('lets every open candidate act on a parallel task', () => {
    const parallel = task({
      assigneeMemberId: null,
      openCandidateMemberIds: ['alice', 'bob'],
    });

    expect(canMemberActOnTask(parallel, 'bob')).toBe(true);
  });

  // A countersign or any-of task keeps running after its first decision, and
  // the server writes that first decider into `assigneeMemberId`.
  it('stops offering a task to the candidate who already signed it', () => {
    const countersign = task({ openCandidateMemberIds: ['bob'] });

    expect(canMemberActOnTask(countersign, 'alice')).toBe(false);
    expect(canMemberActOnTask(countersign, 'bob')).toBe(true);
  });

  it.each([
    ['single signer', { candidateMemberIds: ['alice'], openCandidateMemberIds: ['alice'] }],
    ['any-of signer', { assigneeMemberId: null, openCandidateMemberIds: ['alice', 'bob'] }],
    ['transferee', { candidateMemberIds: ['alice'], openCandidateMemberIds: ['alice'] }],
    ['assignee of a task without candidate rows', { candidateMemberIds: [], openCandidateMemberIds: [] }],
    ['ad-hoc signer', { isAdhoc: true, openCandidateMemberIds: ['alice', 'bob'] }],
    ['direct assignee outside the candidates', { candidateMemberIds: ['bob'], openCandidateMemberIds: ['bob'] }],
    ['assignee on an older server', { openCandidateMemberIds: undefined, candidateMemberIds: ['bob'] }],
  ] as const)('keeps offering the task to the %s', (_, overrides) => {
    expect(
      canMemberActOnTask(task(overrides as Partial<TaskRecord>), 'alice'),
    ).toBe(true);
  });

  it('keeps the previous rule when the server sends no open list', () => {
    expect(canMemberActOnTask(task({}), 'alice')).toBe(true);
  });

  it('falls back to candidateMemberIds when the server sends no open list', () => {
    expect(canMemberActOnTask(task({ assigneeMemberId: null }), 'bob')).toBe(
      true,
    );
    expect(canMemberActOnTask(task({}), null)).toBe(false);
  });
});

describe('readActingTask', () => {
  function task(overrides: Partial<TaskRecord>): TaskRecord {
    return {
      assigneeMemberId: 'alice',
      candidateMemberIds: ['alice'],
      isAdhoc: false,
      status: 'PENDING',
      ...overrides,
    } as TaskRecord;
  }

  it("prefers the node's own task over an ad-hoc one", () => {
    const adhoc = task({ id: 'adhoc', isAdhoc: true });
    const own = task({ id: 'own' });

    expect(readActingTask([adhoc, own], 'alice')?.id).toBe('own');
  });

  it('falls back to an ad-hoc task when that is all the member holds', () => {
    expect(
      readActingTask([task({ id: 'adhoc', isAdhoc: true })], 'alice')?.id,
    ).toBe('adhoc');
  });

  it('skips tasks that are closed or not the member\'s to act on', () => {
    const tasks = [
      task({ id: 'done', status: 'COMPLETED' }),
      task({ assigneeMemberId: 'bob', candidateMemberIds: ['bob'], id: 'bob' }),
      task({ id: 'adhoc', isAdhoc: true, status: 'IN_PROGRESS' }),
    ];

    expect(readActingTask(tasks, 'alice')?.id).toBe('adhoc');
    expect(readActingTask(tasks, 'carol')).toBeNull();
    expect(readActingTask(tasks, null)).toBeNull();
  });
});

describe('sequential signing in the instance timeline', () => {
  const profiles = new Map<string, MemberProfileRecord>(
    ['alice', 'bob', 'carol'].map((id) => [
      id,
      { email: `${id}@example.com`, id, name: id.toUpperCase() } as MemberProfileRecord,
    ]),
  );

  function log(
    id: string,
    eventType: string,
    payload: Readonly<Record<string, unknown>>,
  ): ActivityLogRecord {
    return {
      ...createDecisionActivityLog(),
      eventType,
      id,
      payloadJson: JSON.stringify(payload),
    } as ActivityLogRecord;
  }

  function steps(
    logs: readonly ActivityLogRecord[],
  ): ReturnType<typeof readActivityStepRecords> {
    return readActivityStepRecords(
      logs,
      [],
      [],
      null,
      'IN_PROGRESS' as never,
      profiles,
      new Map(),
      new Map(),
      null,
    );
  }

  function textOf(
    step: ReturnType<typeof readActivityStepRecords>[number],
  ): string {
    return step.descriptionParts
      .map((part) => ('text' in part ? part.text : ''))
      .join(' | ');
  }

  it('shows the signing order, each approval and every hand-off', () => {
    const result = steps([
      log('created', 'TASK_CREATED', {
        assigneeMemberId: 'alice',
        candidateMemberIds: ['alice'],
        sequentialCandidateMemberIds: ['alice', 'bob'],
      }),
      log('decided', 'TASK_DECIDED', { action: 'APPROVED' }),
      log('activated', 'TASK_CANDIDATE_ACTIVATED', {
        candidateMemberId: 'bob',
        previousMemberId: 'alice',
      }),
    ]);

    expect(result.map((step) => step.id).slice(0, 3)).toEqual([
      'created',
      'decided',
      'activated',
    ]);
    expect(textOf(result[0])).toContain(
      '簽核順序：ALICE（alice@example.com） → BOB（bob@example.com）',
    );
    expect(result[2].title).toBe('輪到下一位簽核');
    expect(textOf(result[2])).toContain('輪到：BOB（bob@example.com）');
  });

  it('shows who a manager chain went on without, and that nobody above could take an overdue task', () => {
    const result = steps([
      log('created', 'TASK_CREATED', {
        assigneeMemberId: 'alice',
        waivedChainMemberIds: ['bob'],
      }),
      log('overdue', 'SLA_TRIGGERED', { escalationSkipped: true }),
    ]);

    expect(textOf(result[0])).toContain(
      '待簽人：ALICE（alice@example.com） · 已排除：BOB（bob@example.com）（簽核人為表單中的人員）',
    );
    expect(result[1].title).toBe('逾時未升級');
    expect(textOf(result[1])).toContain('原因：上層主管皆不可簽核此關');
  });

  it('keeps an ordinary TASK_CREATED off the timeline', () => {
    const result = steps([
      log('created', 'TASK_CREATED', {
        assigneeMemberId: 'alice',
        candidateMemberIds: ['alice', 'bob'],
      }),
    ]);

    expect(result.map((step) => step.id)).not.toContain('created');
    expect(
      isUserMeaningfulActivity(log('x', 'TASK_CREATED', {})),
    ).toBe(false);
  });

  it('shows a pre-approval that holds its requester, and its end', () => {
    const result = steps([
      log('held', 'ADHOC_DIRECTIVE_CREATED', {
        candidateMemberIds: ['bob', 'carol'],
        heldMemberId: 'alice',
      }),
      log('back', 'TASK_HOLD_RELEASED', {
        assigneeMemberId: 'alice',
        candidateMemberIds: ['alice'],
        outcome: 'APPROVED',
      }),
    ]);

    expect(result[0].title).toBe('加簽，等對方先簽');
    expect(textOf(result[0])).toContain(
      '先簽：BOB（bob@example.com）、CAROL（carol@example.com） → 簽完回到：ALICE（alice@example.com）',
    );
    expect(result[1].title).toBe('加簽結束，回到原簽核人');
    expect(textOf(result[1])).toContain('輪到：ALICE（alice@example.com）');
  });

  it('shows a withdrawn hold once, and keeps other directives off the timeline', () => {
    expect(
      [
        log('w', 'ADHOC_DIRECTIVE_CANCELLED', { heldMemberId: 'alice' }),
        log('r', 'TASK_HOLD_RELEASED', { outcome: 'CANCELLED' }),
        log('c', 'ADHOC_DIRECTIVE_CREATED', {}),
        log('d', 'ADHOC_DIRECTIVE_CANCELLED', {}),
      ]
        .filter(isUserMeaningfulActivity)
        .map(({ id }) => id),
    ).toEqual(['w']);
  });

  it('collects the member ids of a hold', () => {
    expect(
      readSequentialActivityPayloadMemberIds(
        log('h', 'ADHOC_DIRECTIVE_CREATED', {
          candidateMemberIds: ['bob'],
          heldMemberId: 'alice',
        }),
      ),
    ).toEqual(['bob', 'alice']);
  });

  it('collects the member ids that only appear in sequential payloads', () => {
    expect(
      readSequentialActivityPayloadMemberIds(
        log('c', 'TASK_CREATED', {
          sequentialCandidateMemberIds: ['alice', 'bob', 'carol'],
        }),
      ),
    ).toEqual(['alice', 'bob', 'carol']);
    expect(
      readSequentialActivityPayloadMemberIds(
        log('a', 'TASK_CANDIDATE_ACTIVATED', {
          candidateMemberId: 'bob',
          previousMemberId: 'alice',
        }),
      ),
    ).toEqual(['bob', 'alice']);
    expect(
      readSequentialActivityPayloadMemberIds(
        log('d', 'TASK_DECIDED', { candidateMemberId: 'bob' }),
      ),
    ).toEqual([]);
  });
});

describe('instance start on behalf of the applicant', () => {
  const profiles = new Map<string, MemberProfileRecord>([
    ['applicant', { email: 'a@example.com', id: 'applicant', name: '陳申請' } as MemberProfileRecord],
    ['assistant', { email: 'b@example.com', id: 'assistant', name: '王助理' } as MemberProfileRecord],
  ]);

  function startedSteps(
    submittedByMemberId: string | null,
  ): ReturnType<typeof readActivityStepRecords> {
    return readActivityStepRecords(
      [
        {
          ...createDecisionActivityLog(),
          actorMemberId: 'applicant',
          eventType: 'INSTANCE_STARTED',
          id: 'started',
          payloadJson: JSON.stringify({ submittedByMemberId }),
        } as ActivityLogRecord,
      ],
      [],
      [],
      null,
      'RUNNING' as never,
      profiles,
      new Map(),
      new Map(),
      null,
    );
  }

  function textOf(
    step: ReturnType<typeof readActivityStepRecords>[number],
  ): string {
    return step.descriptionParts
      .map((part) => ('text' in part ? part.text : ''))
      .join(' | ');
  }

  it('shows who filed it when that is not the applicant', () => {
    const [started] = startedSteps('assistant');

    expect(started.title).toBe('案件已發起');
    expect(textOf(started)).toContain('由 王助理 代 陳申請 送出');
  });

  it.each([
    ['the applicant submitted it themselves', 'applicant'],
    ['no submitter was recorded', null],
  ])('adds nothing when %s', (_label, submittedByMemberId) => {
    const [started] = startedSteps(submittedByMemberId);

    expect(textOf(started)).not.toContain('代');
  });
});

describe('readMemberDisplayText', (): void => {
  const profile = (email: string): MemberProfileRecord =>
    ({
      customFieldsJson: '{}',
      email,
      memberId: 'member-1',
      name: '王小明',
    }) as MemberProfileRecord;

  it('shows the name with the e-mail in fullwidth parentheses', (): void => {
    expect(
      readMemberDisplayText(
        'member-1',
        new Map([['member-1', profile('ming@example.com')]]),
      ),
    ).toBe('王小明（ming@example.com）');
  });

  it('drops the empty parentheses when the member has no e-mail', (): void => {
    expect(
      readMemberDisplayText('member-1', new Map([['member-1', profile('')]])),
    ).toBe('王小明');
    expect(
      readMemberDisplayText(
        'member-1',
        new Map([['member-1', profile('  ')]]),
      ),
    ).toBe('王小明');
  });
});

describe('administrator reassignment in the timeline', (): void => {
  it('puts a TASK_REASSIGNED entry on the user timeline', (): void => {
    expect(
      isUserMeaningfulActivity({
        actorMemberId: 'admin-001',
        createdAt: '2026-10-15T10:00:00.000Z',
        eventType: 'TASK_REASSIGNED',
        id: 'log-reassigned',
        instanceId: 'instance-1',
        nodeId: 'task_finance',
        payloadJson: '{}',
        taskId: 'task-1',
      } as unknown as ActivityLogRecord),
    ).toBe(true);
  });

  const profiles = new Map<string, MemberProfileRecord>([
    [
      'member-left',
      {
        email: '',
        memberId: 'member-left',
        name: '王小明',
      } as MemberProfileRecord,
    ],
    [
      'member-new',
      {
        email: '',
        memberId: 'member-new',
        name: '李大華',
      } as MemberProfileRecord,
    ],
    [
      'member-blank',
      {
        email: '',
        memberId: 'member-blank',
        name: '',
      } as MemberProfileRecord,
    ],
  ]);

  function reassignedParts(
    payload: Readonly<Record<string, unknown>>,
  ): readonly ReturnType<typeof readActivityDetailParts>[number][] {
    return readActivityDetailParts(
      {
        ...createDecisionActivityLog(),
        actorMemberId: 'admin-001',
        eventType: 'TASK_REASSIGNED',
        payloadJson: JSON.stringify(payload),
      } as ActivityLogRecord,
      payload,
      null,
      new Map(),
      new Map(),
      null,
      profiles,
    );
  }

  it('says whose task it was, who it moved to and why', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-left',
        reason: '原簽核人已離職',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：王小明 → 改派給：李大華 · 原因：原簽核人已離職',
      type: 'text',
    });
  });

  it('keeps the original approver visible by id when their profile is gone', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-gone',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：member-gone → 改派給：李大華',
      type: 'text',
    });
  });

  it('adds no reassignment text when the payload names nobody', (): void => {
    expect(
      reassignedParts({}).filter(
        (part): boolean => part.type === 'text' && part.text.includes('改派'),
      ),
    ).toHaveLength(0);
  });

  it('says a group seat moved, not that the original approver did', (): void => {
    expect(
      reassignedParts({
        assigneeChanged: false,
        fromMemberId: 'member-left',
        reason: '原簽核人已離職',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原座位：王小明 → 改派給：李大華 · 原因：原簽核人已離職',
      type: 'text',
    });
  });

  it('keeps 原簽核人 when the assignee itself changed', (): void => {
    expect(
      reassignedParts({
        assigneeChanged: true,
        fromMemberId: 'member-left',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：王小明 → 改派給：李大華',
      type: 'text',
    });
  });

  it('leaves out the original side when the payload has no fromMemberId', (): void => {
    expect(
      reassignedParts({
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '改派給：李大華',
      type: 'text',
    });
  });

  it('leaves out the target side when the payload has no toMemberId', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-left',
      }),
    ).toContainEqual({
      text: '原簽核人：王小明',
      type: 'text',
    });
  });

  it('keeps 原簽核人 on a payload from before assigneeChanged existed', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-left',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：王小明 → 改派給：李大華',
      type: 'text',
    });
  });

  it('drops a reason made only of whitespace', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-left',
        reason: '   ',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：王小明 → 改派給：李大華',
      type: 'text',
    });
  });

  it('shows the id on the timeline when a member has a blank name and no e-mail', (): void => {
    expect(
      reassignedParts({
        fromMemberId: 'member-blank',
        toMemberId: 'member-new',
      }),
    ).toContainEqual({
      text: '原簽核人：member-blank → 改派給：李大華',
      type: 'text',
    });
  });

  it('shows the id when a member name is only whitespace', (): void => {
    const spaced = new Map([
      [
        'member-spaced',
        {
          email: '',
          memberId: 'member-spaced',
          name: '   ',
        } as MemberProfileRecord,
      ],
    ]);

    expect(readMemberDisplayText('member-spaced', spaced)).toBe(
      'member-spaced',
    );
  });

  it('keeps the e-mail beside the id when the name is blank', (): void => {
    const withEmail = new Map([
      [
        'member-mail',
        {
          email: 'a@example.com',
          memberId: 'member-mail',
          name: '',
        } as MemberProfileRecord,
      ],
    ]);

    expect(readMemberDisplayText('member-mail', withEmail)).toBe(
      'member-mail（a@example.com）',
    );
  });

  function pendingTask(overrides: Partial<TaskRecord>): TaskRecord {
    return {
      assigneeMemberId: 'member-new',
      candidateMemberIds: ['member-new'],
      createdAt: '2026-10-15T10:00:00.000Z',
      delegationChainJson: JSON.stringify([
        {
          from: 'member-left',
          reason: 'ADMIN_REASSIGN',
          ruleId: null,
          to: 'member-new',
        },
      ]),
      id: 'task-1',
      nodeId: 'task_finance',
      originalAssigneeMemberId: 'member-left',
      status: 'PENDING',
      ...overrides,
    } as TaskRecord;
  }

  const runningState: ApprovalInstanceRecord['state'] = 'RUNNING';

  function pendingStep(
    task: TaskRecord,
  ): ReturnType<typeof readActivityStepRecords>[number] | undefined {
    return readActivityStepRecords(
      [],
      [task],
      [],
      null,
      runningState,
      profiles,
      new Map(),
      new Map(),
      null,
    ).find((step) => step.id === `pending-task-${task.id}`);
  }

  it('names the original approver on a waiting task that was moved', (): void => {
    expect(pendingStep(pendingTask({}))?.descriptionParts).toContainEqual({
      email: '',
      label: '王小明',
      memberId: 'member-left',
      prefix: '原簽核人',
      type: 'member',
    });
  });

  it('does not name an original approver on a candidate pool with no assignee', (): void => {
    expect(
      pendingStep(
        pendingTask({
          assigneeMemberId: null,
          candidateMemberIds: ['member-new'],
        }),
      )?.descriptionParts.filter(
        (part): boolean => part.type === 'member' && part.prefix === '原簽核人',
      ),
    ).toHaveLength(0);
  });

  it('falls back to the id when the original approver has a blank name', (): void => {
    expect(
      pendingStep(
        pendingTask({ originalAssigneeMemberId: 'member-blank' }),
      )?.descriptionParts,
    ).toContainEqual({
      email: '',
      label: 'member-blank',
      memberId: 'member-blank',
      prefix: '原簽核人',
      type: 'member',
    });
  });

  it('shows the id in the task section when the original approver has a blank name', (): void => {
    expect(
      readTaskAssigneeLabel(
        pendingTask({ originalAssigneeMemberId: 'member-blank' }),
        profiles,
      ),
    ).toBe('李大華（原：member-blank）');
  });

  it('names the original approver in the task section', (): void => {
    expect(readTaskAssigneeLabel(pendingTask({}), profiles)).toBe(
      '李大華（原：王小明）',
    );
  });

  it('shows only the assignee when there is a delegation chain but no original approver', (): void => {
    expect(
      readTaskAssigneeLabel(
        pendingTask({ originalAssigneeMemberId: null }),
        profiles,
      ),
    ).toBe('李大華');
  });

  it.each([
    ['nothing moved it', { delegationChainJson: '[]' }],
    [
      'it never left its first approver',
      { originalAssigneeMemberId: 'member-new' },
    ],
  ])('does not add an original approver when %s', (_label, overrides): void => {
    expect(
      pendingStep(pendingTask(overrides))?.descriptionParts.filter(
        (part): boolean => part.type === 'member' && part.prefix === '原簽核人',
      ),
    ).toHaveLength(0);
  });
});

describe('how an instance ended', (): void => {
  const endNode = {
    data: { endState: 'APPROVED', label: '結束' },
    id: 'end',
    position: { x: 0, y: 0 },
    type: 'endEvent',
  } as Parameters<typeof readNodeRuntimeState>[0];
  const endLabel = (instanceState: string): string =>
    readNodeRuntimeState(endNode, [], [], instanceState).statusLabel;
  const instanceLog = (eventType: string): ActivityLogRecord =>
    ({
      actorMemberId: null,
      createdAt: '2026-10-15T08:00:00.000Z',
      eventType,
      id: 'activity-end',
      instanceId: 'instance-1',
      nodeId: null,
      payloadJson: '{}',
      taskId: null,
    }) as unknown as ActivityLogRecord;

  it('names the outcome on the end node', (): void => {
    // Every state but RUNNING used to read 已完成 here.
    expect(endLabel('APPROVED')).toBe('已完成');
    expect(endLabel('REJECTED')).toBe('已拒絕');
    expect(endLabel('CANCELLED')).toBe('已取消');
    expect(endLabel('EXPIRED')).toBe('已逾期終止');
  });

  it('leaves the end node unreached while the case is still open', (): void => {
    expect(endLabel('RUNNING')).toBe('未抵達');
    expect(endLabel('RETURNED')).toBe('未抵達');
  });

  it('shows a cancellation and an SLA expiry in the timeline', (): void => {
    expect(isUserMeaningfulActivity(instanceLog('INSTANCE_CANCELLED'))).toBe(
      true,
    );
    expect(isUserMeaningfulActivity(instanceLog('INSTANCE_EXPIRED'))).toBe(true);
    expect(readActivityEventLabel('INSTANCE_CANCELLED', {})).toBe('案件已取消');
    expect(readActivityEventLabel('INSTANCE_EXPIRED', {})).toBe(
      '案件逾期，已由系統終止',
    );
    expect(isActivityError(instanceLog('INSTANCE_EXPIRED'), {})).toBe(true);
  });
});

describe('applicant resubmission in the timeline', () => {
  const resubmitLog = (
    payload: Readonly<Record<string, unknown>>,
  ): ActivityLogRecord =>
    ({
      actorMemberId: 'member-applicant',
      createdAt: '2026-10-27T08:00:00.000Z',
      eventType: 'INSTANCE_RESUBMITTED',
      id: 'activity-resubmit',
      instanceId: 'instance-1',
      nodeId: null,
      payloadJson: JSON.stringify(payload),
      taskId: null,
    }) as unknown as ActivityLogRecord;
  const parts = (
    payload: Readonly<Record<string, unknown>>,
  ): readonly ReturnType<typeof readActivityDetailParts>[number][] =>
    readActivityDetailParts(
      resubmitLog(payload),
      payload,
      null,
      new Map(),
      new Map(),
      null,
      new Map(),
    );

  it('shows the resubmission as its own step', () => {
    expect(isUserMeaningfulActivity(resubmitLog({}))).toBe(true);
    expect(readActivityEventLabel('INSTANCE_RESUBMITTED', {})).toBe(
      '申請人重新送出',
    );
    expect(isActivityError(resubmitLog({}), {})).toBe(false);
  });

  it('shows the comment the applicant wrote', () => {
    expect(
      parts({ comment: '已補上報價單', resubmitStrategy: 'RESTART' }),
    ).toEqual([
      {
        label: '簽核意見',
        text: '已補上報價單',
        tone: 'neutral',
        type: 'comment',
      },
    ]);
  });

  // Resubmissions logged before the comment existed carry only the strategy.
  it('shows nothing extra when there is no comment', () => {
    expect(parts({ resubmitStrategy: 'RESTART' })).toEqual([]);
    expect(parts({ comment: null, resubmitStrategy: 'RESTART' })).toEqual([]);
  });
});

describe('readReturnTargetOptions', (): void => {
  // start → 主管簽核 → 條件分流 → 財務簽核 → 總經理簽核 → end
  function createWorkflow(): WorkflowDefinition {
    const fallback = readFallbackWorkflowDefinition();
    const edge = (source: string, target: string) => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep' as const,
    });
    const userTask = (index: number, id: string, label: string) => {
      const node = createWorkflowNode('userTask', index);

      return node.type === 'userTask'
        ? {
            ...node,
            data: {
              ...node.data,
              label,
              returnBehavior: {
                ...node.data.returnBehavior,
                allowedTargets: 'ANY' as const,
              },
            },
            id,
          }
        : node;
    };

    return {
      ...fallback,
      edges: [
        edge('start', 'manager'),
        edge('manager', 'gateway'),
        edge('gateway', 'finance'),
        edge('finance', 'ceo'),
        edge('ceo', 'end'),
      ],
      nodes: [
        ...fallback.nodes,
        userTask(1, 'manager', '主管簽核'),
        { ...createWorkflowNode('exclusiveGateway', 2), id: 'gateway' },
        userTask(3, 'finance', '財務簽核'),
        userTask(4, 'ceo', '總經理簽核'),
      ],
    } as WorkflowDefinition;
  }

  it('offers the applicant and the earlier stages when the approver picks the target', (): void => {
    const workflow = createWorkflow();
    const finance = workflow.nodes.find((node) => node.id === 'finance');

    expect(
      finance ? readReturnTargetOptions(workflow, finance).map((option) => option.id) : null,
    ).toEqual(['start', 'manager']);
  });

  describe('returning to the last stage a person approved (returnToLastApprovedStage)', (): void => {
    // The same graph, but 財務簽核 returns to PREVIOUS with the flag on. The
    // template's previous node of finance is the gateway; plain PREVIOUS would
    // offer that.
    function withFlag(
      workflow: WorkflowDefinition,
      returnToLastApprovedStage: boolean,
    ): WorkflowDefinition {
      return {
        ...workflow,
        nodes: workflow.nodes.map((node) =>
          node.id === 'finance' && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  returnBehavior: {
                    ...node.data.returnBehavior,
                    allowedTargets: 'PREVIOUS' as const,
                    returnToLastApprovedStage,
                  },
                },
              }
            : node,
        ),
      };
    }
    const decided = (
      index: number,
      nodeId: string,
      payload: Readonly<Record<string, unknown>>,
    ): ActivityLogRecord =>
      ({
        actorMemberId: 'member-a',
        createdAt: `2026-12-01T0${index}:00:00.000Z`,
        eventType: 'TASK_DECIDED',
        id: `activity-${index}`,
        instanceId: 'instance-1',
        nodeId,
        payloadJson: JSON.stringify(payload),
        taskId: `task-${index}`,
      }) as unknown as ActivityLogRecord;
    const optionIds = (
      workflow: WorkflowDefinition,
      logs?: readonly ActivityLogRecord[],
    ): readonly string[] | null => {
      const finance = workflow.nodes.find((node) => node.id === 'finance');

      return finance
        ? readReturnTargetOptions(workflow, finance, logs).map(
            (option) => option.id,
          )
        : null;
    };

    it('offers the stage a person approved last as the only option', (): void => {
      expect(
        optionIds(withFlag(createWorkflow(), true), [
          decided(1, 'manager', { action: 'APPROVED' }),
        ]),
      ).toEqual(['manager']);
    });

    it('does not count an automatic approval, nor a decision that is not an approval', (): void => {
      const created = (
        index: number,
        taskIndex: number,
        tokenId: string,
      ): ActivityLogRecord => ({
        ...decided(index, 'manager', { tokenId }),
        eventType: 'TASK_CREATED',
        taskId: `task-${taskIndex}`,
      });

      // A co-signer approved, then another's SLA approved in the same round:
      // the person's approval stands.
      expect(
        optionIds(withFlag(createWorkflow(), true), [
          created(4, 1, 'token-1'),
          created(5, 2, 'token-1'),
          decided(1, 'manager', { action: 'APPROVED' }),
          decided(2, 'manager', {
            action: 'APPROVED',
            automatic: 'SLA_AUTO_APPROVE',
          }),
          decided(3, 'manager', { action: 'TRANSFERRED' }),
        ]),
      ).toEqual(['manager']);
      // The automatic approval closed a later round: the older signature
      // does not stand in for it.
      expect(
        optionIds(withFlag(createWorkflow(), true), [
          created(4, 1, 'token-1'),
          decided(1, 'manager', { action: 'APPROVED' }),
          created(5, 2, 'token-2'),
          decided(2, 'manager', {
            action: 'APPROVED',
            automatic: 'SLA_AUTO_APPROVE',
          }),
        ]),
      ).toEqual(['start']);
      expect(
        optionIds(withFlag(createWorkflow(), true), [
          decided(1, 'manager', {
            action: 'APPROVED',
            automatic: 'SLA_AUTO_APPROVE',
          }),
        ]),
      ).toEqual(['start']);
    });

    it('applies the same rule as the engine to a recall, a skip and a restart', (): void => {
      const event = (
        index: number,
        eventType: string,
        nodeId: string | null,
        payload: Readonly<Record<string, unknown>>,
      ): ActivityLogRecord => ({
        ...decided(index, nodeId ?? '', payload),
        eventType,
        nodeId,
      });
      const workflow = withFlag(createWorkflow(), true);

      // manager approved, then took the approval back.
      expect(
        optionIds(workflow, [
          decided(1, 'manager', { action: 'APPROVED', decisionId: 'd1' }),
          event(2, 'TASK_RECALLED', 'manager', { decisionId: 'd1' }),
        ]),
      ).toEqual(['start']);
      // manager approved, then the case skipped that stage.
      expect(
        optionIds(workflow, [
          decided(1, 'manager', { action: 'APPROVED', decisionId: 'd1' }),
          event(2, 'TOKEN_ADVANCED', 'manager', {
            skippedByEntryCondition: true,
          }),
        ]),
      ).toEqual(['start']);
      // manager approved, then the case restarted.
      expect(
        optionIds(workflow, [
          decided(1, 'manager', { action: 'APPROVED', decisionId: 'd1' }),
          event(2, 'INSTANCE_RESUBMITTED', null, {
            resubmitStrategy: 'RESTART',
          }),
        ]),
      ).toEqual(['start']);
      expect(
        optionIds(workflow, [
          decided(1, 'manager', { action: 'APPROVED', decisionId: 'd1' }),
          event(2, 'INSTANCE_RESUBMITTED', null, {
            resubmitStrategy: 'FROM_RETURN_POINT',
          }),
        ]),
      ).toEqual(['manager']);
    });

    it('offers the applicant when nobody approved before', (): void => {
      expect(optionIds(withFlag(createWorkflow(), true), [])).toEqual([
        'start',
      ]);
    });

    it('skips an activity log whose payload does not parse', (): void => {
      const broken = {
        ...decided(2, 'manager', { action: 'APPROVED' }),
        payloadJson: '{not json',
      } as unknown as ActivityLogRecord;

      expect(
        optionIds(withFlag(createWorkflow(), true), [
          broken,
          decided(1, 'manager', { action: 'APPROVED' }),
        ]),
      ).toEqual(['manager']);
      expect(optionIds(withFlag(createWorkflow(), true), [broken])).toEqual([
        'start',
      ]);
    });

    it('shows the system decision, naming no node, without activity logs', (): void => {
      const finance = withFlag(createWorkflow(), true).nodes.find(
        (node) => node.id === 'finance',
      );

      expect(optionIds(withFlag(createWorkflow(), true))).toEqual([
        SYSTEM_DECIDED_RETURN_TARGET_ID,
      ]);
      expect(
        finance
          ? readReturnTargetOptions(
              withFlag(createWorkflow(), true),
              finance,
            )[0].name
          : null,
      ).toBe('系統判定：前面最近一位同意的關卡');
    });

    it('knows which nodes the engine picks the return target for', (): void => {
      const workflow = withFlag(createWorkflow(), true);
      const node = (
        id: string,
        source: WorkflowDefinition,
      ): WorkflowNode | undefined =>
        source.nodes.find((candidate) => candidate.id === id);
      const finance = node('finance', workflow);
      const plain = node('finance', withFlag(createWorkflow(), false));

      expect(finance && isLastApprovedReturnNode(finance)).toBe(true);
      expect(plain && isLastApprovedReturnNode(plain)).toBe(false);
    });

    it('keeps the template previous node when the flag is off, whatever the logs say', (): void => {
      expect(
        optionIds(withFlag(createWorkflow(), false), [
          decided(1, 'manager', { action: 'APPROVED' }),
        ]),
      ).toEqual(['gateway']);
    });
  });
});

describe('decision comments on a task several members signed', (): void => {
  const DECISION_ACTOR_IDS = ['member-a', 'member-b', 'member-c'];

  function createChainLog(
    index: number,
    taskId: string,
    payload: Readonly<Record<string, unknown>>,
  ): ActivityLogRecord {
    return {
      actorMemberId: DECISION_ACTOR_IDS[index],
      createdAt: `2026-10-30T01:0${index}:00.000Z`,
      eventType: 'TASK_DECIDED',
      id: `activity-${index}`,
      instanceId: 'instance-1',
      nodeId: 'userTask_1',
      payloadJson: JSON.stringify(payload),
      taskId,
    } as unknown as ActivityLogRecord;
  }

  function createChainDecision(
    index: number,
    taskId: string,
    comment: string | null,
  ): TaskDecisionRecord {
    return {
      action: 'APPROVED',
      comment,
      decidedAt: `2026-10-30T01:0${index}:00.000Z`,
      decidedByMemberId: DECISION_ACTOR_IDS[index],
      id: `decision-${index}`,
      returnToNodeId: null,
      signatureId: null,
      taskId,
      transferToMemberId: null,
    } as unknown as TaskDecisionRecord;
  }

  function readParts(
    log: ActivityLogRecord,
    payload: Readonly<Record<string, unknown>>,
    decisions: readonly TaskDecisionRecord[],
  ): readonly ReturnType<typeof readActivityDetailParts>[number][] {
    return readActivityDetailParts(
      log,
      payload,
      null,
      readLatestTaskDecisionsByTaskId(decisions),
      new Map(),
      null,
      new Map(),
    );
  }

  function readComment(
    log: ActivityLogRecord,
    payload: Readonly<Record<string, unknown>>,
    decisions: readonly TaskDecisionRecord[],
  ): string | null {
    const comment = readParts(log, payload, decisions).find(
      (part): boolean => part.type === 'comment',
    );

    return comment?.type === 'comment' ? comment.text : null;
  }

  function readChainComments(
    comments: readonly (string | null)[],
    readTaskId: (index: number) => string,
  ): readonly (string | null)[] {
    const decisions = comments.map((comment, index): TaskDecisionRecord =>
      createChainDecision(index, readTaskId(index), comment),
    );

    return comments.map((comment, index): string | null => {
      const payload = {
        action: 'APPROVED',
        comment,
        decisionId: `decision-${index}`,
      };

      return readComment(
        createChainLog(index, readTaskId(index), payload),
        payload,
        decisions,
      );
    });
  }

  const chains: readonly (readonly [string, readonly (string | null)[]])[] = [
    ['the first signer wrote nothing', [null, '經理意見', '協理意見']],
    ['the middle signer wrote nothing', ['課長意見', null, '協理意見']],
    ['only the middle signer wrote', [null, '經理意見', null]],
    ['only the first signer wrote', ['課長意見', null, null]],
    ['everyone wrote', ['課長意見', '經理意見', '協理意見']],
  ];

  it.each(chains)(
    'keeps each signer to their own comment on a shared task when %s',
    (_name, comments): void => {
      // A SEQUENTIAL node is one task for the whole chain, and the timeline's
      // decisions are keyed by task, so that map only holds the last signer.
      expect(readChainComments(comments, (): string => 'task-shared')).toEqual(
        comments,
      );
    },
  );

  it.each(chains)(
    'keeps each signer to their own comment on separate tasks when %s',
    (_name, comments): void => {
      expect(
        readChainComments(comments, (index): string => `task-${index}`),
      ).toEqual(comments);
    },
  );

  describe('borrowing the decision for fields the log left out', (): void => {
    // The last signer transferred the task, so every field the timeline can
    // borrow is set on the decision the map holds.
    const lastDecision = {
      ...createChainDecision(2, 'task-shared', '轉給副理'),
      action: 'TRANSFERRED',
      signatureId: 'signature-c',
      transferToMemberId: 'member-deputy',
    } as unknown as TaskDecisionRecord;

    function readBorrowedText(
      actorIndex: number,
      payload: Readonly<Record<string, unknown>>,
    ): string {
      return readParts(
        createChainLog(actorIndex, 'task-shared', payload),
        payload,
        [createChainDecision(0, 'task-shared', null), lastDecision],
      )
        .map((part): string =>
          part.type === 'comment'
            ? `${part.label}：${part.text}`
            : part.type === 'text'
              ? part.text
              : `${part.prefix}${part.label}`,
        )
        .join(' | ');
    }

    function readSignedParts(
      actorIndex: number,
      payload: Readonly<Record<string, unknown>>,
    ): readonly ReturnType<typeof readActivityDetailParts>[number][] {
      return readActivityDetailParts(
        createChainLog(actorIndex, 'task-shared', payload),
        payload,
        null,
        readLatestTaskDecisionsByTaskId([lastDecision]),
        new Map([
          ['signature-c', { signedPayloadHash: 'abcdef0123456789' } as never],
        ]),
        null,
        new Map(),
      );
    }

    it('borrows every field from the decision the log names', (): void => {
      expect(readBorrowedText(2, { decisionId: 'decision-2' })).toBe(
        '決議：轉派 | 轉派給：member-deputy | 轉派說明：轉給副理',
      );
      expect(readSignedParts(2, { decisionId: 'decision-2' })).toContainEqual(
        expect.objectContaining({ text: expect.stringContaining('簽章') }),
      );
    });

    it('borrows nothing from a decision the log does not name', (): void => {
      expect(readBorrowedText(0, { decisionId: 'decision-0' })).toBe('');
      expect(readSignedParts(0, { decisionId: 'decision-0' })).toEqual([]);
    });

    it('borrows from the same member when the log names no decision', (): void => {
      // The rows reset-demo-data seeds carry no decisionId.
      expect(readBorrowedText(2, {})).toBe(
        '決議：轉派 | 轉派給：member-deputy | 轉派說明：轉給副理',
      );
      expect(readSignedParts(2, {})).toContainEqual(
        expect.objectContaining({ text: expect.stringContaining('簽章') }),
      );
    });

    it('borrows nothing from another member when the log names no decision', (): void => {
      expect(readBorrowedText(0, {})).toBe('');
      expect(readSignedParts(0, {})).toEqual([]);
    });
  });

  describe('with every decision on the instance', (): void => {
    function readWithList(
      log: ActivityLogRecord,
      payload: Readonly<Record<string, unknown>>,
      decisions: readonly TaskDecisionRecord[],
    ): string {
      return readActivityDetailParts(
        log,
        payload,
        null,
        readLatestTaskDecisionsByTaskId(decisions),
        new Map(),
        null,
        new Map(),
        null,
        decisions,
      )
        .map((part): string =>
          part.type === 'comment'
            ? `${part.label}：${part.text}`
            : part.type === 'text'
              ? part.text
              : `${part.prefix}${part.label}`,
        )
        .join(' | ');
    }

    const decisions = [
      createChainDecision(0, 'task-shared', '課長意見'),
      createChainDecision(1, 'task-shared', '經理意見'),
      {
        ...createChainDecision(2, 'task-shared', '退回重填'),
        action: 'REJECTED',
      } as unknown as TaskDecisionRecord,
    ];

    it('gives an earlier signer their own decision, not the newest', (): void => {
      expect(
        readWithList(
          createChainLog(0, 'task-shared', { decisionId: 'decision-0' }),
          { decisionId: 'decision-0' },
          decisions,
        ),
      ).toBe('決議：同意 | 同意說明：課長意見');
    });

    it('gives an earlier signer their own decision when the log names none', (): void => {
      expect(
        readWithList(createChainLog(1, 'task-shared', {}), {}, decisions),
      ).toBe('決議：同意 | 同意說明：經理意見');
    });

    it('matches a member with two decisions on the log made at the time', (): void => {
      // A seat transferred away and back leaves one member two decisions.
      const twice = [
        {
          ...createChainDecision(0, 'task-shared', '先轉出'),
          action: 'TRANSFERRED',
          transferToMemberId: 'member-b',
        } as unknown as TaskDecisionRecord,
        {
          ...createChainDecision(2, 'task-shared', '收回後同意'),
          decidedByMemberId: DECISION_ACTOR_IDS[0],
        } as unknown as TaskDecisionRecord,
      ];

      expect(
        readWithList(createChainLog(0, 'task-shared', {}), {}, twice),
      ).toBe('決議：轉派 | 轉派給：member-b | 轉派說明：先轉出');
      expect(
        readWithList(
          {
            ...createChainLog(0, 'task-shared', {}),
            createdAt: '2026-10-30T01:02:00.000Z',
          },
          {},
          twice,
        ),
      ).toBe('決議：同意 | 同意說明：收回後同意');
    });

    it('looks only at the decisions of the log\'s own task', (): void => {
      // Same member on two tasks; the other task's decision is closer in time.
      const own = createChainDecision(0, 'task-1', '自己 task 的意見');
      const other = {
        ...createChainDecision(0, 'task-2', '別的 task 的意見'),
        decidedAt: '2026-10-30T01:05:00.000Z',
        id: 'decision-other',
      } as unknown as TaskDecisionRecord;
      const log = {
        ...createChainLog(0, 'task-1', {}),
        createdAt: '2026-10-30T01:05:00.000Z',
      };
      const [step] = readActivityStepRecords(
        [log],
        [],
        [],
        null,
        'IN_PROGRESS' as never,
        new Map(),
        readLatestTaskDecisionsByTaskId([own, other]),
        new Map(),
        null,
        null,
        [own, other],
      );

      expect(step?.descriptionParts).toContainEqual(
        expect.objectContaining({ text: '自己 task 的意見' }),
      );
      expect(step?.descriptionParts).not.toContainEqual(
        expect.objectContaining({ text: '別的 task 的意見' }),
      );
    });
  });
});

describe('stuck approval and administrator cancellation in the timeline', (): void => {
  const log = (eventType: string): ActivityLogRecord =>
    ({
      actorMemberId: 'member-001',
      createdAt: '2026-11-12T08:00:00.000Z',
      eventType,
      id: `activity-${eventType}`,
      instanceId: 'instance-1',
      nodeId: null,
      payloadJson: '{}',
      taskId: null,
    }) as unknown as ActivityLogRecord;

  it('puts a failed move to the next stage on the timeline with its reason', (): void => {
    expect(isUserMeaningfulActivity(log('ADVANCE_FAILED'))).toBe(true);
    expect(
      readActivityEventLabel('ADVANCE_FAILED', {
        automatic: null,
        message: '找不到下一關的簽核人',
      }),
    ).toBe('往下一關失敗：找不到下一關的簽核人');
  });

  it('says the system failed when the timeout auto-approval was the one that failed', (): void => {
    expect(
      readActivityEventLabel('ADVANCE_FAILED', {
        automatic: 'SLA_AUTO_APPROVE',
        message: '找不到下一關的簽核人',
      }),
    ).toBe('系統逾時自動同意失敗：找不到下一關的簽核人');
  });

  it('labels an administrator cancellation with the reason', (): void => {
    expect(
      readActivityEventLabel('INSTANCE_CANCELLED', {
        cancelledByAdministrator: true,
        comment: '申請人已離職',
      }),
    ).toBe('管理員撤銷：申請人已離職');
  });

  it('keeps the applicant own cancellation label unchanged', (): void => {
    expect(readActivityEventLabel('INSTANCE_CANCELLED', {})).toBe('案件已取消');
    expect(
      readActivityEventLabel('INSTANCE_CANCELLED', { comment: '填錯了' }),
    ).toBe('案件已取消');
  });
});

describe('a signer recall in the timeline', () => {
  const recallLog = (
    payload: Readonly<Record<string, unknown>>,
  ): ActivityLogRecord =>
    ({
      actorMemberId: 'member-signer',
      createdAt: '2026-11-24T08:00:00.000Z',
      eventType: 'TASK_RECALLED',
      id: 'activity-recall',
      instanceId: 'instance-1',
      nodeId: 'task_manager',
      payloadJson: JSON.stringify(payload),
      taskId: 'task-1',
    }) as unknown as ActivityLogRecord;
  const parts = (
    payload: Readonly<Record<string, unknown>>,
  ): readonly ReturnType<typeof readActivityDetailParts>[number][] =>
    readActivityDetailParts(
      recallLog(payload),
      payload,
      null,
      new Map(),
      new Map(),
      null,
      new Map(),
    );

  it('shows the recall as its own step', (): void => {
    expect(isUserMeaningfulActivity(recallLog({}))).toBe(true);
    expect(readActivityEventLabel('TASK_RECALLED', {})).toBe('簽核者取回重辦');
    expect(isActivityError(recallLog({}), {})).toBe(false);
  });

  it('shows the reason the signer wrote under the recall reason label', (): void => {
    expect(parts({ comment: '附件放錯了' })).toEqual([
      {
        label: '取回原因',
        text: '附件放錯了',
        tone: 'neutral',
        type: 'comment',
      },
    ]);
  });

  // A recall without a reason logs `comment: null`.
  it('shows nothing extra when there is no reason', (): void => {
    expect(parts({ comment: null })).toEqual([]);
    expect(parts({})).toEqual([]);
  });
});

describe('stages skipped for the people picked in the form', (): void => {
  function log(
    id: string,
    eventType: string,
    payload: Readonly<Record<string, unknown>>,
    nodeId: string | null = 'manager',
  ): ActivityLogRecord {
    return {
      actorMemberId: null,
      createdAt: '2026-01-05T03:00:00.000Z',
      eventType,
      id,
      nodeId,
      payloadJson: JSON.stringify(payload),
      taskId: null,
    } as unknown as ActivityLogRecord;
  }

  const skip = log('skip', 'TOKEN_ADVANCED', { skippedByFormMembers: true });
  const node = {
    data: { label: '原部門主管' },
    id: 'manager',
    type: 'userTask',
  } as unknown as Parameters<typeof readNodeRuntimeState>[0];

  it('puts the reason on the timeline', (): void => {
    const steps = readActivityStepRecords(
      [skip],
      [],
      [],
      null,
      'APPROVED',
      new Map(),
      new Map(),
      new Map(),
      null,
    );

    expect(steps.map((step) => step.title)).toEqual(['已略過此關']);
    expect(JSON.stringify(steps[0].descriptionParts)).toContain(
      '原因：簽核人為表單中的人員',
    );
  });

  it('marks the node as skipped on the canvas', (): void => {
    expect(
      readNodeRuntimeState(
        node,
        [],
        [],
        'APPROVED',
        readFormMemberSkippedNodeIds([skip]),
      ),
    ).toEqual({
      secondaryLabel: '簽核人為表單中的人員',
      statusLabel: '已略過',
      tone: 'completed',
    });
  });

  it('forgets the skip once the stage gets a task or the case restarts', (): void => {
    expect([
      ...readFormMemberSkippedNodeIds([
        skip,
        log('created', 'TASK_CREATED', {}),
      ]),
    ]).toEqual([]);
    expect([
      ...readFormMemberSkippedNodeIds([
        skip,
        log(
          'again',
          'INSTANCE_RESUBMITTED',
          { resubmitStrategy: 'RESTART' },
          null,
        ),
      ]),
    ]).toEqual([]);
    expect([
      ...readFormMemberSkippedNodeIds([
        skip,
        log('other', 'TOKEN_ADVANCED', { skippedByEntryCondition: true }),
      ]),
    ]).toEqual([]);
  });

  it('keeps other advances off the timeline', (): void => {
    const other = log('other', 'TOKEN_ADVANCED', {
      skippedByEntryCondition: true,
    });

    expect(isUserMeaningfulActivity(other)).toBe(false);
  });
});

describe('a stage moved to a peer stage in the timeline', (): void => {
  const moved = {
    ...createDecisionActivityLog(),
    actorMemberId: 'member-a',
    eventType: 'TASK_STAGE_MOVED',
    nodeId: 'a2',
  };
  const partsOf = (
    workflow: WorkflowDefinition | null,
  ): ReturnType<typeof readActivityDetailParts> =>
    readActivityDetailParts(
      moved,
      { reason: ' 案件屬於乙區 ', toNodeId: 'b2' },
      workflow,
      new Map(),
      new Map(),
      null,
      new Map(),
    );

  it('is shown, with the stage it went to and why', (): void => {
    expect(isUserMeaningfulActivity(moved)).toBe(true);
    expect(
      partsOf({
        edges: [],
        nodes: [{ data: { label: '乙區審核' }, id: 'b2' }],
      } as unknown as WorkflowDefinition),
    ).toEqual([
      expect.objectContaining({
        text: '移轉到：乙區審核；原因：案件屬於乙區',
      }),
    ]);
  });

  it('names the stage by its id when the definition is not at hand', (): void => {
    expect(partsOf(null)).toEqual([
      expect.objectContaining({ text: '移轉到：b2；原因：案件屬於乙區' }),
    ]);
  });
});
