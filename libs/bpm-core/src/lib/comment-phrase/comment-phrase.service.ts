import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  COMMENT_PHRASE_MAX_COUNT,
  COMMENT_PHRASE_MAX_LENGTH,
} from '@rytass/bpm-core-shared/status';
import {
  BPM_ROOT_OPTIONS,
  type BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import { CommentPhraseEntity } from './comment-phrase.entity';

@Injectable()
export class CommentPhraseService {
  constructor(
    @InjectRepository(CommentPhraseEntity)
    private readonly phraseRepository: Repository<CommentPhraseEntity>,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    private readonly rootOptions?: BPMRootRuntimeOptions | null,
  ) {}

  /** See `BPMRootRuntimeOptions.commentPhrasesEnabled`. */
  get enabled(): boolean {
    return this.rootOptions?.commentPhrasesEnabled === true;
  }

  /** The member's own phrases, oldest first, so their order never jumps. */
  async listPhrases(memberId: string): Promise<readonly CommentPhraseEntity[]> {
    this.assertEnabled();

    return this.phraseRepository.find({
      order: { createdAt: 'ASC', id: 'ASC' },
      where: { memberId },
    });
  }

  /**
   * Keeps a phrase and returns it. A phrase the member already has is returned
   * as it is, also when two tabs save it at once (the unique constraint
   * decides, not the read before it).
   */
  async addPhrase(
    memberId: string,
    rawPhrase: string,
  ): Promise<CommentPhraseEntity> {
    this.assertEnabled();

    const phrase = rawPhrase.trim();

    if (!phrase) {
      throw new BadRequestException('常用意見不能是空白');
    }

    if ([...phrase].length > COMMENT_PHRASE_MAX_LENGTH) {
      throw new BadRequestException(
        `常用意見最多 ${COMMENT_PHRASE_MAX_LENGTH} 字`,
      );
    }

    const phrases = await this.listPhrases(memberId);
    const kept = phrases.find((item) => item.phrase === phrase);

    if (kept) {
      return kept;
    }

    if (phrases.length >= COMMENT_PHRASE_MAX_COUNT) {
      throw new BadRequestException(
        `常用意見最多存 ${COMMENT_PHRASE_MAX_COUNT} 句，請先刪除不用的`,
      );
    }

    await this.phraseRepository
      .createQueryBuilder()
      .insert()
      .values({ memberId, phrase })
      .orIgnore()
      .execute();

    return this.phraseRepository.findOneByOrFail({ memberId, phrase });
  }

  /** `false` when the member has no such phrase, someone else's included. */
  async deletePhrase(memberId: string, id: string): Promise<boolean> {
    this.assertEnabled();

    const result = await this.phraseRepository.delete({ id, memberId });

    return (result.affected ?? 0) > 0;
  }

  private assertEnabled(): void {
    if (!this.enabled) {
      throw new ForbiddenException('這個系統未開放常用意見');
    }
  }
}
