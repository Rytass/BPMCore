import { SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH } from './dto/supplement-instance-attachment.input';

/** Request header that carries the metadata of a streaming upload (ADR 31 §1.2). */
export const ATTACHMENT_UPLOAD_METADATA_HEADER = 'X-BPM-Attachment';

/** The only media type a streaming upload body may declare (ADR 31 §1.3). */
export const ATTACHMENT_UPLOAD_CONTENT_TYPE = 'application/octet-stream';

/** Longest metadata header value accepted, in characters (ADR 31 §1.2). */
export const ATTACHMENT_UPLOAD_METADATA_HEADER_MAX_LENGTH = 12 * 1024;

export type AttachmentUploadKind = 'supplement' | 'upload';

/** Metadata of `POST <prefix>/upload`. Absent optional fields come out as `null`. */
export interface AttachmentUploadStreamMetadata {
  readonly checksumSha256: string | null;
  readonly filename: string;
  readonly formFieldPath: string | null;
  readonly instanceId: string | null;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly taskId: string | null;
}

/** Metadata of `POST <prefix>/supplement`. */
export interface AttachmentSupplementStreamMetadata {
  readonly checksumSha256: string | null;
  readonly filename: string;
  readonly instanceId: string;
  readonly mimeType: string;
  readonly note: string | null;
  readonly sizeBytes: number;
}

/**
 * Parsing never throws: a bad header is `{ ok: false, message }`, and the
 * caller (the controller) answers it with a 400 carrying `message`.
 */
export type AttachmentUploadMetadataResult<TMetadata> =
  | { readonly message: string; readonly ok: false }
  | { readonly metadata: TMetadata; readonly ok: true };

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME_TYPE_PATTERN = /^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
/* eslint-disable no-control-regex */
// U+0000-U+001F and U+007F.
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;
// The same set without \t \n \r, which a note may hold.
const NOTE_CONTROL_CHARACTER_PATTERN =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
/* eslint-enable no-control-regex */

const FILENAME_MAX_LENGTH = 255;
const MIME_TYPE_MAX_LENGTH = 255;
const FORM_FIELD_PATH_MAX_LENGTH = 255;

const UPLOAD_FIELDS: ReadonlySet<string> = new Set([
  'checksumSha256',
  'filename',
  'formFieldPath',
  'instanceId',
  'mimeType',
  'sizeBytes',
  'taskId',
]);
const SUPPLEMENT_FIELDS: ReadonlySet<string> = new Set([
  'checksumSha256',
  'filename',
  'instanceId',
  'mimeType',
  'note',
  'sizeBytes',
]);

type FieldResult<TValue> =
  | { readonly message: string; readonly ok: false }
  | { readonly ok: true; readonly value: TValue };

/**
 * Reads the `X-BPM-Attachment` header of a streaming upload (ADR 31 §1.2).
 * Plain function, no `ValidationPipe`: a host does not necessarily mount one.
 *
 * `header` is whatever the request carries for that header; a value that
 * arrives as an array (more than one) is refused like a comma-joined one.
 */
export function parseAttachmentUploadMetadata(
  header: string | readonly string[] | undefined,
  kind: 'upload',
): AttachmentUploadMetadataResult<AttachmentUploadStreamMetadata>;
export function parseAttachmentUploadMetadata(
  header: string | readonly string[] | undefined,
  kind: 'supplement',
): AttachmentUploadMetadataResult<AttachmentSupplementStreamMetadata>;
export function parseAttachmentUploadMetadata(
  header: string | readonly string[] | undefined,
  kind: AttachmentUploadKind,
): AttachmentUploadMetadataResult<
  AttachmentSupplementStreamMetadata | AttachmentUploadStreamMetadata
> {
  const record = decodeHeader(header);

  if (!record.ok) {
    return record;
  }

  return kind === 'upload'
    ? parseUploadRecord(record.value)
    : parseSupplementRecord(record.value);
}

/**
 * Whether a `Content-Type` header names `application/octet-stream`. The
 * parameters after `;` are ignored and the comparison is case-insensitive
 * (ADR 31 §1.3).
 */
export function isAttachmentUploadContentType(
  contentType: string | undefined,
): boolean {
  if (typeof contentType !== 'string') {
    return false;
  }

  return (
    (contentType.split(';')[0] ?? '').trim().toLowerCase() ===
    ATTACHMENT_UPLOAD_CONTENT_TYPE
  );
}

function decodeHeader(
  header: string | readonly string[] | undefined,
): FieldResult<Readonly<Record<string, unknown>>> {
  if (header === undefined) {
    return fail(`${ATTACHMENT_UPLOAD_METADATA_HEADER} header is required`);
  }

  if (typeof header !== 'string') {
    return fail(
      `${ATTACHMENT_UPLOAD_METADATA_HEADER} header must be sent exactly once`,
    );
  }

  if (header.length === 0) {
    return fail(`${ATTACHMENT_UPLOAD_METADATA_HEADER} header is required`);
  }

  if (header.length > ATTACHMENT_UPLOAD_METADATA_HEADER_MAX_LENGTH) {
    return fail(
      `${ATTACHMENT_UPLOAD_METADATA_HEADER} header is longer than ${ATTACHMENT_UPLOAD_METADATA_HEADER_MAX_LENGTH} characters`,
    );
  }

  // Checked before decoding: `Buffer.from(x, 'base64url')` skips characters it
  // does not know instead of failing. A repeated header arrives joined with
  // ", ", which this refuses too. One character more than a multiple of four
  // cannot be the end of a base64url value.
  if (!BASE64URL_PATTERN.test(header) || header.length % 4 === 1) {
    return fail(
      `${ATTACHMENT_UPLOAD_METADATA_HEADER} header must be a single base64url value`,
    );
  }

  const decoded = decodeUtf8Strict(Buffer.from(header, 'base64url'));

  if (decoded === null) {
    return fail(
      `${ATTACHMENT_UPLOAD_METADATA_HEADER} header is not valid UTF-8`,
    );
  }

  const parsed = parseJson(decoded);

  if (!isPlainObject(parsed)) {
    return fail(
      `${ATTACHMENT_UPLOAD_METADATA_HEADER} header must hold a JSON object`,
    );
  }

  return { ok: true, value: parsed };
}

function parseUploadRecord(
  record: Readonly<Record<string, unknown>>,
): AttachmentUploadMetadataResult<AttachmentUploadStreamMetadata> {
  const unknownField = findUnknownField(record, UPLOAD_FIELDS);

  if (unknownField !== null) {
    return fail(`Unknown attachment field "${unknownField}"`);
  }

  const filename = readFilename(record);
  const mimeType = readMimeType(record);
  const sizeBytes = readSizeBytes(record);
  const formFieldPath = readOptionalText(
    record,
    'formFieldPath',
    FORM_FIELD_PATH_MAX_LENGTH,
    CONTROL_CHARACTER_PATTERN,
  );
  const instanceId = readOptionalUuid(record, 'instanceId');
  const taskId = readOptionalUuid(record, 'taskId');
  const checksumSha256 = readChecksum(record);

  if (!filename.ok) return filename;
  if (!mimeType.ok) return mimeType;
  if (!sizeBytes.ok) return sizeBytes;
  if (!formFieldPath.ok) return formFieldPath;
  if (!instanceId.ok) return instanceId;
  if (!taskId.ok) return taskId;
  if (!checksumSha256.ok) return checksumSha256;

  return {
    metadata: {
      checksumSha256: checksumSha256.value,
      filename: filename.value,
      formFieldPath: formFieldPath.value,
      instanceId: instanceId.value,
      mimeType: mimeType.value,
      sizeBytes: sizeBytes.value,
      taskId: taskId.value,
    },
    ok: true,
  };
}

function parseSupplementRecord(
  record: Readonly<Record<string, unknown>>,
): AttachmentUploadMetadataResult<AttachmentSupplementStreamMetadata> {
  const unknownField = findUnknownField(record, SUPPLEMENT_FIELDS);

  if (unknownField !== null) {
    return fail(`Unknown attachment field "${unknownField}"`);
  }

  const filename = readFilename(record);
  const mimeType = readMimeType(record);
  const sizeBytes = readSizeBytes(record);
  const instanceId = readRequiredUuid(record, 'instanceId');
  const checksumSha256 = readChecksum(record);
  const note = readOptionalText(
    record,
    'note',
    SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH,
    NOTE_CONTROL_CHARACTER_PATTERN,
  );

  if (!filename.ok) return filename;
  if (!mimeType.ok) return mimeType;
  if (!sizeBytes.ok) return sizeBytes;
  if (!instanceId.ok) return instanceId;
  if (!checksumSha256.ok) return checksumSha256;
  if (!note.ok) return note;

  return {
    metadata: {
      checksumSha256: checksumSha256.value,
      filename: filename.value,
      instanceId: instanceId.value,
      mimeType: mimeType.value,
      note: note.value,
      sizeBytes: sizeBytes.value,
    },
    ok: true,
  };
}

function readFilename(
  record: Readonly<Record<string, unknown>>,
): FieldResult<string> {
  const value = readOwn(record, 'filename');

  if (typeof value !== 'string') {
    return fail('filename is required and must be a string');
  }

  if (value.length < 1 || value.length > FILENAME_MAX_LENGTH) {
    return fail(`filename must be 1 to ${FILENAME_MAX_LENGTH} characters`);
  }

  if (CONTROL_CHARACTER_PATTERN.test(value)) {
    return fail('filename must not contain control characters');
  }

  return { ok: true, value };
}

function readMimeType(
  record: Readonly<Record<string, unknown>>,
): FieldResult<string> {
  const value = readOwn(record, 'mimeType');

  if (typeof value !== 'string') {
    return fail('mimeType is required and must be a string');
  }

  if (value.length > MIME_TYPE_MAX_LENGTH || !MIME_TYPE_PATTERN.test(value)) {
    return fail('mimeType must be a media type such as application/pdf');
  }

  return { ok: true, value };
}

function readSizeBytes(
  record: Readonly<Record<string, unknown>>,
): FieldResult<number> {
  const value = readOwn(record, 'sizeBytes');

  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    return fail('sizeBytes is required and must be a positive safe integer');
  }

  return { ok: true, value };
}

function readChecksum(
  record: Readonly<Record<string, unknown>>,
): FieldResult<string | null> {
  const value = readOwn(record, 'checksumSha256');

  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'string' || !SHA256_PATTERN.test(value)) {
    return fail(
      'checksumSha256 must be 64 lowercase hexadecimal characters or null',
    );
  }

  return { ok: true, value };
}

function readOptionalText(
  record: Readonly<Record<string, unknown>>,
  field: string,
  maxLength: number,
  forbidden: RegExp,
): FieldResult<string | null> {
  const value = readOwn(record, field);

  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== 'string') {
    return fail(`${field} must be a string or null`);
  }

  if (value.length > maxLength) {
    return fail(`${field} must be at most ${maxLength} characters`);
  }

  if (forbidden.test(value)) {
    return fail(`${field} must not contain control characters`);
  }

  return { ok: true, value };
}

function readOptionalUuid(
  record: Readonly<Record<string, unknown>>,
  field: string,
): FieldResult<string | null> {
  const value = readOwn(record, field);

  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }

  return readUuid(value, field);
}

function readRequiredUuid(
  record: Readonly<Record<string, unknown>>,
  field: string,
): FieldResult<string> {
  return readUuid(readOwn(record, field), field);
}

// Lower-cased so the service's string comparison of ids (`task.instanceId !==
// instanceId`) does not turn an upper-case spelling into a refusal.
function readUuid(value: unknown, field: string): FieldResult<string> {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    return fail(`${field} must be a UUID`);
  }

  return { ok: true, value: value.toLowerCase() };
}

function findUnknownField(
  record: Readonly<Record<string, unknown>>,
  allowed: ReadonlySet<string>,
): string | null {
  return Object.keys(record).find((key): boolean => !allowed.has(key)) ?? null;
}

// Own properties only, and only the one asked for: nothing is spread or
// assigned from the parsed object.
function readOwn(
  record: Readonly<Record<string, unknown>>,
  field: string,
): unknown {
  return Object.prototype.hasOwnProperty.call(record, field)
    ? record[field]
    : undefined;
}

function decodeUtf8Strict(bytes: Uint8Array): string | null {
  try {
    // `ignoreBOM: true` keeps a leading BOM in the text, where JSON.parse
    // refuses it, instead of dropping it silently.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes,
    );
  } catch {
    return null;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function isPlainObject(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string): {
  readonly message: string;
  readonly ok: false;
} {
  return { message, ok: false };
}
