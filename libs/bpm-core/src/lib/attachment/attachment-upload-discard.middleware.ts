import type { IncomingMessage, ServerResponse } from 'node:http';
import { Inject, Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import {
  BPM_ATTACHMENT_OPTIONS,
  type BPMResolvedAttachmentOptions,
} from './attachment-options';

/**
 * How much more than `uploadMaxBytes` the rest of a refused upload body may
 * run to before the connection is cut (ADR 31 §1.4, "丟棄上限"). Not a setting.
 */
export const ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES = 1024 * 1024;

/**
 * How long after the response a still-unread body may keep a connection busy
 * before it is cut. Not a setting.
 */
export const ATTACHMENT_UPLOAD_DISCARD_TIMEOUT_MS = 60_000;

export interface AttachmentUploadDiscardLimits {
  readonly extraBytes: number;
  readonly timeoutMs: number;
}

/**
 * Where the two limits above come from. `AttachmentModule` provides the
 * constants; the token exists so a test can swap in a short timeout. It is
 * deliberately not exported from the package index.
 */
export const ATTACHMENT_UPLOAD_DISCARD_LIMITS: unique symbol = Symbol(
  'ATTACHMENT_UPLOAD_DISCARD_LIMITS',
);

export const DEFAULT_ATTACHMENT_UPLOAD_DISCARD_LIMITS: AttachmentUploadDiscardLimits =
  {
    extraBytes: ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES,
    timeoutMs: ATTACHMENT_UPLOAD_DISCARD_TIMEOUT_MS,
  };

/**
 * Bounds what a refused streaming upload may still cost (ADR 31 §1.4).
 *
 * The upload endpoints answer a refusal (401 from a guard, 400/403/404/409/
 * 413/415/500 from the handler) without reading the body, so the client can
 * still read the status code. This middleware runs before the guards, so it
 * sees every one of those refusals. When the response has been sent and the
 * request is not read to its end, it drains the rest and counts it; past
 * `uploadMaxBytes + 1 MiB`, or when the body is still not through
 * 60 seconds after the response, it destroys the socket. An accepted upload
 * has been read to the end by then, and nothing happens.
 *
 * The drain starts at `finish`, not before: a `data` listener added earlier
 * would take the file away from the handler that is about to read it.
 */
@Injectable()
export class AttachmentUploadDiscardMiddleware implements NestMiddleware {
  constructor(
    @Inject(BPM_ATTACHMENT_OPTIONS)
    private readonly options: BPMResolvedAttachmentOptions,
    @Inject(ATTACHMENT_UPLOAD_DISCARD_LIMITS)
    private readonly limits: AttachmentUploadDiscardLimits,
  ) {}

  use(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    const onFinish = (): void => {
      res.off('close', onClose);
      this.discardRest(req);
    };
    const onClose = (): void => {
      res.off('finish', onFinish);
    };

    // Before Node's own `finish` listener, not after: when that one finds a
    // request nobody started reading it dumps it, and a dumped request never
    // emits `data` again, so there would be nothing left to count. Starting to
    // read first (`resume()` below) makes Node leave the request to us.
    res.prependListener('finish', onFinish);
    res.once('close', onClose);

    next();
  }

  private discardRest(req: IncomingMessage): void {
    if (req.readableEnded || req.destroyed) {
      return;
    }

    const maxDiscardedBytes =
      this.options.uploadMaxBytes + this.limits.extraBytes;
    let discardedBytes = 0;

    const cut = (): void => {
      cleanup();
      req.socket.destroy();
    };
    const onData = (chunk: Buffer): void => {
      discardedBytes += chunk.length;

      if (discardedBytes > maxDiscardedBytes) {
        cut();
      }
    };
    const onSettled = (): void => cleanup();
    const cleanup = (): void => {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', onSettled);
      req.off('close', onSettled);
    };

    const timer = setTimeout(cut, this.limits.timeoutMs);
    // Never the reason the process stays up.
    timer.unref();

    req.on('data', onData);
    req.once('end', onSettled);
    req.once('close', onSettled);
    // Left on for the rest of the request: destroying the socket (or the
    // client dropping it) can surface as an error on a request nobody else
    // listens to, and that must not take the process down.
    req.on('error', ignoreError);
    req.resume();
  }
}

function ignoreError(): void {
  // See `discardRest`.
}
