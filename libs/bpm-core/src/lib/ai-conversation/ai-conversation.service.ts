import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { BPMAiConversationEntity } from './ai-conversation.entity';

/** Upper bound for `messagesJson`, measured in UTF-8 bytes. */
export const BPM_AI_CONVERSATION_MAX_MESSAGES_BYTES = 2 * 1024 * 1024;

export const BPM_AI_CONVERSATION_MAX_TITLE_LENGTH = 200;

export interface SaveBPMAiConversationParams {
  readonly changeCount: number;
  readonly id?: string | null;
  readonly memberId: string;
  readonly messagesJson: string;
  readonly templateId: string;
  readonly title: string;
}

@Injectable()
export class BPMAiConversationService {
  constructor(
    @InjectRepository(BPMAiConversationEntity)
    private readonly conversationRepository: Repository<BPMAiConversationEntity>,
    @InjectRepository(ApprovalTemplateEntity)
    private readonly templateRepository: Repository<ApprovalTemplateEntity>,
  ) {}

  /** Newest first; the heavy `messagesJson` column is not selected. */
  async list(params: {
    readonly memberId: string;
    readonly search?: string | null;
    readonly templateId: string;
  }): Promise<readonly BPMAiConversationEntity[]> {
    const query = this.conversationRepository
      .createQueryBuilder('conversation')
      .select([
        'conversation.id',
        'conversation.templateId',
        'conversation.memberId',
        'conversation.title',
        'conversation.changeCount',
        'conversation.createdAt',
        'conversation.updatedAt',
      ])
      .where('conversation.templateId = :templateId', {
        templateId: params.templateId,
      })
      .andWhere('conversation.memberId = :memberId', {
        memberId: params.memberId,
      });
    const search = params.search?.trim();

    if (search) {
      query.andWhere(
        '(conversation.title ILIKE :pattern OR conversation.messagesJson ILIKE :pattern)',
        { pattern: `%${escapeLikePattern(search)}%` },
      );
    }

    return query.orderBy('conversation.updatedAt', 'DESC').getMany();
  }

  async read(params: {
    readonly id: string;
    readonly memberId: string;
  }): Promise<BPMAiConversationEntity | null> {
    return this.conversationRepository.findOne({
      where: { id: params.id, memberId: params.memberId },
    });
  }

  async save(
    params: SaveBPMAiConversationParams,
  ): Promise<BPMAiConversationEntity> {
    const title = normalizeTitle(params.title);

    assertValidMessagesJson(params.messagesJson);

    if (!Number.isInteger(params.changeCount) || params.changeCount < 0) {
      throw new BadRequestException(
        'changeCount must be a non-negative integer',
      );
    }

    if (params.id) {
      const existing = await this.requireOwned(params.id, params.memberId);

      if (existing.templateId !== params.templateId) {
        throw new NotFoundException(
          `AI conversation ${params.id} was not found`,
        );
      }

      return this.conversationRepository.save({
        ...existing,
        changeCount: params.changeCount,
        messagesJson: params.messagesJson,
        title,
      });
    }

    const template = await this.templateRepository.findOne({
      select: { id: true },
      where: { id: params.templateId },
    });

    if (!template) {
      throw new NotFoundException(
        `Approval template ${params.templateId} was not found`,
      );
    }

    return this.conversationRepository.save(
      this.conversationRepository.create({
        changeCount: params.changeCount,
        memberId: params.memberId,
        messagesJson: params.messagesJson,
        templateId: params.templateId,
        title,
      }),
    );
  }

  async rename(params: {
    readonly id: string;
    readonly memberId: string;
    readonly title: string;
  }): Promise<BPMAiConversationEntity> {
    const existing = await this.requireOwned(params.id, params.memberId);

    return this.conversationRepository.save({
      ...existing,
      title: normalizeTitle(params.title),
    });
  }

  async delete(params: {
    readonly id: string;
    readonly memberId: string;
  }): Promise<boolean> {
    const existing = await this.requireOwned(params.id, params.memberId);

    await this.conversationRepository.delete({ id: existing.id });

    return true;
  }

  private async requireOwned(
    id: string,
    memberId: string,
  ): Promise<BPMAiConversationEntity> {
    const existing = await this.read({ id, memberId });

    if (!existing) {
      throw new NotFoundException(`AI conversation ${id} was not found`);
    }

    return existing;
  }
}

const normalizeTitle = (title: string): string => {
  const trimmed = title.trim();

  if (!trimmed) {
    throw new BadRequestException('title must not be empty');
  }

  return trimmed.slice(0, BPM_AI_CONVERSATION_MAX_TITLE_LENGTH);
};

const assertValidMessagesJson = (messagesJson: string): void => {
  if (
    Buffer.byteLength(messagesJson, 'utf8') >
    BPM_AI_CONVERSATION_MAX_MESSAGES_BYTES
  ) {
    throw new BadRequestException('messagesJson exceeds the 2 MiB limit');
  }

  try {
    JSON.parse(messagesJson);
  } catch {
    throw new BadRequestException('messagesJson must be valid JSON');
  }
};

const escapeLikePattern = (value: string): string =>
  value.replace(/[\\%_]/g, (character): string => `\\${character}`);
