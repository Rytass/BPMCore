import { createHash, createHmac, randomUUID } from 'crypto';
import { finished, type Readable } from 'node:stream';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { UnknownElementException } from '@nestjs/core/errors/exceptions/unknown-element.exception.js';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import {
  InstanceEventWriter,
  type BPMInstanceEventSnapshot,
} from '../instance-event';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { readDistinctSubmitterMemberId } from '../workflow-engine/instance-submitter';
import { TaskCandidateEntity } from '../workflow-engine/task-candidate.entity';
import { TaskDecisionEntity } from '../workflow-engine/task-decision.entity';
import { TaskEntity } from '../workflow-engine/task.entity';
import type {
  WorkflowEngineService,
  WorkflowReadScope,
} from '../workflow-engine/workflow-engine.service';
import { BPM_WORKFLOW_ENGINE_SERVICE } from '../workflow-engine/workflow-engine.tokens';
import {
  ATTACHMENT_STORAGE,
  AttachmentStorage,
} from './attachment-storage.token';
import {
  BPM_ATTACHMENT_OPTIONS,
  BPMResolvedAttachmentOptions,
  resolveBPMAttachmentOptions,
} from './attachment-options';
import {
  ATTACHMENT_NOT_BINDABLE_ERROR_CODE,
  type FormDefinitionSchema,
} from '@rytass/bpm-core-shared/form';
import { AttachmentEntity } from './attachment.entity';
import { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';
import {
  AttachmentUploadMeter,
  type AttachmentUploadOverflow,
} from './attachment-upload-meter';
import type {
  AttachmentSupplementStreamMetadata,
  AttachmentUploadStreamMetadata,
} from './attachment-upload-metadata';
import { AttachmentSourceEnum } from './attachment.enums';
import { SupplementInstanceAttachmentInput } from './dto/supplement-instance-attachment.input';
import { UploadAttachmentInput } from './dto/upload-attachment.input';
import { readFileUploadValueIds } from './file-upload-value-ids';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AttachmentDisposition = 'attachment' | 'inline';

/** The columns every attachment row shares, whatever way the file arrived. */
type StoredFileColumns = Pick<
  AttachmentEntity,
  | 'checksumSha256'
  | 'filename'
  | 'id'
  | 'mimeType'
  | 'sizeBytes'
  | 'storageKey'
  | 'storageProvider'
>;

const UPLOAD_INTERRUPTED_MESSAGE =
  'Upload was interrupted before the whole file arrived';

/** Why a streaming upload stopped before its source was read to the end. */
type UploadInterruption =
  | { readonly kind: 'closed' }
  | { readonly kind: 'overflow'; readonly overflow: AttachmentUploadOverflow }
  | { readonly error: Error; readonly kind: 'source-error' };

type UploadWriteOutcome =
  | { readonly error: unknown; readonly ok: false }
  | { readonly key: string; readonly ok: true };

interface UploadSourceWatch {
  readonly dispose: () => void;
  readonly promise: Promise<UploadInterruption>;
}

/** Whether a viewer grant opens the case an attachment belongs to. */
type ViewerGrantCheck = (instance: ApprovalInstanceEntity) => Promise<boolean>;

interface AttachmentTokenPayload {
  readonly disposition: AttachmentDisposition;
  readonly expiresAt: number;
  readonly id: string;
}

@Injectable()
export class AttachmentService {
  private readonly logger = new Logger(AttachmentService.name);

  constructor(
    @InjectRepository(AttachmentEntity)
    private readonly attachmentRepository: Repository<AttachmentEntity>,
    @InjectRepository(ApprovalInstanceEntity)
    private readonly approvalInstanceRepository: Repository<ApprovalInstanceEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepository: Repository<TaskEntity>,
    @InjectRepository(TaskCandidateEntity)
    private readonly taskCandidateRepository: Repository<TaskCandidateEntity>,
    @InjectRepository(TaskDecisionEntity)
    private readonly taskDecisionRepository: Repository<TaskDecisionEntity>,
    @Inject(ATTACHMENT_STORAGE)
    private readonly storage: AttachmentStorage,
    @Optional()
    @Inject(BPM_ATTACHMENT_OPTIONS)
    private readonly attachmentOptions: BPMResolvedAttachmentOptions = resolveBPMAttachmentOptions(),
    // Explicit tokens: a `T | null` parameter type is emitted as `Object`, so
    // Nest would find no provider and @Optional() would quietly inject null.
    @Optional()
    @Inject(AttachmentSupplementEligibilityService)
    private readonly supplementEligibility: AttachmentSupplementEligibilityService | null = null,
    @Optional()
    @Inject(InstanceEventWriter)
    private readonly instanceEventWriter: InstanceEventWriter | null = null,
    @Optional()
    @Inject(ModuleRef)
    private readonly moduleRef: ModuleRef | null = null,
  ) {}

  async uploadAttachment(
    input: UploadAttachmentInput,
  ): Promise<AttachmentEntity> {
    const uploaderMemberId = input.uploaderMemberId?.trim();

    if (!uploaderMemberId) {
      throw new BadRequestException(
        'Attachment uploader member id is required',
      );
    }

    await this.assertUploadBindingAllowed(input, uploaderMemberId);

    const stored = await this.storeUploadedFile(input);

    return this.attachmentRepository.save(
      this.attachmentRepository.create({
        ...stored,
        formFieldPath: normalizeOptionalText(input.formFieldPath),
        instanceId: input.instanceId ?? null,
        note: null,
        source: AttachmentSourceEnum.FORM,
        taskId: input.taskId ?? null,
        uploaderMemberId,
      }),
    );
  }

  /**
   * Adds a supplementary attachment to a closed case (ADR 29 §2). Qualification
   * and state are judged before the file is stored, so a refused request leaves
   * nothing behind. The row and the `ATTACHMENT_SUPPLEMENTED` event are written
   * in one transaction. A supplement is bound to the case from the start and is
   * never edited or removed afterwards.
   */
  async supplementInstanceAttachment(
    input: SupplementInstanceAttachmentInput,
    memberId: string,
  ): Promise<AttachmentEntity> {
    const instance = await this.assertSupplementAllowed(
      input.instanceId,
      memberId,
    );
    const stored = await this.storeUploadedFile(input);

    return this.withStoredFileCleanup(
      stored.storageKey,
      (): Promise<AttachmentEntity> =>
        this.saveSupplement(instance, stored, input.note, memberId),
    );
  }

  /**
   * Streaming twin of {@link uploadAttachment} (ADR 31 §1.4). The file is read
   * from `stream` while it is written to storage, so it never sits in memory
   * whole. The same checks run in the same order, before the first byte is
   * read: the size against `uploadMaxBytes` (413), then who may put a file
   * into this case (403). No DB transaction is held while the file arrives.
   *
   * Refusals that follow the read — more bytes than `sizeBytes` (400), fewer
   * (400), a checksum that does not match (400), a source that broke off (400),
   * storage that failed (500), a row that could not be written — all remove
   * the stored file again. The stream is left unread beyond what the failure
   * needed; the caller owns discarding the rest.
   */
  async uploadAttachmentFromStream(
    metadata: AttachmentUploadStreamMetadata,
    stream: Readable,
    uploaderMemberId: string,
  ): Promise<AttachmentEntity> {
    const memberId = uploaderMemberId?.trim();

    if (!memberId) {
      throw new BadRequestException(
        'Attachment uploader member id is required',
      );
    }

    this.assertWithinUploadLimit(metadata.sizeBytes);
    await this.assertUploadBindingAllowed(metadata, memberId);

    const stored = await this.storeUploadedStream(metadata, stream);

    return this.withStoredFileCleanup(
      stored.storageKey,
      (): Promise<AttachmentEntity> =>
        this.attachmentRepository.save(
          this.attachmentRepository.create({
            ...stored,
            formFieldPath: normalizeOptionalText(metadata.formFieldPath),
            instanceId: metadata.instanceId,
            note: null,
            source: AttachmentSourceEnum.FORM,
            taskId: metadata.taskId,
            uploaderMemberId: memberId,
          }),
        ),
    );
  }

  /**
   * Streaming twin of {@link supplementInstanceAttachment} (ADR 31 §1.4): the
   * same 404 / 403 / 409 judgement before any byte is read, the same row and
   * `ATTACHMENT_SUPPLEMENTED` event in one transaction after the file is
   * stored, and the failure handling of {@link uploadAttachmentFromStream}.
   */
  async supplementInstanceAttachmentFromStream(
    metadata: AttachmentSupplementStreamMetadata,
    stream: Readable,
    memberId: string,
  ): Promise<AttachmentEntity> {
    this.assertWithinUploadLimit(metadata.sizeBytes);

    const instance = await this.assertSupplementAllowed(
      metadata.instanceId,
      memberId,
    );
    const stored = await this.storeUploadedStream(metadata, stream);

    return this.withStoredFileCleanup(
      stored.storageKey,
      (): Promise<AttachmentEntity> =>
        this.saveSupplement(instance, stored, metadata.note, memberId),
    );
  }

  /**
   * 404 for a case that does not exist, 403 for a member the policy does not
   * name, 409 for a case that is not closed. Returns the case.
   */
  private async assertSupplementAllowed(
    instanceId: string,
    memberId: string,
  ): Promise<ApprovalInstanceEntity> {
    const instance = await this.approvalInstanceRepository.findOne({
      where: { id: instanceId },
    });

    if (!instance) {
      throw new NotFoundException(
        `Approval instance ${instanceId} was not found`,
      );
    }

    const eligibility = this.supplementEligibility
      ? await this.supplementEligibility.evaluate(instance, memberId)
      : 'FORBIDDEN';

    if (eligibility === 'FORBIDDEN') {
      throw new ForbiddenException(
        `You may not add supplementary attachments to approval instance ${instance.id}`,
      );
    }

    if (eligibility === 'STATE_NOT_SUPPLEMENTABLE') {
      throw new ConflictException(
        `Approval instance ${instance.id} is ${instance.state}: only an approved or rejected case takes supplementary attachments`,
      );
    }

    return instance;
  }

  /** The supplement row and its event, written in one transaction. */
  private saveSupplement(
    instance: ApprovalInstanceEntity,
    stored: StoredFileColumns,
    note: string | null | undefined,
    memberId: string,
  ): Promise<AttachmentEntity> {
    return this.attachmentRepository.manager.transaction(
      async (manager): Promise<AttachmentEntity> => {
        const attachmentRepository = manager.getRepository(AttachmentEntity);
        const attachment = await attachmentRepository.save(
          attachmentRepository.create({
            ...stored,
            formFieldPath: null,
            instanceId: instance.id,
            note: normalizeOptionalText(note),
            source: AttachmentSourceEnum.SUPPLEMENT,
            taskId: null,
            uploaderMemberId: memberId,
          }),
        );

        await this.recordSupplementEvent(
          manager,
          instance,
          attachment,
          memberId,
        );

        return attachment;
      },
    );
  }

  /**
   * Runs the write that makes a stored file referenced. When it fails no row
   * refers to the file, so it is removed; a failed clean-up must not hide the
   * error that caused it.
   */
  private async withStoredFileCleanup<TResult>(
    storageKey: string,
    work: () => Promise<TResult>,
  ): Promise<TResult> {
    try {
      return await work();
    } catch (error: unknown) {
      await this.removeStoredFile(storageKey);

      throw error;
    }
  }

  /**
   * Removes a stored file, never throwing. A file that could not be removed is
   * an orphan nothing in this package will clean up, so its key is logged for
   * whoever has to.
   */
  private async removeStoredFile(storageKey: string): Promise<void> {
    try {
      await this.storage.remove(storageKey);
    } catch (error: unknown) {
      this.logger.warn(
        `Could not remove attachment file "${storageKey}" from storage; it is an orphan to delete by hand: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private assertWithinUploadLimit(sizeBytes: number): void {
    if (sizeBytes > this.attachmentOptions.uploadMaxBytes) {
      throw new PayloadTooLargeException(
        `Attachment is larger than the upload limit of ${this.attachmentOptions.uploadMaxBytes} bytes`,
      );
    }
  }

  /**
   * An upload may name the case and the task it is for, but only someone the
   * case already relates to may put a file into it: without this anyone who
   * knows a case id could add a file every reader of the case would then see.
   * The task must belong to the case it is uploaded for.
   */
  private async assertUploadBindingAllowed(
    input: Pick<UploadAttachmentInput, 'instanceId' | 'taskId'>,
    uploaderMemberId: string,
  ): Promise<void> {
    const instanceId = input.instanceId ?? null;
    const taskId = input.taskId ?? null;

    if (instanceId === null && taskId === null) {
      return;
    }

    const task =
      taskId === null
        ? null
        : await this.taskRepository.findOne({ where: { id: taskId } });

    if (
      taskId !== null &&
      (!task || (instanceId !== null && task.instanceId !== instanceId))
    ) {
      throw new ForbiddenException(
        `Attachments cannot be uploaded for task ${taskId}`,
      );
    }

    try {
      await this.assertAttachmentReadableByMember(
        this.attachmentRepository.create({
          id: randomUUID(),
          instanceId: instanceId ?? task?.instanceId ?? null,
          taskId,
          uploaderMemberId: '',
        }),
        uploaderMemberId,
      );
    } catch {
      throw new ForbiddenException(
        `Attachments cannot be uploaded for approval instance ${
          instanceId ?? task?.instanceId ?? taskId
        }`,
      );
    }
  }

  private async recordSupplementEvent(
    manager: EntityManager,
    instance: ApprovalInstanceEntity,
    attachment: AttachmentEntity,
    memberId: string,
  ): Promise<void> {
    if (this.instanceEventWriter?.enabled !== true) {
      return;
    }

    const template = await manager
      .getRepository(ApprovalTemplateEntity)
      .findOne({
        select: { id: true, key: true },
        where: { id: instance.templateId },
        withDeleted: true,
      });
    const snapshot: BPMInstanceEventSnapshot = {
      instanceState: instance.state,
      templateId: instance.templateId,
      templateKey: template?.key ?? null,
      templateVersionId: instance.templateVersionId,
    };

    await this.instanceEventWriter.record(
      manager,
      instance.id,
      snapshot,
      'ATTACHMENT_SUPPLEMENTED',
      { actorMemberId: memberId, attachmentId: attachment.id },
    );
  }

  /**
   * Checks an upload payload (size, checksum) and writes the file to storage.
   * Returns the columns every attachment row shares.
   */
  private async storeUploadedFile(
    input: Pick<
      UploadAttachmentInput,
      'checksumSha256' | 'contentBase64' | 'filename' | 'mimeType' | 'sizeBytes'
    >,
  ): Promise<StoredFileColumns> {
    const fileBuffer = Buffer.from(input.contentBase64, 'base64');

    if (fileBuffer.length !== input.sizeBytes) {
      throw new BadRequestException('Attachment size does not match payload');
    }

    const checksumSha256 = hashBuffer(fileBuffer);

    if (input.checksumSha256 && input.checksumSha256 !== checksumSha256) {
      throw new BadRequestException('Attachment checksum mismatch');
    }

    const id = randomUUID();
    const storedFile = await this.storage.write(fileBuffer, {
      contentType: input.mimeType,
      filename: buildStorageKey(id, input.filename),
    });

    return {
      checksumSha256,
      filename: input.filename,
      id,
      mimeType: input.mimeType,
      sizeBytes: String(input.sizeBytes),
      storageKey: storedFile.key,
      storageProvider: this.attachmentOptions.storageProviderId,
    };
  }

  /**
   * Writes a streamed upload to storage while counting and hashing it
   * (ADR 31 §1.4 steps 6–10). Resolves with the columns every attachment row
   * shares; every other outcome removes whatever reached storage and throws.
   *
   * A source that goes over its limit or breaks off is not destroyed: it is
   * unpiped and the counting stream is ended normally, then the storage write
   * is awaited. `@rytass/storages-adapter-local` 0.3.0 pipes the stream into a
   * file and only settles when that file is finished, so a destroyed stream
   * would leave `write()` pending for good.
   */
  private async storeUploadedStream(
    metadata: Pick<
      AttachmentSupplementStreamMetadata,
      'checksumSha256' | 'filename' | 'mimeType' | 'sizeBytes'
    >,
    source: Readable,
  ): Promise<StoredFileColumns> {
    // The client may be gone already: it can hang up while the checks before
    // this point wait on the DB or on the host's guards. A destroyed request
    // has emitted `close` and `aborted` for good, and piping it into the
    // counting stream would leave that stream, and with it `storage.write()`,
    // pending forever. Nothing is written to storage for such a request.
    if (isUploadSourceUnusable(source)) {
      throw new BadRequestException(UPLOAD_INTERRUPTED_MESSAGE);
    }

    const id = randomUUID();
    const requestedKey = buildStorageKey(id, metadata.filename);
    const meter = new AttachmentUploadMeter(
      metadata.sizeBytes,
      this.attachmentOptions.uploadMaxBytes,
    );
    const watch = watchUploadSource(source, meter);
    const write = new Promise<{ readonly key: string }>((resolve): void => {
      // Inside the executor so a synchronous throw is a rejection too.
      resolve(
        this.storage.write(meter, {
          contentType: metadata.mimeType,
          filename: requestedKey,
        }),
      );
    }).then(
      ({ key }): UploadWriteOutcome => ({ key, ok: true }),
      (error: unknown): UploadWriteOutcome => ({ error, ok: false }),
    );

    source.pipe(meter);

    try {
      const first = await Promise.race([write, watch.promise]);

      if ('ok' in first) {
        if (!first.ok) {
          source.unpipe(meter);
          meter.destroy();
          await this.removeStoredFile(requestedKey);

          throw new InternalServerErrorException(
            'Attachment could not be written to storage',
            { cause: first.error },
          );
        }

        return await this.verifyStreamedFile(metadata, meter, id, first.key);
      }

      source.unpipe(meter);
      meter.end();

      const settled = await write;

      await this.removeStoredFile(settled.ok ? settled.key : requestedKey);

      throw this.interruptionException(first);
    } finally {
      watch.dispose();
    }
  }

  private async verifyStreamedFile(
    metadata: Pick<
      AttachmentSupplementStreamMetadata,
      'checksumSha256' | 'filename' | 'mimeType' | 'sizeBytes'
    >,
    meter: AttachmentUploadMeter,
    id: string,
    storageKey: string,
  ): Promise<StoredFileColumns> {
    const checksumSha256 = meter.digestHex();

    if (meter.receivedBytes !== metadata.sizeBytes) {
      await this.removeStoredFile(storageKey);

      throw new BadRequestException('Attachment size does not match payload');
    }

    if (
      metadata.checksumSha256 !== null &&
      metadata.checksumSha256 !== checksumSha256
    ) {
      await this.removeStoredFile(storageKey);

      throw new BadRequestException('Attachment checksum mismatch');
    }

    return {
      checksumSha256,
      filename: metadata.filename,
      id,
      mimeType: metadata.mimeType,
      sizeBytes: String(metadata.sizeBytes),
      storageKey,
      storageProvider: this.attachmentOptions.storageProviderId,
    };
  }

  private interruptionException(
    interruption: UploadInterruption,
  ): BadRequestException | PayloadTooLargeException {
    if (interruption.kind === 'overflow') {
      return interruption.overflow === 'max'
        ? new PayloadTooLargeException(
            `Attachment is larger than the upload limit of ${this.attachmentOptions.uploadMaxBytes} bytes`,
          )
        : new BadRequestException(
            'Attachment is larger than the declared sizeBytes',
          );
    }

    return new BadRequestException(UPLOAD_INTERRUPTED_MESSAGE);
  }

  async listAttachments({
    formFieldPath = null,
    instanceId,
    requestedByMemberId = null,
    scope,
    taskId = null,
  }: {
    readonly formFieldPath?: string | null;
    readonly instanceId: string;
    readonly requestedByMemberId?: string | null;
    /**
     * Who is reading, for template viewer grants: without it, or without
     * `includeTemplateViewerGrants` on it, only participation counts. Its
     * `memberId` must be `requestedByMemberId`.
     */
    readonly scope?: WorkflowReadScope;
    readonly taskId?: string | null;
  }): Promise<readonly AttachmentEntity[]> {
    const attachments = await this.attachmentRepository.find({
      order: { createdAt: 'ASC' },
      where: {
        instanceId,
        ...(formFieldPath ? { formFieldPath } : {}),
        ...(taskId ? { taskId } : {}),
      },
    });

    if (!requestedByMemberId) {
      return attachments;
    }

    const openedByViewerGrant = this.createViewerGrantCheck(
      scope,
      requestedByMemberId,
    );
    const readableAttachments = await Promise.all(
      attachments.map(async (attachment): Promise<AttachmentEntity | null> => {
        try {
          await this.assertAttachmentReadableByMember(
            attachment,
            requestedByMemberId,
            openedByViewerGrant,
          );

          return attachment;
        } catch (error: unknown) {
          // Only the refusal leaves the attachment out. Any other error (the
          // database, a read policy that cannot answer) says nothing about who
          // may read it, so the whole read fails.
          if (error instanceof NotFoundException) {
            return null;
          }

          throw error;
        }
      }),
    ).catch((error: unknown): never => {
      // GraphQL answers a bare "Internal server error" and logs nothing.
      this.logger.error(
        `Attachments of instance ${instanceId} could not be read`,
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    });

    return readableAttachments.filter(
      (attachment): attachment is AttachmentEntity => attachment !== null,
    );
  }

  async bindFormDataAttachmentsToInstance(
    manager: EntityManager,
    {
      fieldKeys,
      formData,
      instanceId,
      schema,
      taskId = null,
      uploaderMemberIds,
    }: {
      /** Limits the binding to these `file_upload` field keys (an approver's fill). */
      readonly fieldKeys?: ReadonlySet<string>;
      readonly formData: Readonly<Record<string, unknown>>;
      readonly instanceId: string;
      readonly schema: FormDefinitionSchema;
      /** Written on every attachment this call newly binds (ADR 29 §1.2). */
      readonly taskId?: string | null;
      /**
       * Members whose free uploads may be bound. Defaults to the people who
       * file the instance; an approver's fill passes the approver.
       */
      readonly uploaderMemberIds?: readonly string[];
    },
  ): Promise<void> {
    // Only `file_upload` values name attachments. Any other field may hold an
    // id-shaped string — an org unit, a DataSource option — that is no file.
    const attachmentRefs = readFileUploadAttachmentRefs(
      schema,
      formData,
      fieldKeys,
    );
    const ids = [...new Set(attachmentRefs.map((ref): string => ref.id))];

    if (ids.length === 0) {
      return;
    }

    const attachmentRepository = manager.getRepository(AttachmentEntity);
    // A value that is not a UUID cannot name a row, and the column would
    // reject it in the query.
    const lookupIds = ids.filter((id): boolean => UUID_PATTERN.test(id));
    const attachments =
      lookupIds.length > 0
        ? await attachmentRepository.find({ where: { id: In(lookupIds) } })
        : [];
    const foundIds = new Set(
      attachments.map((attachment): string => attachment.id),
    );
    const freeAttachments = attachments.filter(
      (attachment): boolean => attachment.instanceId === null,
    );
    // Only the people who file the instance may bring a free attachment into
    // it. An id is no secret — everyone who reads a form sees the ids in it,
    // and an attachment a resubmit released is free again — so without this
    // anyone who had seen one could bind it to a case of their own and read it.
    // Read only when there is a free attachment to judge.
    const filerMemberIds = uploaderMemberIds
      ? new Set(uploaderMemberIds)
      : await this.readInstanceFilerMemberIds(
          manager,
          freeAttachments.length > 0 ? instanceId : null,
        );
    // Refused rather than skipped: a case that saves while leaving out a file
    // its form lists is the silent loss this binding exists to prevent.
    // An id with no row — a deleted file, a mistyped value — is refused the
    // same way: the form would list a file the case does not hold.
    const unbindableIds = [
      ...ids.filter((id): boolean => !foundIds.has(id)),
      ...attachments
        .filter((attachment): boolean =>
          attachment.instanceId === null
            ? !filerMemberIds.has(attachment.uploaderMemberId)
            : attachment.instanceId !== instanceId,
        )
        .map((attachment): string => attachment.id),
    ];

    if (unbindableIds.length > 0) {
      throw new BadRequestException(
        `${ATTACHMENT_NOT_BINDABLE_ERROR_CODE}: attachments ${unbindableIds.join(
          ', ',
        )} cannot be attached to this case: only files ${
          uploaderMemberIds ? 'the member filling it in' : 'its applicant'
        } uploaded for it can be`,
      );
    }

    const refsById = new Map(
      attachmentRefs.map((ref): readonly [string, FormAttachmentRef] => [
        ref.id,
        ref,
      ]),
    );
    // The field that holds the file now, not the one it was first uploaded
    // for: a release only looks at the fields a resubmit carries, so a stale
    // path would keep a file the form no longer refers to.
    // A scoped binding (`fieldKeys`) leaves a file the case already holds as
    // it is: referencing the applicant's file from an approver's field must not
    // move it out of the applicant's field.
    const nextAttachments = attachments
      .filter(
        (attachment): boolean =>
          fieldKeys === undefined || attachment.instanceId === null,
      )
      .map((attachment): AttachmentEntity => ({
        ...attachment,
        formFieldPath:
          refsById.get(attachment.id)?.path ?? attachment.formFieldPath,
        instanceId,
        taskId: attachment.instanceId === null ? taskId : attachment.taskId,
      }));

    if (nextAttachments.length > 0) {
      await attachmentRepository.save(nextAttachments);
    }
  }

  /**
   * Releases the form attachments of an instance that its form data no
   * longer refers to — a file the applicant removed from a `file_upload`
   * field before resubmitting. Without it the instance's attachment list
   * would keep showing a file the form no longer holds.
   *
   * Only attachments uploaded through a `file_upload` field
   * (`formFieldPath` `form.<fieldKey>`) whose key the form data carries, and
   * not tied to a task, are considered: a field the submission leaves out
   * says nothing about its files, so they stay. A cleared field arrives as
   * `[]` and does release them. A released attachment keeps its row and its
   * uploader, and returns to `instanceId` null, the state it was in before
   * the form first referred to it.
   */
  async releaseUnreferencedFormAttachments(
    manager: EntityManager,
    {
      fieldKeys,
      formData,
      instanceId,
      schema,
    }: {
      /**
       * Limits the release to these field keys (an approver's fill). The
       * default only touches files not tied to a task, so a scoped release is
       * the one that reaches the files a decision bound.
       */
      readonly fieldKeys?: ReadonlySet<string>;
      readonly formData: Readonly<Record<string, unknown>>;
      readonly instanceId: string;
      readonly schema: FormDefinitionSchema;
    },
  ): Promise<void> {
    const submittedFieldPaths = new Set(
      readSubmittedFileUploadFieldKeys(schema, formData, fieldKeys).map(
        (fieldKey): string => `form.${fieldKey}`,
      ),
    );

    if (submittedFieldPaths.size === 0) {
      return;
    }

    const referencedIds = new Set(
      readFileUploadAttachmentRefs(schema, formData, fieldKeys).map(
        (ref): string => ref.id,
      ),
    );
    const attachmentRepository = manager.getRepository(AttachmentEntity);
    const attachments = await attachmentRepository.find({
      where:
        fieldKeys === undefined
          ? { instanceId, taskId: IsNull() }
          : { instanceId },
    });
    const released = attachments
      // `instanceId` and `taskId` are settled by the query.
      .filter(
        (attachment): boolean =>
          attachment.formFieldPath !== null &&
          submittedFieldPaths.has(attachment.formFieldPath) &&
          !referencedIds.has(attachment.id),
      )
      .map((attachment): AttachmentEntity => ({
        ...attachment,
        instanceId: null,
        taskId: null,
      }));

    if (released.length > 0) {
      await attachmentRepository.save(released);
    }
  }

  private async readInstanceFilerMemberIds(
    manager: EntityManager,
    instanceId: string | null,
  ): Promise<ReadonlySet<string>> {
    const instance = instanceId
      ? await manager
          .getRepository(ApprovalInstanceEntity)
          .findOne({ where: { id: instanceId } })
      : null;

    return new Set(
      instance
        ? [
            instance.initiatorMemberId,
            ...(instance.submittedByMemberId
              ? [instance.submittedByMemberId]
              : []),
          ]
        : [],
    );
  }

  async createSignedUrl({
    disposition,
    id,
    requestOrigin = null,
    requestedByMemberId,
    scope,
  }: {
    readonly disposition: AttachmentDisposition;
    readonly id: string;
    /**
     * Origin the request came in on; builds the URL when no public base URL
     * is configured. Without either, the URL is root-relative.
     */
    readonly requestOrigin?: string | null;
    readonly requestedByMemberId: string;
    /** As in {@link listAttachments}. */
    readonly scope?: WorkflowReadScope;
  }): Promise<string> {
    const attachment = await this.readAttachmentOrThrow(id);

    await this.assertAttachmentReadableByMember(
      attachment,
      requestedByMemberId,
      this.createViewerGrantCheck(scope, requestedByMemberId),
    );

    if (disposition === 'inline' && attachment.mimeType !== 'application/pdf') {
      throw new BadRequestException('Only PDF attachments can be previewed');
    }

    const token = signAttachmentToken(
      {
        disposition,
        expiresAt:
          Math.floor(Date.now() / 1000) +
          this.attachmentOptions.signedUrlTtlSeconds,
        id,
      },
      this.attachmentOptions.signedUrlSecret,
    );

    const baseUrl = this.attachmentOptions.publicBaseUrl ?? requestOrigin ?? '';

    return `${baseUrl}${this.attachmentOptions.routePrefix}/${id}/download?token=${encodeURIComponent(
      token,
    )}&disposition=${disposition}`;
  }

  async readSignedAttachment({
    disposition,
    id,
    token,
  }: {
    readonly disposition: AttachmentDisposition;
    readonly id: string;
    readonly token: string;
  }): Promise<{
    readonly attachment: AttachmentEntity;
    readonly buffer: Buffer;
  }> {
    const payload = verifyAttachmentToken(
      token,
      this.attachmentOptions.signedUrlSecret,
    );

    if (
      payload.id !== id ||
      payload.disposition !== disposition ||
      payload.expiresAt < Math.floor(Date.now() / 1000)
    ) {
      throw new NotFoundException(`Attachment ${id} was not found`);
    }

    const attachment = await this.readAttachmentOrThrow(id);
    const buffer = await this.storage.read(attachment.storageKey, {
      format: 'buffer',
    });

    return { attachment, buffer };
  }

  private async readAttachmentOrThrow(id: string): Promise<AttachmentEntity> {
    const attachment = await this.attachmentRepository.findOne({
      where: { id },
    });

    if (!attachment) {
      throw new NotFoundException(`Attachment ${id} was not found`);
    }

    return attachment;
  }

  /**
   * The engine's single-case grant decision, asked once per case for one
   * service call; `undefined` when `scope` did not ask for grants. The engine
   * is resolved through `ModuleRef` because `WorkflowEngineModule` imports the
   * attachment service (see `SignatureQueries`); with no engine registered, or
   * one without that decision, grants open nothing.
   */
  private createViewerGrantCheck(
    scope: WorkflowReadScope | undefined,
    memberId: string,
  ): ViewerGrantCheck | undefined {
    const moduleRef = this.moduleRef;

    if (
      scope?.includeTemplateViewerGrants !== true ||
      scope.memberId !== memberId ||
      !moduleRef
    ) {
      return undefined;
    }

    const decisions = new Map<string, Promise<boolean>>();

    return (instance): Promise<boolean> => {
      const decision =
        decisions.get(instance.id) ??
        this.askViewerGrant(moduleRef, instance, scope);

      decisions.set(instance.id, decision);

      return decision;
    };
  }

  private async askViewerGrant(
    moduleRef: ModuleRef,
    instance: ApprovalInstanceEntity,
    scope: WorkflowReadScope,
  ): Promise<boolean> {
    try {
      // A host may bind its own engine under the token, one that knows
      // nothing of viewer grants.
      const engine = moduleRef.get<Partial<WorkflowEngineService>>(
        BPM_WORKFLOW_ENGINE_SERVICE,
        { strict: false },
      );

      if (typeof engine.isApprovalInstanceOpenedByViewerGrant !== 'function') {
        return false;
      }

      return await engine.isApprovalInstanceOpenedByViewerGrant(
        instance,
        scope,
      );
    } catch (error: unknown) {
      if (error instanceof UnknownElementException) {
        return false;
      }

      throw error;
    }
  }

  /**
   * Participation first. `openedByViewerGrant` is left out on a path that
   * writes (upload binding), where only participation counts.
   */
  private async assertAttachmentReadableByMember(
    attachment: AttachmentEntity,
    requestedByMemberId: string,
    openedByViewerGrant?: ViewerGrantCheck,
  ): Promise<void> {
    if (attachment.uploaderMemberId === requestedByMemberId) {
      return;
    }

    const instance = attachment.instanceId
      ? await this.approvalInstanceRepository.findOne({
          where: { id: attachment.instanceId },
        })
      : null;

    // The member who filed the instance on the applicant's behalf opens the
    // instance detail, so they must be able to open its files as well.
    if (
      instance &&
      (instance.initiatorMemberId === requestedByMemberId ||
        readDistinctSubmitterMemberId(instance) === requestedByMemberId)
    ) {
      return;
    }

    const task = attachment.taskId
      ? await this.taskRepository.findOne({ where: { id: attachment.taskId } })
      : null;

    if (task && isTaskDirectlyReadableByMember(task, requestedByMemberId)) {
      return;
    }

    // ADR 29 §2.4: a member who qualifies to supplement the case only through
    // a position they hold has no task on it, yet must be able to open it.
    if (
      instance &&
      this.supplementEligibility &&
      (await this.supplementEligibility.holdsSupplementPosition(
        instance,
        requestedByMemberId,
      ))
    ) {
      return;
    }

    const relatedTaskIds = attachment.taskId
      ? [attachment.taskId]
      : attachment.instanceId
        ? (
            await this.taskRepository.find({
              where: { instanceId: attachment.instanceId },
            })
          ).map((candidateTask) => candidateTask.id)
        : [];

    if (
      relatedTaskIds.length > 0 &&
      (await this.isMemberRelatedToTaskCandidates(
        relatedTaskIds,
        requestedByMemberId,
      ))
    ) {
      return;
    }

    if (
      relatedTaskIds.length > 0 &&
      (await this.isMemberRelatedToTaskDecisions(
        relatedTaskIds,
        requestedByMemberId,
      ))
    ) {
      return;
    }

    if (
      relatedTaskIds.length > 0 &&
      (
        await this.taskRepository.find({
          where: { id: In(relatedTaskIds) },
        })
      ).some((candidateTask) =>
        isTaskDirectlyReadableByMember(candidateTask, requestedByMemberId),
      )
    ) {
      return;
    }

    if (
      instance &&
      openedByViewerGrant &&
      (await openedByViewerGrant(instance))
    ) {
      return;
    }

    throw new NotFoundException(`Attachment ${attachment.id} was not found`);
  }

  private async isMemberRelatedToTaskCandidates(
    taskIds: readonly string[],
    memberId: string,
  ): Promise<boolean> {
    const candidates = await this.taskCandidateRepository.find({
      where: { taskId: In([...taskIds]) },
    });

    return candidates.some(
      (candidate) =>
        candidate.memberId === memberId ||
        candidate.originalMemberId === memberId,
    );
  }

  private async isMemberRelatedToTaskDecisions(
    taskIds: readonly string[],
    memberId: string,
  ): Promise<boolean> {
    const decisions = await this.taskDecisionRepository.find({
      where: { taskId: In([...taskIds]) },
    });

    return decisions.some(
      (decision) => decision.decidedByMemberId === memberId,
    );
  }
}

function isTaskDirectlyReadableByMember(
  task: TaskEntity,
  memberId: string,
): boolean {
  return (
    task.assigneeMemberId === memberId ||
    task.originalAssigneeMemberId === memberId
  );
}

/**
 * Whether the source can no longer deliver a body: destroyed (the client hung
 * up), aborted, failed, or already read to its end by somebody else.
 */
function isUploadSourceUnusable(source: Readable): boolean {
  return (
    source.destroyed ||
    source.readableAborted ||
    source.readableEnded ||
    (source.errored ?? null) !== null
  );
}

/**
 * Watches the source of a streaming upload for the ways it stops short: the
 * meter going over a limit (the source is unpiped on the spot, before the next
 * chunk), an `aborted` request, and, through `stream.finished`, an error or a
 * close before the end. `finished` answers at once for a source that closed
 * after the last check, where a `close` listener added now would wait for an
 * event that has already gone by.
 */
function watchUploadSource(
  source: Readable,
  meter: AttachmentUploadMeter,
): UploadSourceWatch {
  let interrupt: (interruption: UploadInterruption) => void = (): void =>
    undefined;
  const promise = new Promise<UploadInterruption>((resolve): void => {
    interrupt = resolve;
  });
  const onOverflow = (overflow: AttachmentUploadOverflow): void => {
    source.unpipe(meter);
    interrupt({ kind: 'overflow', overflow });
  };
  const onAborted = (): void => interrupt({ kind: 'closed' });
  const stopWatching = finished(
    source,
    { readable: true, writable: false },
    (error): void => {
      // No error: the source ended, which the write finishing reports.
      if (error) {
        interrupt({ error, kind: 'source-error' });
      }
    },
  );

  meter.on('overflow', onOverflow);
  source.on('aborted', onAborted);

  return {
    dispose: (): void => {
      meter.off('overflow', onOverflow);
      source.off('aborted', onAborted);
      stopWatching();
      // Stays attached on purpose: an error the source raises after the upload
      // is settled would otherwise be an uncaught exception.
      source.on('error', ignoreStreamError);
    },
    promise,
  };
}

function ignoreStreamError(): void {
  // Nothing is waiting on this source any more.
}

function hashBuffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function buildStorageKey(id: string, filename: string): string {
  return `${id}/${sanitizeFilename(filename)}`;
}

function sanitizeFilename(filename: string): string {
  const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  return sanitized || 'attachment.bin';
}

function normalizeOptionalText(
  value: string | null | undefined,
): string | null {
  const trimmedValue = value?.trim();

  return trimmedValue ? trimmedValue : null;
}

function readSubmittedFileUploadFieldKeys(
  schema: FormDefinitionSchema,
  formData: Readonly<Record<string, unknown>>,
  scope?: ReadonlySet<string>,
): readonly string[] {
  return schema.fields
    .filter(
      (field): boolean =>
        field.type === 'file_upload' &&
        (scope === undefined || scope.has(field.fieldKey)) &&
        Object.prototype.hasOwnProperty.call(formData, field.fieldKey),
    )
    .map((field): string => field.fieldKey);
}

interface FormAttachmentRef {
  readonly id: string;
  readonly path: string;
}

function readFileUploadAttachmentRefs(
  schema: FormDefinitionSchema,
  formData: Readonly<Record<string, unknown>>,
  scope?: ReadonlySet<string>,
): readonly FormAttachmentRef[] {
  return readSubmittedFileUploadFieldKeys(schema, formData, scope).flatMap(
    (fieldKey): readonly FormAttachmentRef[] =>
      readFileUploadValueIds(formData[fieldKey]).map(
        (id): FormAttachmentRef => ({ id, path: `form.${fieldKey}` }),
      ),
  );
}

function signAttachmentToken(
  payload: AttachmentTokenPayload,
  signedUrlSecret: string,
): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const signature = createHmac('sha256', signedUrlSecret)
    .update(body)
    .digest('base64url');

  return `${body}.${signature}`;
}

function verifyAttachmentToken(
  token: string,
  signedUrlSecret: string,
): AttachmentTokenPayload {
  // A missing `?token=` is the same failure as a wrong one — answering it
  // differently would say whether the attachment exists. Without this guard the
  // `split` below throws a raw TypeError, which the global filter reports as a
  // 500 carrying the implementation detail.
  if (typeof token !== 'string' || !token) {
    throw new NotFoundException('Attachment token is invalid');
  }

  const [body, signature] = token.split('.');
  const expectedSignature = createHmac('sha256', signedUrlSecret)
    .update(body ?? '')
    .digest('base64url');

  if (!body || !signature || signature !== expectedSignature) {
    throw new NotFoundException('Attachment token is invalid');
  }

  const payload = JSON.parse(
    Buffer.from(body, 'base64url').toString('utf8'),
  ) as unknown;

  if (!isAttachmentTokenPayload(payload)) {
    throw new NotFoundException('Attachment token is invalid');
  }

  return payload;
}

function isAttachmentTokenPayload(
  value: unknown,
): value is AttachmentTokenPayload {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.expiresAt === 'number' &&
    (value.disposition === 'attachment' || value.disposition === 'inline')
  );
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}
