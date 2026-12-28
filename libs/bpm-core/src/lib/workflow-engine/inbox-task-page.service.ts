import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import {
  CaseTitleInstance,
  readApprovalInstanceCaseTitle,
} from '@rytass/bpm-core-shared';
import { In, Repository } from 'typeorm';
import type { BPMAuthContext } from '../bpm-auth';
import {
  BPM_ROOT_OPTIONS,
  BPMRootRuntimeOptions,
} from '../bpm/bpm-root-options';
import { IdentityService } from '../identity/identity.service';
import { resolveBPMOrganizationTimeZone } from '../organization/organization-time-zone';
import { ApprovalTemplateEntity } from '../template/approval-template.entity';
import { ActivityLogEntity } from './activity-log.entity';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import {
  BPM_INBOX_COLUMN_PROVIDER,
  BPMInboxColumn,
  BPMInboxColumnCase,
  BPMInboxColumnProvider,
} from './inbox-column-provider';
import {
  InboxColumnValuesByCase,
  readInboxColumnDefinitions,
  readInboxColumnValues,
  resolveInboxColumnsTimeoutMs,
} from './inbox-column-provider.runner';
import { callWithinTimeout, describeInboxCallFailure } from './inbox-host-call';
import {
  readOwnTaskArrival,
  readTransferCarriedArrivals,
} from './inbox-task-arrival';
import {
  assertWithinInboxHostColumnLimit,
  filterInboxTaskRows,
  InboxTaskPageFilterArgs,
  InboxTaskPageQuery,
  InboxTaskPageRow,
  InboxTaskPageSortArgs,
  parseInboxTaskPageQuery,
  sliceInboxTaskPage,
  sortInboxTaskRows,
} from './inbox-task-page';
import {
  InboxTaskPageItemObject,
  InboxTaskPageObject,
} from './inbox-task-page.object';
import { TaskEntity } from './task.entity';
import { WorkflowEngineService } from './workflow-engine.service';

export const BPM_INBOX_HOST_COLUMNS_UNAVAILABLE_CODE =
  'BPM_INBOX_HOST_COLUMNS_UNAVAILABLE';
export const BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE_CODE =
  'BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE';

export interface InboxTaskPageArgs {
  readonly filters?: readonly InboxTaskPageFilterArgs[] | null;
  readonly page?: number | null;
  readonly pageSize?: number | null;
  readonly sort?: InboxTaskPageSortArgs | null;
}

type CaseRecord = Pick<
  ApprovalInstanceEntity,
  | 'businessKey'
  | 'id'
  | 'initiatorMemberId'
  | 'startedAt'
  | 'templateId'
  | 'title'
>;

type CaseForm = Pick<
  ApprovalInstanceEntity,
  'formData' | 'formDataOptionSnapshot' | 'formDefinitionSnapshot' | 'id'
> &
  Partial<Pick<ApprovalInstanceEntity, 'workflowSnapshot'>>;

type TemplateRecord = Pick<ApprovalTemplateEntity, 'id' | 'key' | 'name'>;

interface Row extends InboxTaskPageRow {
  readonly record: CaseRecord;
  readonly task: TaskEntity;
  readonly template: TemplateRecord | null;
}

function createUnavailable(
  code: string,
  message: string,
): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code,
    error: 'Service Unavailable',
    message: `${code}: ${message}`,
    statusCode: 503,
  });
}

function unique(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
}

function hasCaseTitleFields(form: CaseForm): boolean {
  const definition =
    form.formDefinitionSnapshot as CaseTitleInstance['formDefinitionSnapshot'];

  return Boolean(definition?.uiSchema?.caseTitleFieldKeys?.length);
}

function readCaseTitle(record: CaseRecord, form: CaseForm | undefined): string {
  return readApprovalInstanceCaseTitle({
    formData: (form?.formData ?? {}) as CaseTitleInstance['formData'],
    formDataOptionSnapshot: form?.formDataOptionSnapshot ?? {},
    formDefinitionSnapshot: (form?.formDefinitionSnapshot ??
      {}) as CaseTitleInstance['formDefinitionSnapshot'],
    id: record.id,
    title: record.title,
    workflowSnapshot: form?.workflowSnapshot,
  });
}

/**
 * The signed-in member's open tasks as one searchable, sortable page. The open
 * tasks are the ones `inboxTasks` lists; all of them are read, and what a
 * request does not sort or search by is read for its page only. Every read is
 * one query over a batch of ids.
 */
@Injectable()
export class InboxTaskPageService {
  private readonly logger = new Logger(InboxTaskPageService.name);
  private readonly provider: BPMInboxColumnProvider | null;
  private readonly columns: readonly BPMInboxColumn[];
  private readonly timeoutMs: number;
  private readonly timeZone: string;

  constructor(
    private readonly workflowEngineService: WorkflowEngineService,
    @InjectRepository(ApprovalInstanceEntity)
    private readonly instanceRepository: Repository<ApprovalInstanceEntity>,
    @InjectRepository(ApprovalTemplateEntity)
    private readonly templateRepository: Repository<ApprovalTemplateEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepository: Repository<TaskEntity>,
    @InjectRepository(ActivityLogEntity)
    private readonly activityLogRepository: Repository<ActivityLogEntity>,
    private readonly moduleRef: ModuleRef,
    @Optional()
    @Inject(BPM_ROOT_OPTIONS)
    rootOptions?: BPMRootRuntimeOptions,
    @Optional()
    @Inject(BPM_INBOX_COLUMN_PROVIDER)
    injectedProvider?: BPMInboxColumnProvider,
  ) {
    // A binding under the token wins over the runtime instance.
    this.provider = injectedProvider ?? rootOptions?.inboxColumns ?? null;
    this.columns = readInboxColumnDefinitions(this.provider);
    this.timeoutMs = resolveInboxColumnsTimeoutMs(
      rootOptions?.inboxColumnsTimeoutMs,
    );
    this.timeZone = resolveBPMOrganizationTimeZone(
      rootOptions?.organizationTimeZone,
    );
  }

  /**
   * Only `viewer`'s own tasks: there is no way to name another member. The
   * arguments are checked before anything is read.
   */
  async readPage(
    viewer: BPMAuthContext,
    args: InboxTaskPageArgs,
  ): Promise<InboxTaskPageObject> {
    const query = parseInboxTaskPageQuery(
      args.sort,
      args.filters,
      this.columns,
    );
    const openTasks = await this.workflowEngineService.listOpenInboxTasks(
      viewer.memberId,
    );
    const fields = [
      ...query.conditions.map((condition) => condition.field),
      ...(query.sort ? [query.sort.field] : []),
    ];
    const uses = (key: string): boolean =>
      fields.some((field): boolean => field.key === key);
    const records = await this.readCaseRecords(openTasks);
    const templates = await this.readTemplates([...records.values()]);
    const arrivals = await readTransferCarriedArrivals(
      openTasks,
      this.activityLogRepository,
      this.taskRepository,
    );
    // Read for every case only when the request sorts or searches by them.
    const titleForms = uses('caseTitle')
      ? await this.readForms([...records.keys()])
      : null;
    const allNames = uses('initiatorName')
      ? await this.readNames([...records.values()])
      : undefined;

    if (allNames === null) {
      throw createUnavailable(
        BPM_INBOX_INITIATOR_NAMES_UNAVAILABLE_CODE,
        'applicant names cannot be read, so the list cannot be sorted or searched by them',
      );
    }

    const rows = openTasks.flatMap((task): readonly Row[] => {
      const record = records.get(task.instanceId);

      if (!record) {
        return [];
      }

      const template = templates.get(record.templateId) ?? null;

      return [
        {
          arrivedAt: arrivals.get(task.id) ?? readOwnTaskArrival(task),
          caseNumber: record.id,
          caseTitle: titleForms
            ? readCaseTitle(record, titleForms.get(record.id))
            : null,
          createdAt: task.createdAt,
          hostValues: new Map(),
          initiatorName: allNames?.get(record.initiatorMemberId) ?? null,
          record,
          submittedAt: record.startedAt,
          task,
          taskId: task.id,
          template,
          templateName: template?.name ?? null,
        },
      ];
    });
    const matched = await this.matchRows(viewer, query, rows, titleForms);
    const ordered = sortInboxTaskRows(matched.rows, query.sort);
    const pageRows = sliceInboxTaskPage(ordered, args.page, args.pageSize);

    return this.readItems(viewer, pageRows, {
      allNames,
      hostValues: matched.hostValues,
      openCount: openTasks.length,
      titleForms,
      totalCount: ordered.length,
    });
  }

  /**
   * Applies the built-in conditions first, so the host is asked only about
   * what they leave, and the host's own conditions on what it answers.
   */
  private async matchRows(
    viewer: BPMAuthContext,
    query: InboxTaskPageQuery,
    rows: readonly Row[],
    titleForms: ReadonlyMap<string, CaseForm> | null,
  ): Promise<{
    readonly hostValues: InboxColumnValuesByCase | null;
    readonly rows: readonly Row[];
  }> {
    const builtIn = filterInboxTaskRows(
      rows,
      query.conditions.filter(({ field }) => field.source === 'BUILT_IN'),
      this.timeZone,
    );
    const hostConditions = query.conditions.filter(
      ({ field }) => field.source === 'HOST',
    );

    if (!hostConditions.length && query.sort?.field.source !== 'HOST') {
      return { hostValues: null, rows: builtIn };
    }

    assertWithinInboxHostColumnLimit(builtIn.length);

    const hostValues = await this.readHostValues(viewer, builtIn, titleForms);

    if (!hostValues) {
      throw createUnavailable(
        BPM_INBOX_HOST_COLUMNS_UNAVAILABLE_CODE,
        'host columns cannot be read, so the list cannot be sorted or searched by them',
      );
    }

    return {
      hostValues,
      rows: filterInboxTaskRows(
        builtIn.map((row): Row => ({
          ...row,
          hostValues: hostValues.get(row.record.id) ?? row.hostValues,
        })),
        hostConditions,
        this.timeZone,
      ),
    };
  }

  /** Fills in what the rows of one page still lack. */
  private async readItems(
    viewer: BPMAuthContext,
    rows: readonly Row[],
    known: {
      readonly allNames: ReadonlyMap<string, string> | undefined;
      readonly hostValues: InboxColumnValuesByCase | null;
      readonly openCount: number;
      readonly titleForms: ReadonlyMap<string, CaseForm> | null;
      readonly totalCount: number;
    },
  ): Promise<InboxTaskPageObject> {
    const forms =
      known.titleForms ??
      (await this.readForms(unique(rows.map((row) => row.record.id))));
    const names =
      known.allNames ?? (await this.readNames(rows.map((row) => row.record)));
    const hostValues =
      known.hostValues ??
      (this.columns.length
        ? await this.readHostValues(viewer, rows, forms)
        : new Map<string, ReadonlyMap<string, string>>());
    const tasks =
      await this.workflowEngineService.attachInboxCandidateSummaries(
        rows.map((row) => row.task),
      );
    const taskById = new Map(tasks.map((task) => [task.id, task]));

    return {
      hostColumnsUnavailable: hostValues === null,
      initiatorNamesUnavailable: names === null,
      items: rows.map((row): InboxTaskPageItemObject => {
        const values = hostValues?.get(row.record.id);

        return {
          arrivedAt: row.arrivedAt,
          caseTitle:
            row.caseTitle ??
            readCaseTitle(row.record, forms.get(row.record.id)),
          hostColumns: this.columns.map(({ key }) => ({
            key,
            value: values?.get(key) ?? null,
          })),
          initiatorMemberId: row.record.initiatorMemberId,
          initiatorName: names?.get(row.record.initiatorMemberId) ?? null,
          submittedAt: row.submittedAt,
          task: taskById.get(row.taskId) ?? row.task,
          templateName: row.templateName,
        };
      }),
      openCount: known.openCount,
      totalCount: known.totalCount,
    };
  }

  private async readCaseRecords(
    tasks: readonly TaskEntity[],
  ): Promise<ReadonlyMap<string, CaseRecord>> {
    if (!tasks.length) {
      return new Map();
    }

    const records = await this.instanceRepository.find({
      select: {
        businessKey: true,
        id: true,
        initiatorMemberId: true,
        startedAt: true,
        templateId: true,
        title: true,
      },
      where: { id: In([...unique(tasks.map((task) => task.instanceId))]) },
    });

    return new Map(records.map((record) => [record.id, record]));
  }

  private async readTemplates(
    records: readonly CaseRecord[],
  ): Promise<ReadonlyMap<string, TemplateRecord>> {
    if (!records.length) {
      return new Map();
    }

    const templates = await this.templateRepository.find({
      select: { id: true, key: true, name: true },
      where: {
        id: In([...unique(records.map((record) => record.templateId))]),
      },
      // A case outlives the template it started from.
      withDeleted: true,
    });

    return new Map(templates.map((template) => [template.id, template]));
  }

  private async readForms(
    instanceIds: readonly string[],
  ): Promise<ReadonlyMap<string, CaseForm>> {
    if (!instanceIds.length) {
      return new Map();
    }

    const forms = await this.instanceRepository.find({
      select: {
        formData: true,
        formDataOptionSnapshot: true,
        formDefinitionSnapshot: true,
        id: true,
      },
      where: { id: In([...instanceIds]) },
    });
    // A title made of chosen fields also needs the workflow, to know which of
    // them could be filled in later; it is read for those cases only.
    const composedIds = forms.filter(hasCaseTitleFields).map((form) => form.id);
    const workflows = composedIds.length
      ? await this.instanceRepository.find({
          select: { id: true, workflowSnapshot: true },
          where: { id: In(composedIds) },
        })
      : [];
    const workflowById = new Map(
      workflows.map((item) => [item.id, item.workflowSnapshot]),
    );

    return new Map(
      forms.map((form) => [
        form.id,
        { ...form, workflowSnapshot: workflowById.get(form.id) },
      ]),
    );
  }

  /**
   * Applicant names by member id, or `null` when they cannot be read, which
   * includes no answer within `inboxColumnsTimeoutMs`.
   */
  private async readNames(
    records: readonly CaseRecord[],
  ): Promise<ReadonlyMap<string, string> | null> {
    if (!records.length) {
      return new Map();
    }

    try {
      const identity = this.moduleRef.get(IdentityService, { strict: false });
      const members = await callWithinTimeout(
        () =>
          identity.resolveMembers(
            records.map((record) => record.initiatorMemberId),
          ),
        this.timeoutMs,
      );

      return new Map(members.map((member) => [member.memberId, member.name]));
    } catch (error: unknown) {
      const { frames, summary } = describeInboxCallFailure(
        error,
        records.length,
      );

      this.logger.error(
        `Inbox page cannot read applicant names: ${summary}`,
        frames,
      );

      return null;
    }
  }

  /**
   * The host's values for the cases of `rows`, or `null` when it gave no
   * usable answer. `forms` are used when already read; otherwise only the form
   * data is read.
   */
  private async readHostValues(
    viewer: BPMAuthContext,
    rows: readonly Row[],
    forms: ReadonlyMap<string, CaseForm> | null,
  ): Promise<InboxColumnValuesByCase | null> {
    const provider = this.provider;
    const rowById = new Map(rows.map((row) => [row.record.id, row]));

    if (!provider || !rowById.size) {
      return new Map();
    }

    const formData: ReadonlyMap<string, Pick<CaseForm, 'formData'>> = forms ??
    new Map(
      (
        await this.instanceRepository.find({
          select: { formData: true, id: true },
          where: { id: In([...rowById.keys()]) },
        })
      ).map((form) => [form.id, form]),
    );
    const cases = [...rowById.values()].map(
      ({ record, template }): BPMInboxColumnCase => ({
        businessKey: record.businessKey,
        formData: formData.get(record.id)?.formData ?? {},
        initiatorMemberId: record.initiatorMemberId,
        instanceId: record.id,
        templateId: record.templateId,
        templateKey: template?.key ?? null,
        templateName: template?.name ?? null,
        title: record.title,
      }),
    );

    return readInboxColumnValues(
      provider,
      this.columns,
      cases,
      viewer,
      this.timeoutMs,
      this.logger,
    );
  }
}
