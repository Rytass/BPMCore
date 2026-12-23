import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import * as http from 'node:http';
import * as net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable, type Readable } from 'node:stream';
import { BadRequestException, type INestApplication } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Request } from 'express';
import { BPMAuthModule } from '../bpm-auth/bpm-auth.module';
import {
  applyBPMResolverMetadata,
  listBPMResolverHandlers,
} from '../bpm-auth/bpm-resolver-metadata';
import { BPMRootModule } from '../bpm/bpm-root.module';
import { MembershipEntity } from '../organization/membership.entity';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { TaskCandidateEntity } from '../workflow-engine/task-candidate.entity';
import { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import { ApprovalInstanceStateEnum } from '../workflow-engine/workflow-engine.enums';
import { AttachmentController } from './attachment.controller';
import { AttachmentEntity } from './attachment.entity';
import { AttachmentModule } from './attachment.module';
import { AttachmentService } from './attachment.service';
import {
  ATTACHMENT_STORAGE,
  type AttachmentStorage,
} from './attachment-storage.token';
import { createLocalAttachmentStorage } from './attachment-storage.provider';
import { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';
import {
  ATTACHMENT_UPLOAD_DISCARD_LIMITS,
  ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES,
  ATTACHMENT_UPLOAD_DISCARD_TIMEOUT_MS,
  type AttachmentUploadDiscardLimits,
} from './attachment-upload-discard.middleware';

jest.setTimeout(60_000);

const MIB = 1024 * 1024;
const MEMBER_A = 'member-a'; // files the case
const MEMBER_B = 'member-b'; // signed in, has nothing to do with the case
const INSTANCE_ID = '8e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
const RUNNING_INSTANCE_ID = '5b0c1c3e-2a64-4d47-8a79-1d2f6c0a9b10';
const MISSING_INSTANCE_ID = 'f1f1f1f1-aaaa-4bbb-8ccc-dddddddddddd';
const TASK_ID = '0b0f0a8c-6c5e-4d6f-9a51-6f4f2a0c1e11';
const FOREIGN_TASK_ID = '6a9a1f7e-3d0e-4a53-8f55-2c4f3b1d7e22';
const HELLO = Buffer.from('hello');
const HELLO_SHA256 = createHash('sha256').update(HELLO).digest('hex');

// ---------------------------------------------------------------- the app

interface MemoryStorage {
  readonly files: Map<string, Buffer>;
  readonly remove: jest.Mock;
  readonly storage: AttachmentStorage;
  readonly write: jest.Mock;
}

/**
 * A storage that reads the stream the way `@rytass/storages-adapter-local`
 * 0.3.0 does: `source.pipe(sink)`, done on the sink's `finish`.
 */
function createMemoryStorage(): MemoryStorage {
  const files = new Map<string, Buffer>();
  const write = jest.fn(
    (
      file: Buffer | Readable,
      options: { readonly filename: string },
    ): Promise<{ readonly key: string }> =>
      new Promise((resolve, reject): void => {
        const chunks: Buffer[] = [];

        if (Buffer.isBuffer(file)) {
          files.set(options.filename, file);
          resolve({ key: options.filename });

          return;
        }

        const sink = new Writable({
          write(chunk: Buffer, _encoding, callback): void {
            chunks.push(chunk);
            callback();
          },
        });

        sink.on('finish', (): void => {
          files.set(options.filename, Buffer.concat(chunks));
          resolve({ key: options.filename });
        });
        sink.on('error', reject);
        file.pipe(sink);
      }),
  );
  const remove = jest.fn((key: string): Promise<void> => {
    files.delete(key);

    return Promise.resolve();
  });
  const read = jest.fn((key: string): Promise<Buffer> =>
    Promise.resolve(files.get(key) ?? Buffer.alloc(0)),
  );
  const storage = { read, remove, write } as unknown as AttachmentStorage;

  return { files, remove, storage, write };
}

interface UploadApp {
  readonly app: INestApplication;
  readonly baseUrl: string;
  readonly connections: readonly ServerConnection[];
  readonly memory: MemoryStorage;
  readonly rows: Map<string, AttachmentEntity>;
  readonly service: AttachmentService;
  readonly stop: () => Promise<void>;
}

interface ServerConnection {
  bytesRead: number;
  closed: boolean;
}

interface UploadAppOptions {
  readonly discardLimits?: AttachmentUploadDiscardLimits;
  /** How long a lookup of the case takes, as a real query would. */
  readonly lookupDelayMs?: number;
  /** Mounts a body parser on the upload routes, as a careless host would. */
  readonly mountRawBodyParser?: boolean;
  readonly routePrefix?: string;
  /** Replaces the in-memory storage (`memory` then only counts nothing). */
  readonly storage?: AttachmentStorage;
  readonly uploadMaxBytes?: number;
}

function createInstance(
  id: string,
  state: ApprovalInstanceStateEnum,
): ApprovalInstanceEntity {
  return Object.assign(new ApprovalInstanceEntity(), {
    id,
    initiatorMemberId: MEMBER_A,
    state,
    submittedByMemberId: null,
    templateId: 'template-1',
    templateVersionId: 'version-1',
  });
}

/**
 * The real `AttachmentModule` (controller, service, middleware, `configure`)
 * on a real Nest app listening on an ephemeral port. Only what the module
 * reaches outside itself is replaced: storage, the repositories, the
 * supplement policy, and the auth context (read from `x-test-member`; absent
 * means signed out).
 */
async function startUploadApp(
  options: UploadAppOptions = {},
): Promise<UploadApp> {
  const memory = createMemoryStorage();
  const rows = new Map<string, AttachmentEntity>();
  const instances = new Map<string, ApprovalInstanceEntity>([
    [
      INSTANCE_ID,
      createInstance(INSTANCE_ID, ApprovalInstanceStateEnum.APPROVED),
    ],
    [
      RUNNING_INSTANCE_ID,
      createInstance(RUNNING_INSTANCE_ID, ApprovalInstanceStateEnum.RUNNING),
    ],
  ]);
  const tasks = new Map<string, Partial<TaskEntity>>([
    [
      TASK_ID,
      { assigneeMemberId: 'member-c', id: TASK_ID, instanceId: INSTANCE_ID },
    ],
    [
      FOREIGN_TASK_ID,
      {
        assigneeMemberId: 'member-c',
        id: FOREIGN_TASK_ID,
        instanceId: MISSING_INSTANCE_ID,
      },
    ],
  ]);
  const attachmentRepository = {
    create: (entity: Partial<AttachmentEntity>): AttachmentEntity =>
      Object.assign(new AttachmentEntity(), entity),
    findOne: ({
      where,
    }: {
      readonly where: { readonly id: string };
    }): Promise<AttachmentEntity | null> =>
      Promise.resolve(rows.get(where.id) ?? null),
    manager: {
      transaction: (
        work: (manager: unknown) => Promise<unknown>,
      ): Promise<unknown> =>
        work({
          getRepository: (entity: unknown): unknown =>
            entity === ApprovalTemplateEntity
              ? {
                  findOne: (): Promise<unknown> =>
                    Promise.resolve({ id: 'template-1', key: 'asset' }),
                }
              : attachmentRepository,
        }),
    },
    save: (entity: AttachmentEntity): Promise<AttachmentEntity> => {
      const saved = Object.assign(entity, { createdAt: new Date() });

      rows.set(saved.id, saved);

      return Promise.resolve(saved);
    },
  };
  const eligibility = {
    evaluate: (
      instance: ApprovalInstanceEntity,
      memberId: string,
    ): Promise<string> =>
      Promise.resolve(
        instance.state !== ApprovalInstanceStateEnum.APPROVED
          ? 'STATE_NOT_SUPPLEMENTABLE'
          : memberId === MEMBER_A
            ? 'ALLOWED'
            : 'FORBIDDEN',
      ),
    holdsSupplementPosition: (): Promise<boolean> => Promise.resolve(false),
  };
  const builder = Test.createTestingModule({
    imports: [
      BPMAuthModule.forRoot({
        contextFactory: (context) => {
          const member = context?.switchToHttp().getRequest<Request>().headers[
            'x-test-member'
          ];

          return typeof member === 'string'
            ? { memberId: member, metadata: {}, permissions: [], roles: [] }
            : null;
        },
      }),
      AttachmentModule.forRoot({
        attachmentRoutePrefix: options.routePrefix,
        attachmentSignedUrlSecret: 'test-secret',
        attachmentUploadMaxBytes: options.uploadMaxBytes,
        storageProvider: {
          provide: ATTACHMENT_STORAGE,
          useValue: options.storage ?? memory.storage,
        },
      }),
    ],
  })
    .overrideProvider(getRepositoryToken(AttachmentEntity))
    .useValue(attachmentRepository)
    .overrideProvider(getRepositoryToken(ApprovalInstanceEntity))
    .useValue({
      findOne: async ({
        where,
      }: {
        readonly where: { readonly id: string };
      }): Promise<ApprovalInstanceEntity | null> => {
        if (options.lookupDelayMs) {
          await new Promise((resolve): void => {
            setTimeout(resolve, options.lookupDelayMs);
          });
        }

        return instances.get(where.id) ?? null;
      },
    })
    .overrideProvider(getRepositoryToken(TaskEntity))
    .useValue({
      find: ({
        where,
      }: {
        readonly where: { readonly instanceId?: string };
      }): Promise<Partial<TaskEntity>[]> =>
        Promise.resolve(
          [...tasks.values()].filter(
            (task): boolean => task.instanceId === where.instanceId,
          ),
        ),
      findOne: ({
        where,
      }: {
        readonly where: { readonly id: string };
      }): Promise<Partial<TaskEntity> | null> =>
        Promise.resolve(tasks.get(where.id) ?? null),
    })
    .overrideProvider(getRepositoryToken(TaskCandidateEntity))
    .useValue({ find: (): Promise<unknown[]> => Promise.resolve([]) })
    .overrideProvider(getRepositoryToken(TaskDecisionEntity))
    .useValue({ find: (): Promise<unknown[]> => Promise.resolve([]) })
    .overrideProvider(getRepositoryToken(ApprovalTemplateEntity))
    .useValue({})
    .overrideProvider(getRepositoryToken(ApprovalTemplateVersionEntity))
    .useValue({})
    .overrideProvider(getRepositoryToken(MembershipEntity))
    .useValue({})
    .overrideProvider(AttachmentSupplementEligibilityService)
    .useValue(eligibility);
  const moduleRef = options.discardLimits
    ? await builder
        .overrideProvider(ATTACHMENT_UPLOAD_DISCARD_LIMITS)
        .useValue(options.discardLimits)
        .compile()
    : await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });

  if (options.mountRawBodyParser) {
    app.use(
      (
        request: Request,
        _response: unknown,
        next: (error?: unknown) => void,
      ): void => {
        const chunks: Buffer[] = [];

        request.on('data', (chunk: Buffer): void => {
          chunks.push(chunk);
        });
        request.on('end', (): void => {
          request.body = Buffer.concat(chunks);
          next();
        });
      },
    );
  }

  const connections: ServerConnection[] = [];

  await app.init();
  app
    .getHttpServer()
    .on('connection', (socket: import('node:net').Socket): void => {
      const connection: ServerConnection = { bytesRead: 0, closed: false };

      connections.push(connection);
      socket.on('close', (): void => {
        connection.bytesRead = socket.bytesRead;
        connection.closed = true;
      });
    });
  await app.listen(0, '127.0.0.1');

  return {
    app,
    baseUrl: await app.getUrl(),
    connections,
    memory,
    rows,
    service: app.get(AttachmentService),
    stop: (): Promise<void> => app.close(),
  };
}

// ---------------------------------------------------------------- the client

interface SendOptions {
  /** Destroys the request after this many body bytes have been written. */
  readonly abortAfterBytes?: number;
  readonly body?: Buffer;
  /** Written one by one, so the request goes out chunked unless a length is set. */
  readonly chunks?: AsyncIterable<Buffer>;
  readonly headers?: Readonly<Record<string, string | readonly string[]>>;
  /** With `keepOpen`: destroys the request this long after the headers went out. */
  readonly hangUpAfterMs?: number;
  /** Sends the headers and then nothing. */
  readonly keepOpen?: boolean;
}

interface SendResult {
  readonly body: string;
  readonly elapsedMs: number;
  readonly error: NodeJS.ErrnoException | null;
  readonly status: number | null;
}

/** One POST on its own connection; resolves when that connection is done. */
function send(
  baseUrl: string,
  path: string,
  options: SendOptions,
): Promise<SendResult> {
  const url = new URL(baseUrl);
  const startedAt = Date.now();

  return new Promise((resolve): void => {
    let status: number | null = null;
    let body = '';
    let error: NodeJS.ErrnoException | null = null;
    let closed = false;
    let written = 0;
    // Keep-alive, like `fetch` and every browser: a client that asks for
    // `Connection: close` makes Node close after the response whatever the
    // server wants, which would hide what the discard middleware does.
    const agent = new http.Agent({ keepAlive: true });
    const request = http.request({
      agent,
      headers: options.headers as http.OutgoingHttpHeaders,
      host: url.hostname,
      method: 'POST',
      path,
      port: url.port,
    });

    request.on('response', (response): void => {
      status = response.statusCode ?? null;
      response.setEncoding('utf8');
      response.on('data', (chunk: string): void => {
        body += chunk;
      });
      response.on('error', (): void => undefined);
    });
    request.on('error', (caught: NodeJS.ErrnoException): void => {
      error = caught;
    });
    request.on('close', (): void => {
      closed = true;
      agent.destroy();
      resolve({
        body,
        elapsedMs: Date.now() - startedAt,
        error,
        status,
      });
    });

    void (async (): Promise<void> => {
      if (options.body) {
        request.end(options.body);

        return;
      }

      if (options.keepOpen) {
        request.flushHeaders();

        if (options.hangUpAfterMs !== undefined) {
          setTimeout((): void => {
            request.destroy();
          }, options.hangUpAfterMs);
        }

        return;
      }

      for await (const chunk of options.chunks ?? []) {
        if (closed || request.destroyed) {
          return;
        }

        written += chunk.length;

        if (!request.write(chunk)) {
          await new Promise<void>((done): void => {
            const finish = (): void => {
              request.off('drain', finish);
              request.off('close', finish);
              done();
            };

            request.once('drain', finish);
            request.once('close', finish);
          });
        }

        if (
          options.abortAfterBytes !== undefined &&
          written >= options.abortAfterBytes
        ) {
          request.destroy();

          return;
        }
      }

      request.end();
    })();
  });
}

async function* repeat(
  chunk: Buffer,
  totalBytes: number,
): AsyncGenerator<Buffer> {
  for (let sent = 0; sent < totalBytes; sent += chunk.length) {
    yield chunk;
  }
}

function metadataHeader(metadata: Readonly<Record<string, unknown>>): string {
  return Buffer.from(JSON.stringify(metadata), 'utf8').toString('base64url');
}

interface UploadHeaderOptions {
  readonly contentType?: string | null;
  readonly member?: string | null;
  readonly metadata?: Readonly<Record<string, unknown>> | null;
  readonly extra?: Readonly<Record<string, string | readonly string[]>>;
}

function uploadHeaders(
  options: UploadHeaderOptions,
): Record<string, string | readonly string[]> {
  const contentType =
    options.contentType === undefined
      ? 'application/octet-stream'
      : options.contentType;
  const member = options.member === undefined ? MEMBER_A : options.member;

  return {
    ...(contentType === null ? {} : { 'Content-Type': contentType }),
    ...(member === null ? {} : { 'x-test-member': member }),
    ...(options.metadata === null || options.metadata === undefined
      ? {}
      : { 'X-BPM-Attachment': metadataHeader(options.metadata) }),
    ...(options.extra ?? {}),
  };
}

function uploadMetadata(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    filename: 'hello.pdf',
    mimeType: 'application/pdf',
    sizeBytes: HELLO.length,
    ...overrides,
  };
}

function supplementMetadata(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return uploadMetadata({ instanceId: INSTANCE_ID, ...overrides });
}

async function waitFor(
  condition: () => boolean,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (!condition()) {
    if (Date.now() > deadline) {
      throw new Error('waitFor timed out');
    }

    await new Promise((resolve): void => {
      setTimeout(resolve, 10);
    });
  }
}

function parseJson(body: string): Record<string, unknown> {
  return JSON.parse(body) as Record<string, unknown>;
}

interface SendOnResult {
  readonly error: NodeJS.ErrnoException | null;
  readonly reusedSocket: boolean;
  readonly status: number | null;
}

/** One POST on a shared agent: resolves when the response has been read. */
function sendOn(
  agent: http.Agent,
  baseUrl: string,
  body: Buffer,
  headers: Readonly<Record<string, string | readonly string[]>>,
): Promise<SendOnResult> {
  const url = new URL(baseUrl);

  return new Promise((resolve): void => {
    const request = http.request({
      agent,
      headers: headers as http.OutgoingHttpHeaders,
      host: url.hostname,
      method: 'POST',
      path: '/attachments/upload',
      port: url.port,
    });

    request.on('response', (response): void => {
      response.resume();
      response.on('end', (): void => {
        resolve({
          error: null,
          reusedSocket: request.reusedSocket,
          status: response.statusCode ?? null,
        });
      });
    });
    request.on('error', (error: NodeJS.ErrnoException): void => {
      resolve({ error, reusedSocket: request.reusedSocket, status: null });
    });
    request.end(body);
  });
}

/** What `promise` came to, or `'timeout'` if it had not settled by `ms`. */
async function outcomeWithin<T>(
  promise: Promise<T>,
  ms: number,
): Promise<'timeout' | { readonly error: unknown } | { readonly value: T }> {
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      promise.then(
        (value): { readonly value: T } => ({ value }),
        (error: unknown): { readonly error: unknown } => ({ error }),
      ),
      new Promise<'timeout'>((resolve): void => {
        timer = setTimeout((): void => resolve('timeout'), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Every file under `directory`, recursively. */
async function listFiles(directory: string): Promise<readonly string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry): Promise<readonly string[]> =>
      entry.isDirectory()
        ? listFiles(join(directory, entry.name))
        : [join(directory, entry.name)],
    ),
  );

  return nested.flat();
}

// ---------------------------------------------------------------- the tests

describe('streaming attachment upload over HTTP', (): void => {
  let harness: UploadApp;
  let uploadFromStream: jest.SpyInstance;
  let supplementFromStream: jest.SpyInstance;

  beforeAll(async (): Promise<void> => {
    harness = await startUploadApp();
    uploadFromStream = jest.spyOn(
      harness.service,
      'uploadAttachmentFromStream',
    );
    supplementFromStream = jest.spyOn(
      harness.service,
      'supplementInstanceAttachmentFromStream',
    );
  });

  afterAll(async (): Promise<void> => {
    await harness.stop();
  });

  beforeEach((): void => {
    harness.memory.files.clear();
    harness.rows.clear();
    harness.memory.write.mockClear();
    harness.memory.remove.mockClear();
    uploadFromStream.mockClear();
    supplementFromStream.mockClear();
  });

  const upload = (
    options: SendOptions & { readonly path?: string },
  ): Promise<SendResult> =>
    send(harness.baseUrl, options.path ?? '/attachments/upload', options);

  const expectNothingStored = (): void => {
    expect(harness.memory.files.size).toBe(0);
    expect(harness.rows.size).toBe(0);
  };

  describe('a good upload', (): void => {
    it('answers 201 with the GraphQL Attachment fields and keeps the bytes', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({ formFieldPath: 'form.file' }),
        }),
      });
      const json = parseJson(result.body);

      expect(result.status).toBe(201);
      expect(Object.keys(json).sort()).toEqual([
        'checksumSha256',
        'createdAt',
        'filename',
        'formFieldPath',
        'id',
        'instanceId',
        'mimeType',
        'note',
        'sizeBytes',
        'source',
        'storageKey',
        'storageProvider',
        'taskId',
        'uploaderMemberId',
      ]);
      expect(json).toEqual({
        checksumSha256: HELLO_SHA256,
        createdAt: expect.stringMatching(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        ),
        filename: 'hello.pdf',
        formFieldPath: 'form.file',
        id: expect.any(String),
        instanceId: null,
        mimeType: 'application/pdf',
        note: null,
        // The GraphQL type is String, so a JSON string, never a number.
        sizeBytes: '5',
        source: 'FORM',
        storageKey: expect.stringMatching(/\/hello\.pdf$/),
        storageProvider: 'local',
        taskId: null,
        uploaderMemberId: MEMBER_A,
      });
      expect(typeof json['sizeBytes']).toBe('string');
      expect(harness.memory.files.get(String(json['storageKey']))).toEqual(
        HELLO,
      );
      expect(harness.rows.get(String(json['id']))?.checksumSha256).toBe(
        HELLO_SHA256,
      );
    });

    it('takes the uploader from the signed-in member, whoever the metadata names', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          member: MEMBER_B,
          metadata: uploadMetadata(),
        }),
      });

      expect(result.status).toBe(201);
      expect(parseJson(result.body)['uploaderMemberId']).toBe(MEMBER_B);

      const refused = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({ uploaderMemberId: MEMBER_B }),
        }),
      });

      expect(refused.status).toBe(400);
      expect(refused.body).toContain('uploaderMemberId');
    });

    it('keeps a Chinese file name as it came', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({ filename: '驗收單 第2版.pdf' }),
        }),
      });

      expect(result.status).toBe(201);
      expect(parseJson(result.body)['filename']).toBe('驗收單 第2版.pdf');
      expect(
        [...harness.rows.values()].map((row): string => row.filename),
      ).toEqual(['驗收單 第2版.pdf']);
    });

    it('accepts octet-stream with parameters and in any case', async (): Promise<void> => {
      for (const contentType of [
        'application/octet-stream; charset=binary',
        'Application/Octet-Stream',
      ]) {
        const result = await upload({
          body: HELLO,
          headers: uploadHeaders({ contentType, metadata: uploadMetadata() }),
        });

        expect(result.status).toBe(201);
      }
    });

    it('files a supplement with its note and event on a case the member may supplement', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: supplementMetadata({ note: '補上驗收單' }),
        }),
        path: '/attachments/supplement',
      });
      const json = parseJson(result.body);

      expect(result.status).toBe(201);
      expect(json).toMatchObject({
        instanceId: INSTANCE_ID,
        note: '補上驗收單',
        sizeBytes: '5',
        source: 'SUPPLEMENT',
        uploaderMemberId: MEMBER_A,
      });
      expect(harness.memory.files.get(String(json['storageKey']))).toEqual(
        HELLO,
      );
    });

    it('lets a signed URL download it without any login', async (): Promise<void> => {
      const created = await upload({
        body: HELLO,
        headers: uploadHeaders({ metadata: uploadMetadata() }),
      });
      const id = String(parseJson(created.body)['id']);
      const signedUrl = await harness.service.createSignedUrl({
        disposition: 'attachment',
        id,
        requestedByMemberId: MEMBER_A,
      });
      // No `x-test-member`: the download route must not demand a login.
      const response = await fetch(`${harness.baseUrl}${signedUrl}`);

      expect(response.status).toBe(200);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(HELLO);
    });
  });

  describe('who may upload', (): void => {
    it('answers 401 to a signed-out request and never reaches the service or storage', async (): Promise<void> => {
      for (const path of ['/attachments/upload', '/attachments/supplement']) {
        const result = await upload({
          body: HELLO,
          headers: uploadHeaders({
            member: null,
            metadata: supplementMetadata(),
          }),
          path,
        });

        expect(result.status).toBe(401);
      }

      expect(uploadFromStream).not.toHaveBeenCalled();
      expect(supplementFromStream).not.toHaveBeenCalled();
      expect(harness.memory.write).not.toHaveBeenCalled();
      expectNothingStored();
    });

    it.each([
      ['only the task of someone else’s case', { taskId: TASK_ID }, MEMBER_B],
      [
        'a case that does not exist',
        { instanceId: MISSING_INSTANCE_ID },
        MEMBER_B,
      ],
      [
        'a task that belongs to another case than the one named',
        { instanceId: INSTANCE_ID, taskId: FOREIGN_TASK_ID },
        MEMBER_A,
      ],
      [
        'a case the signed-in member has nothing to do with',
        { instanceId: INSTANCE_ID },
        MEMBER_B,
      ],
    ])(
      'answers 403 for %s and stores nothing',
      async (_label, binding, member): Promise<void> => {
        const result = await upload({
          body: HELLO,
          headers: uploadHeaders({
            member,
            metadata: uploadMetadata(binding),
          }),
        });

        expect(result.status).toBe(403);
        expect(harness.memory.write).not.toHaveBeenCalled();
        expectNothingStored();
      },
    );

    it('lets the member who filed the case bind a file to it', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({
            instanceId: INSTANCE_ID,
            taskId: TASK_ID,
          }),
        }),
      });

      expect(result.status).toBe(201);
      expect(parseJson(result.body)).toMatchObject({
        instanceId: INSTANCE_ID,
        taskId: TASK_ID,
      });
    });

    it.each([
      [
        'a case that does not exist',
        { instanceId: MISSING_INSTANCE_ID },
        MEMBER_A,
        404,
      ],
      [
        'a member the policy does not name',
        { instanceId: INSTANCE_ID },
        MEMBER_B,
        403,
      ],
      [
        'a case that is not closed yet',
        { instanceId: RUNNING_INSTANCE_ID },
        MEMBER_A,
        409,
      ],
    ])(
      'refuses a supplement for %s with %i and stores nothing',
      async (_label, binding, member, expected): Promise<void> => {
        const result = await upload({
          body: HELLO,
          headers: uploadHeaders({
            member,
            metadata: supplementMetadata(binding),
          }),
          path: '/attachments/supplement',
        });

        expect(result.status).toBe(expected);
        expect(harness.memory.write).not.toHaveBeenCalled();
        expectNothingStored();
      },
    );
  });

  describe('what the request must look like', (): void => {
    it.each([
      ['application/json', '{"a":1}'],
      ['text/plain', 'hello'],
    ])('answers 415 to %s', async (contentType, text): Promise<void> => {
      const result = await upload({
        body: Buffer.from(text),
        headers: uploadHeaders({ contentType, metadata: uploadMetadata() }),
      });

      expect(result.status).toBe(415);
      expect(harness.memory.write).not.toHaveBeenCalled();
    });

    it('answers 415 to a request with no Content-Type at all', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          contentType: null,
          metadata: uploadMetadata(),
        }),
      });

      expect(result.status).toBe(415);
    });

    it('answers 400 to a missing metadata header', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({ metadata: null }),
      });

      expect(result.status).toBe(400);
      expect(result.body).toContain('X-BPM-Attachment');
    });

    it('answers 400 to a metadata header sent twice', async (): Promise<void> => {
      const once = metadataHeader(uploadMetadata());
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          extra: { 'X-BPM-Attachment': [once, once] },
          metadata: null,
        }),
      });

      expect(result.status).toBe(400);
      expect(harness.memory.write).not.toHaveBeenCalled();
    });

    it('answers 400 to metadata that is not valid', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          extra: { 'X-BPM-Attachment': '!!not base64url!!' },
          metadata: null,
        }),
      });

      expect(result.status).toBe(400);
    });

    it('answers 400 when Content-Length is not the declared sizeBytes', async (): Promise<void> => {
      const result = await upload({
        body: Buffer.from('0123456789'),
        headers: uploadHeaders({ metadata: uploadMetadata({ sizeBytes: 5 }) }),
      });

      expect(result.status).toBe(400);
      expect(result.body).toContain('Content-Length');
      expect(harness.memory.write).not.toHaveBeenCalled();
      expectNothingStored();
    });

    it('answers 400 and removes the file when a chunked body runs past the declared sizeBytes', async (): Promise<void> => {
      const result = await upload({
        chunks: repeat(Buffer.alloc(16 * 1024, 1), 512 * 1024),
        headers: uploadHeaders({ metadata: uploadMetadata({ sizeBytes: 5 }) }),
      });

      expect(result.status).toBe(400);
      expect(result.body).toContain('declared sizeBytes');
      expect(harness.memory.write).toHaveBeenCalledTimes(1);
      expect(harness.memory.remove).toHaveBeenCalledTimes(1);
      expectNothingStored();
    });

    it('answers 400 and removes the file when the body is shorter than declared', async (): Promise<void> => {
      const result = await upload({
        chunks: repeat(Buffer.from('abc'), 3),
        headers: uploadHeaders({ metadata: uploadMetadata({ sizeBytes: 5 }) }),
      });

      expect(result.status).toBe(400);
      expectNothingStored();
    });

    it('answers 400 and removes the file when the checksum is wrong', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({ checksumSha256: 'a'.repeat(64) }),
        }),
      });

      expect(result.status).toBe(400);
      expect(harness.memory.remove).toHaveBeenCalledTimes(1);
      expectNothingStored();
    });

    it('answers 413 to a declared size over the limit before reading anything', async (): Promise<void> => {
      const result = await upload({
        body: HELLO,
        headers: uploadHeaders({
          metadata: uploadMetadata({ sizeBytes: 10 * MIB + 1 }),
        }),
      });

      expect(result.status).toBe(413);
      expect(result.body).toContain(String(10 * MIB));
      expect(harness.memory.write).not.toHaveBeenCalled();
    });

    it('removes the file when the client drops the connection halfway', async (): Promise<void> => {
      const result = await upload({
        abortAfterBytes: 100 * 1024,
        chunks: repeat(Buffer.alloc(16 * 1024, 2), 1 * MIB),
        headers: uploadHeaders({
          extra: { 'Content-Length': String(1 * MIB) },
          metadata: uploadMetadata({ sizeBytes: 1 * MIB }),
        }),
      });

      expect(result.status).toBeNull();
      await waitFor((): boolean => harness.memory.remove.mock.calls.length > 0);
      expect(harness.memory.write).toHaveBeenCalledTimes(1);
      expectNothingStored();
    });
  });

  describe('when the body was already read by a parser', (): void => {
    let parsed: UploadApp;

    beforeAll(async (): Promise<void> => {
      parsed = await startUploadApp({ mountRawBodyParser: true });
    });

    afterAll(async (): Promise<void> => {
      await parsed.stop();
    });

    it('answers 500, not 400, and stores nothing', async (): Promise<void> => {
      const result = await send(parsed.baseUrl, '/attachments/upload', {
        body: HELLO,
        headers: uploadHeaders({ metadata: uploadMetadata() }),
      });

      expect(result.status).toBe(500);
      expect(parsed.memory.write).not.toHaveBeenCalled();
      expect(parsed.memory.files.size).toBe(0);
    });

    it('still answers 415 to a JSON body that the parser read', async (): Promise<void> => {
      const result = await send(parsed.baseUrl, '/attachments/upload', {
        body: Buffer.from('{}'),
        headers: uploadHeaders({
          contentType: 'application/json',
          metadata: uploadMetadata(),
        }),
      });

      expect(result.status).toBe(415);
    });
  });

  describe('which handlers the host’s resolverMetadataFactory is offered', (): void => {
    const KEY = 'host:access';

    it('covers the two upload routes and leaves the signed-URL download alone', (): void => {
      BPMRootModule.forRoot({
        resolverMetadataFactory: ({ access, methodName, resolverName }) =>
          resolverName === 'AttachmentController'
            ? { [KEY]: `${access}:${methodName}` }
            : null,
      });

      const read = (name: keyof AttachmentController): unknown =>
        Reflect.getMetadata(KEY, AttachmentController.prototype[name]);

      expect(read('uploadAttachmentFile')).toBe(
        'authenticated:uploadAttachmentFile',
      );
      expect(read('supplementAttachmentFile')).toBe(
        'authenticated:supplementAttachmentFile',
      );
      expect(read('downloadAttachment')).toBeUndefined();
      expect(
        listBPMResolverHandlers()
          .filter(
            (handler): boolean =>
              handler.resolverName === 'AttachmentController',
          )
          .map((handler): string => handler.methodName)
          .sort(),
      ).toEqual(['supplementAttachmentFile', 'uploadAttachmentFile']);
    });

    it('can be replayed without touching the registry', (): void => {
      expect(() => applyBPMResolverMetadata(() => null)).not.toThrow();
    });
  });
});

describe('streaming attachment upload — refusals of a very large body', (): void => {
  const BODY = Buffer.alloc(40 * MIB, 3);

  // The discard limit is `uploadMaxBytes + 1 MiB` (ADR 31 §1.4), so the
  // refusals below are only readable by the client while the body stays within
  // it: a limit above 40 MiB for 401 and 403, and one inside
  // (40 MiB - 1 MiB, 40 MiB) for 413. A body more than 1 MiB over its limit is
  // cut off instead (see the discard tests).
  describe('with a limit above the body', (): void => {
    let harness: UploadApp;

    beforeAll(async (): Promise<void> => {
      harness = await startUploadApp({ uploadMaxBytes: 64 * MIB });
    });

    afterAll(async (): Promise<void> => {
      await harness.stop();
    });

    it('hands a signed-out client the 401 status, not a network error', async (): Promise<void> => {
      const result = await send(harness.baseUrl, '/attachments/upload', {
        body: BODY,
        headers: uploadHeaders({
          member: null,
          metadata: uploadMetadata({ sizeBytes: BODY.length }),
        }),
      });

      expect(result.error).toBeNull();
      expect(result.status).toBe(401);
      expect(harness.memory.write).not.toHaveBeenCalled();
    });

    it('hands a client that may not upload the 403 status, not a network error', async (): Promise<void> => {
      const result = await send(harness.baseUrl, '/attachments/upload', {
        body: BODY,
        headers: uploadHeaders({
          member: MEMBER_B,
          metadata: uploadMetadata({
            instanceId: INSTANCE_ID,
            sizeBytes: BODY.length,
          }),
        }),
      });

      expect(result.error).toBeNull();
      expect(result.status).toBe(403);
      expect(harness.memory.write).not.toHaveBeenCalled();
      expect(harness.memory.files.size).toBe(0);
    });
  });

  describe('with a limit just under the body', (): void => {
    let harness: UploadApp;

    beforeAll(async (): Promise<void> => {
      harness = await startUploadApp({ uploadMaxBytes: 40 * MIB - 512 * 1024 });
    });

    afterAll(async (): Promise<void> => {
      await harness.stop();
    });

    it('hands the client the 413 status, not a network error', async (): Promise<void> => {
      const result = await send(harness.baseUrl, '/attachments/upload', {
        body: BODY,
        headers: uploadHeaders({
          metadata: uploadMetadata({ sizeBytes: BODY.length }),
        }),
      });

      expect(result.error).toBeNull();
      expect(result.status).toBe(413);
      expect(harness.memory.write).not.toHaveBeenCalled();
      expect(harness.memory.files.size).toBe(0);
    });
  });
});

/**
 * A chunked POST from a raw socket that keeps writing until the server closes
 * the connection. Node's HTTP client stops sending the body once the response
 * has arrived, so with it how much reached the server depended on how early
 * the client saw the 401, not on where the server cut.
 */
function sendEndless(
  baseUrl: string,
  path: string,
  headers: Readonly<Record<string, string | readonly string[]>>,
): Promise<{ readonly status: number | null }> {
  const url = new URL(baseUrl);
  const chunk = Buffer.alloc(64 * 1024, 4);
  const frame = Buffer.concat([
    Buffer.from(`${chunk.length.toString(16)}\r\n`),
    chunk,
    Buffer.from('\r\n'),
  ]);
  const head = [
    `POST ${path} HTTP/1.1`,
    `Host: ${url.host}`,
    'Transfer-Encoding: chunked',
    ...Object.entries(headers)
      .filter(([name]): boolean => name.toLowerCase() !== 'transfer-encoding')
      .map(([name, value]): string => `${name}: ${String(value)}`),
    '',
    '',
  ].join('\r\n');

  return new Promise((resolve): void => {
    let response = '';
    let closed = false;
    const socket = net.connect(Number(url.port), url.hostname);

    socket.setEncoding('latin1');
    socket.on('data', (data: string): void => {
      response += data;
    });
    socket.on('error', (): void => undefined);
    socket.on('close', (): void => {
      closed = true;
      const match = /^HTTP\/1\.1 (\d{3})/.exec(response);

      resolve({ status: match ? Number(match[1]) : null });
    });
    socket.on('connect', (): void => {
      socket.write(head);

      const pump = (): void => {
        while (!closed && !socket.destroyed) {
          if (!socket.write(frame)) {
            socket.once('drain', pump);

            return;
          }
        }
      };

      pump();
    });
  });
}

describe('streaming attachment upload — the discard limit', (): void => {
  const UPLOAD_MAX = 256 * 1024;
  // Request line, headers and the like, on top of the body bytes the server
  // reads off the socket.
  const HEADER_ALLOWANCE = 4 * 1024;
  // The server reads in 64 KiB pieces and a few may already be in flight.
  const OVERSHOOT_ALLOWANCE = 512 * 1024;

  it('cuts a signed-out endless upload once the drain passes the limit plus 1 MiB', async (): Promise<void> => {
    const harness = await startUploadApp({ uploadMaxBytes: UPLOAD_MAX });

    try {
      const result = await sendEndless(
        harness.baseUrl,
        '/attachments/upload',
        uploadHeaders({
          member: null,
          metadata: uploadMetadata({ sizeBytes: 1 * MIB }),
        }),
      );

      await waitFor((): boolean => harness.connections.at(-1)?.closed === true);

      const bodyBytes =
        (harness.connections.at(-1)?.bytesRead ?? 0) - HEADER_ALLOWANCE;
      const limit = UPLOAD_MAX + ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES;
      expect(result.status).toBe(401);
      expect(bodyBytes).toBeGreaterThan(limit - HEADER_ALLOWANCE);
      expect(bodyBytes).toBeLessThan(limit + OVERSHOOT_ALLOWANCE);
      expect(harness.memory.write).not.toHaveBeenCalled();
    } finally {
      await harness.stop();
    }
  });

  it('cuts a request that sends its headers and then nothing after the timeout', async (): Promise<void> => {
    const harness = await startUploadApp({
      discardLimits: {
        extraBytes: ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES,
        timeoutMs: 400,
      },
    });

    try {
      const result = await send(harness.baseUrl, '/attachments/upload', {
        headers: uploadHeaders({
          extra: { 'Content-Length': '1000' },
          member: null,
          metadata: uploadMetadata({ sizeBytes: 1000 }),
        }),
        keepOpen: true,
      });
      expect(result.status).toBe(401);
      expect(result.elapsedMs).toBeGreaterThanOrEqual(350);
      expect(result.elapsedMs).toBeLessThan(5_000);
    } finally {
      await harness.stop();
    }
  });

  it('leaves the connection of an accepted upload alone after the discard timeout', async (): Promise<void> => {
    const harness = await startUploadApp({
      discardLimits: {
        extraBytes: ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES,
        timeoutMs: 100,
      },
    });
    // One keep-alive connection for both requests, as a browser would use.
    const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

    try {
      const headers = uploadHeaders({ metadata: uploadMetadata() });
      const first = await sendOn(agent, harness.baseUrl, HELLO, headers);

      expect(first.status).toBe(201);
      expect(first.reusedSocket).toBe(false);

      // Well past the injected timeout. A timer left running on the read-through
      // request would have destroyed the connection by now.
      await new Promise((resolve): void => {
        setTimeout(resolve, 400);
      });

      const second = await sendOn(agent, harness.baseUrl, HELLO, headers);

      expect(second.error).toBeNull();
      expect(second.status).toBe(201);
      expect(second.reusedSocket).toBe(true);
      expect(harness.connections).toHaveLength(1);
      expect(harness.connections[0]?.closed).toBe(false);
    } finally {
      agent.destroy();
      await harness.stop();
    }
  });

  it('follows attachmentRoutePrefix to the routes it guards', async (): Promise<void> => {
    const harness = await startUploadApp({
      routePrefix: '/files/v1',
      uploadMaxBytes: UPLOAD_MAX,
    });

    try {
      expect(Reflect.getMetadata(PATH_METADATA, AttachmentController)).toBe(
        'files/v1',
      );

      const moved = await send(harness.baseUrl, '/files/v1/supplement', {
        chunks: repeat(Buffer.alloc(64 * 1024, 5), 64 * MIB),
        headers: uploadHeaders({
          extra: { 'Transfer-Encoding': 'chunked' },
          member: null,
          metadata: supplementMetadata({ sizeBytes: 1 * MIB }),
        }),
      });

      // Whether the client also sees the cut as an error is a matter of timing;
      // the server side below is what the limit promises.
      expect(moved.status).toBe(401);

      const limit = UPLOAD_MAX + ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES;

      await waitFor((): boolean => harness.connections.at(-1)?.closed === true);
      expect(harness.connections.at(-1)?.bytesRead).toBeLessThan(
        limit + HEADER_ALLOWANCE + OVERSHOOT_ALLOWANCE,
      );

      // The default prefix no longer routes anywhere.
      const old = await send(harness.baseUrl, '/attachments/upload', {
        body: HELLO,
        headers: uploadHeaders({ metadata: uploadMetadata() }),
      });

      expect(old.status).toBe(404);
    } finally {
      await harness.stop();
      // `attachmentRoutePrefix` is process-wide Nest metadata; put it back.
      AttachmentModule.forRoot();
    }
  });

  it('has the documented, fixed limits', (): void => {
    expect(ATTACHMENT_UPLOAD_DISCARD_EXTRA_BYTES).toBe(MIB);
    expect(ATTACHMENT_UPLOAD_DISCARD_TIMEOUT_MS).toBe(60_000);
  });
});

describe('streaming attachment upload — a client that hangs up before the body is read', (): void => {
  let harness: UploadApp;
  let uploadFromStream: jest.SpyInstance;
  let supplementFromStream: jest.SpyInstance;

  beforeAll(async (): Promise<void> => {
    // The case lookup behind the permission check takes a moment, as a real
    // query does; the client is gone before it returns.
    harness = await startUploadApp({ lookupDelayMs: 300 });
    uploadFromStream = jest.spyOn(
      harness.service,
      'uploadAttachmentFromStream',
    );
    supplementFromStream = jest.spyOn(
      harness.service,
      'supplementInstanceAttachmentFromStream',
    );
  });

  afterAll(async (): Promise<void> => {
    await harness.stop();
  });

  beforeEach((): void => {
    harness.memory.files.clear();
    harness.memory.write.mockClear();
    harness.memory.remove.mockClear();
    uploadFromStream.mockClear();
    supplementFromStream.mockClear();
  });

  const hangUpAfterHeaders = (
    path: string,
    metadata: Readonly<Record<string, unknown>>,
  ): Promise<SendResult> =>
    send(harness.baseUrl, path, {
      hangUpAfterMs: 100,
      headers: uploadHeaders({
        extra: { 'Content-Length': String(1 * MIB) },
        metadata: { ...metadata, sizeBytes: 1 * MIB },
      }),
      keepOpen: true,
    });

  it('ends the upload handler with a 400 and stores nothing', async (): Promise<void> => {
    const result = await hangUpAfterHeaders(
      '/attachments/upload',
      uploadMetadata({ instanceId: INSTANCE_ID }),
    );

    expect(result.status).toBeNull();
    await waitFor((): boolean => uploadFromStream.mock.calls.length > 0);

    const outcome = await outcomeWithin(
      uploadFromStream.mock.results[0]?.value as Promise<unknown>,
      4_000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(harness.memory.write).not.toHaveBeenCalled();
    expect(harness.memory.files.size).toBe(0);
    expect(harness.rows.size).toBe(0);
  });

  it('ends the supplement handler with a 400 and stores nothing', async (): Promise<void> => {
    const result = await hangUpAfterHeaders(
      '/attachments/supplement',
      supplementMetadata(),
    );

    expect(result.status).toBeNull();
    await waitFor((): boolean => supplementFromStream.mock.calls.length > 0);

    const outcome = await outcomeWithin(
      supplementFromStream.mock.results[0]?.value as Promise<unknown>,
      4_000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(harness.memory.write).not.toHaveBeenCalled();
    expect(harness.memory.files.size).toBe(0);
    expect(harness.rows.size).toBe(0);
  });
});

describe('streaming attachment upload — with the product local storage', (): void => {
  let directory: string;
  let harness: UploadApp;

  beforeEach(async (): Promise<void> => {
    directory = await mkdtemp(join(tmpdir(), 'bpm-attachment-upload-'));
    harness = await startUploadApp({
      storage: createLocalAttachmentStorage(directory),
    });
  });

  afterEach(async (): Promise<void> => {
    await harness.stop();
    await rm(directory, { force: true, recursive: true });
  });

  it('writes the bytes to a file that matches what was sent', async (): Promise<void> => {
    const body = Buffer.alloc(300 * 1024, 7);
    const result = await send(harness.baseUrl, '/attachments/upload', {
      body,
      headers: uploadHeaders({
        metadata: uploadMetadata({
          checksumSha256: createHash('sha256').update(body).digest('hex'),
          filename: '驗收單.pdf',
          sizeBytes: body.length,
        }),
      }),
    });
    const json = parseJson(result.body);

    expect(result.status).toBe(201);

    const stored = await readFile(join(directory, String(json['storageKey'])));

    expect(stored.equals(body)).toBe(true);
    expect(json['filename']).toBe('驗收單.pdf');
    expect(await listFiles(directory)).toHaveLength(1);
  });

  it('leaves no file behind when the client drops the connection halfway', async (): Promise<void> => {
    const uploadFromStream = jest.spyOn(
      harness.service,
      'uploadAttachmentFromStream',
    );
    const result = await send(harness.baseUrl, '/attachments/upload', {
      abortAfterBytes: 100 * 1024,
      chunks: repeat(Buffer.alloc(16 * 1024, 2), 1 * MIB),
      headers: uploadHeaders({
        extra: { 'Content-Length': String(1 * MIB) },
        metadata: uploadMetadata({ sizeBytes: 1 * MIB }),
      }),
    });

    expect(result.status).toBeNull();
    await waitFor((): boolean => uploadFromStream.mock.calls.length > 0);

    const outcome = await outcomeWithin(
      uploadFromStream.mock.results[0]?.value as Promise<unknown>,
      10_000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(await listFiles(directory)).toEqual([]);
    expect(harness.rows.size).toBe(0);
  });
});
