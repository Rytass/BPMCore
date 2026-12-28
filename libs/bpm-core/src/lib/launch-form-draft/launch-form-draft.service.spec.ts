import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { LAUNCH_FORM_DRAFT_MAX_LENGTH } from '@rytass/bpm-core-shared/status';
import { IsNull, Repository } from 'typeorm';
import { AttachmentEntity } from '../attachment/attachment.entity';
import type { BPMRootRuntimeOptions } from '../bpm/bpm-root-options';
import { ApprovalTemplateVersionEntity } from '../template/approval-template-version.entity';
import { LaunchFormDraftEntity } from './launch-form-draft.entity';
import { LaunchFormDraftService } from './launch-form-draft.service';

const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '22222222-2222-4222-8222-222222222222';
const FILE_ID = '33333333-3333-4333-8333-333333333333';

interface Harness {
  readonly deleteRow: jest.Mock;
  readonly find: jest.Mock;
  readonly findAttachments: jest.Mock;
  readonly findVersion: jest.Mock;
  readonly orUpdate: jest.Mock;
  readonly service: LaunchFormDraftService;
  readonly values: jest.Mock;
}

const createHarness = (
  options: BPMRootRuntimeOptions | null = { launchFormDraftsEnabled: true },
): Harness => {
  const values = jest.fn();
  const orUpdate = jest.fn();
  const builder = {
    execute: jest.fn(() => Promise.resolve()),
    insert: jest.fn(),
    orUpdate,
    values,
  };

  builder.insert.mockReturnValue(builder);
  values.mockReturnValue(builder);
  orUpdate.mockReturnValue(builder);

  const deleteRow = jest.fn(() => Promise.resolve({ affected: 0 }));
  const find = jest.fn(() => Promise.resolve([]));
  const findAttachments = jest.fn(() => Promise.resolve([]));
  const findVersion = jest.fn(() => Promise.resolve({ id: VERSION_ID }));

  return {
    deleteRow,
    find,
    findAttachments,
    findVersion,
    orUpdate,
    service: new LaunchFormDraftService(
      {
        createQueryBuilder: jest.fn(() => builder),
        delete: deleteRow,
        find,
        findOneByOrFail: jest.fn(() =>
          Promise.resolve(new LaunchFormDraftEntity()),
        ),
      } as unknown as Repository<LaunchFormDraftEntity>,
      {
        findOne: findVersion,
      } as unknown as Repository<ApprovalTemplateVersionEntity>,
      { find: findAttachments } as unknown as Repository<AttachmentEntity>,
      options,
    ),
    values,
  };
};

const input = {
  formDataJson: '{"reason":"搬遷"}',
  memberId: 'member-001',
  templateId: TEMPLATE_ID,
  templateVersionId: VERSION_ID,
};

describe('LaunchFormDraftService', () => {
  it.each([
    ['no host options', null],
    ['the option unset', {}],
    ['the option off', { launchFormDraftsEnabled: false }],
  ])('refuses every read and write with %s', async (_, options) => {
    const { deleteRow, find, findVersion, service, values } =
      createHarness(options);

    expect(service.enabled).toBe(false);
    await expect(service.listDrafts('member-001')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.saveDraft(input)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.deleteDraft('member-001', TEMPLATE_ID),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(find).not.toHaveBeenCalled();
    expect(findVersion).not.toHaveBeenCalled();
    expect(values).not.toHaveBeenCalled();
    expect(deleteRow).not.toHaveBeenCalled();
  });

  it('keeps one draft per member and template, unchecked', async () => {
    const { orUpdate, service, values } = createHarness();

    await service.saveDraft(input);

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        formData: { reason: '搬遷' },
        memberId: 'member-001',
        templateId: TEMPLATE_ID,
        templateVersionId: VERSION_ID,
      }),
    );
    expect(orUpdate).toHaveBeenCalledWith(
      ['form_data', 'template_version_id', 'updated_at'],
      ['member_id', 'template_id'],
    );
  });

  it('refuses a version of another template', async () => {
    const { findVersion, service, values } = createHarness();

    findVersion.mockResolvedValue(null as never);

    await expect(service.saveDraft(input)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findVersion).toHaveBeenCalledWith({
      where: { id: VERSION_ID, templateId: TEMPLATE_ID },
    });
    expect(values).not.toHaveBeenCalled();
  });

  it.each([
    ['broken JSON', '{'],
    ['a list', '[]'],
    ['null', 'null'],
    ['too much', `{"a":"${'x'.repeat(LAUNCH_FORM_DRAFT_MAX_LENGTH)}"}`],
  ])('refuses %s', async (_, formDataJson) => {
    const { service, values } = createHarness();

    await expect(
      service.saveDraft({ ...input, formDataJson }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(values).not.toHaveBeenCalled();
  });

  it("reads and deletes only the member's own", async () => {
    const { deleteRow, find, service } = createHarness();

    await service.listDrafts('member-001', TEMPLATE_ID);
    await service.listDrafts('member-001');
    await expect(service.deleteDraft('member-001', TEMPLATE_ID)).resolves.toBe(
      false,
    );

    expect(find.mock.calls.map(([options]) => options.where)).toEqual([
      { memberId: 'member-001', templateId: TEMPLATE_ID },
      { memberId: 'member-001' },
    ]);
    expect(deleteRow).toHaveBeenCalledWith({
      memberId: 'member-001',
      templateId: TEMPLATE_ID,
    });
  });

  it('deletes only the draft last saved when the caller says so', async () => {
    const { deleteRow, service } = createHarness();

    await service.deleteDraft(
      'member-001',
      TEMPLATE_ID,
      '2026-01-05T01:00:00.123Z',
    );

    expect(deleteRow).toHaveBeenCalledWith({
      memberId: 'member-001',
      templateId: TEMPLATE_ID,
      updatedAt: new Date('2026-01-05T01:00:00.123Z'),
    });
    await expect(
      service.deleteDraft('member-001', TEMPLATE_ID, 'yesterday'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(deleteRow).toHaveBeenCalledTimes(1);
  });

  it('offers only files the member uploaded that are on no case', async () => {
    const { findAttachments, service } = createHarness();
    const draft = Object.assign(new LaunchFormDraftEntity(), {
      formData: { files: [FILE_ID], items: [{ name: 'x' }], reason: '搬遷' },
      memberId: 'member-001',
    });

    await service.listUsableAttachments(draft);

    expect(findAttachments).toHaveBeenCalledTimes(1);
    expect(findAttachments).toHaveBeenCalledWith({
      where: expect.objectContaining({
        instanceId: IsNull(),
        uploaderMemberId: 'member-001',
      }),
    });

    await service.listUsableAttachments(
      Object.assign(new LaunchFormDraftEntity(), {
        formData: { reason: '搬遷' },
        memberId: 'member-001',
      }),
    );

    expect(findAttachments).toHaveBeenCalledTimes(1);
  });
});
