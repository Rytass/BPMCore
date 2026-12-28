import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { LAUNCH_FORM_DRAFT_MAX_LENGTH } from '@rytass/bpm-core-shared/status';
import { AttachmentEntity } from '../attachment/attachment.entity';
import {
  BPM_ROOT_OPTIONS,
  type BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { LaunchFormDraftEntity } from './launch-form-draft.entity';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class LaunchFormDraftService {
  constructor(
    @InjectRepository(LaunchFormDraftEntity)
    private readonly draftRepository: Repository<LaunchFormDraftEntity>,
    @InjectRepository(ApprovalTemplateVersionEntity)
    private readonly versionRepository: Repository<ApprovalTemplateVersionEntity>,
    @InjectRepository(AttachmentEntity)
    private readonly attachmentRepository: Repository<AttachmentEntity>,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    private readonly rootOptions?: BPMRootRuntimeOptions | null,
  ) {}

  /** See `BPMRootRuntimeOptions.launchFormDraftsEnabled`. */
  get enabled(): boolean {
    return this.rootOptions?.launchFormDraftsEnabled === true;
  }

  /** The member's own drafts, newest first; of one template when named. */
  async listDrafts(
    memberId: string,
    templateId: string | null = null,
  ): Promise<readonly LaunchFormDraftEntity[]> {
    this.assertEnabled();

    return this.draftRepository.find({
      order: { updatedAt: 'DESC' },
      where: { memberId, ...(templateId ? { templateId } : {}) },
    });
  }

  /**
   * Keeps the form as it is, in place of the member's earlier draft of the
   * template. Nothing is validated: a draft is by nature unfinished, and
   * submitting checks everything.
   */
  async saveDraft(input: {
    readonly formDataJson: string;
    readonly memberId: string;
    readonly templateId: string;
    readonly templateVersionId: string;
  }): Promise<LaunchFormDraftEntity> {
    this.assertEnabled();

    const { memberId, templateId, templateVersionId } = input;
    const formData = parseFormData(input.formDataJson);
    const version = await this.versionRepository.findOne({
      where: { id: templateVersionId, templateId },
    });

    if (!version) {
      throw new NotFoundException('找不到這份表單的範本版本，草稿沒有存');
    }

    await this.draftRepository
      .createQueryBuilder()
      .insert()
      .values({
        formData: formData as object,
        memberId,
        templateId,
        templateVersionId,
        updatedAt: new Date(),
      })
      .orUpdate(
        ['form_data', 'template_version_id', 'updated_at'],
        ['member_id', 'template_id'],
      )
      .execute();

    return this.draftRepository.findOneByOrFail({ memberId, templateId });
  }

  /**
   * The files the draft names that a submission can still take: uploaded by
   * the member and on no case yet. Any id-shaped value is looked up; only the
   * caller's own free uploads come back, so it reveals nothing else.
   */
  async listUsableAttachments(
    draft: LaunchFormDraftEntity,
  ): Promise<readonly AttachmentEntity[]> {
    const ids = [
      ...new Set(
        Object.values(draft.formData)
          .flat()
          .filter(
            (value): value is string =>
              typeof value === 'string' && UUID_PATTERN.test(value),
          ),
      ),
    ];

    return ids.length === 0
      ? []
      : this.attachmentRepository.find({
          where: {
            id: In(ids),
            instanceId: IsNull(),
            uploaderMemberId: draft.memberId,
          },
        });
  }

  /**
   * `false` when the member keeps no draft of the template. With `updatedAt`
   * only the draft last saved then is deleted: one saved since is another.
   */
  async deleteDraft(
    memberId: string,
    templateId: string,
    updatedAt: string | null = null,
  ): Promise<boolean> {
    this.assertEnabled();

    const savedAt = updatedAt === null ? null : new Date(updatedAt);

    if (savedAt && Number.isNaN(savedAt.getTime())) {
      throw new BadRequestException('updatedAt must be a date');
    }

    const result = await this.draftRepository.delete({
      memberId,
      templateId,
      ...(savedAt ? { updatedAt: savedAt } : {}),
    });

    return (result.affected ?? 0) > 0;
  }

  private assertEnabled(): void {
    if (!this.enabled) {
      throw new ForbiddenException('這個系統未開放表單草稿');
    }
  }
}

function parseFormData(json: string): Readonly<Record<string, unknown>> {
  if (json.length > LAUNCH_FORM_DRAFT_MAX_LENGTH) {
    throw new BadRequestException('填寫的內容太多，無法存成草稿');
  }

  try {
    const value: unknown = JSON.parse(json);

    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Readonly<Record<string, unknown>>;
    }
  } catch {
    // Reported below, the same as a value that is not an object.
  }

  throw new BadRequestException('formDataJson must be a JSON object');
}
