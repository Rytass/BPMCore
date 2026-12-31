import type { Repository } from 'typeorm';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import type { BPMRootRuntimeOptions } from '../bpm/bpm-root-options';
import type { MembershipEntity } from '../organization/membership.entity';
import type { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import type { ApprovalTemplateEntity } from '../template/approval-template.entity';
import type { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import type { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import type { TaskEntity } from '../workflow-engine/task.entity';
import { ApprovalInstanceStateEnum } from '../workflow-engine/workflow-engine.enums';
import { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';

type Policy = NonNullable<WorkflowDefinition['supplementAttachments']>;

const TODAY = '2026-12-07';

interface Fixture {
  readonly membershipFind: jest.Mock;
  readonly service: AttachmentSupplementEligibilityService;
}

const createFixture = ({
  currentVersionId = 'version-now',
  decidedBy = [],
  memberships = [],
  policy,
}: {
  readonly currentVersionId?: string | null;
  readonly decidedBy?: readonly string[];
  readonly memberships?: readonly Pick<
    MembershipEntity,
    'effectiveFrom' | 'effectiveTo' | 'memberId' | 'positionId'
  >[];
  readonly policy: Policy | undefined;
}): Fixture => {
  const membershipFind = jest.fn(
    ({
      where,
    }: {
      readonly where: {
        readonly memberId: string;
        readonly positionId: { readonly value: readonly string[] };
      };
    }) =>
      Promise.resolve(
        memberships.filter(
          (membership) =>
            membership.memberId === where.memberId &&
            membership.positionId !== null &&
            where.positionId.value.includes(membership.positionId),
        ),
      ),
  );
  const service = new AttachmentSupplementEligibilityService(
    {
      findOne: () => Promise.resolve({ currentVersionId, id: 'template-1' }),
    } as unknown as Repository<ApprovalTemplateEntity>,
    {
      findOne: ({ where }: { readonly where: { readonly id: string } }) =>
        Promise.resolve({
          id: where.id,
          workflowDefinition: { supplementAttachments: policy },
        }),
    } as unknown as Repository<ApprovalTemplateVersionEntity>,
    {
      find: () => Promise.resolve([{ id: 'task-1' }]),
    } as unknown as Repository<TaskEntity>,
    {
      find: ({
        where,
      }: {
        readonly where: { readonly decidedByMemberId: string };
      }) =>
        Promise.resolve(
          decidedBy.includes(where.decidedByMemberId) ? [{ id: 'd-1' }] : [],
        ),
    } as unknown as Repository<TaskDecisionEntity>,
    { find: membershipFind } as unknown as Repository<MembershipEntity>,
    { organizationTimeZone: 'UTC' } as BPMRootRuntimeOptions,
  );

  jest.useFakeTimers().setSystemTime(new Date(`${TODAY}T08:00:00.000Z`));

  return { membershipFind, service };
};

const instance = (
  state: ApprovalInstanceStateEnum = ApprovalInstanceStateEnum.APPROVED,
): ApprovalInstanceEntity =>
  ({
    id: 'instance-1',
    initiatorMemberId: 'member-initiator',
    state,
    submittedByMemberId: 'member-assistant',
    templateId: 'template-1',
  }) as ApprovalInstanceEntity;

const policy = (overrides: Partial<Policy> = {}): Policy => ({
  allowApprovers: false,
  allowInitiator: false,
  positionIds: [],
  ...overrides,
});

describe('AttachmentSupplementEligibilityService', (): void => {
  afterEach((): void => {
    jest.useRealTimers();
  });

  describe('readPolicy', (): void => {
    it('answers null without a policy, without a published version, or with nothing enabled', async (): Promise<void> => {
      await expect(
        createFixture({ policy: undefined }).service.readPolicy('template-1'),
      ).resolves.toBeNull();
      await expect(
        createFixture({
          currentVersionId: null,
          policy: policy({ allowInitiator: true }),
        }).service.readPolicy('template-1'),
      ).resolves.toBeNull();
      await expect(
        createFixture({ policy: policy() }).service.readPolicy('template-1'),
      ).resolves.toBeNull();
    });

    it('reads the policy of the current published version', async (): Promise<void> => {
      const enabled = policy({ allowInitiator: true });

      await expect(
        createFixture({ policy: enabled }).service.readPolicy('template-1'),
      ).resolves.toEqual(enabled);
    });
  });

  describe('evaluate', (): void => {
    it('forbids everybody when the template has no policy', async (): Promise<void> => {
      const { service } = createFixture({ policy: undefined });

      await expect(
        service.evaluate(instance(), 'member-initiator'),
      ).resolves.toBe('FORBIDDEN');
    });

    it.each(['member-initiator', 'member-assistant'])(
      'allows %s when allowInitiator is on',
      async (memberId: string): Promise<void> => {
        const { service } = createFixture({
          policy: policy({ allowInitiator: true }),
        });

        await expect(service.evaluate(instance(), memberId)).resolves.toBe(
          'ALLOWED',
        );
        await expect(
          service.evaluate(instance(), 'member-stranger'),
        ).resolves.toBe('FORBIDDEN');
      },
    );

    it('keeps the applicant out when only allowApprovers is on', async (): Promise<void> => {
      const { service } = createFixture({
        decidedBy: ['member-approver'],
        policy: policy({ allowApprovers: true }),
      });

      await expect(
        service.evaluate(instance(), 'member-initiator'),
      ).resolves.toBe('FORBIDDEN');
      await expect(
        service.evaluate(instance(), 'member-approver'),
      ).resolves.toBe('ALLOWED');
    });

    it('allows a member who holds a named position today, and not an expired or future one', async (): Promise<void> => {
      const base = { memberId: 'member-finance', positionId: 'pos-finance' };
      const named = policy({ positionIds: ['pos-finance'] });

      await expect(
        createFixture({
          memberships: [
            { ...base, effectiveFrom: '2026-01-01', effectiveTo: null },
          ],
          policy: named,
        }).service.evaluate(instance(), 'member-finance'),
      ).resolves.toBe('ALLOWED');
      await expect(
        createFixture({
          memberships: [
            { ...base, effectiveFrom: '2026-01-01', effectiveTo: TODAY },
          ],
          policy: named,
        }).service.evaluate(instance(), 'member-finance'),
      ).resolves.toBe('ALLOWED');
      await expect(
        createFixture({
          memberships: [
            { ...base, effectiveFrom: '2025-01-01', effectiveTo: '2026-12-06' },
          ],
          policy: named,
        }).service.evaluate(instance(), 'member-finance'),
      ).resolves.toBe('FORBIDDEN');
      await expect(
        createFixture({
          memberships: [
            { ...base, effectiveFrom: '2026-12-08', effectiveTo: null },
          ],
          policy: named,
        }).service.evaluate(instance(), 'member-finance'),
      ).resolves.toBe('FORBIDDEN');
      await expect(
        createFixture({
          memberships: [
            {
              ...base,
              effectiveFrom: '2026-01-01',
              effectiveTo: null,
              positionId: 'pos-other',
            },
          ],
          policy: named,
        }).service.evaluate(instance(), 'member-finance'),
      ).resolves.toBe('FORBIDDEN');
    });

    it.each([
      ApprovalInstanceStateEnum.APPROVED,
      ApprovalInstanceStateEnum.REJECTED,
    ])('takes a supplement on a %s case', async (state): Promise<void> => {
      const { service } = createFixture({
        policy: policy({ allowInitiator: true }),
      });

      await expect(
        service.evaluate(instance(state), 'member-initiator'),
      ).resolves.toBe('ALLOWED');
    });

    it.each([
      ApprovalInstanceStateEnum.RUNNING,
      ApprovalInstanceStateEnum.RETURNED,
      ApprovalInstanceStateEnum.CANCELLED,
      ApprovalInstanceStateEnum.EXPIRED,
    ])(
      'tells a qualified member a %s case is not in a state for it',
      async (state): Promise<void> => {
        const { service } = createFixture({
          policy: policy({ allowInitiator: true }),
        });

        await expect(
          service.evaluate(instance(state), 'member-initiator'),
        ).resolves.toBe('STATE_NOT_SUPPLEMENTABLE');
        await expect(
          service.evaluate(instance(state), 'member-stranger'),
        ).resolves.toBe('FORBIDDEN');
      },
    );

    it('reads the policy through the reader it is given', async (): Promise<void> => {
      const { service } = createFixture({ policy: undefined });
      const reader = jest.fn(() =>
        Promise.resolve(policy({ allowInitiator: true })),
      );

      await expect(
        service.evaluate(instance(), 'member-initiator', reader),
      ).resolves.toBe('ALLOWED');
      expect(reader).toHaveBeenCalledWith('template-1');
    });
  });

  describe('holdsSupplementPosition', (): void => {
    const finance = {
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      memberId: 'member-finance',
      positionId: 'pos-finance',
    };

    it('is true for a position holder on a closed case only', async (): Promise<void> => {
      const { service } = createFixture({
        memberships: [finance],
        policy: policy({ positionIds: ['pos-finance'] }),
      });

      await expect(
        service.holdsSupplementPosition(instance(), 'member-finance'),
      ).resolves.toBe(true);
      await expect(
        service.holdsSupplementPosition(
          instance(ApprovalInstanceStateEnum.RUNNING),
          'member-finance',
        ),
      ).resolves.toBe(false);
      await expect(
        service.holdsSupplementPosition(instance(), 'member-stranger'),
      ).resolves.toBe(false);
    });

    it('does not count allowInitiator or allowApprovers as a position', async (): Promise<void> => {
      const { membershipFind, service } = createFixture({
        policy: policy({ allowApprovers: true, allowInitiator: true }),
      });

      await expect(
        service.holdsSupplementPosition(instance(), 'member-initiator'),
      ).resolves.toBe(false);
      expect(membershipFind).not.toHaveBeenCalled();
    });
  });

  describe('listSupplementPositionInstanceIds', (): void => {
    const HELD = 'c0000000-0000-4000-8000-00000000000a';
    const NOT_HELD = 'c0000000-0000-4000-8000-00000000000b';

    const createBatchFixture = (
      positionIdsByTemplateId: Readonly<Record<string, readonly string[]>>,
    ): Readonly<{
      finds: readonly jest.Mock[];
      service: AttachmentSupplementEligibilityService;
    }> => {
      const { membershipFind, service } = createFixture({
        memberships: [
          {
            effectiveFrom: '2026-01-01',
            effectiveTo: null,
            memberId: 'member-finance',
            positionId: HELD,
          },
          {
            effectiveFrom: '2025-01-01',
            effectiveTo: '2026-12-06',
            memberId: 'member-finance',
            positionId: NOT_HELD,
          },
        ],
        policy: undefined,
      });
      const templateIds = Object.keys(positionIdsByTemplateId);
      const templateFind = jest.fn(() =>
        Promise.resolve(
          templateIds.map((id) => ({ currentVersionId: `${id}-now`, id })),
        ),
      );
      const versionFind = jest.fn(() =>
        Promise.resolve(
          templateIds.map((id) => ({
            id: `${id}-now`,
            workflowDefinition: {
              supplementAttachments: policy({
                positionIds: positionIdsByTemplateId[id],
              }),
            },
          })),
        ),
      );

      Object.assign(service, {
        templateRepository: { find: templateFind },
        templateVersionRepository: { find: versionFind },
      });

      return { finds: [templateFind, versionFind, membershipFind], service };
    };
    const caseOf = (
      id: string,
      templateId: string,
      state?: ApprovalInstanceStateEnum,
    ): ApprovalInstanceEntity =>
      ({ ...instance(state), id, templateId }) as ApprovalInstanceEntity;

    it('answers many cases of several templates with one query of each kind', async (): Promise<void> => {
      const { finds, service } = createBatchFixture({
        'template-expired': [NOT_HELD],
        'template-held': [HELD.toUpperCase(), 'not-a-uuid'],
        'template-none': [],
      });

      await expect(
        service.listSupplementPositionInstanceIds(
          [
            caseOf('held-1', 'template-held'),
            caseOf('held-2', 'template-held'),
            caseOf(
              'running',
              'template-held',
              ApprovalInstanceStateEnum.RUNNING,
            ),
            caseOf('expired', 'template-expired'),
            caseOf('none', 'template-none'),
          ],
          'member-finance',
        ),
      ).resolves.toEqual(new Set(['held-1', 'held-2']));
      finds.forEach((find): void => {
        expect(find).toHaveBeenCalledTimes(1);
      });
    });

    it('reads nothing when no case is closed', async (): Promise<void> => {
      const { finds, service } = createBatchFixture({
        'template-held': [HELD],
      });

      await expect(
        service.listSupplementPositionInstanceIds(
          [
            caseOf(
              'running',
              'template-held',
              ApprovalInstanceStateEnum.RUNNING,
            ),
          ],
          'member-finance',
        ),
      ).resolves.toEqual(new Set());
      finds.forEach((find): void => {
        expect(find).not.toHaveBeenCalled();
      });
    });
  });
});
