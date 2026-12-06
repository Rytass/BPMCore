import { createHash, createHmac, randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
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
import { AttachmentSourceEnum } from './attachment.enums';
import { SupplementInstanceAttachmentInput } from './dto/supplement-instance-attachment.input';
import { UploadAttachmentInput } from './dto/upload-attachment.input';
import { readFileUploadValueIds } from './file-upload-value-ids';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AttachmentDisposition = 'attachment' | 'inline';

interface AttachmentTokenPayload {
  readonly disposition: AttachmentDisposition;
  readonly expiresAt: number;
  readonly id: string;
}

@Injectable()
export class AttachmentService {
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
    const instance = await this.approvalInstanceRepository.findOne({
      where: { id: input.instanceId },
    });

    if (!instance) {
      throw new NotFoundException(
        `Approval instance ${input.instanceId} was not found`,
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

    const stored = await this.storeUploadedFile(input);

    try {
      return await this.attachmentRepository.manager.transaction(
        async (manager): Promise<AttachmentEntity> => {
          const attachmentRepository = manager.getRepository(AttachmentEntity);
          const attachment = await attachmentRepository.save(
            attachmentRepository.create({
              ...stored,
              formFieldPath: null,
              instanceId: instance.id,
              note: normalizeOptionalText(input.note),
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
    } catch (error: unknown) {
      // No row refers to the stored file once the transaction is rolled back.
      // A failed clean-up must not hide the error that caused it.
      try {
        await this.storage.remove(stored.storageKey);
      } catch {
        // Left for the storage's own housekeeping.
      }

      throw error;
    }
  }

  /**
   * An upload may name the case and the task it is for, but only someone the
   * case already relates to may put a file into it: without this anyone who
   * knows a case id could add a file every reader of the case would then see.
   * The task must belong to the case it is uploaded for.
   */
  private async assertUploadBindingAllowed(
    input: UploadAttachmentInput,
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
  ): Promise<
    Pick<
      AttachmentEntity,
      | 'checksumSha256'
      | 'filename'
      | 'id'
      | 'mimeType'
      | 'sizeBytes'
      | 'storageKey'
      | 'storageProvider'
    >
  > {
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

  async listAttachments({
    formFieldPath = null,
    instanceId,
    requestedByMemberId = null,
    taskId = null,
  }: {
    readonly formFieldPath?: string | null;
    readonly instanceId: string;
    readonly requestedByMemberId?: string | null;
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

    const readableAttachments = await Promise.all(
      attachments.map(async (attachment): Promise<AttachmentEntity | null> => {
        try {
          await this.assertAttachmentReadableByMember(
            attachment,
            requestedByMemberId,
          );

          return attachment;
        } catch {
          return null;
        }
      }),
    );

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
  }: {
    readonly disposition: AttachmentDisposition;
    readonly id: string;
    /**
     * Origin the request came in on; builds the URL when no public base URL
     * is configured. Without either, the URL is root-relative.
     */
    readonly requestOrigin?: string | null;
    readonly requestedByMemberId: string;
  }): Promise<string> {
    const attachment = await this.readAttachmentOrThrow(id);

    await this.assertAttachmentReadableByMember(
      attachment,
      requestedByMemberId,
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

  private async assertAttachmentReadableByMember(
    attachment: AttachmentEntity,
    requestedByMemberId: string,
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
