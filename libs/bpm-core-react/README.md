# @rytass/bpm-core-react

React provider / hook / view components for the Rytass BPM approval workflow stack.

This package composes [`@mezzanine-ui/react`](https://www.npmjs.com/package/@mezzanine-ui/react) primitives with the BPM domain logic in [`@rytass/bpm-core-client`](https://www.npmjs.com/package/@rytass/bpm-core-client) and [`@rytass/bpm-core-shared`](https://www.npmjs.com/package/@rytass/bpm-core-shared) so a consumer can wire up the full BPM admin UI by re-exporting page modules from their Next.js App Router.

Form views understand the additive `autocomplete` and option-source schema
variants while preserving primitive single-value and multiple-value payloads.
Dynamic registry queries and server-side validation remain behind the BPM
client/core runtime boundaries; React controls do not call external sources
directly. Pass a `dataSourceContext` with `kind: 'preview'` for designer
preview or a published-template/instance `kind: 'runtime'` context for an
editable form. Read-only instance rendering should omit the runtime context
and pass `optionSnapshots` so historical labels remain available without a
network query.

The controlled `FormBuilderView` loads only the host-registered DataSource
Catalog. It filters sources by control capability, supports typed field and
constant parameter bindings, preserves bindings when a field key is renamed,
and asks for confirmation before switching the selection mode, replacing an
already-configured DataSource, or removing a field used by another dynamic
field. Picking a source applies at once; switching away from a configured
source drops its bindings. The editor can send the complete schema to the
server-side lint contract before publishing.

## Status

The current version is in `package.json` and `CHANGELOG.md` (the packages
share one version number under `nx release`).

Version 0.4.0 was a breaking release that dropped the bundled navigation shell:
BPM views no longer wrap themselves in an `<AppLayout>` / Mezzanine `<Navigation>`,
and the host owns the layout chrome. The 0.4.0 entry in `CHANGELOG.md` has the
migration walkthrough. Host-facing widgets in the root barrel are `useBPMMember`,
`useBPMLogout`, and `<BPMNotificationBellButton />`. For a host integration
recipe, see `docs/integration-guide.md`.

## Install

```bash
pnpm add @rytass/bpm-core-react @rytass/bpm-core-client @rytass/bpm-core-shared @mezzanine-ui/react @mezzanine-ui/icons
```

Required peers: `react` / `react-dom` 18+, `@mezzanine-ui/react`, `@mezzanine-ui/core`
and `@mezzanine-ui/icons` `>=1.0.0` (this workspace develops against Mezzanine
1.7.0, pinned in the root `package.json`), plus `@rytass/bpm-core-client` and
`@rytass/bpm-core-shared` at the same version. Every other peer is declared
optional in `package.json` → `peerDependenciesMeta` and is needed only by the
feature that imports it:

- `next` (>=15) — the `pages/*` and `next/*` subpaths; framework-agnostic
  consumers can use `views/*` directly with their own router adapter.
- `@xyflow/react`, `dagre` — the flow designer and flow diagrams.
- `@hello-pangea/dnd` — drag-and-drop in the form builder.
- `@uiw/react-codemirror`, `@codemirror/view`, `@codemirror/lang-json` — JSON editors.
- `react-pdf` (>=10), `pdfjs-dist` (`^5.4.296 || ^6.3.289`) — PDF preview.
- `ai` (>=6), `@ai-sdk/react`, `@ai-sdk/openai` — the designer AI assistant.

`package.json` is the authoritative list.

### Next.js + pnpm setup (conditional)

`transpilePackages` is **not required by default**. The published packages ship
compiled `dist/` output with `exports` maps. This repository's `apps/client`
does not set `transpilePackages` (`apps/client/next.config.js`) and imports the
libraries through tsconfig path aliases to their source.

Add the setting only if your build reports an unresolved transitive import
under pnpm strict mode, for example `@rytass/bpm-core-client/workflow` imported
from inside `node_modules/.pnpm/...`. This README has **not** reproduced that
failure against the published packages; treat the snippet below as the workaround
to try in that case, not as a requirement.

```js
/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // Include the sibling packages too — BPM views import from
  // `@rytass/bpm-core-client/workflow`, `/organization`, `/template`,
  // `/form` and re-export shared types from `@rytass/bpm-core-shared`.
  // pnpm strict mode + Turbopack rejects the transitive resolution
  // without each entry listed explicitly.
  transpilePackages: [
    '@rytass/bpm-core-react',
    '@rytass/bpm-core-client',
    '@rytass/bpm-core-shared',
  ],
};
```

### Content Security Policy (conditional)

The case pages check text field formats in a Web Worker started from a `blob:`
URL, so a designer's pattern that backtracks cannot freeze the page. If your
host sets a Content Security Policy, allow `worker-src blob:` (or `script-src
blob:` where `worker-src` is not set). Without it the check falls back to the
main thread with no time limit; submitting still works.

### Designer feature flags (Next.js host env)

The designer page shim (`pages/templates/designer`) reads these server-side
environment variables. Set them in the host's `.env.local` or deployment config.

- `BPM_AI_ASSISTANT_ENABLED=true`: shows the designer AI assistant. It is hidden
  by default. It also needs `OPENAI_API_KEY` (server-only); without the key the
  toggle shows as a disabled placeholder.
- `BPM_TEMPLATE_DRY_RUN_ENABLED=false`: hides the 試跑 (dry-run) button. The
  button is shown by default; only the exact value `'false'` hides it.
- `BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES=true`: set it only when the API
  host sets `BPMRootModule` `excludeNodeActorsAllowSkippableStages: true`. The
  不可與前關同一人 picker then also offers stages that can be skipped,
  matching that host's publish check. Off by default.
- `BPM_INITIATOR_ORG_UNIT_SCOPE_ENABLED=true`: set it only when the API host sets
  `BPMRootModule` `initiatorOrgUnitScopeEnabled: true`. The 主管只從這些組織找
  checkbox under 誰可以發起 (指定組織 / 指定職位) is then usable; otherwise it
  shows disabled with a tooltip. Off by default.
- `BPM_EMAIL_NOTIFICATION_ENABLED=true`: set it only when the API host sends email
  (`BPMRootModule` `notificationEmailEnabled`). The 通知方式 of an approval stage
  and 同時寄 Email of a 知會 node then appear; otherwise they are hidden unless the
  template already stores the email channel. Off by default.

The 逾期後 choices of an approval stage need no variable: the designer asks the
API which SLA timeout actions it has on (`enabledSlaTimeoutActions`) and marks
the others without holding them back.

For direct control, `TemplateDesignerView` accepts `showAiAssistant`,
`aiAssistantAvailable`, and `showDryRun` props.

## Usage

### Host integration shape

BPM ships **page bodies, providers, and widgets** — never a full layout.
The host wires its own `<Layout>` / `<Navigation>` (or its own design
system equivalent), then drops BPM widgets and views into the slots:

```tsx
// app/layout.tsx
import { BPMNextProviders } from '@rytass/bpm-core-react/next';
import { MyHostLayout } from './host-layout';

export default function RootLayout({ children }) {
  return (
    <html lang="zh-TW"><body>
      <BPMNextProviders>
        <MyHostLayout>{children}</MyHostLayout>
      </BPMNextProviders>
    </body></html>
  );
}
```

```tsx
// app/host-layout.tsx
'use client';
import {
  BPMNotificationBellButton,
  useBPMLogout,
  useBPMMember,
  useBPMRoutes,
  useRouterAdapter,
} from '@rytass/bpm-core-react';

export function MyHostLayout({ children }) {
  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const member = useBPMMember();
  const logout = useBPMLogout();
  return (
    <div className="grid grid-cols-[240px_1fr]">
      <aside>
        <h1>My Console</h1>
        <ul>
          <li><a href={routes.dashboard()}>工作台</a></li>
          <li><a href={routes.inbox()}>我的待簽</a></li>
          {/* …host's own nav items… */}
        </ul>
        <div className="flex items-center gap-2">
          <span>{member?.name}</span>
          <BPMNotificationBellButton />
          <button onClick={() => logout()}>登出</button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
```

The page shims under `pages/*` are unchanged — they remain one-line
`{ default, metadata }` re-exports and are mounted under the host
layout exactly like any other Next.js page:

```tsx
// app/inbox/page.tsx
export { default, metadata } from '@rytass/bpm-core-react/pages/inbox';
```

For an end-to-end reference layout (with the original 4-group BPM nav
structure, admin-only filtering, and member display), see
`apps/client/src/app/_components/host-layout.tsx` in the BPMCore repo.

### Framework-agnostic view

```tsx
'use client';
import { useRouter, usePathname } from 'next/navigation';
import {
  AuthProvider,
  RouterAdapterProvider,
} from '@rytass/bpm-core-react';
import { LoginView } from '@rytass/bpm-core-react/views/login';

function MyLoginPage() {
  const next = useRouter();
  const pathname = usePathname();
  return (
    <RouterAdapterProvider value={{ pathname, push: next.push, replace: next.replace }}>
      <AuthProvider>
        <LoginView brandTitle="My BPM" />
      </AuthProvider>
    </RouterAdapterProvider>
  );
}
```

For SPA / Remix / Tanstack Router hosts, supply a `RouterAdapter` that bridges your router primitives.

### Columns, search and sorting on the inbox

`InboxView` shows the pending tasks newest first. Give it `pendingList` to choose the columns of that tab, add a search bar and let people sort, for example to reach the tasks that have waited longest. It needs a server with the `inboxTaskPage` query. Columns of `kind: 'host'` are the ones the server's `BPMInboxColumnProvider` declares (see the `@rytass/bpm-core-nestjs-module` README).

```tsx
'use client';
import {
  InboxView,
  type InboxViewPendingList,
} from '@rytass/bpm-core-react/views/inbox';

const PENDING_LIST: InboxViewPendingList = {
  columns: [
    { kind: 'host', key: 'referenceNo', title: 'No.', sortable: true },
    { kind: 'builtIn', key: 'templateName', sortable: true },
    { kind: 'host', key: 'customerName', title: 'Customer', sortable: true },
    { kind: 'builtIn', key: 'arrivedAt', sortable: true },
    { kind: 'builtIn', key: 'initiatorName', sortable: true, priority: 2 },
    { kind: 'host', key: 'dueDate', title: 'Due', type: 'DATE', priority: 2 },
    { kind: 'task', key: 'status', priority: 2 },
    { kind: 'builtIn', key: 'caseTitle', priority: 3 },
    { kind: 'task', key: 'node', priority: 3 },
  ],
  defaultSort: { field: 'arrivedAt', direction: 'ASC' },
  searchFields: [
    { key: 'referenceNo', type: 'TEXT', placeholder: 'No.' },
    { key: 'initiatorName', type: 'TEXT', placeholder: 'Applicant' },
    { key: 'submittedAt', type: 'DATE', placeholder: 'Submitted' },
  ],
};

export default function InboxPage() {
  return <InboxView pendingList={PENDING_LIST} />;
}
```

- Pass `pendingList` from the first render: `defaultSort` is read only then, so a list that arrives later opens without it.
- Name a built-in column in `defaultSort`, not a host one. While the server cannot read the host's columns it refuses a sort by them, and the list would not open.
- A click on a sortable header goes ascending, descending, then back to `defaultSort`. Below 680px the list is cards, titled by the case title, and a dropdown sorts.
- From 680px up, priority 2 and 3 columns move into the expanded row when they do not fit. While a sortable column is there, the dropdown is shown too; it and the headers change the same sort.
- `overflow: 'scroll'` keeps every column on the table instead: each has its own width (`caseTitle` 240px unless given), the table scrolls sideways without widening the page, the row actions stay at the right, and `priority` is not read. Add `fixed: 'start'` to the first columns to keep them in view. Below 680px the list is still cards.
- Text typed through an input method is searched after the composition ends.
- The `type` of a search field must be the type of that column on the server: `TEXT` is a partial match, `DATE` a range of whole days.
- The tab badge counts every open task, searched or not.
- Without `pendingList` the view reads and draws what it did before.

### Ad-hoc directives on the instance detail page

The instance detail view ships UI for the four instance-scoped ad-hoc
directives (they never modify the workflow template). When the signed-in
member is the current task's approver, the page header shows:

- **會簽** / **加簽** — ad-hoc countersign (joins the next stage in
  parallel) and pre-approval (blocks the current stage until the added
  signer approves, with a rejection-behavior choice). Both buttons only
  appear when the template node sets `allowAddSigner: true`.
- **通知設定** — stage-end and instance-completion notifications to
  members or a webhook URL.

Ad-hoc tasks appear in the tasks table tagged 「（臨時會簽）」/「（臨時加簽）」,
and still-pending directives are listed under 「待生效的臨時設定」 where the
creator can withdraw them. No extra wiring is required — the feature works
wherever `InstanceDetailView` (or the `pages/instances/detail` shim) is
mounted, provided the backend module is up to date. The standalone
`InstanceTasksSection` component requires the `adhocDirectives` prop
(fetch with `listAdhocDirectives` from `@rytass/bpm-core-client/workflow`).
For pre-approvals requested with `holdRequester`, also set each directive's
`heldMemberId` from `readAdhocHeldMemberIds` (treat a failure as nobody);
without it the section cannot say whom a task waits for or offer the withdrawal.

### Signer recall on the instance detail page

When the host turns on `signerRecallEnabled` in the BPMCore module options
and the signed-in member has just approved a stage the next stage has not
acted on yet, the page header shows **取回重辦** next to 「取消案件」. The
button comes from the `recallableTaskId` query (`readRecallableTaskId` in
`@rytass/bpm-core-client/workflow`): it appears when the query returns a task
id and stays hidden when it returns `null`, when the host has the option off,
and when the server predates the query (the page reads it on its own, so an
old server never fails the page). It is re-read together with the instance, so
the button shows up right after the member approves in the tasks section.

The button opens a confirmation window (`SignerRecallModal`) that says the
next stage's task will be cancelled, the case returns to the member's stage,
and notifications already sent cannot be called back, with an optional
**取回原因** field. The window calls `recallTaskApproval` itself:

- **Success** closes the window and reloads the instance; the member's new
  task and the approve / return buttons come back.
- **Refused with a code** (`SIGNER_RECALL_*`, from
  `@rytass/bpm-core-shared/status`) shows a Chinese sentence for that code
  inside the window and turns the confirm button off, since the server has
  already judged the recall not possible. A code this version has no sentence
  for (one a newer server added) counts as a refusal too: the window shows
  「取回失敗，請重新整理後再試。」 and the confirm button is off all the same.
  The server's English `message` and the code are never shown.
- **Any other failure** (network error, old server: no code at all) shows
  「取回失敗，請重新整理後再試。」 and leaves the button usable for a retry.
- Closing the window after any failed attempt reloads the instance once, so a
  recall that is no longer possible stops being offered; closing it untouched
  does not reload.

The recall is written to the timeline as 「簽核者取回重辦」, with the reason
under 「取回原因」. No extra wiring is needed in the host.

### Copying a case (複製再發起)

The applicant of a case, in any state, sees **複製再發起** on its detail page
while its template can still be launched. It opens the launch page with
`?templateId=…&copyFrom=…`: the form of the version published now, filled
from that case. Nothing is created until the applicant submits.

Values are matched by `fieldKey` and copied only when the field kept its type
and single / multiple shape. A cell left blank in the old case stays blank;
only a table column added since takes its default. Not copied:

- attachments (they belong to the old case);
- fields and table columns an approver fills, in the old case's version or in
  the one published now;
- `readonly` / `hidden` fields;
- fields the old case did not show (`visibleWhen`);
- options the form no longer offers;
- data-source values bound (`FIELD`) to a `readonly` or `hidden` field, which
  could otherwise sit in a locked control.

A notice on the launch page names what has to be uploaded or filled in again,
and the fields that had a value and are no longer in the form.

The `pages/instances/new` shim reads `copyFrom` itself. A host with its own
launch page passes it on:

```tsx
<InstanceNewView
  copyFromInstanceId={searchParams.copyFrom ?? null}
  templateId={searchParams.templateId ?? null}
/>
```

The link comes from the optional `BPMRoutes.caseCopy`. The default adds
`copyFrom` to your own `caseNew(templateId)`, so spreading
`createDefaultBPMRoutes()` is enough (and if you wrap every entry in a function
that adds a prefix, the link gets the prefix too); a `BPMRoutes` written out in full shows
no button until it provides `caseCopy`.

### Mounting BPM under a non-root URL prefix

If your host already owns the `/` namespace (an ERP, an existing
admin console, etc.), wrap the BPM tree in `<BPMRoutesProvider>` and
override every internal cross-link to a prefixed path. The full
`BPMRoutes` contract has **20 entries** plus the optional `caseCopy` (which
follows `caseNew`, so it needs no override) — overriding only some leaves
the rest pointing at the unprefixed defaults, which usually 404s on
your host. Use a small factory to keep the override exhaustive:

```tsx
import {
  BPMRoutesProvider,
  createDefaultBPMRoutes,
  type BPMRoutes,
} from '@rytass/bpm-core-react/next';

function createPrefixedRoutes(prefix: string): BPMRoutes {
  const trim = prefix.replace(/\/$/, '');
  return {
    ...createDefaultBPMRoutes(), // safety net for any future routes
    dashboard:             () => `${trim}`,
    inbox:                 () => `${trim}/inbox`,
    sent:                  () => `${trim}/sent`,
    cc:                    () => `${trim}/cc`,
    search:                () => `${trim}/search`,
    delegations:           () => `${trim}/delegations`,
    notifications:         () => `${trim}/notifications`,
    caseDetail:    (id)         => `${trim}/instances/${id}`,
    caseNew:       (templateId) => templateId
      ? `${trim}/instances/new?templateId=${encodeURIComponent(templateId)}`
      : `${trim}/instances/new`,
    templates:             () => `${trim}/templates`,
    templateCompose:       () => `${trim}/templates?create=1`, // deprecated
    templateDesigner:   (id) => `${trim}/templates/${id}/designer`,
    templateVersions:   (id) => `${trim}/templates/${id}/versions`,
    templateCategories:    () => `${trim}/templates/categories`,
    notificationSettings:  () => `${trim}/settings/notifications`,
    adminOrgs:             () => `${trim}/admin/orgs`,
    adminUsers:            () => `${trim}/admin/users`,
    adminDelegations:      () => `${trim}/admin/delegations`,
    adminWebhookEndpoints: () => `${trim}/admin/webhook-endpoints`,
    adminStuckInstances:   () => `${trim}/admin/stuck-instances`,
  };
}

// In your layout:
<BPMRoutesProvider value={createPrefixedRoutes('/operations/approval')}>
  <BPMNextProviders>{children}</BPMNextProviders>
</BPMRoutesProvider>
```

`createDefaultBPMRoutes()` is the source of truth for the route shape;
spreading it first means new BPMCore versions that add routes never
silently regress your host.

## License

MIT
