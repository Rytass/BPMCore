import { Logger } from '@nestjs/common';
import { FindOperator, Repository } from 'typeorm';
import { MembershipEntity } from '../organization/membership.entity';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';
import { TemplateViewerGrantReader } from './template-viewer-grant.reader';

const TODAY = '2026-06-15';

function grant(
  value: Partial<ApprovalTemplateViewerGrantEntity>,
): ApprovalTemplateViewerGrantEntity {
  return Object.assign(new ApprovalTemplateViewerGrantEntity(), {
    includeDescendants: false,
    revokedAt: null,
    targetId: 'unit-sales',
    targetType: TemplateViewerGrantTargetTypeEnum.ORG_UNIT,
    templateId: 'template-a',
    ...value,
  });
}

function membership(value: Partial<MembershipEntity>): MembershipEntity {
  return Object.assign(new MembershipEntity(), {
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    isPrimary: true,
    memberId: 'member-001',
    orgUnitId: 'unit-sales',
    positionId: null,
    ...value,
  });
}

function unit(
  id: string,
  path: string,
  deletedAt: Date | null = null,
): OrgUnitEntity {
  return Object.assign(new OrgUnitEntity(), { deletedAt, id, path });
}

const UNITS = [
  unit('unit-sales', 'root.sales'),
  unit('unit-field', 'root.sales.field'),
  unit('unit-salesx', 'root.salesx'),
];

/** The repositories answer the reader's `where` clauses as the database would. */
function createReader({
  grants,
  memberships,
  hasGrantEntity = true,
  orgUnits = UNITS,
}: {
  readonly grants: readonly ApprovalTemplateViewerGrantEntity[];
  readonly hasGrantEntity?: boolean;
  readonly memberships: readonly MembershipEntity[];
  readonly orgUnits?: readonly OrgUnitEntity[];
}): TemplateViewerGrantReader {
  return new TemplateViewerGrantReader(
    {
      find: (): Promise<readonly ApprovalTemplateViewerGrantEntity[]> =>
        hasGrantEntity
          ? Promise.resolve(grants.filter((row) => row.revokedAt === null))
          : Promise.reject(new Error('No metadata')),
      manager: { connection: { hasMetadata: (): boolean => hasGrantEntity } },
    } as unknown as Repository<ApprovalTemplateViewerGrantEntity>,
    {
      find: (options: {
        readonly where: { readonly memberId: string };
      }): Promise<readonly MembershipEntity[]> =>
        Promise.resolve(
          memberships.filter((row) => row.memberId === options.where.memberId),
        ),
    } as unknown as Repository<MembershipEntity>,
    {
      find: (options: {
        readonly where: { readonly id: FindOperator<string> };
      }): Promise<readonly OrgUnitEntity[]> =>
        Promise.resolve(
          orgUnits.filter((row) =>
            (options.where.id.value as unknown as readonly string[]).includes(
              row.id,
            ),
          ),
        ),
    } as unknown as Repository<OrgUnitEntity>,
  );
}

const read = (
  input: Parameters<typeof createReader>[0],
): Promise<readonly string[]> =>
  createReader(input).readGrantedTemplateIds('member-001', TODAY);

describe('TemplateViewerGrantReader', (): void => {
  it('names nothing, warning once, when the host leaves the entity out', async (): Promise<void> => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const reader = createReader({
      grants: [grant({})],
      hasGrantEntity: false,
      memberships: [membership({})],
    });

    await expect(
      reader.readGrantedTemplateIds('member-001', TODAY),
    ).resolves.toEqual([]);
    await reader.readGrantedTemplateIds('member-001', TODAY);

    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('names nothing without grants', async (): Promise<void> => {
    await expect(
      read({ grants: [], memberships: [membership({})] }),
    ).resolves.toEqual([]);
  });

  it('matches a unit grant for the unit itself', async (): Promise<void> => {
    await expect(
      read({ grants: [grant({})], memberships: [membership({})] }),
    ).resolves.toEqual(['template-a']);
  });

  it('reaches sub-units only with includeDescendants', async (): Promise<void> => {
    const memberships = [membership({ orgUnitId: 'unit-field' })];

    await expect(read({ grants: [grant({})], memberships })).resolves.toEqual(
      [],
    );
    await expect(
      read({ grants: [grant({ includeDescendants: true })], memberships }),
    ).resolves.toEqual(['template-a']);
  });

  it('does not treat a sibling sharing a prefix as a sub-unit', async (): Promise<void> => {
    await expect(
      read({
        grants: [grant({ includeDescendants: true })],
        memberships: [membership({ orgUnitId: 'unit-salesx' })],
      }),
    ).resolves.toEqual([]);
  });

  it('matches a position grant, and any membership, primary or not', async (): Promise<void> => {
    await expect(
      read({
        grants: [
          grant({
            targetId: 'position-auditor',
            targetType: TemplateViewerGrantTargetTypeEnum.POSITION,
            templateId: 'template-b',
          }),
          grant({}),
        ],
        memberships: [
          membership({ orgUnitId: 'unit-salesx' }),
          membership({ isPrimary: false, positionId: 'position-auditor' }),
        ],
      }),
    ).resolves.toEqual(['template-b', 'template-a']);
  });

  it.each([
    ['ended', { effectiveTo: '2026-06-14' }],
    ['not yet started', { effectiveFrom: '2026-06-16' }],
  ])(
    'ignores a membership that has %s',
    async (_label, dates): Promise<void> => {
      await expect(
        read({ grants: [grant({})], memberships: [membership(dates)] }),
      ).resolves.toEqual([]);
    },
  );

  it('ignores a revoked grant', async (): Promise<void> => {
    await expect(
      read({
        grants: [grant({ revokedAt: new Date('2026-06-01T00:00:00Z') })],
        memberships: [membership({})],
      }),
    ).resolves.toEqual([]);
  });

  it('gives nothing through a soft-deleted unit', async (): Promise<void> => {
    const deletedAt = new Date('2026-06-01T00:00:00Z');

    await expect(
      read({
        grants: [grant({ includeDescendants: true })],
        memberships: [membership({ orgUnitId: 'unit-field' })],
        orgUnits: [
          unit('unit-sales', 'root.sales', deletedAt),
          unit('unit-field', 'root.sales.field'),
        ],
      }),
    ).resolves.toEqual([]);
    await expect(
      read({
        grants: [grant({ includeDescendants: true })],
        memberships: [membership({ orgUnitId: 'unit-field' })],
        orgUnits: [
          unit('unit-sales', 'root.sales'),
          unit('unit-field', 'root.sales.field', deletedAt),
        ],
      }),
    ).resolves.toEqual([]);
  });

  it('names a template once, in lower case', async (): Promise<void> => {
    await expect(
      read({
        grants: [
          grant({ templateId: 'TEMPLATE-A' }),
          grant({ includeDescendants: true, templateId: 'template-a' }),
        ],
        memberships: [membership({})],
      }),
    ).resolves.toEqual(['template-a']);
  });
});
