import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import type { BPMAuthContext } from '../bpm-auth';
import {
  BPM_ROOT_OPTIONS,
  BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import {
  formatDateOnlyInTimeZone,
  resolveBPMOrganizationTimeZone,
} from '../organization/organization-time-zone';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { PositionEntity } from '../organization/position.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { TemplateViewerGrantTargetTypeEnum } from './template-viewer-grant.enums';
import {
  TemplateViewerGrantReader,
  TemplateViewerGrantTarget,
} from './template-viewer-grant.reader';
import { WorkflowEngineService } from './workflow-engine.service';

const LIVE_GRANT_INDEX = 'UQ_approval_template_viewer_grants_live';

export interface AddTemplateViewerGrantInput {
  readonly includeDescendants?: boolean | null;
  readonly targetId: string;
  readonly targetType: TemplateViewerGrantTargetTypeEnum;
  readonly templateId: string;
}

/**
 * The administration of template viewer grants. It does not check who the
 * actor is: the GraphQL resolvers are administrator only, and a host calling
 * it directly guards the call itself.
 */
@Injectable()
export class TemplateViewerGrantService {
  private readonly organizationTimeZone: string;

  constructor(
    @InjectRepository(ApprovalTemplateViewerGrantEntity)
    private readonly grantRepository: Repository<ApprovalTemplateViewerGrantEntity>,
    private readonly dataSource: DataSource,
    private readonly grantReader: TemplateViewerGrantReader,
    private readonly workflowEngineService: WorkflowEngineService,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    rootOptions?: BPMRootRuntimeOptions,
  ) {
    this.organizationTimeZone = resolveBPMOrganizationTimeZone(
      rootOptions?.organizationTimeZone,
    );
  }

  /** Oldest first; revoked grants only with `includeRevoked`. */
  async listGrants(
    templateId: string,
    { includeRevoked = false }: { readonly includeRevoked?: boolean } = {},
  ): Promise<readonly ApprovalTemplateViewerGrantEntity[]> {
    return this.grantRepository.find({
      order: { createdAt: 'ASC', id: 'ASC' },
      where: {
        templateId: toId(templateId, 'Approval template'),
        ...(includeRevoked ? {} : { revokedAt: IsNull() }),
      },
    });
  }

  /**
   * False when the workflow read policy excludes the template for `actor`: a
   * grant on it would give nothing. A policy that cannot answer throws its 503.
   */
  async canHaveGrants(
    templateId: string,
    actor: BPMAuthContext,
  ): Promise<boolean> {
    return !(await this.workflowEngineService.isTemplateExcludedByReadPolicy(
      toId(templateId, 'Approval template'),
      actor,
    ));
  }

  /**
   * How many distinct members grants to `targets` would name today. It counts
   * memberships in effect and does not ask whether a member has since been
   * deactivated. A target id that is not a uuid is a 400.
   */
  async countQualifiedMembers(
    targets: readonly TemplateViewerGrantTarget[],
  ): Promise<number> {
    const malformed = targets.find(
      (target) => !isUUID(target.targetId, 'loose'),
    );

    if (malformed) {
      throw new BadRequestException(
        `${readTargetName(malformed.targetType)} id ${malformed.targetId} is not a uuid`,
      );
    }

    return this.grantReader.countNamedMembers(
      targets.map((target) => ({
        includeDescendants: target.includeDescendants,
        targetId: target.targetId.toLowerCase(),
        targetType: target.targetType,
      })),
      formatDateOnlyInTimeZone(new Date(), this.organizationTimeZone),
    );
  }

  /**
   * Takes effect at once. A position grant never includes sub-units; to change
   * `includeDescendants`, revoke and add again.
   */
  async addGrant(
    input: AddTemplateViewerGrantInput,
    actor: BPMAuthContext,
  ): Promise<ApprovalTemplateViewerGrantEntity> {
    const templateId = toId(input.templateId, 'Approval template');
    const targetId = toId(input.targetId, readTargetName(input.targetType));

    await this.assertCanHaveGrants(templateId, actor);

    return translateLiveGrantConflict(
      this.dataSource.manager.transaction(async (manager) => {
        await this.lockTemplateOrThrow(manager, templateId);

        if (!(await this.lockLiveTarget(manager, input.targetType, targetId))) {
          throw new NotFoundException(
            `${readTargetName(input.targetType)} ${targetId} was not found`,
          );
        }

        const repository = manager.getRepository(
          ApprovalTemplateViewerGrantEntity,
        );

        return repository.save(
          repository.create({
            createdByMemberId: actor.memberId,
            includeDescendants:
              input.targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT &&
              input.includeDescendants === true,
            revokedAt: null,
            revokedByMemberId: null,
            targetId,
            targetType: input.targetType,
            templateId,
          }),
        );
      }),
    );
  }

  /** Keeps the row, marked with who took it away and when. */
  async revokeGrant(
    id: string,
    actor: BPMAuthContext,
  ): Promise<ApprovalTemplateViewerGrantEntity> {
    const grantId = toId(id, 'Template viewer grant');

    return this.dataSource.manager.transaction(async (manager) => {
      const repository = manager.getRepository(
        ApprovalTemplateViewerGrantEntity,
      );
      const grant = await repository.findOne({
        lock: { mode: 'pessimistic_write' },
        where: { id: grantId },
      });

      if (!grant) {
        throw new NotFoundException(
          `Template viewer grant ${grantId} was not found`,
        );
      }

      if (grant.revokedAt) {
        throw new ConflictException('這筆檢視授權已經撤銷');
      }

      return repository.save(
        repository.merge(grant, {
          revokedAt: new Date(),
          revokedByMemberId: actor.memberId,
        }),
      );
    });
  }

  /**
   * Gives `toTemplateId` the live grants of `fromTemplateId`, for a host that
   * rebuilds a template. Refused when the read policy excludes either one, so a
   * rebuild does not open what the old template kept closed. A grant the
   * destination already holds for the same target stays as it is, and one whose
   * target is gone is left out. Returns the grants created. With `manager` the
   * writes join the host's transaction; `fromTemplateId` may be soft-deleted.
   */
  async copyGrants(
    fromTemplateId: string,
    toTemplateId: string,
    actor: BPMAuthContext,
    manager?: EntityManager,
  ): Promise<readonly ApprovalTemplateViewerGrantEntity[]> {
    const fromId = toId(fromTemplateId, 'Approval template');
    const toTemplate = toId(toTemplateId, 'Approval template');

    if (fromId === toTemplate) {
      throw new BadRequestException(
        'A template cannot copy viewer grants from itself',
      );
    }

    await this.assertCanHaveGrants(fromId, actor);
    await this.assertCanHaveGrants(toTemplate, actor);

    return translateLiveGrantConflict(
      (manager ?? this.dataSource.manager).transaction(async (transaction) => {
        const source = await transaction
          .getRepository(ApprovalTemplateEntity)
          .findOne({ where: { id: fromId }, withDeleted: true });

        if (!source) {
          throw new NotFoundException(
            `Approval template ${fromId} was not found`,
          );
        }

        await this.lockTemplateOrThrow(transaction, toTemplate);

        const repository = transaction.getRepository(
          ApprovalTemplateViewerGrantEntity,
        );
        const grants = await repository.find({
          order: { createdAt: 'ASC', id: 'ASC' },
          where: { revokedAt: IsNull(), templateId: fromId },
        });
        const held = new Set(
          (
            await repository.find({
              where: { revokedAt: IsNull(), templateId: toTemplate },
            })
          ).map(readTargetKey),
        );
        const copies: ApprovalTemplateViewerGrantEntity[] = [];

        // One at a time: a transaction has one connection.
        for (const grant of grants) {
          if (
            !held.has(readTargetKey(grant)) &&
            (await this.lockLiveTarget(
              transaction,
              grant.targetType,
              grant.targetId,
            ))
          ) {
            copies.push(
              repository.create({
                createdByMemberId: actor.memberId,
                includeDescendants: grant.includeDescendants,
                revokedAt: null,
                revokedByMemberId: null,
                targetId: grant.targetId,
                targetType: grant.targetType,
                templateId: toTemplate,
              }),
            );
          }
        }

        return copies.length ? repository.save(copies) : [];
      }),
    );
  }

  private async assertCanHaveGrants(
    templateId: string,
    actor: BPMAuthContext,
  ): Promise<void> {
    if (!(await this.canHaveGrants(templateId, actor))) {
      throw new ConflictException('此簽核範本不開放設定檢視授權');
    }
  }

  private async lockTemplateOrThrow(
    manager: EntityManager,
    templateId: string,
  ): Promise<void> {
    const template = await manager
      .getRepository(ApprovalTemplateEntity)
      .findOne({
        lock: { mode: 'pessimistic_read' },
        where: { deletedAt: IsNull(), id: templateId },
      });

    if (!template) {
      throw new NotFoundException(
        `Approval template ${templateId} was not found`,
      );
    }
  }

  /**
   * Takes the shared lock organization writes take, so the target cannot be
   * deleted before the grant commits. False when it is gone.
   */
  private async lockLiveTarget(
    manager: EntityManager,
    targetType: TemplateViewerGrantTargetTypeEnum,
    targetId: string,
  ): Promise<boolean> {
    const target =
      targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT
        ? await manager.getRepository(OrgUnitEntity).findOne({
            lock: { mode: 'pessimistic_read' },
            where: { deletedAt: IsNull(), id: targetId },
          })
        : await manager.getRepository(PositionEntity).findOne({
            lock: { mode: 'pessimistic_read' },
            where: { id: targetId },
          });

    return target !== null;
  }
}

/** The id as stored; anything that is not a uuid names no row. */
function toId(value: string, name: string): string {
  if (!isUUID(value, 'loose')) {
    throw new NotFoundException(`${name} ${value} was not found`);
  }

  return value.toLowerCase();
}

function readTargetName(targetType: TemplateViewerGrantTargetTypeEnum): string {
  return targetType === TemplateViewerGrantTargetTypeEnum.ORG_UNIT
    ? 'Org unit'
    : 'Position';
}

function readTargetKey(grant: ApprovalTemplateViewerGrantEntity): string {
  return `${grant.targetType}:${grant.targetId}`;
}

/** Maps the live-grant unique violation to a 409, after the rollback. */
async function translateLiveGrantConflict<TResult>(
  operation: Promise<TResult>,
): Promise<TResult> {
  try {
    return await operation;
  } catch (error: unknown) {
    const { code, constraint, driverError } = (error ?? {}) as {
      readonly code?: unknown;
      readonly constraint?: unknown;
      readonly driverError?: {
        readonly code?: unknown;
        readonly constraint?: unknown;
      };
    };

    if (
      (code ?? driverError?.code) === '23505' &&
      (constraint ?? driverError?.constraint) === LIVE_GRANT_INDEX
    ) {
      throw new ConflictException(
        '這個對象已經有此簽核範本的檢視授權；要變更是否含下層單位，請先移除原有設定再新增',
      );
    }

    throw error;
  }
}
