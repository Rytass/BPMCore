import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { WorkflowSupplementAttachmentsPolicy } from '@rytass/bpm-core-shared/workflow';
import { isUUID } from 'class-validator';
import { In, Repository } from 'typeorm';
import {
  BPM_ROOT_OPTIONS,
  type BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import { MembershipEntity } from '../organization/membership.entity';
import { isMembershipEffectiveOn } from '../organization/membership-effective';
import {
  formatDateOnlyInTimeZone,
  resolveBPMOrganizationTimeZone,
} from '../organization/organization-time-zone';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { readDistinctSubmitterMemberId } from '../workflow-engine/instance-submitter';
import { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import { ApprovalInstanceStateEnum } from '../workflow-engine/workflow-engine.enums';

/** ADR 29 §2.2: only a case that has been decided on can be supplemented. */
export const SUPPLEMENTABLE_INSTANCE_STATES: readonly ApprovalInstanceStateEnum[] =
  [ApprovalInstanceStateEnum.APPROVED, ApprovalInstanceStateEnum.REJECTED];

export type SupplementEligibility =
  | 'ALLOWED'
  /** The member qualifies, but the case is not in a state that takes a supplement. */
  | 'STATE_NOT_SUPPLEMENTABLE'
  /** No policy, or the policy does not name this member. */
  | 'FORBIDDEN';

type SupplementInstance = Pick<
  ApprovalInstanceEntity,
  'id' | 'initiatorMemberId' | 'state' | 'submittedByMemberId' | 'templateId'
>;

/**
 * Judges who may add supplementary attachments to a closed case (ADR 29 §2).
 *
 * The policy is read from the template's currently published version, not from
 * the case's snapshot: a supplement is an after-the-fact operation, so a
 * setting turned on in a newer version applies to older cases as well.
 */
@Injectable()
export class AttachmentSupplementEligibilityService {
  private readonly organizationTimeZone: string;

  constructor(
    @InjectRepository(ApprovalTemplateEntity)
    private readonly templateRepository: Repository<ApprovalTemplateEntity>,
    @InjectRepository(ApprovalTemplateVersionEntity)
    private readonly templateVersionRepository: Repository<ApprovalTemplateVersionEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepository: Repository<TaskEntity>,
    @InjectRepository(TaskDecisionEntity)
    private readonly taskDecisionRepository: Repository<TaskDecisionEntity>,
    @InjectRepository(MembershipEntity)
    private readonly membershipRepository: Repository<MembershipEntity>,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    rootOptions?: BPMRootRuntimeOptions,
  ) {
    this.organizationTimeZone = resolveBPMOrganizationTimeZone(
      rootOptions?.organizationTimeZone,
    );
  }

  /**
   * The supplement policy of the template's current published version, or
   * `null` when it has none or nothing in it is enabled.
   */
  async readPolicy(
    templateId: string,
  ): Promise<WorkflowSupplementAttachmentsPolicy | null> {
    const template = await this.templateRepository.findOne({
      select: { currentVersionId: true, id: true },
      where: { id: templateId },
      withDeleted: true,
    });

    if (!template?.currentVersionId) {
      return null;
    }

    const version = await this.templateVersionRepository.findOne({
      select: { id: true, workflowDefinition: true },
      where: { id: template.currentVersionId },
    });

    return readEnabledPolicy(version);
  }

  async evaluate(
    instance: SupplementInstance,
    memberId: string,
    policyReader: (
      templateId: string,
    ) => Promise<WorkflowSupplementAttachmentsPolicy | null> = (templateId) =>
      this.readPolicy(templateId),
  ): Promise<SupplementEligibility> {
    const policy = await policyReader(instance.templateId);

    if (!policy || !(await this.qualifies(instance, memberId, policy))) {
      return 'FORBIDDEN';
    }

    return SUPPLEMENTABLE_INSTANCE_STATES.includes(instance.state)
      ? 'ALLOWED'
      : 'STATE_NOT_SUPPLEMENTABLE';
  }

  /**
   * Whether `memberId` may read a case only because a position they hold
   * qualifies them to supplement it (ADR 29 §2.4). Limited to a case in a
   * state that takes a supplement.
   */
  async holdsSupplementPosition(
    instance: SupplementInstance,
    memberId: string,
  ): Promise<boolean> {
    if (!SUPPLEMENTABLE_INSTANCE_STATES.includes(instance.state)) {
      return false;
    }

    const policy = await this.readPolicy(instance.templateId);

    return (
      policy !== null &&
      (await this.holdsAnyPosition(memberId, policy.positionIds))
    );
  }

  /**
   * {@link holdsSupplementPosition} for several cases: the ids of those it
   * answers `true` for. At most three queries, however many cases there are.
   */
  async listSupplementPositionInstanceIds(
    instances: readonly SupplementInstance[],
    memberId: string,
  ): Promise<ReadonlySet<string>> {
    const closed = instances.filter((instance): boolean =>
      SUPPLEMENTABLE_INSTANCE_STATES.includes(instance.state),
    );
    const positionIdsByTemplateId =
      await this.readPositionIdsByTemplateId(closed);
    const heldPositionIds = await this.readHeldPositionIds(memberId, [
      ...new Set([...positionIdsByTemplateId.values()].flat()),
    ]);

    return new Set(
      closed
        .filter((instance): boolean =>
          (positionIdsByTemplateId.get(instance.templateId) ?? []).some(
            (positionId): boolean => heldPositionIds.has(positionId),
          ),
        )
        .map((instance): string => instance.id),
    );
  }

  /** The positions each template's current policy names, as lower-case uuids. */
  private async readPositionIdsByTemplateId(
    instances: readonly SupplementInstance[],
  ): Promise<ReadonlyMap<string, readonly string[]>> {
    if (!instances.length) {
      return new Map();
    }

    const templates = await this.templateRepository.find({
      select: { currentVersionId: true, id: true },
      where: {
        id: In([
          ...new Set(instances.map((instance): string => instance.templateId)),
        ]),
      },
      withDeleted: true,
    });
    const versionIds = templates
      .map((template): string | null => template.currentVersionId)
      .filter((id): id is string => Boolean(id));

    if (!versionIds.length) {
      return new Map();
    }

    const versions = await this.templateVersionRepository.find({
      select: { id: true, workflowDefinition: true },
      where: { id: In(versionIds) },
    });
    const positionIdsByVersionId = new Map(
      versions.map((version): readonly [string, readonly string[]] => [
        version.id,
        // An id the uuid column refuses would fail the other cases' read too.
        (readEnabledPolicy(version)?.positionIds ?? [])
          .filter((id): boolean => isUUID(id, 'loose'))
          .map((id): string => id.toLowerCase()),
      ]),
    );

    return new Map(
      templates.map((template): readonly [string, readonly string[]] => [
        template.id,
        positionIdsByVersionId.get(template.currentVersionId ?? '') ?? [],
      ]),
    );
  }

  private async qualifies(
    instance: SupplementInstance,
    memberId: string,
    policy: WorkflowSupplementAttachmentsPolicy,
  ): Promise<boolean> {
    if (
      policy.allowInitiator &&
      (instance.initiatorMemberId === memberId ||
        readDistinctSubmitterMemberId(instance) === memberId)
    ) {
      return true;
    }

    if (policy.allowApprovers && (await this.hasDecided(instance, memberId))) {
      return true;
    }

    return this.holdsAnyPosition(memberId, policy.positionIds);
  }

  private async hasDecided(
    instance: SupplementInstance,
    memberId: string,
  ): Promise<boolean> {
    const tasks = await this.taskRepository.find({
      select: { id: true },
      where: { instanceId: instance.id },
    });

    if (tasks.length === 0) {
      return false;
    }

    const decisions = await this.taskDecisionRepository.find({
      select: { decidedByMemberId: true, id: true },
      where: {
        decidedByMemberId: memberId,
        taskId: In(tasks.map((task): string => task.id)),
      },
      take: 1,
    });

    return decisions.length > 0;
  }

  private async holdsAnyPosition(
    memberId: string,
    positionIds: readonly string[],
  ): Promise<boolean> {
    return (await this.readHeldPositionIds(memberId, positionIds)).size > 0;
  }

  /** Which of `positionIds` the member holds today. */
  private async readHeldPositionIds(
    memberId: string,
    positionIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (positionIds.length === 0) {
      return new Set();
    }

    const today = formatDateOnlyInTimeZone(
      new Date(),
      this.organizationTimeZone,
    );
    const memberships = await this.membershipRepository.find({
      where: { memberId, positionId: In([...positionIds]) },
    });

    return new Set(
      memberships
        .filter((membership): boolean =>
          isMembershipEffectiveOn(membership, today),
        )
        .map((membership): string | null => membership.positionId)
        .filter((id): id is string => id !== null),
    );
  }
}

/** The version's supplement policy, or `null` when nothing in it is enabled. */
function readEnabledPolicy(
  version: Pick<ApprovalTemplateVersionEntity, 'workflowDefinition'> | null,
): WorkflowSupplementAttachmentsPolicy | null {
  const policy = version?.workflowDefinition?.supplementAttachments;

  return policy &&
    (policy.allowInitiator ||
      policy.allowApprovers ||
      policy.positionIds.length > 0)
    ? policy
    : null;
}
