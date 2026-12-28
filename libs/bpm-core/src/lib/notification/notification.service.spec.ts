import { validateSync } from 'class-validator';
import {
  SlaConfig,
  UserTaskNode,
  WorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow';
import { ConflictException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  EntityManager,
  In,
  IsNull,
  Not,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import {
  BPM_BUSINESS_CALENDAR,
  BPMBusinessCalendar,
} from '../calendar/business-calendar.token';
import { ActivityLogEntity } from '../workflow-engine/activity-log.entity';
import {
  BPMInstanceGuard,
  BPMInstanceGuardInput,
  BPMInstanceGuardIssue,
} from '../workflow-engine/instance-guard.token';
import { runInstanceGuard } from '../workflow-engine/instance-guard.runner';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { TaskCandidateEntity } from '../workflow-engine/task-candidate.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import { BPM_WORKFLOW_ENGINE_SERVICE } from '../workflow-engine/workflow-engine.tokens';
import {
  ActivityLogEventTypeEnum,
  TaskCandidateStatusEnum,
  TaskDecisionActionEnum,
  TaskStatusEnum,
} from '../workflow-engine/workflow-engine.enums';
import { IdentityService } from '../identity/identity.service';
import { OrganizationService } from '../organization/organization.service';
import { UpdateNotificationPreferenceInput } from './dto/notification-preference.input';
import { NotificationPreferenceEntity } from './notification-preference.entity';
import { NotificationEntity } from './notification.entity';
import {
  BPMNotificationObserver,
  BPMNotificationsCreatedEvent,
  BPM_NOTIFICATION_OBSERVER,
} from './notification-observer.token';
import {
  NotificationChannelEnum,
  NotificationDigestModeEnum,
  NotificationStatusEnum,
  NotificationTypeEnum,
} from './notification.enums';
import { SLA_ESCALATION_DELEGATION_REASON } from './notification.enums';
import { NotificationService } from './notification.service';
import { NotificationDeliveryService } from './notification-delivery.service';
import { DEFAULT_BPM_NOTIFICATION_OPTIONS } from './notification-options';

/** Shape of the `find` / `count` options the service passes to the repository. */
interface FindArgs {
  readonly where: Record<string, unknown>;
}

describe('NotificationService', () => {
  it('reads a preference through the transaction it is given, not a second connection', async (): Promise<void> => {
    const rootFindOne = jest.fn(() => Promise.resolve(null));
    const transactionFindOne = jest.fn(() => Promise.resolve(null));
    const service = new NotificationService(
      createRepository<NotificationEntity>(),
      {
        findOne: rootFindOne,
      } as unknown as Repository<NotificationPreferenceEntity>,
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await service.getPreference('member-001', {
      getRepository: () => ({ findOne: transactionFindOne }),
    } as unknown as EntityManager);

    expect(transactionFindOne).toHaveBeenCalledTimes(1);
    expect(rootFindOne).not.toHaveBeenCalled();
  });

  it('validates quiet hours as time-only values', (): void => {
    const input = Object.assign(new UpdateNotificationPreferenceInput(), {
      emailDigestMode: 'INSTANT',
      emailEnabled: true,
      inAppEnabled: true,
      memberId: 'member-001',
      quietHoursEnd: '25:00',
      quietHoursStart: '09:00Z',
    });

    expect(
      validateSync(input).flatMap((error) =>
        Object.values(error.constraints ?? {}),
      ),
    ).toEqual(
      expect.arrayContaining([
        'quietHoursStart must use HH:mm or HH:mm:ss format',
        'quietHoursEnd must use HH:mm or HH:mm:ss format',
      ]),
    );
  });

  it('applies pagination when listing notifications and counts matching records', async (): Promise<void> => {
    const notifications = Array.from({ length: 12 }, (_, index) =>
      createNotification(`notification-${index + 1}`),
    );
    const find = jest.fn(
      ({
        skip = 0,
        take = 10,
      }: {
        readonly skip?: number;
        readonly take?: number;
      }): Promise<readonly NotificationEntity[]> =>
        Promise.resolve(notifications.slice(skip, skip + take)),
    );
    const count = jest.fn((): Promise<number> =>
      Promise.resolve(notifications.length),
    );
    const service = new NotificationService(
      {
        count,
        find,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const pageTwo = await service.listNotifications({
      includeRead: true,
      page: 2,
      pageSize: 5,
      recipientMemberId: 'member-001',
    });
    const totalCount = await service.countNotifications({
      includeRead: true,
      recipientMemberId: 'member-001',
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 5, take: 5 }),
    );
    expect(pageTwo.map((notification) => notification.id)).toEqual([
      'notification-6',
      'notification-7',
      'notification-8',
      'notification-9',
      'notification-10',
    ]);
    expect(totalCount).toBe(12);
  });

  it('returns an entity instance with payloadJson after marking a notification as read', async (): Promise<void> => {
    const notification = createNotification('notification-001');
    notification.payload = null as unknown as Readonly<Record<string, unknown>>;
    const notificationRepository = createNotificationRepository(notification);
    const service = new NotificationService(
      notificationRepository,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const readNotification = await service.markNotificationRead({
      id: notification.id,
      readerMemberId: 'member-001',
    });

    expect(readNotification).toBeInstanceOf(NotificationEntity);
    expect(readNotification.payloadJson).toBe('{}');
    expect(readNotification.status).toBe(NotificationStatusEnum.READ);
  });

  it('marks every unread in-app notification of a recipient as read in one update', async (): Promise<void> => {
    const update = jest.fn<
      Promise<{ readonly affected: number }>,
      [Record<string, unknown>, Record<string, unknown>]
    >(() => Promise.resolve({ affected: 3 }));
    const service = new NotificationService(
      {
        update,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const affected = await service.markAllNotificationsRead({
      recipientMemberId: 'member-001',
    });

    expect(affected).toBe(3);
    expect(update).toHaveBeenCalledTimes(1);
    const [criteria, patch] = update.mock.calls[0];

    expect(criteria).toMatchObject({
      channel: NotificationChannelEnum.IN_APP,
      recipientMemberId: 'member-001',
    });
    expect(patch).toMatchObject({
      status: NotificationStatusEnum.READ,
    });
    expect(patch.readAt).toBeInstanceOf(Date);
  });

  it('returns zero affected when the recipient id is blank without touching the repository', async (): Promise<void> => {
    const update = jest.fn();
    const service = new NotificationService(
      {
        update,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await expect(
      service.markAllNotificationsRead({ recipientMemberId: '   ' }),
    ).resolves.toBe(0);
    expect(update).not.toHaveBeenCalled();
  });

  it('hides archived notifications from the default list and count', async (): Promise<void> => {
    const find = jest.fn<Promise<readonly NotificationEntity[]>, [FindArgs]>(
      () => Promise.resolve([]),
    );
    const count = jest.fn<Promise<number>, [FindArgs]>(() =>
      Promise.resolve(0),
    );
    const service = new NotificationService(
      {
        count,
        find,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await service.listNotifications({ recipientMemberId: 'member-001' });
    await service.countNotifications({ recipientMemberId: 'member-001' });

    expect(find.mock.calls[0][0].where).toMatchObject({
      archivedAt: IsNull(),
      status: Not(NotificationStatusEnum.READ),
    });
    expect(count.mock.calls[0][0].where).toMatchObject({
      archivedAt: IsNull(),
    });
  });

  it('drops the archived filter when includeArchived is requested', async (): Promise<void> => {
    const find = jest.fn<Promise<readonly NotificationEntity[]>, [FindArgs]>(
      () => Promise.resolve([]),
    );
    const count = jest.fn<Promise<number>, [FindArgs]>(() =>
      Promise.resolve(0),
    );
    const service = new NotificationService(
      {
        count,
        find,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await service.listNotifications({
      includeArchived: true,
      includeRead: true,
      recipientMemberId: 'member-001',
    });
    await service.countNotifications({
      includeArchived: true,
      includeRead: true,
      recipientMemberId: 'member-001',
    });

    expect(find.mock.calls[0][0].where).not.toHaveProperty('archivedAt');
    expect(find.mock.calls[0][0].where).not.toHaveProperty('status');
    expect(count.mock.calls[0][0].where).not.toHaveProperty('archivedAt');
  });

  it('excludes archived notifications from the unread badge count', async (): Promise<void> => {
    const count = jest.fn<Promise<number>, [FindArgs]>(() =>
      Promise.resolve(2),
    );
    const service = new NotificationService(
      {
        count,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await expect(service.countUnreadNotifications('member-001')).resolves.toBe(
      2,
    );
    expect(count.mock.calls[0][0].where).toMatchObject({
      archivedAt: IsNull(),
      channel: NotificationChannelEnum.IN_APP,
      recipientMemberId: 'member-001',
      status: Not(NotificationStatusEnum.READ),
    });
  });

  it('archives only the requesting member own notifications', async (): Promise<void> => {
    const update = jest.fn<
      Promise<{ readonly affected: number }>,
      [Record<string, unknown>, Record<string, unknown>]
    >(() => Promise.resolve({ affected: 2 }));
    const service = new NotificationService(
      {
        update,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const affected = await service.archiveNotifications({
      ids: ['notification-1', 'notification-2', 'notification-1'],
      memberId: ' member-001 ',
    });

    expect(affected).toBe(2);
    const [criteria, patch] = update.mock.calls[0];

    expect(criteria).toMatchObject({
      archivedAt: IsNull(),
      id: In(['notification-1', 'notification-2']),
      recipientMemberId: 'member-001',
    });
    expect(patch.archivedAt).toBeInstanceOf(Date);
  });

  it('clears the archive stamp when unarchiving', async (): Promise<void> => {
    const update = jest.fn<
      Promise<{ readonly affected: number }>,
      [Record<string, unknown>, Record<string, unknown>]
    >(() => Promise.resolve({ affected: 1 }));
    const service = new NotificationService(
      {
        update,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await expect(
      service.unarchiveNotifications({
        ids: ['notification-1'],
        memberId: 'member-001',
      }),
    ).resolves.toBe(1);

    const [criteria, patch] = update.mock.calls[0];

    expect(criteria).toMatchObject({
      archivedAt: Not(IsNull()),
      recipientMemberId: 'member-001',
    });
    expect(patch).toEqual({ archivedAt: null });
  });

  it('returns zero affected when archiving without usable ids', async (): Promise<void> => {
    const update = jest.fn();
    const service = new NotificationService(
      {
        update,
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    await expect(
      service.archiveNotifications({ ids: ['  '], memberId: 'member-001' }),
    ).resolves.toBe(0);
    await expect(
      service.unarchiveNotifications({
        ids: ['notification-1'],
        memberId: '   ',
      }),
    ).resolves.toBe(0);
    expect(update).not.toHaveBeenCalled();
  });

  it('uses configured defaults for missing notification preferences', async (): Promise<void> => {
    const service = new NotificationService(
      createRepository<NotificationEntity>(),
      {
        findOne: (): Promise<NotificationPreferenceEntity | null> =>
          Promise.resolve(null),
      } as unknown as Repository<NotificationPreferenceEntity>,
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
      {
        ...DEFAULT_BPM_NOTIFICATION_OPTIONS,
        defaultEmailDigestMode: NotificationDigestModeEnum.DAILY,
        defaultEmailPreferenceEnabled: false,
        defaultInAppPreferenceEnabled: false,
      },
    );

    await expect(service.getPreference('member-001')).resolves.toMatchObject({
      emailDigestMode: NotificationDigestModeEnum.DAILY,
      emailEnabled: false,
      inAppEnabled: false,
      memberId: 'member-001',
    });
  });

  // `save` returns exactly what it was handed, as real TypeORM does, so this
  // checks the shape the service passed in. The row is the return value of the
  // `updateNotificationPreference` mutation: spreading it into a plain object
  // drops the prototype, and with it any getter-backed `@Field` the entity
  // grows later.
  it('hands back an entity when a preference is updated', async (): Promise<void> => {
    const service = new NotificationService(
      createRepository<NotificationEntity>(),
      {
        findOne: (): Promise<NotificationPreferenceEntity | null> =>
          Promise.resolve(null),
        save: (
          preference: NotificationPreferenceEntity,
        ): Promise<NotificationPreferenceEntity> => Promise.resolve(preference),
      } as unknown as Repository<NotificationPreferenceEntity>,
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const preference = await service.updatePreference({
      emailDigestMode: NotificationDigestModeEnum.DAILY,
      emailEnabled: false,
      inAppEnabled: true,
      memberId: 'member-001',
      quietHoursEnd: '  08:00  ',
      quietHoursStart: '22:00',
    });

    expect(preference.quietHoursEnd).toBe('08:00');
    expect(preference.emailDigestMode).toBe(NotificationDigestModeEnum.DAILY);
    expect(preference).toBeInstanceOf(NotificationPreferenceEntity);
  });

  it('stores the task rejection policy in assigned notification payloads', async (): Promise<void> => {
    const savedNotifications: NotificationEntity[] = [];
    const notificationRepository = {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      save: (
        entityOrEntities: NotificationEntity | NotificationEntity[],
      ): Promise<NotificationEntity | NotificationEntity[]> => {
        const entities = Array.isArray(entityOrEntities)
          ? entityOrEntities
          : [entityOrEntities];

        savedNotifications.push(...entities);

        return Promise.resolve(entityOrEntities);
      },
    } as unknown as Repository<NotificationEntity>;
    const service = new NotificationService(
      notificationRepository,
      {
        findOne: (): Promise<NotificationPreferenceEntity | null> =>
          Promise.resolve(null),
      } as unknown as Repository<NotificationPreferenceEntity>,
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );
    const baseInstance = createApprovalInstance();
    const sourceNode = baseInstance.workflowSnapshot.nodes.find(
      (node): node is UserTaskNode => node.type === 'userTask',
    );

    if (!sourceNode) {
      throw new Error('Notification test fixture must contain a user task');
    }

    const disabledNode: UserTaskNode = {
      ...sourceNode,
      data: { ...sourceNode.data, allowReject: false },
    };
    const instance = Object.assign(new ApprovalInstanceEntity(), {
      ...baseInstance,
      workflowSnapshot: {
        ...baseInstance.workflowSnapshot,
        nodes: baseInstance.workflowSnapshot.nodes.map((node) =>
          node.id === disabledNode.id ? disabledNode : node,
        ),
      },
    });
    const task = Object.assign(new TaskEntity(), {
      assigneeMemberId: 'member-a',
      id: 'task-assigned-policy',
      instanceId: instance.id,
      nodeId: disabledNode.id,
      originalAssigneeMemberId: 'member-a',
    });

    await service.createTaskAssignedNotification({
      instance,
      manager: undefined as unknown as EntityManager,
      node: disabledNode,
      task,
    });

    expect(savedNotifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allowReject: false,
          payload: expect.objectContaining({ allowReject: false }),
        }),
      ]),
    );
  });

  // The administrator-cancel notice goes through the engine's own call, which
  // the engine spec mocks; this runs the real method with the arguments that
  // call sends, so the row an applicant actually sees is checked.
  it('titles the administrator-cancel notice 管理員撤銷 and carries the reason in its body', async (): Promise<void> => {
    const reason = '重複送件，請改用 INV-0002';
    const saved: NotificationEntity[] = [];
    const notificationRepository = {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      findOne: (): Promise<null> => Promise.resolve(null),
      save: (entities: NotificationEntity[]): Promise<NotificationEntity[]> => {
        saved.push(...entities);

        return Promise.resolve(entities);
      },
    };
    const manager = {
      getRepository: (): unknown => notificationRepository,
    } as unknown as EntityManager;
    const service = new NotificationService(
      notificationRepository as unknown as Repository<NotificationEntity>,
      {
        findOne: (): Promise<NotificationPreferenceEntity | null> =>
          Promise.resolve(null),
      } as unknown as Repository<NotificationPreferenceEntity>,
      createRepository<TaskEntity>(),
      createRepository<TaskCandidateEntity>(),
      createRepository<ApprovalInstanceEntity>(),
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
      { ...DEFAULT_BPM_NOTIFICATION_OPTIONS, inAppEnabled: true },
    );
    const instance = Object.assign(new ApprovalInstanceEntity(), {
      ...createApprovalInstance(),
      initiatorMemberId: 'member-applicant',
      title: '費用申請',
    });

    const created = await service.createAdhocWorkflowNotifications({
      channels: null,
      instance,
      manager,
      message: `案件「${instance.title}」已由管理員撤銷：${reason}`,
      payload: {
        nodeLabel: '管理員撤銷',
        reason,
        type: 'INSTANCE_CANCELLED_BY_ADMINISTRATOR',
      },
      recipientMemberIds: ['member-applicant'],
    });

    expect(created).toHaveLength(1);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      channel: NotificationChannelEnum.IN_APP,
      recipientMemberId: 'member-applicant',
      title: '管理員撤銷',
      type: NotificationTypeEnum.WORKFLOW_NOTIFICATION,
    });
    expect(saved[0]?.body).toContain(reason);
  });

  describe('task notification hasFillableFields flag', () => {
    const fillableFieldAccess: UserTaskNode['data']['fieldAccess'] = [
      { display: 'SHOW', fieldKey: 'invoiceNo', fill: 'OPTIONAL' },
    ];

    const createdPayload = async ({
      fieldAccess,
      fieldPermissions,
      isAdhoc,
      requireApprovalComment,
      transferred,
    }: {
      readonly fieldAccess?: UserTaskNode['data']['fieldAccess'];
      readonly fieldPermissions?: unknown;
      readonly isAdhoc: boolean;
      readonly requireApprovalComment?: boolean;
      readonly transferred?: boolean;
    }): Promise<Readonly<Record<string, unknown>>> => {
      const savedNotifications: NotificationEntity[] = [];
      const service = new NotificationService(
        {
          create: (entity: Partial<NotificationEntity>): NotificationEntity =>
            Object.assign(new NotificationEntity(), entity),
          save: (
            entityOrEntities: NotificationEntity | NotificationEntity[],
          ): Promise<NotificationEntity | NotificationEntity[]> => {
            savedNotifications.push(
              ...(Array.isArray(entityOrEntities)
                ? entityOrEntities
                : [entityOrEntities]),
            );

            return Promise.resolve(entityOrEntities);
          },
        } as unknown as Repository<NotificationEntity>,
        {
          findOne: (): Promise<NotificationPreferenceEntity | null> =>
            Promise.resolve(null),
        } as unknown as Repository<NotificationPreferenceEntity>,
        createRepository<TaskEntity>(),
        createRepository<TaskCandidateEntity>(),
        createRepository<ApprovalInstanceEntity>(),
        createRepository<ActivityLogEntity>(),
        createDeliveryService(),
        createModuleRef(),
      );
      const instance = createApprovalInstance();
      const sourceNode = instance.workflowSnapshot.nodes.find(
        (node): node is UserTaskNode => node.type === 'userTask',
      );

      if (!sourceNode) {
        throw new Error('Notification test fixture must contain a user task');
      }

      const node: UserTaskNode = {
        ...sourceNode,
        data: {
          ...sourceNode.data,
          fieldAccess,
          ...(fieldPermissions === undefined ? {} : { fieldPermissions }),
          ...(requireApprovalComment === undefined
            ? {}
            : { requireApprovalComment }),
        } as UserTaskNode['data'],
      };

      await service.createTaskAssignedNotification({
        instance,
        manager: undefined as unknown as EntityManager,
        node,
        task: Object.assign(new TaskEntity(), {
          assigneeMemberId: 'member-a',
          id: 'task-fillable-fields',
          instanceId: instance.id,
          isAdhoc,
          nodeId: node.id,
          originalAssigneeMemberId: 'member-a',
        }),
        transferred,
      });

      expect(savedNotifications.length).toBeGreaterThan(0);

      return savedNotifications[0].payload as Readonly<Record<string, unknown>>;
    };

    it('flags a task on a node with fillable fields', async (): Promise<void> => {
      const payload = await createdPayload({
        fieldAccess: fillableFieldAccess,
        isAdhoc: false,
      });

      expect(payload['hasFillableFields']).toBe(true);
    });

    it('flags the transferred notification too', async (): Promise<void> => {
      const payload = await createdPayload({
        fieldAccess: fillableFieldAccess,
        isAdhoc: false,
        transferred: true,
      });

      expect(payload['hasFillableFields']).toBe(true);
    });

    it('does not flag an ad-hoc task', async (): Promise<void> => {
      const payload = await createdPayload({
        fieldAccess: fillableFieldAccess,
        isAdhoc: true,
      });

      expect(payload['hasFillableFields']).toBe(false);
    });

    it('does not flag a node without fieldAccess', async (): Promise<void> => {
      const payload = await createdPayload({ isAdhoc: false });

      expect(payload['hasFillableFields']).toBe(false);
    });

    it('does not flag a node whose fields are all display-only', async (): Promise<void> => {
      const payload = await createdPayload({
        fieldAccess: [
          { display: 'SHOW', fieldKey: 'invoiceNo', fill: 'NONE' },
          { display: 'HIDE', fieldKey: 'note', fill: 'NONE' },
        ],
        isAdhoc: false,
      });

      expect(payload['hasFillableFields']).toBe(false);
    });

    it('ignores the legacy fieldPermissions key', async (): Promise<void> => {
      const payload = await createdPayload({
        fieldPermissions: [
          { editable: true, fieldPath: 'invoiceNo', visible: true },
        ],
        isAdhoc: false,
      });

      expect(payload['hasFillableFields']).toBe(false);
    });

    describe('task notification requireApprovalComment flag', () => {
      it('carries the flag when the node requires an approval comment', async (): Promise<void> => {
        const payload = await createdPayload({
          isAdhoc: false,
          requireApprovalComment: true,
        });

        expect(payload['requireApprovalComment']).toBe(true);
      });

      it('carries it on the transferred notification too', async (): Promise<void> => {
        const payload = await createdPayload({
          isAdhoc: false,
          requireApprovalComment: true,
          transferred: true,
        });

        expect(payload['requireApprovalComment']).toBe(true);
      });

      it.each([undefined, false])(
        'leaves the key out of the payload when requireApprovalComment is %j',
        async (requireApprovalComment: boolean | undefined): Promise<void> => {
          const payload = await createdPayload({
            isAdhoc: false,
            requireApprovalComment,
          });

          expect(payload).not.toHaveProperty('requireApprovalComment');
        },
      );
    });
  });

  describe('instance completed notification', () => {
    function createCompletionHarness(
      resolveMember: (memberId: string) => Promise<{ readonly name: string }>,
      startedPayload: Readonly<Record<string, unknown>> | null = null,
    ): {
      readonly complete: (
        overrides: Partial<ApprovalInstanceEntity>,
      ) => Promise<readonly NotificationEntity[]>;
      readonly findStarted: jest.Mock<Promise<ActivityLogEntity | null>, []>;
      readonly reject: (
        overrides: Partial<ApprovalInstanceEntity>,
      ) => Promise<readonly NotificationEntity[]>;
      readonly saved: NotificationEntity[];
      readonly service: NotificationService;
    } {
      const saved: NotificationEntity[] = [];
      const notificationRepository = {
        create: (entity: Partial<NotificationEntity>): NotificationEntity =>
          Object.assign(new NotificationEntity(), entity),
        findOne: (): Promise<null> => Promise.resolve(null),
        save: (
          entities: NotificationEntity[],
        ): Promise<NotificationEntity[]> => {
          saved.push(...entities);

          return Promise.resolve(entities);
        },
      };
      const findStarted = jest.fn((): Promise<ActivityLogEntity | null> =>
        Promise.resolve(
          startedPayload
            ? Object.assign(new ActivityLogEntity(), {
                eventType: ActivityLogEventTypeEnum.INSTANCE_STARTED,
                payload: startedPayload,
              })
            : null,
        ),
      );
      const activityLogRepository = { findOne: findStarted };
      const manager = {
        getRepository: (entity: unknown): unknown =>
          entity === ActivityLogEntity
            ? activityLogRepository
            : notificationRepository,
      } as unknown as EntityManager;
      const service = new NotificationService(
        notificationRepository as unknown as Repository<NotificationEntity>,
        {
          findOne: (): Promise<NotificationPreferenceEntity | null> =>
            Promise.resolve(null),
        } as unknown as Repository<NotificationPreferenceEntity>,
        createRepository<TaskEntity>(),
        createRepository<TaskCandidateEntity>(),
        createRepository<ApprovalInstanceEntity>(),
        createRepository<ActivityLogEntity>(),
        createDeliveryService(),
        {
          get: (token: unknown): unknown => {
            if (token === IdentityService) {
              return { resolveMember };
            }

            throw new Error('Unexpected ModuleRef lookup');
          },
        } as unknown as ModuleRef,
      );

      return {
        complete: (overrides): Promise<readonly NotificationEntity[]> =>
          service.createInstanceCompletedNotification({
            instance: Object.assign(new ApprovalInstanceEntity(), {
              ...createApprovalInstance(),
              completedAt: new Date('2026-06-01T00:00:00.000Z'),
              initiatorMemberId: 'member-applicant',
              ...overrides,
            }),
            manager,
          }),
        findStarted,
        reject: (overrides): Promise<readonly NotificationEntity[]> =>
          service.createInstanceRejectedNotification({
            instance: Object.assign(new ApprovalInstanceEntity(), {
              ...createApprovalInstance(),
              completedAt: new Date('2026-06-01T00:00:00.000Z'),
              initiatorMemberId: 'member-applicant',
              ...overrides,
            }),
            manager,
          }),
        saved,
        service,
      };
    }

    it('tells the applicant about a rejection under its own type', async (): Promise<void> => {
      const harness = createCompletionHarness(jest.fn(), null);

      await harness.reject({});

      expect(harness.saved).toHaveLength(1);
      expect(harness.saved[0]).toMatchObject({
        body: expect.stringContaining('已被拒絕'),
        recipientMemberId: 'member-applicant',
        type: 'INSTANCE_REJECTED',
      });
    });

    it('reads the submit record by write order (seq), not by created_at', async (): Promise<void> => {
      const harness = createCompletionHarness(jest.fn(), {
        submittedByName: '王助理',
      });

      await harness.complete({ submittedByMemberId: 'member-assistant' });

      expect(harness.findStarted).toHaveBeenCalledWith({
        order: { seq: 'ASC' },
        where: {
          eventType: ActivityLogEventTypeEnum.INSTANCE_STARTED,
          instanceId: expect.any(String),
        },
      });
    });

    it('tells the applicant who filed the document for them, by the name recorded at submit', async (): Promise<void> => {
      const resolveMember = jest.fn();
      const harness = createCompletionHarness(resolveMember, {
        submittedByMemberId: 'member-assistant',
        submittedByName: '王助理',
      });

      await harness.complete({ submittedByMemberId: 'member-assistant' });

      expect(harness.saved).toHaveLength(1);
      expect(harness.saved[0]?.recipientMemberId).toBe('member-applicant');
      expect(harness.saved[0]?.body).toMatch(
        /已完成。（由 王助理 代為送出）$/u,
      );
      expect(harness.saved[0]?.payload).toEqual(
        expect.objectContaining({ submittedByMemberId: 'member-assistant' }),
      );
      // Completion runs inside the approval transaction: no identity lookup.
      expect(resolveMember).not.toHaveBeenCalled();
    });

    it('shows the member id when no name was recorded at submit', async (): Promise<void> => {
      const resolveMember = jest.fn();
      const harness = createCompletionHarness(resolveMember, {
        submittedByMemberId: 'member-assistant',
      });

      await harness.complete({ submittedByMemberId: 'member-assistant' });

      expect(harness.saved[0]?.body).toMatch(
        /已完成。（由 member-assistant 代為送出）$/u,
      );
      expect(resolveMember).not.toHaveBeenCalled();
    });

    it('names a member through the identity source', async (): Promise<void> => {
      const harness = createCompletionHarness(
        (memberId): Promise<{ readonly name: string }> =>
          Promise.resolve({ name: `name-of-${memberId}` }),
      );

      await expect(
        harness.service.readMemberDisplayName('member-assistant'),
      ).resolves.toBe('name-of-member-assistant');
    });

    it('falls back to the member id when the identity source fails', async (): Promise<void> => {
      const harness = createCompletionHarness(
        (): Promise<{ readonly name: string }> =>
          Promise.reject(new Error('directory down')),
      );

      await expect(
        harness.service.readMemberDisplayName('member-assistant'),
      ).resolves.toBe('member-assistant');
    });

    it('shows the member id when the identity source never answers', async (): Promise<void> => {
      jest.useFakeTimers();

      try {
        const harness = createCompletionHarness(
          (): Promise<{ readonly name: string }> =>
            new Promise<{ readonly name: string }>(() => undefined),
        );
        const pending =
          harness.service.readMemberDisplayName('member-assistant');

        await jest.advanceTimersByTimeAsync(2000);

        await expect(pending).resolves.toBe('member-assistant');
      } finally {
        jest.useRealTimers();
      }
    });

    it.each([
      ['no submitter recorded', null],
      ['the applicant submitting themselves', 'member-applicant'],
    ])(
      'keeps the notice unchanged for %s',
      async (_label, submittedByMemberId): Promise<void> => {
        const resolveMember = jest.fn();
        const harness = createCompletionHarness(resolveMember);

        await harness.complete({ submittedByMemberId });

        expect(harness.saved[0]?.body).toMatch(/已完成。$/u);
        expect(harness.saved[0]?.payload).not.toHaveProperty(
          'submittedByMemberId',
        );
        expect(resolveMember).not.toHaveBeenCalled();
      },
    );
  });

  describe('recipient preferences', () => {
    interface PreferenceHarness {
      readonly delivered: NotificationEntity[];
      readonly events: BPMNotificationsCreatedEvent[];
      readonly saved: NotificationEntity[];
      readonly service: NotificationService;
    }

    function createPreferenceHarness({
      calendarTimeZone,
      channels = [NotificationChannelEnum.IN_APP],
      options = {},
      preference = {},
    }: {
      /** Registers a business calendar and leaves the zone option unset. */
      readonly calendarTimeZone?: string;
      readonly channels?: readonly NotificationChannelEnum[];
      readonly options?: Partial<typeof DEFAULT_BPM_NOTIFICATION_OPTIONS>;
      readonly preference?: Partial<NotificationPreferenceEntity>;
    } = {}): PreferenceHarness & {
      readonly assign: () => Promise<void>;
    } {
      const saved: NotificationEntity[] = [];
      const delivered: NotificationEntity[] = [];
      const events: BPMNotificationsCreatedEvent[] = [];
      const notificationRepository = {
        create: (entity: Partial<NotificationEntity>): NotificationEntity =>
          Object.assign(new NotificationEntity(), entity),
        save: (
          entityOrEntities: NotificationEntity | NotificationEntity[],
        ): Promise<NotificationEntity | NotificationEntity[]> => {
          saved.push(
            ...(Array.isArray(entityOrEntities)
              ? entityOrEntities
              : [entityOrEntities]),
          );

          return Promise.resolve(entityOrEntities);
        },
      } as unknown as Repository<NotificationEntity>;
      const service = new NotificationService(
        notificationRepository,
        {
          findOne: (): Promise<NotificationPreferenceEntity | null> =>
            Promise.resolve(
              Object.assign(new NotificationPreferenceEntity(), {
                emailDigestMode: NotificationDigestModeEnum.INSTANT,
                emailEnabled: true,
                inAppEnabled: true,
                memberId: 'member-a',
                quietHoursEnd: null,
                quietHoursStart: null,
                ...preference,
              }),
            ),
        } as unknown as Repository<NotificationPreferenceEntity>,
        createRepository<TaskEntity>(),
        createRepository<TaskCandidateEntity>(),
        createRepository<ApprovalInstanceEntity>(),
        createRepository<ActivityLogEntity>(),
        {
          deliverNotification: (
            notification: NotificationEntity,
          ): Promise<boolean> => {
            delivered.push(notification);

            return Promise.resolve(true);
          },
        } as unknown as NotificationDeliveryService,
        {
          get: (
            token: unknown,
          ): BPMNotificationObserver | BPMBusinessCalendar => {
            if (token === BPM_NOTIFICATION_OBSERVER) {
              return {
                onNotificationsCreated: (event): void => {
                  events.push(event);
                },
              };
            }

            if (token === BPM_BUSINESS_CALENDAR && calendarTimeZone) {
              return {
                isBusinessDay: (): boolean => true,
                timeZone: calendarTimeZone,
              };
            }

            throw new Error('Unexpected ModuleRef lookup');
          },
        } as unknown as ModuleRef,
        {
          ...DEFAULT_BPM_NOTIFICATION_OPTIONS,
          emailEnabled: true,
          // Explicit unless a test is exercising the calendar fallback.
          quietHoursTimeZone: calendarTimeZone ? null : 'Asia/Taipei',
          ...options,
        },
      );

      const assign = async (): Promise<void> => {
        const instance = createApprovalInstance();
        const sourceNode = instance.workflowSnapshot.nodes.find(
          (candidate): candidate is UserTaskNode =>
            candidate.type === 'userTask',
        );

        if (!sourceNode) {
          throw new Error('Preference fixture must contain a user task');
        }

        const node: UserTaskNode = {
          ...sourceNode,
          data: {
            ...sourceNode.data,
            notification: { channels: [...channels] },
          },
        };

        await service.createTaskAssignedNotification({
          instance,
          manager: undefined as unknown as EntityManager,
          node,
          task: Object.assign(new TaskEntity(), {
            assigneeMemberId: 'member-a',
            id: 'task-preference',
            instanceId: instance.id,
            nodeId: node.id,
            originalAssigneeMemberId: 'member-a',
          }),
        });
      };

      return { assign, delivered, events, saved, service };
    }

    afterEach((): void => {
      jest.useRealTimers();
    });

    it('records an in-app notification even when the member turned in-app off', async (): Promise<void> => {
      const { assign, events, saved } = createPreferenceHarness({
        preference: { inAppEnabled: false },
      });

      await assign();

      // The whole point: silencing must not destroy the record. Before this,
      // an afternoon of quiet left the notification centre empty afterwards.
      expect(saved).toHaveLength(1);
      expect(saved[0]).toEqual(
        expect.objectContaining({
          channel: NotificationChannelEnum.IN_APP,
          silenced: true,
          status: NotificationStatusEnum.SENT,
        }),
      );
      // And the host still hears about it, so it can record quietly instead of
      // never learning the notification existed.
      expect(events).toHaveLength(1);
    });

    it('silences an in-app notification that arrives inside quiet hours', async (): Promise<void> => {
      jest.useFakeTimers();
      // 23:30 Taipei.
      jest.setSystemTime(new Date('2026-08-18T15:30:00.000Z'));

      const { assign, saved } = createPreferenceHarness({
        preference: { quietHoursEnd: '08:00', quietHoursStart: '22:00' },
      });

      await assign();

      expect(saved[0]).toEqual(expect.objectContaining({ silenced: true }));
    });

    it('announces an in-app notification that arrives outside quiet hours', async (): Promise<void> => {
      jest.useFakeTimers();
      // 09:00 Taipei.
      jest.setSystemTime(new Date('2026-08-18T01:00:00.000Z'));

      const { assign, saved } = createPreferenceHarness({
        preference: { quietHoursEnd: '08:00', quietHoursStart: '22:00' },
      });

      await assign();

      expect(saved[0]).toEqual(expect.objectContaining({ silenced: false }));
    });

    it('holds an email raised inside quiet hours until the window closes', async (): Promise<void> => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-08-18T15:30:00.000Z'));

      const { assign, delivered, saved } = createPreferenceHarness({
        channels: [NotificationChannelEnum.EMAIL],
        preference: { quietHoursEnd: '08:00', quietHoursStart: '22:00' },
      });

      await assign();

      expect(saved[0]).toEqual(
        expect.objectContaining({
          channel: NotificationChannelEnum.EMAIL,
          // 08:00 Taipei the next morning.
          nextRetryAt: new Date('2026-08-19T00:00:00.000Z'),
          status: NotificationStatusEnum.PENDING,
        }),
      );
      // Held, not dropped — and not pushed out immediately either.
      expect(delivered).toHaveLength(0);
    });

    it('holds a daily-digest email until the next digest hour', async (): Promise<void> => {
      jest.useFakeTimers();
      // 14:00 Taipei, past the 09:00 digest hour.
      jest.setSystemTime(new Date('2026-08-18T06:00:00.000Z'));

      const { assign, delivered, saved } = createPreferenceHarness({
        channels: [NotificationChannelEnum.EMAIL],
        preference: { emailDigestMode: NotificationDigestModeEnum.DAILY },
      });

      await assign();

      expect(saved[0].nextRetryAt).toEqual(
        new Date('2026-08-19T01:00:00.000Z'),
      );
      expect(delivered).toHaveLength(0);
    });

    it('sends an instant email straight away when no window defers it', async (): Promise<void> => {
      const { assign, delivered, saved } = createPreferenceHarness({
        channels: [NotificationChannelEnum.EMAIL],
      });

      await assign();

      expect(saved[0].nextRetryAt).toBeNull();
      expect(delivered).toHaveLength(1);
    });

    it('reads quiet hours in the registered calendar zone when none is configured', async (): Promise<void> => {
      jest.useFakeTimers();
      // 14:56 Taipei — the middle of a working afternoon, but 06:56 in UTC,
      // which falls inside a 20:00–08:00 window. A host that registered a
      // Taiwan calendar must not have its afternoon silenced by BPM defaulting
      // the zone to UTC.
      jest.setSystemTime(new Date('2026-08-18T06:56:00.000Z'));

      const { assign, saved } = createPreferenceHarness({
        calendarTimeZone: 'Asia/Taipei',
        preference: { quietHoursEnd: '08:00', quietHoursStart: '20:00' },
      });

      await assign();

      expect(saved[0]).toEqual(expect.objectContaining({ silenced: false }));
    });

    it('falls back to UTC when neither an option nor a calendar answers', async (): Promise<void> => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-08-18T06:56:00.000Z'));

      const { assign, saved } = createPreferenceHarness({
        options: { quietHoursTimeZone: null },
        preference: { quietHoursEnd: '08:00', quietHoursStart: '20:00' },
      });

      await assign();

      expect(saved[0]).toEqual(expect.objectContaining({ silenced: true }));
    });

    it('drops in-app rows only for the host-level kill switch', async (): Promise<void> => {
      const { assign, saved } = createPreferenceHarness({
        // `notificationInAppEnabled: false` is a wiring decision — "run BPM
        // without notification centre data" — not something a member can trip.
        options: { inAppEnabled: false },
      });

      await assign();

      expect(saved).toHaveLength(0);
    });
  });

  describe('BPM_NOTIFICATION_OBSERVER', () => {
    interface ObserverHarness {
      readonly events: BPMNotificationsCreatedEvent[];
      readonly service: NotificationService;
    }

    function createObserverHarness(onCreated?: () => void): ObserverHarness {
      const events: BPMNotificationsCreatedEvent[] = [];
      const observer: BPMNotificationObserver = {
        onNotificationsCreated: (event): void => {
          events.push(event);
          onCreated?.();
        },
      };
      const notificationRepository = {
        create: (entity: Partial<NotificationEntity>): NotificationEntity =>
          Object.assign(new NotificationEntity(), entity),
        save: (
          entityOrEntities: NotificationEntity | NotificationEntity[],
        ): Promise<NotificationEntity | NotificationEntity[]> =>
          Promise.resolve(entityOrEntities),
      } as unknown as Repository<NotificationEntity>;
      const moduleRef = {
        get: (token: unknown): unknown => {
          if (token === BPM_NOTIFICATION_OBSERVER) {
            return observer;
          }

          throw new Error('Unexpected ModuleRef lookup');
        },
      } as unknown as ModuleRef;
      const service = new NotificationService(
        notificationRepository,
        {
          findOne: (): Promise<NotificationPreferenceEntity | null> =>
            Promise.resolve(null),
        } as unknown as Repository<NotificationPreferenceEntity>,
        createRepository<TaskEntity>(),
        createRepository<TaskCandidateEntity>(),
        createRepository<ApprovalInstanceEntity>(),
        createRepository<ActivityLogEntity>(),
        createDeliveryService(),
        moduleRef,
      );

      return { events, service };
    }

    async function assignTask(
      service: NotificationService,
      manager?: EntityManager,
    ): Promise<void> {
      const instance = createApprovalInstance();
      const node = instance.workflowSnapshot.nodes.find(
        (candidate): candidate is UserTaskNode => candidate.type === 'userTask',
      );

      if (!node) {
        throw new Error('Observer fixture must contain a user task');
      }

      await service.createTaskAssignedNotification({
        instance,
        manager: manager as unknown as EntityManager,
        node,
        task: Object.assign(new TaskEntity(), {
          assigneeMemberId: 'member-a',
          id: 'task-observer',
          instanceId: instance.id,
          nodeId: node.id,
          originalAssigneeMemberId: 'member-a',
        }),
      });
    }

    it('reports in-app rows, which never reach the delivery dispatcher', async (): Promise<void> => {
      const { events, service } = createObserverHarness();

      await assignTask(service);

      expect(events).toHaveLength(1);
      expect(
        events[0]?.notifications.some(
          (notification) =>
            notification.channel === NotificationChannelEnum.IN_APP,
        ),
      ).toBe(true);
    });

    it('lifts the routing fields out of the rows', async (): Promise<void> => {
      // A host routing an SSE push should not have to unpack a row to learn
      // what happened or which instance it belongs to.
      const { events, service } = createObserverHarness();

      await assignTask(service);

      const event = events[0];

      expect(event?.type).toBe(NotificationTypeEnum.TASK_ASSIGNED);
      expect(event?.taskId).toBe('task-observer');
      expect(event?.instanceId).toBe(event?.notifications[0]?.instanceId);
      // Every row in a batch shares the type the event reports.
      expect(
        event?.notifications.every(
          (notification) => notification.type === event.type,
        ),
      ).toBe(true);
    });

    it('passes the batch in one call rather than one call per row', async (): Promise<void> => {
      const { events, service } = createObserverHarness();

      await assignTask(service);

      expect(events).toHaveLength(1);
      expect(events[0]?.notifications.length).toBeGreaterThan(0);
    });

    it('hands over the manager so a host can wait for the commit', async (): Promise<void> => {
      const { events, service } = createObserverHarness();
      const manager = {
        getRepository: (): unknown => ({
          create: (entity: Partial<NotificationEntity>): NotificationEntity =>
            Object.assign(new NotificationEntity(), entity),
          findOne: (): Promise<null> => Promise.resolve(null),
          save: (
            entityOrEntities: NotificationEntity | NotificationEntity[],
          ): Promise<NotificationEntity | NotificationEntity[]> =>
            Promise.resolve(entityOrEntities),
        }),
      } as unknown as EntityManager;

      // Rows written inside a caller-supplied transaction are not committed
      // yet, so the host needs the manager to defer its push.
      await assignTask(service, manager);

      expect(events[0]?.manager).toBe(manager);
    });

    it('omits the manager when BPM owned the write', async (): Promise<void> => {
      const { events, service } = createObserverHarness();

      await assignTask(service);

      expect(events[0]?.manager).toBeUndefined();
    });

    it('swallows observer failures so they cannot roll back the engine', async (): Promise<void> => {
      const { service } = createObserverHarness((): never => {
        throw new Error('host SSE broker is down');
      });

      await expect(assignTask(service)).resolves.toBeUndefined();
    });
  });

  it('derives the rejection policy for legacy task notifications', async (): Promise<void> => {
    const notification = createNotification('notification-legacy-policy');
    const instance = createApprovalInstance();
    const sourceNode = instance.workflowSnapshot.nodes.find(
      (node): node is UserTaskNode => node.type === 'userTask',
    );

    if (!sourceNode) {
      throw new Error('Legacy notification fixture must contain a user task');
    }

    const task = Object.assign(new TaskEntity(), {
      id: notification.taskId,
      instanceId: instance.id,
      nodeId: sourceNode.id,
    });
    instance.workflowSnapshot = {
      ...instance.workflowSnapshot,
      nodes: instance.workflowSnapshot.nodes.map((node) =>
        node.id === sourceNode.id
          ? { ...sourceNode, data: { ...sourceNode.data, allowReject: false } }
          : node,
      ),
    };
    const service = new NotificationService(
      {
        find: (): Promise<readonly NotificationEntity[]> =>
          Promise.resolve([notification]),
      } as unknown as Repository<NotificationEntity>,
      createRepository<NotificationPreferenceEntity>(),
      {
        find: (): Promise<readonly TaskEntity[]> => Promise.resolve([task]),
      } as unknown as Repository<TaskEntity>,
      createRepository<TaskCandidateEntity>(),
      {
        find: (): Promise<readonly ApprovalInstanceEntity[]> =>
          Promise.resolve([instance]),
      } as unknown as Repository<ApprovalInstanceEntity>,
      createRepository<ActivityLogEntity>(),
      createDeliveryService(),
      createModuleRef(),
    );

    const [listedNotification] = await service.listNotifications({
      includeRead: true,
      recipientMemberId: notification.recipientMemberId,
    });

    expect(listedNotification?.allowReject).toBe(false);
  });

  it('creates SLA notifications for candidate group task members', async (): Promise<void> => {
    const savedNotifications: NotificationEntity[] = [];
    const notificationRepository = {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      findOne: (): Promise<NotificationEntity | null> => Promise.resolve(null),
      save: (
        entityOrEntities: NotificationEntity | NotificationEntity[],
      ): Promise<NotificationEntity | NotificationEntity[]> => {
        const entities = Array.isArray(entityOrEntities)
          ? entityOrEntities
          : [entityOrEntities];

        savedNotifications.push(...entities);

        return Promise.resolve(entityOrEntities);
      },
    } as unknown as Repository<NotificationEntity>;
    const task = Object.assign(new TaskEntity(), {
      assigneeMemberId: null,
      createdAt: new Date('2026-05-10T08:00:00.000Z'),
      id: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
      instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
      nodeId: 'task_review',
      slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
      status: TaskStatusEnum.PENDING,
    });
    const service = new NotificationService(
      notificationRepository,
      {
        findOne: (): Promise<NotificationPreferenceEntity | null> =>
          Promise.resolve(null),
      } as unknown as Repository<NotificationPreferenceEntity>,
      {
        find: (): Promise<readonly TaskEntity[]> => Promise.resolve([task]),
        findOne: (options: FindOneById): Promise<TaskEntity | null> =>
          Promise.resolve(findTaskById([task], options)),
      } as unknown as Repository<TaskEntity>,
      {
        find: (): Promise<readonly TaskCandidateEntity[]> =>
          Promise.resolve([
            createTaskCandidate('candidate-1', 'member-a'),
            createTaskCandidate('candidate-2', 'member-b'),
            createTaskCandidate(
              'candidate-3',
              'member-cancelled',
              TaskCandidateStatusEnum.CANCELLED,
            ),
          ]),
      } as unknown as Repository<TaskCandidateEntity>,
      {
        findOne: (): Promise<ApprovalInstanceEntity> =>
          Promise.resolve(createApprovalInstance()),
      } as unknown as Repository<ApprovalInstanceEntity>,
      {
        create: (entity: Partial<ActivityLogEntity>): ActivityLogEntity =>
          Object.assign(new ActivityLogEntity(), entity),
        save: (entity: ActivityLogEntity): Promise<ActivityLogEntity> =>
          Promise.resolve(entity),
      } as unknown as Repository<ActivityLogEntity>,
      createDeliveryService(),
      createModuleRef(),
    );

    await expect(
      service.runSlaScan(new Date('2026-05-10T09:01:00.000Z')),
    ).resolves.toEqual({ overdueCount: 1, warningCount: 0 });
    expect(
      savedNotifications.map((notification) => notification.recipientMemberId),
    ).toEqual(['member-a', 'member-b']);
    expect(savedNotifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          payload: expect.objectContaining({ recipientMemberId: 'member-a' }),
          type: NotificationTypeEnum.SLA_OVERDUE,
        }),
        expect.objectContaining({
          payload: expect.objectContaining({ recipientMemberId: 'member-b' }),
          type: NotificationTypeEnum.SLA_OVERDUE,
        }),
      ]),
    );
  });
  describe('SLA warning window', () => {
    // A later SEQUENTIAL signer is activated long after the task was created
    // (created 08:00, activated 18:00, due 20:00, warn at 50%).
    const createdAt = new Date('2026-05-10T08:00:00.000Z');
    const slaStartedAt = new Date('2026-05-10T18:00:00.000Z');
    const slaDueAt = new Date('2026-05-10T20:00:00.000Z');
    const buildTask = (startedAt: Date | null): TaskEntity =>
      Object.assign(new TaskEntity(), {
        assigneeMemberId: 'member-b',
        createdAt,
        id: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
        instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
        nodeId: 'task_review',
        slaDueAt,
        slaStartedAt: startedAt,
        status: TaskStatusEnum.PENDING,
      });

    it('measures the warning point from when the window started, not from task creation', async (): Promise<void> => {
      const service = createSlaScanService(buildTask(slaStartedAt));

      await expect(
        service.runSlaScan(new Date('2026-05-10T18:30:00.000Z')),
      ).resolves.toEqual({ overdueCount: 0, warningCount: 0 });
      await expect(
        service.runSlaScan(new Date('2026-05-10T19:01:00.000Z')),
      ).resolves.toEqual({ overdueCount: 0, warningCount: 1 });
    });

    it('falls back to the creation time when the window start is not recorded', async (): Promise<void> => {
      const service = createSlaScanService(buildTask(null));

      // 08:00 + (20:00 - 08:00) * 0.5 = 14:00
      await expect(
        service.runSlaScan(new Date('2026-05-10T13:59:00.000Z')),
      ).resolves.toEqual({ overdueCount: 0, warningCount: 0 });
      await expect(
        service.runSlaScan(new Date('2026-05-10T14:01:00.000Z')),
      ).resolves.toEqual({ overdueCount: 0, warningCount: 1 });
    });
  });

  it('escalates an overdue task once and stamps the escalation reason', async (): Promise<void> => {
    const fixture = createEscalationFixture({ delegationChain: [] });

    await expect(
      fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z')),
    ).resolves.toEqual({ overdueCount: 1, warningCount: 0 });
    expect(fixture.decideTask).toHaveBeenCalledTimes(1);
    expect(fixture.decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        action: TaskDecisionActionEnum.TRANSFERRED,
        taskId: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
        transferToMemberId: 'member-manager',
      }),
      { transferReason: SLA_ESCALATION_DELEGATION_REASON },
    );
  });

  describe('escalating past managers the stage keeps out', (): void => {
    const scanAt = new Date('2026-05-10T09:01:00.000Z');

    it('goes on to the next manager up', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        excludedMemberIds: ['member-manager', 'member-director'],
        managers: {
          'member-a': 'member-manager',
          'member-director': 'member-ceo',
          'member-manager': 'member-director',
        },
      });

      await fixture.service.runSlaScan(scanAt);

      expect(fixture.decideTask).toHaveBeenCalledWith(
        expect.objectContaining({ transferToMemberId: 'member-ceo' }),
        { transferReason: SLA_ESCALATION_DELEGATION_REASON },
      );
    });

    it.each([
      ['nobody is above them', { 'member-a': 'member-manager' }],
      [
        'the managers point at each other',
        {
          'member-a': 'member-manager',
          'member-director': 'member-manager',
          'member-manager': 'member-director',
        },
      ],
      [
        'the way up leads back to the approver',
        { 'member-a': 'member-manager', 'member-manager': 'member-a' },
      ],
    ])(
      'leaves the task where it is and records it when %s',
      async (_name, managers): Promise<void> => {
        const fixture = createEscalationFixture({
          delegationChain: [],
          excludedMemberIds: ['member-manager', 'member-director'],
          managers: managers as Readonly<Record<string, string>>,
        });

        await fixture.service.runSlaScan(scanAt);

        expect(fixture.decideTask).not.toHaveBeenCalled();
        expect(fixture.savedActivityLogs).toContainEqual(
          expect.objectContaining({
            payload: expect.objectContaining({ escalationSkipped: true }),
          }),
        );
      },
    );
  });

  it('does not escalate again once the delegation chain records an escalation', async (): Promise<void> => {
    // The escalated task inherits the chain and keeps the elapsed due date, so
    // without the marker every later scan would escalate one level further.
    const fixture = createEscalationFixture({
      delegationChain: [
        {
          from: 'member-a',
          reason: SLA_ESCALATION_DELEGATION_REASON,
          ruleId: null,
          to: 'member-manager',
        },
      ],
    });

    await expect(
      fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z')),
    ).resolves.toEqual({ overdueCount: 1, warningCount: 0 });
    expect(fixture.decideTask).not.toHaveBeenCalled();
  });

  it('still escalates a task whose chain only holds a manual transfer', async (): Promise<void> => {
    const fixture = createEscalationFixture({
      delegationChain: [
        {
          from: 'member-a',
          reason: 'MANUAL_TRANSFER',
          ruleId: null,
          to: 'member-b',
        },
      ],
    });

    await fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z'));

    expect(fixture.decideTask).toHaveBeenCalledTimes(1);
  });

  describe('marking an SLA decision on the engine call', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');

    it('tells the engine an auto-approval was the SLA timeout, so the decision log can say so', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      expect(fixture.decideTask).toHaveBeenCalledWith(
        expect.objectContaining({
          action: TaskDecisionActionEnum.APPROVED,
          taskId: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
        }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });

    it('does not mark an escalation transfer as automatic', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        onTimeout: 'ESCALATE',
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      expect(fixture.decideTask.mock.calls[0]?.[1]).toEqual({
        transferReason: SLA_ESCALATION_DELEGATION_REASON,
      });
      expect(fixture.decideTask.mock.calls[0]?.[1]).not.toHaveProperty(
        'automatic',
      );
    });

    it('does not decide anything on a reminder', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        onTimeout: 'REMIND',
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(fixture.decideTask).not.toHaveBeenCalled();
    });
  });

  describe('a task whose automatic approval failed and was then reassigned', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');
    const nextScanAt = new Date('2026-05-10T09:31:00.000Z');

    // The first scan fails in the engine (nothing to ask at the next stage);
    // the administrator then moves the seat; the next scan finds a holder who
    // never received the overdue notice, so the timeout action runs again.
    // What `reassignTask` leaves behind is pinned by the engine spec ("moves a
    // SINGLE task from its assignee in place" and "moves a non-assignee
    // candidate seat and leaves the assignee alone").
    it('approves again in the name of the new holder when the task has an assignee', async (): Promise<void> => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: 'member-a',
        candidates: [],
      });

      await expect(fixture.service.runSlaScan(overdueAt)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(fixture.decideTask).toHaveBeenCalledTimes(1);

      // A second scan changes nothing: the overdue notice already exists.
      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 0,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(1);

      fixture.reassign({ assigneeMemberId: 'member-new' });

      await expect(fixture.service.runSlaScan(nextScanAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({
          action: TaskDecisionActionEnum.APPROVED,
          decidedByMemberId: 'member-new',
        }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });

    it('never approves in the name of a seat on hold for a pre-approval', async (): Promise<void> => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: null,
        candidates: [
          Object.assign(createTaskCandidate('seat-held', 'member-a'), {
            status: TaskCandidateStatusEnum.ON_HOLD,
          }),
          Object.assign(createTaskCandidate('seat-open', 'member-b'), {
            createdAt: new Date('2026-05-10T09:10:00.000Z'),
          }),
        ],
      });

      // The fixture's first approval always fails; only its member matters.
      await expect(
        fixture.service.runSlaScan(overdueAt),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ decidedByMemberId: 'member-b' }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });

    it('approves again in the name of the seat that is open now when the task has no assignee', async (): Promise<void> => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: null,
        candidates: [createTaskCandidate('seat-old', 'member-a')],
      });

      await expect(fixture.service.runSlaScan(overdueAt)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ decidedByMemberId: 'member-a' }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );

      // The group task is reassigned: the old seat is closed, a new one opens
      // later, and the task still has no assignee.
      fixture.reassign({
        candidates: [
          Object.assign(createTaskCandidate('seat-old', 'member-a'), {
            status: TaskCandidateStatusEnum.TRANSFERRED,
          }),
          Object.assign(createTaskCandidate('seat-new', 'member-new'), {
            createdAt: new Date('2026-05-10T09:10:00.000Z'),
          }),
        ],
      });

      // Not as the seat that was replaced: the engine refuses that member (see
      // "refuses the old holder of a reassigned group task" in the engine
      // spec), and the refusal ended the scan with an error.
      await expect(fixture.service.runSlaScan(nextScanAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ decidedByMemberId: 'member-new' }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });
  });

  describe('a timeout approval on a task whose holder changes afterwards', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');
    const nextScanAt = new Date('2026-05-10T09:31:00.000Z');
    const signedSeat = createTaskCandidate(
      'seat-a',
      'member-a',
      TaskCandidateStatusEnum.COMPLETED,
    );
    const transferredSeat = createTaskCandidate(
      'seat-c',
      'member-c',
      TaskCandidateStatusEnum.TRANSFERRED,
    );
    const newSeat = createTaskCandidate('seat-d', 'member-d');

    it.each(['PARALLEL_ALL', 'QUORUM'])(
      'does not sign for a second member of a %s task',
      async (policyType): Promise<void> => {
        const fixture = createReassignmentFixture({
          assigneeMemberId: null,
          candidates: [
            createTaskCandidate('seat-a', 'member-a'),
            createTaskCandidate('seat-b', 'member-b'),
            createTaskCandidate('seat-c', 'member-c'),
          ],
          firstApprovalFails: false,
          policyType,
        });

        await fixture.service.runSlaScan(overdueAt);
        fixture.reassign({
          assigneeMemberId: 'member-a',
          candidates: [
            signedSeat,
            createTaskCandidate('seat-b', 'member-b'),
            transferredSeat,
            newSeat,
          ],
        });

        await expect(fixture.service.runSlaScan(nextScanAt)).resolves.toEqual({
          overdueCount: 1,
          warningCount: 0,
        });
        expect(fixture.readNotifiedMemberIds()).toContain('member-d');
        expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      },
    );

    it('tries a failed group approval again, and stops once one goes through', async (): Promise<void> => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: null,
        candidates: [createTaskCandidate('seat-a', 'member-a')],
        policyType: 'PARALLEL_ALL',
      });

      await expect(
        fixture.service.runSlaScan(overdueAt),
      ).rejects.toBeInstanceOf(ConflictException);
      fixture.reassign({
        candidates: [createTaskCandidate('seat-b', 'member-b')],
      });
      await fixture.service.runSlaScan(nextScanAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ decidedByMemberId: 'member-b' }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );

      fixture.reassign({ candidates: [newSeat] });
      await fixture.service.runSlaScan(nextScanAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
    });

    it('still approves the next turn of a SEQUENTIAL task', async (): Promise<void> => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: 'member-a',
        candidates: [],
        firstApprovalFails: false,
        policyType: 'SEQUENTIAL',
      });

      await fixture.service.runSlaScan(overdueAt);
      fixture.reassign({ assigneeMemberId: 'member-b' });
      await fixture.service.runSlaScan(nextScanAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ decidedByMemberId: 'member-b' }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });
  });

  describe('escalating a task that several members sign', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');
    const groupTask = Object.assign(new TaskEntity(), {
      // Signed first, so still the assignee.
      assigneeMemberId: 'member-a',
      createdAt: new Date('2026-05-10T08:00:00.000Z'),
      decisionPolicySnapshot: { type: 'PARALLEL_ALL' },
      delegationChain: [],
      id: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
      instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
      nodeId: 'task_review',
      slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
      status: TaskStatusEnum.IN_PROGRESS,
    });
    const seat = (
      memberId: string,
      status: TaskCandidateStatusEnum = TaskCandidateStatusEnum.PENDING,
      delegationChain: TaskCandidateEntity['delegationChain'] = [],
    ): TaskCandidateEntity =>
      Object.assign(createTaskCandidate(`seat-${memberId}`, memberId, status), {
        delegationChain,
      });
    const signed = seat('member-a', TaskCandidateStatusEnum.COMPLETED);

    it('moves the seat of a member who has not signed', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        managers: { 'member-b': 'manager-b' },
        seats: [signed, seat('member-b'), seat('member-c')],
        tasks: [groupTask],
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      expect(fixture.decideTask).toHaveBeenCalledWith(
        expect.objectContaining({
          decidedByMemberId: 'member-b',
          transferToMemberId: 'manager-b',
        }),
        { transferReason: SLA_ESCALATION_DELEGATION_REASON },
      );
    });

    it('does so once, though only the seat records it', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        delegationChain: [],
        managers: { 'manager-b': 'director', 'member-c': 'manager-c' },
        seats: [
          signed,
          seat('member-b', TaskCandidateStatusEnum.TRANSFERRED),
          seat('member-c'),
          seat('manager-b', TaskCandidateStatusEnum.PENDING, [
            {
              from: 'member-b',
              reason: SLA_ESCALATION_DELEGATION_REASON,
              ruleId: null,
              to: 'manager-b',
            },
          ]),
        ],
        tasks: [groupTask],
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.decideTask).not.toHaveBeenCalled();
    });

    it.each([
      ['already signed', 'member-a'],
      ['is one of the signers left', 'member-c'],
    ])(
      'leaves the seat where it is when the manager %s',
      async (_name, manager): Promise<void> => {
        const fixture = createEscalationFixture({
          delegationChain: [],
          managers: { 'member-b': manager },
          seats: [signed, seat('member-b'), seat('member-c')],
          tasks: [groupTask],
        });

        await fixture.service.runSlaScan(overdueAt);

        expect(fixture.decideTask).not.toHaveBeenCalled();
        expect(fixture.savedActivityLogs.at(-1)?.payload).toMatchObject({
          escalationSkipped: true,
        });
      },
    );
  });

  describe('a task that some of its members already signed', (): void => {
    // The engine leaves the first signer as the assignee of a PARALLEL_ALL or
    // QUORUM task that stays open for the others.
    const createPartlySignedFixture = (): ReturnType<
      typeof createReassignmentFixture
    > => {
      const fixture = createReassignmentFixture({
        assigneeMemberId: 'member-a',
        candidates: [
          createTaskCandidate(
            'seat-a',
            'member-a',
            TaskCandidateStatusEnum.COMPLETED,
          ),
          createTaskCandidate('seat-b', 'member-b'),
          createTaskCandidate('seat-c', 'member-c'),
        ],
      });

      fixture.decideTask.mockReset().mockResolvedValue({});

      return fixture;
    };

    it('names each recipient as the holder in their own overdue notice', async (): Promise<void> => {
      const fixture = createPartlySignedFixture();

      await fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z'));

      fixture.readNotifications().forEach((notification): void => {
        expect(notification.payload['assigneeMemberId']).toBe(
          notification.recipientMemberId,
        );
        expect(notification.body).toContain(
          `處理者：${notification.recipientMemberId}。`,
        );
      });
      expect(fixture.readNotifications()).toHaveLength(2);
    });

    it('warns the members who have not signed', async (): Promise<void> => {
      const fixture = createPartlySignedFixture();

      await expect(
        fixture.service.runSlaScan(new Date('2026-05-10T08:45:00.000Z')),
      ).resolves.toEqual({ overdueCount: 0, warningCount: 1 });
      expect(fixture.readNotifiedMemberIds()).toEqual(['member-b', 'member-c']);
    });

    it('notifies them, and approves as one of them, once overdue', async (): Promise<void> => {
      const fixture = createPartlySignedFixture();

      await fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z'));

      expect(fixture.readNotifiedMemberIds()).toEqual(['member-b', 'member-c']);
      expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      expect(fixture.decideTask).toHaveBeenCalledWith(
        expect.objectContaining({
          action: TaskDecisionActionEnum.APPROVED,
          decidedByMemberId: 'member-b',
        }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });
  });

  it('expires the instance instead of cancelling it in the initiator name', async (): Promise<void> => {
    const fixture = createEscalationFixture({
      delegationChain: [],
      onTimeout: 'TERMINATE_INSTANCE',
    });

    await fixture.service.runSlaScan(new Date('2026-05-10T09:01:00.000Z'));

    expect(fixture.cancelApprovalInstance).not.toHaveBeenCalled();
    expect(fixture.expireApprovalInstance).toHaveBeenCalledWith({
      comment: 'SLA timeout terminated this instance.',
      instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
      nodeId: 'task_review',
      taskId: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
    });
  });
  describe('a task that closed after the scan listed it', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');
    const instanceId = 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2';
    const firstTaskId = 'f4fae7b0-eab0-40de-8dfa-7dfbff746980';
    const secondTaskId = '0b7d2c1e-6a4f-4e3b-9c8d-2f1a3b4c5d6e';

    const buildTask = (id: string, status: TaskStatusEnum): TaskEntity =>
      Object.assign(new TaskEntity(), {
        assigneeMemberId: 'member-a',
        createdAt: new Date('2026-05-10T08:00:00.000Z'),
        delegationChain: [],
        id,
        instanceId,
        nodeId: 'task_review',
        slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
        status,
      });

    // Decided, or cancelled by a signer's recall, between the scan listing its
    // candidates and reaching this one.
    it.each(['AUTO_APPROVE', 'ESCALATE', 'TERMINATE_INSTANCE'] as const)(
      'sends no overdue notice and runs no %s',
      async (onTimeout): Promise<void> => {
        const fixture = createEscalationFixture({
          delegationChain: [],
          onTimeout,
          readTask: (id): TaskEntity => buildTask(id, TaskStatusEnum.CANCELLED),
          tasks: [buildTask(firstTaskId, TaskStatusEnum.PENDING)],
        });

        await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
          overdueCount: 0,
          warningCount: 0,
        });
        expect(fixture.decideTask).not.toHaveBeenCalled();
        expect(fixture.expireApprovalInstance).not.toHaveBeenCalled();
      },
    );

    it('goes on to the next task when the engine refuses one that closed after the re-read', async (): Promise<void> => {
      // The first task is still open when the scan reads it back, then closes
      // before the engine's lock: the engine refuses it as no longer pending.
      let firstTaskClosed = false;
      const fixture = createEscalationFixture({
        decideTaskImpl: jest
          .fn((): Promise<Record<string, unknown>> => Promise.resolve({}))
          .mockImplementationOnce((): Promise<Record<string, unknown>> => {
            firstTaskClosed = true;

            return Promise.reject(new ConflictException('Task is not pending'));
          }),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
        readTask: (id): TaskEntity =>
          buildTask(
            id,
            id === firstTaskId && firstTaskClosed
              ? TaskStatusEnum.COMPLETED
              : TaskStatusEnum.PENDING,
          ),
        tasks: [
          buildTask(firstTaskId, TaskStatusEnum.PENDING),
          buildTask(secondTaskId, TaskStatusEnum.PENDING),
        ],
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 2,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ taskId: secondTaskId }),
        { automatic: 'SLA_AUTO_APPROVE' },
      );
    });
  });

  describe('claiming a task against another scan', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');

    // Stands in for `taskRepository.manager`: each transaction answers the
    // claim query with `claimed`, and the log records when it opened, when
    // the engine was asked to act, and when it closed.
    const createClaimManager = (
      claimed: boolean,
      log: string[],
    ): Readonly<Record<string, unknown>> => ({
      transaction: async (
        work: (manager: {
          readonly query: (
            sql: string,
            parameters: readonly unknown[],
          ) => Promise<readonly { readonly claimed: boolean }[]>;
        }) => Promise<unknown>,
      ): Promise<unknown> => {
        log.push('open');

        try {
          return await work({
            query: (
              sql: string,
              parameters: readonly unknown[],
            ): Promise<readonly { readonly claimed: boolean }[]> => {
              log.push(`${sql} ${String(parameters[0])}`);

              return Promise.resolve([{ claimed }]);
            },
          });
        } finally {
          log.push('close');
        }
      },
    });

    it('holds the claim until the timeout action has run', async (): Promise<void> => {
      const log: string[] = [];
      const fixture = createEscalationFixture({
        decideTaskImpl: (): Promise<Record<string, unknown>> => {
          log.push('decide');

          return Promise.resolve({});
        },
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
        taskManager: createClaimManager(true, log),
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(log).toEqual([
        'open',
        'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS claimed bpm-sla:f4fae7b0-eab0-40de-8dfa-7dfbff746980',
        'decide',
        'close',
      ]);
    });

    it('leaves a task another scan holds alone', async (): Promise<void> => {
      const log: string[] = [];
      const fixture = createEscalationFixture({
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
        taskManager: createClaimManager(false, log),
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 0,
        warningCount: 0,
      });
      expect(fixture.decideTask).not.toHaveBeenCalled();
      expect(log).toEqual([
        'open',
        'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS claimed bpm-sla:f4fae7b0-eab0-40de-8dfa-7dfbff746980',
        'close',
      ]);
    });
  });

  describe('SLA auto-approve refused by the instance guard', (): void => {
    const overdueAt = new Date('2026-05-10T09:01:00.000Z');
    const instanceId = 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2';
    const taskId = 'f4fae7b0-eab0-40de-8dfa-7dfbff746980';
    const secondTaskId = '0b7d2c1e-6a4f-4e3b-9c8d-2f1a3b4c5d6e';

    const refusingGuard = (code?: string): BPMInstanceGuard => ({
      check: (): Promise<readonly BPMInstanceGuardIssue[]> =>
        Promise.resolve([
          {
            ...(code === undefined ? {} : { code }),
            message: '簽核前需完成簽章',
            path: 'signature',
            reason: 'HOST_RULE',
          },
        ]),
    });
    const hangingGuard: BPMInstanceGuard = {
      check: (): Promise<readonly BPMInstanceGuardIssue[]> =>
        new Promise((): void => undefined),
    };
    const brokenGuard: BPMInstanceGuard = {
      check: (): Promise<readonly BPMInstanceGuardIssue[]> =>
        Promise.reject(new Error('guard backend unreachable')),
    };

    const buildOverdueTask = (id: string): TaskEntity =>
      Object.assign(new TaskEntity(), {
        assigneeMemberId: 'member-a',
        createdAt: new Date('2026-05-10T08:00:00.000Z'),
        delegationChain: [],
        id,
        instanceId,
        nodeId: 'task_review',
        slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
        status: TaskStatusEnum.PENDING,
      });

    it('keeps the task open and records the refusal with the first issue code', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: createGuardedDecision(
          refusingGuard('SIGNATURE_REQUIRED'),
          1000,
        ),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(1);
      expect(fixture.cancelApprovalInstance).not.toHaveBeenCalled();
      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledTimes(1);
      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledWith({
        instanceId,
        reason: 'SIGNATURE_REQUIRED',
        taskId,
      });
    });

    it('records HOST_RULE when the refused issue carries no code', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: createGuardedDecision(refusingGuard(), 1000),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledWith({
        instanceId,
        reason: 'HOST_RULE',
        taskId,
      });
    });

    it('keeps the task open and records BPM_INSTANCE_GUARD_TIMEOUT when the guard does not answer', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: createGuardedDecision(hangingGuard, 1),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 1,
        warningCount: 0,
      });
      expect(fixture.cancelApprovalInstance).not.toHaveBeenCalled();
      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledWith({
        instanceId,
        reason: 'BPM_INSTANCE_GUARD_TIMEOUT',
        taskId,
      });
    });

    it('records BPM_INSTANCE_GUARD_FAILED when the guard throws', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: createGuardedDecision(brokenGuard, 1000),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await fixture.service.runSlaScan(overdueAt);

      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledWith({
        instanceId,
        reason: 'BPM_INSTANCE_GUARD_FAILED',
        taskId,
      });
    });

    it('rethrows a failure that is not a guard error and records nothing', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: (): Promise<Record<string, unknown>> =>
          Promise.reject(new Error('database connection lost')),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await expect(fixture.service.runSlaScan(overdueAt)).rejects.toThrow(
        'database connection lost',
      );
      expect(fixture.recordTaskAutoDecisionFailed).not.toHaveBeenCalled();
    });

    it('rethrows an HttpException the guard did not raise and records nothing', async (): Promise<void> => {
      const fixture = createEscalationFixture({
        decideTaskImpl: (): Promise<Record<string, unknown>> =>
          Promise.reject(new ConflictException('task already decided')),
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
      });

      await expect(fixture.service.runSlaScan(overdueAt)).rejects.toThrow(
        ConflictException,
      );
      expect(fixture.recordTaskAutoDecisionFailed).not.toHaveBeenCalled();
    });

    it('keeps scanning after a refused task and decides the next overdue task', async (): Promise<void> => {
      const refused = createGuardedDecision(
        refusingGuard('SIGNATURE_REQUIRED'),
        1000,
      );
      let decisionCount = 0;
      const fixture = createEscalationFixture({
        decideTaskImpl: (): Promise<Record<string, unknown>> => {
          decisionCount += 1;

          return decisionCount === 1 ? refused() : Promise.resolve({});
        },
        delegationChain: [],
        onTimeout: 'AUTO_APPROVE',
        tasks: [buildOverdueTask(taskId), buildOverdueTask(secondTaskId)],
      });

      await expect(fixture.service.runSlaScan(overdueAt)).resolves.toEqual({
        overdueCount: 2,
        warningCount: 0,
      });
      expect(fixture.decideTask).toHaveBeenCalledTimes(2);
      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledTimes(1);
      expect(fixture.recordTaskAutoDecisionFailed).toHaveBeenCalledWith({
        instanceId,
        reason: 'SIGNATURE_REQUIRED',
        taskId,
      });
    });
  });
});

function createSlaScanService(task: TaskEntity): NotificationService {
  return new NotificationService(
    {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      findOne: (): Promise<NotificationEntity | null> => Promise.resolve(null),
      save: (entity: NotificationEntity): Promise<NotificationEntity> =>
        Promise.resolve(entity),
    } as unknown as Repository<NotificationEntity>,
    {
      findOne: (): Promise<NotificationPreferenceEntity | null> =>
        Promise.resolve(null),
    } as unknown as Repository<NotificationPreferenceEntity>,
    {
      find: (): Promise<readonly TaskEntity[]> => Promise.resolve([task]),
      findOne: (options: FindOneById): Promise<TaskEntity | null> =>
        Promise.resolve(findTaskById([task], options)),
    } as unknown as Repository<TaskEntity>,
    createRepository<TaskCandidateEntity>(),
    {
      findOne: (): Promise<ApprovalInstanceEntity> =>
        Promise.resolve(createApprovalInstance()),
    } as unknown as Repository<ApprovalInstanceEntity>,
    {
      create: (entity: Partial<ActivityLogEntity>): ActivityLogEntity =>
        Object.assign(new ActivityLogEntity(), entity),
      save: (entity: ActivityLogEntity): Promise<ActivityLogEntity> =>
        Promise.resolve(entity),
    } as unknown as Repository<ActivityLogEntity>,
    createDeliveryService(),
    createModuleRef(),
  );
}

function createEscalationFixture({
  decideTaskImpl = (): Promise<Record<string, unknown>> => Promise.resolve({}),
  delegationChain,
  excludedMemberIds = [],
  managers = { 'member-a': 'member-manager' },
  onTimeout = 'ESCALATE',
  readTask,
  seats = [],
  taskManager,
  tasks,
}: {
  readonly decideTaskImpl?: () => Promise<Record<string, unknown>>;
  readonly delegationChain: readonly Readonly<Record<string, unknown>>[];
  /** Who the engine says may not sign the stage. */
  readonly excludedMemberIds?: readonly string[];
  /** Each member's manager. */
  readonly managers?: Readonly<Record<string, string>>;
  readonly onTimeout?: SlaConfig['onTimeout'];
  /**
   * What reading one task back answers, when it differs from the list the
   * scan started with (a task closed while the scan was running).
   */
  readonly readTask?: (taskId: string) => TaskEntity | null;
  readonly seats?: readonly TaskCandidateEntity[];
  /** The task repository's `manager`, through which the scan claims a task. */
  readonly taskManager?: Readonly<Record<string, unknown>>;
  readonly tasks?: readonly TaskEntity[];
}): {
  readonly cancelApprovalInstance: jest.Mock;
  readonly decideTask: jest.Mock;
  readonly expireApprovalInstance: jest.Mock;
  readonly recordTaskAutoDecisionFailed: jest.Mock;
  readonly savedActivityLogs: readonly ActivityLogEntity[];
  readonly service: NotificationService;
} {
  const savedActivityLogs: ActivityLogEntity[] = [];
  const decideTask = jest.fn(decideTaskImpl);
  const recordTaskAutoDecisionFailed = jest.fn((): Promise<void> =>
    Promise.resolve(),
  );
  const cancelApprovalInstance = jest.fn((): Promise<Record<string, unknown>> =>
    Promise.resolve({}),
  );
  const expireApprovalInstance = jest.fn((): Promise<Record<string, unknown>> =>
    Promise.resolve({}),
  );
  const task = Object.assign(new TaskEntity(), {
    assigneeMemberId: 'member-a',
    createdAt: new Date('2026-05-10T08:00:00.000Z'),
    delegationChain,
    id: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
    instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
    nodeId: 'task_review',
    slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
    status: TaskStatusEnum.PENDING,
  });
  const service = new NotificationService(
    {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      findOne: (): Promise<NotificationEntity | null> => Promise.resolve(null),
      save: (entity: NotificationEntity): Promise<NotificationEntity> =>
        Promise.resolve(entity),
    } as unknown as Repository<NotificationEntity>,
    {
      findOne: (): Promise<NotificationPreferenceEntity | null> =>
        Promise.resolve(null),
    } as unknown as Repository<NotificationPreferenceEntity>,
    {
      find: (): Promise<readonly TaskEntity[]> =>
        Promise.resolve(tasks ?? [task]),
      findOne: (options: FindOneById): Promise<TaskEntity | null> =>
        Promise.resolve(
          readTask
            ? readTask(options.where.id)
            : findTaskById(tasks ?? [task], options),
        ),
      ...(taskManager ? { manager: taskManager } : {}),
    } as unknown as Repository<TaskEntity>,
    {
      find: (): Promise<readonly TaskCandidateEntity[]> =>
        Promise.resolve(seats),
    } as unknown as Repository<TaskCandidateEntity>,
    {
      findOne: (): Promise<ApprovalInstanceEntity> =>
        Promise.resolve(createApprovalInstance(onTimeout)),
    } as unknown as Repository<ApprovalInstanceEntity>,
    {
      create: (entity: Partial<ActivityLogEntity>): ActivityLogEntity =>
        Object.assign(new ActivityLogEntity(), entity),
      save: (entity: ActivityLogEntity): Promise<ActivityLogEntity> => {
        savedActivityLogs.push(entity);

        return Promise.resolve(entity);
      },
    } as unknown as Repository<ActivityLogEntity>,
    createDeliveryService(),
    {
      get: (token: unknown): unknown =>
        token === OrganizationService
          ? {
              resolveManagerMemberId: (
                memberId: string,
              ): Promise<string | null> =>
                Promise.resolve(managers[memberId] ?? null),
            }
          : {
              cancelApprovalInstance,
              decideTask,
              expireApprovalInstance,
              isMemberExcludedFromTask: ({
                memberId,
              }: {
                readonly memberId: string;
              }): Promise<boolean> =>
                Promise.resolve(excludedMemberIds.includes(memberId)),
              recordTaskAutoDecisionFailed,
            },
    } as unknown as ModuleRef,
    {
      ...DEFAULT_BPM_NOTIFICATION_OPTIONS,
      slaTimeoutAutoApproveEnabled: true,
      slaTimeoutEscalateEnabled: true,
      slaTimeoutTerminateInstanceEnabled: true,
    },
  );

  return {
    cancelApprovalInstance,
    decideTask,
    expireApprovalInstance,
    recordTaskAutoDecisionFailed,
    savedActivityLogs,
    service,
  };
}

/** A decision that goes through the real instance guard runner, as the engine does. */
function createGuardedDecision(
  guard: BPMInstanceGuard,
  timeoutMs: number,
): () => Promise<Record<string, unknown>> {
  return async (): Promise<Record<string, unknown>> => {
    await runInstanceGuard(guard, {} as BPMInstanceGuardInput, timeoutMs);

    return {};
  };
}

/**
 * One overdue AUTO_APPROVE task whose first approval fails in the engine unless
 * `firstApprovalFails` is off, with the notification, seat and activity rows
 * kept between scans so a later scan sees what an earlier one wrote and what
 * `reassign` changed.
 */
function createReassignmentFixture({
  assigneeMemberId,
  candidates,
  firstApprovalFails = true,
  policyType,
}: {
  readonly assigneeMemberId: string | null;
  readonly candidates: readonly TaskCandidateEntity[];
  readonly firstApprovalFails?: boolean;
  readonly policyType?: string;
}): {
  readonly decideTask: jest.Mock;
  readonly readNotifications: () => readonly NotificationEntity[];
  readonly readNotifiedMemberIds: () => readonly string[];
  readonly reassign: (change: {
    readonly assigneeMemberId?: string | null;
    readonly candidates?: readonly TaskCandidateEntity[];
  }) => void;
  readonly service: NotificationService;
} {
  let activityLogs: readonly ActivityLogEntity[] = [];
  // A decision that goes through leaves the row the engine writes with it.
  const decideTask = jest.fn(
    (
      { taskId }: { readonly taskId: string },
      { automatic }: { readonly automatic: string },
    ): Promise<Record<string, unknown>> => {
      activityLogs = [
        ...activityLogs,
        Object.assign(new ActivityLogEntity(), {
          eventType: ActivityLogEventTypeEnum.TASK_DECIDED,
          payload: { automatic },
          taskId,
        }),
      ];

      return Promise.resolve({});
    },
  );

  if (firstApprovalFails) {
    decideTask.mockRejectedValueOnce(
      new ConflictException('did not resolve to any member id'),
    );
  }

  const baseTask = Object.assign(new TaskEntity(), {
    createdAt: new Date('2026-05-10T08:00:00.000Z'),
    delegationChain: [],
    id: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
    instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
    nodeId: 'task_review',
    slaDueAt: new Date('2026-05-10T09:00:00.000Z'),
    status: TaskStatusEnum.PENDING,
  });
  let task = Object.assign(new TaskEntity(), baseTask, {
    assigneeMemberId,
    ...(policyType ? { decisionPolicySnapshot: { type: policyType } } : {}),
  });
  let seats = candidates;
  let notifications: readonly NotificationEntity[] = [];
  const service = new NotificationService(
    {
      create: (entity: Partial<NotificationEntity>): NotificationEntity =>
        Object.assign(new NotificationEntity(), entity),
      findOne: ({
        where,
      }: {
        readonly where: Readonly<Record<string, unknown>>;
      }): Promise<NotificationEntity | null> =>
        Promise.resolve(
          notifications.find(
            (notification): boolean =>
              notification.recipientMemberId === where['recipientMemberId'] &&
              notification.taskId === where['taskId'] &&
              notification.type === where['type'],
          ) ?? null,
        ),
      save: (
        rows: readonly NotificationEntity[],
      ): Promise<readonly NotificationEntity[]> => {
        notifications = [...notifications, ...rows];

        return Promise.resolve(rows);
      },
    } as unknown as Repository<NotificationEntity>,
    {
      findOne: (): Promise<NotificationPreferenceEntity | null> =>
        Promise.resolve(null),
    } as unknown as Repository<NotificationPreferenceEntity>,
    {
      find: (): Promise<readonly TaskEntity[]> => Promise.resolve([task]),
      findOne: (options: FindOneById): Promise<TaskEntity | null> =>
        Promise.resolve(findTaskById([task], options)),
    } as unknown as Repository<TaskEntity>,
    {
      find: (): Promise<readonly TaskCandidateEntity[]> =>
        Promise.resolve(sortByCreatedAt(seats)),
    } as unknown as Repository<TaskCandidateEntity>,
    {
      findOne: (): Promise<ApprovalInstanceEntity> =>
        Promise.resolve(createApprovalInstance('AUTO_APPROVE')),
    } as unknown as Repository<ApprovalInstanceEntity>,
    {
      create: (entity: Partial<ActivityLogEntity>): ActivityLogEntity =>
        Object.assign(new ActivityLogEntity(), entity),
      find: ({
        where,
      }: {
        readonly where: Readonly<Record<string, unknown>>;
      }): Promise<readonly ActivityLogEntity[]> =>
        Promise.resolve(
          activityLogs.filter(
            (log): boolean =>
              log.eventType === where['eventType'] &&
              log.taskId === where['taskId'],
          ),
        ),
      save: (entity: ActivityLogEntity): Promise<ActivityLogEntity> =>
        Promise.resolve(entity),
    } as unknown as Repository<ActivityLogEntity>,
    createDeliveryService(),
    {
      get: (token: unknown): unknown => {
        if (token === BPM_WORKFLOW_ENGINE_SERVICE) {
          return { decideTask };
        }

        throw new Error('Unexpected ModuleRef lookup');
      },
    } as unknown as ModuleRef,
    {
      ...DEFAULT_BPM_NOTIFICATION_OPTIONS,
      slaTimeoutAutoApproveEnabled: true,
    },
  );

  return {
    decideTask,
    readNotifications: (): readonly NotificationEntity[] => notifications,
    readNotifiedMemberIds: (): readonly string[] =>
      notifications.map(({ recipientMemberId }) => recipientMemberId),
    reassign: (change): void => {
      task =
        change.assigneeMemberId === undefined
          ? task
          : Object.assign(new TaskEntity(), task, {
              assigneeMemberId: change.assigneeMemberId,
            });
      seats = change.candidates ?? seats;
    },
    service,
  };
}

interface FindOneById {
  readonly where: { readonly id: string };
}

/** What `findOne({ where: { id } })` answers over the fixture's task rows. */
function findTaskById(
  tasks: readonly TaskEntity[],
  options: FindOneById,
): TaskEntity | null {
  return tasks.find((task): boolean => task.id === options.where.id) ?? null;
}

function sortByCreatedAt(
  seats: readonly TaskCandidateEntity[],
): readonly TaskCandidateEntity[] {
  return [...seats].sort(
    (left, right): number => left.createdAt.getTime() - right.createdAt.getTime(),
  );
}

function createNotification(id: string): NotificationEntity {
  return Object.assign(new NotificationEntity(), {
    archivedAt: null,
    body: '待簽通知',
    channel: NotificationChannelEnum.IN_APP,
    createdAt: new Date('2026-05-10T00:00:00.000Z'),
    attemptCount: 0,
    deliveredAt: new Date('2026-05-10T00:00:00.000Z'),
    deliveryError: null,
    deliveryTarget: null,
    id,
    instanceId: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
    lastAttemptAt: null,
    nextRetryAt: null,
    payload: {},
    readAt: null,
    recipientMemberId: 'member-001',
    sentAt: new Date('2026-05-10T00:00:00.000Z'),
    status: NotificationStatusEnum.SENT,
    taskId: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
    title: '新的待簽任務',
    type: NotificationTypeEnum.TASK_ASSIGNED,
  });
}

function createTaskCandidate(
  id: string,
  memberId: string,
  status: TaskCandidateStatusEnum = TaskCandidateStatusEnum.PENDING,
): TaskCandidateEntity {
  return Object.assign(new TaskCandidateEntity(), {
    createdAt: new Date('2026-05-10T08:00:00.000Z'),
    id,
    memberId,
    status,
    taskId: 'f4fae7b0-eab0-40de-8dfa-7dfbff746980',
  });
}

function createApprovalInstance(
  onTimeout: SlaConfig['onTimeout'] = 'REMIND',
): ApprovalInstanceEntity {
  return Object.assign(new ApprovalInstanceEntity(), {
    id: 'd6f61a56-8b12-4ab8-9424-a2f7c27874e2',
    title: '採購申請',
    workflowSnapshot: createSlaWorkflow(onTimeout),
  });
}

function createSlaWorkflow(
  onTimeout: SlaConfig['onTimeout'] = 'REMIND',
): WorkflowDefinition {
  return {
    edges: [],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: {
          allowAddSigner: false,
          allowReject: true,
          allowTransfer: false,
          approverResolver: {
            memberIds: ['member-a', 'member-b'],
            type: 'DIRECT',
          },
          decisionPolicy: { type: 'SINGLE' },
          label: '候選簽核',
          returnBehavior: {
            allowReturn: false,
            allowedTargets: 'PREVIOUS',
          },
          sla: {
            duration: 'PT1H',
            escalateLevelsUp: 1,
            onTimeout,
            warningAt: 0.5,
          },
        },
        id: 'task_review',
        position: { x: 100, y: 100 },
        type: 'userTask',
      },
    ],
  };
}

function createDeliveryService(): NotificationDeliveryService {
  return {
    deliverNotification: (): Promise<boolean> => Promise.resolve(true),
  } as unknown as NotificationDeliveryService;
}

function createModuleRef(): ModuleRef {
  return {
    get: (): never => {
      throw new Error('Unexpected ModuleRef lookup');
    },
  } as unknown as ModuleRef;
}

function createNotificationRepository(
  notification: NotificationEntity,
): Repository<NotificationEntity> {
  let stored = notification;
  const repository = {
    create: (entity: Partial<NotificationEntity>): NotificationEntity =>
      Object.assign(new NotificationEntity(), entity),
    findOne: (): Promise<NotificationEntity> => Promise.resolve(stored),
    save: (entity: NotificationEntity): Promise<NotificationEntity> => {
      stored = entity;

      return Promise.resolve(entity);
    },
  };

  return repository as unknown as Repository<NotificationEntity>;
}

function createRepository<
  TEntity extends ObjectLiteral,
>(): Repository<TEntity> {
  return {
    find: (): Promise<readonly TEntity[]> => Promise.resolve([]),
  } as unknown as Repository<TEntity>;
}
