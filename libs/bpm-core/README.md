# @rytass/bpm-core-nestjs-module

Embeddable NestJS module for BPM approval workflows.

This package provides the backend BPM domain layer: GraphQL resolvers, TypeORM
entities, migrations, workflow execution, approval tasks, form definitions,
approval templates, organization/member lookup contracts, delegation,
notifications, SLA handling, attachments, and decision signatures.

It is designed to be embedded into a host NestJS application. The host
application owns runtime infrastructure such as GraphQL setup, TypeORM
connection setup, auth/session handling, Vault or secret loading, member
directory integration, storage adapters, and deployment.

Form Definition parsing accepts the additive static/DataSource option-source
shape and performs structural publish lint for source XOR, selection mode,
direct bindings, duplicate parameters, field references, dependency cycles,
and dynamic default-value prohibition. Hosts can register versioned DataSources
through `BPMRootModule`; the runtime validates bindings, bounds provider calls,
and keeps transport details and credentials out of form JSON.

## Package Status

The released versions and their changes are listed in
[CHANGELOG.md](./CHANGELOG.md). Sections marked **unreleased** describe code
that is on `main` but not in any published version yet.

The package is intended for NestJS backend hosts. It does not include the
Next.js backoffice UI and does not provide a production auth system by itself.

Frontend / cross-framework consumers should use
[`@rytass/bpm-core-client`](../bpm-core-client/README.md) for the GraphQL
transport, REST auth client, and pre-baked typed operations against this
backend module.

## Install

```bash
pnpm add @rytass/bpm-core-nestjs-module @rytass/bpm-core-shared
pnpm add @nestjs/common @nestjs/core @nestjs/graphql @nestjs/typeorm graphql typeorm reflect-metadata
pnpm add pg
```

TypeORM must be 0.3.25 or later.

**TypeScript moduleResolution**: prefer `node16`, `nodenext`, or `bundler` in
your `tsconfig.json` so the package's `exports` field is honored. Classic
`moduleResolution: "node"` also works through the `typesVersions` fallback
shipped with this package, but is on TypeScript's long-term deprecation
path — new hosts should opt in to modern resolution.

If your host uses Apollo GraphQL:

```bash
pnpm add @nestjs/apollo @apollo/server
```

If your host uses Vault-backed database settings:

```bash
pnpm add @rytass/secret-adapter-vault-nestjs
```

## Runtime Responsibilities

`@rytass/bpm-core-nestjs-module` owns BPM domain behavior.

Your host application must provide:

- A NestJS application runtime.
- A configured `GraphQLModule`.
- A configured TypeORM `DataSource` / `TypeOrmModule`.
- Auth/session/JWT logic.
- A `BPMAuthContext` bridge from the request execution context.
- A member resolver for member metadata lookup (`memberResolverProvider`, or
  the `BPM_MEMBER_RESOLVER` provider it registers). It is optional: without one,
  BPM uses `DefaultBPMMemberResolver`, which shows raw member ids as names and
  empty emails. That keeps a new host booting; it is not an identity system.
- Optionally, an initiator `customFields` resolver (`initiatorCustomFieldsResolver`,
  or the `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER` token) when conditions or
  expression approvers read `initiator.customFields`: without one, a case
  started from a BPM page has `customFields: {}`. See "Initiator `customFields`".
- Attachment storage configuration when local storage is not acceptable.
- A dedicated worker or host dispatcher when email/webhook/SLA work should not
  run inside API replicas.
- Production secrets for attachment URL signing, signatures, SMTP, webhook, and Vault.

The package intentionally stores member IDs instead of owning user accounts.
Member profiles, roles, permissions, and email addresses are resolved by the
host.

## Quick Start

The host must wire the same authenticated member into both GraphQL context and
`BPMRootModule`. BPM expects host root-level routing — do **not** call Nest's
`setGlobalPrefix()`. BPM controllers (notably `AttachmentController`) hardcode
relative paths and use `attachmentRoutePrefix` to mount themselves; if you
want a prefix in production URLs, set `attachmentRoutePrefix` or push the
prefix into a reverse proxy.

A minimal host module looks like this:

```ts
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { BPMRootModule, BPM_MEMBER_RESOLVER, buildTypeOrmModuleOptions } from '@rytass/bpm-core-nestjs-module';
import { VaultModule, VaultService } from '@rytass/secret-adapter-vault-nestjs';
import type { Request } from 'express';
import { buildBPMAuthContextFromExecutionContext } from './bpm-auth-context';
import { HostAuthModule } from './host-auth.module';
import { HostBPMMemberResolver } from './host-bpm-member.resolver';
import { HostSessionService } from './host-session.service';

@Module({
  imports: [
    HostAuthModule,
    VaultModule.forRoot({
      path: process.env.VAULT_PATH ?? 'bpm_core/develop',
    }),
    TypeOrmModule.forRootAsync({
      imports: [VaultModule],
      inject: [VaultService],
      useFactory: buildTypeOrmModuleOptions,
    }),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [HostAuthModule],
      inject: [HostSessionService],
      useFactory: (sessionService: HostSessionService) => ({
        autoSchemaFile: true,
        context: async ({ req }: { readonly req?: Request }) => ({
          bpmAuthContext: await sessionService.readBPMAuthContextFromRequest(req),
          req,
        }),
        driver: ApolloDriver,
        path: '/graphql',
        sortSchema: true,
      }),
    }),
    BPMRootModule.forRoot({
      imports: [HostAuthModule],
      authContextFactory: buildBPMAuthContextFromExecutionContext,
      memberResolverProvider: {
        provide: BPM_MEMBER_RESOLVER,
        useExisting: HostBPMMemberResolver,
      },
    }),
  ],
})
export class AppModule {}
```

## Auth Context

BPM guards and mutations need the current BPM member. The host may provide the
context in the GraphQL context object and expose it through
`authContextFactory`.

```ts
import type { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { BPMAuthContext } from '@rytass/bpm-core-nestjs-module';

interface HostGraphQLContext {
  readonly bpmAuthContext?: BPMAuthContext | null;
  readonly req?: {
    readonly bpmAuthContext?: BPMAuthContext | null;
  };
}

export function buildBPMAuthContextFromExecutionContext(context?: ExecutionContext): BPMAuthContext | null {
  if (!context) {
    return null;
  }

  const graphqlContext = GqlExecutionContext.create(context).getContext<HostGraphQLContext | undefined>();

  return graphqlContext?.bpmAuthContext ?? graphqlContext?.req?.bpmAuthContext ?? null;
}
```

`BPMAuthContext` shape:

```ts
export interface BPMAuthContext {
  readonly memberId: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly permissions: readonly string[];
  readonly roles: readonly string[];
}
```

BPM also exports param decorators so host resolvers don't need to call
`authContextFactory` directly:

```ts
import { BPMAuthenticated, BPMCurrentAuthContext, BPMCurrentMemberId, type BPMAuthContext } from '@rytass/bpm-core-nestjs-module';

@Resolver()
class HostResolver {
  @Query(() => HostSummary)
  @BPMAuthenticated()
  hostSummary(@BPMCurrentAuthContext() auth: BPMAuthContext, @BPMCurrentMemberId() memberId: string): HostSummary {
    return buildHostSummary(auth, memberId);
  }
}
```

### Bring-your-own-host-auth (for hosts that already have auth)

The BPM React `<AuthProvider>` calls `POST /auth/login`, `GET /auth/me`,
and `POST /auth/logout` on the BPM API host and expects responses that
match the `ApiMember` shape (exported from `@rytass/bpm-core-client`):

```ts
interface ApiMember {
  readonly memberId: string;
  readonly email: string;
  readonly name: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
  readonly expiresAt: string; // ISO 8601
}
```

Status-code contract:

| Endpoint            | Success                  | Failure                                                          |
| ------------------- | ------------------------ | ---------------------------------------------------------------- |
| `POST /auth/login`  | `200` + `ApiMember` JSON | `401` (bad credentials) / `400` (validation)                     |
| `GET /auth/me`      | `200` + `ApiMember` JSON | `401` (no session — React client treats as anonymous, not error) |
| `POST /auth/logout` | `204` (or `200` empty)   | `401` ignored                                                    |

Session lifetime is owned by the host. The React `<AuthProvider>`
relies on `credentials: 'include'` plus an HTTP-only cookie issued by
the host on successful login — BPM does **not** issue cookies itself.

Hosts that already have their own JWT / cookie auth have two integration
patterns:

#### Pattern A — Extend the host API surface

Add `/auth/login`, `/auth/me`, `/auth/logout` controllers to your
existing NestJS host. Internally those endpoints call the host's
existing auth service (e.g. `MemberBaseService.login()`) and emit the
`ApiMember` shape. This is the simplest integration when BPM and the
host run on the same origin. Example for a member-base host:

```ts
@Controller('auth')
export class HostAuthController {
  constructor(private readonly memberBase: MemberBaseService) {}

  @Post('login')
  async login(@Body() input: LoginInput, @Res({ passthrough: true }) res: Response): Promise<ApiMember> {
    const { member, accessToken, refreshToken } = await this.memberBase.login(input);
    // Set the host's existing HTTP-only cookies; the React client will
    // forward them on subsequent /auth/me and /graphql calls.
    res.cookie('access_token', accessToken, { httpOnly: true, sameSite: 'lax' });
    res.cookie('refresh_token', refreshToken, { httpOnly: true, sameSite: 'lax' });
    return projectMemberToApiMember(member);
  }

  @Get('me')
  async me(@Req() req: Request): Promise<ApiMember> {
    const member = await this.memberBase.resolveCurrentMember(req); // throws 401 if no cookie
    return projectMemberToApiMember(member);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
  }
}
```

The `projectMemberToApiMember` helper is host-specific — map your own
member shape to BPM's expectations, project Casbin roles into the BPM
role-literal strings (see "Mapping from a host RBAC system" below),
and compute `expiresAt` from the token TTL.

```ts
function projectMemberToApiMember(member: HostMember): ApiMember {
  return {
    memberId: member.id,
    email: member.email ?? '', // ApiMember.email is `string`, not `string | null`
    name: member.name,
    roles: projectHostRolesToBPMRoles(member.roles), // [] if no admin/designer claim
    permissions: [], // optional — return [] if not used
    expiresAt: new Date(Date.now() + JWT_TTL_MS).toISOString(),
  };
}
```

Response status contract that BPM's React client expects:

| Endpoint            | Success                                        | Auth fail                                         | Validation fail |
| ------------------- | ---------------------------------------------- | ------------------------------------------------- | --------------- |
| `POST /auth/login`  | `200` + `ApiMember` JSON, set HTTP-only cookie | `401`                                             | `400`           |
| `GET /auth/me`      | `200` + `ApiMember` JSON                       | `401` (client treats as anonymous, **not error**) | n/a             |
| `POST /auth/logout` | `204` (or `200` with empty body)               | `401` ignored — client clears local state anyway  | n/a             |

`roles` and `permissions` MUST be arrays (use `[]` for no claim), not
`null` or `undefined` — the React client's `member.roles.includes(...)`
checks would crash otherwise.

The table above is the contract the React client needs. The reference host
(`apps/api`) answers `POST /auth/logout` with `200` and `{ "ok": true }`.

#### Pattern B — Run BPM on a separate auth host

When BPM lives on its own subdomain (e.g. `bpm.example.com`) separate
from the main app at `app.example.com`, you can run a thin wrapper
host that **only** owns the `/auth/*` endpoints and a session cookie
scoped to `*.example.com`. The BPM React client points at this
subdomain via `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_API_AUTH_URL`
(or `configureBPMClient` for server-side). The wrapper host
internally calls back to the main app to verify the user.

This pattern is heavier (cross-origin cookies, CORS) but lets the main
app stay completely decoupled from BPM's auth surface. Use it only
when a same-origin deployment is impossible.

#### Cross-host auth precedence

If the consumer wants the React client to skip the BPM auth entirely
and rely on the host's existing session check at the Next.js layer,
the simplest path is to **not mount `<AuthProvider>` from
`@rytass/bpm-core-react`** and instead implement a host-side
`useAuth()` shim that returns the host's session. This is rare — most
consumers find Pattern A simpler.

### Machine-to-machine authentication

Server-side scripts (org seeds, cron workers, integration tests) call
`configureBPMClient` to set the GraphQL base URL and optional default
headers, then must establish a session. Three patterns work:

#### Pattern 1 — Service member + login flow (recommended)

Create a dedicated BPM admin member (e.g. `bpm-sync@svc.example.com`),
store its credentials in Vault, and let the script call `loginApi`
during bootstrap. The login response sets an HTTP-only session cookie
that subsequent `requestGraphQl` calls automatically include.

```ts
import { configureBPMClient, loginApi } from '@rytass/bpm-core-client';

async function bootstrap(): Promise<void> {
  configureBPMClient({
    baseUrl: process.env.BPM_API_URL ?? 'http://localhost:17603',
    fetch: globalThis.fetch,
  });
  await loginApi({
    identifier: process.env.BPM_SYNC_IDENTIFIER!,
    password: process.env.BPM_SYNC_PASSWORD!,
  });
  // Subsequent calls to readOrganizationDashboard / createOrgUnit / etc.
  // automatically forward the session cookie.
}
```

Caveats: `globalThis.fetch` on Node 20+ does **not** maintain a cookie
jar across calls by default — set up one of:

- `undici`'s `Agent` with `cookies` enabled, then `setGlobalDispatcher(agent)`
- the `tough-cookie` + `node-fetch-cookies` pairing
- BPM's `configureBPMClient({ fetch: cookieAwareFetch })` injection

Without a cookie jar, the login succeeds but no subsequent call carries
the session. Most production deployments already use `undici` with
cookie support; verify before shipping.

#### Pattern 2 — Service token header (when supported by host)

If your wrapper host issues a long-lived service token (e.g. a JWT
signed with a known shared secret), pass it through
`configureBPMClient`'s `headers`:

```ts
configureBPMClient({
  baseUrl: process.env.BPM_API_URL!,
  headers: { Authorization: `Bearer ${process.env.BPM_SERVICE_TOKEN!}` },
});
```

### Dynamic form option DataSources

The host owns the actual ERP, database, or integration-bus implementation. It
registers one versioned catalog provider; a form stores only the source key,
version, and field/constant bindings:

```ts
import { BPM_FORM_DATA_SOURCE_REGISTRY, BPM_MEMBER_RESOLVER, BPMRootModule } from '@rytass/bpm-core-nestjs-module';
import { HostFormDataSourceRegistry } from './host-form-data-source.registry';

BPMRootModule.forRoot({
  formDataSourceRegistryProvider: {
    provide: BPM_FORM_DATA_SOURCE_REGISTRY,
    useClass: HostFormDataSourceRegistry,
  },
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
});
```

`formDataSources`, `previewFormFieldOptions` and
`previewResolveFormFieldOptions` are designer-only GraphQL queries.
`formFieldOptions` and `resolveFormFieldOptions` are authenticated runtime
queries whose source reference comes from the server's published form version
or returned-instance snapshot; each requires exactly one of `templateId` or
`instanceId`. Missing registry versions, unsupported controls, incomplete
bindings, provider failures, and over-limit results return stable DataSource
error codes.

The two `*Resolve*` queries are read-only: they confirm already-selected values
and report the ones the source can no longer account for in `unresolvedValues`
instead of failing, so a renderer can mark dead options individually. When a
required parameter still has no value, an option or resolve result comes back
with `waitingForFieldKeys` naming the fields to fill and no provider call is
made — only the server knows which bound parameters are required.

On submit, the engine resolves every selected DataSource-backed value on the
server and stores the returned labels, source version, binding hash, and
validation timestamp in `approval_instances.form_data_option_snapshot`. A
resubmit resolves outside the database transaction, then rechecks the
instance revision under the transaction lock before writing form data and its
snapshot atomically. This keeps historical labels readable even when a host
later removes a registry version, while changed bindings or an `ALWAYS`
revalidation policy still require a live provider call.

The repository wrapper host demonstrates the contract with
`ApiFormDataSourceRegistry` and the seeded `demo.cost-centers@1` family. Its
database table and reset ownership remain in `apps/api`; an external host should
replace that provider through `BPMRootModule.forRoot()` and keep its own source
data and authorization rules outside the BPM package.

This requires the wrapper host's auth middleware to honor `Authorization`
headers (member-base hosts can be configured to do so via
`authStrategy: 'jwt'` in addition to `cookieMode: true`).

#### Pattern 3 — Direct cookie injection (testing only)

For integration tests where you've already obtained a session cookie
out-of-band (e.g. from a Playwright fixture), pass it raw:

```ts
configureBPMClient({
  baseUrl: 'http://localhost:17603',
  headers: { Cookie: 'access_token=<jwt>; refresh_token=<jwt>' },
});
```

Do not use this in production scripts — cookies expire and the script
must handle refresh, which means you actually want Pattern 1.

### Coexisting with a host's existing `<AuthProvider>`

Many host applications (ERPs, custom admin panels) already mount
their own `<AuthProvider>` at the root of the Next.js tree. BPM's
`<AuthProvider>` (mounted indirectly via `<BPMNextProviders>`) is a
**separate context** that only tracks BPM session state. The two do
not conflict — they coexist as parallel React contexts:

```tsx
// app/layout.tsx — host's root layout (untouched)
import { HostAuthProvider } from '@your-host/auth';

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <HostAuthProvider>{children}</HostAuthProvider>
      </body>
    </html>
  );
}

// app/operations/approval/layout.tsx — BPM sub-tree
('use client');
import { BPMNextProviders } from '@rytass/bpm-core-react/next';

export default function ApprovalLayout({ children }) {
  return <BPMNextProviders loginPath="/login">{children}</BPMNextProviders>;
}
```

Rules of thumb:

- **Scope `<BPMNextProviders>` to the BPM sub-tree** — never put it at
  the root. Otherwise every host page goes through BPM's auth gate,
  which redirects unauthenticated users to BPM's `/login`.
- **BPM auth and host auth share the cookie jar** when same-origin.
  If `<BPMNextProviders loginPath="/login">` and the host's auth share
  `/login`, the same login form can satisfy both — implement the host
  login endpoint to also satisfy `/auth/login` from BPM's contract.
- **Do not import `<AuthProvider>` from `@rytass/bpm-core-react`
  directly** if you've already mounted `<BPMNextProviders>` —
  double-wrapping creates redundant `/auth/me` polls.

## Role and Permission Contract

BPM guards inspect `BPMAuthContext.roles` and `BPMAuthContext.permissions` with
exact-string matching. The host must inject one of the following strings to
clear admin / designer guards; otherwise BPM resolvers reject with
`ForbiddenException`.

| Tier          | Accepted roles or permissions                                                                                                                                                                 | Guards / decorators / helpers                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Admin         | `roles: ['BPM_ADMIN']`; or `permissions` contains one of `bpm:*`, `bpm:admin`, `bpm.admin`, `bpm:admin:*`                                                                                     | `BPMAdminGuard`, `@BPMAdminOnly()`, `isBPMAdmin(authContext)`          |
| Designer      | Includes admin; or `roles: ['BPM_DESIGNER']`; or `permissions` contains one of `bpm:design`, `bpm.design`, `bpm.form.design`, `bpm.template.design`, `bpm:form:design`, `bpm:template:design` | `BPMDesignerGuard`, `@BPMDesignerOnly()`, `isBPMDesigner(authContext)` |
| Authenticated | `BPMAuthContext.memberId` is non-empty                                                                                                                                                        | `BPMAuthenticatedGuard`, `@BPMAuthenticated()`                         |

`@BPMAdminOnly()` and `@BPMDesignerOnly()` already chain
`BPMAuthenticatedGuard`. The host does not need to add `@BPMAuthenticated()`
on top of them.

A designer who is not an administrator can open the template designer and the
compose wizard: the three organization reads those pages load (`orgUnits`,
`positions`, `memberships`) sit in the `@BPMDesignerOnly()` resolver
`OrganizationDirectoryQueries`. Every other organization read (manager rules,
the summary, the `*Count` queries, `orgUnit`, `resolvedManager`) stays in the
administrator-only `OrganizationQueries`. Everything that changes
the organization, a membership or a manager rule, every task reassignment
(`reassignTask`, `reassignMemberTasks`) and every webhook endpoint management
operation stays administrator-only.

`memberships` and `membershipCount` take an optional `searchText` that finds
people by part of their name, email or member id, plus whatever the host's
`BPMMemberResolver.search` returns for it (an employee number, for instance).
Deactivated members are found by name, email or member id, so an
administrator can clear their memberships; finding them by employee number
needs a host `search` that returns deactivated members, or a name that holds
the number.

### Who can read a case

Reading a case (`approvalInstance`, and every read that opens one first: tasks,
decisions, tokens, activity, ad-hoc directives, form data-source lookups,
`signatures` and `verifySignatureChain`) needs one of these, or it answers 404:

- **Taking part**: initiator, the member who submitted on the initiator's
  behalf, an assignee or original assignee, a candidate or original candidate,
  or a decider. The single-case read also counts a member who received a
  notification for the case and a holder of a supplement position; the case
  list (`approvalInstances`, its counts, the dashboard) does not.
- **Read-all**: role `BPM_ADMIN`, or permission `bpm:*`,
  `bpm.workflow.read_all`, `bpm:workflow:read_all` or `workflow.read_all`. That
  is the whole set. The admin guard strings `bpm:admin`, `bpm.admin` and
  `bpm:admin:*` pass `@BPMAdminOnly()` but are **not** read-all.
- **A viewer grant**: an administrator named the reader's org unit or position
  on the case's template. Read only; see "Template viewer grants" below. The
  form data-source lookups are the exception among the reads above: they do not
  apply viewer grants.

A host can name templates on which neither read-all nor a viewer grant opens
the case, so the reader is held to taking part: `workflowReadPolicy` (runtime option) or
`workflowReadPolicyProvider` (wiring option, token `BPM_WORKFLOW_READ_POLICY`;
the provider wins). It is asked for a reader with read-all, for a reader a
viewer grant names (read-all or not), by the administrator cancel and by grant
administration (only adding, copying and "may this template have grants";
listing, revoking and counting do not ask, so revoking works while the policy is
down), so it **must not answer `[]` merely because the reader lacks
read-all**, or a granted reader opens the template it meant to exclude. The
policy is asked once per service read, and one GraphQL
request can make several reads (a case page reads the instance, its tasks,
tokens and activity), so cache the answer per request on the host if it is
costly. It fails closed: a throw, no answer within `workflowReadPolicyTimeoutMs`
(default 5000) or a malformed answer is a 503
`BPM_WORKFLOW_READ_POLICY_FAILED` / `BPM_WORKFLOW_READ_POLICY_TIMEOUT`, never a
read of a case the reader takes no part in (the single-case read still opens a
case for a participant when the policy fails; the lists of a read-all reader
answer 503). For a reader without read-all who holds a grant, the lists, counts
and batch reads leave the grants out instead, and the single-case read answers
503 only for a case of a granted template the reader takes no part in.
Attachments (list, download, preview) answer 503 only if the case's template is
granted to the reader and they are not a participant, read-all or not; otherwise
they answer as before. The administrator cancel (`adminCancelApprovalInstance`) asks the policy
directly, whatever read-all the administrator holds: it answers 404 only for a
case of a template the policy names where the administrator takes no part, and
nothing for a policy that answers `[]`. It does not cover the administrator maintenance lists
(`stuckApprovalInstances` and the like show titles and ids, and still list a
case of an excluded template, though cancelling it from there answers 404 for
an administrator who takes no part), `workflowWebhookDeliveries`
(`lastErrorDetail` can echo the receiver's response), or an administrator
making themselves a participant (reassigning a task to themselves, or
`createDelegationRule` for any member), or naming their own org unit or
position in a viewer grant (read only, and never on an excluded template).
Attachment downloads are open to participants and viewer grants only; read-all
does not open them. See `docs/11-consumer-quickstart.md` §2g.

#### Template viewer grants (unreleased)

An administrator can name org units (optionally with their sub-units) and
positions that may **read** every case of one approval template, old and new,
in any state. A grant takes effect at once, needs no publish, and gives no
right to decide, upload or cancel. Membership counts when it is in effect today
in `organizationTimeZone`. A template the read policy excludes cannot be given
grants, and grants made before the exclusion give nothing.

- **Calling the engine directly:** grants are ignored unless the read scope
  sets `includeTemplateViewerGrants: true`. The library's own GraphQL queries
  set it. Never set it on a path that writes, and do not derive it from data on
  your auth context.
- **Rebuilding a template:** grants belong to a template id. Call
  `TemplateViewerGrantService.copyGrants(fromTemplateId, toTemplateId, actor,
  manager?)` so the new template keeps them. Then revoke the retired
  template's grants (`listGrants` and `revokeGrant`): copying leaves them live,
  and they keep blocking `deleteOrgUnit` and `deletePosition`.
- **The member count** (`countQualifiedMembers`) counts memberships in effect,
  also of members who have since been deactivated.
- **Membership editing gives access:** anyone who can edit memberships can
  place a member in a listed unit or position.
- **Already issued attachment URLs** stay valid until they expire, also after a
  grant is revoked.
- **Fields hidden by the form** are still returned to a reader a grant names.
- `deleteOrgUnit` and `deletePosition` are refused while a live grant names the
  target; revoke the grant first.

### Mapping from a host RBAC system (e.g. Casbin)

BPM does not call the host's RBAC engine — it reads exact-string `roles`
and `permissions` arrays off `BPMAuthContext`. Hosts using Casbin /
Permify / OPA must **project their grouping policy** into the BPM
literals inside their `authContextFactory`. A worked Casbin example:

```ts
import { Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { CASBIN_ENFORCER, type CasbinEnforcer } from '@your-host/auth';
import type { BPMAuthContext } from '@rytass/bpm-core-nestjs-module';

const HOST_TO_BPM_ROLES: Readonly<Record<string, string>> = {
  approval_admin: 'BPM_ADMIN',
  approval_designer: 'BPM_DESIGNER',
};

@Injectable()
export class BPMAuthContextFactory {
  constructor(@Inject(CASBIN_ENFORCER) private readonly enforcer: CasbinEnforcer) {}

  async build(ctx: ExecutionContext): Promise<BPMAuthContext | null> {
    const req = GqlExecutionContext.create(ctx).getContext<{
      req?: { member?: { id: string; email: string; name: string } };
    }>().req;
    const member = req?.member;
    if (!member) return null;

    // 1. Look up the host's Casbin role assignments for this member.
    const hostRoles = await this.enforcer.getRolesForUser(member.id);

    // 2. Translate into BPM's exact-string literals. Unknown host roles
    //    do nothing — BPM only checks for the documented strings.
    const bpmRoles = hostRoles.map((r) => HOST_TO_BPM_ROLES[r]).filter((r): r is string => Boolean(r));

    return {
      memberId: member.id,
      roles: bpmRoles,
      permissions: [], // Host can also use `bpm:*` style permissions if preferred.
      // The BPMAuthContext shape does NOT include name/email — those are
      // surfaced through BPMMemberResolver instead. If you want them
      // available to downstream resolvers without an extra resolver call,
      // stash them in `metadata` (BPM passes it through unchanged).
      metadata: { name: member.name, email: member.email },
    };
  }
}
```

> **`BPMAuthContext` shape**: `{ memberId, roles, permissions, metadata }`
> — exactly four fields. The host's `name` / `email` are not part of the
> contract; resolvers call `BPMMemberResolver.resolve(memberId)` when
> they need display data.

> The host owns the mapping table. Keep it in one place (a constant
> module or a database table) so adding a new BPM tier in a future
> BPMCore release becomes a one-line addition.

### Coexisting with a host global guard

`APP_GUARD`-registered guards run **before** BPM's own. A guard that decides
by route metadata therefore judges BPM's resolvers by metadata BPM never
writes — and `@rytass/member-base-nestjs-module`'s `CasbinGuard` rejects any
route without `@CheckPermission`:

```json
{ "errors": [{ "message": "Route has no permission metadata", "path": ["orgUnits"], "extensions": { "code": "FORBIDDEN" } }] }
```

Every BPM query and mutation fails this way, before BPM's guards run at all.
BPM cannot import the host's decorator, and a decorator cannot read module
options — it runs when the class is defined. So BPM's resolvers register
themselves, and `resolverMetadataFactory` replays your factory over them at
module wiring time:

```ts
import { PERMISSION_METADATA_KEY } from '@rytass/member-base-nestjs-module';
import { BPMRootModule, type BPMResolverMetadataFactory } from '@rytass/bpm-core-nestjs-module';

const HOST_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  admin: ['bpm:admin'],
  authenticated: ['bpm:use'],
  designer: ['bpm:design'],
};

const resolverMetadataFactory: BPMResolverMetadataFactory = ({ access }) => ({
  [PERMISSION_METADATA_KEY]: HOST_PERMISSIONS[access],
});

BPMRootModule.forRoot({ resolverMetadataFactory /* ... */ });
```

The factory is called once per handler and receives `{ access, resolverName,
methodName }`. `access` is the authority BPM's own guards require —
`'admin'`, `'designer'`, or `'authenticated'` — so the common case is one
lookup table rather than a per-operation list. `methodName` is also the
GraphQL field name (`orgUnits`, `createOrgUnit`, `member`) when a handful of
operations need finer grants. Returning `null` leaves a handler untouched.

The returned record is written onto the prototype method, which is exactly
what Nest hands a guard as `context.getHandler()`; BPM's own guards still run
afterwards, so both permission models apply.

`listBPMResolverHandlers()` prints every handler the factory will be offered,
which is the quickest way to build the mapping table:

```ts
import { listBPMResolverHandlers } from '@rytass/bpm-core-nestjs-module';

console.table([...listBPMResolverHandlers()]);
```

## Member Resolver

The package resolves display names, email addresses, and approver candidates
through `BPM_MEMBER_RESOLVER`. Registering one is optional: without it BPM
falls back to `DefaultBPMMemberResolver` (see Runtime Responsibilities), which
logs a warning outside `development` and `test`.

For a member-base-like directory, prefer the package helper. It creates a Nest
provider without forcing BPM to depend on the host identity package:

```ts
import { Injectable, type InjectionToken, type Provider } from '@nestjs/common';
import { BPM_MEMBER_RESOLVER, type BPMMemberBaseDirectory, createBPMMemberBaseResolverProvider } from '@rytass/bpm-core-nestjs-module';

interface HostMember {
  readonly email: string;
  readonly id: string;
  readonly name: string;
  readonly permissions: readonly string[];
  readonly roles: readonly string[];
}

@Injectable()
export class HostMemberDirectory implements BPMMemberBaseDirectory<HostMember> {
  async resolveMember(memberId: string): Promise<HostMember | null> {
    return findHostMember(memberId);
  }

  async searchMembers(searchText: string): Promise<readonly HostMember[]> {
    return searchHostMembers(searchText);
  }
}

export const HOST_MEMBER_DIRECTORY: InjectionToken<BPMMemberBaseDirectory<HostMember>> = Symbol('HOST_MEMBER_DIRECTORY');

export const hostMemberProviders: readonly Provider[] = [
  {
    provide: HOST_MEMBER_DIRECTORY,
    useClass: HostMemberDirectory,
  },
  createBPMMemberBaseResolverProvider<HostMember>({
    // ^^^^^^^^^^^^ explicit generic is recommended — without it,
    // TS infers `unknown` for the adapter callbacks below and you get
    // "Parameter 'member' implicitly has an 'any' type" errors.
    adapterOptions: {
      readEmail: (member): string => member.email,
      readMemberId: (member): string => member.id,
      readName: (member): string => member.name,
    },
    directoryToken: HOST_MEMBER_DIRECTORY,
    provide: BPM_MEMBER_RESOLVER,
  }),
];
```

Required resolver contract:

```ts
export interface BPMMemberResolver {
  resolve(memberId: string): Promise<MemberMetadata>;
  resolveMany(memberIds: readonly string[]): Promise<ReadonlyMap<string, MemberMetadata>>;
  search?(searchText: string): Promise<readonly MemberMetadata[]>;
  // Of memberIds, the members the host has deactivated. Backs
  // inactiveMembersWithOpenTasks and lets delegation skip a deactivated
  // agent; on a member-base directory, implement resolveInactiveMembers
  // instead. Once implemented, dispatch depends on it: see Delegation Rules.
  resolveInactive?(memberIds: readonly string[]): Promise<readonly MemberMetadata[]>;
  // Of memberIds, the ones the member picker may offer: the exclusion rule you
  // apply inside search. The add-signer lookup by org unit or position calls
  // it so those members cannot slip past that rule; without it nobody is
  // filtered. On a member-base directory, implement resolveSelectableMembers.
  resolveSelectable?(memberIds: readonly string[]): Promise<readonly string[]>;
}
```

## Initiator `customFields`

Initiator policies, edge and entry conditions and `EXPRESSION` approvers read
the initiator snapshot as `initiator.*`. A case submitted through the GraphQL
`submitApprovalInstance` mutation gets a snapshot BPM builds itself (member id,
org units and positions from the organization tables), and its `customFields`
is `{}`: the mutation never takes a snapshot from the client. A host that calls
`WorkflowEngineService.submitApprovalInstance` can pass a complete snapshot
instead, but a case started from a BPM page cannot.

Register a resolver to fill `customFields` for those cases. It is optional;
without one nothing changes.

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

BPMRootModule.forRootAsync({
  imports: [HrModule],
  inject: [HrDirectory],
  useFactory: (hr: HrDirectory) => ({
    initiatorCustomFieldsResolver: new StationCustomFieldsResolver(hr),
  }),
});
```

A template can then say `initiator.customFields.station == 'TPE'` in an edge
condition or in its initiator policy.

- It runs once when the case is submitted (`purpose: 'SUBMISSION'`), with the
  member, the template and published version, the validated form data, the
  default snapshot and the `BPMAuthContext`. A snapshot passed by a caller is
  stored as it is and the resolver is not called.
- It also runs once per `launchableApprovalTemplates` request
  (`purpose: 'LAUNCHABLE_TEMPLATES'`, with `null` for the template, the version
  and the form data), and every template's initiator policy is judged against
  its answer. So the answer must depend on the initiator only, and be the same
  for both purposes: a template the list shows has to be one the member can
  then submit.
- It runs once more when a member reads a template's form options by
  `templateId` (`purpose: 'FORM_OPTIONS'`, with the template and its published
  version, `null` form data), and only that template's initiator policy is
  judged. This purpose may answer differently: return, say,
  `{ hostSubmitted: true }` here for a template only your backend submits, and
  members can fill its form while the launchable list and the GraphQL
  submission still refuse them. Return the submission answer to keep options
  open to exactly the members who may start the template.
- It decides `customFields` only. `memberId`, `orgUnitIds`, `positionId`,
  `positionIds` and `primaryOrgUnitId` always come from BPM, whatever it returns.
- It must return a plain, JSON-serializable object within 10 seconds. Anything
  else, a thrown error or running out of time fails the submission with a fixed
  Chinese 500 (the cause is logged, never shown) and creates no case; BPM does
  not fall back to `{}`. Throw an `HttpException` to show the member a message
  of your own.
- The launchable-template list does fall back: when the resolver fails there,
  the list is judged against `customFields: {}` and a warning is logged. A
  policy that reads `initiator.customFields` then hits a missing key, and only
  that template is left out; the rest of the list is answered as usual.
- The snapshot is fixed at submission. Resubmitting a returned case does not call
  it again, and the dry run does not call it. The designer's trial run sends its
  own sample snapshot, whose `customFields` is `{}`, so a condition that reads it
  can evaluate differently there than in a real submission.
- Return a value for every key a template reads: a key whose value is `undefined`
  is dropped, and a condition that reads it then fails with
  `EXPRESSION_MISSING_KEY`, unless the template guards it with
  `has(initiator.customFields.<key>)`. What you return is stored with the case
  and can be read by anyone who can read the case, so do not return secrets.
- Register it as the `initiatorCustomFieldsResolver` runtime value, the
  `initiatorCustomFieldsResolverProvider` wiring option, or the token in a
  `@Global()` host module. Every one of them reaches the single engine the
  submission, the launchable list and the form option check share.

## Organization Data Ownership

> **Upgrading past 0.14.0 — which day is "today".** The workflow engine now
> reads membership and manager-rule effective dates in the
> `organizationTimeZone` root option, default `Asia/Taipei`; it used to read
> the UTC date. Between local midnight and 08:00 a rule effective from today
> now applies, and one ending today no longer does, up to eight hours earlier
> than before. If your organization dates are kept in UTC, set
> `organizationTimeZone: 'UTC'` before upgrading. See
> [Configuration Reference](#configuration-reference).

> **Read this before integrating BPM into a host that already has its own
> organization model.** The org-integration shape is **asymmetric** with
> member integration above — knowing which side owns what saves a day of
> source spelunking.

### Ownership claim

BPM is the **sole authority** for four organization tables:

| Table                 | Owns                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `org_units`           | Department / division / company nodes (typed by `OrgUnitType`)                                                                  |
| `positions`           | Job titles, with optional org-unit scoping                                                                                      |
| `memberships`         | Member × org-unit × position relations (the join table that puts a member at a position inside a unit)                          |
| `manager_resolutions` | "Who is whose manager" rules (per-member, per-org-unit, or per-position scope), consumed by the `ORG_MANAGER` approver resolver |

There is **no** host-injectable `OrgUnitResolver` / `PositionResolver` /
`MembershipResolver` pattern, deliberately so. If you went looking for
the symmetric counterpart to `BPMMemberResolver`, stop now — it doesn't
exist, and the rest of this section explains why and what to do instead.

### Why no resolver

The BPM workflow engine reads the org graph on hot paths:

- **Approver routing** — every running instance evaluates `UserTaskNode`
  candidates (resolved via `DIRECT`, `POSITION`, `ORG_UNIT_MEMBER`,
  `ORG_UNIT_POSITION`, `ORG_MANAGER`, `ORG_UNIT_MANAGER`, or
  `ORG_MANAGER_CHAIN`) against the current org snapshot. A `ParallelGateway`
  fanning out to "all managers in the IT division" may touch dozens of
  membership rows in one step.
- **Tree-diff commits** — `commitOrgUnitTreeDraft` writes batched moves
  inside a single transaction, with referential integrity against
  `memberships` and `manager_resolutions`. Round-tripping each lookup
  through a host adapter would make this prohibitively chatty.
- **Reporting** — admin dashboards aggregate counts across the full graph.

A read-through adapter would force the host to mirror BPM's tree
semantics (ltree paths, soft-delete masking, position-vs-org-unit join
shape) anyway. We chose to make BPM authoritative so the contract is one
direction only.

### Mirror pattern

Host applications that already maintain their own org structure should
**mirror their data into BPM** through the GraphQL mutations exposed by
`@rytass/bpm-core-client/organization`. Three rules keep this idempotent
and observable:

1. **`OrgUnit.code` is your natural key.** Every `createOrgUnit` /
   `createPosition` accepts a `code` field that you control. BPM enforces
   uniqueness; use your host's stable identifier here (e.g. an LDAP DN
   slug or a internal ERP code). On a re-sync, look up existing entities
   by `code` before deciding INSERT vs UPDATE.
2. **`metadataJson` is write-only.** The mutations
   (`createOrgUnit`/`updateOrgUnit`/`createPosition`/`updatePosition`)
   accept a `metadataJson` string that BPM stores verbatim. **However**,
   `OrgUnitRecord` and `PositionRecord` returned by
   `readOrganizationDashboard` do NOT include the metadata field —
   it's intentionally hidden so the JSON blob doesn't bloat every
   pagination payload. **For reconciliation, always key on `code`**
   (which IS returned). Treat `metadataJson` as a debugging/audit
   stash, not a live FK pointer.
3. **`deleteOrgUnit` is a soft delete, with a hard-delete exception.** It sets `deletedAt`, and
   BPM's query layer hides soft-deleted units automatically; reading
   `orgUnitCount()` reports the live count. Retiring a unit with a successor
   (see "Retiring an org unit", unreleased) also hard-deletes not-yet-started
   memberships that duplicate a row in the successor, and not-yet-started
   `ORG_UNIT` manager rules. `deleteMembership`,
   `deleteManagerResolution` and `deletePosition` are **hard deletes** —
   those entities have no `deletedAt` column, so the row and its history
   are gone.
4. **End a membership or manager rule with `effectiveTo`, don't delete
   it.** To keep "who was in this unit / who managed whom, and when",
   call `updateMembership` / `updateManagerResolution` with `effectiveTo`
   set to the last day the row should still apply. `effectiveTo` is
   inclusive, and "today" is read in `organizationTimeZone` (default
   `Asia/Taipei`), so a row ending yesterday stops applying today. Keep
   the delete methods for rows written by mistake.
5. **Positions are deleted only when nothing points at them.**
   `deletePosition` refuses while any membership or manager resolution
   (ended ones included) references the position, while a template or
   a `PENDING` ad-hoc directive routes approvers through it, or while a
   template viewer grant names it. Since the delete is permanent, retire a position by ending the memberships that
   use it and leaving the position in place; rename it (for example
   `updatePosition({ id, name: 'retired-' + oldName, ... })`) if you want
   a UI hint that it is no longer in use.

### Retiring an org unit (unreleased)

> Not in a published version yet. It landed after `v0.16.2`.

`deleteOrgUnit(id, { transferToOrgUnitId })` retires a unit. The GraphQL
mutation takes the same two values as arguments (`deleteOrgUnit(id,
transferToOrgUnitId)`), and the client takes `deleteOrgUnit(id, { transferToOrgUnitId })`.

- A unit with live child units is always refused.
- A unit a live template viewer grant names is always refused, successor or
  not.
- A unit with open memberships or open `ORG_UNIT` manager rules is refused,
  unless `transferToOrgUnitId` names a different live unit.
- With a successor, one transaction runs:
  - a membership that has already started is ended yesterday and continued in
    the successor from today, so "who was in this unit" survives;
  - a membership that starts today or later is moved to the successor as it
    is, unless the successor already has that row, in which case it is
    hard-deleted;
  - an `ORG_UNIT` manager rule that has already started is ended yesterday;
    one that has not started is hard-deleted. The successor keeps its own
    managers.
- The unit is then soft-deleted. Ended memberships and manager rules never
  block the delete.

Preview what a retirement would have to handle with the
`orgUnitRetirementImpact(id)` query, which returns `childUnitCount`,
`openMembershipCount`, `openManagerResolutionCount` and
`templateViewerGrantCount`. The client exposes the
same data as `readOrgUnitRetirementImpact(id)`.

### Worked example: idempotent sync

The example below uses only published exports from
`@rytass/bpm-core-client/organization`. It loads the entire BPM-side
state once via `readOrganizationDashboard()`, builds a `code → record`
index, then upserts each host node. Verified exports (all with flat
input shapes — no `{id, input: {...}}` wrapping):

- `readOrganizationDashboard({ orgUnitPageSize, orgUnitSearchText, ... })`
- `createOrgUnit({ code, name, type, parentId, metadataJson })`
- `updateOrgUnit({ id, code, name, type, parentId, metadataJson })`
- `deleteOrgUnit(id)` (soft delete; refused while open memberships or ORG_UNIT manager rules remain, unless `transferToOrgUnitId` is given — unreleased, see "Retiring an org unit"; also refused while a template viewer grant names the unit, with or without it)
- `commitOrgUnitTreeDraft({ moves: { id, parentId, baseUpdatedAt }[] })` (transactional batch moves — each entry's `baseUpdatedAt` is the row's last-known `updatedAt`, used by BPM for optimistic-locking conflict detection)
- `createPosition({ code, name, level, metadataJson })` — `level` (1+) is the position grade; higher is more senior. The `ORG_MANAGER_CHAIN` resolver reads it: it walks up the manager chain, adds only managers whose grade is higher than the last one added, and stops at the first grade reaching `minPositionLevel`. Manager-rule `priority` does not use it. `metadataJson` is required (pass `'{}'` if unused)
- `updatePosition({ id, code, name, level, metadataJson })` — every field except `id` is `T | null`; pass `null` to leave a field unchanged
- `createMembership({ memberId, orgUnitId, positionId, isPrimary, effectiveFrom, effectiveTo })` — `positionId` and `effectiveTo` accept `null`; `effectiveFrom` / `effectiveTo` are `YYYY-MM-DD` date strings (`effectiveTo` is inclusive). Uniqueness key is `(memberId, orgUnitId, positionId, effectiveFrom)`
- `updateMembership({ id, orgUnitId, positionId, isPrimary, effectiveFrom, effectiveTo })` — every field except `id` is `T | null`. Passing `null` leaves `orgUnitId`, `isPrimary` and `effectiveFrom` unchanged, but clears `positionId` and `effectiveTo` (an open-ended row)
- `createManagerResolution({ scopeType, scopeId, managerMemberId, priority, effectiveFrom, effectiveTo })` — `scopeType` is `'MEMBER' | 'ORG_UNIT' | 'POSITION'`; `priority` orders the rules: the highest number is checked first, and every rule that ties with the top priority and scope type applies. `manager_resolutions` has no unique constraint, so several rules for one scope can coexist
- `createMembership` / `updateMembership` (unique by `(memberId, orgUnitId, positionId, effectiveFrom)`)
- `createManagerResolution` / `updateManagerResolution` — `updateManagerResolution` follows the same `null` rule: `null` clears `effectiveTo` and keeps the other fields

```ts
import { readOrganizationDashboard, createOrgUnit, updateOrgUnit, type OrgUnitRecord } from '@rytass/bpm-core-client/organization';
import type { OrgUnitType } from '@rytass/bpm-core-shared';

interface HostOrgUnit {
  readonly hostId: string; // e.g. ERP primary key — your host-FK
  readonly code: string; // stable across sync runs
  readonly name: string;
  readonly type: OrgUnitType; // 'COMPANY' | 'DIVISION' | 'DEPARTMENT' | 'TEAM'
  readonly parentCode: string | null;
}

async function syncOrgTree(hostNodes: readonly HostOrgUnit[]): Promise<void> {
  // 1. Single round trip: load every existing BPM org unit, index by code.
  const dashboard = await readOrganizationDashboard({ orgUnitPageSize: null });
  const byCode = new Map<string, OrgUnitRecord>(dashboard.orgUnits.map((unit) => [unit.code, unit]));

  // 2. Topo-sort by parent so a parent always exists before its child
  //    is upserted (createOrgUnit needs the parentId to be valid).
  const ordered = topoSortByParent(hostNodes);

  for (const host of ordered) {
    const parentId = host.parentCode != null ? (byCode.get(host.parentCode)?.id ?? null) : null;
    const metadataJson = JSON.stringify({ hostId: host.hostId });
    const existing = byCode.get(host.code);

    const saved = existing
      ? await updateOrgUnit({
          id: existing.id,
          code: host.code,
          name: host.name,
          type: host.type,
          parentId,
          metadataJson,
        })
      : await createOrgUnit({
          code: host.code,
          name: host.name,
          type: host.type,
          parentId,
          metadataJson,
        });

    byCode.set(saved.code, saved);
  }
}
```

The same pattern works for `Position` (key on `code`), `Membership`
(unique by `memberId × orgUnitId × positionId × effectiveFrom`), and
`ManagerResolution` (no database unique constraint: look up existing rules by
scope and manager before inserting). For bulk
tree-shape changes (multi-node moves under a single parent),
`commitOrgUnitTreeDraft` accepts the full draft in one transaction.

> **Atomicity caveat.** Only `commitOrgUnitTreeDraft` is transactional.
> Sequential `createMembership` / `createPosition` calls are independent
> mutations — if the 401st call in a batch of 500 fails, the prior 400
> stay committed. Wrap your sync loop in a "from-cursor" resume strategy
> if you need at-least-once semantics across crashes.

> **Programmatic base URL.** Server-side scripts that aren't running
> under Next.js (cron workers, one-off seeds) cannot rely on
> `NEXT_PUBLIC_API_URL` resolution — call `configureBPMClient({ baseUrl,
fetch, headers })` from `@rytass/bpm-core-client` once at startup to
> point the transport at the right host and inject a session cookie or
> bearer token.

### What you do NOT mirror

Member identity itself stays in your host's user table — BPM reaches it
through `BPMMemberResolver` (see the previous section). Only the
**org structure** (who reports where, what unit they sit in, who manages
them) needs to live inside BPM.

## Approver Fallback

`ORG_MANAGER`, `ORG_UNIT_MANAGER` and `ORG_MANAGER_CHAIN` approver resolvers
take an optional `fallback`. It supplies approvers when the org chart yields
none:

- `ORG_MANAGER` and `ORG_UNIT_MANAGER`: the fallback is used only when no manager
  is found.
- `ORG_MANAGER_CHAIN`: the chain walk collects managers until one reaches
  `minPositionLevel`. If the walk ends before that, the fallback's members are
  added after the managers already collected. The chain is not replaced. If the
  chain is empty, the fallback alone supplies the approver. With no fallback, or
  `NONE`, a walk that ends below the level fails the whole step with a conflict
  error; the managers it did find are not used on their own.

`ORG_MANAGER_CHAIN` also takes two optional settings. `startFrom` says whose
manager the chain starts climbing from: `{ type: 'INITIATOR' }` (the default),
`{ type: 'FORM_MEMBER', formPath }` (the one person picked in a single-person
member field) or `{ type: 'NODE_ACTOR', nodeIds }` (the one person who actually
approved the listed earlier nodes). The start person is not on the chain; the
walk begins at their direct manager. A start that names several people is
refused with a conflict error, and one that names nobody takes the `fallback`.
Publish therefore refuses a `NODE_ACTOR` start whose stage can have several
signers (`PARALLEL_ALL`, `SEQUENTIAL`, a `COUNT` quorum above 1 or a
`PERCENTAGE` quorum), since the conflict would surface inside the last signer's
own approval and keep it from ever committing.
`startPositionLevel` makes managers below that position level pass without
signing: the first manager at or above it starts the chain, and the walk then
ends at `minPositionLevel` as before. A notify node's chain may only start at
the initiator. Both settings are read from the instance's workflow snapshot;
left out, the chain behaves exactly as before. An engine from before this
change ignores them and climbs from the initiator.

Two more settings cover a flow that signs a manager chain up to some level,
inserts other stages (an HR countersign, say), and then picks the chain up again
to the final approver. `startFrom: { type: 'CHAIN_CONTINUATION', nodeId }` names
the earlier chain stage (S) to continue. The stage climbs from S's start and
signs only managers above the position level S actually got a signature from
(the highest level, on the day each person approved, of those who really
approved S's latest round; an SLA auto-approval does not count, and a stage whose
latest round was skipped counts as nobody); when that level already reaches this
stage's `minPositionLevel`, the whole stage is skipped. `skipWhenStartReached:
true` skips the stage when the start person's own highest position level
already reaches `minPositionLevel`; a start without a level does not skip. A
skip creates no task and advances the token like `SKIP_NODE`, writing
`skippedByManagerChainReached: true` in the `TOKEN_ADVANCED` payload.

The two exclude each other and neither is allowed on a notify node. For a
continuation, publish requires S to be an `ORG_MANAGER_CHAIN` user task on every
path to this stage that is not a continuation itself and starts at the initiator
or an earlier stage's approver (not a form field), requires this stage's
`minPositionLevel` to be higher than S's, and refuses
`whenEmpty: 'INITIATOR_MANAGER'` here. A stage that can be skipped this way
cannot have approver-fillable fields and cannot be a `NODE_ACTOR` source
(`NodeActorSourceSkipReason` gains `managerChainReached`, so an exhaustive
`Record` over it needs the new member). An engine that has `startFrom` but not
`CHAIN_CONTINUATION` refuses a continuation by name, while one from before
`skipWhenStartReached` ignores that key and runs the stage as before, so upgrade
the engine before publishing a template that uses it.

Fallback types:

| Type       | Behavior                                                                                                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NONE`     | No approver. The step raises a conflict error. An absent `fallback` behaves the same way.                                                                                                                                                       |
| `DIRECT`   | A fixed `memberId`. If that member is the initiator, the step fails unless `allowInitiatorSelfApproval` is `true`.                                                                                                                              |
| `POSITION` | The current holders of `positionId`, minus the initiator unless `allowInitiatorSelfApproval` is `true`. If nobody remains, the step raises a conflict error. Not released yet (it landed after `v0.16.2`); older engines reject it at run time. With `limitToInitiatorOrgUnitScope: true` (`v0.30.1`), a case submitted with `initiatorOrgUnitScopeIds` keeps only the holders whose membership in the position lies inside the scope. |

## Root Module Configuration

Use `BPMRootModule.forRoot()` for static configuration or
`BPMRootModule.forRootAsync()` when values come from Vault, ConfigService, KMS,
or another secret provider.

```ts
BPMRootModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
  useFactory: (config: ConfigService) => ({
    authContextFactory: buildBPMAuthContextFromExecutionContext,
    attachmentPublicBaseUrl: config.getOrThrow<string>('BPM_API_PUBLIC_URL'),
    attachmentSignedUrlSecret: config.getOrThrow<string>('BPM_ATTACHMENT_SIGNING_SECRET'),
    attachmentSignedUrlTtlSeconds: 300,
    identityMemberMetadataCacheTtlMs: 300_000,
    notificationEmailEnabled: 'auto',
    notificationEmailFrom: config.get<string>('BPM_NOTIFICATION_FROM'),
    notificationEmailSmtpHost: config.get<string>('BPM_SMTP_HOST'),
    notificationEmailSmtpPassword: config.get<string>('BPM_SMTP_PASSWORD'),
    notificationEmailSmtpPort: Number(config.get<string>('BPM_SMTP_PORT')),
    notificationEmailSmtpSecure: false,
    notificationEmailSmtpUsername: config.get<string>('BPM_SMTP_USERNAME'),
    notificationWebhookEnabled: 'auto',
    notificationWebhookEndpointUrl: config.get<string>('BPM_WEBHOOK_URL'),
    notificationWebhookSigningSecret: config.get<string>('BPM_WEBHOOK_SIGNING_SECRET'),
    signatureCurrentKeyVersion: 1,
    signatureKeyProvider: {
      readKey: (keyVersion: number): string => config.getOrThrow<string>(`BPM_SIGNATURE_KEY_V${keyVersion}`),
    },
    signatureTimestampProvider: {
      createTimestampToken: ({ signedAt, signedPayloadHash }): Buffer => Buffer.from(JSON.stringify({ signedAt, signedPayloadHash }), 'utf8'),
    },
  }),
});
```

### Configuration Reference

Every option is optional, and `BPMRootModule.forRoot()` boots with the defaults
below.

Options that are Nest providers have a **runtime twin**: a ready instance on the
options object that a `forRootAsync` factory can return instead. Prefer the twin
when the value needs a secret, because the factory runs after secrets are
loaded. The twins are: `attachmentStorageProvider` / `attachmentStorage`,
`businessCalendarProvider` / `businessCalendar`,
`formDataSourceRegistryProvider` / `formDataSourceRegistry`,
`inboxColumnProvider` / `inboxColumns`,
`initiatorCustomFieldsResolverProvider` / `initiatorCustomFieldsResolver`,
`memberResolverProvider` / `memberResolver`,
`workflowReadPolicyProvider` / `workflowReadPolicy`,
`workflowServiceTaskDispatcherProvider` / `workflowServiceTaskDispatcher`, and
`workflowWebhookRegistryProvider` / `workflowWebhookRegistry`.
`resolverMetadataFactory`, `attachmentRoutePrefix` and `identityRegisterResolvers`
have no twin: Nest reads them while it builds routes and the schema, before any
factory runs.

| Option                                           | Default                                 | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authContextFactory`                             | `undefined`                             | Reads `BPMAuthContext` from NestJS `ExecutionContext`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `memberResolverProvider`                         | `undefined`                             | Optional. Provider for `BPM_MEMBER_RESOLVER`; without it `DefaultBPMMemberResolver` is used. Runtime twin: `memberResolver`.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `resolverMetadataFactory`                        | `undefined`                             | Stamps the host's own route metadata onto every BPM GraphQL handler. Required when the host installs a global metadata-driven guard — see "Coexisting with a host global guard".                                                                                                                                                                                                                                                                                                                                                                                                   |
| `initiatorCustomFieldsResolverProvider`          | `undefined`                             | Optional. Provider for `BPM_INITIATOR_CUSTOM_FIELDS_RESOLVER`: fills `customFields` of the initiator snapshot BPM builds when a case is submitted without one. Runtime twin: `initiatorCustomFieldsResolver`. See "Initiator `customFields`". |
| `attachmentStorageProvider`                      | local `.storage/attachments`            | Host-provided `@rytass/storages` adapter.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `workflowServiceTaskDispatcherProvider`          | built-in `fetch` dispatcher             | Host provider for executable workflow `WEBHOOK` service tasks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `workflowWebhookRegistryProvider`                | Empty catalog                           | Host catalog of NOTIFY webhook endpoints (`BPMWorkflowWebhookRegistry`). Runtime twin: `workflowWebhookRegistry`. See "NOTIFY webhooks".                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `workflowReadPolicyProvider`                     | `undefined`                             | Optional. Provider for `BPM_WORKFLOW_READ_POLICY`: names the templates whose cases neither read-all nor a viewer grant opens (`BPMWorkflowReadPolicy`). Runtime twin: `workflowReadPolicy`. See "Role and Permission Contract".                                                                                                                                                                                                                                                                                                                                                    |
| `inboxColumnProvider`                            | `undefined`                             | Optional. Provider for `BPM_INBOX_COLUMN_PROVIDER`: the host's own columns of `inboxTaskPage` (`BPMInboxColumnProvider`). Runtime twin: `inboxColumns`. See "Inbox page".                                                                                                                                                                                                                                                                                                                                                                                                          |
| `inboxColumnsTimeoutMs`                          | `5000`                                  | Runtime option. How long `inboxTaskPage` waits for the host's columns, and for applicant names; not a positive integer `setTimeout` accepts fails the boot.                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `businessCalendarProvider`                       | Monday–Friday calendar                  | Host provider for `BPM_BUSINESS_CALENDAR`, used by `BUSINESS_DAY` SLAs. BPMCore ships no holiday data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `formDataSourceRegistryProvider`                 | Empty catalog                           | Single host provider for versioned Select / AutoComplete / Radio / Checkbox DataSources.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `attachmentRoutePrefix`                          | `/attachments`                          | Drives both the BPM signed URL path and the Nest controller mount path for `AttachmentController`. Must be set at module wiring time (see "Attachment Storage" below).                                                                                                                                                                                                                                                                                                                                                                                                             |
| `attachmentStorageProviderId`                    | `local`                                 | Value stored on attachment metadata for the active adapter.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `attachmentPublicBaseUrl`                        | requesting origin                       | Public base URL for signed attachment URLs. Unset, each URL uses the origin of the GraphQL request that asked for it (`X-Forwarded-Proto` / `X-Forwarded-Host`, else the request's protocol and `Host`), so a host behind a proxy needs no setting.                                                                                                                                                                                                                                                                                                                                |
| `attachmentSignedUrlSecret`                      | random per process                      | HMAC secret for signed attachment download/preview tokens. Unset, each process generates one at boot and warns on stderr; a URL then only verifies on the process that signed it, so set a shared secret before running more than one API replica.                                                                                                                                                                                                                                                                                                                                 |
| `attachmentAllowInsecureSignedUrlSecret`         | —                                       | Deprecated and ignored: no signing secret ships in the package any more.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `attachmentSignedUrlTtlSeconds`                  | `300`                                   | Signed attachment URL lifetime in seconds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `identityMemberMetadataCacheTtlMs`               | `300000`                                | Member metadata cache TTL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `identityRegisterResolvers`                      | `true`                                  | Set to `false` when the host already publishes `member` / `members` / `memberCount` / `searchMembers` GraphQL queries. `IdentityService` stays available either way.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `organizationTimeZone`                           | `Asia/Taipei`                           | IANA zone in which BPM reads "today" when it compares against the date-only `effectiveFrom` / `effectiveTo` of memberships and manager resolutions (manager chains, direct and org-unit managers, position levels, the initiator snapshot, SLA escalation, the "active only" organization views). Set `'UTC'` if your organization dates are kept in UTC. An unknown zone makes BPM fail at startup. Independent of `notificationSlaBusinessCalendarTimeZone`. Before this option the workflow engine read UTC while `OrganizationService` read `Asia/Taipei`; both now follow it. |
| `organizationWriteHook`                          | `undefined`                             | Host hook run inside the transaction of every organization write, before anything is written; what it throws rolls the write back. See `BPMOrganizationWriteHook`.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `notificationInAppEnabled`                       | `true`                                  | Enables in-app notification records.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `notificationEmailEnabled`                       | `auto`                                  | Enables email when SMTP settings are complete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `notificationEmailSmtpHost`                      | `null`                                  | SMTP host.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `notificationEmailSmtpPort`                      | `null`                                  | SMTP port.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `notificationEmailSmtpSecure`                    | `false`                                 | `true` for implicit TLS, `false` for STARTTLS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `notificationEmailSmtpUsername`                  | `null`                                  | SMTP username.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `notificationEmailSmtpPassword`                  | `null`                                  | SMTP password or app password.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `notificationEmailFrom`                          | `null`                                  | Email sender address.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `notificationWebhookEnabled`                     | `auto`                                  | Enables webhook when URL and signing secret are complete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `notificationWebhookEndpointUrl`                 | `null`                                  | Default webhook endpoint URL.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `notificationWebhookSigningSecret`               | `null`                                  | HMAC secret for webhook payload signatures.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `notificationDeliverySchedulerEnabled`           | `false`                                 | Runs pending email/webhook delivery loop in this process.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `notificationDeliveryScanIntervalMs`             | `30000`                                 | Delivery scheduler interval.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `notificationDeliveryBatchSize`                  | `25`                                    | Maximum pending notifications per delivery scan.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `notificationDeliveryMaxAttempts`                | `3`                                     | Attempts before a notification is marked failed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `notificationDeliveryRetryBaseDelayMs`           | `60000`                                 | Base retry delay multiplied by attempt count.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `notificationDeliveryDispatchTimeoutMs`          | `30000`                                 | Maximum time for one delivery dispatch before it is recorded as a failed attempt. `0` waits indefinitely.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `notificationSlaSchedulerEnabled`                | `false`                                 | Runs automatic SLA scan loop in this process.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `notificationSlaScanIntervalMs`                  | `60000`                                 | SLA scheduler interval.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `notificationSlaBusinessCalendarTimeZone`        | `UTC`                                   | IANA zone for the built-in weekday calendar. Ignored when `businessCalendarProvider` is set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `notificationSlaTimeoutRemindEnabled`            | `true`                                  | Enables SLA timeout `REMIND`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `notificationSlaTimeoutAutoApproveEnabled`       | `false`                                 | Enables SLA timeout `AUTO_APPROVE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `notificationSlaTimeoutEscalateEnabled`          | `false`                                 | Enables SLA timeout `ESCALATE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `notificationSlaTimeoutTerminateInstanceEnabled` | `false`                                 | Enables SLA timeout `TERMINATE_INSTANCE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `notificationTemplateEngine`                     | `simple`                                | `simple` only — `handlebars` is reserved and currently rendered as `simple`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `notificationDefaultChannels`                    | `[IN_APP]`                              | Fallback channels when a workflow node has no channel list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `notificationDefaultEmailDigestMode`             | `INSTANT`                               | Default digest mode for missing preferences.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `notificationDefaultInAppPreferenceEnabled`      | `true`                                  | Default in-app preference for missing preferences.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `notificationDefaultEmailPreferenceEnabled`      | `true`                                  | Default email preference for missing preferences.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `notificationQuietHoursTimeZone`                 | registered calendar's zone              | IANA zone the members' `quietHoursStart` / `quietHoursEnd` are read in. Falls back to `BPM_BUSINESS_CALENDAR.timeZone`, then `UTC`.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `notificationEmailDigestHour`                    | `9`                                     | Local hour a `DAILY` recipient's held email is flushed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `signatureCurrentKeyVersion`                     | `1`                                     | Key version used for new signatures.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `signatureKeyProvider`                           | built-in local development key provider | Host key provider for signing and verification.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `signatureTimestampProvider`                     | built-in mock timestamp provider        | Host timestamp token provider (RFC 3161-style). Replace the built-in mock in production.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Production deployments should override all local development secrets.

### Mounting a single domain module

`BPMRootModule` is the supported entry point and the only one that wires the
whole product. A host that wants **one** BPM domain — most often organization
data, with no workflow, forms, or notifications — can import that domain
module on its own. These are self-contained: they declare their own
`TypeOrmModule.forFeature` and their services inject nothing but `DataSource`
and repositories.

```ts
import { Module } from '@nestjs/common';
import { OrganizationModule, OrganizationService } from '@rytass/bpm-core-nestjs-module';

@Module({ imports: [OrganizationModule] })
export class HostOrganizationModule {}
```

Without `IdentityModule`, a membership search (`searchText`) matches the member
id only.

| Module               | Self-contained | Notes                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OrganizationModule` | yes            | Org units, positions, memberships, manager resolution. Mounted alone, `deletePosition` skips its approval-template and ad-hoc-directive reference checks, logging a warning each time it does — those tables are not in the schema. The viewer grant checks in `deletePosition`, `deleteOrgUnit` and `orgUnitRetirementImpact` are skipped the same way. |
| `FormModule`         | yes            | Form definitions and versions.                                                                                                                                                                                                                                                                                                                           |
| `TemplateModule`     | yes            | Approval templates, versions, categories. Mounted alone, publishing skips the check that the positions a template names exist.                                                                                                                                                                                                                           |
| `ConditionModule`    | yes            | CEL lint and evaluation only.                                                                                                                                                                                                                                                                                                                            |
| `IdentityModule`     | no             | Takes an optional `memberResolverProvider` (defaults to `DefaultBPMMemberResolver`); use `IdentityModule.forRoot(...)`.                                                                                                                                                                                                                                  |
| `AttachmentModule`   | no             | Needs storage and signed-URL options; use `AttachmentModule.forRoot(...)`.                                                                                                                                                                                                                                                                               |

What you still owe them:

- **Migrations.** `BPM_CORE_MIGRATIONS` is one list for the whole package; a
  single-module host still runs all of it, and still needs the extensions in
  "Database prerequisites" below.
- **Auth.** A domain module imported directly does not bring `BPMAuthModule`,
  so `@BPMAdminOnly()` on its resolvers has no auth context accessor to
  inject. Either import `BPMAuthModule.forRoot({ contextFactory })` alongside
  it, or use the domain **service** and publish your own GraphQL surface.
- **Resolver metadata.** `resolverMetadataFactory` is applied by
  `BPMRootModule`, which is not in play here. A host that needs it on this path
  calls `applyBPMResolverMetadata(factory)` itself, once, before the
  application starts.

The domain services (`OrganizationService` and friends) are the stable part of
this arrangement; a module's internal wiring is not. If you are here because
`BPMRootModule` collides with your schema, `identityRegisterResolvers` and
`resolverMetadataFactory` usually let you keep the supported entry point.

### Testing a host that depends on BPM

BPM loads `cel-js` — ESM-only, with a `chevrotain` dependency whose exports
map `jest-resolve` cannot follow — lazily, on the first CEL expression it
parses. Importing anything from the package root does not reach it, so a host
jest suite needs no `moduleNameMapper` entry and no stub.

A suite that _does_ exercise conditions (template validation, workflow
transitions) will load `cel-js` for real. If your jest version cannot resolve
it, map it to a stub of your own:

```ts
// jest.config.ts
moduleNameMapper: { '^cel-js$': '<rootDir>/test/cel-js.stub.ts' },
```

## Database Setup

### Database prerequisites

BPM's first migration enables three PostgreSQL extensions — `uuid-ossp` for
`uuid_generate_v4()` defaults, `ltree` for the org unit `path` column, and
`pg_trgm` for the instance search indexes of
`WorkflowQueryIndexes0000000013000` (which also creates it, for databases
migrated before the first migration checked it):

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "ltree";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
```

`CREATE EXTENSION` needs the CREATE privilege **on the database**, which a
least-privilege application role normally does not have — including on Rytass
platforms, where that privilege is revoked by convention. Have a superuser,
the database owner, or `rds_superuser` run the three statements once before the
first migration run.

PostgreSQL itself returns early from `CREATE EXTENSION IF NOT EXISTS` when the
extension is present, so a least-privilege role runs migrations fine once a DBA
has installed them. What the migration adds is the other case: when they are
missing and the role cannot create them, it stops with the SQL above and who
needs to run it, rather than a bare `42501` that says nothing about needing a
DBA.

The migration's `down()` is deliberately a no-op — the extensions may predate
BPM and other schemas in the same database may depend on them.

The package exports helpers for Vault-backed TypeORM setup:

```ts
import { TypeOrmModule } from '@nestjs/typeorm';
import { VaultModule, VaultService } from '@rytass/secret-adapter-vault-nestjs';
import { buildTypeOrmModuleOptions } from '@rytass/bpm-core-nestjs-module';

TypeOrmModule.forRootAsync({
  imports: [VaultModule],
  inject: [VaultService],
  useFactory: buildTypeOrmModuleOptions,
});
```

Expected Vault keys:

| Key         | Description                |
| ----------- | -------------------------- |
| `DB_HOST`   | PostgreSQL host.           |
| `DB_PORT`   | PostgreSQL port, optional. |
| `DB_NAME`   | PostgreSQL database name.  |
| `DB_USER`   | PostgreSQL username.       |
| `DB_PASS`   | PostgreSQL password.       |
| `DB_SCHEMA` | PostgreSQL schema.         |

`buildTypeOrmModuleOptions` adds `autoLoadEntities: true` so the NestJS
`TypeOrmModule` picks up BPM entities through each domain module's
`TypeOrmModule.forFeature`. `buildBPMDataSourceOptions()` returns
`entities: []` because TypeORM CLI tooling reads entities from the host's own
glob; if you plan to run `typeorm migration:generate` or
`typeorm migration:show` from a script, attach BPM entities to the data
source yourself.

Use `buildBPMDataSourceOptions()` when your host already has database secrets
and does not want the Vault adapter:

```ts
import { buildBPMDataSourceOptions } from '@rytass/bpm-core-nestjs-module';

const dataSourceOptions = buildBPMDataSourceOptions({
  database: 'bpm_core',
  host: '127.0.0.1',
  password: 'secret',
  port: 5432,
  schema: 'bpm_core_staging',
  username: 'bpm_core_staging',
});
```

The local migration CLI helper can also read Vault directly from environment
variables:

```bash
VAULT_HOST=https://vault.example.com \
VAULT_ACCOUNT=your-account \
VAULT_PASSWORD=your-password \
VAULT_PATH=bpm_core/develop \
pnpm typeorm migration:run
```

Required environment variables for direct Vault loading:

| Variable         | Description                         |
| ---------------- | ----------------------------------- |
| `VAULT_HOST`     | Vault HTTP base URL.                |
| `VAULT_ACCOUNT`  | Vault userpass account.             |
| `VAULT_PASSWORD` | Vault userpass password.            |
| `VAULT_PATH`     | Vault KV path, defaults to develop. |

### Sharing a Postgres cluster with the host

Hosts that already run their own Postgres (and their own Vault path, e.g.
`host-app/develop`) need to decide where BPM's 25 tables live.

BPM has no connection-name option. Its repositories bind to the **default**
TypeORM DataSource of the Nest application, and `BPMRootModule` has no
`typeormConnectionName`. A process has one default DataSource, so when BPM runs
inside the host's Nest application, BPM and the host share that connection and
its `schema` setting. Choose one of these layouts:

| Option                                                                   | When to use                                                  | Trade-off                                                                                                                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Same database, same schema (`public`)**                                | Tiny prototypes, monorepo dev                                | Table-name collision risk: BPM owns `org_units`, `positions`, and other common names. Audit the host's tables before choosing.                                                             |
| **Shared DataSource with a dedicated schema**                            | Host and BPM in one Nest application                         | The one DataSource's `schema` applies to both, so the host's own entities must also resolve in the BPM schema. Only practical when the host's tables live in that schema too.              |
| **Dedicated BPM application** (needed for a separate schema or database) | Compliance or multi-tenant boundary, or a different database | BPM runs in its own Nest application with its own DataSource and Vault path. The host integrates through GraphQL, not through shared TypeORM repositories. Migrations run per application. |

A dedicated BPM application wires its DataSource from its own Vault path:

```ts
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [VaultModule],
      inject: [VaultService],
      useFactory: buildTypeOrmModuleOptions, // reads DB_SCHEMA=bpm_core from Vault
    }),
    BPMRootModule.forRootAsync({
      // ...
    }),
  ],
})
export class BPMApplicationModule {}
```

If the host runs only one Vault path (e.g. `host-app/develop`) and you
want to keep secrets there, expose `bpm_core/*` keys under the host
path with a prefix and provide a custom factory that reads them — BPM
doesn't require its own Vault path, only that the secrets are
available to `buildTypeOrmModuleOptions`.

Vault paths can be split independently: keep `host-app/develop` for the
host and create `bpm_core/develop` for BPM secrets. BPM's helper reads
its own path; the host's auth module reads its own. They do not
interfere.

> **Schema migrations** are per-schema. Run BPM's migrations against
> the schema named in `DB_SCHEMA`; the host's migrations stay on its
> own schema. There is no cross-schema migration coordination.

## Migrations

This package ships TypeORM migrations under `src/lib/migrations`.

For this repository:

```bash
pnpm migration:run
```

For an external host, import the class list instead of relying on a repository
source glob:

```ts
import { BPM_CORE_MIGRATIONS } from '@rytass/bpm-core-nestjs-module/migrations';
```

`buildBPMDataSourceOptions()`, `buildDataSourceOptionsFromVaultEnv()`, and
`buildTypeOrmModuleOptions()` use this exported migration list. Runtime
`TypeOrmModule` setup still keeps `migrationsRun: false`; run migrations
explicitly during deploy.

The first migration attempts to create the required PostgreSQL extensions
(`uuid-ossp`, `ltree`, `pg_trgm`) if they do not exist. When one is missing and
the role cannot create it, the migration fails with the SQL to run and who must
run it (the `pg_trgm` check is unreleased; earlier versions surfaced a missing
`pg_trgm` as a bare `42501` from migration `0000000013000`). Hosts that cannot grant
`CREATE EXTENSION` should pre-provision those extensions in the target database
before running BPM migrations. Schema selection comes from the TypeORM `schema`
option, so multi-schema hosts should run the same migration list once per BPM
schema/user pair.

Do not enable `synchronize` in production.

## Attachment Storage

By default, attachments use local storage under `.storage/attachments`. For
production, provide an `@rytass/storages` compatible adapter:

```ts
BPMRootModule.forRoot({
  attachmentStorageProvider: {
    provide: ATTACHMENT_STORAGE,
    useFactory: (): AttachmentStorage => createYourStorageAdapter(),
  },
  authContextFactory: buildBPMAuthContextFromExecutionContext,
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
});
```

Signed attachment URLs are served by BPM's attachment controller. Configure
`attachmentPublicBaseUrl`, `attachmentRoutePrefix`,
`attachmentSignedUrlSecret`, and `attachmentSignedUrlTtlSeconds` for production.
Set `attachmentStorageProviderId` when replacing local storage so attachment
metadata does not incorrectly say `local`.

`attachmentRoutePrefix` controls two things at the same time:

1. The path BPM bakes into signed URLs
   (`${publicBaseUrl}${routePrefix}/:id/download`).
2. The Nest controller mount path. `AttachmentModule.forRoot` /
   `forRootAsync` call `Reflect.defineMetadata(PATH_METADATA, ...)` on
   `AttachmentController` so the controller actually serves on the same path
   the signed URL points to.

The default is `/attachments`, matching the BPM controller's relative
declaration. BPM no longer assumes the host calls `setGlobalPrefix('api')`;
do not enable `setGlobalPrefix` on a BPM host. To expose the attachment
endpoint under a different prefix, set `attachmentRoutePrefix` (for example
`/internal/bpm/attachments`) — BPM rewrites both the controller path and the
signed URL accordingly. Alternative URL shaping should happen at a reverse
proxy (Nginx, Cloudflare, k8s ingress), not via Nest globalPrefix.

Because Nest reads controller path metadata synchronously at application
bootstrap, `attachmentRoutePrefix` must be supplied at module wiring time:

- `BPMRootModule.forRoot` reads `options.attachmentRoutePrefix` directly.
- `BPMRootModule.forRootAsync` exposes `attachmentRoutePrefix` at the
  top-level (sibling of `useFactory`), not as part of the async factory
  return.
- A process can only mount BPM under a single prefix. Multi-tenant hosts that
  want different prefixes per tenant should run separate processes.

### Cross-origin authentication

Signed attachment URLs carry the auth **inside the URL** itself —
specifically a query-string signature derived from
`attachmentSignedUrlSecret` and `attachmentSignedUrlTtlSeconds`. The
browser does **not** send the session cookie to fetch the attachment;
BPM's controller verifies the signature instead.

This means:

- The attachment URL is safe to embed in `<img>` / `<a href>` /
  `<iframe>` tags across origins; CORS is not in the auth path.
- Anyone who possesses the URL (until TTL expiry) can fetch the file.
  Choose `attachmentSignedUrlTtlSeconds` short enough that a leaked URL
  expires before exploitation (we suggest **600s** in production).
- Hosts that need true cross-tenant isolation should keep
  `attachmentPublicBaseUrl` pointing at a CDN edge that enforces its own
  authz on top — BPM's signature is freshness, not authorization.

### The demo `/auth/test-members` endpoint

`@rytass/bpm-core-nestjs-module` does not register `GET /auth/test-members`.
The endpoint belongs to the wrapper host. BPMCore's demo host (`apps/api`)
registers it **unconditionally**, with no `NODE_ENV` check, so the demo login
form can list the fixture accounts seeded by `pnpm demo:reset` and
`pnpm staging:reset`. Staging runs with `NODE_ENV=production` and depends on
that endpoint.

Do not copy that wiring into a production host as it is. Either omit the
controller that serves `/auth/test-members`, or guard it yourself, for example
by returning 404 unless an explicit non-production setting is on.

If the endpoint is missing or fails, the browser client `listApiTestMembers()`
rejects, and `LoginView` in `@rytass/bpm-core-react` catches the error and hides
the demo-account picker. The login page still works.

## Notifications and SLA

BPM creates in-app notifications by default. Email and webhook delivery are
disabled unless enough configuration is present or explicitly enabled.

The `auto` setting on `notificationEmailEnabled` only activates email delivery
when **all** of the following are non-empty strings:

- `notificationEmailSmtpHost`
- `notificationEmailSmtpPort`
- `notificationEmailSmtpUsername`
- `notificationEmailSmtpPassword`
- `notificationEmailFrom`

If any one of those is missing, email stays off even on `auto`. Webhook
`auto` requires both `notificationWebhookEndpointUrl` and
`notificationWebhookSigningSecret`.

`notificationTemplateEngine` defaults to `simple`, which only replaces
`{{path}}` placeholders. `handlebars` renders titles and bodies with Handlebars
(`noEscape: true`, `strict: false`), so helpers and blocks work and values are
not HTML-escaped.

Delivery and SLA schedulers are disabled by default. Enable them only in a
dedicated worker process or in a single-replica host that intentionally owns
background work:

```ts
BPMRootModule.forRoot({
  notificationDeliverySchedulerEnabled: true,
  notificationSlaSchedulerEnabled: true,
  authContextFactory: buildBPMAuthContextFromExecutionContext,
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
});
```

BPM claims pending delivery rows with `FOR UPDATE SKIP LOCKED` and records
SLA notifications with an idempotency index, but a dedicated worker is still
the recommended production topology.

Hosts can replace built-in SMTP and signed webhook dispatch by providing
`BPM_NOTIFICATION_DISPATCHER` from an imported host module. The dispatcher can
publish to an existing mail service, queue, tenant router, or event bus:

```ts
import { BPM_NOTIFICATION_DISPATCHER } from '@rytass/bpm-core-nestjs-module/notification';

@Module({
  providers: [
    {
      provide: BPM_NOTIFICATION_DISPATCHER,
      useClass: HostNotificationDispatcher,
    },
  ],
  exports: [BPM_NOTIFICATION_DISPATCHER],
})
export class HostNotificationModule {}
```

Workflow service tasks are a separate integration point from notification
delivery. Their `WEBHOOK` action and the webhooks attached to a `NOTIFY` action
are different mechanisms; see "NOTIFY webhooks" below. `WEBHOOK` service-task nodes run inside the workflow engine and use
`BPM_WORKFLOW_SERVICE_TASK_DISPATCHER`. The default dispatcher sends a JSON
`POST` with `fetch`; wrapper apps can replace it when outbound workflow actions
must be signed, queued, audited, or routed through an internal integration
service.

`BPMRootModule.forRoot` / `forRootAsync` forward the host `imports` to the
internal `WorkflowEngineModule.forRoot`, so the dispatcher provider may use
`useFactory` plus `inject` to read host-side tokens such as Vault secrets or
shared integration bus instances. Providers do not have to live in a
`@Global()` module to be injectable from the dispatcher.

```ts
import { Injectable } from '@nestjs/common';
import { BPMRootModule, BPM_MEMBER_RESOLVER, BPM_WORKFLOW_SERVICE_TASK_DISPATCHER, BPMWorkflowServiceTaskDispatcher, BPMWorkflowWebhookDispatchInput, BPMWorkflowWebhookDispatchResult } from '@rytass/bpm-core-nestjs-module';

interface IntegrationBusResult {
  readonly accepted: boolean;
  readonly reason?: string;
}

interface IntegrationBus {
  enqueue(topic: string, payload: Readonly<Record<string, unknown>>): Promise<IntegrationBusResult>;
}

@Injectable()
class HostWorkflowServiceTaskDispatcher implements BPMWorkflowServiceTaskDispatcher {
  constructor(private readonly integrationBus: IntegrationBus) {}

  async dispatchWebhook(input: BPMWorkflowWebhookDispatchInput): Promise<BPMWorkflowWebhookDispatchResult> {
    const result = await this.integrationBus.enqueue('bpm.workflow.webhook', {
      headers: input.headers ?? {},
      payload: input.payload,
      url: input.url,
    });

    return {
      ok: result.accepted,
      status: result.accepted ? 202 : null,
      error: result.accepted ? undefined : result.reason,
    };
  }
}

BPMRootModule.forRoot({
  authContextFactory: buildBPMAuthContextFromExecutionContext,
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
  workflowServiceTaskDispatcherProvider: {
    provide: BPM_WORKFLOW_SERVICE_TASK_DISPATCHER,
    useClass: HostWorkflowServiceTaskDispatcher,
  },
});
```

SLA timeout actions that change workflow state are disabled by default:

- `AUTO_APPROVE` decides the overdue task as its assignee, or, when there is no
  assignee or they have already signed, as the member whose open seat was
  created first, with the comment `SLA timeout
auto-approved this task.`. A task that several members sign (`PARALLEL_ALL`,
  `PARALLEL_ANY`, `QUORUM`) is approved this way once; the others still sign
  for themselves. A `SEQUENTIAL` task is approved one turn at a time. The decision, its signature and the `TASK_DECIDED`
  event are attributed to that member, not to the system. Only the comment and
  the `SLA_TRIGGERED` activity entry show that the decision was automatic, so
  audit reviews must read them.
- `ESCALATE` is also disabled by default.
- `TERMINATE_INSTANCE` ends the instance as `EXPIRED` (unreleased; earlier
  versions ended it as `CANCELLED`). The activity log records `INSTANCE_EXPIRED`
  with no actor, and the instance's node and task are the overdue ones. Ad-hoc
  completion notifications label it 逾期終止. An instance that an earlier version
  already ended by SLA remains `CANCELLED`.

Enable them only after the host application's business policy is explicit. The
template designer reads the API process's switches through the designer-only
`enabledSlaTimeoutActions` query and marks the actions that are off there. They
can still be picked, because a dedicated worker that runs the SLA scan follows
its own switches.

### NOTIFY webhooks

A `NOTIFY` service action can call external endpoints through its `webhooks`
list (`NotifyWebhookTarget`). A template stores only the endpoint reference
(`key` and `version`) and parameter bindings, never a URL, header or secret. Each
target has a stable `id`, which the delivery outbox uses for idempotency.

Endpoints come from the sources in `workflowWebhookTargetSources` (default
`['REGISTRY']`):

- `REGISTRY`: endpoints that host code registers through
  `workflowWebhookRegistryProvider` (or the `workflowWebhookRegistry` twin). A
  `BPMWorkflowWebhookRegistry` exposes `get(key, version)` and `list()`. Each
  endpoint's `buildRequest(event)` returns the URL, method, headers and optional
  `signingSecret`. It runs once per delivery attempt, so a rotated credential
  applies to queued deliveries too. Without a registry, a template that
  references webhook endpoints cannot be published (`REGISTRY_MISSING`).
- `DATABASE`: endpoints an administrator maintains in the database. The source
  stays off unless `workflowWebhookAllowedUrlPatterns` is non-empty and
  `workflowWebhookSecretEncryptionKey` is set. Header values and signing secrets
  are encrypted with that key.

The request body, when the endpoint does not build one, is the JSON of a
`BPMWorkflowWebhookEvent`. It carries `deliveryId` (the receiver's idempotency
key), `attempt`, `endpoint`, `instance`, `node`, `initiator`, `occurredAt`, and
only the parameters the template bound.

Deliveries are written to `workflow_webhook_deliveries` and sent by a scheduler.
The scheduler is enabled automatically once at least one endpoint is
registered, and is always off under `NODE_ENV=test`. Options, all optional:

| Option                                       | Default        | Description                                                                                                           |
| -------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `workflowWebhookTargetSources`               | `['REGISTRY']` | Endpoint sources to enable.                                                                                           |
| `workflowWebhookAllowedUrlPatterns`          | `[]`           | URL patterns such as `https://*.example.com/hooks/*`. An invalid pattern fails boot. Empty does not mean "allow all". |
| `workflowWebhookEnforceAllowlistForRegistry` | `false`        | Also check `REGISTRY` endpoint URLs against the allowlist.                                                            |
| `workflowWebhookSecretEncryptionKey`         | `null`         | Encryption key for database-managed endpoints: 32 bytes, hex or base64.                                               |
| `workflowWebhookDeliverySchedulerEnabled`    | auto           | Runs the retry and release scan in this process.                                                                      |
| `workflowWebhookDeliveryScanIntervalMs`      | `15000`        | Scheduler scan interval.                                                                                              |
| `workflowWebhookDeliveryBatchSize`           | `25`           | Deliveries claimed per scan.                                                                                          |
| `workflowWebhookDeliveryMaxAttempts`         | `6`            | Attempts before a retryable failure becomes `FAILED`.                                                                 |
| `workflowWebhookDeliveryRetryBaseDelayMs`    | `30000`        | First retry delay. Each further attempt doubles it, with ±20 % jitter.                                                |
| `workflowWebhookDeliveryMaxRetryDelayMs`     | `3600000`      | Ceiling for one retry delay.                                                                                          |
| `workflowWebhookDeliveryDefaultTimeoutMs`    | `10000`        | Request timeout when an endpoint sets none. An endpoint's own timeout is capped at 30 000 ms.                         |

The WEBHOOK service-task dispatcher (`workflowServiceTaskDispatcherProvider`)
is separate from these options and from the notification dispatcher.

## Signatures

Decision signatures use HMAC-SHA256 and are chained through the previous
signature hash. Production hosts should provide a durable key provider and real
timestamp provider:

```ts
BPMRootModule.forRoot({
  signatureCurrentKeyVersion: 2,
  signatureKeyProvider: {
    readKey: async (keyVersion: number): Promise<string | null> => readKeyFromKmsOrVault(keyVersion),
  },
  signatureTimestampProvider: {
    createTimestampToken: async ({ signedAt, signedPayloadHash }): Promise<Buffer> => requestTimestampTokenFromTsa({ signedAt, signedPayloadHash }),
  },
  authContextFactory: buildBPMAuthContextFromExecutionContext,
  memberResolverProvider: {
    provide: BPM_MEMBER_RESOLVER,
    useClass: HostBPMMemberResolver,
  },
});
```

Keep old signature keys readable after rotation. Verification needs the key
version stored on each signature row.

Both `readKey` and `createTimestampToken` accept either a synchronous return
or a `Promise`; the example above uses async because production KMS / TSA
clients are typically network-bound. Returning a synchronous value is fine
for in-memory or local-file providers.

## Administrator Task Reassignment (unreleased)

Not in a published version yet. It landed after `v0.16.2`.

When an open task is held by someone who has left or been replaced, an
administrator (`@BPMAdminOnly()`) can move it without that person's help:

- `memberOpenTasks(memberId)` lists the open seats a member holds on running
  instances, as the assignee or as a `PENDING` / `CLAIMED` / `WAITING`
  candidate.
- `inactiveMembersWithOpenTasks` lists the members the host reports as
  deactivated who still hold open seats, each with the number of rows
  `memberOpenTasks` would list for them. BPM cannot tell a deactivated member
  from an id it never knew, so this needs the optional `resolveInactive` on the
  member resolver (`resolveInactiveMembers` on a member-base directory). BPM
  hands it every member id holding an open seat on a running instance, active
  ones included, so keep it a batched lookup. The answer is not cached.
  Without that method, or when the engine is wired without the identity
  module, the list is always empty.
- `reassignTask(input)` moves one task's seat from `fromMemberId` to
  `toMemberId`. `reassignMemberTasks(input)` does the same for every open task
  the source member holds, one transaction and one result per task. Its
  optional `taskIds` limits the batch to those tasks: omitted or `null` keeps
  every open task, an empty list is refused with a `BadRequestException` (the
  service checks it itself, so it holds without a `ValidationPipe`), and an id
  the member does not hold gets no result row and no error. Deploy the server
  before a screen that sends `taskIds`.

The rules that differ from the holder's own transfer:

- The task keeps its id and decision policy. Only the moved seat changes; the
  other seats of a `PARALLEL_ALL`, `PARALLEL_ANY`, `QUORUM` or `SEQUENTIAL`
  stage stay where they are, and a `WAITING` seat keeps its place in order.
- It is not a decision. No `TaskDecision` and no signature are written. The
  delegation chain gets an `ADMIN_REASSIGN` step carrying `actorMemberId` and
  the typed `comment`, and the activity log records `TASK_REASSIGNED`.
- The target is not run through delegation rules. The initiator / submitter,
  `excludeNodeActors` and `excludeFormMembers` exclusions and the
  ORG_MANAGER_CHAIN grade check still apply.
- The node's `allowTransfer` is not consulted. It governs what a holder may do
  with their own task; an administrator override exists for holders who are
  gone, and a node that forbids transfers must not strand its tasks on them.
- A refusal is reported as `REJECTED` with an `errorCode`
  (`SOURCE_NOT_ON_TASK`, `TARGET_SAME_AS_SOURCE`, `TARGET_ALREADY_ON_TASK`,
  `TARGET_ALREADY_DECIDED`, `TARGET_IS_INITIATOR`, `TARGET_IS_SUBMITTER`,
  `TARGET_IS_EXCLUDED_NODE_ACTOR` (the node's `excludeNodeActors` keeps the
  target out),
  `TARGET_IS_EXCLUDED_FORM_MEMBER` (the node's `excludeFormMembers` keeps the
  target out),
  `TARGET_GRADE_TOO_LOW`, `TASK_NOT_OPEN`, `INSTANCE_NOT_RUNNING`,
  `REASON_REQUIRED`, `UNEXPECTED_ERROR`). `UNEXPECTED_ERROR` is reported by
  `reassignMemberTasks` for the one task that failed, and the other tasks are still
  processed. `reassignTask` throws a `ConflictException` carrying the
  code unless `dryRun` is set; `dryRun` always reports and never writes.

A holder's own transfer on a `PARALLEL_ALL`, `PARALLEL_ANY` or `QUORUM` stage
also moves only the transferring seat in place and keeps the task open. It
still writes a `TaskDecision` with a signature, which the administrator path
does not. Its target must not already hold an open seat on the task, nor have
decided it already (both answer a `ConflictException`). The task-level
assignee, delegation chain and `openedAt` stay as they were: a seat transfer is
not a claim of the whole stage.

## Stuck Approval Instances (unreleased)

Not in a published version yet. It landed after `v0.21.4`.

A decision on a task, or an initiator's resubmission of a returned instance,
can fail to move the instance on to its next stage (the next stage has no
resolvable approver, say). The transaction rolls back, so the task is still
open or the instance is still returned, and the person who pressed sees the
error. Without a trace, nobody else would know the instance is stuck.

- The failure is recorded as an `ADVANCE_FAILED` activity record, written in a
  transaction of its own after the first one has rolled back. Only an
  `HttpException` with a status below 500 is recorded; its message is what the
  operator sees. A 5xx, which usually clears on retry, and a plain `Error`,
  which may carry SQL, are not recorded. The caller still gets the original
  error, unchanged.
- An administrator (`@BPMAdminOnly()`) lists the instances that are still stuck
  with `stuckApprovalInstances`: one row per `RUNNING` or `RETURNED` instance,
  newest failure first, with the reason, the node, who has to press again now
  (read when the list loads, so it follows a later reassignment) and, for a
  timeout approval the system made, `automatic: 'SLA_AUTO_APPROVE'`. The list
  is always paged — `page` (default 1) and `pageSize` (default 20, at most
  100) — and `stuckApprovalInstanceCount` gives the total.
- `adminCancelApprovalInstance(input)` ends a running or returned instance
  whoever started it. `input.reason` is required. After it, the instance leaves
  the stuck list.
- The initiator is sent an in-app notification with the reason, unless the
  administrator is the initiator. It is written only after the cancellation
  has committed; if writing it fails, the failure is logged and the
  cancellation stands.
- The `INSTANCE_CANCELLED` activity record of that cancellation carries
  `cancelledByAdministrator: true` in its payload, and the reason as `comment`.
  A host that reads `INSTANCE_CANCELLED` can tell it from the initiator
  withdrawing, whose payload has no such key.

## Signer Recall

A signer can take back an approval they just gave, while nobody has acted on
the next stage, and sign their own stage again. It is off unless the host sets
`signerRecallEnabled: true` on `BPMRootModule.forRoot`: taking one back changes
the outcome of a decision already made, so the host opts in deliberately, for
the same reason `notificationSlaTimeoutAutoApproveEnabled` is off by default.

- `recallableTaskId(instanceId)` returns the id of the task whose approval the
  signed-in member could take back right now, or `null`. It is always `null`
  while the option is off. It reads without the instance lock, so the answer
  can be stale when the member presses the button.
- `recallTaskApproval(input)` takes that approval back. The signed-in member is
  always the one recalling; the input carries only the `taskId` and an optional
  `comment` (at most 2000 characters). The same operations exist on
  `WorkflowEngineService` as `readRecallableTaskId` and `recallTaskApproval`.
- A refusal is a `ConflictException` whose body is
  `{ code, error: 'Conflict', message, statusCode: 409 }`. `code` is one of
  `SIGNER_RECALL_ERROR_CODES` (from the shared package's `status` subpath)
  (`SIGNER_RECALL_DISABLED`, `SIGNER_RECALL_NOT_THE_SIGNER`,
  `SIGNER_RECALL_ALREADY_RECALLED`, `SIGNER_RECALL_NOT_A_PERSONAL_APPROVAL`,
  `SIGNER_RECALL_INSTANCE_NOT_RUNNING`,
  `SIGNER_RECALL_STAGE_NOT_SETTLED_BY_THIS_APPROVAL`,
  `SIGNER_RECALL_DELEGATED_SEAT`, `SIGNER_RECALL_STAGE_NOTIFY_SENT`,
  `SIGNER_RECALL_NEXT_STAGE_ACTED`, `SIGNER_RECALL_NEXT_STAGE_NOT_SINGLE`,
  `SIGNER_RECALL_PASSED_SERVICE_TASK`, `SIGNER_RECALL_PASSED_JOIN`). `message`
  is English, for logs; choose the wording a user sees from `code`. While the
  option is off the mutation refuses with `SIGNER_RECALL_DISABLED` before it
  looks at the task, so an unknown task id is a 409 then, not a 404.
- A recall is allowed only when the approval settled its stage on its own, was
  given in person (not by an SLA auto-approval, not by a delegate), the seat
  was not moved by a delegation rule or an unrecognised hand-over, the stage's
  own notice had not been sent, and the token went on to exactly one open user
  task that nobody has acted on, with no service task on the way and, for a
  child token, no join on the way. The
  rules, their order and the reasoning are in
  `docs/07-workflow-execution.md` section 5.6.

What a recall does, in one transaction under the instance lock:

- The next stage's open task is cancelled, and its token is consumed.
- A new token and a new task for the signer alone are created on the signer's
  stage. Nothing is resolved again, so the stage cannot come back with other
  people on it or be skipped by its entry condition. The new token matters:
  `excludeNodeActors` reads the approvals of a stage per (node, token), and on
  the old token the recalled approval would still count.
- The decision and its signature stay as they were. The activity log shows the
  approval, a `TASK_RECALLED` record, then the new task. Form values are not
  restored; the signer can change them when signing again.
- Only `NODE_ACTIVATED` is emitted, pointing at the signer's stage. The next
  stage's cancelled task has no event of its own, so on `NODE_ACTIVATED`
  re-read that instance's tasks. A recall does not emit `INSTANCE_RETURNED`.
- Notifications already sent (email, webhook) cannot be taken back. Pending
  task-assigned and task-transferred notifications of the instance are
  superseded; SLA warnings and overdue notices are not.

## Delegation Rules

> The priority order and the root check below are unreleased (they landed after
> `v0.16.2`). Earlier versions ordered rules by creation time first.

A delegation rule passes a principal's approval seats to another member,
optionally only when a CEL condition holds. When several active rules apply, the
one with the higher `priority` number wins, as with manager rules. Between rules
with equal priority, the one created first wins. The rule list is shown in
priority-descending, newest-first order.

A rule's condition may read only these roots: `env`, `form`, `formData`,
`initiator` (with `memberId`), `instance` (`id`, `nodeId`, `state`,
`templateId`, `templateVersionId`, `title`), and `principal` (with `memberId`).
Saving a rule with any other root is refused. Rules saved before that check was
added are not changed. They still fail when evaluated.

> Unreleased (PR #127): deactivated agents.

A rule whose agent the host reports as deactivated is skipped: the next rule of
the principal applies, and when none is left the principal keeps the task. In a
chain A → B → C where C is deactivated, the task stops at B. BPM asks the
optional `resolveInactive` on the member resolver (`resolveInactiveMembers` on a
member-base directory) about the agents of the rules whose scope applies to the
case — once per node for the first hop of every candidate's chain, and once per
further hop that has such a rule. A rule out of scope is never looked up, so a
principal none of whose rules apply is never held up by the directory. Every
scope is evaluated first; a scope condition that fails to evaluate fails the
dispatch only when its rule is the one that would apply. Tasks already assigned
to a deactivated agent are not taken back. Without `resolveInactive`, or without
the identity module, delegation behaves as before.

Once a host implements it, dispatch depends on it. When `resolveInactive`
throws, or has not answered within 5 seconds, the launch, advance or
next-candidate step that needed it fails with a `ServiceUnavailableException`
(503) naming the member directory lookup, and its transaction rolls back. The
agent ids and the host's own error go to the server log only, never to the
caller, since a host error can carry internal details such as the directory's
address. A task is never handed to an agent who could not be
confirmed active, nor silently left with the principal. Keep the lookup
available: during a directory outage, no case can be dispatched to a node where
someone has a delegation rule that applies to it.

> Unreleased: the option to turn the level check off.

On a manager-chain stage (`ORG_MANAGER_CHAIN`) a delegate must hold at least the
position level of the manager they stand in for, when that manager has one. A
delegate with a lower level, or none, is not applied: the manager keeps the task and the activity payload
records it under `skippedDelegations`. Set
`managerChainDelegateGradeCheckEnabled: false` on `BPMRootModule` (default
`true`) to apply delegations there whatever the levels, as on any other stage.
Manual transfers and administrator reassignments keep their level check either
way. With the check off, a manager may delegate to the applicant, so set
`excludeInitiator` on a stage where the applicant must not sign their own case.
An exclusion removes the manager's whole seat when their delegate is someone it
keeps out, so the lower managers left on the chain can finish the stage without
anyone at `minPositionLevel`; `whenEmpty` applies only when nobody is left.

> Unreleased: keeping the approver when their delegate is the applicant.

Set `keepPrincipalWhenDelegateIsInitiator: true` on `BPMRootModule` (default
`false`) to leave the seat with the approver when their delegation ends at, or
passes through, the applicant or whoever submitted the case for them. It applies
to every kind of stage, also without `excludeInitiator`. The activity payload
records it under `skippedDelegations` with the reason `AGENT_IS_INITIATOR`. A
delegate the stage keeps out for another reason, for example because they signed
an earlier stage, is treated as before, and so is an approver who is the
applicant.

## GraphQL Surface

Importing `BPMRootModule` registers GraphQL resolvers for:

- Organization units (including the unreleased `orgUnitRetirementImpact` query),
  positions, memberships, manager resolution, and summary.
- Member profile lookup and member metadata cache inspection.
- Form definitions and form definition versions.
- Form option DataSource catalog, designer preview, authenticated runtime option
  queries, and read-only value-resolve queries for both preview and runtime.
- Approval templates, template versions, categories, validation, and dry run.
- Workflow instances, tokens, tasks, task candidates, decisions, activity logs,
  submit/process/approve/return/cancel/resubmit operations.
- Ad-hoc directives — see [Ad-hoc Directives](#ad-hoc-directives) below.
- The inbox page (`inboxTaskPage`) — see [Inbox page](#inbox-page) below.
- Signer recall (`recallTaskApproval` mutation, `recallableTaskId` query) — see
  [Signer Recall](#signer-recall); active only with `signerRecallEnabled`.
- Delegation rule CRUD and transfer support.
- Notifications, unread counts, preferences, and read status.
- Attachments, signed download URLs, and signed preview URLs.
- Decision signatures and signature-chain verification.

The schema is generated by NestJS GraphQL code-first decorators. Configure the
host `GraphQLModule` with `autoSchemaFile` if you want NestJS to generate the
schema at runtime.

## Inbox page

`inboxTaskPage` lists the signed-in member's open tasks, the set `inboxTasks`
lists, searched and sorted over all of them before a page is cut. `inboxTasks`
and `inboxTaskCount` are unchanged. Each row carries the task, the case title,
template name, applicant, submitted time, arrival time and the host's columns;
the field codes, the filter and sort rules and the error codes are in
`docs/api-reference.md`.

A host adds columns for data BPM does not hold:

```ts
@Injectable()
class VendorColumns implements BPMInboxColumnProvider {
  columns(): readonly BPMInboxColumn[] {
    return [{ key: 'vendor', type: 'TEXT' }];
  }

  resolve(cases: readonly BPMInboxColumnCase[]): BPMInboxColumnValues {
    return new Map(
      cases.map((item) => [
        item.instanceId,
        { vendor: String(item.formData['vendor'] ?? '') },
      ]),
    );
  }
}

BPMRootModule.forRoot({
  inboxColumnProvider: {
    provide: BPM_INBOX_COLUMN_PROVIDER,
    useClass: VendorColumns,
  },
});
```

`resolve` receives only cases the viewer has an open task on. It is asked about
the page alone, unless the request sorts or searches by a host column; then
about every case the built-in filters leave, and such a request is refused above
2000 rows. A provider that fails or is slow never takes the list away: only a
sort or a search on its columns answers 503. Applicant names are waited for
just as long and treated the same way.

## Ad-hoc Directives

Stage approvers can attach **instance-scoped** directives to the single
approval instance they are deciding — the workflow template is never
modified. Four directive types exist (`AdhocDirectiveTypeEnum`):

| Type                | Trigger                                                            | Effect                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COUNTERSIGN`       | Next user task is created                                          | Spawns a parallel ad-hoc task for the target on that stage. The token only advances once the original task **and** every countersign task are approved; a countersigner's rejection rejects the instance.                                                         |
| `PRE_APPROVAL`      | Immediately                                                        | Spawns a blocking ad-hoc task on the current stage. `onReject` (`AdhocPreApprovalRejectBehaviorEnum`) chooses `REJECT_INSTANCE` (whole instance rejected) or `RETURN_TO_ORIGIN` (decision handed back to the original approver, re-opening their task if needed). |
| `STAGE_NOTIFY`      | Current stage ends (approved / rejected / returned)                | Notifies the target — members through `NotificationService`, webhooks through `BPM_WORKFLOW_SERVICE_TASK_DISPATCHER`.                                                                                                                                             |
| `COMPLETION_NOTIFY` | Instance reaches `APPROVED` / `REJECTED` / `CANCELLED` / `EXPIRED` | Same delivery as `STAGE_NOTIFY`.                                                                                                                                                                                                                                  |

GraphQL surface: mutations `requestAdhocCountersign(taskId, target, comment?)`,
`requestAdhocPreApproval(taskId, target, onReject, comment?, holdRequester?)`,
`configureAdhocStageNotification(taskId, input)`,
`configureAdhocCompletionNotification(taskId, input)`,
`cancelAdhocDirective(directiveId)`; queries `adhocDirectives(instanceId)`,
`adhocTargetCandidates(taskId, orgUnitId, positionId, includeDescendants)` and
`adhocTargetPositionOptions(taskId, searchText, limit)`.
Every mutation acts as the current auth-context member, who must be the
task's assignee or candidate. `adhocTargetCandidates` expands one org unit
(optionally with its sub-units) or one position into the members it holds
today, for the add-signer dialog; the same member (or a BPM administrator) may
call it while the node allows added signers. It leaves out the caller, members
the host resolver reports as deactivated (`resolveInactive`) and members its
optional `resolveSelectable` does not offer, and answers an empty list with
`truncated: true` above 200 members. `adhocTargetPositionOptions` feeds the
dialog's position picker with the positions somebody holds today (id, code,
name; matched by code or name, at most 50) behind the same permission check.
See `docs/13-adhoc-directives.md` §9.2.

Behavioral contract:

- Countersign / pre-approval are gated by the node's
  `UserTaskNodeData.allowAddSigner` flag (template designers opt nodes in);
  the notification directives have no gate.
- `AdhocTargetInput` is polymorphic: `kind` = `MEMBER` (`memberIds`),
  `POSITION` (`positionId`), `ORG_UNIT_MEMBER` (`orgUnitId`,
  `includeDescendants?`), or `WEBHOOK` (`webhookUrl`,
  `webhookHeadersJson?` — notifications only). Member-style signers run
  through the same delegation pipeline as template-resolved approvers.
- Directive lifecycle (`AdhocDirectiveStatusEnum`): `PENDING` → `CONSUMED`
  when the effect applies, or `CANCELLED` when withdrawn by its creator or
  dropped by a return / reject / cancel of the instance. A pre-approval
  requested with `holdRequester: true` lets its target sign first: the
  requester's seat is `ON_HOLD` until it ends, and while it runs the member on
  hold may withdraw it (`docs/13-adhoc-directives.md` §4.3). Returned instances
  do not replay flow-affecting directives after resubmission.
- Notification recipients gain read access to the instance they were
  notified about.
- Storage: `AdhocDirectiveEntity` (`task_adhoc_directives` table) plus
  ad-hoc columns on `tasks`, created by migration
  `AdhocDirectives0000000017000` — included in `BPM_CORE_MIGRATIONS`, so
  hosts running the bundled migrations pick it up automatically.

## Shared Types

Workflow, form, condition, identity, organization, and status contracts live in
`@rytass/bpm-core-shared`.

```ts
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
```

Use shared contracts when building UI clients or host-side integration tests.

## Import Paths

The package root is the canonical import path for common host-facing APIs.
Stable feature subpaths are also published for narrower imports such as
migrations or notification dispatcher tokens.

```ts
import { AllExceptionsFilter, BPMAdminGuard, BPMAdminOnly, BPMAuthenticated, BPMAuthenticatedGuard, BPMCurrentAuthContext, BPMCurrentMemberId, BPMDesignerGuard, BPMDesignerOnly, BPMRootModule, buildTypeOrmModuleOptions, createBPMMemberBaseResolverProvider } from '@rytass/bpm-core-nestjs-module';

import { BPM_CORE_MIGRATIONS } from '@rytass/bpm-core-nestjs-module/migrations';
import { BPM_NOTIFICATION_DISPATCHER } from '@rytass/bpm-core-nestjs-module/notification';
```

`AllExceptionsFilter` is the BPM-aware global exception filter the wrapper
app uses on its NestJS bootstrap; hosts that want consistent GraphQL/HTTP
error responses can call `app.useGlobalFilters(new AllExceptionsFilter())`.

Use root imports for module wiring, guards, options, and adapter helpers.
Feature subpaths are intended for narrow integration tokens or migration lists.
Do not treat internal domain services as the primary host API unless their
method contracts are explicitly documented.

Do not import from internal compiled paths such as
`@rytass/bpm-core-nestjs-module/src/lib/...`.

## Local Development

From this repository, use the wrapper app to run the backend and client:

```bash
pnpm install
pnpm demo:reset
pnpm api
pnpm client
```

`pnpm demo:reset` runs migrations before resetting and seeding develop data. Use
`pnpm migration:run` separately only when you need migrations without resetting
the wrapper-app seed scenario.

Default local service URLs:

- API: `http://localhost:17603`
- GraphQL: `http://localhost:17603/graphql`
- Client: `http://localhost:17602`

The normal local flow uses Vault-backed develop secrets. `docker compose` is not
required for local verification.

`pnpm demo:reset` is a repository wrapper-app command, not a package feature. It
resets the develop schema and seeds a Taiwan manufacturing scenario through
`apps/api/tools/reset-demo-data.ts`, including DB-backed test members in
`api_test_members`. Staging uses the same script through `pnpm staging:reset`
with `VAULT_PATH=bpm_core/staging`.

## Verification

Before publishing:

```bash
pnpm nx test bpm-core --runInBand
pnpm nx typecheck bpm-core
pnpm nx build bpm-core
```

Repository-wide checks:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Publishing

Releases are cut with `nx release` for all four published packages
(`shared`, `bpm-core`, `bpm-core-client`, `bpm-core-react`). They share one
version number. Do not run `npm publish` by hand and do not edit `version` in
`package.json`. The full procedure, including the build steps and the order of
the release commands, is in the repository root `CLAUDE.md` ("Releasing") and in
[`docs/api-reference.md`](../../docs/api-reference.md) ("Publish Procedure").

Check the registry after every release, because the command's exit code alone
does not prove that every package was published.

## Production Notes

- BPM boots with no attachment options at all. An unset
  `attachmentSignedUrlSecret` is generated per process at boot (with a stderr
  warning) — never a value published in this package — so set a shared secret
  once the API runs more than one replica, or when a restart must not
  invalidate the signed URLs handed out in the last few minutes.
  `attachmentAllowInsecureSignedUrlSecret` is deprecated and ignored.
- Use a production storage adapter instead of local filesystem storage.
- Keep old signature keys available for verification after key rotation.
- Keep in-process schedulers disabled in API replicas unless a dedicated worker
  is not available.
- Do not enable TypeORM `synchronize` in production.
- Ensure GraphQL auth context is available for protected operations.
- Run migrations before serving traffic with a new package version, and
  install the PostgreSQL extensions listed under "Database prerequisites"
  once, with a privileged role, before the first run.

## License

MIT
