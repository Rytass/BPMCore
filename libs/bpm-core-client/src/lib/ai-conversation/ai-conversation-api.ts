import { requestGraphQl } from '../graphql-client';

export interface BPMAiConversationSummaryRecord {
  readonly changeCount: number;
  readonly createdAt: string;
  readonly id: string;
  readonly templateId: string;
  readonly title: string;
  readonly updatedAt: string;
}

export interface BPMAiConversationRecord extends BPMAiConversationSummaryRecord {
  /** Opaque JSON string written by the browser (AI SDK messages + metadata). */
  readonly messagesJson: string;
}

export interface SaveBPMAiConversationInput {
  readonly changeCount: number;
  /** Omit or `null` to create; an id updates that conversation. */
  readonly id?: string | null;
  readonly messagesJson: string;
  readonly templateId: string;
  readonly title: string;
}

interface BPMAiConversationsQueryData {
  readonly bpmAiConversations: readonly BPMAiConversationSummaryRecord[];
}

interface BPMAiConversationQueryData {
  readonly bpmAiConversation: BPMAiConversationRecord | null;
}

interface SaveBPMAiConversationMutationData {
  readonly saveBPMAiConversation: BPMAiConversationRecord;
}

interface RenameBPMAiConversationMutationData {
  readonly renameBPMAiConversation: BPMAiConversationSummaryRecord;
}

interface DeleteBPMAiConversationMutationData {
  readonly deleteBPMAiConversation: boolean;
}

export async function listBPMAiConversations({
  search,
  templateId,
}: {
  readonly search?: string | null;
  readonly templateId: string;
}): Promise<readonly BPMAiConversationSummaryRecord[]> {
  const data = await requestGraphQl<BPMAiConversationsQueryData>(
    `query BPMAiConversations($templateId: ID!, $search: String) {
      bpmAiConversations(templateId: $templateId, search: $search) {
        changeCount
        createdAt
        id
        templateId
        title
        updatedAt
      }
    }`,
    { search: search ?? null, templateId },
  );

  return data.bpmAiConversations;
}

export async function readBPMAiConversation(
  id: string,
): Promise<BPMAiConversationRecord | null> {
  const data = await requestGraphQl<BPMAiConversationQueryData>(
    `query BPMAiConversation($id: ID!) {
      bpmAiConversation(id: $id) {
        changeCount
        createdAt
        id
        messagesJson
        templateId
        title
        updatedAt
      }
    }`,
    { id },
  );

  return data.bpmAiConversation;
}

export async function saveBPMAiConversation({
  changeCount,
  id,
  messagesJson,
  templateId,
  title,
}: SaveBPMAiConversationInput): Promise<BPMAiConversationRecord> {
  const data = await requestGraphQl<SaveBPMAiConversationMutationData>(
    `mutation SaveBPMAiConversation(
      $id: ID
      $templateId: ID!
      $title: String!
      $messagesJson: String!
      $changeCount: Int!
    ) {
      saveBPMAiConversation(
        id: $id
        templateId: $templateId
        title: $title
        messagesJson: $messagesJson
        changeCount: $changeCount
      ) {
        changeCount
        createdAt
        id
        messagesJson
        templateId
        title
        updatedAt
      }
    }`,
    { changeCount, id: id ?? null, messagesJson, templateId, title },
  );

  return data.saveBPMAiConversation;
}

export async function renameBPMAiConversation(
  id: string,
  title: string,
): Promise<BPMAiConversationSummaryRecord> {
  const data = await requestGraphQl<RenameBPMAiConversationMutationData>(
    `mutation RenameBPMAiConversation($id: ID!, $title: String!) {
      renameBPMAiConversation(id: $id, title: $title) {
        changeCount
        createdAt
        id
        templateId
        title
        updatedAt
      }
    }`,
    { id, title },
  );

  return data.renameBPMAiConversation;
}

export async function deleteBPMAiConversation(id: string): Promise<boolean> {
  const data = await requestGraphQl<DeleteBPMAiConversationMutationData>(
    `mutation DeleteBPMAiConversation($id: ID!) {
      deleteBPMAiConversation(id: $id)
    }`,
    { id },
  );

  return data.deleteBPMAiConversation;
}
