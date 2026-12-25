import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UnknownElementException } from '@nestjs/core/errors/exceptions/unknown-element.exception.js';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { BPMAuthContext } from '../bpm-auth';
import { Repository } from 'typeorm';
import { IdentityService } from '../identity/identity.service';
import { MemberMetadataCacheEntity } from '../identity/member-metadata-cache.entity';
import { stubMemberCacheWrites } from '../testing/member-cache-writes.jest';
import {
  AdhocTargetCandidateListObject,
  AdhocTargetPositionOptionObject,
} from './adhoc-target-candidate.object';
import { WorkflowEngineQueries } from './workflow-engine.queries';
import { StuckApprovalInstanceKindEnum } from './workflow-engine.enums';
import {
  ADHOC_TARGET_CANDIDATE_LIMIT,
  AdhocTargetMemberRecord,
  InactiveMemberOpenTasksRecord,
  StuckApprovalInstanceRecord,
  WorkflowEngineService,
} from './workflow-engine.service';

describe('WorkflowEngineQueries.inactiveMembersWithOpenTasks', () => {
  it('lets the engine ask the identity service which holders are deactivated', async (): Promise<void> => {
    const inactive: MemberMetadata = {
      customFields: {},
      email: 'gone@example.internal',
      memberId: 'member-gone',
      name: '離職者',
    };
    const resolveInactiveMembers = jest.fn(
      (): Promise<readonly MemberMetadata[]> => Promise.resolve([inactive]),
    );
    const moduleRefGet = jest.fn(
      (): Pick<IdentityService, 'resolveInactiveMembers'> => ({
        resolveInactiveMembers,
      }),
    );
    const listInactiveMembersWithOpenTasks = jest.fn(
      async (
        resolve: (
          memberIds: readonly string[],
        ) => Promise<readonly MemberMetadata[]>,
      ): Promise<readonly InactiveMemberOpenTasksRecord[]> =>
        (await resolve(['member-gone'])).map(
          (member): InactiveMemberOpenTasksRecord => ({
            email: member.email,
            memberId: member.memberId,
            name: member.name,
            openTaskCount: 1,
          }),
        ),
    );
    const queries = new WorkflowEngineQueries(
      {
        listInactiveMembersWithOpenTasks,
      } as unknown as WorkflowEngineService,
      { get: moduleRefGet } as unknown as ModuleRef,
    );

    await expect(queries.inactiveMembersWithOpenTasks()).resolves.toEqual([
      {
        email: 'gone@example.internal',
        memberId: 'member-gone',
        name: '離職者',
        openTaskCount: 1,
      },
    ]);
    expect(moduleRefGet).toHaveBeenCalledWith(IdentityService, {
      strict: false,
    });
    expect(resolveInactiveMembers).toHaveBeenCalledWith(['member-gone']);
  });

  // IdentityModule is wired by the root; an engine without it answers empty
  // rather than failing the administrator's member screen.
  it('answers empty when no identity service is registered', async (): Promise<void> => {
    const listInactiveMembersWithOpenTasks = jest.fn();
    const queries = new WorkflowEngineQueries(
      {
        listInactiveMembersWithOpenTasks,
      } as unknown as WorkflowEngineService,
      {
        get: jest.fn((): never => {
          throw new UnknownElementException('IdentityService');
        }),
      } as unknown as ModuleRef,
    );

    await expect(queries.inactiveMembersWithOpenTasks()).resolves.toEqual([]);
    expect(listInactiveMembersWithOpenTasks).not.toHaveBeenCalled();
  });

  it('lets any other lookup failure through', async (): Promise<void> => {
    const queries = new WorkflowEngineQueries(
      {
        listInactiveMembersWithOpenTasks: jest.fn(),
      } as unknown as WorkflowEngineService,
      {
        get: jest.fn((): never => {
          throw new Error('IdentityService failed to construct');
        }),
      } as unknown as ModuleRef,
    );

    await expect(queries.inactiveMembersWithOpenTasks()).rejects.toThrow(
      'IdentityService failed to construct',
    );
  });
});

describe('WorkflowEngineQueries.stuckApprovalInstances', () => {
  it('hands back what the engine lists, untouched', async (): Promise<void> => {
    const rows: readonly StuckApprovalInstanceRecord[] = [
      {
        automatic: null,
        failedActorMemberId: 'member-001',
        failedAt: new Date('2026-05-04T09:00:00.000Z'),
        initiatorMemberId: 'member-002',
        instanceId: 'instance-1',
        instanceTitle: '費用申請',
        kind: StuckApprovalInstanceKindEnum.DECISION,
        message: '簽核節點「下一關」 找不到簽核人',
        nodeId: 'task_finance',
        nodeLabel: '財務簽核',
        pendingActorMemberIds: ['member-001'],
        taskId: 'task-1',
        templateId: 'template-1',
        templateName: '費用申請',
      },
    ];
    const listStuckApprovalInstances = jest.fn(
      (): Promise<readonly StuckApprovalInstanceRecord[]> =>
        Promise.resolve(rows),
    );
    const queries = new WorkflowEngineQueries(
      { listStuckApprovalInstances } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );

    await expect(queries.stuckApprovalInstances(2, 50)).resolves.toBe(rows);
    expect(listStuckApprovalInstances).toHaveBeenCalledWith({
      page: 2,
      pageSize: 50,
    });

    // Absent paging is left to the engine's defaults, not sent as null.
    await queries.stuckApprovalInstances(null, null);
    expect(listStuckApprovalInstances).toHaveBeenLastCalledWith({
      page: undefined,
      pageSize: undefined,
    });
  });

  it('hands back the engine count', async (): Promise<void> => {
    const countStuckApprovalInstances = jest.fn(
      (): Promise<number> => Promise.resolve(7),
    );
    const queries = new WorkflowEngineQueries(
      { countStuckApprovalInstances } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );

    await expect(queries.stuckApprovalInstanceCount()).resolves.toBe(7);
  });
});

describe('WorkflowEngineQueries.recallableTaskId', () => {
  // G2: the answer is about the signed-in member, and the same read scope
  // the other instance queries use.
  it('asks the engine about the signed-in member', async (): Promise<void> => {
    const readRecallableTaskId = jest.fn(
      (): Promise<string | null> => Promise.resolve('task-1'),
    );
    const queries = new WorkflowEngineQueries(
      { readRecallableTaskId } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );
    const authContext = { memberId: 'member-current' } as BPMAuthContext;

    await expect(
      queries.recallableTaskId('instance-1', 'member-current', authContext),
    ).resolves.toBe('task-1');
    expect(readRecallableTaskId).toHaveBeenCalledWith(
      'instance-1',
      'member-current',
      { ...authContext, includeTemplateViewerGrants: true },
    );
  });

  it('answers null when the engine finds nothing to take back', async (): Promise<void> => {
    const queries = new WorkflowEngineQueries(
      {
        readRecallableTaskId: jest.fn(
          (): Promise<string | null> => Promise.resolve(null),
        ),
      } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );

    await expect(
      queries.recallableTaskId('instance-1', 'member-current', {
        memberId: 'member-current',
      } as BPMAuthContext),
    ).resolves.toBeNull();
  });
});

describe('WorkflowEngineQueries.adhocTargetCandidates', () => {
  const TASK_ID = '11111111-1111-4111-8111-111111111111';
  const ORG_UNIT_ID = '22222222-2222-4222-8222-222222222222';
  const POSITION_ID = '33333333-3333-4333-8333-333333333333';
  const metadataOf = (memberId: string): MemberMetadata => ({
    customFields: { secret: 'must not leave the resolver' },
    email: `${memberId}@example.internal`,
    memberId,
    name: `姓名 ${memberId}`,
  });
  const found = (
    memberId: string,
    orgUnitName = '財務部',
    positionName: string | null = null,
  ): AdhocTargetMemberRecord => ({ memberId, orgUnitName, positionName });
  const memberOf = (admin: boolean): BPMAuthContext => ({
    memberId: 'member-caller',
    metadata: {},
    permissions: [],
    roles: admin ? ['BPM_ADMIN'] : [],
  });

  const createFixture = ({
    allowed = Promise.resolve(),
    directory = true,
    identity = {},
    members = [found('member-a'), found('member-b')],
  }: {
    readonly allowed?: Promise<void>;
    readonly directory?: boolean;
    readonly identity?: {
      readonly inactive?: readonly string[];
      readonly resolvable?: (memberId: string) => boolean;
      readonly selectable?: (memberIds: readonly string[]) => readonly string[];
    };
    readonly members?: readonly AdhocTargetMemberRecord[];
  } = {}): {
    readonly assertAllowed: jest.Mock;
    readonly assertArguments: jest.Mock;
    readonly list: jest.Mock;
    readonly queries: WorkflowEngineQueries;
    readonly resolveInactiveMembers: jest.Mock;
    readonly resolveMembers: jest.Mock;
    readonly resolveSelectableMemberIds: jest.Mock;
  } => {
    const assertAllowed = jest.fn((): Promise<void> => allowed);
    const assertArguments = jest.fn();
    const list = jest.fn((): Promise<readonly AdhocTargetMemberRecord[]> =>
      Promise.resolve(members),
    );
    const resolveMembers = jest.fn(
      (memberIds: readonly string[]): Promise<readonly MemberMetadata[]> =>
        Promise.resolve(
          memberIds
            .filter((memberId) => identity.resolvable?.(memberId) ?? true)
            .map(metadataOf),
        ),
    );
    const resolveInactiveMembers = jest.fn(
      (memberIds: readonly string[]): Promise<readonly MemberMetadata[]> =>
        Promise.resolve(
          memberIds
            .filter((memberId) => (identity.inactive ?? []).includes(memberId))
            .map(metadataOf),
        ),
    );
    const resolveSelectableMemberIds = jest.fn(
      (memberIds: readonly string[]): Promise<readonly string[]> =>
        Promise.resolve(identity.selectable?.(memberIds) ?? memberIds),
    );
    const queries = new WorkflowEngineQueries(
      {
        assertAdhocTargetLookupAllowed: assertAllowed,
        assertAdhocTargetLookupArguments: assertArguments,
        listAdhocTargetMembers: list,
      } as unknown as WorkflowEngineService,
      {
        get: jest.fn((): unknown => {
          if (!directory) {
            throw new UnknownElementException('IdentityService');
          }

          return {
            resolveInactiveMembers,
            resolveMembers,
            resolveSelectableMemberIds,
          };
        }),
      } as unknown as ModuleRef,
    );

    return {
      assertAllowed,
      assertArguments,
      list,
      queries,
      resolveInactiveMembers,
      resolveMembers,
      resolveSelectableMemberIds,
    };
  };

  it('asks the engine with the signed-in member, never with an id of the caller own choosing', async (): Promise<void> => {
    const fixture = createFixture();

    await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      null,
      'member-caller',
      memberOf(false),
    );

    expect(fixture.assertAllowed).toHaveBeenCalledWith({
      actingMemberId: 'member-caller',
      isAdmin: false,
      taskId: TASK_ID,
    });
  });

  it('tells the engine a BPM administrator is one', async (): Promise<void> => {
    const fixture = createFixture();

    await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      null,
      'member-caller',
      memberOf(true),
    );

    expect(fixture.assertAllowed).toHaveBeenCalledWith({
      actingMemberId: 'member-caller',
      isAdmin: true,
      taskId: TASK_ID,
    });
  });

  it('passes the range through to the engine lookup', async (): Promise<void> => {
    const fixture = createFixture();

    await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      true,
      'member-caller',
      memberOf(false),
    );
    await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      null,
      POSITION_ID,
      null,
      'member-caller',
      memberOf(false),
    );

    expect(fixture.list).toHaveBeenNthCalledWith(1, {
      includeDescendants: true,
      orgUnitId: ORG_UNIT_ID,
      positionId: null,
    });
    expect(fixture.list).toHaveBeenNthCalledWith(2, {
      includeDescendants: null,
      orgUnitId: null,
      positionId: POSITION_ID,
    });
  });

  it('lists neither members nor names when the engine refuses the caller', async (): Promise<void> => {
    const fixture = createFixture({
      allowed: Promise.reject(new ForbiddenException('not your turn')),
    });

    await expect(
      fixture.queries.adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(fixture.list).not.toHaveBeenCalled();
    expect(fixture.resolveMembers).not.toHaveBeenCalled();
    expect(fixture.resolveInactiveMembers).not.toHaveBeenCalled();
    expect(fixture.resolveSelectableMemberIds).not.toHaveBeenCalled();
  });

  it('answers 400 before any permission check or read when the task id is not a uuid', async (): Promise<void> => {
    const fixture = createFixture();

    await expect(
      fixture.queries.adhocTargetCandidates(
        'task-1',
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.assertAllowed).not.toHaveBeenCalled();
    expect(fixture.list).not.toHaveBeenCalled();
  });

  it('answers 400 before any permission check when the engine refuses the range arguments', async (): Promise<void> => {
    const fixture = createFixture();

    fixture.assertArguments.mockImplementation((): never => {
      throw new BadRequestException('orgUnitId must be a UUID');
    });

    await expect(
      fixture.queries.adhocTargetCandidates(
        TASK_ID,
        'not-a-uuid',
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.assertAllowed).not.toHaveBeenCalled();
    expect(fixture.list).not.toHaveBeenCalled();
  });

  it('answers 503, not an empty list, when no identity service is registered', async (): Promise<void> => {
    const fixture = createFixture({ directory: false });

    await expect(
      fixture.queries.adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toMatchObject({
      message: 'member directory is not available',
      status: 503,
    });
    expect(fixture.list).not.toHaveBeenCalled();
  });

  it('never lists the caller', async (): Promise<void> => {
    const fixture = createFixture({
      members: [found('member-a'), found('member-caller'), found('member-b')],
    });

    const result = await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      null,
      'member-caller',
      memberOf(false),
    );

    expect(result.members.map((member) => member.memberId)).toEqual([
      'member-a',
      'member-b',
    ]);
    expect(fixture.resolveMembers).toHaveBeenCalledWith([
      'member-a',
      'member-b',
    ]);
  });

  it('leaves out deactivated members, members the host does not know and members it does not offer', async (): Promise<void> => {
    const fixture = createFixture({
      identity: {
        inactive: ['member-gone'],
        resolvable: (memberId) => memberId !== 'member-unknown',
        selectable: (memberIds) =>
          memberIds.filter((memberId) => memberId !== 'member-hidden'),
      },
      members: [
        found('member-a'),
        found('member-gone'),
        found('member-unknown'),
        found('member-hidden'),
      ],
    });

    const result = await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      null,
      'member-caller',
      memberOf(false),
    );

    expect(result.members.map((member) => member.memberId)).toEqual([
      'member-a',
    ]);
    // Each filter only sees what the one before it kept.
    expect(fixture.resolveInactiveMembers).toHaveBeenCalledWith([
      'member-a',
      'member-gone',
      'member-hidden',
    ]);
    expect(fixture.resolveSelectableMemberIds).toHaveBeenCalledWith([
      'member-a',
      'member-hidden',
    ]);
  });

  // These two run the real IdentityService over a host resolver, because what
  // "the host offers no resolveSelectable" means lives in that service.
  describe('with the real identity service over a host resolver', () => {
    const createRealFixture = (
      resolveSelectable?: (
        memberIds: readonly string[],
      ) => Promise<readonly string[]>,
    ): WorkflowEngineQueries => {
      const identityService = new IdentityService(
        {
          find: jest.fn(() => Promise.resolve([])),
          createQueryBuilder: stubMemberCacheWrites(),
        } as unknown as Repository<MemberMetadataCacheEntity>,
        {
          resolve: jest.fn(),
          resolveMany: jest.fn(
            (
              memberIds: readonly string[],
            ): Promise<ReadonlyMap<string, MemberMetadata>> =>
              Promise.resolve(
                new Map(
                  memberIds.map(
                    (memberId): readonly [string, MemberMetadata] => [
                      memberId,
                      metadataOf(memberId),
                    ],
                  ),
                ),
              ),
          ),
          ...(resolveSelectable ? { resolveSelectable } : {}),
        },
      );

      return new WorkflowEngineQueries(
        {
          assertAdhocTargetLookupAllowed: jest.fn(() => Promise.resolve()),
          assertAdhocTargetLookupArguments: jest.fn(),
          listAdhocTargetMembers: jest.fn(() =>
            Promise.resolve([found('member-a'), found('member-hidden')]),
          ),
        } as unknown as WorkflowEngineService,
        { get: jest.fn(() => identityService) } as unknown as ModuleRef,
      );
    };

    it('does not filter when the host resolver has no resolveSelectable', async (): Promise<void> => {
      const result = await createRealFixture().adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      );

      expect(result.members.map((member) => member.memberId)).toEqual([
        'member-a',
        'member-hidden',
      ]);
    });

    it('keeps only what the host resolver offers when it has resolveSelectable', async (): Promise<void> => {
      const result = await createRealFixture(
        (memberIds): Promise<readonly string[]> =>
          Promise.resolve(
            memberIds.filter((memberId) => memberId !== 'member-hidden'),
          ),
      ).adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      );

      expect(result.members.map((member) => member.memberId)).toEqual([
        'member-a',
      ]);
    });
  });

  it('answers an empty, truncated list above the limit and asks the host nothing', async (): Promise<void> => {
    const fixture = createFixture({
      members: Array.from(
        { length: ADHOC_TARGET_CANDIDATE_LIMIT + 1 },
        (_unused, index) => found(`member-${index}`),
      ),
    });

    await expect(
      fixture.queries.adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).resolves.toEqual({
      limit: ADHOC_TARGET_CANDIDATE_LIMIT,
      members: [],
      truncated: true,
    });
    expect(fixture.resolveMembers).not.toHaveBeenCalled();
    expect(fixture.resolveInactiveMembers).not.toHaveBeenCalled();
    expect(fixture.resolveSelectableMemberIds).not.toHaveBeenCalled();
  });

  it('counts the limit after the caller is taken out', async (): Promise<void> => {
    const fixture = createFixture({
      members: [
        ...Array.from(
          { length: ADHOC_TARGET_CANDIDATE_LIMIT },
          (_unused, index) => found(`member-${index}`),
        ),
        found('member-caller'),
      ],
    });

    const result = await fixture.queries.adhocTargetCandidates(
      TASK_ID,
      ORG_UNIT_ID,
      null,
      null,
      'member-caller',
      memberOf(false),
    );

    expect(result.truncated).toBe(false);
    expect(result.members).toHaveLength(ADHOC_TARGET_CANDIDATE_LIMIT);
  });

  it('orders by unit name, then by name, and gives only four fields per member', async (): Promise<void> => {
    const fixture = createFixture({
      members: [
        found('member-3', 'Sales', '經理'),
        found('member-1', 'Finance'),
        found('member-4', 'Finance'),
        found('member-2', 'Sales'),
      ],
    });

    const result: AdhocTargetCandidateListObject =
      await fixture.queries.adhocTargetCandidates(
        TASK_ID,
        ORG_UNIT_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      );

    expect(result.members.map((member) => member.memberId)).toEqual([
      'member-1',
      'member-4',
      'member-2',
      'member-3',
    ]);
    expect(result.members.find((m) => m.memberId === 'member-3')).toEqual({
      memberId: 'member-3',
      name: '姓名 member-3',
      orgUnitName: 'Sales',
      positionName: '經理',
    });
    // No email and no custom fields, whatever the host resolver returned.
    for (const member of result.members) {
      expect(Object.keys(member).sort()).toEqual([
        'memberId',
        'name',
        'orgUnitName',
        'positionName',
      ]);
    }

    expect(Object.keys(result).sort()).toEqual([
      'limit',
      'members',
      'truncated',
    ]);
    expect(result.limit).toBe(ADHOC_TARGET_CANDIDATE_LIMIT);
  });
});

describe('WorkflowEngineQueries.adhocTargetPositionOptions', () => {
  const TASK_ID = '11111111-1111-4111-8111-111111111111';
  const OPTIONS: readonly AdhocTargetPositionOptionObject[] = [
    { code: 'MGR', id: '33333333-3333-4333-8333-333333333333', name: '經理' },
  ];
  const memberOf = (admin: boolean): BPMAuthContext => ({
    memberId: 'member-caller',
    metadata: {},
    permissions: [],
    roles: admin ? ['BPM_ADMIN'] : [],
  });
  const createFixture = (
    allowed: () => Promise<void> = (): Promise<void> => Promise.resolve(),
  ): {
    readonly assertAllowed: jest.Mock;
    readonly listOptions: jest.Mock;
    readonly queries: WorkflowEngineQueries;
  } => {
    const assertAllowed = jest.fn(allowed);
    const listOptions = jest.fn(
      (): Promise<readonly AdhocTargetPositionOptionObject[]> =>
        Promise.resolve(OPTIONS),
    );
    const queries = new WorkflowEngineQueries(
      {
        assertAdhocTargetLookupAllowed: assertAllowed,
        listAdhocTargetPositionOptions: listOptions,
      } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );

    return { assertAllowed, listOptions, queries };
  };

  it('asks the engine with the signed-in member and answers what it lists', async (): Promise<void> => {
    const fixture = createFixture();

    await expect(
      fixture.queries.adhocTargetPositionOptions(
        TASK_ID,
        '經',
        7,
        'member-caller',
        memberOf(false),
      ),
    ).resolves.toBe(OPTIONS);
    expect(fixture.assertAllowed).toHaveBeenCalledWith({
      actingMemberId: 'member-caller',
      isAdmin: false,
      taskId: TASK_ID,
    });
    expect(fixture.listOptions).toHaveBeenCalledWith({
      limit: 7,
      searchText: '經',
    });
  });

  it('tells the engine a BPM administrator is one', async (): Promise<void> => {
    const fixture = createFixture();

    await fixture.queries.adhocTargetPositionOptions(
      TASK_ID,
      null,
      null,
      'member-caller',
      memberOf(true),
    );

    expect(fixture.assertAllowed).toHaveBeenCalledWith({
      actingMemberId: 'member-caller',
      isAdmin: true,
      taskId: TASK_ID,
    });
  });

  it('lists no position when the engine refuses the caller', async (): Promise<void> => {
    const fixture = createFixture(
      (): Promise<void> =>
        Promise.reject(new ForbiddenException('not your turn')),
    );

    await expect(
      fixture.queries.adhocTargetPositionOptions(
        TASK_ID,
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(fixture.listOptions).not.toHaveBeenCalled();
  });

  it('answers 400 before any permission check or read when the task id is not a uuid', async (): Promise<void> => {
    const fixture = createFixture();

    await expect(
      fixture.queries.adhocTargetPositionOptions(
        'task-1',
        null,
        null,
        'member-caller',
        memberOf(false),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fixture.assertAllowed).not.toHaveBeenCalled();
    expect(fixture.listOptions).not.toHaveBeenCalled();
  });
});

describe('WorkflowEngineQueries.canRecallApprovalInstance', () => {
  it('asks as the signed-in member, as an end user, inside their read scope', async (): Promise<void> => {
    const canRecallApprovalInstance = jest.fn(
      (): Promise<boolean> => Promise.resolve(true),
    );
    const queries = new WorkflowEngineQueries(
      { canRecallApprovalInstance } as unknown as WorkflowEngineService,
      {} as ModuleRef,
    );
    const authContext = { memberId: 'member-current' } as BPMAuthContext;

    await expect(
      queries.canRecallApprovalInstance(
        'instance-1',
        'member-current',
        authContext,
      ),
    ).resolves.toBe(true);
    expect(canRecallApprovalInstance).toHaveBeenCalledWith(
      'instance-1',
      'member-current',
      { ...authContext, includeTemplateViewerGrants: true },
      { endUserSubmission: true },
    );
  });
});

describe('WorkflowEngineQueries template viewer grants', (): void => {
  const authContext = { memberId: 'member-current' } as BPMAuthContext;
  const scope = { ...authContext, includeTemplateViewerGrants: true };

  /** Calls one query and hands back the arguments the engine received. */
  const callEngine = async (
    method: string,
    call: (queries: WorkflowEngineQueries) => Promise<unknown>,
  ): Promise<readonly unknown[]> => {
    const engine = jest.fn(() => Promise.resolve(null));
    const queries = new WorkflowEngineQueries(
      { [method]: engine } as unknown as WorkflowEngineService,
      {} as unknown as ModuleRef,
    );

    await call(queries);

    return (engine.mock.calls as unknown as readonly unknown[][])[0] ?? [];
  };

  it.each([
    [
      'listApprovalInstances',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.approvalInstances(
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          authContext,
        ),
    ],
    [
      'countApprovalInstances',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.approvalInstanceCount(
          null,
          null,
          null,
          null,
          null,
          null,
          authContext,
        ),
    ],
    [
      'readApprovalInstancePageInfo',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.approvalInstancePageInfo(
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          authContext,
        ),
    ],
    [
      'getApprovalInstance',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.approvalInstance('instance-1', authContext),
    ],
    [
      'listApprovalInstancesByIds',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.approvalInstancesByIds(['instance-1'], authContext),
    ],
    [
      'listWorkflowTokens',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.workflowTokens('instance-1', authContext),
    ],
    [
      'listTasks',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.tasks('instance-1', authContext),
    ],
    [
      'listTaskDecisions',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.taskDecisions('task-1', authContext),
    ],
    [
      'listTaskDecisionsByTaskIds',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.taskDecisionsByTaskIds(['task-1'], authContext),
    ],
    [
      'listTaskCandidates',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.taskCandidates('task-1', authContext),
    ],
    [
      'listAdhocDirectives',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.adhocDirectives('instance-1', authContext),
    ],
    [
      'readRecallableTaskId',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.recallableTaskId('instance-1', 'member-current', authContext),
    ],
    [
      'canRecallApprovalInstance',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.canRecallApprovalInstance(
          'instance-1',
          'member-current',
          authContext,
        ),
    ],
    [
      'listActivityLogs',
      (queries: WorkflowEngineQueries): Promise<unknown> =>
        queries.activityLogs('instance-1', authContext),
    ],
  ])('%s is asked with grants on', async (method, call): Promise<void> => {
    await expect(callEngine(method, call)).resolves.toContainEqual(scope);
  });

  it('leaves the dashboard summary without them', async (): Promise<void> => {
    const args = await callEngine('readWorkflowDashboardSummary', (queries) =>
      queries.workflowDashboardSummary(null, null, authContext),
    );

    expect(args[0]).toBe(authContext);
  });
});
