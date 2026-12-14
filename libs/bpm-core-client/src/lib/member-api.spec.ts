import { configureBPMClient } from './client-config';
import { listMemberDirectoryPage, searchMembers } from './member-api';

interface SentRequest {
  readonly query: string;
  readonly variables: Readonly<Record<string, unknown>>;
}

function recordRequests(data: unknown): SentRequest[] {
  const sent: SentRequest[] = [];

  configureBPMClient({
    fetch: (async (
      _input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      sent.push(JSON.parse(String(init?.body)) as SentRequest);

      return new Response(JSON.stringify({ data }), {
        headers: { 'content-type': 'application/json' },
        status: 200,
      });
    }) as typeof fetch,
  });

  return sent;
}

const selectableMembers = { sources: [{ type: 'SELF' }] };

describe('member search with selectableMembers', (): void => {
  afterEach((): void => {
    configureBPMClient({});
  });

  it('sends the setting as JSON only when it is given', async (): Promise<void> => {
    const sent = recordRequests({ searchMembers: [] });

    await searchMembers('amy');
    await searchMembers('amy', { selectableMembers });

    expect(sent[0]?.query).not.toContain('selectableMembersJson');
    expect(sent[0]?.variables).toEqual({ searchText: 'amy' });
    expect(sent[1]?.query).toContain(
      'selectableMembersJson: $selectableMembersJson',
    );
    expect(sent[1]?.variables).toEqual({
      searchText: 'amy',
      selectableMembersJson: JSON.stringify(selectableMembers),
    });
  });

  it('pages and counts inside the same people', async (): Promise<void> => {
    const sent = recordRequests({ memberCount: 3, searchMembers: [] });

    await expect(
      listMemberDirectoryPage({ page: 2, pageSize: 10, selectableMembers }),
    ).resolves.toEqual({ members: [], totalCount: 3 });
    expect(sent[0]?.query).toContain(
      'memberCount(searchText: $searchText, selectableMembersJson: $selectableMembersJson)',
    );
    expect(sent[0]?.variables).toEqual({
      page: 2,
      pageSize: 10,
      searchText: '',
      selectableMembersJson: JSON.stringify(selectableMembers),
    });
  });
});
