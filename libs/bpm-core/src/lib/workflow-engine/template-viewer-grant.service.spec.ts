import 'reflect-metadata';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, EntityManager, FindOperator, Repository } from 'typeorm';
import type { BPMAuthContext } from '../bpm-auth';
import { MembershipEntity } from '../organization/membership.entity';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { PositionEntity } from '../organization/position.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { AddApprovalTemplateViewerGrantInput } from './dto/approval-template-viewer-grant.input';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';
import { TemplateViewerGrantReader } from './template-viewer-grant.reader';
import { TemplateViewerGrantService } from './template-viewer-grant.service';
import { WorkflowEngineService } from './workflow-engine.service';

const TEMPLATE_A = '11111111-1111-4111-8111-111111111111';
const TEMPLATE_B = '22222222-2222-4222-8222-222222222222';
const RETIRED_TEMPLATE = '33333333-3333-4333-8333-333333333333';
const SALES = 'aaaaaaaa-0000-4000-8000-000000000001';
const FIELD = 'aaaaaaaa-0000-4000-8000-000000000002';
const RETIRED = 'aaaaaaaa-0000-4000-8000-000000000003';
const AUDITOR = 'bbbbbbbb-0000-4000-8000-000000000001';
const GRANT_ID = 'cccccccc-0000-4000-8000-000000000001';

const ACTOR: BPMAuthContext = {
  memberId: 'member-admin',
  metadata: {},
  permissions: [],
  roles: ['BPM_ADMIN'],
};

type Row = Record<string, unknown>;

function matches(row: Row, where: unknown): boolean {
  if (Array.isArray(where)) {
    return where.some((clause) => matches(row, clause));
  }

  return Object.entries((where ?? {}) as Row).every(([key, expected]) => {
    if (!(expected instanceof FindOperator)) {
      return row[key] === expected;
    }

    return expected.type === 'isNull'
      ? row[key] === null
      : (expected.value as unknown as readonly unknown[]).includes(row[key]);
  });
}

function grantRow(value: Row): Row {
  return {
    includeDescendants: false,
    revokedAt: null,
    revokedByMemberId: null,
    targetId: SALES,
    targetType: TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
    templateId: TEMPLATE_A,
    ...value,
  };
}

function setUp({
  excluded = [],
  grants = [],
  policyFails = false,
  saveError,
}: {
  readonly excluded?: readonly string[];
  readonly grants?: Row[];
  readonly policyFails?: boolean;
  readonly saveError?: unknown;
} = {}): {
  readonly grants: Row[];
  readonly locks: string[];
  readonly manager: EntityManager;
  readonly service: TemplateViewerGrantService;
} {
  const locks: string[] = [];
  const membership = (
    memberId: string,
    orgUnitId: string,
    value: Row = {},
  ): Row => ({
    effectiveFrom: '2000-01-01',
    effectiveTo: null,
    memberId,
    orgUnitId,
    positionId: null,
    ...value,
  });
  const tables = new Map<unknown, Row[]>([
    [ApprovalTemplateViewerGrantEntity, grants],
    [
      ApprovalTemplateEntity,
      [
        ...[TEMPLATE_A, TEMPLATE_B].map((id) => ({ deletedAt: null, id })),
        { deletedAt: new Date(), id: RETIRED_TEMPLATE },
      ],
    ],
    [
      OrgUnitEntity,
      [
        { deletedAt: null, id: SALES, path: 'org.sales' },
        { deletedAt: null, id: FIELD, path: 'org.sales.field' },
        { deletedAt: new Date(), id: RETIRED, path: 'org.retired' },
      ],
    ],
    [PositionEntity, [{ id: AUDITOR }]],
    [
      MembershipEntity,
      [
        membership('member-sales', SALES, { positionId: AUDITOR }),
        membership('member-field', FIELD),
        membership('member-field', SALES),
        membership('member-ended', SALES, { effectiveTo: '2000-12-31' }),
        membership('member-future', SALES, { effectiveFrom: '2999-01-01' }),
        membership('member-retired', RETIRED),
      ],
    ],
  ]);
  const repository = (entity: unknown): unknown => {
    const rows = tables.get(entity) ?? [];
    const select = (where: unknown): Row[] =>
      rows.filter((row) => matches(row, where));

    return {
      create: (value: Row): Row => ({ ...value }),
      find: ({ where }: { readonly where?: unknown }): Promise<Row[]> =>
        Promise.resolve(select(where)),
      findOne: ({
        lock,
        where,
        withDeleted = false,
      }: {
        readonly lock?: { readonly mode: string };
        readonly where: unknown;
        readonly withDeleted?: boolean;
      }): Promise<Row | null> => {
        if (lock) {
          locks.push(lock.mode);
        }

        // As TypeORM does for the template's `@DeleteDateColumn`.
        const found = select(where).find(
          (row) =>
            entity !== ApprovalTemplateEntity || withDeleted || !row.deletedAt,
        );

        return Promise.resolve(found ?? null);
      },
      merge: (target: Row, patch: Row): Row => Object.assign(target, patch),
      save: (value: Row | Row[]): Promise<Row | Row[]> => {
        if (saveError) {
          return Promise.reject(saveError);
        }

        [value].flat().forEach((row) => {
          if (!rows.includes(row)) {
            rows.push(row);
          }
        });

        return Promise.resolve(value);
      },
    };
  };
  const manager = {
    getRepository: repository,
    transaction: (
      run: (value: unknown) => Promise<unknown>,
    ): Promise<unknown> => run(manager),
  };
  // The engine's own policy accessor and runner, without its repositories.
  const engine = Object.assign(Object.create(WorkflowEngineService.prototype), {
    logger: new Logger('test'),
    workflowReadPolicy: {
      readAllExcludedTemplateIds: (): Promise<readonly string[]> =>
        policyFails
          ? Promise.reject(new Error('policy down'))
          : Promise.resolve(excluded),
    },
    workflowReadPolicyTimeoutMs: 5000,
  }) as WorkflowEngineService;
  const service = new TemplateViewerGrantService(
    repository(
      ApprovalTemplateViewerGrantEntity,
    ) as Repository<ApprovalTemplateViewerGrantEntity>,
    { manager } as unknown as DataSource,
    new TemplateViewerGrantReader(
      repository(
        ApprovalTemplateViewerGrantEntity,
      ) as Repository<ApprovalTemplateViewerGrantEntity>,
      repository(MembershipEntity) as Repository<MembershipEntity>,
      repository(OrgUnitEntity) as Repository<OrgUnitEntity>,
    ),
    engine,
  );

  return {
    grants,
    locks,
    manager: manager as unknown as EntityManager,
    service,
  };
}

const unitTarget = (
  targetId: string,
  includeDescendants = false,
): {
  readonly includeDescendants: boolean;
  readonly targetId: string;
  readonly targetType: TemplateViewerGrantTargetTypeEnum;
} => ({
  includeDescendants,
  targetId,
  targetType: TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
});

describe('TemplateViewerGrantService', () => {
  beforeEach((): void => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  it('adds a grant under shared locks, with lower-case ids and the actor', async (): Promise<void> => {
    const { grants, locks, service } = setUp();

    await service.addGrant(
      {
        ...unitTarget(SALES.toUpperCase(), true),
        templateId: TEMPLATE_A,
      },
      ACTOR,
    );

    expect(grants).toEqual([
      expect.objectContaining({
        createdByMemberId: 'member-admin',
        includeDescendants: true,
        revokedAt: null,
        targetId: SALES,
        templateId: TEMPLATE_A,
      }),
    ]);
    expect(locks).toEqual(['pessimistic_read', 'pessimistic_read']);
  });

  it('never stores sub-units on a position grant', async (): Promise<void> => {
    const { service } = setUp();

    await expect(
      service.addGrant(
        {
          includeDescendants: true,
          targetId: AUDITOR,
          targetType: TemplateViewerGrantTargetTypeEnum.POSITION,
          templateId: TEMPLATE_A,
        },
        ACTOR,
      ),
    ).resolves.toHaveProperty('includeDescendants', false);
  });

  it.each([
    ['a deleted unit', unitTarget(RETIRED)],
    ['an unknown unit', unitTarget(TEMPLATE_A)],
    ['a malformed id', unitTarget('sales')],
  ])('refuses %s', async (_name, target): Promise<void> => {
    const { grants, service } = setUp();

    await expect(
      service.addGrant({ ...target, templateId: TEMPLATE_A }, ACTOR),
    ).rejects.toThrow('was not found');
    expect(grants).toHaveLength(0);
  });

  it('turns a second live grant of one target into a 409', async (): Promise<void> => {
    const { service } = setUp({
      saveError: {
        driverError: {
          code: '23505',
          constraint: 'UQ_approval_template_viewer_grants_live',
        },
      },
    });

    await expect(
      service.addGrant({ ...unitTarget(SALES), templateId: TEMPLATE_A }, ACTOR),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('refuses add and copy on a template the policy excludes', async (): Promise<void> => {
    const { grants, service } = setUp({
      excluded: [TEMPLATE_B],
      grants: [grantRow({})],
    });

    await expect(service.canHaveGrants(TEMPLATE_B, ACTOR)).resolves.toBe(false);
    await expect(service.canHaveGrants(TEMPLATE_A, ACTOR)).resolves.toBe(true);
    await expect(
      service.addGrant({ ...unitTarget(SALES), templateId: TEMPLATE_B }, ACTOR),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      service.copyGrants(TEMPLATE_A, TEMPLATE_B, ACTOR),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      service.copyGrants(TEMPLATE_B, TEMPLATE_A, ACTOR),
    ).rejects.toMatchObject({ status: 409 });
    expect(grants).toHaveLength(1);
  });

  it('writes nothing when the policy cannot answer', async (): Promise<void> => {
    const { grants, service } = setUp({
      grants: [grantRow({})],
      policyFails: true,
    });

    for (const run of [
      (): Promise<unknown> => service.canHaveGrants(TEMPLATE_A, ACTOR),
      (): Promise<unknown> =>
        service.addGrant(
          { ...unitTarget(FIELD), templateId: TEMPLATE_A },
          ACTOR,
        ),
      (): Promise<unknown> => service.copyGrants(TEMPLATE_A, TEMPLATE_B, ACTOR),
    ]) {
      await expect(run()).rejects.toThrow(ServiceUnavailableException);
    }

    expect(grants).toHaveLength(1);
  });

  it('revokes once, keeping the row', async (): Promise<void> => {
    const { grants, service } = setUp({
      grants: [grantRow({ id: GRANT_ID })],
    });

    await service.revokeGrant(GRANT_ID, ACTOR);

    expect(grants).toEqual([
      expect.objectContaining({
        revokedAt: expect.any(Date),
        revokedByMemberId: 'member-admin',
      }),
    ]);
    await expect(service.revokeGrant(GRANT_ID, ACTOR)).rejects.toMatchObject({
      status: 409,
    });
    await expect(service.listGrants(TEMPLATE_A)).resolves.toHaveLength(0);
    await expect(
      service.listGrants(TEMPLATE_A, { includeRevoked: true }),
    ).resolves.toHaveLength(1);
  });

  it('copies the live grants whose target still exists and is not held yet', async (): Promise<void> => {
    const { service } = setUp({
      grants: [
        grantRow({ includeDescendants: true }),
        grantRow({ targetId: FIELD }),
        grantRow({ targetId: RETIRED }),
        grantRow({ revokedAt: new Date(), targetId: AUDITOR }),
        grantRow({ targetId: FIELD, templateId: TEMPLATE_B }),
      ],
    });

    await expect(
      service.copyGrants(TEMPLATE_A, TEMPLATE_B, ACTOR),
    ).resolves.toEqual([
      expect.objectContaining({
        createdByMemberId: 'member-admin',
        includeDescendants: true,
        targetId: SALES,
        templateId: TEMPLATE_B,
      }),
    ]);
  });

  it('copies inside the transaction of a manager the host passes', async (): Promise<void> => {
    const { grants, manager, service } = setUp({ grants: [grantRow({})] });
    const transaction = jest.fn(
      (run: (value: EntityManager) => Promise<unknown>): Promise<unknown> =>
        run(manager),
    );

    await service.copyGrants(TEMPLATE_A, TEMPLATE_B, ACTOR, {
      transaction,
    } as unknown as EntityManager);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(grants).toHaveLength(2);
  });

  it('copies from a soft-deleted template', async (): Promise<void> => {
    const { service } = setUp({
      grants: [grantRow({ templateId: RETIRED_TEMPLATE })],
    });

    await expect(
      service.copyGrants(RETIRED_TEMPLATE, TEMPLATE_B, ACTOR),
    ).resolves.toEqual([
      expect.objectContaining({ targetId: SALES, templateId: TEMPLATE_B }),
    ]);
  });

  it('refuses to count a target id that is not a uuid', async (): Promise<void> => {
    await expect(
      setUp().service.countQualifiedMembers([unitTarget('sales')]),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('accepts a fixed id that carries no RFC 9562 version', async (): Promise<void> => {
    const fixedId = '00000000-0000-0000-0000-000000000001';
    const { service } = setUp();

    await expect(
      service.countQualifiedMembers([unitTarget(fixedId)]),
    ).resolves.toBe(0);
    await expect(
      service.addGrant({ ...unitTarget(SALES), templateId: fixedId }, ACTOR),
    ).rejects.toThrow(`Approval template ${fixedId} was not found`);
    await expect(
      validate(
        plainToInstance(AddApprovalTemplateViewerGrantInput, {
          targetId: fixedId,
          targetType: TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
          templateId: fixedId,
        }),
      ),
    ).resolves.toEqual([]);
  });

  it.each([
    ['one unit', [unitTarget(SALES)], 2],
    ['a sub-unit', [unitTarget(FIELD)], 1],
    ['a deleted unit', [unitTarget(RETIRED)], 0],
    [
      'a position and the units, each member once',
      [
        {
          includeDescendants: false,
          targetId: AUDITOR,
          targetType: TemplateViewerGrantTargetTypeEnum.POSITION,
        },
        unitTarget(SALES, true),
      ],
      2,
    ],
    ['nothing', [], 0],
  ])(
    'counts the members %s would name today',
    async (_name, targets, expected): Promise<void> => {
      await expect(
        setUp().service.countQualifiedMembers(targets),
      ).resolves.toBe(expected);
    },
  );
});
