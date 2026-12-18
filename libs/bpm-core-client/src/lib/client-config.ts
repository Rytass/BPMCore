/**
 * Programmatic configuration override for the BPM client transport.
 *
 * The default endpoint resolution (`NEXT_PUBLIC_API_URL` → localhost →
 * same-origin) covers Next.js consumers. Node-side scripts (cron
 * workers, one-off org seeds, integration tests) usually cannot rely on
 * environment variables and need a programmatic hook. Call
 * {@link configureBPMClient} once at startup; subsequent
 * `requestGraphQl` and REST auth calls honor the override.
 */

export interface BPMClientConfig {
  /**
   * Override the GraphQL endpoint URL. When provided, takes precedence
   * over `NEXT_PUBLIC_API_URL` and the default localhost / same-origin
   * resolution. Pass an absolute URL ending without `/graphql` to also
   * derive the REST `/auth/*` base URL automatically, or pass the full
   * `https://host/graphql` form to set the GraphQL endpoint directly.
   *
   * If you need different bases for GraphQL vs `/auth/*` (rare — most
   * hosts colocate them), set both `baseUrl` and `authBaseUrl`.
   */
  readonly baseUrl?: string;

  /**
   * Override the REST `/auth/*` base URL independently of `baseUrl`.
   * Most hosts colocate GraphQL and auth on the same origin; this knob
   * exists for the rare split-origin deployment.
   */
  readonly authBaseUrl?: string;

  /**
   * Replace the global `fetch` implementation. Useful when running on a
   * runtime without a global `fetch` (older Node versions, edge runtimes
   * with custom polyfills) or when you want to inject a tracing wrapper.
   */
  readonly fetch?: typeof fetch;

  /**
   * Additional headers merged into every outbound request. Use this to
   * pass service tokens, tracing headers, or a server-side session
   * cookie that the browser would normally send automatically.
   *
   * Note: `Content-Type` is set internally for GraphQL POSTs and
   * cannot be overridden through this option.
   */
  readonly headers?: Readonly<Record<string, string>>;

  /**
   * Base URL of the streaming attachment upload (without `/upload` or
   * `/supplement`), for example `https://host.example.com/attachments`. When
   * set, `uploadAttachment` and `supplementInstanceAttachment` post the file's
   * raw bytes to `${attachmentUploadBaseUrl}/upload` and `/supplement`
   * instead of sending base64 through GraphQL (ADR 31). Not set by default:
   * the host confirms that its proxy forwards that path, and streams it.
   */
  readonly attachmentUploadBaseUrl?: string;

  /**
   * Largest file, in bytes, the streaming upload sends. Keep it equal to the
   * server's `attachmentUploadMaxBytes`. A larger file is refused before
   * anything is sent. Only read when `attachmentUploadBaseUrl` is set; without
   * it the server's answer is the only check.
   */
  readonly attachmentUploadMaxBytes?: number;
}

/** Largest file the GraphQL base64 upload accepts: the server DTO's cap. */
const GRAPHQL_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

let currentConfig: BPMClientConfig = {};

/**
 * Sets the active {@link BPMClientConfig}. Subsequent calls **replace**
 * the previous configuration; pass `{}` to reset to environment-based
 * defaults.
 *
 * Idiomatic call site is the very top of a Node worker's bootstrap:
 *
 * ```ts
 * import { configureBPMClient } from '@rytass/bpm-core-client';
 *
 * configureBPMClient({
 *   baseUrl: 'https://api.host.example.com',
 *   headers: { 'X-Service-Token': process.env.BPM_SYNC_TOKEN ?? '' },
 * });
 * ```
 *
 * Browser consumers under Next.js typically do **not** need to call
 * this — `NEXT_PUBLIC_API_URL` plus same-origin defaults cover the
 * common case.
 */
export function configureBPMClient(config: BPMClientConfig): void {
  currentConfig = { ...config };
}

/**
 * Reads the active {@link BPMClientConfig}. Exposed primarily for tests
 * and for inspecting the current override at runtime — consumers should
 * use {@link configureBPMClient} to mutate, never reach in directly.
 */
export function readBPMClientConfig(): BPMClientConfig {
  return currentConfig;
}

/**
 * Resolves the effective `fetch` implementation honoring the active
 * override, falling back to the global `fetch`.
 */
export function resolveBPMFetch(): typeof fetch {
  return currentConfig.fetch ?? globalThis.fetch;
}

/**
 * Returns the headers configured via {@link configureBPMClient}.
 * Internal transports merge these into every outbound request.
 */
export function readBPMConfiguredHeaders(): Readonly<Record<string, string>> {
  return currentConfig.headers ?? {};
}

/**
 * The streaming upload base URL, without a trailing slash, or `null` when the
 * client is not configured for streaming uploads (ADR 31 §3.1).
 */
export function readAttachmentUploadBaseUrl(): string | null {
  const baseUrl = currentConfig.attachmentUploadBaseUrl?.trim();

  return baseUrl ? baseUrl.replace(/\/+$/, '') : null;
}

/**
 * The largest attachment, in bytes, a screen may let the user pick (ADR 31
 * §3.1), or `null` when the client does not know it.
 *
 * - No `attachmentUploadBaseUrl`: uploads go through GraphQL, whose cap is
 *   10 MiB, so that is the answer.
 * - `attachmentUploadBaseUrl` and `attachmentUploadMaxBytes`: the configured
 *   value; a larger file is refused before it is sent.
 * - Only `attachmentUploadBaseUrl`: `null`, the server decides.
 *
 * A `attachmentUploadMaxBytes` that is not a positive safe integer counts as
 * not set, as it does on the server.
 */
export function readAttachmentUploadMaxBytes(): number | null {
  if (readAttachmentUploadBaseUrl() === null) {
    return GRAPHQL_ATTACHMENT_MAX_BYTES;
  }

  const maxBytes = currentConfig.attachmentUploadMaxBytes;

  return typeof maxBytes === 'number' &&
    Number.isSafeInteger(maxBytes) &&
    maxBytes > 0
    ? maxBytes
    : null;
}
