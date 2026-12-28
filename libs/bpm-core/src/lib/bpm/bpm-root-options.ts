import {
  DynamicModule,
  Global,
  InjectionToken,
  Module,
  ModuleMetadata,
} from '@nestjs/common';
import { BPMRootAttachmentOptions } from '../attachment/attachment-options';
import { AttachmentStorage } from '../attachment/attachment-storage.token';
import { BPMAuthModuleOptions } from '../bpm-auth/bpm-auth.options';
import { BPMBusinessCalendar } from '../calendar/business-calendar.token';
import type { BPMExpressionFunction } from '../expression-function/expression-function.types';
import { BPMFormDataSourceRegistry } from '../form-data-source/form-data-source.types';
import type { BPMInstanceEventDeliveryOptions } from '../instance-event/instance-event.options';
import type { BPMInstanceEventObserver } from '../instance-event/instance-event.token';
import { BPMRootIdentityOptions } from '../identity/identity-options';
import { BPMMemberResolver } from '../identity/member-resolver.interface';
import { BPMRootNotificationOptions } from '../notification/notification-options';
import {
  BPMRootOrganizationOptions,
  resolveBPMOrganizationTimeZone,
} from '../organization/organization-time-zone';
import type { BPMOrganizationWriteHook } from '../organization/organization-write-hook';
import { BPMRootSignatureOptions } from '../signature/signature-options';
import { BPMInitiatorCustomFieldsResolver } from '../workflow-engine/initiator-custom-fields-resolver.token';
import { BPMInstanceGuard } from '../workflow-engine/instance-guard.token';
import type { BPMWorkflowReadPolicy } from '../workflow-engine/workflow-read-policy';
import type { BPMInboxColumnProvider } from '../workflow-engine/inbox-column-provider';
import { BPMWorkflowServiceTaskDispatcher } from '../workflow-engine/workflow-service-task-dispatcher.token';
import { BPMRootWorkflowWebhookOptions } from '../workflow-webhook/workflow-webhook-options';
import { BPMWorkflowWebhookRegistry } from '../workflow-webhook/workflow-webhook.types';

/**
 * Every BPM setting that can be decided at **runtime**, i.e. after the host's
 * secrets have been read.
 *
 * This is exactly what a `BPMRootModule.forRootAsync` `useFactory` returns, and
 * it is also embedded in the synchronous `BPMRootModuleOptions`, so a host can
 * move a setting between `forRoot` and `forRootAsync` without reshaping it.
 *
 * Every field is optional. A host that supplies none still boots: BPM falls
 * back to a local attachment store, an id-passthrough member resolver, a
 * Monday–Friday business calendar, an empty form DataSource catalog, and a
 * `fetch`-based webhook dispatcher, with in-app notifications on and email,
 * webhook, and both schedulers off. Features are opted **in** from there.
 *
 * Two settings deliberately do **not** live here, because Nest reads them
 * while building routes and the GraphQL schema — before any async factory has
 * run: `attachmentRoutePrefix` and `identityRegisterResolvers`. They are
 * accepted at the top level of the `forRootAsync` options object instead.
 */
export interface BPMRootRuntimeOptions
  extends
    BPMRootAttachmentOptions,
    BPMRootIdentityOptions,
    BPMRootNotificationOptions,
    BPMRootOrganizationOptions,
    BPMRootSignatureOptions,
    BPMRootWorkflowWebhookOptions {
  /**
   * Storage adapter for BPM attachments, as a ready instance.
   *
   * Any `@rytass/storages` compatible adapter (MinIO, S3, GCS) fits. Prefer
   * this over `attachmentStorageProvider` when the adapter needs a secret:
   * the instance is built inside the async factory, where the secret is
   * already in hand. When omitted, BPM writes to `.storage/attachments`
   * through `@rytass/storages-adapter-local`.
   */
  readonly attachmentStorage?: AttachmentStorage;

  /**
   * Factory that resolves the current BPM auth context from NestJS execution
   * context.
   *
   * BPM guards, GraphQL decorators, and domain services use this callback to
   * identify the current member and organization context. It is only needed
   * when the host does **not** already put a `bpmAuthContext` on the
   * GraphQL/HTTP context — BPM reads that first and falls back to this.
   */
  readonly authContextFactory?: BPMAuthModuleOptions['contextFactory'];

  /**
   * Business calendar for workflow nodes whose SLA opts into `BUSINESS_DAY`,
   * as a ready instance.
   *
   * BPMCore ships no national holiday data; when omitted, BPM falls back to a
   * Monday–Friday calendar in `notificationSlaBusinessCalendarTimeZone`.
   *
   * Supplying the calendar here rather than through
   * `businessCalendarProvider` also sidesteps that option's DI-cycle footgun:
   * the instance is constructed by the host's own factory, so its dependency
   * chain never runs through BPM's module context.
   */
  readonly businessCalendar?: BPMBusinessCalendar;

  /**
   * Host functions that expressions may call (ADR 22 §3.5), next to the nine
   * built-ins that are always available. Each name ends in its version
   * (`erp_costBand_v1`); handlers must be synchronous and pure, and only see
   * deep-frozen copies of their arguments. Validated while BPM boots: a bad
   * name, an async handler or an unsupported type fails the boot.
   *
   * Keep every function a published version still calls: once one is gone,
   * cases on that version fail closed with `EXPRESSION_FUNCTION_FAILED`.
   * When omitted, only the built-ins are available.
   */
  readonly expressionFunctions?: readonly BPMExpressionFunction[];

  /**
   * `true` lets publish accept a template whose `excludeNodeActors` lists a
   * stage that can be skipped or pass without a signer (an entry condition, a
   * "skip this stage" `whenEmpty`, timeout auto-approval, or a manager chain
   * that skips itself when the start already reaches the level). When the
   * case skipped such a stage the last time it reached it, it excludes
   * nobody. That loosens separation of duties: someone who signed that stage
   * in an earlier round can sign the excluding stage in a round where the
   * stage was skipped.
   *
   * Defaults to `false`: publish refuses such a stage, the rule every release
   * before this option applied, so upgrading changes nothing until a host
   * opts in. A host that turns it on passes the same value to the template
   * designer (`excludeNodeActorsAllowSkippableStages` on
   * `TemplateDesignerView`), so it offers the stages publish accepts.
   *
   * Only publish reads it; templates already published are not re-checked.
   */
  readonly excludeNodeActorsAllowSkippableStages?: boolean;

  /**
   * Reads a form field the case has no value for as `null` (a table as `[]`)
   * instead of failing the expression with a missing key (ADR 27 §3). Only
   * top-level fields of the case's form schema are filled; table columns are
   * not, and nothing is written back to `form_data`. Applies to every
   * workflow expression on a case (entry conditions, gateways, approver
   * expressions, WEBHOOK payloads, `SET_FORM_FIELD`), to delegation
   * `scopeConditionCel`, and to dry runs given the form schema.
   *
   * Defaults to `false`. Turning it on changes what existing expressions mean
   * for an unfilled field `x`:
   *
   * | expression       | off                 | on                       |
   * | ---------------- | ------------------- | ------------------------ |
   * | `has(form.x)`    | `false`             | `true`                   |
   * | `form.x == null` | missing-key error   | `true`                   |
   * | `form.x > 5`     | missing-key error   | type error (still fails) |
   *
   * A template that tests "not filled" with `has(form.x)` must switch to
   * `form.x == null` before the host turns this on.
   */
  readonly expressionMissingFormFieldsAsNull?: boolean;

  /**
   * Versioned form option DataSource catalog, as a ready instance. When
   * omitted, BPM exposes an empty catalog.
   */
  readonly formDataSourceRegistry?: BPMFormDataSourceRegistry;

  /**
   * Fills `customFields` of the initiator snapshot the engine builds when a
   * case is submitted without one (every submission from the GraphQL
   * `submitApprovalInstance` mutation), as a ready instance. The values are
   * then readable as `initiator.customFields.*` by the initiator policy at
   * submit, by conditions and by expression approvers. A snapshot passed in by
   * a host calling the service is never touched.
   *
   * The launchable template list calls it too, once per request, and judges
   * the initiator policies against its answer; when it fails there, the list
   * is judged against `{}` instead of failing (a submission does fail). So its
   * answer must depend on the initiator only.
   *
   * `initiatorCustomFieldsResolverProvider` takes precedence when both are
   * given. When omitted, `customFields` is `{}`.
   */
  readonly initiatorCustomFieldsResolver?: BPMInitiatorCustomFieldsResolver;

  /**
   * Pre-decision guard that can refuse a submit, resubmit or decide before the
   * engine commits it, as a ready instance. Refusals come back as a 400 with
   * `formDataErrors` (reason `HOST_RULE`); a timeout or a failing guard comes
   * back as a 503. The guard runs inside the engine transaction, so a refusal
   * rolls the whole change back.
   *
   * With `signerRecallEnabled` on, a guard that also implements the optional
   * `checkSignerRecall` can refuse a signer taking an approval back (409
   * `SIGNER_RECALL_REFUSED_BY_HOST`).
   *
   * `instanceGuardProvider` takes precedence when both are given. When omitted,
   * no guard runs.
   */
  readonly instanceGuard?: BPMInstanceGuard;

  /**
   * Time the guard gets to answer, in milliseconds. Default 5000. A guard that
   * does not answer in time fails closed (503 `BPM_INSTANCE_GUARD_TIMEOUT`).
   * Only read when a guard is bound.
   */
  readonly instanceGuardTimeoutMs?: number;

  /**
   * Receives instance lifecycle events (ADR 27 §1), as a ready instance. BPM
   * writes one outbox row per event in the same transaction as the state change
   * and calls the observer after commit, at least once per event. Hosts dedupe
   * on `event.id`.
   *
   * `instanceEventObserverProvider` takes precedence when both are given. When
   * omitted, no outbox rows are written.
   */
  readonly instanceEventObserver?: BPMInstanceEventObserver;

  /**
   * Outbox tuning for instance lifecycle events (ADR 27 §1.4). Unset or
   * non-positive fields take the webhook-matching defaults.
   */
  readonly instanceEventDelivery?: Partial<BPMInstanceEventDeliveryOptions>;

  /**
   * Host identity source, as a ready instance.
   *
   * When omitted, BPM resolves every member to its own id
   * (`DefaultBPMMemberResolver`): screens keep working, but display names are
   * raw ids and member emails are empty.
   */
  readonly memberResolver?: BPMMemberResolver;

  /**
   * Host hook run inside the transaction of every organization write, as a
   * ready instance. See {@link BPMOrganizationWriteHook}. When omitted,
   * nothing runs.
   *
   * There is deliberately no wiring-time `organizationWriteHookProvider`.
   * `OrganizationModule` is a static module that hosts may also import
   * themselves; taking a provider would mean registering a dynamic version of
   * it, which Nest treats as another module with a second
   * `OrganizationService`. A hook that needs host providers is built in the
   * `forRootAsync` factory from what it injects.
   */
  readonly organizationWriteHook?: BPMOrganizationWriteHook;

  /**
   * Lets a signer take back an approval they just gave while the next stage
   * has not been acted on, and sign their own stage again. Default `false`:
   * taking one back changes the outcome of a decision already made, so the
   * host turns it on deliberately, for the same reason
   * `notificationSlaTimeoutAutoApproveEnabled` is off by default.
   *
   * Know three things before turning it on:
   *
   * 1. A recall emits only `NODE_ACTIVATED` (back to the signer's own stage).
   *    The next stage's cancelled task has no event of its own, so on
   *    `NODE_ACTIVATED` re-read that instance's tasks.
   * 2. Notifications already sent (email, webhook) cannot be taken back.
   * 3. It is off by default because it reverses a settled approval, a flow
   *    semantic the host should opt into explicitly.
   */
  readonly signerRecallEnabled?: boolean;

  /**
   * Lets an initiator take a running case back while nobody has acted on it,
   * edit it and resubmit it (`recallApprovalInstance`). Default `false`. Both
   * this and the template's `WorkflowDefinition.allowInitiatorRecall` must be
   * on: the template says which forms may be taken back, this says the host
   * is ready for it.
   *
   * Know three things before turning it on:
   *
   * 1. A recall writes the activity event and the instance event
   *    `INSTANCE_RECALLED`, not `INSTANCE_RETURNED`. A host that reacts to a
   *    return (for example by making its own record editable again) must
   *    react to a recall the same way. The activity row has `nodeId` and
   *    `taskId` null and payload `{ cancelledTaskIds, comment }`, without the
   *    return's `returnToNodeId` / `returnedFromNodeId` / `resubmitStrategy`.
   * 2. Notifications and NOTIFY webhooks already sent cannot be taken back.
   * 3. Recall does not call `BPM_INSTANCE_GUARD`, which runs on submit,
   *    resubmit and decide only. A host that must refuse some recalls checks
   *    before calling the service; the guard still judges the resubmission.
   */
  readonly initiatorRecallEnabled?: boolean;

  /**
   * Lets a submission carry `initiatorOrgUnitScopeIds`, limiting which of the
   * initiator's memberships the case uses to find managers. Default `false`:
   * a submission that carries a scope is then refused (400), through GraphQL
   * and the service alike.
   *
   * Turn it on only when the scope can be trusted. The submitter can name any
   * unit he holds an effective membership in, so someone who belongs to two
   * organisation trees can leave one tree's managers out of his own case. A
   * host that lets end users submit through GraphQL either accepts that or
   * checks the scope (for example in `BPM_INSTANCE_GUARD`) first.
   *
   * Turning it off later refuses new scoped submissions only: a case already
   * filed with a scope keeps it, resubmissions included.
   */
  readonly initiatorOrgUnitScopeEnabled?: boolean;

  /**
   * Lets a member keep comments to reuse when signing (常用意見). Default
   * `false`: the phrase query and mutations answer 403, nothing reads or
   * writes `member_comment_phrases`, and the comment boxes show no phrases.
   */
  readonly commentPhrasesEnabled?: boolean;

  /**
   * Lets a member keep an unfinished launch form (「存草稿」 on the launch
   * page). Default `false`: the draft query and mutations answer 403, nothing
   * reads or writes `launch_form_drafts`, and the page shows no button.
   *
   * A draft keeps what was filled in, unchecked, until the member submits or
   * discards it; nothing clears it on its own.
   */
  readonly launchFormDraftsEnabled?: boolean;

  /**
   * Lets an applicant see who would sign before submitting
   * (`submissionApproverPreview`, the launch page's 「看後面由誰簽」). Default
   * `false`: the query then answers 403 and the page shows no button.
   *
   * The answer holds stage names, their order and the members' ids, never a
   * condition or a reason. Turning it on still lets an applicant learn, by
   * trying form values, who signs in cases they never submit; leave it off
   * where the approvers themselves are confidential.
   */
  readonly submissionApproverPreviewEnabled?: boolean;

  /**
   * Whether a delegate on a manager-chain stage (`ORG_MANAGER_CHAIN`) must hold
   * at least the position level of the manager they stand in for. Default
   * `true`: a delegate with a lower level, or with none, is not applied, the
   * manager keeps the task, and the refusal is recorded as
   * `skippedDelegations`; a manager without a level is never held to it.
   * `false` applies the delegation whatever the levels, as on every other kind
   * of stage.
   *
   * Know four things before turning it off:
   *
   * 1. It loosens delegation only. The level check on a manual transfer and on
   *    an administrator's reassignment stays, measured from the manager the
   *    delegate stands in for.
   * 2. A manager may then delegate to the applicant, whom the level check used
   *    to refuse when they ranked lower. Set `excludeInitiator` on a stage
   *    where the applicant must not sign their own case; without it nothing
   *    keeps them out.
   * 3. An exclusion (`excludeInitiator`, `excludeNodeActors`,
   *    `excludeFormMembers`) removes the whole seat when the delegate is
   *    someone it keeps out: the manager does not get the task back. The
   *    managers left can then finish the stage without anyone at
   *    `minPositionLevel`, and `whenEmpty` applies only when nobody is left.
   *    The same goes for a manager who delegates to a lower manager on the
   *    chain, who then holds one seat for both.
   *    `keepPrincipalWhenDelegateIsInitiator` keeps the manager on the stage
   *    when the delegate is the applicant or the submitter, here and in point 2.
   *    It does nothing about a delegate who is excluded for another reason or
   *    who is a lower manager.
   * 4. A stage that continues an earlier chain (`CHAIN_CONTINUATION`) goes by
   *    the level of whoever really signed, so after a lower delegate signed
   *    the earlier stage, it can ask for the same manager again.
   *
   * Read when a task is created, when a waiting signer's turn comes, and when a
   * transfer or reassignment checks whether its target stands in for someone
   * the stage excludes (off, more delegations count, so more targets are
   * refused). Tasks already assigned stay as they are.
   */
  readonly managerChainDelegateGradeCheckEnabled?: boolean;

  /**
   * What happens to an approver's seat when their delegation ends at, or passes
   * through, the applicant or whoever submitted the case for them.
   *
   * `true` leaves the seat with the approver. The delegation is not applied,
   * nobody further down the chain is tried, and the task's activity records it
   * under `skippedDelegations` with the reason `AGENT_IS_INITIATOR` (for the
   * submitter too). It holds on every stage, also one without
   * `excludeInitiator`.
   *
   * Default `false`: with `excludeInitiator` the whole seat is removed, and
   * `whenEmpty` decides once nobody is left; without it the delegation applies,
   * so the applicant can sign their own case.
   *
   * Know three things before turning it on:
   *
   * 1. It settles delegation only. An approver who is the applicant is treated
   *    as before. One the stage keeps out for another reason stays out, and
   *    that reason's own `whenEmpty` applies.
   * 2. It covers nobody else. A delegate kept out only by `excludeNodeActors`
   *    or `excludeFormMembers` still takes the seat with them, so a stage that
   *    is skipped because the delegate signed an earlier one is still skipped.
   * 3. A stage whose only seats were lost to such delegates no longer reaches
   *    `excludeInitiator.whenEmpty`: one that was skipped, or handed to a
   *    manager, now waits for the approver, who may be away.
   *
   * When a waiting signer's turn comes, the seat goes back to the approver even
   * if another delegate was stored for it. Three seats keep whoever was stored
   * instead: one an administrator reassigned while it waited, one whose approver
   * has another seat on the task, open or closed, and one whose approver the
   * stage now keeps out. Whoever took over a waiting seat is not checked again
   * against the stage's exclusions, with the option on or off.
   *
   * Read when a task is created, when a waiting signer's turn comes, and when a
   * transfer, reassignment or SLA escalation checks its target's delegation.
   * Tasks already assigned stay as they are.
   */
  readonly keepPrincipalWhenDelegateIsInitiator?: boolean;

  /**
   * Names the templates whose cases a reader's read-all role or permission
   * does not open. Read-all is the role `BPM_ADMIN` or the permission `bpm:*`,
   * `bpm.workflow.read_all`, `bpm:workflow:read_all` or `workflow.read_all`,
   * and no other string, not even `bpm:admin`. Template viewer grants give
   * nothing on them either. On those templates the reader is held to
   * participation, like any member. See `BPMWorkflowReadPolicy` for what it
   * covers.
   *
   * Wiring twin: `workflowReadPolicyProvider`. When both are given the provider
   * wins.
   *
   * When omitted, read-all opens every template, as before.
   */
  readonly workflowReadPolicy?: BPMWorkflowReadPolicy;

  /**
   * How long the engine waits for `workflowReadPolicy` to answer, in
   * milliseconds. A policy that does not answer in time fails the read with a
   * 503 `BPM_WORKFLOW_READ_POLICY_TIMEOUT`; the read never falls back to
   * showing the case to a reader who does not take part in it (the single-case
   * read still opens it for one who does). Default 5000. A value that is not
   * an integer from 1 to 2147483647 (the most `setTimeout` honours) fails the
   * boot.
   */
  readonly workflowReadPolicyTimeoutMs?: number;

  /**
   * Fills the host's own columns of the inbox page (`inboxTaskPage`). See
   * `BPMInboxColumnProvider`.
   *
   * Wiring twin: `inboxColumnProvider`. When both are given the provider wins.
   */
  readonly inboxColumns?: BPMInboxColumnProvider;

  /**
   * How long the inbox page waits for the host's columns, and for applicant
   * names, in milliseconds. Default 5000. A value that is not an integer from 1 to 2147483647 fails
   * the boot.
   */
  readonly inboxColumnsTimeoutMs?: number;

  /**
   * Dispatcher for executable workflow service tasks, as a ready instance.
   * Replace the default `fetch` dispatcher to add auth headers, request
   * signing, retry queues, or an outbound integration bus.
   */
  readonly workflowServiceTaskDispatcher?: BPMWorkflowServiceTaskDispatcher;

  /**
   * Catalog of NOTIFY webhook endpoints registered by host code, as a ready
   * instance (ADR 18 §3.1). When omitted, BPM exposes an empty catalog and a
   * template that references any endpoint cannot be published.
   */
  readonly workflowWebhookRegistry?: BPMWorkflowWebhookRegistry;
}

/**
 * @deprecated Use {@link BPMRootRuntimeOptions}. Kept as a
 * backwards-compatible alias for hosts that named the `forRootAsync` factory
 * return type explicitly.
 */
export type BPMRootModuleAsyncFactoryOptions = BPMRootRuntimeOptions;

/**
 * Injection token carrying the **resolved** {@link BPMRootRuntimeOptions}.
 *
 * BPM resolves the host's `useFactory` exactly once and publishes the result
 * under this token, so every BPM sub-module reads one coherent object. Before
 * this token existed each sub-module called the host factory itself — five
 * times per boot — which made a factory that constructs instances (a member
 * resolver, a storage adapter) quietly produce a different instance per
 * consumer.
 *
 * Host code may inject it too, but it is primarily BPM's own plumbing.
 */
export const BPM_ROOT_OPTIONS: InjectionToken<BPMRootRuntimeOptions> =
  Symbol('BPM_ROOT_OPTIONS');

export interface BPMRootOptionsModuleAsyncOptions extends Pick<
  ModuleMetadata,
  'imports'
> {
  /**
   * Providers injected into `useFactory`, typically a Vault or config service.
   */
  readonly inject?: readonly InjectionToken[];

  /**
   * Async factory returning the flattened BPM runtime options. Optional — a
   * host that only needs defaults can omit it entirely.
   */
  readonly useFactory?: (
    ...args: readonly unknown[]
  ) => BPMRootRuntimeOptions | Promise<BPMRootRuntimeOptions>;
}

/**
 * Publishes the resolved BPM runtime options under {@link BPM_ROOT_OPTIONS}.
 *
 * Global so that every BPM sub-module — and any host provider that wants to
 * read what BPM ended up with — can inject the token without threading an
 * import through each feature module.
 */
@Global()
@Module({})
export class BPMRootOptionsModule {
  static forRoot(options: BPMRootRuntimeOptions = {}): DynamicModule {
    resolveBPMOrganizationTimeZone(options.organizationTimeZone);

    return {
      exports: [BPM_ROOT_OPTIONS],
      module: BPMRootOptionsModule,
      providers: [
        {
          provide: BPM_ROOT_OPTIONS,
          useValue: options,
        },
      ],
    };
  }

  static forRootAsync(
    options: BPMRootOptionsModuleAsyncOptions = {},
  ): DynamicModule {
    const useFactory = options.useFactory;

    return {
      exports: [BPM_ROOT_OPTIONS],
      imports: options.imports ? [...options.imports] : [],
      module: BPMRootOptionsModule,
      providers: [
        {
          inject: [...(options.inject ?? [])],
          provide: BPM_ROOT_OPTIONS,
          useFactory: async (
            ...args: readonly unknown[]
          ): Promise<BPMRootRuntimeOptions> => {
            const resolved = useFactory ? await useFactory(...args) : {};

            resolveBPMOrganizationTimeZone(resolved.organizationTimeZone);

            return resolved;
          },
        },
      ],
    };
  }
}
