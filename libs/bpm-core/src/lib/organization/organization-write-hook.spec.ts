import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  Logger,
} from '@nestjs/common';
import { DataSource, FindOperator, Repository } from 'typeorm';
import { BPMAuthContext } from '../bpm-auth';
import { ManagerResolutionEntity } from './manager-resolution.entity';
import { MembershipEntity } from './membership.entity';
import { OrgUnitEntity } from './org-unit.entity';
import {
  BPM_ORGANIZATION_WRITE_OPERATIONS,
  BPMOrganizationWriteHook,
  BPMOrganizationWriteHookInput,
  BPMOrganizationWriteOperation,
} from './organization-write-hook';
import {
  ManagerResolutionScopeTypeEnum,
  OrgUnitTypeEnum,
} from './organization.enums';
import { OrganizationMutations } from './organization.mutations';
import {
  OrganizationService,
  OrganizationWriteOptions,
} from './organization.service';
import { PositionEntity } from './position.entity';

// A new org unit takes its id (and so its path) from `randomUUID`; two runs
// can only be compared when it answers the same both times.
jest.mock('node:crypto', () => ({
  ...jest.requireActual<Record<string, unknown>>('node:crypto'),
  randomUUID: (): string => 'created',
}));

type Row = Record<string, unknown> & { readonly id: string };

type Tables = Map<unknown, Row[]>;

interface FakeEvent {
  readonly manager?: unknown;
  readonly type: 'begin' | 'commit' | 'hook' | 'rollback' | 'write';
}

interface FakeDatabase {
  readonly dataSource: DataSource;
  readonly events: FakeEvent[];
  readonly failSaveOf: (entity: unknown, error: Error) => void;
  readonly read: (entity: unknown) => readonly Row[];
  readonly repository: <T extends object>(entity: unknown) => Repository<T>;
  readonly snapshot: () => readonly (readonly Row[])[];
}

const UPDATED_AT = new Date('2026-05-12T08:00:00.000Z');

function matchesValue(actual: unknown, expected: unknown): boolean {
  if (!(expected instanceof FindOperator)) {
    return actual === expected;
  }

  switch (expected.type) {
    case 'isNull':
      return actual === null || actual === undefined;
    case 'not':
      return actual !== expected.value;
    case 'in':
      return (expected.value as unknown as readonly unknown[]).includes(actual);
    case 'moreThanOrEqual':
      return String(actual) >= String(expected.value);
    default:
      throw new Error(`Unsupported operator ${expected.type}`);
  }
}

function matchesWhere(row: Row, where: unknown): boolean {
  if (Array.isArray(where)) {
    return where.some((clause) => matchesWhere(row, clause));
  }

  return Object.entries((where ?? {}) as Record<string, unknown>).every(
    ([key, expected]) => matchesValue(row[key], expected),
  );
}

function orgUnit(id: string, parentId: string | null, path: string): Row {
  return {
    code: id.toUpperCase(),
    deletedAt: null,
    id,
    metadata: {},
    name: id,
    parentId,
    path,
    type: OrgUnitTypeEnum.DEPARTMENT,
    updatedAt: UPDATED_AT,
  };
}

function membership(
  id: string,
  memberId: string,
  orgUnitId: string,
  isPrimary: boolean,
): Row {
  return {
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    id,
    isPrimary,
    memberId,
    orgUnitId,
    positionId: 'clerk',
  };
}

function managerRule(
  id: string,
  scopeType: ManagerResolutionScopeTypeEnum,
  scopeId: string,
): Row {
  return {
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    id,
    managerMemberId: 'manager-1',
    priority: 1,
    scopeId,
    scopeType,
  };
}

function seedTables(): Tables {
  return new Map<unknown, Row[]>([
    [
      OrgUnitEntity,
      [
        orgUnit('root', null, 'org.nroot'),
        orgUnit('fin', 'root', 'org.nroot.nfin'),
        orgUnit('ap', 'fin', 'org.nroot.nfin.nap'),
        orgUnit('ops', 'root', 'org.nroot.nops'),
        orgUnit('old', 'root', 'org.nroot.nold'),
      ],
    ],
    [
      PositionEntity,
      [
        { code: 'CLERK', id: 'clerk', level: 1, metadata: {}, name: 'Clerk' },
        { code: 'SPARE', id: 'spare', level: 1, metadata: {}, name: 'Spare' },
      ],
    ],
    [
      MembershipEntity,
      [
        membership('m-primary', 'member-1', 'fin', true),
        membership('m-second', 'member-1', 'ops', false),
        membership('m-old', 'member-2', 'old', true),
      ],
    ],
    [
      ManagerResolutionEntity,
      [
        managerRule('r-old', ManagerResolutionScopeTypeEnum.ORG_UNIT, 'old'),
        managerRule(
          'r-member',
          ManagerResolutionScopeTypeEnum.MEMBER,
          'member-1',
        ),
      ],
    ],
  ]);
}

/**
 * An in-memory store with transactions that restore every table on a throw.
 * Each write is logged with the manager it went through (`null` for a write
 * through an injected repository, outside the transaction).
 */
function createFakeDatabase(): FakeDatabase {
  const tables = seedTables();
  const events: FakeEvent[] = [];
  const saveFailures = new Map<unknown, Error>();
  const counter = { next: 0 };
  const rowsOf = (entity: unknown): Row[] => tables.get(entity) ?? [];
  const snapshot = (): Row[][] =>
    [...tables.values()].map((rows) => structuredClone(rows));

  const createRepository = <T extends object>(
    entity: unknown,
    manager: unknown,
  ): Repository<T> => {
    const select = (where: unknown): Row[] =>
      rowsOf(entity)
        .filter((row) => matchesWhere(row, where))
        .map((row) => ({ ...row }));
    const replace = (next: (rows: readonly Row[]) => Row[]): void => {
      events.push({ manager, type: 'write' });
      tables.set(entity, next(rowsOf(entity)));
    };
    const saveOne = (value: Record<string, unknown>): void => {
      if (!value['id']) {
        counter.next += 1;
        value['id'] = `new-${counter.next}`;
      }

      const saved = { ...value } as Row;

      replace((rows) =>
        rows.some((row) => row.id === saved.id)
          ? rows.map((row) => (row.id === saved.id ? saved : row))
          : [...rows, saved],
      );
    };

    return {
      count: async ({ where }: { readonly where?: unknown }): Promise<number> =>
        select(where).length,
      create: (value: object): object => ({ ...value }),
      createQueryBuilder: (): unknown => {
        const parameters: { id?: string; previousPath?: string } = {};
        const builder = {
          andWhere: (_condition: string, next?: object): unknown => {
            Object.assign(parameters, next);

            return builder;
          },
          getMany: async (): Promise<Row[]> =>
            select({}).filter(
              (row) =>
                row.id !== parameters.id &&
                String(row['path']).startsWith(`${parameters.previousPath}.`),
            ),
          where: (): unknown => builder,
        };

        return builder;
      },
      delete: async (criteria: string | readonly string[]): Promise<void> => {
        const ids = [criteria].flat();

        replace((rows) => rows.filter((row) => !ids.includes(row.id)));
      },
      find: async ({ where }: { readonly where?: unknown }): Promise<Row[]> =>
        select(where),
      findOne: async ({
        where,
      }: {
        readonly where?: unknown;
      }): Promise<Row | null> => select(where)[0] ?? null,
      merge: (target: object, patch: object): object =>
        Object.assign(target, patch),
      save: async (value: object): Promise<object> => {
        const failure = saveFailures.get(entity);

        if (failure) {
          throw failure;
        }

        [value]
          .flat()
          .forEach((one) => saveOne(one as Record<string, unknown>));

        return value;
      },
      softDelete: async (id: string): Promise<void> => {
        replace((rows) =>
          rows.map((row) =>
            row.id === id ? { ...row, deletedAt: new Date() } : row,
          ),
        );
      },
      update: async (criteria: object, patch: object): Promise<void> => {
        replace((rows) =>
          rows.map((row) =>
            matchesWhere(row, criteria) ? { ...row, ...patch } : row,
          ),
        );
      },
    } as unknown as Repository<T>;
  };

  const transaction = async <T>(
    run: (manager: unknown) => Promise<T>,
  ): Promise<T> => {
    const before = snapshot();
    const manager = {
      getRepository: (entity: unknown): unknown =>
        createRepository(entity, manager),
      // Only the org unit tree lock.
      query: (): Promise<void> => Promise.resolve(),
    };

    events.push({ type: 'begin' });

    try {
      const result = await run(manager);

      events.push({ type: 'commit' });

      return result;
    } catch (error) {
      [...tables.keys()].forEach((entity, index) =>
        tables.set(entity, before[index]),
      );
      events.push({ type: 'rollback' });

      throw error;
    }
  };

  // Like a real DataSource, `transaction` and `manager.transaction` do the same.
  const dataSource = {
    hasMetadata: (): boolean => false,
    manager: {
      getRepository: (entity: unknown): unknown =>
        createRepository(entity, null),
      transaction,
    },
    transaction,
  } as unknown as DataSource;

  return {
    dataSource,
    events,
    failSaveOf: (entity: unknown, error: Error): void => {
      saveFailures.set(entity, error);
    },
    read: rowsOf,
    repository: <T extends object>(entity: unknown): Repository<T> =>
      createRepository<T>(entity, null),
    snapshot,
  };
}

function createService(
  database: FakeDatabase,
  organizationWriteHook?: BPMOrganizationWriteHook,
): OrganizationService {
  return new OrganizationService(
    database.dataSource,
    database.repository<OrgUnitEntity>(OrgUnitEntity),
    database.repository<PositionEntity>(PositionEntity),
    database.repository<MembershipEntity>(MembershipEntity),
    database.repository<ManagerResolutionEntity>(ManagerResolutionEntity),
    { organizationWriteHook },
  );
}

function createRecordingHook(database: FakeDatabase): {
  readonly calls: BPMOrganizationWriteHookInput[];
  readonly hook: BPMOrganizationWriteHook;
} {
  const calls: BPMOrganizationWriteHookInput[] = [];

  return {
    calls,
    hook: {
      beforeWrite: async (input): Promise<void> => {
        database.events.push({ type: 'hook' });
        calls.push(input);
      },
    },
  };
}

type WriteCall = (
  service: OrganizationService,
  options?: OrganizationWriteOptions,
) => Promise<unknown>;

const WRITES: readonly (readonly [BPMOrganizationWriteOperation, WriteCall])[] =
  [
    [
      'createOrgUnit',
      (service, options) =>
        service.createOrgUnit(
          {
            code: 'NEW',
            metadataJson: '{}',
            name: 'New',
            parentId: 'root',
            type: OrgUnitTypeEnum.DEPARTMENT,
          },
          options,
        ),
    ],
    [
      'updateOrgUnit',
      (service, options) =>
        service.updateOrgUnit({ id: 'fin', parentId: 'ops' }, options),
    ],
    [
      'commitOrgUnitTreeDraft',
      (service, options) =>
        service.commitOrgUnitTreeDraft(
          {
            moves: [
              {
                baseUpdatedAt: UPDATED_AT.toISOString(),
                id: 'fin',
                parentId: 'ops',
              },
            ],
          },
          options,
        ),
    ],
    [
      'deleteOrgUnit',
      (service, options) =>
        service.deleteOrgUnit('old', {
          ...options,
          transferToOrgUnitId: 'ops',
        }),
    ],
    [
      'createPosition',
      (service, options) =>
        service.createPosition(
          { code: 'NEW', level: 2, metadataJson: '{}', name: 'New' },
          options,
        ),
    ],
    [
      'updatePosition',
      (service, options) =>
        service.updatePosition({ id: 'spare', name: 'Renamed' }, options),
    ],
    [
      'deletePosition',
      (service, options) => service.deletePosition('spare', options),
    ],
    [
      'createMembership',
      (service, options) =>
        service.createMembership(
          {
            effectiveFrom: '2026-02-01',
            effectiveTo: null,
            isPrimary: true,
            memberId: 'member-1',
            orgUnitId: 'ap',
            positionId: 'clerk',
          },
          options,
        ),
    ],
    [
      'updateMembership',
      (service, options) =>
        service.updateMembership({ id: 'm-second', isPrimary: true }, options),
    ],
    [
      'deleteMembership',
      (service, options) => service.deleteMembership('m-second', options),
    ],
    [
      'createManagerResolution',
      (service, options) =>
        service.createManagerResolution(
          {
            effectiveFrom: '2026-02-01',
            effectiveTo: null,
            managerMemberId: 'manager-2',
            priority: 1,
            scopeId: 'member-2',
            scopeType: ManagerResolutionScopeTypeEnum.MEMBER,
          },
          options,
        ),
    ],
    [
      'updateManagerResolution',
      (service, options) =>
        service.updateManagerResolution(
          { id: 'r-member', priority: 5 },
          options,
        ),
    ],
    [
      'deleteManagerResolution',
      (service, options) =>
        service.deleteManagerResolution('r-member', options),
    ],
  ];

const AUTH_CONTEXT: BPMAuthContext = {
  memberId: 'admin-1',
  metadata: {},
  permissions: [],
  roles: ['BPM_ADMIN'],
};

describe('organization write hook', (): void => {
  beforeEach((): void => {
    jest.useFakeTimers({ now: new Date('2026-05-13T00:00:00.000Z') });
    // `deletePosition` warns that the workflow tables are not registered.
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach((): void => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('names every create, update, delete and commit method of the service', (): void => {
    const methods = Object.getOwnPropertyNames(OrganizationService.prototype)
      .filter((name) => /^(create|update|delete|commit)/.test(name))
      .sort();

    expect([...BPM_ORGANIZATION_WRITE_OPERATIONS].sort()).toEqual(methods);
    expect(WRITES.map(([operation]) => operation).sort()).toEqual(methods);
  });

  it.each(WRITES)(
    '%s calls the hook once, in its transaction, before the first write',
    async (operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const { calls, hook } = createRecordingHook(database);

      await write(createService(database, hook), {
        authContext: AUTH_CONTEXT,
      });

      const writes = database.events.filter((event) => event.type === 'write');

      expect(calls).toHaveLength(1);
      expect(calls[0].operation).toBe(operation);
      expect(calls[0].authContext).toBe(AUTH_CONTEXT);
      expect(writes.length).toBeGreaterThan(0);
      writes.forEach((event): void => {
        expect(event.manager).toBe(calls[0].manager);
      });
      expect(database.events.map((event) => event.type)).toEqual([
        'begin',
        'hook',
        ...writes.map(() => 'write'),
        'commit',
      ]);
    },
  );

  it.each(WRITES)(
    '%s does not go through dataSource.transaction',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const before = database.snapshot();

      // What a host library may replace with one on another connection.
      jest
        .spyOn(database.dataSource, 'transaction')
        .mockImplementation((): never => {
          throw new Error('dataSource.transaction was called');
        });

      await write(createService(database));

      expect(database.snapshot()).not.toEqual(before);
    },
  );

  it('opens its only transaction in runWrite and writes through no injected repository', (): void => {
    const source = readFileSync(
      join(__dirname, 'organization.service.ts'),
      'utf8',
    );
    const runWriteStart = source.indexOf('private async runWrite');
    const runWrite = source.slice(
      runWriteStart,
      source.indexOf('\n  }\n', runWriteStart),
    );
    const transactionCall = /\.\s*transaction\s*(<[^(]*>)?\s*\(/g;

    expect(
      source.match(
        /this\s*\.\s*\w*Repository\s*\.\s*(save|update|delete|softDelete|softRemove|insert|remove|upsert|restore|increment|decrement)\s*\(/g,
      ),
    ).toBeNull();
    expect(runWriteStart).toBeGreaterThan(-1);
    expect(source.match(transactionCall)).toHaveLength(1);
    expect(runWrite.match(transactionCall)).toHaveLength(1);
  });

  it('rolls back what the hook wrote when deleteOrgUnit refuses inside the transaction', async (): Promise<void> => {
    const database = createFakeDatabase();
    const before = database.snapshot();
    const service = createService(database, {
      beforeWrite: async ({ manager }): Promise<void> => {
        await manager
          .getRepository(PositionEntity)
          .save({ id: 'written-by-hook' });
      },
    });

    // `fin` still has the child unit `ap`.
    await expect(service.deleteOrgUnit('fin')).rejects.toThrow(
      new BadRequestException('Org unit with child units cannot be deleted'),
    );
    expect(database.events.map((event) => event.type)).toEqual([
      'begin',
      'write',
      'rollback',
    ]);
    expect(database.snapshot()).toEqual(before);
  });

  it.each(WRITES)(
    '%s hands the hook a null authContext when the caller gives none',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const { calls, hook } = createRecordingHook(database);

      await write(createService(database, hook));

      expect(calls.map((call) => call.authContext)).toEqual([null]);
    },
  );

  it.each(WRITES)(
    '%s rethrows what the hook throws and writes nothing',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const before = database.snapshot();
      const refusal = new Error('refused by the host');
      const service = createService(database, {
        beforeWrite: (): Promise<void> => Promise.reject(refusal),
      });

      await expect(write(service)).rejects.toBe(refusal);
      expect(database.events.map((event) => event.type)).toEqual([
        'begin',
        'rollback',
      ]);
      expect(database.snapshot()).toEqual(before);
    },
  );

  it.each(WRITES)(
    '%s answers and stores the same with no hook and with an empty one',
    async (_operation, write): Promise<void> => {
      const plain = createFakeDatabase();
      const hooked = createFakeDatabase();
      const before = plain.snapshot();

      const plainResult = await write(createService(plain));
      const hookedResult = await write(
        createService(hooked, {
          beforeWrite: (): Promise<void> => Promise.resolve(),
        }),
      );

      expect(hookedResult).toEqual(plainResult);
      expect(hooked.snapshot()).toEqual(plain.snapshot());
      expect(plain.snapshot()).not.toEqual(before);
    },
  );

  // The hook runs between the check before the transaction and the write, so
  // what it changes here stands for a commit by another request in that gap.
  it.each([
    [
      MembershipEntity,
      {
        ...membership('m-late', 'member-3', 'ops', false),
        positionId: 'spare',
      },
      'Position with memberships cannot be deleted',
    ],
    [
      ManagerResolutionEntity,
      managerRule('r-late', ManagerResolutionScopeTypeEnum.POSITION, 'spare'),
      'Position with manager resolutions cannot be deleted',
    ],
  ])(
    'deletePosition refuses when a %p appears after its first check',
    async (entity, row, message): Promise<void> => {
      const database = createFakeDatabase();
      const service = createService(database, {
        beforeWrite: async ({ manager }): Promise<void> => {
          await manager.getRepository(entity).save(row);
        },
      });

      await expect(service.deletePosition('spare')).rejects.toThrow(message);
      expect(
        database
          .read(PositionEntity)
          .some((position) => position.id === 'spare'),
      ).toBe(true);
    },
  );

  it.each<readonly [string, WriteCall]>([
    [
      'createMembership',
      (service) =>
        service.createMembership({
          effectiveFrom: '2026-02-01',
          effectiveTo: null,
          isPrimary: true,
          memberId: 'member-1',
          orgUnitId: 'ap',
          positionId: 'spare',
        }),
    ],
    [
      'updateMembership',
      (service) =>
        service.updateMembership({ id: 'm-second', positionId: 'spare' }),
    ],
    [
      'createManagerResolution',
      (service) =>
        service.createManagerResolution({
          effectiveFrom: '2026-02-01',
          effectiveTo: null,
          managerMemberId: 'manager-2',
          priority: 1,
          scopeId: 'spare',
          scopeType: ManagerResolutionScopeTypeEnum.POSITION,
        }),
    ],
    [
      'updateManagerResolution',
      (service) =>
        service.updateManagerResolution({
          id: 'r-member',
          scopeId: 'spare',
          scopeType: ManagerResolutionScopeTypeEnum.POSITION,
        }),
    ],
  ])(
    '%s refuses a position deleted after its first check',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const before = database.snapshot();
      const service = createService(database, {
        beforeWrite: async ({ manager }): Promise<void> => {
          await manager.getRepository(PositionEntity).delete('spare');
        },
      });

      await expect(write(service)).rejects.toThrow(
        'Position spare was not found',
      );
      expect(database.snapshot()).toEqual(before);
    },
  );

  it.each([
    [OrgUnitEntity, orgUnit('late', 'spare-unit', 'org.nspare.nlate')],
    [MembershipEntity, membership('m-late', 'member-3', 'spare-unit', false)],
    [
      ManagerResolutionEntity,
      managerRule(
        'r-late',
        ManagerResolutionScopeTypeEnum.ORG_UNIT,
        'spare-unit',
      ),
    ],
  ])(
    'deleteOrgUnit refuses when a %p appears before it takes the lock',
    async (entity, row): Promise<void> => {
      const database = createFakeDatabase();

      await database
        .repository(OrgUnitEntity)
        .save(orgUnit('spare-unit', null, 'org.nspare'));

      const service = createService(database, {
        beforeWrite: async ({ manager }): Promise<void> => {
          await manager.getRepository(entity).save(row);
        },
      });

      await expect(service.deleteOrgUnit('spare-unit')).rejects.toThrow(
        BadRequestException,
      );
      expect(
        database.read(OrgUnitEntity).find((unit) => unit.id === 'spare-unit'),
      ).toHaveProperty('deletedAt', null);
    },
  );

  it.each<readonly [string, WriteCall]>([
    [
      'createOrgUnit',
      (service) =>
        service.createOrgUnit({
          code: 'NEW',
          metadataJson: '{}',
          name: 'New',
          parentId: 'ops',
          type: OrgUnitTypeEnum.DEPARTMENT,
        }),
    ],
    [
      'updateOrgUnit moving under it',
      (service) => service.updateOrgUnit({ id: 'fin', parentId: 'ops' }),
    ],
    [
      'updateOrgUnit renaming it',
      (service) => service.updateOrgUnit({ id: 'ops', name: 'Renamed' }),
    ],
    [
      'createMembership',
      (service) =>
        service.createMembership({
          effectiveFrom: '2026-02-01',
          effectiveTo: null,
          isPrimary: true,
          memberId: 'member-1',
          orgUnitId: 'ops',
          positionId: null,
        }),
    ],
    [
      'updateMembership',
      (service) =>
        service.updateMembership({ id: 'm-primary', orgUnitId: 'ops' }),
    ],
    [
      'createManagerResolution',
      (service) =>
        service.createManagerResolution({
          effectiveFrom: '2026-02-01',
          effectiveTo: null,
          managerMemberId: 'manager-2',
          priority: 1,
          scopeId: 'ops',
          scopeType: ManagerResolutionScopeTypeEnum.ORG_UNIT,
        }),
    ],
    [
      'updateManagerResolution',
      (service) =>
        service.updateManagerResolution({
          id: 'r-member',
          scopeId: 'ops',
          scopeType: ManagerResolutionScopeTypeEnum.ORG_UNIT,
        }),
    ],
  ])(
    '%s refuses an org unit deleted after its first check',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const before = database.snapshot();
      const service = createService(database, {
        beforeWrite: async ({ manager }): Promise<void> => {
          await manager.getRepository(OrgUnitEntity).softDelete('ops');
        },
      });

      await expect(write(service)).rejects.toThrow(
        'Org unit ops was not found',
      );
      expect(database.snapshot()).toEqual(before);
    },
  );

  it.each<readonly [string, WriteCall]>([
    [
      'createOrgUnit',
      (service) =>
        service.createOrgUnit({
          code: 'NEW',
          metadataJson: '{}',
          name: 'New',
          parentId: 'fin',
          type: OrgUnitTypeEnum.DEPARTMENT,
        }),
    ],
    [
      'updateOrgUnit',
      (service) => service.updateOrgUnit({ id: 'old', parentId: 'fin' }),
    ],
  ])(
    '%s builds the path from where the parent is when it writes',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const service = createService(database, {
        beforeWrite: async ({ manager }): Promise<void> => {
          await manager
            .getRepository(OrgUnitEntity)
            .update({ id: 'fin' }, { path: 'org.nroot.nops.nfin' });
        },
      });

      await expect(write(service)).resolves.toHaveProperty(
        'path',
        expect.stringMatching(/^org\.nroot\.nops\.nfin\.n/),
      );
    },
  );

  it('keeps what another request changed on fields the input leaves out', async (): Promise<void> => {
    const database = createFakeDatabase();
    const service = createService(database, {
      beforeWrite: async ({ manager, operation }): Promise<void> => {
        await (operation === 'updateOrgUnit'
          ? manager
              .getRepository(OrgUnitEntity)
              .update({ id: 'ops' }, { code: 'OPS-2' })
          : operation === 'updatePosition'
            ? manager
                .getRepository(PositionEntity)
                .update({ id: 'spare' }, { level: 9 })
            : operation === 'updateMembership'
              ? manager
                  .getRepository(MembershipEntity)
                  .update({ id: 'm-second' }, { effectiveTo: '2026-12-31' })
              : manager
                  .getRepository(ManagerResolutionEntity)
                  .update(
                    { id: 'r-member' },
                    { managerMemberId: 'manager-9' },
                  ));
      },
    });

    await expect(
      service.updateOrgUnit({ id: 'ops', name: 'Renamed' }),
    ).resolves.toMatchObject({ code: 'OPS-2', name: 'Renamed' });
    await expect(
      service.updatePosition({ id: 'spare', name: 'Renamed' }),
    ).resolves.toMatchObject({ level: 9, name: 'Renamed' });
    await expect(
      service.updateMembership({ id: 'm-second', isPrimary: true }),
    ).resolves.toMatchObject({ effectiveTo: '2026-12-31', isPrimary: true });
    await expect(
      service.updateManagerResolution({ id: 'r-member', priority: 5 }),
    ).resolves.toMatchObject({ managerMemberId: 'manager-9', priority: 5 });
  });

  it('refuses a manager rule that would make a member their own manager after another change', async (): Promise<void> => {
    const database = createFakeDatabase();
    const service = createService(database, {
      beforeWrite: async ({ manager }): Promise<void> => {
        await manager
          .getRepository(ManagerResolutionEntity)
          .update({ id: 'r-member' }, { managerMemberId: 'member-2' });
      },
    });

    await expect(
      service.updateManagerResolution({ id: 'r-member', scopeId: 'member-2' }),
    ).rejects.toThrow('Manager cannot be the scoped member');
  });

  it('refuses a tree draft whose moves together put two units under each other', async (): Promise<void> => {
    const database = createFakeDatabase();
    const repository = database.repository(OrgUnitEntity);

    await repository.save(orgUnit('ops-sub', 'ops', 'org.nroot.nops.nsub'));

    const before = database.snapshot();

    // `ap` sits under `fin` and `ops-sub` under `ops`; neither is moved itself.
    await expect(
      createService(database).commitOrgUnitTreeDraft({
        moves: [
          {
            baseUpdatedAt: UPDATED_AT.toISOString(),
            id: 'fin',
            parentId: 'ops-sub',
          },
          {
            baseUpdatedAt: UPDATED_AT.toISOString(),
            id: 'ops',
            parentId: 'ap',
          },
        ],
      }),
    ).rejects.toThrow('Org unit tree draft cannot create a cycle');
    expect(database.snapshot()).toEqual(before);
  });

  it('refuses to edit a membership another request moved meanwhile', async (): Promise<void> => {
    const database = createFakeDatabase();
    const service = createService(database, {
      beforeWrite: async ({ manager }): Promise<void> => {
        await manager
          .getRepository(MembershipEntity)
          .update({ id: 'm-second' }, { orgUnitId: 'ap' });
      },
    });

    await expect(
      service.updateMembership({ id: 'm-second', isPrimary: true }),
    ).rejects.toThrow('was moved by another request');
  });

  it('answers 409 when the row was moved off a unit that was then deleted', async (): Promise<void> => {
    const database = createFakeDatabase();
    const service = createService(database, {
      beforeWrite: async ({ manager }): Promise<void> => {
        const membership = await manager
          .getRepository(MembershipEntity)
          .findOne({ where: { id: 'm-second' } });

        await manager
          .getRepository(MembershipEntity)
          .update({ id: 'm-second' }, { orgUnitId: 'ap' });
        await manager
          .getRepository(OrgUnitEntity)
          .softDelete(membership?.orgUnitId ?? '');
      },
    });

    await expect(
      service.updateMembership({ id: 'm-second', isPrimary: true }),
    ).rejects.toThrow(
      new ConflictException('Membership m-second was moved by another request'),
    );
  });

  it('refuses a position code taken after the first check', async (): Promise<void> => {
    const database = createFakeDatabase();
    const service = createService(database, {
      beforeWrite: async ({ manager }): Promise<void> => {
        await manager
          .getRepository(PositionEntity)
          .update({ id: 'spare' }, { code: 'TAKEN' });
      },
    });

    await expect(
      service.createPosition({
        code: 'TAKEN',
        level: 1,
        metadataJson: '{}',
        name: 'New',
      }),
    ).rejects.toThrow('Position code TAKEN is already used');
  });

  it('calls no hook for a tree draft with no moves', async (): Promise<void> => {
    const database = createFakeDatabase();
    const { calls, hook } = createRecordingHook(database);

    await expect(
      createService(database, hook).commitOrgUnitTreeDraft({ moves: [] }),
    ).resolves.toEqual({ orgUnits: [] });
    expect(calls).toHaveLength(0);
  });

  it('does not reach the hook when a check before the transaction refuses', async (): Promise<void> => {
    const database = createFakeDatabase();
    const { calls, hook } = createRecordingHook(database);

    await expect(
      createService(database, hook).createPosition({
        code: 'CLERK',
        level: 1,
        metadataJson: '{}',
        name: 'Again',
      }),
    ).rejects.toThrow('Position code CLERK is already used');
    expect(calls).toHaveLength(0);
  });

  it.each(
    WRITES.filter(([operation]) =>
      ['createMembership', 'updateMembership'].includes(operation),
    ),
  )(
    '%s keeps the previous primary membership when the save fails',
    async (_operation, write): Promise<void> => {
      const database = createFakeDatabase();
      const failure = new Error('save failed');

      database.failSaveOf(MembershipEntity, failure);

      await expect(write(createService(database))).rejects.toBe(failure);
      expect(
        database.read(MembershipEntity).find((row) => row.id === 'm-primary'),
      ).toHaveProperty('isPrimary', true);
    },
  );
});

describe('OrganizationMutations auth context', (): void => {
  type ParamMetadata = Readonly<
    Record<
      string,
      {
        readonly factory?: (
          data: unknown,
          context: ExecutionContext,
        ) => unknown;
        readonly index: number;
      }
    >
  >;

  const input = { id: 'target' };
  const withInput = [[input], [input]] as const;
  const withId = [['target'], ['target']] as const;

  // Mutation arguments before the auth context, and what the service is given.
  const MUTATIONS: readonly (readonly [
    BPMOrganizationWriteOperation,
    readonly unknown[],
    readonly unknown[],
  ])[] = [
    ['createOrgUnit', ...withInput],
    ['updateOrgUnit', ...withInput],
    ['commitOrgUnitTreeDraft', ...withInput],
    ['deleteOrgUnit', ['target', 'successor'], ['target']],
    ['createPosition', ...withInput],
    ['updatePosition', ...withInput],
    ['deletePosition', ...withId],
    ['createMembership', ...withInput],
    ['updateMembership', ...withInput],
    ['deleteMembership', ...withId],
    ['createManagerResolution', ...withInput],
    ['updateManagerResolution', ...withInput],
    ['deleteManagerResolution', ...withId],
  ];

  it('covers every write', (): void => {
    expect(MUTATIONS.map(([operation]) => operation).sort()).toEqual(
      [...BPM_ORGANIZATION_WRITE_OPERATIONS].sort(),
    );
  });

  it.each(MUTATIONS)(
    '%s hands the signed-in caller to the service',
    async (operation, args, serviceArgs): Promise<void> => {
      const serviceMethod = jest.fn(() => Promise.resolve(true));
      const mutations = new OrganizationMutations({
        [operation]: serviceMethod,
      } as unknown as OrganizationService);

      await (
        mutations[operation] as unknown as (
          ...values: readonly unknown[]
        ) => Promise<unknown>
      ).call(mutations, ...args, AUTH_CONTEXT);

      expect(serviceMethod).toHaveBeenCalledWith(
        ...serviceArgs,
        operation === 'deleteOrgUnit'
          ? { authContext: AUTH_CONTEXT, transferToOrgUnitId: 'successor' }
          : { authContext: AUTH_CONTEXT },
      );

      // The last parameter is filled from the request, not from the client.
      const metadata = Reflect.getMetadata(
        '__routeArguments__',
        OrganizationMutations,
        operation,
      ) as ParamMetadata;
      const factory = Object.values(metadata).find(
        (parameter) => parameter.index === args.length,
      )?.factory;

      expect(
        factory?.(undefined, {
          getType: () => 'http',
          switchToHttp: () => ({
            getRequest: () => ({ bpmAuthContext: AUTH_CONTEXT }),
          }),
        } as unknown as ExecutionContext),
      ).toEqual(AUTH_CONTEXT);
    },
  );
});
