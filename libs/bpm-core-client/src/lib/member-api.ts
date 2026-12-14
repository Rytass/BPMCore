import { requestGraphQl } from './graphql-client';

/**
 * Member profile record exposed by the BPM identity GraphQL surface.
 *
 * `customFieldsJson` is a stringified JSON blob — BPM does not impose a
 * schema on host-side member metadata. Consumers parse it according to
 * their own host conventions.
 */
export interface MemberProfileRecord {
  readonly customFieldsJson: string;
  readonly email: string;
  readonly memberId: string;
  readonly name: string;
}

/**
 * A paginated slice of the host member directory, returned by
 * {@link listMemberDirectoryPage}.
 */
export interface MemberDirectoryPage {
  readonly members: readonly MemberProfileRecord[];
  readonly totalCount: number;
}

interface MembersQueryData {
  readonly members: readonly MemberProfileRecord[];
}

interface SearchMembersQueryData {
  readonly searchMembers: readonly MemberProfileRecord[];
}

interface MemberDirectoryPageQueryData extends SearchMembersQueryData {
  readonly memberCount: number;
}

/**
 * Resolves a set of `memberId`s into full member profile records by hitting
 * BPM's `members(memberIds: [String!]!)` GraphQL query, which in turn calls
 * the host-provided `BPMMemberResolver.resolveMany`.
 *
 * Returns an empty array when given an empty input — does not make a
 * network call in that case.
 */
export async function resolveMembers(
  memberIds: readonly string[],
): Promise<readonly MemberProfileRecord[]> {
  if (!memberIds.length) {
    return [];
  }

  const data = await requestGraphQl<MembersQueryData>(
    `query AdminMembers($memberIds: [String!]!) {
      members(memberIds: $memberIds) {
        customFieldsJson
        email
        memberId
        name
      }
    }`,
    { memberIds },
  );

  return data.members;
}

/**
 * Limits a member search to the people a member field allows: the field's
 * `selectableMembers` setting, sent as is. The server reads it for the
 * signed-in member. Absent or `null` searches the whole directory.
 */
export interface MemberSearchScopeOptions {
  readonly selectableMembers?: unknown;
}

function readSelectableMembersJson(selectableMembers: unknown): string | null {
  return selectableMembers === undefined || selectableMembers === null
    ? null
    : JSON.stringify(selectableMembers);
}

/**
 * Free-text search over the host's member directory through BPM's
 * `searchMembers(searchText: String!)` query. The matching strategy is
 * defined by the host's `BPMMemberResolver.search` implementation; with
 * `selectableMembers`, BPM searches inside the people it allows instead.
 */
export async function searchMembers(
  searchText: string,
  { selectableMembers }: MemberSearchScopeOptions = {},
): Promise<readonly MemberProfileRecord[]> {
  const selectableMembersJson = readSelectableMembersJson(selectableMembers);
  const data =
    selectableMembersJson === null
      ? await requestGraphQl<SearchMembersQueryData>(
          `query AdminSearchMembers($searchText: String!) {
      searchMembers(searchText: $searchText) {
        customFieldsJson
        email
        memberId
        name
      }
    }`,
          { searchText },
        )
      : await requestGraphQl<SearchMembersQueryData>(
          `query ScopedSearchMembers(
      $searchText: String!
      $selectableMembersJson: String
    ) {
      searchMembers(
        searchText: $searchText
        selectableMembersJson: $selectableMembersJson
      ) {
        customFieldsJson
        email
        memberId
        name
      }
    }`,
          { searchText, selectableMembersJson },
        );

  return data.searchMembers;
}

/**
 * Reads a single page of the member directory (search + total count in a
 * single GraphQL roundtrip).
 *
 * @param page - 1-based page index.
 * @param pageSize - Items per page.
 * @param searchText - Optional free-text filter; empty string returns all.
 * @param selectableMembers - Optional member field limit; the page and the
 *   total are then counted inside the people it allows.
 */
export async function listMemberDirectoryPage({
  page,
  pageSize,
  searchText = '',
  selectableMembers,
}: {
  readonly page: number;
  readonly pageSize: number;
  readonly searchText?: string;
} & MemberSearchScopeOptions): Promise<MemberDirectoryPage> {
  const selectableMembersJson = readSelectableMembersJson(selectableMembers);
  const data = await requestGraphQl<MemberDirectoryPageQueryData>(
    `query AdminMemberDirectoryPage(
      $page: Int
      $pageSize: Int
      $searchText: String!${
        selectableMembersJson === null
          ? ''
          : `
      $selectableMembersJson: String`
      }
    ) {
      searchMembers(page: $page, pageSize: $pageSize, searchText: $searchText${
        selectableMembersJson === null
          ? ''
          : ', selectableMembersJson: $selectableMembersJson'
      }) {
        customFieldsJson
        email
        memberId
        name
      }
      memberCount(searchText: $searchText${
        selectableMembersJson === null
          ? ''
          : ', selectableMembersJson: $selectableMembersJson'
      })
    }`,
    selectableMembersJson === null
      ? { page, pageSize, searchText }
      : { page, pageSize, searchText, selectableMembersJson },
  );

  return {
    members: data.searchMembers,
    totalCount: data.memberCount,
  };
}
