import {
  addApprovalTemplateViewerGrant,
  listApprovalTemplateViewerGrants,
  readApprovalTemplateViewerGrantMemberCount,
  readApprovalTemplateViewerGrantsAllowed,
  revokeApprovalTemplateViewerGrant,
} from './template-viewer-grant-api';

interface CapturedRequest {
  readonly query: string;
  readonly variables: unknown;
}

describe('template viewer grant API', () => {
  const originalFetch = global.fetch;

  afterEach((): void => {
    global.fetch = originalFetch;
  });

  function mockResponse(data: unknown): () => CapturedRequest {
    const fetchMock = jest.fn(
      async (_url: unknown, _init?: RequestInit): Promise<Response> =>
        new Response(JSON.stringify({ data }), {
          headers: { 'Content-Type': 'application/json' },
          status: 200,
        }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    return (): CapturedRequest =>
      JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as CapturedRequest;
  }

  it('lists the grants of a template without the revoked ones by default', async (): Promise<void> => {
    const capture = mockResponse({ approvalTemplateViewerGrants: [] });

    await expect(
      listApprovalTemplateViewerGrants('template-1'),
    ).resolves.toEqual([]);
    expect(capture().query).toContain('approvalTemplateViewerGrants(');
    expect(capture().variables).toEqual({
      includeRevoked: false,
      templateId: 'template-1',
    });
  });

  it('asks for the revoked grants when told to', async (): Promise<void> => {
    const capture = mockResponse({ approvalTemplateViewerGrants: [] });

    await listApprovalTemplateViewerGrants('template-1', {
      includeRevoked: true,
    });

    expect(capture().variables).toEqual({
      includeRevoked: true,
      templateId: 'template-1',
    });
  });

  it('reads whether the template may have grants', async (): Promise<void> => {
    const capture = mockResponse({
      approvalTemplateViewerGrantsAllowed: false,
    });

    await expect(
      readApprovalTemplateViewerGrantsAllowed('template-1'),
    ).resolves.toBe(false);
    expect(capture().variables).toEqual({ templateId: 'template-1' });
  });

  it('counts the members of all targets together', async (): Promise<void> => {
    const capture = mockResponse({ approvalTemplateViewerGrantMemberCount: 4 });
    const targets = [
      {
        includeDescendants: true,
        targetId: 'unit-1',
        targetType: 'ORG_UNIT' as const,
      },
      { targetId: 'position-1', targetType: 'POSITION' as const },
    ];

    await expect(
      readApprovalTemplateViewerGrantMemberCount(targets),
    ).resolves.toBe(4);
    expect(capture().query).toContain(
      '[ApprovalTemplateViewerGrantTargetInput!]!',
    );
    expect(capture().variables).toEqual({ targets });
  });

  it('adds a grant', async (): Promise<void> => {
    const capture = mockResponse({
      addApprovalTemplateViewerGrant: { id: 'grant-1' },
    });
    const input = {
      includeDescendants: false,
      targetId: 'position-1',
      targetType: 'POSITION' as const,
      templateId: 'template-1',
    };

    await expect(addApprovalTemplateViewerGrant(input)).resolves.toEqual({
      id: 'grant-1',
    });
    expect(capture().query).toContain('AddApprovalTemplateViewerGrantInput!');
    expect(capture().variables).toEqual({ input });
  });

  it('revokes a grant', async (): Promise<void> => {
    const capture = mockResponse({
      revokeApprovalTemplateViewerGrant: { id: 'grant-1' },
    });

    await expect(revokeApprovalTemplateViewerGrant('grant-1')).resolves.toEqual(
      { id: 'grant-1' },
    );
    expect(capture().query).toContain('revokeApprovalTemplateViewerGrant(');
    expect(capture().variables).toEqual({ id: 'grant-1' });
  });
});
