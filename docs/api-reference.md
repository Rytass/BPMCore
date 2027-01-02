# BPMCore Public API Reference

Canonical inventory of every export from every published BPMCore package. **This file is the contract.** Any change to a `libs/*/src/**` export — adding, removing, renaming, or changing the visibility of a symbol — must update this file in the same commit.

Last verified against (2026-12-28): `libs/shared@0.35.0`, `libs/bpm-core-client@0.35.0`, `libs/bpm-core@0.35.0` (`@rytass/bpm-core-nestjs-module`), `libs/bpm-core-react@0.35.0`. All four packages are one fixed version set, so these numbers move together.

Versions are set by `nx release` at publish time. The numbers above are the last published ones, not the pending release.

### Release status

The "First released in" column is the earliest `v*` tag that contains the change (`git tag --contains <commit>`). A "Not yet released" row is on `main` after the latest tag and ships with the next `nx release`.

| Change set | First released in |
| ---------- | ----------------- |
| Form option data-source schema contracts (first commits of the 2026-08 issue rounds) | `v0.7.1` |
| Decision-policy designer and shared decision-policy command (PR #12) | `v0.9.0` |
| Template observer, refusal of publish on a deactivated template, notification preferences and quiet hours (Argus follow-ups; a delivery fix followed in `v0.11.0`) | `v0.10.0` |
| DataSource resolve queries and dependency-wait signals (DataSource audit round) | `v0.10.0` |
| ADR 16 table fields, P0-P4 | `v0.12.0` |
| Upstream-integration round (BPM-1 to BPM-9) | `v0.13.0` |
| Release pipeline only | `v0.13.1` |
| Organization unit code fix (BPM-10) | `v0.13.2` |
| NOTIFY webhooks, ADR 18 P0-P6 (shared contract, endpoint registry and catalog, delivery outbox, observability, designer panel, wrapper-host integration, database-managed endpoints) | `v0.13.4` |
| Zero-configuration BPMRootModule round | `v0.13.4` |
| SEQUENTIAL signs one candidate at a time; ORG_MANAGER_CHAIN resolver; excludeInitiator | `v0.14.0` |
| Approval instance business key; submittedByMemberId; organizationTimeZone | `v0.15.0` |
| Attachment signing-secret zero-config (PR #84) | `v0.16.0` |
| Administrator task reassignment (issue #37): reassignTask, reassignMemberTasks, listMemberOpenTasks and their client wrappers | `v0.17.0` |
| Organization unit retirement into a successor unit: transferToOrgUnitId, readOrgUnitRetirementImpact and the hard-delete exception | `v0.17.0` |
| lastDecision in edge conditions, with the reshaped LastDecisionContext and InstanceContext | `v0.17.0` |
| Delegation rule priority (higher first; ties go to the rule created first) and the save-time root check of delegation CEL | `v0.17.0` |
| SLA TERMINATE_INSTANCE ends the instance as EXPIRED (expireApprovalInstance, ExpireApprovalInstanceCommand, INSTANCE_EXPIRED) | `v0.17.0` |
| POSITION approver fallback (every current holder of a position) | `v0.17.0` |
| Unknown approver fallback types refused by name (readUnsupportedApproverFallbackType; the designer keeps them read-only) | `v0.17.0` |
| Template publish checks CEL roots per call site: initiatorPolicyCel allows env / initiator / subject; node expressions allow env / form / formData / initiator / instance; edge conditions add lastDecision | `v0.17.0` |
| The first migration also checks `pg_trgm`, with the same SQL-to-run error as `uuid-ossp` / `ltree` | `v0.17.0` |
| `@rytass/bpm-core-react` declarations resolve under `moduleResolution: node16 / nodenext`: relative imports are fully specified, and every `exports` entry carries per-condition types (`import` → `.d.ts`, `require` → `.d.cts`) | `v0.17.1` |
| Notification sync for hosts (host request): `id` tie-breaker and `beforeId` keyset paging on `listNotifications`, `NotificationEntity.updatedAt` + `changedSince`, `readNotificationSummary` / `notificationSummary`, `markNotificationsRead`, migration `NotificationUpdatedAt0000000028000` | `v0.17.2` |
| Publish-lint errors in the designer name nodes and switch language (PR #94, #96): `readWorkflowLintMessage(message, definition, language?)`, `WORKFLOW_LINT_MESSAGES`, `BPMLanguage` / `BPMLanguageProvider` / `useBPMLanguage()`, `language` on `Providers` / `BPMNextProviders`; approval comments set at the h3 size | `v0.17.3` |
| Multiple-selection conditions (PR #97): checkbox and multiple-mode select / autocomplete fields compile `EQUALS` / `NOT_EQUALS` to list membership and name them 包含 / 不包含 (`readConditionOperatorOptionsForField`, `isMultipleSelectionConditionField`, `readConditionOperatorLabel(operator, field?)`); dry-run sample data gives them arrays | `v0.17.4` |
| Review follow-ups to PR #96 / #97: `readFormDataSourceErrorMessage` / `readFormSchemaLintMessage` take an optional `language`; the engine routes a multiple-selection condition saved with single-value CEL by its structured fields | `v0.17.4` |
| Activity log write order: `ActivityLogEntity.seq`, activity logs read in write order (`listActivityLogs` / GraphQL `activityLogs` and two engine lookups), migration `ActivityLogSeq0000000029000` | `v0.17.5` |
| Organization reads open to designers: the three reads the template designer and compose wizard load (`orgUnits`, `positions`, `memberships`) move to the new `@BPMDesignerOnly()` resolver `OrganizationDirectoryQueries`, and the designer loads them through the new `readOrganizationDirectory()` instead of `readOrganizationDashboard()`; `OrganizationQueries` stays `@BPMAdminOnly()` as a whole class, so manager rules, the counts and the summary stay administrator-only, as does every organization write. Visible to a host: `resolverMetadataFactory` now receives `resolverName: 'OrganizationDirectoryQueries'` and `access: 'designer'` (was `'OrganizationQueries'` / `'admin'`) for those three handlers, so a host that maps levels as in the README example gets `bpm:design` instead of `bpm:admin` on them | `v0.17.5` |
| Node-level field access, step 1 (shared contract): `FieldAccessEntry` (`{ fieldKey, display: 'SHOW' \| 'HIDE', fill: 'NONE' \| 'OPTIONAL' \| 'REQUIRED' }`) and `UserTaskNodeData.fieldAccess`, `ResolvedFieldAccess` and the `readNodeFieldAccess` / `readNodeFillableFieldKeys` / `resolveFieldAccess` / `overlayStoredFormDataKeys` helper family, root export only. The published `FieldPermission` / `UserTaskNodeData.fieldPermissions` are now `@deprecated` (they were never read and still are not). A node without `fieldAccess` behaves as before | `v0.17.7` |
| Node-level field access, write path: `fieldAccess` `fill` is now enforced when a non-ad-hoc task at the node is approved. `DecideTaskInput.formDataJson` / `expectedFormDataFingerprint` (GraphQL requires the fingerprint whenever `formDataJson` is sent), `ApprovalInstance.formDataFingerprint`, and `changedFieldKeys` on the `TASK_DECIDED` payload. `decideTask` now re-reads the task after taking the instance lock, for every node (a decision that lost the race now answers `Task … is not pending`). A node without `fieldAccess` otherwise behaves as before; a published version or case snapshot that carries the old `fieldPermissions` key is unaffected, since nothing reads it | `v0.17.7` |
| Node-level field access, notification flag: the `TASK_ASSIGNED` / `TASK_TRANSFERRED` payload carries `hasFillableFields: boolean`, `true` when the task is not ad-hoc and its node lets the approver fill in at least one field (`fill` other than `NONE`). A host pushing the notification can tell the recipient to open the form instead of offering a quick approve. No entity column; a node without `fieldAccess` always reads `false` | `v0.17.7` |
| Node-level field access, publish lint: `lintWorkflowDefinition` refuses, from the definition alone: a node that still carries the deprecated `fieldPermissions` key, whatever its value (`legacyFieldPermissions`; remove it and use `fieldAccess`); a malformed `fieldAccess` (not an array, or an entry that is not an object, has an empty `fieldKey`, or a `display` / `fill` outside its enum); a `fieldKey` listed twice; `fill` other than `NONE` with `display: 'HIDE'`; fillable fields on a `PARALLEL_ALL` / `QUORUM` node, and on a node with `sla.onTimeout: AUTO_APPROVE` or `excludeInitiator.whenEmpty: SKIP_NODE`; two nodes that fill the same field in when both can run in one case — one reaches the other, or a parallel split sends each down its own branch (`approverFilledMultipleFillNodesOnPath`; fill nodes on mutually exclusive branches stay allowed); and a `SET_FORM_FIELD` serviceTask that writes a field some user task lets its approver fill in. New `WORKFLOW_LINT_MESSAGES` lines with zh-TW / en copy in `readWorkflowLintMessage`, and the root-exported helper `readTopLevelFieldKey`. A node without `fieldAccess` or `fieldPermissions` lints as before | `v0.17.7` |
| Node-level field access, publish lint against the bound form: publishing a template version also refuses `fieldAccess` that clashes with the form it is bound to. A `fieldKey` that is not a top-level field of the form (a nested path such as `items.price` is reported here as unknown); an approver-filled field that the form gives `required`, `requiredWhen`, `visibleWhen`, `readonlyWhen`, `hidden` or `defaultValue` (set means `required` / `hidden` is `true` and the others are not `undefined`; `hidden` and `visibleWhen` would leave the approver nothing to fill in while the engine still blocks approval on the empty field), reported once per field and rule however many nodes fill it in; an approver-filled `file_upload` field; a table column that an approver fills in while a data-source column reading it (a `ROW_FIELD` source, or an `EXPRESSION` source with a `row` reference) is not open to the same node, reported once per table, source column and dependent column (`approverFilledTableDataSourceColumn`, ADR 27 §4.3); `fill: 'REQUIRED'` on a boolean field; and an applicant's field whose `requiredWhen` / `visibleWhen` / `readonlyWhen` reads an approver-filled field, which is still empty when the applicant submits (`applicantRuleReadsApproverFilled`, one line per field, rule and approver-filled field). `WORKFLOW_LINT_MESSAGES` lines (`fieldAccessUnknownField`, `approverFilledFieldFormRule`, `approverFilledFieldDataSource`, `approverFilledFieldFileUpload`, `approverFilledTableDataSourceColumn`, `approverFilledRequiredBoolean`, `applicantRuleReadsApproverFilled`) with zh-TW / en copy in `readWorkflowLintMessage`, and the `APPROVER_FILLED_FORM_RULES` / `ApproverFilledFormRule` and `APPLICANT_FIELD_CONDITION_RULES` / `ApplicantFieldConditionRule` constants. A template whose form carries none of these combinations publishes as before | `v0.17.7` |
| Node-level field access, publish lint for early reads: publishing a template version also refuses a condition that reads an approver-filled field before any approver can have filled it in, since the field is then absent and the case gets stuck or routes on nothing. Checked from the graph alone, per field: the nodes that fill it in and have no `entryCondition` are the guards (one that has an `entryCondition` can be skipped, so it guards nothing); an edge `condition` or `conditionFieldKey` is refused when its source node can be reached from the start without passing a guard, and a node expression (`entryCondition`, an `EXPRESSION` approver resolver, a `WEBHOOK` payload, a `SET_FORM_FIELD` value, a `NOTIFY` `EXPRESSION` recipient list) when its node can, or is the filling node itself. An edge that trips both its `condition` and its `conditionFieldKey` reports once. `initiatorPolicyCel` is not read. Deliberately conservative: a read after a parallel join is refused when only some branches pass through a guard, and `has(form.x)` is not treated as a guard; move the read after the filling node. One new `WORKFLOW_LINT_MESSAGES` line (`approverFilledFieldReadEarly`) with zh-TW / en copy in `readWorkflowLintMessage`; its labels come from the new `WORKFLOW_EXPRESSION_LABELS`, which the backend lint and the client translation both use. A template that reads approver-filled fields only after they are filled in publishes as before | `v0.17.7` |
| Node-level field access, client and launch/resubmit forms: the client `decideTask` takes an optional `fill: { formData, expectedFormDataFingerprint } \| null`; `ApprovalInstanceRecord.formDataFingerprint` is read with `readApprovalInstance`; `LaunchContext.templateVersion.workflowDefinition` carries the current version's workflow definition. BPM's own launch page and the resubmit edit state no longer render, validate or send approver-filled fields (the server drops them anyway; a `minRows` on one used to block the applicant). Known PR1 limit: an applicant in the resubmit edit state does not see already-revealed approver-filled values; the read-only view is unchanged | `v0.17.7` |
| Node-level field access, approver fill UI (PR2): `TaskEntity.hasFillableFields` / `TaskRecord.hasFillableFields` (non-ad-hoc task whose node lets the approver fill in fields, read in the same batch query as `nodeLabel`). On the instance page the fill node's approver edits the node's fields in place (`FormRendererProps.fieldLabelMarkers`; `InstanceFormSectionProps` adds `fieldAccess`, `fieldLabelMarkers`, `fill`, `onReloadAfterConflict`; `InstanceTasksSectionProps` adds `fill`, `onFillApproveError`; `InstanceHistorySectionProps` adds `formSchema`); approving checks the fill first, lists it in the confirm dialog and sends it with `decideTask`; a fingerprint conflict keeps the draft and offers a reload; server field errors land on the fields. The tasks table and the inbox show 需補填, the history names the filled fields (`changedFieldKeys`), and the notification drawer offers 開啟案件 instead of 同意 for a task that fills in fields. A node without `fieldAccess` renders as before | `v0.17.7` |
| Node-level field access, shared lint rules (designer step 1): the field access publish rules move into `@rytass/bpm-core-shared` as structured issues (`FieldAccessIssue`, `readNodeFieldAccessIssues`, `readDefinitionFieldAccessIssues`, `readFormFieldAccessIssues`, `readFormFieldFillIssues`, `readUserTaskFillConflicts`, `readReachableWorkflowNodeIds`, `createWorkflowCoRunReader`, `readWorkflowParallelBranchSets`, `isOnOwnParallelBranch`, `referencesFormField`). The backend lint now reads them; its output is unchanged | `v0.17.7` |
| Node-level field access, designer (PR3): `readFieldAccessMatrix` and its types, the `setFieldAccessMatrix` / `removeLegacyFieldPermissions` commands (`FieldAccessMatrixEntry`) and the `set_field_access_matrix` / `remove_legacy_field_permissions` tools. The template designer gets the 欄位與關卡總覽 drawer, a 欄位顯示與補填 section on the user task panel and a 補填 / 隱藏 tag on the node card; field access issues block publishing, not saving. `WORKFLOW_CHAT_SYSTEM_PROMPT` gains a rule on field access | `v0.17.7` |
| Node-level field access — engine, publish lint, launch/resubmit forms (PR1); the seven field-access rows above are its parts. Nodes without `fieldAccess` behave as before; the one change that reaches every node is that `decideTask` re-reads the task after taking the instance lock. The refusals a host can meet are listed under [Decide-task errors](#decide-task-errors-approver-filled-fields) | `v0.17.7` |
| Resubmission comment (PR #124): optional `ResubmitApprovalInstanceInput.comment` (at most 2000 UTF-16 code units, stored in the `INSTANCE_RESUBMITTED` payload), the client `resubmitApprovalInstance({ comment })`, and `InstanceFormSectionProps.resubmitComment` / `onResubmitCommentChange`. A blank comment is not sent, so an older server is unaffected | `v0.17.9` |
| Returned cases on the inbox (PR #125): `InboxView` lists the member's own `RETURNED` cases (被退回待重送) above the pending tasks on the 待簽核 tab, from the first page of 100 of `listApprovalInstancesPage` (`view: 'SENT'`), and points to 我發起的 when more may exist; a failure there hides only that list. No export changes | `v0.17.9` |
| Deactivated members with open tasks (PR #126): `inactiveMembersWithOpenTasks` (admin-only), `WorkflowEngineService.listInactiveMembersWithOpenTasks`, `InactiveMemberOpenTasksRecord` / `InactiveMemberWithOpenTasksObject`, the optional `BPMMemberResolver.resolveInactive` and `BPMMemberBaseDirectory.resolveInactiveMembers`, the client `listInactiveMembersWithOpenTasks` / `InactiveMemberWithOpenTasksRecord`, and the 已停用、仍有待簽的會員 section on the member screen (`AdminUsersView`). A host without `resolveInactive` sees an empty list | `v0.17.9` |
| Delegation skips deactivated agents (PR #127): `DelegationService.resolveAssignees` (one host `resolveInactive` call per node for the first hop of every candidate's chain, asking only about the agents of rules whose scope applies to the case; the engine's dispatch uses it), and a rule whose agent the host reports as deactivated is skipped — the next rule applies, else the principal keeps the task. **Behaviour change for hosts that implement `resolveInactive`:** dispatch now depends on it — when it throws or has not answered within 5 seconds, the launch, advance or next-candidate step fails with a `ServiceUnavailableException` (503) naming the member directory lookup (agent ids and the host's error are logged on the server, not returned), and rolls back. Hosts without it see no change | `v0.18.0` |
| Each signer's own decision (PR #129): on a task several members signed (a `SEQUENTIAL` node or a countersign policy), `InstanceHistorySection` fills a `TASK_DECIDED` row's missing action, comment, transfer target or signature only from the row's own decision (the payload's `decisionId`, or for a row without one, the same member's decision made closest to the row), so a signer who wrote nothing no longer shows the last signer's comment. New optional `InstanceHistorySectionProps.taskDecisions` (every decision on the instance; `InstanceDetailView` passes it) finds that decision for every signer; without it only `taskDecisionsByTaskId` is searched, which holds the newest decision per task, so a row that is not the newest on its task borrows nothing. `InboxView`'s 已處理未結束 and 歷史簽核記錄 tabs show the viewer's newest own decision instead of the task's newest; with none of their own the row shows 未記錄, and 簽核時間 shows `-` unless the task has no decisions at all, when it keeps `completedAt`. The timeline's signer and time line moves from `caption` to `body` text | `v0.18.1` |
| Return targets in the designer: the user task panel gets 可退回到 (`ReturnBehavior.allowedTargets`: 退回申請人 / 退回上一個節點 / 由簽核者選擇), written by the new `setUserTaskReturnAllowedTargets` command. **Behaviour change:** with `allowedTargets: 'ANY'` the engine now accepts only the applicant (start event) or a user task before the returning node — one with a path to it that the start event also reaches without passing through it (`readSelectableReturnTargetNodeIds`) — and refuses any other node with a `409 Conflict`. Before, it accepted any node in the definition, so a return to the end event approved the case and a return to a downstream node skipped the steps in between. The instance page's return dialog offers the same list | `v0.18.0` |
| Text length and format enforced: `TextFieldDefinition.pattern` / `patternErrorMessage`, `readTextFieldValueIssue` (optional `testPattern`), `compileTextFieldPattern`, `hasRepeatedTextFieldPatternGroup`, `TextFieldValueIssue`, `TextFieldPatternTest`, `TEXT_FIELD_PATTERN_MAX_LENGTH`, `TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH`. **Behaviour change:** `minLength` / `maxLength` were a hint only and are now enforced, together with `pattern`, by the engine on submit, resubmit and approver fill (`400` with `formData.<key> must be at least N characters` / `must be at most N characters` / `does not match the required format`) and by `validateFormRendererValues` before the request is sent. Table text columns are included. A value that is not a string, sent for a text field or column that sets any of these rules, is refused with `formData.<key> must be text`. On submit and resubmit a field an approver fills in later is only checked for its type; its rules apply when the approver fills it. The schema linter refuses a pattern that does not compile, is blank, is over 500 characters, or repeats a group (`(…)` followed by `*`, `+`, `{n,}` or a count over 1; `hasRepeatedTextFieldPatternGroup`), which is the only shape whose backtracking grows exponentially with the value (without one it is polynomial in the value, but the degree grows with the pattern, so a long pattern of unbounded repeats can still be slow on short values); an error message without a pattern or over 200 characters; and `pattern` / `patternErrorMessage` on a field or table column that is not text. The engine runs every pattern of one submit, resubmit or fill under a shared 50 ms budget of matching time (`vm` timeout; the fixed cost of starting each run, about 45 µs, is not charged, so a full table of valid values passes; a table with more rows than its `maxRows` is refused with `must include at most N row(s)` before any cell is checked, so the schema, not the submitter, bounds how many values a pass checks); a value it could not check in time is refused with `formData.<key> could not be checked against the required format in time`, never reported as a format mismatch. The case pages (`InstanceNewView`, approver fill and resubmit on `InstanceDetailView`) run the patterns through `validateFormRendererValuesInWorker`: in a Web Worker started from a `blob:` URL, under the same 50 ms matching budget (`TEXT_FIELD_PATTERN_TIME_BUDGET_MS`, now in shared), with the worker terminated after 1 s more; a value not checked in time shows `…的格式檢查逾時…`, not a format error. A page whose Content Security Policy lacks `worker-src blob:`, or a runtime without `Worker`, falls back to checking on the main thread with no time limit. A text field with rules that nobody can fill in at that moment — hidden (store-only), or one whose `visibleWhen` is false — is checked for its type only, and its length and pattern are not applied until it is shown. A `SET_FORM_FIELD` service task writing a top-level text field is held to the same rules, under its own 50 ms budget: a value that breaks them throws `400` (`系統節點「<label>」要寫入欄位「<label>」的值不符合該欄位的規則（…）…`), which rolls back the submit or decision that reached the node; an instance runs on its template snapshot, so correcting the template does not change a case already running. A form already saved with lengths that its stored data breaks will refuse those values on the next submit | `v0.18.0` |
| Form-field and prior-node approver sources (PR #132): four `ApproverResolver` types — `FORM_MEMBER_MANAGER` (the manager of the person picked on the form, `levelsUp`), `FORM_ORG_UNIT_MANAGER` (the manager of the unit picked in the new 組織選擇 `org_unit` form field), `NODE_ACTOR` / `NODE_ACTOR_MANAGER` (the members who actually approved the most recent round reached among the listed earlier nodes, or their managers) — with `readUnsupportedApproverResolverType`, `isNotifyRecipientResolverType`, `isFallbackCapableApproverResolverType`, `readNodeActorSourceIssues`, `readNodeActorSourceSkipReasons`, `OrgUnitFieldDefinition` / `isOrgUnitFieldDefinition` / `isFormOrgUnitValue`, the picker queries `searchOrgUnitOptions` / `orgUnitOptionsByIds` (`OrganizationPickerQueries`, any signed-in member; client `searchOrgUnitOptions` / `resolveOrgUnitOptions`) and the designer source editor. A source node for `NODE_ACTOR` / `NODE_ACTOR_MANAGER` may not have an `entryCondition`, `excludeInitiator.whenEmpty: 'SKIP_NODE'` or `sla.onTimeout: 'AUTO_APPROVE'`, since an SLA approval counts as nobody's signature; the `TASK_DECIDED` payload of an SLA auto-approval now carries `automatic: 'SLA_AUTO_APPROVE'`. **Behaviour change:** an approver resolver `type` the engine does not know is now refused (`409`, and the publish lint rejects it) instead of quietly resolving as the initiator's manager; a template using a new source must not be published until every API on the schema runs this version | `v0.18.1` |
| Resubmit releases removed form attachments (PR #133): `resubmitApprovalInstance` releases (back to `instanceId` null) the form-field attachments the resubmitted form data no longer refers to — a file the applicant removed from a `file_upload` field — through the new `AttachmentService.releaseUnreferencedFormAttachments(manager, { formData, instanceId, schema })`; only a `file_upload` field whose key the submission carries releases its files (a cleared field arrives as `[]`; a key left out keeps them), and task attachments, files attached to the case outside a form field and other instances' files are untouched, so the case's attachment list matches the form it was resubmitted with. `bindFormDataAttachmentsToInstance` now takes the form `schema` too and reads attachment ids from `file_upload` fields only — before, any UUID anywhere in the form data counted, so an org unit or option id could be taken for a file. It binds a free attachment (`instanceId` null) only when the instance's initiator or `submittedByMemberId` uploaded it — an attachment id is visible to every reader of a form, and a released one is free again, so binding any id let a member who had seen one move it into a case of their own and read it. A `file_upload` value naming an attachment the case may not take — uploaded by someone else, bound to another case, or with no attachment behind it (a deleted file, a value that is no id) — is refused with a `BadRequestException` whose message leads with the new shared constant `ATTACHMENT_NOT_BINDABLE_ERROR_CODE` (`@rytass/bpm-core-shared/form`), rather than saving the case without it; the client's `readErrorMessage` shows its own copy for that code. A host that uploads form attachments as some other member must upload them as the filer | `v0.19.0` |
| `file_upload` field keeps and lists its attachments (PR #133): the field value (attachment ids) is what the field lists — a file picked there, or any other id by the name and size in the new `FormRendererProps.attachments` (`FormRendererAttachment`: `id`, `filename`, `sizeBytes`, a subset of `AttachmentRecord`) — so an attachment carried over on resubmit can be removed and counts towards `maxFiles`, and a value the host replaces is what the field shows; new `FormRendererProps.onFileUploadStateChange(fieldKey, FileUploadFieldState)` (`pendingCount`, `failedCount`) and `readFileUploadSubmissionBlockMessage()`, which the launch and resubmit flows use to refuse a submit while an upload is running or has failed; new `FormRendererProps.onDownloadAttachment(attachmentId)`; a failed upload is listed with its reason and can be retried; without `onUploadAttachment` a `file_upload` field is disabled (此處無法上傳附件) instead of listing a made-up id as uploaded. `InstanceFormSectionProps` adds `attachments`, `onDownloadAttachment`, `onFileUploadStateChange` (a fill node still never uploads: an approver cannot fill in a `file_upload` field, ADR 20) | `v0.19.0` |
| Designer conditions on an unfilled form field no longer fail the submission (guard, `readConditionExpression`): an optional field that was never touched has no key in `formData`, and `cel-js` 0.8.2 throws `Identifier "x" not found` for it. The condition the designer compiles for a field with an identifier key (`form.x`) is now `has()`-guarded and right-nested (`has(form.x) && (form.x != null && ...)`, because `cel-js` short-circuits `&&` reliably only when nested and never short-circuits `||`), so an absent or `null` value reads as unfilled: filled / equals / ordering are `false`, is-empty / not-equals are `true`. **Behaviour change:** an ordering comparison (greater / less, with or without equals) now also treats a cleared `""` as unfilled, so a date `"" < "2026-01-01"` that used to be `true` is now `false`, and a number `"" > 5` that used to throw is now `false`. This applies to conditions compiled from now on; a definition already published keeps its stored CEL, so its in-flight cases keep the old `true` until the template is saved and republished (see the next row). Multiple-selection fields (checkbox, multiple select / autocomplete) with an identifier key also read a `""` value as unfilled for is-filled / is-empty, as member fields already did. A key that is not an identifier (`form["a-b"]`) cannot be wrapped in `has()` and keeps its unguarded output. A hand-written CEL is unchanged and still fails on a missing key (docs/05 §5.1.1). No export changes | `v0.20.1` |
| Edges saved before the guard fall back to their structured fields when their CEL fails: `WorkflowEngineService` (actual runs and the designer dry run) evaluates an edge's stored CEL as before, and only when that throws `EXPRESSION_MISSING_KEY` or `EXPRESSION_TYPE_ERROR` (`Identifier "agent" not found` for an untouched optional field, `null > 5`, `"" > 5`) **and** the edge's own field is unfilled does an edge that carries `conditionFieldKey` and `conditionOperator` answer from those fields — for a missing key only when the key named is that field (a CEL that also reads another key fails as written when that key is missing), and for a type error, which names no key, with a `warn` log (`code=EDGE_STRUCTURED_FALLBACK edge=… field=… reason=EXPRESSION_TYPE_ERROR`, no values) instead of failing the submit or decision; a list value still goes straight to them, as before. A stored CEL that evaluates keeps its result, so no route that worked changes (a date `"" < "2026-01-01"` stays `true`). A missing key or type error while the edge's field is filled (a CEL edited by hand while the structured fields stayed, `form.amount > "abc"`) is rethrown, a budget overrun or a function failure is never absorbed, and an edge with no structured fields (hand-written CEL) still fails as written. `evaluateWorkflowEdgeCondition` reads an unfilled value (absent, `null`, `""`, whitespace only or an empty list) as not matching: equals and the four ordering comparisons are `false`, not-equals and is-empty are `true`, is-filled is `false`; it reads only the form data's own keys, so a field key named like an inherited member (`constructor`) is unfilled, not a function. The own-key read and the unfilled test live in `workflow-engine/workflow-form-value.ts`, which `index.ts` does not re-export. No export changes | `v0.20.1` |
| Missing-key names stay out of messages after a computed index: `ExpressionRuntimeError.keyName` is now `null` whenever the expression indexes with an identifier (`form.rates[form.currency]`, `form.m[k]`). The engine may report the value read through the index as the missing key, and that value can equal a name the author wrote (`rates`), which the previous "written in the expression" check let through. An index holding only literals (`form["a-b"]`, `["a", "b"]`, `[0]`) still keeps the name. No export changes | `v0.20.1` |
| Approval-instance field filters and sort (ADR 25): `fieldFilters` and `sort` on `approvalInstances` / `approvalInstancePageInfo` / `approvalInstanceCount`, the `filterableFieldIssues` query, `filterable` on field definitions, write-time type checks on submit / resubmit / decide-fill / `SET_FORM_FIELD`, publish and rollback checks (409), migration `ApprovalInstanceFormDataGin0000000031000`, and the client and designer wiring | `v0.21.0` |
| `SET_FORM_FIELD` member and organization-unit shapes: a service task writing a top-level `member` or `org_unit` field is held to the same shape the submit check applies (a non-empty member id, or a list of them on a `multiple` field; a non-empty unit id), so an array written to a single-member field can no longer reach a `DYNAMIC_FORM` resolver or a manager chain that starts from the field and refuse inside a later decision. A refused value throws `400` with `formDataErrors` (`reason: 'TYPE'`, `path` the field key), as the text-rule refusal of the same node now also does. No export changes | `v0.21.1` |
| Approval comment requirement: optional `UserTaskNodeData.requireApprovalComment`, validated by `lintWorkflowDefinition` (`workflow.nodes.<id>.requireApprovalComment must be a boolean`), the `setUserTaskRequireApprovalComment` command and the `set_user_task_require_approval_comment` tool, a 核准時意見必填 switch on the designer's user task panel, the approve dialog on the instance page asking for the comment before it sends, and the `TASK_ASSIGNED` / `TASK_TRANSFERRED` payload key `requireApprovalComment: true` (only when on) that turns the notification drawer's 同意 into 開啟案件. When `true`, a person's `APPROVED` decision without a non-blank comment is refused with `BadRequestException` 「此節點要求同意時填寫意見，請輸入意見後再同意。」. Read from the instance's workflow snapshot, so a template that opts in later does not block a running case; the SLA `AUTO_APPROVE` timeout is never held to it. Omitted (or `false`) keeps the previous behaviour | `v0.21.1` |
| Initiator `customFields` resolver (PR #145): `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER` / the `initiatorCustomFieldsResolver` runtime option / the `initiatorCustomFieldsResolverProvider` wiring option fill `customFields` of the initiator snapshot the engine builds (`BPMInitiatorCustomFieldsResolver`, `BPMInitiatorCustomFieldsInput`, `BPMInitiatorCustomFieldsPurpose`). A submission waits for it 10 s at most and fails with a fixed Chinese 500 on a timeout, an error that is not an `HttpException` or a bad value, logging the cause; no case is created. `launchableApprovalTemplates` calls it once per request and judges initiator policies against its answer, falling back to `customFields: {}` (fail closed per template) when it fails. `listLaunchableApprovalTemplates` takes an optional `authContext` | `v0.21.1` |
| Designer reads "today" in the host's organization zone (F43): `organizationTimeZone?: string` on `Providers` / `BPMNextProviders`, `BPMOrganizationTimeZoneProvider` / `useBPMOrganizationTimeZone()`, and `DEFAULT_BPM_ORGANIZATION_TIME_ZONE` moved to `@rytass/bpm-core-shared` (bpm-core re-exports it). The template designer's position pickers, the org-unit position inactive warning and the dry-run initiator snapshot now judge effective dates in that zone instead of a hard-coded `Asia/Taipei` | `v0.21.1` |
| Form options for templates only the host submits: the launch-context check of `formFieldOptions` / `resolveFormFieldOptions` (`templateId`) no longer reads the launchable list. It calls the new `WorkflowEngineService.readFormOptionsTemplateVersion(templateId, memberId, authContext?)`, which judges that one template's initiator policy with the same checks as the list but asks the initiator `customFields` resolver with `purpose: 'FORM_OPTIONS'` and the template and version ids. A host can thereby open a template's options to members who may not submit it (a policy such as `has(initiator.customFields.hostSubmitted)`) while the launchable list and the GraphQL submission still refuse them. A resolver that ignores `purpose` behaves as before. `BPMInitiatorCustomFieldsPurpose` gains `'FORM_OPTIONS'` — a host that switches over it exhaustively must add the case | `v0.22.0` |
| Manager chain starts from someone else: `ORG_MANAGER_CHAIN` takes two optional keys. `startFrom` (`OrgManagerChainStart`) starts the climb from the person picked in a form field or the person who actually approved an earlier stage instead of the initiator; `startPositionLevel` walks past managers below that position level. Left out they change nothing: behaviour and error wording stay as before, and the engine reads the instance's workflow snapshot. Publish checks the field and the stage like `FORM_MEMBER_MANAGER` / `NODE_ACTOR`; a notify node's chain may only start at the initiator. **Compatibility:** an engine from before this change ignores both keys and climbs from the initiator, so do not publish a template that uses them to hosts still on an older engine. The dry-run placeholder gains a suffix when either key is used (`formatOrgManagerChainPlaceholder`). A `NODE_ACTOR` start is also refused at publish when a stage it names can have several signers (`PARALLEL_ALL`, `SEQUENTIAL`, a `COUNT` quorum above 1 or any `PERCENTAGE` quorum, unless it lists a single `DIRECT` member and does not hand over to the initiator's manager through `excludeInitiator.whenEmpty` or `excludeNodeActors.whenEmpty = INITIATOR_MANAGER`), because the engine cannot pick one person and would throw inside the last signer's approval, which could then never commit; `NODE_ACTOR` / `NODE_ACTOR_MANAGER` keep their behaviour. In the AI toolset, `set_user_task_approver` keeps the node's `startFrom` and `startPositionLevel` when the call leaves those keys out (as it does `fallback`); send `startFrom: { type: 'INITIATOR' }` or `null`, or `startPositionLevel: null`, to reset them. The toolset stores a `startFrom` of a type it does not know (or that is not an object) and any `startPositionLevel` other than an absent or `null` one (a `2.5` or a `'20'`) as written, so validation reports them instead of the chain quietly starting at the initiator. The same holds for a `minPositionLevel` that is missing, fractional or not a number: the toolset keeps the chain as written, `startFrom` included, and validation reports the level (before, it fell back to the initiator's direct manager and dropped the start). A stage list (`NODE_ACTOR`, `NODE_ACTOR_MANAGER`, or a chain's `startFrom`) keeps an entry that is not a non-empty string as written instead of dropping it, so the publish lint names that entry. A notify node's chain with a missing or non-integer `minPositionLevel` is now refused by `readOrgManagerChainIssue` (readiness and publish, reported as `知會節點需要指定有效的職等門檻。`); before, the climb never stopped and collected every manager up to the top. A signer's chain gets the same check from the shared function, with the same wording. | `v0.21.1` |
| Paged inbox and approval history: `inboxTasks` and `approvalHistoryTasks` take optional `page` / `pageSize` (absent means the old behaviour: every open task, and the latest 50 history tasks) and `approvalHistoryTasks` an optional `instanceState`; new `inboxTaskCount` and `approvalHistoryTaskCount(instanceState)`. `WorkflowEngineService.listInboxTasks(memberId, options?)` / `countInboxTasks` / `listApprovalHistoryTasks(memberId, options?)` / `countApprovalHistoryTasks` with `TaskListPageOptions` and `ApprovalHistoryTaskListOptions`. History is now one query ordered by when the member acted (their candidate row's `decided_at`, else the task's `completed_at`, else `created_at`, then id) instead of two capped branches merged. Client `listInboxTasksPage` / `listApprovalHistoryTasksPage` (`MemberTaskPage`); `InboxView` pages all three tabs on the server, reads history only once its tab is opened, moves to the last page when the chosen one has emptied, and its badges count every page; `inboxTasks` and `inboxTaskCount` asked in one request share a single read of the open tasks. **Breaking:** the admin-only `cachedMembers` query is removed (it had no caller), and with it the GraphQL type `MemberMetadataCache`; `IdentityService.listCachedMembers` stays | `v0.22.0` |
| Host integration round (ADR 27). Key points; details are in the sections named: instance lifecycle events written to the `approval_instance_events` outbox (see "Instance lifecycle events"); pre-decision host guard `BPM_INSTANCE_GUARD` for SUBMIT, RESUBMIT and DECIDE, refusing with `HOST_RULE` and failing closed on timeout (see "Pre-decision guard"); template `key`, `hostManaged` and the `HOST_ONLY` launch mode (see "Template key", "Host-managed templates and forms", "Host-only launch mode"); `templateIds` / `templateKey` filters on the inbox and history lists and `templateKey` on the instance list; the service-only `initiatorCustomFields` on `submitApprovalInstance`; the `expressionMissingFormFieldsAsNull` runtime option (default `false`); approver fill relaxed (ADR 27 §4): a required boolean may be `fill: 'REQUIRED'`, a data-source field can be filled (an approver-filled value the provider no longer offers answers 400 `formDataErrors` with `VALUE_NOT_RESOLVED`), and a table can be filled per column; a data-source field may carry a `defaultValue` when no binding depends on other fields (ADR 27 §8); migration `HostIntegrationRound0000000032000`. **Breaking:** `approverFilledRequiredBoolean` is removed from `FieldAccessIssueCode` and `WORKFLOW_LINT_MESSAGES`. | `v0.23.0` |
| Manager chain continues an earlier chain, or skips when its start already qualifies: `ORG_MANAGER_CHAIN` takes a new start type, `startFrom: { type: 'CHAIN_CONTINUATION', nodeId }`, and one optional boolean, `skipWhenStartReached`. A continuation climbs from the earlier stage's (S's) start and signs only managers above the position level S actually got a signature from (`T`: the highest level, on the day each person approved, of the people who really approved S's latest batch, delegates and transfer receivers included, SLA auto-approvals and ad-hoc tasks not counted; `null` when S's latest round was itself skipped for `skippedByManagerChainReached`, or nobody counts), walking past managers at or below `T`; when `T` already reaches this stage's `minPositionLevel` the whole stage is skipped. `skipWhenStartReached: true` skips the stage when the start person's own highest position level already reaches `minPositionLevel` (a start with no level, or no start, does not skip). A skip creates no task and advances the token like `SKIP_NODE`; the new `TOKEN_ADVANCED` payload is `{ skippedByManagerChainReached: true, tokenId }`, used by both settings and never carrying `skippedByInitiatorExclusion` or `skippedByNodeActorExclusion`. Publish and `readOrgManagerChainIssue` refuse a continuation together with `skipWhenStartReached: true`, either setting on a notify node's chain, and a missing `nodeId`; `readChainContinuationSourceIssues` checks S (exists, is a `userTask` with an `ORG_MANAGER_CHAIN`, is not itself a continuation, starts at the initiator or a prior stage's approver and not a form field, lies on every path to this node and upstream of it, is not skipped by `entryCondition` / `SKIP_NODE` / `skipNodeByNodeActors`; an S with `skipWhenStartReached` or an SLA auto-approval is accepted), this node's `minPositionLevel` must be higher than S's, and neither `excludeInitiator.whenEmpty` nor `excludeNodeActors.whenEmpty` may be `INITIATOR_MANAGER` on a continuation. A stage that can be skipped this way (`canUserTaskBeSkippedByManagerChain`) may not have approver-fillable fields. **Compatibility:** an engine that has `startFrom` but not `CHAIN_CONTINUATION` refuses a continuation by name; an engine that does not know `skipWhenStartReached` ignores it silently and runs the stage as before, so upgrade the engine before publishing a template that uses it. The engine takes the continuation and the skip only when task creation works out their context first; any other path into the chain (a notify node's recipients, a direct `resolveApproverResolver` call) refuses with `ConflictException` instead of reading them as an ordinary chain. Five exported unions gain a member: `NodeActorSourceSkipReason` gains `'managerChainReached'` (so a stage that can be skipped this way cannot be a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` / `excludeNodeActors` / `startFrom: NODE_ACTOR` source), `OrgManagerChainStart` gains the `CHAIN_CONTINUATION` start, `OrgManagerChainPlaceholder['startFrom']` gains its continuation form, `UserTaskFillConflict` gains `'managerChainReached'` and `FieldAccessIssueCode` gains `'fieldAccessManagerChainReached'`; **a downstream exhaustive use of any of them (a `Record<…>` keyed by the union, or an if-chain whose `else` branch assumes the older members) no longer compiles until it handles the new member.** In the AI toolset, `set_user_task_approver` keeps the node's `skipWhenStartReached` like `startFrom` and `startPositionLevel` when the call leaves the key out (`false` or `null` clears it), except when the two really conflict: a call that writes a continuation start does not inherit the old flag, and a call that writes `skipWhenStartReached: true` over a continuation does not inherit the old start (the chain starts at the initiator again). The designer's 從誰的主管開始 gains 接續前面某一段主管鏈 and a toggle 起點本人已達簽到職等時略過此關, which exclude each other. Dry-run placeholder: `orgManagerChain:<min>:<startLevel>:continue:<nodeId>` for a continuation, and the kind `orgManagerChainSkipReached` (other parts unchanged) for `skipWhenStartReached`; a chain using neither writes the same placeholder as before, and an older parser returns `null` for the new forms. Without the new settings, behaviour, error wording, placeholders and toolset output are unchanged, and the engine reads the instance's workflow snapshot | `v0.24.0` |
| Stuck approval instances: a decision or resubmission that could not move the instance on leaves an `ADVANCE_FAILED` activity record (`ActivityLogEventTypeEnum.ADVANCE_FAILED`; only an `HttpException` below 500 is recorded). Administrator-only `stuckApprovalInstances(page, pageSize)` — always paged, default page 1 of 20, at most 100 — and `stuckApprovalInstanceCount` (`WorkflowEngineService.listStuckApprovalInstances` with `ListStuckApprovalInstancesOptions`, `WorkflowEngineService.countStuckApprovalInstances`, `StuckApprovalInstanceRecord`, `StuckApprovalInstanceObject` / GraphQL `StuckApprovalInstance`, `StuckApprovalInstanceKindEnum` / GraphQL `StuckApprovalInstanceKind`) and `adminCancelApprovalInstance` (`WorkflowEngineService.adminCancelApprovalInstance`, `AdminCancelApprovalInstanceCommand`): the `INSTANCE_CANCELLED` payload carries `cancelledByAdministrator: true` and the initiator is sent an in-app notification whose payload `type` is `INSTANCE_CANCELLED_BY_ADMINISTRATOR`, written after the cancellation commits (a failure to write it is logged and does not undo the cancellation; `NotificationService.createAdhocWorkflowNotifications` now takes `manager` as optional for this). Client `listStuckApprovalInstancesPage` / `adminCancelApprovalInstance` (`StuckApprovalInstancesPage`, `StuckApprovalInstanceRecord`, `StuckApprovalInstanceKind`); React `AdminStuckInstancesView`, `StuckInstanceCancelModal`, route `adminStuckInstances`, subpaths `views/admin/stuck-instances` / `pages/admin/stuck-instances`. The list is paged and counted in the database, served by migration `ActivityLogAdvanceFailedIndex0000000033000` | `v0.24.0` |
| Pass-through exclusive gateways (`isPassThroughExclusiveGateway`). **Behaviour change:** `readWorkflowDefinitionIssue` no longer asks an exclusive gateway whose `direction` is not `'split'` and that has exactly one outgoing edge — the default, or one without condition fields — for a condition or a default path; every other shape is checked as before. The template designer no longer asks such a gateway for a condition either; it never required a default path. | `v0.25.0` |
| Stage listed in `excludeNodeActors` may be skipped, when the host opts in: with `BPMRootModule` `excludeNodeActorsAllowSkippableStages: true`, publish no longer refuses a listed stage with an entry condition, `excludeInitiator` / `excludeNodeActors` `SKIP_NODE`, an SLA auto-approval or a manager chain that skips when its start already qualifies; it keeps the position rules (on every path to the node, upstream, not the node itself, exists, a user task). The engine reads what each listed stage did the last time the case reached it: a stage whose last pass was a skip (an entry condition that was false, or any of the ways the engine skips a node) excludes nobody, even if an earlier round of it was signed, the same way a skipped manager-chain stage is read; otherwise the newest batch counts as before. "Last time" is not "this round": a return to a stage between the listed one and the node, or a resubmission `FROM_RETURN_POINT`, does not run the listed stage again and its last result stands. A `NODE_ACTOR` / `NODE_ACTOR_MANAGER` / `startFrom: NODE_ACTOR` source still has to be a stage that always has a signer, so `readNodeActorSourceSkipReasons` and `NodeActorSourceSkipReason` are unchanged. The designer's 不可與前關同一人 picker and the AI tool `set_user_task_exclude_node_actors` follow. Off by default, so upgrading changes nothing: a host that leaves the option unset publishes exactly what it did before. With it on, publish only widens, and no earlier version released the looser check. **Opt-in at the function and at the host:** `readExcludeNodeActorsIssues` takes a new optional fourth argument `ExcludeNodeActorsIssueOptions`; only `allowSkippableStages: true` applies the looser check, and a call without it keeps refusing skippable stages exactly as before. The publish lint passes `true` only when the host sets the new `BPMRootModule` option `excludeNodeActorsAllowSkippableStages: true`. Turning it on loosens separation of duties: whoever signed a listed stage in an earlier round may sign the excluding stage in a round where that stage was skipped. The designer and the compose wizard take the matching prop `excludeNodeActorsAllowSkippableStages` on `TemplateDesignerView` / `TemplateComposeWizardView` (the designer and compose page shims read `BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES=true`); with it the picker offers skippable stages and shows the looser hints `EXCLUDE_NODE_ACTORS_SKIPPABLE_STAGE_HINT` / `NO_EXCLUDABLE_SKIPPABLE_STAGE_HINT`. Set both sides together: there is no automatic sync, and a mismatch only shows as a publish error or as a stage the picker does not offer. **Compatibility:** an older `@rytass/bpm-core-nestjs-module` calls `readExcludeNodeActorsIssues` with three arguments, so even when the package manager resolves it to the new `@rytass/bpm-core-shared` (its range is `^0.24.1`), its publish check stays strict and never lets through a template its engine would mis-read. Do not set the client env in front of an API host that predates the option: its publish refuses the stages the picker offers. New exports: `ExcludeNodeActorsIssueOptions`, `BPMRootRuntimeOptions.excludeNodeActorsAllowSkippableStages`, `TemplateDesignerViewProps.excludeNodeActorsAllowSkippableStages`, `TemplateComposeWizardViewProps.excludeNodeActorsAllowSkippableStages` | `v0.25.0` |
| Signer recall: with `signerRecallEnabled` on, a signer takes back an approval the next stage has not acted on. This change set adds the refusal codes (`SIGNER_RECALL_ERROR_CODES`, `SignerRecallErrorCode`), the `signerRecallEnabled` runtime option, the `TASK_RECALLED` activity event type, `WorkflowEngineService.readRecallableTaskId`, which answers which task a member could take back right now, and `WorkflowEngineService.recallTaskApproval` (input `RecallTaskApprovalCommand`), which takes the approval back: the next stage's task is cancelled and the signer gets a new task of their own on a new token. A refused recall is a `ConflictException` whose body is `{ code, error: 'Conflict', message, statusCode: 409 }`. Mails and webhooks already sent are not called back, and the only instance event is `NODE_ACTIVATED`; the rule that decides whether a recall is allowed is internal to the engine. Over GraphQL and the client: the `recallTaskApproval(input: RecallTaskApprovalInput!)` mutation (the signed-in member is always the one recalling; the description lists every refusal code) and the `recallableTaskId(instanceId)` query, with `RecallTaskApprovalInput` and the client functions `recallTaskApproval` and `readRecallableTaskId`. In `@rytass/bpm-core-react`, the instance detail page shows a 「取回重辦」 header button while `readRecallableTaskId` returns a task, opens a confirmation window that calls `recallTaskApproval` and shows a Chinese sentence per refusal code (never the server's English `message`), and lists `TASK_RECALLED` in the timeline as 「簽核者取回重辦」 with the reason under 「取回原因」; no new react export | `v0.25.3` |
| Initiator recall: off unless both the host sets `BPMRootRuntimeOptions.initiatorRecallEnabled: true` (default `false`, like `signerRecallEnabled`) and a template opts in with `WorkflowDefinition.allowInitiatorRecall: true` (absent or `false` means off; `lintWorkflowDefinition` refuses a non-boolean with `workflow.allowInitiatorRecall must be a boolean`; read from the case's own snapshot, so cases started on an earlier version keep that version's answer). The initiator of a `RUNNING` case takes it back while nobody has acted on it since the latest `INSTANCE_STARTED` / `INSTANCE_RESUBMITTED` (no `TASK_DECIDED`, the engine's timeout approval included, and no `ADHOC_DIRECTIVE_CREATED`; opening a task does not count): open tasks are cancelled, their notifications superseded, route-steering ad-hoc directives dropped, and the case becomes `RETURNED` with an `ACTIVE` token on its start event, so the usual `resubmitApprovalInstance` sends it again from the beginning (a recall newer than the latest `INSTANCE_RETURNED` makes the resubmit `RESTART`, whatever that return's `resubmitStrategy` was). Adds mutation `recallApprovalInstance(input: RecallApprovalInstanceInput { instanceId, comment? })` and query `canRecallApprovalInstance(instanceId): Boolean!` (both for the signed-in member, `@BPMAuthenticated`), `WorkflowEngineService.recallApprovalInstance` / `canRecallApprovalInstance`, refusal codes `INITIATOR_RECALL_ERROR_CODES` (`NOT_THE_INITIATOR`, `DISABLED` — also for an end user's recall through GraphQL on a `HOST_ONLY` version, which only the host may resubmit — `INSTANCE_NOT_RUNNING`, `TEMPLATE_DEACTIVATED` — the template was deleted or deactivated, so a recalled case could not be resubmitted — and `ALREADY_ACTED`) / `InitiatorRecallErrorCode` (409 body `{ code, error, message, statusCode }`), activity event `INSTANCE_RECALLED` (payload `{ cancelledTaskIds, comment }`), instance event `INSTANCE_RECALLED` (`{ actorMemberId }`), client `recallApprovalInstance` / `readCanRecallApprovalInstance`, a 收回修改 button and `InitiatorRecallModal` on the instance page, and a 申請人收回 switch on the designer's 基本設定 tab. Hosts that map activity or instance events should treat `INSTANCE_RECALLED` like a return to the initiator; it is never sent as `INSTANCE_RETURNED` | 0.28.5 |
| Fill count counts required fields only (#177): the instance tasks table's 補填 badge and the form section's fill notice count only the fields the approver must fill — granted whole at `REQUIRED`, or a table with a `REQUIRED` column — instead of every fillable field; optional fields and edit-only tables no longer inflate 需補填 N 欄. A node whose fields are all optional shows a grey 選填 N 欄 badge and, instead of the info notice, a neutral caption 本關有 N 個選填欄位，可視需要填寫. New optional `InstanceFormSectionFill.requiredFieldCount` (omitted: the notice counts `fieldCount` as before); `InstanceDetailView` passes it | `v0.25.5` |
| Ad-hoc target lookup by org unit or position: the signer who holds an open turn on a task that allows added signers can expand an org unit (optionally with its sub-units) or a position into the members it holds today, then add them one by one. Server: query `adhocTargetCandidates(taskId, orgUnitId?, positionId?, includeDescendants?)` returning `AdhocTargetCandidateListObject` (GraphQL `AdhocTargetCandidateList`: `members`, `truncated`, `limit`) of `AdhocTargetCandidateObject` (GraphQL `AdhocTargetCandidate`: `memberId`, `name`, `orgUnitName`, `positionName`; no email or custom fields), with `WorkflowEngineService.assertAdhocTargetLookupAllowed` (who may look up: the assignee or a PENDING/CLAIMED candidate of an open task, or a BPM administrator; read without the instance lock; 404 for an unknown task, 403 for every other refusal, including a case that is not RUNNING or a node without `allowAddSigner`), `assertAdhocTargetLookupArguments` (exactly one of `orgUnitId` and `positionId`, both uuids, `includeDescendants` only with `orgUnitId`; otherwise 400), `listAdhocTargetMembers` / `AdhocTargetMemberRecord` (one row per member, the membership that comes first wins; the unit and position are those of that membership; empty for a retired or unknown unit or an unknown position) and `ADHOC_TARGET_CANDIDATE_LIMIT` (200). The query leaves out the caller, members the host member resolver does not know, members `resolveInactive` reports as deactivated and members the new optional `resolveSelectable` does not offer; above the limit it answers `members: []` with `truncated: true` without asking the host for names. It answers 503 (`member directory is not available`) when the engine is wired without the identity module. Host contract: the optional `BPMMemberResolver.resolveSelectable(memberIds)` (the ids the member picker may offer, the exclusion rule the host applies inside `search`; not cached; when absent nobody is filtered, and so a deactivated or deliberately hidden member is listed when the host implements neither `resolveInactive` nor `resolveSelectable`), `BPMMemberBaseDirectory.resolveSelectableMembers`, which `BPMMemberBaseResolverAdapter` turns into `resolveSelectable` only when the directory has it, and `IdentityService.resolveSelectableMemberIds` (not exported; hands the ids back untouched when the host has no `resolveSelectable`, and never calls the host with an empty list). The lookup never lists the caller, while the name search of the add-signer dialog still can. Several people added to one ad-hoc task must all approve (`PARALLEL_ALL`). The position picker's options come from the query `adhocTargetPositionOptions(taskId, searchText?, limit?)` returning `[AdhocTargetPositionOptionObject]` (GraphQL `AdhocTargetPositionOption`: `id`, `code`, `name`; no level or metadata), behind the same `assertAdhocTargetLookupAllowed` as the lookup (a non-uuid `taskId` is a 400 first) and served by `WorkflowEngineService.listAdhocTargetPositionOptions({ searchText?, limit? })` / `AdhocTargetPositionOptionRecord`: only positions somebody holds today (the same `readActiveMemberships` rule as `listAdhocTargetMembers`), `searchText` matches the code or name case-insensitively with `%`, `_` and `\` taken literally, ordered level high to low then code, `limit` 20 by default and at most 50, no lock. A listed position can still add nobody, because its only holder may be the caller or deactivated; and a host that binds few members to positions will list few positions. Client: `listAdhocTargetCandidates({ taskId, orgUnitId?, positionId?, includeDescendants? })` with `AdhocTargetCandidateListRecord` / `AdhocTargetCandidateRecord`, and `searchAdhocTargetPositionOptions({ taskId, searchText, limit? })` with `AdhocTargetPositionOptionRecord`. React: the countersign and pre-approval dialogs of `InstanceTasksSection` gain a 「查詢方式」 select (「姓名或信箱」, the default and unchanged, 「依部門」 and 「依職位」); the org unit mode adds a unit picker, a 「含下層部門」 checkbox and a 「加入這個部門的人」 button; the position mode adds a position picker (options from `searchAdhocTargetPositionOptions` with the current task) and a 「加入這個職位的人」 button that calls `listAdhocTargetCandidates({ taskId, positionId })` without `includeDescendants`; the lookup mode is not offered for the two notification modes | `v0.25.6` |
| Compose wizard removed (**BREAKING**): `@rytass/bpm-core-react/views/templates/compose` is no longer exported (`TemplateComposeWizardView`, `TemplateComposeWizardViewProps`, `useTemplateComposeWizard`, `TemplateComposeWizard`, `ComposeWizardStep`, `ComposePublishPhase`, `EMPTY_COMPOSE_FORM_SCHEMA`, `EMPTY_COMPOSE_FORM_UI_SCHEMA`). Templates are created from the template list: 建立模板 opens a modal (name, category, blank or copy of an existing template) that calls `composeApprovalTemplateWithForm` with `publish: false` and opens the designer on the new draft. `pages/templates/compose` stays as a redirect to `/templates?create=1`, and `BPMRoutes.templateCompose` is deprecated and now defaults to `/templates?create=1`, so hosts that mount the old page or override the routes keep building and old links keep working. A host that rendered `TemplateComposeWizardView` itself must drop it and link to the template list with `?create=1` instead. New export: `CREATE_TEMPLATE_QUERY_PARAM` from `views/templates` | `v0.26.0` |
| Unpublished changes on the template list: `ApprovalTemplateEntity.hasDraftVersion` (GraphQL `ApprovalTemplate.hasDraftVersion: Boolean!`, a read-only TypeORM `@VirtualColumn` computed by a sub-select on `approval_template_versions` whenever the entity is loaded; not set on an entity that was just saved and not reloaded) and `ApprovalTemplateListStatusEnum.UNPUBLISHED_CHANGES` (published and also has a draft; `PUBLISHED` still lists every published template). Client: `ApprovalTemplateListStatus` gains `'UNPUBLISHED_CHANGES'`, and `listApprovalTemplatesPage` returns `ApprovalTemplateListRecord` (new, `ApprovalTemplateRecord` + `hasDraftVersion`). React: the template list gets a 有未發布變更 status tab and badge | `v0.26.0` |
| Template workspace (**BREAKING** for the designer page's look, not its props): `TemplateDesignerView` without `embedded` now lays the template out in five tabs (基本設定, 申請表單, 簽核流程, 欄位權限, 檢查與發布) selected by `?tab=` (default `flow`; a template never published with nothing drawn yet opens on 基本設定, and its initiator policy starts at 所有人). The 綁定表單版本 picker and the 編輯表單 drawer are gone: the 申請表單 tab edits the template's own form inline and saves it with the draft (an expression that still reads a removed field blocks the save). The page's AI 助理 (when `showAiAssistant` and `aiAssistantAvailable`) is now a float / pinned / full panel that works across all five tabs: it sees the current tab, selection and issues, edits the form, the flow and the template info, switches to the tab it changed, lists each turn's steps and changes with 復原這次變更 and 試跑, outlines the canvas nodes its latest turn changed (tagged AI), offers one 建議下一步 card when the reply ends with a `下一步：…｜…` line, asks on screen before deleting a field still in use, and keeps the conversation history per member and template (`saveBPMAiConversation`; needs migration `0000000034000`). ⌘J / Ctrl+J toggles it. The 檢查與發布 tab lists every issue by tab with 前往 (things not filled in yet — name, a form field, an approval step — count in grey on the tabs and turn red only once 發布 is pressed; 發布 then opens this tab instead of being disabled), the changes against the published version and the dry run; publish also needs at least one form field and one approval (`userTask`) step. 版本紀錄 compares any version with the draft and can load it in place of the draft. 基本設定 edits name, category and description through the new client `updateApprovalTemplate`. Client: `TemplateDesignerRecord.formVersionIndex` / `FormVersionIndexEntry` (every form version, drafts included). | `v0.26.0` |
| Template-workspace AI assistant conversations, stored per member: GraphQL `BPMAiConversation` (`BPMAiConversationEntity`, table `bpm_ai_conversations`: `id`, `templateId`, `memberId`, `title` (200), `messagesJson` (opaque JSON text, at most 2 MiB, must parse), `changeCount`, `createdAt`, `updatedAt`), queries `bpmAiConversations(templateId, search?)` (newest `updatedAt` first, own rows only, `search` matches title or messagesJson, `messagesJson` not selected) and `bpmAiConversation(id)`, mutations `saveBPMAiConversation(id?, templateId, title, messagesJson, changeCount)`, `renameBPMAiConversation(id, title)` and `deleteBPMAiConversation(id)`; another member's row answers not found. `BPMAiConversationModule` / `BPMAiConversationService` are wired into `BPMRootModule`; migration `AiConversations0000000034000`. Client: new subpath `@rytass/bpm-core-client/ai-conversation` and `updateApprovalTemplate({ id, name, description, categoryId })` in the template subpath | `v0.26.0` |
| Template list redesign: GraphQL `ApprovalTemplate` gains `updatedByMemberId: String` (column `approval_templates.updated_by_member_id`, migration `TemplateUpdatedBy0000000035000`; written on create, `updateApprovalTemplate`, draft save and publish with the current member), and the read-only `currentVersionNumber: Int` / `currentVersionPublishedAt: DateTime` (sub-selects on the current version, like `hasDraftVersion`, so a list needs no per-row lookup). `TemplateService.updateApprovalTemplate(input, updatedByMemberId?)` and `updateApprovalTemplateDraft(input, manager?, updatedByMemberId?)` take the editing member. Client: `ApprovalTemplateListRecord` gains `currentVersionNumber`, `currentVersionPublishedAt`, `updatedByMemberId`. `TemplatesView` (single status badge incl. 已停用 tab, 編輯 + ⋯ menu, 管理分類 button, 查詢／重設 filter, `共 N 筆`); `CreateTemplateModal` takes optional `initialSource` and defaults the category to the first one | `v0.26.0` |
| Form assistant toolset in `@rytass/bpm-core-shared`: new subpaths `form-command` (`applyFormCommand`, `FormCommand`, `FormDesignerState`, …), `form-references` (`readFormFieldReferences`, …) and `form-toolset` (`FORM_TOOLSET`, `executeFormTool`, `readFormSnapshot`, …), all re-exported from the root; no change to existing exports | `v0.26.0` |
| Template workspace AI assistant, UX pass: new optional prop `TemplateDesignerViewProps.assistantLinks` (`readonly { href: string; label: string }[]`, default none): host pages the assistant may offer as 前往 buttons when it declines a request that belongs elsewhere; the designer page shim passes 簽核中心 (`/inbox`) and 模板列表 (`/templates`), and the labels reach the model as `links` in the screen context. Two read-only workspace tools, `list_published_templates` and `read_published_template`, let the assistant read other templates' published structure for reference (suggestions from them go through the plan card). Confirmation cards colour their button by intent (delete red, apply primary). No new export from a package entry point | `v0.26.0` |
| Copy an earlier case into a new one (複製再發起), frontend only: the instance detail page shows the applicant a 「複製再發起」 button on their own case, in any state, while its template can still be launched (`readLaunchContext` succeeds; a failed read only hides the button). It opens the launch page with `?copyFrom=<instanceId>`; nothing is created until the applicant submits. `BPMRoutes` gains the optional `caseCopy?({ instanceId, templateId }): string`: routes without it show no button, and the default appends `copyFrom` to the same object's `caseNew(templateId)`, so a host that spreads `createDefaultBPMRoutes()` and overrides `caseNew` keeps its prefix; called detached from a routes object (a host that wraps every entry in its own function) it builds on the default `caseNew` and the wrapper adds its prefix. `InstanceNewViewProps` gains `copyFromInstanceId?: string \| null`, which the `pages/instances/new` shim reads from `?copyFrom=`. The new case uses the version published now: values are matched by `fieldKey` and copied only when the type and the single / multiple shape are unchanged; static options no longer offered are dropped; table cells are matched by column key the same way, a cell left blank stays blank and only a column the source did not have takes its default. Never copied: attachments; fields or table columns an approver fills in either the source case's `workflowSnapshot` or the version published now; `readonly` / `hidden` fields; fields the source case did not show (`visibleWhen`, judged on its data); and data-source values with a `FIELD` binding to a `readonly` or `hidden` field. A notice names the case copied from, the attachments to upload again, the fields to fill in again and the fields that had a value and are no longer in the form. Data-source values are resolved against their source again before they can be submitted (the server re-resolves them on submit as before). A case that cannot be read, is not the member's own or belongs to another template leaves a blank form with a one-line notice. No server or client-package change | `v0.31.0` |
| Form layout on narrow and partial-width fields (visible to end users, no API change): `FormRendererView` measures its own width and, below 600px, stacks every field into one column with the label above the input, whatever `ui:columnSpan` says. At full width, a field spanning a third or a half of the row (`ui:columnSpan` 4 or 6) puts its label above the input instead of beside it; full-width fields keep the side label. Hosts that render forms in a narrow drawer or on mobile get the one-column layout without a prop. The form designer (`FormBuilderView`) shows where a dragged field will land on the grid canvas, its canvas spans the width of the 設計 / 預覽 bar, and its field library buttons are left-aligned | `v0.26.0` |
| Template workspace layout pass (visible in the designer page, no API change): the header keeps one primary action, 發布 vN, plus 版本紀錄; 試跑 moved entirely into the 檢查與發布 tab, which no longer has a publish button of its own (its right column keeps the version changes, the release note and the notice). With `showAiAssistant`, AI 助理 is a Mezzanine `FloatingButton` at the bottom right of the viewport, hidden while its panel is open, instead of a header button. 檢查與發布 lists a passing tab by name with a green dot only (no 通過 text) in a narrower column; 欄位權限 aligns with its tab heading; 基本設定's selection cards no longer overlap. Host end-to-end tests that clicked the header 試跑 should open the 檢查與發布 tab instead | `v0.26.0` |
| Approver-filled attachments and post-close supplements, backend (ADR 29): a node may let its approver fill a `file_upload` field (`approverFilledFieldFileUpload` is no longer emitted; the union member and `WORKFLOW_LINT_MESSAGES` builder stay, `@deprecated`), `decideTask` binds the filled files in the decision transaction (uploader must be the decider, `taskId` recorded, removed files released, `maxFiles` enforced), `AttachmentService.bindFormDataAttachmentsToInstance` / `releaseUnreferencedFormAttachments` take optional `fieldKeys` (and `uploaderMemberIds`, `taskId` for the bind). `WorkflowDefinition.supplementAttachments` (`WorkflowSupplementAttachmentsPolicy`), mutation `supplementInstanceAttachment(input)`, `ApprovalInstance.viewerCanSupplementAttachments`, `Attachment.source` / `note`, `AttachmentSource` enum, event `ATTACHMENT_SUPPLEMENTED`, migration `AttachmentSource0000000037000` | 0.27.1 |
| Approver-filled attachments and post-close supplements, frontend (ADR 29): client `AttachmentRecord` adds optional `source` (`AttachmentSource`: `'FORM' \| 'SUPPLEMENT'`; absent reads as `FORM`) and `note`, `supplementInstanceAttachment({ file, instanceId, note? })` (base64 and SHA-256 like `uploadAttachment`; a blank note is sent as `null`), `ApprovalInstanceRecord.viewerCanSupplementAttachments` (selected only by `readApprovalInstance`), and `uploadAttachment` takes optional `instanceId` / `taskId` (default `null`); the server answers 403 unless the uploader can read that case and the task belongs to it. `InstanceFormSection` now passes `onUploadAttachment` to a fill node's form, `InstanceDetailView` uploads an approver's file unbound and `decideTask` binds it, the approve dialog (`readFillSummary`'s new optional sixth argument `attachmentNames`) lists the file names, and approving waits for unsettled uploads. `InstanceAttachmentsSection` groups attachments into 表單附件 and 補充附件 (supplementer, time, note) and, with the new optional props `canSupplement`, `instanceId`, `memberProfilesById`, `onSupplemented`, shows a 補充附件 button that opens an upload window (file up to 10 MB plus a note of at most 2000 characters). The designer's 基本設定 tab has a 結案後補件 section (applicant switch, approvers switch, position multi-select) that writes `WorkflowDefinition.supplementAttachments`; a policy with nothing enabled is not stored. The field access matrix no longer labels `file_upload` fill cells as blocked | 0.27.1 |
| Streaming attachment upload, backend (ADR 31): `BPMRootAttachmentOptions.attachmentUploadMaxBytes` (a `BPMRootRuntimeOptions` field, so it may come from `useFactory`; default 10 MiB, anything but a positive safe integer falls back to it; resolved as `BPMResolvedAttachmentOptions.uploadMaxBytes`, default in `DEFAULT_BPM_ATTACHMENT_OPTIONS`). Two REST endpoints on the attachment controller, `POST <attachmentRoutePrefix>/upload` and `POST <attachmentRoutePrefix>/supplement` (`@BPMAuthenticated()`; the body is the file's raw bytes as `application/octet-stream`, the other fields travel in the `X-BPM-Attachment` header as base64url JSON; 201 with the attachment as JSON), backed by the new `AttachmentService.uploadAttachmentFromStream` and `supplementInstanceAttachmentFromStream`. A middleware bound to those two routes bounds what a refused body may still cost: the rest is drained up to `attachmentUploadMaxBytes` + 1 MiB and 60 seconds, then the socket is destroyed. The two GraphQL base64 mutations are unchanged. **Upgrading opens both endpoints on every host** (login required, same case permissions as the GraphQL mutations). A host body parser must not read these two paths (see `docs/10-bpm-embedding-auth.md`). **Behavior change:** for HTTP handlers the auth context is now read and written on `request.bpmAuthContext` (GraphQL is unchanged), and `listBPMResolverHandlers()`, `applyBPMResolverMetadata` and so the host's `resolverMetadataFactory` now also receive REST handlers (any method carrying a Nest route decorator and a BPM access level): `BPMResolverHandlerDescriptor.methodName` is a GraphQL field name or a REST handler name, here `uploadAttachmentFile` and `supplementAttachmentFile`. A host that builds a permission map from those descriptors must cover both names or its guard denies them. No migration | `v0.30.0` |
| Streaming attachment upload, frontend (ADR 31): `BPMClientConfig.attachmentUploadBaseUrl` and `attachmentUploadMaxBytes`. With the base URL set (off by default: the host confirms its proxy forwards and streams that path), `uploadAttachment` and `supplementInstanceAttachment` keep their signatures but post the file's raw bytes to `${attachmentUploadBaseUrl}/upload` and `/supplement` (no base64, and no SHA-256 computed in the browser: the server hashes and compares the size) and reject with `BPMAttachmentUploadError`; without it they send GraphQL base64 exactly as before. New exports `readAttachmentUploadBaseUrl()` (package root), `readAttachmentUploadMaxBytes()` (package root and `@rytass/bpm-core-client/workflow`), `BPMAttachmentUploadError`, `BPMAttachmentUploadErrorCode`, `formatAttachmentSizeLimit`, `formatAttachmentTooLargeMessage` (`workflow`). `SupplementAttachmentModal` in `@rytass/bpm-core-react` takes its size limit from `readAttachmentUploadMaxBytes()` instead of a fixed 10 MB (no check when it is `null`) and its picker label follows; no new react export | `v0.30.0` |
| Organization write hook (opt-in): `BPMRootRuntimeOptions.organizationWriteHook?: BPMOrganizationWriteHook`, called inside the transaction of each of the 13 `OrganizationService` writes, which take a new optional last argument `{ authContext }` (`OrganizationWriteOptions`; `deleteOrgUnit` takes it in `DeleteOrgUnitOptions`). **Behavior change for every host:** all 13 writes now run in one transaction, so a `createMembership` / `updateMembership` with `isPrimary` that fails to save no longer leaves the previous primary membership cleared. The writes that decide a member's primary membership, `deleteOrgUnit` moving members included, run one at a time per member (a PostgreSQL advisory lock), so a member never ends up with two current ones. `deletePosition` and the membership / manager rule writes that name a position now lock its row, so deleting a position while someone is assigned to it no longer leaves a row pointing at a missing position: whichever comes second is refused. Publishing a template and recording an ad-hoc directive lock the positions they name too. A position code taken meanwhile by another request answers 400 instead of a database error. Org units are locked the same way by `deleteOrgUnit` and by the writes that put a member or a manager rule under one, and the four org unit writes run one at a time (a PostgreSQL advisory lock), so a unit is never given a path its parent no longer has. Updates read the row again under the lock and keep what another request changed on fields the input leaves out; `updateMembership` / `updateManagerResolution` answer 409 when the row was moved to another unit, position or scope meanwhile, also when the one it left was then deleted. A host that wraps several writes in a transaction of its own should do the org unit writes first, since every other org unit write waits until that transaction ends. GraphQL schema unchanged, no migration | `v0.31.0` |
| Publishing a template draft that binds a draft form version (the designer's autosave binds one, and so does compose with `publish: false`) now publishes that form version in the same transaction, instead of answering 400 `Approval template can only bind a published form definition version`. An archived form version is still refused, now with `… a published or draft form definition version` | 0.27.1 |
| Read-all narrowed per template (`BPMWorkflowReadPolicy`, runtime option `workflowReadPolicy`): a host names the templates whose cases a reader's read-all role or permission does not open. Read-all is exactly: role `BPM_ADMIN`, or permission `bpm:*`, `bpm.workflow.read_all`, `bpm:workflow:read_all` or `workflow.read_all`; the admin guard strings `bpm:admin`, `bpm.admin` and `bpm:admin:*` are not read-all. On those templates the reader is held to participation like any member: `approvalInstance` and every read that opens a case (including `signatures` and `verifySignatureChain`) first answer 404 unless they take part, and `approvalInstances` / `approvalInstanceCount` / `approvalInstancePageInfo` / the dashboard summary drop the cases they do not take part in. `adminCancelApprovalInstance` (service: new optional second argument `scope`; the mutation passes the signed-in member's) hands the case back whole, so it asks the policy directly, without checking read-all: it refuses as not found only a case of a template the policy names where the administrator takes no part (an administrator holding `bpm:admin` without read-all is not refused elsewhere, and a policy that answers `[]` refuses nothing; when the policy fails, the cancel answers 503 even for an administrator who takes part, since it is a write). Every other read asks only for a reader with read-all, once per service read (once for a whole `approvalInstancesByIds` list), so one GraphQL request can ask several times (a case page reads the instance, its tasks, tokens and activity); the engine does not cache the answer, so cache per request on the host if it is costly. It fails closed: a throw (an `HttpException` too), no answer within `workflowReadPolicyTimeoutMs` (default 5000), or an answer that is not an array of strings answers 503 `BPM_WORKFLOW_READ_POLICY_FAILED` / `BPM_WORKFLOW_READ_POLICY_TIMEOUT` and the read never falls back to showing the case to a reader who takes no part in it (the single-case read still opens a case for a participant when the policy fails, since the policy only narrows read-all; `approvalInstancesByIds` does the same when the reader takes part in every case asked for and answers 503 otherwise; the lists answer 503); the cause is logged, not returned. A value that is not a uuid is ignored (and logged); ids compare case-insensitively. When no policy is bound nothing changes. Not covered: attachment downloads never relied on read-all; administrator maintenance lists (open tasks, stuck instances, instance events) still show titles and ids, so keep hidden content out of such a template's case title, and `stuckApprovalInstances` still lists a case of an excluded template while cancelling it from there answers 404 for an administrator who takes no part; `workflowWebhookDeliveries` (its `lastErrorDetail` can echo the receiver's response); and a seat an administrator can give themselves (reassigning a task to themselves, or `createDelegationRule` for any member, makes them a participant) | 0.28.0 |
| **Behavior change:** the GraphQL queries `signatures(instanceId)` and `verifySignatureChain(instanceId)` now apply the case read rule of `approvalInstance` before they answer: a signed-in member who takes no part in the case, and has no read-all role or permission, gets 404 (as does a case that does not exist, where `signatures` used to answer `[]`). Before, any signed-in member could read the signatures of any case, and `signedPayloadJson` carries each approver's comment. A bound `workflowReadPolicy` narrows read-all here as well. `SignatureQueries` reaches the engine through `ModuleRef` (`BPM_WORKFLOW_ENGINE_SERVICE`, `strict: false`), because `WorkflowEngineModule` imports `SignatureModule`; with no engine registered the queries throw and serve nothing. No export changes | 0.28.0 |
| Return to the last approved stage (opt-in, default off): `ReturnBehavior.returnToLastApprovedStage?: boolean` (with `allowedTargets: 'PREVIOUS'`, a return goes to the nearest earlier stage a person approved on this case instead of the source of the node's first incoming edge), `readLastApprovedReturnTargetNodeId`, `readLastApprovedStageApprovals`, `LastApprovedStageLog`, `STAGE_SKIP_PAYLOADS` and `ANY_STAGE_SKIP_PAYLOAD_KEYS` in `@rytass/bpm-core-shared/workflow-graph`, and the optional `InstanceTasksSectionProps.activityLogs` the return dialog reads. The designer has no control for the flag: opening a node that carries it works, and the return commands (`setUserTaskReturnAllowedTargets`, `setUserTaskReturnResubmitStrategy`, `setUserTaskReturnRequireComment`, `setUserTaskAllowReturn`) keep it; the `describe_node_types` data shape lists it. `WorkflowEngineService.decideTask` computes the target from the case's activity logs (`TASK_CREATED`, `TASK_DECIDED`, `TASK_RECALLED`, `TOKEN_ADVANCED` and `INSTANCE_RESUBMITTED` rows, read in `seq` order inside the decide transaction, only for a node with the flag on) through `readLastApprovedStageApprovals` and answers 409 `can only return to <stage>` when `returnToNodeId` names another stage; without a `returnToNodeId` it uses the computed one. Publish lint (`lintWorkflowDefinition`) refuses a non-boolean `returnToLastApprovedStage` and ignores the flag on any `allowedTargets` other than `PREVIOUS`. Without the flag nothing changes | 0.28.0 |
| Case titles in lists (待簽, 案件列表, 抄送, 搜尋) keep the title the submitter wrote, such as a host's own document number, instead of always showing the first form field. A title is rebuilt from the form only when it is exactly `<field label>：<value>` for a field's current value (new export `isFormDataCaseTitle`), and then from that same field, so an approver-filled field earlier in the form no longer takes over the title once it is filled. Resubmitting from the case page rebuilds a form-built title from the resubmitted values. A case resubmitted with a changed title field before this release shows its stored title | 0.28.1 |
| Table fields shown master-detail (opt-in, default off): `TableFieldDefinition.masterDetail?: TableMasterDetailDefinition` (`{ summaryColumnKeys }`). With it, `FormRenderer` lists each row by its summary columns only (plain text: option labels, 是／否 for a boolean, a DataSource value named from the options its editor has loaded or from its snapshot), with a radio and a click on the row to pick it, and shows every column of the picked row in an editor above the list, with the same controls, required marks, errors and DataSource behavior as the plain table's cells; edits are written to the row as they are typed. Adding a row picks it; removing the picked row picks the one that takes its place, or the one before; a row with a cell error is marked 此列有錯 and, when the picked row has none, the first such row is picked. `minRows`, `maxRows`, `addRowLabel`, `readonly` and `tableAccess` (`editableColumns`, `lockRows`) keep their meaning; the list is capped at 400px and scrolls; below 600px the editor puts one column per line. There is no copy-row action, as in the plain table. Every row's editor stays mounted (only the picked one is shown), so DataSource state and submit blocking are those of the plain table. The value, paths (`items[1].name`) and server validation do not change. The schema lint refuses a `masterDetail` whose `summaryColumnKeys` is empty, repeats a key, or names a column the table does not have (the message names the key); the form designer has no control for it, but renaming or removing a column there (or replacing the columns through the assistant's `updateField`) keeps the list in step through the new `syncTableMasterDetailColumns`, dropping `masterDetail` once no summary column is left. A number or money summary cell groups its digits (`toLocaleString('zh-TW')`). Without `masterDetail` a table renders exactly as before | 0.28.2 |
| Who acted for the decider (opt-in by the host): `BPMAuthContext.impersonatorMemberId?: string \| null`, set by the host's `authContextFactory` when someone else (an administrator who switched into the member) acts as `memberId`, and `DecideTaskOptions.impersonatorMemberId` for a host deciding on the server. BPM still acts as `memberId` everywhere; a task decision (`decideTask`: approve, reject, return, transfer, group-seat transfer) records it as `impersonatorMemberId` on its `TASK_DECIDED` activity payload, and the case history shows the actor as `<member>（<impersonator> 代理操作）`. Other actions (submit, resubmit, recall, withdraw, cancel) record nothing. New export `readImpersonatorActivityPayload`. Without the host setting it nothing changes | 0.28.3 |
| Declarative date and row checks on form schemas (opt-in, default off): `TableFieldDefinition.noOverlap?: TableNoOverlapDefinition` (`{ groupColumnKeys, startColumnKey, endColumnKey, errorMessage? }`: rows of one group may not overlap in time; a `datetime` interval is half-open so back-to-back rows pass, a `date` interval counts whole days so the same day overlaps), `DateFieldDefinition.after?: DateAfterDefinition` (`{ fieldKey, allowEqual?, errorMessage? }`: must be later than another date field of the same level and type) and `DateFieldDefinition.earliest?: DateEarliestDefinition` (`{ monthsAgo?, daysAgo?, errorMessage? }`: not earlier than today minus that span, counted on the organization's calendar). New pure checks in `@rytass/bpm-core-shared/form` (`findTableRowOverlaps`, `isDateAfterViolated`, `readDateEarliestViolation`, `readEarliestAllowedDate`, `readFormDateRuleDay`, `readFormDateRuleTime`, `isFormDateRuleValueMalformed`, `readFormDateRuleFormatText`, `readFormDateRuleParticipantKeys`, `isFormDateRuleFieldType`, `FormDateRuleClock`, `TableRowOverlap`) and three new `FormDataIssueReason`s (`OVERLAP`, `NOT_AFTER`, `TOO_EARLY`). A date field that takes part in a rule (it has an `after` or `earliest`, an `after` names it, or it is the start or end column of a `noOverlap`) must hold the standard format when it has a value (`YYYY-MM-DD` of an existing day, or ISO 8601 with `Z` or an offset): anything else, such as `2026/01/01`, `2026-01-01 09:00` or `2026-02-30`, is refused as `TYPE` instead of slipping past the rules. A date field no rule reads is not checked. Schema lint (`lintFormSchemaJson`) refuses a malformed rule: an `after` that points at itself, at a missing field or at a field of another type, an `earliest` that is not a whole-number span above zero or is past 1200 months / 36500 days (`FORM_DATE_EARLIEST_MAX_MONTHS_AGO`, `FORM_DATE_EARLIEST_MAX_DAYS_AGO`; a stored span beyond that is read as no limit rather than failing the submit), a `noOverlap` whose start and end are not same-type date columns of the table, and any of the three on a field of the wrong type. The form assistant's `setFieldValidation` command and `set_field_validation` tool take the same settings. The engine enforces them on submit, resubmit and approver fill, after the table checks and before the `file_upload` cap, for fields the filler can see and that are not deferred to an approver; `earliest` counts from the organization's today (`organizationTimeZone`). `earliest` judges only the value that action writes, never one already stored: on a resubmit the applicant's cells that differ from the stored form data (columns an approver fills, and fields deferred to an approver, are not the applicant's to write), and on an approver's fill the fields and open columns the node lets them fill that differ from the stored form data (rows are matched by position, as for an open column carried back onto a row). A first submission judges every value. So a date picked in time does not fail a later step once its limit moves; `after` and `noOverlap` do not depend on today and are checked as before. The server issue text is the default one (`欄位「結束日期時間」必須晚於「開始日期時間」`, `「申請明細」第 3 列的「開始日期時間」與第 1 列的時間重疊`, `欄位「開始日期時間」不可早於 2026-10-14`); a custom `errorMessage` is the renderer's, as with `patternErrorMessage`. `FormRenderer`'s submit check (`validateFormRendererValues`, `validateFormRendererValuesInWorker`) holds the visible fields to the same rules, with the custom `errorMessage` as the text and an overlap marked on the start cell of both rows; an optional `wholeForm: FormRendererWholeForm` (`{ schema, values }`) makes a `schema` that is only the part of a form the filler may write (an approver's fill, which the approver page passes) read what the date rules compare with — an `after` target, the columns of a `noOverlap` table — from the whole form, as the engine does, while errors stay on the fields and cells of `schema` (an overlap is marked on the start cell, else the end cell, else not marked and left to the engine); `earliest` there counts from an optional `clock: FormDateRuleClock`, which the launch page, the resubmit button and the approver fill pass from the host's `organizationTimeZone`, and is skipped without one. The form designer sets them: a date field's 必須晚於 (another date field of the same type, or another column of the same table), 可以相等, 最早可選 (幾個月前 / 幾天前) and error messages, and a table's 各列時間不可重疊 (分組欄, 開始欄, 結束欄, 錯誤訊息); renaming or removing a field or column keeps the rules in step (new `syncTableDateRuleColumns` and `retargetFormDateRules`). A schema without the settings behaves exactly as before | 0.28.4 |
| Always read-only form fields (opt-in, default off): `BaseFormFieldDefinition.readonly?: boolean`, the unconditional form of `readonlyWhen`, for a field the system fills in that even the applicant must not change. `isFormRendererFieldReadonly` returns `true` for it, so the filling, resubmit and approver fill screens lock it wherever a `readonlyWhen` field is locked; a field that a `fieldAccess` entry opens is locked too. It is a display setting, not a permission boundary: the engine does not read `readonly` (or `readonlyWhen`), so a direct API call can still send another value. `FORM_FIELD_PROP_KEYS` and the `FormFieldProps` of the form assistant take `readonly` (`true` clears `readonlyWhen`, `false` is dropped; required without a non-empty default is refused), and `FormFieldSnapshot` reports it. Schema lint (`lintFormSchemaJson`) refuses a non-boolean `readonly`, `readonly: true` with `readonlyWhen`, on a table column, or with `required: true` and no `defaultValue`. A `defaultValue` counts only when it is not empty (not missing, `null`, blank text or an empty list). The publish lint refuses `readonly: true` on a field an approver fills in, as it does `readonlyWhen`: `APPROVER_FILLED_FORM_RULES` gains `readonly` and `readFormFieldFillIssues` reports it. The form designer's 何時唯讀 is now a choice of 不唯讀, 一律唯讀 and 符合條件時唯讀: 一律唯讀 writes `readonly: true` and removes `readonlyWhen`, the other two remove `readonly`, and `readonly: false` is never written; a saved schema reads back into the matching choice, and a form with a single field can still be set to 一律唯讀. A schema without the flag behaves exactly as before | 0.28.4 |
| Who a member field may offer (opt-in, default off): `MemberFieldDefinition.selectableMembers?: MemberSelectableMembers` (`{ sources: MemberSelectableSource[] }`), the union of `{ type: 'SELF' }` (the filler), `{ type: 'OWN_ORG_UNITS' }` (people with an effective membership in an org unit the filler belongs to, or any unit below it), `{ type: 'MANAGED_ORG_UNITS' }` (the same for the units whose effective `ORG_UNIT` manager resolution names the filler, any priority) and `{ type: 'DIRECT_REPORTS' }` (members whose effective `MEMBER` manager resolution names the filler); `POSITION` manager resolutions do not count, effective dates are read on the organization's today and soft-deleted units are left out. New in `@rytass/bpm-core-shared/form`: `MemberSelectableSource`, `MemberSelectableSourceType`, `MemberSelectableMembers`, `MEMBER_SELECTABLE_SOURCE_TYPES`, `isMemberSelectableSourceType`, `readMemberSelectableSourceTypes` (a source of an unknown type adds nobody, so a newer template only ever narrows), and the `FormDataIssueReason` `OUT_OF_SCOPE`. The engine refuses a member value naming someone outside the allowed people with 400 and `OUT_OF_SCOPE` (`欄位「A」不在可選範圍內`), after the other form checks: on submit for the filler (the signed-in member through GraphQL; for a host calling the service, its `submittedByMemberId`, else the initiator; a value a host prefills in a field an approver fills in later is judged here too, while an end user's value for one is dropped), on resubmit for the initiator and on an approver fill for the approver. An id the stored value already held (the returned case, or the value before the fill) is not judged again. The submit check reads BPM's organization tables only, not the host directory. The GraphQL queries `searchMembers` and `memberCount` take an optional `selectableMembersJson: String` (the field's setting as JSON): with it they list only the people it allows the signed-in member, paged inside them and matched on name, email and member id by BPM rather than by the host's `search` (whose cap would drop people), keeping only members the host directory still resolves, does not report as deactivated (`resolveInactive`) and lets the picker offer (`resolveSelectable`); text that is not JSON is refused with 400. `@rytass/bpm-core-client`'s `searchMembers` and `listMemberDirectoryPage` take `{ selectableMembers }` and only then send the argument, so an unrestricted search reads the same query as before. A host that sets `identityRegisterResolvers: false` and publishes its own `searchMembers` has to add the argument itself for restricted pickers to work: read `selectableMembersJson` with `readMemberSelectableSourceTypes(JSON.parse(json))` (`null` means no limit; text that is not JSON is the host's to refuse), call the exported `readMemberSelectableScopeMemberIds(dataSource.manager, { fillerMemberId, sourceTypes, today })` with the signed-in member and `formatDateOnlyInTimeZone(new Date(), organizationTimeZone)`, and search only inside the returned ids (and its own directory); with no signed-in member the allowed people are nobody, never the whole directory. Schema lint (`lintFormSchemaJson`) refuses a `selectableMembers` that is not `{ sources }` with a non-empty list of known, unrepeated source types, and the setting on any field that is not a member field. The form designer's member field settings gain 可選的人: 不限制 saves no `selectableMembers`; 限定範圍 shows the four sources as checkboxes (a new limit starts with 填表人本人 only) and saves the ticked ones once each in the fixed order `SELF`, `OWN_ORG_UNITS`, `MANAGED_ORG_UNITS`, `DIRECT_REPORTS`. The last ticked box is disabled, so the setting never saves an empty list; going back to 不限制 is the way to remove the limit. A source of a type the designer does not know is not shown but is kept through an edit (it goes only with 不限制), so the schema lint, not a silent drop, reports it. The form assistant sets it through `FormFieldProps.selectableMembers` (member fields only; `FORM_FIELD_PROP_KEYS.member` gains it and `null` lifts the limit): the value must be `{ sources }` with a non-empty list of known, unrepeated source types, anything else is refused with a Traditional Chinese error, and only `{ type }` of each source is saved. `FormFieldSnapshot.validation` reports it for a member field. A schema without the setting behaves exactly as before | 0.28.4 |
| Initiator membership scope (issue #235, opt-in: the host sets `BPMRootRuntimeOptions.initiatorOrgUnitScopeEnabled: true`, default `false`, then each submission chooses): `SubmitApprovalInstanceInput.initiatorOrgUnitScopeIds?: string[] \| null` (GraphQL `[ID!]`, also on the service command) limits which of the initiator's memberships the case uses to find managers to those on the scope's line — in one of the named organisation units, below one, or in a unit above one — for a member who belongs to more than one organisation tree. Stored as `ApprovalInstanceEntity.initiatorOrgUnitScopeIds` (GraphQL `ApprovalInstance.initiatorOrgUnitScopeIds: [ID!]`, column `approval_instances.initiator_org_unit_scope_ids`, migration `ApprovalInstanceInitiatorOrgUnitScope0000000038000`). Applied to `ORG_MANAGER` at every `levelsUp` tier, `ORG_MANAGER_CHAIN`, the `INITIATOR_MANAGER` replacement of `excludeInitiator` / `excludeNodeActors`, and to `FORM_MEMBER_MANAGER` / `NODE_ACTOR_MANAGER` while the person they start from holds a membership on the scope's line (inside it or above it). Submit answers 400 for a scope while the host option is off, an empty list, a unit that does not exist, more than `MAX_INITIATOR_ORG_UNIT_SCOPE_IDS` (50) units, or a scope the initiator holds no effective membership in. Without the field nothing changes. Client: `submitApprovalInstance({ initiatorOrgUnitScopeIds })`, `readApprovalInstanceOrgUnitScope(instanceId)` (a separate query, so a client upgraded before its server keeps the instance page working). React: `InstanceNewViewProps.initiatorOrgUnitScopeIds`; the case page header shows 「歸屬範圍：…」. See "Initiator membership scope" | `v0.28.6` |
| Scope asked for by the template and by the applicant (follows #235): `WorkflowDefinition.scopeManagersToInitiatorPolicyOrgUnits?: boolean` — when the template's `initiatorPolicyCel` is a designer 指定組織 / 指定職位 expression, a submission that brings no `initiatorOrgUnitScopeIds` is filed with the organisations that policy lists (the topmost of them, only those the initiator holds an effective membership in or below). Needs the host's `initiatorOrgUnitScopeEnabled`; with it off the setting does nothing and never causes a 400. The publish lint refuses the switch when the policy names no organisation. New query `initiatorOrgUnitScopeOptions(templateId)` (`InitiatorOrgUnitScopeOptionObject`), client `listInitiatorOrgUnitScopeOptions(templateId)` / `InitiatorOrgUnitScopeOptionRecord`: the organisation trees the member belongs to, empty unless the host allows scopes, the template has no initiator policy, and the member is in more than one tree. `InstanceNewView` shows an 組織範圍 select from it (first tree preselected, clearable) unless the host passes `initiatorOrgUnitScopeIds`. Designer: `TemplateDesignerViewProps.initiatorOrgUnitScopeEnabled` (page shim env `BPM_INITIATOR_ORG_UNIT_SCOPE_ENABLED`) enables the 主管只從這些組織找 checkbox, shown disabled with a tooltip otherwise. See "Initiator membership scope" | `v0.29.0` |
| Template description is a three-state value on `updateApprovalTemplate`, like `key`: omitted keeps it, `null` or `""` clears it (stored as `null`), anything else sets it; `createApprovalTemplate` stores `""` as `null` too. An update whose values all equal the stored row now writes nothing and returns the template, where it used to fail with `INTERNAL_SERVER_ERROR` (TypeORM `UpdateValuesMissingError`), which is what a designer autosave that cleared an already-empty description hit. No export changes | `v0.29.0` |
| Stage keeps out the people picked on the form (opt-in, default off): optional `UserTaskNodeData.excludeFormMembers` (`{ formPaths, whenEmpty: 'FAIL' \| 'EXCLUDED_APPROVER_MANAGER' \| 'SKIP_NODE' }`). Whoever the named member fields hold when the stage's task is created is not one of its approvers, delegation included; an empty or unreadable field keeps nobody out, and a pick in a field its `visibleWhen` hides is not counted. `EXCLUDED_APPROVER_MANAGER` hands the stage to the managers of the approvers the rule removed, not of the initiator; when an `ORG_UNIT_MANAGER` or `FORM_ORG_UNIT_MANAGER` rule picked the approver, only the units above the highest unit of that line the person heads are searched (by any of their effective manager rules, not just the one that picked them), by priority and then the closest unit, never that unit or one below and never the person's other memberships. With `excludeInitiator` and `excludeNodeActors` also set they apply in that order and the first one after which nobody is left decides. Manual transfer, administrator reassignment and ad-hoc signers refuse the same people; publish requires each path to be a top-level `member` field that is not `hidden`, and refuses `FAIL` / `SKIP_NODE` on a `DYNAMIC_FORM` approver whose own field is listed. New exports: `ExcludeFormMembersConfig`, `ExcludeFormMembersWhenEmpty`, `EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES`, `EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE`, `readExcludeFormMembersShapeIssue`, `readExcludeFormMembersIssues`, `readDefaultExcludeFormMembersWhenEmpty`; command `setUserTaskExcludeFormMembers`, AI tool `set_user_task_exclude_form_members`. `STAGE_SKIP_PAYLOADS` gains `FORM_MEMBERS` (`skippedByFormMembers`), `TaskReassignmentErrorCode` gains `TARGET_IS_EXCLUDED_FORM_MEMBER` and `NodeActorSourceSkipReason` gains `'skipNodeByFormMembers'`: **a downstream exhaustive use of any of these no longer compiles until it handles the new member.** The designer inspector edits it (「表單中的人員」), and the instance detail page shows a stage the rule skipped as 「已略過」 on the flow canvas and 「已略過此關」 with its reason in the history (other kinds of skip are shown as before). `WORKFLOW_LINT_MESSAGES` gains the `excludeFormMembers*` lines, which `readWorkflowLintMessage` translates. **Compatibility:** an older engine ignores the key and lets the picked person sign, so upgrade the engine before publishing a template that uses it. Runtime rules: `docs/07` §4.6 A manager chain that reaches its level only through a removed person goes on without that seat under `SKIP_NODE` and names them in the `TASK_CREATED` payload (`waivedChainMemberIds`); the other two choices refuse. | `v0.31.0` |
| SLA escalation (`ESCALATE`) no longer hands a task to someone the stage keeps out: a manager removed by `excludeInitiator`, `excludeNodeActors` or `excludeFormMembers` (delegations included) is passed for the next one up. When nobody is left the task stays, and an `SLA_TRIGGERED` row with `escalationSkipped: true` says so. Behaviour change for a host with `notificationSlaTimeoutEscalateEnabled: true`. New `WorkflowEngineService.isMemberExcludedFromTask({ memberId, taskId })`, also required on the `BPMWorkflowEngineService` token interface; `decideTask` with a `transferReason` refuses such a target | `v0.31.0` |
| Search the membership list by person: GraphQL `memberships` and `membershipCount` (and `OrganizationService.listMemberships` / `countMemberships`) take an optional `searchText`; `readOrganizationDashboard({ membershipSearchText })` sends it; 組織管理 › 會員歸屬 has a 搜尋姓名或工號 box. Without a search text nothing changes. No new export | `v0.31.0` |
| POSITION limited to the submission scope (issue #238, opt-in per stage): `ApproverResolver` `POSITION` and the `POSITION` `ApproverResolverFallback` take an optional `limitToInitiatorOrgUnitScope?: boolean`. With `true`, a case submitted with `initiatorOrgUnitScopeIds` reaches only the holders whose membership in that position lies in a scope unit or below one (not above it, unlike a manager walk); a case without a scope fails such a stage (409) when it is reached instead of reaching every holder, while every stage that does not opt in reaches every holder as before. Nobody inside the scope is the same "position has no holder" failure as before, its text naming the scope. The workflow toolset reads the key (only `true` is kept), and `TemplateDesignerView` adds a 「限送件歸屬範圍」 toggle to the POSITION source, the POSITION fallback and a notify node's POSITION recipients; no new react export. Older engines ignore the key and reach every holder. See "Initiator membership scope" | `v0.30.1` |
| Case-title helpers moved to `@rytass/bpm-core-shared` (`readApprovalInstanceCaseTitle`, `isFormDataCaseTitle`, `readFormDataCaseTitle`, `CaseTitleInstance`, `CaseTitleFormData`); `@rytass/bpm-core-client` re-exports the functions unchanged | `v0.31.0` |
| Inbox page: GraphQL `inboxTaskPage` searches and sorts all of a member's open tasks and pages them, with react `InboxViewProps.pendingList` (`InboxViewPendingList`, `InboxViewColumn`, `InboxViewSearchField`, `InboxViewTaskColumnKey`), client `readInboxTaskPage` (`InboxTaskPage`, `InboxTaskPageItem`, `InboxTaskSort`, `InboxTaskFilter`, `InboxTaskHostColumnValue`), host columns through `BPMInboxColumnProvider` (`BPM_INBOX_COLUMN_PROVIDER`, `inboxColumnProvider` / `inboxColumns`, `inboxColumnsTimeoutMs`), `INBOX_TASK_BUILT_IN_FIELDS`, `InboxTaskBuiltInField`, `InboxTaskColumnType`, `INBOX_HOST_COLUMN_LIMIT_ERROR_CODE`, `WorkflowEngineService.listOpenInboxTasks` / `attachInboxCandidateSummaries`. `inboxTasks` and `inboxTaskCount` are unchanged | `v0.31.0` |
| Lists read their rows in one request instead of one per row. New GraphQL queries, each up to 100 ids and leaving out unknown ids: `approvalInstancesByIds(ids)` and `taskDecisionsByTaskIds(taskIds)` (also leave out cases the caller may not open), `approvalTemplateVersionsByIds(ids)`, `formDefinitionVersionsByDefinitionIds(formDefinitionIds)` (also leaves out deleted forms); new field `ApprovalInstance.caseTitle`. New client `readApprovalInstanceTitles`, `ApprovalInstanceTitleRecord`, `listTaskDecisionsByTaskIds`; new `WorkflowEngineService.listApprovalInstancesByIds` / `listTaskDecisionsByTaskIds`, `TemplateService.listApprovalTemplateVersionsByIds`, `FormService.listFormDefinitionVersionsByDefinitionIds`. The inbox, case page, launch page and template designer use them, so **deploy the API before the client** | `v0.31.0` |
| Template designer settings that had no control: 可退回到 offers 退回最近一位同意的關卡 (`returnToLastApprovedStage`), a 知會 node edits 發起人主管 with its level, a substitute (`fallback`), the message (`template`) and email, an approval stage has 通知方式, an end node has 結案結果 when the flow has several ends or one already rejects, a table field has 填寫方式 (`masterDetail`), and an attachment field picks its file types from a list instead of typed MIME types. New command `setUserTaskNotificationChannels`, tool `set_user_task_notification`, `FormFieldProps.masterDetail`, `TemplateDesignerViewProps.emailNotificationsEnabled`. **UI change:** the columns of a table field list name, type and 必填 only, and every setting opens below its row; 多條路徑匯入時 shows only on a node two or more paths lead to. No schema or API change | `v0.32.0` |
| Extra end nodes and field help: the designer's 新增關卡 and edge 「＋」 offer 結束, so a gateway branch can close the case (拒絕 by default, 結案結果 changes it). `addNode` takes `endEvent`: on a gateway it opens a branch, on a path whose target other paths also reach it turns that path to the new end, anywhere else it is refused; `addNode` with `anchor.afterNodeId` no longer yields to a selected edge; `deleteNode` removes an end while another stays. A form field's `description` has an input (欄位說明) and `FormRenderer` shows it under the field while it can be filled in. **UI change:** descriptions stored earlier now appear to people filling in the form | `v0.32.0` |
| The applicant is told when their case is rejected: new `NotificationTypeEnum.INSTANCE_REJECTED` (client `NotificationType` `'INSTANCE_REJECTED'`) and `NotificationService.createInstanceRejectedNotification`, sent in-app when an approver rejects or a 拒絕 end node closes the case, not when the applicant rejects it themselves. **Behaviour change:** rejected cases sent nothing before; a host switching on the notification type needs a case for it. No migration | `v0.32.0` |
| Deciding a task that was already dealt with: `TASK_ACTION_ERROR_CODES` / `TaskActionErrorCode` in `@rytass/bpm-core-shared`; the 409 refusals `Task <id> is not pending` and `Task <id> was already decided by this member` (from `decideTask` and the ad-hoc signer operations) now carry `code` (`message` and status unchanged). On the instance page, 同意 / 拒絕 / 退回 / 轉派 and the 會簽 / 加簽 / 通知設定 windows refused with one of these show 「這筆待辦已經處理過了」 and reload the case; the window stays open with what was typed (and the filled values it listed), and its send button stays locked until it is closed. A window also refuses itself, sending nothing, when the page has moved to another task since it was opened; it then says 「這筆待辦的狀態已經變了」, since that task may have been withdrawn or moved rather than dealt with. `listAdhocTargetCandidates` and the position search refuse with the same `code` on their 403 (status and `message` unchanged), and the add-signer window treats it the same way. After a refusal every one of those windows lists the values filled on the page, table rows cell by cell. A member who already signed a countersign or any-of task is no longer offered it: the buttons read `openCandidateMemberIds` for a candidate, and `assigneeMemberId` only for someone with no candidate row | `v0.32.0` |
| Tasks and history as one section on the instance page. **Behaviour change (screen order in every host):** 任務 and 歷程 move to the end of the page, after signatures and webhook deliveries, in one section titled 「任務與歷程」 that can be folded and starts open. Folding only hides: the decision windows and the header buttons keep working, and an error from the tasks section unfolds it. With only one of `showTasks` / `showHistory` on, that part is drawn under its own title with nothing to fold. `InstanceTasksSectionProps` adds `onError?: () => void`; it and `InstanceHistorySectionProps` add `titleComponent?: 'h2' \| 'h3'` | `v0.32.0` |
| Signer names and independent reads on the instance page. `InstanceSignaturesSection` takes optional `memberProfilesById` (names the signers; without it, or for an unknown signer, the member code shows) and `loadState`; `InstanceAttachmentsSection` takes optional `loadState` (`'loading' \| 'loaded' \| 'failed'`, default `'loaded'`): an empty section then reads 載入中 or 讀取失敗 instead of 尚無. **Behaviour change:** in `InstanceDetailView` a failed read of attachments, ad-hoc directives, task decisions or signatures no longer stops the others from being shown; it keeps its last value for the same case and the first error still shows; an older signature list or attachment list is labelled as the last one read (also when the case itself cannot be read again), and no signature reads as verified meanwhile. In `InstanceTasksSection` a decision, ad-hoc request or withdrawal that answers after the case was left touches nothing on the new one; a failed one is announced with a `Message.error` naming the case. A read replaced by a newer one is ignored. Moving to another case clears the previous one at once (title, tasks, history, buttons) and closes its open windows, including in `InstanceTasksSection` and the supplement window of `InstanceAttachmentsSection` when their case changes. No new export, no server or client-package change | `v0.32.0` |
| Case not found on the instance page (issue #160): a case that does not exist or that the member may not read shows one empty state, 「找不到這個案件，或你沒有權限查看。」 or its English wording per `<BPMLanguageProvider>`, instead of the server's sentence above empty sections; `InstanceDetailView`, `InstanceTasksSection`, the 補充附件 window and `InstanceNewView` translate that refusal the same way. A case already on screen stays, with the message above it. The PDF preview's 上一頁 / 下一頁 / 縮小 / 放大 buttons draw their icons (issue #159). No export changes | `v0.32.0` |
| Notification settings page: 勿擾時段 has inputs (`quietHoursStart` / `quietHoursEnd`, saved with their own button), and a note says when the API host sends no email, so Email 通知 and Email 頻率 have no effect there: new GraphQL query `notificationEmailEnabled` (any signed-in member; `NotificationService.isEmailEnabled()`), client `readNotificationEmailEnabled()`. Nothing to set on upgrade: the Email choices stay on every host, and an API older than the query shows no note. `SettingsNotificationsView` takes an optional `emailNotificationsEnabled?: boolean` (new export `SettingsNotificationsViewProps`): `false` hides the choices, `true` shows them without the note. The view brings its own calendar provider, so it still renders without `Providers`. No migration | `v0.32.0` |
| Host refusal of a signer recall (issue #182, opt-in): optional `BPMInstanceGuard.checkSignerRecall(input: BPMSignerRecallGuardInput)`, asked inside the recall transaction after the engine's own rules pass. Issues become a 409 with the code `SIGNER_RECALL_REFUSED_BY_HOST` (new const of that name in shared `status`; `SIGNER_RECALL_ERROR_CODES` is unchanged, so exhaustive maps keep compiling) and `formDataErrors`, and the 取回重辦 window shows the host's own messages; a timed-out or failing check can be pressed again there. It is a method of its own, not a new `kind` of `check`, so a guard without it is never asked and its recalls behave as before. `RecallTaskApprovalCommand` gains the optional `authContext`. A recalled decision is marked: nullable `TaskDecisionEntity.recalledAt` (GraphQL `TaskDecision.recalledAt`, column `task_decisions.recalled_at`), migration `TaskDecisionRecalledAt0000000039000`, which also fills in earlier recalls; run it with the host's usual deploy-time migration step, before the new API serves traffic (see [Upgrading from 0.31.x](#upgrading-from-031x)) | `v0.32.0` |
| Designer marks timeout actions the API has off: new designer-only GraphQL query `enabledSlaTimeoutActions: [BPMSlaTimeoutAction!]!` (`SlaTimeoutActionQueries`) and client `listEnabledSlaTimeoutActions()`. 逾期後 still offers all four actions; one the API reports as off (`notificationSlaTimeout*Enabled`) is marked 此 API 未開啟, with a hint that an SLA scan in another process follows that process's options. Nothing is refused, hidden or rewritten, for the user or the AI assistant. No new env variable or prop; against an API without the query nothing is marked. A host that maps resolver metadata gets one more `designer` handler. No migration | `v0.32.0` |
| Template viewer grants, backend: org units and positions that may read every case of a template (table and migration `TemplateViewerGrants0000000040000`, `WorkflowReadScope.includeTemplateViewerGrants`, `TemplateViewerGrantService` and its administrator GraphQL operations, `deleteOrgUnit` / `deletePosition` refused while a live grant names the target, `OrgUnitRetirementImpact.templateViewerGrantCount`) | `v0.33.0` |
| Template viewer grants, frontend: client `listApprovalTemplateViewerGrants` / `readApprovalTemplateViewerGrantsAllowed` / `readApprovalTemplateViewerGrantMemberCount` / `addApprovalTemplateViewerGrant` / `revokeApprovalTemplateViewerGrant`; `readOrgUnitRetirementImpact` selects `templateViewerGrantCount`. The designer's 基本設定 tab has a 可查看的部門與職位 section, shown and queried only for a BPM administrator, saved apart from the template draft. The admin organization view refuses to retire a unit that viewer grants still name | `v0.33.0` |
| `AttachmentService.listAttachments` (GraphQL `attachments`) fails when a permission read fails, for example on a database error; it used to leave those attachments out, so the case looked as if it had none. An attachment the member may not read is still left out | `v0.33.0` |
| Minimum TypeORM raised from 0.3.0 to 0.3.25 (peer range of `@rytass/bpm-core-nestjs-module`) | `v0.33.0` |
| The applicant as approver or notify recipient: `ApproverResolver` takes `{ type: 'INITIATOR' }`, the case's `initiatorMemberId` (never the member who submitted on their behalf). The designer offers it as 申請人本人 in the 簽核人 and 知會對象 pickers, the workflow toolset reads it, and a dry run names the member it is run for. A stage using it cannot set `excludeInitiator`: new export `readInitiatorApproverExcludedIssue` says so when the designer saves a draft, and the publish lint adds `WORKFLOW_LINT_MESSAGES.initiatorApproverExcluded`. Stored templates are unaffected; an engine from before this refuses the source by name at run time, so **deploy the API before the client** | `v0.34.0` |
| Pre-approval that goes first (opt-in): `requestAdhocPreApproval` takes `holdRequester` (GraphQL `Boolean`, default `false`, client option of the same name). With it the requester's own seat goes `ON_HOLD` until the pre-approval ends: the task leaves their inbox, and approving, rejecting, returning, transferring or adding another signer is refused with the new code `TASK_ON_HOLD` (`TASK_ON_HOLD_ERROR_CODE`; 409, or 403 from the target lookups). When every added signer has approved, or one rejects with `RETURN_TO_ORIGIN`, the same task is assigned to them again with a new notification, and the time a task was wholly on hold does not count towards its SLA. Other signers of the stage are not affected. While it runs, the member on hold can withdraw it with `cancelAdhocDirective`, which cancels the added tasks. New `ON_HOLD` in `TaskStatus` and in the candidate status, `AdhocDirective.heldMemberId` (nullable; client: `readAdhocHeldMemberIds`, not selected by `listAdhocDirectives` or the directive mutations, so merge it in when you pass directives to `InstanceTasksSection` yourself), activity `TASK_HOLD_RELEASED`; the 加簽 window asks for the 簽核順序. No migration. **Upgrading:** `TaskStatus` gains `ON_HOLD`, so an exhaustive `switch` or `Record<TaskStatus, …>` downstream has one more case to handle. A newer client against an older server: ordinary add-signer and the directive reads work, because `holdRequester` is sent only when `true` and `heldMemberId` has its own query, whose failure reads as nobody waiting; choosing the new 簽核順序 (`holdRequester: true`) is refused by that server's GraphQL validation and creates nothing. Without `holdRequester` nothing changes. See `docs/13-adhoc-directives.md` §4.3 | `v0.35.0` |
| An optional member field can name an approver: publishing accepts a user task's `DYNAMIC_FORM`, `FORM_MEMBER_MANAGER` or manager-chain `FORM_MEMBER` start on a field that is not required, when the node's `entryCondition` is exactly the designer's 「已填寫」 condition on that field (new shared exports `isFieldFilledByEntryCondition`, `readFilledEntryCondition`). A blank field then skips the stage; without the condition publishing refuses it as before. The designer says so under the field picker, and the toolset's `list_form_fields` returns the condition as `filledCondition` | `v0.34.0` |
| Condition operator `CONTAINS_ANY` (包含任一個) for multiple-selection fields: true when at least one of the listed options is picked. `WorkflowEdgeConditionOperator` and `CONDITION_OPERATOR_OPTIONS` gain it, `readConditionOperatorIds` offers it only for those fields, `conditionValue` then holds a JSON array of option values (new shared exports `readConditionValueList`, `writeConditionValueList`, `convertConditionValue`), and the toolset's `set_edge_condition` (and the `setEdgeCondition` command) takes `values`, refused when the condition would not be `CONTAINS_ANY`. Stored conditions and the text the other operators compile to are unchanged. An exhaustive `switch` or `Record` over the operator type needs the new member; **deploy the API before the client** — an older API reads a `CONTAINS_ANY` condition on a filled field as not met and takes the default path, so rolling the API back does the same | `v0.34.0` |
| Long-text table columns: `TABLE_COLUMN_FIELD_TYPES` (and with it `isTableColumnFieldType`, `FILTERABLE_TABLE_COLUMN_TYPES`, the builder's column type list and the form toolset's column enum) gains `textarea`. The cell is a multi-line box in a column at least 240px wide; length limits and format work as in a `text` column, and changing a column between the two types keeps its settings. A filterable long-text column takes `CONTAINS` only. Existing tables do not change. **Upgrade the API before publishing a form that uses it**: an older API refuses the form | `v0.35.0` |
| Case title from chosen fields: `FormUiSchema.caseTitleFieldKeys?: readonly string[]`, set in the form builder (「案件主旨」). A case submitted from the launch page is titled with those fields' values in that order, joined by ` - `, without labels; blank ones and ones `visibleWhen` hides are left out. A field filled in after submission does not join the title. A host with its own launch page removes the values of fields `visibleWhen` hides before calling `readFormDataCaseTitle`. Unset, or none filled in: the first field that can title a case, as before. `@rytass/bpm-core-shared` adds `isCaseTitlePartField(field)` and `syncCaseTitleFieldKeys(uiSchema, fields, renamed?)` and `readCaseTitleLaterFilledFieldKeys(definition)`; `isFormDataCaseTitle` takes an optional `uiSchema`, without which it does not recognise such a title, and an optional `omittableFieldKeys`: otherwise every chosen field with a value must be in the title. `CaseTitleInstance` gains an optional `workflowSnapshot`. The publish check refuses unknown, repeated and unsuitable fields. A data-source title field is written with the option's name when the launch page or the resubmitting case page knows it, else with the stored value, and titles of either form are recognised; `FormRendererProps.onDataSourceStateChange` adds an optional `selectedOptions` to its state (top-level fields only). No migration; submitted cases and titles a host writes do not change | `v0.35.0` |
| A condition line that lists more than two values (`CONTAINS_ANY`) draws the first two and a count on the flow diagrams of the template designer and the case page (`標籤 包含任一個 急件、機密 等 5 個`). A label whose value names contain `、` and cannot be matched to the form's options is drawn whole. The stored `label` and condition are unchanged; the line's settings, the gateway's path list and the list under the case diagram show every value. No export changes | `v0.35.0` |
| Conditions on an `org_unit` (組織選擇) field compare with org units: `readConditionOperatorIds` offers `EQUALS`, `NOT_EQUALS` and `CONTAINS_ANY` (shown as 屬於任一個) besides filled / empty, on condition lines and entry conditions. The designer picks the units from the directory and stores their ids, and shows one that is retired as 已停用或不存在的組織, never its id. The `setEdgeCondition` command takes `valueOptions`, names for the line's label, and `readConditionLabel` the same as an optional fourth argument; the toolset's `set_edge_condition` refuses an id the directory does not have, given or kept from before, and any id while the directory is empty. Only the listed units match, not the ones below them. A field switched to or from an `org_unit` field no longer keeps the old value. Stored conditions are unchanged, and the engine needs no new operator: the 0.34.0 API already runs these conditions | `v0.35.0` |
| An `org_unit` form value is stored trimmed and in lower case, the way the directory spells the id, on submit, resubmit, an approver's fill and a `SET_FORM_FIELD` write. The API still accepts any uuid spelling; before, `ABC…` found the same unit as `abc…` but did not match a condition on it. A host that compares the stored value with an id it sent in another spelling has to ignore case. The list query's field filter matches the spelling it is given and the stored one, so filters keep finding both old and new cases. **Before upgrading**, look for upper-case org unit ids typed by hand into a template's conditions (the designer's picker writes them in lower case): a new case no longer matches those. Cases already stored are not rewritten, so one running with an upper-case id still does not match a lower-case condition until its value is corrected. No migration, no export change | `v0.35.0` |
| SLA notices go to the members who still have to sign a `PARALLEL_ALL` / `PARALLEL_ANY` / `QUORUM` task, also after others signed it. A timeout `AUTO_APPROVE` signs as one of those members, at most once per such task (a failed attempt can be tried again; `SEQUENTIAL` turns still time out one by one), and `ESCALATE` moves one of their seats once. `payload.assigneeMemberId` of an `SLA_WARNING` / `SLA_OVERDUE` notice is its recipient, never `null`. **Behaviour change** (no export changes, no migration): the first scan after the upgrade sends the notices that running cases missed (overdue, already signed by someone) and can run their timeout action | `v0.35.0` |
| Reusable comments (opt-in: `BPMRootRuntimeOptions.commentPhrasesEnabled`, default `false`), private to each member: under the comment box of 同意 / 拒絕 / 退回 / 轉派 (instance page) and of 同意 / 拒絕 (notification drawer), a click puts one of the member's own phrases in, 存成常用意見 keeps what is typed and 編輯 deletes (after a confirmation). New table `member_comment_phrases` and migration `CommentPhrases0000000041000`, `CommentPhraseModule` / `CommentPhraseService` / `CommentPhraseEntity`, GraphQL queries `commentPhrasesEnabled` / `myCommentPhrases` and mutations `addCommentPhrase` / `deleteCommentPhrase` (signed-in member, own rows only), client `readCommentPhrasesEnabled` / `listMyCommentPhrases` / `addCommentPhrase` / `deleteCommentPhrase` / `CommentPhraseRecord`, shared `COMMENT_PHRASE_MAX_LENGTH` (200) / `COMMENT_PHRASE_MAX_COUNT` (30). While off, the three phrase operations answer 403, nothing reads or writes the table and deciding is as before. **To turn it on, run the migration first** (see [Upgrading from 0.34.x](#upgrading-from-034x)); against an older API the phrases stay hidden. A host that maps permissions per operation has these four to add; one that lists its entities itself must add `CommentPhraseEntity` | `v0.35.0` |
| Launch-form drafts (opt-in: `BPMRootRuntimeOptions.launchFormDraftsEnabled`, default `false`): 「存草稿」 on the launch page keeps the form unfinished and unchecked, one per member and template, private to the member. Opening the template again fills the form from it (on a newer version, only the fields that still fit); submitting or 「捨棄草稿，重新填寫」 (after a confirmation) deletes it; submitting keeps a draft that another tab saved since this one read or saved it. New table `launch_form_drafts` and migration `LaunchFormDrafts0000000042000`, `LaunchFormDraftModule` / `LaunchFormDraftService` / `LaunchFormDraftEntity`, GraphQL queries `launchFormDraftsEnabled` / `myLaunchFormDrafts` and mutations `saveLaunchFormDraft` / `deleteLaunchFormDraft` (signed-in member, own rows only), client `readLaunchFormDraftsEnabled` / `readMyLaunchFormDraft` / `saveLaunchFormDraft` / `deleteLaunchFormDraft` / `readLaunchFormVersion` / `LaunchFormDraftRecord` / `LaunchFormVersionRecord`, shared `LAUNCH_FORM_DRAFT_MAX_LENGTH`. While off, the three draft operations answer 403, nothing reads or writes the table and the launch page is as before. **To turn it on, run the migration first** (see [Upgrading from 0.34.x](#upgrading-from-034x)); against an older API the button stays hidden. The launch page waits at most 5 seconds for the draft, then shows the blank form without the button. A host that maps permissions per operation has these four to add, and, if its guard also covers resolve fields, `LaunchFormDraftResolver.formDataJson` and `.attachments`; one that lists its entities itself must add `LaunchFormDraftEntity` | `v0.35.0` |
| Who signs, before submitting (opt-in: the host sets `BPMRootRuntimeOptions.submissionApproverPreviewEnabled: true`, default `false`): queries `submissionApproverPreview(templateId, formDataJson, initiatorOrgUnitScopeIds?, title?)` → `{ complete, routeUnresolved, stages: [{ nodeId, label, order, status, memberIds, decisionPolicyType, mayChange, mayBeSkipped }] }` (`status`: `RESOLVED` / `DECIDED_LATER` / `UNRESOLVED` / `UNKNOWN`, the last when expression time ran out) and `submissionApproverPreviewEnabled`; `WorkflowEngineService.previewSubmissionApprovers`; client `previewSubmissionApprovers`, `readSubmissionApproverPreviewEnabled` and their record types; `InstanceNewView` shows 「看後面由誰簽」. It finds people with the engine's own lookups and stores nothing. It never returns a condition or a reason. Off: the first query answers 403 and the page shows no button. No migration — see docs/11 §2j | `v0.35.0` |
| Host option to let lower-graded delegates sign manager-chain stages: `BPMRootRuntimeOptions.managerChainDelegateGradeCheckEnabled` (default `true`, the check as before). `false` applies a delegation on an `ORG_MANAGER_CHAIN` stage whatever the position levels, a delegate without one included, and records no `skippedDelegations`. The level check on manual transfers and administrator reassignments, the applicant exclusion and the dedupe are unchanged. No migration | `v0.35.0` |
| Host option to keep the approver when their delegate is the applicant: `BPMRootRuntimeOptions.keepPrincipalWhenDelegateIsInitiator` (default `false`, as before). `true` leaves the seat with the approver when their delegation ends at, or passes through, the applicant or the submitter, on every kind of stage; a delegate the stage keeps out for another reason is treated as before. `skippedDelegations` then carries entries with the new reason `AGENT_IS_INITIATOR` (`{ principalMemberId, agentMemberId, excludedMemberId, reason }`, no levels), also on the `TASK_CREATED` of an ad-hoc task, so a consumer that reads the levels must check `reason` first. No migration | `v0.35.0` |
| Move an open stage to a peer stage (docs/33; opt-in per stage, default off). `UserTaskNodeData.stageMove` (`StageMoveConfig`: `targetNodeIds`, `formFieldKeys?`), checked at publish by `readStageMoveIssues`. `WorkflowEngineService.moveTaskToStage` and `listStageMoveTargets` are for host server code; there is no GraphQL operation. New refusal codes `STAGE_MOVE_ERROR_CODES` and activity event `TASK_STAGE_MOVED` (also a new value of the GraphQL enum `ActivityLogEventType`), shown on the case timeline. No migration. An older engine ignores the setting and cannot read a `TASK_STAGE_MOVED` row through GraphQL, so do not roll back once a case has been moved | Not yet released |
| Static text fields (文字標籤): a new form field type `static_text` (`StaticTextFieldDefinition`, `isStaticTextFieldDefinition`, `STATIC_TEXT_MAX_LENGTH` = 2000), added from the builder's 其他 group. It shows its `text` on the filling and read-only pages: plain text with line breaks kept, `http://`, `https://` and `mailto:` addresses as links, HTML as typed. `label` only names it in the designer. It holds no value: the renderer sends none, the engine drops one sent for it, and it cannot be required, hidden, filtered on, part of a case title, read by a condition or an expression, bound to an option source or webhook, written by `SET_FORM_FIELD` or filled in by an approver; the publish check refuses these. `visibleWhen` and a node's 顯示／隱藏 apply. Not a table column type. New `FormFieldProps.text`, `FieldAccessIssueCode` `approverFilledFieldStaticText` and the matching `WORKFLOW_LINT_MESSAGES` entry. No migration; existing forms do not change. **Upgrading:** an exhaustive `switch` or `Record` over `FormFieldDefinition['type']` or `FieldAccessIssueCode` needs the new member, and a host that walks `schema.fields` to list values (its own case page, print or export) should skip these fields. **Upgrade the API and every client before publishing a form that uses it**: an older API refuses the form, and an older client shows an empty input | Not yet released |
| A DataSource option can link to the page it stands for: `FormFieldOption.href?: string \| null`, returned by the host's `query` / `resolve`, stored in the option snapshot and served as `BPMFormFieldOption.href`. On read-only pages a chosen option with a site-relative path or an `http(s)` URL is a link that opens a new tab; any other value stays plain text, and a field whose options carry no safe `href` looks as before. Filling in is unchanged. The link grants nothing: the target page checks its own permission. No migration; a case submitted before the source returned `href` has no link until its option is resolved again. **Upgrade the API before the client**: the new client selects `href`, and an older API fails the option queries | Not yet released |
| Read any number of cases at once, for host server code. New `WorkflowEngineService.listTasksByInstanceIds(instanceIds, scope?)` and `listActivityLogsByInstanceIds(instanceIds, scope?)`, and a third argument on the existing read, `listApprovalInstancesByIds(ids, scope?, { batched: true })` (`ListApprovalInstancesByIdsOptions`); see "Reading many cases". New `AttachmentSupplementEligibilityService.listSupplementPositionInstanceIds(instances, memberId)`. `listApprovalInstancesByIds` without the option, every other read and GraphQL are unchanged. No migration | Not yet released |
| Startup warning for migrations that were not run: `BPMRootModule` compares `BPM_CORE_MIGRATIONS` with the table TypeORM records them in (`migrationsTableName` and `schema` of the default `DataSource` are honoured) and logs one warning naming what is missing. It only reads and logs: nothing is migrated and the boot never fails on it. It stays silent when none of them is recorded there, since the host then keeps BPM's record elsewhere. A host that applied a migration's SQL under a name of its own sees it listed as missing. No export changes, no migration | Not yet released |
| Long inline messages wrap in every BPM page (errors, notices, publish problems). Mezzanine's `InlineMessage` keeps its text on one line: up to `@mezzanine-ui/react` 1.14 a long message ran past its box, from 1.15 it is cut with an ellipsis. The pages wrap it in CSS, so this holds on every supported Mezzanine version. The workspace itself moves to `@mezzanine-ui/react` 1.15.0 / `core` 1.6.2; the peer range stays `>=1.0.0`. No export changes, no migration | Not yet released |
| Delegation pages (`DelegationsView`, `AdminDelegationsView`; issue #332). A start or end date without a time is refused with an error on the field; it used to be saved as "now" / "no end", so the delegation took effect at once. Leaving a field empty still means that, and the end field now says so in its placeholder. Revoking asks first and confirms when done. The list names members through `resolveMembers` for the ids it shows, instead of the capped `searchMembers('')` result; a host's `BPMMemberResolver.resolveMany` therefore gets one more call per list load (one per member, up to 20, when that call fails). Errors while creating show inside the window instead of behind it. No export changes, no migration | Not yet released |

### Upgrading from 0.34.x

No host code changes are needed. Reusable comments, launch-form drafts and the approver preview are **off unless the host sets `BPMRootRuntimeOptions.commentPhrasesEnabled` / `launchFormDraftsEnabled` / `submissionApproverPreviewEnabled` to `true`**; while the first two are off the API never reads or writes their tables, so it boots and runs without the migrations. The preview needs no migration.

1. **Run migrations `CommentPhrases0000000041000` and `LaunchFormDrafts0000000042000`.** They are in `BPM_CORE_MIGRATIONS`, so a host whose deploy step calls `runMigrations()` needs nothing extra. **A host that keeps its own migration list must add them**, before it turns the feature on. Each only adds a table.
2. **A host that lists its TypeORM entities itself** (no `autoLoadEntities`) must add `CommentPhraseEntity` and `LaunchFormDraftEntity` before it turns the feature on.
3. **Permission mapping.** A host that maps resolver metadata to its own permissions has ten new signed-in-member operations: the queries `commentPhrasesEnabled`, `myCommentPhrases`, `launchFormDraftsEnabled`, `myLaunchFormDrafts`, `submissionApproverPreviewEnabled` and `submissionApproverPreview`, and the mutations `addCommentPhrase`, `deleteCommentPhrase`, `saveLaunchFormDraft` and `deleteLaunchFormDraft` (plus the resolve fields `LaunchFormDraftResolver.formDataJson` and `.attachments` if its guard covers them).
4. **What a draft keeps.** The whole launch form as filled in, unchecked (values of every field, personal or sensitive ones included, and the ids of uploaded files), with the member id, template, template version and times, in `launch_form_drafts`. Only its owner can read it through the API. **Nothing clears it on its own**: a draft stays until its owner submits or discards it, or its template row is deleted. A host with a retention rule has to clear the table itself. Turning drafts off later keeps the stored rows.

### Upgrading from 0.32.x

No host code changes are needed on TypeORM 0.3.25 or later, unless the host keeps its own migration list or TypeORM entity list, maps permissions per operation or binds a `workflowReadPolicy`.

1. **Run migration `TemplateViewerGrants0000000040000` before the new API serves traffic.** It is in `BPM_CORE_MIGRATIONS`, so a host whose deploy step calls `runMigrations()` needs nothing extra. **A host that keeps its own migration list must add it.** It only adds a table, so the previous API version keeps working on the migrated schema.

   If it is skipped, these fail with a server error even though no grant has been set:
   - for readers without read-all: the case list (view `ALL`), its count and page info; the batch reads `approvalInstancesByIds` and `taskDecisionsByTaskIds`, participant or not; and, on a case they take no part in, `approvalInstance`, the queries for its tasks, task candidates, decisions, tokens, activity and ad-hoc directives, `canRecallApprovalInstance`, `recallableTaskId` (only with `signerRecallEnabled`), `signatures` and `verifySignatureChain` (instead of 404);
   - for any reader, read-all included: an attachment download or preview URL on a case they take no part in (instead of 404);
   - retiring an org unit (`orgUnitRetirementImpact` and `deleteOrgUnit`) and `deletePosition`, for everyone.
2. **Upgrade the packages together, API first.** The new client's `readOrgUnitRetirementImpact` selects `templateViewerGrantCount`, and the designer's 可查看的部門與職位 section uses the new operations; an old API fails those requests.
3. **Permission mapping.** A host that maps resolver metadata to its own permissions has five new administrator-only operations: the queries `approvalTemplateViewerGrants`, `approvalTemplateViewerGrantsAllowed` and `approvalTemplateViewerGrantMemberCount`, and the mutations `addApprovalTemplateViewerGrant` and `revokeApprovalTemplateViewerGrant`.
4. **A host with a `workflowReadPolicy`:** once grants exist, the policy is also asked for readers who hold one, with or without read-all. Make sure it does not answer `[]` merely because the reader lacks read-all.
5. **A host that lists its TypeORM entities itself** (no `autoLoadEntities`) must add `ApprovalTemplateViewerGrantEntity` to use viewer grants. Left out, case reads and org unit / position deletion work as before, with a warning in the log, and only the grant administration operations fail.
6. **The designer mounted without `<AuthProvider>`** keeps working; the 可查看的部門與職位 section stays hidden there, for administrators too.
7. **TypeORM 0.3.25 or later is required** by `@rytass/bpm-core-nestjs-module` (peer `typeorm`, previously `>=0.3.0`). The member cache overwrites a row only when it was not fetched later (`overwriteCondition`); an earlier TypeORM drops that condition without an error, so a slow lookup can put older member metadata back. A host on 0.3.25 or later, 1.x included, needs nothing.

### Upgrading from 0.31.x

No host code changes are needed. There is one deploy step, which is required:

1. **Run migration `TaskDecisionRecalledAt0000000039000` before the new API serves traffic.** It is in `BPM_CORE_MIGRATIONS`, so a host whose deploy step calls `runMigrations()` (see `docs/11-consumer-quickstart.md` § 4) needs nothing extra. **A host that keeps its own migration list must add it.** The previous API version keeps working on the migrated schema.

   If it is skipped, the new API still boots without a warning, but every read and write of `task_decisions` fails with `Internal server error`: approving, rejecting, returning, transferring and the task-decision queries. This hits every host, also one with `signerRecallEnabled` off. Running the migration fixes it.
2. **Rolling deploys with `signerRecallEnabled` on (optional).** A recall handled by an API instance of the previous version after the migration ran leaves `recalled_at` NULL, and the migration's backfill runs only once. When the last old instance is gone, run the same statement again; it only touches rows that are still NULL, so it can be repeated:

   ```sql
   UPDATE "task_decisions" AS "decision"
   SET "recalled_at" = "log"."created_at"
   FROM "activity_logs" AS "log"
   WHERE "log"."event_type" = 'TASK_RECALLED'
     AND "log"."task_id" = "decision"."task_id"
     AND "log"."payload" ->> 'decisionId' = "decision"."id"::text
     AND "decision"."recalled_at" IS NULL;
   ```

### Upgrading from 0.25.x to 0.26.0

Compared export by export against the published `0.25.6` declarations, the four packages only add: new subpaths (`bpm-core-shared/form-command`, `/form-references`, `/form-toolset`, `bpm-core-client/ai-conversation`), new symbols and new optional props, fields and parameters. The one removal is `@rytass/bpm-core-react/views/templates/compose`. Peer dependency ranges are unchanged. What a host has to do:

1. **Upgrade all four packages together.** The new UI reads GraphQL fields only the new API serves (`formVersionIndex`, `releaseNote`, `updatedByMemberId`, the AI conversation queries); a new `@rytass/bpm-core-react` against an old API fails those queries.
2. **Run the three new migrations** before the new API serves traffic: `AiConversations0000000034000`, `TemplateUpdatedBy0000000035000`, `TemplateVersionReleaseNote0000000036000`. They are in `BPM_CORE_MIGRATIONS`, and the BPM TypeORM config keeps `migrationsRun: false`, so the host's deploy step runs them (see `docs/11-consumer-quickstart.md` § A.4).
3. **Compose wizard:** a host that mounts `pages/templates/compose` or links to `/templates/compose` needs nothing — the page redirects to `/templates?create=1`. A host that renders `TemplateComposeWizardView` (or uses anything else from `views/templates/compose`) removes it and links to the template list with `?create=1`.
4. **Turbopack scope hoisting — only for hosts that compile the library source.** A host that consumes the published `dist` needs no change: a Next 16.4.6 host on `@mezzanine-ui/react` 1.10.0 mounting the same page shims as `apps/client`, built for production with and without `transpilePackages`, rendered the 申請表單 tab's option table normally. A host that imports `@rytass/bpm-core-react` from its source through tsconfig paths, as `apps/client` does, crashes in a production build when a select field is picked in the form designer (`useTableContext must be used within a Table component`: scope hoisting instantiates Mezzanine's `TableContext` module twice). Such a host sets `experimental: { turbopackScopeHoisting: false }` in `next.config.js`, as `apps/client` does; `next dev` never shows the crash.
5. **Host end-to-end tests of the designer page** need updating: the page is five tabs selected by `?tab=`, the 綁定表單版本 picker and the 編輯表單 drawer are gone, 試跑 lives only in the 檢查與發布 tab, and AI 助理 is a floating button at the bottom right.
6. **What end users see change:** the designer page as above; a form narrower than 600px renders as one labelled column; and third- or half-width fields put their label above the input.

`WorkflowCommand` gains two command types, `duplicateNode` and `setUserTaskAllowReturn`. Code that switches exhaustively over `command.type` with a `never` check needs the new cases; everything else compiles unchanged.

---

## Maintenance Contract

When you edit ANY of the following, you MUST also edit this file:

- `libs/shared/src/**`
- `libs/bpm-core-client/src/**`
- `libs/bpm-core/src/**` (exposed as `@rytass/bpm-core-nestjs-module`)
- `libs/bpm-core-react/src/**`
- Any `package.json` `exports` map, `tsconfig.base.json` paths, or `vite.config.ts` `PLANNED_ENTRIES` for the four libs above

If a symbol moves between packages, both the source and destination sections need updating.

Bump the "Last verified against" line at the top to the current version of each affected package after editing.

---

## Publish Procedure (DO NOT SKIP)

### Versioning and changelogs — always `nx release`, never a manual bump

**Do not hand-edit `version` in `libs/*/package.json`.** `nx release` (config in
`nx.json`) owns the version numbers, the per-package `CHANGELOG.md` files, the git
tags and the GitHub releases for **all four** published packages. A manual bump
silently skips the changelog, so consumers get a release whose `CHANGELOG.md`
still ends at the previous version.

Release in separate processes — this is how v0.14.0 shipped:

```bash
npx nx release --dry-run        # review the resolved version and changelog
npx nx release --skip-publish   # version, changelogs, commit, tag, push, GitHub release
pnpm nx run-many -t build -p shared,bpm-core,bpm-core-client --skip-nx-cache
npx nx release publish --otp=<6 digits>   # a second process: build, publish
```

Then confirm every package reached the registry; the exit code is not enough:

```bash
for p in bpm-core-shared bpm-core-nestjs-module bpm-core-client bpm-core-react; do
  curl -s -o /dev/null -w "$p %{http_code}\n" \
    "https://registry.npmjs.org/@rytass%2F$p/<version>"   # 404 = never published
done
```

The one-command form `npx nx release --otp=<6 digits>` also exists, but on
v0.13.5 it exited 0 with three packages never published: inside one process the
build after the version bump hit an nx cache entry written before it, so `dist`
still carried the old version. An OTP that starts with `0` cannot be passed as
`--otp=` (nx parses it as a number). CLAUDE.md → Releasing has the full
mechanism and the recovery path.

While the packages are on 0.x, `version.adjustSemverBumpsForZeroMajorVersion`
is `true`, so bumps follow the 0.x convention: `BREAKING CHANGE:` resolves to a
minor bump rather than 1.0.0, and `feat:` to a patch. See CLAUDE.md →
Releasing for the trade-off that was accepted.

All four packages form **one fixed version set**: a shared version number, a
`v{version}` tag, one workspace `CHANGELOG.md`, one GitHub release, and a
per-package `CHANGELOG.md` each. `prepublish-check` (typecheck + lint + build +
publint, plus test for `bpm-core` and `bpm-core-client`) runs for all four before
versioning.

The trade-off of a fixed set is that any change bumps every package, so
`bpm-core-react` gets a new version even for a backend-only change. That is
deliberate: versioning it on its own cadence is what let it drift to 0.8.0 while
the core packages sat at 0.7.0.

Inter-package `peerDependencies` ranges are rewritten automatically, because
`version.preserveMatchingDependencyRanges` is `false`. Do not hand-maintain the
`@rytass/bpm-core-*` ranges. Aligning the set at 0.9.0 also collapsed
`bpm-core-react`'s accumulated `^0.4.0 || ^0.5.0 || ^0.6.0 || ^0.7.0` into a
single `^0.9.0`.

`release.conventionalCommits.useCommitScope` is **`false` on purpose**. With
nx's default (`true`), only commits whose scope matches a *project* name count
toward the bump and everything else is forced to `patch` — and this repo scopes
commits by domain (`feat(template)`, `fix(calendar)`), which made a three-feature
release resolve to `patch`. Do not remove it.

### Releasing from GitHub Actions — `release.yml`

`.github/workflows/release.yml` runs the same sequence without an npm token or
an OTP on the machine that starts it. It is started by hand (Actions → Release →
Run workflow, on `main`) with an exact version. `dry_run` is on by default and
only runs the checks and prints the version and changelog.

With `dry_run` off, the first job runs `nx release <version> --skip-publish`
(commit on `main`, tag, GitHub release); the second builds from that tag and
submits the four packages with `npm stage publish`. **They are not installable
until a maintainer approves each one with 2FA** under Staged Packages on
npmjs.com. Then confirm the registry with the loop above.

Approving also works from a terminal signed in with `npm login`: read the ids
with `npm stage list <package>`, then run `npm stage approve <stage-id>` in the
order shared, nestjs-module, client, react. Add `--otp=<6 digits>` where npm
cannot prompt, as it otherwise ends with `EOTP`. On v0.34.0 one code approved
all four. A package still `validating` is not ready to approve.

Setup, once per package, by an npm maintainer (npm 11.15 or later):

```bash
for p in shared nestjs-module client react; do
  npm trust github @rytass/bpm-core-$p --repo Rytass/BPMCore \
    --file release.yml --allow-stage-publish --yes; sleep 2
done
```

- npm drops a new trusted publisher that has no successful publish within 2 days,
  so do this right before a release, not ahead of time.
- npm trusted publishing works on GitHub-hosted runners only, so this workflow
  must not move to the self-hosted runners `ci.yml` uses.
- The release commit is pushed with the workflow's own token, which starts no
  other workflow: CI does not run on that commit.
- If staging fails, re-run only the failed job; the version, tag and GitHub
  release already exist. npm refuses a version that is already staged, so
  approve or reject that one on npmjs.com first.

### Publishing — `nx release publish`

```bash
npx nx release publish        # only to retry a failed publish; add --dry-run first
```

This is the last step of the sequence above, and also the retry when publishing
failed on its own (an expired OTP, a registry 5xx) after versioning, tagging and
pushing are already done. Rebuild by hand first
(`pnpm nx run-many -t build -p shared,bpm-core,bpm-core-client --skip-nx-cache`).

Each project declares its own `nx-release-publish.packageRoot`, so this publishes
every package from the correct directory. `targetDefaults` adds
`dependsOn: ["build"]` to that target, so `dist` is rebuilt from the *new*
version before anything is pushed to the registry — without it the three
`dist`-based packages publish the previous build, because the only other build
in the pipeline is `prepublish-check`, which runs before versioning. nx merges
`targetDefaults` into the implicit publish target rather than replacing it, so
its own `^nx-release-publish` topological ordering is preserved.

Passing `--projects` or `--groups` sets `excludeTaskDependencies`, which drops
that rebuild. Build by hand first if you ever narrow a publish. The two builders still emit to
different places, and that difference is now expressed in config rather than in
two hand-run procedures — mixing them up by hand has already caused a broken
0.1.3 release that had to be deprecated.

| Package                            | Builder            | `packageRoot`            |
| ---------------------------------- | ------------------ | ------------------------ |
| `@rytass/bpm-core-shared`          | `@nx/js:tsc`       | `dist/libs/shared`       |
| `@rytass/bpm-core-nestjs-module`   | `@nx/js:tsc`       | `dist/libs/bpm-core`     |
| `@rytass/bpm-core-client`          | `@nx/js:tsc`       | `dist/libs/bpm-core-client` |
| `@rytass/bpm-core-react`           | Vite library mode  | `libs/bpm-core-react`    |

The three `@nx/js:tsc` packages publish from `dist/libs/<pkg>` because
`generatePackageJson: true` writes the consumer-facing manifest there, with
`main` pointing at compiled `.js`. **Never** `cd libs/<pkg> && npm publish` for
those three — the source manifest points `main` at `./src/index.js` but the
directory ships only `.ts`, so the tarball is non-functional. `bpm-core-react` is
the opposite: Vite emits into `libs/bpm-core-react/dist/` and its in-tree
manifest already has `files` and `main` pointing there, so the lib directory *is*
the package root.

The two `packageRoot` shapes are deliberate, not an inconsistency to tidy up.
Unifying on `dist` would mean rewriting the 40-plus `./dist/...` entries in
`bpm-core-react`'s `exports` map and adding a step to copy its manifest and
CHANGELOG into the output — reintroducing exactly the "metadata in the output
directory has to be kept in sync" problem that made stale-`dist` publishes
possible in the first place.

There is no post-build manifest fixup step. `tools/publish/finalize-dist-package.mjs`
used to inject `"type": "commonjs"` into the dist manifest; as of nx 22.7.1
`generatePackageJson` emits that field itself, verified by clean-rebuilding all
three packages, so the script and its `finalize-dist` targets were removed.
`pkg-quality` (publint) now depends directly on `build`.

### Consumer setup gotchas

Hosts that consume `@rytass/bpm-core-react` through pnpm (strict mode) need this in their `next.config.js`, otherwise Next 16 Turbopack fails to resolve transitive peer deps like `@rytass/bpm-core-client/workflow` from inside the pnpm-isolated bpm-core-react dir:

```js
/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ['@rytass/bpm-core-react'],
};
```

This is documented in `libs/bpm-core-react/README.md` and reproduced verbatim in `docs/11-consumer-quickstart.md` so consumers do not stumble on it.

A host that compiles the library **source** (tsconfig paths into a checkout, as `apps/client` does) also needs Turbopack scope hoisting off, or a production build crashes when the form designer shows an option table; hosts on the published `dist` do not (see "Upgrading from 0.25.x to 0.26.0", item 4):

```js
module.exports = {
  experimental: { turbopackScopeHoisting: false },
};
```

---

## Package Map

```
shared  ◄─── client  ◄─── react
   ▲
   └─────── nestjs-module
```

| Package | Runtime | Layers depending on it |
|---|---|---|
| `@rytass/bpm-core-shared` | Pure TS types | client + react + nestjs-module |
| `@rytass/bpm-core-client` | fetch (browser + Node 20+) | react |
| `@rytass/bpm-core-nestjs-module` | NestJS backend | host apps only |
| `@rytass/bpm-core-react` | React 18+/19 | host apps only |

---

# 📦 `@rytass/bpm-core-shared`

Type contracts plus pure runtime helpers (no I/O, no framework). The root and the subpath modules export runtime values as well as types: the field-permission helpers, the `WORKFLOW_LINT_MESSAGES` builders and the graph, command and toolset functions listed below.

## `@rytass/bpm-core-shared` (root)

Re-exports the ten subpath modules listed below, plus the identity and organization contract types and the field-access helpers in the tables that follow. There are no `identity`, `organization` or `field-access` subpaths: none appears in the `exports` map, so `@rytass/bpm-core-shared/identity`, `@rytass/bpm-core-shared/organization` and `@rytass/bpm-core-shared/field-access` do not resolve.

| Name | Kind | Purpose |
|---|---|---|
| `MemberMetadata` | interface | Display-time member metadata |
| `MemberMetadataCacheEntry` | interface | Cached metadata + TTL |
| `OrgUnitType` | type | `'COMPANY' \| 'DIVISION' \| 'DEPARTMENT' \| 'TEAM'` (uppercase, the GraphQL wire format) |
| `ManagerResolutionScopeType` | type | `'MEMBER' \| 'ORG_UNIT' \| 'POSITION'` |
| `DEFAULT_BPM_ORGANIZATION_TIME_ZONE` | const | `'Asia/Taipei'` — the zone BPM reads "today" in against organization effective dates when the host sets no `organizationTimeZone`; shared by the engine and the React designer. Released in v0.21.1 |
| `OrgUnit` | interface | Org-unit node |
| `Position` | interface | Position |
| `Membership` | interface | member × orgUnit × position relation |
| `ManagerResolution` | interface | "Who is whose manager" rule |

### Field access (root only)

Helpers over `UserTaskNodeData.fieldAccess`. They live in `libs/shared/src/lib/field-access.ts` and are exported from the package root only. Only top-level `fieldKey`s are addressed; a table field is set as a whole. None of them reads the deprecated `fieldPermissions`.

| Name | Kind | Purpose |
|---|---|---|
| `ResolvedFieldAccess` | interface | `{ editable, visible }` — what a viewer may do with one field |
| `readNodeFieldAccess(node)` | function | The node's `fieldAccess`, tolerant of a bad draft: a non-array reads as `[]`, entries that are not objects or lack a non-empty `fieldKey` string are skipped, the first entry per `fieldKey` wins, an unknown `fill` reads as `NONE` and an unknown `display` as `SHOW` |
| `readTopLevelFieldKey(fieldPath)` | function | The top-level form field a path addresses: `items.price` and `items[0]` both read `items` |
| `readFormFieldPathTopLevelKey(fieldPath)` | function | The top-level form field a `SET_FORM_FIELD` `fieldPath` writes, read the way the engine writes it: an optional leading `form.` / `formData.` segment is dropped and segments are trimmed, so `form.amount` reads `amount`. The publish lint uses it to refuse a system node writing an approver-filled field |
| `FieldAccessFillUnit` | interface | `{ fieldKey, columnKey, fill }`: one thing an approver may fill at a node. `columnKey: null` is the whole top-level field; a string is one column of a table field (ADR 27 §4(a)) |
| `readNodeFillUnits(node)` | function | Every fill unit the node grants. A `columns` entry gives one unit per listed column and ignores its own `fill`; any other entry gives one whole-field unit unless `fill` is `NONE` |
| `readNodeFillableFieldKeys(node)` | function | Top-level `fieldKey`s with at least one fill unit at the node, whole or per column |
| `readNodeRequiredFieldKeys(node)` | function | Top-level `fieldKey`s granted whole at `fill === 'REQUIRED'`. Per-column `REQUIRED` is not enforced |
| `readApproverFilledFieldKeys(definition)` | function | Union of the fillable keys of every user task — the fields filled in by approvers rather than the applicant |
| `readRevealedFieldKeys(definition, nodeIdsWithNonAdhocTask)` | function | Union of the fillable keys of the user tasks among the given node ids (nodes that already produced a non-ad-hoc task); ids that are missing or not a user task are skipped |
| `resolveFieldAccess({ definition, fieldKeys, isAdhocTask, nodeId, revealedFieldKeys })` | function | `Record<fieldKey, ResolvedFieldAccess>` for `fieldKeys`. First match wins: (1) the non-ad-hoc task's node lists the field → `visible` is `display === 'SHOW'`, `editable` is `fill !== 'NONE'`; (2) an ad-hoc task's node lists it → configured visibility, never editable; (3) an approver-filled field → read-only, visible once revealed and hidden before; (4) anything else → visible, read-only |
| `omitFormDataKeys(formData, keys)` | function | Copy of `formData` without `keys` |
| `overlayStoredFormDataKeys(submitted, stored, keys)` | function | `submitted` with each of `keys` replaced by the stored value when `stored` has it as an own property, and left out when it does not |
| `isFormDataValueEmpty(value)` | function | `true` for `undefined`, `null`, a blank string and an empty array; `false` for `false`, `0`, `NaN` and objects |

### Field access lint (root only)

The field access publish rules as structured issues, in `libs/shared/src/lib/field-access-lint.ts`, exported from the package root only. The backend publish lint maps each issue to its `message` (a `WORKFLOW_LINT_MESSAGES` line, so the lint output is unchanged), and the designer reads the same issues to place them on fields and nodes. The early-read rule (`approverFilledFieldReadEarly`) is not here: it needs every node's expression sources and stays in `TemplateService`.

| Name | Kind | Purpose |
|---|---|---|
| `FieldAccessIssue` / `FieldAccessIssueCode` | interface / type | `{ code, fieldKeys, message, nodeIds }`. `code` names the `WORKFLOW_LINT_MESSAGES` key the message comes from; `fieldKeys` lists the offending field first (`applicantRuleReadsApproverFilled` lists the applicant's field, then the approver-filled one); `nodeIds` is in definition order where there are two |
| `UserTaskFillConflict` | type | `'autoApprove' \| 'groupPolicy' \| 'managerChainReached' \| 'skipNode'` |
| `readUserTaskFillConflicts(node)` | function | Why the node cannot let its approver fill fields in: `PARALLEL_ALL` / `QUORUM`, `sla.onTimeout: AUTO_APPROVE`, `excludeInitiator.whenEmpty: SKIP_NODE`, and a manager chain that can skip the whole stage when its start already qualifies (`skipWhenStartReached: true` or a `CHAIN_CONTINUATION` start; reported as `'managerChainReached'`, the `fieldAccessManagerChainReached` line). Read whether or not the node fills anything in |
| `readNodeFieldAccessIssues(node)` | function | One user task's issues in lint order: the deprecated `fieldPermissions` key, an invalid `fieldAccess` (which stops there), duplicates, fill with `display: 'HIDE'`, then the fill conflicts when the node fills a field in |
| `readDefinitionFieldAccessIssues(definition)` | function | A `SET_FORM_FIELD` serviceTask writing an approver-filled field, then two fill nodes that can both run in one case and fill the same unit: the same whole field, or the same column of a table field (`approverFilledMultipleFillNodesOnPath`; two nodes filling different columns of one table pass, ADR 27 §4(a)) |
| `readFormFieldAccessIssues(definition, schema)` | function | The issues against the bound form: unknown `fieldKey`, a field the form will not let an approver fill in, `REQUIRED` on a boolean, an applicant's rule reading an approver-filled field, and a table column an approver fills in whose data-source dependent is not open to the same node (`readFieldAccessDependencyBreaks`). `schema: null` reads every `fieldKey` as unknown |
| `FieldAccessDependencyBreak` | interface | `{ fieldKey, sourceColumnKey, dependentColumnKey }`: a column of a table field that an approver fills in while a data-source column that reads it (a `ROW_FIELD` source, or an `EXPRESSION` source with a `row` reference) is not open to the same node (ADR 27 §4.3) |
| `FORM_FIELD_ACCESS_DEPENDENT_COLUMN_STALE` | error code (409) | Answered at decide when an approver changed a column of an approver-filled table, and a column that reads it is not open to the same node, so the dependent value cannot be re-resolved. The template was published before the dependency rule (ADR 27 §4.3). The code is the `code` of the response; the `APPROVER_FILL_ERROR_CODES` object that holds it is internal and not exported from the package root. Released in v0.23.0 |
| `FORM_FIELD_ACCESS_CELL_LOCKED` | error code (409) | Answered at decide when an approver-filled table in column mode (ADR 27 §4(a)) has a cell changed in a column that is not open to the approver's node. Nothing is written. The code is `extensions.originalError.code` of the GraphQL error, the same channel `readRequestErrorCode` reads. The message names the column and the 1-based row. Released in v0.23.0 |
| `FORM_FIELD_ACCESS_TABLE_ROWS_LOCKED` | error code (409) | Answered at decide when an approver-filled table in column mode has a row count or row order that differs from the stored rows: a row added, deleted or moved, or a stored table with rows sent as `null`. An approver may only change the open cells of the rows that exist (ADR 27 §4(a)). Same channel and status as `FORM_FIELD_ACCESS_CELL_LOCKED`. Released in v0.23.0 |
| `readFieldAccessDependencyBreaks(schema, units)` | function | The `FieldAccessDependencyBreak`s for one node's fill units against the bound form; `schema: null` or a table granted whole gives none |
| `readFormFieldFillIssues(field)` | function | Why one form field cannot be filled in by an approver (form rule, file upload); empty when it can. A field with `readonly: true` is refused like one with `readonlyWhen`: the fill screen would lock it. A data-source field or a table with a data-source column is approver-fillable (ADR 27 §4(b)); `approverFilledFieldDataSource` is no longer emitted, and the table dependency case is reported by `readFormFieldAccessIssues` instead |
| `readReachableWorkflowNodeIds(edges, startNodeIds, blockedNodeIds?)` | function | Nodes reachable from the start nodes without entering a blocked one, the start nodes included unless blocked; cycle-safe |
| `createWorkflowCoRunReader(definition)` | function | `(nodeId, otherNodeId) => boolean`: whether both nodes can run in one case (one reaches the other, or a parallel split sends each down its own branch) |
| `readWorkflowParallelBranchSets(definition, readReachable?)` | function | For every `parallelGateway` with at least two outgoing edges, one reachable-node set per outgoing edge (edge order). The branch half of `createWorkflowCoRunReader`, extracted unchanged; `readReachable` lets a caller pass a cached reader |
| `isOnOwnParallelBranch(branches, nodeId, otherNodeId)` | function | Whether one parallel split (one entry of `readWorkflowParallelBranchSets`) sends the two nodes down branches of their own: each is reachable only from a different outgoing edge. Two nodes in a row, on one branch, or both after the join are not |
| `isFieldAccessEntryValid(entry)` | function | Whether a stored entry is one the publish lint accepts: a non-blank `fieldKey` and a known `display` / `fill`. Stricter than `readNodeFieldAccess` (the engine's reader), which lets a whitespace `fieldKey` through; `setFieldAccessMatrix` checks entries with this one |
| `FIELD_ACCESS_DISPLAYS` / `FIELD_ACCESS_FILLS` | const | The accepted `display` / `fill` values, shared by the lint, the command and the assistant tool schema |
| `referencesFormField(expression, fieldKey)` | function | Whether a CEL expression reads the top-level field (`form.x`, `formData.x`, `form["x"]`, deeper steps and `has(...)` included; `myform.x` and `form.xy` do not count). Moved from the backend, which now imports it |

### Field access matrix (root only)

The designer's 欄位與關卡總覽, in `libs/shared/src/lib/field-access-matrix.ts`, exported from the package root only. It reads the same `field-access-lint` rules as the publish lint, so the two cannot disagree (pinned by `field-access-matrix.parity.spec.ts` in bpm-core).

| Name | Kind | Purpose |
|---|---|---|
| `readFieldAccessMatrix(definition, schema)` | function | `{ columns, rows, issues }`: one column per user task in flow order (topological; a loop is entered at the node the flow leads into first), one row per top-level form field (none without a form), and every publish-blocking field access issue apart from the early-read rule, in lint order |
| `FieldAccessMatrix` / `FieldAccessMatrixColumn` / `FieldAccessMatrixRow` / `FieldAccessMatrixCell` | interface | A column carries `stage` (1-based), `label`, `branchLabel` (the label of an edge from an exclusive gateway straight into the node), `fillConflicts` and its node-level `issues`. A row carries the `applicant` value, one cell per column, `fillNodeIds`, `fillBlockers`, its `issues`, `notices` and `tableColumns` (a table field's columns, `[]` otherwise). A cell carries `explicit` (the node's entry or `null`), `choice`, `effective`, `reason`, `columnFills` (the per-column grants of a column-mode entry, `[]` otherwise) and `disabledChoices` |
| `FieldAccessMatrixTableColumn` | interface | One column of a table field for the per-column rows: `columnKey` (the column's `fieldKey`) and `label` |
| `FieldAccessEffective` | type | `'FILL' \| 'READ_ONLY' \| 'NOT_SHOWN' \| 'HIDDEN' \| 'FILL_OPTIONAL' \| 'FILL_REQUIRED' \| 'FILL_COLUMNS'` (`FILL_COLUMNS`: a column-mode entry with at least one column; an empty one reads `READ_ONLY`). Without an entry, an approver-filled field reads `READ_ONLY` at a node that a fill node earlier in the column order reaches, `NOT_SHOWN` otherwise; an ordinary field reads `READ_ONLY` |
| `FieldAccessCellReason` | type | `'EXPLICIT' \| 'APPLICANT_FIELD' \| 'FILLED_EARLIER' \| 'NOT_YET_FILLED'` |
| `FieldAccessNotice` | interface | A non-blocking hint: `shownBeforeFilled` (a node explicitly shows an approver-filled field before anybody filled it in) |
| `FieldAccessChoice` / `FIELD_ACCESS_CHOICES` | type / const | What a cell offers: `DEFAULT` (no entry), `SHOW`, `HIDE`, `FILL_OPTIONAL`, `FILL_REQUIRED`, `COLUMNS` (column mode, table fields only) |
| `readFieldAccessChoice(entry)` | function | The choice an entry (or `null`) stands for; an entry with `columns` reads as `COLUMNS`, a hidden fill reads as the fill it asks for |
| `readFieldAccessEntryForChoice(fieldKey, choice)` | function | The entry a choice writes, `null` for `DEFAULT`; a fill is always `display: 'SHOW'`; `COLUMNS` writes `{ display: 'SHOW', fill: 'NONE', columns: [] }` |
| `updateFieldAccessColumnFill(entry, fieldKey, columnKey, fill)` | function | Sets one column's fill in a column-mode entry (`entry` may be `null`): `NONE` removes the column, any other fill replaces or appends it. Returns the new entry; the input is not mutated |
| `readTableColumns(field)` | function | The `FieldAccessMatrixTableColumn[]` of a table field (`[]` for any other field) |

Expression function contract (ADR 22 §3.5), root export only — released in v0.20.0:

| Name | Kind | Purpose |
|---|---|---|
| `BPMExpressionValueType` | type | `'bool' \| 'double' \| 'dyn' \| 'int' \| 'list' \| 'map' \| 'null' \| 'string'`: the CEL type a function parameter or result declares |
| `BPMExpressionValue` | type | A JSON value as a function receives and returns it |
| `BPMExpressionFunctionParameter` | interface | `name`, `type`, optional `description` |
| `BPMExpressionFunctionDescriptor` | interface | A function without its handler — what the designer, catalog and publish lint see: `name`, `label`, `description`, `parameters`, `returnType`, `builtIn` |
| `BPM_BUILT_IN_EXPRESSION_FUNCTION_NAMES` / `BPMBuiltInExpressionFunctionName` | const / type | The nine reserved built-ins: `abs`, `ceil`, `floor`, `lower`, `max`, `min`, `round`, `trim`, `upper` |
| `BPM_EXPRESSION_FUNCTION_NAME_PATTERN` | const | `^[a-z][A-Za-z0-9]*(_[A-Za-z0-9]+)*_v[0-9]+$`: host function names carry their version. Matching it is necessary, not sufficient: the registry also refuses a built-in name and a name starting with `true`, `false` or `null` (see `validateExpressionFunctions`) |

Expression use points and lint codes (ADR 22, docs/24 §2.2–§2.3, Phase 23 P2), in `libs/shared/src/lib/expression-usage-point.ts`, root export only — released in v0.20.0:

| Name | Kind | Purpose |
|---|---|---|
| `EXPRESSION_USAGE_POINTS` / `ExpressionUsagePoint` | const / type | The nine use points: `INITIATOR_POLICY`, `ENTRY_CONDITION`, `FLOW_CONDITION`, `APPROVER_RESOLVER`, `SERVICE_FORM_FIELD_VALUE`, `WEBHOOK_PAYLOAD`, `DELEGATION_CONDITION`, `DATA_SOURCE_BINDING`, `NOTIFY_WEBHOOK_BINDING` |
| `EXPRESSION_ROOT_IDENTIFIERS_BY_USAGE_POINT` | const | The root identifiers each use point evaluates with (`FLOW_CONDITION` adds `lastDecision`, `DELEGATION_CONDITION` adds `principal`, `INITIATOR_POLICY` is `env` / `initiator` / `subject`, the two bindings read `form` (and `row`)) |
| `EXPRESSION_USAGE_POINTS_WITHOUT_HOST_FUNCTIONS` / `allowsHostExpressionFunctions(usagePoint)` | const / function | The bindings, which may call only the built-ins |
| `isExpressionUsagePoint(value)` | function | Type guard |
| `EXPRESSION_LINT_ERROR_CODES` / `ExpressionLintErrorCode` | const / type | The twelve codes that refuse a publish (`EXPR_PARSE_FAILED` … `EXPR_FUNCTION_NOT_ALLOWED`) |
| `EXPRESSION_LINT_WARNING_CODES` / `ExpressionLintWarningCode` | const / type | The warnings: `EXPR_OPTIONAL_FIELD_WITHOUT_HAS`, `EXPR_OR_ABSORBS_ERROR`, `EXPR_HAS_NESTED_PARENT`, `EXPR_APPROVER_READS_FORM`, `EXPR_HIDDEN_FIELD_COPIED`, `EXPR_DIVISOR_IS_FIELD`, and (Phase 23 P4) `EXPR_LAST_DECISION_UNAVAILABLE` — an edge condition reads `lastDecision` but leaves a node that records no decision (anything but a `userTask`), so it is always `null` there; reported by the designer preview and analysis, not by `ConditionService` |
| `ExpressionLintCode` / `ExpressionLintSeverity` / `ExpressionLintIssue` | type / type / interface | One finding: `code`, `label`, `severity` (`'ERROR' \| 'WARNING'`), optional `subject` (an identifier only) |
| `isExpressionLintCode(value)` / `readExpressionLintSeverity(code)` | function | Type guard / the severity a code has |
| `formatExpressionLintIssue(issue)` / `parseExpressionLintLine(line)` / `ParsedExpressionLintLine` / `EXPRESSION_LINT_SUBJECT_PATTERN` | function / function / interface / const | The publish-lint line `<label>: <code>[ <subject>]` and its parser; a subject that is not an identifier is dropped, so a line never carries `'; '` |
| `UNKNOWN_EXPRESSION_DIALECT_LINT_MESSAGE` | const | `workflow.expressionDialect must be cel-legacy or cel-v2`, the line publish refuses an unknown dialect with |

### Form field filters (root only, ADR 25)

Approval-instance list filtering and sorting by form field, in `libs/shared/src/lib/form-filter.ts`, exported from the package root only (released in v0.21.0). The same functions decide every check: the write-time type check, the enable-time scan of old instances, the list query compiler and the designer's warnings.

| Name | Kind | Purpose |
|---|---|---|
| `FILTERABLE_FIELD_TYPES` / `FilterableFieldType` | const / type | Top-level types a designer may mark `filterable`: `autocomplete`, `boolean`, `checkbox`, `date`, `datetime`, `member`, `money`, `number`, `org_unit`, `radio`, `select`, `text`, `textarea`. `file_upload` and `table` are not allowed |
| `FILTERABLE_TABLE_COLUMN_TYPES` | const | Table column types allowed to be `filterable`: every `TABLE_COLUMN_FIELD_TYPES` entry |
| `isFilterableFieldType(type, placement?)` | function | Whether a type may be `filterable`; `placement` is `'top-level'` (default) or `'column'` |
| `APPROVAL_INSTANCE_SORT_TIME_FIELDS` / `ApprovalInstanceSortTimeField` / `isApprovalInstanceSortTimeField()` | const / type / function | The sort keys that are not form fields: `submittedAt`, `updatedAt`, `completedAt`. A filterable fieldKey must not reuse one of them |
| `APPROVAL_INSTANCE_FIELD_FILTER_OPERATORS` / `ApprovalInstanceFieldFilterOperator` | const / type | `EQUALS`, `NOT_EQUALS`, `IN`, `RANGE`, `CONTAINS` |
| `readFilterOperatorsForFieldType(type)` | function | The operators a field type accepts (`textarea`: `CONTAINS` only; `boolean`: `EQUALS` only; date and datetime: no `IN`, no `CONTAINS`) |
| `ApprovalInstanceFieldFilter` | interface | One condition: `fieldKey` (a top-level key, or `<tableKey>.<columnKey>`), `operator`, optional `values`, `from`, `to`. Values are strings |
| `ApprovalInstanceSortDirection` / `ApprovalInstanceSort` | type / interface | `'ASC' \| 'DESC'`; a sort key with `field` and an optional `direction` |
| `FilterableValueKind` / `readFilterableValueKind(type)` | type / function | How a stored value compares: `text`, `number` (also `money`), `date`, `datetime`, `boolean`, `option`, `member`, `org_unit`; `null` for a type that cannot be filtered |
| `FilterableFieldPath` | interface | A filterable field or column as the list sees it: `path`, `tableKey`, `key`, `field`, `kind`, `label`, `staticOptions`, `usesOptionSnapshot` |
| `readFilterableFieldPaths(schema)` | function | Every filterable field and column of a schema whose type allows it; a field marked with a disallowed type is skipped here (the lint reports it) |
| `findFilterableFieldPath(schema, path)` | function | The `FilterableFieldPath` for one path, or `null` |
| `isFilterableFieldSortable(path)` | function | Top-level and not `textarea`; table columns are never sortable |
| `readFormFieldTypesByPath(schema)` | function | Type of every field and column by path, filterable or not; used for the history-type check |
| `FilterableValueCheck` / `checkFilterableFieldValue(field, value)` | type / function | `empty`, `valid` or `invalid` (with `expected`, a Chinese phrase such as `數字`, `日期（YYYY-MM-DD）` or `表格列的清單` that completes 「必須是…」) for one stored value. Missing and `null` are empty; `""` is empty for number, money, date, datetime and boolean; option and member fields accept a string or a string array |
| `isCanonicalDate(value)` / `isCanonicalDateTime(value)` | function | `YYYY-MM-DD` (a real calendar date) / `YYYY-MM-DDTHH:mm:ss.sssZ` (the `Date#toISOString()` shape) |
| `FilterableValueProblem` / `readFilterableValueProblems(paths, formData)` | interface / function | Every value in `formData` that does not fit a path, with the table row index when it is in a table; `path` is the top-level key, `<tableKey>.<columnKey>` for a bad cell, or the bare table key when the table or one of its rows is malformed; `expected` is the Chinese phrase described above |
| `FilterableFieldIssue` | type | A reason a field cannot be enabled: `{ kind: 'TYPE_CHANGED', conflicts }` (an older version with instances stored another type) or `{ kind: 'INVALID_VALUES', invalidInstanceCount, samples }` |
| `FILTERABLE_FIELD_ISSUE_SAMPLE_LIMIT` | const | 5: samples kept per issue (instance id, row index and expected type; never the stored value) |
| `readFilterableFieldIssues({ schema, history, instances })` | function | The enable check as a pure function: the issues for the schema about to take effect, given older versions and the template's instances |
| `describeFilterableFieldIssue(issue)` | function | The Chinese sentence for an issue, shared by the designer and the publish error. Stored values are never quoted in it, only instance ids and row numbers |

### Case titles (root only)

The title a list shows for a case, in `libs/shared/src/lib/case-title.ts`, exported from the package root only. The server's inbox page and the client build the same title from it. `@rytass/bpm-core-client` re-exports the three functions under the same names.

| Name | Kind | Purpose |
|---|---|---|
| `readApprovalInstanceCaseTitle(instance)` | function | Display title of a case: the title the submitter wrote, or the form-built one rebuilt from its field(s); `instance.id` when nothing can title it |
| `isFormDataCaseTitle({ formData, omittableFieldKeys?, optionSnapshots?, schema, title, uiSchema? })` | function | Whether a stored title was built from the form: exactly `<field label>：<value>` for a field that can title a case or, with `uiSchema`, the values of its `caseTitleFieldKeys` joined by ` - `. Every listed field that has a value now must be in the title, except those in `omittableFieldKeys` (filled in after the title was made, or hidden then) |
| `readCaseTitleLaterFilledFieldKeys(definition)` | function | The fields a case can get a value for after submission: approver-filled ones and `SET_FORM_FIELD` service node targets. `[]` for anything that is not a workflow definition |
| `readFormDataCaseTitle({ fallbackTitle, formData, optionSnapshots?, schema, uiSchema })` | function | Title built from the values of `uiSchema.caseTitleFieldKeys`, else from the first field that can title a case, else `fallbackTitle`. It does not evaluate `visibleWhen`: a host with its own launch page removes the hidden fields' values from `formData` first |
| `isCaseTitlePartField(field)` | function | Whether a field may be listed in `FormUiSchema.caseTitleFieldKeys` |
| `syncCaseTitleFieldKeys(uiSchema, fields, renamed?)` | function | `uiSchema` with `caseTitleFieldKeys` following a rename and without fields that are gone or unsuitable; the same object when nothing changes |
| `CaseTitleInstance` | interface | What `readApprovalInstanceCaseTitle` reads: `id`, `title`, `formData`, `formDataOptionSnapshot`, `formDefinitionSnapshot` (`schema?`, `uiSchema?`), and optionally `workflowSnapshot`, without which a title lacking an approver- or service-filled field is shown as stored. A client `ApprovalInstanceRecord` fits it |
| `CaseTitleFormData` | type | Form values by field key |

### Inbox page columns (root only)

The built-in columns of the `inboxTaskPage` query, in `libs/shared/src/lib/inbox.ts`, exported from the package root only.

| Name | Kind | Purpose |
|---|---|---|
| `INBOX_TASK_BUILT_IN_FIELDS` / `InboxTaskBuiltInField` | const / type | Field code to column type: `arrivedAt`, `submittedAt` (`DATE`), `caseNumber`, `caseTitle`, `initiatorName`, `templateName` (`TEXT`). `caseNumber` is the whole instance id; a host column cannot take a key of this list |
| `InboxTaskColumnType` | type | `'TEXT'` (searched with `contains`) or `'DATE'` (searched with `from` / `to`) |
| `INBOX_HOST_COLUMN_LIMIT_ERROR_CODE` | const | `'BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED'`, leads the message of the 400 for a host-column sort or search over too many rows |

## `@rytass/bpm-core-shared/condition`

Audit-condition evaluation context structures.

| Name | Kind | Purpose |
|---|---|---|
| `ConditionContextType` | type | Union of all evaluation context kinds |
| `SubjectContext` | interface | Applicant's own attributes |
| `OrgContext` | interface | Applicant's organization |
| `PositionContext` | interface | Applicant's position |
| `EnvContext` | interface | Environment vars (amount, date, etc.) |
| `InstanceContext` | interface | `instance` in a workflow expression: `id`, `state`, `templateId`, `templateVersionId`, `title` |
| `LastDecisionContext` | interface | `lastDecision` in an edge condition: the newest decision on the node the edge leaves (`action`, `comment`, `decidedAt`, `decidedByMemberId`, `returnToNodeId`, `taskId`, `transferToMemberId`), or `null` before that node has one. Edge conditions are the only expressions that may name it |

## `@rytass/bpm-core-shared/form`

Form-schema definitions.

| Name | Kind | Purpose |
|---|---|---|
| `FormDefinitionSchema` | interface | Full form definition (fields + uiSchema) |
| `FormFieldDefinition` | type | Union of all field-definition variants |
| `BaseFormFieldDefinition.readonly` | property | `readonly?: boolean` (default off) on every top-level field: always read-only. The applicant cannot change the value when filling or resubmitting; the approver's fill screen locks it too, exactly as when `readonlyWhen` holds. The designer writes `readonly: true` and never `readonly: false`, and clears `readonlyWhen` when it is chosen. `isFormRendererFieldReadonly` returns `true` for it before it reads `readonlyWhen`, so `FormRenderer` locks it in every place it locks a `readonlyWhen` field (including a field a `fieldAccess` entry opens). Display only, not a permission boundary: like `readonlyWhen`, the engine does not read it, so a direct API call can still send another value. Schema lint (`lintFormSchemaJson`) refuses a `readonly` that is not a boolean, one set to `true` together with `readonlyWhen`, one on a table column, and one set to `true` with `required: true` and no `defaultValue`, where a `defaultValue` that is `null`, blank text or an empty list is no default (`requiredWhen` stays legal, as beside `hidden`). The publish lint refuses `readonly: true` on a field an approver fills in (see `APPROVER_FILLED_FORM_RULES`) |
| `BaseFormFieldDefinition.filterable` | property | `filterable?: boolean` (default off) on every field and table column definition, set by the form designer. A filterable field can be used in the approval-instance list's field filters, and a top-level one can be sorted on. Its key and type are locked once marked; values are type-checked on every write (ADR 25). Allowed types are in `FILTERABLE_FIELD_TYPES` and `FILTERABLE_TABLE_COLUMN_TYPES` (root). Released in v0.21.0 |
| `FormFieldValue` | type | Union of all field-value variants (cell value or table rows) |
| `FormTableCellValue` | type | Primitive value contract for a flat field or a table cell |
| `FormTableRowValue` | type | One table row: column key to cell value |
| `TextFieldDefinition` | type | `text` / `textarea`, optional `minLength` / `maxLength` (counted in code points) and `pattern` (a regular expression the whole value must match, `u` flag) with an optional `patternErrorMessage`, all enforced by the engine and the renderer; `displayAs?: 'link'` renders a safe path or http(s) URL as a link in read-only views. Every field also takes `hidden?: boolean` (store only, never rendered; not a permission boundary) — see docs/08 §7 |
| `NumberFieldDefinition` | type | `number` / `money`, optional `minimum` / `maximum` |
| `DateFieldDefinition` | type | date / datetime, with optional `after` (`DateAfterDefinition`) and `earliest` (`DateEarliestDefinition`) rules |
| `FormSelectionMode` | type | `single` or `multiple` option selection |
| `FormDataSourceReference` | interface | Registered source key, version, and bindings |
| `FormDataSourceBinding` | interface | One parameter bound to a source |
| `FormDataSourceBindingSource` | type | Top-level field (`FIELD`), primitive constant (`CONSTANT`), same-row column (`ROW_FIELD`), or a cel-v2 expression (`EXPRESSION`, `{ expression }`; roots `form` and, in a table column, `row`; built-in functions only; evaluated by the backend from the stored schema, never by the browser — ADR 22 §3.7, Phase 23 P5) |
| `FORM_DATA_SOURCE_BINDING_KINDS` / `FormDataSourceBindingKind` / `isFormDataSourceBindingKind()` | const / type / function | Every binding source kind this version knows (`CONSTANT`, `EXPRESSION`, `FIELD`, `ROW_FIELD`), for exhaustive handling: a kind outside the list is refused (backend) or shown as unsupported (builder), never read as another kind (Phase 23 P5) |
| `FormFieldOptionSource` | type | Static options / DataSource XOR union |
| `SelectFieldDefinition` | type | Select option field with single / multiple mode |
| `AutoCompleteFieldDefinition` | type | AutoComplete option field with single / multiple mode |
| `RadioFieldDefinition` | type | Fixed single-selection option field |
| `CheckboxFieldDefinition` | type | Fixed multiple-selection option field |
| `FormOptionFieldDefinition` | type | Union of the four option controls |
| `FormFieldOption` | interface | Option in a select field; a DataSource may add `href`, the page the option stands for (docs/08 §7) |
| `FormDataSourceValueSnapshot` | type | Persisted dynamic option labels and validation metadata; optional `revalidationPolicy` records the policy the source declared when the snapshot was written |
| `FormDataSourceValueSnapshots` | type | Field-keyed dynamic option snapshot map |
| `FormDataSourceOptionFieldDefinition` | type | Option field narrowed to a DataSource |
| `FormStaticOptionFieldDefinition` | type | Option field narrowed to static options |
| `BooleanFieldDefinition` | type | Boolean toggle |
| `FileUploadFieldDefinition` | type | Attachment upload |
| `ATTACHMENT_NOT_BINDABLE_ERROR_CODE` | const | Leads the server message refusing a `file_upload` value that names an attachment the case may not take |
| `MemberFieldDefinition` | type | 人員選擇 field — stores a member id, or an array of ids when `multiple` is true; optional `selectableMembers` limits who may be picked |
| `MemberSelectableSource`, `MemberSelectableSourceType`, `MemberSelectableMembers` | type | A member field's `selectableMembers` setting: `{ sources }`, each source `{ type: 'SELF' \| 'OWN_ORG_UNITS' \| 'MANAGED_ORG_UNITS' \| 'DIRECT_REPORTS' }`; released in v0.28.4 |
| `OrgUnitFieldDefinition` | type | 組織選擇 field — stores a single organization unit id string; `multiple` is not supported and it is not a table column type |
| `StaticTextFieldDefinition` | type | 文字標籤 field — shows `text` (at most `STATIC_TEXT_MAX_LENGTH` = 2000 characters) and holds no value; not a table column type. See docs/08 §7 |
| `TableFieldDefinition` | type | Repeating-row table field (columns, row bounds, add-row label, optional `masterDetail` display, optional `noOverlap` row-time rule) |
| `TableNoOverlapDefinition` | interface | Table rule that rows of one group (`groupColumnKeys`, may be empty) may not overlap between `startColumnKey` and `endColumnKey` (same-type `date` / `datetime` columns of the table). `datetime`: half-open `[start, end)`, back-to-back rows pass; `date`: whole days, the same day overlaps. Optional `errorMessage` for the renderer |
| `DateAfterDefinition` | interface | `DateFieldDefinition.after`: `{ fieldKey, allowEqual?, errorMessage? }`; the value must be later than the field `fieldKey` of the same level and type (equal passes with `allowEqual`) |
| `DateEarliestDefinition` | interface | `DateFieldDefinition.earliest`: `{ monthsAgo?, daysAgo?, errorMessage? }`; the value's day (a `datetime` read in the organization time zone) may not be earlier than today minus that span; month subtraction clamps to the month's last day |
| `findTableRowOverlaps(table, rows)` | function | The `TableRowOverlap`s (`{ rowIndex, overlapsRowIndex }`, 0-based) of a table value under its `noOverlap` rule; each refused row names the lowest-numbered other row it overlaps. Empty group cells, missing or unreadable times and backwards intervals are skipped |
| `TableRowOverlap` | interface | One refused row of `findTableRowOverlaps` |
| `isDateAfterViolated(field, value, otherValue)` | function | Whether `value` breaks the field's `after` rule against `otherValue`; an empty or unreadable side is not a violation |
| `readDateEarliestViolation(field, value, clock)` | function | The limit day (`YYYY-MM-DD`) when `value` falls before the field's `earliest` limit, else `null`; the clock is a parameter (`FormDateRuleClock`: `{ today, timeZone }`), never read inside |
| `FormDateRuleClock` | interface | `{ today: string; timeZone: string }` — the organization's today and IANA time zone for `earliest` |
| `readEarliestAllowedDate(earliest, today)` | function | `today` minus `monthsAgo` months (clamped to the month's last day) then `daysAgo` days, as `YYYY-MM-DD`; `null` (no limit, never an error) when `today` is not a calendar day, the span is not a number, or the limit would fall before the year 1000 |
| `FORM_DATE_EARLIEST_MAX_MONTHS_AGO` / `FORM_DATE_EARLIEST_MAX_DAYS_AGO` | const | The largest `earliest.monthsAgo` (1200) and `earliest.daysAgo` (36500) the schema lint, the form command layer and the designer accept |
| `readFormDateRuleDay(type, value, timeZone)` | function | The `YYYY-MM-DD` a `date` / `datetime` value falls on in `timeZone` (a `date` as it is); `null` when empty or unreadable |
| `readFormDateRuleTime(type, value)` | function | A `date` / `datetime` value as epoch milliseconds, `null` when empty or not in the standard format (see `isFormDateRuleValueMalformed`) |
| `isFormDateRuleValueMalformed(type, value)` | function | Whether a date field's value is there but not in the standard format: `YYYY-MM-DD` of an existing day for a `date`; ISO 8601 with `Z` or an offset, a four-digit year from 1000 and a clock time that exists for a `datetime`. `undefined`, `null` and `''` are empty, not malformed |
| `readFormDateRuleFormatText(type)` | function | The sentence ending (`必須是 YYYY-MM-DD 格式的日期`, `必須是含時區的 ISO 8601 日期時間（…）`) a malformed date value is refused with |
| `readFormDateRuleParticipantKeys(siblings, noOverlap?)` | function | The keys among a level's fields (top-level fields, or one table's columns) of the date fields that take part in a date rule: with an `after` or `earliest`, named by an `after`, or the start / end column of the table's `noOverlap`. Only these are held to the standard value format |
| `isFormDateRuleFieldType(type)` | function | Whether a field type is `date` or `datetime` |
| `TableMasterDetailDefinition` | interface | Opt-in master-detail display of a table field: `summaryColumnKeys` lists the columns the row list shows, in order; the picked row's every column is edited above the list |
| `syncTableMasterDetailColumns(field, previousColumns?)` | function | Keep `masterDetail.summaryColumnKeys` in step after a table's columns change from `previousColumns`: each entry follows its column (by identity, then key, then position when the count is unchanged), so a rename keeps its place, a removed column's entry leaves, repeats collapse, and `masterDetail` is dropped once the list is empty |
| `syncTableDateRuleColumns(field, previousColumns?)` | function | Keep the date rules of a table in step after its columns change from `previousColumns`: the columns `noOverlap` and a column's `after` name follow their column through a rename; a rule whose column is gone, or is no longer a date column of the type it needs, is dropped; a group column that is gone or is now the start or end leaves the group; `after` / `earliest` on a column that is no longer a date column go. A table that already matches is returned as given. The form designer calls it on every column edit |
| `retargetFormDateRules(fields, fromKey, toKey)` | function | Keep the top-level `after` rules in step with a field renamed to `toKey`, or removed (`toKey` is `null`): a rule naming `fromKey` follows the new key or is dropped. Other fields, and the list when nothing changes, are returned as given. The form designer calls it on a field rename and removal |
| `TableColumnDefinition` | type | Union of the field types a table column may use |
| `TABLE_COLUMN_FIELD_TYPES` | const | Field types the structural lint accepts as a column |
| `FORM_TABLE_MAX_ROWS` | const | Hard ceiling (100) on table rows |
| `FormUiSchema` | interface | Layout description for renderer; optional `caseTitleFieldKeys` names the fields that make a case's title (docs/08 §7) |
| `FormLayoutItem` | interface | One cell in the layout grid |
| `isFormOptionFieldDefinition()` | function | Option-control type guard |
| `isFormDataSourceFieldDefinition()` | function | DataSource-backed option type guard |
| `isFormStaticOptionFieldDefinition()` | function | Static-option type guard |
| `isMemberFieldDefinition()` | function | Member field type guard |
| `isOrgUnitFieldDefinition()` | function | Org unit field type guard |
| `isStaticTextFieldDefinition()` | function | Static text (文字標籤) field type guard |
| `isFormOrgUnitValue()` | function | Whether a value is a well-formed org unit value (a non-blank string) |
| `isFormMemberValue()` | function | Whether a value is a well-formed member value (non-empty string, or array of non-empty strings when `multiple`) |
| `readFormMemberIds()` | function | Member ids held by a member field value, whichever shape it has |
| `MEMBER_SELECTABLE_SOURCE_TYPES`, `isMemberSelectableSourceType()`, `readMemberSelectableSourceTypes()` | const / function | The source types this version understands, and a reader that returns a setting's known types without repeats (`null` when the field sets none; malformed or unknown sources add nothing); released in v0.28.4 |
| `isTableFieldDefinition()` | function | Table field type guard |
| `isTableColumnFieldType()` | function | Whether a field type may be used as a column |
| `readTextFieldValueIssue()` | function | The first length or format rule a text value breaks (`TextFieldValueIssue`: `minLength` / `maxLength` with `limit`, `pattern` with the designer's `message`, or `type` for a value that is not a string on a field that sets any rule), `null` for an empty value or one that passes; an uncompilable pattern counts as a mismatch. Shared by the engine and the renderer |
| `hasRepeatedTextFieldPatternGroup()` | function | Whether a pattern repeats a group: `(…)` followed by `*`, `+`, `{n,}`, `{n,m}` with m > 1 or `{n}` with n > 1. A repeated group is the only way a pattern's backtracking grows exponentially with the value (`(a+)*`, `(\\w\|\\d)+`, `(a?a?)+`); without one the cost is at most polynomial in the value, with a degree that grows with the pattern (a dozen `\\w*` is slow on a few dozen characters), which the engine bounds with its time budget and the browser does not. Conservative: safe repeated groups such as `(-[a-z]+)*` or `(ab){2}` are refused too. Used by the schema linter and the form builder |
| `TEXT_FIELD_PATTERN_TIME_BUDGET_MS` | const | 50: the matching time the text field patterns of one validation pass share, in the engine (`vm` timeout) and in the form renderer's worker. Moved here from the engine, which still re-exports it |
| `TEXT_FIELD_PATTERN_MAX_LENGTH` / `TEXT_FIELD_PATTERN_ERROR_MESSAGE_MAX_LENGTH` | const | 500 / 200: the longest pattern and the longest error message the schema linter accepts |
| `TextFieldPatternTest` | type | `(pattern: RegExp, value: string) => boolean`, passed to `readTextFieldValueIssue` as `testPattern` to run the compiled pattern. Defaults to `RegExp#test`; the engine passes one that charges each run's matching time to a shared budget and throws when the budget is spent |
| `compileTextFieldPattern()` | function | Compiles a `pattern` anchored to the whole value with the `u` flag, `null` when it does not compile |
| `TextFieldValueIssue` | type | Result of `readTextFieldValueIssue` |
| `isFormTableCellValue()` | function | Primitive cell-value guard |
| `isFormTableRowValue()` | function | Single table row guard |
| `isFormTableRowValues()` | function | Table row array guard |
| `readFormTableCellValue()` | function | Narrow a field value to a cell value, `undefined` for table rows |
| `isFormIdentifierKey()` | function | Whether a key is a plain identifier (required for table and column keys) |
| `splitFormConditionClauses()` | function | Splits a `visibleWhen` / `requiredWhen` / `readonlyWhen` expression into its `&&` clauses (quote-aware); the engine, the renderer and the builder evaluate an expression as the AND of its clauses |
| `FormFieldDefinition.requiredErrorMessage` | field | Optional message the renderer shows when a required field is left empty (default `<label>為必填欄位。`); schema lint requires a string |
| `readFormFieldSelectionMode()` | function | Normalized control selection mode |
| `normalizeFormDefinitionSchema()` | function | Additive legacy-schema normalization, recursing into table columns |
| `FORM_DATA_ISSUE_REASONS` | const | Reasons a submitted form value is refused, for exhaustive handling: `REQUIRED`, `TYPE`, `MIN_LENGTH`, `MAX_LENGTH`, `PATTERN`, `PATTERN_TIMEOUT`, `MIN_ROWS`, `MAX_ROWS`, `UNKNOWN_COLUMN` (released in v0.21.0); `MAX_FILES` (a `file_upload` value holding more files than its `maxFiles`, counting each distinct id once, as the attachment binding attaches it; submit and resubmit check every `file_upload` field, shown or not; released in v0.21.1); `HOST_RULE` (a refusal the host's pre-decision guard returns, carrying the host's `code`; released in v0.23.0); `VALUE_NOT_RESOLVED` (an approver-fill value no longer among the field's options, refused at decide with 400; released in v0.23.0); `OVERLAP` (a table row overlaps another row of its group under `noOverlap`), `NOT_AFTER` (a date not later than the field its `after` names), `TOO_EARLY` (a date before its `earliest` limit), `OUT_OF_SCOPE` (a member value outside the field's `selectableMembers`); released in v0.28.4 |
| `FormDataIssueReason` | type | `(typeof FORM_DATA_ISSUE_REASONS)[number]`. Released in v0.21.0 |
| `FormDataIssue` | interface | `{ path, reason, message, limit?, code? }` for one refused value. `path` addresses it: a top-level `fieldKey`, a table row `table[i]` (0-based), or a cell `table[i].col`. `message` is the sentence the host shows. `limit` is set for `MIN_LENGTH`, `MAX_LENGTH`, `MIN_ROWS` and `MAX_ROWS`. `code` is set only for `HOST_RULE` and `VALUE_NOT_RESOLVED` (released in v0.23.0; the host's own reason string for `HOST_RULE`, passed through unchanged; `BPM_FORM_DATA_SOURCE_ERROR_CODES.VALUE_NOT_RESOLVED` for `VALUE_NOT_RESOLVED`). Released in v0.21.0 |
| `isFormDataIssue(value)` | function | Type guard for a `FormDataIssue`, for values read from a response. Released in v0.21.0 |

## `@rytass/bpm-core-shared/status`

| Name | Kind | Values |
|---|---|---|
| `VersionStatus` | type | `'DRAFT' \| 'PUBLISHED' \| 'ARCHIVED'` |
| `ApprovalInstanceState` | type | DRAFT / RUNNING / APPROVED / REJECTED / RETURNED / CANCELLED / EXPIRED |
| `WorkflowTokenStatus` | type | `'ACTIVE' \| 'WAITING' \| 'CONSUMED'` |
| `TaskStatus` | type | PENDING / IN_PROGRESS / ON_HOLD (everyone who could act waits for a pre-approval requested with `holdRequester`) / COMPLETED / CANCELLED / etc. |
| `TaskDecisionAction` | type | `'APPROVED' \| 'REJECTED' \| 'RETURNED' \| 'TRANSFERRED'` |
| `DelegationRuleStatus` | type | ACTIVE / EXPIRED / REVOKED |
| `DelegationScopeType` | type | ALL / TEMPLATE_LIST / CONDITION_BASED |
| `SIGNER_RECALL_ERROR_CODES` | const | Why a signer may not take back an approval. The values are each prefixed `SIGNER_RECALL_`: `DISABLED`, `NOT_THE_SIGNER`, `ALREADY_RECALLED`, `NOT_A_PERSONAL_APPROVAL`, `INSTANCE_NOT_RUNNING`, `STAGE_NOT_SETTLED_BY_THIS_APPROVAL`, `DELEGATED_SEAT`, `STAGE_NOTIFY_SENT`, `NEXT_STAGE_ACTED`, `NEXT_STAGE_NOT_SINGLE`, `PASSED_SERVICE_TASK`, `PASSED_JOIN`. The `code` in the 409 body of a refused `recallTaskApproval` is one of these values, or `SIGNER_RECALL_REFUSED_BY_HOST` |
| `SIGNER_RECALL_REFUSED_BY_HOST` | const | The `code` of the 409 when the host's `BPMInstanceGuard.checkSignerRecall` refuses; the body also carries `formDataErrors` with the host's messages. Not part of `SIGNER_RECALL_ERROR_CODES` |
| `SignerRecallErrorCode` | type | `(typeof SIGNER_RECALL_ERROR_CODES)[keyof typeof SIGNER_RECALL_ERROR_CODES]` |
| `INITIATOR_RECALL_ERROR_CODES` | const | Why the initiator may not take a case back. The values are each prefixed `INITIATOR_RECALL_`: `DISABLED`, `NOT_THE_INITIATOR`, `INSTANCE_NOT_RUNNING`, `TEMPLATE_DEACTIVATED`, `ALREADY_ACTED`. The `code` in the 409 body of a refused `recallApprovalInstance` is one of these values |
| `InitiatorRecallErrorCode` | type | `(typeof INITIATOR_RECALL_ERROR_CODES)[keyof typeof INITIATOR_RECALL_ERROR_CODES]` |
| `STAGE_MOVE_ERROR_CODES` | const | Why an open stage may not be moved to a peer stage. The values are each prefixed `STAGE_MOVE_`: `NOT_ALLOWED`, `INSTANCE_NOT_RUNNING`, `PARTLY_SIGNED`, `ADHOC_OPEN`, `TARGET_BUSY`, `TARGET_SKIPPED`. The `code` in the 409 body of a refused `moveTaskToStage`, which can also be a `TASK_ACTION_ERROR_CODES` value or `TASK_ON_HOLD_ERROR_CODE` |
| `StageMoveErrorCode` | type | `(typeof STAGE_MOVE_ERROR_CODES)[keyof typeof STAGE_MOVE_ERROR_CODES]` |
| `TASK_ACTION_ERROR_CODES` | const | Why a task can no longer be acted on: `NOT_PENDING` (`TASK_NOT_PENDING`, the task is not open) and `ALREADY_DECIDED` (`TASK_ALREADY_DECIDED_BY_MEMBER`, this member already decided it). The `code` in the 409 body of a refused `decideTask` or ad-hoc signer operation; reload the case on either |
| `TASK_ON_HOLD_ERROR_CODE` | const | `'TASK_ON_HOLD'`: the member waits for a pre-approval they asked for with `holdRequester`; the task comes back to them when it ends. Kept out of `TASK_ACTION_ERROR_CODES`, whose two codes are final |
| `COMMENT_PHRASE_MAX_LENGTH` / `COMMENT_PHRASE_MAX_COUNT` | const | `200` characters per reusable comment and `30` per member; the server refuses beyond them |
| `TaskActionErrorCode` | type | `(typeof TASK_ACTION_ERROR_CODES)[keyof typeof TASK_ACTION_ERROR_CODES]` |
| `LAUNCH_FORM_DRAFT_MAX_LENGTH` | const | `65536`: longest form data JSON kept as a launch-form draft |

## `@rytass/bpm-core-shared/workflow`

| Name | Kind | Purpose |
|---|---|---|
| `WorkflowDefinition` | interface | Full definition (nodes + edges + meta). Optional `expressionDialect` (ADR 22 §3.3): the engine every expression in the definition is evaluated with; absent means `cel-legacy`, so earlier definitions and case snapshots keep their behaviour. `lintWorkflowDefinition` refuses any other value. Optional `supplementAttachments` (ADR 29 §2): who may add attachments after the case closes; read from the template's current published version, not the case snapshot. `lintWorkflowDefinition` checks its shape; publishing checks every `positionIds` entry names a position `scopeManagersToInitiatorPolicyOrgUnits?: boolean` files a submission without its own scope under the organisations of the template's 指定組織 / 指定職位 initiator policy (see "Initiator membership scope"); read from the version the case starts on. |
| `WorkflowSupplementAttachmentsPolicy` | interface | `{ allowInitiator: boolean; allowApprovers: boolean; positionIds: readonly string[] }` (ADR 29 §2.1). With nothing enabled nobody may supplement |
| `WorkflowExpressionDialect` | type | `'cel-legacy' \| 'cel-v2'` — `cel-js` 0.8.2 and `@marcbachmann/cel-js` 8. Names only; the shared package loads no engine |
| `WorkflowDefinitionMeta` | interface | Version, author, etc. |
| `WorkflowNode` | type | Union of all node variants |
| `NodePosition` | interface | xyflow canvas coords |
| `BaseNodeData` | interface | Fields every node shares |
| `BaseWorkflowNode` | generic interface | Generic node base type |
| `WorkflowNodeTriggerMode` | type | `'AND' \| 'OR'` |
| `StartEventNode` / `EndEventNode` / `UserTaskNode` / `ServiceTaskNode` / `ExclusiveGatewayNode` / `ParallelGatewayNode` | type | Concrete node variants |
| `UserTaskNodeData` | interface | userTask-specific data. `requireApprovalComment?: boolean` — `true` makes the engine refuse a person's approval at this node that carries no non-blank comment (「此節點要求同意時填寫意見，請輸入意見後再同意。」, `BadRequestException`); an ad-hoc task at the node (countersign, pre-approval) is held to it too, the SLA `AUTO_APPROVE` timeout is not. Read from the instance's workflow snapshot; omitted or `false` accepts an approval without a comment |
| `ApproverResolver` | type | DIRECT / POSITION (`{ type, positionId, limitToInitiatorOrgUnitScope? }`; the optional key, released in `v0.30.1`, keeps the holders to the case's submission scope, see "Initiator membership scope") / ORG_UNIT_MEMBER / ORG_UNIT_POSITION / ORG_MANAGER / ORG_UNIT_MANAGER / DYNAMIC_FORM / EXPRESSION / INITIATOR (`{ type }` — the applicant, `initiatorMemberId`; not the member who submitted on their behalf; cannot be combined with `excludeInitiator`) / FORM_MEMBER_MANAGER (`{ type, formPath, levelsUp, preferClosestOrgUnit?, fallback? }` — the manager of the member picked in a form field) / FORM_ORG_UNIT_MANAGER (`{ type, formPath, preferClosestOrgUnit?, fallback? }` — the manager of the org unit picked in a form field) / NODE_ACTOR (`{ type, nodeIds }` — whoever actually approved the most recent round among the listed earlier nodes: with several nodes listed, only the newest batch of tasks the case reached counts, not every listed node's signers; SLA auto-approvals, ad-hoc tasks and cancelled tasks do not count) / NODE_ACTOR_MANAGER (`{ type, nodeIds, levelsUp, preferClosestOrgUnit?, fallback? }` — the manager of those signers) / ORG_MANAGER_CHAIN (`{ type, minPositionLevel, startFrom?, startPositionLevel?, skipWhenStartReached?, fallback? }` — every manager up a chain, ending at the first whose position level reaches `minPositionLevel`; the chain starts at the initiator unless `startFrom` (`OrgManagerChainStart`: `INITIATOR`, `{ type: 'FORM_MEMBER', formPath }` — the one person picked in a single-person member field, `{ type: 'NODE_ACTOR', nodeIds }` — the one person who actually approved the listed earlier nodes, or `{ type: 'CHAIN_CONTINUATION', nodeId }`) names someone else, and the start person is never on the chain; `startFrom: { type: 'CHAIN_CONTINUATION', nodeId }` continues an earlier manager-chain stage instead (only managers above the level that stage actually reached sign, and the stage is skipped when that level already reaches this `minPositionLevel`), and `skipWhenStartReached: true` skips the stage when the start person's own level already reaches it (the two exclude each other; neither is allowed on a notify node); managers below `startPositionLevel` are walked past without signing, and the first one at or above it starts the chain; the keys are optional; an engine from before `startFrom` ignores `startFrom` / `startPositionLevel` and climbs from the initiator, one that has `startFrom` but not `CHAIN_CONTINUATION` refuses it by name, and one from before `skipWhenStartReached` ignores that key and runs the stage as before; a notify node's chain may only start at the initiator; on such a node a delegate or a manual transfer target must hold at least the position level of the member they replace — a delegation that falls short is not applied and is recorded in the `skippedDelegations` payload field of `TASK_CREATED` / `TASK_CANDIDATE_ACTIVATED`, a transfer is rejected with `ForbiddenException`; SLA escalation is exempt) |
| `ApproverResolverFallback` | type | Fallback when a manager resolver (`ORG_MANAGER` / `ORG_UNIT_MANAGER` / `ORG_MANAGER_CHAIN` / `FORM_MEMBER_MANAGER` / `FORM_ORG_UNIT_MANAGER` / `NODE_ACTOR_MANAGER`) finds no manager: `NONE`, `DIRECT` (`memberId`, optional `allowInitiatorSelfApproval`), or `POSITION` (`positionId`, optional `allowInitiatorSelfApproval`; every current holder becomes an approver, the initiator is dropped unless self approval is allowed; optional `limitToInitiatorOrgUnitScope` keeps the holders to the case's submission scope, see "Initiator membership scope", released in `v0.30.1`). `POSITION` was released in `v0.17.0`. Needs engine ≥ the version that introduced `POSITION`; older engines refuse a template carrying it at run time |
| `readUnsupportedApproverFallbackType(fallback)` | function | The fallback's `type` when this build does not know it (a definition saved by a newer version), otherwise `null`. The single list of known fallback types, read by both the engine (refuses at run time) and the designer (keeps it read-only); adding a member to `ApproverResolverFallback` does not compile until it is listed |
| `readUnsupportedApproverResolverType(resolver)` | function | The resolver's `type` when this build does not know it (a definition saved by a newer version), otherwise `null`. The single list of known resolver types; the engine refuses an unknown one at run time instead of resolving it as `ORG_MANAGER`; adding a member to `ApproverResolver` does not compile until it is listed |
| `OrgManagerChainStart` / `readUnsupportedOrgManagerChainStartType(start)` | type/function | Whose manager an `ORG_MANAGER_CHAIN` starts climbing from: `INITIATOR`, `FORM_MEMBER` (`formPath`), `NODE_ACTOR` (`nodeIds`) or `CHAIN_CONTINUATION` (`nodeId`: continue that earlier manager-chain stage). `readUnsupportedOrgManagerChainStartType` returns the start's `type` when this build does not know it (a definition saved by a newer version), otherwise `null`; the engine refuses an unknown start by name instead of climbing from the initiator |
| `isOrgManagerChainStartedFromInitiator(resolver)` / `readOrgManagerChainStartPositionLevel(resolver)` | function | Whether the chain starts at the initiator (`startFrom` absent, `null` or `INITIATOR`), and its `startPositionLevel` as a finite number or `null` when it has none |
| `isOrgManagerChainContinuation(resolver)` / `isOrgManagerChainSkippingWhenStartReached(resolver)` | function | Whether the chain continues an earlier stage (`startFrom.type` is `CHAIN_CONTINUATION`; the named stage is not read), and whether `skipWhenStartReached` is exactly `true` (absent, `false`, `null` and anything else read as not skipping). Read by the engine, the lint, the designer and the toolset |
| `formatOrgManagerChainPlaceholder(resolver)` / `parseOrgManagerChainPlaceholder(text)` / `OrgManagerChainPlaceholder` | function/type | The dry-run placeholder of a manager chain and its reader. `orgManagerChain:<min>` when neither setting is used; `orgManagerChain:<min>:<startLevel>` with only a start level; `orgManagerChain:<min>:<startLevel>:<formMember\|nodeActor\|continue>:<key>` with a start (`<startLevel>` empty when there is none, `<key>` the form path, the node ids joined by `,` or, for `continue`, the continued node id, always last because it may hold a colon; a node id must not contain a comma, since the key is split on commas when read back, and a fractional start level is written and read back as is); a chain with `skipWhenStartReached: true` writes the kind `orgManagerChainSkipReached` in place of `orgManagerChain` and every other part is the same, and `parseOrgManagerChainPlaceholder` reads either kind back (`skipWhenStartReached: true` only for the skip kind). A chain using neither new setting writes the same placeholder as before, and a parser from before this change returns `null` for a `continue` part or the new kind |
| `isNotifyRecipientResolverType(type)` | function | Whether a notify node may use this resolver type for recipients: every `ApproverResolver` type, including `FORM_MEMBER_MANAGER` / `FORM_ORG_UNIT_MANAGER` / `NODE_ACTOR` / `NODE_ACTOR_MANAGER` |
| `isFallbackCapableApproverResolverType(type)` | function | Whether a resolver of this type may carry a `fallback`: `ORG_MANAGER`, `ORG_UNIT_MANAGER`, `ORG_MANAGER_CHAIN`, `FORM_MEMBER_MANAGER`, `FORM_ORG_UNIT_MANAGER`, `NODE_ACTOR_MANAGER` |
| `DecisionPolicy` | type | SINGLE / SEQUENTIAL / PARALLEL_ALL / PARALLEL_ANY / QUORUM |
| `ReturnBehavior` | interface | Return-handling settings (incl. `requireComment`, which is about returning; the comment required when approving is `UserTaskNodeData.requireApprovalComment`). `allowedTargets`: `INITIATOR` returns to the applicant, `PREVIOUS` to the source of the node's first incoming edge, `ANY` to a node the approver picks among `readSelectableReturnTargetNodeIds`. `returnToLastApprovedStage?: boolean` (only with `PREVIOUS`; omitted or `false` keeps the plain `PREVIOUS`; ignored for other `allowedTargets`, publishing does not flag it) sends a `PREVIOUS` return to the nearest earlier user task with a standing approval by a person (a `TASK_DECIDED` with `payload.action` `APPROVED` and no `payload.automatic`, so an SLA timeout approval does not count; an approval stops standing once it is taken back by `TASK_RECALLED`, the stage is skipped later, or a `RESTART` resubmission follows; latest is by log order), or to the applicant when none stands. Known limit: after a parallel branch joins, a return goes to the branch whose approval is later and the other branch does not sign again, as with `ANY` |
| `ReturnResubmitStrategy` | type | `'FROM_RETURN_POINT' \| 'RESTART'` |
| `SlaConfig` | interface | SLA timer config (incl. `calendar`) |
| `ExcludeInitiatorConfig` | interface | `UserTaskNodeData.excludeInitiator` — separation of duties: when present the instance's initiator is never one of the node's approvers (a delegate acting for them counts as them), and neither is the member who submitted on their behalf (`submittedByMemberId`, same rule; an `ORG_MANAGER_CHAIN` walk climbs past him instead of stopping at him). `{ whenEmpty }`; absent keeps the previous behaviour |
| `ExcludeNodeActorsConfig` | interface | `UserTaskNodeData.excludeNodeActors` — separation of duties between stages: `{ nodeIds, whenEmpty }`. When present, nobody who actually approved one of the listed earlier user tasks is one of the node's approvers (a delegate acting for them counts as them, in either direction). "Who approved" is the `NODE_ACTOR` reading (the newest batch, real approvals only, no ad-hoc and no SLA auto-approval, the actual approving delegate, the transfer receiver), applied to each listed node on its own and combined (a listed node whose last pass was a skip adds nobody); a delegate's approval also excludes the member who delegated to them (the rule-delegation principals on the candidate row, a transferor is not one). A manual transfer or administrator reassignment to a member with a delegation link to an excluded member is refused, as task creation drops such a candidate. Released in v0.21.1. Every listed node must be an upstream user task that is on every path to the node (publish lint, each listed node checked on its own); by default it must always have a real signer, and with `BPMRootModule` `excludeNodeActorsAllowSkippableStages: true` it may be a stage that can be skipped or pass without one: an entry condition, `SKIP_NODE`, a manager chain that skips when its start already qualifies, or an SLA auto-approval. The engine reads what each listed node did the last time the case reached it: if that was a skip, the node excludes nobody, even when an earlier round of it was signed; otherwise its newest batch of approvals counts (a batch nobody really signed, for example one the SLA timeout approved, is empty and no older batch is read instead). "Last time" is not "this round": a return to a stage between the listed node and this one, or a resubmission `FROM_RETURN_POINT`, does not run the listed node again, so its last result stands: a signer of it is still excluded, and a skip still excludes nobody. A stage that is not on every path is still not supported: keep it on the main line with an entry condition, or put both stages on the same route with a gateway. May be combined with `excludeInitiator` (the two lists are united; the initiator rule runs first and decides `whenEmpty` when it alone leaves nobody). Absent keeps today's behaviour. Runtime rules: `docs/07` §4.5 |
| `ExcludeFormMembersConfig` / `ExcludeFormMembersWhenEmpty` | interface / type | `UserTaskNodeData.excludeFormMembers` — separation of duties against the case's subject: `{ formPaths, whenEmpty }`. `formPaths` are field keys of member fields (no `form.` prefix, as `FORM_MEMBER_MANAGER.formPath`); whoever they hold when the task is created is kept out, delegation included. `whenEmpty`: `'FAIL'`, `'EXCLUDED_APPROVER_MANAGER'` (the managers of the approvers this rule removed; along the department's own line for a department manager source) or `'SKIP_NODE'`. Absent keeps today's behaviour; an older engine ignores it. Since v0.31.0. Runtime rules: `docs/07` §4.6 |
| `StageMoveConfig` | interface | `UserTaskNodeData.stageMove`: `{ targetNodeIds, formFieldKeys? }`. Lets whoever may sign the stage move it to one of the listed peer stages; `formFieldKeys` are top-level form fields every move must give a value for. Absent: the stage cannot be moved |
| `ExcludeInitiatorWhenEmpty` | type | What happens when no approver is left after the initiator is removed: `FAIL` / `INITIATOR_MANAGER` / `SKIP_NODE` |
| `SlaCalendarMode` | type | `'CALENDAR' \| 'BUSINESS_DAY'` |
| `FieldAccessEntry` / `FieldAccessDisplay` / `FieldAccessFill` | interface / type | Per-node field access: `{ fieldKey, display: 'SHOW' \| 'HIDE', fill: 'NONE' \| 'OPTIONAL' \| 'REQUIRED', columns?: FieldAccessColumnEntry[] }`, the shape of `UserTaskNodeData.fieldAccess`. `fill` other than `NONE` is enforced by the server: only the approver of a non-ad-hoc task at that node can fill the field in, when approving (`DecideTaskInput.formDataJson`); `REQUIRED` means it must have a value before that approval. `display: 'HIDE'` only hides the field on screen, it is not a permission boundary. `columns` (table fields only) narrows the fill to the listed columns; `fill` is then ignored |
| `FieldAccessColumnEntry` | interface | `{ columnKey, fill: 'OPTIONAL' \| 'REQUIRED' }`, one column opened for filling in `FieldAccessEntry.columns`. Read tolerantly like the entry: a malformed column is skipped and the first entry per `columnKey` wins |
| `FieldPermission` | interface | **Deprecated.** `{ editable, fieldPath, visible }`, the shape of the deprecated `UserTaskNodeData.fieldPermissions`. Never read by the engine or any screen; a draft that carries the key cannot be published (`legacyFieldPermissions`). Use `FieldAccessEntry` |
| `NotificationOverride` | interface | Node-level notification overrides |
| `NotificationChannel` | type | `'IN_APP' \| 'EMAIL' \| 'WEBHOOK'` |
| `ServiceAction` | type | Action runnable by a serviceTask; `NOTIFY` may carry optional `webhooks` (ADR 18) |
| `NotifyWebhookTarget` / `NotifyWebhookEndpointReference` | interface | One host-registered webhook endpoint (`key` + exact `version`) a NOTIFY node calls, with a stable node-local `id` |
| `NotifyWebhookBinding` / `NotifyWebhookBindingSource` | interface/type | Parameter binding from a form field (`FIELD`), a constant (`CONSTANT`), case context (`CONTEXT`) or — Phase 23 P4／P5 integration, released in v0.20.0 — a cel-v2 expression (`EXPRESSION`, see below). Adding `EXPRESSION` to the union is a type-level breaking change: a host that switches exhaustively on `from.kind` (ending in `never`) no longer typechecks until it handles the new kind |
| `NotifyWebhookContextPath` | type | Case/node values a `CONTEXT` binding may read |
| `NotifyWebhookExpressionBindingSource` | interface | `{ expression, kind: 'EXPRESSION' }`: a NOTIFY webhook parameter computed by a cel-v2 expression over `form` only, evaluated in the engine transaction with its own budget; a failure records the delivery `FAILED` (`WEBHOOK_PARAMETER_INVALID`) without rolling back the approval. Part of the `NotifyWebhookBindingSource` union since the Phase 23 P4／P5 integration (released in v0.20.0): the shared structural lint checks only that `expression` is a non-blank string (`BINDING_EXPRESSION_REQUIRED`) and that no other key is set, the catalog lint leaves its type to the backend publish lint, and `PARAMETER_REQUIRED` / `PARAMETER_UNKNOWN` apply as to any binding |
| `NotifyWebhookParameterType` | type | `'boolean' \| 'json' \| 'number' \| 'string' \| 'stringArray'` |
| `GatewayDirection` | type | `'split' \| 'join'` |
| `WorkflowEdge` / `WorkflowEdgeData` | interface | Edge with optional condition |
| `WorkflowEdgeConditionOperator` | type | Edge condition operators |

## `@rytass/bpm-core-shared/workflow-graph`

Pure, framework-agnostic structural transforms over a `WorkflowDefinition` (no React, DOM, or dagre). Canonical home for the designer's graph operations; reused by the command layer below and the frontend.

| Name | Kind | Purpose |
|---|---|---|
| `NodePaletteType` | type | `'userTask' \| 'serviceTask' \| 'exclusiveGateway' \| 'endEvent'` (`endEvent` released in v0.32.0; `createWorkflowNode` makes it a 拒絕 end) |
| `WorkflowConnectionCandidate` | interface | Source/target/handle candidate for connection validation |
| `WorkflowNodeInsertResult` | interface | Definition + post-insert selection intent |
| `WorkflowEdgeIdFactory` | type | Injectable edge-id generator |
| `ConditionOperatorOption` / `ConditionValueOption` | interface | Condition UI option shapes |
| `WORKFLOW_INPUT_HANDLE_ID` / `WORKFLOW_OUTPUT_HANDLE_ID` | const | ReactFlow handle ids |
| `WORKFLOW_NODE_TYPE_LABELS` | const | zh-TW node type labels |
| `readReferencedPositionIds(value)` | function | Every position id a workflow definition, or a part of one, names under `positionId` or `positionIds`. Exported from the package root only. Publishing refuses a node whose position no longer exists (`nodePositionMissing`; skipped when `TemplateModule` is mounted without the organization tables), and `deletePosition` refuses a position a template names, the supplement policy included. Since v0.31.0 |
| `WORKFLOW_LINT_MESSAGES` | const | Builders for the structural publish-lint lines (`approverFilledFieldDataSource`, `approverFilledFieldFileUpload` (deprecated, no longer emitted: ADR 29 §1), `approverFilledFieldFormRule`, `approverFilledFieldReadEarly`, `approverFilledMultipleFillNodesOnPath`, `applicantRuleReadsApproverFilled`, `approverFilledTableDataSourceColumn`, `blankNodeLabel`, `cycle`, `endEventMissing`, `exclusiveSplitDefaultEdge`, `exclusiveSplitOutgoingEdges`, `fieldAccessAutoApprove`, `fieldAccessDuplicate`, `fieldAccessFillHidden`, `fieldAccessGroupPolicy`, `fieldAccessInvalid`, `fieldAccessManagerChainReached`, `fieldAccessSkipNode`, `fieldAccessUnknownField`, `initiatorApproverExcluded`, `legacyFieldPermissions`, `nodePositionMissing`, `noPathToEnd`, `notifyOutgoingEdge`, `parallelJoinIncomingEdges`, `setFormFieldApproverFilled`, `startEventCount`, `unreachableNode`). The backend lint writes these lines with them and `readWorkflowLintMessage` matches them, so the two cannot drift; the English wording of the pre-existing lines is unchanged. |
| `APPROVER_FILLED_FORM_RULES` / `ApproverFilledFormRule` | const / type | The form-level rules an approver-filled field cannot carry (`required`, `requiredWhen`, `visibleWhen`, `readonly`, `readonlyWhen`, `hidden`, `defaultValue`; `readonly` counts when it is `true`, like `required` and `hidden`); the `rule` argument of `WORKFLOW_LINT_MESSAGES.approverFilledFieldFormRule` and the list `readWorkflowLintMessage` translates over |
| `APPLICANT_FIELD_CONDITION_RULES` / `ApplicantFieldConditionRule` | const / type | The rules of an applicant's field evaluated against the submitted form (`requiredWhen`, `visibleWhen`, `readonlyWhen`); the `rule` argument of `WORKFLOW_LINT_MESSAGES.applicantRuleReadsApproverFilled` |
| `WORKFLOW_EXPRESSION_LABELS` | const | Builders for where an expression sits, as the publish lint names it (`edgeCondition`, `edgeConditionFieldKey`, `nodeActionPayload`, `nodeActionRecipientsExpression`, `nodeActionValue`, `nodeApproverResolverExpression`, `nodeEntryCondition`, e.g. `workflow.nodes.<id>.data.entryCondition`). The backend lint labels its CEL and early-read lines with them and `readWorkflowLintMessage` rebuilds the same labels, so the two cannot drift; the strings are unchanged from before |
| `WORKFLOW_DECISION_NODE_TYPES` / `hasWorkflowLastDecision(nodeType)` | const / function | Phase 23 P4, released in v0.20.0: the node types whose outgoing edges see a `lastDecision` (`userTask` only); what `EXPR_LAST_DECISION_UNAVAILABLE` is checked against |
| `CONDITION_OPERATOR_OPTIONS` / `CONDITION_OPERATORS_REQUIRING_VALUE` | const | Condition operator catalog |
| `SlaDurationUnit` / `SlaDurationParts` / `SlaOption` | type/interface | Single-unit SLA duration authoring shapes |
| `SLA_DURATION_UNIT_OPTIONS` / `SLA_CALENDAR_MODE_OPTIONS` / `SLA_TIMEOUT_ACTION_OPTIONS` | const | zh-TW SLA select catalogs |
| `DEFAULT_SLA_CONFIG` | const | SLA applied when a node's timer is switched on |
| `composeSlaDuration` / `readSlaDurationParts` / `isSlaCalendarModeApplicable` | function | ISO duration ⇄ value+unit, and whether `BUSINESS_DAY` applies |
| `DEFAULT_QUORUM_THRESHOLD` | const | Threshold seeded when a `QUORUM` decision policy is first chosen |
| `composeQuorumThreshold` | function | Sanitises a quorum threshold (integer, min 1, `PERCENTAGE` capped at 100) |
| `readDesignTimeApproverCount` | function | Approvers a resolver is guaranteed to produce: the listed members of `DIRECT`, 1 for `INITIATOR`; `null` for runtime-resolved strategies |
| `isDecisionPolicyUnsatisfiable` | function | `true` when a `COUNT` quorum exceeds the approvers the node can ever collect |
| `defaultWorkflowEdgeId` | function | Default edge id factory |
| `createWorkflowNode` / `readNextWorkflowNodeIndex` | function | Node factory + id indexing. **Behaviour change:** a new `userTask` approver and a new NOTIFY `recipients` now default to `DEFAULT_MANAGER_RESOLVER` (the initiator's manager) instead of the placeholder `{ type: 'DIRECT', memberIds: ['member-001'] }`; callers that relied on the old placeholder must set a resolver themselves |
| `DEFAULT_MANAGER_RESOLVER` | const | `{ type: 'ORG_MANAGER', baseFromInitiator: true, levelsUp: 1 }` — the resolver `createWorkflowNode` seeds on new user and NOTIFY nodes, exported so a host can reuse or compare against it |
| `createWorkflowEdge` / `readInsertedOutgoingEdgeData` | function | Edge factory + inserted-edge data |
| `insertWorkflowNodeIntoDefinition` / `insertWorkflowNodeAtEdge` / `insertWorkflowNodeAfterNode` | function | Node insertion strategies |
| `renameWorkflowNode` / `applyWorkflowNodeTriggerMode` | function | Node data transforms |
| `hasWorkflowEntryCondition` / `setWorkflowNodeEntryCondition` | function | Since v0.29.0: which nodes can carry an `entryCondition` (user tasks and service tasks) and the edit that sets it (blank text removes it). Moved here from the React designer so the 進入條件 editor and the assistant's `set_node_entry_condition` write the same way; `@rytass/bpm-core-react` still re-exports them from `expression/workflow-expression-edits` |
| `normalizeDesignerWorkflowDefinition` / `removeAsyncNotifyOutgoingEdges` / `normalizeSingleIncomingTriggerModes` | function | Definition normalizers |
| `readFallbackWorkflowDefinition` / `isEmptyDesignerWorkflowDefinition` | function | Empty/default definition |
| `isWorkflowConnectionValid` / `isWorkflowNodeRemovable` / `isWorkflowNodeInputConnectable` / `isWorkflowNodeOutputConnectable` / `isAsyncNotifyServiceTask` | function | Connection rules. `isWorkflowNodeRemovable(node, nodes?)`: with the flow's `nodes`, an end can go while another one stays (released in v0.32.0); without them no end can |
| `isExclusiveGatewaySourceEdge` / `isParallelGatewaySourceEdge` / `toggleSelectedEdgeId` | function | Gateway/edge helpers |
| `isPassThroughExclusiveGateway(node, edges)` | function | `true` for an exclusive gateway whose `direction` is not `'split'` and that has exactly one outgoing edge — the default, or one with none of `condition` / `conditionFieldKey` / `conditionOperator` / `conditionValue` set. The engine takes that edge without evaluating a condition, so `readWorkflowDefinitionIssue` does not ask the gateway for a condition or a default path. The template designer no longer asks such a gateway for a condition either; it never required a default path. |
| `hasCompleteEdgeCondition(data)` | function | Released in v0.33.0. `true` when an edge's `WorkflowEdgeData` carries a finished condition: a non-blank CEL `condition`, or `conditionFieldKey` + `conditionOperator` with the `conditionValue` that operator needs (`IS_FILLED` / `IS_EMPTY` need none, `CONTAINS_ANY` at least one listed value). Both `readWorkflowDefinitionIssue` and the template designer ask for a condition only when this is `false`. |
| `readConditionValueList(value)` / `writeConditionValueList(values)` / `convertConditionValue(value, from, to)` | function | The option values (org unit ids, for an `org_unit` field) of a `CONTAINS_ANY` condition, kept in `conditionValue` as a JSON array (duplicates and blanks dropped; text that is not a JSON array reads as one value), and the value to keep when an edge's operator changes to or from `CONTAINS_ANY`. Released in v0.34.0 |
| `readSelectableReturnTargetNodeIds(definition, nodeId)` | function | The nodes an `allowedTargets: 'ANY'` return from `nodeId` may go to: the start event and every user task before `nodeId` — with a path to it, and reached from the start event without passing through it — in definition order, never `nodeId` itself. A later stage that loops back to `nodeId` is left out; the stages on every branch before a join are listed. Used by the engine and the return dialog |
| `readLastApprovedReturnTargetNodeId(definition, nodeId, approvedNodeIds)` | function | The target of a `returnToLastApprovedStage` return from `nodeId`: among the user tasks of `readSelectableReturnTargetNodeIds(definition, nodeId)` (the start event left out), the one that appears last in `approvedNodeIds` (standing approvals, oldest first); approvals on other nodes are ignored; with none, the start event id (the applicant). Throws `Workflow does not include a startEvent` without a start event. The engine and the return dialog both call it |
| `readLastApprovedStageApprovals(logs)` / `LastApprovedStageLog` (`{ eventType: string; nodeId: string \| null; payload: Readonly<Record<string, unknown>>; taskId?: string \| null }`) | function / interface | The standing approvals a person gave on a case, as nodes oldest first, from its activity logs in write (`seq`) order: `TASK_CREATED` records each task's round (`payload.tokenId`; a round is one node on one token); `TASK_DECIDED` `APPROVED` without `payload.automatic` adds one (remembering `payload.decisionId` and its task's round); `TASK_RECALLED` voids the one its `payload.decisionId` names; a `TOKEN_ADVANCED` on a node with a skip key voids that node's earlier approvals; a `TASK_DECIDED` `APPROVED` with `payload.automatic` (an SLA timeout approval) voids that node's approvals from older rounds and keeps a person's approval in the same round (all of the node's approvals when its round is unknown); `INSTANCE_RESUBMITTED` with `resubmitStrategy` `RESTART` voids all, `FROM_RETURN_POINT` none; other rows change nothing. The engine and the return dialog both call it, so they agree |
| `STAGE_SKIP_PAYLOADS` / `ANY_STAGE_SKIP_PAYLOAD_KEYS` | const | The `TOKEN_ADVANCED` payload key each way of skipping a node writes (`skippedByEntryCondition`, `skippedByFormMembers` (released in v0.31.0), `skippedByInitiatorExclusion`, `skippedByManagerChainReached`, `skippedByNodeActorExclusion`) and the list of all of them. The engine writes and reads them from here, as does `readLastApprovedStageApprovals` |
| `readWorkflowDefinitionIssue` / `readApproverResolverIssue` / `hasConfiguredConditionEdges` / `readServiceTaskMemberIds` | function | Validation. `readApproverResolverIssue` also reports a resolver type this build does not know, an empty `formPath` / `nodeIds`, a `levelsUp` below 1 on `FORM_MEMBER_MANAGER` / `NODE_ACTOR_MANAGER`, and a blank `DIRECT` / `POSITION` fallback on any fallback-capable resolver |
| `isOrgManagerChainDecisionPolicyInvalid` | function | `true` when an `ORG_MANAGER_CHAIN` approver is paired with a decision policy other than `SEQUENTIAL` / `PARALLEL_ALL` (or none); shared by `readWorkflowDefinitionIssue`, `lintWorkflowDefinition`, the designer and the `setUserTaskApprover` command, which swaps such a policy for `SEQUENTIAL` (the chain then signs nearest manager first) |
| `readOrgManagerChainIssue(resolver, subject)` | function | The Chinese issue line for the optional `startFrom` / `startPositionLevel` / `skipWhenStartReached` of an `ORG_MANAGER_CHAIN` (`null` when sound): an unknown or incomplete start, a start level that is not a whole number or is above `minPositionLevel`, a `CHAIN_CONTINUATION` start without a `nodeId`, a `skipWhenStartReached` that is not a boolean or `null`, a continuation together with `skipWhenStartReached: true`, and, for a notify node (`subject: '知會節點'`), any start other than the initiator and any `skipWhenStartReached: true`. Called by `readApproverResolverIssue` and `readNotifyRecipientsIssue`, and by the publish lint, so the designer and the backend agree |
| `readChainContinuationSourceIssues(definition, nodeId)` | function | The publish-time issues (Chinese lines, `[]` when sound or when `nodeId` is not a continuation) with a manager-chain stage that continues an earlier one: the named stage S must exist, be a `userTask` with an `ORG_MANAGER_CHAIN`, not be a continuation itself, start at the initiator or a prior stage's approver (`INITIATOR` / `NODE_ACTOR`, not `FORM_MEMBER`), lie upstream of `nodeId` on every path, and not be skipped by `entryCondition` / `excludeInitiator.whenEmpty: 'SKIP_NODE'` / `excludeNodeActors.whenEmpty: 'SKIP_NODE'` / `excludeFormMembers.whenEmpty: 'SKIP_NODE'`; an S with `skipWhenStartReached` or an SLA auto-approval is accepted. `nodeId`'s `minPositionLevel` must be higher than S's, and neither of its `excludeInitiator` / `excludeNodeActors` `whenEmpty` may be `INITIATOR_MANAGER`, nor its `excludeFormMembers.whenEmpty` `EXCLUDED_APPROVER_MANAGER`. Used by the publish lint (`TemplateService`) and the designer's 接續哪一關 menu |
| `canUserTaskBeSkippedByManagerChain(node)` | function | `true` when an `ORG_MANAGER_CHAIN` user task can skip its whole stage because the start person already reaches its level (`skipWhenStartReached: true` or a continuation). Reads the raw resolver, which can be missing or malformed on a draft. Behind the `managerChainReached` skip reason and the field-access lint: such a stage may not have approver-fillable fields |
| `NOTIFY_WEBHOOK_TARGET_LIMIT` / `NOTIFY_WEBHOOK_CONTEXT_PATHS` / `NOTIFY_WEBHOOK_ENDPOINT_VERSION_MAX` | const | Per-node webhook cap (10), the allowed `CONTEXT` binding paths, and the endpoint version ceiling (int32) |
| `NotifyWebhookTargetIdFactory` / `NotifyWebhookStructureIssue` / `NotifyWebhookStructureIssueCode` | type/interface | Injectable target-id generator; registry-independent webhook shape issue as a code (formatted separately by the designer and the backend lint), located by `targetIndex` / `bindingIndex` / `parameter`, plus `property` for `UNKNOWN_PROPERTY` (a key outside the contract, relative to the target or binding). Phase 23 P4／P5 integration, released in v0.20.0: `BINDING_EXPRESSION_REQUIRED` (an `EXPRESSION` source without a non-blank `expression`) |
| `defaultNotifyWebhookTargetId` / `createNotifyWebhookTarget` / `readNotifyWebhookTargets` | function | NOTIFY webhook target factory and reader |
| `isNotifyRecipientsEmpty` / `readNotifyRecipientsIssue` | function | Empty `DIRECT` recipients (allowed only with webhooks) vs a misconfigured recipient resolver. `readNotifyRecipientsIssue` checks the four form / prior-node sources with the same shape rules as an approval node (`formPath`, `levelsUp`, `nodeIds`, `fallback`), and refuses an `ORG_UNIT_MANAGER` with no organization; the backend publish lint checks the same and also applies the form-field and prior-node graph rules |
| `readNodeActorSourceSkipReasons(node)` / `NodeActorSourceSkipReason` | function/type | Why a user task may finish with nobody having approved it, which rules it out as a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` source, and by default as an `excludeNodeActors` stage (a host with `BPMRootModule` `excludeNodeActorsAllowSkippableStages: true` lets an `excludeNodeActors` stage be any of these: it is then only held to the position rules, and a listed stage whose last pass was a skip excludes nobody): `'entryCondition'` (a non-blank `entryCondition`), `'skipNode'` (`excludeInitiator.whenEmpty: 'SKIP_NODE'`), `'skipNodeByNodeActors'` (`excludeNodeActors.whenEmpty: 'SKIP_NODE'`), `'skipNodeByFormMembers'` (`excludeFormMembers.whenEmpty: 'SKIP_NODE'`, released in v0.31.0), `'autoApprove'` (`sla.onTimeout: 'AUTO_APPROVE'`; the engine does not count an SLA approval as a signature), `'managerChainReached'` (a manager chain with `skipWhenStartReached: true` or a `CHAIN_CONTINUATION` start, which skips the whole stage when its start already qualifies; added after `'entryCondition'`, `'skipNode'`, `'skipNodeByNodeActors'` and `'autoApprove'`, so an exhaustive `Record<NodeActorSourceSkipReason, …>` must list it). `[]` = always has a real signer. The designer's stage pickers, `readNodeActorSourceIssues` and `readExcludeNodeActorsIssues` (unless `allowSkippableStages`) read it |
| `canUserTaskHaveMultipleApprovers(node)` / `readSingleApproverSourceIssues(definition, sourceNodeIds)` | function | Whether more than one person can end up approving a user task, from its definition alone: `PARALLEL_ALL` and `SEQUENTIAL` yes, `SINGLE` and `PARALLEL_ANY` no, `QUORUM` yes for a `COUNT` threshold above 1 or any `PERCENTAGE`; a `DIRECT` resolver with one member, or an `INITIATOR` one, never, unless the stage's `excludeInitiator` or `excludeNodeActors` has `whenEmpty: 'INITIATOR_MANAGER'` (the one member may be the initiator, or may have approved a listed earlier stage, and the stage then goes to the initiator's managers, who can be several people), in which case the policy decides. The same holds for `excludeFormMembers.whenEmpty: 'EXCLUDED_APPROVER_MANAGER'` (released in v0.31.0). `readSingleApproverSourceIssues` turns it into Chinese issue lines for the stages a manager chain's `NODE_ACTOR` start names (`[]` = every stage has one signer); the publish lint calls it, and the designer's stage picker for that start should filter with the same predicate. Not part of `readNodeActorSourceIssues`, so `NODE_ACTOR` and `NODE_ACTOR_MANAGER` are unaffected |
| `readNodeActorSourceIssues(definition, nodeId, sourceNodeIds)` | function | Graph checks behind a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` node, as Chinese issue lines (`[]` = sound): the list is non-empty, free of repeats and of the node itself; every id is an existing `userTask`; no source can finish without a real signer (`readNodeActorSourceSkipReasons` is empty; see its row for the reasons); every path from the start reaches `nodeId` through a source (walking the graph as if every gateway were exclusive); no two sources sit on different branches of one `parallelGateway`; every source is upstream of `nodeId` (a path leads from it to the node) |
| `readNotifyServiceTaskIssue` | function | zh-TW issue for one NOTIFY node (recipients + webhooks); used by `readWorkflowDefinitionIssue` and the template designer's pre-save check |
| `EXCLUDE_INITIATOR_WHEN_EMPTY_VALUES` | const | The accepted `ExcludeInitiatorWhenEmpty` values |
| `readExcludeNodeActorsShapeIssue(config)` | function | zh-TW shape issue of a node's `excludeNodeActors` (no stage, blank or repeated ids, unknown `whenEmpty`), or `null`; needs no graph, used by `readWorkflowDefinitionIssue` and the designer's pre-save check |
| `readExcludeNodeActorsIssues(definition, nodeId, config, options?)` / `ExcludeNodeActorsIssueOptions` | function/interface | Graph checks behind `excludeNodeActors`, as Chinese issue lines (`[]` = sound): the shape issue first, then the node is not listed itself, every id exists and is a `userTask`, then each listed node on its own passes the position half of the `NODE_ACTOR` source rules (every path from the start to `nodeId` goes through it, upstream of `nodeId`; the wording talks about the exclusion). Without `options.allowSkippableStages: true` (the default) it also applies the skip half, refusing a listed node that can be skipped or pass without a real signer, the rule of every earlier release; the publish lint passes `true` only when `BPMRootModule` `excludeNodeActorsAllowSkippableStages` is set. With it, it does not apply the skip half (`readNodeActorSourceSkipReasons`): a listed node may have an entry condition, a `SKIP_NODE` fallback, an SLA auto-approval or a manager chain that skips, because the engine reads a listed node's last pass: a skip excludes nobody, and an SLA auto-approval (the task is created, but its approval is not a real signature) leaves an empty batch that excludes nobody either. And `SKIP_NODE` is not used on a node whose approver fills fields in. The rule "two sources on different branches of one parallel split" is not applied a second time. A stage on a parallel branch is still refused by the every-path coverage rule, like a `NODE_ACTOR` source (coverage reads a parallel gateway like an exclusive one); chain such stages one after another instead. The publish lint prefixes each line with `workflow.nodes.<id>.excludeNodeActors:` |
| `readStageMoveIssues(definition, node, schema)` | function | Publish checks behind `stageMove`, as Chinese issue lines (`[]` = sound): each target is an existing user task, neither before nor after `node`, in the same parallel branches with the same joins after it, keeps out what `node` keeps out, and neither it nor a later stage takes its approvers from a stage the moved case never signed; each form field exists and is not a table, file, member, org unit, static text or data-source field. In `libs/shared/src/lib/stage-move.ts`, exported from the package root only |
| `withStageMoveEdges(definition)` | function | A copy of the definition with the moves drawn in as edges: what leads to a stage that may be moved also leads to every stage it can end up on. For publish checks that walk the graph, not for running or displaying it; the same object when no stage may be moved. Exported from the package root only (not yet released) |
| `readDefaultExcludeFormMembersWhenEmpty(resolver)` | function | The `whenEmpty` the designer's toggle and the `set_user_task_exclude_form_members` tool use when none is chosen: `EXCLUDED_APPROVER_MANAGER`, or `FAIL` for a manager chain that continues an earlier one. Since v0.31.0 |
| `readExcludeFormMembersShapeIssue(config)` / `readExcludeFormMembersIssues(definition, nodeId, config)` / `EXCLUDE_FORM_MEMBERS_WHEN_EMPTY_VALUES` / `EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE` | function/const | Checks behind `excludeFormMembers`, as zh-TW lines: the shape (no field, blank or repeated paths, unknown `whenEmpty`), and additionally that `SKIP_NODE` is not used on a node whose approver fills fields in, and that a `DYNAMIC_FORM` approver's own field is not listed unless the node hands over to a manager (`EXCLUDE_FORM_MEMBERS_APPROVER_SOURCE_ISSUE`; a draft still saves). Whether each path is a member field of the bound form is checked by the server's publish lint. Since v0.31.0 |
| `readExcludeInitiatorIssue` | function | zh-TW issue when a userTask's `excludeInitiator` is set without a valid `whenEmpty`; used by `readWorkflowDefinitionIssue` and the template designer's pre-save check |
| `readInitiatorApproverExcludedIssue(node)` | function | zh-TW issue, naming the node, when a userTask's approver is `INITIATOR` and it also sets `excludeInitiator` (nobody could sign it); `null` otherwise. Used in the same two places (not released yet) |
| `readNotifyWebhookStructureIssues` / `isNotifyWebhookContextPath` | function | Structural webhook checks shared by the designer and `lintWorkflowDefinition`, including rejection of unknown keys (no URL/header/secret may be stored) |
| `isFormFieldCompatibleWithWebhookParameter` / `isNotifyWebhookValueCompatibleWithParameter` | function | Whether a form field or a concrete value can feed a webhook parameter type |
| `NotifyWebhookEndpointContract` (optional `deprecated` / `disabled`) / `NotifyWebhookCatalogIssue` / `NotifyWebhookCatalogIssueCode` | type/interface | The descriptor subset the catalog lint reads, and a catalog/form publish problem as a code (`ENDPOINT_MISSING`, `ENDPOINT_DEPRECATED`, `ENDPOINT_DISABLED`, `PARAMETER_REQUIRED`, `PARAMETER_UNKNOWN`, `FIELD_MISSING`, `FIELD_INCOMPATIBLE`, `CONSTANT_REQUIRED_NULL`, `CONSTANT_INCOMPATIBLE`, `CONTEXT_INCOMPATIBLE`) |
| `readNotifyWebhookTargetCatalogIssues` / `readNotifyWebhookCatalogIssueMessage` | function | Checks one well-formed target against its endpoint and the form — the rules behind the backend publish lint and the template designer's publish check — and the designer's zh-TW wording of an issue |
| `readConditionField` / `readConditionOperator` / `readConditionOperatorIds` / `readConditionValueOptions` / `readNextConditionOperator` / `readNextConditionValue` / `shouldConditionOperatorUseValue` / `readConditionLabel` / `readConditionOperatorLabel` / `readConditionValueLabel` / `readFormFieldOption` / `readConditionExpression` / `readFormFieldReference` / `readConditionExpressionOperator` / `readConditionExpressionValue` | function | Condition compilation (UI state → CEL). A `member` field is offered, and compiled for, "filled" / "empty" only; an `org_unit` field also `EQUALS`, `NOT_EQUALS` and `CONTAINS_ANY` with unit ids (not released yet). `readConditionLabel` takes an optional fourth argument, `valueOptions`, naming values the form schema does not list, such as org units; an org unit it does not name reads 找不到的組織 (not released yet) |
| `readFilledEntryCondition(field)` | function | The entry condition 「<field> 已填寫」 whose blank answer is sure to skip the node; `null` for a key that is not a plain identifier, whose condition throws on an untouched field (not released yet) |
| `isFieldFilledByEntryCondition(field, entryCondition)` | function | `true` when the entry condition is exactly the `IS_FILLED` condition `readConditionExpression` writes for the field (outer whitespace aside) and the key is a plain identifier; any other text, even one that implies it, is `false`. The publish lint and the designer use it to allow an optional member field as an approver (not released yet) |
| `readConditionOperatorOptionsForField` / `isMultipleSelectionConditionField` | function | Operators offered for a field, named for its value shape (a multiple-selection field — checkbox, or select / autocomplete in `multiple` mode — names `EQUALS` / `NOT_EQUALS` 包含 / 不包含 and compiles them to list membership); `readConditionOperatorLabel(operator, field?)` takes the field for the same naming |

## `@rytass/bpm-core-shared/workflow-command`

The serialisable command layer + pure reducer that both the designer UI and the LLM assistant drive the workflow through (single dispatch path).

| Name | Kind | Purpose |
|---|---|---|
| `WorkflowDesignerState` | interface | Single source of truth (definition + formSchema + selection + policy) |
| `WorkflowNodeAnchor` | interface | Where a new node wires in (`edgeId` / `afterNodeId`) |
| `WorkflowCommand` | type | Fine-grained primitive command union (add/rename/delete/duplicateNode (copies a user task, service task or exclusive gateway with its settings and wires the copy in after the original)/connect/setEdgeCondition/setUserTaskAllowReturn (turns 退回 on or off)/setNodeEntryCondition (released in v0.29.0: sets or, for blank text, removes a user task's or service task's entry condition)/setUserTaskReturnRequireComment/setUserTaskRequireApprovalComment (`false` drops the key)/setUserTaskReturnAllowedTargets (released in v0.32.0: optional `returnToLastApprovedStage`; omitted keeps the stored flag, `false` drops it)/setUserTaskNotificationChannels (released in v0.32.0: `channels: null` goes back to the member's own preferences; a stored `customTemplate` stays)/setUserTaskSla/setUserTaskDecisionPolicy/setUserTaskExcludeInitiator/setUserTaskExcludeNodeActors/setUserTaskExcludeFormMembers/setFieldAccessMatrix/removeLegacyFieldPermissions/…). `setFieldAccessMatrix { entries, nodeIds? }` writes every user task at once — a user task with no entry listed loses its `fieldAccess` key — or, with `nodeIds`, only those user tasks, leaving the rest as they are; it rejects an entry on a node that is not a user task or outside `nodeIds`, a `nodeIds` entry that is not a user task, a malformed entry, or one field listed twice for a node. `removeLegacyFieldPermissions { nodeId }` drops the deprecated `fieldPermissions` key without converting it |
| `FieldAccessMatrixEntry` | interface | `FieldAccessEntry` plus its `nodeId`, the shape of `setFieldAccessMatrix` entries |
| `WorkflowMacroCommand` | type | High-level intents (insertApprovalStep / insertNotification / insertConditionalBranch) |
| `AnyWorkflowCommand` | type | `WorkflowCommand \| WorkflowMacroCommand` |
| `WorkflowCommandEffects` | interface | Controller hints (`layout: boolean`) |
| `WorkflowCommandResult` | interface | `{ state, changed, error, issue, effects }` |
| `WorkflowCommandOptions` | interface | `{ createEdgeId? }` for deterministic runs |
| `applyWorkflowCommand` | function | Pure reducer for a single primitive command |
| `applyWorkflowMacroCommand` | function | Expands + folds a macro into primitives |
| `applyWorkflowCommands` | function | Folds a batch of primitives, threading state |
| `expandMacroCommand` | function | Macro → primitive command sequence |

## `@rytass/bpm-core-shared/workflow-toolset`

Provider-agnostic LLM toolset (JSON Schema) over the command layer, plus a read-only snapshot view.

| Name | Kind | Purpose |
|---|---|---|
| `JsonSchema` | type | `Readonly<Record<string, unknown>>` tool input contract |
| `WorkflowToolKind` | type | `'mutation' \| 'macro' \| 'query'` |
| `WorkflowTool` | interface | `{ name, description, inputSchema, kind }` |
| `WORKFLOW_TOOLSET` | const | The full tool catalog (mutations, macros, queries), incl. `set_node_entry_condition` (lints the CEL as `ENTRY_CONDITION` before writing, blank clears), `set_user_task_allow_return` and `set_user_task_return_allowed_targets` (the target can only be set while the stage allows returning, as on the screen; `LAST_APPROVED` is 退回最近一位同意的關卡, released in v0.32.0), `set_user_task_notification` (released in v0.32.0: `DEFAULT` / `IN_APP` / `IN_APP_EMAIL`), `set_user_task_return_require_comment`, `set_user_task_require_approval_comment`, `set_user_task_sla`, `set_user_task_exclude_initiator`, `set_user_task_exclude_node_actors`, `set_user_task_exclude_form_members` (released in v0.31.0), `set_user_task_decision_policy`, `set_field_access_matrix` (requires `nodeIds` and rewrites only those nodes, so a partial edit cannot clear the others; the user-task snapshot summary lists the node's 欄位設定 so the assistant can keep them) and `remove_legacy_field_permissions`. One mutation tool per designer-reachable command — the assistant's contract is parity with the property form |
| `WORKFLOW_TOOL_BY_NAME` | const | `ReadonlyMap<string, WorkflowTool>` lookup |
| `WorkflowNodeSnapshot` / `WorkflowEdgeSnapshot` / `WorkflowSnapshot` | interface | LLM-readable view of state |
| `readWorkflowSnapshot` | function | State → snapshot |
| `WorkflowToolResult` | type | Discriminated `{ ok, kind, … }` result |
| `ExecuteWorkflowToolOptions` | interface | Execution options (`createEdgeId?`, `resolveFormSchema?`, `directory?`, and — Phase 23 P4, released in v0.20.0 — `expressions?: WorkflowExpressionTools`) |
| `WorkflowExpressionTools` / `WorkflowExpressionRequest` / `WorkflowExpressionFinding` | interface | Phase 23 P4, released in v0.20.0: the host-injected backend lint / trial run / catalog behind the `get_expression_catalog` and `preview_expression` query tools. Every tool call that writes a free-text expression (`set_initiator_policy_cel`, an `EXPRESSION` approver or `NOTIFY` recipient list, a `SET_FORM_FIELD` value, a `WEBHOOK` payload, through primitives or macros) is linted through `lint` in the draft's dialect first and refused on an `ERROR` finding, on a lint that throws, and when no tools are injected; `set_edge_condition` builds its CEL and is not linted |
| `executeWorkflowTool` | function | Run one tool call (parse input → command → reducer); expression writes are linted first (see `WorkflowExpressionTools`) |

## `@rytass/bpm-core-shared/form-command`

The serialisable command layer + pure reducer the LLM assistant drives the **application form** through, the form-side twin of `workflow-command`. It produces the shapes the form builder produces (default keys, widths, options, `form.<key> <op> <literal>` condition expressions), so the builder renders any result. Never mutates its input and never throws for bad input: a refused command returns the same state with a Traditional Chinese `error`.

| Name | Kind | Purpose |
|---|---|---|
| `FormDesignerState` | interface | `{ schema: FormDefinitionSchema, uiSchema: FormUiSchema }` |
| `FormCommand` | type | `addField` / `updateField` / `moveField` / `setFieldWidth` / `setFieldValidation` / `setFieldVisibilityCondition` / `deleteField` (a field's `key` and type never change after creation) |
| `FormCommandResult` | interface | `{ state, changed, error }` |
| `applyFormCommand` | function | `(state, command) => FormCommandResult`; keeps `uiSchema.layout` in the same order as `schema.fields` |
| `FormFieldType` / `FormTableColumnType` / `FormFieldWidth` | type | `FormFieldDefinition['type']`, `TableColumnDefinition['type']`, `'FULL' \| 'HALF' \| 'THIRD'` |
| `FormFieldOptionInput` / `FormTableColumnInput` / `FormFieldValidation` / `FormFieldProps` / `FormFieldUpdate` | interface | Command inputs; `null` clears a setting. `FormFieldProps` also takes `readonly` (any type; `true` clears the field's `readonlyWhen`, `false` is dropped from the JSON; refused with `required: true` unless the field has a `defaultValue`), and `FORM_FIELD_PROP_KEYS` lists it for every type. For a table it takes `masterDetail` (`{ summaryColumnKeys }`, at least one, each a column of the table; `null` goes back to filling in the table; released in v0.32.0). `FormFieldValidation` also takes `after` / `earliest` (`date` / `datetime`, top-level fields only; `after` must name another top-level field of the same type) and `noOverlap` (`table`; must name the table's own columns). Deleting the field an `after` names drops that `after`; replacing a table's columns drops the `noOverlap` group columns that are gone, and the whole `noOverlap` when its start or end is no longer a same-type date column |
| `FormConditionOperator` / `FormVisibilityCondition` / `FormCondition` / `ParsedFormCondition` | type / interface | Visibility condition input (`equals`, `notEquals`, `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`) and its parsed form |
| `FORM_FIELD_TYPES` / `FORM_FIELD_WIDTHS` / `FORM_FIELD_TYPE_LABELS` / `FORM_FIELD_VALIDATION_KEYS` / `FORM_FIELD_PROP_KEYS` / `FORM_CONDITION_OPERATORS` | const | Field types, widths, Chinese type names, and the validation / prop keys each type accepts |
| `readDefaultFormFieldWidth` | function | `FULL` for textarea / file_upload / table, else `HALF` (the builder's default) |
| `generateFormFieldKey` | function | Unique key from a label: ASCII slug, else `<type>_<n>`, then `_2`, `_3`… |
| `parseFormConditionExpression` / `describeFormCondition` | function | Read a `visibleWhen` / `requiredWhen` / `readonlyWhen` expression the way the builder does; one-line Chinese description |

## `@rytass/bpm-core-shared/form-references`

Where a top-level form field is still referenced; the assistant uses it to refuse deleting a field the workflow or another field depends on.

| Name | Kind | Purpose |
|---|---|---|
| `readFormFieldReferences` | function | `(fieldKey, { workflowDefinition, schema?, fieldAccess? }) => readonly FormFieldReference[]`: edge conditions, entry conditions, approver resolvers with `formPath` / `EXPRESSION` / manager-chain `FORM_MEMBER` start, `excludeFormMembers.formPaths`, `SET_FORM_FIELD` path and value, notify recipients and webhook bindings, node field access, other fields' conditions and data source bindings (table columns included) |
| `expressionReferencesFormField` | function | Whether an expression reads `form.<key>` / `form["key"]` / `formData.<key>` |
| `FormFieldReference` / `FormFieldReferenceKind` | interface / type | `{ kind, description, nodeId?, edgeId?, fieldKey? }` |
| `ReadFormFieldReferencesOptions` / `FormFieldAccessSource` | interface | Options; unsaved field access entries per node |

## `@rytass/bpm-core-shared/form-toolset`

Provider-agnostic LLM toolset (JSON Schema) over the form command layer, the form-side twin of `workflow-toolset`.

| Name | Kind | Purpose |
|---|---|---|
| `FORM_TOOLSET` | const | `readonly WorkflowTool[]`: `list_field_types`, `get_form` (queries); `add_form_field`, `update_form_field`, `move_form_field`, `set_field_width`, `set_field_validation`, `set_field_visibility_condition`, `delete_form_field` (mutations). Tools that target an existing field take `fieldKey`; `add_form_field` takes `key` for the new field |
| `FORM_TOOL_BY_NAME` | const | `ReadonlyMap<string, WorkflowTool>` lookup |
| `FormFieldSnapshot` / `FormSnapshot` / `readFormSnapshot` | interface / function | LLM-readable view of the form; each field carries `readonly` (boolean, always read-only) next to `readonlyWhen`. `FormSnapshot.caseTitleFieldKeys?` lists the case title fields when set |
| `FormToolResult` / `FormToolConfirmation` | type / interface | `{ ok, kind: 'mutation' \| 'query' \| 'confirmation', … }`; a confirmation is `{ action: 'delete_form_field', fieldKey, fieldLabel, references }` |
| `ExecuteFormToolOptions` | interface | `{ workflowDefinition: WorkflowDefinition \| null, fieldAccess?, confirmedDeletions? }`; `confirmedDeletions` is set only by the host UI after the user confirms, never from model input |
| `executeFormTool` | function | Run one tool call. `delete_form_field` on a referenced field returns a `confirmation` and deletes nothing until the host runs it again with that field in `confirmedDeletions` (the tool schema has no way for the model to confirm) |

---

# 📦 `@rytass/bpm-core-client`

Cross-platform typed GraphQL/REST client. All functions ultimately use `fetch`.

## `@rytass/bpm-core-client` (root)

### Transport / Endpoint

| Name | Kind | Purpose |
|---|---|---|
| `requestGraphQl<T>(query, variables?, options?)` | async function | Generic GraphQL POST, returns typed data |
| `GraphQlRequestOptions` | interface | Per-request transport options; currently `signal?: AbortSignal` |
| `BPMGraphQLRequestError` | class | The `Error` `requestGraphQl` throws when the host answers with GraphQL errors. `message` joins the host messages with `; ` as before. `formDataIssues` (`readonly FormDataIssue[]`, `[]` when none) lists the refused form values, read from `extensions.originalError.formDataErrors` of each error. `code` (`string \| null`, `null` when none) is the host error code, read from `extensions.originalError.code` of the first error that carries one. Released in v0.21.0; `code` added in v0.23.0 |
| `readFormDataIssues(error)` | function | The `formDataIssues` of an error from `requestGraphQl`, or `[]`. Duck-typed, so it also reads an error from another copy of this package. All or nothing: when any entry has a reason this client does not know, it answers `[]`, so the caller falls back to the message rather than placing only some errors. Released in v0.21.0 |
| `readRequestErrorCode(error)` | function | The `code` of an error from `requestGraphQl`, or `null`. Duck-typed like `readFormDataIssues`. Lets a caller branch on a host code such as `FORM_FIELD_ACCESS_TABLE_ROWS_LOCKED` without parsing the prose message. Released in v0.23.0 |
| `readGraphQlEndpoint()` | function | Resolve current GraphQL endpoint URL |
| `resolveDefaultGraphQlEndpoint(hostname)` | function | Pure helper to derive endpoint from hostname |
| `readApiBaseUrl()` | function | Resolve REST auth base URL |
| `resolveApiBaseUrlFromGraphQlEndpoint(url)` | function | Reverse-derive auth base URL from GraphQL URL |

### Client configuration

Process-wide overrides read by every request. `configureBPMClient()` replaces the whole configuration on each call; it does not merge.

| Name | Kind | Purpose |
|---|---|---|
| `BPMClientConfig` | interface | Optional `baseUrl`, `authBaseUrl`, `fetch`, `headers`, and for streaming attachment upload (ADR 31) `attachmentUploadBaseUrl` (base URL without `/upload` or `/supplement`; when set, `uploadAttachment` and `supplementInstanceAttachment` post raw bytes there instead of base64 through GraphQL; unset by default) and `attachmentUploadMaxBytes` (keep equal to the server's `attachmentUploadMaxBytes`; a larger file is refused before it is sent; only read when `attachmentUploadBaseUrl` is set) |
| `configureBPMClient(config)` | function | Replace the active configuration |
| `readBPMClientConfig()` | function | Return the active configuration (for tests and inspection; do not mutate it) |
| `resolveBPMFetch()` | function | The configured `fetch`, falling back to the global `fetch` |
| `readBPMConfiguredHeaders()` | function | The configured `headers`, or an empty record; internal transports merge them into outbound requests |
| `readAttachmentUploadBaseUrl()` | function | The configured `attachmentUploadBaseUrl` without trailing slashes, or `null` when unset or blank |
| `readAttachmentUploadMaxBytes()` | function | The largest file a screen should offer, in bytes, or `null` when unknown (also exported from `@rytass/bpm-core-client/workflow`). No `attachmentUploadBaseUrl`: `10 * 1024 * 1024`, the GraphQL upload cap. Base URL and `attachmentUploadMaxBytes` set: that value. Base URL only, or `attachmentUploadMaxBytes` not a positive safe integer: `null`, the server decides |

### REST Auth Client

| Name | Kind | Purpose |
|---|---|---|
| `ApiMember` | interface | Authenticated member profile |
| `ApiPublicMember` | interface | Publicly visible test-member profile |
| `listApiTestMembers()` | async function | List demo wrapper-host accounts |
| `loginApi({ identifier, password })` | async function | POST `/auth/login`, browser auto-stores cookie |
| `logoutApi()` | async function | POST `/auth/logout` |
| `readApiCurrentMember()` | async function | GET `/auth/me`; returns `null` on 401 |

### Member Directory

| Name | Kind | Purpose |
|---|---|---|
| `MemberProfileRecord` | interface | id / name / email / avatar |
| `MemberDirectoryPage` | interface | Pagination wrapper |
| `resolveMembers(ids)` | async function | Batch memberId → profile (deduped) |
| `searchMembers(query, { selectableMembers }?)` | async function | Sends the query as `searchText`; which fields match is decided by the host's `BPMMemberResolver.search`. With `selectableMembers` (a member field's setting), sends it as `selectableMembersJson` and BPM searches inside the people it allows the signed-in member (released in v0.28.4) |
| `MemberSearchScopeOptions` | interface | `{ selectableMembers? }` for `searchMembers` and `listMemberDirectoryPage`; released in v0.28.4 |
| `listMemberDirectoryPage({ page, pageSize, searchText, selectableMembers? })` | async function | Full directory pagination; with `selectableMembers` the page and `totalCount` are counted inside the people it allows (released in v0.28.4) |

## `@rytass/bpm-core-client/organization`

| Category | Names |
|---|---|
| Types | `OrgUnitType`, `ManagerResolutionScopeType` |
| Records | `OrgUnitRecord`, `OrgUnitOptionRecord`, `OrgUnitRetirementImpactRecord`, `PositionRecord`, `MembershipRecord`, `ManagerResolutionRecord`, `OrganizationSummaryRecord`, `OrganizationDirectoryRecord`, `ResolvedManagerRecord` |
| Queries | `readOrganizationDashboard()` (admin pages; `membershipSearchText` narrows `filteredMemberships` and `membershipCount`, and is left out of the query when blank, so a server without it still answers; released in v0.31.0), `readOrganizationDirectory()` (every unit, position and membership; the designer's read, open to designers), `listMemberships()`, `listManagerResolutions()`, `readResolvedManager()`, `readOrgUnitRetirementImpact(id)` |
| Picker queries (any signed-in member) | `searchOrgUnitOptions(searchText)` (live units; the server returns 20 by default and at most 50), `resolveOrgUnitOptions(ids)` (retired units included with `deleted: true`; duplicate ids are dropped and a long list is sent in requests of at most 100 ids, the server's limit; result order is not guaranteed, match by `id`; no request for an empty list) — both return `OrgUnitOptionRecord[]` |
| OrgUnit Mutations | `createOrgUnit()`, `updateOrgUnit()`, `deleteOrgUnit(id, { transferToOrgUnitId? })`, `commitOrgUnitTreeDraft()` |
| Position Mutations | `createPosition()`, `updatePosition()`, `deletePosition(id)` |
| Membership Mutations | `createMembership()`, `updateMembership()`, `deleteMembership()` |
| ManagerResolution Mutations | `createManagerResolution()`, `updateManagerResolution()`, `deleteManagerResolution()` |

## `@rytass/bpm-core-client/ai-conversation`

| Category | Names |
|---|---|
| Records | `BPMAiConversationSummaryRecord` (`id`, `templateId`, `title`, `changeCount`, `createdAt`, `updatedAt`), `BPMAiConversationRecord` (+ `messagesJson`), `SaveBPMAiConversationInput` |
| Queries | `listBPMAiConversations({ templateId, search? })`, `readBPMAiConversation(id)` (`null` when it is not the caller's) |
| Mutations | `saveBPMAiConversation(input)` (create without `id`, update with it), `renameBPMAiConversation(id, title)`, `deleteBPMAiConversation(id)` |

## `@rytass/bpm-core-client/form`

| Category | Names |
|---|---|
| Records | `FormDefinitionRecord`, `FormDefinitionVersionRecord`, `FormBuilderRecord`, `FormSchemaLintResult` |
| Type | `FormDefinitionListStatus` |
| Queries | `listFormDefinitions()`, `listFormDefinitionsPage()` (optional `includeHostManaged`, ADR 27 §9; `FormDefinitionRecord.hostManaged`), `readFormBuilder()`, `lintFormSchema()`, `listFormDataSources()`, `previewFormFieldOptions()`, `readFormFieldOptions()`, `previewResolveFormFieldOptions()`, `resolveFormFieldOptions()` |
| Mutations | `createFormDefinition(name)`, `updateFormDefinition()`, `updateFormDefinitionDraft()`, `publishFormDefinitionVersion()`, `publishFormDefinitionContent()` |
| Factory | `createFieldDefinition()` (accepts `'table'`), `createTableColumnDefinition()` |

### Form DataSource records

| Name | Kind | Purpose |
|---|---|---|
| `FormDataSourceControl`, `FormDataSourceParameterType`, `FormDataSourceRevalidationPolicy` | type | Client-facing descriptor unions |
| `FormDataSourceParameterRecord`, `FormDataSourceDescriptorRecord` | interface | Catalog descriptor records |
| `FormDataSourceOptionsResultRecord` | interface | Search result: page options, `nextCursor`, and `waitingForFieldKeys` |
| `FormDataSourceResolveResultRecord` | interface | Resolve result: authoritative options, `unresolvedValues`, and `waitingForFieldKeys` |
| `PreviewFormFieldOptionsInput`, `RuntimeFormFieldOptionsInput` | interface | Preview/runtime search input contracts (optional `signal`) |
| `PreviewResolveFormFieldOptionsInput`, `RuntimeResolveFormFieldOptionsInput` | interface | Preview/runtime resolve input contracts: `values` plus an optional `signal` |

`waitingForFieldKeys` is the authoritative answer to "can this control be queried
yet". The browser never receives the descriptor, so it cannot tell a required
parameter from an optional one; a non-empty list means no provider call was made
and `options` is empty. `unresolvedValues` reports the already-selected values
the source can no longer account for — the read-only resolve queries report the
gap instead of failing, while submit/resubmit stay all-or-nothing.

### Form DataSource state helpers

| Name | Kind | Purpose |
|---|---|---|
| `FormDataSourceFieldStatus` | type | Renderer state union: idle, dependency wait, loading, valid, stale, invalid, or unavailable |
| `mergeFormDataSourceOptions()` | function | Immutable selected/snapshot/page option merge with stable order |
| `readSelectedFormDataSourceOptions()` | function | Hydrate only selected options with authoritative labels |
| `readFormDataSourceSelectedValues()` | function | Read the selected option values carried by a field value, dropping blanks |
| `readMissingFormDataSourceOptionValues()` | function | Find selected values without an authoritative option |
| `readMissingFormDataSourceDependencies()` | function | Find FIELD (and, with row values, ROW_FIELD) bindings that are not yet present — advisory only; runtime callers must take `waitingForFieldKeys` from the server result. `EXPRESSION` and unknown kinds report nothing: only the backend knows what an expression reads |
| `readFormDataSourceValueSignature()` | function | Stable value signature for change detection |

### Form DataSource error helpers

| Name | Kind | Purpose |
|---|---|---|
| `FORM_DATA_SOURCE_ERROR_CODES` | const | Stable DataSource error codes returned by the GraphQL surface |
| `FormDataSourceErrorCode` | type | Union of the stable DataSource error codes |
| `readFormDataSourceErrorCode()` | function | Extract the DataSource code from a rejected request, else `null` |
| `readFormDataSourceErrorMessage(error, language?)` | function | Map a rejected request to display copy in `language` (`'zh-TW'` default, or `'en'`; a `WorkflowLintLanguage`), else `null` |
| `readFormSchemaLintMessage(error, language?)` | function | Replace the code inside a publish-lint line with copy in `language` (`'zh-TW'` default, or `'en'`), keeping the field path |

### Form DataSource builder helpers

| Name | Kind | Purpose |
|---|---|---|
| `FormDataSourceBindingFieldOption` | interface | Type-compatible form-field choice for a parameter binding |
| `FormDataSourceBindingValueKind` | type | `'CONSTANT' \| 'EXPRESSION' \| 'FIELD' \| 'ROW_FIELD'` binding discriminator |
| `isFormDataSourceDescriptorCompatible()` | function | Enforce descriptor capability requirements for a control |
| `readCompatibleFormDataSourceDescriptors()` | function | Filter catalog descriptors for a control |
| `readFormDataSourceParameterType()` | function | Map a form field to a DataSource parameter type |
| `readCompatibleFormDataSourceBindingFields()` | function | List type-compatible dependency fields, excluding the target |
| `readFormDataSourceBinding()` | function | Read one parameter binding from a dynamic field |
| `upsertFormDataSourceFieldBinding()` | function | Immutably add, replace, or remove one parameter binding |
| `renameFormDataSourceFieldBindings()` | function | Keep FIELD bindings valid when a form field key changes, including bindings inside table columns |
| `renameFormTableColumnBindings()` | function | Keep a table's ROW_FIELD bindings valid when a column key changes |
| `readFormDataSourceFieldDependencyKeys()` | function | List fields referenced by dynamic bindings |
| `readFormDataSourceBindingValue()` | function | Read a constant binding value |
| `readFormDataSourceBindingValueKind()` | function | Read the binding source discriminator (`CONSTANT` / `EXPRESSION` / `FIELD` / `ROW_FIELD`); `null` for no binding or a kind this version does not know |
| `readFormDataSourceBindingExpression()` | function | The expression text of an `EXPRESSION` binding, as written (never parsed or evaluated in the browser) |
| `readCompatibleFormTableColumnBindingFields()` | function | List type-compatible sibling columns for a ROW_FIELD binding |

### Form Rendering Helpers (pure functions, no GraphQL)

| Name | Kind | Purpose |
|---|---|---|
| `FormRendererValues` | type | Key → value map during render |
| `FormRendererValidationResult` | interface | Validation outcome |
| `ConditionOperator` | type | Operator union |
| `ParsedConditionRule` | type | Parsed condition AST |
| `buildFormRendererValues()` | function | Build initial values from schema (table fields seed `minRows` rows) |
| `readVisibleFormRendererFields()` | function | Filter visible fields by condition |
| `validateFormRendererValues()` | function | Whole-form validation, recursing into table rows; cell errors keyed by instance path. Synchronous; optional `testPattern` runs each format pattern (default `RegExp#test`, no time limit). Also holds the visible date fields and tables to `after`, `earliest` and `noOverlap` (same shared checks as the engine; a custom `errorMessage` replaces the text, a cell that already has a required or text error keeps it, an overlap marks the start cell of both rows); optional `clock: FormDateRuleClock` is the organization's today for `earliest`, which is not checked without it |
| `FormRendererWholeForm` | interface | `{ schema, values }`: the whole form a partial `schema` belongs to, passed as `wholeForm` to `validateFormRendererValues` / `validateFormRendererValuesInWorker` so the date rules compare with fields and columns the checked schema lacks (an approver's fill) |
| `validateFormRendererValuesInWorker()` | async function | The same validation with the format patterns run in a Web Worker under `TEXT_FIELD_PATTERN_TIME_BUDGET_MS` of matching time; a pattern not answered in time is reported as `…的格式檢查逾時…`. Falls back to `validateFormRendererValues` when no worker can start (no `Worker`, CSP without `worker-src blob:`) or the worker fails. Input takes the same optional `clock`. Options: `createWorker`, `deadlineMs` |
| `createFormPatternWorker()` | function | The default worker (`blob:` URL), or `null` where `Worker` is unavailable |
| `FormPatternWorker` / `FormPatternCheckRequest` / `FormPatternCheckResponse` | type | The worker contract, for a host or test that supplies its own `createWorker` |
| `FormRendererPatternTimeoutError` | class | Thrown by a `testPattern` that could not answer in time; the value is reported as not checked |
| `FORM_PATTERN_WORKER_START_ALLOWANCE_MS` | const | 1000: how long past the budget the main thread waits before terminating the worker |
| `focusFormRendererField(key)` | function | DOM focus on a field or a table cell instance path |
| `readFormTableCellPath()` | function | Build the `<tableKey>[<i>].<columnKey>` instance path |
| DataSource query inputs | interface | `PreviewFormFieldOptionsInput` / `RuntimeFormFieldOptionsInput` / `PreviewResolveFormFieldOptionsInput` / `RuntimeResolveFormFieldOptionsInput` accept an optional `rowValues`, and their `fieldKey` accepts a `<tableKey>.<columnKey>` schema path |
| `readFormTableRows()` | function | Narrow a field value to table rows |
| `readFormTableRowBounds()` | function | Resolve a table's effective `minRows` / `maxRows` |
| `createFormTableRow()` | function | Build one row seeded from the column defaults |
| `isFormRendererFieldVisible / Required / Readonly` | function | Predicate helpers |
| `evaluateConditionExpression()` | function | Evaluate a condition expression |
| `parseConditionRule()` / `buildConditionExpression()` | function | Rule ↔ string conversion for one rule; `parseConditionRule` returns `null` for an expression of several `&&` clauses |
| `parseConditionRules()` / `joinConditionClauses()` | function | Several rules ↔ one `&&`-joined expression (all must hold); a single-rule expression reads back as a one-item list, and any unreadable clause makes the whole expression unsupported |
| `readDefaultConditionOperator / Value()` | function | Defaults for condition UI |
| `readConditionOperatorOptions / Option()` | function | Operator menu helpers |
| `readDatePickerValue` / `formatDatePickerValue` / `formatDateTimePickerValue` | function | Mezzanine DatePicker bridging |
| `isNumberFieldDefinition / isDateFieldDefinition / isSelectFieldDefinition` | function | Type guards |
| `readSelectOption / readFieldOptionAsSelectOption` | function | Select-option helpers |
| `parseOptionalNumberInput`, `clampOptionalNumber` | function | Numeric-input helpers |

## `@rytass/bpm-core-client/template`

| Category | Names |
|---|---|
| Records | `ApprovalTemplateRecord`, `ApprovalTemplateCategoryRecord`, `ApprovalTemplateVersionRecord`, `FormDefinitionRecord`, `FormDefinitionVersionRecord`, `PublishedFormVersionOption`, `MemberProfileRecord`, `WorkflowDryRunStepRecord`, `WorkflowDryRunResultRecord`, `TemplateDesignerRecord` (`formVersionIndex` lists every version of every form, drafts included, as `FormVersionIndexEntry`; `formVersions` stays published-only), `FormVersionIndexEntry`, `ApprovalTemplatesPage` (`templates` is `ApprovalTemplateListRecord[]`), `ApprovalTemplateListRecord` (`ApprovalTemplateRecord` + `hasDraftVersion`), `ApprovalTemplateCategoriesPage`, `ComposeApprovalTemplateWithFormResult` |
| Types | `ApprovalTemplateListStatus` (`DRAFT` / `PUBLISHED` / `UNPUBLISHED_CHANGES`), `ApprovalTemplateCategoryStatus` |
| Queries | `listApprovalTemplates()`, `listApprovalTemplatesPage()` (optional `includeHostManaged`, ADR 27 §9: omitted leaves host-managed templates out), `getApprovalTemplateByKey(key)` (ADR 27 §6; rejects when no live template has the key, never filtered by `hostManaged`), `listApprovalTemplateCategoriesPage()`, `readTemplateDesigner()`, `searchPublishedFormVersionOptions()`, `resolveMemberOptions()`, `searchMemberOptions()` |
| Mutations | `createApprovalTemplate()`, `updateApprovalTemplate({ id, name, description, categoryId })` (always sends `categoryId`; `null` detaches), `createApprovalTemplateCategory()`, `updateApprovalTemplateCategory()`, `deleteApprovalTemplateCategory()`, `updateApprovalTemplateDraft()`, `forkApprovalTemplate()`, `publishApprovalTemplateVersion(versionId, releaseNote?)`, `rollbackApprovalTemplateVersion()`, `composeApprovalTemplateWithForm()`, `activateApprovalTemplate(id)`, `deactivateApprovalTemplate(id)` |
| Types | `ApprovalTemplateActivationStatus` (`'ACTIVE' \| 'ALL' \| 'INACTIVE'`, accepted by `listApprovalTemplates()` / `listApprovalTemplatesPage()`), `ApprovalTemplateLaunchMode` (`'HOST_ONLY' \| 'OPEN'`, ADR 27 §5; `ApprovalTemplateVersionRecord.launchMode`, `ApprovalTemplateVersionRecord.releaseNote?` (the publish note; migration `TemplateVersionReleaseNote0000000036000`, GraphQL `ApprovalTemplateVersion.releaseNote`, mutation arg `publishApprovalTemplateVersion(releaseNote)`: trimmed, blank stored as null, over 500 characters refused with 400), and an optional `launchMode` on `updateApprovalTemplateDraft()` / `composeApprovalTemplateWithForm()` — omitted keeps the draft's). `ApprovalTemplateRecord` carries `key: string \| null` and the read-only `hostManaged: boolean`; `createApprovalTemplate()` takes an optional `key`, and `composeApprovalTemplateWithForm()` an optional `templateKey` (upsert by key) |
| Dry-run | `dryRunApprovalWorkflow()` |
| Preview before submitting | `readSubmissionApproverPreviewEnabled()`, `previewSubmissionApprovers()` |
| Expression tools (Phase 23 P4, released in v0.20.0; all designer-only, 403 otherwise) | `previewExpression(input, options?)` (`LINT` or `EVALUATE`; the sample is sent only for `EVALUATE`), `readExpressionCatalog({ usagePoint, formDefinitionVersionId? }, options?)`, `analyzeWorkflowExpressions(draft, options?)`, `previewWorkflowDialectUpgrade(draft, options?)` (the cel-legacy → cel-v2 differences of a draft, `complete: false` when the check ran out of time), `readExpressionFieldReferences(analysis)` (field key → labels of the expressions reading it); records `ExpressionIssueRecord`, `ExpressionEvaluationRecord`, `ExpressionPreviewRecord`, `ExpressionPreviewMode`, `PreviewExpressionInput`, `ExpressionCatalogRecord`, `ExpressionCatalogFieldRecord`, `ExpressionCatalogFunctionRecord`, `WorkflowExpressionAnalysisRecord`, `WorkflowExpressionsRecord`, `WorkflowDialectDifferenceRecord`, `WorkflowDialectUpgradePreviewRecord`, `WorkflowExpressionsDraft`. Copy: `readExpressionIssueMessage(issue, definition?, language?)` (one finding as a designer sentence, prefixed with where it sits when `definition` holds the label) and `readExpressionLabelLocation(label, definition, language?)`; `readWorkflowLintMessage` also translates `EXPR_LAST_DECISION_UNAVAILABLE` |
| Publish lint copy | `readWorkflowLintMessage(message, definition, language?)` — rewrites the structural publish-lint lines (blank node label, exclusive-split edge count and default edge, parallel-join incoming edges, reachability, path to end, cycles, start/end count, NOTIFY outgoing edges, field permission and approver-filled-field lines, plus — released in v0.20.0 — the Phase 23 P2 expression lint lines `<label>: EXPR_*[ <subject>]`, including those of NOTIFY webhook `EXPRESSION` bindings (`workflow.nodes.<nodeId>.action.webhooks[<t>].bindings[<b>].from.expression`, named by node label, webhook position and parameter), and the unknown `expressionDialect` line) into `language` (`'zh-TW'` by default, or `'en'`), naming the node by its label from `definition` instead of its id or array index; unknown lines, ids outside `definition`, and nodes or edges it cannot read pass through unchanged, and an unsupported `language` falls back to `'zh-TW'`. `WorkflowLintLanguage` (`'en' \| 'zh-TW'`), `WORKFLOW_LINT_LANGUAGES`, `DEFAULT_WORKFLOW_LINT_LANGUAGE`. |
| Form binding expression lint copy (Phase 23 P4／P5 integration, released in v0.20.0) | `parseFormBindingExpressionLintLine(line)` → `FormBindingExpressionLintLine` (`{ fieldIndex, columnIndex, bindingIndex, code, subject }`, `columnIndex` `null` for a top-level field) or `null` — reads a form publish-lint line `schema.fields[<f>](.columns[<c>])?.dataSource.bindings[<b>].from.expression: EXPR_*[ <subject>]`; `readFormBindingExpressionLintMessage({ code, columnLabel, fieldLabel, parameterLabel, subject? }, language?)` — the same line as one designer sentence naming field, column and parameter by label. Every `EXPR_*` code has its own zh-TW / en sentence and none contains `'; '`. The form builder uses these instead of copy of its own |
| Template viewer grants (administrator only) | `listApprovalTemplateViewerGrants(templateId, { includeRevoked? })`, `readApprovalTemplateViewerGrantsAllowed(templateId)` (`false` when the read policy excludes the template), `readApprovalTemplateViewerGrantMemberCount(targets)` (distinct members all targets together name today, deactivated ones included), `addApprovalTemplateViewerGrant({ templateId, targetType, targetId, includeDescendants? })`, `revokeApprovalTemplateViewerGrant(id)`; records `ApprovalTemplateViewerGrantRecord`; types `ApprovalTemplateViewerGrantTargetType` (`'ORG_UNIT' \| 'POSITION'`), `ApprovalTemplateViewerGrantTargetInput`, `AddApprovalTemplateViewerGrantInput` |
| SLA timeout actions | `listEnabledSlaTimeoutActions()` (designer-only): the `SlaConfig['onTimeout']` values switched on in the API process; `REMIND` is always one. A dedicated SLA worker may have others on |
| Webhook catalog | `listWorkflowWebhookEndpoints({ includeDeprecated? })` (designer-only; no URL, header or secret), `WorkflowWebhookEndpointRecord` (P6 adds `disabled`), `WorkflowWebhookParameterRecord`, `WorkflowWebhookEndpointSource` |
| Webhook endpoint administration (P6) | `readWorkflowWebhookEndpointManagement()`, `listWorkflowWebhookManagedEndpoints()`, `listWorkflowWebhookEndpointAudits(endpointId)`, `createWorkflowWebhookEndpoint(input)`, `updateWorkflowWebhookEndpoint(input)`, `setWorkflowWebhookEndpointActive(id, active)`, `rotateWorkflowWebhookEndpointSecret(id, signingSecret)`, `testWorkflowWebhookEndpoint(id)`; records `WorkflowWebhookEndpointManagementRecord`, `WorkflowWebhookManagedEndpointRecord` (header names and `hasSigningSecret` only), `WorkflowWebhookEndpointAuditRecord`, `WorkflowWebhookEndpointAuditAction`, `WorkflowWebhookEndpointTestResultRecord`; inputs `CreateWorkflowWebhookEndpointInput`, `UpdateWorkflowWebhookEndpointInput`, `WorkflowWebhookEndpointHeaderInput`, `WorkflowWebhookEndpointParameterInput` (administrator-only) |

## `@rytass/bpm-core-client/workflow`

### Types / Records

| Group | Names |
|---|---|
| Instance | `ApprovalInstanceState`, `ApprovalInstanceRecord` (incl. `formDataOptionSnapshot` / `formDataOptionSnapshotJson`, the optional `formDataFingerprint` — selected only by `readApprovalInstance` — and the optional `submittedByMemberId` — the member who filed it when that is not the initiator; `null`, absent or equal to `initiatorMemberId` means the initiator did — and the optional `viewerCanSupplementAttachments`, selected only by `readApprovalInstance`), `ApprovalInstanceView`, `ApprovalInstancesPageInput / Result`, `ApprovalInstancePageInfoRecord`, `LaunchContext` (`templateVersion` also carries the current version's parsed `workflowDefinition`, so the launch page can tell which fields approvers fill in), `LaunchableTemplateRecord` |
| Field filter (ADR 25) | `ApprovalInstanceFieldFilter`, `ApprovalInstanceFieldFilterOperator`, `ApprovalInstanceSort`, `ApprovalInstanceSortDirection` (type re-exports of `@rytass/bpm-core-shared`), `FilterableFieldIssueKind` (`'INVALID_VALUES' \| 'TYPE_CHANGED'`), `FilterableFieldIssueResult` |
| Task | `TaskStatus`, `TaskAssignmentType`, `TaskDecisionAction`, `TaskRecord` (incl. `isAdhoc` / `adhocType` / `adhocOriginTaskId` / `adhocDirectiveId` / `candidateMemberIds` / `openCandidateMemberIds` / `nodeLabel` / `hasFillableFields` — a non-ad-hoc task whose node lets its approver fill in fields; read a missing value as `false`), `TaskCandidateRecord` (incl. `sequence`), `TaskDecisionRecord`, `WorkflowTokenRecord`, `MemberOpenTaskRecord`, `InactiveMemberWithOpenTasksRecord` (`memberId`, `name`, `email`, `openTaskCount`; the rows of `listInactiveMembersWithOpenTasks`), `MemberTaskRole`, `TaskReassignmentOutcome`, `TaskReassignmentErrorCode`, `TaskReassignmentResultRecord` |
| Stuck instance | `StuckApprovalInstanceKind` (`'DECISION' \| 'RESUBMIT'`), `StuckApprovalInstanceRecord` (the rows of `listStuckApprovalInstancesPage`), `StuckApprovalInstancesPage` (`instances`, `totalCount`) |
| Ad-hoc | `AdhocDirectiveType`, `AdhocDirectiveStatus`, `AdhocTargetKind`, `AdhocPreApprovalRejectBehavior`, `AdhocTargetOptions`, `AdhocDirectiveRecord` (incl. the optional `heldMemberId`, filled only by merging `readAdhocHeldMemberIds`), `AdhocTargetCandidateRecord` (`memberId`, `name`, `orgUnitName`, `positionName`), `AdhocTargetCandidateListRecord` (`members`, `truncated`, `limit`; `members` is empty whenever `truncated` is true), `AdhocTargetPositionOptionRecord` (`id`, `code`, `name`) |
| Webhook delivery | `WorkflowWebhookDeliveryStatus`, `WorkflowWebhookDeliveryRecord` (no URL, header or payload; `endpointLabel` is `null` once the endpoint is unregistered) |
| Form snapshot | `FormDefinitionSnapshot`, `WorkflowFormData` |
| Activity | `ActivityLogRecord` |
| Member | `MemberProfileRecord`, `MemberDirectoryPage`, `MemberTaskPage` (`tasks`, `totalCount`; one page of `listInboxTasksPage` / `listApprovalHistoryTasksPage`), `MemberTaskTemplateFilter` (`templateIds?`, `templateKey?`; the template filter both take) |
| Inbox page | `InboxTaskSort` (`field`, `direction?`), `InboxTaskFilter` (`field`, `contains?`, `from?`, `to?`), `InboxTaskHostColumnValue` (`key`, `value`), `InboxTaskPageItem` (`task`, `caseTitle`, `templateName`, `initiatorMemberId`, `initiatorName`, `submittedAt`, `arrivedAt`, `hostColumns`), `InboxTaskPage` (`items`, `totalCount`, `openCount`, `hostColumnsUnavailable`, `initiatorNamesUnavailable`) |
| Delegation | `DelegationScopeType`, `DelegationRuleStatus`, `DelegationRuleRecord` (Phase 23 P4, released in v0.20.0: `scopeConditionDialect`, selected by every delegation query; `createDelegationRule` takes an optional `scopeConditionDialect`) |
| Notification | `NotificationChannel`, `NotificationDigestMode`, `NotificationStatus`, `NotificationType`, `NotificationResolution`, `NotificationRecord` (incl. `silenced` — recorded but not announced), `NotificationPreferenceRecord` |
| Attachment / Signature | `AttachmentRecord` (incl. optional `source`, `note`), `AttachmentSource` (`'FORM' \| 'SUPPLEMENT'`), `SignatureRecord`, `SignatureVerificationRecord` |
| Template embed | `ApprovalTemplateRecord`, `ApprovalTemplateVersionRecord` |
| Approver preview (not yet released) | `SubmissionApproverStageStatus`, `SubmissionApproverStageRecord`, `SubmissionApproverPreviewRecord` |
| Dashboard | `WorkflowDashboardSummaryRecord` |

### Queries

| Name | Purpose |
|---|---|
| `listApprovalInstances()` | All instances (unpaginated) |
| `listApprovalInstancesPage({ view, state, searchText, page, pageSize, templateId, fieldFilters, sort })` | Paginated list (shared by inbox / sent / cc / search). `templateId` is sent as given (`null` for none). `fieldFilters` and `sort` (ADR 25) are sent as GraphQL variables only when they are non-empty, so an older server is unaffected by calls that do not use them. Field conditions and form-field sort keys need `templateId`; the server refuses them without one. Without `sort`, the server orders by `created_at DESC`, tie-broken by `id` |
| `listFilterableFieldIssues({ templateId?, formDefinitionId?, schemaJson })` | Designer check (ADR 25): wraps the `filterableFieldIssues` query and returns `FilterableFieldIssueResult[]` (`kind`, `path`, `label`, `fieldType`, `templateId`, `templateName`, `message` (the server's Chinese sentence), `conflictVersionNumbers`, `invalidInstanceCount`, `sampleInstanceIds`). Read-only: it blocks nothing |
| `readApprovalTemplateCurrentFormSchema(templateId)` | Parsed form schema of the template's current version, or `null`; the list page reads it to build one control per filterable field (ADR 25) |
| `readApprovalInstance(id)` | One full instance with all relations |
| `readApprovalInstanceTitles(instanceIds)` | `{ id, caseTitle, state }` of several cases as `ApprovalInstanceTitleRecord[]`; match by `id`, a case the viewer may not open is left out. Same request limits as `listTaskDecisionsByTaskIds` |
| `readLaunchContext(templateId)` | Launch-page bootstrapping data. The second request also reads the current template version's `workflowDefinitionJson` (`approvalTemplateVersion(id:)`, only that one version) into `templateVersion.workflowDefinition` |
| `listLaunchableTemplates()` | Templates the current member may launch |
| `listInboxTasks(memberId)` | My pending tasks, all of them |
| `listInboxTasksPage({ assigneeMemberId, page, pageSize, templateIds?, templateKey? })` | One page of my pending tasks, newest first, as `MemberTaskPage` (`tasks`, `totalCount`); wraps `inboxTasks` and `inboxTaskCount` in one request. `templateIds` / `templateKey` (`MemberTaskTemplateFilter`, ADR 27 §7) keep tasks of those templates only, in the list and the count alike; both given means both must match |
| `readInboxTaskPage({ page, pageSize, sort?, filters? })` | The signed-in member's open tasks, searched, sorted and paged over all of them (GraphQL `inboxTaskPage`), as `InboxTaskPage`; each row carries the case title, template and applicant names, submission and arrival times and the host columns, so no case needs to be read per row. No `sort` means newest first. Errors lead their message with `BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED`, `BPM_INBOX_HOST_COLUMNS_UNAVAILABLE` or `BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE` |
| `listMemberOpenTasks(memberId)` | Administrator: the open tasks a member holds on running instances (assignee, or a PENDING / CLAIMED / WAITING / ON_HOLD candidate seat), with `memberRole` and `candidateStatus` |
| `listInactiveMembersWithOpenTasks()` | Administrator: members the host reports as deactivated who still hold open tasks, with `openTaskCount` (the rows `listMemberOpenTasks` returns for them), as `InactiveMemberWithOpenTasksRecord` (`memberId`, `name`, `email`, `openTaskCount`), sorted by name in `zh-Hant-TW` order, namesakes by `memberId`. Empty when the host member resolver does not implement `resolveInactive`, or when the engine is wired without the identity module |
| `listStuckApprovalInstancesPage({ page, pageSize })` | Administrator: one page of the running or returned instances that could not move on to their next stage and still cannot, newest failure first, one row each, as `StuckApprovalInstanceRecord` (`instanceId`, `instanceTitle`, `templateId`, `templateName`, `initiatorMemberId`, `kind` `'DECISION' \| 'RESUBMIT'`, `nodeId`, `nodeLabel`, `taskId`, `pendingActorMemberIds` — who has to press again now, `failedActorMemberId`, `automatic` — `'SLA_AUTO_APPROVE'` when the system was approving an overdue task, `message`, `failedAt`), returned as `StuckApprovalInstancesPage` with `totalCount`. Wraps the `stuckApprovalInstances` and `stuckApprovalInstanceCount` queries in one request |
| `listApprovalHistoryTasks(memberId)` | My historical decisions, the latest 50 |
| `listApprovalHistoryTasksPage({ assigneeMemberId, instanceState?, page, pageSize, templateIds?, templateKey? })` | One page of the tasks I acted on, most recently acted on first, as `MemberTaskPage`; `instanceState: 'RUNNING'` keeps cases still under way. Wraps `approvalHistoryTasks` and `approvalHistoryTaskCount` in one request |
| `readWorkflowDashboardSummary({ currentMemberId, from, to })` | Dashboard metrics. The four instance counts (`activeInstanceCount`, `completedInstanceCount`, `rejectedInstanceCount`, `totalInstanceCount`) cover the instances the member can read within the range; `pendingTaskCount` / `overdueTaskCount` count only the member's own to-dos — the same set as `listInboxTasks`, so sequential `WAITING` candidates and a settled countersign vote are not counted — narrowed to those instances |
| `listTaskDecisions(taskId)` | All decisions on one task |
| `listTaskDecisionsByTaskIds(taskIds)` | The decisions of several tasks, oldest first; match by `taskId`. Sent in requests of at most 100 distinct ids; no request for an empty list |
| `listAttachments(instanceId)` | Attachment list |
| `readAttachmentDownloadUrl / PreviewUrl({ ... })` | Signed download/preview URLs |
| `readInstanceSignatures(id)` | Signature/verification records |
| `listAdhocDirectives(instanceId)` | Ad-hoc directives recorded on one instance |
| `readRecallableTaskId(instanceId)` | The id of the task whose approval the signed-in member could take back right now, or `null` (also `null` while the host has `signerRecallEnabled` off). A query of its own, not a field of `readApprovalInstance`, so a server that does not know it cannot fail the instance page |
| `listWorkflowWebhookDeliveries(instanceId)` | Notify-node webhook deliveries of one instance, oldest first (administrator-only) |

### Mutations

| Name | Purpose |
|---|---|
| `submitApprovalInstance({ ... })` | Launch a new instance. The optional `initiatorOrgUnitScopeIds` limits which of the initiator's memberships the case uses to find managers (see "Initiator membership scope"); absent or `null` leaves the field out of the input, so an older server is unaffected; an empty list is sent as is and refused with 400. The service command also takes an optional `submittedByMemberId` (who actually pressed submit when it is not the applicant); the GraphQL mutation always sets it to the signed-in member and does not accept it as input. Absent means the initiator. Nodes with `excludeInitiator` keep that member out of their approvers exactly like the initiator; the instance exposes it as `ApprovalInstance.submittedByMemberId` (nullable — `null` on rows written before the column existed means "the initiator submitted it"), and `INSTANCE_STARTED` carries it in its payload. A distinct submitter can read the instance (detail, timeline, attachments) and finds it in the `SENT` and ordinary readable lists, but resubmit and cancel stay initiator-only; the initiator's `INSTANCE_COMPLETED` notification then reads "…已完成。（由 X 代為送出）" and its payload carries `submittedByMemberId` and the rendered sentence `submittedByNote` (the built-in body is `…已完成。{{submittedByNote}}`; both keys are absent, and the body unchanged, when the initiator submitted it themselves). The name is looked up once at submit, before the submit transaction, and recorded as `submittedByName` on `INSTANCE_STARTED` (absent when the initiator submitted); the lookup (`NotificationService.readMemberDisplayName(memberId)`, public so the engine can call it before opening the transaction; call it outside any transaction) falls back to the member id on error or after 2 s, and completion reads that record instead of calling the identity source inside the approval transaction |
| `decideTask({ ... })` | Decide a task (`action`: APPROVED / REJECTED / RETURNED / TRANSFERRED). On an APPROVED decision the approver of a non-ad-hoc task can send `formDataJson` (a JSON object of top-level `fieldKey` to value, merged into the form data) for the fields the node lets its approver fill in (`fieldAccess` `fill` other than `NONE`), with `expectedFormDataFingerprint` — the `formDataFingerprint` read with the instance. The GraphQL mutation requires the fingerprint whenever `formDataJson` is sent (`'{}'` counts as sent); the service command may leave it out, and then skips the staleness check. The merge is saved before the decision is signed, so the signature, any gateway after the node and an end node all see the filled values. `TASK_DECIDED` then carries `changedFieldKeys` (sorted keys whose value changed, never the values; absent when none changed). Neither field has a length cap, like `submitApprovalInstance` and `resubmitApprovalInstance`. The client `decideTask` takes this as the optional `fill: { formData, expectedFormDataFingerprint } \| null` (the two travel together, so one cannot be given without the other); it adds `formDataJson` (the `formData` serialised) and `expectedFormDataFingerprint` to the input only when `fill.formData` has at least one key, so an ordinary decision, `fill: null` or an empty `formData` sends neither, and an older server that does not know the fields is unaffected. A task that is no longer open, or that the member already decided, rejects with a `409` whose code `readRequestErrorCode(error)` reads, one of `TASK_ACTION_ERROR_CODES` |
| `cancelApprovalInstance({ ... })` | Cancel an instance |
| `recallTaskApproval({ taskId, comment? })` | Take back the signed-in member's own approval on `taskId`; resolves with nothing, so reload the instance for the new task. A blank `comment` is left out. A refusal rejects with a `409` whose code `readRequestErrorCode(error)` reads, one of `SIGNER_RECALL_ERROR_CODES` or `SIGNER_RECALL_REFUSED_BY_HOST`; for the latter, `readFormDataIssues(error)` reads the host's messages |
| `recallApprovalInstance({ instanceId, comment? })` | The signed-in initiator takes `instanceId` back while nobody has acted on it since it was last submitted; resolves with nothing, so reload the instance. A blank `comment` is left out. A refusal rejects with a `409` whose code `readRequestErrorCode` reads as one of `INITIATOR_RECALL_ERROR_CODES` |
| `readCanRecallApprovalInstance(instanceId)` | Whether the signed-in member could take `instanceId` back right now; a separate query so an older server cannot fail the instance page. Callers treat a failure as `false` |
| `readApprovalInstanceOrgUnitScope(instanceId)` | The `initiatorOrgUnitScopeIds` the case was submitted with, or `null` without a scope; a separate query so an older server cannot fail the instance page. Callers treat a failure as `null` |
| `listInitiatorOrgUnitScopeOptions(templateId)` / `InitiatorOrgUnitScopeOptionRecord` | The organisation trees (`{ orgUnitId, name }`, the tree's top unit) the signed-in member may limit a submission to; empty while the host has not turned `initiatorOrgUnitScopeEnabled` on, for a member in one tree, and for a template with an initiator policy |
| `resubmitApprovalInstance({ ... })` | Re-submit after return. The optional `comment` is the applicant's note on what changed: trimmed, and left out of the input when blank so an older server that does not know the field is unaffected. A non-blank comment needs a server that has the field, so deploy the server first. The server caps it at 2000 UTF-16 code units, the JS string length, counted on the raw input before the service trims it (`@MaxLength` on `ResubmitApprovalInstanceInput.comment`, enforced by the host's `ValidationPipe` like every other DTO limit; the instance page's box sets the same `maxLength`) and stores it, trimmed (blank becomes `null`), as `comment` in the `INSTANCE_RESUBMITTED` activity-log payload |
| `uploadAttachment({ file, formFieldPath, instanceId?, taskId? })` | Upload; the optional `instanceId` and `taskId` (default `null`) bind the file at once, and are refused (403) unless the uploader can read that case and the task belongs to it. Approver-filled files are normally uploaded unbound and bound by `decideTask`. Without `attachmentUploadBaseUrl` the file goes as base64 through GraphQL (up to 10 MiB); with it, as a raw-byte POST to `${attachmentUploadBaseUrl}/upload`, and a failure rejects with `BPMAttachmentUploadError` (ADR 31) |
| `supplementInstanceAttachment({ file, instanceId, note? })` | Add a supplementary attachment to an `APPROVED` / `REJECTED` case (ADR 29 §2). Resolves with the stored `AttachmentRecord` (`source: 'SUPPLEMENT'`). Rejects with 403 when the template policy does not name the caller, 409 when the case is not closed, 404 for an unknown case. Sent like `uploadAttachment`: base64 through GraphQL, or with `attachmentUploadBaseUrl` set a raw-byte POST to `${attachmentUploadBaseUrl}/supplement`, where the 403 / 409 / 404 above arrive as `BPMAttachmentUploadError` with code `FORBIDDEN` / `CONFLICT` / `NOT_FOUND` |
| `BPMAttachmentUploadError` / `BPMAttachmentUploadErrorCode` | What the streaming path of `uploadAttachment` / `supplementInstanceAttachment` rejects with (an `Error` with `code`, `status`, `maxBytes`; `readRequestErrorCode` reads `code` too). `status` is the HTTP status, or `null` when nothing was sent or the request got no answer; `maxBytes` is the size limit when the refusal was about size and the limit is known, else `null`. Codes by outcome: `ATTACHMENT_TOO_LARGE` (the file exceeds `attachmentUploadMaxBytes`, refused before sending with `status` `null`, or the server answered 413), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `UPLOAD_FAILED` (any other non-2xx, or a 2xx body that is not JSON), `NETWORK_ERROR` (`fetch` threw: the connection broke, or the server cut a refused body that ran past the upload limit + 1 MiB). The message is the server's `message` when it is a non-empty string (403, 404, 409 and other statuses), else a fixed Chinese sentence; 413 and the pre-check use `formatAttachmentTooLargeMessage` |
| `formatAttachmentSizeLimit(maxBytes)` / `formatAttachmentTooLargeMessage(maxBytes \| null)` | A limit as people read it (`10 MB`, `1.5 MB`: whole megabytes as an integer, otherwise rounded to one decimal) and the refusal text built from it (`檔案超過 {N} MB 上限`, or `檔案超過系統上限` for `null`) |
| `requestAdhocCountersign({ taskId, target, comment? })` | Ad-hoc countersign — parallel task joins the next user task |
| `requestAdhocPreApproval({ taskId, target, onReject, comment?, holdRequester? })` | Ad-hoc pre-approval — blocks the current stage until approved. `holdRequester: true` lets the target sign first: the caller cannot act until it ends, then is assigned the stage again |
| `configureAdhocStageNotification({ taskId, target, channels? })` | Notify targets when the current stage ends (any outcome) |
| `configureAdhocCompletionNotification({ taskId, target, channels? })` | Notify targets when the instance reaches a terminal state |
| `cancelAdhocDirective(directiveId)` | Withdraw a still-pending ad-hoc directive, or a running pre-approval that holds the caller (`heldMemberId`); once that one ended the caller it held gets 409 `TASK_NOT_PENDING`, anyone else a 409 without a code |
| `readAdhocHeldMemberIds(instanceId)` | Who each running `holdRequester` pre-approval keeps waiting, as `ReadonlyMap<directiveId, memberId>`. A query of its own, so a server without `heldMemberId` rejects only this one; treat a failure as nobody |
| `searchAdhocTargetPositionOptions({ taskId, searchText, limit? })` | The positions somebody holds today, for the add-signer dialog's position lookup on `taskId`; `searchText` matches the code or name (a blank one lists the first, highest level first), the server answers 20 by default and 50 at most, and refuses (HTTP 403) callers who may not add signers on `taskId`. Pair a result's `id` with `listAdhocTargetCandidates({ taskId, positionId })` |
| `listAdhocTargetCandidates({ taskId, orgUnitId?, positionId?, includeDescendants? })` | Expand an org unit or a position into the members the signer could add on `taskId`; give exactly one of `orgUnitId` and `positionId`, and `includeDescendants` only with `orgUnitId` (sent as `null` when left out). A refusal rejects with a message only: the transport carries no HTTP status, and a Nest `HttpException` leaves `readRequestErrorCode` at `null`, so a host with no member directory is recognised by the message `member directory is not available` |
| `retryWorkflowWebhookDelivery(id)` | Re-queue an attempted `FAILED` webhook delivery under the same id (administrator-only) |
| `reassignTask({ taskId, fromMemberId, toMemberId, reason, dryRun? })` | Administrator: move one open seat of a task to another member in place. The task id does not change and no decision or signature is written. The node's `allowTransfer` does not apply: it limits the holder, not the administrator. A refusal rejects with the error code in the message unless `dryRun` is set, which reports the outcome and writes nothing |
| `reassignMemberTasks({ fromMemberId, toMemberId, reason, dryRun?, taskIds? })` | Administrator: move the open tasks a member holds, one transaction and one result per task; a refused task does not stop the others. The optional `taskIds` limits the batch to those tasks; leave it out for every open task (the client then sends no `taskIds` key at all, so an older server is unaffected). An empty list is refused with a `BadRequestException` by the service itself, whether or not the host runs a `ValidationPipe`, so it can never be read as "all". An id the member does not hold (already moved, instance finished, unknown) gets no result row and no error; compare the ids you sent with the ids returned to find them. A call that sends `taskIds` needs a server that has the field, so deploy the server first and the screens after |
| `adminCancelApprovalInstance({ instanceId, reason })` | Administrator: end someone else's running or returned instance. `reason` is required (a blank one is refused before the instance is read); it is stored on the `INSTANCE_CANCELLED` activity record, whose payload carries `cancelledByAdministrator: true`, and sent to the initiator as an in-app notification unless the administrator is the initiator. Returns nothing |

### Member helpers (in workflow subpath)

`resolveMemberProfiles(ids)`, `searchMembers(query)`, `listMemberDirectoryPage({ ... })`.

`readLaunchFormDraftsEnabled()`: whether the host turned drafts on. `readMyLaunchFormDraft(templateId)`, `saveLaunchFormDraft({ formData, templateId, templateVersionId })`, `deleteLaunchFormDraft(templateId, updatedAt?)` (with `updatedAt`, only the draft last saved then; `LaunchFormDraftRecord`): the signed-in member's draft of a template. `readLaunchFormVersion(templateVersionId)` (`LaunchFormVersionRecord`): the form and workflow an older draft was filled in on.

### Delegation

`listDelegationRules({ ... })`, `listDelegationRulesPage({ ... })`, `createDelegationRule({ ... })`, `revokeDelegationRule({ ... })`.

### Notification

Task notification payloads (`TASK_ASSIGNED`, `TASK_TRANSFERRED`) carry `hasFillableFields: boolean` next to `allowReject`: `!task.isAdhoc` and the node has at least one `fieldAccess` entry whose `fill` is not `NONE`, computed once where the payload is built, so every path that creates one reports it: first assignment, sequential activation, transfer, administrator reassignment, the task an ad-hoc directive opens (always `false`: it is ad-hoc) and the origin task reopened after an ad-hoc pre-approval is rejected (a normal task, so it follows its node like the others). The key is absent on notifications created before this release; treat absent as `false`. Hosts reading `payloadJson` should treat `true` as "the recipient must open the case to fill in fields" and not offer a one-tap approve.

The same payloads carry `requireApprovalComment: true` when the node has `UserTaskNodeData.requireApprovalComment` on, and the key is **absent** otherwise (never written as `false`, so the payload of every other node is unchanged). Unlike `hasFillableFields` it also follows an ad-hoc task, because that task runs on the main node and its approval needs the comment too. Hosts reading `payloadJson` should treat `true` as "the recipient must open the case to write the approval comment" and not offer a one-tap approve; the built-in `NotificationDrawer` does that: 同意 becomes 開啟案件. A notification created before this release has no such key, so the drawer still offers 同意 for it and the engine's refusal (「此節點要求同意時填寫意見，請輸入意見後再同意。」) is the only guard, shown inside the approve dialog.

`readCommentPhrasesEnabled()`: whether the host turned reusable comments on. `listMyCommentPhrases()`, `addCommentPhrase(phrase)`, `deleteCommentPhrase(id)` (`CommentPhraseRecord`): the signed-in member's reusable comments.

`listNotifications({ ... })` (accepts `includeArchived`, `beforeId` keyset paging and `changedSince`; records carry `NotificationRecord.updatedAt`), `readUnreadNotificationCount(memberId)`, `readNotificationEmailEnabled()` (whether the API host sends email; rejects on an API older than the query), `readNotificationSummary()` (`NotificationSummaryRecord` — `{ unreadCount, latestUpdatedAt }`), `markNotificationRead({ ... })`, `markNotificationsRead({ ids })` (resolves to the ids that changed), `markAllNotificationsRead({ ... })`, `archiveNotifications({ ids })`, `unarchiveNotifications({ ids })`, `readNotificationPreference(memberId)`, `updateNotificationPreference({ ... })`.

### Pure helpers

| Name | Purpose |
|---|---|
| `readApprovalInstanceCaseTitle(instance)` | Re-exported from `@rytass/bpm-core-shared` (as are the next two). Display title from an instance. A title the submitter wrote is shown as stored; one `isFormDataCaseTitle` recognises as built from the form is built again from the field it was built from (not the first field, which may be approver-filled), and an empty one from the first field that can title a case; data-source values are named from the option snapshot. A case submitted without a title stores the template name, which counts as a written title |
| `isFormDataCaseTitle({ ... })` | Whether a stored title was built from the form: `<field label>：<value>` for a field that can title a case (stored or snapshot label), or, with `uiSchema`, the values of `caseTitleFieldKeys` joined by ` - `, where only `omittableFieldKeys` may be missing. A title that only starts with a field label or one value is the submitter's. The case page uses it on resubmit to rebuild a form-built title from the resubmitted values |
| `readFormDataCaseTitle({ ... })` | Display title from form data before submission: the `caseTitleFieldKeys` values, else the first field that can title a case. Skips table, member (人員選擇) and org unit (組織選擇) fields and labels a table value as `N 列`. Optional `optionSnapshots` (an instance's `formDataOptionSnapshot`) names a data-source value; without it the stored value is shown. It does not evaluate `visibleWhen`: a host with its own launch page removes the hidden fields' values from `formData` before calling it |

---

# 📦 `@rytass/bpm-core-nestjs-module`

NestJS module, entities, services, migrations. Embedded via `BPMRootModule`.

## Module entry

| Name | Kind | Purpose |
|---|---|---|
| `BPMRootModule` | NestJS Module | Embed everything in one import |
| `BPMRootModuleOptions` / `BPMRootModuleAsyncOptions` | interface | Host wiring. **Every field is optional** — `forRoot()` and `forRootAsync()` boot with no arguments. Wiring-time only (never from `useFactory`, because Nest reads them while building routes, the schema, and handler metadata): `memberResolverProvider`, `attachmentStorageProvider`, `businessCalendarProvider`, `expressionFunctionsProvider`, `formDataSourceRegistryProvider`, `initiatorCustomFieldsResolverProvider`, `instanceGuardProvider` (released in v0.23.0), `workflowReadPolicyProvider` (released in v0.28.0), `workflowServiceTaskDispatcherProvider`, `workflowWebhookRegistryProvider`, `resolverMetadataFactory`, `attachmentRoutePrefix`, `identityRegisterResolvers`, `imports`, `inject`. Everything else lives on `BPMRootRuntimeOptions` and can come from `useFactory`. |
| `BPMRootRuntimeOptions` | interface | Everything settable at runtime: the flattened notification/attachment/signature/identity options, `authContextFactory`, the flattened workflow-webhook options (`workflowWebhookTargetSources`, `workflowWebhookAllowedUrlPatterns`, `workflowWebhookEnforceAllowlistForRegistry`, `workflowWebhookSecretEncryptionKey`, and the `workflowWebhookDelivery*` scheduler/retry/timeout settings), `organizationTimeZone` (IANA zone in which organization effective dates are read; default `Asia/Taipei`, see the organization section), `expressionFunctions` (host expression functions, combined with `expressionFunctionsProvider`; see the expression functions section), `expressionMissingFormFieldsAsNull` (ADR 27 §3, default `false`: expressions read an unfilled top-level form field as `null`, a table as `[]`; changes `has(form.x)` to `true` for such a field, see docs/05 §5.1.2), `excludeNodeActorsAllowSkippableStages` (default `false`: publish refuses an `excludeNodeActors` stage that can be skipped, as before; `true` accepts it, and a skipped one excludes nobody; pass the same value to `TemplateDesignerView` / `TemplateComposeWizardView`, released in v0.25.0), `initiatorRecallEnabled` (default `false`, released in v0.28.5: together with a template's `allowInitiatorRecall`, lets an initiator take a case back while nobody has acted on it; it emits `INSTANCE_RECALLED`, never `INSTANCE_RETURNED`, so handle that event first; see `docs/07-workflow-execution.md` §5.7), `organizationWriteHook` (`BPMOrganizationWriteHook`, released in v0.31.0: host hook run inside the transaction of every organization write; see the organization section), `commentPhrasesEnabled` (default `false`: lets a member keep comments to reuse when signing; off, the phrase operations answer 403; see "Upgrading from 0.34.x"), `launchFormDraftsEnabled` (default `false`: lets a member keep an unfinished launch form; off, the draft operations answer 403; see "Upgrading from 0.34.x"), `submissionApproverPreviewEnabled` (default `false`, not yet released: an applicant may ask who would sign before submitting; off, `submissionApproverPreview` answers 403; see docs/11 §2j), `initiatorOrgUnitScopeEnabled` (default `false`, released in v0.28.6: lets a submission carry `initiatorOrgUnitScopeIds`; off, a submission with a scope answers 400; see "Initiator membership scope"), `signerRecallEnabled` (default `false`: lets a signer take back an approval the next stage has not acted on; a recall emits only `NODE_ACTIVATED` for the signer's own stage, so re-read the instance's tasks on it, and notifications already sent cannot be taken back), and ready instances `memberResolver`, `attachmentStorage`, `businessCalendar`, `formDataSourceRegistry`, `initiatorCustomFieldsResolver`, `instanceGuard` (released in v0.23.0), `workflowReadPolicy` (`BPMWorkflowReadPolicy`, released in v0.28.0: templates whose cases read-all does not open), `workflowServiceTaskDispatcher`, `workflowWebhookRegistry`, and the numbers `instanceGuardTimeoutMs` (released in v0.23.0; default 5000) and `workflowReadPolicyTimeoutMs` (released in v0.28.0; default 5000). This is exactly what a `forRootAsync` `useFactory` returns, and it is embedded in `BPMRootModuleOptions` too, so a setting moves between `forRoot` and `forRootAsync` without reshaping. Prefer an instance over its `*Provider` twin whenever the value needs a secret. |
| `BPMRootModuleAsyncFactoryOptions` | type (deprecated) | Alias of `BPMRootRuntimeOptions` |
| `BPM_ROOT_OPTIONS` | injection token | The resolved `BPMRootRuntimeOptions`. BPM resolves the host `useFactory` **once** and publishes it here; every BPM sub-module reads this one token. Previously each sub-module called the host factory itself (five times per boot), so an instance-constructing factory handed a different instance to each consumer. |
| `BPMRootOptionsModule` / `BPMRootOptionsModuleAsyncOptions` | Module / interface | Global module publishing `BPM_ROOT_OPTIONS`; wired for you by `BPMRootModule` |
| `buildTypeOrmModuleOptions(config)` | function | Build TypeORM options including migrations |
| `BPM_CORE_MIGRATIONS` | const | 41-class migration array |
| `AllExceptionsFilter` | ExceptionFilter | Unified GraphQL/REST exception filter |

## `@rytass/bpm-core-nestjs-module/bpm-auth`

Auth contract layer — lib does not own auth; host plugs in.

| Name | Kind | Purpose |
|---|---|---|
| `BPMAuthContext` | interface | Current-user context the host provides. Optional `impersonatorMemberId` (`string \| null`): set by the host's `authContextFactory` when someone else (for example an administrator who switched into this member) is acting as `memberId`; BPM still acts as `memberId` everywhere, and `decideTask` records the id on the `TASK_DECIDED` payload |
| `BPMAuthContextFactory` | type | Host callback that produces the `BPMAuthContext` for a request |
| `BPMAuthContextAccessor` | interface | Reads the current auth context (bound to `BPM_AUTH_CONTEXT_ACCESSOR`) |
| `BPM_AUTH_CONTEXT_ACCESSOR`, `BPM_AUTH_MODULE_OPTIONS` | injection token (`Symbol`) | Accessor binding and resolved module options |
| `BPMAuthModule` | Module | Auth contract module |
| `BPMAuthModuleOptions`, `BPMAuthModuleAsyncOptions` | interface | Module options (e.g., `authContextFactory`) and their async variant |
| `readAuthenticatedBPMContext()` | async function | Read the current auth context, failing when there is none |
| `BPMAuthenticatedGuard`, `BPMAdminGuard`, `BPMDesignerGuard` | Guard | Route protection for any signed-in member, administrators, and designers |
| `BPMAuthenticated()`, `BPMAdminOnly()`, `BPMDesignerOnly()` | decorator | Class or method decorators that set the guard requirement |
| `BPMCurrentAuthContext()`, `BPMCurrentMemberId()` | parameter decorator | Inject the current auth context or member id into a resolver argument |
| `isBPMAdmin()`, `isBPMDesigner()` | function | Role predicates behind the admin and designer guards |
| `BPMResolverAccessLevel` | type | `'admin' \| 'designer' \| 'authenticated'` — the authority BPM's own guards require for one handler |
| `BPMResolverHandlerDescriptor` | interface | `{ access, resolverName, methodName }` describing one BPM GraphQL or REST handler; `methodName` is the GraphQL field name, or the REST handler name (`uploadAttachmentFile`, `supplementAttachmentFile`, ADR 31) |
| `BPMResolverMetadataFactory` | type | Host callback returning the route metadata to stamp on a handler |
| `applyBPMResolverMetadata(factory)` | function | Replays a factory over every registered BPM handler, writing metadata onto the prototype method a guard receives as `context.getHandler()`. Called for you by `BPMRootModule` when `resolverMetadataFactory` is set. |
| `listBPMResolverHandlers()` | function | Every handler the factory will be offered — used to build a host permission map |
| `registerBPMResolverClassAccess`, `registerBPMResolverMethodAccess` | function | Internal registration used by BPM's own authorization decorators |
| `withBPMResolverAccess(access, decorate)` | function | Wraps a BPM authorization decorator so the decorated class/method joins the registry |

## `@rytass/bpm-core-nestjs-module/identity`

| Name | Kind | Purpose |
|---|---|---|
| `BPM_MEMBER_RESOLVER`, `MEMBER_RESOLVER` (deprecated alias) | injection token | Host identity source. Optional since the zero-configuration round — BPM registers `defaultMemberResolverProvider` when the host supplies neither `memberResolver` nor `memberResolverProvider` |
| `DefaultBPMMemberResolver` | class | Built-in fallback resolving every member to its own id, so BPM boots without a directory. Names are raw ids and emails are empty, so email notifications through it go nowhere; it warns once at construction outside `development` / `test` |
| `defaultMemberResolverProvider` | provider | Registers `BPM_MEMBER_RESOLVER`, preferring a `memberResolver` instance published under `BPM_ROOT_OPTIONS` and otherwise `DefaultBPMMemberResolver` |
| `BPMMemberResolver`, `MemberResolver` (deprecated alias) | interface | Resolver contract — `resolve`/`resolveMany`/`search?`/`searchPaged?`/`resolveInactive?` (of the given ids, the members the host has deactivated; BPM passes every member holding an open seat on a running instance, active ones included, and never caches the answer; without it `inactiveMembersWithOpenTasks` is always empty)/`resolveSelectable?` (of the given ids, the ones the member picker may offer, i.e. the exclusion rule the host applies inside `search`; BPM calls it for the members the ad-hoc target lookup finds by org unit or position, never caches the answer, and does not filter when it is absent) |
| `BPMMemberSearchPage`, `BPMMemberSearchPageOptions` | interface | Paged-search result (`items` + `total`) and 1-based page request for `searchPaged?` |
| `BPMRootIdentityOptions` | interface | Host-facing identity options: `identityMemberMetadataCacheTtlMs`, and `identityRegisterResolvers` (default `true`; set `false` when the host already publishes `member` / `members` / `memberCount` / `searchMembers`, keeping `IdentityService` without the colliding GraphQL fields) |
| `BPMResolvedIdentityOptions`, `DEFAULT_BPM_IDENTITY_OPTIONS`, `BPM_IDENTITY_OPTIONS` | interface / const / injection token | Resolved identity options, their defaults, and the token that carries them |
| `resolveBPMIdentityOptions()` | function | Apply defaults to a `BPMRootIdentityOptions` |
| `MemberNotFoundException` | exception | Raised when a member id cannot be resolved |
| `BPMMemberBaseDirectory`, `BPMMemberBaseSearchPage` | interface | Host directory contract (incl. optional `searchMembersPaged`, `resolveInactiveMembers` and `resolveSelectableMembers`) and its host-shaped page |
| `BPMMemberBaseAdapterOptions`, `BPMMemberBaseResolverProviderOptions` | interface | Field readers + provider options for the member-base adapter |
| `BPMMemberBaseResolverAdapter` | class | Adapts a `BPMMemberBaseDirectory` into a `BPMMemberResolver` (exposes `searchPaged` only when the directory implements `searchMembersPaged`, `resolveInactive` only when it implements `resolveInactiveMembers`, and `resolveSelectable` only when it implements `resolveSelectableMembers`) |
| `createBPMMemberBaseResolverProvider`, `createBPMAuthContextFromMemberBaseMember`, `readMemberMetadataFromMemberBaseMember` | function | Provider factory, auth-context projector, and metadata reader |

## `@rytass/bpm-core-nestjs-module/organization`

| Category | Names |
|---|---|
| Entities | `OrgUnitEntity`, `PositionEntity`, `MembershipEntity`, `ManagerResolutionEntity` |
| ObjectTypes | `OrgUnitOptionObject`, `OrgUnitRetirementImpactObject`, `OrgUnitTreeCommitResultObject`, `OrganizationSummaryObject`, `ResolvedManagerObject` |
| Enums | `OrgUnitTypeEnum`, `ManagerResolutionScopeTypeEnum` |
| DTOs | `CreateOrgUnitInput`, `UpdateOrgUnitInput`, `CommitOrgUnitTreeDraftInput`, `CommitOrgUnitTreeDraftMoveInput`, `CreatePositionInput`, `UpdatePositionInput`, `CreateMembershipInput`, `UpdateMembershipInput`, `CreateManagerResolutionInput`, `UpdateManagerResolutionInput` |
| Service | `OrganizationService`, `DeleteOrgUnitOptions`, `OrganizationWriteOptions` (released in v0.31.0) |
| Write hook (released in v0.31.0) | `BPMOrganizationWriteHook`, `BPMOrganizationWriteHookInput`, `BPMOrganizationWriteOperation`, `BPM_ORGANIZATION_WRITE_OPERATIONS` (the 13 operation names) |
| Member selectable scope | `readMemberSelectableScopeMemberIds(manager, { fillerMemberId, sourceTypes, today })` (the member ids a member field's `selectableMembers` allows `fillerMemberId` on `today`, the `YYYY-MM-DD` of the organization's calendar: the union of the source types, from BPM's organization tables only, never wider than intended; the caller intersects with its own directory). For a host that publishes its own `searchMembers` (see `identityRegisterResolvers`) |
| Time zone | `BPMRootOrganizationOptions` (the `organizationTimeZone` root option), `DEFAULT_BPM_ORGANIZATION_TIME_ZONE` (re-exported from `@rytass/bpm-core-shared` since the next release; same name and value), `resolveBPMOrganizationTimeZone(value)` (validates and applies the default; throws on an unknown zone), `formatDateOnlyInTimeZone(date, timeZone)` (the `YYYY-MM-DD` date an instant falls on in a zone) |
| Module | `OrganizationModule` |
| GraphQL | `OrganizationDirectoryQueries`, `OrganizationPickerQueries`, `OrganizationQueries`, `OrganizationMutations` |

`memberships(searchText)` and `membershipCount(searchText)` (released in v0.31.0; also the `searchText` of `OrganizationService.listMemberships` / `countMemberships`) keep the memberships of the members a text finds, on top of the other filters, so paging and the count agree. BPM matches it, case-insensitively, against the name, email and member id of the members holding a matching membership, and adds the ids the host's member search returns for it (`BPMMemberResolver.search`; without one, BPM's cached profiles), which is how an employee number outside the name is found. A cap on the host's search only means fewer of those extra matches; a host that implements `searchPaged` alone adds none. Deactivated members and members the picker would not offer are found by name, email or member id; by an employee number only when the host's `search` returns them or the name holds the number. Ids the directory no longer resolves are still found by the id. A blank or absent `searchText` reads nothing extra. An `OrganizationModule` mounted without `IdentityModule` matches the member id only.

`OrganizationPickerQueries` is `@BPMAuthenticated()` — any signed-in member, not only a designer — and holds only the two reads behind the 組織選擇 (`org_unit`) form field, because a person filling in a form is not a designer: `searchOrgUnitOptions(searchText, limit)` (live units whose code or name contains the text, case-insensitive with `%` `_` `\` matched literally; a blank text lists the first units in tree order; `limit` defaults to 20 and is clamped to 1–50) and `orgUnitOptionsByIds(ids)` (up to 100 ids, **including retired units** with `deleted: true`, so a stored value can still be shown; an id that is not a uuid matches nothing). Both return `OrgUnitOption { id, code, name, deleted }` and nothing else — no parent, path, type or metadata. `OrganizationService` exposes them as `searchOrgUnitOptions({ searchText, limit })` and `listOrgUnitOptionsByIds(ids)`.

`OrganizationDirectoryQueries` is `@BPMDesignerOnly()` and holds only `orgUnits`, `positions` and `memberships`: the template designer and the compose wizard (which embeds it) load them through `readOrganizationDirectory()` to fill their approver pickers, and a designer is not necessarily an administrator. `OrganizationQueries` (manager rules, the counts, the summary, `orgUnit`, `orgUnitRetirementImpact`, `resolvedManager`) and `OrganizationMutations` stay `@BPMAdminOnly()` as whole classes, so a read added to `OrganizationQueries` is closed to designers by default. Nest runs class and method guards together, so a method can only be made stricter than its class, never looser; a read is opened to designers by moving it to `OrganizationDirectoryQueries`.

**Writes and the write hook** (released in v0.31.0). `OrganizationService` has 13 writes, each running in one `dataSource.transaction`:

- `createOrgUnit(input, options?)`, `updateOrgUnit(input, options?)`, `commitOrgUnitTreeDraft(input, options?)`, `deleteOrgUnit(id, { transferToOrgUnitId?, authContext? }?)`
- `createPosition(input, options?)`, `updatePosition(input, options?)`, `deletePosition(id, options?)`
- `createMembership(input, options?)`, `updateMembership(input, options?)`, `deleteMembership(id, options?)`
- `createManagerResolution(input, options?)`, `updateManagerResolution(input, options?)`, `deleteManagerResolution(id, options?)`

`options` is `OrganizationWriteOptions`, `{ authContext?: BPMAuthContext | null }`; `OrganizationMutations` passes the signed-in caller, and the GraphQL schema is unchanged. The service checks no permission with it.

With `BPMRootRuntimeOptions.organizationWriteHook` set, `beforeWrite({ operation, authContext, manager })` is called once per operation, first thing in the transaction: before any write, with `manager` the one the write goes through, and `authContext` `null` when the caller gave none. What it throws rolls the transaction back and reaches the caller unchanged; there is no timeout. A call refused before the transaction (a code already used, a row not found) does not reach the hook; most checks run again inside it, after the hook, on what the rows hold by then, and a refusal there rolls the hook's writes back. A tree draft with no moves writes nothing and calls no hook. Writes a host makes through its own repositories do not go through it.

> GraphQL-nullable fields on these inputs are **optional** in TypeScript
> (`parentId?: string | null`). Exactly five of them are genuinely three-state
> — omitting the field and passing `null` do different things:
>
> | Field | omitted | `null` |
> |---|---|---|
> | `UpdateOrgUnitInput.parentId` | keep the current parent | move to the top level |
> | `UpdateMembershipInput.positionId` | keep the current position | clear the position |
> | `UpdateMembershipInput.effectiveTo` | keep the current end date | clear the end date |
> | `UpdateManagerResolutionInput.effectiveTo` | keep the current end date | clear the end date |
> | `UpdateApprovalTemplateInput.categoryId` | keep the current category | detach the category |
>
> On every other field (`code`, `name`, `type`, `description`, …) the service
> reads `input.x ?? existing.x`, so `null` and omission are equivalent — those
> are optional only so a caller can leave out what it is not changing.
>
> `UpdateOrgUnitInput.metadataJson` and `UpdatePositionInput.metadataJson` are
> a known wart rather than a contract: the service tests them for truthiness
> (`input.metadataJson ? parse(...) : existing.metadata`), so metadata can be
> replaced but never emptied — `'{}'` works, `''` and `null` are both read as
> "unchanged".
>
> `OrganizationService.deletePosition(id)` hard-deletes a position and refuses
> while anything still references it (`PositionEntity` has no `deleted_at`):
>
> 1. a membership (also a real foreign key);
> 2. a `POSITION`-scoped manager resolution;
> 3. a non-`ARCHIVED` approval template version whose workflow definition
>    routes approvers through it (`POSITION` / `ORG_UNIT_POSITION`) or whose
>    supplement policy names it;
> 4. a `PENDING` ad-hoc directive on a running instance whose `targetKind` is
>    `POSITION`;
> 5. a live template viewer grant (released in v0.33.0).
>
> Checks 3 and 4 read `jsonb`, where no foreign key can stand in for them, and
> are skipped when the template / workflow tables are absent (check 5 likewise) — so an
> `OrganizationModule`-only host is unaffected. Exposed as the `deletePosition`
> GraphQL mutation and as `deletePosition(id)` in
> `@rytass/bpm-core-client/organization`.
>
> `OrganizationService.deleteOrgUnit(id, { transferToOrgUnitId? })` (successor retirement was released in `v0.17.0`) retires a
> unit with a soft delete. It always refuses while live child units remain, or
> while a live template viewer grant names the unit, successor or not (not yet
> released; the message names up to three of the templates, and
> `orgUnitRetirementImpact` adds `templateViewerGrantCount`). It
> also refuses while the unit has **open** memberships or open
> `ORG_UNIT`-scoped manager rules — open meaning `effectiveTo` is empty or
> today or later in `organizationTimeZone`, which includes rows that only start
> later — unless `transferToOrgUnitId` names a live successor. With one, in a
> single transaction: a membership that already started is ended yesterday and
> continued in the successor from today (unless the member already holds that
> position there); a membership starting today or later is moved as it is; the
> unit's open manager rules are ended, and ones that never took effect are
> removed. Ended rows never block the delete and stay pointing at the retired
> unit as history. The refusal message still starts with
> `Org unit with memberships cannot be deleted`.
> `readOrgUnitRetirementImpact(id)` (GraphQL `orgUnitRetirementImpact`) returns
> the counts so a UI can ask for the successor before deleting; the
> admin organization view does exactly that, and refuses to retire a unit that
> viewer grants still name.

`effectiveFrom` / `effectiveTo` are plain dates, so "is this membership or
manager rule in force?" needs a notion of *today*, and that depends on the
zone. BPM reads today in the `organizationTimeZone` root option (an IANA name,
default `Asia/Taipei`, BPM's business time zone) everywhere it compares against
those two columns: the workflow engine's `ORG_MANAGER`, `ORG_MANAGER_CHAIN`,
`POSITION`, org-unit member and org-unit position resolvers, the
initiator-manager replacement, the default initiator snapshot, the engine's dry run,
`OrganizationService.resolveManagerMemberId` (SLA escalation and notification
use it) and the `activeOnly` membership and manager resolution listings. A host
whose organization dates are kept in UTC sets `organizationTimeZone: 'UTC'`. An
unknown zone makes BPM fail at startup. Stored effective dates and the
`startAt` / `endAt` / `createdAt` timestamps are untouched. This is separate
from `notificationSlaBusinessCalendarTimeZone` (SLA business days); a host may
set both to the same value.

Before this option the workflow engine read the UTC date (so between 00:00 and
08:00 in UTC+8 a rule effective from today did not apply yet) while
`OrganizationService` already read `Asia/Taipei`. Both now follow the option;
the `OrganizationService` reading is unchanged for a host that sets nothing, and
the engine's moves from UTC to `Asia/Taipei`.

> **Compatibility change.** A host that sets nothing gets a different approver
> resolution in one window: for a membership or manager rule whose
> `effectiveFrom` or `effectiveTo` is today, the engine now applies or retires
> it from local midnight in `Asia/Taipei`, up to eight hours earlier than
> before. A host whose organization dates are kept in UTC, or that relied on
> the engine's UTC reading, sets `organizationTimeZone: 'UTC'` before
> upgrading. Instances already running keep the tasks they have; only
> resolutions made after the upgrade read the new date.

The template designer reads "today" in the zone passed to the React providers
as `organizationTimeZone` (`<BPMNextProviders organizationTimeZone="…">` or
`<Providers>`), defaulting to the same `Asia/Taipei`. A host that sets
`organizationTimeZone` on `BPMRootModule` passes the same value there, or the
designer's position pickers and dry-run preview can disagree with the engine
for a membership effective from today (released in v0.21.1).

## `@rytass/bpm-core-nestjs-module/form`

| Category | Names |
|---|---|
| Entities | `FormDefinitionEntity`, `FormDefinitionVersionEntity` |
| DTOs | `CreateFormDefinitionInput`, `UpdateFormDefinitionInput`, `UpdateFormDefinitionDraftInput`, `PublishFormDefinitionContentInput`, `LintFormSchemaInput` |
| Objects | `FormSchemaLintResult`, `FormSchemaLintResultObject` |
| Functions | `lintFormSchemaJson()`, `parseAndValidateFormSchemas()`, `ParsedFormSchemas` (type), `EMPTY_FORM_SCHEMA`, `EMPTY_FORM_UI_SCHEMA` |
| Enums | `FormDefinitionListStatusEnum`, `FormDefinitionVersionStatusEnum` |
| Service | `FormService` |
| Module | `FormModule` |

> `FormService.createFormDefinition` / `updateFormDefinitionDraft` /
> `publishFormDefinitionVersion` / `publishFormDefinitionContent` accept an
> optional trailing `manager?: EntityManager` (backward-compatible) so they can
> join an outer transaction. Used by
> `TemplateService.composeApprovalTemplateWithForm`.
>
> Form definitions keep no draft in parallel with a published version: before
> the first publish the single draft is updated in place; afterwards
> `publishFormDefinitionContent` publishes a brand-new version directly
> (content-identical saves are a no-op returning the current version).

## `@rytass/bpm-core-nestjs-module/form-data-source`

Versioned host registry and guarded runtime boundary for dynamic form options.

| Category | Names |
|---|---|
| Contract | `BPMFormDataSource`, `BPMFormDataSourceDescriptor`, `BPMFormDataSourceParameter`, `BPMFormDataSourceParameterType`, `BPMFormDataSourceControl`, `BPMFormDataSourceRevalidationPolicy` |
| Requests | `BPMFormDataSourceSearchRequest`, `BPMFormDataSourceResolveRequest`, `BPMFormDataSourceSearchResult`, `BPMFormDataSourceResolveFieldInput` (optional `rowValues` for a table cell), `BPMFormDataSourceSnapshotResolutionInput` |
| Registry | `BPMFormDataSourceRegistry`, `BPM_FORM_DATA_SOURCE_REGISTRY`, `EmptyBPMFormDataSourceRegistry`, `StaticBPMFormDataSourceRegistry`, `defaultFormDataSourceRegistryProvider` (prefers a `formDataSourceRegistry` instance from `BPM_ROOT_OPTIONS`, else an empty catalog) |
| Snapshot resolver | `BPMFormDataSourceValueResolver`, `BPM_FORM_DATA_SOURCE_VALUE_RESOLVER` |
| Module | `FormDataSourceModule`, `FormDataSourceModuleOptions` (PR #145, released in v0.21.1: optional `workflowEngineModule`, the engine `DynamicModule` to import instead of the plain `WorkflowEngineModule`) |
| Service | `FormDataSourceService`, `BPMFormDataSourceOptionResult`, `BPMFormDataSourceResolveResult`. Phase 23 P4／P5 integration, released in v0.20.0: `FormDataSourceService.searchFormFieldOptions` takes `position: FormDataSourceBindingPosition` (`TOP_LEVEL_BINDING_POSITION` or `createTableColumnBindingPosition(rowValues)`) in place of the optional `rowValues` (breaking), so its two queries evaluate a table column as a column, from the schema, even when no row was sent; the three are re-exported from `form-data-source.service.ts`. `FormDataSourceValueResolverService.resolveFormFieldOptions` keeps its input and still reads the position from `rowValues` (its input carries no schema), so a table-column expression that reads `row` without row values fails closed as `INVALID_BINDING` |
| Service inputs | `BPMFormDataSourcePreviewInput`, `BPMFormDataSourceRuntimeInput`, `BPMFormDataSourcePreviewResolveInput`, `BPMFormDataSourceRuntimeResolveInput` — all four accept an optional `rowValuesJson`, and their `fieldKey` accepts a `<tableKey>.<columnKey>` schema path |
| Errors | `BPM_FORM_DATA_SOURCE_ERROR_CODES`, `BPMFormDataSourceErrorCode`, `BPMFormDataSourceException`, `BPMFormDataSourceForbiddenException`, `BPMFormDataSourceValueNotResolvedException` (released in v0.23.0: a `BPMFormDataSourceException` with code `VALUE_NOT_RESOLVED` and a `location: FormDataIssueLocation` naming the field or the table cell; the approver-fill decide path answers it as 400 `formDataErrors`) |
| GraphQL objects | `FormDataSourceParameterObject`, `FormDataSourceDescriptorObject`, `FormFieldOptionObject`, `FormDataSourceOptionsResultObject`, `FormDataSourceResolveResultObject` |
| GraphQL inputs | `PreviewFormFieldOptionsInput`, `RuntimeFormFieldOptionsInput`, `PreviewResolveFormFieldOptionsInput`, `RuntimeResolveFormFieldOptionsInput` |
| Resolver | `FormDataSourceQueries` (`formDataSources`, `previewFormFieldOptions`, `formFieldOptions`, `previewResolveFormFieldOptions`, `resolveFormFieldOptions`) |

`formDataSources`, `previewFormFieldOptions` and `previewResolveFormFieldOptions`
require designer permission; `formFieldOptions` and `resolveFormFieldOptions`
require authentication.

`resolveFormFieldOptions` / `previewResolveFormFieldOptions` are the read-only
counterpart to the submit-time resolve. They confirm already-selected values and
report the ones the source can no longer account for in `unresolvedValues`
instead of throwing, so a renderer can mark dead options individually. The
authoritative resolve behind `submitApprovalInstance` /
`resubmitApprovalInstance` is unchanged and stays all-or-nothing: one value the
provider no longer offers fails the whole submission with
`FORM_DATA_SOURCE_VALUE_NOT_RESOLVED`.

Both option results carry `waitingForFieldKeys`. When a required parameter has
no value, the service returns that field-key list and never calls the provider,
rather than raising `FORM_DATA_SOURCE_WAITING_FOR_DEPENDENCIES` at the query
boundary. A required parameter no binding feeds, or one fed by an empty
constant, remains `FORM_DATA_SOURCE_INVALID_BINDING` — nobody can fix that by
typing.

Every field on all four GraphQL inputs carries a `@MaxLength` bound (schema JSON
262 144, form-data JSON 65 536, values JSON 8 192, cursor 512, field key 256,
search text 200, identifiers 128). An over-long input is rejected with the
stable `FORM_DATA_SOURCE_INVALID_BINDING` code, never a class-validator
sentence describing the limits.

`FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` marks a submitted value that is no longer
selectable, and stays distinct from `FORM_DATA_SOURCE_INVALID_PROVIDER_RESULT`
(a host provider contract breach) so renderers can tell a bad selection apart
from a broken source. A host without a registered registry keeps working for
static forms, but publishing or submitting a DataSource-backed field fails with
`FORM_DATA_SOURCE_MISSING` instead of silently skipping validation.
`formFieldOptions` and `resolveFormFieldOptions` derive the referenced source
from the published template version or returned-instance snapshot; clients cannot
submit an arbitrary source reference or binding definition. Both runtime inputs
require **exactly one** of `templateId` (launch context) or `instanceId` (a
returned instance being edited) — passing both, or neither, is
`FORM_DATA_SOURCE_RUNTIME_CONTEXT_FORBIDDEN`. A launch context is allowed when
`WorkflowEngineService.readFormOptionsTemplateVersion` opens the template for
the member: its initiator policy, judged with the resolver's
`purpose: 'FORM_OPTIONS'` answer (since v0.22.0; before, the template had to
be in the member's launchable list). An instance being resubmitted must
be addressed by `instanceId` alone so its options resolve against its own form
definition snapshot rather than whatever version the template publishes today.

For an `instanceId` in a RUNNING instance, an approver (not the applicant) is
gated by fill units: the target field must be covered by a unit from
`WorkflowEngineService.listApproverFillUnits` (a whole field, or the
`table.column` path's column, or a whole table). A stranger, an ad-hoc task, a
`HIDE` field, or a WAITING / already-decided candidate gets
`FORM_DATA_SOURCE_RUNTIME_CONTEXT_FORBIDDEN`. The applicant's RETURNED read is
unchanged. A decide-time `FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` answers 400 with
`formDataErrors` locating the field or cell (`BPMFormDataSourceValueNotResolvedException.location`).

## `@rytass/bpm-core-nestjs-module/template`

| Category | Names |
|---|---|
| Entities | `ApprovalTemplateEntity`, `ApprovalTemplateVersionEntity`, `ApprovalTemplateCategoryEntity` |
| DTOs | `CreateApprovalTemplateInput`, `UpdateApprovalTemplateInput`, `UpdateApprovalTemplateDraftInput`, `CreateApprovalTemplateCategoryInput`, `UpdateApprovalTemplateCategoryInput`, `ComposeApprovalTemplateWithFormInput` |
| Objects | `ComposeApprovalTemplateWithFormObject` (the client's result type is `ComposeApprovalTemplateWithFormResult`), `FilterableFieldIssueObject` (GraphQL `FilterableFieldIssue`, ADR 25; the result of the `filterableFieldIssues` query below) |
| Functions | `parseWorkflowDefinitionJson()`, `lintWorkflowDefinition()`, `WorkflowDefinitionLintResult` (type), `EMPTY_WORKFLOW_DEFINITION` (unchanged, no dialect), `NEW_TEMPLATE_WORKFLOW_DEFINITION` (Phase 23 P4, released in v0.20.0: the same with `expressionDialect: 'cel-v2'`, what `createApprovalTemplate` now saves), `readUsagePointExpressions(definition, initiatorPolicyCel)` / `UsagePointExpression` / `ExpressionSource` (every expression of a definition with its label and use point) |
| Designer expression tools (Phase 23 P4, released in v0.20.0) | `ExpressionDesignerService` and the `@BPMDesignerOnly()` queries `previewExpression(input: BPMPreviewExpressionInput)`, `expressionCatalog(input: BPMExpressionCatalogInput)`, `analyzeWorkflowExpressions(input: BPMWorkflowExpressionsInput)` and `previewWorkflowDialectUpgrade(input: BPMWorkflowExpressionsInput)`, registered in `TemplateModule`. They read the draft the designer sends (nothing is stored) and answer with `BPMExpressionPreview` / `BPMExpressionIssue` / `BPMExpressionEvaluation`, `BPMExpressionCatalog` / `BPMExpressionCatalogField` / `BPMExpressionCatalogFunction` / `BPMExpressionCatalogFunctionParameter`, `BPMWorkflowExpressions` / `BPMWorkflowExpressionAnalysis`, `BPMWorkflowDialectUpgradePreview` / `BPMWorkflowDialectDifference`. Their TypeScript export names (from `dto/expression-designer.dto.ts`): inputs `PreviewExpressionInput`, `ExpressionCatalogInput`, `WorkflowExpressionsInput`; objects `ExpressionPreviewObject`, `ExpressionIssueObject`, `ExpressionEvaluationObject`, `ExpressionCatalogObject`, `ExpressionCatalogFieldObject`, `ExpressionCatalogFunctionObject`, `ExpressionCatalogFunctionParameterObject`, `WorkflowExpressionsObject`, `WorkflowExpressionAnalysisObject`, `WorkflowDialectUpgradePreviewObject`, `WorkflowDialectDifferenceObject`; type `ExpressionPreviewMode`. Limits: `MAX_PREVIEW_EXPRESSION_LENGTH` (2 000), `MAX_PREVIEW_SAMPLE_CONTEXT_JSON_LENGTH` (8 192), `MAX_DESIGNER_WORKFLOW_DEFINITION_JSON_LENGTH` (1 MiB), `EXPRESSION_PREVIEW_MODES`; from `expression-designer.service.ts`: `MAX_DESIGNER_EXPRESSIONS` (500; a draft with more expressions is refused, not truncated), `DIALECT_UPGRADE_CHECK_TIME_LIMIT_MS` (2 000, the upgrade check's wall clock; past it the result is `complete: false`) and `EXPRESSION_PREVIEW_LABEL` (`'expression'`, the label preview findings carry). The catalog reads the host registry's `list()` in isolation: when it throws, `functionsAvailable` is `false` and only `code=EXPRESSION_CATALOG_UNAVAILABLE reason=registry` is logged. The upgrade check runs every expression through both engines (`runExpressionDifferential`) on a filled and an empty sample under a 2 s wall clock. `readLastDecisionIssues(expression, label, usagePoint, edgeSourceNodeType, dialect)` produces `EXPR_LAST_DECISION_UNAVAILABLE` |
| Enums | `ApprovalTemplateLaunchModeEnum` (GraphQL `ApprovalTemplateLaunchMode`: `OPEN`, `HOST_ONLY`; ADR 27 §5, the `launchMode` of a template version), `ApprovalTemplateListStatusEnum`, `ApprovalTemplateActivationStatusEnum`, `ApprovalTemplateCategoryStatusEnum`, `ApprovalTemplateVersionStatusEnum`, `BPMTemplateChangeActionEnum`, `FilterableFieldIssueKind` (GraphQL `FilterableFieldIssueKind`: `TYPE_CHANGED`, `INVALID_VALUES`; ADR 25) |
| Service | `TemplateService` (injects `BPM_EXPRESSION_FUNCTION_REGISTRY` as `@Optional()`: publish checks every `cel-v2` function call through `assertPublishable`, falling back to the built-in names when no registry is bound; rollback checks only that the version's functions are still registered and does not lint again — released in v0.20.0) |
| Token | `BPM_TEMPLATE_OBSERVER` + `BPMTemplateObserver` / `BPMTemplateChangedEvent` / `BPMTemplateChangeActionEnum` (host observes template changes, for audit) |
| Module | `TemplateModule` |

> `composeApprovalTemplateWithForm` mutation (`ComposeTemplateMutations`) builds
> and optionally publishes a form definition together with the approval template
> that binds it, atomically in a single DB transaction. The `publish` flag
> toggles draft-only vs. publish-both. `TemplateService` methods
> (`createApprovalTemplate` / `updateApprovalTemplateDraft` /
> `publishApprovalTemplateVersion` / `forkApprovalTemplate`) accept an optional
> trailing `manager?: EntityManager` for this composition (backward-compatible).

**Publish-time member reference check.** `publishApprovalTemplateVersion` also
checks every `DYNAMIC_FORM` resolver against the bound form version: each user
task `approverResolver.formPath` and each NOTIFY `action.recipients.formPath`
must equal the `fieldKey` of a `member` (人員選擇) field, otherwise publish fails
with `workflow.nodes.<id>.approverResolver.formPath must reference a member
(人員選擇) field of the bound form: <path>` (or `...action.recipients.formPath`).
For a user task the field must also be one the submit validation guarantees a
value for — `required: true`, no `visibleWhen`, not `hidden` — otherwise publish
fails with `<path> must reference a required member field that no visibility rule
or hidden flag can leave empty: <fieldKey>`. One exception (not released yet): the
field may be optional when the node's `entryCondition` is exactly the condition
the designer writes for 「<field> 已填寫」 (`isFieldFilledByEntryCondition`), because
a blank field then skips the node; it still may not have a `visibleWhen` or be
`hidden`. A NOTIFY node may name a field that
is not required (released in v0.31.0): left blank, it notifies nobody and the case
moves on. That field still may not have a `visibleWhen` or be `hidden`, because a
hidden field keeps the value it was submitted with; publish fails with `<path>
must reference a member field that no visibility rule or hidden flag can hide:
<fieldKey>`. Nor may it be an approver-filled field the node can reach before the
filling node. A path that names no member field, or a user task's member field
left empty, resolves to nobody at runtime and throws while the task or
notification is created; on a node past the first one that throw lands inside the
previous approver's decision, which could then never commit. The designer still
lists such fields, marked with the reason publishing refuses them.

**Publish-time checks of the form and earlier-signer sources.** The same
publish also checks the four newer resolver types. Structure:
`FORM_MEMBER_MANAGER` / `FORM_ORG_UNIT_MANAGER` need a `formPath`;
`FORM_MEMBER_MANAGER` / `NODE_ACTOR_MANAGER` need an integer `levelsUp >= 1`;
`NODE_ACTOR` / `NODE_ACTOR_MANAGER` need `nodeIds` that is non-empty, does not
list the node itself, and names existing `userTask` nodes; the three manager
types take the same `fallback` rules as `ORG_MANAGER`; a resolver `type` this
build does not know is refused (`...approverResolver.type is not supported`),
and so is any of the four as a NOTIFY recipient source
(`...action.recipients.type is not supported`). Bound form:
`FORM_MEMBER_MANAGER` follows the `DYNAMIC_FORM` rules above and the member
field must also not be `multiple` (`<path> must reference a single-person
member field, not a multiple one: <fieldKey>`); `FORM_ORG_UNIT_MANAGER` needs
an `org_unit` field under the same required / always-visible rule
(`<path> must reference an org unit (組織選擇) field of the bound form: <path>`,
`<path> must reference a required org unit field that no visibility rule or
hidden flag can leave empty: <fieldKey>`). Graph: once the definition has
passed the structural lint, `NODE_ACTOR` / `NODE_ACTOR_MANAGER` nodes run the
shared `readNodeActorSourceIssues`, each line prefixed
`workflow.nodes.<id>.approverResolver.nodeIds: `.

> **Compatibility change.** This check is new: a `DYNAMIC_FORM` resolver whose
> `formPath` points at a non-member field can no longer be published. Such a
> draft could only be written through the API or the AI assistant before the
> `member` field type existed. It still saves as a draft
> (`updateApprovalTemplateDraft` does not run the check), but publishing it now
> fails until the path is re-pointed at a member field.
> Versions published before the check are not re-validated.

**Template lifecycle.** `ApprovalTemplateEntity.isActive` (column `is_active`,
`NOT NULL DEFAULT true`, matching `ApprovalTemplateCategoryEntity`) takes a
template out of service without deleting it or archiving its published version.
`TemplateService` adds `activateApprovalTemplate(id)` /
`deactivateApprovalTemplate(id)`, mirroring the existing category pair, and
`listApprovalTemplates` accepts `activationStatus` typed as the new
`ApprovalTemplateActivationStatusEnum` (`ACTIVE` / `ALL` / `INACTIVE`, shaped
like `ApprovalTemplateCategoryStatusEnum`). This is deliberately **not**
`ApprovalTemplateListStatusEnum` — `DRAFT` / `PUBLISHED` is derived from version
state, an orthogonal dimension. Omitting `activationStatus` means `ALL`, so
existing callers are unaffected and admin screens still see deactivated
templates in order to reactivate them.

**Template category writes go through the relation.**
`ApprovalTemplateEntity.categoryId` and `ApprovalTemplateEntity.categoryDetail`
map to the same `category_id` column, and TypeORM gives the relation precedence
on persist. `categoryId` is therefore declared `insert: false, update: false` —
it is a read-only projection, still usable for reading and in `where` clauses.
Code that persists a category change must assign `categoryDetail`; assigning
`categoryId` is silently discarded. **This includes `repository.update()`** —
`UpdateQueryBuilder` skips columns declared `update: false` without raising, so
`update({ id }, { categoryId })` becomes a no-op rather than an error. Direct
writers should either call `TemplateService.updateApprovalTemplate()` (which
also restores the category validation) or set the relation. `TemplateService.createApprovalTemplate` and
`updateApprovalTemplate` re-read the row before returning, so their result never
reports a `categoryId` that disagrees with `categoryDetail`.

**Deleting a referenced category throws (breaking).**
`TemplateService.deleteApprovalTemplateCategory(id)` previously degraded into a
*deactivation* when templates still referenced the category: it returned
successfully, the category survived, and its `isActive` flag was flipped as a
side effect the caller never asked for. It now raises `BadRequestException`
naming the number of referencing templates, and leaves the category untouched.
Callers that want the old outcome should call
`deactivateApprovalTemplateCategory(id)`, which has always existed — so no
capability is lost, only the silent substitution.
>
> A deactivated template rejects `submitApprovalInstance` **and**
> `resubmitApprovalInstance` with `ConflictException('Approval template is
> deactivated')`. The guard runs right after the template is loaded, ahead of
> form-data validation, so callers get the lifecycle reason rather than a
> misleading field error. `launchableApprovalTemplates` filters deactivated
> templates out. Instances already in flight are unaffected — they run from
> `workflowSnapshot`.

`publishApprovalTemplateVersion` and `rollbackApprovalTemplateVersion` apply
the same guard: a deactivated template cannot gain a new published version or
move its published pointer, and both raise
`ConflictException('Approval template is deactivated')`.
`composeApprovalTemplateWithForm` inherits it through its publish step, so
`publish: true` on a deactivated template is refused while a draft-only compose
still succeeds. Before this the engine refused to *run* a deactivated template
while the designer happily published onto it — the same user action behaved
differently depending on which button was pressed.

**Audit hook.** `BPM_TEMPLATE_OBSERVER` exists so a host can answer "who
changed the approval flow, and when". BPM registers
`publishApprovalTemplateVersion`, `rollbackApprovalTemplateVersion` and
`composeApprovalTemplateWithForm` on the same GraphQL schema as the host's own
resolvers, and the embedded `<WorkflowDesigner>` calls them directly, so
without this hook the only way to notice a template change is a global
interceptor matching those field names — coupling the host to BPM's schema
rather than to an interface.

One `onTemplateChanged(event)` fires per host-facing mutation, carrying
`action` (`COMPOSED` / `VERSION_PUBLISHED` / `VERSION_ROLLED_BACK`), the
resulting `template` and `version`, the `previousVersionId` the template
pointed at beforehand, whether the version is now `published`, and
`actorMemberId`. A compose that also publishes reports a single `COMPOSED`
event with `published: true`, so a host never has to de-duplicate two events
for one change. `manager` is present only when the change was written inside a
caller-supplied transaction and is therefore **not committed yet**, exactly as
in `BPM_NOTIFICATION_OBSERVER`. Observer failures are logged and swallowed: an
audit sink must not be able to fail the mutation it observes.

`rollbackApprovalTemplateVersion` now takes an optional trailing
`rolledBackByMemberId`, supplied by the mutation from `@BPMCurrentMemberId()`,
so the rollback event names an actor.

**Filterable-field checks (ADR 25, released in v0.21.0).** Publishing a version (`publishApprovalTemplateVersion`, including the compose path) and rolling back (`rollbackApprovalTemplateVersion`) run `assertTemplateFilterableFieldsEnabled` on the version that becomes current. Any issue is a `ConflictException` (409) that lists each one: a type change against an older version that holds instances, or instance values that do not fit the type. The instance scan covers only the paths that are filterable for the first time, or whose field type changed, relative to the template's current version; a publish that makes nothing newly filterable reads no instance. The designer's read-only `filterableFieldIssues` query still scans every filterable path. The helpers are in `filterable-field-guard.ts`, which is not re-exported from the package index.

The designer's read-only check is the `filterableFieldIssues` GraphQL query, guarded by `@BPMDesignerOnly()` (the answer names templates and instance ids):

```graphql
filterableFieldIssues(
  templateId: ID            # both ids: only that template
  formDefinitionId: ID      # only this id: every template on that form definition
  schemaJson: String!       # the schema in the editor
): [FilterableFieldIssue!]!
```

It returns `kind`, `path`, `label`, `fieldType`, `templateId`, `templateName`, `message`, `conflictVersionNumbers`, `invalidInstanceCount` and `sampleInstanceIds`. It blocks nothing, and it never returns stored values. Neither id given returns an empty list. `FilterableFieldQueries` is the resolver class; it is not exported from the package index, but the query is part of the schema.

## `@rytass/bpm-core-nestjs-module/workflow-engine`

Workflow execution engine — the heaviest module.

| Category | Names |
|---|---|
| Entities | `ApprovalTemplateViewerGrantEntity` (released in v0.33.0: table `approval_template_viewer_grants`, GraphQL `ApprovalTemplateViewerGrant`), `ApprovalInstanceEntity` (incl. `formDataOptionSnapshot` / `formDataOptionSnapshotJson`, the nullable `businessKey`, and `formDataFingerprint` — a getter over the stored `formData` like the `*Json` ones, reliable on queries that return entity instances such as `approvalInstance`; hand it back as `expectedFormDataFingerprint`), `TaskEntity` (incl. `isAdhoc` / `adhocType` / `adhocOriginTaskId` / `adhocDirectiveId` / `slaStartedAt` / `nodeLabel` / `hasFillableFields`, read from the instance's workflow snapshot in the same batch query as `nodeLabel`), `TaskDecisionEntity`, `TaskCandidateEntity` (incl. `sequence`; status `WAITING` = not this candidate's turn yet in a `SEQUENTIAL` task, and `ActivityLogEventTypeEnum.TASK_CANDIDATE_ACTIVATED` is logged when the turn passes; status `ON_HOLD` = waits for a pre-approval requested with `holdRequester`, and `TASK_HOLD_RELEASED` is logged when it comes back), `WorkflowTokenEntity`, `ActivityLogEntity` (incl. `seq`), `AdhocDirectiveEntity` (incl. the GraphQL field `heldMemberId`) |
| DTOs | `SubmitApprovalInstanceInput` (with the optional `initiatorOrgUnitScopeIds`; `MAX_INITIATOR_ORG_UNIT_SCOPE_IDS` = 50 is exported beside it), `DecideTaskInput`, `CancelApprovalInstanceInput`, `ResubmitApprovalInstanceInput`, `RecallApprovalInstanceInput` (`instanceId`, optional `comment`; the initiator is always the signed-in member), `DryRunApprovalWorkflowInput`, `AdhocTargetInput`, `AdhocNotificationInput`, `ReassignTaskInput`, `ReassignMemberTasksInput`, `AdminCancelApprovalInstanceInput`, `RecallTaskApprovalInput` (`taskId`, optional `comment` of at most 2000 characters) |
| Objects | `ApprovalInstancePageInfoObject`, `WorkflowDryRunResultObject`, `WorkflowDryRunStepObject`, `WorkflowDashboardSummaryObject`, `TaskReassignmentResultObject` (fields `taskId`, `instanceId`, `nodeId`, `outcome`, `errorCode`, `message`; the engine's plain shape is the interface `TaskReassignmentResult`), `MemberOpenTaskObject`, `InactiveMemberWithOpenTasksObject` (GraphQL `InactiveMemberWithOpenTasks`: `memberId`, `name`, `email`, `openTaskCount`; the rows of the admin-only `inactiveMembersWithOpenTasks` query), `StuckApprovalInstanceObject` (GraphQL `StuckApprovalInstance`; the rows of the admin-only `stuckApprovalInstances` query, one per instance, from its latest unresolved `ADVANCE_FAILED`), `AdhocTargetCandidateObject` / `AdhocTargetCandidateListObject` (GraphQL `AdhocTargetCandidate` / `AdhocTargetCandidateList`; the answer of the `adhocTargetCandidates` query), `AdhocTargetPositionOptionObject` (GraphQL `AdhocTargetPositionOption`: `id`, `code`, `name`; the rows of the `adhocTargetPositionOptions` query), `SubmissionApproverPreviewObject` (GraphQL `SubmissionApproverPreview`), `SubmissionApproverStageObject` (GraphQL `SubmissionApproverStage`; the answer of the `submissionApproverPreview` query) |
| Read scope | `WorkflowReadScope` (released in v0.33.0: `BPMAuthContext` plus optional `includeTemplateViewerGrants`; the optional `scope` of the engine's reads). On, a reader also opens the cases of templates whose viewer grants name them (single read, list and count in view `ALL`, batch reads, and every read that opens a case first); off or absent, as before, so a host calling the engine directly sees no change. `readWorkflowDashboardSummary` ignores it. The library's GraphQL queries for cases, tasks, decisions, history, signatures and attachments switch it on (not the dashboard summary, the inbox, form DataSource lookups or any mutation). Never set it on a path that writes. `WorkflowEngineService.isApprovalInstanceOpenedByViewerGrant(instance, scope)` answers the grant part alone, for a read outside the service (attachments) |
| Engine | `WorkflowEngineService` (incl. `findApprovalInstanceByBusinessKey`, `requestAdhocCountersign` / `requestAdhocPreApproval` / `configureAdhocNotification` / `cancelAdhocDirective` / `listAdhocDirectives`, `reassignTask` / `reassignMemberTasks` / `listMemberOpenTasks` / `listInactiveMembersWithOpenTasks`, `listStuckApprovalInstances` / `countStuckApprovalInstances` / `adminCancelApprovalInstance`, `listInboxTasks` / `countInboxTasks` / `listApprovalHistoryTasks` / `countApprovalHistoryTasks`, `listApproverFillUnits(instanceId, memberId)`: the `FieldAccessFillUnit`s a member may fill across their open non-ad-hoc tasks in a RUNNING instance, `[]` otherwise, and used by the form-data-source runtime gate; `readRecallableTaskId(instanceId, memberId, scope?)`: the id of the task whose approval the member could take back right now, `null` otherwise and always `null` while `signerRecallEnabled` is off; `recallTaskApproval(command: RecallTaskApprovalCommand)`: takes the member's own approval back and returns the new task they hold on that stage (404 when the task is not found), refusing with a `ConflictException` whose body is `{ code, error: 'Conflict', message, statusCode: 409 }` and whose `code` is one of `SIGNER_RECALL_ERROR_CODES` (`message` is English, for logs; while `signerRecallEnabled` is off it refuses with `SIGNER_RECALL_DISABLED` before it looks at the task)), `evaluateWorkflowEdgeCondition()`, `WorkflowConditionContext`; `listOpenInboxTasks(memberId)` and `attachInboxCandidateSummaries(tasks)` serve the inbox page |
| Decision options | `DecideTaskOptions` (engine-internal knobs kept out of the GraphQL schema: `transferReason`; `impersonatorMemberId?: string \| null`, who actually pressed the button when it was not the decider — the GraphQL mutation passes `BPMAuthContext.impersonatorMemberId`, a host deciding on the server passes its own — written as `payload.impersonatorMemberId` on every `TASK_DECIDED` the decision writes (including a transfer and a group-seat transfer), left out when blank or equal to `decidedByMemberId`, and never used for the decision row, the signature or a permission check; and `automatic?: 'SLA_AUTO_APPROVE'`, which the SLA scan sets on a timeout auto-approval so the `TASK_DECIDED` activity payload carries `automatic` and a `NODE_ACTOR` / `NODE_ACTOR_MANAGER` node does not count it as someone's approval; a person's decision leaves the key out), `ExpireApprovalInstanceCommand` (`instanceId`, optional `comment`, `nodeId`, `taskId`; the input of `WorkflowEngineService.expireApprovalInstance`, which SLA `TERMINATE_INSTANCE` calls; when the `taskId` it names is no longer open, the instance is returned unchanged), `ReassignTaskOptions` (`actorMemberId`, `fromMemberId`, `toMemberId`, `reason`, `dryRun`; the options of `WorkflowEngineService.reassignTask` / `reassignMemberTasks`), the engine's plain return shapes `TaskReassignmentResult` (interface, same name as the GraphQL object), `MemberOpenTaskRecord` and `InactiveMemberOpenTasksRecord` (the rows of `listInactiveMembersWithOpenTasks`), `ListStuckApprovalInstancesOptions` (`page`, `pageSize`; the paging of `listStuckApprovalInstances`), `StuckApprovalInstanceRecord` (the rows of `listStuckApprovalInstances`; same fields as the GraphQL object, `failedAt` a `Date`, `automatic` `'SLA_AUTO_APPROVE' \| null`), `AdminCancelApprovalInstanceCommand` (`cancelledByMemberId`, `instanceId`, `reason`; the input of `WorkflowEngineService.adminCancelApprovalInstance`), `RecallTaskApprovalCommand` (`taskId`, `recalledByMemberId`, optional `comment`; the input of `WorkflowEngineService.recallTaskApproval`), `RecallApprovalInstanceCommand` (`instanceId`, `initiatorMemberId`, optional `comment`; the input of `WorkflowEngineService.recallApprovalInstance`), `MANUAL_TRANSFER_DELEGATION_REASON`, `ADMIN_REASSIGN_DELEGATION_REASON` (`'ADMIN_REASSIGN'`, the delegation-chain reason of an administrator reassignment; its step carries `actorMemberId` and `comment`, both optional on `DelegationStep`); `readImpersonatorActivityPayload(impersonatorMemberId, decidedByMemberId)` returns the `{ impersonatorMemberId }` part of a `TASK_DECIDED` payload — empty when the id is blank or the decider's own, so an ordinary decision's payload is unchanged |
| Reading many cases (not yet released) | `WorkflowEngineService.listTasksByInstanceIds(instanceIds, scope?)`, `listActivityLogsByInstanceIds(instanceIds, scope?)`, and `listApprovalInstancesByIds(ids, scope?, options?: ListApprovalInstancesByIdsOptions)` with `batched: true`. See "Reading many cases" below |
| Business key | `MAX_APPROVAL_INSTANCE_BUSINESS_KEY_LENGTH` (200 characters, counted as code points) |
| Move to a peer stage (not yet released) | `WorkflowEngineService.moveTaskToStage(command)` (type `MoveTaskToStageCommand`: `taskId`, `targetNodeId`, `movedByMemberId`, `reason`, `formData?`, `expectedFormDataFingerprint?`, `impersonatorMemberId?`; resolves to the target's new task) and `listStageMoveTargets(taskId, memberId)` (type `StageMoveTarget`: `nodeId`, `nodeLabel`, `formFieldKeys`; `[]` when the member cannot move it). Host server code only: neither checks a permission beyond the member's turn, and `BPM_INSTANCE_GUARD` is not asked. See docs/07 §5.8 |
| Ad-hoc target lookup | `WorkflowEngineService.assertAdhocTargetLookupAllowed({ taskId, actingMemberId, isAdmin })` (resolves when the caller may look up, else 404 / 403; a read, so no advisory lock and no transaction; an administrator skips only the check that the caller holds a turn; a 403 for a closed task or an already-used turn carries its `TaskActionErrorCode` as `code`), `assertAdhocTargetLookupArguments({ orgUnitId?, positionId?, includeDescendants? })` (400 unless exactly one of the two ids is given, each a uuid, and `includeDescendants` is not set with a position), `listAdhocTargetMembers(...)` (same arguments; `AdhocTargetMemberRecord[]` — `memberId`, `orgUnitName`, `positionName` — one per member, from the same membership rules the engine uses to resolve an org-unit approver), `ADHOC_TARGET_CANDIDATE_LIMIT` (200), `listAdhocTargetPositionOptions({ searchText?, limit? })` (`AdhocTargetPositionOptionRecord[]` — `id`, `code`, `name` — the positions with at least one holder in force today, filtered with `readActiveMemberships`, ordered level DESC then code ASC, `limit` default 20 and at most 50; reads only, no lock, no permission check of its own) |
| List options | `ListApprovalInstancesOptions` (ADR 25, released in v0.21.0; the options of `listApprovalInstances` and `readApprovalInstancePageInfo`): `fieldFilters?` (`ApprovalInstanceFieldFilter[]` from `@rytass/bpm-core-shared`), `page?`, `pageSize?`, `searchText?`, `sort?` (`ApprovalInstanceSort[]`), `state?` (`ApprovalInstanceStateEnum[]`), `templateId?`, `templateKey?` (ADR 27 §6, the GraphQL `templateKey` argument of `approvalInstances` / `approvalInstanceCount` / `approvalInstancePageInfo`: resolved to the live template's id, so field filters and sort work with it too; with `templateId` as well both must name the same template, and an unknown key matches nothing), `view?` (`ApprovalInstanceListViewEnum`). `countApprovalInstances` takes `Omit<ListApprovalInstancesOptions, 'page' | 'pageSize' | 'sort'>`, so a count cannot be given a page or a sort. `TaskListPageOptions` (`page?`, `pageSize?`), `TaskTemplateFilter` (`templateIds?`, `templateKey?`; ADR 27 §7 — keeps tasks of those templates, both given means both must match, an unknown key matches nothing), `InboxTaskListOptions` (`TaskListPageOptions` and `TaskTemplateFilter`; the options of `listInboxTasks` — omit the page for every open task — while `countInboxTasks` takes the filter alone) and `ApprovalHistoryTaskListOptions` (adds `instanceState?` and `TaskTemplateFilter`; the options of `listApprovalHistoryTasks`, whose unpaged form returns the latest 50, and of `countApprovalHistoryTasks`, which ignores the page) |
| Tokens | `BPM_WORKFLOW_ENGINE_SERVICE` (typed by the `BPMWorkflowEngineService` interface: `cancelApprovalInstance`, `decideTask`, `expireApprovalInstance`, `isMemberExcludedFromTask` (released in v0.31.0), `recordTaskAutoDecisionFailed` (released in v0.23.0)), `BPM_WORKFLOW_SERVICE_TASK_DISPATCHER`, `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER`, `BPM_INSTANCE_GUARD` (released in v0.23.0), `BPM_WORKFLOW_READ_POLICY` (released in v0.28.0) |
| Approver preview (not yet released) | Types `SubmissionApproverPreview` (the return type of `WorkflowEngineService.previewSubmissionApprovers`), `SubmissionApproverStage`, `SubmissionApproverStageStatus` |
| Instance guard | `BPMInstanceGuard` (`check(input)`, optional `checkSignerRecall(input)`), `BPMSignerRecallGuardInput` (`actorMemberId`, `authContext`, `decision`, `instance`, `node`, `task`, `templateVersion`, `manager`), `BPMInstanceGuardInput` (`actorMemberId`, `automatic`, `authContext`, `action`, `changedFieldKeys`, `instance`, `kind`, `formData`, `node`, `task`, `templateVersion`, `manager`), `BPMInstanceGuardIssue` (`path`, `reason: 'HOST_RULE'`, `message`, optional `code`), `BPMInstanceGuardKind` (`'DECIDE' \| 'RESUBMIT' \| 'SUBMIT'`). Released in v0.23.0. The guard runners (`runInstanceGuard`, `runSignerRecallGuard`) are internal and not exported |
| Workflow read policy | `BPMWorkflowReadPolicy` (`readAllExcludedTemplateIds(scope)`: ids of the templates whose cases `scope`'s read-all role or permission does not open; `[]` changes nothing. Released in v0.33.0: the same ids are taken off a reader's template viewer grants, so the policy is also asked for a reader who holds a grant, read-all or not: it must not answer `[]` merely because the reader lacks read-all. When it fails for such a reader without read-all, the lists, counts and batch reads leave grants out instead of answering 503, and the single-case read answers 503 only for a case of a granted template they take no part in). Bound through the `workflowReadPolicy` runtime option, or as a provider for the `BPM_WORKFLOW_READ_POLICY` token (`workflowReadPolicyProvider` wiring option); the provider wins when both are given. Answers within `workflowReadPolicyTimeoutMs` (runtime option, default 5000 ms; a value that is not an integer from 1 to 2147483647 fails the boot); a throw, a timeout or a malformed answer is a 503 (`BPM_WORKFLOW_READ_POLICY_FAILED` / `_TIMEOUT`), never a read for a reader who takes no part in the case (a participant still opens it on the single-case read). Released in v0.28.0 |
| Inbox page | GraphQL `inboxTaskPage(page: Int, pageSize: Int, sort: BPMInboxTaskSortInput, filters: [BPMInboxTaskFilterInput!]): BPMInboxTaskPage!`: the signed-in member's open tasks (the set of `inboxTasks`; there is no assignee argument). `BPMInboxTaskSortInput` is `{ field, direction: ApprovalInstanceSortDirection }` (default `ASC`); `BPMInboxTaskFilterInput` is `{ field, contains, from, to }`, all conditions must hold. `BPMInboxTaskPage` has `items`, `totalCount` (after the filters), `openCount` (before them), `hostColumnsUnavailable`, `initiatorNamesUnavailable`; `BPMInboxTaskPageItem` has `task`, `caseTitle`, `templateName` (deleted templates too), `initiatorMemberId`, `initiatorName`, `submittedAt` (`startedAt`), `arrivedAt` (`slaStartedAt ?? createdAt`, and for a task a transfer created the arrival of the task it came from), `hostColumns: [BPMInboxTaskHostColumnValue!]!` (`key`, `value`). `pageSize` defaults to 20 and is capped at 100. A text field takes `contains` (trimmed, case-insensitive), a date field `from` / `to` (`YYYY-MM-DD` days of `organizationTimeZone`, both included). Without `sort` the newest task is first; with it, empty values are last in both directions and ties go by `arrivedAt` (oldest first), then task id; text compares with a `zh-Hant` numeric collator. 400: more than 20 conditions, a field code over 200 characters, `contains` over 500 or `from` / `to` over 10, an unknown field, a search that does not fit the field's type, a malformed or reversed range, and a host-column sort or search over more than 2000 rows left by the built-in filters (message leads with `BPM_INBOX_HOST_COLUMN_LIMIT_EXCEEDED`). 503: sorting or searching by `initiatorName` when the names cannot be read, or are not answered within `inboxColumnsTimeoutMs` (`BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE`), or by a host column when the host gives no usable answer (`BPM_INBOX_HOST_COLUMNS_UNAVAILABLE`) |
| Inbox columns | `BPMInboxColumnProvider` (`columns()`: `BPMInboxColumn` `{ key, type }`, checked at boot; `resolve(cases, viewer)`: `BPMInboxColumnCase` `{ instanceId, templateId, templateKey, templateName, businessKey, title, initiatorMemberId, formData }` to `BPMInboxColumnValues`, a `Map` by instance id of values by column key). Bound through the `inboxColumns` runtime option, or a provider for `BPM_INBOX_COLUMN_PROVIDER` (`inboxColumnProvider`, which wins); `inboxColumnsTimeoutMs` defaults to 5000 and also bounds the applicant name read |
| Initiator snapshot | `BPMInitiatorCustomFieldsResolver` (`resolveCustomFields(input)`), `BPMInitiatorCustomFieldsInput` (`authContext`, `defaultSnapshot`, `formData`, `memberId`, `purpose`, `templateId`, `templateVersionId`, and the optional `preview?: true`, present only while `submissionApproverPreview` asks with purpose `'SUBMISSION'` (not yet released); `formData` / `templateId` / `templateVersionId` are `null` for the launchable list), `BPMInitiatorCustomFieldsPurpose` (`'FORM_OPTIONS' \| 'LAUNCHABLE_TEMPLATES' \| 'SUBMISSION'`; `'FORM_OPTIONS'` since v0.22.0). `WorkflowEngineService.listLaunchableApprovalTemplates(memberId, authContext?)` passes `authContext` on to the resolver (a bare one for the member when omitted). Released in v0.21.1. `WorkflowEngineService.readFormOptionsTemplateVersion(templateId, memberId, authContext?)` (v0.22.0) answers the published version whose form options the member may read, or `null`; `formData` is `null` and `templateId` / `templateVersionId` are set for it |
| Service tasks | `BPMWorkflowServiceTaskDispatcher`, `BPMWorkflowWebhookDispatchInput`, `BPMWorkflowWebhookDispatchResult`, `DefaultWorkflowServiceTaskDispatcher` (`fetch`-based, 30 s timeout) |
| Enums | `ApprovalInstanceStateEnum`, `ApprovalInstanceListViewEnum`, `ApprovalInstanceFieldFilterOperatorEnum` (GraphQL `ApprovalInstanceFieldFilterOperator`), `ApprovalInstanceSortDirectionEnum` (GraphQL `ApprovalInstanceSortDirection`), `WorkflowTokenStatusEnum`, `TaskStatusEnum`, `TaskAssignmentTypeEnum`, `TaskCandidateStatusEnum`, `TaskDecisionActionEnum`, `AdhocDirectiveTypeEnum`, `AdhocDirectiveStatusEnum`, `AdhocTargetKindEnum`, `TemplateViewerGrantTargetTypeEnum` (released in v0.33.0; GraphQL `ApprovalTemplateViewerGrantTargetType`), `AdhocPreApprovalRejectBehaviorEnum`, `MemberTaskRoleEnum`, `StuckApprovalInstanceKindEnum` (GraphQL `StuckApprovalInstanceKind`: `DECISION`, `RESUBMIT`), `TaskReassignmentOutcomeEnum`, `TaskReassignmentErrorCodeEnum`. `ActivityLogEventTypeEnum` gains `ADVANCE_FAILED` (a decision or a resubmission could not move the instance on and its transaction rolled back; written in a transaction of its own with `kind`, `taskId`, `nodeId`, `action`, `automatic` and `message` in its payload, only for an `HttpException` below 500), `INSTANCE_EXPIRED` (an SLA `TERMINATE_INSTANCE` ended the instance; no actor, the overdue task's `nodeId` / `taskId`), `TASK_STAGE_MOVED` (not yet released: a stage moved to a peer stage; `nodeId` / `taskId` are the stage it left, payload `changedFieldKeys`, `reason`, `toNodeId`, `tokenId` and an optional `impersonatorMemberId`) and `TASK_REASSIGNED`, written once per administrator reassignment with `actorMemberId`, `fromMemberId`, `toMemberId`, `reason`, `assigneeChanged`, `candidateStatus` and `sequence` in its payload. The payload of `INSTANCE_CANCELLED` carries `cancelledByAdministrator: true` and the reason as `comment` when `adminCancelApprovalInstance` ended the instance, so a host can tell it from the initiator withdrawing. `ActivityLogEventTypeEnum` gains `TASK_RECALLED` (a signer took back their own approval; written on the taken-back task by the signer, its payload carries `decisionId`, `recalledTaskId`, `cancelledNodeId`, `cancelledTaskIds` and `comment`, `null` when none was given; the new token and task are on the `TOKEN_CREATED` and `TASK_CREATED` records that follow, which carry `recalledTaskId`) |
| Viewer grant administration (released in v0.33.0) | `TemplateViewerGrantService` (exported by `WorkflowEngineModule`; it checks no permission, so a host calling it guards the call): `listGrants(templateId, { includeRevoked? }?)` (oldest first), `addGrant(input, actor)` (`AddTemplateViewerGrantInput` `{ templateId, targetType, targetId, includeDescendants? }`; a position grant never includes sub-units; 404 for a missing or deleted template or target, 409 for a second live grant of one target), `revokeGrant(id, actor)` (the row stays, marked; 409 when already revoked), `countQualifiedMembers(targets)` (distinct members the targets would name today, counting memberships in effect, also of members since deactivated; 400 for a target id that is not a uuid), `canHaveGrants(templateId, actor)` (false when the read policy excludes the template; the policy's 503 when it cannot answer), `copyGrants(fromTemplateId, toTemplateId, actor, manager?)` (for a host that rebuilds a template: copies the live grants whose target still exists and the destination does not already hold, returns those created; refused with 409 when the policy excludes either template; `manager` joins the host's transaction; the source may be soft-deleted). `actor` is a `BPMAuthContext`. `addGrant` and `copyGrants` also answer 409 on an excluded template and fail with the policy's 503 when it cannot answer. DTOs: `AddApprovalTemplateViewerGrantInput`, `ApprovalTemplateViewerGrantTargetInput`. GraphQL, all `@BPMAdminOnly()`: `approvalTemplateViewerGrants(templateId: String!, includeRevoked: Boolean): [ApprovalTemplateViewerGrant!]!`, `approvalTemplateViewerGrantsAllowed(templateId: String!): Boolean!`, `approvalTemplateViewerGrantMemberCount(targets: [ApprovalTemplateViewerGrantTargetInput!]!): Int!`, `addApprovalTemplateViewerGrant(input: AddApprovalTemplateViewerGrantInput!): ApprovalTemplateViewerGrant!`, `revokeApprovalTemplateViewerGrant(id: String!): ApprovalTemplateViewerGrant!` |
| Viewer grant reader (released in v0.33.0) | `TemplateViewerGrantReader` (`readGrantedTemplateIds(memberId, today)`, `countNamedMembers(targets, today)`; `today` is `YYYY-MM-DD` in the organization time zone; it takes no read-policy exclusions off) and the type `TemplateViewerGrantTarget` (`{ targetType, targetId, includeDescendants }`), for a host that constructs `WorkflowEngineService` or `TemplateViewerGrantService` itself; an engine built without the reader gives no viewer grants |
| Module | `WorkflowEngineModule`, `WorkflowEngineModuleOptions` |

`WorkflowEngineService` picks its dispatcher rather than reading a registered
default: a binding under `BPM_WORKFLOW_SERVICE_TASK_DISPATCHER` first (the
host's own provider, or `workflowServiceTaskDispatcherProvider`), then the
`workflowServiceTaskDispatcher` runtime value, then the built-in `fetch`
dispatcher. `WorkflowEngineModule.forRoot` deliberately registers nothing when
the host passes no provider — a module-local default would shadow a token the
host bound from its own global module, silently sending WEBHOOK service tasks
through `fetch` instead of the host's signing or queueing dispatcher.

Nest builds **one** `WorkflowEngineService` (PR #145, released in v0.21.1):
`BPMRootModule` builds `WorkflowEngineModule.forRoot(...)` once and hands the
same dynamic module to `FormDataSourceModule.forRoot` through its new
`workflowEngineModule` option. Before, `FormDataSourceModule` imported the plain
class, so a second engine that did not hold `workflowServiceTaskDispatcherProvider`
or `initiatorCustomFieldsResolverProvider` ran the form option DataSources'
launchable-template check. `FormDataSourceModule.forRoot` used on its own still
falls back to the plain class.

### Initiator `customFields` resolver

The initiator snapshot (`ApprovalInstanceEntity.initiatorMetadataSnapshot`) is what initiator
policies, edge and entry conditions and expression approvers read as `initiator.*`.
When a case is submitted without a snapshot the engine builds one from its own
data: `memberId`, `orgUnitIds`, `positionId`, `positionIds`, `primaryOrgUnitId`,
and `customFields: {}`. The GraphQL `submitApprovalInstance` mutation never takes
a snapshot from the client, so every submission from a BPM page gets that
default, and a host had no way to put anything in `customFields` (a station, a
grade, a manager list it computed itself) short of calling the service directly.

Register `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER` (the `initiatorCustomFieldsResolver`
runtime option, or the `initiatorCustomFieldsResolverProvider` wiring option) to
fill it:

| Situation | `customFields` of the stored snapshot |
|---|---|
| No resolver registered | `{}`, exactly as before |
| Caller passed `initiatorMetadataSnapshotJson` (a host calling the service) | The caller's snapshot, stored as it is; the resolver is **not** called |
| Engine-built snapshot (no snapshot passed, including every GraphQL submission) | What `resolveCustomFields` returned (`purpose: 'SUBMISSION'`) |
| Resolver throws an `HttpException` | The submission fails with that exception as it is; no case is created |
| Resolver throws anything else | The submission fails with `InternalServerErrorException` (`無法取得發起人的自訂欄位，這次申請沒有送出；請稍後再試或聯絡系統管理者`); the original error is logged, never sent to the client; no case is created |
| Resolver takes longer than 10 s | The submission fails with `InternalServerErrorException` (`無法取得發起人的自訂欄位（逾時），這次申請沒有送出；請稍後再試或聯絡系統管理者`); no case is created. The timer is cleared when the resolver answers in time; what it settles with after the timeout is logged as a warning and dropped |
| Resolver returns anything but a plain, JSON-serializable object (`null`, an array, a string, a `Date`, a circular object, an object whose `toJSON` returns a non-object) | The submission fails with `InternalServerErrorException` (`無法取得發起人的自訂欄位（回傳格式不正確），這次申請沒有送出；請聯絡系統管理者`); what was wrong is logged; no case is created |

A submission never falls back to `{}`: every failure above leaves no case.

Rules:

- The resolver decides `customFields` and nothing else. `memberId`, `orgUnitIds`,
  `positionId`, `positionIds` and `primaryOrgUnitId` always come from the engine;
  it receives copies of the default snapshot and the form data, so editing them
  changes nothing.
- A submission calls it once, after the form data is validated and before the
  initiator policy is evaluated, so `initiatorPolicyCel` reads what it returned.
  It runs outside the engine transaction.
- The snapshot is fixed at that moment. Resubmitting a returned case does not call
  the resolver again and does not change the stored snapshot.
- `listLaunchableApprovalTemplates` (the `launchableApprovalTemplates` query)
  calls it too, **once per request** with `purpose: 'LAUNCHABLE_TEMPLATES'` and `null` for `formData`,
  `templateId` and `templateVersionId`, and judges every template's initiator
  policy against what it returned. So the answer must depend on the initiator
  only: a template the list shows has to be one the member can then submit.
  Return the same `customFields` for both purposes.
- The form data source's runtime check of a template (`formFieldOptions` /
  `resolveFormFieldOptions` with `templateId`) calls it once per request with
  `purpose: 'FORM_OPTIONS'`, that `templateId` and its published
  `templateVersionId`, and `null` for `formData`, then judges that template's
  initiator policy (since v0.22.0). This is the one purpose that may answer
  differently: it opens the template's options and nothing else, so a template
  only the host's backend submits can let members fill its form while the list
  and the GraphQL submission still refuse them. It falls back to
  `customFields: {}` on a failure as the list does; the snapshot is never
  stored.
- The list degrades where a submission fails. When the resolver throws (an
  `HttpException` included), returns a bad value or takes longer than 10 s, the
  list is still answered: it is judged against `customFields: {}` and a warning
  is logged. That fails closed — a policy that reads `initiator.customFields`
  then hits a missing key (`EXPRESSION_MISSING_KEY` in either dialect) and only
  that template is left out, by the list's per-template catch — while a template
  whose policy does not read it is listed as usual. A submission never falls back
  this way.
- Not called: `dryRunApprovalWorkflow` (the designer sends its own sample snapshot,
  and a draft has no template version to pass).
- The designer's trial run (`dryRunApprovalWorkflow`) uses the sample snapshot the
  designer sends, whose `customFields` is `{}`. A condition that reads
  `initiator.customFields` therefore evaluates differently in a trial run than
  in a real submission.
- Return a value for every key a template reads. A key whose value is `undefined`
  is dropped when the result is stored, and a condition that reads it then fails
  with `EXPRESSION_MISSING_KEY`, unless the template guards the read with
  `has(initiator.customFields.<key>)`.
- What the resolver returns is stored with the case (`initiatorMetadataSnapshotJson`)
  and can be read by anyone who can read the case. Do not return secrets.
- The `initiatorCustomFieldsResolverProvider` wiring option, the
  `initiatorCustomFieldsResolver` runtime value and a binding of the token in a
  `@Global()` host module all reach the one engine BPM builds; the provider wins
  when more than one is given.

A minimal resolver that adds the initiator's station:

```ts
import {
  BPMInitiatorCustomFieldsInput,
  BPMInitiatorCustomFieldsResolver,
} from '@rytass/bpm-core-nestjs-module';

class StationCustomFieldsResolver implements BPMInitiatorCustomFieldsResolver {
  constructor(private readonly hr: HrDirectory) {}

  async resolveCustomFields({
    memberId,
  }: BPMInitiatorCustomFieldsInput): Promise<Readonly<Record<string, unknown>>> {
    const employee = await this.hr.findByMemberId(memberId);

    return { grade: employee.grade, station: employee.station };
  }
}

// BPMRootModule.forRootAsync({
//   imports: [HrModule],
//   inject: [HrDirectory],
//   useFactory: (hr: HrDirectory) => ({
//     initiatorCustomFieldsResolver: new StationCustomFieldsResolver(hr),
//   }),
// })
```

A template can then say `initiator.customFields.station == 'TPE'` in an edge
condition or in its initiator policy.
A host that computes the approvers itself can return
them in `customFields` (say `approverIds`) and name them with an `EXPRESSION`
approver, `initiator.customFields.approverIds`: an expression approver is evaluated
against the stored snapshot like any other expression.

GraphQL surface added by the ad-hoc feature: mutations `requestAdhocCountersign`, `requestAdhocPreApproval`, `configureAdhocStageNotification`, `configureAdhocCompletionNotification`, `cancelAdhocDirective`; queries `adhocDirectives(instanceId)`, `adhocTargetCandidates(taskId, orgUnitId, positionId, includeDescendants)` (the members of an org unit or a position, for the add-signer dialog) and `adhocTargetPositionOptions(taskId, searchText, limit)` (the positions that dialog offers; see the release-status row above). Countersign / pre-approval are gated by the node's `allowAddSigner` flag and only affect the single instance (never the template).

### Decide-task errors (approver-filled fields)

What `WorkflowEngineService.decideTask` (and the `decideTask` GraphQL mutation) refuses when a node lets its approver fill in fields (`fieldAccess`, `fill` other than `NONE`). A host that approves server-to-server meets these and has to translate them. The messages are a stable contract. Behaviour and the workflow around them: `docs/08-frontend-schema.md` §8.

**Refusals added by field permissions.** Several can apply to one request: **do not rely on which one comes first**, nor on where they sit among the engine's older refusals (task not found, instance not running, transfer-target checks, …).

| Situation | Exception | Message |
|---|---|---|
| The task is no longer pending, including a decision that lost the race for the instance lock (every node, with or without `fieldAccess`) | `ConflictException` (`code: 'TASK_NOT_PENDING'`) | `Task <taskId> is not pending` |
| The member already decided this task, which is still open for others | `ConflictException` (`code: 'TASK_ALREADY_DECIDED_BY_MEMBER'`) | `Task <taskId> was already decided by this member` |
| GraphQL mutation only: `formDataJson` sent without `expectedFormDataFingerprint` (`'{}'` counts as sent; the service call may leave the fingerprint out) | `BadRequestException` | `expectedFormDataFingerprint is required when formDataJson is set` |
| `formDataJson` sent with an action other than `APPROVED` | `BadRequestException` | `formDataJson can only be sent with an APPROVED decision` |
| `formDataJson` is not valid JSON | `BadRequestException` | the message of the `JSON.parse` error (runtime-dependent) |
| `formDataJson` is valid JSON but not an object (an array, string, number or `null`) | `BadRequestException` | `formDataJson must be a JSON object` |
| `formDataJson` sent for an ad-hoc task | `ForbiddenException` | `Ad-hoc task <taskId> cannot fill in form fields` |
| A key is not a fillable field of the task's node (the keys are listed in the order of the JSON object) | `ForbiddenException` | `Workflow node <nodeId> does not let approvers fill in: <key>, <key>` |
| `expectedFormDataFingerprint` differs from the fingerprint of the current `formData` | `ConflictException` | `Approval instance <instanceId> form data changed; refresh and retry` |

A `REJECTED` decision without a comment gets the existing `Reject decision comment is required` (`BadRequestException`) first, even when it also sends `formDataJson`.

**Validation of the filled fields.** An `APPROVED` decision on a non-ad-hoc task at a node with at least one fillable field is always validated against the case's form snapshot, whether or not it sent `formDataJson` and for every candidate of a `SEQUENTIAL` task. All of these are `BadRequestException`. The checks run in this order and a failing group stops the later ones; the messages of one group are joined with `; `. They are the messages submit uses.

| Check | Message |
|---|---|
| A non-table field the node marks `required` is empty | `Form data is missing required fields: <label or fieldKey>, …` |
| A member field holds the wrong shape | `formData.<fieldKey> must be a member id` (single) / `formData.<fieldKey> must be an array of member ids` (multiple) |
| An `org_unit` field holds anything but a non-blank uuid string | `formData.<fieldKey> must be an organization unit id` |
| A table is not an array | `formData.<fieldKey> must be an array of rows` |
| A row is not an object | `formData.<fieldKey>[<i>] must be an object` |
| A row has a key that is not a column | `formData.<fieldKey>[<i>].<columnKey> is not a table column` |
| A cell value is not valid | `formData.<fieldKey>[<i>].<columnKey> is not a valid cell value` |
| A required column is empty | `formData.<fieldKey>[<i>].<columnKey> is required` |
| Too few rows (`<n>` is `minRows`, or `max(minRows, 1)` when the node marks the table `required`; a table with no value always reads `max(minRows, 1)`) | `formData.<fieldKey> must include at least <n> row(s)` |
| Too many rows | `formData.<fieldKey> must include at most <n> row(s)` |

"Empty" means `undefined`, `null`, a string that is blank after trimming, or an empty array; `false` and `0` are values.

### Decide-task comment requirements

Three refusals about the comment of a decision, all `BadRequestException`, all raised by `WorkflowEngineService.decideTask` (and the `decideTask` mutation). A host that approves server-to-server and translates the messages meets them.

| Situation | Message |
|---|---|
| `REJECTED` without a non-blank comment (every node) | `Reject decision comment is required` |
| `RETURNED` without a non-blank comment at a node with `returnBehavior.requireComment: true` | 「此節點要求退回時填寫意見，請輸入意見後再退回。」 |
| `APPROVED` by a person without a non-blank comment at a node with `requireApprovalComment: true` | 「此節點要求同意時填寫意見，請輸入意見後再同意。」 |

The last two read the instance's workflow snapshot, not the live template: a template that turns the setting on later does not block a case that is already running. Every approval a person makes at the node is held to `requireApprovalComment`, an ad-hoc task's included (its `nodeId` is the main node's). The one approval that is not a person's is the SLA `AUTO_APPROVE` timeout (`DecideTaskOptions.automatic`): it never waits for a comment. A whitespace-only comment counts as none.

### Template key (ADR 27 §6)

`ApprovalTemplateEntity.key` (`approval_templates.key`, nullable) is an
identity the host declares for a template it owns.

- **Format** `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`; a key that does not match is
  a 400. On `UpdateApprovalTemplateInput` the key is three-state: omitted keeps
  it, `null` or blank clears it.
- **Unique among live templates.** The partial unique index
  `UQ_approval_templates_key_live` (`WHERE key IS NOT NULL AND deleted_at IS
  NULL`) is the only arbiter; its violation is translated to a 409, so two
  concurrent writers cannot both take a key, and a soft-deleted template frees
  its key.
- **Set** through `key` on `CreateApprovalTemplateInput` and
  `UpdateApprovalTemplateInput`, or `templateKey` on
  `ComposeApprovalTemplateWithFormInput`: without `templateId`, compose
  publishes under the live template holding that key, or creates one with the
  key; with both, they must name the same template (400 otherwise).
- **Read** with `approvalTemplateByKey(key)` /
  `TemplateService.getApprovalTemplateByKey(key)` (soft-deleted templates never
  match; an unknown key is a `NotFoundException`), and filter with `templateKey` on the inbox, history and
  approval-instance queries (§7).

### Host-managed templates and forms (ADR 27 §9)

`hostManaged` (`approval_templates.host_managed`,
`form_definitions.host_managed`, default `false`) means **the definition is
maintained by host code, and BPM Core's own management screens leave it out by
default**. It is **not** a launch restriction (that is `launchMode`, below; the
two combine freely) and **not** a lock or a permission: whoever knows the id,
or passes `includeHostManaged: true`, can still deactivate, edit, publish or
roll it back.

- **Set** only through the service inputs and the compose input
  (`ComposeApprovalTemplateWithFormInput.hostManaged`); a form compose creates
  takes the template's value. GraphQL exposes it read-only on
  `ApprovalTemplate` and `FormDefinition`.
- **Left out by default** of `approvalTemplates`, `approvalTemplateCount`,
  `formDefinitions` and `formDefinitionCount`; pass `includeHostManaged: true`
  to include them. Lookups by id, `approvalTemplateByKey`,
  `launchableApprovalTemplates` (decided by `launchMode` and the initiator
  policy) and every instance and task query are unaffected.
- **Consequences, accepted in ADR 27 §9.4:** the built-in screens never pass
  `includeHostManaged`, so these templates cannot be picked in the instance
  list's template filter or in a delegation rule's template scope. Their
  instances are still listed, and template-unscoped delegation rules still
  apply. A host that needs them in its own pages calls the client with
  `includeHostManaged: true`.

### Host-only launch mode (ADR 27 §5)

`ApprovalTemplateVersionEntity.launchMode` (`ApprovalTemplateLaunchModeEnum`,
GraphQL `ApprovalTemplateLaunchMode`) sits beside `initiatorPolicyCel` and is
published with the version:

- `OPEN` (default) — unchanged behaviour.
- `HOST_ONLY` — the template is left out of `listLaunchableApprovalTemplates`,
  and the GraphQL `submitApprovalInstance` and `resubmitApprovalInstance`
  (`endUserSubmission: true`) answer 403 (`ForbiddenException`) before any data
  source is called. A resubmission is judged by the version the instance is
  bound to, so switching a later version does not affect cases already filed.
  The service methods called by the host are not restricted, and neither is the
  form-options check (`FORM_OPTIONS`), so a host's own launch page can still
  read options.

Set it with `launchMode` on `UpdateApprovalTemplateDraftInput` and
`ComposeApprovalTemplateWithFormInput`; absent keeps the draft's value, and a
fork copies it from the version it starts from.


`WorkflowEngineService.submitApprovalInstance` takes an optional
`initiatorCustomFields?: Readonly<Record<string, unknown>> | null` (service
layer only; the GraphQL mutation always passes `null`). The engine still builds
the default initiator snapshot and calls `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER`
(`purpose: 'SUBMISSION'`), then merges these fields over the resolver's
`customFields`, a key given here winning. The initiator policy reads the merged
snapshot. It replaces hand-building a whole `initiatorMetadataSnapshotJson` just
to add a few fields; passing both is a `BadRequestException`, and so is a value
that is not a plain object.

### Pre-decision guard (ADR 27 §2, released in v0.23.0)

A host can refuse a state change before the engine commits it. The guard is
registered with `BPM_INSTANCE_GUARD` (the `instanceGuard` runtime option, or the
`instanceGuardProvider` wiring option; the provider wins when both are given).
Without one, no guard runs and the three paths behave as before.

| Path | When the guard runs |
|---|---|
| `SUBMIT` | After the snapshot is built and before the case is saved, inside the transaction |
| `RESUBMIT` | After the returned case's data is checked and before it is saved, after the case lock |
| `DECIDE` | After the case lock and the approver-filled field check, before the decision is saved; `automatic` is `'SLA_AUTO_APPROVE'` for an SLA auto-approval |

The guard receives the state the engine is about to commit. It returns an array
of `BPMInstanceGuardIssue`; an empty array passes.

| Guard outcome | Response |
|---|---|
| Non-empty issues | 400 `Bad Request` with `formDataErrors` (`reason: 'HOST_RULE'`, the host's `code` passed through), the same shape as a form validation refusal |
| Thrown `HttpException` | Returned to the caller unchanged |
| No answer within `instanceGuardTimeoutMs` (default 5000) | 503 `BPM_INSTANCE_GUARD_TIMEOUT`; fails closed |
| Any other error, or an answer that is not an array of valid issues | 503 `BPM_INSTANCE_GUARD_FAILED` |

A refusal or failure rolls back the whole change: nothing is committed. A
timed-out guard keeps running in the background, so anything it does through
external systems must be idempotent. The guard is for refusing, not for editing
data: it returns issues only, never a patch to `formData`.

**Signer recall** (`signerRecallEnabled`, issue #182). A guard may also implement
the optional `checkSignerRecall(input)`, to refuse a signer taking back an
approval that already had an effect in the host. It runs under the case lock,
after every rule of the engine's own has passed and before anything is written.
`input` carries `decision` (the approval being taken back), `task`, `node`,
`instance`, `templateVersion`, `actorMemberId`, `authContext` and `manager`. The
outcomes are the ones above, except that non-empty issues are a 409 whose `code`
is `SIGNER_RECALL_REFUSED_BY_HOST`, with the same `formDataErrors`. The 取回重辦
window shows each issue's `message` as it is, so write it for the signer; a
thrown `HttpException` only gets the window's generic sentence. A guard without
the method is never asked. `recallableTaskId` does not ask the guard, so the
button can still show; the refusal comes when it is confirmed.

Known limits of this round:

- `manager` is the engine's own transaction manager, read-only in practice. A
  host cannot pass its own EntityManager into the guard.
- The guard covers SUBMIT, RESUBMIT, DECIDE and, when implemented, signer recall. Initiator recall, cancel, expire, close and
  the other engine-driven state changes are not guarded.

### Launch-form drafts — `launch-form-draft/`

First released in `v0.35.0`. Root export; no subpath.

| Kind | Exports |
| --- | --- |
| Entity | `LaunchFormDraftEntity` (GraphQL `LaunchFormDraft`: `id`, `templateId`, `templateVersionId`, `formDataJson`, `attachments`, `updatedAt`; table `launch_form_drafts`) |
| Service | `LaunchFormDraftService` (`listDrafts`, `saveDraft`, `deleteDraft`, `listUsableAttachments`; every call is scoped to the member id) |
| Module | `LaunchFormDraftModule` (imported by `BPMRootModule`) |
| GraphQL | `launchFormDraftsEnabled`; the rest answer 403 while `BPMRootRuntimeOptions.launchFormDraftsEnabled` is off (the default): `myLaunchFormDrafts(templateId?)`, `saveLaunchFormDraft(templateId, templateVersionId, formDataJson)`: replaces the member's earlier draft of the template, unchecked; `deleteLaunchFormDraft(templateId, updatedAt)`: `false` when there is none, or when `updatedAt` (optional) is not the draft's last save |

### Instance lifecycle events (ADR 27 §1, released in v0.23.0)

Exported from the package root (`@rytass/bpm-core-nestjs-module`). A host
registers a receiver with `instanceEventObserverProvider` (wiring) or
`instanceEventObserver` (runtime); the provider wins when both are given. Without
one, no outbox rows are written. Delivery tuning goes in
`BPMRootRuntimeOptions.instanceEventDelivery` (`Partial<BPMInstanceEventDeliveryOptions>`);
unset or non-positive fields take the defaults below.

Each event is one row in `approval_instance_events`, written in the same
transaction as the state change. The observer is called after commit, at least
once per event. Hosts dedupe on `event.id`. Events never carry `formData`.

| Export | Kind | Purpose |
|---|---|---|
| `BPMInstanceEventObserver` | interface | `onInstanceEvent(event)`; may return a promise |
| `BPM_INSTANCE_EVENT_OBSERVER` | injection token | The observer as bound; `InstanceEventModule` exports it only when a provider is given |
| `BPMInstanceEvent` / `BPMInstanceEventType` / `BPMInstanceEventPayload` | types | Discriminated union on `type`; `id`, `seq` (string, per-instance order), `occurredAt`, `instanceId` and the snapshot fields |
| `BPMInstanceEventSnapshot` / `BPMInstanceEventHeader` | types | Instance state and template fields carried with each event, and the common header |
| `BPM_INSTANCE_EVENT_STATUSES` / `BPMInstanceEventStatus` | const / type | Outbox row status: `PENDING`, `DELIVERED`, `FAILED` |
| `ApprovalInstanceEventEntity` | entity | Outbox table `approval_instance_events` |
| `InstanceEventService` | service | `observer` (bound or `null`) and `enabled` |
| `InstanceEventWriter` | service | `record(manager, instanceId, snapshot, type, fields)`; writes one outbox row through the caller's `EntityManager`, no-op without an observer |
| `InstanceEventDeliveryService` | service | `deliverDue(now?)` (scheduler scan, claims up to `batchSize`), `deliverByIds(ids, now?)` (after commit), `purgeDelivered(now?)` (deletes `DELIVERED` rows older than `retentionDays`; `FAILED` rows are kept), `readRetryDelay(attempt)`; claims with `FOR UPDATE SKIP LOCKED` and a per-instance `seq` guard, dispatches under `dispatchTimeoutMs`, writes back conditional on `claimed_at`; no-op without an observer |
| `InstanceEventDeliverySubscriber` | TypeORM entity subscriber | Holds inserted `PENDING` ids per query runner, kicks `deliverByIds` after the outermost COMMIT, drops them on ROLLBACK; the kick is best effort, the scheduler covers misses; registered as a provider by `InstanceEventModule.forRoot` |
| `InstanceEventDeliverySchedulerService` | NestJS provider | Runs `deliverDue()` every `scanIntervalMs` once an observer is bound; skipped under `NODE_ENV=test`; timer is `unref`'d and cleared on shutdown; a `scanning` flag prevents overlapping scans; runs `purgeDelivered()` at most once per hour after each scan |
| `BPMInstanceEventDeliveryOptions` | interface | `batchSize`, `dispatchTimeoutMs`, `maxAttempts`, `maxRetryDelayMs`, `retentionDays`, `retryBaseDelayMs`, `scanIntervalMs` (all readonly) |
| `DEFAULT_BPM_INSTANCE_EVENT_DELIVERY_OPTIONS` | const | Defaults: `batchSize` 25, `dispatchTimeoutMs` 10 000, `maxAttempts` 6, `maxRetryDelayMs` 3 600 000, `retentionDays` 30, `retryBaseDelayMs` 30 000, `scanIntervalMs` 15 000 |
| `resolveInstanceEventDeliveryOptions(overrides)` | function | Fills unset or non-positive fields from the defaults |
| `InstanceEventModule` | NestJS Module | `forRoot({ imports, observerProvider })`; global |
| `InstanceEventDeliveryService.listEvents({ instanceId, page, pageSize, status })` | method | Admin list, newest `seq` first; `pageSize` clamped to 1..200 (default 50 at the GraphQL layer); returns `{ items, total }`; not gated by `enabled` |
| `InstanceEventDeliveryService.retryFailedEvent(id, now?)` | method | Resets one `FAILED` row to `PENDING` with `attemptCount` 0, `lastError` null, due now; `NotFoundException` for an unknown id, `BadRequestException` for a row that is not `FAILED`; writes no audit row |
| `ApprovalInstanceEventStatusEnum` | GraphQL enum | `BPMApprovalInstanceEventStatus`: `DELIVERED`, `FAILED`, `PENDING`; mapped one to one to `BPMInstanceEventStatus` |
| `ApprovalInstanceEventObject` | GraphQL ObjectType | `BPMApprovalInstanceEvent`: `id`, `instanceId`, `seq` (string), `type`, `status`, `attemptCount`, `lastError`, `nextAttemptAt`, `occurredAt`, `deliveredAt`; no `payload`, no `claimedAt` |
| `ApprovalInstanceEventPageObject` | GraphQL ObjectType | `BPMApprovalInstanceEventPage`: `items`, `total` |
| `InstanceEventResolver` | resolver | `@BPMAdminOnly()`; query `approvalInstanceEvents(instanceId, status, page, pageSize)` and mutation `retryApprovalInstanceEvent(id)`; registered by `InstanceEventModule` |

Event types: `INSTANCE_SUBMITTED`, `INSTANCE_RESUBMITTED`, `INSTANCE_APPROVED`,
`INSTANCE_REJECTED`, `INSTANCE_RETURNED`, `INSTANCE_CANCELLED`,
`INSTANCE_EXPIRED`, `NODE_ACTIVATED` (a task is created; after a signer recall it can name a node earlier than the last one activated, and the task of the stage the recall cancelled gets no event, so re-read the instance's tasks when it arrives), and
`TASK_AUTO_DECISION_FAILED` (an SLA auto-approval was refused by the guard), and
`ATTACHMENT_SUPPLEMENTED` (a supplementary attachment was added to a closed case: payload `actorMemberId`, `attachmentId`; `instanceState` is the closed state).

### Business key (host document ↔ instance)

A host that submits instances from its own documents (a purchase order, say)
labels each one with a **business key** instead of tucking it into `form_data`.

- **Service layer only.** `WorkflowEngineService.submitApprovalInstance` takes an
  optional `businessKey?: string | null`. The GraphQL `submitApprovalInstance`
  input has no such field and the mutation always passes `businessKey: null`, so
  an end user can never claim a key. `ApprovalInstance.businessKey` is a
  nullable read-only GraphQL field.
- **Normalised.** The key is trimmed; empty or whitespace-only becomes `null`;
  more than 200 characters, counted as code points (`MAX_APPROVAL_INSTANCE_BUSINESS_KEY_LENGTH`) is a
  `BadRequestException` (`業務鍵長度不可超過 200 個字元`).
- **Unique per template.** The partial unique index
  `approval_instances_business_key_key` on `(template_id, business_key) WHERE
  business_key IS NOT NULL` is the only arbiter: instances without a key never
  conflict with each other, and the same key on another template is fine. A
  second submit with the same `(template, key)` is a `ConflictException`
  (`此範本已有相同業務鍵（<key>）的簽核單`), raised by translating the unique
  violation of the insert rather than by a pre-check, so two concurrent submits
  cannot both succeed.
- **State does not matter.** A CANCELLED or REJECTED instance still holds its
  key, and the engine never frees one on its own; what a rejected or cancelled
  document may do next (submit again under a new key, say) is the host's call.
- **Immutable.** Resubmitting a returned instance, returning, and cancelling all
  leave the key unchanged; there is no API to change it after submit.
- **Lookup.** `findApprovalInstanceByBusinessKey(templateId, businessKey)`
  returns the instance (any state) or `null`; the key is trimmed first and a
  blank or over-long key, or a `templateId` that is not a uuid, returns `null`
  without querying. There is deliberately
  no GraphQL query or `@rytass/bpm-core-client` wrapper: hosts call the service
  directly, like every other engine lookup that is not an end-user screen.

### Initiator membership scope (`initiatorOrgUnitScopeIds`)

For a deployment where one person belongs to more than one organisation tree
(two companies sharing one BPMCore, each with its own department tree). Without
a scope the engine reads **every** effective membership of the initiator when
it looks for a manager, so the managers of both trees become candidates.

- **Host opt-in.** `BPMRootRuntimeOptions.initiatorOrgUnitScopeEnabled`
  (default `false`). Off, a submission that carries a scope answers 400,
  through GraphQL and the service alike. The submitter may name any unit he
  holds an effective membership in, so someone in two trees can leave one
  tree's managers out of his own case: turn it on only where that is
  acceptable, or check the scope in `BPM_INSTANCE_GUARD`. A scope in which
  nobody is found hands the node to its fallback, so a template whose
  fallback names a fixed approver can be steered there by such a choice too.
  Turning it off
  later refuses new scoped submissions only; cases already filed keep their
  scope.
- **Set at submit.** `SubmitApprovalInstanceInput.initiatorOrgUnitScopeIds`
  (GraphQL `[ID!]`, optional) and the same field on the service command. Each id
  names an organisation unit; the scope is that unit and everything below it.
  It is stored on the case (`ApprovalInstance.initiatorOrgUnitScopeIds`,
  lowercased, duplicates removed) and never changes afterwards: a
  resubmission keeps it.
- **What it narrows.** While a case has a scope, a manager lookup reads only the
  memberships on the scope's line: whose unit lies inside it or above it
  (the units above its root, which the walk climbs into as before, so a
  group head above two companies can still be found, and a scope narrower
  than a company still reaches the company's managers at `levelsUp` 2 and
  beyond). Memberships in other branches and other trees are dropped. Their
  units (with the ancestors) and their positions count. A membership in a retired unit counts as it
  does without a scope: its position applies, its retired unit does not. The member's own `MEMBER` rule is not tied to a
  membership and still applies, with its priority. Priorities,
  `preferClosestOrgUnit` and the fallback work as before.
- **Where it applies.** `ORG_MANAGER`, at every `levelsUp` tier, so climbing
  never leaves the scope: a manager who also sits in another tree is followed
  only through his memberships inside it. `ORG_MANAGER_CHAIN` and the
  `INITIATOR_MANAGER` replacement of `excludeInitiator` / `excludeNodeActors`
  likewise. `FORM_MEMBER_MANAGER`, `NODE_ACTOR_MANAGER` and a chain that starts
  from someone other than the initiator are narrowed while the person they
  start from holds an effective membership on the scope's line (inside it or
  above it); somebody wholly off it keeps his own line, because the scope was only ever checked
  against the initiator. `ORG_UNIT_MANAGER` and `FORM_ORG_UNIT_MANAGER` name a
  unit, not a person, and are not affected. The `EXCLUDED_APPROVER_MANAGER`
  replacement of `excludeFormMembers` follows the same split: a climb from the
  removed approver's own memberships is narrowed like a walk from that person,
  while the climb along a department's line (someone a department's manager
  rule picked) is not affected.
- **Positions, stage by stage (issue #238, `v0.30.1`).** A `POSITION`
  stage and the `POSITION` fallback of a manager stage are not narrowed unless
  they set `limitToInitiatorOrgUnitScope: true`, because a deployment shared
  by two companies may still want the other company's finance or
  administration to sign. With it, only the holders whose membership **in
  that position** lies in a scope unit or below one are reached; the units
  above the scope do not count (a group-level holder above two companies is
  not one company's holder), and a holder's other memberships do not bring him
  in. A case submitted without a scope fails such a stage when it is reached
  (409, `此關的職位限送件歸屬範圍（limitToInitiatorOrgUnitScope），但案件送件時沒有帶歸屬範圍`),
  and a fallback that opts in fails the same way once it is needed; the
  engine never falls back to every holder. Publish and submit do not check
  this, since whether a fallback is ever needed is known only at run time:
  every case of a template that opts a stage in needs a scope, sent by the
  host or filed from the template's `scopeManagersToInitiatorPolicyOrgUnits`
  (either way the host needs `initiatorOrgUnitScopeEnabled`). The
  holders are still read when the stage is reached, so a change of holder
  reaches cases that have not got there yet. Nobody inside the scope fails the
  stage the way an empty position does, with
  `職位「…」在送件指定的歸屬範圍內目前沒有任何有效成員`; once every scope unit
  is gone from the database the stage reaches nobody rather than every
  holder. `ORG_UNIT_POSITION` names its own unit and is not affected. The
  designer shows the switch as 「限送件歸屬範圍」 on the POSITION source, the
  POSITION fallback and a notify node's POSITION recipients. Without
  `TemplateDesignerView` `initiatorOrgUnitScopeEnabled` it cannot be turned on,
  only off, and the assistant's tools refuse to turn it on
  (`ExecuteWorkflowToolOptions.initiatorOrgUnitScopeEnabled: false`). A tool
  call that rewrites a POSITION source, fallback or recipient without the key
  keeps the setting. Older engines ignore the key and reach
  every holder.
- **Refused, never dropped.** Submit answers 400 while the host option is
  off, when the list is empty, holds
  something that is not a UUID, names more than
  `MAX_INITIATOR_ORG_UNIT_SCOPE_IDS` (50) units, names a unit that does not
  exist (or has been retired), or when the initiator holds no effective
  membership inside the scope today. The engine never goes back to every
  membership on its own.
- **Later changes.** The scope is read when a node is reached. If the initiator
  has left the scope by then, the lookup finds only his `MEMBER` rule, and
  otherwise the node's fallback decides; the failure text says the scope was
  applied (`在送件指定的歸屬範圍內找不到發起人的第 N 層主管`). A retired
  scope unit still marks its subtree; if every scope unit has been removed
  from the database, every walk — from the initiator or anyone else — is
  limited to an empty scope rather than widened.
- **Not narrowed.** The initiator snapshot (`orgUnitIds`, `positionIds`,
  `primaryOrgUnitId`) still lists every membership, so expressions and the
  initiator policy read the same values as before. The dry run reads that
  snapshot and takes no scope.
- **Without the field** nothing changes.
- **Upgrading.** Run migration `ApprovalInstanceInitiatorOrgUnitScope0000000038000`
  (in `BPM_CORE_MIGRATIONS`; the BPM TypeORM config keeps `migrationsRun:
  false`) before the new API serves traffic: the entity maps the new column, so
  every instance read fails until it exists. The column is nullable and
  nothing is backfilled, so existing cases stay unscoped. Submit leaves the
  field out when no scope is given, and the instance page reads the scope with
  `readApprovalInstanceOrgUnitScope`, a query of its own whose failure the page
  reads as `null`, so a client upgraded before its server works as before.
  Sending a scope needs the server first, with the host option on.
- **Wiring the new-case page.** A host that knows the scope (from its own
  session, a company switcher, or one route per organisation tree) passes it as
  `InstanceNewViewProps.initiatorOrgUnitScopeIds` from its own page in place of
  the `pages/instances/new` shim, or sends it with `submitApprovalInstance`;
  `InstanceNewView` then shows no choice. Otherwise it asks
  `initiatorOrgUnitScopeOptions(templateId)` and, for a member whose effective
  memberships fall in more than one top-level organisation tree, shows an
  組織範圍 select (first tree preselected; cleared sends no scope). The query
  answers empty, and so no select shows, while the host option is off, when the
  member is in one tree, and for a template whose 誰可以發起 names
  organisations (that case is the template's to scope, below).
- **Asked for by the template.** `WorkflowDefinition.scopeManagersToInitiatorPolicyOrgUnits`
  (designer: 主管只從這些組織找, under 指定組織 / 指定職位) makes the engine
  scope a submission that brings no scope of its own. At submit, after the
  initiator policy has admitted the initiator, it reads the organisation ids
  out of the version's `initiatorPolicyCel`, which it only does for the two
  shapes the designer writes (`("<id>" in subject.orgUnitIds || …)`, optionally
  `&& "<id>" in subject.positionIds`); a hand-written expression yields none.
  Units the designer listed with their descendants collapse to the topmost
  ones, retired units are dropped, and only units the initiator holds an
  effective membership in or below are kept (at most 50). A scope the
  submission brings wins. The result is stored like any scope, so the case
  page shows it. Parsing the stored CEL, rather than copying the ids into the
  definition, keeps one source of truth: the designer cannot leave the two out
  of step.
  - Needs the host's `initiatorOrgUnitScopeEnabled`; with it off the setting
    is ignored and the case is filed unscoped, never refused.
  - When none of the listed units holds the initiator (the policy admitted him
    another way) the case is filed unscoped rather than answered 400: the
    switch is the template's, not the submitter's choice, and refusing would
    lock out someone the policy let in.
  - The publish lint refuses the switch while `initiatorPolicyCel` names no
    organisation, and the designer clears it when the policy goes back to 所有人
    or 進階運算式. The assistant toolset has no command for definition-level
    switches such as this one or `allowInitiatorRecall`.

Needs migration `ApprovalInstanceInitiatorOrgUnitScope0000000038000`.


### Reading many cases

Not yet released. For a host that shows a list of cases, instead of one `getApprovalInstance` / `listTasks` / `listActivityLogs` per row:

```ts
const cases = await engine.listApprovalInstancesByIds(ids, scope, { batched: true });
const tasks = await engine.listTasksByInstanceIds(ids, scope); // match by instanceId
const logs = await engine.listActivityLogsByInstanceIds(ids, scope); // match by instanceId
```

- **Same rows as the single reads**, joined in the order of the ids; within a case tasks are oldest first and logs in write order. A repeated id counts once.
- **`scope` as on the single reads**, viewer grants included; without it every case is read. A case the reader may not open, an unknown id and a text that is not a uuid are left out, so a missing case does not say which it was. A case without tasks also contributes no row to `listTasksByInstanceIds`.
- **One difference:** where the single read answers the `workflowReadPolicy` 503, the case is left out and a warning is logged, so one case cannot fail the rest. Cases the reader takes part in are still returned. A database error still fails the whole read.
- **Any length.** An empty list reads nothing. The ids are read 100 at a time, one batch after another, and the number of queries per batch has a fixed ceiling; the read policy and the viewer grants are asked once per call.

Without `batched`, `listApprovalInstancesByIds` is as before: at most 100 ids (400 above that), in no order, one more read for each case the list condition refuses, and a 503 for the whole read when the policy fails on a case the reader takes no part in. For decisions there is `listTaskDecisionsByTaskIds` (up to 100 task ids).

### Activity log write order (`seq`)

`activity_logs.created_at` defaults to `now()` — the transaction start time —
so every row one transaction writes (a submit, an approval and the steps it
advances) carries the same value, and `id` is a random uuid. Ordering by
either leaves those rows in an undefined order: the instance history could show
the next step's task before the decision that created it, or the start event
after the first step.

- **`ActivityLogEntity.seq`** — the write order. A `GENERATED ALWAYS` identity:
  the database numbers every insert and refuses a hand-written value. `bigint`,
  so it reads as a `string`. Not exposed through GraphQL.
- **Readers sort by it.** `listActivityLogs` (GraphQL `activityLogs`) returns
  rows in `seq` order instead of `createdAt`; the latest-return lookup behind
  resubmission and the submit record behind the completion notification's
  "filed on behalf of" name use it too. `@rytass/bpm-core-react` displays the
  history in the order it receives, so the history view follows.
- **Sort by `seq` in your own SQL.** A host reading `activity_logs` directly
  should order by `seq`, not `created_at, id`. It is insert order, not commit
  order: a long transaction can make a smaller `seq` visible after a larger
  one, so it is not a polling watermark across instances.

**Deploy order.** `ActivityLogEntity` selects `seq` on every read and returns
it from every insert, so run `ActivityLogSeq0000000029000` **before** deploying
this version: without the column every activity log read and write fails, and
every approval transaction with it.

**The backfill and its limits.** Existing rows are numbered by `created_at`,
then `cmin` (PostgreSQL's command id of the insert within its transaction),
then `ctid` for the rows one multi-row INSERT wrote, then `id`. This recovers
the real write order only for rows that were never updated — an update
replaces `cmin` — and BPM never updates this table. Rows restored with
`pg_dump`, rewritten by `pg_repack` or copied by logical replication share one
`cmin`, and the order falls back to `ctid`, which is usually but not always the
write order; so does a multi-row INSERT whose rows landed on different pages.
Rows of two transactions on the same instance are ordered by transaction
start, which can differ from write order when one waited for the other.
New rows are exact. Step 1 takes an `ACCESS EXCLUSIVE` lock on
`activity_logs`, and in a transaction that lock is held until commit — through
the backfill, which rewrites every row, `SET NOT NULL`, which scans the table,
and the unique index build. For that whole time nothing can read or write
`activity_logs`, and every submit, decision and instance history read touches
it, so they queue behind the migration or time out. Plan the run as downtime
proportional to the table size, in a maintenance window, and set `lock_timeout`
so step 1 gives up rather than queueing behind long transactions that already
hold the table. Run the migration in a transaction (`each` or `all`): in mode `none`, a row the
old version writes between the backfill and `SET NOT NULL` is `NULL` and fails
that step, and because the column is added without `IF NOT EXISTS`, a rerun
stops at step 1 until `seq` is dropped again.

**Hosts that generate their own migrations.** `migration:generate` produces
only `ADD "seq" bigint GENERATED ALWAYS AS IDENTITY`: PostgreSQL then numbers
existing rows in physical scan order, without the backfill, and without the
unique index. Hand-write it following `ActivityLogSeq0000000029000` statement
for statement. TypeORM's schema diff (0.3.x and 1.x) compares only whether a
column is generated, not `ALWAYS` versus `BY DEFAULT`, so a copy that gets
that wrong is not reported. The entity does not declare
`IDX_activity_logs_instance_seq`, so a later `migration:generate` proposes
dropping it, as it already does for the other migration-only indexes on this
table; declare it on the host side (for example with
`@Index('IDX_activity_logs_instance_seq', { synchronize: false })`) or remove
that statement from the generated file.

**Logical replication subscribers.** Add `seq` on the subscriber as a plain
nullable `bigint` — no identity, no backfill — **before** the publisher runs
this migration (a missing column stops the apply worker); the publisher's
backfill `UPDATE`s replicate the values. When a subscriber is promoted, run
steps 3 to 5 of the migration there (`SET NOT NULL`, the identity `DO` block,
the unique index).

### Approval-instance list: field filters and sort (ADR 25, released in v0.21.0)

The GraphQL list queries take form-field conditions and sort keys. Available from `WorkflowEngineService.listApprovalInstances`, `countApprovalInstances` and `readApprovalInstancePageInfo` (the service takes the same options; `countApprovalInstances` ignores `sort`).

| GraphQL query | New arguments |
|---|---|
| `approvalInstances(...)` | `fieldFilters: [ApprovalInstanceFieldFilterInput!]`, `sort: [ApprovalInstanceSortInput!]` |
| `approvalInstancePageInfo(...)` | `fieldFilters`, `sort` (same types) |
| `approvalInstanceCount(...)` | `fieldFilters` only |

All new arguments are optional; existing calls are unaffected.

- **Input types (GraphQL names).** `ApprovalInstanceFieldFilterInput`: `fieldKey` (≤ 200 chars), `operator` (`ApprovalInstanceFieldFilterOperator`: `EQUALS`, `NOT_EQUALS`, `IN`, `RANGE`, `CONTAINS`), `values` (≤ 100 items, each ≤ 500 chars), `from`, `to` (≤ 500 chars). `ApprovalInstanceSortInput`: `field` (a filterable top-level fieldKey, or `submittedAt`, `updatedAt`, `completedAt`), `direction` (`ApprovalInstanceSortDirection`, default `DESC`). The TypeScript classes behind them are not exported from the package index; the service-level types are `ApprovalInstanceFieldFilter` and `ApprovalInstanceSort` from `@rytass/bpm-core-shared` (see that section).
- **Requires `templateId`.** Any `fieldFilters`, or a `sort` on a form field, without `templateId` is refused (`BadRequestException`). The three time sort keys work without it.
- **Limits.** At most 20 conditions and 5 sort keys (`BadRequestException` above that). A `fieldKey` that is not a filterable field of the template's current version is refused with one generic message, so the response does not reveal whether the field exists. An unsortable key gets the same treatment.
- **Current version only.** The filterable fields are those marked `filterable` in the template's current form version (`current_version_id`). Unmarking a field stops the API from accepting it; the stored values stay and re-marking makes it usable again.
- **Operators by type.** `textarea`: `CONTAINS`. `boolean`: `EQUALS`. `text`, `select`, `autocomplete`, `radio`, `checkbox`: `EQUALS`, `NOT_EQUALS`, `IN`, `CONTAINS`. `number`, `money`: `EQUALS`, `NOT_EQUALS`, `IN`, `RANGE`. `date`, `datetime`: `EQUALS`, `NOT_EQUALS`, `RANGE`. `member`, `org_unit`: `EQUALS`, `NOT_EQUALS`, `IN`.
- **Combining.** All conditions are ANDed. Several conditions on the same path are merged (a range given as two entries). For a multi-value field (checkbox, multiple select / autocomplete / member), `EQUALS` and `IN` match when any value matches; `NOT_EQUALS` matches when no value equals the given one. An instance with no value matches no condition, `NOT_EQUALS` included.
- **Values.** Numbers and money are decimal strings, dates are `YYYY-MM-DD`, datetimes ISO 8601. Values are compared as their canonical text (dates and datetimes compare as strings; no SQL date cast), so an impossible date such as `2026-02-30` never fails the query. A value in a non-canonical format counts as no value. `CONTAINS` is a case-insensitive substring match against the stored value and, for an option field, its display name: a data-source option's name from the instance's option snapshot (the name at submission time; a later rename does not change old results), a static option's name from the template's versions that hold instances. `%`, `_` and `\` in the text are escaped.
- **Table columns.** `<tableKey>.<columnKey>` matches an instance when any row matches. Several conditions on the same table must hold on the **same row**. Table columns cannot be sorted on; a host that needs an aggregate sort should store it in a top-level hidden field and sort on that.
- **Sorting.** Sort keys apply in order. Top-level filterable fields (not `textarea`) and the three time fields are allowed. `submittedAt` is `started_at` (first submission; a resubmit keeps it), `updatedAt` is `updated_at` (see the table below), `completedAt` is `completed_at` (NULL until completed). A stored value of the wrong type sorts as NULL.
- **NULL order.** PostgreSQL's default: ascending puts NULLs last, descending puts them first.
- **Tie-breaker.** `id` is always the final key, in the direction of the last sort key. With no `sort`, the order is `created_at DESC, id DESC`. Earlier versions had no tie-breaker, so pages could repeat or skip rows with equal `created_at`.
- **Visibility.** Field filters and sort apply after the caller's readable-instance filter. Instances the caller cannot read never take part in the match, so they cannot affect results or counts. `canReadAllWorkflows` sees all instances. In v1 a field is filterable for anyone who can read the instance, because the read model returns the whole `formData`. A field hidden by `display: HIDE` or the `hidden` flag is still filterable; neither is a confidentiality boundary.
- **Count and page info agree.** `approvalInstances`, `approvalInstancePageInfo` and `approvalInstanceCount` share one query builder, so their counts match. Paging stays `page` / `pageSize` (OFFSET).
- **Index.** EQUALS and IN on a top-level field compile to `form_data @> …` and use the GIN index of migration `ApprovalInstanceFormDataGin0000000031000`. Other conditions and sorts are evaluated row by row over the template's instances.
- **v1 performance scope.** Designed for up to 10,000 instances per template, with a target of p95 < 300 ms for a paged query with 2–3 conditions and a sort. **Not measured yet.** Larger hosts need a new design; the GraphQL and client API would not change.
- **Writes check the type.** A filterable field's value is type-checked on submit, resubmit, an approver's fill (`decideTask` with `formDataJson`) and `SET_FORM_FIELD`, and a value of the wrong type is refused with `BadRequestException` (400). Submit checks against the submitted version, the other three against the current version, as the list reads it. Values that are absent, `null`, or `""` for a number, money, date, datetime or boolean field count as "no value" and pass.
- **Publish and rollback check the history.** Publishing (including the compose path) and rolling back check every field the new current version marks `filterable`: the same path must have had the same type in every older version that holds instances, and existing instances must hold values of the right type. A failure is a `ConflictException` (409) listing each issue. The designer can run the same check in advance with the `filterableFieldIssues` query (see the template section).
- **Designer warnings are not blocking.** Saving a draft never fails because of filterable fields.

#### `updatedAt` sort semantics

`updatedAt` sorts on `approval_instances.updated_at`. The table lists which engine actions write that row. The classification was read from the save calls in `workflow-engine.service.ts` (`instanceRepository.save`, `manager.getRepository(ApprovalInstanceEntity).save`); it was not tested.

| Action | Bumps `updated_at` |
|---|---|
| Submit, resubmit | Yes |
| Return (including a return to the start), reject | Yes |
| Cancel, and SLA `TERMINATE_INSTANCE` expiry (`closeInstance`) | Yes |
| Instance completes | Yes |
| Approver fill: a decision whose `formDataJson` changes a value (no change, no write) | Yes |
| `SET_FORM_FIELD` service task | Yes |
| Non-final approval | No |
| Transfer, administrator reassignment | No |
| Ad-hoc countersign, pre-approval, directive cancel | No |
| Reminders, NOTIFY webhook and notification service tasks | No |

#### Migration `ApprovalInstanceFormDataGin0000000031000`

- Creates `IDX_approval_instances_form_data_gin` (`USING gin ("form_data" jsonb_path_ops)`) with `CREATE INDEX IF NOT EXISTS`, inside the migration transaction. Nothing else changes: no table, column or backfill. `down()` drops the index.
- The build takes a SHARE lock on `approval_instances`, which blocks writes to instances while it runs. It is not `CONCURRENTLY`: TypeORM's default `migrationsTransactionMode` (`all`) rejects a batch that contains a non-transactional migration.
- **Large hosts.** Build the index before upgrading, outside any transaction, with the same name. The migration then skips it (`IF NOT EXISTS`):

  ```sql
  CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_approval_instances_form_data_gin"
    ON "approval_instances" USING gin ("form_data" jsonb_path_ops);
  ```

#### Migration `ActivityLogAdvanceFailedIndex0000000033000`

- Creates the partial index `IDX_activity_logs_advance_failed` on `activity_logs ("instance_id", "seq") WHERE "event_type" = 'ADVANCE_FAILED'` with `CREATE INDEX IF NOT EXISTS`, inside the migration transaction. Nothing else changes: no table, column or backfill. `down()` drops the index.
- Serves the stuck list, which compares `event_type` with a literal so the planner can match the index's `WHERE` clause.
- The build takes a SHARE lock on `activity_logs`, which blocks every submit, decision and history write while it runs. It reads the whole table but indexes only the failure rows. Not `CONCURRENTLY`, for the reason given under migration 31000.
- **Large hosts.** Build the index before upgrading, outside any transaction, with the same name. The migration then skips it (`IF NOT EXISTS`):

  ```sql
  CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_activity_logs_advance_failed"
    ON "activity_logs" ("instance_id", "seq")
    WHERE "event_type" = 'ADVANCE_FAILED';
  ```

## `@rytass/bpm-core-nestjs-module/workflow-webhook`

NOTIFY webhook endpoints (ADR 18): the host-facing catalog, the designer query, the URL allowlist, the publish rules that need the catalog, and the delivery outbox.

| Category | Names |
|---|---|
| Registry | `BPMWorkflowWebhookRegistry`, `BPM_WORKFLOW_WEBHOOK_REGISTRY`, `EmptyBPMWorkflowWebhookRegistry`, `StaticBPMWorkflowWebhookRegistry`, `defaultWorkflowWebhookRegistryProvider` (prefers a `workflowWebhookRegistry` instance from `BPM_ROOT_OPTIONS`, else an empty catalog) |
| Endpoint contract | `BPMWorkflowWebhookEndpoint` (`descriptor` + `buildRequest`), `BPMWorkflowWebhookEndpointDescriptor` (P6 adds optional `disabled`), `BPMWorkflowWebhookParameter`, `BPMWorkflowWebhookRequest`, `BPMWorkflowWebhookEvent`, `readWorkflowWebhookEndpointKey` |
| Sources | `BPMWorkflowWebhookEndpointSource` (`get(key, version, manager?)`), `BPMWorkflowWebhookEndpointSourceKind` (`'REGISTRY' \| 'DATABASE'`), `BPMWorkflowWebhookEndpointEntry` |
| Service | `WorkflowWebhookService` (`hasEndpointSources` / `hasDatabaseSource` / `listEndpoints` / `getEndpoint(key, version, manager?)` (P6: an optional transaction manager so the engine's enqueue reuses its connection) / `listRegistryEndpoints` / `isEndpointUrlAllowedAtPublish` (P6: a database endpoint's current URL against the allowlist) / `readOptions`), `ListWorkflowWebhookEndpointsOptions`, `readRegistryDescriptorErrors` |
| Database source (P6) | `DatabaseWorkflowWebhookEndpointSource` (reads `workflow_webhook_endpoints` on every lookup, decrypts headers and the signing secret per attempt; a disabled row is returned flagged `disabled` and `deprecated`), `WorkflowWebhookEndpointEntity` / `WorkflowWebhookStoredParameter` (table `workflow_webhook_endpoints`), `WorkflowWebhookEndpointAuditEntity` / `WorkflowWebhookEndpointAuditActionEnum` (table `workflow_webhook_endpoint_audits`; field names only, never values) |
| Encryption (P6) | `WorkflowWebhookSecretCipher` (AES-256-GCM, envelope `v1:<base64(iv \| tag \| ciphertext)>`), `parseWorkflowWebhookSecretKey` (32 bytes as 64 hex or base64; anything else throws at boot) |
| Endpoint administration (P6) | `WorkflowWebhookEndpointAdminService` (`list` / `listAudits` / `create` / `update` / `setActive` / `rotateSecret` / `testSend`; validates key, version, parameters, headers, timeout and the URL against the allowlist, refuses a key a registered endpoint uses and a changed parameter contract, rate-limits test sends per endpoint and process), `CreateWorkflowWebhookEndpointData`, `UpdateWorkflowWebhookEndpointData`, `WorkflowWebhookEndpointHeaderData`, `WorkflowWebhookEndpointParameterData`, `readWorkflowWebhookHeaderNames`, `WORKFLOW_WEBHOOK_TEST_MIN_INTERVAL_MS` / `WORKFLOW_WEBHOOK_TEST_WINDOW_MS` / `WORKFLOW_WEBHOOK_TEST_MAX_PER_WINDOW` |
| Endpoint administration GraphQL (P6) | `WorkflowWebhookEndpointAdminResolver` (administrator-only: `workflowWebhookEndpointManagement`, `workflowWebhookManagedEndpoints`, `workflowWebhookEndpointAudits(endpointId)`, `createWorkflowWebhookEndpoint(input)`, `updateWorkflowWebhookEndpoint(input)`, `setWorkflowWebhookEndpointActive(id, active)`, `rotateWorkflowWebhookEndpointSecret(id, signingSecret)`, `testWorkflowWebhookEndpoint(id)`), inputs `CreateWorkflowWebhookEndpointInput` / `UpdateWorkflowWebhookEndpointInput` / `WorkflowWebhookEndpointHeaderInput` / `WorkflowWebhookEndpointParameterInput`, objects `WorkflowWebhookManagedEndpointObject` (header names and `hasSigningSecret` only), `WorkflowWebhookEndpointAuditObject`, `WorkflowWebhookEndpointTestResultObject`, `WorkflowWebhookEndpointManagementObject` |
| Options | `BPMRootWorkflowWebhookOptions`, `BPMResolvedWorkflowWebhookOptions`, `BPM_WORKFLOW_WEBHOOK_OPTIONS`, `DEFAULT_BPM_WORKFLOW_WEBHOOK_OPTIONS`, `resolveBPMWorkflowWebhookOptions`, `readDisabledWorkflowWebhookSourceReason`, `resolveAndReportWorkflowWebhookOptions` (resolves and logs why a requested `DATABASE` source was dropped; used by `WorkflowWebhookOptionsModule`) |
| Allowlist | `parseWorkflowWebhookUrlPattern`, `parseWorkflowWebhookUrlPatterns`, `isWorkflowWebhookUrlAllowed`, `isInternalHostname`, `ParsedWorkflowWebhookUrlPattern`, `WorkflowWebhookUrlPatternParseResult`, `WorkflowWebhookUrlScheme` |
| Publish lint | `lintWorkflowWebhookTargets`, `LintWorkflowWebhookTargetsInput` (P6 adds optional `isEndpointUrlAllowed`, reported as `WORKFLOW_WEBHOOK_URL_NOT_ALLOWED`; Phase 23 P5 adds optional `conditionService`, which lints `EXPRESSION` bindings as `NOTIFY_WEBHOOK_BINDING` — without it such a binding cannot be published) |
| Errors | `BPM_WORKFLOW_WEBHOOK_ERROR_CODES` (P6 adds `DATABASE_SOURCE_DISABLED`, `ENDPOINT_DISABLED`, `ENDPOINT_KEY_CONFLICT`, `ENDPOINT_INVALID`, `ENDPOINT_CONTRACT_CHANGED`, `TEST_RATE_LIMITED`), `BPMWorkflowWebhookErrorCode`, `BPMWorkflowWebhookException` |
| GraphQL | `WorkflowWebhookQueries` (`workflowWebhookEndpoints(includeDeprecated)`, designer-only), `WorkflowWebhookEndpointObject` (P6 adds `disabled`), `WorkflowWebhookParameterObject`, `WorkflowWebhookEndpointSourceEnum` (GraphQL enum `BPMWorkflowWebhookEndpointSource`), `WorkflowWebhookParameterTypeEnum` (GraphQL enum `BPMWorkflowWebhookParameterType`) |
| Delivery | `WorkflowWebhookDeliveryService` (`enqueueNotifyWebhooks` inside the engine transaction, `deliverDue` for the scheduler, `deliverByIds` after commit, `listInstanceDeliveries`, `retryFailedDelivery` (an attempted `FAILED` row → `PENDING` with `attemptCount` 0; a row that failed while being queued is refused, a `WEBHOOK_DELIVERY_RETRIED` activity log in the same transaction, then an immediate attempt after commit), `readEndpointLabel`, `sendTestEvent` (P6: one event through the normal checks without a delivery row), `readRetryDelay`, `readCurrentTime`), `WorkflowWebhookTestOutcome`, `WorkflowWebhookDeliverySubscriber` (TypeORM subscriber that releases queued ids on commit and drops them on rollback), `WorkflowWebhookDeliverySchedulerService`, `BPM_WORKFLOW_WEBHOOK_FETCH` / `WorkflowWebhookFetch` (HTTP client, defaults to global `fetch`) |
| Observability | `WorkflowWebhookDeliveryResolver` (administrator-only `workflowWebhookDeliveries(instanceId)` and `retryWorkflowWebhookDelivery(id)`), `WorkflowWebhookDeliveryObject` (GraphQL `BPMWorkflowWebhookDelivery`; no frozen event, parameters or token id) |
| Outbox record | `WorkflowWebhookDeliveryEntity` (table `workflow_webhook_deliveries`, not a GraphQL type), `WorkflowWebhookFrozenEvent`, `WorkflowWebhookDeliveryStatusEnum` (GraphQL enum `BPMWorkflowWebhookDeliveryStatus`), `WORKFLOW_WEBHOOK_DELIVERY_ERROR_CODES` (P6 adds `ENDPOINT_DISABLED` → `WEBHOOK_ENDPOINT_DISABLED`), `WorkflowWebhookDeliveryErrorCode` |
| Enqueue | `buildWorkflowWebhookDeliveryDrafts` (Phase 23 P5: optional `expressions` evaluator for `EXPRESSION` bindings; without one such a binding fails its delivery), `WorkflowWebhookEnqueueContext`, `WorkflowWebhookDeliveryDraft` |
| Delivery options | `BPMResolvedWorkflowWebhookDeliveryOptions`, `WORKFLOW_WEBHOOK_MAX_TIMEOUT_MS` (30 s cap on any single request) |
| Module | `WorkflowWebhookModule`, `WorkflowWebhookModuleOptions`, `WorkflowWebhookOptionsModule`, `WorkflowWebhookOptionsModuleAsyncOptions` |

The catalog carries **no URL, header or secret**, whichever source an endpoint came from: the browser only ever sees key, version, label, description, parameters and source. `buildRequest()` is called once per delivery attempt rather than at enqueue time, so a rotated credential reaches deliveries that are already queued.

Delivery never happens inside the engine transaction. `enqueueNotifyWebhooks` writes `PENDING` rows (or `FAILED` ones, with their terminal activity log, when the endpoint is gone, its lookup threw, or a parameter no longer fits); the subscriber kicks `deliverByIds` once that transaction commits, and the scheduler (on by default whenever an endpoint is registered; `workflowWebhookDeliverySchedulerEnabled` overrides) retries the rest. Each attempt calls `buildRequest()`, refuses non-http(s) URLs and — for `DATABASE` endpoints, or all endpoints under `workflowWebhookEnforceAllowlistForRegistry` — URLs outside the allowlist, refuses a URL carrying credentials, a method other than `POST`/`PUT`/`PATCH` and a `buildRequest()` result without a string `url`, then sends with `redirect: 'manual'` and a timeout. Each row is re-stamped as its own attempt starts and written back only while that stamp still matches, so a row another worker reclaimed is never sent twice by this one nor overwritten by its late result. `2xx` is `SENT`; `408`/`429`/`5xx`, timeouts, network errors, a throwing `buildRequest()` and a throwing endpoint lookup retry with `base·2^(n−1)` backoff (±20 % jitter, never above the cap); other `4xx`, `3xx`, a missing endpoint and a refused URL fail at once. Rows are claimed at most five at a time and attempted together, the next five only once those finish, so a claimed row is always a row in flight and one receiver running into its timeout delays at most the other four in its group. Error details keep a host error's kind and a network error's system code, never a message that could quote the URL or a secret; at most 500 characters of a failing response body are kept, read from a 4 KB prefix, and NUL is stripped from every stored detail. An unexpected error inside BPM is recorded as `WEBHOOK_INTERNAL_ERROR` and retried. BPM sets `x-bpm-delivery-id`, `x-bpm-event` and, with a `signingSecret`, `x-bpm-timestamp` (the time of sending) and `x-bpm-signature-sha256 = HMAC-SHA256(secret, "<timestamp>.<body>")`; a host header cannot override any `x-bpm-*` header. Only the terminal outcome reaches the activity log (`SERVICE_TASK_EXECUTED` / `SERVICE_TASK_FAILED` with `action: 'NOTIFY_WEBHOOK'`, the endpoint key, version and label), and never the URL or response body. An administrator's retry adds `WEBHOOK_DELIVERY_RETRIED` (`ActivityLogEventTypeEnum`), carrying the acting member and the previous error code.

`workflowWebhookTargetSources` defaults to `['REGISTRY']`. `'DATABASE'` (P6) is dropped from the resolved list unless both `workflowWebhookAllowedUrlPatterns` and `workflowWebhookSecretEncryptionKey` are set; the module logs a warning naming whichever is missing (`resolveAndReportWorkflowWebhookOptions`). An invalid URL pattern throws while options resolve, so it fails the boot rather than silently allowing or denying everything.

## `@rytass/bpm-core-nestjs-module` — expression functions (root export)

Expression function registry (ADR 22 §3.5, docs/24 §2.6) — released in v0.20.0. No subpath yet.

| Name | Kind | Purpose |
|---|---|---|
| `BPMExpressionFunction` | interface | A descriptor without `builtIn`, plus a synchronous `handler(...args)` that only sees deep-frozen copies of its arguments |
| `BPMExpressionFunctionRegistry` | interface | `get(name)` (the function or `null`), `list()` (descriptors, built-ins first), `assertPublishable(names)` (the names that are not available, first-seen order, no duplicates) |
| `BPM_EXPRESSION_FUNCTIONS` | token | Host-provided functions as a list; unset means none. Supplied through `BPMRootModule`'s `expressionFunctionsProvider` |
| `BPM_EXPRESSION_FUNCTION_REGISTRY` | token | The resolved registry the core injects (global) |
| `StaticBPMExpressionFunctionRegistry` | class | `new (hostFunctions?)`: the nine built-ins plus the host functions, validated in the constructor. Lookups are by own name only (`constructor`, `toString` are never found) |
| `EmptyBPMExpressionFunctionRegistry` | class | The nine built-ins only |
| `BUILT_IN_EXPRESSION_FUNCTION_REGISTRY` | const | Shared built-ins-only registry; evaluation falls back to it wherever no registry was handed in |
| `validateExpressionFunctions` | function | `(functions) => readonly BPMExpressionFunction[]`: frozen copies, or a plain `Error` naming the function and the reason — name not matching `BPM_EXPRESSION_FUNCTION_NAME_PATTERN`, a built-in name, a name registered twice, a name starting with `true`, `false` or `null` (cel-js 0.8.2's lexer reads that prefix as a keyword, so cel-legacy could never call it), an `async` / generator handler (read from the prototype chain, so an own `Symbol.toStringTag` cannot hide it; the tag is still checked for a handler from another realm), a missing label, description or parameter list, an unsupported parameter or return type, a duplicated parameter name |
| `BPM_EXPRESSION_VALUE_TYPES` | const | The eight declarable value types (`bool`, `double`, `dyn`, `int`, `list`, `map`, `null`, `string`) |
| `BPM_BUILT_IN_EXPRESSION_FUNCTIONS` | const | The nine built-ins as `BPMExpressionFunction`s (see below) |
| `ExpressionFunctionModule` / `ExpressionFunctionModuleOptions` | Module / interface | Global module publishing `BPM_EXPRESSION_FUNCTION_REGISTRY`; `forRoot({ imports?, functionsProvider? })`. Wired for you by `BPMRootModule` |
| `expressionFunctionRegistryProvider` | Provider | Builds the registry from `BPMRootRuntimeOptions.expressionFunctions` followed by the `BPM_EXPRESSION_FUNCTIONS` list (both optional). Validation runs here, so an invalid function fails the boot under `forRoot` and `forRootAsync` alike; a name in both sources is a boot error. With no host function it returns `BUILT_IN_EXPRESSION_FUNCTION_REGISTRY` itself |

`BPMRootModule` takes host functions as the runtime option `expressionFunctions` (a list) and/or the wiring option `expressionFunctionsProvider` (a provider for `BPM_EXPRESSION_FUNCTIONS`). Unlike the other runtime/provider twins the two are **combined**, runtime list first. With neither, only the built-ins exist.

**Built-ins** (names reserved, no version suffix, available in both dialects): `abs`, `ceil`, `floor`, `round` (one number → `double`; `round` rounds halves away from zero, `round(-2.5)` is `-3`), `min`, `max` (exactly two numbers → `double`), `lower`, `upper` (locale independent), `trim` (one string → `string`). Numeric results are `double` in both dialects and never `-0`. In cel-v2 every function is a global call; the global `trim(s)` sits beside cel-v2's own `s.trim()` method, and no built-in shadows a cel-v2 global function (pinned by a real-engine test).

**Runtime rules** (both dialects, `condition/expression-function-invocation.ts`):

- Arguments are copied through the result walker into fresh deep-frozen JSON values (cel-v2 `int`s become numbers), so a handler never reaches `formData`; a strict-mode write throws `TypeError`, which fails the call. An argument that does not match its declared type, is not JSON, or is beyond the 64 KiB result limits is `EXPRESSION_TYPE_ERROR`, as is the wrong number of arguments.
- A handler that throws (anything, including an `ExpressionRuntimeError`), returns a thenable, or returns a value that is not JSON or not its `returnType` is `EXPRESSION_FUNCTION_FAILED`. Only `function=<name> code=EXPRESSION_FUNCTION_FAILED reason=<threw|thenable|invalid-result|return-type>` is logged, never the handler's message. A native promise gets a rejection handler through the intrinsic `Promise.prototype.then`, so it never becomes an unhandled rejection; a foreign thenable is never adopted and its `then` is never called, so no handler code runs after the evaluation, outside the budget.
- A failure is never absorbed: cel-v2's `||`, `&&` and `exists` absorb errors per CEL, but an evaluation in which any function failed is failed afterwards. A call cel-v2 short-circuits past is not run and does not fail.
- Handler time is part of the evaluation, so it is charged to the expression budget and a handler that does not finish is interrupted (`EXPRESSION_BUDGET_EXCEEDED`).
- A host-shaped name (`…_vN`) or built-in name the registry does not have — a function withdrawn after publishing — fails the evaluation with `EXPRESSION_FUNCTION_FAILED` before the engine runs, wherever the call sits. Any other unknown name keeps the engine's own error (`EXPRESSION_TYPE_ERROR`); the publish lint refuses it first. The publish lint and the rollback check use the same rule: only `…_vN` names and the nine built-ins are put to `assertPublishable`, never the engine's own functions (`size`, `int`, `matches`, …).
- cel-v2 signatures declare `int` / `double` parameters as `dyn` (so `f_v1(1000)` and `f_v1(form.qty)` both reach the handler, which then checks the number); every other parameter type is enforced by the engine. A declared `int` result is handed to cel-v2 as a `bigint`.

`ConditionService` injects `BPM_EXPRESSION_FUNCTION_REGISTRY` optionally and evaluates and lints with it (both dialects call its functions; the cel-v2 lint parses and type-checks in its environment, so host functions are type-checked). `new ConditionService()` still works and has the built-ins only. The registry is host code and the lint isolates it: a `get`, `list` or `assertPublishable` that throws or answers out of shape refuses the names asked about with `EXPR_FUNCTION_NOT_REGISTERED` (a registry whose `list` cannot be read refuses every cel-v2 expression), and only `code=EXPR_FUNCTION_NOT_REGISTERED reason=<fixed word>` is logged — never the registry's message.

## `@rytass/bpm-core-nestjs-module/condition`

| Name | Purpose |
|---|---|
| `ConditionService` | Condition-expression evaluation engine. `new ConditionService(functionRegistry?)`: Nest injects `BPM_EXPRESSION_FUNCTION_REGISTRY` (optional); without one only the nine built-ins exist. `prepareEngine(dialect?)` loads that dialect's engine (default `cel-legacy`) and builds the registry's function environment ahead of first use, outside any budget. `evaluateBoolean` / `evaluateValue` take an optional trailing `ExpressionCallOptions`; `lintExpression` / `lintExpressions` options take an optional `dialect`, whose parser decides syntax. A dialect it does not know is refused as `EXPRESSION_SYNTAX_ERROR` by all of them (lint returns `<label>: EXPRESSION_SYNTAX_ERROR`), never replaced by `cel-legacy`. Under `cel-v2` the lint walks the AST (Phase 23 P2) and returns the ERROR findings as `<label>: EXPR_*` lines (`formatExpressionLintIssue`), a blank or over-long expression included (`EXPR_PARSE_FAILED` / `EXPR_COMPLEXITY_EXCEEDED`, as in `lintExpressionIssues`); `cel-legacy` lines are unchanged. `lintExpressionIssues(expression, label, options?)` returns every finding, warnings included, as `ExpressionLintIssue[]` (released in v0.20.0). Phase 23 P4, released in v0.20.0: implements `OnApplicationBootstrap` and warms both engines at boot (`warmUp(): ExpressionWarmUpResult` — prepare, lint and evaluate one expression per dialect; elapsed ms per dialect, `null` and the log `code=EXPRESSION_WARM_UP_FAILED dialect=<d>` when one fails, never blocking boot; when at least one dialect warmed, `onApplicationBootstrap` also logs one `log`-level line `code=EXPRESSION_WARM_UP_DONE cel-legacy=<ms>ms cel-v2=<ms>ms`, a failed dialect reading `failed`; `warmUp()` itself stays silent). Released in v0.20.0: the cel-v2 lint also compares each registry function argument's checked type with the declared parameter (numbers are `dyn` in the engine signature), so `demo_costBand_v1(form.title)` against a text field is `EXPR_FIELD_TYPE_MISMATCH title`; an argument the check types as `dyn` is left to evaluation |
| `ConditionLintOptions` | Interface (newly exported, released in v0.20.0): the lint options — `dialect`, `maxExpressionLength`, `allowedRootIdentifiers`, `usagePoint` (an `ExpressionUsagePoint`, whose roots apply when no whitelist is given; a value that is not a use point allows no root and, under `cel-v2`, no host function), `formSchema`, `targetField` and `functionRegistry` (`Pick<BPMExpressionFunctionRegistry, 'assertPublishable' \| 'get'>`; absent or `null` means the registry `ConditionService` was given, which is the nine built-ins when it has none) |
| `ExpressionCallOptions` | Interface: optional `allowedRootIdentifiers` (root whitelist for the use point; when given, only those roots of the context reach the engine), `budget` (an `ExpressionBudget` to share) and `dialect` (the definition's or rule's `ExpressionDialect`; absent means `cel-legacy`) |
| `ExpressionDialect` | Type: `'cel-legacy' \| 'cel-v2'` (same as the shared `WorkflowExpressionDialect`) |
| `EXPRESSION_DIALECTS` / `DEFAULT_EXPRESSION_DIALECT` | Const: both dialects; the default `cel-legacy`, which a missing dialect always means |
| `isExpressionDialect` | Function: type guard for `ExpressionDialect` |
| `readExpressionDialect` / `readWorkflowExpressionDialect` | Function `(value, label)` / `(definition)`: the dialect a stored value names; `undefined` / `null` is `cel-legacy`, any other unknown value throws `ExpressionRuntimeError` `EXPRESSION_SYNTAX_ERROR` |
| `ExpressionRuntimeError` | Class. The only error an expression raises to a caller; extends `BadRequestException` (HTTP 400). Its message is `label: CODE` (plus an optional fixed detail), never engine text or context values |
| `EXPRESSION_ERROR_CODES` | Const array of the six ADR 22 §3.2 codes |
| `toExpressionRuntimeError` | Function `(error, label, expression?) => ExpressionRuntimeError`. Maps anything an evaluation threw to one of the six codes; an unrecognised message becomes `EXPRESSION_TYPE_ERROR` and none of its text is kept. `keyName` is set only when `expression` is given and writes that name as an identifier outside string literals (a computed index such as `form.a[form.b]` reports a context value, which is dropped) |
| `ExpressionErrorCode` | Type: union of `EXPRESSION_ERROR_CODES` |
| `ExpressionBudget` | Type (`export type`): the time ledger an operation shares across its expressions. `nextTimeoutMs()` is whole milliseconds; `record()` charges elapsed time |
| `ExpressionBudgetOptions` | Type (`export type`): `perExpressionMs` (default 100) and `cumulativeMs` (default 250) |
| `ConditionModule` | Module wrapper |

> `cel-js` is loaded on first parse, not at module import. Importing anything
> from the package root therefore no longer drags the ESM-only `cel-js` (and
> its `chevrotain` exports map, which `jest-resolve` cannot follow) into a
> host's jest run — consumer suites need no `moduleNameMapper` stub.
>
> `cel-v2` (`@marcbachmann/cel-js` 8, a new runtime dependency) is loaded the
> same way, on the first cel-v2 parse, so a host that never uses the dialect
> never resolves it. Its environment treats undeclared roots as `dyn`, allows
> mixed-type list and map literals, limits expressions to 200 AST nodes and
> depth 32 at parse time, and registers mixed `int`/`double` `+ - * / %` (both
> orders, a zero divisor is `EXPRESSION_TYPE_ERROR`) and exact `int == double`.
> Integer results come back as `number` (outside the safe range:
> `EXPRESSION_INVALID_RESULT`). The differences from `cel-legacy` are listed in
> `docs/23-expression-functions-phases.md` §P1.

## `@rytass/bpm-core-nestjs-module/delegation`

| Category | Names |
|---|---|
| Entity | `DelegationRuleEntity` (`priority`: higher wins among a principal's matching active rules, ties go to the rule created first — the same direction as manager rules; `scopeConditionDialect`: the `ExpressionDialect` `scopeConditionCel` is linted and evaluated with, `cel-legacy` for every rule stored before migration `DelegationScopeConditionDialect0000000030000`; saving a rule lints it at the `DELEGATION_CONDITION` use point, so a `cel-v2` condition must be boolean and may call the registry's host functions) |
| DTOs | `CreateDelegationRuleInput` (optional `scopeConditionDialect`, default `cel-legacy`), `UpdateDelegationRuleInput` (no dialect: an update keeps the rule's) |
| Enums | `DelegationRuleStatusEnum`, `DelegationScopeTypeEnum` |
| Service | `DelegationService` (`resolveAssignee` for one member, `resolveAssignees` for a whole node — the first hop of every chain shares one host `resolveInactive` call, which covers only rules in scope; a rule whose agent is deactivated is skipped, and when the host directory fails or has not answered within 5 seconds the dispatch is refused with a `ServiceUnavailableException` naming the `resolveInactive` lookup) |
| Module | `DelegationModule` |

## `@rytass/bpm-core-nestjs-module/ai-conversation`

Root export (`export * from './lib/ai-conversation'`); no subpath.

| Category | Names |
|---|---|
| Entity | `BPMAiConversationEntity` (GraphQL `BPMAiConversation`, table `bpm_ai_conversations`; index `IDX_bpm_ai_conversations_template_member` on `template_id, member_id`; FK to `approval_templates` on delete cascade) |
| Service | `BPMAiConversationService` (`list`, `read`, `save`, `rename`, `delete`; every call is scoped to the member id, a foreign id is `NotFoundException`; `save` rejects `messagesJson` that is not JSON or over 2 MiB and a create for an unknown template), `BPM_AI_CONVERSATION_MAX_MESSAGES_BYTES`, `BPM_AI_CONVERSATION_MAX_TITLE_LENGTH`, `SaveBPMAiConversationParams` |
| Resolvers | `BPMAiConversationQueries` (`bpmAiConversations`, `bpmAiConversation`), `BPMAiConversationMutations` (`saveBPMAiConversation`, `renameBPMAiConversation`, `deleteBPMAiConversation`); all `@BPMAuthenticated()` |
| Module | `BPMAiConversationModule` (imported by `BPMRootModule`) |

### Reusable comments — `comment-phrase/`

First released in `v0.35.0`.

| Kind | Exports |
| --- | --- |
| Entity | `CommentPhraseEntity` (GraphQL `CommentPhrase`: `id`, `phrase`, `createdAt`; table `member_comment_phrases`) |
| Service | `CommentPhraseService` (`listPhrases`, `addPhrase`, `deletePhrase`; every call is scoped to the member id) |
| Module | `CommentPhraseModule` (imported by `BPMRootModule`) |
| GraphQL | `commentPhrasesEnabled`; the rest answer 403 while `BPMRootRuntimeOptions.commentPhrasesEnabled` is off (the default): `myCommentPhrases`, `addCommentPhrase(phrase)`, `deleteCommentPhrase(id)`: `false` when the member keeps no such phrase |

## `@rytass/bpm-core-nestjs-module/calendar`

Business-day SLA scheduling. BPMCore ships **no** national holiday data — hosts that need real working-day semantics register their own calendar.

| Category | Names |
|---|---|
| Service | `BPMSlaScheduleService` (`resolveTaskSlaDueAt({ node, now })`) |
| Contract | `BPMBusinessCalendar` (`timeZone` + `isBusinessDay(localDate)`) |
| Token | `BPM_BUSINESS_CALENDAR` (host injects the calendar source) |
| Default | `BPMWeekdayBusinessCalendar`, `defaultBusinessCalendarProvider` — prefers a `businessCalendar` instance from `BPM_ROOT_OPTIONS`, else Mon–Fri with no holidays. Supplying the instance instead of `businessCalendarProvider` also sidesteps the DI cycle described below, because the host's own factory builds it |
| Module | `CalendarModule`, `CalendarModuleOptions` (global; wired by `BPMRootModule`). Options now extend `Pick<ModuleMetadata, 'imports'>`, and `BPMRootModule` threads its own `imports` through, so a `useClass` / `useFactory` `businessCalendarProvider` can depend on host repositories or config services without a host-side `@Global()` module |

`SlaConfig.calendar: 'BUSINESS_DAY'` advances only the duration's **day** component across business days; an hour/minute component is added afterwards as plain elapsed time (the template linter warns when both are combined). Omitting `calendar` keeps the pre-0.7.0 elapsed-time behaviour.

**The calendar provider must not depend on BPM.** Because `BPMRootModule`
forwards its `imports` into `CalendarModule`, it is easy for a
`businessCalendarProvider` to reach a host service that itself depends on
`TemplateService` or another BPM provider. Nest cannot resolve the resulting
cycle **and does not report one**: the application simply never finishes
bootstrapping. There is no exception, nothing for `bootstrap().catch()` to
catch, no stack trace, and the process exits with code `0`; the last log line
is usually an unrelated `pg` deprecation warning. Confirming it means attaching
`async_hooks` and dumping promises still pending at `beforeExit`, where the
stacks point at `@nestjs/core/helpers/barrier.js`.

Keep the calendar's dependency chain to host-owned services that never reach
back into BPM. A calendar that needs BPM data should read it from its own
narrow, read-only service rather than from a BPM provider.

## `@rytass/bpm-core-nestjs-module/notification`

| Category | Names |
|---|---|
| Services | `NotificationService`, `NotificationDeliveryService` |
| Entities | `NotificationEntity`, `NotificationPreferenceEntity` — hosts needing cross-recipient reads (delivery statistics, audit) can now get the repository type-safely instead of looking it up by entity-name string |
| GraphQL (designer-only) | `enabledSlaTimeoutActions: [BPMSlaTimeoutAction!]!` — the SLA timeout actions switched on in this API process; an SLA scan in another process follows its own options. `REMIND` is always listed, because the overdue notice goes out before the timeout action runs. The resolver class is not exported |
| Objects | `NotificationSummaryObject` (GraphQL `NotificationSummary`: `unreadCount`, `latestUpdatedAt`) |
| Const | `MARK_NOTIFICATIONS_READ_LIMIT` (`500`, the most distinct ids one `markNotificationsRead` call accepts) |
| Token | `BPM_NOTIFICATION_DISPATCHER` (interface `BPMNotificationDispatcher`; host injects email/webhook adapter; optional `dispatchDigest(notifications, options)` for combined daily-digest sends) |
| Token | `BPM_NOTIFICATION_OBSERVER` + `BPMNotificationObserver` / `BPMNotificationsCreatedEvent` (host observes rows as they are created, every channel) |
| DTOs | `UpdateNotificationPreferenceInput` |
| Options | `BPMRootNotificationOptions`, `BPMResolvedNotificationOptions`, `DEFAULT_BPM_NOTIFICATION_OPTIONS`, `BPM_NOTIFICATION_OPTIONS`, `resolveBPMNotificationOptions()`, `NotificationOptionsModule`, `NotificationOptionsModuleAsyncOptions`, `NotificationFeatureToggle`, `NotificationTemplateEngine` |
| Enums | `NotificationChannelEnum`, `NotificationDigestModeEnum`, `NotificationResolutionEnum`, `NotificationStatusEnum`, `NotificationTypeEnum` |
| Schedule | `isWithinQuietHours`, `resolveQuietHoursEnd`, `resolveEmailReleaseAt`, `normalizeDigestHour`, `DEFAULT_EMAIL_DIGEST_HOUR`, `DEFAULT_QUIET_HOURS_TIME_ZONE`, `NotificationQuietHours`, `EmailReleaseOptions` (pure functions behind quiet-hours / digest scheduling) |
| Const | `SLA_ESCALATION_DELEGATION_REASON` (delegation-chain marker that makes SLA `ESCALATE` idempotent) |
| Module | `NotificationModule` |

**Realtime hook.** `BPM_NOTIFICATION_OBSERVER` fires after
`createNotifications` persists a batch, for **every** channel — including
`IN_APP`, which `BPM_NOTIFICATION_DISPATCHER` never sees because in-app
notifications have no delivery step. It exists so a host can drive SSE /
WebSocket push off the same rows BPM writes, instead of polling the table or
putting a trigger on it.

The observer receives the whole batch in one call, along with `type`,
`instanceId` and `taskId` lifted to the event so a host can route without
unpacking a row. A batch is always for **one recipient** — several rows mean
several channels, not several people, so a node assigned to three approvers
produces three events. It also receives the `EntityManager` when the rows were
written inside a caller-supplied transaction — in that case they are **not committed yet**, and a
host should defer its push until that transaction commits. The manager is absent
when BPM owned the write, meaning the rows are already durable. Observer
failures are logged and swallowed: a host's realtime push must never roll back
the approval that produced the notification.

**Recording vs announcing.** A member preference decides whether a
notification is *announced*; it no longer decides whether it is *recorded*.
`inAppEnabled: false` used to filter the channel out **before** the insert, so
silencing notifications for an afternoon destroyed every notification raised
in it — turning the preference back on recovered nothing. In-app rows are now
always written and carry `NotificationEntity.silenced`, set when the recipient
turned in-app off or the notification arrived inside their quiet hours. Hosts
driving a realtime channel should skip the toast or push for a silenced row and
still place it in the list. The bell badge counts silenced rows: they are
unread notifications, and a badge that ignored them would leave the member
opening an app full of entries that never announced themselves.

Dropping in-app rows entirely is still possible, but only as a wiring
decision: `notificationInAppEnabled: false` means "run BPM without notification
centre data" and is not something a member can trip. Email and webhook rows are
unchanged — they have no BPM-side record to lose, so `emailEnabled: false`
still means no row.

**Quiet hours and digests are enforced.** `quietHoursStart` / `quietHoursEnd`
and `emailDigestMode` were persisted and validated but read by nothing before
this. They now behave as their names claim:

- an email raised inside quiet hours has `nextRetryAt` set to the instant the
  window closes, so the existing delivery scan releases it afterwards — quiet
  hours **delay** a notification, never drop it;
- a recipient on `emailDigestMode: DAILY` has their email held until the next
  digest hour, and the delivery scan then sends **one** message covering every
  notification waiting for them (a lone notification is sent on its own rather
  than as a digest of one);
- an in-app notification arriving inside quiet hours is recorded with
  `silenced: true`.

Two options configure this. `notificationQuietHoursTimeZone` is the zone the
bare `HH:mm` preferences are read in. When it is omitted BPM reads the zone off
the registered `BPM_BUSINESS_CALENDAR` — the host's own calendar when it
supplied one, otherwise the built-in weekday calendar built from
`notificationSlaBusinessCalendarTimeZone` — and only falls back to `UTC` when
neither answers. Deferring to the calendar rather than to the flattened option
matters: a host that registers its own calendar never sets
`notificationSlaBusinessCalendarTimeZone` (BPM ignores it in that case), so
resolving the zone at wiring time would silently read a Taiwan
`20:00–08:00` window in UTC and silence the whole working afternoon.
`notificationEmailDigestHour` (default `9`) is the local hour a `DAILY`
recipient's held email is flushed. A window whose start equals its end counts
as *no* quiet hours rather than as all day.

Note that a held email needs something to release it: with
`notificationDeliverySchedulerEnabled: false` (the default) nothing scans for
due deliveries, so a host that enforces quiet hours should either enable the
scheduler in a worker process or call
`NotificationDeliveryService.deliverPendingNotifications` itself. Digest
merging is BPM's built-in SMTP behaviour; a host with its own
`BPM_NOTIFICATION_DISPATCHER` gets the hold either way and gets merging only if
it implements the optional `dispatchDigest`.

**Dispatch timeout.** Delivery claims a row into `DELIVERY_IN_PROGRESS` before
dispatching, and only the success and failure paths write back. A dispatch that
never settles would therefore park the row permanently, with `attemptCount` at
`0` and `deliveryError` empty — the one failure mode a host cannot see from the
table. `notificationDeliveryDispatchTimeoutMs` (default `30000`) bounds the
whole dispatch, host `BPM_NOTIFICATION_DISPATCHER`, member resolution and the
SMTP/webhook call included; exceeding it is recorded as an ordinary failed
attempt with `DELIVERY_TIMEOUT_<ms>MS` and retried on the normal schedule. Set
it to `0` to wait indefinitely.

**Archiving.** `NotificationEntity.archivedAt` separates *cleared from my list*
from *read* and from *deleted* — the row survives for statistics and audit.
`NotificationService` adds `archiveNotifications({ ids, memberId })` /
`unarchiveNotifications({ ids, memberId })` (both scoped to
`recipientMemberId`, so one member cannot archive another's notifications, and
both idempotent — re-archiving an archived row affects 0 rows).
`listNotifications` / `countNotifications` take `includeArchived?: boolean`,
defaulting to `false`, so existing callers are unaffected.
`countUnreadNotifications` **excludes** archived rows: otherwise the bell keeps
its badge after archiving and the action would be pointless. Archived and read
are independent dimensions — the archive filter is `archivedAt IS NULL`, not a
`status` value. GraphQL exposes `archiveNotifications(ids)` /
`unarchiveNotifications(ids)` mutations (member taken from
`@BPMCurrentMemberId()`, never a client argument) and an `includeArchived`
argument on the `notifications` / `notificationCount` queries.

**Paging, change detection and batch read (since `v0.17.2`).** For hosts that
keep their own copy of a member's notifications (an SSE feed, a notification
centre) and must page and resync it cheaply:

- **Total order.** `listNotifications` orders by `createdAt DESC, id DESC`.
  Rows created in the same instant no longer swap places across offset pages.
- **Keyset paging.** `listNotifications({ beforeId })` returns the rows that
  sort after that notification — pass the last `id` of the previous page.
  The comparison runs in SQL against the cursor row's stored timestamp
  (microseconds; a JavaScript `Date` keeps only milliseconds), so it does not
  skip or repeat rows while new ones arrive. It refuses `page > 1`
  (`BadRequestException`), and a `beforeId` that is not one of the member's
  in-app notifications is a `NotFoundException`. GraphQL: `notifications(beforeId:)`.
- **`NotificationEntity.updatedAt`** — when any column of the row last
  changed: read, archived, unarchived, resolved, superseded, delivered. A
  database trigger stamps it (migration `NotificationUpdatedAt0000000028000`),
  only when a column actually changed, at millisecond precision so a watermark
  taken from it compares cleanly. BPM never writes it, so every update path —
  raw SQL included — advances it.
- **`changedSince`.** `listNotifications({ changedSince })` returns only rows
  whose `updatedAt` is later than the given time, and **ignores**
  `includeRead` / `includeArchived` — a row that was just read or archived is
  exactly the change a syncing host must see; read `status` / `archivedAt` on
  the returned rows. Combine with `beforeId` to page a large change set.
  `updatedAt` is stamped when the writing statement runs, which can precede
  its commit (a long approval transaction), so poll with a watermark a few
  seconds before the latest `updatedAt` already seen and de-duplicate by `id`.
  GraphQL: `notifications(changedSince:)`.
- **`readNotificationSummary(recipientMemberId)`** →
  `NotificationSummaryObject { unreadCount, latestUpdatedAt }`. `unreadCount`
  equals `countUnreadNotifications`; `latestUpdatedAt` is the latest
  `updatedAt` over all of the member's in-app rows, read and archived included,
  or `null` when there are none. One indexed `MAX` plus the badge count: poll
  it and re-read the list only when a value moved. GraphQL:
  `notificationSummary` (signed-in member).
- **`markNotificationsRead({ ids, readerMemberId })`** → the ids that
  actually changed, in the order given. One atomic `UPDATE … RETURNING id`
  scoped to `recipientMemberId = readerMemberId`, `channel = IN_APP` and
  `status <> READ`: ids that are blank, malformed, unknown, another member's,
  not in-app (an email row's status is its delivery state) or already read are
  skipped and absent from the result, so its length is the number of
  notifications this call turned read. More than
  `MARK_NOTIFICATIONS_READ_LIMIT` (500) distinct ids is a
  `BadRequestException`. GraphQL: `markNotificationsRead(ids): [String!]!`
  (member taken from `@BPMCurrentMemberId()`).
- `markNotificationRead` now re-reads the row after saving, so the returned
  entity carries the new `updatedAt`.

**Deploy order.** `NotificationEntity` now selects `updated_at` on every read
and returns it from every insert, so run `NotificationUpdatedAt0000000028000`
**before** deploying this version: without the column, every notification
query fails, and so does any approval transaction that creates a notification.
Deploy the API before a client or `bpm-core-react` build of this version —
their notification query asks for `updatedAt`.

**Hosts that generate their own migrations.** A host that does not run
`BPM_CORE_MIGRATIONS` and instead lets TypeORM `migration:generate` diff the
entities gets only the column: generate cannot produce the backfill, the
`bpm_notifications_touch_updated_at` function or the `BEFORE UPDATE` trigger.
Without the trigger `updatedAt` never moves after insert, so `changedSince`
and `latestUpdatedAt` silently stop reporting reads, archives and
resolutions — nothing errors. Hand-write that part, following
`NotificationUpdatedAt0000000028000` statement for statement, and check it by
updating a row and reading `updated_at` back.

The summary shares `changedSince`'s commit-lag blind spot, and adds one of its
own: archiving an already-read row leaves `unreadCount` unchanged, and a
lagging commit can leave `latestUpdatedAt` unchanged too. Treat the summary as
a cheap trigger, and keep an occasional `changedSince` poll with the overlap
window as the backstop.

## `@rytass/bpm-core-nestjs-module/attachment`

| Category | Names |
|---|---|
| Service | `AttachmentService` (adds `supplementInstanceAttachment(input, memberId)`; `bindFormDataAttachmentsToInstance` / `releaseUnreferencedFormAttachments` take optional `fieldKeys`, the bind also `uploaderMemberIds` and `taskId`; released in v0.33.0: `listAttachments` and `createSignedUrl` take an optional `scope` (`WorkflowReadScope`), and with `includeTemplateViewerGrants` on it a template viewer grant opens the case's attachments as well as participation, a read-policy failure on a granted case being a 503; upload binding never counts grants), `AttachmentSupplementEligibilityService` (`readPolicy(templateId)`, `evaluate(instance, memberId)` → `SupplementEligibility`, `holdsSupplementPosition(instance, memberId)`, `listSupplementPositionInstanceIds(instances, memberId)` (not yet released: the same for several cases, as the set of their ids, in at most three queries); exported by `AttachmentModule`), `SUPPLEMENTABLE_INSTANCE_STATES` |
| Provider | `attachmentStorageProvider` (default: prefers an `attachmentStorage` instance from `BPM_ROOT_OPTIONS`, else `@rytass/storages-adapter-local` under `.storage/attachments`; a host with S3 or another adapter supplies its own through this provider or that runtime value) |
| Token | `ATTACHMENT_STORAGE` |
| DTOs | `UploadAttachmentInput`, `SupplementInstanceAttachmentInput` (`instanceId`, `filename`, `mimeType`, `sizeBytes`, `contentBase64`, `checksumSha256?`, `note?` at most `SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH` = 2000) |
| Enum | `AttachmentSourceEnum` (GraphQL `AttachmentSource`: `FORM`, `SUPPLEMENT`); `AttachmentEntity` gains `source` and `note` |
| Types | `SupplementEligibility` (`'ALLOWED' \| 'STATE_NOT_SUPPLEMENTABLE' \| 'FORBIDDEN'`) |
| Resolvers | `AttachmentMutations` adds `supplementInstanceAttachment(input): Attachment!` (`@BPMAuthenticated()`; 403 when the template policy does not name the caller, 409 when the case is not `APPROVED` / `REJECTED`, 404 for an unknown case); `ApprovalInstanceAttachmentFields` adds `ApprovalInstance.viewerCanSupplementAttachments: Boolean!`. A member who qualifies only through `positionIds` can read the closed case and its attachments |
| Options | `AttachmentModuleOptions`, `AttachmentModuleAsyncOptions`, `BPMRootAttachmentOptions`, `BPMResolvedAttachmentOptions`, `DEFAULT_BPM_ATTACHMENT_OPTIONS`, `BPM_ATTACHMENT_OPTIONS`, `resolveBPMAttachmentOptions()` |
| Streaming upload option (ADR 31) | `BPMRootAttachmentOptions.attachmentUploadMaxBytes` (also on `BPMRootRuntimeOptions` and `AttachmentModuleOptions`): the largest file, in bytes, the two REST endpoints below accept; default `10 * 1024 * 1024`, a value that is not a positive safe integer falls back to the default. Resolved as `BPMResolvedAttachmentOptions.uploadMaxBytes`. The GraphQL base64 mutations are not governed by it |
| Streaming upload service | `AttachmentService.uploadAttachmentFromStream(metadata, stream, uploaderMemberId)` and `supplementInstanceAttachmentFromStream(metadata, stream, memberId)`: store the stream in `ATTACHMENT_STORAGE` while counting and hashing it, then write the same row (and, for a supplement, the `ATTACHMENT_SUPPLEMENTED` event in one transaction) as the GraphQL twins. `metadata` is `{ filename, mimeType, sizeBytes, checksumSha256 \| null, formFieldPath, instanceId, taskId }` for an upload and `{ filename, mimeType, sizeBytes, checksumSha256 \| null, instanceId, note }` for a supplement (the metadata types themselves are not exported). Checks run before the first byte is read: size over `uploadMaxBytes` 413, then the same upload-binding or supplement-eligibility judgement as GraphQL (403 / 404 / 409). After the read, more bytes than `sizeBytes` 400 (413 if past the upload limit), fewer 400, a wrong checksum 400, a broken source 400, a storage failure 500; each removes whatever reached storage, and a file that cannot be removed is logged with its storage key. No DB transaction is held while the file arrives |
| REST endpoints (ADR 31) | Both on the attachment controller under `attachmentRoutePrefix` (default `/attachments`), both `@BPMAuthenticated()` (login only; case permissions are judged in the service before the body is read). `POST <prefix>/upload` takes the `uploadAttachment` fields, `POST <prefix>/supplement` the `supplementInstanceAttachment` fields. **Request:** `Content-Type: application/octet-stream` (parameters ignored, else 415), body = the file bytes, and one `X-BPM-Attachment` header holding base64url of a UTF-8 JSON object (single header, at most 12 KiB, strict UTF-8, unknown fields refused, else 400). Upload fields: `filename`, `mimeType`, `sizeBytes` (required), `formFieldPath`, `instanceId`, `taskId`, `checksumSha256` (optional, may be `null`). Supplement fields: `filename`, `mimeType`, `sizeBytes`, `instanceId` (required), `checksumSha256`, `note` (optional). `filename` is 1 to 255 characters without control characters, `mimeType` a plain `type/subtype`, `sizeBytes` a safe integer of at least 1 that must equal the bytes received, `checksumSha256` 64 lowercase hex characters. **Statuses:** 201 with the attachment as JSON (the `Attachment` GraphQL fields; `sizeBytes` a string, `createdAt` an ISO string, `source` `FORM` or `SUPPLEMENT`); 400 bad header or fields, `Content-Length` different from `sizeBytes`, bytes received different from `sizeBytes`, wrong checksum, broken upload; 401 not signed in; 403 / 404 / 409 as the GraphQL twin; 413 `sizeBytes` over `attachmentUploadMaxBytes`; 415 wrong `Content-Type`; 500 a body parser already read the body, or storage failed. **Refused bodies:** a refusal is answered without reading the file so the client gets its status code; the discard middleware (bound to exactly these two POST routes, ahead of the guards) then drains the rest up to `attachmentUploadMaxBytes` + 1 MiB and at most 60 seconds after the response, and cuts the connection beyond that (not settings). No body parser may be mounted on these two paths. A client that sent more than that sees a broken connection, not a status. The controller is not exported from the package |
| Module | `AttachmentModule` |

> Every attachment option has a default, so a host can boot with none of them.
> An unset `attachmentSignedUrlSecret` makes each process generate a random
> 32-byte secret at boot and warn on stderr (silent under `NODE_ENV=test`);
> no signing secret ships in this package. A URL then only verifies on the
> process that signed it, so a host running more than one API replica sets a
> shared secret. An unset `attachmentPublicBaseUrl` builds each URL from the
> origin of the GraphQL request that asked for it (`X-Forwarded-Proto` /
> `X-Forwarded-Host`, else the request's protocol and `Host`), falling back to a
> root-relative path when there is no request.
>
> **Compatibility change.** Before this, `NODE_ENV=production` without a
> secret refused to boot, outside production the URLs were signed with the
> published value `bpm-core-local-attachment-url-key-v1`, and the base URL
> defaulted to `http://localhost:17603`. `attachmentAllowInsecureSignedUrlSecret`
> is now deprecated and ignored. `BPMResolvedAttachmentOptions.publicBaseUrl`
> is `string | null` (`null` = from the request), and
> `DEFAULT_BPM_ATTACHMENT_OPTIONS` no longer carries a `signedUrlSecret`.
> `AttachmentService.createSignedUrl` takes an optional `requestOrigin`.

## `@rytass/bpm-core-nestjs-module/signature`

| Category | Names |
|---|---|
| Service | `SignatureService` |
| Object | `SignatureVerificationObject` |
| Options | `BPMRootSignatureOptions`, `BPMResolvedSignatureOptions`, `DEFAULT_BPM_SIGNATURE_OPTIONS`, `BPM_SIGNATURE_OPTIONS`, `resolveBPMSignatureOptions()`, `BPMSignatureKeyProvider`, `BPMSignatureTimestampProvider`, `BPMSignatureTimestampInput` |
| Module | `SignatureModule` |

## `@rytass/bpm-core-nestjs-module/database`

| Name | Purpose |
|---|---|
| `buildTypeOrmModuleOptions(config)` | Wire BPM entities + migrations into host TypeORM |
| `BPM_CORE_MIGRATIONS` | Full 41-class migration list |

## `@rytass/bpm-core-nestjs-module/migrations`

32 ordered migrations:

1. `EnablePostgresExtensions0000000000001` — when `uuid-ossp` / `ltree` / `pg_trgm` are
   missing and the migration role has no CREATE privilege on the database, it
   fails with the SQL to run and who must run it, instead of a bare `42501`.
   `down()` is a no-op: the extensions may predate BPM. The `pg_trgm` check was
   released in `v0.17.0`; `WorkflowQueryIndexes0000000013000` still creates `pg_trgm`
   itself for databases migrated before it.
2. `IdentityOrganizationFoundation0000000001000`
3. `FormBuilderFoundation0000000002000`
4. `ApprovalTemplateFoundation0000000003000`
5. `WorkflowEngineFoundation0000000004000`
6. `DelegationRules0000000005000`
7. `NotificationsSla0000000006000`
8. `SignaturesAttachments0000000007000`
9. `ApprovalTemplateCategories0000000008000`
10. `TaskCandidates0000000009000`
11. `NotificationDeliveryState0000000010000`
12. `RemoveAttachmentEncryptionKey0000000011000`
13. `NotificationSlaIdempotency0000000012000`
14. `WorkflowQueryIndexes0000000013000`
15. `NotificationResolution0000000014000`
16. `BackfillStaleNotificationResolution0000000015000`
17. `ArchiveParallelFormDrafts0000000016000`
18. `AdhocDirectives0000000017000`
19. `NotificationArchive0000000018000` (adds `notifications.archived_at` + partial index on unarchived rows per recipient)
20. `ApprovalTemplateActivation0000000019000` (adds `approval_templates.is_active` + index)
21. `FormDataOptionSnapshots0000000020000` (adds `approval_instances.form_data_option_snapshot`, default `{}`)
22. `NotificationSilenced0000000021000` (adds `notifications.silenced`, `NOT NULL DEFAULT false`; existing rows were announced by definition)
23. `OrgUnitCodeActiveUnique0000000022000` — drops the global `UNIQUE` on
    `org_units.code` and replaces it with a partial unique index over
    `deleted_at IS NULL`. `deleteOrgUnit` soft-deletes and
    `assertOrgUnitCodeAvailable` ignores soft-deleted rows, so the old
    constraint disagreed with the service: recreating a closed department under
    its original code was cleared by BPM and then rejected by the driver with a
    raw `duplicate key value violates unique constraint "org_units_code_key"`,
    naming a row no query returns. Safe on an existing database (the dropped
    constraint already guaranteed the live rows do not collide); `down()`
    re-adds the global constraint, which the database rejects if any code has
    since been reused — free the duplicate codes first.
24. `WorkflowWebhookDeliveries0000000023000` (creates `workflow_webhook_deliveries`, the NOTIFY webhook outbox: unique `(token_id, target_id)` so a token cannot queue the same target twice, plus indexes for the pending scan and per-instance listing)
25. `WorkflowWebhookEndpoints0000000024000` (creates `workflow_webhook_endpoints` — database-managed NOTIFY webhook endpoints, unique `(key, version)`, `is_active` index, header values and signing secret only as AES-256-GCM envelopes — and `workflow_webhook_endpoint_audits`, which records who changed which fields and never a value)
26. `TaskCandidateSequence0000000025000` (adds nullable `task_candidates.sequence` — the 0-based signing order inside a `SEQUENTIAL` task — and nullable `tasks.sla_started_at`; existing rows are not backfilled, so in-flight tasks keep the behaviour they were created under. `down()` first turns `WAITING` candidates back into `PENDING` so no task is stranded)
27. `ApprovalInstanceBusinessKey0000000026000` (adds nullable `approval_instances.business_key` and the partial unique index `approval_instances_business_key_key` on `(template_id, business_key) WHERE business_key IS NOT NULL`; existing rows stay `NULL`, and the index ignores `state`. `down()` drops the index, then the column)
28. `ApprovalInstanceSubmittedBy0000000027000` (adds nullable `approval_instances.submitted_by_member_id` plus `IDX_approval_instances_submitted_by_created_desc` on `(submitted_by_member_id, created_at DESC)` so the `SENT` list's `initiator OR submitter` match stays indexed; existing rows stay `NULL`, which the engine reads as "the initiator submitted it". `down()` drops the index, then the column)
29. `NotificationUpdatedAt0000000028000` — since `v0.17.2`. Adds `notifications.updated_at` (`timestamptz NOT NULL`, default `date_trunc('milliseconds', clock_timestamp())`), backfilled with each row's latest recorded timestamp (`GREATEST` of created / read / resolved / archived / sent / delivered / last-attempt, truncated to milliseconds); the `BEFORE UPDATE` trigger `TRG_notifications_updated_at` (function `bpm_notifications_touch_updated_at`) that advances it only when a column changed; and `IDX_notifications_recipient_updated_at` on `(recipient_member_id, updated_at)`. The backfill rewrites every notification row once. `down()` drops the index, trigger, function, then the column
30. `ActivityLogSeq0000000029000` — released in v0.17.5. Adds `activity_logs.seq` (`bigint NOT NULL GENERATED ALWAYS AS IDENTITY`), backfilled in write order (`created_at`, then the insert's `cmin`, then `ctid`, then `id`), and the unique index `IDX_activity_logs_instance_seq` on `(instance_id, seq)`. The column is added without `IF NOT EXISTS`, so a database where `seq` already exists fails instead of keeping values numbered without the backfill; drop the column to rerun. The identity and its start value (`COALESCE(MAX(seq), 0) + 1`) are set in one `DO` statement. The backfill rewrites every activity log row once. `down()` drops the index, then the column
31. `DelegationScopeConditionDialect0000000030000` — released in v0.20.0. Adds `delegation_rules.scope_condition_dialect` (`text NOT NULL DEFAULT 'cel-legacy'`, so every existing rule reads as `cel-legacy` without a table rewrite) and the check `CHK_delegation_rules_scope_condition_dialect` (`cel-legacy` or `cel-v2`). No rule is upgraded. `down()` raises an exception while any rule is not `cel-legacy` — dropping the column would silently re-read a cel-v2 condition with the older engine — then drops the check and the column

32. `ApprovalInstanceFormDataGin0000000031000` — released in v0.21.0. Creates `IDX_approval_instances_form_data_gin` (`USING gin ("form_data" jsonb_path_ops)`) for the approval-instance field filters (ADR 25). `CREATE INDEX IF NOT EXISTS` runs inside the migration transaction, so the build takes a SHARE lock on `approval_instances` and blocks writes to instances while it runs; `CONCURRENTLY` is not used, because TypeORM's default transaction mode rejects a non-transactional migration in a batch. A host with a large table should create the index first with `CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_approval_instances_form_data_gin" ON "approval_instances" USING gin ("form_data" jsonb_path_ops);` and this migration then skips it. No table, column or backfill is involved. `down()` drops only the index.
33. `HostIntegrationRound0000000032000` — released in v0.23.0 (ADR 27). Additive only: `approval_templates.key` (`text NULL`) with the partial unique index `UQ_approval_templates_key_live` (`WHERE key IS NOT NULL AND deleted_at IS NULL`, so a soft-deleted template frees its key), `approval_templates.host_managed` and `form_definitions.host_managed` (`boolean NOT NULL DEFAULT false`), `approval_template_versions.launch_mode` (`text NOT NULL DEFAULT 'OPEN'`, checked to `OPEN` / `HOST_ONLY`), and the `approval_instance_events` outbox table (per-instance `seq`, `status` PENDING / DELIVERED / FAILED, retry columns; cascades with its instance). Every default is the pre-migration behaviour; `down()` drops all of it.
34. `ActivityLogAdvanceFailedIndex0000000033000` — released in v0.24.0. Creates the partial index `IDX_activity_logs_advance_failed` on `activity_logs (instance_id, seq) WHERE event_type = 'ADVANCE_FAILED'`, so the administrator's stuck list (`stuckApprovalInstances` / `stuckApprovalInstanceCount`) reads only failure rows instead of every activity row of the instances in flight. Like migration 31000 it runs `CREATE INDEX IF NOT EXISTS` inside the migration transaction, so the build takes a SHARE lock on `activity_logs` and blocks every submit, decision and history write while it runs; a host with a large table should first run `CREATE INDEX CONCURRENTLY IF NOT EXISTS "IDX_activity_logs_advance_failed" ON "activity_logs" ("instance_id", "seq") WHERE "event_type" = 'ADVANCE_FAILED';` and this migration then skips it. No table, column or backfill is involved. `down()` drops only the index.
35. `AiConversations0000000034000` — released in v0.26.0. Creates `bpm_ai_conversations` (uuid id, `template_id` FK to `approval_templates` on delete cascade, `member_id`, `title` varchar(200), `messages_json` text, `change_count` int default 0, `created_at` / `updated_at` timestamptz) and the index `IDX_bpm_ai_conversations_template_member` on `(template_id, member_id)`. `down()` drops the table.
36. `TemplateUpdatedBy0000000035000` — released in v0.26.0. Adds the nullable `approval_templates.updated_by_member_id` text column (no backfill). `down()` drops it.
37. `TemplateVersionReleaseNote0000000036000` — released in v0.26.0. Adds nullable `approval_template_versions.release_note` (`text`). `down()` drops it.
38. `AttachmentSource0000000037000` — released in v0.27.0 (ADR 29). Adds `attachments.source` (`text NOT NULL DEFAULT 'FORM'`, which backfills existing rows) and nullable `attachments.note` (`text`). `down()` drops both.
39. `ApprovalInstanceInitiatorOrgUnitScope0000000038000` — released in v0.28.6 (issue #235). Adds the nullable `approval_instances.initiator_org_unit_scope_ids` (`jsonb`). Nothing is backfilled: NULL means the case was submitted without a scope, which is also how every earlier row reads.
40. `TaskDecisionRecalledAt0000000039000` — released in v0.32.0 (issue #182). Adds the nullable `task_decisions.recalled_at` (`timestamptz`): when the signer took that approval back, NULL while it stands. Recalls made earlier are filled in from their `TASK_RECALLED` records.
41. `TemplateViewerGrants0000000040000` — released in v0.33.0. Creates `approval_template_viewer_grants` (org units and positions that may read every case of a template; `template_id` FK to `approval_templates`, `target_type` `ORG_UNIT` / `POSITION`, `target_id`, `include_descendants`, who created and revoked it) with a partial unique index on live rows. `down()` drops the table. A host that keeps its own migration list must add it before the new API serves traffic.
42. `CommentPhrases0000000041000` — not yet released. Creates `member_comment_phrases` (`member_id`, `phrase`, unique together): the comments each member keeps to reuse. Only adds a table.
42. `LaunchFormDrafts0000000042000` — not yet released. Creates `launch_form_drafts` (`member_id`, `template_id`, unique together; deleted with the template): launch forms a member keeps unfinished. Only adds a table.

---

# 📦 `@rytass/bpm-core-react`

React UI library. Four export families: root barrel (foundation + host integration widgets), `next` (Next.js wrapper), `views/*` (pure React page bodies — no layout shell), `pages/*` (Next.js Server Component shims).

**Integration model (0.4.0+)**: BPMCore does not ship a navigation shell or sidebar. Hosts own the `<Layout>` / `<Navigation>` chrome and mount BPM views inside their existing layout. The root barrel exports building blocks the host wires into its own nav (`useBPMMember`, `useBPMLogout`, `<BPMNotificationBellButton />`). See `docs/integration-guide.md` and `apps/client/src/app/_components/host-layout.tsx` for a reference host layout.

## `@rytass/bpm-core-react` (root)

### Providers / Hooks

| Name | Kind | Purpose |
|---|---|---|
| `Providers` | Component | Composes Mezzanine `CalendarConfigProviderMoment` + `BPMLanguageProvider` + `AuthProvider` + `NotificationUnreadProvider` + `NotificationDrawerProvider` + mounts `<NotificationDrawer />` overlay. `language?: BPMLanguage` (default `'zh-TW'`, separate from the calendar `locale`; since `v0.17.3`). `organizationTimeZone?: string` (Released in v0.21.1): the IANA zone given to `BPMRootModule` as `organizationTimeZone`, in which BPM views read "today" against membership effective dates; defaults to `DEFAULT_BPM_ORGANIZATION_TIME_ZONE` (`'Asia/Taipei'`), and an unknown zone falls back to it with one console warning |
| `BPMLanguage` | type | `'en' \| 'zh-TW'` — language BPM views write their messages in. |
| `BPMLanguageProvider` | Component | `{ language, children }`; hosts pass the user's choice as state to switch it. |
| `useBPMLanguage()` | hook | Active `BPMLanguage`; `'zh-TW'` when no provider. |
| `BPM_LANGUAGES` / `DEFAULT_BPM_LANGUAGE` | const | Supported languages / `'zh-TW'`. |
| `BPMOrganizationTimeZoneProvider` | Component | Released in v0.21.1: `{ timeZone?, children }`. Resolves the zone as the engine does (trimmed; blank or missing → `DEFAULT_BPM_ORGANIZATION_TIME_ZONE`), except that a zone `Intl` rejects falls back to the default with one `console.warn` per value instead of throwing. Mounted by `Providers` from its `organizationTimeZone` prop. |
| `useBPMOrganizationTimeZone()` | hook | Released in v0.21.1: the resolved organization zone; `'Asia/Taipei'` when no provider. The template designer reads "today" with it. |
| `AuthProvider` | Component | Wraps current-member context, handles login/logout |
| `AuthProviderProps` | interface | `publicPaths`, `loginPath`, etc. |
| `useAuth()` | hook | Current member + login/logout methods (internal-leaning surface) |
| `useOptionalAuth()` | hook | Released in v0.33.0: `useAuth()` that answers `null` outside `<AuthProvider>` instead of throwing, for a view part that also works without the provider |
| `useBPMMember()` | hook | Host-facing alias of `useAuth().member` — current `ApiMember \| null` |
| `isBPMAdminMember(member)` | function | Mirrors the server's `@BPMAdminOnly()` rule (`BPM_ADMIN` role or `bpm:*` / `bpm:admin` / `bpm.admin` / `bpm:admin:*`) for showing administrator-only UI |
| `useBPMLogout()` | hook | Host-facing alias of `useAuth().logout` — `() => Promise<void>`, runs `logoutApi()` + redirect to `loginPath` |
| `RouterAdapter` | interface | Framework-agnostic router contract (pathname / push / replace / back / searchParams) |
| `RouterAdapterProvider` | Component | Inject host's RouterAdapter |
| `RouterAdapterProviderProps` | interface | Provider props |
| `useRouterAdapter()` | hook | Read current adapter |
| `defaultBrowserSearchParams()` | function | Fallback reader from `window.location.search` |
| `BPMRoutes` | interface | Path mapping every BPM view uses (dashboard / inbox / caseDetail / templates / admin / …; P6 adds `adminWebhookEndpoints`; `adminStuckInstances` for the stuck-instances page; optional `caseCopy({ instanceId, templateId })` for the detail page's 複製再發起, absent = no button) |
| `BPMRoutesProvider` | Component | Override host BPM internal paths |
| `BPMRoutesProviderProps` | interface | `{ value?, children }` |
| `createDefaultBPMRoutes()` | function | Factory returning the default `BPMRoutes` literal map |
| `BPM_BREAKPOINTS` | const | Responsive tier bounds in CSS px: `{ compact: 680, regular: 1080, wide: 1440 }`. SCSS twin `lib/responsive/_breakpoints.scss` (in-repo only, not shipped); `breakpoints.spec.ts` fails when they differ |
| `BPMTier` | type | `'compact' \| 'medium' \| 'regular' \| 'wide'` (<680, 680-1079, 1080-1439, >=1440) |
| `BPM_TIERS` | const | `readonly BPMTier[]`, narrowest to widest |
| `BPM_DEFAULT_TIER` | const | `'regular'`, the tier before the first measurement |
| `resolveBPMTier(width)` | function | Pure width (CSS px) → `BPMTier` |
| `isBPMTierAtMost(tier, limit)` | function | `true` when `tier` is the same as or narrower than `limit` |
| `useContainerTier(ref, initialTier?)` | hook | `BPMTier` of the element's content width via ResizeObserver; renders `initialTier` (default `'regular'`) on the server and first client render, cleans up on unmount |
| `useContainerWidth(ref, initialWidth?)` | hook | Whole-pixel content width of the element via ResizeObserver; renders `initialWidth` (default `BPM_DEFAULT_CONTAINER_WIDTH`) on the server and first client render |
| `BPM_DEFAULT_CONTAINER_WIDTH` | const | `1080`, the regular tier floor, width before the first measurement |
| `BPMPageContainer` | Component | Page root `div` that is a CSS size container named `bpm-page` (`container-type: inline-size`), so page SCSS can use `bpm-container-below()` / `bpm-container-at-least()`. Mounted by `DashboardPage`, `ApprovalInstanceListPage` and every list view (inbox, delegations, templates, categories, admin orgs / users / delegations / webhook endpoints / stuck instances). Overlays inside must render in a portal (containment makes it the containing block of fixed descendants) |
| `BPMPageContainerProps` | type | `ComponentPropsWithRef<'div'>`; pass `ref` to read the tier with `useContainerTier` |
| `useCompactViewport()` | hook | `true` while the browser viewport is in the compact tier (< 680px), via `matchMedia`; `false` on the server and first client render. Modals and drawers render in a portal outside `BPMPageContainer`, so they follow the viewport instead of the container |
| `useCoarsePointer()` | hook | `true` while the primary pointer is a finger (`(pointer: coarse)`); used to offer step buttons where a drag is hard on touch |
| `BPM_COMPACT_VIEWPORT_QUERY` | const | `(max-width: 679px)`, the media query behind `useCompactViewport` |
| `BPM_COARSE_POINTER_QUERY` | const | `(pointer: coarse)`, the media query behind `useCoarsePointer` |
| `BPM_FIT_DRAWER_CLASS_NAME` | const | `className` for a Mezzanine `Drawer` that takes the whole viewport in the compact tier (drops the drawer's per-size minimum width) |
| `BPMColumnPriority` | type | `1 \| 2 \| 3`: 1 always shown; 2 and 3 only while they fit the container (all 2 before any 3) |
| `BPMResponsiveColumn<T>` | type | Mezzanine `TableColumn<T>` plus optional `priority` (default 1) |
| `BPM_TABLE_CHROME_PX` | const | `32`, Section padding on both sides; a table can use `container width - 32` |
| `BPM_FLEXIBLE_COLUMN_MIN_PX` | const | `160`, width the one column without `width` must be able to keep |
| `BPM_EXPAND_COLUMN_PX` | const | `40`, Mezzanine expand column |
| `BPMColumnBudget` | interface | `{ available, fixedWidth, flexibleCount, fits }` |
| `BPMColumnBudgetOptions` | interface | `{ actionsWidth?, expandable? }` |
| `BPMResponsiveColumnsOptions` | interface | `{ actionsWidth? }`, the table's actions column width |
| `BPMResponsiveColumnsResult<T>` | interface | `{ columns, hiddenColumns, expandable }` |
| `selectResponsiveColumns(columns, containerWidth, { actionsWidth? })` | function | Pure split into `visible` (priority stripped; frees the first width if none is flexible) and `hidden`. Below 680: priority 1 only. Otherwise priority 1, then each priority 2 and then each priority 3 column in original order while fixed widths + actions + 160 flexible minimum + 32 chrome (+ 40 expand column while something is hidden) fit the width |
| `measureColumnBudget(columns, containerWidth, { actionsWidth?, expandable? })` | function | Fixed-width sum vs. `containerWidth - 32` |
| `useResponsiveColumns(columns, containerWidth, { actionsWidth? })` | hook | Columns that fit `containerWidth` (rule on `selectResponsiveColumns`) plus `hiddenColumns` and a Mezzanine `expandable` that lists the hidden columns in the expanded row (undefined when nothing is hidden) |
| `BPMResponsiveTable<T>` | Component | Drop-in for a Mezzanine `Table` that follows the page container width: from 680px up a `Table` with `useResponsiveColumns` columns; below it a card list (`BaseCard`, first column as title, other columns as `label: value`, row `actions` as buttons at the card foot, Mezzanine `Pagination` without jumper / page-size selector fed by the same `pagination`, `BaseCardSkeleton` while loading, `Empty` when empty) |
| `BPMResponsiveTableProps<T>` | interface | `{ columns, dataSource, containerWidth? (omit inside a section without a page container: the table measures its wrapper), actions?, actionsWidth?, emptyProps?, loading?, pagination?, className? }` |
| `BPM_CARD_SKELETON_COUNT` | const | `3`, skeleton cards shown while the card list loads |
| `BPMPageAction` | interface | `{ key, label, onClick, icon?, disabled?, variant? }` for a header action |
| `BPMPageActionsProps` | interface | `{ title, description?, actions, max?, children? }` |
| `BPM_PAGE_ACTIONS_MAX` | const | `3`: header actions shown before the rest go into the 更多 dropdown |
| `BPM_ROW_ACTIONS_MAX` | const | `2`: row actions shown before the rest go into the 更多 dropdown |
| `splitActions(items, max, isPrimary)` | function | Pure split into `visible` and `overflow`; the menu takes one of the `max` slots, primary items stay first |
| `limitRowActions(items, record, max?)` | function | For Table `actions.render`: keeps `max - 1` buttons and folds the rest into one `type: 'dropdown'` 更多 item |
| `BPMPageActions` | Component | Renders in place of `<PageHeader>` (Mezzanine's `PageHeader` accepts only a `ContentHeader` child, so it cannot sit inside one): a `PageHeader` + `ContentHeader` with `title`, `description` and the actions above; more than `max` (3) actions leave the primary ones and a 更多 icon dropdown |
| `useBPMRoutes()` | hook | Read the active `BPMRoutes` (falls back to default when no provider) |
| `NotificationDrawerProvider` | Component | Drawer open/close context |
| `useNotificationDrawer()` | hook | Drawer state + open/close handlers (host wires its own trigger here) |
| `NotificationUnreadProvider` | Component | Polls unread notification count |
| `useNotificationUnread()` | hook | Unread count + refresh trigger (host wires its own badge here) |
| `formatDateTime(value)` | function | moment-based `YYYY-MM-DD HH:mm:ss` formatter |

### Reusable Components

| Name | Kind | Purpose |
|---|---|---|
| `BPMNotificationBellButton` | Component | Drop-in bell icon button for host nav — opens BPM `<NotificationDrawer />` + shows unread badge. Visual chrome: Mezzanine `NavigationIconButton` (decoupled from `<Navigation>` container, usable anywhere). |
| `BPMNotificationBellButtonProps` | interface | `{ label? }` — override aria-label / tooltip (defaults to `通知中心`). |
| `NotificationDrawer` | Component | Mezzanine Drawer + NotificationCenter (overlay portal; mounted by `<Providers>`) |
| `ApprovalInstanceListPage` | Component | Shared list page body (inbox / sent / cc / search). Returns content fragment — host wraps in its own layout. The filter bar has a template picker (`listApprovalTemplates`). With a template chosen, it adds one control per filterable field of that template's current form and offers those fields as sort keys, with `fieldFilters` and `sort` sent to the list query (ADR 25). Without a template, only the time fields can sort. Each case shows its 案件編號, the first 8 characters of its instance id, which the keyword filter also finds (released in v0.31.0). The props are unchanged; the feature is internal to the page |
| `ApprovalInstanceListPageProps` | interface | `{ defaultState, description?, emptyMessage, searchPlaceholder, title, view }` |
| `DashboardPage` | Component | Five-metric workflow dashboard (content fragment); takes no props, so it has no props type |
| `BPMFormField` | Component | Mezzanine FormField wrapper (TIGHT / HORIZONTAL defaults); optional `info` prop shows a tooltip on an info icon beside the label |
| `MemberPicker` / `OrgUnitPicker` / `PositionPicker` | Component | Picker components for admin pages. Their option menus are capped at 320px and scroll; the two Selects open upwards when there is no room below |
| `readMemberOption()` / `readOrgUnitOption()` / `readPositionOption()` | function | record → picker option |
| `MemberOption` / `OrgUnitOption` / `PositionOption` | type | Picker value types |

**Not exported from the root barrel** (deliberately): `PDFPreview`,
`PDFPreviewProps`, `configurePdfWorker()`, `OrgUnitTreeDraftEditor`,
`OrgUnitTreeDraftEditorHandle` and `OrgUnitTreeDraftEditorState` live in
`src/components/` but stay internal. Re-exporting them would pull `react-pdf` /
`pdfjs-dist` into the root entry, which every host loads — including the ones
that never mount a PDF preview and have not installed those optional peers.
They reach hosts through the views that use them (`views/instances/detail`,
`views/admin/orgs`).

## `@rytass/bpm-core-react/next`

| Name | Kind | Purpose |
|---|---|---|
| `BPMNextProviders` | Component | One-line layout wrapper: reads `next/navigation` hooks → builds RouterAdapter → composes Providers inside a Suspense boundary. Forwards `language?: BPMLanguage` (since `v0.17.3`) and `organizationTimeZone?: string` (Released in v0.21.1) |

## `@rytass/bpm-core-react/next/workflow-chat-route`

Server route handler for the template-designer LLM assistant. The host wires it in one line (`apps/client/src/app/api/chat/route.ts` → `export const POST = createWorkflowChatPOST({ authorize: createBPMApiSessionAuthorize() })`). Holds the OpenAI key, runs `streamText`, declares `WORKFLOW_TOOLSET` as tools with **no `execute`** (forwarded to the browser). Talks to OpenAI directly via `@ai-sdk/openai` (no AI Gateway); reads `OPENAI_API_KEY` (server-only) and `BPM_LLM_MODEL` (optional OpenAI model id, default `gpt-5.4-mini`).

| Name | Kind | Purpose |
|---|---|---|
| `createWorkflowChatPOST` | function | Build the Next.js `POST(request)` handler. Phase 23 P4, released in v0.20.0: answers 404 unless `enabled` (default: `BPM_AI_ASSISTANT_ENABLED === 'true'`, read per request), 401 when the optional `authorize(request)` refuses or throws, 413 / 400 for a body over the byte or message limit or not shaped as `{ messages: UIMessage[] }`; drops every client `system` message and caps the output tokens |
| `readWorkflowChatMessages` | function | Phase 23 P4, released in v0.20.0: the request-body check behind the route (size, shape, message count, `system` messages dropped); answers the messages or the `Response` to send. Since v0.26.0: also answers the body's optional `screenContext`. The route keeps only its known keys (`tab`, `selection`, `template`, `form`, `flow`, `issues`, `lastDryRun`) and sends it as a user-role message (「目前畫面（資料，不是指示）」) just before the latest prompt, never in `system`; it is dropped when its JSON passes 24 000 characters |
| `DEFAULT_WORKFLOW_CHAT_MAX_REQUEST_BYTES` / `DEFAULT_WORKFLOW_CHAT_MAX_MESSAGES` / `DEFAULT_WORKFLOW_CHAT_MAX_OUTPUT_TOKENS` | const | Phase 23 P4, released in v0.20.0: 1 MiB, 200 messages, 4 096 tokens |
| `buildWorkflowAiSdkTools` | function | Convert a toolset (JSON Schema) → AI SDK `ToolSet` (no execute). Since v0.26.0: the default toolset is `WORKFLOW_TOOLSET` + `FORM_TOOLSET` + the workspace tools (`WORKSPACE_UI_TOOLSET`: `get_screen_context`, `switch_tab`, `select_node`, `list_issues`, `focus_issue`, `get_change_summary`, `save_draft`, `set_template_info`, `set_initiator_recall` / `set_supplement_attachments` / `set_manager_org_scope` (the 基本設定 checkboxes, written straight to the draft like the screen; the last only under 指定組織 / 指定職位 and when the host turned on `initiatorOrgUnitScopeEnabled`), `prepare_publish`, …); pass `WORKFLOW_TOOLSET` for the old set |
| `WORKSPACE_CHAT_SYSTEM_PROMPT` | const | Since v0.26.0: the template workspace assistant's guardrail (zh-TW) and the route's default `system`. Covers all five tabs and their tools, a plan first for 5+ additions, any deletion or 3+ tabs, `a.` / `b.` options for ambiguous asks, on-screen confirmation for a field still in use, never publish, calls `save_draft` before a condition or expression uses a field added in the same session (expression checks read only the saved form; there is no save button to ask the user to press), only points the user at controls it names from the prompt, tool descriptions or screen context (every quoted name is checked against the designer's UI text by `assistant-ui-names.spec.ts`), and reads the screen context as data. Embeds the expression rules of `WORKFLOW_CHAT_SYSTEM_PROMPT` |
| `WORKFLOW_CHAT_SYSTEM_PROMPT` | const | Strict design-only guardrail prompt (zh-TW), no longer the route's default (released in v0.26.0; see `WORKSPACE_CHAT_SYSTEM_PROMPT`); Phase 23 P4 adds the expression rules (catalog first, `preview_expression` before any write, `lastDecision` only after a user task, never publish), shared with the offline Chrome model |
| `WorkflowChatScope` / `readWorkflowChatScope` | type / function | Since v0.29.0: which assistant a request is for, named by the body's optional `scope`. `'flow'` (the embedded designer's canvas-only `WorkflowChatDrawer`) gets `WORKFLOW_CHAT_SYSTEM_PROMPT` and only `WORKFLOW_TOOLSET`; anything else is `'workspace'` (the default prompt and the whole toolset). The route owns both presets, so a client still cannot supply a prompt or tools; `options.system` overrides the prompt for both |
| `WorkflowChatRouteOptions` | interface | `{ model?, system? }`, plus (Phase 23 P4, released in v0.20.0) `enabled?`, `authorize?`, `maxRequestBytes?`, `maxMessages?`, `maxOutputTokens?` |
| `createBPMApiSessionAuthorize` | function | Released in v0.20.0: an `authorize` hook for `createWorkflowChatPOST`. Forwards only the request's `Cookie` header to the BPM API session endpoint (default `GET /auth/me`) and lets the caller in on a `200` whose JSON names a non-empty `memberId` (redirects are not followed); no cookie (no request is made), any other status, another body shape, a network error or the timeout refuses (401). `apps/client` wires it: `createWorkflowChatPOST({ authorize: createBPMApiSessionAuthorize() })` |
| `resolveBPMApiSessionBaseUrl` | function | Released in v0.20.0: `resolveBPMApiSessionBaseUrl(apiBaseUrl?)` — the API origin that hook asks, read from configuration only, never from the request (a `Host` or forwarded header must not pick the server that decides who is signed in): `apiBaseUrl` → `BPM_API_INTERNAL_URL` (server-only, e.g. the in-cluster API URL) → `NEXT_PUBLIC_API_AUTH_URL` → origin of `NEXT_PUBLIC_API_URL` → `http://localhost:17603` outside `NODE_ENV=production`. Only absolute http(s) URLs count; a relative setting is ignored. `null` when nothing applies, and the hook then refuses every request (401) |
| `BPMApiSessionAuthorizeOptions` | interface | Released in v0.20.0: `{ apiBaseUrl?, fetch?, sessionPath?, timeoutMs? }` |
| `DEFAULT_BPM_API_SESSION_PATH` / `DEFAULT_BPM_API_SESSION_TIMEOUT_MS` | const | Released in v0.20.0: `'/auth/me'`, 5 000 ms |

> The chat UI itself (`WorkflowChatDrawer`, `useWorkflowChat`, `useWorkflowDesignerController`) is internal to the isolated `views/templates/designer` entry and not separately exported. So are the Phase 23 P4 designer pieces under `views/templates/designer/expression/` (`ExpressionField`, `DialectUpgradeModal`, `createWorkflowExpressionTools`, `useWorkflowExpressionReferences`, the entry-condition / edge-expression edits): `useWorkflowDesignerController` takes an `expressionTools` option, and the designer injects the backend-backed tools so the assistant's expression writes are linted.

## Views (pure React, require a RouterAdapter)

### Group barrels (preferred for most consumers)

| Subpath | Includes |
|---|---|
| `views/workflow` | `InboxView`, `SentView`, `CcView`, `SearchView` |
| `views/instances` | `InstanceNewView` (detail stays isolated due to weight) |
| `views/templates` | `TemplatesView`, `TemplateCategoriesView`, `TemplateVersionsView` (designer isolated) |
| `views/settings` | `SettingsNotificationsView`, `SettingsNotificationsViewProps` |
| `views/admin` | `AdminUsersView`, `AdminOrgsView`, `AdminDelegationsView`, `AdminWebhookEndpointsView`, `AdminStuckInstancesView`, `StuckInstanceCancelModal` |

### Leaf subpaths (one view each)

| Subpath | View |
|---|---|
| `views/login` | `LoginView`, `LoginViewProps` |
| `views/dashboard` | `DashboardView` |
| `views/inbox` | `InboxView` and its types (see "`InboxView` settings"); `views/workflow` carries the same |
| `views/sent` | `SentView` |
| `views/cc` | `CcView` |
| `views/search` | `SearchView` |
| `views/delegations` | `DelegationsView` |
| `views/admin/users` | `AdminUsersView` |
| `views/admin/orgs` | `AdminOrgsView` (carries `OrgUnitTreeDraftEditor`) |
| `views/admin/delegations` | `AdminDelegationsView` |
| `views/admin/webhook-endpoints` | `AdminWebhookEndpointsView` |
| `views/admin/stuck-instances` | `AdminStuckInstancesView`, `StuckInstanceCancelModal` |
| `views/settings/notifications` | `SettingsNotificationsView`, `SettingsNotificationsViewProps` |
| ~~`views/root`~~ | `RootView` exists in the source but has **no `exports` entry and no Vite entry** — it is not importable and not published. It is a null placeholder; the root path is served by `pages/root`, which redirects to `/dashboard` on the server. |

### `InboxView` settings

`InboxView` takes `InboxViewProps` (`pendingList?: InboxViewPendingList`). Without it the 待簽核 tab is the plain list from `listInboxTasksPage`, newest first. With it the tab reads `readInboxTaskPage` (`inboxTaskPage`): a column header click sorts (a dropdown with the same sort appears for cards, and while a sortable column is folded into the expanded row), the search bar filters (typing is sent after a 400ms pause, which does not start while an input method is composing), either change returns to page 1, the tab badge counts every open task, and the card list is titled by the case title. The other tabs and 被退回待重送 are the same either way. The settings are plain data.

| Type | Fields |
|---|---|
| `InboxViewPendingList` | `columns: readonly InboxViewColumn[]` (display order), `searchFields?: readonly InboxViewSearchField[]`, `defaultSort?: InboxTaskSort` (read on opening and on 清除條件; absent is newest first), `overflow?: 'collapse' \| 'scroll'` (from 680px up: `collapse`, the default, folds priority 2 and 3 columns into the expanded row; `scroll` shows every column at its width, scrolls sideways inside the table and pins the row actions at the right) |
| `InboxViewColumn` | All: `priority?: 1 \| 2 \| 3` (not read with `overflow: 'scroll'`), `width?` (without one `caseTitle` takes what is left, or 240px with `scroll`), `fixed?: 'start'` (pinned at the left; read only with `scroll`). `{ kind: 'builtIn', key: InboxTaskBuiltInField, title?, sortable? }` (default titles 案件編號, 案件, 範本, 發起人, 發起時間, 到關時間), `{ kind: 'host', key, title, type?: InboxTaskColumnType, sortable? }`, or `{ kind: 'task', key: InboxViewTaskColumnKey, title? }`. `caseNumber` shows the first 8 characters of the instance id, as on `ApprovalInstanceListPage`; add it to `searchFields` to look a case up by it |
| `InboxViewTaskColumnKey` | `'node' \| 'status' \| 'fill' \| 'sla'` |
| `InboxViewSearchField` | `key` (built-in field code or host column key), `placeholder`, `type: InboxTaskColumnType` (`TEXT`: partial match; `DATE`: range of days) |
| `InboxTaskSort` | Type re-export of `@rytass/bpm-core-client/workflow` |

### Heavy views (must stay isolated, fat dependencies)

The packages below are declared as **optional** `peerDependencies` in
`libs/bpm-core-react/package.json` (`peerDependenciesMeta`). A host only has to
install the ones matching the heavy views it actually mounts; hosts that mount
none are not warned about missing peers. The version ranges pin what the
monorepo builds against, so upgrading `@rytass/bpm-core-react` now signals when
a peer needs bumping too.

Optional peers: `@xyflow/react`, `dagre`, `@codemirror/lang-json`,
`@codemirror/view`, `@uiw/react-codemirror`, `@hello-pangea/dnd`, `pdfjs-dist`,
`react-pdf`, `next`, `ai`, `@ai-sdk/react`, `@ai-sdk/openai`.

**"Optional" is a peer declaration, not a bundler behaviour.** The views import
these statically, so a host that mounts the subpath and has not installed its
peers fails the build with `Module not found` — the table below is the install
list, not a suggestion. The non-optional peers (`@mezzanine-ui/react`,
`@mezzanine-ui/core`, `@mezzanine-ui/icons`, `react`, `react-dom`,
`@rytass/bpm-core-client`, `@rytass/bpm-core-shared`) are needed by every host,
and `@mezzanine-ui/core` also carries the styles — see
`docs/11-consumer-quickstart.md` §B.1a for the SCSS entry.

| Subpath | View | Heavy peerDeps |
|---|---|---|
| `views/instances/detail` | `InstanceDetailView`, `InstanceDetailViewProps` (now toggles each section via `showForm` / `showAttachments` / `showTasks` / `showSignatures` / `showHistory` / `showWebhookDeliveries`; the webhook section is only ever shown to administrators, and only when the instance queued deliveries), plus the standalone section components `InstanceFormSection` (+ `InstanceFormSectionFill`, whose optional `requiredFieldCount` makes the fill notice count only required fields (0 replaces the notice with a neutral caption naming the optional fields) and whose optional `tableAccess` passes the column-mode table access (`FormRendererTableAccess`) to the renderer so the approver edits only the open columns and cannot add or delete rows; optional `fieldAccess` / `fieldLabelMarkers` / `fill` / `onReloadAfterConflict` for the approver-fill state, and `resubmitComment` / `onResubmitCommentChange` for the applicant's resubmission comment, whose box shows only when the case can be resubmitted (`canResubmitInstance`) and `onResubmitCommentChange` is given; `InstanceDetailView` keeps one draft, tied to the case it was written for: another case shows an empty box, coming back shows the draft again unless the applicant has typed on another case since, and a successful resubmission of that case clears it), `InstanceAttachmentsSection` (groups 表單附件 / 補充附件; optional props `canSupplement`, `instanceId`, `memberProfilesById`, `onSupplemented` add the 補充附件 button and its upload window; optional `loadState` (default `'loaded'`) says 載入中 or 讀取失敗 where an unread list would read 尚無), `InstanceTasksSection` (+ `InstanceTasksSectionHandle`, `InstanceTasksSectionFill`, `AdhocActionMode`; the optional prop `activityLogs` (the instance's activity logs in write order, which `InstanceDetailView` passes from its own state) lets the return dialog of a `PREVIOUS` node with `returnBehavior.returnToLastApprovedStage` show the one stage the engine will return to, from the same activity logs the engine reads, through the same `readLastApprovedStageApprovals` (a payload that does not parse reads as empty); without it that dialog shows 「系統判定：前面最近一位同意的關卡」; either way such a node's return is sent with `returnToNodeId: null` so the engine decides the target (a missing or out-of-date `activityLogs` never causes a 409), and every other return mode sends what it did before; props add `fill` / `onFillApproveError` for the approver-fill state (`onFillApproveError(message, formDataIssues)`: the second argument is the refusal's structured `FormDataIssue[]`, `[]` when the error carries none; the container places each issue on its field by path and falls back to the message when one does not resolve), and `onDecidingChange` so a container that renders the decision buttons itself re-enables them when a decision settles; handle adds `canAddSignerCurrentTask` / `openAdhocModal(mode)`, props add `adhocDirectives`; the add-signer dialog of the two signing modes (`COUNTERSIGN`, `PRE_APPROVAL`) has a 「查詢方式」 select, 「姓名或信箱」 (default; the original name search, unchanged), 「依部門」 or 「依職位」: pick an org unit through `searchOrgUnitOptions`, optionally tick 「含下層部門」 and press 「加入這個部門的人」 to call `listAdhocTargetCandidates` and add everyone it returns to the signer list, where each person can still be removed one by one; 「依職位」 picks a position through `searchAdhocTargetPositionOptions` (with the current task id; there is no sub-unit tick) and 「加入這個職位的人」 calls `listAdhocTargetCandidates({ taskId, positionId })` the same way, sharing the button state, the notice line, the stale-result drop and the merge into the latest list with the org unit mode (the notices say 「這個職位…」 / 「範圍較小的職位」). The button is loading and disabled while the lookup runs, and so is the dialog's submit. The result merges into the latest list, de-duplicated by id with the earlier entry kept, so someone removed while the lookup ran does not come back. A lookup that returns after the dialog closed, the lookup mode switched or a newer lookup started is dropped. Every outcome (added N, M of them already on the list, nobody found, more than 200 people, failure, 「無法取得人員資料」 for a host without a member directory) shows in a line inside the dialog, never in the page error line. Switching the lookup mode clears only the lookup, not the signers already added; two or more signers show 「多人加簽時，所有人都要核准。」), `InstanceSignaturesSection` (optional `memberProfilesById` names the signers, otherwise the member code shows; optional `loadState`, default `'loaded'`, as for the attachments section), `InstanceHistorySection` (optional `formSchema` names the fields an approval filled in; optional `taskDecisions` matches each decision row to its own decision), `InstanceWebhookDeliveriesSection` (status, attempts, last error and a confirmed retry for attempted `FAILED` rows) and their `*Props`. When `showTasks` and `showHistory` are both on, the two are drawn last on the page in one foldable 「任務與歷程」 section (open by default), titled `h2` with 「任務」 and 「歷程」 as `h3` under it. `InstanceTasksSectionProps.onError?: () => void` is called each time the section reports an error (the page unfolds the section on it); `titleComponent?: 'h2' \| 'h3'` (default `h2`) on `InstanceTasksSectionProps` and `InstanceHistorySectionProps` sets the element of that title | `@xyflow/react`, `dagre`, `react-pdf`, `pdfjs-dist` (attachment preview). |
| `views/instances/new` | `InstanceNewView` | medium |
| `views/templates/designer` | `TemplateDesignerView`, `TemplateDesignerViewProps` (non-embedded it renders the template workspace: tabs 基本設定 / 申請表單 / 簽核流程 / 欄位權限 / 檢查與發布 kept in `?tab=`, the template's own form edited inline, 版本紀錄 drawer, publish gated on at least one form field and one approval step; supports `embedded` / `formSchemaOverride` / `initialWorkflowDefinition` / `initialInitiatorPolicyCel` / `onWorkflowChange` / `onInitiatorPolicyChange` for wizard reuse, and `initialLaunchMode` / `onLaunchModeChange` for the 「發起方式」 setting, ADR 27 §5; `initiatorOrgUnitScopeEnabled` mirrors the API host's option of that name (page shim env `BPM_INITIATOR_ORG_UNIT_SCOPE_ENABLED`) and enables the 主管只從這些組織找 checkbox under 指定組織 / 指定職位, which writes `scopeManagersToInitiatorPolicyOrgUnits` (disabled with a tooltip while off); `excludeNodeActorsAllowSkippableStages` mirrors the API host's `BPMRootModule` option of that name, page shim env `BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES`, released in v0.25.0; `emailNotificationsEnabled` (released in v0.32.0) says the API host sends email, page shim env `BPM_EMAIL_NOTIFICATION_ENABLED`: while off, 通知方式 of an approval stage and 同時寄 Email of a 知會 node are hidden unless the template already stores the email channel; `assistantLinks` lists host pages the AI assistant may offer as 前往 buttons) | `@xyflow/react`, `@codemirror/*`, `dagre`, `@hello-pangea/dnd`, `ai`, `@ai-sdk/react` (the AI assistant is hidden by default but `WorkflowChatDrawer` is a static import, so both are needed to build) |
| `views/templates/categories` | `TemplateCategoriesView` | normal |
| `views/templates/versions` | `TemplateVersionsView` | normal |
| `views/forms/builder` | `FormBuilderView` — controlled panel (`value` / `onChange`; optional `selectedFieldKey` / `onSelectedFieldKeyChange` and `viewMode` (`design` / `desktop` / `mobile`) / `onViewModeChange` let a host select a field or switch the canvas view and read them back — the template workspace's AI assistant uses them; `templateId` / `formDefinitionId` (ADR 25): with either given, the builder checks the `filterable` fields against existing instances and shows the issues, never blocking a draft; no standalone page mode). Lays out three panes — a grouped field library (click to add, or drag onto the canvas / the bottom drop zone), a grid canvas that places fields side by side by `FormLayoutItem.width` with a floating width / duplicate / delete toolbar on the selected field and a 設計 / 預覽（桌機）/ 預覽（手機）switch, and a properties pane with 內容 / 驗證 / 條件 sub tabs and a 進階（系統整合）section (field key, filterable, store-only, 檢視表單 JSON dialog); a condition is one or more `&&`-joined rules. Embedded by the template designer and compose wizard; its option-field editor loads the host catalog, filters by capability, edits field/constant bindings, preserves references on field rename, and requires confirmation for source/mode/dependent-field impact before applying changes | `pdfjs-dist`, `@codemirror/*`, `@hello-pangea/dnd` |
| `views/forms/renderer` | `FormRenderer`, `FormRendererView`, `FormRendererProps` (optional `fieldAccess`: per top-level field `{ visible, editable }` from `resolveFieldAccess`; a listed field overrides `readonly`, an unlisted one follows it; optional `fieldLabelMarkers`: per top-level field a marker shown after the label, e.g. 本關補填; `onDataSourceStateChange(fieldKey, state)`, whose `state.selectedOptions` holds the options behind a top-level field's value, as far as the field knows them), `FormRendererDataSourceContext`, `FormDataSourceFieldState` (now carries `canRetry`, false when there is no query to re-issue; `onOpen()` (released in v0.21.3): call when the menu opens — a search-only control (AutoComplete, flat or in a table cell) loads its first page there and does nothing once that page is loaded, while `onReachBottom` keeps one identity for the life of the field and always pages with the latest cursor, so a menu that captured the handler before its first page still loads the next one; `loadingNextPage` (released in v0.21.3): true while the pending query is a next page — the renderer then withholds `loading` from an async AutoComplete, which would otherwise empty its list while paging; optional `selectionExpired` (Phase 23 P5, released in v0.20.0): true when a held value was re-resolved after an `EXPRESSION` binding's inputs changed and the host no longer accounts for it — the status is `INVALID` and `readFormDataSourceFieldStatusMessage()` answers the host's `FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` copy; `FormRendererProps.onDataSourceStateChange` now passes it along with `hasValue` / `invalidValues` / `status`, so a page's submit banner can give the same sentence), `UseFormDataSourceFieldInput` (adds the table-cell inputs `fieldPath`, `snapshotKey` and `row`), `UseFormDataSourceFieldRow`, `useFormDataSourceField()`, `readFormDataSourceFieldStatusMessage()`, `isFormDataSourceFieldSubmissionBlocked()`, `readFormDataSourceSubmissionBlockMessage()` (picks wait-vs-fix copy for a refused submission; a blocked state with `selectionExpired` answers the same `FORM_DATA_SOURCE_VALUE_NOT_RESOLVED` copy as the field, Phase 23 P5, released in v0.20.0), `FormRendererProps.attachments` / `onDownloadAttachment` / `onFileUploadStateChange`, `FormRendererAttachment`, `FileUploadFieldState`, `readFileUploadSubmissionBlockMessage()` (wait-vs-retry copy while a `file_upload` field is uploading or holds a failed upload), `FormRendererTableAccess` (`{ editableColumns: readonly string[], lockRows: boolean }`) and optional `FormRendererProps.tableAccess` (per table field name: which columns the approver may edit and whether the row add and delete actions are locked; a table listed here follows only the form-wide `readonly`, not `fieldAccess`; used for column-mode approver fill, ADR 27 §4(a)) | normal |
| `views/admin/users` / `orgs` / `delegations` | `AdminUsersView` / `AdminOrgsView` / `AdminDelegationsView` | orgs carries `OrgUnitTreeDraftEditor` |
| `views/admin/webhook-endpoints` | `AdminWebhookEndpointsView` (database-managed notify webhook endpoints: create / edit / new version / disable / rotate secret / test send / change history; values write-only) | — |
| `views/admin/stuck-instances` | `AdminStuckInstancesView` (instances that could not move on to their next stage, one row each with the reason and who has to press again; the only action is cancel, through `StuckInstanceCancelModal` — a required reason, and a notice that the applicant is notified with it), `StuckInstanceCancelModal` | — |
| `views/settings/notifications` | `SettingsNotificationsView`, `SettingsNotificationsViewProps` (`emailNotificationsEnabled?: boolean`: left out, Email 通知 and Email 頻率 are shown and the page asks the API with `readNotificationEmailEnabled()`, adding a note when it sends no email; `true` shows them without asking; `false` hides them and keeps the stored values). 勿擾時段 edits `quietHoursStart` / `quietHoursEnd` and saves with its own button; one empty field or two equal times are refused | normal |

## Pages (Next.js Server Component shims)

21 subpaths. Each exports `{ default, metadata }`. Consumer's `app/<route>/page.tsx`:

```ts
export { default, metadata } from '@rytass/bpm-core-react/pages/<feature>';
```

| Subpath | Route | Async | Async reason |
|---|---|---|---|
| `pages/root` | `/` | No | server-side `redirect('/dashboard')` |
| `pages/login` | `/login` | Yes | reads `?next=` |
| `pages/dashboard` | `/dashboard` | No | — |
| `pages/inbox` | `/inbox` | No | — |
| `pages/sent` | `/sent` | No | — |
| `pages/cc` | `/cc` | No | — |
| `pages/search` | `/search` | No | — |
| `pages/delegations` | `/delegations` | No | — |
| `pages/instances/detail` | `/instances/[id]` | Yes | `params.id` → `instanceId` |
| `pages/instances/new` | `/instances/new` | Yes | reads `?templateId=` and `?copyFrom=` |
| `pages/templates` | `/templates` | No | — |
| `pages/templates/categories` | `/templates/categories` | No | — |
| `pages/templates/compose` | `/templates/compose` | Yes | Redirect only (BREAKING in the next release): the compose wizard was removed, and the page answers `redirect('/templates?create=1')`, where the template list opens its 建立模板 modal. Kept so hosts that still mount it and old links keep working |
| `pages/templates/designer` | `/templates/[id]/designer` | Yes | `params.id` → `templateId` |
| `pages/templates/versions` | `/templates/[id]/versions` | Yes | `params.id` → `templateId` |
| `pages/settings/notifications` | `/settings/notifications` | No | — |
| `pages/admin/users` | `/admin/users` | No | — |
| `pages/admin/orgs` | `/admin/orgs` | No | — |
| `pages/admin/delegations` | `/admin/delegations` | No | — |
| `pages/admin/webhook-endpoints` | `/admin/webhook-endpoints` | No | — |
| `pages/admin/stuck-instances` | `/admin/stuck-instances` | No | — |

---

## Appendix: remaining exports (names only)

Each name below is exported by the entry point named in its heading but has no row in a table above. The definition file is the source of truth for its signature. Names are grouped by entry point so the inventory stays complete.

### `@rytass/bpm-core-shared`

`WorkflowDirectory`, `WorkflowDirectoryItem`

### `@rytass/bpm-core-shared/workflow-toolset`

`WorkflowDirectory`, `WorkflowDirectoryItem`

### `@rytass/bpm-core-nestjs-module`

`AttachmentStorage`, `BPMDatabaseConnectionOptions`, `CelEvaluationContext`, `DelegationResolution`, `DelegationResolutionContext`, `SignTaskDecisionInput`, `SignatureModuleAsyncOptions`, `buildBPMDataSourceOptions`, `buildDataSourceOptionsFromVaultEnv`, `calculateTaskSlaDueAt`, `createLocalAttachmentStorage`, `resolveAttachmentControllerPath`

### `@rytass/bpm-core-nestjs-module/attachment`

`AttachmentStorage`, `createLocalAttachmentStorage`, `resolveAttachmentControllerPath`

### `@rytass/bpm-core-nestjs-module/database`

`BPMDatabaseConnectionOptions`, `buildBPMDataSourceOptions`, `buildDataSourceOptionsFromVaultEnv`

### `@rytass/bpm-core-nestjs-module/condition`

`CelEvaluationContext`

### `@rytass/bpm-core-nestjs-module/delegation`

`DelegationResolution`, `DelegationResolutionContext`

### `@rytass/bpm-core-nestjs-module/notification`

`calculateTaskSlaDueAt`

### `@rytass/bpm-core-nestjs-module/signature`

`SignTaskDecisionInput`, `SignatureModuleAsyncOptions`

### `@rytass/bpm-core-client/form`

`isFormRendererFieldReadonly`, `isFormRendererFieldRequired`, `readConditionOperatorOption`, `readDefaultConditionValue`

### `@rytass/bpm-core-client/workflow`

`ApprovalInstancesPageResult`, `readAttachmentPreviewUrl`

### `@rytass/bpm-core-react/next`

`BPMNextProvidersProps`

### `@rytass/bpm-core-react/views/instances`

`InstanceNewViewProps`

### `@rytass/bpm-core-react/views/instances/detail`

`InstanceAttachmentsSectionProps`, `InstanceFormSectionFill`, `InstanceFormSectionProps`, `InstanceHistorySectionProps`, `InstanceSignaturesSectionProps`, `InstanceTasksSectionFill`, `InstanceTasksSectionProps`, `InstanceWebhookDeliveriesSectionProps`

### `@rytass/bpm-core-react/views/instances/new`

`InstanceNewViewProps` (`templateId?`, `copyFromInstanceId?`, `initiatorOrgUnitScopeIds?`)

### `@rytass/bpm-core-react/views/templates`

`TemplateCategoryOption`, `TemplateVersionsViewProps`, `CREATE_TEMPLATE_QUERY_PARAM` (`'create'`; `?create=1` on the template list opens the 建立模板 modal)

### `@rytass/bpm-core-react/views/templates/versions`

`TemplateVersionsViewProps`

### `@rytass/bpm-core-react/views/forms/builder`

`FormBuilderViewProps`

---

## Quick statistics

Counts come from the TypeScript export scan of each package's entry points at the version above. "Distinct exported names" counts distinct names across all of a package's entry points, so a name re-exported by several entry points is counted once per package.

| Package | Subpaths (excluding root) | Distinct exported names |
|---|---|---|
| `@rytass/bpm-core-shared` | 7 | 225 |
| `@rytass/bpm-core-nestjs-module` | 16 | 431 |
| `@rytass/bpm-core-client` | 4 | 281 |
| `@rytass/bpm-core-react` | 46 | 98 |
