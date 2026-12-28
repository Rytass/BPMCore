import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UnknownElementException } from '@nestjs/core/errors/exceptions/unknown-element.exception.js';
import { MemberMetadata } from '@rytass/bpm-core-shared';
import { Args, ID, Int, Query, Resolver } from '@nestjs/graphql';
import { isUUID } from 'class-validator';
import {
  BPMAdminOnly,
  BPMAuthenticated,
  BPMCurrentAuthContext,
  BPMCurrentMemberId,
  BPMAuthContext,
  isBPMAdmin,
} from '../bpm-auth';
import { IdentityService } from '../identity/identity.service';
import {
  InactiveMemberWithOpenTasksObject,
  MemberOpenTaskObject,
} from './task-reassignment.object';
import { StuckApprovalInstanceObject } from './stuck-approval-instance.object';
import {
  AdhocTargetCandidateListObject,
  AdhocTargetCandidateObject,
  AdhocTargetPositionOptionObject,
} from './adhoc-target-candidate.object';
import {
  ADHOC_TARGET_CANDIDATE_LIMIT,
  InactiveMemberOpenTasksRecord,
  MemberOpenTaskRecord,
  StuckApprovalInstanceRecord,
} from './workflow-engine.service';
import { SubmissionApproverPreviewObject } from './submission-approver-preview.object';
import { InitiatorOrgUnitScopeOptionObject } from './initiator-org-unit-scope-option.object';
import { ActivityLogEntity } from './activity-log.entity';
import { AdhocDirectiveEntity } from './adhoc-directive.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import { ApprovalInstancePageInfoObject } from './approval-instance-page-info.object';
import { ApprovalInstanceFieldFilterInput } from './dto/approval-instance-field-filter.input';
import { ApprovalInstanceSortInput } from './dto/approval-instance-sort.input';
import {
  toApprovalInstanceFieldFilters,
  toApprovalInstanceSorts,
} from './dto/approval-instance-list-args';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { TaskCandidateEntity } from './task-candidate.entity';
import { TaskDecisionEntity } from './task-decision.entity';
import { TaskEntity } from './task.entity';
import { WorkflowDashboardSummaryObject } from './workflow-dashboard-summary.object';
import {
  ApprovalInstanceListViewEnum,
  ApprovalInstanceStateEnum,
} from './workflow-engine.enums';
import { WorkflowEngineService } from './workflow-engine.service';
import { WorkflowTokenEntity } from './workflow-token.entity';
import { withTemplateViewerGrants } from './template-viewer-grant.scope';

@Resolver()
@BPMAuthenticated()
export class WorkflowEngineQueries {
  constructor(
    private readonly workflowEngineService: WorkflowEngineService,
    private readonly moduleRef: ModuleRef,
  ) {}

  @Query(() => [ApprovalInstanceEntity])
  async approvalInstances(
    @Args('view', {
      nullable: true,
      type: () => ApprovalInstanceListViewEnum,
    })
    view: ApprovalInstanceListViewEnum | null,
    @Args('searchText', { nullable: true, type: () => String })
    searchText: string | null,
    @Args('state', {
      nullable: true,
      type: () => [ApprovalInstanceStateEnum],
    })
    state: readonly ApprovalInstanceStateEnum[] | null,
    @Args('templateId', { nullable: true, type: () => String })
    templateId: string | null,
    @Args('templateKey', {
      description:
        'The template key (ADR 27 §6). With templateId as well, both must name the same template; an unknown key matches nothing.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
    @Args('fieldFilters', {
      nullable: true,
      type: () => [ApprovalInstanceFieldFilterInput],
    })
    fieldFilters: readonly ApprovalInstanceFieldFilterInput[] | null,
    @Args('sort', { nullable: true, type: () => [ApprovalInstanceSortInput] })
    sort: readonly ApprovalInstanceSortInput[] | null,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly ApprovalInstanceEntity[]> {
    return this.workflowEngineService.listApprovalInstances(
      withTemplateViewerGrants(currentAuthContext),
      {
        fieldFilters: toApprovalInstanceFieldFilters(fieldFilters),
        page: page ?? undefined,
        pageSize: pageSize ?? undefined,
        searchText: searchText ?? undefined,
        sort: toApprovalInstanceSorts(sort),
        state: state ?? undefined,
        templateId: templateId ?? undefined,
        templateKey: templateKey ?? undefined,
        view: view ?? undefined,
      },
    );
  }

  @Query(() => Int)
  async approvalInstanceCount(
    @Args('view', {
      nullable: true,
      type: () => ApprovalInstanceListViewEnum,
    })
    view: ApprovalInstanceListViewEnum | null,
    @Args('searchText', { nullable: true, type: () => String })
    searchText: string | null,
    @Args('state', {
      nullable: true,
      type: () => [ApprovalInstanceStateEnum],
    })
    state: readonly ApprovalInstanceStateEnum[] | null,
    @Args('templateId', { nullable: true, type: () => String })
    templateId: string | null,
    @Args('templateKey', {
      description:
        'The template key (ADR 27 §6). With templateId as well, both must name the same template; an unknown key matches nothing.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
    @Args('fieldFilters', {
      nullable: true,
      type: () => [ApprovalInstanceFieldFilterInput],
    })
    fieldFilters: readonly ApprovalInstanceFieldFilterInput[] | null,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<number> {
    return this.workflowEngineService.countApprovalInstances(
      withTemplateViewerGrants(currentAuthContext),
      {
        fieldFilters: toApprovalInstanceFieldFilters(fieldFilters),
        searchText: searchText ?? undefined,
        state: state ?? undefined,
        templateId: templateId ?? undefined,
        templateKey: templateKey ?? undefined,
        view: view ?? undefined,
      },
    );
  }

  @Query(() => ApprovalInstancePageInfoObject)
  async approvalInstancePageInfo(
    @Args('view', {
      nullable: true,
      type: () => ApprovalInstanceListViewEnum,
    })
    view: ApprovalInstanceListViewEnum | null,
    @Args('searchText', { nullable: true, type: () => String })
    searchText: string | null,
    @Args('state', {
      nullable: true,
      type: () => [ApprovalInstanceStateEnum],
    })
    state: readonly ApprovalInstanceStateEnum[] | null,
    @Args('templateId', { nullable: true, type: () => String })
    templateId: string | null,
    @Args('templateKey', {
      description:
        'The template key (ADR 27 §6). With templateId as well, both must name the same template; an unknown key matches nothing.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
    @Args('fieldFilters', {
      nullable: true,
      type: () => [ApprovalInstanceFieldFilterInput],
    })
    fieldFilters: readonly ApprovalInstanceFieldFilterInput[] | null,
    @Args('sort', { nullable: true, type: () => [ApprovalInstanceSortInput] })
    sort: readonly ApprovalInstanceSortInput[] | null,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<ApprovalInstancePageInfoObject> {
    return this.workflowEngineService.readApprovalInstancePageInfo(
      withTemplateViewerGrants(currentAuthContext),
      {
        fieldFilters: toApprovalInstanceFieldFilters(fieldFilters),
        page: page ?? undefined,
        pageSize: pageSize ?? undefined,
        searchText: searchText ?? undefined,
        sort: toApprovalInstanceSorts(sort),
        state: state ?? undefined,
        templateId: templateId ?? undefined,
        templateKey: templateKey ?? undefined,
        view: view ?? undefined,
      },
    );
  }

  @Query(() => WorkflowDashboardSummaryObject)
  async workflowDashboardSummary(
    @Args('from', { nullable: true, type: () => Date }) from: Date | null,
    @Args('to', { nullable: true, type: () => Date }) to: Date | null,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<WorkflowDashboardSummaryObject> {
    return this.workflowEngineService.readWorkflowDashboardSummary(
      currentAuthContext,
      {
        from: from ?? undefined,
        to: to ?? undefined,
      },
    );
  }

  @Query(() => ApprovalInstanceEntity)
  async approvalInstance(
    @Args('id', { type: () => String }) id: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<ApprovalInstanceEntity> {
    return this.workflowEngineService.getApprovalInstance(
      id,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [ApprovalInstanceEntity], {
    description:
      'The cases behind these ids that the signed-in member may open, up to 100 ids. A case they may not open, or an unknown id, is left out.',
  })
  async approvalInstancesByIds(
    @Args('ids', { type: () => [String] }) ids: readonly string[],
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly ApprovalInstanceEntity[]> {
    return this.workflowEngineService.listApprovalInstancesByIds(
      ids,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [WorkflowTokenEntity])
  async workflowTokens(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly WorkflowTokenEntity[]> {
    return this.workflowEngineService.listWorkflowTokens(
      instanceId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [TaskEntity])
  async tasks(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly TaskEntity[]> {
    return this.workflowEngineService.listTasks(
      instanceId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [TaskEntity])
  async inboxTasks(
    @Args('assigneeMemberId', { type: () => String }) assigneeMemberId: string,
    @BPMCurrentMemberId() currentMemberId: string,
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
    @Args('templateIds', {
      description:
        'Only tasks of instances started from these templates. An empty list matches nothing.',
      nullable: true,
      type: () => [String],
    })
    templateIds: readonly string[] | null,
    @Args('templateKey', {
      description:
        'Only tasks of instances whose template carries this key. Combined with templateIds, both must match.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
  ): Promise<readonly TaskEntity[]> {
    return this.workflowEngineService.listInboxTasks(currentMemberId, {
      page: page ?? undefined,
      pageSize: pageSize ?? undefined,
      templateIds: templateIds ?? undefined,
      templateKey: templateKey ?? undefined,
    });
  }

  @Query(() => Int, {
    description: 'How many open tasks inboxTasks pages through.',
  })
  async inboxTaskCount(
    @BPMCurrentMemberId() currentMemberId: string,
    @Args('templateIds', {
      description:
        'Only tasks of instances started from these templates. An empty list matches nothing.',
      nullable: true,
      type: () => [String],
    })
    templateIds: readonly string[] | null,
    @Args('templateKey', {
      description:
        'Only tasks of instances whose template carries this key. Combined with templateIds, both must match.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
  ): Promise<number> {
    return this.workflowEngineService.countInboxTasks(currentMemberId, {
      templateIds: templateIds ?? undefined,
      templateKey: templateKey ?? undefined,
    });
  }

  @Query(() => [TaskEntity])
  async approvalHistoryTasks(
    @Args('assigneeMemberId', { type: () => String }) assigneeMemberId: string,
    @BPMCurrentMemberId() currentMemberId: string,
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
    @Args('instanceState', {
      nullable: true,
      type: () => ApprovalInstanceStateEnum,
    })
    instanceState: ApprovalInstanceStateEnum | null,
    @Args('templateIds', {
      description:
        'Only tasks of instances started from these templates. An empty list matches nothing.',
      nullable: true,
      type: () => [String],
    })
    templateIds: readonly string[] | null,
    @Args('templateKey', {
      description:
        'Only tasks of instances whose template carries this key. Combined with templateIds, both must match.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
  ): Promise<readonly TaskEntity[]> {
    return this.workflowEngineService.listApprovalHistoryTasks(
      currentMemberId,
      {
        instanceState: instanceState ?? undefined,
        page: page ?? undefined,
        pageSize: pageSize ?? undefined,
        templateIds: templateIds ?? undefined,
        templateKey: templateKey ?? undefined,
      },
    );
  }

  @Query(() => Int, {
    description:
      'How many tasks approvalHistoryTasks pages through, for the same instanceState.',
  })
  async approvalHistoryTaskCount(
    @BPMCurrentMemberId() currentMemberId: string,
    @Args('instanceState', {
      nullable: true,
      type: () => ApprovalInstanceStateEnum,
    })
    instanceState: ApprovalInstanceStateEnum | null,
    @Args('templateIds', {
      description:
        'Only tasks of instances started from these templates. An empty list matches nothing.',
      nullable: true,
      type: () => [String],
    })
    templateIds: readonly string[] | null,
    @Args('templateKey', {
      description:
        'Only tasks of instances whose template carries this key. Combined with templateIds, both must match.',
      nullable: true,
      type: () => String,
    })
    templateKey: string | null,
  ): Promise<number> {
    return this.workflowEngineService.countApprovalHistoryTasks(
      currentMemberId,
      {
        instanceState: instanceState ?? undefined,
        templateIds: templateIds ?? undefined,
        templateKey: templateKey ?? undefined,
      },
    );
  }

  @Query(() => [MemberOpenTaskObject], {
    description:
      'Administrator: the open tasks a member holds (assignee, or a PENDING, ' +
      'CLAIMED or WAITING candidate seat) on RUNNING instances.',
  })
  @BPMAdminOnly()
  async memberOpenTasks(
    @Args('memberId', { type: () => ID }) memberId: string,
  ): Promise<readonly MemberOpenTaskRecord[]> {
    return this.workflowEngineService.listMemberOpenTasks(memberId);
  }

  @Query(() => [InactiveMemberWithOpenTasksObject], {
    description:
      'Administrator: members the host reports as deactivated who still hold ' +
      'open tasks, with the count memberOpenTasks would list. Always empty ' +
      'when the host member resolver does not implement resolveInactive, or ' +
      'when the engine is wired without the identity module.',
  })
  @BPMAdminOnly()
  async inactiveMembersWithOpenTasks(): Promise<
    readonly InactiveMemberOpenTasksRecord[]
  > {
    const identityService = this.readIdentityService();

    if (!identityService) {
      return [];
    }

    return this.workflowEngineService.listInactiveMembersWithOpenTasks(
      (memberIds): Promise<readonly MemberMetadata[]> =>
        identityService.resolveInactiveMembers(memberIds),
    );
  }

  @Query(() => [StuckApprovalInstanceObject], {
    description:
      'Administrator: the RUNNING or RETURNED instances that could not move ' +
      'on to their next stage and still cannot, newest failure first, one ' +
      'row each. Each row says who has to press again now. Always paged: ' +
      'page defaults to 1, pageSize to 20 (at most 100); ' +
      'stuckApprovalInstanceCount gives the total.',
  })
  @BPMAdminOnly()
  async stuckApprovalInstances(
    @Args('page', { nullable: true, type: () => Int })
    page: number | null,
    @Args('pageSize', { nullable: true, type: () => Int })
    pageSize: number | null,
  ): Promise<readonly StuckApprovalInstanceRecord[]> {
    return this.workflowEngineService.listStuckApprovalInstances({
      page: page ?? undefined,
      pageSize: pageSize ?? undefined,
    });
  }

  @Query(() => Int, {
    description:
      'Administrator: how many instances stuckApprovalInstances pages through.',
  })
  @BPMAdminOnly()
  async stuckApprovalInstanceCount(): Promise<number> {
    return this.workflowEngineService.countStuckApprovalInstances();
  }

  @Query(() => [ApprovalTemplateEntity])
  async launchableApprovalTemplates(
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly ApprovalTemplateEntity[]> {
    return this.workflowEngineService.listLaunchableApprovalTemplates(
      currentMemberId,
      currentAuthContext,
    );
  }

  @Query(() => [InitiatorOrgUnitScopeOptionObject], {
    description:
      'The organisation trees the signed-in member belongs to, for choosing ' +
      "the submission's initiatorOrgUnitScopeIds. Empty while the host has " +
      'not turned initiatorOrgUnitScopeEnabled on, for a member in one tree ' +
      'only, and for a template whose 誰可以發起 names organisations.',
  })
  async initiatorOrgUnitScopeOptions(
    @Args('templateId', { type: () => String }) templateId: string,
    @BPMCurrentMemberId() currentMemberId: string,
  ): Promise<readonly InitiatorOrgUnitScopeOptionObject[]> {
    return this.workflowEngineService.listInitiatorOrgUnitScopeOptions(
      currentMemberId,
      templateId,
    );
  }

  @Query(() => Boolean, {
    description:
      'Whether the host turned submissionApproverPreviewEnabled on, so ' +
      'submissionApproverPreview may be asked.',
  })
  submissionApproverPreviewEnabled(): boolean {
    return this.workflowEngineService.submissionApproverPreviewEnabled;
  }

  @Query(() => SubmissionApproverPreviewObject, {
    description:
      'Who would sign if the signed-in member submitted this form now, by ' +
      'the current organisation and delegations. Nothing is stored. It ' +
      'answers as submitting would for a member who may not start the ' +
      'template or a form that does not validate, and 403 while the host has ' +
      'not turned submissionApproverPreviewEnabled on.',
  })
  async submissionApproverPreview(
    @Args('templateId', { type: () => String }) templateId: string,
    @Args('formDataJson', { type: () => String }) formDataJson: string,
    @Args('initiatorOrgUnitScopeIds', { nullable: true, type: () => [ID] })
    initiatorOrgUnitScopeIds: readonly string[] | null,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
    @Args('title', { nullable: true, type: () => String })
    title?: string | null,
  ): Promise<SubmissionApproverPreviewObject> {
    return this.workflowEngineService.previewSubmissionApprovers(
      {
        formDataJson,
        initiatorOrgUnitScopeIds,
        memberId: currentMemberId,
        templateId,
        title,
      },
      currentAuthContext,
    );
  }

  @Query(() => [TaskDecisionEntity])
  async taskDecisions(
    @Args('taskId', { type: () => String }) taskId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly TaskDecisionEntity[]> {
    return this.workflowEngineService.listTaskDecisions(
      taskId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [TaskDecisionEntity], {
    description:
      'The decisions of these tasks, oldest first, up to 100 task ids. A task of a case the signed-in member may not open is left out.',
  })
  async taskDecisionsByTaskIds(
    @Args('taskIds', { type: () => [String] }) taskIds: readonly string[],
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly TaskDecisionEntity[]> {
    return this.workflowEngineService.listTaskDecisionsByTaskIds(
      taskIds,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [TaskCandidateEntity])
  async taskCandidates(
    @Args('taskId', { type: () => String }) taskId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly TaskCandidateEntity[]> {
    return this.workflowEngineService.listTaskCandidates(
      taskId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => [AdhocDirectiveEntity])
  async adhocDirectives(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly AdhocDirectiveEntity[]> {
    return this.workflowEngineService.listAdhocDirectives(
      instanceId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => AdhocTargetCandidateListObject, {
    description:
      'The members of an org unit (with its sub-units when includeDescendants) ' +
      'or of a position, as the add-signer dialog lists them for a task. Give ' +
      'exactly one of orgUnitId and positionId. Only a signer who holds an ' +
      'open turn on the task (or a BPM administrator) may call it, and only ' +
      'while the task still allows added signers. Leaves out the caller, ' +
      'deactivated members and members the host does not offer. Above ' +
      'limit members it answers an empty list with truncated set.',
  })
  async adhocTargetCandidates(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('orgUnitId', { nullable: true, type: () => ID })
    orgUnitId: string | null,
    @Args('positionId', { nullable: true, type: () => ID })
    positionId: string | null,
    @Args('includeDescendants', { nullable: true, type: () => Boolean })
    includeDescendants: boolean | null,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<AdhocTargetCandidateListObject> {
    // A malformed id is refused before anything is read, the permission check
    // included: handed to Postgres it would be a 500.
    if (!isUUID(taskId)) {
      throw new BadRequestException('taskId must be a UUID');
    }

    this.workflowEngineService.assertAdhocTargetLookupArguments({
      includeDescendants,
      orgUnitId,
      positionId,
    });

    // The caller comes from the session only, never from an argument.
    await this.workflowEngineService.assertAdhocTargetLookupAllowed({
      actingMemberId: currentMemberId,
      isAdmin: isBPMAdmin(currentAuthContext),
      taskId,
    });

    // An empty answer here would read as "nobody sits in this unit".
    const identityService = this.readIdentityService();

    if (!identityService) {
      throw new ServiceUnavailableException(
        'member directory is not available',
      );
    }

    const found = (
      await this.workflowEngineService.listAdhocTargetMembers({
        includeDescendants,
        orgUnitId,
        positionId,
      })
    ).filter((member) => member.memberId !== currentMemberId);

    // Counted before the host is asked for names or deactivations, so an
    // oversized range costs one query and writes nothing to the member cache.
    if (found.length > ADHOC_TARGET_CANDIDATE_LIMIT) {
      return {
        limit: ADHOC_TARGET_CANDIDATE_LIMIT,
        members: [],
        truncated: true,
      };
    }

    const metadataByMemberId = new Map(
      (
        await identityService.resolveMembers(
          found.map((member) => member.memberId),
        )
      ).map((metadata): readonly [string, MemberMetadata] => [
        metadata.memberId,
        metadata,
      ]),
    );
    const known = found.filter((member) =>
      metadataByMemberId.has(member.memberId),
    );
    const inactiveMemberIds = new Set(
      (
        await identityService.resolveInactiveMembers(
          known.map((member) => member.memberId),
        )
      ).map((metadata) => metadata.memberId),
    );
    const active = known.filter(
      (member) => !inactiveMemberIds.has(member.memberId),
    );
    const selectableMemberIds = new Set(
      await identityService.resolveSelectableMemberIds(
        active.map((member) => member.memberId),
      ),
    );
    const members = active
      .filter((member) => selectableMemberIds.has(member.memberId))
      .map((member): AdhocTargetCandidateObject => ({
        memberId: member.memberId,
        name: metadataByMemberId.get(member.memberId)?.name ?? member.memberId,
        orgUnitName: member.orgUnitName,
        positionName: member.positionName,
      }))
      .sort(
        (left, right) =>
          left.orgUnitName.localeCompare(right.orgUnitName) ||
          left.name.localeCompare(right.name),
      );

    return { limit: ADHOC_TARGET_CANDIDATE_LIMIT, members, truncated: false };
  }

  @Query(() => [AdhocTargetPositionOptionObject], {
    description:
      'The positions somebody holds today, for the add-signer dialog to offer ' +
      'for a task. searchText matches the code or name; limit defaults to 20 ' +
      'and is at most 50. Only a signer who holds an open turn on the task ' +
      '(or a BPM administrator) may call it, and only while the task still ' +
      'allows added signers. A listed position can still add nobody once the ' +
      'caller and deactivated members are left out.',
  })
  async adhocTargetPositionOptions(
    @Args('taskId', { type: () => ID }) taskId: string,
    @Args('searchText', { nullable: true, type: () => String })
    searchText: string | null,
    @Args('limit', { nullable: true, type: () => Int })
    limit: number | null,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly AdhocTargetPositionOptionObject[]> {
    // A malformed id is refused before anything is read, the permission check
    // included: handed to Postgres it would be a 500.
    if (!isUUID(taskId)) {
      throw new BadRequestException('taskId must be a UUID');
    }

    // The caller comes from the session only, never from an argument.
    await this.workflowEngineService.assertAdhocTargetLookupAllowed({
      actingMemberId: currentMemberId,
      isAdmin: isBPMAdmin(currentAuthContext),
      taskId,
    });

    return this.workflowEngineService.listAdhocTargetPositionOptions({
      limit,
      searchText,
    });
  }

  @Query(() => ID, {
    description:
      'The id of the task whose approval the signed-in member could take ' +
      'back right now, or null. Always null while signer recall is off. It ' +
      'reads without the instance lock, so recallTaskApproval judges again.',
    nullable: true,
  })
  async recallableTaskId(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<string | null> {
    return this.workflowEngineService.readRecallableTaskId(
      instanceId,
      currentMemberId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  @Query(() => Boolean, {
    description:
      'Whether the signed-in member could take this case back right now with ' +
      'recallApprovalInstance (they are its initiator, the host turned ' +
      'initiatorRecallEnabled on and its snapshot sets allowInitiatorRecall, ' +
      'it is running, it could be resubmitted by them afterwards, and nobody ' +
      'has acted on it since it was last submitted). It reads without the instance lock, so ' +
      'recallApprovalInstance judges again.',
  })
  async canRecallApprovalInstance(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentMemberId() currentMemberId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<boolean> {
    return this.workflowEngineService.canRecallApprovalInstance(
      instanceId,
      currentMemberId,
      withTemplateViewerGrants(currentAuthContext),
      { endUserSubmission: true },
    );
  }

  @Query(() => [ActivityLogEntity])
  async activityLogs(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly ActivityLogEntity[]> {
    return this.workflowEngineService.listActivityLogs(
      instanceId,
      withTemplateViewerGrants(currentAuthContext),
    );
  }

  /**
   * Looked up at call time rather than injected: `IdentityModule` is a dynamic
   * module the root configures with the host's options, so this module cannot
   * import it. A host that wires the engine without it gets an empty list, the
   * same answer as a member resolver without `resolveInactive`.
   */
  private readIdentityService(): IdentityService | null {
    try {
      return this.moduleRef.get(IdentityService, { strict: false });
    } catch (error) {
      // Only "not registered" means no identity module; anything else is a
      // real failure and must not pass for an empty list.
      if (error instanceof UnknownElementException) {
        return null;
      }

      throw error;
    }
  }
}
