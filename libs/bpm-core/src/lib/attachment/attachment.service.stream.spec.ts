import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { PassThrough, Readable, Writable } from 'node:stream';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ObjectLiteral, Repository } from 'typeorm';
import { InstanceEventWriter } from '../instance-event/instance-event.writer';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { TaskCandidateEntity } from '../workflow-engine/task-candidate.entity';
import { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import { ApprovalInstanceStateEnum } from '../workflow-engine/workflow-engine.enums';
import { resolveBPMAttachmentOptions } from './attachment-options';
import { AttachmentStorage } from './attachment-storage.token';
import { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';
import type {
  AttachmentSupplementStreamMetadata,
  AttachmentUploadStreamMetadata,
} from './attachment-upload-metadata';
import { AttachmentEntity } from './attachment.entity';
import { AttachmentSourceEnum } from './attachment.enums';
import { AttachmentService } from './attachment.service';

const INSTANCE_ID = '8e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
const TASK_ID = '0b0f0a8c-6c5e-4d6f-9a51-6f4f2a0c1e11';
const HELLO_SHA256 =
  '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';

const uploadMetadata: AttachmentUploadStreamMetadata = {
  checksumSha256: null,
  filename: 'hello.pdf',
  formFieldPath: 'form.file',
  instanceId: null,
  mimeType: 'application/pdf',
  sizeBytes: 5,
  taskId: null,
};
const supplementMetadata: AttachmentSupplementStreamMetadata = {
  checksumSha256: null,
  filename: 'proof.pdf',
  instanceId: INSTANCE_ID,
  mimeType: 'application/pdf',
  note: '  補上驗收單  ',
  sizeBytes: 5,
};

interface PipeStorageBehaviour {
  /** Reject at once without reading the stream. */
  readonly rejectWith?: Error;
  /** Fail the sink on the first chunk it is given. */
  readonly failOnFirstChunk?: Error;
  /** Make `remove` reject. */
  readonly removeRejectsWith?: Error;
}

interface PipeStorage {
  readonly storage: AttachmentStorage;
  readonly remove: jest.Mock;
  readonly write: jest.Mock;
  readonly written: () => Buffer;
}

/**
 * A storage that behaves like `@rytass/storages-adapter-local` 0.3.0:
 * `source.pipe(sink)`, settling only when the sink emits `finish`. A source
 * that is destroyed instead of ended never finishes the sink, so `write()`
 * stays pending (ADR 31 §1.4 step 7). Every test below runs against it, so a
 * service that destroyed the stream would hang here.
 */
function createPipeStorage(behaviour: PipeStorageBehaviour = {}): PipeStorage {
  const chunks: Buffer[] = [];
  const write = jest.fn(
    (
      file: Buffer | Readable,
      options: { readonly filename: string },
    ): Promise<{ readonly key: string }> => {
      if (behaviour.rejectWith) {
        return Promise.reject(behaviour.rejectWith);
      }

      // The GraphQL path hands storage a whole Buffer.
      if (Buffer.isBuffer(file)) {
        chunks.push(file);

        return Promise.resolve({ key: options.filename });
      }

      return new Promise((resolve, reject): void => {
        const sink = new Writable({
          write(chunk: Buffer, _encoding, callback): void {
            if (behaviour.failOnFirstChunk) {
              callback(behaviour.failOnFirstChunk);

              return;
            }

            chunks.push(chunk);
            callback();
          },
        });

        sink.on('finish', (): void => resolve({ key: options.filename }));
        sink.on('error', reject);
        file.pipe(sink);
      });
    },
  );
  const remove = jest.fn((): Promise<void> =>
    behaviour.removeRejectsWith
      ? Promise.reject(behaviour.removeRejectsWith)
      : Promise.resolve(),
  );
  const storage = {
    batchWrite: jest.fn(),
    converterManager: {},
    getBufferFilename: jest.fn(),
    getExtension: jest.fn(),
    getStreamFilename: jest.fn(),
    hashAlgorithm: 'sha256',
    isExists: jest.fn(),
    read: jest.fn(),
    remove,
    write,
  } as unknown as AttachmentStorage;

  return {
    remove,
    storage,
    write,
    written: (): Buffer => Buffer.concat(chunks),
  };
}

function sourceOf(...parts: readonly string[]): Readable {
  return Readable.from(parts.map((part): Buffer => Buffer.from(part)));
}

/**
 * The way `promise` ended, or `'timeout'` when it has not settled after `ms`.
 * Handlers are attached at once, so a rejection is never left unhandled.
 */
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

/** Resolves to `'timeout'` when `promise` has not settled after `ms`. */
async function settlesWithin<T>(
  promise: Promise<T>,
  ms: number,
): Promise<'timeout' | T> {
  const outcome = await outcomeWithin(promise, ms);

  if (outcome === 'timeout') {
    return outcome;
  }

  if ('error' in outcome) {
    throw outcome.error;
  }

  return outcome.value;
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function createRepository<TEntity extends ObjectLiteral>(
  value: Readonly<Record<string, unknown>>,
): Repository<TEntity> {
  return value as unknown as Repository<TEntity>;
}

interface HarnessOptions {
  readonly eventsEnabled?: boolean;
  readonly evaluate?: jest.Mock;
  readonly instanceState?: ApprovalInstanceStateEnum;
  readonly missingInstance?: boolean;
  readonly noEligibilityService?: boolean;
  /** Runs when the case is looked up, i.e. while the permission check waits. */
  readonly onInstanceLookup?: () => void;
  readonly saveError?: Error;
  readonly storageBehaviour?: PipeStorageBehaviour;
  readonly task?: Partial<TaskEntity> | null;
  readonly uploadMaxBytes?: number;
}

interface Harness {
  readonly record: jest.Mock;
  readonly rows: AttachmentEntity[];
  readonly service: AttachmentService;
  readonly storage: PipeStorage;
  readonly taskFindOne: jest.Mock;
}

function createHarness(options: HarnessOptions = {}): Harness {
  const rows: AttachmentEntity[] = [];
  const storage = createPipeStorage(options.storageBehaviour);
  const record = jest.fn((): Promise<void> => Promise.resolve());
  const instance = Object.assign(new ApprovalInstanceEntity(), {
    id: INSTANCE_ID,
    initiatorMemberId: 'member-001',
    state: options.instanceState ?? ApprovalInstanceStateEnum.APPROVED,
    templateId: 'template-1',
    templateVersionId: 'version-1',
  });
  const save = jest.fn(
    (entity: AttachmentEntity): Promise<AttachmentEntity> => {
      if (options.saveError) {
        return Promise.reject(options.saveError);
      }

      rows.push(entity);

      return Promise.resolve(entity);
    },
  );
  const repository = {
    create: (entity: Partial<AttachmentEntity>): AttachmentEntity =>
      Object.assign(new AttachmentEntity(), entity),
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
              : repository,
        }),
    },
    save,
  };
  const taskFindOne = jest.fn((): Promise<Partial<TaskEntity> | null> =>
    Promise.resolve(options.task ?? null),
  );
  const service = new AttachmentService(
    repository as unknown as Repository<AttachmentEntity>,
    createRepository<ApprovalInstanceEntity>({
      findOne: async (): Promise<ApprovalInstanceEntity | null> => {
        options.onInstanceLookup?.();
        // A real query yields to the event loop; the client can hang up here.
        await new Promise((resolve): void => {
          setImmediate(resolve);
        });

        return options.missingInstance ? null : instance;
      },
    }),
    createRepository<TaskEntity>({
      find: (): Promise<unknown[]> =>
        Promise.resolve(options.task ? [options.task] : []),
      findOne: taskFindOne,
    }),
    createRepository<TaskCandidateEntity>({
      find: (): Promise<unknown[]> => Promise.resolve([]),
    }),
    createRepository<TaskDecisionEntity>({
      find: (): Promise<unknown[]> => Promise.resolve([]),
    }),
    storage.storage,
    resolveBPMAttachmentOptions(
      options.uploadMaxBytes === undefined
        ? {}
        : { attachmentUploadMaxBytes: options.uploadMaxBytes },
    ),
    options.noEligibilityService
      ? null
      : ({
          evaluate:
            options.evaluate ?? jest.fn(() => Promise.resolve('ALLOWED')),
        } as unknown as AttachmentSupplementEligibilityService),
    {
      enabled: options.eventsEnabled ?? true,
      record,
    } as unknown as InstanceEventWriter,
  );

  return { record, rows, service, storage, taskFindOne };
}

describe('AttachmentService.uploadAttachmentFromStream', (): void => {
  let warn: jest.SpyInstance;

  beforeEach((): void => {
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  describe('a good upload', (): void => {
    it('writes the streamed bytes to storage and saves the row the GraphQL upload would', async (): Promise<void> => {
      const { rows, service, storage } = createHarness();
      const source = sourceOf('hel', 'lo');

      const attachment = await service.uploadAttachmentFromStream(
        uploadMetadata,
        source,
        '  member-001  ',
      );

      expect(storage.written().toString()).toBe('hello');
      expect(storage.write).toHaveBeenCalledTimes(1);
      expect(storage.write).toHaveBeenCalledWith(expect.any(Readable), {
        contentType: 'application/pdf',
        filename: `${attachment.id}/hello.pdf`,
      });
      // The stream handed to storage is the counting stream, not the request.
      expect(storage.write.mock.calls[0]?.[0]).not.toBe(source);
      expect(rows).toEqual([attachment]);
      expect(attachment).toMatchObject({
        checksumSha256: HELLO_SHA256,
        filename: 'hello.pdf',
        formFieldPath: 'form.file',
        instanceId: null,
        mimeType: 'application/pdf',
        note: null,
        sizeBytes: '5',
        source: AttachmentSourceEnum.FORM,
        storageKey: `${attachment.id}/hello.pdf`,
        storageProvider: 'local',
        taskId: null,
        uploaderMemberId: 'member-001',
      });
      expect(storage.remove).not.toHaveBeenCalled();
    });

    it('takes the checksum the client gave when it matches', async (): Promise<void> => {
      const { service, storage } = createHarness();

      await expect(
        service.uploadAttachmentFromStream(
          { ...uploadMetadata, checksumSha256: HELLO_SHA256 },
          sourceOf('hello'),
          'member-001',
        ),
      ).resolves.toMatchObject({ checksumSha256: HELLO_SHA256 });
      expect(storage.remove).not.toHaveBeenCalled();
    });

    it('keeps the original filename on the row and a safe one in the storage key', async (): Promise<void> => {
      const { service } = createHarness();

      const attachment = await service.uploadAttachmentFromStream(
        { ...uploadMetadata, filename: '驗收單.pdf' },
        sourceOf('hello'),
        'member-001',
      );

      expect(attachment.filename).toBe('驗收單.pdf');
      expect(attachment.storageKey).toBe(`${attachment.id}/___.pdf`);
    });

    it('stores a blank formFieldPath as null', async (): Promise<void> => {
      const { service } = createHarness();

      await expect(
        service.uploadAttachmentFromStream(
          { ...uploadMetadata, formFieldPath: '   ' },
          sourceOf('hello'),
          'member-001',
        ),
      ).resolves.toMatchObject({ formFieldPath: null });
    });

    it('takes a file of exactly the host limit', async (): Promise<void> => {
      const { service } = createHarness({ uploadMaxBytes: 5 });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        ),
      ).resolves.toMatchObject({ sizeBytes: '5' });
    });

    it('lets the member the case relates to upload into it, and a task assignee into the task', async (): Promise<void> => {
      const forCase = createHarness();

      await expect(
        forCase.service.uploadAttachmentFromStream(
          { ...uploadMetadata, instanceId: INSTANCE_ID },
          sourceOf('hello'),
          'member-001',
        ),
      ).resolves.toMatchObject({ instanceId: INSTANCE_ID });

      const forTask = createHarness({
        task: {
          assigneeMemberId: 'member-approver',
          id: TASK_ID,
          instanceId: INSTANCE_ID,
        },
      });

      await expect(
        forTask.service.uploadAttachmentFromStream(
          { ...uploadMetadata, instanceId: INSTANCE_ID, taskId: TASK_ID },
          sourceOf('hello'),
          'member-approver',
        ),
      ).resolves.toMatchObject({ instanceId: INSTANCE_ID, taskId: TASK_ID });
    });

    it('needs no case lookup for an unbound upload', async (): Promise<void> => {
      const { service, taskFindOne } = createHarness();

      await service.uploadAttachmentFromStream(
        uploadMetadata,
        sourceOf('hello'),
        'member-001',
      );

      expect(taskFindOne).not.toHaveBeenCalled();
    });
  });

  describe('refused before the first byte is read', (): void => {
    it.each([
      ['an empty member id', '', BadRequestException],
      ['a blank member id', '   ', BadRequestException],
    ])(
      'answers 400 for %s and stores nothing',
      async (_label, memberId, error): Promise<void> => {
        const { rows, service, storage } = createHarness();
        const source = sourceOf('hello');

        await expect(
          service.uploadAttachmentFromStream(uploadMetadata, source, memberId),
        ).rejects.toBeInstanceOf(error);
        expect(storage.write).not.toHaveBeenCalled();
        expect(source.readableDidRead).toBe(false);
        expect(rows).toHaveLength(0);
      },
    );

    it('answers 413 with the limit in the message when sizeBytes is over the host limit', async (): Promise<void> => {
      const { service, storage } = createHarness({ uploadMaxBytes: 10 });
      const source = sourceOf('hello');
      const failure = await service
        .uploadAttachmentFromStream(
          { ...uploadMetadata, sizeBytes: 11 },
          source,
          'member-001',
        )
        .catch((error: unknown): unknown => error);

      expect(failure).toBeInstanceOf(PayloadTooLargeException);
      expect((failure as PayloadTooLargeException).message).toContain(
        '10 bytes',
      );
      expect(storage.write).not.toHaveBeenCalled();
      expect(source.readableDidRead).toBe(false);
    });

    it.each([
      [
        'a case the member is not related to',
        { instanceId: INSTANCE_ID, taskId: null },
        'member-stranger',
        null,
      ],
      [
        'a task that belongs to another case',
        { instanceId: INSTANCE_ID, taskId: TASK_ID },
        'member-approver',
        {
          assigneeMemberId: 'member-approver',
          id: TASK_ID,
          instanceId: 'another-case',
        },
      ],
      [
        'a task that does not exist',
        { instanceId: null, taskId: TASK_ID },
        'member-001',
        null,
      ],
    ])(
      'answers 403 for %s, without calling storage or reading the stream',
      async (_label, binding, memberId, task): Promise<void> => {
        const { rows, service, storage } = createHarness({ task });
        const source = sourceOf('hello');

        await expect(
          service.uploadAttachmentFromStream(
            { ...uploadMetadata, ...binding },
            source,
            memberId,
          ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(storage.write).not.toHaveBeenCalled();
        expect(storage.remove).not.toHaveBeenCalled();
        expect(source.readableDidRead).toBe(false);
        expect(rows).toHaveLength(0);
      },
    );
  });

  describe('a read that does not end well removes the file again', (): void => {
    it('answers 400 and removes the file when more bytes arrive than sizeBytes, stopping at the declared size', async (): Promise<void> => {
      const { rows, service, storage } = createHarness();
      const source = sourceOf('hel', 'lo wo', 'rld');

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          source,
          'member-001',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);

      const requestedKey = (
        storage.write.mock.calls[0]?.[1] as { filename: string }
      ).filename;

      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(storage.remove).toHaveBeenCalledWith(requestedKey);
      // Nothing past the declared size reached storage, and the source was
      // unpiped rather than read to the end.
      expect(storage.written().length).toBeLessThanOrEqual(5);
      expect(source.readableEnded).toBe(false);
      expect(rows).toHaveLength(0);
    });

    it('answers 400 for a request that is one byte too long', async (): Promise<void> => {
      const { service, storage } = createHarness();

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello!'),
          'member-001',
        ),
      ).rejects.toThrow('declared sizeBytes');
      expect(storage.remove).toHaveBeenCalledTimes(1);
    });

    it('answers 400 and removes the file when fewer bytes arrive than sizeBytes', async (): Promise<void> => {
      const { rows, service, storage } = createHarness();

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hel'),
          'member-001',
        ),
      ).rejects.toThrow('size does not match');
      expect(storage.remove).toHaveBeenCalledWith(
        expect.stringMatching(/\/hello\.pdf$/),
      );
      expect(rows).toHaveLength(0);
    });

    it('answers 400 and removes the file when the checksum does not match', async (): Promise<void> => {
      const { rows, service, storage } = createHarness();

      await expect(
        service.uploadAttachmentFromStream(
          { ...uploadMetadata, checksumSha256: sha256('other') },
          sourceOf('hello'),
          'member-001',
        ),
      ).rejects.toThrow('checksum mismatch');
      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(rows).toHaveLength(0);
    });

    it('answers 500 and removes the file when storage rejects at once', async (): Promise<void> => {
      const cause = new Error('bucket unreachable');
      const { rows, service, storage } = createHarness({
        storageBehaviour: { rejectWith: cause },
      });
      const failure = await service
        .uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        )
        .catch((error: unknown): unknown => error);

      expect(failure).toBeInstanceOf(InternalServerErrorException);
      expect((failure as InternalServerErrorException).cause).toBe(cause);
      expect((failure as InternalServerErrorException).message).not.toContain(
        'bucket unreachable',
      );
      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(rows).toHaveLength(0);
    });

    it('answers 500 and removes the file when storage fails while reading', async (): Promise<void> => {
      const { rows, service, storage } = createHarness({
        storageBehaviour: { failOnFirstChunk: new Error('disk full') },
      });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hel', 'lo'),
          'member-001',
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(rows).toHaveLength(0);
    });

    it('removes the file and passes the error on when the row cannot be saved', async (): Promise<void> => {
      const saveError = new Error('db down');
      const { service, storage } = createHarness({ saveError });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        ),
      ).rejects.toBe(saveError);
      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(storage.remove).toHaveBeenCalledWith(
        expect.stringMatching(/\/hello\.pdf$/),
      );
    });

    it('removes the file when the source is closed before it ends', async (): Promise<void> => {
      const { rows, service, storage } = createHarness();
      const source = new PassThrough();
      const upload = service.uploadAttachmentFromStream(
        uploadMetadata,
        source,
        'member-001',
      );

      source.write('hel');
      await new Promise((resolve): void => {
        setImmediate(resolve);
      });
      source.destroy();

      const outcome = await outcomeWithin(upload, 2000);

      expect(outcome).not.toBe('timeout');
      expect(outcome).toMatchObject({
        error: expect.any(BadRequestException),
      });
      expect(storage.remove).toHaveBeenCalledTimes(1);
      expect(rows).toHaveLength(0);
    });

    it('removes the file when the source fails', async (): Promise<void> => {
      const { service, storage } = createHarness();
      const source = new PassThrough();
      const upload = service.uploadAttachmentFromStream(
        uploadMetadata,
        source,
        'member-001',
      );

      source.write('hel');
      await new Promise((resolve): void => {
        setImmediate(resolve);
      });
      source.destroy(new Error('ECONNRESET'));

      const outcome = await outcomeWithin(upload, 2000);

      expect(outcome).not.toBe('timeout');
      expect(outcome).toMatchObject({
        error: expect.any(BadRequestException),
      });
      expect(storage.remove).toHaveBeenCalledTimes(1);
    });

    it('removes the file when the request is aborted', async (): Promise<void> => {
      const { service, storage } = createHarness();
      // `aborted` is what an HTTP request emits when the client goes away.
      const source = new PassThrough();
      const upload = service.uploadAttachmentFromStream(
        uploadMetadata,
        source,
        'member-001',
      );

      source.write('hel');
      await new Promise((resolve): void => {
        setImmediate(resolve);
      });
      source.emit('aborted');

      await expect(upload).rejects.toBeInstanceOf(BadRequestException);
      expect(storage.remove).toHaveBeenCalledTimes(1);
    });

    it('does not treat a source that closed after it ended as interrupted', async (): Promise<void> => {
      const { service, storage } = createHarness();
      const source = new PassThrough();
      const upload = service.uploadAttachmentFromStream(
        uploadMetadata,
        source,
        'member-001',
      );

      source.end('hello');

      await expect(upload).resolves.toMatchObject({ sizeBytes: '5' });
      expect(storage.remove).not.toHaveBeenCalled();
    });
  });

  describe('a file that cannot be removed', (): void => {
    it('keeps the original error and logs the storage key when the row cannot be saved', async (): Promise<void> => {
      const saveError = new Error('db down');
      const { service, storage } = createHarness({
        saveError,
        storageBehaviour: { removeRejectsWith: new Error('remove denied') },
      });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        ),
      ).rejects.toBe(saveError);

      const key = storage.remove.mock.calls[0]?.[0] as string;

      expect(key).toMatch(/\/hello\.pdf$/);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain(key);
    });

    it('keeps the 400 and logs the storage key when the size was over', async (): Promise<void> => {
      const { service, storage } = createHarness({
        storageBehaviour: { removeRejectsWith: new Error('remove denied') },
      });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello world'),
          'member-001',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain(
        storage.remove.mock.calls[0]?.[0] as string,
      );
    });

    it('keeps the 500 and logs the storage key when storage failed', async (): Promise<void> => {
      const { service } = createHarness({
        storageBehaviour: {
          removeRejectsWith: new Error('remove denied'),
          rejectWith: new Error('bucket unreachable'),
        },
      });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('does not log when the removal worked', async (): Promise<void> => {
      const { service } = createHarness({
        saveError: new Error('db down'),
      });

      await expect(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          sourceOf('hello'),
          'member-001',
        ),
      ).rejects.toThrow('db down');
      expect(warn).not.toHaveBeenCalled();
    });
  });
});

describe('AttachmentService.supplementInstanceAttachmentFromStream', (): void => {
  beforeEach((): void => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  it('stores a supplement bound to the case, with its note and its event', async (): Promise<void> => {
    const evaluate = jest.fn(() => Promise.resolve('ALLOWED'));
    const { record, rows, service, storage } = createHarness({ evaluate });

    const attachment = await service.supplementInstanceAttachmentFromStream(
      supplementMetadata,
      sourceOf('he', 'llo'),
      'member-finance',
    );

    expect(storage.written().toString()).toBe('hello');
    expect(storage.write).toHaveBeenCalledWith(expect.any(Readable), {
      contentType: 'application/pdf',
      filename: `${attachment.id}/proof.pdf`,
    });
    expect(rows).toEqual([attachment]);
    expect(attachment).toMatchObject({
      checksumSha256: HELLO_SHA256,
      filename: 'proof.pdf',
      formFieldPath: null,
      instanceId: INSTANCE_ID,
      note: '補上驗收單',
      sizeBytes: '5',
      source: AttachmentSourceEnum.SUPPLEMENT,
      storageProvider: 'local',
      taskId: null,
      uploaderMemberId: 'member-finance',
    });
    expect(evaluate).toHaveBeenCalledWith(
      expect.objectContaining({ id: INSTANCE_ID }),
      'member-finance',
    );
    expect(record).toHaveBeenCalledWith(
      expect.anything(),
      INSTANCE_ID,
      {
        instanceState: ApprovalInstanceStateEnum.APPROVED,
        templateId: 'template-1',
        templateKey: 'asset',
        templateVersionId: 'version-1',
      },
      'ATTACHMENT_SUPPLEMENTED',
      { actorMemberId: 'member-finance', attachmentId: attachment.id },
    );
  });

  it('stores a blank note as null and writes no event without an observer', async (): Promise<void> => {
    const { record, service } = createHarness({ eventsEnabled: false });

    await expect(
      service.supplementInstanceAttachmentFromStream(
        { ...supplementMetadata, note: '   ' },
        sourceOf('hello'),
        'member-finance',
      ),
    ).resolves.toMatchObject({ note: null });
    expect(record).not.toHaveBeenCalled();
  });

  it.each([
    [
      '404 for a case that does not exist',
      { missingInstance: true },
      NotFoundException,
    ],
    [
      '403 for a member the policy does not name',
      { evaluate: jest.fn(() => Promise.resolve('FORBIDDEN')) },
      ForbiddenException,
    ],
    [
      '403 when no eligibility service is wired',
      { noEligibilityService: true },
      ForbiddenException,
    ],
    [
      '409 for a case that is not closed',
      {
        evaluate: jest.fn(() => Promise.resolve('STATE_NOT_SUPPLEMENTABLE')),
        instanceState: ApprovalInstanceStateEnum.RUNNING,
      },
      ConflictException,
    ],
  ])(
    'answers %s, without calling storage or reading the stream',
    async (_label, options, error): Promise<void> => {
      const { rows, service, storage } = createHarness(options);
      const source = sourceOf('hello');

      await expect(
        service.supplementInstanceAttachmentFromStream(
          supplementMetadata,
          source,
          'member-finance',
        ),
      ).rejects.toBeInstanceOf(error);
      expect(storage.write).not.toHaveBeenCalled();
      expect(storage.remove).not.toHaveBeenCalled();
      expect(source.readableDidRead).toBe(false);
      expect(rows).toHaveLength(0);
    },
  );

  it('answers 413 for a sizeBytes over the host limit before it looks at the case', async (): Promise<void> => {
    const { service, storage } = createHarness({
      evaluate: jest.fn(() => Promise.resolve('ALLOWED')),
      uploadMaxBytes: 4,
    });
    const source = sourceOf('hello');

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        source,
        'member-finance',
      ),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
    expect(storage.write).not.toHaveBeenCalled();
    expect(source.readableDidRead).toBe(false);
  });

  it('answers 400 and removes the file when more bytes arrive than sizeBytes', async (): Promise<void> => {
    const { record, rows, service, storage } = createHarness();

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('hello world'),
        'member-finance',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.remove).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(0);
    expect(record).not.toHaveBeenCalled();
  });

  it('answers 400 and removes the file when fewer bytes arrive', async (): Promise<void> => {
    const { rows, service, storage } = createHarness();

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('he'),
        'member-finance',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.remove).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(0);
  });

  it('answers 400 and removes the file when the checksum does not match', async (): Promise<void> => {
    const { service, storage } = createHarness();

    await expect(
      service.supplementInstanceAttachmentFromStream(
        { ...supplementMetadata, checksumSha256: sha256('other') },
        sourceOf('hello'),
        'member-finance',
      ),
    ).rejects.toThrow('checksum mismatch');
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('answers 500 and removes the file when storage rejects', async (): Promise<void> => {
    const { service, storage } = createHarness({
      storageBehaviour: { rejectWith: new Error('bucket unreachable') },
    });

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('hello'),
        'member-finance',
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('removes the file and passes the error on when the event cannot be written', async (): Promise<void> => {
    const { record, rows, service, storage } = createHarness();

    record.mockRejectedValueOnce(new Error('event store down'));

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('hello'),
        'member-finance',
      ),
    ).rejects.toThrow('event store down');
    expect(storage.remove).toHaveBeenCalledWith(
      expect.stringMatching(/\/proof\.pdf$/),
    );
    // The row went into the transaction that failed; the harness has no
    // rollback, so assert on the file, which is what this layer owns.
    expect(rows.length).toBeLessThanOrEqual(1);
  });

  it('removes the file and passes the error on when the row cannot be saved', async (): Promise<void> => {
    const saveError = new Error('db down');
    const { service, storage } = createHarness({ saveError });

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('hello'),
        'member-finance',
      ),
    ).rejects.toBe(saveError);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });

  it('keeps the original error and logs the key when the file cannot be removed', async (): Promise<void> => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const saveError = new Error('db down');
    const { service, storage } = createHarness({
      saveError,
      storageBehaviour: { removeRejectsWith: new Error('remove denied') },
    });

    await expect(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        sourceOf('hello'),
        'member-finance',
      ),
    ).rejects.toBe(saveError);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain(
      storage.remove.mock.calls[0]?.[0] as string,
    );
  });

  it('removes the file when the source is closed before it ends', async (): Promise<void> => {
    const { service, storage } = createHarness();
    const source = new PassThrough();
    const upload = service.supplementInstanceAttachmentFromStream(
      supplementMetadata,
      source,
      'member-finance',
    );

    await new Promise((resolve): void => {
      setImmediate(resolve);
    });
    source.write('he');
    await new Promise((resolve): void => {
      setImmediate(resolve);
    });
    source.destroy();

    await expect(upload).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.remove).toHaveBeenCalledTimes(1);
  });
});

describe('the GraphQL supplement keeps its behaviour on the shared path', (): void => {
  afterEach((): void => {
    jest.restoreAllMocks();
  });

  const input = {
    contentBase64: Buffer.from('hello').toString('base64'),
    filename: 'proof.pdf',
    instanceId: INSTANCE_ID,
    mimeType: 'application/pdf',
    note: null,
    sizeBytes: 5,
  };

  it('logs the key, and still throws the original error, when the clean-up fails', async (): Promise<void> => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const saveError = new Error('db down');
    const { service, storage } = createHarness({ saveError });

    storage.remove.mockRejectedValueOnce(new Error('remove denied'));

    await expect(
      service.supplementInstanceAttachment(input, 'member-finance'),
    ).rejects.toBe(saveError);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('proof.pdf');
  });
});

/**
 * A client that hangs up before the service has read a byte (while the
 * permission check waits on the DB, or before the host's guards finished)
 * leaves a request that is already destroyed: its `close` and `aborted` have
 * been emitted, and no listener added later hears them. Piping it into the
 * counting stream would leave `storage.write()` pending for good.
 */
describe('a source that is gone before the service reads it', (): void => {
  beforeEach((): void => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  function destroyedSource(error?: Error): PassThrough {
    const source = new PassThrough();

    // A destroy with an error emits 'error' later; Node's request has a
    // listener of its own, a bare stream does not.
    source.on('error', (): void => undefined);
    source.destroy(error);

    return source;
  }

  it.each([
    ['destroyed', (): PassThrough => destroyedSource()],
    [
      'destroyed with an error',
      (): PassThrough => destroyedSource(new Error('ECONNRESET')),
    ],
  ])(
    'an upload from a source that is %s answers 400 at once and never calls storage',
    async (_label, make): Promise<void> => {
      const { rows, service, storage } = createHarness();
      const outcome = await outcomeWithin(
        service.uploadAttachmentFromStream(
          uploadMetadata,
          make(),
          'member-001',
        ),
        2000,
      );

      expect(outcome).not.toBe('timeout');
      expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
      expect(storage.write).not.toHaveBeenCalled();
      expect(storage.remove).not.toHaveBeenCalled();
      expect(rows).toHaveLength(0);
    },
  );

  it('a supplement from a destroyed source answers 400 at once and never calls storage', async (): Promise<void> => {
    const { record, rows, service, storage } = createHarness();
    const outcome = await outcomeWithin(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        destroyedSource(),
        'member-finance',
      ),
      2000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(storage.write).not.toHaveBeenCalled();
    expect(rows).toHaveLength(0);
    expect(record).not.toHaveBeenCalled();
  });

  it('an upload whose source was already read to its end answers 400 and never calls storage', async (): Promise<void> => {
    const { service, storage } = createHarness();
    const source = sourceOf('hello');

    source.resume();
    await once(source, 'end');

    const outcome = await outcomeWithin(
      service.uploadAttachmentFromStream(uploadMetadata, source, 'member-001'),
      2000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(storage.write).not.toHaveBeenCalled();
  });

  it('an upload whose client hangs up while the binding check is waiting answers 400 and never calls storage', async (): Promise<void> => {
    const source = new PassThrough();
    const { rows, service, storage } = createHarness({
      onInstanceLookup: (): void => {
        source.destroy();
      },
    });
    const outcome = await outcomeWithin(
      service.uploadAttachmentFromStream(
        { ...uploadMetadata, instanceId: INSTANCE_ID },
        source,
        'member-001',
      ),
      2000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(storage.write).not.toHaveBeenCalled();
    expect(rows).toHaveLength(0);
  });

  it('a supplement whose client hangs up while the eligibility check is waiting answers 400 and never calls storage', async (): Promise<void> => {
    const source = new PassThrough();
    const { record, rows, service, storage } = createHarness({
      onInstanceLookup: (): void => {
        source.destroy();
      },
    });
    const outcome = await outcomeWithin(
      service.supplementInstanceAttachmentFromStream(
        supplementMetadata,
        source,
        'member-finance',
      ),
      2000,
    );

    expect(outcome).not.toBe('timeout');
    expect(outcome).toMatchObject({ error: expect.any(BadRequestException) });
    expect(storage.write).not.toHaveBeenCalled();
    expect(rows).toHaveLength(0);
    expect(record).not.toHaveBeenCalled();
  });

  it('still refuses with the permission error, not 400, when the client is gone and the member may not upload', async (): Promise<void> => {
    const source = new PassThrough();
    const { service, storage } = createHarness({
      onInstanceLookup: (): void => {
        source.destroy();
      },
    });

    await expect(
      service.uploadAttachmentFromStream(
        { ...uploadMetadata, instanceId: INSTANCE_ID },
        source,
        'member-stranger',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.write).not.toHaveBeenCalled();
  });
});

/**
 * Reverse control for the rule "end the counting stream, never destroy it"
 * (ADR 31 §1.4 step 7). The storage is the 0.3.0 model; the first test proves
 * the service gets through an interrupted upload against it, the second proves
 * the model is a trap for the destroy variant, so the first one means
 * something.
 */
describe('stream ending against a storage that pipes into a file (@rytass/storages-adapter-local 0.3.0)', (): void => {
  beforeEach((): void => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach((): void => {
    jest.restoreAllMocks();
  });

  it('the service settles, within a timeout, for an overflow, a close and a failing source', async (): Promise<void> => {
    const overflow = createHarness();
    const closed = createHarness();
    const failing = createHarness();
    const closedSource = new PassThrough();
    const failingSource = new PassThrough();
    const overflowOutcome = outcomeWithin(
      overflow.service.uploadAttachmentFromStream(
        uploadMetadata,
        sourceOf('hello world'),
        'member-001',
      ),
      2000,
    );
    const closedOutcome = outcomeWithin(
      closed.service.uploadAttachmentFromStream(
        uploadMetadata,
        closedSource,
        'member-001',
      ),
      2000,
    );
    const failingOutcome = outcomeWithin(
      failing.service.uploadAttachmentFromStream(
        uploadMetadata,
        failingSource,
        'member-001',
      ),
      2000,
    );

    closedSource.write('hel');
    failingSource.write('hel');
    await new Promise((resolve): void => {
      setImmediate(resolve);
    });
    closedSource.destroy();
    failingSource.destroy(new Error('ECONNRESET'));

    const outcomes = await Promise.all([
      overflowOutcome,
      closedOutcome,
      failingOutcome,
    ]);

    outcomes.forEach((outcome): void => {
      expect(outcome).not.toBe('timeout');
      expect(outcome).toMatchObject({
        error: expect.any(BadRequestException),
      });
    });
    expect(overflow.storage.remove).toHaveBeenCalledTimes(1);
    expect(closed.storage.remove).toHaveBeenCalledTimes(1);
    expect(failing.storage.remove).toHaveBeenCalledTimes(1);
  });

  it('the same storage never settles when the stream it was given is destroyed instead of ended', async (): Promise<void> => {
    const { storage } = createHarness();
    const destroyed = new PassThrough();
    const ended = new PassThrough();
    const writeDestroyed = storage.write(destroyed, {
      filename: 'a/destroyed',
    });
    const writeEnded = storage.write(ended, { filename: 'a/ended' });

    destroyed.write('hel');
    ended.write('hel');
    destroyed.destroy();
    ended.end();

    await expect(settlesWithin(writeDestroyed, 500)).resolves.toBe('timeout');
    await expect(settlesWithin(writeEnded, 500)).resolves.toEqual({
      key: 'a/ended',
    });
  });
});
