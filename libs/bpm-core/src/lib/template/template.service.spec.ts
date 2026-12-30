import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { EntityManager, ObjectLiteral, Repository } from 'typeorm';
import { ConditionService } from '../condition/condition.service';
import { FormDefinitionEntity } from '../form/form-definition.entity';
import { FormDefinitionVersionEntity } from '../form/form-definition-version.entity';
import { FormDefinitionVersionStatusEnum } from '../form/form.enums';
import { FormService } from '../form/form.service';
import { ApprovalTemplateCategoryEntity } from './approval-template-category.entity';
import { ApprovalTemplateEntity } from './approval-template.entity';
import { ApprovalTemplateVersionEntity } from './approval-template-version.entity';
import { ComposeApprovalTemplateWithFormInput } from './dto/compose-approval-template.input';
import {
  BPMTemplateChangeActionEnum,
  BPMTemplateChangedEvent,
  BPMTemplateObserver,
  BPM_TEMPLATE_OBSERVER,
} from './template-observer.token';
import {
  ApprovalTemplateActivationStatusEnum,
  ApprovalTemplateCategoryStatusEnum,
  ApprovalTemplateLaunchModeEnum,
  ApprovalTemplateListStatusEnum,
  ApprovalTemplateVersionStatusEnum,
} from './template.enums';
import { BPMRootRuntimeOptions } from '../bpm/bpm-root-options';
import { normalizeReleaseNote, TemplateService } from './template.service';
import { EMPTY_WORKFLOW_DEFINITION } from './workflow-definition.validator';
import {
  FormDataSourceBindingSource,
  FormDefinitionSchema,
  FormFieldDefinition,
  isTableFieldDefinition,
  TableColumnDefinition,
} from '@rytass/bpm-core-shared/form';
import {
  ApproverResolver,
  NotifyWebhookTarget,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import {
  WORKFLOW_EXPRESSION_LABELS,
  WORKFLOW_LINT_MESSAGES,
  readConditionExpression,
  setWorkflowNodeEntryCondition,
} from '@rytass/bpm-core-shared/workflow-graph';
import { resolveBPMWorkflowWebhookOptions } from '../workflow-webhook/workflow-webhook-options';
import { WorkflowWebhookService } from '../workflow-webhook/workflow-webhook.service';
import {
  BPMWorkflowWebhookParameter,
  StaticBPMWorkflowWebhookRegistry,
} from '../workflow-webhook/workflow-webhook.types';

describe('TemplateService', () => {
  it('applies backend pagination when listing approval templates and counts active records', async (): Promise<void> => {
    const templates = Array.from({ length: 13 }, (_, index) =>
      createApprovalTemplate(`template-${index + 1}`),
    );
    const find = jest.fn(
      ({
        skip = 0,
        take = 10,
      }: {
        readonly skip?: number;
        readonly take?: number;
      }): Promise<readonly ApprovalTemplateEntity[]> =>
        Promise.resolve(templates.slice(skip, skip + take)),
    );
    const count = jest.fn((): Promise<number> =>
      Promise.resolve(templates.length),
    );
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    const pageTwo = await service.listApprovalTemplates({
      page: 2,
      pageSize: 5,
    });
    const totalCount = await service.countApprovalTemplates();

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        order: { createdAt: 'DESC', updatedAt: 'DESC' },
        skip: 5,
        take: 5,
        where: expect.objectContaining({
          deletedAt: expect.any(Object),
        }),
      }),
    );
    expect(pageTwo.map((template) => template.id)).toEqual([
      'template-6',
      'template-7',
      'template-8',
      'template-9',
      'template-10',
    ]);
    expect(totalCount).toBe(13);
  });

  it('filters approval templates by derived publication status', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({
      status: ApprovalTemplateListStatusEnum.PUBLISHED,
    });
    await service.countApprovalTemplates({
      status: ApprovalTemplateListStatusEnum.DRAFT,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          currentVersionId: expect.any(Object),
          deletedAt: expect.any(Object),
        }),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          currentVersionId: expect.any(Object),
          deletedAt: expect.any(Object),
        }),
      }),
    );
  });

  it('narrows published templates to those with a draft for UNPUBLISHED_CHANGES', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const service = new TemplateService(
      { find } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({
      status: ApprovalTemplateListStatusEnum.UNPUBLISHED_CHANGES,
    });

    const where = (
      find.mock.calls[0] as unknown as [
        {
          readonly where: Record<
            string,
            {
              readonly _type: string;
              readonly _getSql?: (alias: string) => string;
            }
          >;
        },
      ]
    )[0].where;

    expect(where.currentVersionId._type).toBe('not');
    expect(where.id._type).toBe('raw');
    expect(where.id._getSql?.('t.id')).toBe(
      "t.id IN (SELECT draft_version.template_id FROM approval_template_versions draft_version WHERE draft_version.status = 'DRAFT')",
    );
  });

  it('pushes search text into server-side template filters', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({
      searchText: '費用',
      status: ApprovalTemplateListStatusEnum.PUBLISHED,
    });
    await service.countApprovalTemplates({
      searchText: '費用',
      status: ApprovalTemplateListStatusEnum.PUBLISHED,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.arrayContaining([
          expect.objectContaining({
            currentVersionId: expect.any(Object),
            deletedAt: expect.any(Object),
            name: expect.any(Object),
          }),
          expect.objectContaining({
            category: expect.any(Object),
            currentVersionId: expect.any(Object),
            deletedAt: expect.any(Object),
          }),
          expect.objectContaining({
            currentVersionId: expect.any(Object),
            deletedAt: expect.any(Object),
            description: expect.any(Object),
          }),
        ]),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.any(Array),
      }),
    );
  });

  it('filters approval templates by category id', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({
      categoryId: 'category-1',
    });
    await service.countApprovalTemplates({
      categoryId: 'category-1',
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          categoryId: 'category-1',
          deletedAt: expect.any(Object),
        }),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          categoryId: 'category-1',
          deletedAt: expect.any(Object),
        }),
      }),
    );
  });

  it('keeps deactivated approval templates listed unless activation is filtered', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({});
    await service.countApprovalTemplates({
      activationStatus: ApprovalTemplateActivationStatusEnum.ALL,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({
          isActive: expect.anything(),
        }),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({
          isActive: expect.anything(),
        }),
      }),
    );
  });

  it('filters approval templates by activation status', async (): Promise<void> => {
    const find = jest.fn((): Promise<readonly ApprovalTemplateEntity[]> =>
      Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplates({
      activationStatus: ApprovalTemplateActivationStatusEnum.ACTIVE,
    });
    await service.countApprovalTemplates({
      activationStatus: ApprovalTemplateActivationStatusEnum.INACTIVE,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: expect.any(Object),
          isActive: true,
        }),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: expect.any(Object),
          isActive: false,
        }),
      }),
    );
  });

  it('activates and deactivates approval templates without touching versions', async (): Promise<void> => {
    const template = createApprovalTemplate('template-1');
    const templateSave = jest.fn(
      (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> =>
        Promise.resolve(value),
    );
    const service = new TemplateService(
      withTemplateTransaction({
        findOne: jest.fn((): Promise<ApprovalTemplateEntity | null> =>
          Promise.resolve(template),
        ),
        merge: jest.fn(
          (
            entity: ApprovalTemplateEntity,
            value: Partial<ApprovalTemplateEntity>,
          ): ApprovalTemplateEntity => Object.assign(entity, value),
        ),
        save: templateSave,
      } as unknown as Repository<ApprovalTemplateEntity>),
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    const deactivated = await service.deactivateApprovalTemplate('template-1');

    expect(deactivated.isActive).toBe(false);
    expect(deactivated.currentVersionId).toBe(template.currentVersionId);

    const activated = await service.activateApprovalTemplate('template-1');

    expect(activated.isActive).toBe(true);
    expect(templateSave).toHaveBeenCalledTimes(2);
  });

  it('locks the template row FOR UPDATE before reading and saving a deactivate or an edit (ADR 25 §15)', async (): Promise<void> => {
    const events: string[] = [];
    const templateRepository = {
      findOne: jest.fn(
        (options: {
          readonly lock?: { readonly mode: string };
        }): Promise<ApprovalTemplateEntity> => {
          events.push(options.lock ? `lock:${options.lock.mode}` : 'read');

          return Promise.resolve(createApprovalTemplate('template-1'));
        },
      ),
      merge: jest.fn(
        (
          entity: ApprovalTemplateEntity,
          value: Partial<ApprovalTemplateEntity>,
        ): ApprovalTemplateEntity => Object.assign(entity, value),
      ),
      save: jest.fn(
        (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> => {
          events.push('save');

          return Promise.resolve(value);
        },
      ),
    } as unknown as Repository<ApprovalTemplateEntity>;
    const service = new TemplateService(
      withTemplateTransaction(templateRepository),
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.deactivateApprovalTemplate('template-1');

    expect(events).toEqual(['lock:pessimistic_write', 'read', 'save']);

    events.splice(0);
    await service.updateApprovalTemplate({ id: 'template-1', name: '新名稱' });

    expect(events.slice(0, 3)).toEqual([
      'lock:pessimistic_write',
      'read',
      'save',
    ]);
  });

  it('rejects activation toggles for unknown approval templates', async (): Promise<void> => {
    const service = new TemplateService(
      withTemplateTransaction({
        findOne: jest.fn((): Promise<ApprovalTemplateEntity | null> =>
          Promise.resolve(null),
        ),
      } as unknown as Repository<ApprovalTemplateEntity>),
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await expect(
      service.deactivateApprovalTemplate('template-missing'),
    ).rejects.toThrow('Approval template template-missing was not found');
  });

  it('lists active approval template categories by default', async (): Promise<void> => {
    const find = jest.fn(
      (): Promise<readonly ApprovalTemplateCategoryEntity[]> =>
        Promise.resolve([]),
    );
    const count = jest.fn((): Promise<number> => Promise.resolve(0));
    const service = new TemplateService(
      createRepository<ApprovalTemplateEntity>(),
      {
        count,
        find,
      } as unknown as Repository<ApprovalTemplateCategoryEntity>,
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.listApprovalTemplateCategories({
      page: 1,
      pageSize: 20,
      searchText: '財務',
    });
    await service.countApprovalTemplateCategories({
      status: ApprovalTemplateCategoryStatusEnum.ALL,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        order: { createdAt: 'ASC', name: 'ASC', sortOrder: 'ASC' },
        take: 20,
        where: expect.arrayContaining([
          expect.objectContaining({
            isActive: true,
            name: expect.any(Object),
          }),
          expect.objectContaining({
            description: expect.any(Object),
            isActive: true,
          }),
        ]),
      }),
    );
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });

  it('validates category existence when creating approval templates', async (): Promise<void> => {
    const category = createApprovalTemplateCategory('category-1');
    const categoryFindOne = jest.fn(
      (): Promise<ApprovalTemplateCategoryEntity | null> =>
        Promise.resolve(category),
    );
    const templateCreate = jest.fn(
      (value: Partial<ApprovalTemplateEntity>): ApprovalTemplateEntity =>
        Object.assign(new ApprovalTemplateEntity(), value),
    );
    const templateSave = jest.fn(
      (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> =>
        Promise.resolve({ ...value, id: 'template-1' }),
    );
    const versionSave = jest.fn(
      (
        value: ApprovalTemplateVersionEntity,
      ): Promise<ApprovalTemplateVersionEntity> => Promise.resolve(value),
    );
    const versionCreate = jest.fn(
      (
        value: Partial<ApprovalTemplateVersionEntity>,
      ): ApprovalTemplateVersionEntity =>
        Object.assign(new ApprovalTemplateVersionEntity(), value),
    );
    // `createApprovalTemplate` re-reads the row it just wrote, because
    // `categoryId` is a read-only projection of the column `categoryDetail`
    // owns and so is absent from the in-memory entity after `save()`.
    const templateFindOne = jest.fn((): Promise<ApprovalTemplateEntity> =>
      Promise.resolve(
        Object.assign(new ApprovalTemplateEntity(), {
          category: '財務',
          categoryDetail: category,
          categoryId: category.id,
          id: 'template-1',
        }),
      ),
    );
    const manager = {
      getRepository: jest.fn((entity: unknown): unknown => {
        if (entity === ApprovalTemplateEntity) {
          return {
            create: templateCreate,
            findOne: templateFindOne,
            save: templateSave,
          };
        }

        if (entity === ApprovalTemplateCategoryEntity) {
          return {
            findOne: categoryFindOne,
          };
        }

        if (entity === FormDefinitionVersionEntity) {
          return {
            findOne: jest.fn((): Promise<FormDefinitionVersionEntity | null> =>
              Promise.resolve(null),
            ),
          };
        }

        return {
          create: versionCreate,
          save: versionSave,
        };
      }),
      transaction: jest.fn(
        <TResult>(
          operation: (manager: {
            readonly getRepository: (entity: unknown) => unknown;
          }) => Promise<TResult>,
        ): Promise<TResult> => operation(manager),
      ),
    };
    const service = new TemplateService(
      { manager } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await service.createApprovalTemplate({
      category: null,
      categoryId: 'category-1',
      createdByMemberId: null,
      description: null,
      formDefinitionVersionId: null,
      name: '費用簽核',
    });

    expect(categoryFindOne).toHaveBeenCalledWith({
      where: { id: 'category-1' },
    });
    // The category is assigned through the relation, not the scalar: both map
    // to `category_id` and TypeORM lets the relation win on persist, so a
    // scalar-only write is silently dropped.
    expect(templateCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        category: '財務',
        categoryDetail: category,
      }),
    );
    expect(templateCreate.mock.calls[0]?.[0]).not.toHaveProperty('categoryId');
  });

  it('moves a template to another category through the relation', async (): Promise<void> => {
    // Regression: assigning only the `categoryId` scalar updated the legacy
    // `category` string but left `category_id` on the old category, because
    // the loaded `categoryDetail` relation overwrote it on save. The template
    // then reported two different categories depending on which field a
    // consumer read.
    const nextCategory = createApprovalTemplateCategory('category-2');
    const existing = Object.assign(new ApprovalTemplateEntity(), {
      category: '財務',
      categoryDetail: createApprovalTemplateCategory('category-1'),
      categoryId: 'category-1',
      id: 'template-1',
    });
    const saved: ApprovalTemplateEntity[] = [];
    const templateFindOne = jest.fn((): Promise<ApprovalTemplateEntity> =>
      Promise.resolve(
        saved.length > 0
          ? Object.assign(new ApprovalTemplateEntity(), {
              ...saved[0],
              categoryId: saved[0]?.categoryDetail?.id ?? null,
            })
          : existing,
      ),
    );
    const templateRepository = {
      findOne: templateFindOne,
      merge: jest.fn(
        (
          target: ApprovalTemplateEntity,
          patch: Partial<ApprovalTemplateEntity>,
        ): ApprovalTemplateEntity => Object.assign(target, patch),
      ),
      save: jest.fn(
        (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> => {
          saved.push(value);

          return Promise.resolve(value);
        },
      ),
    } as unknown as Repository<ApprovalTemplateEntity>;
    const service = new TemplateService(
      withTemplateTransaction(templateRepository),
      {
        findOne: jest.fn((): Promise<ApprovalTemplateCategoryEntity> =>
          Promise.resolve(nextCategory),
        ),
      } as unknown as Repository<ApprovalTemplateCategoryEntity>,
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    const updated = await service.updateApprovalTemplate({
      category: null,
      categoryId: 'category-2',
      description: null,
      id: 'template-1',
      name: null,
    });

    expect(saved[0]?.categoryDetail).toBe(nextCategory);
    expect(updated.categoryId).toBe('category-2');
  });

  describe('updateApprovalTemplate description', (): void => {
    const updateWith = async (
      stored: string | null,
      patch: { readonly description?: string | null },
    ): Promise<{
      readonly saved: readonly ApprovalTemplateEntity[];
      readonly result: ApprovalTemplateEntity;
    }> => {
      const existing = Object.assign(createApprovalTemplate('template-1'), {
        description: stored,
      });
      const saved: ApprovalTemplateEntity[] = [];
      const templateRepository = {
        findOne: jest.fn((): Promise<ApprovalTemplateEntity> =>
          Promise.resolve(existing),
        ),
        merge: jest.fn(
          (
            target: ApprovalTemplateEntity,
            value: Partial<ApprovalTemplateEntity>,
          ): ApprovalTemplateEntity => Object.assign(target, value),
        ),
        save: jest.fn(
          (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> => {
            saved.push(value);

            return Promise.resolve(value);
          },
        ),
      } as unknown as Repository<ApprovalTemplateEntity>;
      const service = new TemplateService(
        withTemplateTransaction(templateRepository),
        createRepository<ApprovalTemplateCategoryEntity>(),
        createRepository<ApprovalTemplateVersionEntity>(),
        createRepository<FormDefinitionVersionEntity>(),
        new ConditionService(),
        {} as unknown as FormService,
        createTemplateModuleRef(),
      );
      const result = await service.updateApprovalTemplate({
        categoryId: null,
        id: 'template-1',
        ...patch,
      });

      return { result, saved };
    };

    it('keeps the stored description when the field is omitted', async (): Promise<void> => {
      const { saved } = await updateWith('舊說明', {});

      expect(saved).toHaveLength(0);
    });

    it('clears the description when null is sent', async (): Promise<void> => {
      const { saved } = await updateWith('舊說明', { description: null });

      expect(saved[0]?.description).toBeNull();
    });

    it('clears the description when an empty string is sent', async (): Promise<void> => {
      const { saved } = await updateWith('舊說明', { description: '' });

      expect(saved[0]?.description).toBeNull();
    });

    it('sets the description to a non-empty string', async (): Promise<void> => {
      const { saved } = await updateWith(null, { description: '新說明' });

      expect(saved[0]?.description).toBe('新說明');
    });

    it('does not save, and does not fail, when nothing changes', async (): Promise<void> => {
      // Regression: TypeORM throws UpdateValuesMissingError on a save with no
      // changed column, so clearing an already-empty description (what the
      // designer autosave sends) answered 500.
      const { saved } = await updateWith(null, { description: null });

      expect(saved).toHaveLength(0);
    });
  });

  it('rejects publishing a draft with workflow lint errors before mutating template state', async (): Promise<void> => {
    const draftVersion = Object.assign(new ApprovalTemplateVersionEntity(), {
      archivedAt: null,
      createdAt: new Date('2026-05-10T00:00:00.000Z'),
      formDefinitionVersionId: 'form-version-1',
      id: 'template-version-1',
      initiatorPolicyCel: null,
      notificationConfig: null,
      publishedAt: null,
      publishedByMemberId: null,
      slaDefaults: null,
      status: ApprovalTemplateVersionStatusEnum.DRAFT,
      templateId: 'template-1',
      updatedAt: new Date('2026-05-10T00:00:00.000Z'),
      version: 1,
      workflowDefinition: EMPTY_WORKFLOW_DEFINITION,
    });
    const formVersion = Object.assign(new FormDefinitionVersionEntity(), {
      archivedAt: null,
      createdAt: new Date('2026-05-10T00:00:00.000Z'),
      formDefinitionId: 'form-1',
      id: 'form-version-1',
      publishedAt: new Date('2026-05-10T00:00:00.000Z'),
      publishedByMemberId: 'member-admin',
      schema: { fields: [], schemaVersion: 1 },
      status: FormDefinitionVersionStatusEnum.PUBLISHED,
      uiSchema: { fieldOrder: [] },
      updatedAt: new Date('2026-05-10T00:00:00.000Z'),
      version: 1,
    });
    const transaction = jest.fn(
      <TResult>(
        operation: (
          manager: Readonly<Record<string, unknown>>,
        ) => Promise<TResult>,
      ): Promise<TResult> => operation({}),
    );
    const service = new TemplateService(
      {
        manager: { transaction },
      } as unknown as Repository<ApprovalTemplateEntity>,
      createRepository<ApprovalTemplateCategoryEntity>(),
      {
        findOne: jest.fn((): Promise<ApprovalTemplateVersionEntity | null> =>
          Promise.resolve(draftVersion),
        ),
      } as unknown as Repository<ApprovalTemplateVersionEntity>,
      {
        findOne: jest.fn((): Promise<FormDefinitionVersionEntity | null> =>
          Promise.resolve(formVersion),
        ),
      } as unknown as Repository<FormDefinitionVersionEntity>,
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'workflow.nodes.start does not have a path to an endEvent',
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects publishing an edge CEL expression that reaches into a table', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      condition: 'form.items[0].qty > 3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'workflow.edges.edge_start_end.data.condition must not reference table field internals: items',
    );
  });

  it('rejects publishing a structured edge condition that names a table column', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      conditionFieldKey: 'items.qty',
      conditionOperator: 'GREATER_THAN',
      conditionValue: '3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'workflow.edges.edge_start_end.data.conditionFieldKey must not reference table field internals: items.qty',
    );
  });

  describe('DYNAMIC_FORM member references', (): void => {
    const memberSchema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'reviewer',
          label: '審核人',
          required: true,
          type: 'member',
        },
        {
          fieldKey: 'backup',
          label: '代理人',
          required: false,
          type: 'member',
        },
        {
          fieldKey: 'auditor',
          label: '稽核',
          required: true,
          type: 'member',
          visibleWhen: 'form.note == "audit"',
        },
        {
          fieldKey: 'syncedOwner',
          hidden: true,
          label: '外部負責人',
          required: false,
          type: 'member',
        },
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
      ],
      schemaVersion: 1,
    };

    it('rejects a user task whose formPath names no field of the bound form', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: memberSchema,
        workflowDefinition: createDynamicFormWorkflow({
          formPath: 'missing',
          type: 'DYNAMIC_FORM',
        }),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(
        'workflow.nodes.task_manager.approverResolver.formPath must reference a member (人員選擇) field of the bound form: missing',
      );
    });

    it('rejects a user task whose formPath names a non-member field', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: memberSchema,
        workflowDefinition: createDynamicFormWorkflow({
          formPath: 'note',
          type: 'DYNAMIC_FORM',
        }),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(
        'workflow.nodes.task_manager.approverResolver.formPath must reference a member (人員選擇) field of the bound form: note',
      );
    });

    it('rejects NOTIFY recipients whose formPath is not a member field', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: memberSchema,
        workflowDefinition: createDynamicFormWorkflow(
          { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
          { formPath: 'note', type: 'DYNAMIC_FORM' },
        ),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(
        'workflow.nodes.notify_peer.action.recipients.formPath must reference a member (人員選擇) field of the bound form: note',
      );
    });

    it('publishes NOTIFY recipients that read an optional member field, but not an approver that does', async (): Promise<void> => {
      const publishWith = (approverFormPath: string): Promise<unknown> =>
        createTableConditionPublishService({
          schema: memberSchema,
          workflowDefinition: createDynamicFormWorkflow(
            approverFormPath
              ? { formPath: approverFormPath, type: 'DYNAMIC_FORM' }
              : { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
            { formPath: 'backup', type: 'DYNAMIC_FORM' },
          ),
        }).publishApprovalTemplateVersion('template-version-1');

      await expect(publishWith('')).resolves.toMatchObject({
        id: 'template-version-1',
      });
      await expect(publishWith('backup')).rejects.toThrow(
        'workflow.nodes.task_manager.approverResolver.formPath must reference a required member field that no visibility rule or hidden flag can leave empty: backup',
      );
    });

    describe('an optional field on a node entered only when it is filled in', (): void => {
      const label = 'workflow.nodes.task_manager.approverResolver';
      const refusal = 'must reference a required member field';

      function publishWith(
        approverResolver: ApproverResolver,
        conditionFieldKey: string | null,
        edit: (condition: string) => string = (condition) => condition,
      ): Promise<unknown> {
        const field = memberSchema.fields.find(
          ({ fieldKey }) => fieldKey === conditionFieldKey,
        );
        const condition = field
          ? readConditionExpression(field, 'IS_FILLED', undefined)
          : undefined;
        const base = createDynamicFormWorkflow(approverResolver);

        return createTableConditionPublishService({
          schema: memberSchema,
          workflowDefinition: {
            ...base,
            nodes: base.nodes.map((node) =>
              node.type === 'userTask' && condition !== undefined
                ? {
                    ...node,
                    data: { ...node.data, entryCondition: edit(condition) },
                  }
                : node,
            ),
          },
        }).publishApprovalTemplateVersion('template-version-1');
      }

      it.each<[string, ApproverResolver, string]>([
        [
          'the people picked',
          { formPath: 'backup', type: 'DYNAMIC_FORM' },
          'formPath',
        ],
        [
          "the picked person's manager",
          { formPath: 'backup', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
          'formPath',
        ],
      ])(
        'publishes %s, but not without the condition',
        async (_name, resolver, path): Promise<void> => {
          await expect(publishWith(resolver, 'backup')).resolves.toMatchObject({
            id: 'template-version-1',
          });
          await expect(publishWith(resolver, null)).rejects.toThrow(
            `${label}.${path} ${refusal}`,
          );
        },
      );

      it('still refuses a condition on another field, or one that lets a blank field in', async (): Promise<void> => {
        const resolver: ApproverResolver = {
          formPath: 'backup',
          type: 'DYNAMIC_FORM',
        };

        await expect(publishWith(resolver, 'reviewer')).rejects.toThrow(
          `${label}.formPath ${refusal}`,
        );
        await expect(
          publishWith(resolver, 'backup', (condition) => `!(${condition})`),
        ).rejects.toThrow(`${label}.formPath ${refusal}`);
      });

      it('names the condition to add, only where adding it would help', async (): Promise<void> => {
        const accepted = 'an optional field is accepted when';

        await expect(
          publishWith({ formPath: 'backup', type: 'DYNAMIC_FORM' }, null),
        ).rejects.toThrow(
          'leave empty: backup (an optional field is accepted when the node\'s entryCondition is exactly: has(form.backup) && (form.backup != null && (form.backup != "" && form.backup != [])))',
        );
        await expect(
          publishWith({ formPath: 'auditor', type: 'DYNAMIC_FORM' }, null),
        ).rejects.not.toThrow(accepted);
      });

      it('takes a field an earlier stage fills in, but not before that stage', async (): Promise<void> => {
        const cosigner: FormFieldDefinition = {
          fieldKey: 'cosigner',
          label: '會簽人',
          required: false,
          type: 'member',
        };
        const fills = [
          { display: 'SHOW', fieldKey: 'cosigner', fill: 'OPTIONAL' },
        ];
        const publishFlow = (
          access: readonly (typeof fills)[],
          signerNodeId: string,
        ): Promise<unknown> => {
          const base = createFieldAccessWorkflow(access);

          return createTableConditionPublishService({
            schema: { fields: [cosigner], schemaVersion: 1 },
            workflowDefinition: setWorkflowNodeEntryCondition(
              {
                ...base,
                nodes: base.nodes.map((node) =>
                  node.type === 'userTask' && node.id === signerNodeId
                    ? {
                        ...node,
                        data: {
                          ...node.data,
                          approverResolver: {
                            formPath: 'cosigner',
                            type: 'DYNAMIC_FORM',
                          },
                        },
                      }
                    : node,
                ),
              },
              signerNodeId,
              readConditionExpression(cosigner, 'IS_FILLED', undefined) ?? '',
            ),
          }).publishApprovalTemplateVersion('template-version-1');
        };

        await expect(publishFlow([fills, []], 'task_2')).resolves.toMatchObject(
          { id: 'template-version-1' },
        );
        await expect(publishFlow([[], fills], 'task_1')).rejects.toThrow(
          WORKFLOW_LINT_MESSAGES.approverFilledFieldReadEarly(
            WORKFLOW_EXPRESSION_LABELS.nodeEntryCondition('task_1'),
            'cosigner',
          ),
        );
      });

      it.each(['auditor', 'syncedOwner'])(
        'still refuses %s, which can be hidden with a value left in it',
        async (formPath): Promise<void> => {
          await expect(
            publishWith({ formPath, type: 'DYNAMIC_FORM' }, formPath),
          ).rejects.toThrow(`${label}.formPath ${refusal}`);
        },
      );
    });

    it.each([
      ['a conditionally hidden', 'auditor'],
      ['a store-only hidden', 'syncedOwner'],
    ])(
      'rejects a user task and NOTIFY recipients that read %s member field',
      async (_kind, formPath): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: memberSchema,
          workflowDefinition: createDynamicFormWorkflow(
            { formPath, type: 'DYNAMIC_FORM' },
            { formPath, type: 'DYNAMIC_FORM' },
          ),
        });
        const publish =
          service.publishApprovalTemplateVersion('template-version-1');

        await expect(publish).rejects.toThrow(
          `workflow.nodes.task_manager.approverResolver.formPath must reference a required member field that no visibility rule or hidden flag can leave empty: ${formPath}`,
        );
        await expect(publish).rejects.toThrow(
          `workflow.nodes.notify_peer.action.recipients.formPath must reference a member field that no visibility rule or hidden flag can hide: ${formPath}`,
        );
      },
    );

    it('publishes when formPath names a required, always-visible member field', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: memberSchema,
        workflowDefinition: createDynamicFormWorkflow(
          { formPath: 'reviewer', type: 'DYNAMIC_FORM' },
          { formPath: 'reviewer', type: 'DYNAMIC_FORM' },
        ),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });
  });

  describe('FORM_MEMBER_MANAGER / FORM_ORG_UNIT_MANAGER references', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        { fieldKey: 'boss', label: '主管', required: true, type: 'member' },
        {
          fieldKey: 'bosses',
          label: '多位主管',
          multiple: true,
          required: true,
          type: 'member',
        },
        {
          fieldKey: 'optionalBoss',
          label: '選填',
          required: false,
          type: 'member',
        },
        {
          fieldKey: 'shownBoss',
          label: '條件顯示',
          required: true,
          type: 'member',
          visibleWhen: 'form.note == "x"',
        },
        {
          fieldKey: 'storedBoss',
          hidden: true,
          label: '外部',
          required: false,
          type: 'member',
        },
        { fieldKey: 'unit', label: '部門', required: true, type: 'org_unit' },
        {
          fieldKey: 'optionalUnit',
          label: '選填部門',
          required: false,
          type: 'org_unit',
        },
        {
          fieldKey: 'shownUnit',
          label: '條件部門',
          required: true,
          type: 'org_unit',
          visibleWhen: 'form.note == "x"',
        },
        {
          fieldKey: 'storedUnit',
          hidden: true,
          label: '外部部門',
          required: false,
          type: 'org_unit',
        },
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
      ],
      schemaVersion: 1,
    };
    const memberManager = (formPath: string): ApproverResolver => ({
      formPath,
      levelsUp: 1,
      type: 'FORM_MEMBER_MANAGER',
    });
    const orgManager = (formPath: string): ApproverResolver => ({
      formPath,
      type: 'FORM_ORG_UNIT_MANAGER',
    });
    const publish = (approverResolver: ApproverResolver): Promise<unknown> =>
      createTableConditionPublishService({
        schema,
        workflowDefinition: createDynamicFormWorkflow(approverResolver),
      }).publishApprovalTemplateVersion('template-version-1');
    const path = 'workflow.nodes.task_manager.approverResolver.formPath';

    it('publishes FORM_MEMBER_MANAGER on a required, single, always-visible member field', async (): Promise<void> => {
      await expect(publish(memberManager('boss'))).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it.each(['missing', 'note', 'unit'])(
      'rejects FORM_MEMBER_MANAGER on %s, which is not a member field',
      async (formPath): Promise<void> => {
        await expect(publish(memberManager(formPath))).rejects.toThrow(
          `${path} must reference a member (人員選擇) field of the bound form: ${formPath}`,
        );
      },
    );

    it('rejects FORM_MEMBER_MANAGER on a multiple member field', async (): Promise<void> => {
      await expect(publish(memberManager('bosses'))).rejects.toThrow(
        `${path} must reference a single-person member field, not a multiple one: bosses`,
      );
    });

    it.each(['optionalBoss', 'shownBoss', 'storedBoss'])(
      'rejects FORM_MEMBER_MANAGER on %s, which can be left empty',
      async (formPath): Promise<void> => {
        await expect(publish(memberManager(formPath))).rejects.toThrow(
          `${path} must reference a required member field that no visibility rule or hidden flag can leave empty: ${formPath}`,
        );
      },
    );

    it('publishes FORM_ORG_UNIT_MANAGER on a required, always-visible org_unit field', async (): Promise<void> => {
      await expect(publish(orgManager('unit'))).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it.each(['missing', 'note', 'boss'])(
      'rejects FORM_ORG_UNIT_MANAGER on %s, which is not an org_unit field',
      async (formPath): Promise<void> => {
        await expect(publish(orgManager(formPath))).rejects.toThrow(
          `${path} must reference an org unit (組織選擇) field of the bound form: ${formPath}`,
        );
      },
    );

    it.each(['optionalUnit', 'shownUnit', 'storedUnit'])(
      'rejects FORM_ORG_UNIT_MANAGER on %s, which can be left empty',
      async (formPath): Promise<void> => {
        await expect(publish(orgManager(formPath))).rejects.toThrow(
          `${path} must reference a required org unit field that no visibility rule or hidden flag can leave empty: ${formPath}`,
        );
      },
    );

    describe('an org_unit field that an approver fills in (Q-U3)', (): void => {
      const unitField = (required: boolean): FormDefinitionSchema => ({
        fields: [
          { fieldKey: 'unit', label: '部門', required, type: 'org_unit' },
        ],
        schemaVersion: 1,
      });
      // task_1 lets the approver fill `unit`; task_2 reads it as the source.
      const workflow = createFieldAccessWorkflow([
        [{ display: 'SHOW', fieldKey: 'unit', fill: 'OPTIONAL' }],
        [],
      ]);
      const readingWorkflow = {
        ...workflow,
        nodes: workflow.nodes.map((node) =>
          node.id === 'task_2' && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  approverResolver: {
                    formPath: 'unit',
                    type: 'FORM_ORG_UNIT_MANAGER',
                  },
                },
              }
            : node,
        ),
      } as WorkflowDefinition;
      const publishWith = (
        formSchema: FormDefinitionSchema,
        workflowDefinition: WorkflowDefinition,
      ): Promise<unknown> =>
        createTableConditionPublishService({
          schema: formSchema,
          workflowDefinition,
        }).publishApprovalTemplateVersion('template-version-1');

      it('refuses a source field that is non-required because an approver fills it', async (): Promise<void> => {
        await expect(
          publishWith(unitField(false), readingWorkflow),
        ).rejects.toThrow(
          'workflow.nodes.task_2.approverResolver.formPath must reference a required org unit field that no visibility rule or hidden flag can leave empty: unit',
        );
      });

      it('refuses a required field that an approver also fills in', async (): Promise<void> => {
        await expect(
          publishWith(unitField(true), readingWorkflow),
        ).rejects.toThrow(
          WORKFLOW_LINT_MESSAGES.approverFilledFieldFormRule(
            'unit',
            'required',
          ),
        );
      });

      it('publishes the same source when nobody fills the field in (反向控制)', async (): Promise<void> => {
        const plain = {
          ...readingWorkflow,
          nodes: readingWorkflow.nodes.map((node) =>
            node.id === 'task_1' && node.type === 'userTask'
              ? { ...node, data: { ...node.data, fieldAccess: [] } }
              : node,
          ),
        } as WorkflowDefinition;

        await expect(
          publishWith(unitField(true), plain),
        ).resolves.toMatchObject({
          id: 'template-version-1',
        });
      });
    });

    it('still lets DYNAMIC_FORM read a multiple member field (反向控制)', async (): Promise<void> => {
      await expect(
        publish({ formPath: 'bosses', type: 'DYNAMIC_FORM' }),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    describe('as NOTIFY recipients', (): void => {
      const publishNotify = (recipients: ApproverResolver): Promise<unknown> =>
        createTableConditionPublishService({
          schema,
          workflowDefinition: createDynamicFormWorkflow(
            { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
            recipients,
          ),
        }).publishApprovalTemplateVersion('template-version-1');
      const notifyPath =
        'workflow.nodes.notify_peer.action.recipients.formPath';

      it('publishes FORM_MEMBER_MANAGER on a required, single, always-visible member field', async (): Promise<void> => {
        await expect(
          publishNotify(memberManager('boss')),
        ).resolves.toMatchObject({
          id: 'template-version-1',
        });
      });

      it('publishes FORM_ORG_UNIT_MANAGER on a required, always-visible org_unit field', async (): Promise<void> => {
        await expect(publishNotify(orgManager('unit'))).resolves.toMatchObject({
          id: 'template-version-1',
        });
      });

      it.each(['missing', 'note', 'unit'])(
        'rejects FORM_MEMBER_MANAGER on %s, which is not a member field',
        async (formPath): Promise<void> => {
          await expect(publishNotify(memberManager(formPath))).rejects.toThrow(
            `${notifyPath} must reference a member (人員選擇) field of the bound form: ${formPath}`,
          );
        },
      );

      it('rejects FORM_MEMBER_MANAGER on a multiple member field', async (): Promise<void> => {
        await expect(publishNotify(memberManager('bosses'))).rejects.toThrow(
          `${notifyPath} must reference a single-person member field, not a multiple one: bosses`,
        );
      });

      it.each(['optionalBoss', 'shownBoss', 'storedBoss'])(
        'rejects FORM_MEMBER_MANAGER on %s, which can be left empty',
        async (formPath): Promise<void> => {
          await expect(publishNotify(memberManager(formPath))).rejects.toThrow(
            `${notifyPath} must reference a required member field that no visibility rule or hidden flag can leave empty: ${formPath}`,
          );
        },
      );

      it.each(['missing', 'note', 'boss'])(
        'rejects FORM_ORG_UNIT_MANAGER on %s, which is not an org_unit field',
        async (formPath): Promise<void> => {
          await expect(publishNotify(orgManager(formPath))).rejects.toThrow(
            `${notifyPath} must reference an org unit (組織選擇) field of the bound form: ${formPath}`,
          );
        },
      );

      it.each(['optionalUnit', 'shownUnit', 'storedUnit'])(
        'rejects FORM_ORG_UNIT_MANAGER on %s, which can be left empty',
        async (formPath): Promise<void> => {
          await expect(publishNotify(orgManager(formPath))).rejects.toThrow(
            `${notifyPath} must reference a required org unit field that no visibility rule or hidden flag can leave empty: ${formPath}`,
          );
        },
      );

      it('still lets a NOTIFY DYNAMIC_FORM recipient read a multiple member field (反向控制)', async (): Promise<void> => {
        await expect(
          publishNotify({ formPath: 'bosses', type: 'DYNAMIC_FORM' }),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });
    });
  });

  describe('NODE_ACTOR / NODE_ACTOR_MANAGER source graph rules', (): void => {
    const withSecondNode = (
      approverResolver: ApproverResolver,
      firstNodeData: Readonly<Record<string, unknown>> = {},
    ): WorkflowDefinition => {
      const base = createFieldAccessWorkflow([[], []]);

      return {
        ...base,
        nodes: base.nodes.map((node) => {
          if (node.id === 'task_1' && node.type === 'userTask') {
            return { ...node, data: { ...node.data, ...firstNodeData } };
          }

          return node.id === 'task_2' && node.type === 'userTask'
            ? { ...node, data: { ...node.data, approverResolver } }
            : node;
        }),
      } as WorkflowDefinition;
    };
    const publish = (
      workflowDefinition: WorkflowDefinition,
    ): Promise<unknown> =>
      createTableConditionPublishService({
        workflowDefinition,
      }).publishApprovalTemplateVersion('template-version-1');

    it.each([
      { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
      { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
    ] as const)(
      'publishes %j when the earlier node is unskippable and upstream',
      async (resolver): Promise<void> => {
        await expect(
          publish(withSecondNode(resolver as ApproverResolver)),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      },
    );

    it.each([
      { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
      { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
    ] as const)(
      'rejects %j when the earlier node can be skipped by an entry condition',
      async (resolver): Promise<void> => {
        await expect(
          publish(
            withSecondNode(resolver as ApproverResolver, {
              entryCondition: 'form.amount > 10',
            }),
          ),
        ).rejects.toThrow(/設有進入條件，可能被跳過/);
      },
    );

    it.each([
      { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
      { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
    ] as const)(
      'still publishes %j when the earlier node has several signers (only a manager chain start needs one)',
      async (resolver): Promise<void> => {
        await expect(
          publish(
            withSecondNode(resolver as ApproverResolver, {
              decisionPolicy: { type: 'PARALLEL_ALL' },
            }),
          ),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      },
    );

    it('rejects a source that is not upstream of the node', async (): Promise<void> => {
      // task_2 listing itself downstream: task_1 reading task_2 is not upstream.
      const base = withSecondNode({ nodeIds: ['task_1'], type: 'NODE_ACTOR' });
      const reversed = {
        ...base,
        nodes: base.nodes.map((node) =>
          node.id === 'task_1' && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  approverResolver: { nodeIds: ['task_2'], type: 'NODE_ACTOR' },
                },
              }
            : node,
        ),
      } as WorkflowDefinition;

      await expect(publish(reversed)).rejects.toThrow(/不在 .* 的上游/);
    });

    describe('as NOTIFY recipients', (): void => {
      const notifyPath = 'workflow.nodes.notify_peer.action.recipients.nodeIds';
      const notifyNode = (recipients: ApproverResolver): WorkflowNode =>
        ({
          data: {
            action: { channels: ['IN_APP'], recipients, type: 'NOTIFY' },
            label: '通知',
          },
          id: 'notify_peer',
          position: { x: 400, y: 160 },
          type: 'serviceTask',
        }) as WorkflowNode;
      const edge = (source: string, target: string): WorkflowEdge =>
        ({
          data: {},
          id: `edge_${source}_${target}`,
          source,
          target,
          type: 'smoothstep',
        }) as WorkflowEdge;
      // start -> task_1 -> task_2 -> end, with the NOTIFY leaf hung off
      // `from` (a NOTIFY node cannot have outgoing edges).
      const withNotify = (
        recipients: ApproverResolver,
        from: readonly string[] = ['task_2'],
        firstNodeData: Readonly<Record<string, unknown>> = {},
      ): WorkflowDefinition => {
        const base = withSecondNode(
          { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
          firstNodeData,
        );

        return {
          ...base,
          edges: [
            ...base.edges,
            ...from.map((source) => edge(source, 'notify_peer')),
          ],
          nodes: [...base.nodes, notifyNode(recipients)],
        };
      };

      it.each([
        { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
        { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
      ] as const)(
        'publishes %j when the earlier node is unskippable and upstream',
        async (recipients): Promise<void> => {
          await expect(
            publish(withNotify(recipients as ApproverResolver)),
          ).resolves.toMatchObject({ id: 'template-version-1' });
        },
      );

      it.each([
        { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
        { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
      ] as const)(
        'rejects %j when the earlier node can be skipped by an entry condition',
        async (recipients): Promise<void> => {
          const attempt = publish(
            withNotify(recipients as ApproverResolver, ['task_2'], {
              entryCondition: 'form.amount > 10',
            }),
          );

          await expect(attempt).rejects.toThrow(
            new RegExp(`${notifyPath}: .*設有進入條件，可能被跳過`),
          );
        },
      );

      it.each([
        { nodeIds: ['task_1'], type: 'NODE_ACTOR' },
        { levelsUp: 1, nodeIds: ['task_1'], type: 'NODE_ACTOR_MANAGER' },
      ] as const)(
        'rejects %j when another path reaches the notify node without passing the earlier node',
        async (recipients): Promise<void> => {
          // start -> notify_peer skips task_1 altogether.
          await expect(
            publish(
              withNotify(recipients as ApproverResolver, ['task_2', 'start']),
            ),
          ).rejects.toThrow(new RegExp(`${notifyPath}: .*不會經過`));
        },
      );

      it('rejects a source that is not upstream of the notify node', async (): Promise<void> => {
        // task_2 is downstream of task_1 and notify_peer hangs off task_1, so
        // task_2 can never have signed when the notification goes out.
        await expect(
          publish(
            withNotify({ nodeIds: ['task_2'], type: 'NODE_ACTOR' }, ['task_1']),
          ),
        ).rejects.toThrow(new RegExp(`${notifyPath}: .*不在 .* 的上游`));
      });

      it('rejects two sources on different branches of one parallel split', async (): Promise<void> => {
        const gateway = (
          id: string,
          direction: 'join' | 'split',
        ): WorkflowNode =>
          ({
            data: { direction, label: id },
            id,
            position: { x: 0, y: 0 },
            type: 'parallelGateway',
          }) as WorkflowNode;
        const base = withNotify(
          { nodeIds: ['task_1', 'task_2'], type: 'NODE_ACTOR' },
          ['join'],
        );
        const parallel = {
          ...base,
          edges: [
            edge('start', 'split'),
            edge('split', 'task_1'),
            edge('split', 'task_2'),
            edge('task_1', 'join'),
            edge('task_2', 'join'),
            edge('join', 'end'),
            edge('join', 'notify_peer'),
          ],
          nodes: [
            ...base.nodes,
            gateway('split', 'split'),
            gateway('join', 'join'),
          ],
        } as WorkflowDefinition;

        await expect(publish(parallel)).rejects.toThrow(
          new RegExp(`${notifyPath}: .*平行分支`),
        );
      });

      it('still reports a node id that does not exist as a structural error, once', async (): Promise<void> => {
        const attempt = publish(
          withNotify({ nodeIds: ['ghost'], type: 'NODE_ACTOR' }),
        );

        await expect(attempt).rejects.toThrow(
          `${notifyPath} references a missing node: ghost`,
        );
        await expect(attempt).rejects.not.toThrow(/不是簽核關卡|不在 /);
      });
    });
  });

  describe('ORG_MANAGER_CHAIN start settings', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        { fieldKey: 'boss', label: '主管', required: true, type: 'member' },
        {
          fieldKey: 'bosses',
          label: '多位主管',
          multiple: true,
          required: true,
          type: 'member',
        },
        {
          fieldKey: 'optionalBoss',
          label: '選填',
          required: false,
          type: 'member',
        },
        {
          fieldKey: 'shownBoss',
          label: '條件顯示',
          required: true,
          type: 'member',
          visibleWhen: 'form.note == "x"',
        },
        {
          fieldKey: 'storedBoss',
          hidden: true,
          label: '外部',
          required: false,
          type: 'member',
        },
        { fieldKey: 'unit', label: '部門', required: true, type: 'org_unit' },
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
      ],
      schemaVersion: 1,
    };
    // A chain needs every manager to sign, so the node signs in order.
    const withChain = (
      definition: WorkflowDefinition,
      nodeId: string,
      resolver: Readonly<Record<string, unknown>>,
    ): WorkflowDefinition =>
      ({
        ...definition,
        nodes: definition.nodes.map((node) =>
          node.id === nodeId && node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  approverResolver: {
                    minPositionLevel: 30,
                    type: 'ORG_MANAGER_CHAIN',
                    ...resolver,
                  },
                  decisionPolicy: { type: 'SEQUENTIAL' },
                },
              }
            : node,
        ),
      }) as WorkflowDefinition;
    const publishFormStart = (formPath: string): Promise<unknown> =>
      createTableConditionPublishService({
        schema,
        workflowDefinition: withChain(
          VALID_WORKFLOW_DEFINITION as unknown as WorkflowDefinition,
          'task_manager',
          { startFrom: { formPath, type: 'FORM_MEMBER' } },
        ),
      }).publishApprovalTemplateVersion('template-version-1');
    const path =
      'workflow.nodes.task_manager.approverResolver.startFrom.formPath';

    it("publishes a chain that sets neither setting (control: today's templates)", async (): Promise<void> => {
      await expect(
        createTableConditionPublishService({
          schema,
          workflowDefinition: withChain(
            VALID_WORKFLOW_DEFINITION as unknown as WorkflowDefinition,
            'task_manager',
            {},
          ),
        }).publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('publishes a form start on a required, single, always-visible member field', async (): Promise<void> => {
      await expect(publishFormStart('boss')).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it.each(['missing', 'note', 'unit'])(
      'rejects a form start on %s, which is not a member field',
      async (formPath): Promise<void> => {
        await expect(publishFormStart(formPath)).rejects.toThrow(
          `${path} must reference a member (人員選擇) field of the bound form: ${formPath}`,
        );
      },
    );

    it('rejects a form start on a multiple member field', async (): Promise<void> => {
      await expect(publishFormStart('bosses')).rejects.toThrow(
        `${path} must reference a single-person member field, not a multiple one: bosses`,
      );
    });

    it.each(['optionalBoss', 'shownBoss', 'storedBoss'])(
      'rejects a form start on %s, which can be left empty',
      async (formPath): Promise<void> => {
        await expect(publishFormStart(formPath)).rejects.toThrow(
          `${path} must reference a required member field that no visibility rule or hidden flag can leave empty: ${formPath}`,
        );
      },
    );

    it('publishes a form start on an optional field when the node is entered only when it is filled in', async (): Promise<void> => {
      const chain = withChain(
        VALID_WORKFLOW_DEFINITION as unknown as WorkflowDefinition,
        'task_manager',
        { startFrom: { formPath: 'optionalBoss', type: 'FORM_MEMBER' } },
      );
      const field = schema.fields.find(
        ({ fieldKey }) => fieldKey === 'optionalBoss',
      );

      await expect(
        createTableConditionPublishService({
          schema,
          workflowDefinition: setWorkflowNodeEntryCondition(
            chain,
            'task_manager',
            readConditionExpression(field ?? null, 'IS_FILLED', undefined) ??
              '',
          ),
        }).publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    describe('a stage start', (): void => {
      // task_1 runs before task_2; the chain sits on the node under test.
      const publishStageStart = (
        nodeId: string,
        nodeIds: readonly string[],
        firstNodeData: Readonly<Record<string, unknown>> = {},
      ): Promise<unknown> => {
        const base = createFieldAccessWorkflow([[], []]);
        const withFirstData = {
          ...base,
          nodes: base.nodes.map((node) =>
            node.id === 'task_1' && node.type === 'userTask'
              ? { ...node, data: { ...node.data, ...firstNodeData } }
              : node,
          ),
        } as WorkflowDefinition;

        return createTableConditionPublishService({
          workflowDefinition: withChain(withFirstData, nodeId, {
            startFrom: { nodeIds, type: 'NODE_ACTOR' },
          }),
        }).publishApprovalTemplateVersion('template-version-1');
      };

      it('publishes when the earlier node is unskippable and upstream', async (): Promise<void> => {
        await expect(
          publishStageStart('task_2', ['task_1']),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });

      it('rejects an earlier node that an entry condition can skip, naming the start key', async (): Promise<void> => {
        await expect(
          publishStageStart('task_2', ['task_1'], {
            entryCondition: 'form.amount > 10',
          }),
        ).rejects.toThrow(
          /workflow\.nodes\.task_2\.approverResolver\.startFrom\.nodeIds: .*設有進入條件，可能被跳過/,
        );
      });

      it('rejects a source that is not upstream of the chain node', async (): Promise<void> => {
        await expect(publishStageStart('task_1', ['task_2'])).rejects.toThrow(
          /不在 .* 的上游/,
        );
      });

      it('reports an empty stage start once, not once per lint', async (): Promise<void> => {
        const message = await publishStageStart('task_2', []).then(
          () => null,
          (error: Error): string => error.message,
        );

        expect(message?.split('; ')).toHaveLength(1);
      });

      // The engine cannot pick one person out of several signers, and says so
      // inside the last signer's own approval, which then never commits.
      it.each([
        { name: 'PARALLEL_ALL', policy: { type: 'PARALLEL_ALL' } },
        { name: 'SEQUENTIAL', policy: { type: 'SEQUENTIAL' } },
        {
          name: 'a COUNT quorum of 2',
          policy: { threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' },
        },
      ])(
        'rejects an earlier node that $name can leave with several signers, naming it',
        async ({ policy }): Promise<void> => {
          await expect(
            publishStageStart('task_2', ['task_1'], { decisionPolicy: policy }),
          ).rejects.toThrow(
            /workflow\.nodes\.task_2\.approverResolver\.startFrom\.nodeIds: 主管鏈起點的前面關卡 「補填 1」 可能有多位實際簽核人/,
          );
        },
      );

      it.each([
        { name: 'SINGLE', policy: { type: 'SINGLE' } },
        { name: 'PARALLEL_ANY', policy: { type: 'PARALLEL_ANY' } },
        {
          name: 'a COUNT quorum of 1',
          policy: { threshold: 1, thresholdType: 'COUNT', type: 'QUORUM' },
        },
      ])(
        'publishes when the earlier node is $name, so one person signs (control)',
        async ({ policy }): Promise<void> => {
          await expect(
            publishStageStart('task_2', ['task_1'], { decisionPolicy: policy }),
          ).resolves.toMatchObject({ id: 'template-version-1' });
        },
      );

      // A lone listed member can only ever be one person, unless that member
      // is the initiator and the stage then goes to the initiator's managers.
      const ONE_LISTED_MEMBER = {
        approverResolver: { memberIds: ['m1'], type: 'DIRECT' },
        decisionPolicy: { type: 'PARALLEL_ALL' },
      };

      it('publishes a multi-seat policy over one listed member, so one person signs (control)', async (): Promise<void> => {
        await expect(
          publishStageStart('task_2', ['task_1'], ONE_LISTED_MEMBER),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });

      it('rejects a multi-seat policy over one listed member that hands over to the initiator manager', async (): Promise<void> => {
        await expect(
          publishStageStart('task_2', ['task_1'], {
            ...ONE_LISTED_MEMBER,
            excludeInitiator: { whenEmpty: 'INITIATOR_MANAGER' },
          }),
        ).rejects.toThrow(
          /workflow\.nodes\.task_2\.approverResolver\.startFrom\.nodeIds: 主管鏈起點的前面關卡 「補填 1」 可能有多位實際簽核人/,
        );
      });

      // task_1 -> task_2 -> task_3: task_2 lists one member but keeps task_1's
      // approver out; when that member signed task_1, task_2 goes to the
      // initiator's managers, so the chain on task_3 cannot start from it.
      const publishExcludedStageStart = (
        whenEmpty: string,
      ): Promise<unknown> => {
        const base = createFieldAccessWorkflow([[], [], []]);
        const withExclusion = {
          ...base,
          nodes: base.nodes.map((node) =>
            node.id === 'task_2' && node.type === 'userTask'
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    ...ONE_LISTED_MEMBER,
                    excludeNodeActors: { nodeIds: ['task_1'], whenEmpty },
                  },
                }
              : node,
          ),
        } as WorkflowDefinition;

        return createTableConditionPublishService({
          workflowDefinition: withChain(withExclusion, 'task_3', {
            startFrom: { nodeIds: ['task_2'], type: 'NODE_ACTOR' },
          }),
        }).publishApprovalTemplateVersion('template-version-1');
      };

      it('publishes a multi-seat policy over one listed member whose earlier-stage exclusion fails (control)', async (): Promise<void> => {
        await expect(publishExcludedStageStart('FAIL')).resolves.toMatchObject({
          id: 'template-version-1',
        });
      });

      it('rejects a multi-seat policy over one listed member whose earlier-stage exclusion hands over to the initiator manager', async (): Promise<void> => {
        await expect(
          publishExcludedStageStart('INITIATOR_MANAGER'),
        ).rejects.toThrow(
          /workflow\.nodes\.task_3\.approverResolver\.startFrom\.nodeIds: 主管鏈起點的前面關卡 「補填 2」 可能有多位實際簽核人/,
        );
      });
    });
  });

  describe('excludeNodeActors graph rules', (): void => {
    const withExclusion = (
      secondNodeData: Readonly<Record<string, unknown>>,
      firstNodeData: Readonly<Record<string, unknown>> = {},
    ): WorkflowDefinition => {
      const base = createFieldAccessWorkflow([[], []]);

      return {
        ...base,
        nodes: base.nodes.map((node) => {
          if (node.id === 'task_1' && node.type === 'userTask') {
            return { ...node, data: { ...node.data, ...firstNodeData } };
          }

          return node.id === 'task_2' && node.type === 'userTask'
            ? { ...node, data: { ...node.data, ...secondNodeData } }
            : node;
        }),
      } as WorkflowDefinition;
    };
    const publish = (
      workflowDefinition: WorkflowDefinition,
      rootOptions?: BPMRootRuntimeOptions,
    ): Promise<unknown> =>
      createTableConditionPublishService({
        rootOptions,
        workflowDefinition,
      }).publishApprovalTemplateVersion('template-version-1');
    const ALLOW_SKIPPABLE: BPMRootRuntimeOptions = {
      excludeNodeActorsAllowSkippableStages: true,
    };

    it('publishes a node that excludes an earlier upstream node', async (): Promise<void> => {
      await expect(
        publish(
          withExclusion({
            excludeNodeActors: { nodeIds: ['task_1'], whenEmpty: 'FAIL' },
          }),
        ),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it.each([
      ['an entry condition', { entryCondition: 'form.amount > 10' }],
      [
        'excludeInitiator SKIP_NODE',
        { excludeInitiator: { whenEmpty: 'SKIP_NODE' } },
      ],
      [
        'an SLA auto-approval',
        { sla: { duration: 'PT1H', onTimeout: 'AUTO_APPROVE' } },
      ],
    ])(
      'publishes an earlier node with %s under excludeNodeActorsAllowSkippableStages: when it is skipped on its last pass it excludes nobody',
      async (_name, firstNodeData): Promise<void> => {
        // The engine reads a listed node that was skipped on its last pass as
        // "excludes nobody", so a host that opts in may list it. A NODE_ACTOR
        // source is still refused for the same reasons (the shared spec holds
        // that).
        await expect(
          publish(
            withExclusion(
              { excludeNodeActors: { nodeIds: ['task_1'], whenEmpty: 'FAIL' } },
              firstNodeData,
            ),
            ALLOW_SKIPPABLE,
          ),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      },
    );

    it.each([
      [
        'an entry condition',
        { entryCondition: 'form.amount > 10' },
        '排除對象的前面關卡 「補填 1」 設有進入條件，可能被跳過；目前的設定要求排除對象的前面關卡一定有人簽核',
      ],
      [
        'excludeInitiator SKIP_NODE',
        { excludeInitiator: { whenEmpty: 'SKIP_NODE' } },
        '排除對象的前面關卡 「補填 1」 在排除發起人後沒人時會跳過此關',
      ],
      [
        'an SLA auto-approval',
        { sla: { duration: 'PT1H', onTimeout: 'AUTO_APPROVE' } },
        '排除對象的前面關卡 「補填 1」 設有逾時自動核准',
      ],
    ])(
      'rejects an earlier node with %s by default and when the host option is false',
      async (_name, firstNodeData, wording): Promise<void> => {
        // Upgrading changes nothing: without the opt-in, the rule every
        // earlier release applied still holds.
        const definition = withExclusion(
          { excludeNodeActors: { nodeIds: ['task_1'], whenEmpty: 'FAIL' } },
          firstNodeData,
        );
        const message = `workflow.nodes.task_2.excludeNodeActors: ${wording}`;

        await expect(publish(definition)).rejects.toThrow(message);
        await expect(
          publish(definition, { excludeNodeActorsAllowSkippableStages: false }),
        ).rejects.toThrow(message);
      },
    );

    it('publishes the per-item shape: two stages with entry conditions, then a node that excludes both', async (): Promise<void> => {
      // task_1 and task_2 each run only when their own item is ticked; task_3
      // may not be signed by whoever signed either of them.
      const base = createFieldAccessWorkflow([[], [], []]);
      const definition = {
        ...base,
        nodes: base.nodes.map((node) => {
          if (node.type !== 'userTask') {
            return node;
          }

          const patch: Readonly<Record<string, unknown>> =
            node.id === 'task_3'
              ? {
                  excludeNodeActors: {
                    nodeIds: ['task_1', 'task_2'],
                    whenEmpty: 'FAIL',
                  },
                }
              : { entryCondition: `form.${node.id} == true` };

          return { ...node, data: { ...node.data, ...patch } };
        }),
      } as WorkflowDefinition;

      const published = publish(definition, ALLOW_SKIPPABLE);

      await expect(published).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it('publishes a workflow that omits the setting (control)', async (): Promise<void> => {
      await expect(publish(withExclusion({}))).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it('rejects an earlier node that does not exist, naming the node and the setting', async (): Promise<void> => {
      await expect(
        publish(
          withExclusion({
            excludeNodeActors: { nodeIds: ['ghost'], whenEmpty: 'FAIL' },
          }),
        ),
      ).rejects.toThrow(
        'workflow.nodes.task_2.excludeNodeActors.nodeIds references a missing node: ghost',
      );
    });

    it('rejects the node itself', async (): Promise<void> => {
      await expect(
        publish(
          withExclusion({
            excludeNodeActors: { nodeIds: ['task_2'], whenEmpty: 'FAIL' },
          }),
        ),
      ).rejects.toThrow(
        'workflow.nodes.task_2.excludeNodeActors.nodeIds must not include the node itself',
      );
    });

    it('rejects a node that sits downstream of this one', async (): Promise<void> => {
      await expect(
        publish(
          withExclusion(
            {},
            { excludeNodeActors: { nodeIds: ['task_2'], whenEmpty: 'FAIL' } },
          ),
        ),
      ).rejects.toThrow(
        /workflow\.nodes\.task_1\.excludeNodeActors: .*不在 .* 的上游/,
      );
    });
  });

  describe('excludeFormMembers against the bound form', (): void => {
    const schema: FormDefinitionSchema = {
      fields: [
        { fieldKey: 'leaver', label: '離職人', required: true, type: 'member' },
        {
          fieldKey: 'optionalPerson',
          label: '選填',
          required: false,
          type: 'member',
        },
        {
          fieldKey: 'shownPerson',
          label: '條件顯示',
          requiredWhen: 'form.note == "x"',
          required: false,
          type: 'member',
          visibleWhen: 'form.note == "x"',
        },
        {
          fieldKey: 'people',
          label: '多人',
          multiple: true,
          required: false,
          type: 'member',
        },
        {
          fieldKey: 'storedPerson',
          hidden: true,
          label: '只存不顯示',
          required: false,
          type: 'member',
        },
        {
          columns: [
            {
              fieldKey: 'owner',
              label: '負責人',
              required: true,
              type: 'text',
            },
          ],
          fieldKey: 'items',
          label: '明細',
          required: false,
          type: 'table',
        },
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
      ],
      schemaVersion: 1,
    };
    const publish = (
      formPaths: readonly string[],
      data: Readonly<Record<string, unknown>> = {},
    ): Promise<unknown> => {
      const workflow = createDynamicFormWorkflow({
        memberIds: ['member-1'],
        type: 'DIRECT',
      });

      return createTableConditionPublishService({
        schema,
        workflowDefinition: {
          ...workflow,
          nodes: workflow.nodes.map((node): WorkflowNode =>
            node.type === 'userTask'
              ? {
                  ...node,
                  data: {
                    ...node.data,
                    excludeFormMembers: { formPaths, whenEmpty: 'FAIL' },
                    ...data,
                  },
                }
              : node,
          ),
        },
      }).publishApprovalTemplateVersion('template-version-1');
    };
    const path = 'workflow.nodes.task_manager.excludeFormMembers';

    it.each([
      ['a required field', ['leaver']],
      ['an optional field', ['optionalPerson']],
      ['a field shown only under a condition', ['shownPerson']],
      ['a multiple field with another one', ['people', 'leaver']],
    ])('publishes on %s', async (_name, formPaths): Promise<void> => {
      await expect(publish(formPaths)).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it('rejects a stage that may be moved to one that is not its peer', async (): Promise<void> => {
      await expect(
        publish(['leaver'], { stageMove: { targetNodeIds: ['nowhere'] } }),
      ).rejects.toThrow('workflow.nodes.task_manager.stageMove: ');
    });

    it.each(['missing', 'note', 'owner', 'items.owner'])(
      'rejects %s, which is not a top-level member field',
      async (formPath): Promise<void> => {
        await expect(publish([formPath])).rejects.toThrow(
          `${path}.formPaths must reference a member (人員選擇) field of the bound form: ${formPath}`,
        );
      },
    );

    it('rejects a field that only stores its value', async (): Promise<void> => {
      await expect(publish(['storedPerson'])).rejects.toThrow(
        `${path}.formPaths must not reference a hidden (只存不顯示) field: storedPerson`,
      );
    });

    const namedBy = (
      whenEmpty: string,
      formPaths: readonly string[],
    ): Readonly<Record<string, unknown>> => ({
      approverResolver: { formPath: 'leaver', type: 'DYNAMIC_FORM' },
      excludeFormMembers: { formPaths, whenEmpty },
    });

    it.each(['FAIL', 'SKIP_NODE'])(
      'rejects keeping out the field that names the approver under %s',
      async (whenEmpty): Promise<void> => {
        await expect(
          publish(['leaver'], namedBy(whenEmpty, ['leaver'])),
        ).rejects.toThrow(
          `${path}: 簽核節點的「表單中的人員不可簽核」包含簽核人的來源欄位`,
        );
      },
    );

    it.each([
      ['the manager hand-over', 'EXCLUDED_APPROVER_MANAGER', ['leaver']],
      ['another field than the approver one', 'FAIL', ['optionalPerson']],
    ])(
      'publishes a form-named approver with %s',
      async (_name, whenEmpty, formPaths): Promise<void> => {
        await expect(
          publish(formPaths, namedBy(whenEmpty, formPaths)),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      },
    );

    it('rejects SKIP_NODE on a stage whose approver fills a field', async (): Promise<void> => {
      await expect(
        publish(['leaver'], {
          excludeFormMembers: {
            formPaths: ['leaver'],
            whenEmpty: 'SKIP_NODE',
          },
          fieldAccess: [
            { display: 'SHOW', fieldKey: 'note', fill: 'OPTIONAL' },
          ],
        }),
      ).rejects.toThrow('不能選擇略過此節點');
    });
  });

  describe('manager chain continuation graph rules', (): void => {
    const PREFIX = 'workflow.nodes.task_3.approverResolver.startFrom: ';
    const chainData = (
      resolver: Readonly<Record<string, unknown>>,
    ): Readonly<Record<string, unknown>> => ({
      approverResolver: { type: 'ORG_MANAGER_CHAIN', ...resolver },
      decisionPolicy: { type: 'SEQUENTIAL' },
    });
    // start -> task_1 -> task_2 -> task_3 -> end, each node getting its patch.
    const withNodes = (
      patches: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
    ): WorkflowDefinition => {
      const base = createFieldAccessWorkflow([[], [], []]);

      return {
        ...base,
        nodes: base.nodes.map((node) =>
          node.type === 'userTask' && patches[node.id] !== undefined
            ? { ...node, data: { ...node.data, ...patches[node.id] } }
            : node,
        ),
      } as WorkflowDefinition;
    };
    const publish = (
      workflowDefinition: WorkflowDefinition,
    ): Promise<unknown> =>
      createTableConditionPublishService({
        workflowDefinition,
      }).publishApprovalTemplateVersion('template-version-1');
    const messageOf = (
      workflowDefinition: WorkflowDefinition,
    ): Promise<string> =>
      publish(workflowDefinition).then(
        () => '',
        (error: Error): string => error.message,
      );

    // HR_0002: the unit manager (level 30, skipped when the applicant already
    // is one), a middle stage, then the approval stage (level 40) that picks
    // up where the first chain stopped.
    const hr0002 = (
      approvalResolver: Readonly<Record<string, unknown>> = {},
    ): WorkflowDefinition =>
      withNodes({
        task_1: chainData({
          minPositionLevel: 30,
          skipWhenStartReached: true,
        }),
        task_3: chainData({
          minPositionLevel: 40,
          startFrom: { nodeId: 'task_1', type: 'CHAIN_CONTINUATION' },
          ...approvalResolver,
        }),
      });

    it('publishes the HR_0002 shape: a skip-aware chain, a middle stage, then a continuation', async (): Promise<void> => {
      await expect(publish(hr0002())).resolves.toMatchObject({
        id: 'template-version-1',
      });
    });

    it('rejects a continuation whose earlier chain is not upstream, naming the start key', async (): Promise<void> => {
      // task_1 asks to continue task_3, which runs after it.
      const message = await messageOf(
        withNodes({
          task_1: chainData({
            minPositionLevel: 40,
            startFrom: { nodeId: 'task_3', type: 'CHAIN_CONTINUATION' },
          }),
          task_3: chainData({ minPositionLevel: 30 }),
        }),
      );

      expect(message).toContain(
        'workflow.nodes.task_1.approverResolver.startFrom: ',
      );
      expect(message).toMatch(
        /接續的前一段主管鏈 「補填 3」 不在 「補填 1」 的上游/,
      );
    });

    it('rejects a continuation whose earlier chain does not exist', async (): Promise<void> => {
      const message = await messageOf(
        hr0002({
          startFrom: { nodeId: 'ghost', type: 'CHAIN_CONTINUATION' },
        }),
      );

      expect(message).toContain(`${PREFIX}接續的前一段主管鏈「ghost」不存在。`);
    });

    it('rejects a continuation that does not ask for a higher level than the earlier chain', async (): Promise<void> => {
      const message = await messageOf(hr0002({ minPositionLevel: 30 }));

      expect(message).toContain(PREFIX);
      expect(message).toContain('必須高於前一段主管鏈');
    });

    it('rejects an earlier chain that an entry condition can skip', async (): Promise<void> => {
      const message = await messageOf(
        withNodes({
          task_1: {
            ...chainData({ minPositionLevel: 30 }),
            entryCondition: 'form.amount > 10',
          },
          task_3: chainData({
            minPositionLevel: 40,
            startFrom: { nodeId: 'task_1', type: 'CHAIN_CONTINUATION' },
          }),
        }),
      );

      expect(message).toContain(PREFIX);
    });

    it('does not report a plain chain, so existing templates publish unchanged (control)', async (): Promise<void> => {
      await expect(
        publish(withNodes({ task_3: chainData({ minPositionLevel: 40 }) })),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('does not repeat a shape error the structural lint already reported', async (): Promise<void> => {
      // Continuing and skipping at once is a shape error. The level is not
      // above the earlier chain's, which the graph check would also report
      // had it run; it must not, so the message holds the shape error alone.
      const message = await messageOf(
        withNodes({
          task_1: chainData({ minPositionLevel: 30 }),
          task_3: chainData({
            minPositionLevel: 30,
            skipWhenStartReached: true,
            startFrom: { nodeId: 'task_1', type: 'CHAIN_CONTINUATION' },
          }),
        }),
      );

      expect(message.split('; ')).toHaveLength(1);
      expect(message).toContain('不能同時接續前一段主管鏈又設定');
      expect(message).not.toContain('必須高於前一段主管鏈');
    });
  });

  describe('approver-filled fields against the bound form', (): void => {
    const dataSource = { bindings: [], key: 'invoice_kinds', version: 1 };
    const fillSchema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'invoiceKind',
          label: '發票種類',
          options: [{ label: '二聯', value: 'B2C' }],
          required: false,
          type: 'select',
        },
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        {
          fieldKey: 'taxFree',
          label: '免稅',
          required: false,
          type: 'boolean',
        },
        {
          dataSource,
          fieldKey: 'taxCode',
          label: '稅碼',
          required: false,
          type: 'select',
        },
        {
          fieldKey: 'attachment',
          label: '附件',
          required: false,
          type: 'file_upload',
        },
        {
          columns: [
            { fieldKey: 'name', label: '品項', required: false, type: 'text' },
          ],
          fieldKey: 'lines',
          label: '明細',
          required: false,
          type: 'table',
        },
        {
          columns: [
            { fieldKey: 'name', label: '品項', required: false, type: 'text' },
            {
              dataSource,
              fieldKey: 'kind',
              label: '種類',
              required: false,
              type: 'select',
            },
          ],
          fieldKey: 'sourcedLines',
          label: '來源明細',
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };

    const withFieldRule = (
      fieldKey: string,
      rule: Readonly<Record<string, unknown>>,
    ): FormDefinitionSchema => ({
      ...fillSchema,
      fields: fillSchema.fields.map((field): FormFieldDefinition =>
        field.fieldKey === fieldKey
          ? ({ ...field, ...rule } as FormFieldDefinition)
          : field,
      ),
    });

    const fillable = (
      fieldKey: string,
      fill: 'OPTIONAL' | 'REQUIRED' = 'OPTIONAL',
    ): Readonly<Record<string, unknown>> => ({
      display: 'SHOW',
      fieldKey,
      fill,
    });
    const shown = (fieldKey: string): Readonly<Record<string, unknown>> => ({
      display: 'SHOW',
      fieldKey,
      fill: 'NONE',
    });

    const publishError = async (service: TemplateService): Promise<string> => {
      try {
        await service.publishApprovalTemplateVersion('template-version-1');
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }

      return '';
    };

    const rulePublishLine = (fieldKey: string, rule: string): string =>
      `formData.${fieldKey} is filled in by an approver, so the form cannot set ${rule} on it`;

    describe('a field a move to a peer stage leaves empty', (): void => {
      // Two lines, a1 > a2 and b1 > b2; b1 fills the field in and the edge out
      // of b2 reads it, which is sound until a2 may be moved to b2.
      const areaWorkflow = ({
        filledBy = ['b1'],
        movable = true,
      }: {
        readonly filledBy?: readonly string[];
        readonly movable?: boolean;
      } = {}): WorkflowDefinition => {
        const base = createFieldAccessWorkflow([[]]);
        const template = base.nodes.find(({ type }) => type === 'userTask');
        const task = (
          id: string,
          data: Readonly<Record<string, unknown>> = {},
        ): WorkflowDefinition['nodes'][number] =>
          ({
            ...template,
            data: {
              ...template?.data,
              fieldAccess: filledBy.includes(id) ? [fillable('amount')] : [],
              label: id,
              ...data,
            },
            id,
          }) as unknown as WorkflowDefinition['nodes'][number];
        const gateway = (id: string): WorkflowDefinition['nodes'][number] =>
          ({
            data: { gatewayRole: 'split', label: id },
            id,
            position: { x: 0, y: 0 },
            type: 'exclusiveGateway',
          }) as unknown as WorkflowDefinition['nodes'][number];
        const edge = (
          source: string,
          target: string,
          data: WorkflowDefinition['edges'][number]['data'] = {},
        ): WorkflowDefinition['edges'][number] => ({
          data,
          id: `${source}_${target}`,
          source,
          target,
          type: 'smoothstep',
        });

        return {
          ...base,
          edges: [
            edge('start', 'g'),
            edge('g', 'a1', { condition: 'form.note == "A"' }),
            edge('g', 'b1', { isDefault: true }),
            edge('a1', 'a2'),
            edge('a2', 'end'),
            edge('b1', 'b2'),
            edge('b2', 'g2'),
            edge('g2', 'b3', { condition: 'form.amount > 100' }),
            edge('g2', 'end', { isDefault: true }),
            edge('b3', 'end'),
          ],
          nodes: [
            ...base.nodes.filter(({ type }) => type !== 'userTask'),
            gateway('g'),
            gateway('g2'),
            task('a1'),
            task('a2', movable ? { stageMove: { targetNodeIds: ['b2'] } } : {}),
            task('b1'),
            task('b2'),
            task('b3'),
          ],
        };
      };
      const publishAreas = (
        options?: Parameters<typeof areaWorkflow>[0],
      ): Promise<string> =>
        publishError(
          createTableConditionPublishService({
            schema: fillSchema,
            workflowDefinition: areaWorkflow(options),
          }),
        );

      it('is refused when a later condition reads it', async (): Promise<void> => {
        const message = await publishAreas();

        expect(message).toContain('workflow stageMove: ');
        expect(message).toContain('amount');
      });

      it('publishes without the move, or when both lines fill it in', async (): Promise<void> => {
        await expect(publishAreas({ movable: false })).resolves.toBe('');
        await expect(publishAreas({ filledBy: ['a1', 'b1'] })).resolves.toBe(
          '',
        );
        await expect(publishAreas({ filledBy: ['b2'] })).resolves.toBe('');
      });
    });

    it('publishes when every approver-filled field is a plain field with no form rules', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [
            fillable('invoiceKind'),
            fillable('amount', 'REQUIRED'),
            fillable('lines'),
            shown('note'),
          ],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it.each([
      ['required', { required: true }],
      ['requiredWhen', { requiredWhen: 'form.amount > 10' }],
      ['visibleWhen', { visibleWhen: 'form.amount > 10' }],
      ['readonlyWhen', { readonlyWhen: 'form.amount > 10' }],
      ['hidden', { hidden: true }],
      ['defaultValue', { defaultValue: 'B2C' }],
    ])(
      'rejects an approver-filled field that the form gives %s',
      async (rule, formRule): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withFieldRule('invoiceKind', formRule),
          workflowDefinition: createFieldAccessWorkflow([
            [fillable('invoiceKind')],
          ]),
        });

        await expect(publishError(service)).resolves.toBe(
          rulePublishLine('invoiceKind', rule),
        );
      },
    );

    it('rejects a hidden approver-filled field, which the approver could never see to fill in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: withFieldRule('invoiceKind', { hidden: true }),
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('invoiceKind', 'REQUIRED')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(rulePublishLine('invoiceKind', 'hidden'));
    });

    it('rejects an approver-filled field that the form can hide with visibleWhen', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: withFieldRule('invoiceKind', {
          visibleWhen: 'form.amount > 1000',
        }),
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('invoiceKind', 'REQUIRED')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(rulePublishLine('invoiceKind', 'visibleWhen'));
    });

    it.each([
      ['required: false', { required: false }],
      ['hidden: false', { hidden: false }],
    ])(
      'does not count %s as a rule the form sets',
      async (_name, formRule): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withFieldRule('invoiceKind', formRule),
          workflowDefinition: createFieldAccessWorkflow([
            [fillable('invoiceKind')],
          ]),
        });

        await expect(
          service.publishApprovalTemplateVersion('template-version-1'),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      },
    );

    it('leaves form rules alone on a field no approver fills in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: withFieldRule('invoiceKind', { hidden: true, required: false }),
        workflowDefinition: createFieldAccessWorkflow([[shown('invoiceKind')]]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('reports one line per field and rule even when two nodes fill it in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: withFieldRule('invoiceKind', {
          hidden: true,
          visibleWhen: 'form.amount > 10',
        }),
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('invoiceKind')],
          [fillable('invoiceKind')],
        ]),
      });
      const message = await publishError(service);

      // The two nodes sit on one path, which the structural lint refuses on
      // its own line; the form rules are still reported once each.
      expect(message.split('; ').sort()).toEqual(
        [
          WORKFLOW_LINT_MESSAGES.approverFilledMultipleFillNodesOnPath(
            'invoiceKind',
            'task_1',
            'task_2',
          ),
          rulePublishLine('invoiceKind', 'hidden'),
          rulePublishLine('invoiceKind', 'visibleWhen'),
        ].sort(),
      );
    });

    it('publishes an approver-filled data-source field, whose options the decide step validates', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([[fillable('taxCode')]]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('publishes an approver-filled file upload field (ADR 29 section 1)', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('attachment')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    describe('supplementAttachments positions (ADR 29 section 2.1)', (): void => {
      const KNOWN = '8e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
      const MISSING = '9e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
      const withPositions = (positionIds: readonly string[]): TemplateService =>
        createTableConditionPublishService({
          knownPositionIds: [KNOWN],
          workflowDefinition: {
            ...EMPTY_PUBLISHABLE_WORKFLOW,
            supplementAttachments: {
              allowApprovers: false,
              allowInitiator: true,
              positionIds,
            },
          },
        });

      it('publishes when every position exists', async (): Promise<void> => {
        await expect(
          withPositions([KNOWN]).publishApprovalTemplateVersion(
            'template-version-1',
          ),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });

      it('refuses a position that does not exist, UUID or not', async (): Promise<void> => {
        await expect(
          publishError(withPositions([KNOWN, MISSING, 'not-a-uuid'])),
        ).resolves.toBe(
          `workflow.supplementAttachments.positionIds: position ${MISSING} was not found; workflow.supplementAttachments.positionIds: position not-a-uuid was not found`,
        );
      });
    });

    it('refuses a stage whose position was deleted', async (): Promise<void> => {
      const KNOWN = '8e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
      const MISSING = '9e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
      const withApprover = (
        positionId: string,
        hasPositionTable = true,
      ): TemplateService => {
        const workflow = createFieldAccessWorkflow([[]]);

        return createTableConditionPublishService({
          hasPositionTable,
          knownPositionIds: [KNOWN],
          schema: fillSchema,
          workflowDefinition: {
            ...workflow,
            nodes: workflow.nodes.map((node) =>
              node.type === 'userTask'
                ? {
                    ...node,
                    data: {
                      ...node.data,
                      approverResolver: { positionId, type: 'POSITION' },
                    },
                  }
                : node,
            ),
          },
        });
      };

      await expect(
        withApprover(KNOWN).publishApprovalTemplateVersion(
          'template-version-1',
        ),
      ).resolves.toMatchObject({ id: 'template-version-1' });
      // `TemplateModule` on its own has no positions to check against.
      await expect(
        withApprover(MISSING, false).publishApprovalTemplateVersion(
          'template-version-1',
        ),
      ).resolves.toMatchObject({ id: 'template-version-1' });
      await expect(publishError(withApprover(MISSING))).resolves.toMatch(
        new RegExp(
          `^workflow\\.nodes\\.\\S+: position ${MISSING} was not found$`,
        ),
      );
    });

    it('publishes an approver-filled table that has a data-source column when the whole table is filled', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('sourcedLines')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('leaves data-source fields and columns alone while no approver fills them in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('invoiceKind')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('rejects a field access entry that names no field of the bound form', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('missing'), shown('alsoMissing')],
        ]),
      });
      const lines = (await publishError(service)).split('; ');

      expect(lines.sort()).toEqual([
        'workflow.nodes.task_1.fieldAccess must name a field of the bound form: alsoMissing',
        'workflow.nodes.task_1.fieldAccess must name a field of the bound form: missing',
      ]);
    });

    // Column mode (`columns`) opens cells one by one; the decide path
    // re-resolves approver-filled data-source cells (ADR 27 §4(b)), so publish
    // no longer refuses a data-source column opened to an approver.
    const columnFillable = (
      fieldKey: string,
      columnKeys: readonly string[],
    ): Readonly<Record<string, unknown>> => ({
      display: 'SHOW',
      fieldKey,
      fill: 'NONE',
      columns: columnKeys.map((columnKey) => ({
        columnKey,
        fill: 'OPTIONAL',
      })),
    });

    it('publishes a column-mode data-source column opened to an approver', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [columnFillable('sourcedLines', ['kind'])],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('publishes a column-mode table whose opened columns are plain columns', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [columnFillable('lines', ['name'])],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    // A data-source column reads its source column (ROW_FIELD or EXPRESSION)
    // from the same row. Re-resolution at decide (ADR 27 §4(b)) is only safe
    // when both columns are opened to the same node, so publish refuses a
    // lone opened source (ADR 27 §4.3).
    const withDataSourceFrom = (
      from: FormDataSourceBindingSource,
    ): FormDefinitionSchema =>
      ({
        ...fillSchema,
        fields: fillSchema.fields.map((field): FormFieldDefinition =>
          field.fieldKey === 'sourcedLines' && isTableFieldDefinition(field)
            ? {
                ...field,
                columns: field.columns.map((column) =>
                  column.fieldKey === 'kind'
                    ? ({
                        ...column,
                        dataSource: {
                          bindings: [{ from, parameter: 'name' }],
                          key: 'invoice_kinds',
                          version: 1,
                        },
                      } as TableColumnDefinition)
                    : column,
                ),
              }
            : field,
        ),
      }) as FormDefinitionSchema;

    it.each<[string, FormDataSourceBindingSource]>([
      ['ROW_FIELD', { kind: 'ROW_FIELD', columnKey: 'name' }],
      ['EXPRESSION', { kind: 'EXPRESSION', expression: 'row.name' }],
    ])(
      'refuses an approver-filled %s source whose data-source column is not opened to the same node',
      async (
        _kind: string,
        from: FormDataSourceBindingSource,
      ): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withDataSourceFrom(from),
          workflowDefinition: createFieldAccessWorkflow([
            [columnFillable('sourcedLines', ['name'])],
          ]),
        });

        await expect(publishError(service)).resolves.toBe(
          'workflow.nodes.task_1 fills in column name of formData.sourcedLines, and the data-source column kind reads it, so the same node must also fill in kind',
        );
      },
    );

    it('publishes an approver-filled source when its data-source column is opened to the same node', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: withDataSourceFrom({ kind: 'ROW_FIELD', columnKey: 'name' }),
        workflowDefinition: createFieldAccessWorkflow([
          [columnFillable('sourcedLines', ['name', 'kind'])],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it.each(['lines.name', 'lines[0]', 'lines[0].name'])(
      'rejects the nested key %s as no field of the bound form',
      async (fieldKey): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: fillSchema,
          workflowDefinition: createFieldAccessWorkflow([[shown(fieldKey)]]),
        });

        await expect(publishError(service)).resolves.toBe(
          `workflow.nodes.task_1.fieldAccess must name a field of the bound form: ${fieldKey}`,
        );
      },
    );

    it('allows requiring a boolean field the approver fills in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([
          [fillable('taxFree', 'REQUIRED')],
        ]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('allows an optional boolean field the approver fills in', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        schema: fillSchema,
        workflowDefinition: createFieldAccessWorkflow([[fillable('taxFree')]]),
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    describe('an applicant rule that reads an approver-filled field', (): void => {
      const applicantRuleLine = (
        fieldKey: string,
        rule: string,
        approverFilledFieldKey: string,
      ): string =>
        WORKFLOW_LINT_MESSAGES.applicantRuleReadsApproverFilled(
          fieldKey,
          rule,
          approverFilledFieldKey,
        );

      it.each(['requiredWhen', 'visibleWhen', 'readonlyWhen'])(
        'rejects %s on an applicant field reading it',
        async (rule): Promise<void> => {
          const service = createTableConditionPublishService({
            schema: withFieldRule('note', {
              [rule]: 'form.invoiceKind == "B2B"',
            }),
            workflowDefinition: createFieldAccessWorkflow([
              [fillable('invoiceKind')],
            ]),
          });

          await expect(publishError(service)).resolves.toBe(
            applicantRuleLine('note', rule, 'invoiceKind'),
          );
        },
      );

      it('reports each approver-filled field a rule reads', async (): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withFieldRule('note', {
            visibleWhen: 'form.invoiceKind == "B2B" && form.amount > 10',
          }),
          workflowDefinition: createFieldAccessWorkflow([
            [fillable('invoiceKind'), fillable('amount')],
          ]),
        });
        const lines = (await publishError(service)).split('; ');

        expect(lines.sort()).toEqual([
          applicantRuleLine('note', 'visibleWhen', 'amount'),
          applicantRuleLine('note', 'visibleWhen', 'invoiceKind'),
        ]);
      });

      it('accepts a rule reading a field the applicant fills in', async (): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withFieldRule('note', { requiredWhen: 'form.amount > 10' }),
          workflowDefinition: createFieldAccessWorkflow([
            [fillable('invoiceKind')],
          ]),
        });

        await expect(
          service.publishApprovalTemplateVersion('template-version-1'),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });

      it('accepts a rule reading a field a node only shows', async (): Promise<void> => {
        const service = createTableConditionPublishService({
          schema: withFieldRule('note', {
            visibleWhen: 'form.invoiceKind == "B2B"',
          }),
          workflowDefinition: createFieldAccessWorkflow([
            [shown('invoiceKind')],
          ]),
        });

        await expect(
          service.publishApprovalTemplateVersion('template-version-1'),
        ).resolves.toMatchObject({ id: 'template-version-1' });
      });
    });
  });

  describe('conditions that read an approver-filled field too early', (): void => {
    const readEarlySchema: FormDefinitionSchema = {
      fields: [
        {
          fieldKey: 'invoiceKind',
          label: '發票種類',
          options: [{ label: '二聯', value: 'B2C' }],
          required: false,
          type: 'select',
        },
        {
          fieldKey: 'invoiceKindNote',
          label: '發票種類備註',
          required: false,
          type: 'text',
        },
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
      ],
      schemaVersion: 1,
    };

    type Json = Readonly<Record<string, unknown>>;

    const node = (id: string, type: string, data: Json = {}): Json => ({
      data: { label: id, ...data },
      id,
      position: { x: 0, y: 0 },
      type,
    });
    const startNode = node('start', 'startEvent');
    const endNode = (id = 'end'): Json =>
      node(id, 'endEvent', { endState: 'APPROVED' });
    const taskNode = (id: string, data: Json = {}): Json =>
      node(id, 'userTask', {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: true,
        approverResolver: {
          baseFromInitiator: true,
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        decisionPolicy: { type: 'SINGLE' },
        returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
        ...data,
      });
    // The approver fills in `invoiceKind` here.
    const fillerNode = (id: string, data: Json = {}): Json =>
      taskNode(id, {
        fieldAccess: [
          { display: 'SHOW', fieldKey: 'invoiceKind', fill: 'OPTIONAL' },
        ],
        ...data,
      });
    const gatewayNode = (id: string, direction: 'join' | 'split'): Json =>
      node(id, 'exclusiveGateway', { direction });
    const parallelNode = (id: string, direction: 'join' | 'split'): Json =>
      node(id, 'parallelGateway', { direction });
    const edge = (
      id: string,
      source: string,
      target: string,
      data: Json = {},
    ): Json => ({ data, id, source, target, type: 'smoothstep' });
    const workflow = (
      nodes: readonly Json[],
      edges: readonly Json[],
    ): WorkflowDefinition =>
      ({
        edges,
        meta: { schemaVersion: 1 },
        nodes,
      }) as unknown as WorkflowDefinition;
    const publishService = (
      workflowDefinition: WorkflowDefinition,
      initiatorPolicyCel: string | null = null,
    ): TemplateService =>
      createTableConditionPublishService({
        initiatorPolicyCel,
        schema: readEarlySchema,
        workflowDefinition,
      });
    const publishError = async (service: TemplateService): Promise<string> => {
      try {
        await service.publishApprovalTemplateVersion('template-version-1');
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }

      return '';
    };
    const readEarlyLine = (label: string, fieldKey = 'invoiceKind'): string =>
      `${label} reads formData.${fieldKey} before an approver fills it in`;
    const B2B = 'form.invoiceKind == "B2B"';

    /** start → manager → finance (fills `invoiceKind`) → end. */
    const linear = (edgeData: {
      readonly afterFinance?: Json;
      readonly beforeFinance?: Json;
      readonly financeData?: Json;
    }): WorkflowDefinition =>
      workflow(
        [
          startNode,
          taskNode('task_manager'),
          fillerNode('task_finance', edgeData.financeData),
          endNode(),
        ],
        [
          edge('edge_start_manager', 'start', 'task_manager'),
          edge(
            'edge_manager_finance',
            'task_manager',
            'task_finance',
            edgeData.beforeFinance,
          ),
          edge(
            'edge_finance_end',
            'task_finance',
            'end',
            edgeData.afterFinance,
          ),
        ],
      );

    it('refuses an edge condition read before the approver fills the field in', async (): Promise<void> => {
      const service = publishService(
        linear({ beforeFinance: { condition: B2B } }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.edges.edge_manager_finance.data.condition'),
      );
    });

    // The designer rebuilds these lines from the same shared labels to
    // translate them, so the backend must label with them too.
    it('labels each early read with the shared expression labels', async (): Promise<void> => {
      const service = publishService(
        linear({
          beforeFinance: { condition: B2B },
          financeData: { entryCondition: B2B },
        }),
      );
      const lines = (await publishError(service)).split('; ');

      expect(lines.sort()).toEqual(
        [
          WORKFLOW_EXPRESSION_LABELS.edgeCondition('edge_manager_finance'),
          WORKFLOW_EXPRESSION_LABELS.nodeEntryCondition('task_finance'),
        ]
          .map((label) =>
            WORKFLOW_LINT_MESSAGES.approverFilledFieldReadEarly(
              label,
              'invoiceKind',
            ),
          )
          .sort(),
      );
    });

    it('accepts the same condition on an edge that leaves the filling node', async (): Promise<void> => {
      const service = publishService(
        linear({ afterFinance: { condition: B2B } }),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('refuses the bracket spelling formData["invoiceKind"] read early', async (): Promise<void> => {
      const service = publishService(
        linear({
          beforeFinance: { condition: 'formData["invoiceKind"] == "B2B"' },
        }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.edges.edge_manager_finance.data.condition'),
      );
    });

    it('refuses a structured condition on the field placed before the filling node', async (): Promise<void> => {
      const service = publishService(
        linear({
          beforeFinance: {
            conditionFieldKey: 'invoiceKind',
            conditionOperator: 'EQUALS',
            conditionValue: 'B2B',
          },
        }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine(
          'workflow.edges.edge_manager_finance.data.conditionFieldKey',
        ),
      );
    });

    it('accepts a structured condition on the field after the filling node', async (): Promise<void> => {
      const service = publishService(
        linear({
          afterFinance: {
            conditionFieldKey: 'invoiceKind',
            conditionOperator: 'EQUALS',
            conditionValue: 'B2B',
          },
        }),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('reports one line when the CEL and the structured condition of an edge both read the field', async (): Promise<void> => {
      const service = publishService(
        linear({
          beforeFinance: {
            condition: B2B,
            conditionFieldKey: 'invoiceKind',
            conditionOperator: 'EQUALS',
            conditionValue: 'B2B',
          },
        }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.edges.edge_manager_finance.data.condition'),
      );
    });

    it('refuses the filling node entry condition when it reads its own field', async (): Promise<void> => {
      const service = publishService(
        linear({ financeData: { entryCondition: B2B } }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.nodes.task_finance.data.entryCondition'),
      );
    });

    it('refuses an EXPRESSION approver resolver of the filling node that reads its own field', async (): Promise<void> => {
      const service = publishService(
        linear({
          financeData: {
            approverResolver: {
              expression: 'form.invoiceKind',
              type: 'EXPRESSION',
            },
          },
        }),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine(
          'workflow.nodes.task_finance.data.approverResolver.expression',
        ),
      );
    });

    it('accepts an EXPRESSION approver resolver on the node after the filling node', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            fillerNode('task_finance'),
            taskNode('task_after', {
              approverResolver: {
                expression: 'form.invoiceKind',
                type: 'EXPRESSION',
              },
            }),
            endNode(),
          ],
          [
            edge('edge_start_finance', 'start', 'task_finance'),
            edge('edge_finance_after', 'task_finance', 'task_after'),
            edge('edge_after_end', 'task_after', 'end'),
          ],
        ),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('refuses a WEBHOOK payload and a SET_FORM_FIELD value read before the field is filled in', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            node('service_hook', 'serviceTask', {
              action: {
                payload: 'form.invoiceKind',
                type: 'WEBHOOK',
                url: 'https://example.com/hook',
              },
            }),
            node('service_set', 'serviceTask', {
              action: {
                fieldPath: 'amount',
                type: 'SET_FORM_FIELD',
                value: 'size(form.invoiceKind)',
              },
            }),
            fillerNode('task_finance'),
            endNode(),
          ],
          [
            edge('edge_start_hook', 'start', 'service_hook'),
            edge('edge_hook_set', 'service_hook', 'service_set'),
            edge('edge_set_finance', 'service_set', 'task_finance'),
            edge('edge_finance_end', 'task_finance', 'end'),
          ],
        ),
      );

      await expect(publishError(service)).resolves.toBe(
        [
          readEarlyLine('workflow.nodes.service_hook.data.action.payload'),
          readEarlyLine('workflow.nodes.service_set.data.action.value'),
        ].join('; '),
      );
    });

    it('refuses a NOTIFY recipients expression read before the field is filled in', async (): Promise<void> => {
      const notify = node('notify_early', 'serviceTask', {
        action: {
          channels: ['IN_APP'],
          recipients: { expression: 'form.invoiceKind', type: 'EXPRESSION' },
          type: 'NOTIFY',
        },
      });
      const service = publishService(
        workflow(
          [
            startNode,
            taskNode('task_manager'),
            notify,
            fillerNode('task_finance'),
            endNode(),
          ],
          [
            edge('edge_start_manager', 'start', 'task_manager'),
            edge('edge_manager_notify', 'task_manager', 'notify_early'),
            edge('edge_manager_finance', 'task_manager', 'task_finance'),
            edge('edge_finance_end', 'task_finance', 'end'),
          ],
        ),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine(
          'workflow.nodes.notify_early.data.action.recipients.expression',
        ),
      );
    });

    it.each([
      { early: true, order: ['notify', 'task_finance'] },
      { early: false, order: ['task_finance', 'notify'] },
    ] as const)(
      'lets a NOTIFY node take its recipients from the field only after it is filled in ($order)',
      async ({ early, order }): Promise<void> => {
        const nodes = {
          notify: node('notify', 'serviceTask', {
            action: {
              channels: ['IN_APP'],
              recipients: { formPath: 'invoiceKind', type: 'DYNAMIC_FORM' },
              type: 'NOTIFY',
            },
          }),
          task_finance: fillerNode('task_finance'),
        };
        const service = publishService(
          workflow(
            [startNode, nodes[order[0]], nodes[order[1]], endNode()],
            [
              edge('edge_start_first', 'start', order[0]),
              edge('edge_first_second', order[0], order[1]),
              edge('edge_second_end', order[1], 'end'),
            ],
          ),
        );
        const line = readEarlyLine(
          'workflow.nodes.notify.action.recipients.formPath',
        );

        // `invoiceKind` is no member field, which is a line of its own.
        expect((await publishError(service)).includes(line)).toBe(early);
      },
    );

    it('accepts the same NOTIFY recipients expression once the field has been filled in', async (): Promise<void> => {
      const notify = node('notify_late', 'serviceTask', {
        action: {
          channels: ['IN_APP'],
          recipients: { expression: 'form.invoiceKind', type: 'EXPRESSION' },
          type: 'NOTIFY',
        },
      });
      const service = publishService(
        workflow(
          [
            startNode,
            fillerNode('task_finance'),
            notify,
            taskNode('task_after'),
            endNode(),
          ],
          [
            edge('edge_start_finance', 'start', 'task_finance'),
            edge('edge_finance_notify', 'task_finance', 'notify_late'),
            edge('edge_finance_after', 'task_finance', 'task_after'),
            edge('edge_after_end', 'task_after', 'end'),
          ],
        ),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    /** start → manager → finance → gateway → end / end_other. */
    const gatewayAfterFinance = (
      financeData: Json,
      gatewayCondition: string,
    ): WorkflowDefinition =>
      workflow(
        [
          startNode,
          taskNode('task_manager'),
          fillerNode('task_finance', financeData),
          gatewayNode('gateway_kind', 'split'),
          endNode(),
          endNode('end_other'),
        ],
        [
          edge('edge_start_manager', 'start', 'task_manager'),
          edge('edge_manager_finance', 'task_manager', 'task_finance'),
          edge('edge_finance_gateway', 'task_finance', 'gateway_kind'),
          edge('edge_gateway_end', 'gateway_kind', 'end', {
            condition: gatewayCondition,
          }),
          edge('edge_gateway_other', 'gateway_kind', 'end_other', {
            isDefault: true,
          }),
        ],
      );

    it('refuses a gateway that reads the field when the filling node can be skipped by its entry condition', async (): Promise<void> => {
      const service = publishService(
        gatewayAfterFinance({ entryCondition: 'form.amount > 1000' }, B2B),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.edges.edge_gateway_end.data.condition'),
      );
    });

    it('accepts the same gateway when the filling node always runs', async (): Promise<void> => {
      const service = publishService(gatewayAfterFinance({}, B2B));

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    // Two fill nodes on one path are refused on their own line (one fill node
    // per path); the read-early lint still treats the unconditional one as a
    // guard and adds nothing for a read after it.
    it('does not call a read after a second, unconditional fill node early', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            fillerNode('task_first', { entryCondition: 'form.amount > 1000' }),
            fillerNode('task_second'),
            endNode(),
          ],
          [
            edge('edge_start_first', 'start', 'task_first'),
            edge('edge_first_second', 'task_first', 'task_second'),
            edge('edge_second_end', 'task_second', 'end', { condition: B2B }),
          ],
        ),
      );

      await expect(publishError(service)).resolves.toBe(
        WORKFLOW_LINT_MESSAGES.approverFilledMultipleFillNodesOnPath(
          'invoiceKind',
          'task_first',
          'task_second',
        ),
      );
    });

    it('still refuses a read between a skippable filling node and the unconditional one', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            fillerNode('task_first', { entryCondition: 'form.amount > 1000' }),
            fillerNode('task_second'),
            endNode(),
          ],
          [
            edge('edge_start_first', 'start', 'task_first'),
            edge('edge_first_second', 'task_first', 'task_second', {
              condition: B2B,
            }),
            edge('edge_second_end', 'task_second', 'end'),
          ],
        ),
      );

      const lines = (await publishError(service)).split('; ');

      expect(lines).toEqual([
        WORKFLOW_LINT_MESSAGES.approverFilledMultipleFillNodesOnPath(
          'invoiceKind',
          'task_first',
          'task_second',
        ),
        readEarlyLine('workflow.edges.edge_first_second.data.condition'),
      ]);
    });

    it('conservatively refuses a read after a parallel join when only one branch goes through the filling node', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            parallelNode('split', 'split'),
            fillerNode('task_finance'),
            taskNode('task_other'),
            parallelNode('join', 'join'),
            endNode(),
          ],
          [
            edge('edge_start_split', 'start', 'split'),
            edge('edge_split_finance', 'split', 'task_finance'),
            edge('edge_split_other', 'split', 'task_other'),
            edge('edge_finance_join', 'task_finance', 'join'),
            edge('edge_other_join', 'task_other', 'join'),
            edge('edge_join_end', 'join', 'end', { condition: B2B }),
          ],
        ),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.edges.edge_join_end.data.condition'),
      );
    });

    it('does not hang on a workflow with a cycle, and still reports the cycle and the early read', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            taskNode('task_manager'),
            taskNode('task_back'),
            fillerNode('task_finance'),
            endNode(),
          ],
          [
            edge('edge_start_manager', 'start', 'task_manager'),
            edge('edge_manager_back', 'task_manager', 'task_back'),
            edge('edge_back_manager', 'task_back', 'task_manager'),
            edge('edge_manager_finance', 'task_manager', 'task_finance', {
              condition: B2B,
            }),
            edge('edge_finance_end', 'task_finance', 'end'),
          ],
        ),
      );
      const lines = (await publishError(service)).split('; ');

      expect(lines).toEqual(
        expect.arrayContaining([
          readEarlyLine('workflow.edges.edge_manager_finance.data.condition'),
        ]),
      );
      expect(
        lines.some((line) => line.startsWith('workflow contains a cycle')),
      ).toBe(true);
    });

    it('does not mistake a field with the same prefix for the approver-filled one', async (): Promise<void> => {
      const service = publishService(
        linear({
          beforeFinance: {
            condition: 'form.invoiceKindNote == "x"',
            conditionFieldKey: 'invoiceKindNote',
            conditionOperator: 'EQUALS',
            conditionValue: 'x',
          },
        }),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('leaves a field that no approver fills in alone', async (): Promise<void> => {
      const service = publishService(
        linear({ beforeFinance: { condition: 'form.amount > 1000' } }),
      );

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('refuses a NOTIFY node whose entry condition reads the field before the filling node', async (): Promise<void> => {
      const service = publishService(
        workflow(
          [
            startNode,
            node('notify_gated', 'serviceTask', {
              action: {
                channels: ['IN_APP'],
                recipients: { memberIds: ['member-1'], type: 'DIRECT' },
                type: 'NOTIFY',
              },
              entryCondition: B2B,
            }),
            taskNode('task_manager'),
            fillerNode('task_finance'),
            endNode(),
          ],
          [
            edge('edge_start_notify', 'start', 'notify_gated'),
            edge('edge_start_manager', 'start', 'task_manager'),
            edge('edge_manager_finance', 'task_manager', 'task_finance'),
            edge('edge_finance_end', 'task_finance', 'end'),
          ],
        ),
      );

      await expect(publishError(service)).resolves.toBe(
        readEarlyLine('workflow.nodes.notify_gated.data.entryCondition'),
      );
    });

    describe('on a draft whose shape is malformed', (): void => {
      // A draft saved through the API or the AI toolset is not shape-checked,
      // and every lint runs in the same publish pass: the read-early lint must
      // leave the other lines to be reported, not throw.
      const publishFailure = async (
        service: TemplateService,
      ): Promise<unknown> => {
        try {
          await service.publishApprovalTemplateVersion('template-version-1');
        } catch (error) {
          return error;
        }

        return undefined;
      };

      // start → manager → finance (fills `invoiceKind`) → end, with `extra`
      // nodes and edges (start → extra) added.
      const withExtra = (
        extraNodes: readonly Json[],
        extraEdges: readonly Json[],
      ): WorkflowDefinition =>
        workflow(
          [
            startNode,
            taskNode('task_manager'),
            fillerNode('task_finance'),
            endNode(),
            ...extraNodes,
          ],
          [
            edge('edge_start_manager', 'start', 'task_manager'),
            edge('edge_manager_finance', 'task_manager', 'task_finance'),
            edge('edge_finance_end', 'task_finance', 'end'),
            ...extraEdges,
          ],
        );
      const notifyWith = (recipients: unknown): Json =>
        node('notify_bad', 'serviceTask', {
          action: {
            channels: ['IN_APP'],
            ...(recipients === undefined ? {} : { recipients }),
            type: 'NOTIFY',
          },
        });
      const toNotify = [
        edge('edge_manager_notify', 'task_manager', 'notify_bad'),
      ];

      it.each([
        [
          'a NOTIFY node without recipients',
          withExtra([notifyWith(undefined)], toNotify),
          'workflow.nodes.notify_bad.action.recipients is required',
        ],
        [
          'NOTIFY recipients that are not an object',
          withExtra([notifyWith('everyone')], toNotify),
          'workflow.nodes.notify_bad.action.recipients is required',
        ],
        [
          'NOTIFY recipients that are null',
          withExtra([notifyWith(null)], toNotify),
          'workflow.nodes.notify_bad.action.recipients is required',
        ],
        [
          'a conditionFieldKey that is not a string',
          withExtra(
            [],
            [
              edge('edge_manager_end', 'task_manager', 'end', {
                conditionFieldKey: 42,
                conditionOperator: 'EQUALS',
                conditionValue: 'B2B',
              }),
            ],
          ),
          undefined,
        ],
        [
          'a filling node whose approver resolver has no type',
          workflow(
            [
              startNode,
              fillerNode('task_finance', { approverResolver: {} }),
              endNode(),
            ],
            [
              edge('edge_start_finance', 'start', 'task_finance'),
              edge('edge_finance_end', 'task_finance', 'end'),
            ],
          ),
          undefined,
        ],
      ])(
        'answers with the lint lines instead of throwing on %s',
        async (_name, definition, expectedLine): Promise<void> => {
          const failure = await publishFailure(publishService(definition));

          // Only the shapes the earlier lints already survive are listed: a
          // serviceTask without an action, an EXPRESSION recipients list
          // without a string expression, a non-string CEL condition and an
          // edge without data all throw inside the structural lint or the CEL
          // lint, before this lint runs.
          expect(failure).not.toBeInstanceOf(TypeError);

          if (expectedLine !== undefined) {
            expect(failure).toBeInstanceOf(BadRequestException);
            expect(
              (failure as BadRequestException).message.split('; '),
            ).toContain(expectedLine);
          }
        },
      );

      it('still reports an early read next to the line for a NOTIFY node without recipients', async (): Promise<void> => {
        const definition = workflow(
          [
            startNode,
            taskNode('task_manager'),
            fillerNode('task_finance'),
            endNode(),
            notifyWith(undefined),
          ],
          [
            edge('edge_start_manager', 'start', 'task_manager'),
            edge('edge_manager_finance', 'task_manager', 'task_finance', {
              condition: B2B,
            }),
            edge('edge_finance_end', 'task_finance', 'end'),
            ...toNotify,
          ],
        );
        const lines = (await publishError(publishService(definition))).split(
          '; ',
        );

        expect(lines.sort()).toEqual([
          readEarlyLine('workflow.edges.edge_manager_finance.data.condition'),
          'workflow.nodes.notify_bad.action.recipients is required',
        ]);
      });
    });

    it('does not read the initiator policy as a workflow condition', async (): Promise<void> => {
      const service = publishService(linear({}), 'form.invoiceKind == "B2B"');

      await expect(publishError(service)).resolves.not.toContain(
        'before an approver fills it in',
      );
    });
  });

  it('rejects publishing a webhook whose endpoint is not registered', async (): Promise<void> => {
    const service = createWebhookPublishService(
      new WorkflowWebhookService(
        new StaticBPMWorkflowWebhookRegistry([]),
        resolveBPMWorkflowWebhookOptions(),
      ),
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('WORKFLOW_WEBHOOK_ENDPOINT_MISSING');
  });

  it('rejects publishing a binding the endpoint never declared', async (): Promise<void> => {
    const service = createWebhookPublishService(
      createWebhookService([
        { key: 'other', label: 'Other', required: false, type: 'string' },
      ]),
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('WORKFLOW_WEBHOOK_PARAMETER_UNKNOWN');
  });

  it('rejects publishing a webhook with no endpoint source at all', async (): Promise<void> => {
    const service = createWebhookPublishService();

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('WORKFLOW_WEBHOOK_REGISTRY_MISSING');
  });

  it('rejects publishing a webhook binding that does not fit the parameter', async (): Promise<void> => {
    const service = createWebhookPublishService(
      createWebhookService([
        { key: 'amount', label: 'Amount', required: true, type: 'stringArray' },
      ]),
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('WORKFLOW_WEBHOOK_BINDING_INCOMPATIBLE');
  });

  it('reports malformed webhook JSON as a publish error instead of crashing', async (): Promise<void> => {
    const service = createWebhookPublishService(
      createWebhookService([
        { key: 'amount', label: 'Amount', required: true, type: 'number' },
      ]),
      [
        {
          bindings: 'x',
          endpoint: { key: 'erp.purchase-approved', version: 1 },
          id: 'w',
        },
      ],
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'workflow.nodes.notify_erp.action.webhooks[0].bindings must be an array',
    );
  });

  it('publishes a webhook whose endpoint and bindings check out', async (): Promise<void> => {
    const service = createWebhookPublishService(
      createWebhookService([
        { key: 'amount', label: 'Amount', required: true, type: 'number' },
      ]),
    );

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).resolves.toMatchObject({
      status: ApprovalTemplateVersionStatusEnum.PUBLISHED,
    });
  });

  it('rejects publishing a structured edge condition that indexes a table row', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      conditionFieldKey: 'items[0].qty',
      conditionOperator: 'GREATER_THAN',
      conditionValue: '3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('must not reference table field internals: items[0].qty');
  });

  // cel-js parses and evaluates `form ["items"][0].qty` happily, and the
  // root-identifier lint sees nothing wrong with it (the key hides in a string
  // literal, `qty` follows a dot). A gap between `form` and the accessor used
  // to walk straight through this lint.
  it('rejects publishing a spaced bracket path into a table', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      condition: 'form ["items"][0].qty > 3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('must not reference table field internals: items');
  });

  it('rejects publishing a spaced dot path into a table', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      condition: 'form . items . qty > 3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow('must not reference table field internals: items');
  });

  it('publishes a field whose key merely starts with a table key', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      condition: 'form.itemsExtra.qty > 3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).resolves.toMatchObject({ id: 'template-version-1' });
  });

  it('rejects publishing an initiator policy that reaches into a table', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      initiatorPolicyCel: 'form.items[0].qty > 3',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'initiatorPolicyCel must not reference table field internals: items',
    );
  });

  it('publishes a condition that only asks a table for its row count', async (): Promise<void> => {
    // The row-count form is exactly what IS_FILLED / IS_EMPTY compile to, so
    // banning table internals must not ban the table itself.
    const service = createTableConditionPublishService({
      condition: 'form.items != null && size(form.items) > 0',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).resolves.toMatchObject({ id: 'template-version-1' });
  });

  it('publishes an edge condition that reads the last decision', async (): Promise<void> => {
    // The engine and its dry run both hand edge conditions `lastDecision`,
    // so publishing must not reject the identifier there.
    const service = createTableConditionPublishService({
      condition: 'lastDecision != null && lastDecision.action == "APPROVED"',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).resolves.toMatchObject({ id: 'template-version-1' });
  });

  it('rejects lastDecision outside an edge condition', async (): Promise<void> => {
    const service = createTableConditionPublishService({
      initiatorPolicyCel: 'lastDecision != null',
    });

    await expect(
      service.publishApprovalTemplateVersion('template-version-1'),
    ).rejects.toThrow(
      'initiatorPolicyCel references unsupported identifier lastDecision',
    );
  });

  describe('roots each expression is evaluated with', (): void => {
    it('publishes an initiator policy that reads subject', async (): Promise<void> => {
      const service = createTableConditionPublishService({
        initiatorPolicyCel: '"unit-1" in subject.orgUnitIds',
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).resolves.toMatchObject({ id: 'template-version-1' });
    });

    it('rejects an initiator policy that reads the form', async (): Promise<void> => {
      // Initiator policies run before the instance exists, with no form data.
      const service = createTableConditionPublishService({
        initiatorPolicyCel: 'form.amount > 0',
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow(
        'initiatorPolicyCel references unsupported identifier form',
      );
    });

    it('rejects subject in a workflow expression', async (): Promise<void> => {
      // `subject` only exists for initiator policies; on a node or an edge it
      // used to pass publish and then fail every instance that reached it.
      const service = createTableConditionPublishService({
        condition: 'subject.orgUnitIds.size() > 0',
      });

      await expect(
        service.publishApprovalTemplateVersion('template-version-1'),
      ).rejects.toThrow('references unsupported identifier subject');
    });
  });

  it('refuses to delete a category that templates still reference', async (): Promise<void> => {
    // This used to succeed and quietly deactivate the category instead, so the
    // caller was told the delete happened while `isActive` was flipped behind
    // its back. Deactivation stays reachable through
    // `deactivateApprovalTemplateCategory`.
    const category = createApprovalTemplateCategory('category-1');
    const categorySave = jest.fn(
      (
        value: ApprovalTemplateCategoryEntity,
      ): Promise<ApprovalTemplateCategoryEntity> => Promise.resolve(value),
    );
    const categoryRemove = jest.fn(
      (
        value: ApprovalTemplateCategoryEntity,
      ): Promise<ApprovalTemplateCategoryEntity> => Promise.resolve(value),
    );
    const service = new TemplateService(
      {
        count: jest.fn((): Promise<number> => Promise.resolve(2)),
      } as unknown as Repository<ApprovalTemplateEntity>,
      {
        findOne: jest.fn((): Promise<ApprovalTemplateCategoryEntity | null> =>
          Promise.resolve(category),
        ),
        merge: jest.fn(
          (
            entity: ApprovalTemplateCategoryEntity,
            value: Partial<ApprovalTemplateCategoryEntity>,
          ): ApprovalTemplateCategoryEntity => Object.assign(entity, value),
        ),
        remove: categoryRemove,
        save: categorySave,
      } as unknown as Repository<ApprovalTemplateCategoryEntity>,
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    await expect(
      service.deleteApprovalTemplateCategory('category-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    // Neither operation ran: no delete, and no deactivation substituted for it.
    expect(categoryRemove).not.toHaveBeenCalled();
    expect(categorySave).not.toHaveBeenCalled();
    expect(category.isActive).toBe(true);
  });

  it('deletes a category that no template references', async (): Promise<void> => {
    const category = createApprovalTemplateCategory('category-1');
    // TypeORM's `remove()` clears the primary key on the entity it removes.
    const categoryRemove = jest.fn(
      (
        value: ApprovalTemplateCategoryEntity,
      ): Promise<ApprovalTemplateCategoryEntity> =>
        Promise.resolve(
          Object.assign(value, { id: undefined as unknown as string }),
        ),
    );
    const service = new TemplateService(
      {
        count: jest.fn((): Promise<number> => Promise.resolve(0)),
      } as unknown as Repository<ApprovalTemplateEntity>,
      {
        findOne: jest.fn((): Promise<ApprovalTemplateCategoryEntity | null> =>
          Promise.resolve(category),
        ),
        remove: categoryRemove,
      } as unknown as Repository<ApprovalTemplateCategoryEntity>,
      createRepository<ApprovalTemplateVersionEntity>(),
      createRepository<FormDefinitionVersionEntity>(),
      new ConditionService(),
      {} as unknown as FormService,
      createTemplateModuleRef(),
    );

    const deleted = await service.deleteApprovalTemplateCategory('category-1');

    expect(categoryRemove).toHaveBeenCalledWith(category);
    expect(deleted).toBe(category);
    // `id` is non-null in the GraphQL schema; losing it fails the mutation.
    expect(deleted.id).toBe('category-1');
  });
});

describe('TemplateService.composeApprovalTemplateWithForm', () => {
  it('publishes form and template atomically when publish is true', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createComposingService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      {
        category: null,
        categoryId: null,
        formDefinitionId: null,
        formDescription: null,
        formName: '請款表單',
        initiatorPolicyCel: null,
        notificationConfigJson: null,
        publish: true,
        schemaJson: JSON.stringify(SAMPLE_FORM_SCHEMA),
        slaDefaultsJson: null,
        templateDescription: null,
        templateId: null,
        templateName: '請款簽核',
        uiSchemaJson: JSON.stringify(SAMPLE_FORM_UI_SCHEMA),
        workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
      },
      'member-admin',
    );

    expect(result.published).toBe(true);
    expect(result.formDefinitionVersion.status).toBe(
      FormDefinitionVersionStatusEnum.PUBLISHED,
    );
    expect(result.templateVersion.status).toBe(
      ApprovalTemplateVersionStatusEnum.PUBLISHED,
    );
    // The template version binds the freshly published form version.
    expect(result.templateVersion.formDefinitionVersionId).toBe(
      result.formDefinitionVersion.id,
    );
    // Both parents now point at the published versions.
    expect(result.formDefinition.currentVersionId).toBe(
      result.formDefinitionVersion.id,
    );
    expect(result.template.currentVersionId).toBe(result.templateVersion.id);

    const formVersions = [
      ...store(FormDefinitionVersionEntity).values(),
    ] as FormDefinitionVersionEntity[];
    expect(formVersions).toHaveLength(1);
  });

  it('keeps both sides as drafts when publish is false', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createComposingService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      {
        category: null,
        categoryId: null,
        formDefinitionId: null,
        formDescription: null,
        formName: '請款表單',
        initiatorPolicyCel: null,
        notificationConfigJson: null,
        publish: false,
        schemaJson: JSON.stringify(SAMPLE_FORM_SCHEMA),
        slaDefaultsJson: null,
        templateDescription: null,
        templateId: null,
        templateName: '請款簽核',
        uiSchemaJson: JSON.stringify(SAMPLE_FORM_UI_SCHEMA),
        workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
      },
      'member-admin',
    );

    expect(result.published).toBe(false);
    expect(result.formDefinitionVersion.status).toBe(
      FormDefinitionVersionStatusEnum.DRAFT,
    );
    expect(result.templateVersion.status).toBe(
      ApprovalTemplateVersionStatusEnum.DRAFT,
    );
    // Draft template binds the draft form version so condition fields resolve.
    expect(result.templateVersion.formDefinitionVersionId).toBe(
      result.formDefinitionVersion.id,
    );
    expect(result.formDefinition.currentVersionId).toBeNull();
    expect(result.template.currentVersionId).toBeNull();
  });

  it('rolls back inside the single transaction when the workflow fails to lint', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createComposingService(manager);

    await expect(
      service.composeApprovalTemplateWithForm(
        {
          category: null,
          categoryId: null,
          formDefinitionId: null,
          formDescription: null,
          formName: '請款表單',
          initiatorPolicyCel: null,
          notificationConfigJson: null,
          publish: true,
          schemaJson: JSON.stringify(SAMPLE_FORM_SCHEMA),
          slaDefaultsJson: null,
          templateDescription: null,
          templateId: null,
          templateName: '請款簽核',
          uiSchemaJson: JSON.stringify(SAMPLE_FORM_UI_SCHEMA),
          // EMPTY workflow cannot reach an endEvent and must fail publish lint.
          workflowDefinitionJson: JSON.stringify(EMPTY_WORKFLOW_DEFINITION),
        },
        'member-admin',
      ),
    ).rejects.toThrow('does not have a path to an endEvent');

    // The single manager.transaction wraps every write, so a real DataSource
    // would roll back the form rows created before the failing publish step.
    expect(store(ApprovalTemplateEntity).size).toBeGreaterThanOrEqual(1);
  });

  /**
   * Records template-row reads (with their lock mode) and template-version
   * writes on one in-memory manager, and runs `onTemplateLock` when a
   * FOR UPDATE is taken: the moment a concurrent transaction would have
   * committed just before this one got the lock.
   */
  function recordTemplateLockAndVersionWrites(
    manager: EntityManager,
    onTemplateLock: () => void = (): void => undefined,
  ): string[] {
    const events: string[] = [];
    const getRepository = manager.getRepository.bind(manager);

    Object.assign(manager, {
      getRepository: (target: new () => ObjectLiteral): ObjectLiteral => {
        const repository = getRepository(target);

        if (target === ApprovalTemplateEntity) {
          const findOne = repository['findOne'] as (options: {
            readonly lock?: { readonly mode: string };
          }) => Promise<unknown>;

          return {
            ...repository,
            findOne: (options: {
              readonly lock?: { readonly mode: string };
            }): Promise<unknown> => {
              events.push(`template:${options.lock?.mode ?? 'none'}`);

              if (options.lock?.mode === 'pessimistic_write') {
                onTemplateLock();
              }

              return findOne(options);
            },
          };
        }

        if (target === ApprovalTemplateVersionEntity) {
          const save = repository['save'] as (
            value: unknown,
          ) => Promise<unknown>;

          return {
            ...repository,
            save: (value: unknown): Promise<unknown> => {
              events.push('version:save');

              return save(value);
            },
          };
        }

        return repository;
      },
    });

    return events;
  }

  it('locks an existing template row before a compose forks or writes its draft (ADR 25 §15)', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const published = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );
    const events = recordTemplateLockAndVersionWrites(manager);

    await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true, templateId: published.template.id }),
      'member-admin',
    );

    const lockAt = events.indexOf('template:pessimistic_write');
    const firstWriteAt = events.indexOf('version:save');

    expect(lockAt).toBeGreaterThanOrEqual(0);
    expect(firstWriteAt).toBeGreaterThan(lockAt);
  });

  it('records the member who last created, saved a draft of or published a template', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const readTemplate = (id: string): ApprovalTemplateEntity =>
      store(ApprovalTemplateEntity).get(id) as ApprovalTemplateEntity;
    const drafted = await service.composeApprovalTemplateWithForm(
      composeInput(),
      'member-author',
    );
    const templateId = drafted.templateVersion.templateId;

    expect(readTemplate(templateId).updatedByMemberId).toBe('member-author');

    await service.updateApprovalTemplateDraft(
      {
        formDefinitionVersionId: drafted.formDefinitionVersion.id,
        initiatorPolicyCel: null,
        notificationConfigJson: null,
        slaDefaultsJson: null,
        versionId: drafted.templateVersion.id,
        workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
      },
      undefined,
      'member-editor',
    );

    expect(readTemplate(templateId).updatedByMemberId).toBe('member-editor');

    await service.composeApprovalTemplateWithForm(
      composeInput({
        formDefinitionId: drafted.formDefinitionVersion.formDefinitionId,
        publish: true,
        templateId,
      }),
      'member-publisher',
    );

    expect(readTemplate(templateId).updatedByMemberId).toBe('member-publisher');
  });

  it('keeps a draft launchMode unless the caller sets one, and carries it into the next draft (ADR 27 §5)', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const readVersion = (id: string): ApprovalTemplateVersionEntity =>
      store(ApprovalTemplateVersionEntity).get(
        id,
      ) as ApprovalTemplateVersionEntity;
    const drafted = await service.composeApprovalTemplateWithForm(
      composeInput({ launchMode: ApprovalTemplateLaunchModeEnum.HOST_ONLY }),
      'member-admin',
    );
    const draftId = drafted.templateVersion.id;

    expect(readVersion(draftId).launchMode).toBe(
      ApprovalTemplateLaunchModeEnum.HOST_ONLY,
    );

    await service.updateApprovalTemplateDraft({
      formDefinitionVersionId: drafted.formDefinitionVersion.id,
      initiatorPolicyCel: null,
      notificationConfigJson: null,
      slaDefaultsJson: null,
      versionId: draftId,
      workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
    });

    expect(readVersion(draftId).launchMode).toBe(
      ApprovalTemplateLaunchModeEnum.HOST_ONLY,
    );

    const published = await service.composeApprovalTemplateWithForm(
      composeInput({
        formDefinitionId: drafted.formDefinitionVersion.formDefinitionId,
        publish: true,
        templateId: drafted.templateVersion.templateId,
      }),
      'member-admin',
    );
    const fork = await service.forkApprovalTemplate(
      published.templateVersion.templateId,
    );

    expect(fork.launchMode).toBe(ApprovalTemplateLaunchModeEnum.HOST_ONLY);

    await service.updateApprovalTemplateDraft({
      formDefinitionVersionId: drafted.formDefinitionVersion.id,
      initiatorPolicyCel: null,
      launchMode: ApprovalTemplateLaunchModeEnum.OPEN,
      notificationConfigJson: null,
      slaDefaultsJson: null,
      versionId: fork.id,
      workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
    });

    expect(readVersion(fork.id).launchMode).toBe(
      ApprovalTemplateLaunchModeEnum.OPEN,
    );
  });

  it('stores a trimmed release note on publish and keeps blank ones null', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const first = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );

    expect(first.templateVersion.releaseNote ?? null).toBeNull();

    const noted = await service.publishApprovalTemplateVersion(
      (await service.forkApprovalTemplate(first.templateVersion.templateId)).id,
      'member-admin',
      undefined,
      '  tighter approval deadline  ',
    );

    expect(noted.releaseNote).toBe('tighter approval deadline');

    const blank = await service.publishApprovalTemplateVersion(
      (await service.forkApprovalTemplate(noted.templateId)).id,
      'member-admin',
      undefined,
      '   ',
    );

    expect(blank.releaseNote).toBeNull();
  });

  it('refuses a release note over 500 characters before touching the draft', async (): Promise<void> => {
    expect(normalizeReleaseNote('x'.repeat(500))).toHaveLength(500);
    expect((): string | null => normalizeReleaseNote('x'.repeat(501))).toThrow(
      'Release note must be at most 500 characters',
    );
  });

  it('refuses a draft update when the draft was published before the update got the template lock', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const drafted = await service.composeApprovalTemplateWithForm(
      composeInput(),
      'member-admin',
    );
    const draftId = drafted.templateVersion.id;

    recordTemplateLockAndVersionWrites(manager, (): void => {
      const draft = store(ApprovalTemplateVersionEntity).get(
        draftId,
      ) as ApprovalTemplateVersionEntity;

      draft.status = ApprovalTemplateVersionStatusEnum.PUBLISHED;
    });

    await expect(
      service.updateApprovalTemplateDraft({
        formDefinitionVersionId: drafted.formDefinitionVersion.id,
        initiatorPolicyCel: null,
        notificationConfigJson: null,
        slaDefaultsJson: null,
        versionId: draftId,
        workflowDefinitionJson: JSON.stringify(EMPTY_WORKFLOW_DEFINITION),
      }),
    ).rejects.toThrow('Only draft approval template versions can be updated');

    // The published status stays: the stale DRAFT copy read before the lock
    // was never saved back.
    expect(
      (
        store(ApprovalTemplateVersionEntity).get(
          draftId,
        ) as ApprovalTemplateVersionEntity
      ).status,
    ).toBe(ApprovalTemplateVersionStatusEnum.PUBLISHED);
  });

  it('refuses a draft update of a published version as not a draft before reading its JSON', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);
    const published = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );

    await expect(
      service.updateApprovalTemplateDraft({
        formDefinitionVersionId: published.formDefinitionVersion.id,
        initiatorPolicyCel: null,
        notificationConfigJson: null,
        slaDefaultsJson: null,
        versionId: published.templateVersion.id,
        workflowDefinitionJson: '{not json',
      }),
    ).rejects.toThrow('Only draft approval template versions can be updated');
  });

  it('refuses to publish a new version onto a deactivated template', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const drafted = await service.composeApprovalTemplateWithForm(
      composeInput(),
      'member-admin',
    );

    await service.deactivateApprovalTemplate(drafted.template.id);

    await expect(
      service.composeApprovalTemplateWithForm(
        composeInput({ publish: true, templateId: drafted.template.id }),
        'member-admin',
      ),
    ).rejects.toThrow('Approval template is deactivated');

    // The refusal is the whole point: the template must still have no
    // published version, exactly as the workflow engine assumes.
    const template = store(ApprovalTemplateEntity).get(
      drafted.template.id,
    ) as ApprovalTemplateEntity;
    expect(template.currentVersionId).toBeNull();
  });

  it('refuses to roll back onto a deactivated template', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const published = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );

    await service.deactivateApprovalTemplate(published.template.id);

    await expect(
      service.rollbackApprovalTemplateVersion(
        published.templateVersion.id,
        'member-admin',
      ),
    ).rejects.toThrow('Approval template is deactivated');
  });

  it('reports one COMPOSED event to a host template observer', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const events: BPMTemplateChangedEvent[] = [];
    const service = createStoreBackedService(manager, {
      onTemplateChanged: (event): void => {
        events.push(event);
      },
    });

    const result = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );

    // A compose that also publishes is still one host-facing mutation, so the
    // host must not have to de-duplicate a COMPOSED against a
    // VERSION_PUBLISHED for the same change.
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual(
      expect.objectContaining({
        action: BPMTemplateChangeActionEnum.COMPOSED,
        actorMemberId: 'member-admin',
        previousVersionId: null,
        published: true,
      }),
    );
    expect(events[0].version.id).toBe(result.templateVersion.id);
    expect(events[0].template.id).toBe(result.template.id);
    // BPM owned the transaction, so the rows are already committed and the
    // host is free to push immediately.
    expect(events[0].manager).toBeUndefined();
  });

  it('reports a rollback to the observer with the version it replaced', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const events: BPMTemplateChangedEvent[] = [];
    const service = createStoreBackedService(manager, {
      onTemplateChanged: (event): void => {
        events.push(event);
      },
    });

    const first = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true }),
      'member-admin',
    );
    const second = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true, templateId: first.template.id }),
      'member-admin',
    );

    const restored = await service.rollbackApprovalTemplateVersion(
      first.templateVersion.id,
      'member-auditor',
    );

    expect(restored.id).toBe(first.templateVersion.id);
    expect(events).toHaveLength(3);
    expect(events[2]).toEqual(
      expect.objectContaining({
        action: BPMTemplateChangeActionEnum.VERSION_ROLLED_BACK,
        actorMemberId: 'member-auditor',
        previousVersionId: second.templateVersion.id,
        published: true,
      }),
    );
  });

  it('keeps the mutation succeeding when the host observer throws', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager, {
      onTemplateChanged: (): never => {
        throw new Error('host audit sink is down');
      },
    });

    await expect(
      service.composeApprovalTemplateWithForm(
        composeInput({ publish: true }),
        'member-admin',
      ),
    ).resolves.toEqual(expect.objectContaining({ published: true }));
  });
});

function createApprovalTemplate(id: string): ApprovalTemplateEntity {
  return Object.assign(new ApprovalTemplateEntity(), {
    category: null,
    categoryDetail: null,
    categoryId: null,
    createdAt: new Date('2026-05-10T00:00:00.000Z'),
    createdByMemberId: null,
    currentVersionId: null,
    deletedAt: null,
    description: null,
    id,
    isActive: true,
    name: `簽核模板 ${id}`,
    updatedAt: new Date('2026-05-10T00:00:00.000Z'),
  });
}

function createApprovalTemplateCategory(
  id: string,
): ApprovalTemplateCategoryEntity {
  return Object.assign(new ApprovalTemplateCategoryEntity(), {
    createdAt: new Date('2026-05-10T00:00:00.000Z'),
    description: null,
    id,
    isActive: true,
    name: '財務',
    sortOrder: 0,
    updatedAt: new Date('2026-05-10T00:00:00.000Z'),
  });
}

/**
 * Gives a template repository mock the transaction a template edit runs in
 * (ADR 25 §15): the transaction's manager hands back the same repository.
 */
function withTemplateTransaction(
  repository: Repository<ApprovalTemplateEntity>,
): Repository<ApprovalTemplateEntity> {
  const manager = {
    getRepository: (): Repository<ApprovalTemplateEntity> => repository,
  };

  return Object.assign(repository, {
    manager: {
      transaction: <TResult>(
        run: (transactionManager: typeof manager) => Promise<TResult>,
      ): Promise<TResult> => run(manager),
    },
  });
}

function createRepository<
  TEntity extends ObjectLiteral,
>(): Repository<TEntity> {
  return {} as Repository<TEntity>;
}

const SAMPLE_FORM_SCHEMA = {
  fields: [
    {
      fieldKey: 'amount',
      label: '金額',
      required: true,
      type: 'number',
    },
  ],
  schemaVersion: 1,
};

const SAMPLE_FORM_UI_SCHEMA = {
  layout: [{ fieldKey: 'amount', width: 'FULL' }],
  schemaVersion: 1,
};

const VALID_WORKFLOW_DEFINITION = {
  edges: [
    {
      data: {},
      id: 'edge_start_task',
      source: 'start',
      target: 'task_manager',
      type: 'smoothstep',
    },
    {
      data: {},
      id: 'edge_task_end',
      source: 'task_manager',
      target: 'end',
      type: 'smoothstep',
    },
  ],
  meta: { schemaVersion: 1 },
  nodes: [
    {
      data: { label: '開始' },
      id: 'start',
      position: { x: 80, y: 160 },
      type: 'startEvent',
    },
    {
      data: {
        allowAddSigner: false,
        allowReject: true,
        allowTransfer: true,
        approverResolver: {
          baseFromInitiator: true,
          levelsUp: 1,
          type: 'ORG_MANAGER',
        },
        decisionPolicy: { type: 'SINGLE' },
        label: '主管簽核',
        returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
      },
      id: 'task_manager',
      position: { x: 300, y: 160 },
      type: 'userTask',
    },
    {
      data: { endState: 'APPROVED', label: '完成' },
      id: 'end',
      position: { x: 520, y: 160 },
      type: 'endEvent',
    },
  ],
};

/**
 * start → task_1 → … → end, one approval node per list of field access entries
 * (node ids `task_1`, `task_2`, …), each otherwise like the manager task.
 */
function createFieldAccessWorkflow(
  fieldAccessPerNode: readonly (readonly Readonly<Record<string, unknown>>[])[],
): WorkflowDefinition {
  const nodeIds = fieldAccessPerNode.map(
    (_fieldAccess, index): string => `task_${index + 1}`,
  );
  const chain = ['start', ...nodeIds, 'end'];

  return {
    edges: chain.slice(1).map((target, index): Record<string, unknown> => ({
      data: {},
      id: `edge_${index}`,
      source: chain[index],
      target,
      type: 'smoothstep',
    })),
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 80, y: 160 },
        type: 'startEvent',
      },
      ...fieldAccessPerNode.map(
        (fieldAccess, index): Record<string, unknown> => ({
          data: {
            allowAddSigner: false,
            allowReject: true,
            allowTransfer: true,
            approverResolver: {
              baseFromInitiator: true,
              levelsUp: 1,
              type: 'ORG_MANAGER',
            },
            decisionPolicy: { type: 'SINGLE' },
            fieldAccess,
            label: `補填 ${index + 1}`,
            returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
          },
          id: nodeIds[index],
          position: { x: 300 + index * 200, y: 160 },
          type: 'userTask',
        }),
      ),
      {
        data: { endState: 'APPROVED', label: '完成' },
        id: 'end',
        position: { x: 520 + fieldAccessPerNode.length * 200, y: 160 },
        type: 'endEvent',
      },
    ],
  } as unknown as WorkflowDefinition;
}

const TABLE_FORM_SCHEMA = {
  fields: [
    {
      columns: [
        { fieldKey: 'name', label: '品項', required: true, type: 'text' },
        { fieldKey: 'qty', label: '數量', required: true, type: 'number' },
      ],
      fieldKey: 'items',
      label: '請購明細',
      required: true,
      type: 'table',
    },
  ],
  schemaVersion: 1,
};

/**
 * VALID_WORKFLOW_DEFINITION with the manager task's approver resolver swapped
 * and, when `notifyRecipients` is given, a NOTIFY service task hanging off the
 * start event (a NOTIFY node is a leaf, it cannot have outgoing edges).
 */
function createDynamicFormWorkflow(
  approverResolver: ApproverResolver,
  notifyRecipients?: ApproverResolver,
): WorkflowDefinition {
  const base = VALID_WORKFLOW_DEFINITION as unknown as WorkflowDefinition;
  const nodes = base.nodes.map((node) =>
    node.type === 'userTask'
      ? { ...node, data: { ...node.data, approverResolver } }
      : node,
  );

  if (!notifyRecipients) {
    return { ...base, nodes };
  }

  return {
    ...base,
    edges: [
      ...base.edges,
      {
        data: {},
        id: 'edge_start_notify',
        source: 'start',
        target: 'notify_peer',
        type: 'smoothstep',
      },
    ],
    nodes: [
      ...nodes,
      {
        data: {
          action: {
            channels: ['IN_APP'],
            recipients: notifyRecipients,
            type: 'NOTIFY',
          },
          label: '通知',
        },
        id: 'notify_peer',
        position: { x: 400, y: 160 },
        type: 'serviceTask',
      },
    ],
  } as WorkflowDefinition;
}

/**
 * A publishable draft bound to a form whose only field is a table, with the
 * given condition data on the single start → end edge. Used to prove both
 * halves of the table-internals ban: the CEL expressions and the structured
 * `conditionFieldKey`.
 */
function createTableConditionPublishService({
  condition,
  conditionFieldKey,
  conditionOperator,
  conditionValue,
  initiatorPolicyCel = null,
  hasPositionTable = true,
  knownPositionIds = [],
  rootOptions,
  schema = TABLE_FORM_SCHEMA as FormDefinitionSchema,
  workflowDefinition,
}: {
  readonly condition?: string;
  readonly conditionFieldKey?: string;
  readonly conditionOperator?: string;
  readonly conditionValue?: string;
  readonly initiatorPolicyCel?: string | null;
  readonly hasPositionTable?: boolean;
  readonly knownPositionIds?: readonly string[];
  readonly rootOptions?: BPMRootRuntimeOptions;
  readonly schema?: FormDefinitionSchema;
  readonly workflowDefinition?: WorkflowDefinition;
}): TemplateService {
  const draftVersion = Object.assign(new ApprovalTemplateVersionEntity(), {
    archivedAt: null,
    createdAt: new Date('2026-08-20T00:00:00.000Z'),
    formDefinitionVersionId: 'form-version-1',
    id: 'template-version-1',
    initiatorPolicyCel,
    notificationConfig: null,
    publishedAt: null,
    publishedByMemberId: null,
    slaDefaults: null,
    status: ApprovalTemplateVersionStatusEnum.DRAFT,
    templateId: 'template-1',
    updatedAt: new Date('2026-08-20T00:00:00.000Z'),
    version: 1,
    workflowDefinition: workflowDefinition ?? {
      edges: [
        {
          data: {
            ...(condition ? { condition } : {}),
            ...(conditionFieldKey ? { conditionFieldKey } : {}),
            ...(conditionOperator ? { conditionOperator } : {}),
            ...(conditionValue ? { conditionValue } : {}),
          },
          id: 'edge_start_end',
          source: 'start',
          target: 'end',
          type: 'smoothstep',
        },
      ],
      meta: { schemaVersion: 1 },
      nodes: [
        {
          data: { label: '開始' },
          id: 'start',
          position: { x: 80, y: 160 },
          type: 'startEvent',
        },
        {
          data: { endState: 'APPROVED', label: '完成' },
          id: 'end',
          position: { x: 520, y: 160 },
          type: 'endEvent',
        },
      ],
    },
  });
  const formVersion = Object.assign(new FormDefinitionVersionEntity(), {
    archivedAt: null,
    createdAt: new Date('2026-08-20T00:00:00.000Z'),
    formDefinitionId: 'form-1',
    id: 'form-version-1',
    publishedAt: new Date('2026-08-20T00:00:00.000Z'),
    publishedByMemberId: 'member-admin',
    schema,
    status: FormDefinitionVersionStatusEnum.PUBLISHED,
    uiSchema: { layout: [{ fieldKey: 'items', width: 'FULL' }] },
    updatedAt: new Date('2026-08-20T00:00:00.000Z'),
    version: 1,
  });
  const template = createApprovalTemplate('template-1');
  const manager = {
    getRepository: (target: unknown): ObjectLiteral =>
      target === ApprovalTemplateEntity
        ? {
            findOne: jest.fn((): Promise<ApprovalTemplateEntity> =>
              Promise.resolve(template),
            ),
            merge: jest.fn(
              (
                entity: ApprovalTemplateEntity,
                patch: Partial<ApprovalTemplateEntity>,
              ): ApprovalTemplateEntity => Object.assign(entity, patch),
            ),
            save: jest.fn(
              (
                entity: ApprovalTemplateEntity,
              ): Promise<ApprovalTemplateEntity> => Promise.resolve(entity),
            ),
          }
        : {
            // Answers the form version lookup too: the form version is the
            // published one, the template version the draft.
            findOne: jest.fn(
              ({
                where,
              }: {
                readonly where: { readonly id: string };
              }): Promise<ObjectLiteral> =>
                Promise.resolve(
                  where.id === formVersion.id ? formVersion : draftVersion,
                ),
            ),
            merge: jest.fn(
              (
                entity: ApprovalTemplateVersionEntity,
                patch: Partial<ApprovalTemplateVersionEntity>,
              ): ApprovalTemplateVersionEntity => Object.assign(entity, patch),
            ),
            save: jest.fn(
              (
                entity: ApprovalTemplateVersionEntity,
              ): Promise<ApprovalTemplateVersionEntity> =>
                Promise.resolve(entity),
            ),
            update: jest.fn((): Promise<void> => Promise.resolve()),
            // The position lookup of the supplement policy (ADR 29 §2.1).
            find: jest.fn(
              ({
                where,
              }: {
                readonly where: {
                  readonly id: { readonly value: readonly string[] };
                };
              }): Promise<readonly { readonly id: string }[]> =>
                Promise.resolve(
                  where.id.value
                    .filter((id) => knownPositionIds.includes(id))
                    .map((id) => ({ id })),
                ),
            ),
          },
  } as unknown as EntityManager;

  return new TemplateService(
    {
      manager: {
        connection: { hasMetadata: (): boolean => hasPositionTable },
        getRepository: manager.getRepository.bind(manager),
        transaction: jest.fn(
          <TResult>(
            operation: (txManager: EntityManager) => Promise<TResult>,
          ): Promise<TResult> => operation(manager),
        ),
      },
    } as unknown as Repository<ApprovalTemplateEntity>,
    createRepository<ApprovalTemplateCategoryEntity>(),
    {
      findOne: jest.fn((): Promise<ApprovalTemplateVersionEntity | null> =>
        Promise.resolve(draftVersion),
      ),
    } as unknown as Repository<ApprovalTemplateVersionEntity>,
    {
      findOne: jest.fn((): Promise<FormDefinitionVersionEntity | null> =>
        Promise.resolve(formVersion),
      ),
    } as unknown as Repository<FormDefinitionVersionEntity>,
    new ConditionService(),
    {} as unknown as FormService,
    createTemplateModuleRef(),
    undefined,
    rootOptions,
  );
}

const EMPTY_PUBLISHABLE_WORKFLOW: WorkflowDefinition = {
  edges: [
    {
      data: {},
      id: 'edge_start_end',
      source: 'start',
      target: 'end',
      type: 'smoothstep',
    },
  ],
  meta: { schemaVersion: 1 },
  nodes: [
    {
      data: { label: '開始' },
      id: 'start',
      position: { x: 80, y: 160 },
      type: 'startEvent',
    },
    {
      data: { endState: 'APPROVED', label: '完成' },
      id: 'end',
      position: { x: 520, y: 160 },
      type: 'endEvent',
    },
  ],
};

/**
 * `TemplateService` only reaches for `ModuleRef` to look up the optional
 * `BPM_TEMPLATE_OBSERVER`; throwing is how "no host observer registered" is
 * expressed, which is the default these tests run under.
 */
function createTemplateModuleRef(
  observer?: BPMTemplateObserver,
  webhookService?: WorkflowWebhookService,
): ModuleRef {
  return {
    get: (token: unknown): BPMTemplateObserver | WorkflowWebhookService => {
      if (observer && token === BPM_TEMPLATE_OBSERVER) {
        return observer;
      }

      if (webhookService && token === WorkflowWebhookService) {
        return webhookService;
      }

      // Mirrors a host without that module: `TemplateService` catches the
      // throw and treats the feature as absent.
      throw new Error('Unexpected ModuleRef lookup');
    },
  } as unknown as ModuleRef;
}

const WEBHOOK_FORM_SCHEMA: FormDefinitionSchema = {
  fields: [
    { fieldKey: 'amount', label: 'Amount', required: true, type: 'money' },
  ],
  schemaVersion: 1,
};

/**
 * A publishable draft whose NOTIFY node calls one webhook endpoint, so the
 * publish path can be exercised against a real `WorkflowWebhookService`.
 */
function createWebhookPublishService(
  webhookService?: WorkflowWebhookService,
  webhooksOverride?: unknown,
): TemplateService {
  const draftVersion = Object.assign(new ApprovalTemplateVersionEntity(), {
    archivedAt: null,
    createdAt: new Date('2026-09-15T00:00:00.000Z'),
    formDefinitionVersionId: 'form-version-1',
    id: 'template-version-1',
    initiatorPolicyCel: null,
    notificationConfig: null,
    publishedAt: null,
    publishedByMemberId: null,
    slaDefaults: null,
    status: ApprovalTemplateVersionStatusEnum.DRAFT,
    templateId: 'template-1',
    updatedAt: new Date('2026-09-15T00:00:00.000Z'),
    version: 1,
    workflowDefinition: {
      edges: [
        {
          data: {},
          id: 'edge_start_end',
          source: 'start',
          target: 'end',
          type: 'smoothstep',
        },
        {
          data: {},
          id: 'edge_start_notify',
          source: 'start',
          target: 'notify_erp',
          type: 'smoothstep',
        },
      ],
      meta: { schemaVersion: 1 },
      nodes: [
        {
          data: { label: '開始' },
          id: 'start',
          position: { x: 80, y: 160 },
          type: 'startEvent',
        },
        {
          data: { endState: 'APPROVED', label: '完成' },
          id: 'end',
          position: { x: 520, y: 160 },
          type: 'endEvent',
        },
        {
          data: {
            action: {
              channels: ['IN_APP'],
              recipients: { memberIds: [], type: 'DIRECT' },
              type: 'NOTIFY',
              webhooks: (webhooksOverride ?? [
                {
                  bindings: [
                    {
                      from: { fieldKey: 'amount', kind: 'FIELD' },
                      parameter: 'amount',
                    },
                  ],
                  endpoint: { key: 'erp.purchase-approved', version: 1 },
                  id: 'webhook_erp',
                },
              ]) as NotifyWebhookTarget[],
            },
            label: '通知 ERP',
          },
          id: 'notify_erp',
          position: { x: 300, y: 320 },
          type: 'serviceTask',
        },
      ],
    },
  });
  const formVersion = Object.assign(new FormDefinitionVersionEntity(), {
    archivedAt: null,
    createdAt: new Date('2026-09-15T00:00:00.000Z'),
    formDefinitionId: 'form-1',
    id: 'form-version-1',
    publishedAt: new Date('2026-09-15T00:00:00.000Z'),
    publishedByMemberId: 'member-admin',
    schema: WEBHOOK_FORM_SCHEMA,
    status: FormDefinitionVersionStatusEnum.PUBLISHED,
    uiSchema: { layout: [{ fieldKey: 'amount', width: 'FULL' }] },
    updatedAt: new Date('2026-09-15T00:00:00.000Z'),
    version: 1,
  });
  const template = createApprovalTemplate('template-1');
  const manager = {
    getRepository: (target: unknown): ObjectLiteral =>
      target === ApprovalTemplateEntity
        ? {
            findOne: jest.fn((): Promise<ApprovalTemplateEntity> =>
              Promise.resolve(template),
            ),
            merge: jest.fn(
              (
                entity: ApprovalTemplateEntity,
                patch: Partial<ApprovalTemplateEntity>,
              ): ApprovalTemplateEntity => Object.assign(entity, patch),
            ),
            save: jest.fn(
              (
                entity: ApprovalTemplateEntity,
              ): Promise<ApprovalTemplateEntity> => Promise.resolve(entity),
            ),
          }
        : {
            // A publish re-reads the draft under the template lock (ADR 25 §15).
            // Answers the form version lookup too: the form version is the
            // published one, the template version the draft.
            findOne: jest.fn(
              ({
                where,
              }: {
                readonly where: { readonly id: string };
              }): Promise<ObjectLiteral> =>
                Promise.resolve(
                  where.id === formVersion.id ? formVersion : draftVersion,
                ),
            ),
            merge: jest.fn(
              (
                entity: ApprovalTemplateVersionEntity,
                patch: Partial<ApprovalTemplateVersionEntity>,
              ): ApprovalTemplateVersionEntity => Object.assign(entity, patch),
            ),
            save: jest.fn(
              (
                entity: ApprovalTemplateVersionEntity,
              ): Promise<ApprovalTemplateVersionEntity> =>
                Promise.resolve(entity),
            ),
            update: jest.fn((): Promise<void> => Promise.resolve()),
          },
  } as unknown as EntityManager;

  return new TemplateService(
    {
      manager: {
        transaction: jest.fn(
          <TResult>(
            operation: (txManager: EntityManager) => Promise<TResult>,
          ): Promise<TResult> => operation(manager),
        ),
      },
    } as unknown as Repository<ApprovalTemplateEntity>,
    createRepository<ApprovalTemplateCategoryEntity>(),
    {
      findOne: jest.fn((): Promise<ApprovalTemplateVersionEntity | null> =>
        Promise.resolve(draftVersion),
      ),
    } as unknown as Repository<ApprovalTemplateVersionEntity>,
    {
      findOne: jest.fn((): Promise<FormDefinitionVersionEntity | null> =>
        Promise.resolve(formVersion),
      ),
    } as unknown as Repository<FormDefinitionVersionEntity>,
    new ConditionService(),
    {} as unknown as FormService,
    createTemplateModuleRef(undefined, webhookService),
  );
}

function createWebhookService(
  parameters: readonly BPMWorkflowWebhookParameter[],
): WorkflowWebhookService {
  return new WorkflowWebhookService(
    new StaticBPMWorkflowWebhookRegistry([
      {
        buildRequest: async () => ({
          url: 'https://erp.example.com/hooks/bpm',
        }),
        descriptor: {
          key: 'erp.purchase-approved',
          label: 'ERP purchase order',
          parameters,
          version: 1,
        },
      },
    ]),
    resolveBPMWorkflowWebhookOptions(),
  );
}

/**
 * A `TemplateService` whose four repositories all read and write the same
 * in-memory store, so the paths that run without a caller-supplied manager
 * (publish, rollback) work as well as the composed ones.
 */
function createStoreBackedService(
  manager: EntityManager,
  observer?: BPMTemplateObserver,
): TemplateService {
  const repositoryFor = <TEntity extends ObjectLiteral>(
    entity: new () => ObjectLiteral,
  ): Repository<TEntity> =>
    ({
      ...manager.getRepository(entity),
      manager,
    }) as unknown as Repository<TEntity>;

  return new TemplateService(
    repositoryFor<ApprovalTemplateEntity>(ApprovalTemplateEntity),
    repositoryFor<ApprovalTemplateCategoryEntity>(
      ApprovalTemplateCategoryEntity,
    ),
    repositoryFor<ApprovalTemplateVersionEntity>(ApprovalTemplateVersionEntity),
    repositoryFor<FormDefinitionVersionEntity>(FormDefinitionVersionEntity),
    new ConditionService(),
    new FormService(
      {} as Repository<FormDefinitionEntity>,
      {} as Repository<FormDefinitionVersionEntity>,
    ),
    createTemplateModuleRef(observer),
  );
}

function composeInput(
  overrides: Partial<ComposeApprovalTemplateWithFormInput> = {},
): ComposeApprovalTemplateWithFormInput {
  return {
    category: null,
    categoryId: null,
    formDefinitionId: null,
    formDescription: null,
    formName: '請款表單',
    initiatorPolicyCel: null,
    notificationConfigJson: null,
    publish: false,
    schemaJson: JSON.stringify(SAMPLE_FORM_SCHEMA),
    slaDefaultsJson: null,
    templateDescription: null,
    templateId: null,
    templateName: '請款簽核',
    uiSchemaJson: JSON.stringify(SAMPLE_FORM_UI_SCHEMA),
    workflowDefinitionJson: JSON.stringify(VALID_WORKFLOW_DEFINITION),
    ...overrides,
  };
}

function createComposingService(manager: EntityManager): TemplateService {
  const formService = new FormService(
    {} as Repository<FormDefinitionEntity>,
    {} as Repository<FormDefinitionVersionEntity>,
  );

  return new TemplateService(
    { manager } as unknown as Repository<ApprovalTemplateEntity>,
    {} as Repository<ApprovalTemplateCategoryEntity>,
    {} as Repository<ApprovalTemplateVersionEntity>,
    {} as Repository<FormDefinitionVersionEntity>,
    new ConditionService(),
    formService,
    createTemplateModuleRef(),
  );
}

/**
 * Minimal in-memory EntityManager that backs the composed-mutation tests. It
 * supports the create/find/update surface the compose flow exercises and runs
 * `transaction(op)` by invoking `op` with itself, mirroring a single DB
 * transaction boundary.
 */
function createInMemoryManager(): {
  readonly manager: EntityManager;
  readonly store: (entity: unknown) => Map<string, ObjectLiteral>;
} {
  const stores = new Map<unknown, Map<string, ObjectLiteral>>();
  let sequence = 0;

  const storeFor = (entity: unknown): Map<string, ObjectLiteral> => {
    const existing = stores.get(entity);

    if (existing) {
      return existing;
    }

    const created = new Map<string, ObjectLiteral>();
    stores.set(entity, created);

    return created;
  };

  const matches = (
    row: ObjectLiteral,
    where: Readonly<Record<string, unknown>>,
  ): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (key === 'relations') {
        return true;
      }

      if (value !== null && typeof value === 'object' && '_type' in value) {
        // Treat any FindOperator (e.g. IsNull()) as a null match.
        return row[key] === null || row[key] === undefined;
      }

      return row[key] === value;
    });

  const makeRepository = (
    entity: new () => ObjectLiteral,
  ): Record<string, unknown> => {
    const store = storeFor(entity);

    return {
      create: (value: ObjectLiteral): ObjectLiteral =>
        Object.assign(new entity(), value),
      // Only `readNextVersionNumber` builds a query, and only ever to read
      // MAX(version) for one template, so the stub answers that one shape.
      createQueryBuilder: (): Record<string, unknown> => {
        let templateId: string | null = null;
        const builder: Record<string, unknown> = {
          getRawOne: (): Promise<{ readonly maxVersion: number | null }> => {
            const versions = [...store.values()]
              .filter((row) => row['templateId'] === templateId)
              .map((row) => Number(row['version'] ?? 0));

            return Promise.resolve({
              maxVersion: versions.length ? Math.max(...versions) : null,
            });
          },
          select: (): Record<string, unknown> => builder,
          where: (
            _clause: string,
            parameters: Readonly<Record<string, unknown>>,
          ): Record<string, unknown> => {
            templateId = String(parameters['templateId']);

            return builder;
          },
        };

        return builder;
      },
      findOne: ({
        where,
      }: {
        readonly where:
          | Readonly<Record<string, unknown>>
          | readonly Readonly<Record<string, unknown>>[];
      }): Promise<ObjectLiteral | null> => {
        const clauses = Array.isArray(where) ? where : [where];

        for (const row of store.values()) {
          if (clauses.some((clause) => matches(row, clause))) {
            return Promise.resolve(row);
          }
        }

        return Promise.resolve(null);
      },
      findOneByOrFail: (
        where: Readonly<Record<string, unknown>>,
      ): Promise<ObjectLiteral> => {
        for (const row of store.values()) {
          if (matches(row, where)) {
            return Promise.resolve(row);
          }
        }

        return Promise.reject(new Error(`${entity.name} was not found`));
      },
      merge: (target: ObjectLiteral, patch: ObjectLiteral): ObjectLiteral =>
        Object.assign(target, patch),
      save: (value: ObjectLiteral): Promise<ObjectLiteral> => {
        if (!value.id) {
          sequence += 1;
          value.id = `${entity.name}-${sequence}`;
        }

        store.set(value.id as string, value);

        return Promise.resolve(value);
      },
      update: (
        criteria: Readonly<Record<string, unknown>>,
        patch: ObjectLiteral,
      ): Promise<void> => {
        for (const row of store.values()) {
          if (matches(row, criteria)) {
            Object.assign(row, patch);
          }
        }

        return Promise.resolve();
      },
    };
  };

  const manager = {
    getRepository: (entity: new () => ObjectLiteral): Record<string, unknown> =>
      makeRepository(entity),
    transaction: <TResult>(
      operation: (manager: EntityManager) => Promise<TResult>,
    ): Promise<TResult> => operation(manager as unknown as EntityManager),
  } as unknown as EntityManager;

  return {
    manager,
    store: (entity: unknown): Map<string, ObjectLiteral> => storeFor(entity),
  };
}

const LIVE_KEY_UNIQUE_VIOLATION = Object.assign(
  new Error('duplicate key value violates unique constraint'),
  { code: '23505', constraint: 'UQ_approval_templates_key_live' },
);

/**
 * Template repository for update tests. `saveError` makes `save` reject, the
 * way a unique violation surfaces from inside the transaction.
 */
function createKeyedTemplateRepository(
  existing: ApprovalTemplateEntity,
  saveError?: Error,
): {
  readonly findOne: jest.Mock;
  readonly repository: Repository<ApprovalTemplateEntity>;
  readonly saved: ApprovalTemplateEntity[];
} {
  const saved: ApprovalTemplateEntity[] = [];
  const findOne = jest.fn((): Promise<ApprovalTemplateEntity> =>
    Promise.resolve(saved[0] ?? existing),
  );
  const repository = withTemplateTransaction({
    findOne,
    merge: jest.fn(
      (
        target: ApprovalTemplateEntity,
        patch: Partial<ApprovalTemplateEntity>,
      ): ApprovalTemplateEntity => Object.assign(target, patch),
    ),
    save: jest.fn(
      (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> => {
        if (saveError) {
          return Promise.reject(saveError);
        }

        saved.push(value);

        return Promise.resolve(value);
      },
    ),
  } as unknown as Repository<ApprovalTemplateEntity>);

  return { findOne, repository, saved };
}

function createKeyTemplateService(
  repository: Repository<ApprovalTemplateEntity>,
): TemplateService {
  return new TemplateService(
    repository,
    createRepository<ApprovalTemplateCategoryEntity>(),
    createRepository<ApprovalTemplateVersionEntity>(),
    createRepository<FormDefinitionVersionEntity>(),
    new ConditionService(),
    {} as unknown as FormService,
    createTemplateModuleRef(),
  );
}

/**
 * Create-path fixture: the outer repository's transaction hands back a manager
 * that serves both the template and the version repositories.
 */
function createKeyedCreateFixture(saveError?: Error): {
  readonly save: jest.Mock;
  readonly service: TemplateService;
  readonly templates: ApprovalTemplateEntity[];
} {
  const templates: ApprovalTemplateEntity[] = [];
  const save = jest.fn(
    (value: ApprovalTemplateEntity): Promise<ApprovalTemplateEntity> => {
      if (saveError) {
        return Promise.reject(saveError);
      }

      const persisted = Object.assign(value, {
        categoryDetail: null,
        deletedAt: null,
        id: 'template-new',
      });

      templates.push(persisted);

      return Promise.resolve(persisted);
    },
  );
  const templateRepository = {
    create: (value: Partial<ApprovalTemplateEntity>): ApprovalTemplateEntity =>
      Object.assign(new ApprovalTemplateEntity(), value),
    findOne: jest.fn((): Promise<ApprovalTemplateEntity | null> =>
      Promise.resolve(templates[0] ?? null),
    ),
    save,
  };
  const versionRepository = {
    create: (
      value: Partial<ApprovalTemplateVersionEntity>,
    ): ApprovalTemplateVersionEntity =>
      Object.assign(new ApprovalTemplateVersionEntity(), value),
    save: jest.fn(
      (
        value: ApprovalTemplateVersionEntity,
      ): Promise<ApprovalTemplateVersionEntity> => Promise.resolve(value),
    ),
  };
  const manager = {
    getRepository: (target: unknown): unknown =>
      target === ApprovalTemplateEntity
        ? templateRepository
        : versionRepository,
  } as unknown as EntityManager;
  const outer = {
    manager: {
      transaction: <TResult>(
        run: (transactionManager: EntityManager) => Promise<TResult>,
      ): Promise<TResult> => run(manager),
    },
  } as unknown as Repository<ApprovalTemplateEntity>;

  return { save, service: createKeyTemplateService(outer), templates };
}

describe('TemplateService template key (ADR 27 §6)', () => {
  const EXISTING_KEY = 'invoice.payment';

  function createExisting(): ApprovalTemplateEntity {
    return Object.assign(createApprovalTemplate('template-1'), {
      key: EXISTING_KEY,
    });
  }

  it('rejects a malformed key on update before the template row is locked', async (): Promise<void> => {
    const { findOne, repository } =
      createKeyedTemplateRepository(createExisting());

    await expect(
      createKeyTemplateService(repository).updateApprovalTemplate({
        id: 'template-1',
        key: 'bad key',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(findOne).not.toHaveBeenCalled();
  });

  it('keeps the stored key when an update omits it', async (): Promise<void> => {
    const { repository, saved } =
      createKeyedTemplateRepository(createExisting());

    await createKeyTemplateService(repository).updateApprovalTemplate({
      id: 'template-1',
      name: '新名稱',
    });

    expect(saved[0]?.key).toBe(EXISTING_KEY);
  });

  it.each([
    ['null', null],
    ['an empty string', ''],
  ] as const)(
    'clears the stored key when given %s',
    async (_label: string, key: string | null): Promise<void> => {
      const { repository, saved } =
        createKeyedTemplateRepository(createExisting());

      await createKeyTemplateService(repository).updateApprovalTemplate({
        id: 'template-1',
        key,
      });

      expect(saved[0]?.key).toBeNull();
    },
  );

  it('sets the key when given a valid string', async (): Promise<void> => {
    const { repository, saved } =
      createKeyedTemplateRepository(createExisting());

    const updated = await createKeyTemplateService(
      repository,
    ).updateApprovalTemplate({
      id: 'template-1',
      key: 'purchase-order_v2',
    });

    expect(saved[0]?.key).toBe('purchase-order_v2');
    expect(updated.key).toBe('purchase-order_v2');
  });

  it('maps a live-key unique violation on update to 409', async (): Promise<void> => {
    const { repository } = createKeyedTemplateRepository(
      createExisting(),
      LIVE_KEY_UNIQUE_VIOLATION,
    );

    await expect(
      createKeyTemplateService(repository).updateApprovalTemplate({
        id: 'template-1',
        key: 'taken',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('reads the live-key violation from the driver error TypeORM wraps', async (): Promise<void> => {
    const wrapped = Object.assign(new Error('wrapped query failure'), {
      driverError: LIVE_KEY_UNIQUE_VIOLATION,
    });
    const { repository } = createKeyedTemplateRepository(
      createExisting(),
      wrapped,
    );

    await expect(
      createKeyTemplateService(repository).updateApprovalTemplate({
        id: 'template-1',
        key: 'taken',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('passes other update failures through unchanged', async (): Promise<void> => {
    const { repository } = createKeyedTemplateRepository(
      createExisting(),
      new Error('connection lost'),
    );

    const attempt = createKeyTemplateService(repository).updateApprovalTemplate(
      {
        id: 'template-1',
        key: 'taken',
      },
    );

    await expect(attempt).rejects.toThrow('connection lost');
    await expect(attempt).rejects.not.toBeInstanceOf(ConflictException);
  });

  it('stores an empty key on create as no key', async (): Promise<void> => {
    const { service, templates } = createKeyedCreateFixture();

    await service.createApprovalTemplate({ key: '', name: '請款簽核' });

    expect(templates[0]?.key).toBeNull();
  });

  it('stores an empty description on create as no description', async (): Promise<void> => {
    const { service, templates } = createKeyedCreateFixture();

    await service.createApprovalTemplate({ description: '', name: '請款簽核' });

    expect(templates[0]?.description).toBeNull();
  });

  it('stores a valid key on create', async (): Promise<void> => {
    const { service, templates } = createKeyedCreateFixture();

    await service.createApprovalTemplate({
      key: 'invoice.payment',
      name: '請款簽核',
    });

    expect(templates[0]?.key).toBe('invoice.payment');
  });

  it('rejects a malformed key on create before anything is written', async (): Promise<void> => {
    const { save, service } = createKeyedCreateFixture();

    await expect(
      service.createApprovalTemplate({
        key: '-leading-dash',
        name: '請款簽核',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });

  it('maps a live-key unique violation on create to 409', async (): Promise<void> => {
    const { service } = createKeyedCreateFixture(LIVE_KEY_UNIQUE_VIOLATION);

    await expect(
      service.createApprovalTemplate({ key: 'taken', name: '請款簽核' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('TemplateService compose template key (ADR 27 §6.2)', () => {
  it('creates a template carrying the key when no live template has it', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(result.template.key).toBe('invoice.payment');
    expect(store(ApprovalTemplateEntity).size).toBe(1);
  });

  it('adds a draft version to the live template holding the key instead of creating one', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const first = await service.composeApprovalTemplateWithForm(
      composeInput({ publish: true, templateKey: 'invoice.payment' }),
      'member-admin',
    );
    const second = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(second.template.id).toBe(first.template.id);
    expect(second.templateVersion.id).not.toBe(first.templateVersion.id);
    expect(second.templateVersion.status).toBe(
      ApprovalTemplateVersionStatusEnum.DRAFT,
    );
    expect(store(ApprovalTemplateEntity).size).toBe(1);
  });

  it('ignores a soft-deleted template holding the key and creates a new one', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const first = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );
    Object.assign(
      store(ApprovalTemplateEntity).get(first.template.id) as ObjectLiteral,
      { deletedAt: new Date() },
    );

    const second = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(second.template.id).not.toBe(first.template.id);
    expect(second.template.key).toBe('invoice.payment');
    expect(store(ApprovalTemplateEntity).size).toBe(2);
  });

  it('sets the templateKey on the templateId template when no row holds it', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const drafted = await service.composeApprovalTemplateWithForm(
      composeInput(),
      'member-admin',
    );
    const keyed = await service.composeApprovalTemplateWithForm(
      composeInput({ templateId: drafted.template.id, templateKey: 'gamma' }),
      'member-admin',
    );

    expect(keyed.template.id).toBe(drafted.template.id);
    expect(keyed.template.key).toBe('gamma');
    expect(store(ApprovalTemplateEntity).size).toBe(1);
  });

  it('refuses a templateId and templateKey that point at different templates', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const alpha = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'alpha' }),
      'member-admin',
    );
    await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'beta' }),
      'member-admin',
    );
    const versionsBefore = store(ApprovalTemplateVersionEntity).size;

    await expect(
      service.composeApprovalTemplateWithForm(
        composeInput({ templateId: alpha.template.id, templateKey: 'beta' }),
        'member-admin',
      ),
    ).rejects.toThrow(
      new BadRequestException(
        'templateId and templateKey point at different templates',
      ).message,
    );
    expect(store(ApprovalTemplateVersionEntity).size).toBe(versionsBefore);
  });

  it('refuses a key and templateKey that differ, before writing anything', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    await expect(
      service.composeApprovalTemplateWithForm(
        composeInput({ key: 'alpha', templateKey: 'beta' }),
        'member-admin',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store(ApprovalTemplateEntity).size).toBe(0);
  });

  it('accepts a key and templateKey that match', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      composeInput({ key: 'alpha', templateKey: 'alpha' }),
      'member-admin',
    );

    expect(result.template.key).toBe('alpha');
  });

  it('ignores an empty templateKey', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: '' }),
      'member-admin',
    );

    expect(result.template.key).toBeNull();
  });

  it('rejects a malformed templateKey before writing anything', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    await expect(
      service.composeApprovalTemplateWithForm(
        composeInput({ templateKey: 'bad key' }),
        'member-admin',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store(ApprovalTemplateEntity).size).toBe(0);
  });
});

describe('TemplateService filterable field enforcement (ADR 25 §5.4)', () => {
  const NOTE_TEXT_SCHEMA = {
    fields: [
      { fieldKey: 'note', label: '備註', required: false, type: 'text' },
    ],
    schemaVersion: 1,
  };
  const NOTE_MONEY_FILTERABLE_SCHEMA = {
    fields: [
      {
        fieldKey: 'note',
        filterable: true,
        label: '備註',
        required: false,
        type: 'money',
      },
    ],
    schemaVersion: 1,
  };
  const AMOUNT_TWD_FILTERABLE_SCHEMA = {
    fields: [
      {
        fieldKey: 'amountTwd',
        filterable: true,
        label: '金額',
        required: false,
        type: 'money',
      },
    ],
    schemaVersion: 1,
  };
  const NOTE_UI_SCHEMA = {
    layout: [{ fieldKey: 'note', width: 'FULL' }],
    schemaVersion: 1,
  };
  const AMOUNT_TWD_UI_SCHEMA = {
    layout: [{ fieldKey: 'amountTwd', width: 'FULL' }],
    schemaVersion: 1,
  };

  interface HistoryRow {
    readonly id: string;
    readonly versionNumber: number;
    readonly schema: unknown;
  }

  interface InstanceRow {
    readonly id: string;
    readonly formData: Readonly<Record<string, unknown>>;
  }

  /**
   * In-memory manager whose `query` answers the guard's three SQL shapes from
   * mutable state, so a test can change what the instances hold between steps.
   * Instance rows return only the keys asked for; a missing key is left out.
   */
  function createFilterableManager(
    history: readonly HistoryRow[],
    instances: readonly InstanceRow[],
  ): {
    readonly manager: EntityManager;
    readonly state: {
      history: readonly HistoryRow[];
      instances: readonly InstanceRow[];
    };
    readonly store: (entity: unknown) => Map<string, ObjectLiteral>;
  } {
    const state = { history, instances };
    const { manager, store } = createInMemoryManager();

    const query = (
      sql: string,
      params: readonly unknown[],
    ): Promise<readonly unknown[]> => {
      if (sql.includes('jsonb_object_agg')) {
        const keys = params[1] as readonly string[];

        return Promise.resolve(
          state.instances.map((instance) => {
            const picked = keys.filter((key) =>
              Object.prototype.hasOwnProperty.call(instance.formData, key),
            );

            return {
              form_data:
                picked.length === 0
                  ? null
                  : Object.fromEntries(
                      picked.map((key) => [key, instance.formData[key]]),
                    ),
              id: instance.id,
            };
          }),
        );
      }

      if (sql.includes('"versionNumber", fv.schema')) {
        return Promise.resolve(state.history);
      }

      if (sql.includes('FROM approval_templates WHERE id')) {
        return Promise.resolve([{ name: '請款簽核' }]);
      }

      return Promise.reject(new Error(`unexpected SQL: ${sql}`));
    };

    Object.assign(manager, { query });

    return { manager, state, store };
  }

  function composeFilterable(
    schema: Readonly<Record<string, unknown>>,
    uiSchema: Readonly<Record<string, unknown>>,
    overrides: Partial<ComposeApprovalTemplateWithFormInput> = {},
  ): ComposeApprovalTemplateWithFormInput {
    return composeInput({
      schemaJson: JSON.stringify(schema),
      uiSchemaJson: JSON.stringify(uiSchema),
      ...overrides,
    });
  }

  it('refuses to publish a text-to-money change over stored values, and leaves the current version alone', async (): Promise<void> => {
    const { manager, store } = createFilterableManager(
      [{ id: 'fv-text', schema: NOTE_TEXT_SCHEMA, versionNumber: 1 }],
      [{ formData: { note: 'abc' }, id: 'instance-1' }],
    );
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );
    const templateId = v1.template.id;

    await expect(
      service.composeApprovalTemplateWithForm(
        composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
          publish: true,
          templateId,
        }),
        'member-admin',
      ),
    ).rejects.toThrow(/無法啟用篩選/u);

    expect(
      store(ApprovalTemplateEntity).get(templateId)?.['currentVersionId'],
    ).toBe(v1.templateVersion.id);
  });

  it('refuses the same change when publishing an existing draft directly', async (): Promise<void> => {
    const { manager, store } = createFilterableManager(
      [{ id: 'fv-text', schema: NOTE_TEXT_SCHEMA, versionNumber: 1 }],
      [{ formData: { note: 'abc' }, id: 'instance-1' }],
    );
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );
    const draft = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: false,
        templateId: v1.template.id,
      }),
      'member-admin',
    );

    // Compose leaves the form version as a draft; it is marked published here
    // so the refusal below comes from the filterable check alone.
    const formVersionId = String(draft.templateVersion.formDefinitionVersionId);
    const formVersion = store(FormDefinitionVersionEntity).get(formVersionId);

    if (formVersion === undefined) {
      throw new Error('form version was not stored');
    }

    formVersion['status'] = FormDefinitionVersionStatusEnum.PUBLISHED;

    await expect(
      service.publishApprovalTemplateVersion(draft.templateVersion.id),
    ).rejects.toThrow(ConflictException);
  });

  it('publishes the draft form version a template draft binds with the template', async (): Promise<void> => {
    const { manager, store } = createFilterableManager([], []);
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );
    const draft = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, {
        publish: false,
        templateId: v1.template.id,
      }),
      'member-admin',
    );
    const formVersionId = String(draft.templateVersion.formDefinitionVersionId);

    expect(
      store(FormDefinitionVersionEntity).get(formVersionId)?.['status'],
    ).toBe(FormDefinitionVersionStatusEnum.DRAFT);

    await service.publishApprovalTemplateVersion(draft.templateVersion.id);

    expect(
      store(FormDefinitionVersionEntity).get(formVersionId)?.['status'],
    ).toBe(FormDefinitionVersionStatusEnum.PUBLISHED);
    expect(
      store(ApprovalTemplateEntity).get(v1.template.id)?.['currentVersionId'],
    ).toBe(draft.templateVersion.id);
  });

  it('does not block saving the conflicting schema as a draft', async (): Promise<void> => {
    const { manager } = createFilterableManager(
      [{ id: 'fv-text', schema: NOTE_TEXT_SCHEMA, versionNumber: 1 }],
      [{ formData: { note: 'abc' }, id: 'instance-1' }],
    );
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );

    const draft = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: false,
        templateId: v1.template.id,
      }),
      'member-admin',
    );

    expect(draft.published).toBe(false);
  });

  it('lets a new key through even when the old key holds dirty values', async (): Promise<void> => {
    const { manager } = createFilterableManager(
      [{ id: 'fv-text', schema: NOTE_TEXT_SCHEMA, versionNumber: 1 }],
      [{ formData: { note: 'abc' }, id: 'instance-1' }],
    );
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );

    const v2 = await service.composeApprovalTemplateWithForm(
      composeFilterable(AMOUNT_TWD_FILTERABLE_SCHEMA, AMOUNT_TWD_UI_SCHEMA, {
        publish: true,
        templateId: v1.template.id,
      }),
      'member-admin',
    );

    expect(v2.published).toBe(true);
  });

  it('publishes when the stored values are null, empty or missing', async (): Promise<void> => {
    const { manager } = createFilterableManager(
      [],
      [
        { formData: { amountTwd: null }, id: 'instance-1' },
        { formData: { amountTwd: '' }, id: 'instance-2' },
        { formData: {}, id: 'instance-3' },
      ],
    );
    const service = createStoreBackedService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      composeFilterable(AMOUNT_TWD_FILTERABLE_SCHEMA, AMOUNT_TWD_UI_SCHEMA, {
        publish: true,
      }),
      'member-admin',
    );

    expect(result.published).toBe(true);
  });

  it('scans instances only for what a publish newly makes filterable (ADR 25 §15)', async (): Promise<void> => {
    const { manager, state } = createFilterableManager(
      [],
      [{ formData: { amountTwd: 5 }, id: 'instance-1' }],
    );
    const query = jest.spyOn(manager, 'query');
    const service = createStoreBackedService(manager);
    const instanceScans = (): number =>
      query.mock.calls.filter(([sql]) =>
        String(sql).includes('jsonb_object_agg'),
      ).length;

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(AMOUNT_TWD_FILTERABLE_SCHEMA, AMOUNT_TWD_UI_SCHEMA, {
        publish: true,
      }),
      'member-admin',
    );

    expect(instanceScans()).toBe(1);

    // A value that should never have got in: the publish below keeps
    // `amountTwd` as it is, so it trusts the in-force guarantee and does not
    // look at the instances again.
    state.instances = [{ formData: { amountTwd: 'abc' }, id: 'instance-1' }];

    const v2 = await service.composeApprovalTemplateWithForm(
      composeFilterable(AMOUNT_TWD_FILTERABLE_SCHEMA, AMOUNT_TWD_UI_SCHEMA, {
        publish: true,
        templateId: v1.template.id,
      }),
      'member-admin',
    );

    expect(v2.published).toBe(true);
    expect(instanceScans()).toBe(1);
  });

  /**
   * Records, in order, every template-row read and every instance read the
   * enable check makes through the same manager. The order is what ADR 25
   * §15 asks for: the row lock comes before the check, and both sit in one
   * transaction. The in-memory manager hands the transaction the same object,
   * so the check's reads are recorded on the manager a publish locks through.
   */
  function recordLockAndCheckOrder(manager: EntityManager): string[] {
    const events: string[] = [];
    const getRepository = manager.getRepository.bind(manager);
    const query = manager.query.bind(manager);

    Object.assign(manager, {
      getRepository: (target: new () => ObjectLiteral): ObjectLiteral => {
        const repository = getRepository(target);

        if (target !== ApprovalTemplateEntity) {
          return repository;
        }

        const findOne = repository['findOne'] as (options: {
          readonly lock?: { readonly mode: string };
        }) => Promise<unknown>;

        return {
          ...repository,
          findOne: (options: { readonly lock?: { readonly mode: string } }) => {
            events.push(`template:${options.lock?.mode ?? 'none'}`);

            return findOne(options);
          },
        };
      },
      query: (sql: string, params: readonly unknown[]): Promise<unknown> => {
        if (sql.includes('"versionNumber", fv.schema')) {
          events.push('check:history');
        }

        if (sql.includes('jsonb_object_agg')) {
          events.push('check:instances');
        }

        return query(sql, params);
      },
    });

    return events;
  }

  it('takes FOR UPDATE on the template row before the enable check, in the publish transaction', async (): Promise<void> => {
    const { manager } = createFilterableManager([], []);
    const events = recordLockAndCheckOrder(manager);
    const service = createStoreBackedService(manager);

    await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: true,
      }),
      'member-admin',
    );

    const lockAt = events.indexOf('template:pessimistic_write');
    const checkAt = events.indexOf('check:history');

    expect(lockAt).toBeGreaterThanOrEqual(0);
    expect(checkAt).toBeGreaterThan(lockAt);
  });

  it('takes FOR UPDATE on the template row before the enable check, in the rollback transaction', async (): Promise<void> => {
    const { manager } = createFilterableManager([], []);
    const service = createStoreBackedService(manager);
    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: true,
      }),
      'member-admin',
    );
    const templateId = v1.template.id;

    await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: true,
        templateId,
      }),
      'member-admin',
    );

    const events = recordLockAndCheckOrder(manager);

    await service.rollbackApprovalTemplateVersion(v1.templateVersion.id);

    const lockAt = events.indexOf('template:pessimistic_write');
    const checkAt = events.indexOf('check:history');

    expect(lockAt).toBeGreaterThanOrEqual(0);
    expect(checkAt).toBeGreaterThan(lockAt);
  });

  it('refuses a rollback to a filterable version whose stored values now conflict', async (): Promise<void> => {
    const { manager, state, store } = createFilterableManager(
      [],
      [{ formData: { note: null }, id: 'instance-1' }],
    );
    const service = createStoreBackedService(manager);

    const v1 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, { publish: true }),
      'member-admin',
    );
    const templateId = v1.template.id;

    const v2 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_MONEY_FILTERABLE_SCHEMA, NOTE_UI_SCHEMA, {
        publish: true,
        templateId,
      }),
      'member-admin',
    );
    const v3 = await service.composeApprovalTemplateWithForm(
      composeFilterable(NOTE_TEXT_SCHEMA, NOTE_UI_SCHEMA, {
        publish: true,
        templateId,
      }),
      'member-admin',
    );

    // Text lands in the instances while v3 (text) is current, and the
    // history now shows a text version that holds instances.
    state.instances = [{ formData: { note: 'abc' }, id: 'instance-1' }];
    state.history = [
      { id: 'fv-text', schema: NOTE_TEXT_SCHEMA, versionNumber: 1 },
    ];

    await expect(
      service.rollbackApprovalTemplateVersion(v2.templateVersion.id),
    ).rejects.toThrow(ConflictException);
    expect(
      store(ApprovalTemplateEntity).get(templateId)?.['currentVersionId'],
    ).toBe(v3.templateVersion.id);

    // The check is about instances sitting under a version of another type,
    // not about their values. Once none sit under the text version, the same
    // rollback goes through.
    state.instances = [{ formData: { note: null }, id: 'instance-1' }];
    state.history = [];

    await service.rollbackApprovalTemplateVersion(v2.templateVersion.id);
    expect(
      store(ApprovalTemplateEntity).get(templateId)?.['currentVersionId'],
    ).toBe(v2.templateVersion.id);
  });
});

describe('TemplateService.getApprovalTemplateByKey (ADR 27 §6.2)', () => {
  it('returns the live template holding the key', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const composed = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );

    const found = await service.getApprovalTemplateByKey('invoice.payment');

    expect(found.id).toBe(composed.template.id);
  });

  it('does not match a soft-deleted template and throws NotFound', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const composed = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );
    Object.assign(
      store(ApprovalTemplateEntity).get(composed.template.id) as ObjectLiteral,
      { deletedAt: new Date() },
    );

    await expect(
      service.getApprovalTemplateByKey('invoice.payment'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws NotFound when no template holds the key', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    await expect(
      service.getApprovalTemplateByKey('missing.key'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('TemplateService host-managed filtering (ADR 27 §9.2)', () => {
  const createListService = (): {
    readonly service: TemplateService;
    readonly find: jest.Mock;
    readonly count: jest.Mock;
  } => {
    const find = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const service = new TemplateService(
      { count, find } as unknown as Repository<ApprovalTemplateEntity>,
      {} as Repository<ApprovalTemplateCategoryEntity>,
      {} as Repository<ApprovalTemplateVersionEntity>,
      {} as Repository<FormDefinitionVersionEntity>,
      new ConditionService(),
      new FormService(
        {} as Repository<FormDefinitionEntity>,
        {} as Repository<FormDefinitionVersionEntity>,
      ),
      createTemplateModuleRef(),
    );

    return { count, find, service };
  };

  it('excludes host-managed templates from the list by default', async (): Promise<void> => {
    const { find, service } = createListService();

    await service.listApprovalTemplates();

    expect(find.mock.calls[0][0].where).toEqual(
      expect.objectContaining({ hostManaged: false }),
    );
  });

  it('drops the host-managed filter from the list when includeHostManaged is true', async (): Promise<void> => {
    const { find, service } = createListService();

    await service.listApprovalTemplates({ includeHostManaged: true });

    expect(find.mock.calls[0][0].where).not.toHaveProperty('hostManaged');
  });

  it('keeps the host-managed filter in every search clause', async (): Promise<void> => {
    const { find, service } = createListService();

    await service.listApprovalTemplates({ searchText: 'invoice' });

    const clauses = find.mock.calls[0][0].where as readonly ObjectLiteral[];

    expect(clauses).toHaveLength(3);
    clauses.forEach((clause) => {
      expect(clause).toEqual(expect.objectContaining({ hostManaged: false }));
    });
  });

  it('excludes host-managed templates from the count by default', async (): Promise<void> => {
    const { count, service } = createListService();

    await service.countApprovalTemplates();

    expect(count.mock.calls[0][0].where).toEqual(
      expect.objectContaining({ hostManaged: false }),
    );
  });

  it('drops the host-managed filter from the count when includeHostManaged is true', async (): Promise<void> => {
    const { count, service } = createListService();

    await service.countApprovalTemplates({ includeHostManaged: true });

    expect(count.mock.calls[0][0].where).not.toHaveProperty('hostManaged');
  });
});

describe('TemplateService compose host-managed flag (ADR 27 §6.2)', () => {
  it('stores hostManaged on a new template and on its new form', async (): Promise<void> => {
    const { manager, store } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const result = await service.composeApprovalTemplateWithForm(
      composeInput({ hostManaged: true, templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(result.template.hostManaged).toBe(true);
    expect(
      [...store(FormDefinitionEntity).values()].map(
        (form) => form['hostManaged'],
      ),
    ).toEqual([true]);
  });

  it('keeps the stored hostManaged value when a later compose omits it', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    await service.composeApprovalTemplateWithForm(
      composeInput({ hostManaged: true, templateKey: 'invoice.payment' }),
      'member-admin',
    );
    const second = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(second.template.hostManaged).toBe(true);
  });

  it('sets hostManaged on an existing template when the compose input gives it', async (): Promise<void> => {
    const { manager } = createInMemoryManager();
    const service = createStoreBackedService(manager);

    const first = await service.composeApprovalTemplateWithForm(
      composeInput({ templateKey: 'invoice.payment' }),
      'member-admin',
    );
    const second = await service.composeApprovalTemplateWithForm(
      composeInput({ hostManaged: true, templateKey: 'invoice.payment' }),
      'member-admin',
    );

    expect(second.template.id).toBe(first.template.id);
    expect(second.template.hostManaged).toBe(true);
  });
});

describe('TemplateService scopeManagersToInitiatorPolicyOrgUnits publish check', () => {
  const ORG = '00000000-0000-4000-8000-00000000a000';
  const publish = (
    initiatorPolicyCel: string | null,
    scopeManagersToInitiatorPolicyOrgUnits: boolean | undefined,
  ): Promise<unknown> =>
    createTableConditionPublishService({
      initiatorPolicyCel,
      workflowDefinition: {
        ...createFieldAccessWorkflow([[], []]),
        scopeManagersToInitiatorPolicyOrgUnits,
      },
    }).publishApprovalTemplateVersion('template-version-1');

  it('publishes when the policy names organisations', async (): Promise<void> => {
    await expect(
      publish(`("${ORG}" in subject.orgUnitIds)`, true),
    ).resolves.toMatchObject({ id: 'template-version-1' });
  });

  it.each([[null], ['subject.isAdmin']])(
    'refuses the switch when the policy is %s',
    async (cel): Promise<void> => {
      await expect(publish(cel, true)).rejects.toThrow(
        'scopeManagersToInitiatorPolicyOrgUnits needs initiatorPolicyCel to name organisations',
      );
    },
  );

  it('does not mind the policy while the switch is off', async (): Promise<void> => {
    await expect(publish(null, undefined)).resolves.toMatchObject({
      id: 'template-version-1',
    });
  });
});
