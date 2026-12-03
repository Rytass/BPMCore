import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { BPMAiConversationEntity } from './ai-conversation.entity';
import {
  BPM_AI_CONVERSATION_MAX_MESSAGES_BYTES,
  BPMAiConversationService,
} from './ai-conversation.service';

const createConversation = (
  overrides: Partial<BPMAiConversationEntity> = {},
): BPMAiConversationEntity =>
  Object.assign(new BPMAiConversationEntity(), {
    changeCount: 0,
    id: 'conversation-1',
    memberId: 'member-1',
    messagesJson: '[]',
    templateId: 'template-1',
    title: 'draft',
    ...overrides,
  });

const createHarness = (
  options: { readonly templateExists?: boolean } = {},
): {
  readonly service: BPMAiConversationService;
  readonly findOne: jest.Mock;
  readonly save: jest.Mock;
  readonly remove: jest.Mock;
  readonly andWhere: jest.Mock;
  readonly where: jest.Mock;
} => {
  const findOne = jest.fn();
  const save = jest.fn((value: unknown) => Promise.resolve(value));
  const remove = jest.fn(() => Promise.resolve());
  const andWhere = jest.fn();
  const where = jest.fn();
  const builder = {
    andWhere,
    getMany: jest.fn(() => Promise.resolve([])),
    orderBy: jest.fn(),
    select: jest.fn(),
    where,
  };

  builder.andWhere.mockReturnValue(builder);
  builder.orderBy.mockReturnValue(builder);
  builder.select.mockReturnValue(builder);
  builder.where.mockReturnValue(builder);

  const conversationRepository = {
    create: jest.fn((value: object) => ({ ...value })),
    createQueryBuilder: jest.fn(() => builder),
    delete: remove,
    findOne,
    save,
  } as unknown as Repository<BPMAiConversationEntity>;
  const templateRepository = {
    findOne: jest.fn(() =>
      Promise.resolve(options.templateExists === false ? null : { id: 't' }),
    ),
  } as unknown as Repository<ApprovalTemplateEntity>;

  return {
    andWhere,
    findOne,
    remove,
    save,
    service: new BPMAiConversationService(
      conversationRepository,
      templateRepository,
    ),
    where,
  };
};

describe('BPMAiConversationService', (): void => {
  it('creates a conversation owned by the caller', async (): Promise<void> => {
    const { service, save } = createHarness();

    await service.save({
      changeCount: 2,
      memberId: 'member-1',
      messagesJson: '[{"id":"a"}]',
      templateId: 'template-1',
      title: '  hello  ',
    });

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        changeCount: 2,
        memberId: 'member-1',
        templateId: 'template-1',
        title: 'hello',
      }),
    );
  });

  it('rejects a create for a missing template', async (): Promise<void> => {
    const { service } = createHarness({ templateExists: false });

    await expect(
      service.save({
        changeCount: 0,
        memberId: 'member-1',
        messagesJson: '[]',
        templateId: 'missing',
        title: 'x',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects messagesJson that is not JSON or exceeds 2 MiB', async (): Promise<void> => {
    const { service } = createHarness();
    const base = {
      changeCount: 0,
      memberId: 'member-1',
      templateId: 'template-1',
      title: 'x',
    };

    await expect(
      service.save({ ...base, messagesJson: '{oops' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.save({
        ...base,
        messagesJson: JSON.stringify(
          'a'.repeat(BPM_AI_CONVERSATION_MAX_MESSAGES_BYTES),
        ),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates only a conversation the member owns for the same template', async (): Promise<void> => {
    const { service, findOne, save } = createHarness();

    findOne.mockResolvedValueOnce(createConversation());
    await service.save({
      changeCount: 3,
      id: 'conversation-1',
      memberId: 'member-1',
      messagesJson: '[1]',
      templateId: 'template-1',
      title: 'next',
    });

    expect(findOne).toHaveBeenCalledWith({
      where: { id: 'conversation-1', memberId: 'member-1' },
    });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ changeCount: 3, title: 'next' }),
    );

    findOne.mockResolvedValueOnce(null);
    await expect(
      service.save({
        changeCount: 0,
        id: 'conversation-2',
        memberId: 'member-1',
        messagesJson: '[]',
        templateId: 'template-1',
        title: 'x',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    findOne.mockResolvedValueOnce(createConversation());
    await expect(
      service.save({
        changeCount: 0,
        id: 'conversation-1',
        memberId: 'member-1',
        messagesJson: '[]',
        templateId: 'other-template',
        title: 'x',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('answers not found when renaming or deleting another member row', async (): Promise<void> => {
    const { service, findOne, remove } = createHarness();

    findOne.mockResolvedValue(null);

    await expect(
      service.rename({ id: 'c', memberId: 'member-2', title: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.delete({ id: 'c', memberId: 'member-2' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(remove).not.toHaveBeenCalled();
  });

  it('renames and deletes owned rows', async (): Promise<void> => {
    const { service, findOne, save, remove } = createHarness();

    findOne.mockResolvedValue(createConversation());

    await service.rename({
      id: 'conversation-1',
      memberId: 'member-1',
      title: ' new ',
    });
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'new' }),
    );
    await expect(
      service.delete({ id: 'conversation-1', memberId: 'member-1' }),
    ).resolves.toBe(true);
    expect(remove).toHaveBeenCalledWith({ id: 'conversation-1' });
  });

  it('scopes the list to the member and escapes the search pattern', async (): Promise<void> => {
    const { service, where, andWhere } = createHarness();

    await service.list({
      memberId: 'member-1',
      search: '50%_off',
      templateId: 'template-1',
    });

    expect(where).toHaveBeenCalledWith(
      'conversation.templateId = :templateId',
      { templateId: 'template-1' },
    );
    expect(andWhere).toHaveBeenCalledWith('conversation.memberId = :memberId', {
      memberId: 'member-1',
    });
    expect(andWhere).toHaveBeenCalledWith(expect.stringContaining('ILIKE'), {
      pattern: '%50\\%\\_off%',
    });
  });

  it('skips the search clause when the search is blank', async (): Promise<void> => {
    const { service, andWhere } = createHarness();

    await service.list({
      memberId: 'member-1',
      search: '  ',
      templateId: 'template-1',
    });

    expect(andWhere).toHaveBeenCalledTimes(1);
  });
});
