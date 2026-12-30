import { INITIATOR_RECALL_ERROR_CODES } from '@rytass/bpm-core-shared/status';
import { EntityManager, FindOperator } from 'typeorm';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalTemplateLaunchModeEnum } from '../template/template.enums';
import { ActivityLogEntity } from './activity-log.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import {
  hasActedSinceRoundStart,
  planInitiatorRecall,
} from './initiator-recall-planner';
import {
  ActivityLogEventTypeEnum,
  ApprovalInstanceStateEnum,
} from './workflow-engine.enums';

const log = (
  seq: number,
  eventType: ActivityLogEventTypeEnum,
): { readonly eventType: ActivityLogEventTypeEnum; readonly seq: string } => ({
  eventType,
  seq: String(seq),
});

describe('hasActedSinceRoundStart', (): void => {
  it('is false when nothing but engine work followed the submit', (): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, ActivityLogEventTypeEnum.TOKEN_CREATED),
        log(3, ActivityLogEventTypeEnum.SERVICE_TASK_EXECUTED),
        log(4, ActivityLogEventTypeEnum.TASK_CREATED),
        log(5, ActivityLogEventTypeEnum.TASK_REASSIGNED),
      ]),
    ).toBe(false);
  });

  it.each([
    ActivityLogEventTypeEnum.TASK_DECIDED,
    ActivityLogEventTypeEnum.ADHOC_DIRECTIVE_CREATED,
    ActivityLogEventTypeEnum.TASK_STAGE_MOVED,
  ])('is true once %s follows the submit', (eventType): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, eventType),
      ]),
    ).toBe(true);
  });

  it('ignores what an earlier round did', (): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, ActivityLogEventTypeEnum.TASK_DECIDED),
        log(3, ActivityLogEventTypeEnum.INSTANCE_RETURNED),
        log(4, ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED),
        log(5, ActivityLogEventTypeEnum.TASK_CREATED),
      ]),
    ).toBe(false);
  });

  it('orders by seq as a number, not as text and not by array order', (): void => {
    // As text "10" sorts before "9", which would put the decision before the
    // resubmit and wrongly allow the recall.
    expect(
      hasActedSinceRoundStart([
        log(10, ActivityLogEventTypeEnum.TASK_DECIDED),
        log(9, ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED),
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
      ]),
    ).toBe(true);
  });

  it('counts every entry when no round start is on record', (): void => {
    expect(
      hasActedSinceRoundStart([log(1, ActivityLogEventTypeEnum.TASK_DECIDED)]),
    ).toBe(true);
    expect(hasActedSinceRoundStart([])).toBe(false);
  });
});

type Row = Readonly<Record<string, unknown>>;

/**
 * Matches a TypeORM `where` the way the planner writes it: plain values by
 * equality and `IsNull()` by null. Anything else fails the test loudly rather
 * than matching, so a fake that silently ignores a condition cannot hide a
 * refusal.
 */
function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, expected]): boolean => {
    if (expected instanceof FindOperator) {
      if (expected.type !== 'isNull') {
        throw new Error(`fake manager: unsupported operator ${expected.type}`);
      }

      return row[key] === null || row[key] === undefined;
    }

    return row[key] === expected;
  });
}

/** A manager over in-memory rows per entity that honours `where`. */
function fakeManager(
  tables: ReadonlyMap<unknown, readonly Row[]>,
): EntityManager {
  const repository = (entity: unknown): object => {
    const rows = tables.get(entity) ?? [];

    return {
      find: async (options: { readonly where: Row }): Promise<Row[]> =>
        rows.filter((row): boolean => matches(row, options.where)),
      findOne: async (options: { readonly where: Row }): Promise<Row | null> =>
        rows.find((row): boolean => matches(row, options.where)) ?? null,
    };
  };

  return { getRepository: repository } as unknown as EntityManager;
}

interface Scenario {
  readonly allowInitiatorRecall?: boolean;
  readonly launchMode?: ApprovalTemplateLaunchModeEnum;
  readonly templateActive?: boolean;
  readonly templateDeleted?: boolean;
  /** Leave the case's version row out, as if it had been removed. */
  readonly versionMissing?: boolean;
}

/**
 * One running case on template `t-1` / version `v-1`, plus a decoy active
 * OPEN template and version under other ids: a lookup that ignored its id
 * would find the decoy and wrongly allow the recall.
 */
function scenario(options: Scenario = {}): EntityManager {
  return fakeManager(
    new Map<unknown, readonly Row[]>([
      [
        ApprovalInstanceEntity,
        [
          {
            id: 'i-1',
            initiatorMemberId: 'm-1',
            state: ApprovalInstanceStateEnum.RUNNING,
            templateId: 't-1',
            templateVersionId: 'v-1',
            workflowSnapshot: {
              allowInitiatorRecall: options.allowInitiatorRecall ?? true,
              nodes: [{ id: 'start', type: 'startEvent' }],
            },
          },
        ],
      ],
      [
        ApprovalTemplateEntity,
        [
          { deletedAt: null, id: 't-decoy', isActive: true },
          {
            deletedAt: options.templateDeleted ? new Date(0) : null,
            id: 't-1',
            isActive: options.templateActive ?? true,
          },
        ],
      ],
      [
        ApprovalTemplateVersionEntity,
        [
          { id: 'v-decoy', launchMode: ApprovalTemplateLaunchModeEnum.OPEN },
          ...(options.versionMissing
            ? []
            : [
                {
                  id: 'v-1',
                  launchMode:
                    options.launchMode ?? ApprovalTemplateLaunchModeEnum.OPEN,
                },
              ]),
        ],
      ],
      [
        ActivityLogEntity,
        [
          {
            eventType: ActivityLogEventTypeEnum.INSTANCE_STARTED,
            instanceId: 'i-1',
            seq: '1',
          },
          {
            eventType: ActivityLogEventTypeEnum.TASK_CREATED,
            instanceId: 'i-1',
            seq: '2',
          },
        ],
      ],
    ]),
  );
}

const ask = {
  endUser: true,
  hostEnabled: true,
  instanceId: 'i-1',
  memberId: 'm-1',
} as const;

const refusalOf = async (
  manager: EntityManager,
  input: Parameters<typeof planInitiatorRecall>[1] = ask,
): Promise<string | null> => {
  const result = await planInitiatorRecall(manager, input);

  return 'refusalCode' in result ? result.refusalCode : null;
};

describe('planInitiatorRecall', (): void => {
  it('plans a recall to the start event when every rule holds', async (): Promise<void> => {
    const result = await planInitiatorRecall(scenario(), ask);

    expect('plan' in result && result.plan.startNodeId).toBe('start');
  });

  it('refuses as DISABLED when the host has not turned initiatorRecallEnabled on', async (): Promise<void> => {
    await expect(
      refusalOf(scenario(), { ...ask, hostEnabled: false }),
    ).resolves.toBe(INITIATOR_RECALL_ERROR_CODES.DISABLED);
  });

  it('refuses as DISABLED when the snapshot does not allow it, even with the host switch on', async (): Promise<void> => {
    await expect(
      refusalOf(scenario({ allowInitiatorRecall: false })),
    ).resolves.toBe(INITIATOR_RECALL_ERROR_CODES.DISABLED);
  });

  it.each([
    ['deactivated', { templateActive: false }],
    ['soft-deleted', { templateDeleted: true }],
  ] as const)(
    'refuses as TEMPLATE_DEACTIVATED when the template is %s, since the resubmission would be refused',
    async (_label, options): Promise<void> => {
      await expect(refusalOf(scenario(options))).resolves.toBe(
        INITIATOR_RECALL_ERROR_CODES.TEMPLATE_DEACTIVATED,
      );
      // The host calling directly cannot resubmit a deactivated template either.
      await expect(
        refusalOf(scenario(options), { ...ask, endUser: false }),
      ).resolves.toBe(INITIATOR_RECALL_ERROR_CODES.TEMPLATE_DEACTIVATED);
    },
  );

  it('refuses an end user as DISABLED on a HOST_ONLY version, which only the host may resubmit', async (): Promise<void> => {
    await expect(
      refusalOf(
        scenario({ launchMode: ApprovalTemplateLaunchModeEnum.HOST_ONLY }),
      ),
    ).resolves.toBe(INITIATOR_RECALL_ERROR_CODES.DISABLED);
  });

  it('lets an end user recall when the version row is gone, as a resubmit would pass then', async (): Promise<void> => {
    await expect(
      refusalOf(scenario({ versionMissing: true })),
    ).resolves.toBeNull();
  });

  it('lets the host itself recall on a HOST_ONLY version, since the host may resubmit it', async (): Promise<void> => {
    await expect(
      refusalOf(
        scenario({ launchMode: ApprovalTemplateLaunchModeEnum.HOST_ONLY }),
        { ...ask, endUser: false },
      ),
    ).resolves.toBeNull();
  });
});
