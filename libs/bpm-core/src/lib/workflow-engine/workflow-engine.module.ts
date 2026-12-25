import {
  DynamicModule,
  Module,
  ModuleMetadata,
  Provider,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConditionModule } from '../condition/condition.module';
import { DelegationModule } from '../delegation/delegation.module';
import { FormDefinitionVersionEntity } from '../form/form-definition-version.entity';
import { ManagerResolutionEntity } from '../organization/manager-resolution.entity';
import { NotificationEntity } from '../notification/notification.entity';
import { NotificationModule } from '../notification/notification.module';
import { OrgUnitEntity } from '../organization/org-unit.entity';
import { PositionEntity } from '../organization/position.entity';
import { SignatureModule } from '../signature/signature.module';
import { MembershipEntity } from '../organization/membership.entity';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ActivityLogEntity } from './activity-log.entity';
import type { BPMInboxColumnProvider } from './inbox-column-provider';
import { InboxTaskPageQueries } from './inbox-task-page.queries';
import { InboxTaskPageService } from './inbox-task-page.service';
import { AdhocDirectiveEntity } from './adhoc-directive.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import { ApprovalTemplateViewerGrantEntity } from './approval-template-viewer-grant.entity';
import { TemplateViewerGrantMutations } from './template-viewer-grant.mutations';
import { TemplateViewerGrantQueries } from './template-viewer-grant.queries';
import { TemplateViewerGrantReader } from './template-viewer-grant.reader';
import { TemplateViewerGrantService } from './template-viewer-grant.service';
import { TaskDecisionEntity } from './task-decision.entity';
import { TaskCandidateEntity } from './task-candidate.entity';
import { TaskEntity } from './task.entity';
import { WorkflowEngineMutations } from './workflow-engine.mutations';
import { ApprovalInstanceCaseTitleFields } from './approval-instance-case-title.fields';
import { WorkflowEngineQueries } from './workflow-engine.queries';
import { WorkflowEngineService } from './workflow-engine.service';
import { BPM_WORKFLOW_ENGINE_SERVICE } from './workflow-engine.tokens';
import { BPMInitiatorCustomFieldsResolver } from './initiator-custom-fields-resolver.token';
import { BPMInstanceGuard } from './instance-guard.token';
import type { BPMWorkflowReadPolicy } from './workflow-read-policy';
import { BPMWorkflowServiceTaskDispatcher } from './workflow-service-task-dispatcher.token';
import { WorkflowTokenEntity } from './workflow-token.entity';

export interface WorkflowEngineModuleOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  readonly inboxColumnProvider?: Provider<BPMInboxColumnProvider>;
  readonly initiatorCustomFieldsResolverProvider?: Provider<BPMInitiatorCustomFieldsResolver>;
  readonly instanceGuardProvider?: Provider<BPMInstanceGuard>;
  readonly serviceTaskDispatcherProvider?: Provider<BPMWorkflowServiceTaskDispatcher>;
  readonly workflowReadPolicyProvider?: Provider<BPMWorkflowReadPolicy>;
}

@Module({
  imports: [
    ConditionModule,
    DelegationModule,
    NotificationModule,
    SignatureModule,
    TypeOrmModule.forFeature([
      ActivityLogEntity,
      AdhocDirectiveEntity,
      ApprovalInstanceEntity,
      ApprovalTemplateEntity,
      ApprovalTemplateVersionEntity,
      ApprovalTemplateViewerGrantEntity,
      FormDefinitionVersionEntity,
      ManagerResolutionEntity,
      MembershipEntity,
      NotificationEntity,
      OrgUnitEntity,
      PositionEntity,
      TaskCandidateEntity,
      TaskDecisionEntity,
      TaskEntity,
      WorkflowTokenEntity,
    ]),
  ],
  providers: [
    ApprovalInstanceCaseTitleFields,
    InboxTaskPageQueries,
    InboxTaskPageService,
    TemplateViewerGrantMutations,
    TemplateViewerGrantQueries,
    TemplateViewerGrantReader,
    TemplateViewerGrantService,
    WorkflowEngineMutations,
    WorkflowEngineQueries,
    WorkflowEngineService,
    {
      provide: BPM_WORKFLOW_ENGINE_SERVICE,
      useExisting: WorkflowEngineService,
    },
  ],
  exports: [
    BPM_WORKFLOW_ENGINE_SERVICE,
    TemplateViewerGrantService,
    WorkflowEngineService,
  ],
})
export class WorkflowEngineModule {
  static forRoot(options: WorkflowEngineModuleOptions = {}): DynamicModule {
    return {
      imports: options.imports ? [...options.imports] : [],
      module: WorkflowEngineModule,
      // Deliberately registers nothing when the host passes no provider: a
      // module-local default would shadow a token the host bound from its own
      // global module. `WorkflowEngineService` picks the dispatcher instead.
      // The initiator `customFields` resolver follows the same rule.
      providers: [
        ...(options.serviceTaskDispatcherProvider
          ? [options.serviceTaskDispatcherProvider]
          : []),
        ...(options.initiatorCustomFieldsResolverProvider
          ? [options.initiatorCustomFieldsResolverProvider]
          : []),
        ...(options.instanceGuardProvider
          ? [options.instanceGuardProvider]
          : []),
        ...(options.workflowReadPolicyProvider
          ? [options.workflowReadPolicyProvider]
          : []),
        ...(options.inboxColumnProvider ? [options.inboxColumnProvider] : []),
      ],
    };
  }
}
