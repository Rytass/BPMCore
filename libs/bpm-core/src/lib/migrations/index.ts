import { MigrationInterface } from 'typeorm';
import { EnablePostgresExtensions0000000000001 } from './0000000000001-enable-postgres-extensions';
import { IdentityOrganizationFoundation0000000001000 } from './0000000001000-identity-organization-foundation';
import { FormBuilderFoundation0000000002000 } from './0000000002000-form-builder-foundation';
import { ApprovalTemplateFoundation0000000003000 } from './0000000003000-approval-template-foundation';
import { WorkflowEngineFoundation0000000004000 } from './0000000004000-workflow-engine-foundation';
import { DelegationRules0000000005000 } from './0000000005000-delegation-rules';
import { NotificationsSla0000000006000 } from './0000000006000-notifications-sla';
import { SignaturesAttachments0000000007000 } from './0000000007000-signatures-attachments';
import { ApprovalTemplateCategories0000000008000 } from './0000000008000-approval-template-categories';
import { TaskCandidates0000000009000 } from './0000000009000-task-candidates';
import { NotificationDeliveryState0000000010000 } from './0000000010000-notification-delivery-state';
import { RemoveAttachmentEncryptionKey0000000011000 } from './0000000011000-remove-attachment-encryption-key';
import { NotificationSlaIdempotency0000000012000 } from './0000000012000-notification-sla-idempotency';
import { WorkflowQueryIndexes0000000013000 } from './0000000013000-workflow-query-indexes';
import { NotificationResolution0000000014000 } from './0000000014000-notification-resolution';
import { BackfillStaleNotificationResolution0000000015000 } from './0000000015000-backfill-stale-notification-resolution';
import { ArchiveParallelFormDrafts0000000016000 } from './0000000016000-archive-parallel-form-drafts';
import { AdhocDirectives0000000017000 } from './0000000017000-adhoc-directives';
import { NotificationArchive0000000018000 } from './0000000018000-notification-archive';
import { ApprovalTemplateActivation0000000019000 } from './0000000019000-approval-template-activation';
import { FormDataOptionSnapshots0000000020000 } from './0000000020000-form-data-option-snapshots';
import { NotificationSilenced0000000021000 } from './0000000021000-notification-silenced';
import { OrgUnitCodeActiveUnique0000000022000 } from './0000000022000-org-unit-code-active-unique';
import { WorkflowWebhookDeliveries0000000023000 } from './0000000023000-workflow-webhook-deliveries';
import { WorkflowWebhookEndpoints0000000024000 } from './0000000024000-workflow-webhook-endpoints';
import { TaskCandidateSequence0000000025000 } from './0000000025000-task-candidate-sequence';
import { ApprovalInstanceBusinessKey0000000026000 } from './0000000026000-approval-instance-business-key';
import { ApprovalInstanceSubmittedBy0000000027000 } from './0000000027000-approval-instance-submitted-by';
import { NotificationUpdatedAt0000000028000 } from './0000000028000-notification-updated-at';
import { ActivityLogSeq0000000029000 } from './0000000029000-activity-log-seq';
import { DelegationScopeConditionDialect0000000030000 } from './0000000030000-delegation-scope-condition-dialect';
import { ApprovalInstanceFormDataGin0000000031000 } from './0000000031000-approval-instance-form-data-gin';
import { HostIntegrationRound0000000032000 } from './0000000032000-host-integration-round';
import { ActivityLogAdvanceFailedIndex0000000033000 } from './0000000033000-activity-log-advance-failed-index';
import { AiConversations0000000034000 } from './0000000034000-ai-conversations';
import { TemplateUpdatedBy0000000035000 } from './0000000035000-template-updated-by';
import { TemplateVersionReleaseNote0000000036000 } from './0000000036000-template-version-release-note';
import { AttachmentSource0000000037000 } from './0000000037000-attachment-source';
import { ApprovalInstanceInitiatorOrgUnitScope0000000038000 } from './0000000038000-approval-instance-initiator-org-unit-scope';
import { TaskDecisionRecalledAt0000000039000 } from './0000000039000-task-decision-recalled-at';
import { TemplateViewerGrants0000000040000 } from './0000000040000-template-viewer-grants';
import { CommentPhrases0000000041000 } from './0000000041000-comment-phrases';
import { LaunchFormDrafts0000000042000 } from './0000000042000-launch-form-drafts';

export const BPM_CORE_MIGRATIONS: readonly (new () => MigrationInterface)[] = [
  EnablePostgresExtensions0000000000001,
  IdentityOrganizationFoundation0000000001000,
  FormBuilderFoundation0000000002000,
  ApprovalTemplateFoundation0000000003000,
  WorkflowEngineFoundation0000000004000,
  DelegationRules0000000005000,
  NotificationsSla0000000006000,
  SignaturesAttachments0000000007000,
  ApprovalTemplateCategories0000000008000,
  TaskCandidates0000000009000,
  NotificationDeliveryState0000000010000,
  RemoveAttachmentEncryptionKey0000000011000,
  NotificationSlaIdempotency0000000012000,
  WorkflowQueryIndexes0000000013000,
  NotificationResolution0000000014000,
  BackfillStaleNotificationResolution0000000015000,
  ArchiveParallelFormDrafts0000000016000,
  AdhocDirectives0000000017000,
  NotificationArchive0000000018000,
  ApprovalTemplateActivation0000000019000,
  FormDataOptionSnapshots0000000020000,
  NotificationSilenced0000000021000,
  OrgUnitCodeActiveUnique0000000022000,
  WorkflowWebhookDeliveries0000000023000,
  WorkflowWebhookEndpoints0000000024000,
  TaskCandidateSequence0000000025000,
  ApprovalInstanceBusinessKey0000000026000,
  ApprovalInstanceSubmittedBy0000000027000,
  NotificationUpdatedAt0000000028000,
  ActivityLogSeq0000000029000,
  DelegationScopeConditionDialect0000000030000,
  ApprovalInstanceFormDataGin0000000031000,
  HostIntegrationRound0000000032000,
  ActivityLogAdvanceFailedIndex0000000033000,
  AiConversations0000000034000,
  TemplateUpdatedBy0000000035000,
  TemplateVersionReleaseNote0000000036000,
  AttachmentSource0000000037000,
  ApprovalInstanceInitiatorOrgUnitScope0000000038000,
  TaskDecisionRecalledAt0000000039000,
  TemplateViewerGrants0000000040000,
  CommentPhrases0000000041000,
  LaunchFormDrafts0000000042000,
];

export * from './0000000000001-enable-postgres-extensions';
export * from './0000000001000-identity-organization-foundation';
export * from './0000000002000-form-builder-foundation';
export * from './0000000003000-approval-template-foundation';
export * from './0000000004000-workflow-engine-foundation';
export * from './0000000005000-delegation-rules';
export * from './0000000006000-notifications-sla';
export * from './0000000007000-signatures-attachments';
export * from './0000000008000-approval-template-categories';
export * from './0000000009000-task-candidates';
export * from './0000000010000-notification-delivery-state';
export * from './0000000011000-remove-attachment-encryption-key';
export * from './0000000012000-notification-sla-idempotency';
export * from './0000000013000-workflow-query-indexes';
export * from './0000000014000-notification-resolution';
export * from './0000000015000-backfill-stale-notification-resolution';
export * from './0000000016000-archive-parallel-form-drafts';
export * from './0000000017000-adhoc-directives';
export * from './0000000018000-notification-archive';
export * from './0000000019000-approval-template-activation';
export * from './0000000020000-form-data-option-snapshots';
export * from './0000000021000-notification-silenced';
export * from './0000000022000-org-unit-code-active-unique';
export * from './0000000023000-workflow-webhook-deliveries';
export * from './0000000024000-workflow-webhook-endpoints';
export * from './0000000025000-task-candidate-sequence';
export * from './0000000026000-approval-instance-business-key';
export * from './0000000027000-approval-instance-submitted-by';
export * from './0000000028000-notification-updated-at';
export * from './0000000029000-activity-log-seq';
export * from './0000000030000-delegation-scope-condition-dialect';
export * from './0000000031000-approval-instance-form-data-gin';
export * from './0000000032000-host-integration-round';
export * from './0000000033000-activity-log-advance-failed-index';
export * from './0000000034000-ai-conversations';
export * from './0000000035000-template-updated-by';
export * from './0000000036000-template-version-release-note';
export * from './0000000037000-attachment-source';
export * from './0000000038000-approval-instance-initiator-org-unit-scope';
export * from './0000000039000-task-decision-recalled-at';
export * from './0000000040000-template-viewer-grants';
export * from './0000000041000-comment-phrases';
export * from './0000000042000-launch-form-drafts';
