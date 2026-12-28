import {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import { SIGNER_RECALL_ERROR_CODES } from '@rytass/bpm-core-shared/status';
import {
  BPMGraphQLRequestError,
  readRequestErrorCode,
} from '../graphql-client';
import {
  adminCancelApprovalInstance,
  decideTask,
  listApprovalHistoryTasks,
  listApprovalHistoryTasksPage,
  listApprovalInstances,
  cancelAdhocDirective,
  configureAdhocCompletionNotification,
  configureAdhocStageNotification,
  listAdhocDirectives,
  readAdhocHeldMemberIds,
  requestAdhocCountersign,
  listAdhocTargetCandidates,
  listApprovalInstancesPage,
  listFilterableFieldIssues,
  listInboxTasks,
  listInboxTasksPage,
  readInboxTaskPage,
  listInactiveMembersWithOpenTasks,
  listMemberOpenTasks,
  listStuckApprovalInstancesPage,
  reassignMemberTasks,
  reassignTask,
  readApprovalInstance,
  listInitiatorOrgUnitScopeOptions,
  readApprovalInstanceOrgUnitScope,
  readRecallableTaskId,
  recallTaskApproval,
  requestAdhocPreApproval,
  resubmitApprovalInstance,
  searchAdhocTargetPositionOptions,
  submitApprovalInstance,
  isFormDataCaseTitle,
  readApprovalInstanceCaseTitle,
  readApprovalInstanceTitles,
  listLaunchableTemplates,
  readFormDataCaseTitle,
  retryWorkflowWebhookDelivery,
  listWorkflowWebhookDeliveries,
  readLaunchContext,
  supplementInstanceAttachment,
  uploadAttachment,
} from './workflow-api';
import type { ApprovalInstanceRecord } from './workflow-api';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';

interface CapturedRequest {
  readonly query: string;
  readonly variables?: Readonly<Record<string, unknown>>;
}

function installFetchMock<TData>(payload: TData): {
  readonly capture: () => CapturedRequest;
  readonly restore: () => void;
} {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<
    Promise<Response>,
    [RequestInfo | URL, RequestInit?]
  >();
  fetchMock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ data: payload }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
  );
  (global as { fetch: typeof fetch }).fetch =
    fetchMock as unknown as typeof fetch;

  return {
    capture: (): CapturedRequest => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const init = fetchMock.mock.calls[0]?.[1];
      return JSON.parse(String(init?.body ?? '{}')) as CapturedRequest;
    },
    restore: (): void => {
      (global as { fetch: typeof fetch }).fetch = originalFetch;
    },
  };
}

type Responder = (
  query: string,
  variables: Readonly<Record<string, unknown>>,
) => unknown;

function mockRequests(respond: Responder): CapturedRequest[] {
  const requests: CapturedRequest[] = [];
  (global as { fetch: typeof fetch }).fetch = jest.fn(
    async (_url: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as CapturedRequest;
      requests.push(request);

      return new Response(
        JSON.stringify({
          data: respond(request.query, request.variables ?? {}),
        }),
        { headers: { 'Content-Type': 'application/json' }, status: 200 },
      );
    },
  ) as unknown as typeof fetch;

  return requests;
}

describe('@rytass/bpm-core-client/workflow', () => {
  describe('listApprovalInstances', () => {
    it('issues the ApprovalInstances query with no variables', async (): Promise<void> => {
      const harness = installFetchMock({ approvalInstances: [] });
      try {
        const instances = await listApprovalInstances();
        const request = harness.capture();

        expect(request.query).toContain('query ApprovalInstances');
        expect(request.query).toContain('submittedByMemberId');
        expect(request.variables).toBeUndefined();
        expect(instances).toEqual([]);
      } finally {
        harness.restore();
      }
    });
  });

  describe('listApprovalInstancesPage', () => {
    it('selects submittedByMemberId on the paged list too', async (): Promise<void> => {
      const originalFetch = global.fetch;
      const queries: string[] = [];

      (global as { fetch: typeof fetch }).fetch = jest.fn(
        async (_url: RequestInfo | URL, init?: RequestInit) => {
          queries.push(
            (JSON.parse(String(init?.body)) as { query: string }).query,
          );

          return new Response(
            JSON.stringify({
              data: {
                approvalInstancePageInfo: {
                  hasNextPage: false,
                  hasPreviousPage: false,
                  page: 1,
                  pageSize: 10,
                  totalCount: 0,
                  totalPages: 1,
                },
                approvalInstances: [],
              },
            }),
            {
              headers: { 'Content-Type': 'application/json' },
              status: 200,
            },
          );
        },
      ) as unknown as typeof fetch;

      try {
        await listApprovalInstancesPage({
          page: 1,
          pageSize: 10,
          searchText: null,
          state: null,
          templateId: null,
          view: 'SENT',
        });

        const listQuery = queries.find((query) =>
          query.includes('query ApprovalInstancesPage('),
        );

        expect(listQuery).toContain('submittedByMemberId');
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('listApprovalInstancesPage field filters and sort (ADR 25)', () => {
    const pageInfoPayload = {
      approvalInstancePageInfo: {
        hasNextPage: false,
        hasPreviousPage: false,
        page: 1,
        pageSize: 10,
        totalCount: 0,
        totalPages: 1,
      },
    };

    const respondPage: Responder = (query) =>
      query.includes('query ApprovalInstancePageInfo(')
        ? pageInfoPayload
        : { approvalInstances: [] };

    it('sends fieldFilters and sort as variables on both queries', async (): Promise<void> => {
      const originalFetch = global.fetch;
      const requests = mockRequests(respondPage);

      try {
        await listApprovalInstancesPage({
          fieldFilters: [
            { fieldKey: 'amount', from: '100', operator: 'RANGE', to: '500' },
            { fieldKey: 'dept', operator: 'IN', values: ['sales', 'ops'] },
          ],
          page: 1,
          pageSize: 10,
          searchText: null,
          sort: [
            { direction: 'ASC', field: 'amount' },
            { field: 'submittedAt' },
          ],
          state: null,
          templateId: 'tpl-1',
          view: 'ALL',
        });

        const listRequest = requests.find((request) =>
          request.query.includes('query ApprovalInstancesPage('),
        );
        const pageInfoRequest = requests.find((request) =>
          request.query.includes('query ApprovalInstancePageInfo('),
        );

        for (const request of [listRequest, pageInfoRequest]) {
          expect(request?.query).toContain(
            '$fieldFilters: [ApprovalInstanceFieldFilterInput!]',
          );
          expect(request?.query).toContain(
            '$sort: [ApprovalInstanceSortInput!]',
          );
          expect(request?.query).toContain('fieldFilters: $fieldFilters');
          expect(request?.query).toContain('sort: $sort');
          expect(request?.variables).toMatchObject({
            fieldFilters: [
              { fieldKey: 'amount', from: '100', operator: 'RANGE', to: '500' },
              { fieldKey: 'dept', operator: 'IN', values: ['sales', 'ops'] },
            ],
            sort: [
              { direction: 'ASC', field: 'amount' },
              { direction: 'DESC', field: 'submittedAt' },
            ],
            templateId: 'tpl-1',
          });
        }
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });

    it('sends null when no filter or sort is given, so the server default holds', async (): Promise<void> => {
      const originalFetch = global.fetch;
      const requests = mockRequests(respondPage);

      try {
        await listApprovalInstancesPage({
          fieldFilters: [],
          page: 1,
          pageSize: 10,
          searchText: null,
          sort: [],
          state: null,
          templateId: null,
          view: 'SENT',
        });

        const listRequest = requests.find((request) =>
          request.query.includes('query ApprovalInstancesPage('),
        );

        expect(listRequest?.variables).toMatchObject({
          fieldFilters: null,
          sort: null,
        });
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('listFilterableFieldIssues', () => {
    it('sends the template or form id with the schema and returns the issues', async (): Promise<void> => {
      const originalFetch = global.fetch;
      const issue = {
        conflictVersionNumbers: [],
        fieldType: 'number',
        invalidInstanceCount: 2,
        kind: 'INVALID_VALUES',
        label: '金額',
        message: '欄位「金額」（amount）無法啟用篩選',
        path: 'amount',
        sampleInstanceIds: ['case-1', 'case-2'],
        templateId: 'tpl-1',
        templateName: '請款',
      };
      const requests = mockRequests(() => ({
        filterableFieldIssues: [issue],
      }));

      try {
        const result = await listFilterableFieldIssues({
          formDefinitionId: 'form-1',
          schemaJson: '{"fields":[]}',
          templateId: null,
        });

        expect(requests[0]?.query).toContain('filterableFieldIssues(');
        expect(requests[0]?.variables).toEqual({
          formDefinitionId: 'form-1',
          schemaJson: '{"fields":[]}',
          templateId: null,
        });
        expect(result).toEqual([issue]);
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('readApprovalInstance', () => {
    it('passes id as a variable and unwraps the instance record', async (): Promise<void> => {
      const fixture = {
        approvalInstance: {
          completedAt: null,
          formDataJson: '{}',
          formDefinitionSnapshotJson: '{}',
          id: 'instance-1',
          initiatorMemberId: 'member-001',
          startedAt: '2026-05-26T00:00:00.000Z',
          state: 'RUNNING',
          submittedByMemberId: 'member-assistant',
          templateId: 'template-1',
          templateVersionId: 'tv-1',
          title: 'Test instance',
          workflowSnapshotJson: '{}',
        },
        tasks: [],
        workflowTokens: [],
        activityLogs: [],
      };
      const harness = installFetchMock(fixture);
      try {
        const result = await readApprovalInstance('instance-1');
        const request = harness.capture();

        expect(request.query).toContain('query ApprovalInstance');
        expect(request.query).toContain('submittedByMemberId');
        expect(request.variables).toEqual({ id: 'instance-1' });
        expect(result.instance.id).toBe('instance-1');
        expect(result.instance.submittedByMemberId).toBe('member-assistant');
        expect(result.tasks).toEqual([]);
        expect(result.workflowTokens).toEqual([]);
      } finally {
        harness.restore();
      }
    });
  });

  describe('form data fingerprint', () => {
    it('reads the form data fingerprint with an instance', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalInstance: {
          formDataFingerprint: 'fingerprint-1',
          formDataJson: '{}',
          formDefinitionSnapshotJson: '{}',
          id: 'instance-1',
          workflowSnapshotJson: '{}',
        },
        activityLogs: [],
        tasks: [],
        workflowTokens: [],
      });
      try {
        const result = await readApprovalInstance('instance-1');
        const request = harness.capture();

        expect(request.query).toContain('formDataFingerprint');
        expect(result.instance.formDataFingerprint).toBe('fingerprint-1');
      } finally {
        harness.restore();
      }
    });
  });

  describe('readApprovalInstanceOrgUnitScope', () => {
    it('reads the scope in its own query, leaving the instance query as an older server knows it', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalInstance: {
          formDataJson: '{}',
          formDefinitionSnapshotJson: '{}',
          id: 'instance-1',
          workflowSnapshotJson: '{}',
        },
        activityLogs: [],
        tasks: [],
        workflowTokens: [],
      });
      try {
        await readApprovalInstance('instance-1');

        // A server that does not know the field would fail the whole page.
        expect(harness.capture().query).not.toContain(
          'initiatorOrgUnitScopeIds',
        );
      } finally {
        harness.restore();
      }
    });

    it('passes the id and returns the scope', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalInstance: { initiatorOrgUnitScopeIds: ['unit-a', 'unit-b'] },
      });
      try {
        const result = await readApprovalInstanceOrgUnitScope('instance-1');
        const request = harness.capture();

        expect(request.query).toContain('initiatorOrgUnitScopeIds');
        expect(request.variables).toEqual({ id: 'instance-1' });
        expect(result).toEqual(['unit-a', 'unit-b']);
      } finally {
        harness.restore();
      }
    });

    it.each([
      [{ approvalInstance: { initiatorOrgUnitScopeIds: null } }],
      [{ approvalInstance: { initiatorOrgUnitScopeIds: [] } }],
      [{ approvalInstance: null }],
    ])(
      'answers null for a case without a scope (%j)',
      async (payload): Promise<void> => {
        const harness = installFetchMock(payload);
        try {
          expect(
            await readApprovalInstanceOrgUnitScope('instance-1'),
          ).toBeNull();
        } finally {
          harness.restore();
        }
      },
    );
  });

  describe('listInitiatorOrgUnitScopeOptions', () => {
    it('asks for the trees of one template and returns them', async (): Promise<void> => {
      const harness = installFetchMock({
        initiatorOrgUnitScopeOptions: [{ name: 'A', orgUnitId: 'unit-a' }],
      });
      try {
        const result = await listInitiatorOrgUnitScopeOptions('template-1');
        const request = harness.capture();

        expect(request.query).toContain('initiatorOrgUnitScopeOptions');
        expect(request.variables).toEqual({ templateId: 'template-1' });
        expect(result).toEqual([{ name: 'A', orgUnitId: 'unit-a' }]);
      } finally {
        harness.restore();
      }
    });
  });

  describe('submitApprovalInstance initiatorOrgUnitScopeIds', () => {
    const base = {
      formData: { amount: 10 },
      initiatorMemberId: 'member-001',
      templateId: 'template-1',
      title: null,
    };
    const result = { submitApprovalInstance: { id: 'instance-1' } };
    const readInput = async (scope: {
      readonly initiatorOrgUnitScopeIds?: readonly string[] | null;
    }): Promise<Record<string, unknown>> => {
      const harness = installFetchMock(result);

      try {
        await submitApprovalInstance({ ...base, ...scope });

        return harness.capture().variables?.['input'] as Record<
          string,
          unknown
        >;
      } finally {
        harness.restore();
      }
    };

    it('sends the scope the host gave', async (): Promise<void> => {
      expect(await readInput({ initiatorOrgUnitScopeIds: ['unit-b'] })).toEqual(
        {
          formDataJson: '{"amount":10}',
          initiatorMemberId: 'member-001',
          initiatorMetadataSnapshotJson: null,
          initiatorOrgUnitScopeIds: ['unit-b'],
          templateId: 'template-1',
          title: null,
        },
      );
    });

    it('sends an empty scope as is, for the server to refuse', async (): Promise<void> => {
      expect(await readInput({ initiatorOrgUnitScopeIds: [] })).toEqual(
        expect.objectContaining({ initiatorOrgUnitScopeIds: [] }),
      );
    });

    it.each([[{}], [{ initiatorOrgUnitScopeIds: null }]])(
      'leaves the field out of the input without a scope (%j)',
      async (scope): Promise<void> => {
        expect(await readInput(scope)).toEqual({
          formDataJson: '{"amount":10}',
          initiatorMemberId: 'member-001',
          initiatorMetadataSnapshotJson: null,
          templateId: 'template-1',
          title: null,
        });
      },
    );
  });

  describe('resubmitApprovalInstance comment', () => {
    const base = {
      formData: { amount: 10 },
      initiatorMemberId: 'member-001',
      instanceId: 'instance-1',
      title: null,
    };
    const result = {
      resubmitApprovalInstance: { id: 'instance-1', state: 'RUNNING' },
    };

    it('sends the comment the applicant wrote', async (): Promise<void> => {
      const harness = installFetchMock(result);
      try {
        await resubmitApprovalInstance({ ...base, comment: '已補上報價單' });

        const input = harness.capture().variables?.['input'] as Record<
          string,
          unknown
        >;

        expect(input).toEqual({
          comment: '已補上報價單',
          formDataJson: '{"amount":10}',
          initiatorMemberId: 'member-001',
          instanceId: 'instance-1',
          title: null,
        });
      } finally {
        harness.restore();
      }
    });

    it('trims the comment before sending it', async (): Promise<void> => {
      const harness = installFetchMock(result);
      try {
        await resubmitApprovalInstance({
          ...base,
          comment: '  已補上報價單  ',
        });

        const input = harness.capture().variables?.['input'] as Record<
          string,
          unknown
        >;

        expect(input['comment']).toBe('已補上報價單');
      } finally {
        harness.restore();
      }
    });

    // Leaving the key out keeps the request valid against a server that
    // predates the field.
    it.each([
      ['no comment is given', undefined],
      ['the comment is null', null],
      ['the comment is blank', '   '],
    ])('omits comment when %s', async (_label, comment): Promise<void> => {
      const harness = installFetchMock(result);
      try {
        await resubmitApprovalInstance({ ...base, comment });

        const input = harness.capture().variables?.['input'] as Record<
          string,
          unknown
        >;

        expect(Object.keys(input).sort()).toEqual([
          'formDataJson',
          'initiatorMemberId',
          'instanceId',
          'title',
        ]);
      } finally {
        harness.restore();
      }
    });
  });

  describe('decideTask fill', () => {
    const decision = {
      action: 'APPROVED',
      comment: null,
      decidedAt: '2026-05-26T00:00:00.000Z',
      decidedByMemberId: 'member-001',
      id: 'decision-1',
      returnToNodeId: null,
      signatureId: 'signature-1',
      taskId: 'task-1',
      transferToMemberId: null,
    };
    const base = {
      action: 'APPROVED' as const,
      comment: null,
      decidedByMemberId: 'member-001',
      taskId: 'task-1',
    };

    it('sends filled form data and the fingerprint with a decision', async (): Promise<void> => {
      const harness = installFetchMock({ decideTask: decision });
      try {
        await decideTask({
          ...base,
          fill: {
            expectedFormDataFingerprint: 'fingerprint-1',
            formData: { amount: 10, note: 'ok' },
          },
        });

        const input = harness.capture().variables?.['input'] as Record<
          string,
          unknown
        >;

        expect(input['formDataJson']).toBe('{"amount":10,"note":"ok"}');
        expect(input['expectedFormDataFingerprint']).toBe('fingerprint-1');
        expect(input['taskId']).toBe('task-1');
      } finally {
        harness.restore();
      }
    });

    it.each([
      ['no fill is given', undefined],
      ['fill is null', null],
      [
        'fill.formData is empty',
        { expectedFormDataFingerprint: 'fingerprint-1', formData: {} },
      ],
    ])(
      'omits formDataJson and the fingerprint when %s',
      async (_label, fill): Promise<void> => {
        const harness = installFetchMock({ decideTask: decision });
        try {
          await decideTask({ ...base, fill });

          const input = harness.capture().variables?.['input'] as Record<
            string,
            unknown
          >;

          expect(Object.keys(input)).not.toContain('formDataJson');
          expect(Object.keys(input)).not.toContain(
            'expectedFormDataFingerprint',
          );
          expect(input['taskId']).toBe('task-1');
        } finally {
          harness.restore();
        }
      },
    );
  });

  describe('readLaunchContext', () => {
    it('reads the current version workflow definition into the launch context', async (): Promise<void> => {
      const originalFetch = global.fetch;
      const queries: { query: string; variables?: Record<string, unknown> }[] =
        [];
      const definition = {
        edges: [],
        nodes: [{ id: 'start', type: 'start' }],
      };

      (global as { fetch: typeof fetch }).fetch = jest.fn(
        async (_url: RequestInfo | URL, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body)) as {
            query: string;
            variables?: Record<string, unknown>;
          };

          queries.push(body);

          const data = body.query.includes('query LaunchTemplate(')
            ? {
                approvalTemplate: {
                  currentVersionId: 'tv-1',
                  id: 'template-1',
                  name: 'Template',
                },
                approvalTemplateVersions: [
                  {
                    formDefinitionVersionId: 'fv-1',
                    id: 'tv-1',
                    status: 'PUBLISHED',
                    version: 3,
                  },
                ],
                launchableApprovalTemplates: [
                  {
                    currentVersionId: 'tv-1',
                    id: 'template-1',
                    name: 'Template',
                    updatedAt: '2026-05-26T00:00:00.000Z',
                  },
                ],
              }
            : {
                approvalTemplateVersion: {
                  workflowDefinitionJson: JSON.stringify(definition),
                },
                formDefinitionVersion: {
                  id: 'fv-1',
                  schemaJson: '{"fields":[]}',
                  uiSchemaJson: '{}',
                  version: 2,
                },
              };

          return new Response(JSON.stringify({ data }), {
            headers: { 'Content-Type': 'application/json' },
            status: 200,
          });
        },
      ) as unknown as typeof fetch;

      try {
        const context = await readLaunchContext('template-1');
        const formQuery = queries.find((request) =>
          request.query.includes('query LaunchFormVersion('),
        );

        expect(formQuery?.query).toContain('approvalTemplateVersion(id:');
        expect(formQuery?.query).toContain('workflowDefinitionJson');
        expect(formQuery?.variables).toEqual({
          formVersionId: 'fv-1',
          templateVersionId: 'tv-1',
        });
        expect(context.templateVersion.id).toBe('tv-1');
        expect(context.templateVersion.workflowDefinition).toEqual(definition);
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('reads by several ids', () => {
    const originalFetch = global.fetch;

    it('names many cases with one request per 100 distinct ids', async (): Promise<void> => {
      const requests = mockRequests(() => ({ approvalInstancesByIds: [] }));

      try {
        await readApprovalInstanceTitles([]);
        expect(requests).toHaveLength(0);

        await readApprovalInstanceTitles([
          ...Array.from({ length: 101 }, (_, index) => `instance-${index}`),
          'instance-0',
        ]);
        expect(
          requests.map(
            (call) => (call.variables?.['ids'] as readonly string[]).length,
          ),
        ).toEqual([100, 1]);
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });

    it('reads the current versions of the launchable templates in one request', async (): Promise<void> => {
      const template = { name: 'T', updatedAt: '2026-05-26T00:00:00.000Z' };
      const requests = mockRequests(() => ({
        approvalTemplateVersionsByIds: [
          {
            formDefinitionVersionId: 'fv-2',
            id: 'tv-2',
            status: 'PUBLISHED',
            version: 4,
          },
          {
            formDefinitionVersionId: null,
            id: 'tv-1',
            status: 'PUBLISHED',
            version: 1,
          },
        ],
        launchableApprovalTemplates: [
          { ...template, currentVersionId: 'tv-1', id: 'template-1' },
          { ...template, currentVersionId: 'tv-2', id: 'template-2' },
          { ...template, currentVersionId: null, id: 'template-3' },
        ],
      }));

      try {
        expect(await listLaunchableTemplates()).toEqual([
          {
            ...template,
            currentVersionId: 'tv-2',
            formDefinitionVersionId: 'fv-2',
            id: 'template-2',
            version: 4,
          },
        ]);
        expect(requests).toHaveLength(2);
        expect(requests[1].variables).toEqual({ ids: ['tv-1', 'tv-2'] });
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('listInboxTasks', () => {
    it('passes assigneeMemberId as a variable and returns normalized tasks', async (): Promise<void> => {
      const harness = installFetchMock({
        inboxTasks: [
          {
            assigneeMemberId: 'member-001',
            assignmentType: 'DIRECT',
            candidateMemberIds: [],
            completedAt: null,
            createdAt: '2026-05-26T00:00:00.000Z',
            decisionPolicySnapshotJson: '{}',
            delegationChainJson: '[]',
            id: 'task-1',
            instanceId: 'instance-1',
            nodeId: 'node-1',
            openedAt: '2026-05-26T00:00:00.000Z',
            originalAssigneeMemberId: null,
            slaDueAt: null,
            status: 'OPEN',
            tokenId: 'token-1',
          },
        ],
      });
      try {
        const tasks = await listInboxTasks('member-001');
        const request = harness.capture();

        expect(request.query).toContain('inboxTasks(assigneeMemberId:');
        expect(request.variables).toEqual({ assigneeMemberId: 'member-001' });
        expect(tasks).toHaveLength(1);
        expect(tasks[0]?.assigneeMemberId).toBe('member-001');
      } finally {
        harness.restore();
      }
    });
  });

  describe('paged member task lists', () => {
    const TASK = {
      assigneeMemberId: 'member-001',
      assignmentType: 'DIRECT',
      candidateMemberIds: [],
      completedAt: null,
      createdAt: '2026-05-26T00:00:00.000Z',
      decisionPolicySnapshotJson: '{}',
      delegationChainJson: '[]',
      id: 'task-1',
      instanceId: 'instance-1',
      nodeId: 'node-1',
      openedAt: '2026-05-26T00:00:00.000Z',
      originalAssigneeMemberId: null,
      slaDueAt: null,
      status: 'OPEN',
      tokenId: 'token-1',
    };

    it('asks for one inbox page and its total in one request', async (): Promise<void> => {
      const harness = installFetchMock({
        inboxTaskCount: 31,
        inboxTasks: [TASK],
      });
      try {
        const result = await listInboxTasksPage({
          assigneeMemberId: 'member-001',
          page: 2,
          pageSize: 10,
        });
        const request = harness.capture();

        expect(request.query.replace(/\s+/gu, ' ')).toContain(
          'inboxTasks( assigneeMemberId: $assigneeMemberId page: $page pageSize: $pageSize templateIds: $templateIds templateKey: $templateKey )',
        );
        expect(request.query).toContain(
          'inboxTaskCount(templateIds: $templateIds, templateKey: $templateKey)',
        );
        expect(request.query).toContain('openCandidateMemberIds');
        expect(request.variables).toEqual({
          assigneeMemberId: 'member-001',
          page: 2,
          pageSize: 10,
          templateIds: null,
          templateKey: null,
        });
        expect(result.totalCount).toBe(31);
        expect(result.tasks.map((task) => task.id)).toEqual(['task-1']);
      } finally {
        harness.restore();
      }
    });

    const INBOX_PAGE = {
      hostColumnsUnavailable: true,
      initiatorNamesUnavailable: false,
      items: [
        {
          arrivedAt: '2026-05-26T00:00:00.000Z',
          caseTitle: 'Expense EX-001',
          hostColumns: [{ key: 'docNo', value: 'EX-001' }],
          initiatorMemberId: 'member-alice',
          initiatorName: 'Alice',
          submittedAt: '2026-05-25T00:00:00.000Z',
          task: TASK,
          templateName: 'Expense',
        },
      ],
      openCount: 9,
      totalCount: 3,
    };

    it('asks for the inbox page with its sort and filters', async (): Promise<void> => {
      const harness = installFetchMock({ inboxTaskPage: INBOX_PAGE });
      try {
        const result = await readInboxTaskPage({
          filters: [
            { contains: 'EX', field: 'docNo' },
            { field: 'submittedAt', from: '2026-05-01', to: '2026-05-31' },
          ],
          page: 2,
          pageSize: 10,
          sort: { direction: 'DESC', field: 'arrivedAt' },
        });
        const request = harness.capture();
        const query = request.query.replace(/\s+/gu, ' ');

        expect(query).toContain('$sort: BPMInboxTaskSortInput');
        expect(query).toContain('$filters: [BPMInboxTaskFilterInput!]');
        expect(query).toContain(
          'inboxTaskPage( page: $page pageSize: $pageSize sort: $sort filters: $filters )',
        );
        expect(query).toContain('hostColumns { key value }');
        expect(query).toContain('openCount');
        expect(query).toContain('hostColumnsUnavailable');
        expect(query).toContain('initiatorNamesUnavailable');
        expect(query).toContain('nodeLabel');
        expect(request.variables).toEqual({
          filters: [
            { contains: 'EX', field: 'docNo' },
            { field: 'submittedAt', from: '2026-05-01', to: '2026-05-31' },
          ],
          page: 2,
          pageSize: 10,
          sort: { direction: 'DESC', field: 'arrivedAt' },
        });
        expect(result).toMatchObject({
          hostColumnsUnavailable: true,
          openCount: 9,
          totalCount: 3,
        });
        expect(result.items[0]?.task.id).toBe('task-1');
        expect(result.items[0]?.hostColumns).toEqual([
          { key: 'docNo', value: 'EX-001' },
        ]);
      } finally {
        harness.restore();
      }
    });

    it('asks for the inbox page without a sort or filters when none are given', async (): Promise<void> => {
      const harness = installFetchMock({
        inboxTaskPage: { ...INBOX_PAGE, items: [] },
      });
      try {
        await readInboxTaskPage({ page: 1, pageSize: 20 });

        expect(harness.capture().variables).toEqual({
          filters: null,
          page: 1,
          pageSize: 20,
          sort: null,
        });
      } finally {
        harness.restore();
      }
    });

    it('asks for one history page narrowed to a state, counting with the same state', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalHistoryTaskCount: 4,
        approvalHistoryTasks: [TASK],
      });
      try {
        const result = await listApprovalHistoryTasksPage({
          assigneeMemberId: 'member-001',
          instanceState: 'RUNNING',
          page: 1,
          pageSize: 20,
        });
        const request = harness.capture();

        expect(request.query).toContain('instanceState: $instanceState');
        expect(request.query.replace(/\s+/gu, ' ')).toContain(
          'approvalHistoryTaskCount( instanceState: $instanceState templateIds: $templateIds templateKey: $templateKey )',
        );
        expect(request.variables).toEqual({
          assigneeMemberId: 'member-001',
          instanceState: 'RUNNING',
          page: 1,
          pageSize: 20,
          templateIds: null,
          templateKey: null,
        });
        expect(result.totalCount).toBe(4);
      } finally {
        harness.restore();
      }
    });

    it('passes the template filter to both the list and its count', async (): Promise<void> => {
      const harness = installFetchMock({
        inboxTaskCount: 1,
        inboxTasks: [TASK],
      });
      try {
        await listInboxTasksPage({
          assigneeMemberId: 'member-001',
          page: 1,
          pageSize: 10,
          templateIds: ['template-a'],
          templateKey: 'expense',
        });

        expect(harness.capture().variables).toMatchObject({
          templateIds: ['template-a'],
          templateKey: 'expense',
        });
      } finally {
        harness.restore();
      }
    });

    it('sends no state when none is asked for', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalHistoryTaskCount: 0,
        approvalHistoryTasks: [],
      });
      try {
        await listApprovalHistoryTasksPage({
          assigneeMemberId: 'member-001',
          page: 1,
          pageSize: 20,
        });

        expect(harness.capture().variables).toMatchObject({
          instanceState: null,
        });
      } finally {
        harness.restore();
      }
    });
  });

  describe('task node label', () => {
    const selectsNodeLabel = (query: string): boolean =>
      /\bnodeId\s+nodeLabel\b/.test(query);
    const task = {
      assigneeMemberId: 'member-001',
      id: 'task-1',
      nodeId: 'band-0',
      nodeLabel: '部門主管簽核',
    };

    it.each([
      [
        'readApprovalInstance',
        async (): Promise<unknown> => readApprovalInstance('instance-1'),
        {
          approvalInstance: {
            formDataJson: '{}',
            formDefinitionSnapshotJson: '{}',
            id: 'instance-1',
            workflowSnapshotJson: '{}',
          },
          activityLogs: [],
          tasks: [task],
          workflowTokens: [],
        },
      ],
      [
        'listInboxTasks',
        async (): Promise<unknown> => listInboxTasks('member-001'),
        { inboxTasks: [task] },
      ],
      [
        'listApprovalHistoryTasks',
        async (): Promise<unknown> => listApprovalHistoryTasks('member-001'),
        { approvalHistoryTasks: [task] },
      ],
      [
        'requestAdhocPreApproval',
        async (): Promise<unknown> =>
          requestAdhocPreApproval({
            onReject: 'REJECT_INSTANCE',
            target: { kind: 'MEMBER', memberIds: ['member-002'] },
            taskId: 'task-1',
          }),
        { requestAdhocPreApproval: task },
      ],
    ])(
      'selects nodeLabel next to nodeId in %s',
      async (_name, call, payload): Promise<void> => {
        const harness = installFetchMock(payload);
        try {
          await call();

          expect(selectsNodeLabel(harness.capture().query)).toBe(true);
        } finally {
          harness.restore();
        }
      },
    );

    it('keeps nodeLabel on the normalized inbox records', async (): Promise<void> => {
      const harness = installFetchMock({ inboxTasks: [task] });
      try {
        const [first] = await listInboxTasks('member-001');

        expect(first?.nodeLabel).toBe('部門主管簽核');
      } finally {
        harness.restore();
      }
    });
  });

  describe('requestAdhocPreApproval', () => {
    it.each([
      ['left out', {}],
      ['off', { holdRequester: false }],
    ])(
      'does not name holdRequester when it is %s, as an older server needs',
      async (_name, options): Promise<void> => {
        const harness = installFetchMock({ requestAdhocPreApproval: {} });
        try {
          await requestAdhocPreApproval({
            onReject: 'RETURN_TO_ORIGIN',
            target: { kind: 'MEMBER', memberIds: ['member-002'] },
            taskId: 'task-1',
            ...options,
          });

          const { query, variables } = harness.capture();

          expect(query).not.toContain('holdRequester');
          expect(variables).not.toHaveProperty('holdRequester');
        } finally {
          harness.restore();
        }
      },
    );

    it('sends holdRequester when asked for', async (): Promise<void> => {
      const harness = installFetchMock({ requestAdhocPreApproval: {} });
      try {
        await requestAdhocPreApproval({
          holdRequester: true,
          onReject: 'RETURN_TO_ORIGIN',
          target: { kind: 'MEMBER', memberIds: ['member-002'] },
          taskId: 'task-1',
        });

        const { query, variables } = harness.capture();

        expect(query).toContain('$holdRequester: Boolean');
        expect(query).toContain('holdRequester: $holdRequester');
        expect(variables).toMatchObject({ holdRequester: true });
      } finally {
        harness.restore();
      }
    });
  });

  describe('the member a pre-approval holds', () => {
    it.each([
      [
        'listAdhocDirectives',
        async (): Promise<unknown> => listAdhocDirectives('instance-1'),
      ],
      [
        'cancelAdhocDirective',
        async (): Promise<unknown> => cancelAdhocDirective('directive-1'),
      ],
      [
        'requestAdhocCountersign',
        async (): Promise<unknown> =>
          requestAdhocCountersign({
            target: { kind: 'MEMBER', memberIds: ['member-002'] },
            taskId: 'task-1',
          }),
      ],
      [
        'configureAdhocStageNotification',
        async (): Promise<unknown> =>
          configureAdhocStageNotification({
            target: { kind: 'MEMBER', memberIds: ['member-002'] },
            taskId: 'task-1',
          }),
      ],
      [
        'configureAdhocCompletionNotification',
        async (): Promise<unknown> =>
          configureAdhocCompletionNotification({
            target: { kind: 'MEMBER', memberIds: ['member-002'] },
            taskId: 'task-1',
          }),
      ],
    ])(
      'is not selected by %s, which an older server must accept',
      async (_name, call): Promise<void> => {
        const harness = installFetchMock({});
        try {
          await call();

          expect(harness.capture().query).not.toContain('heldMemberId');
        } finally {
          harness.restore();
        }
      },
    );

    it('is read by its own query, by directive id', async (): Promise<void> => {
      const harness = installFetchMock({
        adhocDirectives: [
          { heldMemberId: 'member-001', id: 'directive-1' },
          { heldMemberId: null, id: 'directive-2' },
        ],
      });
      try {
        const held = await readAdhocHeldMemberIds('instance-1');
        const { query, variables } = harness.capture();

        expect(query).toContain('adhocDirectives(instanceId: $instanceId)');
        expect(query).toContain('heldMemberId');
        expect(variables).toEqual({ instanceId: 'instance-1' });
        expect([...held]).toEqual([['directive-1', 'member-001']]);
      } finally {
        harness.restore();
      }
    });
  });

  describe('listAdhocTargetCandidates', () => {
    const list = {
      adhocTargetCandidates: {
        limit: 200,
        members: [
          {
            memberId: 'member-002',
            name: '王小明 (0042)',
            orgUnitName: '業務部',
            positionName: null,
          },
        ],
        truncated: false,
      },
    };

    it('sends the org unit lookup and returns the list as is', async (): Promise<void> => {
      const harness = installFetchMock(list);
      try {
        const result = await listAdhocTargetCandidates({
          includeDescendants: true,
          orgUnitId: 'org-1',
          taskId: 'task-1',
        });
        const request = harness.capture();

        expect(request.query).toContain('query AdhocTargetCandidates');
        expect(request.query).toContain(
          'adhocTargetCandidates(taskId: $taskId',
        );
        expect(request.query).toContain('truncated');
        expect(request.variables).toEqual({
          includeDescendants: true,
          orgUnitId: 'org-1',
          positionId: null,
          taskId: 'task-1',
        });
        expect(result).toEqual(list.adhocTargetCandidates);
      } finally {
        harness.restore();
      }
    });

    it('sends null for the arguments it was not given', async (): Promise<void> => {
      const harness = installFetchMock(list);
      try {
        await listAdhocTargetCandidates({
          positionId: 'position-1',
          taskId: 'task-1',
        });

        expect(harness.capture().variables).toEqual({
          includeDescendants: null,
          orgUnitId: null,
          positionId: 'position-1',
          taskId: 'task-1',
        });
      } finally {
        harness.restore();
      }
    });

    it('surfaces the host refusal as a message with no code (the transport carries no HTTP status)', async (): Promise<void> => {
      const originalFetch = global.fetch;
      (global as { fetch: typeof fetch }).fetch = jest.fn(
        async (): Promise<Response> =>
          new Response(
            JSON.stringify({
              data: null,
              errors: [
                {
                  extensions: {
                    originalError: {
                      error: 'Service Unavailable',
                      message: 'member directory is not available',
                      statusCode: 503,
                    },
                  },
                  message: 'member directory is not available',
                },
              ],
            }),
            {
              headers: { 'Content-Type': 'application/json' },
              status: 200,
            },
          ),
      ) as unknown as typeof fetch;
      try {
        const error: unknown = await listAdhocTargetCandidates({
          orgUnitId: 'org-1',
          taskId: 'task-1',
        }).catch((caught: unknown): unknown => caught);

        expect(error).toBeInstanceOf(BPMGraphQLRequestError);
        expect((error as Error).message).toBe(
          'member directory is not available',
        );
        expect(readRequestErrorCode(error)).toBeNull();
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('searchAdhocTargetPositionOptions', () => {
    const options = [
      { code: 'MGR', id: 'position-1', name: '經理' },
      { code: 'CLERK', id: 'position-2', name: '專員' },
    ];

    it('sends the task and the text and returns the options as is', async (): Promise<void> => {
      const harness = installFetchMock({
        adhocTargetPositionOptions: options,
      });
      try {
        const result = await searchAdhocTargetPositionOptions({
          searchText: '經',
          taskId: 'task-1',
        });
        const request = harness.capture();

        expect(request.query).toContain('query AdhocTargetPositionOptions');
        expect(request.query).toContain('$taskId: ID!');
        expect(request.query).toContain(
          'adhocTargetPositionOptions(taskId: $taskId',
        );
        expect(request.variables).toEqual({
          limit: null,
          searchText: '經',
          taskId: 'task-1',
        });
        expect(result).toEqual(options);
      } finally {
        harness.restore();
      }
    });

    it('sends the limit when it is given', async (): Promise<void> => {
      const harness = installFetchMock({ adhocTargetPositionOptions: [] });
      try {
        await searchAdhocTargetPositionOptions({
          limit: 50,
          searchText: '',
          taskId: 'task-1',
        });

        expect(harness.capture().variables).toEqual({
          limit: 50,
          searchText: '',
          taskId: 'task-1',
        });
      } finally {
        harness.restore();
      }
    });

    it('selects the three fields of an option and nothing else', async (): Promise<void> => {
      const harness = installFetchMock({ adhocTargetPositionOptions: [] });
      try {
        await searchAdhocTargetPositionOptions({
          searchText: '',
          taskId: 'task-1',
        });
        const request = harness.capture();
        const selection = request.query
          .slice(request.query.indexOf('adhocTargetPositionOptions(', 20))
          .replace(/\s+/g, ' ');

        expect(selection).toContain('{ code id name }');
      } finally {
        harness.restore();
      }
    });
  });

  describe('administrator task reassignment', () => {
    it('lists a member open tasks with the member id as a variable', async (): Promise<void> => {
      const harness = installFetchMock({ memberOpenTasks: [] });
      try {
        const rows = await listMemberOpenTasks('member-from');
        const request = harness.capture();

        expect(request.query).toContain('query MemberOpenTasks');
        expect(request.query).toContain('memberRole');
        expect(request.variables).toEqual({ memberId: 'member-from' });
        expect(rows).toEqual([]);
      } finally {
        harness.restore();
      }
    });

    it('lists the deactivated members who still hold open tasks', async (): Promise<void> => {
      const member = {
        email: 'gone@example.internal',
        memberId: 'member-gone',
        name: '離職者',
        openTaskCount: 2,
      };
      const harness = installFetchMock({
        inactiveMembersWithOpenTasks: [member],
      });
      try {
        const rows = await listInactiveMembersWithOpenTasks();
        const request = harness.capture();

        expect(request.query).toContain('query InactiveMembersWithOpenTasks');
        expect(request.query).toContain('openTaskCount');
        expect(rows).toEqual([member]);
      } finally {
        harness.restore();
      }
    });

    it('sends a single reassignment with dryRun off unless asked', async (): Promise<void> => {
      const result = {
        errorCode: null,
        instanceId: 'instance-1',
        message: null,
        nodeId: 'task_finance',
        outcome: 'REASSIGNED',
        taskId: 'task-1',
      };
      const harness = installFetchMock({ reassignTask: result });
      try {
        const returned = await reassignTask({
          fromMemberId: 'member-from',
          reason: '離職',
          taskId: 'task-1',
          toMemberId: 'member-to',
        });
        const request = harness.capture();

        expect(request.query).toContain('mutation ReassignTask');
        expect(request.variables).toEqual({
          input: {
            dryRun: false,
            fromMemberId: 'member-from',
            reason: '離職',
            taskId: 'task-1',
            toMemberId: 'member-to',
          },
        });
        expect(returned).toEqual(result);
      } finally {
        harness.restore();
      }
    });

    it('returns one result per task for a member-wide reassignment preview', async (): Promise<void> => {
      const results = [
        {
          errorCode: 'TARGET_ALREADY_ON_TASK',
          instanceId: 'instance-1',
          message: '接手人已在此任務的待簽名單上',
          nodeId: 'task_finance',
          outcome: 'REJECTED',
          taskId: 'task-2',
        },
      ];
      const harness = installFetchMock({ reassignMemberTasks: results });
      try {
        const returned = await reassignMemberTasks({
          dryRun: true,
          fromMemberId: 'member-from',
          reason: '離職',
          toMemberId: 'member-to',
        });
        const request = harness.capture();

        expect(request.query).toContain('mutation ReassignMemberTasks');
        expect(request.variables).toEqual({
          input: {
            dryRun: true,
            fromMemberId: 'member-from',
            reason: '離職',
            toMemberId: 'member-to',
          },
        });
        expect(returned).toEqual(results);
      } finally {
        harness.restore();
      }
    });

    it('sends taskIds in the member-wide reassignment input when given', async (): Promise<void> => {
      const harness = installFetchMock({ reassignMemberTasks: [] });
      try {
        await reassignMemberTasks({
          fromMemberId: 'member-from',
          reason: '請假',
          taskIds: ['task-2', 'task-5'],
          toMemberId: 'member-to',
        });

        expect(harness.capture().variables).toEqual({
          input: {
            dryRun: false,
            fromMemberId: 'member-from',
            reason: '請假',
            taskIds: ['task-2', 'task-5'],
            toMemberId: 'member-to',
          },
        });
      } finally {
        harness.restore();
      }
    });

    it('leaves the taskIds key out of the input when none is given, so an older server is unaffected', async (): Promise<void> => {
      const harness = installFetchMock({ reassignMemberTasks: [] });
      try {
        await reassignMemberTasks({
          fromMemberId: 'member-from',
          reason: '離職',
          toMemberId: 'member-to',
        });

        const input = (
          harness.capture().variables as {
            readonly input: Readonly<Record<string, unknown>>;
          }
        ).input;

        expect('taskIds' in input).toBe(false);
        expect(input).toEqual({
          dryRun: false,
          fromMemberId: 'member-from',
          reason: '離職',
          toMemberId: 'member-to',
        });
      } finally {
        harness.restore();
      }
    });
  });

  describe('administrator stuck instances', () => {
    it('lists the stuck instances with who has to press again', async (): Promise<void> => {
      const row = {
        automatic: null,
        failedActorMemberId: 'member-approver',
        failedAt: '2026-11-12T10:00:00.000Z',
        initiatorMemberId: 'member-initiator',
        instanceId: 'instance-1',
        instanceTitle: '出差申請',
        kind: 'DECISION',
        message: 'Manager of member-approver was not found',
        nodeId: 'task_manager',
        nodeLabel: '部門主管簽核',
        pendingActorMemberIds: ['member-approver'],
        taskId: 'task-1',
        templateId: 'template-1',
        templateName: '出差申請單',
      };
      const harness = installFetchMock({
        stuckApprovalInstanceCount: 21,
        stuckApprovalInstances: [row],
      });
      try {
        const result = await listStuckApprovalInstancesPage({
          page: 2,
          pageSize: 20,
        });
        const request = harness.capture();

        expect(request.query).toContain('query StuckApprovalInstancesPage');
        expect(request.query).toContain(
          'stuckApprovalInstances(page: $page, pageSize: $pageSize)',
        );
        expect(request.query).toContain('stuckApprovalInstanceCount');
        expect(request.query).toContain('pendingActorMemberIds');
        expect(request.variables).toEqual({ page: 2, pageSize: 20 });
        expect(result).toEqual({ instances: [row], totalCount: 21 });
      } finally {
        harness.restore();
      }
    });

    it('cancels an instance as an administrator with the reason as input', async (): Promise<void> => {
      const harness = installFetchMock({
        adminCancelApprovalInstance: { id: 'instance-1', state: 'CANCELLED' },
      });
      try {
        await adminCancelApprovalInstance({
          instanceId: 'instance-1',
          reason: '申請人已離職',
        });
        const request = harness.capture();

        expect(request.query).toContain('mutation AdminCancelApprovalInstance');
        expect(request.query).toContain(
          'adminCancelApprovalInstance(input: $input)',
        );
        expect(request.variables).toEqual({
          input: { instanceId: 'instance-1', reason: '申請人已離職' },
        });
      } finally {
        harness.restore();
      }
    });
  });

  describe('signer recall', () => {
    it('sends the task id and the trimmed reason as the mutation input', async (): Promise<void> => {
      const harness = installFetchMock({
        recallTaskApproval: { id: 'task-new' },
      });
      try {
        await expect(
          recallTaskApproval({ comment: '  寫錯金額  ', taskId: 'task-1' }),
        ).resolves.toBeUndefined();
        const request = harness.capture();

        expect(request.query).toContain('mutation RecallTaskApproval');
        expect(request.query).toContain('recallTaskApproval(input: $input)');
        expect(request.variables).toEqual({
          input: { comment: '寫錯金額', taskId: 'task-1' },
        });
      } finally {
        harness.restore();
      }
    });

    it('leaves the comment out when it is blank or missing', async (): Promise<void> => {
      const harness = installFetchMock({
        recallTaskApproval: { id: 'task-new' },
      });
      try {
        await recallTaskApproval({ comment: '   ', taskId: 'task-1' });

        expect(harness.capture().variables).toEqual({
          input: { taskId: 'task-1' },
        });
      } finally {
        harness.restore();
      }
    });

    it('asks for the recallable task of one instance in its own query', async (): Promise<void> => {
      const harness = installFetchMock({ recallableTaskId: 'task-1' });
      try {
        await expect(readRecallableTaskId('instance-1')).resolves.toBe(
          'task-1',
        );
        const request = harness.capture();

        expect(request.query).toContain('query RecallableTaskId');
        expect(request.query).toContain(
          'recallableTaskId(instanceId: $instanceId)',
        );
        expect(request.variables).toEqual({ instanceId: 'instance-1' });
      } finally {
        harness.restore();
      }
    });

    it('answers null when nothing can be taken back', async (): Promise<void> => {
      const harness = installFetchMock({ recallableTaskId: null });
      try {
        await expect(readRecallableTaskId('instance-1')).resolves.toBeNull();
      } finally {
        harness.restore();
      }
    });

    it('keeps recallableTaskId out of the instance page query', async (): Promise<void> => {
      const harness = installFetchMock({
        approvalInstance: {
          completedAt: null,
          formDataJson: '{}',
          formDefinitionSnapshotJson: '{}',
          id: 'instance-1',
          initiatorMemberId: 'member-001',
          startedAt: '2026-05-26T00:00:00.000Z',
          state: 'RUNNING',
          submittedByMemberId: 'member-001',
          templateId: 'template-1',
          templateVersionId: 'tv-1',
          title: 'Test instance',
          workflowSnapshotJson: '{}',
        },
        activityLogs: [],
        tasks: [],
        workflowTokens: [],
      });
      try {
        await readApprovalInstance('instance-1');

        // A server that does not know the field would fail the whole page.
        expect(harness.capture().query).not.toContain('recallableTaskId');
      } finally {
        harness.restore();
      }
    });

    it('carries the refusal code of the full 409 body', async (): Promise<void> => {
      const originalFetch = global.fetch;
      (global as { fetch: typeof fetch }).fetch = jest.fn(
        async (): Promise<Response> =>
          new Response(
            JSON.stringify({
              data: null,
              errors: [
                {
                  extensions: {
                    originalError: {
                      code: SIGNER_RECALL_ERROR_CODES.NEXT_STAGE_ACTED,
                      error: 'Conflict',
                      message: 'Next stage already acted',
                      statusCode: 409,
                    },
                  },
                  message: 'Next stage already acted',
                },
              ],
            }),
            {
              headers: { 'Content-Type': 'application/json' },
              status: 200,
            },
          ),
      ) as unknown as typeof fetch;
      try {
        const error: unknown = await recallTaskApproval({
          taskId: 'task-1',
        }).catch((caught: unknown): unknown => caught);

        expect(error).toBeInstanceOf(Error);
        expect(readRequestErrorCode(error)).toBe(
          'SIGNER_RECALL_NEXT_STAGE_ACTED',
        );
      } finally {
        (global as { fetch: typeof fetch }).fetch = originalFetch;
      }
    });
  });

  describe('readFormDataCaseTitle', () => {
    const tableField: FormFieldDefinition = {
      columns: [
        { fieldKey: 'name', label: '品項', required: true, type: 'text' },
      ],
      fieldKey: 'items',
      label: '請購明細',
      required: true,
      type: 'table',
    };
    const textField: FormFieldDefinition = {
      fieldKey: 'reason',
      label: '事由',
      required: true,
      type: 'text',
    };

    // A row count is not a case title, so the table is skipped even when the
    // layout lists it first (ADR 16 §3.8).
    it('skips a table and titles the case with the first scalar field', (): void => {
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { items: [{ name: 'Bolt' }], reason: '汰換' },
          schema: { fields: [tableField, textField], schemaVersion: 1 },
          uiSchema: {
            layout: [
              { fieldKey: 'items', width: 'FULL' },
              { fieldKey: 'reason', width: 'FULL' },
            ],
            schemaVersion: 1,
          },
        }),
      ).toBe('事由：汰換');
    });

    it('never titles a case with a hidden field', (): void => {
      const hiddenField: FormFieldDefinition = {
        fieldKey: 'sourceDocId',
        hidden: true,
        label: '來源單據',
        required: false,
        type: 'text',
      };

      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { reason: '汰換', sourceDocId: 'PO-1' },
          schema: { fields: [hiddenField, textField], schemaVersion: 1 },
          uiSchema: {
            layout: [
              { fieldKey: 'sourceDocId', width: 'FULL' },
              { fieldKey: 'reason', width: 'FULL' },
            ],
            schemaVersion: 1,
          },
        }),
      ).toBe('事由：汰換');
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { sourceDocId: 'PO-1' },
          schema: { fields: [hiddenField], schemaVersion: 1 },
          uiSchema: null,
        }),
      ).toBe('fallback');
    });

    // A member field stores raw member ids, which must never reach an inbox or
    // case list as a title.
    it('skips a member field and titles the case with the next field', (): void => {
      const memberField: FormFieldDefinition = {
        fieldKey: 'reviewer',
        label: '人員選擇',
        required: true,
        type: 'member',
      };

      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { reason: '汰換', reviewer: 'member-uuid-1' },
          schema: { fields: [memberField, textField], schemaVersion: 1 },
          uiSchema: {
            layout: [
              { fieldKey: 'reviewer', width: 'FULL' },
              { fieldKey: 'reason', width: 'FULL' },
            ],
            schemaVersion: 1,
          },
        }),
      ).toBe('事由：汰換');
    });

    // An org unit field stores a raw organization id, the same problem.
    it('skips an org unit field and titles the case with the next field', (): void => {
      const orgUnitField: FormFieldDefinition = {
        fieldKey: 'department',
        label: '組織選擇',
        required: true,
        type: 'org_unit',
      };

      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: {
            department: '3f2b1c4e-0000-4000-8000-000000000001',
            reason: '汰換',
          },
          schema: { fields: [orgUnitField, textField], schemaVersion: 1 },
          uiSchema: {
            layout: [
              { fieldKey: 'department', width: 'FULL' },
              { fieldKey: 'reason', width: 'FULL' },
            ],
            schemaVersion: 1,
          },
        }),
      ).toBe('事由：汰換');
    });

    it('falls back when an org unit field is the only field', (): void => {
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { department: '3f2b1c4e-0000-4000-8000-000000000001' },
          schema: {
            fields: [
              {
                fieldKey: 'department',
                label: '組織選擇',
                required: true,
                type: 'org_unit',
              },
            ],
            schemaVersion: 1,
          },
          uiSchema: null,
        }),
      ).toBe('fallback');
    });

    it('falls back when a member field is the only field', (): void => {
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { reviewer: 'member-uuid-1' },
          schema: {
            fields: [
              {
                fieldKey: 'reviewer',
                label: '人員選擇',
                required: true,
                type: 'member',
              },
            ],
            schemaVersion: 1,
          },
          uiSchema: null,
        }),
      ).toBe('fallback');
    });

    it('falls back when a table is the only field', (): void => {
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { items: [{ name: 'Bolt' }] },
          schema: { fields: [tableField], schemaVersion: 1 },
          uiSchema: {
            layout: [{ fieldKey: 'items', width: 'FULL' }],
            schemaVersion: 1,
          },
        }),
      ).toBe('fallback');
    });

    it('names a data-source value from the option snapshot, and keeps the value without one', (): void => {
      const schema: FormDefinitionSchema = {
        fields: [
          {
            dataSource: { bindings: [], key: 'demo.vendors', version: 1 },
            fieldKey: 'vendor',
            label: '廠商',
            required: true,
            type: 'autocomplete',
          },
        ],
        schemaVersion: 1,
      };
      const snapshot = {
        bindingHash: 'hash',
        dataSourceKey: 'demo.vendors',
        dataSourceVersion: 1,
        options: [{ label: '甲供應商', value: 'V-001' }],
        validatedAt: '2026-11-11T00:00:00.000Z',
      };

      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { vendor: 'V-001' },
          optionSnapshots: { vendor: snapshot },
          schema,
          uiSchema: null,
        }),
      ).toBe('廠商：甲供應商');
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { vendor: 'V-009' },
          optionSnapshots: { vendor: snapshot },
          schema,
          uiSchema: null,
        }),
      ).toBe('廠商：V-009');
      expect(
        readFormDataCaseTitle({
          fallbackTitle: 'fallback',
          formData: { vendor: 'V-001' },
          schema,
          uiSchema: null,
        }),
      ).toBe('廠商：V-001');
    });
  });

  describe('readApprovalInstanceCaseTitle', () => {
    const companyField: FormFieldDefinition = {
      fieldKey: 'company',
      label: '公司別',
      required: true,
      type: 'text',
    };
    const vendorField: FormFieldDefinition = {
      dataSource: { bindings: [], key: 'demo.vendors', version: 1 },
      fieldKey: 'vendor',
      label: '廠商',
      required: true,
      type: 'autocomplete',
    };
    const approverNoteField: FormFieldDefinition = {
      fieldKey: 'approverNote',
      label: '主管備註',
      required: false,
      type: 'text',
    };
    const vendorSnapshot = {
      bindingHash: 'hash',
      dataSourceKey: 'demo.vendors',
      dataSourceVersion: 1,
      options: [{ label: '甲供應商', value: 'V-001' }],
      validatedAt: '2026-11-11T00:00:00.000Z',
    };

    function caseWith({
      formData,
      optionSnapshot = {},
      schema,
      title,
    }: {
      readonly formData: Readonly<Record<string, string>>;
      readonly optionSnapshot?: Readonly<Record<string, typeof vendorSnapshot>>;
      readonly schema: FormDefinitionSchema;
      readonly title: string;
    }): ApprovalInstanceRecord {
      const formDefinitionSnapshot = { schema };
      const workflowSnapshot: WorkflowDefinition = {
        edges: [],
        meta: { schemaVersion: 1 },
        nodes: [],
      };

      return {
        completedAt: null,
        formData,
        formDataJson: JSON.stringify(formData),
        formDataOptionSnapshot: optionSnapshot,
        formDataOptionSnapshotJson: JSON.stringify(optionSnapshot),
        formDefinitionSnapshot,
        formDefinitionSnapshotJson: JSON.stringify(formDefinitionSnapshot),
        id: 'instance-1',
        initiatorMemberId: 'member-1',
        startedAt: '2026-12-10T00:00:00.000Z',
        state: 'RUNNING',
        templateId: 'template-1',
        templateVersionId: 'template-version-1',
        title,
        workflowSnapshot,
        workflowSnapshotJson: JSON.stringify(workflowSnapshot),
      };
    }

    // A host that submits through the API names the case after its own
    // document; the first form field (a company code) says nothing about
    // which case it is.
    it('shows a title the submitter wrote instead of the first field', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { company: 'C01' },
            schema: { fields: [companyField], schemaVersion: 1 },
            title: '費用申請 EX-001 王小明',
          }),
        ),
      ).toBe('費用申請 EX-001 王小明');
    });

    // A full-width colon inside a written title is not enough to treat it as
    // one built from the form: it must start with a field label.
    it('keeps a written title that has a colon in it', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { company: 'C01' },
            schema: { fields: [companyField], schemaVersion: 1 },
            title: '請款單 PAY-001：範例科技股份有限公司',
          }),
        ),
      ).toBe('請款單 PAY-001：範例科技股份有限公司');
    });

    // The launch view stores "廠商：V-001" (it has no option snapshot yet);
    // the list still names the vendor from the case's snapshot.
    it('rebuilds a title the launch view built, naming the data-source value', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { vendor: 'V-001' },
            optionSnapshot: { vendor: vendorSnapshot },
            schema: { fields: [vendorField], schemaVersion: 1 },
            title: '廠商：V-001',
          }),
        ),
      ).toBe('廠商：甲供應商');
    });

    // A host title that happens to start with a field label is still the
    // host's: the value after the colon is not the field's value.
    it('keeps a written title that starts with a field label', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { vendor: 'V-001' },
            optionSnapshot: { vendor: vendorSnapshot },
            schema: { fields: [vendorField], schemaVersion: 1 },
            title: '廠商：範例公司 採購單 PO-001',
          }),
        ),
      ).toBe('廠商：範例公司 採購單 PO-001');
    });

    // A title stored as the snapshot label counts as built from the form too.
    it('treats a title naming the snapshot label as built from the form', (): void => {
      expect(
        isFormDataCaseTitle({
          formData: { vendor: 'V-001' },
          optionSnapshots: { vendor: vendorSnapshot },
          schema: { fields: [vendorField], schemaVersion: 1 },
          title: '廠商：甲供應商',
        }),
      ).toBe(true);
    });

    // The case page rewrites a form-built title on resubmit; one it left
    // behind (a case resubmitted before that) no longer matches the form and
    // is shown as stored.
    it('shows a form-built title that no longer matches the form as stored', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { company: 'C02' },
            schema: { fields: [companyField], schemaVersion: 1 },
            title: '公司別：C01',
          }),
        ),
      ).toBe('公司別：C01');
    });

    // The launch view leaves approver-filled fields out, so its title can
    // come from a field that is not the snapshot's first one. The list keeps
    // that field once the approver fills in the earlier one.
    it('rebuilds a title from the field it was built from, not the first one', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { approverNote: '同意', company: 'C01' },
            schema: {
              fields: [approverNoteField, companyField],
              schemaVersion: 1,
            },
            title: '公司別：C01',
          }),
        ),
      ).toBe('公司別：C01');
    });

    // A member field never titles a case, so a title starting with its label
    // cannot have been built from the form.
    it('keeps a written title that starts with a label of a field that never titles a case', (): void => {
      const memberField: FormFieldDefinition = {
        fieldKey: 'reviewer',
        label: '審核人',
        required: true,
        type: 'member',
      };

      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { company: 'C01', reviewer: 'member-uuid-1' },
            schema: {
              fields: [memberField, companyField],
              schemaVersion: 1,
            },
            title: '審核人：王小明 的覆核案',
          }),
        ),
      ).toBe('審核人：王小明 的覆核案');
    });

    it('falls back to the first field, then the id, when the title is empty', (): void => {
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: { company: 'C01' },
            schema: { fields: [companyField], schemaVersion: 1 },
            title: '',
          }),
        ),
      ).toBe('公司別：C01');
      expect(
        readApprovalInstanceCaseTitle(
          caseWith({
            formData: {},
            schema: { fields: [companyField], schemaVersion: 1 },
            title: '',
          }),
        ),
      ).toBe('instance-1');
    });
  });

  describe('workflow webhook deliveries', () => {
    const delivery = {
      attemptCount: 6,
      createdAt: '2026-09-15T10:00:00.000Z',
      endpointKey: 'demo.flaky',
      endpointLabel: '示範：不穩定',
      endpointVersion: 1,
      id: 'delivery-1',
      instanceId: 'instance-1',
      lastAttemptAt: '2026-09-15T10:05:00.000Z',
      lastErrorCode: 'WEBHOOK_HTTP_503',
      lastErrorDetail: 'unavailable',
      lastResponseStatus: 503,
      nextRetryAt: null,
      nodeId: 'notify',
      sentAt: null,
      status: 'FAILED',
      targetId: 'wh',
      updatedAt: '2026-09-15T10:05:00.000Z',
    };

    it("lists an instance's deliveries by id", async (): Promise<void> => {
      const harness = installFetchMock({
        workflowWebhookDeliveries: [delivery],
      });
      try {
        const deliveries = await listWorkflowWebhookDeliveries('instance-1');
        const request = harness.capture();

        expect(request.query).toContain('query WorkflowWebhookDeliveries');
        expect(request.query).toContain('endpointLabel');
        expect(request.variables).toEqual({ instanceId: 'instance-1' });
        expect(deliveries).toEqual([delivery]);
      } finally {
        harness.restore();
      }
    });

    it('answers an empty list when the host omits the field', async (): Promise<void> => {
      const harness = installFetchMock({});
      try {
        await expect(
          listWorkflowWebhookDeliveries('instance-1'),
        ).resolves.toEqual([]);
      } finally {
        harness.restore();
      }
    });

    it('retries a delivery and returns the re-queued row', async (): Promise<void> => {
      const queued = { ...delivery, attemptCount: 0, status: 'PENDING' };
      const harness = installFetchMock({
        retryWorkflowWebhookDelivery: queued,
      });
      try {
        const result = await retryWorkflowWebhookDelivery('delivery-1');
        const request = harness.capture();

        expect(request.query).toContain(
          'mutation RetryWorkflowWebhookDelivery',
        );
        expect(request.variables).toEqual({ id: 'delivery-1' });
        expect(result).toEqual(queued);
      } finally {
        harness.restore();
      }
    });
  });
  describe('attachments (ADR 29)', () => {
    const record = {
      id: 'att-1',
      note: 'late contract',
      source: 'SUPPLEMENT',
    };

    it('supplementInstanceAttachment sends the file, checksum and trimmed note', async (): Promise<void> => {
      const harness = installFetchMock({
        supplementInstanceAttachment: record,
      });
      try {
        const result = await supplementInstanceAttachment({
          file: new File(['hello'], 'a.txt', { type: 'text/plain' }),
          instanceId: 'inst-1',
          note: '  late contract  ',
        });
        const request = harness.capture();
        const input = (request.variables?.['input'] ?? {}) as Record<
          string,
          unknown
        >;

        expect(request.query).toContain(
          'mutation SupplementInstanceAttachment',
        );
        expect(request.query).toContain('source');
        expect(input).toMatchObject({
          contentBase64: 'aGVsbG8=',
          filename: 'a.txt',
          instanceId: 'inst-1',
          mimeType: 'text/plain',
          note: 'late contract',
          sizeBytes: 5,
        });
        expect(String(input['checksumSha256'])).toHaveLength(64);
        expect(result).toEqual(record);
      } finally {
        harness.restore();
      }
    });

    it('supplementInstanceAttachment sends a null note when blank', async (): Promise<void> => {
      const harness = installFetchMock({
        supplementInstanceAttachment: record,
      });
      try {
        await supplementInstanceAttachment({
          file: new File(['x'], 'b.bin'),
          instanceId: 'inst-1',
          note: '   ',
        });
        const input = (harness.capture().variables?.['input'] ?? {}) as Record<
          string,
          unknown
        >;

        expect(input['note']).toBeNull();
        expect(input['mimeType']).toBe('application/octet-stream');
      } finally {
        harness.restore();
      }
    });

    it('uploadAttachment defaults instanceId and taskId to null and forwards them when given', async (): Promise<void> => {
      const first = installFetchMock({ uploadAttachment: record });
      try {
        await uploadAttachment({
          file: new File(['x'], 'a.txt'),
          formFieldPath: 'f',
        });
        expect(first.capture().variables?.['input']).toMatchObject({
          instanceId: null,
          taskId: null,
        });
      } finally {
        first.restore();
      }

      const second = installFetchMock({ uploadAttachment: record });
      try {
        await uploadAttachment({
          file: new File(['x'], 'a.txt'),
          formFieldPath: 'f',
          instanceId: 'inst-1',
          taskId: 'task-1',
        });
        expect(second.capture().variables?.['input']).toMatchObject({
          instanceId: 'inst-1',
          taskId: 'task-1',
        });
      } finally {
        second.restore();
      }
    });

    it('readApprovalInstance selects viewerCanSupplementAttachments', async (): Promise<void> => {
      const requests = mockRequests(() => ({ approvalInstance: null }));
      await readApprovalInstance('inst-1').catch(() => undefined);

      expect(requests[0]?.query).toContain('viewerCanSupplementAttachments');
    });
  });
});
