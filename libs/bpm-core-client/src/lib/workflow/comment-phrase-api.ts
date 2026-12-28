import { requestGraphQl } from '../graphql-client';

/** A comment the signed-in member keeps to reuse; only they can see it. */
export interface CommentPhraseRecord {
  readonly id: string;
  readonly phrase: string;
}

/** Whether the host lets members keep comments to reuse. */
export async function readCommentPhrasesEnabled(): Promise<boolean> {
  const data = await requestGraphQl<{
    readonly commentPhrasesEnabled: boolean;
  }>(
    `query CommentPhrasesEnabled {
      commentPhrasesEnabled
    }`,
  );

  return data.commentPhrasesEnabled;
}

/** The member's own phrases, oldest first. Rejects on an API older than it. */
export async function listMyCommentPhrases(): Promise<
  readonly CommentPhraseRecord[]
> {
  const data = await requestGraphQl<{
    readonly myCommentPhrases: readonly CommentPhraseRecord[];
  }>(
    `query MyCommentPhrases {
      myCommentPhrases {
        id
        phrase
      }
    }`,
  );

  return data.myCommentPhrases;
}

/** Keeps a phrase; one the member already has is answered as it is. */
export async function addCommentPhrase(
  phrase: string,
): Promise<CommentPhraseRecord> {
  const data = await requestGraphQl<{
    readonly addCommentPhrase: CommentPhraseRecord;
  }>(
    `mutation AddCommentPhrase($phrase: String!) {
      addCommentPhrase(phrase: $phrase) {
        id
        phrase
      }
    }`,
    { phrase },
  );

  return data.addCommentPhrase;
}

/** `false` when the member keeps no such phrase (any more). */
export async function deleteCommentPhrase(id: string): Promise<boolean> {
  const data = await requestGraphQl<{ readonly deleteCommentPhrase: boolean }>(
    `mutation DeleteCommentPhrase($id: ID!) {
      deleteCommentPhrase(id: $id)
    }`,
    { id },
  );

  return data.deleteCommentPhrase;
}
