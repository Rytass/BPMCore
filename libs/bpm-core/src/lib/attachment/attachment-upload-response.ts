import type { AttachmentEntity } from './attachment.entity';
import type { AttachmentSourceEnum } from './attachment.enums';

/**
 * Body of a 201 from `POST <prefix>/upload` and `/supplement` (ADR 31 §1.4
 * step 13): the fields of the GraphQL `Attachment` type, in their GraphQL
 * representation. `sizeBytes` is a string (a bigint does not fit a JSON number
 * in general) and `createdAt` an ISO 8601 string.
 */
export interface AttachmentUploadResponse {
  readonly checksumSha256: string;
  readonly createdAt: string;
  readonly filename: string;
  readonly formFieldPath: string | null;
  readonly id: string;
  readonly instanceId: string | null;
  readonly mimeType: string;
  readonly note: string | null;
  readonly sizeBytes: string;
  readonly source: AttachmentSourceEnum;
  readonly storageKey: string;
  readonly storageProvider: string;
  readonly taskId: string | null;
  readonly uploaderMemberId: string;
}

/**
 * Field by field on purpose: the entity is a TypeORM object whose `bigint`
 * column may arrive as a number or a string, and a spread would also carry
 * whatever else a later column adds to the wire.
 */
export function toAttachmentUploadResponse(
  attachment: AttachmentEntity,
): AttachmentUploadResponse {
  return {
    checksumSha256: attachment.checksumSha256,
    createdAt: new Date(attachment.createdAt).toISOString(),
    filename: attachment.filename,
    formFieldPath: attachment.formFieldPath ?? null,
    id: attachment.id,
    instanceId: attachment.instanceId ?? null,
    mimeType: attachment.mimeType,
    note: attachment.note ?? null,
    sizeBytes: String(attachment.sizeBytes),
    source: attachment.source,
    storageKey: attachment.storageKey,
    storageProvider: attachment.storageProvider,
    taskId: attachment.taskId ?? null,
    uploaderMemberId: attachment.uploaderMemberId,
  };
}
