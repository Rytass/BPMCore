import { createHash, type Hash } from 'node:crypto';
import { Transform, type TransformCallback } from 'node:stream';

/**
 * Which limit a streaming upload went over: the `sizeBytes` the client
 * declared, or the host's `attachmentUploadMaxBytes`.
 */
export type AttachmentUploadOverflow = 'declared' | 'max';

/**
 * Pass-through that counts the bytes of a streaming upload and hashes them
 * (sha256) on their way to storage (ADR 31 §1.4 step 6).
 *
 * The moment the running total goes over a limit it emits `overflow`
 * synchronously (so the owner can `unpipe` the source before the next chunk)
 * and from then on takes in and drops every chunk. It never errors and is
 * never destroyed by itself: the owner ends it normally, so the storage's
 * write finishes (ADR 31 §1.4 step 7).
 */
export class AttachmentUploadMeter extends Transform {
  private readonly hash: Hash = createHash('sha256');
  private received = 0;
  private overflowedAt: AttachmentUploadOverflow | null = null;

  constructor(
    private readonly declaredBytes: number,
    private readonly maxBytes: number,
  ) {
    super();
  }

  /** Bytes taken in so far, including the chunk that went over a limit. */
  get receivedBytes(): number {
    return this.received;
  }

  get overflow(): AttachmentUploadOverflow | null {
    return this.overflowedAt;
  }

  /** The sha256 of everything let through. Call after the stream has ended. */
  digestHex(): string {
    return this.hash.copy().digest('hex');
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: TransformCallback,
  ): void {
    if (this.overflowedAt !== null) {
      callback();

      return;
    }

    this.received += chunk.length;

    // The host's limit first: it is the one a request must never get past.
    const overflow: AttachmentUploadOverflow | null =
      this.received > this.maxBytes
        ? 'max'
        : this.received > this.declaredBytes
          ? 'declared'
          : null;

    if (overflow !== null) {
      this.overflowedAt = overflow;
      this.emit('overflow', overflow);
      callback();

      return;
    }

    this.hash.update(chunk);
    callback(null, chunk);
  }
}
