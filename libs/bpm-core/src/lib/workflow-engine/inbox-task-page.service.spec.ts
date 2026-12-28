import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { FindOperator, Repository } from 'typeorm';
import type { BPMAuthContext } from '../bpm-auth';
import type { BPMRootRuntimeOptions } from '../bpm/bpm-root-options';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ActivityLogEntity } from './activity-log.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import type {
  BPMInboxColumnCase,
  BPMInboxColumnProvider,
  BPMInboxColumnValues,
} from './inbox-column-provider';
import { InboxTaskPageService } from './inbox-task-page.service';
import { TaskEntity } from './task.entity';
import { ActivityLogEventTypeEnum } from './workflow-engine.enums';
import { WorkflowEngineService } from './workflow-engine.service';

type Stored = Readonly<Record<string, unknown>>;

const VIEWER = { memberId: 'viewer' } as BPMAuthContext;

function at(day: number): Date {
  return new Date(Date.UTC(2026, 0, day, 3));
}

function matches(row: Stored, where: Stored): boolean {
  return Object.entries(where).every(([key, expected]): boolean =>
    expected instanceof FindOperator
      ? (expected.value as unknown as readonly unknown[]).includes(row[key])
      : row[key] === expected,
  );
}

/** Answers only the selected columns, so an unselected one cannot be used. */
function createRepository(rows: readonly object[]): {
  readonly find: jest.Mock;
} {
  return {
    find: jest.fn(
      async (options: {
        readonly select: Stored;
        readonly where: Stored;
        readonly withDeleted?: boolean;
      }): Promise<readonly Stored[]> =>
        (rows as readonly Stored[])
          .filter(
            (row): boolean =>
              matches(row, options.where) &&
              (options.withDeleted === true || !row['deletedAt']),
          )
          .map((row): Stored =>
            Object.fromEntries(
              Object.keys(options.select).map((key) => [key, row[key]]),
            ),
          ),
    ),
  };
}

interface CaseSeed {
  readonly id: string;
  readonly assignee?: string;
  readonly createdAt?: Date;
  readonly formData?: Stored;
  readonly formDataOptionSnapshot?: Stored;
  readonly formDefinitionSnapshot?: Stored;
  readonly initiator?: string;
  readonly slaStartedAt?: Date | null;
  readonly startedAt?: Date;
  readonly templateId?: string;
  readonly title?: string;
  readonly workflowSnapshot?: Stored;
}

function createInstance(seed: CaseSeed): Stored {
  return {
    businessKey: null,
    formData: seed.formData ?? {},
    formDataOptionSnapshot: seed.formDataOptionSnapshot ?? {},
    formDefinitionSnapshot: seed.formDefinitionSnapshot ?? {},
    id: `case-${seed.id}`,
    initiatorMemberId: seed.initiator ?? 'alice',
    startedAt: seed.startedAt ?? at(1),
    templateId: seed.templateId ?? 'template-1',
    title: seed.title ?? `Title ${seed.id}`,
    workflowSnapshot: seed.workflowSnapshot ?? { edges: [], nodes: [] },
  };
}

function createTask(
  seed: CaseSeed,
  overrides: Partial<TaskEntity> = {},
): TaskEntity {
  return {
    assigneeMemberId: seed.assignee ?? 'viewer',
    createdAt: seed.createdAt ?? at(1),
    delegationChain: [],
    id: `task-${seed.id}`,
    instanceId: `case-${seed.id}`,
    slaStartedAt: seed.slaStartedAt ?? null,
    ...overrides,
  } as TaskEntity;
}

/** Answers each case's `vendor` and `payOn` from its form data. */
function createProvider(
  resolve?: BPMInboxColumnProvider['resolve'],
): BPMInboxColumnProvider & { readonly resolve: jest.Mock } {
  return {
    columns: () => [
      { key: 'vendor', type: 'TEXT' },
      { key: 'payOn', type: 'DATE' },
    ],
    resolve: jest.fn(
      resolve ??
        ((cases: readonly BPMInboxColumnCase[]): BPMInboxColumnValues =>
          new Map(
            cases.map((item) => [
              item.instanceId,
              {
                payOn: item.formData['payOn'] as string | undefined,
                vendor: item.formData['vendor'] as string | undefined,
              },
            ]),
          )),
    ),
  };
}

interface Setup {
  readonly activities?: readonly object[];
  readonly cases: readonly CaseSeed[];
  readonly extraTasks?: readonly TaskEntity[];
  readonly names?: () => Promise<readonly object[]>;
  readonly options?: BPMRootRuntimeOptions;
  readonly provider?: BPMInboxColumnProvider;
  readonly taskOverrides?: Readonly<Record<string, Partial<TaskEntity>>>;
}

function setup({
  activities = [],
  cases,
  extraTasks = [],
  names,
  options,
  provider,
  taskOverrides = {},
}: Setup): {
  readonly instances: { readonly find: jest.Mock };
  readonly activityLogs: { readonly find: jest.Mock };
  readonly tasks: { readonly find: jest.Mock };
  readonly service: InboxTaskPageService;
  readonly listOpenInboxTasks: jest.Mock;
} {
  const allTasks = cases.map((seed) =>
    createTask(seed, taskOverrides[seed.id]),
  );
  const listOpenInboxTasks = jest.fn(
    async (memberId: string): Promise<readonly TaskEntity[]> =>
      allTasks.filter((task) => task.assigneeMemberId === memberId),
  );
  const instances = createRepository(cases.map(createInstance));
  const activityLogs = createRepository(activities);
  const tasks = createRepository([...allTasks, ...extraTasks]);
  const templates = createRepository([
    { id: 'template-1', key: 'purchase', name: 'Purchase' },
    { deletedAt: at(1), id: 'template-old', key: 'old', name: 'Old form' },
  ]);
  const resolveMembers = jest.fn(
    names ??
      (async (): Promise<readonly object[]> => [
        { memberId: 'alice', name: 'Alice' },
        { memberId: 'bob', name: 'Bob' },
      ]),
  );
  const service = new InboxTaskPageService(
    {
      attachInboxCandidateSummaries: async (
        rows: readonly TaskEntity[],
      ): Promise<readonly TaskEntity[]> => rows,
      listOpenInboxTasks,
    } as unknown as WorkflowEngineService,
    instances as unknown as Repository<ApprovalInstanceEntity>,
    templates as unknown as Repository<ApprovalTemplateEntity>,
    tasks as unknown as Repository<TaskEntity>,
    activityLogs as unknown as Repository<ActivityLogEntity>,
    { get: () => ({ resolveMembers }) } as unknown as ModuleRef,
    options,
    provider,
  );

  return { activityLogs, instances, listOpenInboxTasks, service, tasks };
}

/** The TASK_CREATED row the engine writes for a transfer's replacement. */
function transferLink(to: string, from: string): object {
  return {
    eventType: ActivityLogEventTypeEnum.TASK_CREATED,
    id: `log-${to}`,
    instanceId: 'case-a',
    payload: { transferredFromTaskId: from },
    taskId: to,
  };
}

const TRANSFERRED: Partial<TaskEntity> = {
  delegationChain: [{ reason: 'MANUAL_TRANSFER' }],
};

const ids = (page: {
  readonly items: readonly { readonly task: TaskEntity }[];
}): readonly string[] => page.items.map((item) => item.task.id);

describe('InboxTaskPageService', () => {
  beforeAll((): void => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterAll((): void => {
    jest.restoreAllMocks();
  });

  describe('a row', () => {
    it("lists only the viewer's tasks, with every column", async (): Promise<void> => {
      const { listOpenInboxTasks, service } = setup({
        cases: [
          {
            formData: { payOn: '2026-03-01', vendor: 'Acme' },
            id: 'a',
            templateId: 'template-old',
          },
          { assignee: 'someone-else', id: 'b' },
        ],
        provider: createProvider(),
      });

      const page = await service.readPage(VIEWER, {});

      expect(listOpenInboxTasks).toHaveBeenCalledWith('viewer');
      expect(page).toMatchObject({
        hostColumnsUnavailable: false,
        initiatorNamesUnavailable: false,
        openCount: 1,
        totalCount: 1,
      });
      expect(page.items).toEqual([
        expect.objectContaining({
          arrivedAt: at(1),
          caseTitle: 'Title a',
          hostColumns: [
            { key: 'vendor', value: 'Acme' },
            { key: 'payOn', value: '2026-03-01' },
          ],
          initiatorMemberId: 'alice',
          initiatorName: 'Alice',
          submittedAt: at(1),
          templateName: 'Old form',
        }),
      ]);
    });

    it('leaves the name of an unknown applicant empty', async (): Promise<void> => {
      const { service } = setup({
        cases: [{ id: 'a', initiator: 'gone' }],
      });

      const page = await service.readPage(VIEWER, {});

      expect(page.items[0].initiatorName).toBeNull();
      expect(page.initiatorNamesUnavailable).toBe(false);
      expect(page.items[0].hostColumns).toEqual([]);
    });

    it('reads nothing more when there is no open task', async (): Promise<void> => {
      const provider = createProvider();
      const { instances, service } = setup({ cases: [], provider });

      expect(
        await service.readPage(VIEWER, { sort: { field: 'vendor' } }),
      ).toMatchObject({ items: [], openCount: 0, totalCount: 0 });
      expect(instances.find).not.toHaveBeenCalled();
      expect(provider.resolve).not.toHaveBeenCalled();
    });
  });

  describe('searching and sorting', () => {
    const cases: readonly CaseSeed[] = [
      { formData: { vendor: 'Delta' }, id: 'a' },
      { formData: { vendor: 'Acme' }, id: 'b', initiator: 'bob' },
      { formData: { vendor: 'Charlie' }, id: 'c' },
      { id: 'd' },
      { formData: { vendor: 'Bravo' }, id: 'e' },
      { assignee: 'someone-else', formData: { vendor: 'Secret' }, id: 'x' },
    ];

    it('continues a sort from one page to the next, empty values last', async (): Promise<void> => {
      const { service } = setup({ cases, provider: createProvider() });
      const read = async (page: number): Promise<readonly string[]> =>
        ids(
          await service.readPage(VIEWER, {
            page,
            pageSize: 2,
            sort: { field: 'vendor' },
          }),
        );

      expect([await read(1), await read(2), await read(3)]).toEqual([
        ['task-b', 'task-e'],
        ['task-c', 'task-a'],
        ['task-d'],
      ]);
    });

    it("finds nothing for another member's value, and keeps the open count", async (): Promise<void> => {
      const { service } = setup({ cases, provider: createProvider() });

      expect(
        await service.readPage(VIEWER, {
          filters: [{ contains: 'secret', field: 'vendor' }],
        }),
      ).toMatchObject({ items: [], openCount: 5, totalCount: 0 });
    });

    it('asks the host only about what the built-in filters leave', async (): Promise<void> => {
      const provider = createProvider();
      const { service } = setup({ cases, provider });

      const page = await service.readPage(VIEWER, {
        filters: [
          { contains: 'bob', field: 'initiatorName' },
          { contains: 'ac', field: 'vendor' },
        ],
      });

      expect(ids(page)).toEqual(['task-b']);
      expect(provider.resolve).toHaveBeenCalledTimes(1);
      expect(
        (provider.resolve.mock.calls[0][0] as BPMInboxColumnCase[]).map(
          (item) => item.instanceId,
        ),
      ).toEqual(['case-b']);
      expect(provider.resolve.mock.calls[0][1]).toBe(VIEWER);
    });

    it('reads the forms and asks the host for the page only, when nothing needs more', async (): Promise<void> => {
      const provider = createProvider();
      const { instances, service } = setup({ cases, provider });

      await service.readPage(VIEWER, {
        pageSize: 2,
        sort: { field: 'arrivedAt' },
      });

      expect(provider.resolve.mock.calls[0][0]).toHaveLength(2);
      expect(
        instances.find.mock.calls
          .filter(([options]) => options.select.formData)
          .map(([options]) => options.where.id.value.length),
      ).toEqual([2]);
      expect(
        instances.find.mock.calls.some(
          ([options]) => options.select.workflowSnapshot,
        ),
      ).toBe(false);
    });

    it('names a case again when an approver has since filled a title field', async (): Promise<void> => {
      const field = (fieldKey: string): Stored => ({
        fieldKey,
        label: fieldKey,
        required: false,
        type: 'text',
      });
      const { service } = setup({
        cases: [
          {
            formData: { note: 'OK', reason: 'V1' },
            formDataOptionSnapshot: {
              reason: { options: [{ label: 'Move', value: 'V1' }] },
            },
            formDefinitionSnapshot: {
              schema: { fields: [field('reason'), field('note')] },
              uiSchema: { caseTitleFieldKeys: ['reason', 'note'] },
            },
            id: 'a',
            title: 'V1',
            workflowSnapshot: {
              nodes: [
                {
                  data: {
                    fieldAccess: [{ fieldKey: 'note', fill: 'REQUIRED' }],
                  },
                  type: 'userTask',
                },
              ],
            },
          },
        ],
      });

      const page = await service.readPage(VIEWER, {});

      // The stored value is named: the workflow says `note` came later.
      expect(page.items.map((item) => item.caseTitle)).toEqual(['Move']);
    });

    it('finds a case by part of its instance id', async (): Promise<void> => {
      const { service } = setup({ cases });

      expect(
        ids(
          await service.readPage(VIEWER, {
            filters: [{ contains: ' CASE-C ', field: 'caseNumber' }],
          }),
        ),
      ).toEqual(['task-c']);
    });

    it('does not find the case of another member by its instance id', async (): Promise<void> => {
      const { service } = setup({ cases });

      expect(
        await service.readPage(VIEWER, {
          filters: [{ contains: 'case-x', field: 'caseNumber' }],
        }),
      ).toMatchObject({ items: [], openCount: 5, totalCount: 0 });
    });

    it('searches the title as a list shows it', async (): Promise<void> => {
      const { service } = setup({ cases });

      expect(
        ids(
          await service.readPage(VIEWER, {
            filters: [{ contains: 'title c', field: 'caseTitle' }],
          }),
        ),
      ).toEqual(['task-c']);
    });
  });

  describe('a host that fails', () => {
    const cases: readonly CaseSeed[] = [{ formData: {}, id: 'a' }];
    const failures: readonly (readonly [
      string,
      BPMInboxColumnProvider['resolve'],
    ])[] = [
      [
        'throws',
        (): never => {
          throw new Error('host internals');
        },
      ],
      ['times out', (): Promise<never> => new Promise<never>(() => undefined)],
      [
        'answers in the wrong shape',
        () => ({}) as unknown as BPMInboxColumnValues,
      ],
    ];

    it.each(failures)(
      'still lists the tasks when it %s',
      async (_name, resolve): Promise<void> => {
        const { service } = setup({
          cases,
          options: { inboxColumnsTimeoutMs: 10 },
          provider: createProvider(resolve),
        });

        const page = await service.readPage(VIEWER, {});

        expect(ids(page)).toEqual(['task-a']);
        expect(page.hostColumnsUnavailable).toBe(true);
        expect(page.items[0].hostColumns).toEqual([
          { key: 'vendor', value: null },
          { key: 'payOn', value: null },
        ]);
      },
    );

    it.each(failures)(
      'answers 503 to a sort by its column when it %s',
      async (_name, resolve): Promise<void> => {
        const { service } = setup({
          cases,
          options: { inboxColumnsTimeoutMs: 10 },
          provider: createProvider(resolve),
        });

        const failure = await service
          .readPage(VIEWER, { sort: { field: 'vendor' } })
          .catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ServiceUnavailableException);
        expect(
          JSON.stringify(
            (failure as ServiceUnavailableException).getResponse(),
          ),
        ).not.toContain('host internals');
      },
    );

    it('reads a malformed value as empty', async (): Promise<void> => {
      const { service } = setup({
        cases: [{ formData: { payOn: '2026/03/01', vendor: 7 }, id: 'a' }],
        provider: createProvider(),
      });

      const page = await service.readPage(VIEWER, {});

      expect(page.items[0].hostColumns).toEqual([
        { key: 'vendor', value: null },
        { key: 'payOn', value: null },
      ]);
      expect(page.hostColumnsUnavailable).toBe(false);
    });
  });

  describe('applicant names that cannot be read', () => {
    const names = async (): Promise<never> => {
      throw new Error('directory down');
    };

    it('still lists the tasks, and says so', async (): Promise<void> => {
      const { service } = setup({ cases: [{ id: 'a' }], names });

      const page = await service.readPage(VIEWER, {});

      expect(page.initiatorNamesUnavailable).toBe(true);
      expect(page.items[0].initiatorName).toBeNull();
    });

    it.each([
      ['sort', { sort: { field: 'initiatorName' } }],
      ['search', { filters: [{ contains: 'a', field: 'initiatorName' }] }],
    ])('answers 503 to a %s by name', async (_name, args): Promise<void> => {
      const { service } = setup({ cases: [{ id: 'a' }], names });

      await expect(service.readPage(VIEWER, args)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
    it('logs a failed name read without what the error says', async (): Promise<void> => {
      const log = jest.mocked(Logger.prototype.error);
      const { service } = setup({
        cases: [{ id: 'a' }],
        names: async (): Promise<never> => {
          throw new Error('invalid input syntax: "SECRET-value"');
        },
      });

      log.mockClear();
      await service.readPage(VIEWER, {});

      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls.flat().join('\n')).toContain('(cases: 1)');
      expect(log.mock.calls.flat().join('\n')).not.toContain('SECRET-value');
    });
    describe('when the directory does not answer', () => {
      const silent = (): Promise<never> => new Promise<never>(() => undefined);
      const options = { inboxColumnsTimeoutMs: 10 };

      it('still lists the tasks, and says so', async (): Promise<void> => {
        const { service } = setup({
          cases: [{ id: 'a' }],
          names: silent,
          options,
        });

        const page = await service.readPage(VIEWER, {});

        expect(ids(page)).toEqual(['task-a']);
        expect(page.initiatorNamesUnavailable).toBe(true);
        expect(page.items[0].initiatorName).toBeNull();
      });

      it.each([
        ['sort', { sort: { field: 'initiatorName' } }],
        ['search', { filters: [{ contains: 'a', field: 'initiatorName' }] }],
      ])('answers 503 to a %s by name', async (_name, args): Promise<void> => {
        const { service } = setup({
          cases: [{ id: 'a' }],
          names: silent,
          options,
        });

        await expect(service.readPage(VIEWER, args)).rejects.toBeInstanceOf(
          ServiceUnavailableException,
        );
      });
    });

    it('leaves no timer behind once the names are read', async (): Promise<void> => {
      jest.useFakeTimers();

      try {
        const { service } = setup({ cases: [{ id: 'a' }] });

        await service.readPage(VIEWER, {});

        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('arrival', () => {
    const arrival = async (input: Setup): Promise<Date> =>
      (await setup(input).service.readPage(VIEWER, {})).items[0].arrivedAt;
    const source = (
      id: string,
      createdAt: Date,
      slaStartedAt: Date | null = null,
    ): TaskEntity =>
      ({ createdAt, id, instanceId: 'case-a', slaStartedAt }) as TaskEntity;
    const transferred = (overrides: Partial<Setup>): Setup => ({
      cases: [{ createdAt: at(20), id: 'a' }],
      taskOverrides: { a: TRANSFERRED },
      ...overrides,
    });

    it("is a sequential signer's own turn", async (): Promise<void> => {
      expect(
        await arrival({ cases: [{ id: 'a', slaStartedAt: at(5) }] }),
      ).toEqual(at(5));
    });

    it('is carried over one transfer', async (): Promise<void> => {
      expect(
        await arrival(
          transferred({
            activities: [transferLink('task-a', 'first')],
            extraTasks: [source('first', at(2))],
          }),
        ),
      ).toEqual(at(2));
    });

    it('is carried over two transfers in a row', async (): Promise<void> => {
      const { activityLogs, service, tasks } = setup(
        transferred({
          activities: [
            transferLink('task-a', 'second'),
            transferLink('second', 'first'),
          ],
          extraTasks: [source('second', at(9)), source('first', at(2))],
        }),
      );

      expect((await service.readPage(VIEWER, {})).items[0].arrivedAt).toEqual(
        at(2),
      );
      // One read of the history and one of the source tasks, however long.
      expect(activityLogs.find).toHaveBeenCalledTimes(1);
      expect(tasks.find).toHaveBeenCalledTimes(1);
    });

    it("is the turn of a sequential source, not that task's creation", async (): Promise<void> => {
      expect(
        await arrival(
          transferred({
            activities: [
              transferLink('task-a', 'second'),
              transferLink('second', 'first'),
            ],
            extraTasks: [
              source('second', at(9), at(12)),
              source('first', at(2)),
            ],
          }),
        ),
      ).toEqual(at(12));
    });

    it('is not carried once the replacement starts a new sequential turn', async (): Promise<void> => {
      expect(
        await arrival(
          transferred({
            activities: [transferLink('task-a', 'first')],
            extraTasks: [source('first', at(2))],
            taskOverrides: { a: { ...TRANSFERRED, slaStartedAt: at(25) } },
          }),
        ),
      ).toEqual(at(25));
    });

    it('is its own where the link is missing', async (): Promise<void> => {
      // An administrator's reassignment also leaves a step on the chain, but
      // moves the task in place and writes no link.
      expect(await arrival(transferred({}))).toEqual(at(20));
    });

    it('is its own where the source task is gone', async (): Promise<void> => {
      expect(
        await arrival(
          transferred({ activities: [transferLink('task-a', 'gone')] }),
        ),
      ).toEqual(at(20));
    });

    it('ends on a trail that loops', async (): Promise<void> => {
      expect(
        await arrival(
          transferred({
            activities: [
              transferLink('task-a', 'first'),
              transferLink('first', 'task-a'),
            ],
            extraTasks: [source('first', at(2))],
          }),
        ),
      ).toEqual(at(2));
    });

    it('reads no history when no task has a delegation chain', async (): Promise<void> => {
      const { activityLogs, service } = setup({ cases: [{ id: 'a' }] });

      await service.readPage(VIEWER, {});

      expect(activityLogs.find).not.toHaveBeenCalled();
    });
  });

  describe('the row limit of host columns', () => {
    const many = (count: number): readonly CaseSeed[] =>
      Array.from({ length: count }, (_, index): CaseSeed => ({
        id: String(index),
      }));

    it('sorts exactly 2000 rows by a host column', async (): Promise<void> => {
      const { service } = setup({
        cases: many(2000),
        provider: createProvider(),
      });

      expect(
        (await service.readPage(VIEWER, { sort: { field: 'vendor' } }))
          .totalCount,
      ).toBe(2000);
    });

    it('refuses 2001, and does not cut them short', async (): Promise<void> => {
      const provider = createProvider();
      const { service } = setup({ cases: many(2001), provider });

      await expect(
        service.readPage(VIEWER, { sort: { field: 'vendor' } }),
      ).rejects.toThrow('BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED');
      await expect(
        service.readPage(VIEWER, {
          filters: [{ contains: 'a', field: 'vendor' }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(provider.resolve).not.toHaveBeenCalled();
    });

    it('has no limit on built-in columns', async (): Promise<void> => {
      const { service } = setup({
        cases: many(2001),
        provider: createProvider(),
      });

      expect(
        (await service.readPage(VIEWER, { sort: { field: 'arrivedAt' } }))
          .totalCount,
      ).toBe(2001);
    });
  });

  describe('binding', () => {
    const columns = (
      ...declared: readonly { key: string; type: string }[]
    ): BPMInboxColumnProvider =>
      ({
        columns: () => declared,
        resolve: () => new Map(),
      }) as unknown as BPMInboxColumnProvider;

    it.each([
      ['a built-in code', columns({ key: 'arrivedAt', type: 'DATE' })],
      [
        'a repeated code',
        columns({ key: 'a', type: 'TEXT' }, { key: 'a', type: 'DATE' }),
      ],
      ['a blank code', columns({ key: ' ', type: 'TEXT' })],
      ['an unknown type', columns({ key: 'a', type: 'NUMBER' })],
    ])('fails the boot on %s', (_name, provider): void => {
      expect(() => setup({ cases: [], provider })).toThrow('BPM inbox column');
    });

    it.each([0, 1.5, Number.NaN])(
      'fails the boot on a timeout of %s',
      (inboxColumnsTimeoutMs): void => {
        expect(() =>
          setup({ cases: [], options: { inboxColumnsTimeoutMs } }),
        ).toThrow('inboxColumnsTimeoutMs');
      },
    );

    it('takes the provider over the runtime option', async (): Promise<void> => {
      const fromOption = createProvider();
      const fromProvider = createProvider();
      const { service } = setup({
        cases: [{ id: 'a' }],
        options: { inboxColumns: fromOption },
        provider: fromProvider,
      });

      await service.readPage(VIEWER, {});

      expect(fromProvider.resolve).toHaveBeenCalled();
      expect(fromOption.resolve).not.toHaveBeenCalled();
    });

    it('uses the runtime option without a provider', async (): Promise<void> => {
      const fromOption = createProvider();
      const { service } = setup({
        cases: [{ id: 'a' }],
        options: { inboxColumns: fromOption },
      });

      await service.readPage(VIEWER, {});

      expect(fromOption.resolve).toHaveBeenCalled();
    });
  });
});
