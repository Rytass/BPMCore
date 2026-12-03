'use client';

import { useMemo, useRef } from 'react';
import { useChat, type UseChatHelpers } from '@ai-sdk/react';
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from 'ai';
import type { FormToolConfirmation } from '@rytass/bpm-core-shared';
import type { WorkspaceTabKey } from './workspace-issues';

/**
 * A confirmation the assistant asks for before a risky change (deleting a
 * field, replacing the draft with an older version, applying a bulk field
 * permission preview). The workspace runs it through `confirmAction`.
 */
export interface AssistantConfirmation {
  readonly confirmText?: string;
  readonly description?: string;
  /** Extra lines under the description (what will change). */
  readonly details?: readonly string[];
  /** The step label once it ran, e.g. 已刪除欄位「金額」. */
  readonly doneLabel?: string;
  /** A quiet line under the card (what else to know before pressing). */
  readonly footnote?: string;
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  /**
   * The colour of the confirm button: `destructive` for something that
   * deletes, `primary` for an apply that can be taken back or redone.
   */
  readonly tone: 'destructive' | 'primary';
}

/** What one tool call did, as the workspace saw it. */
export type WorkspaceToolOutcome =
  | {
      readonly ok: true;
      /** Returned to the model. */
      readonly output: unknown;
      /** A short line for the step list and the change summary card. */
      readonly label: string;
      /** Whether the draft changed (an undoable edit), not only the view. */
      readonly changed: boolean;
      /** The tab the change belongs to, for 查看. */
      readonly tab: WorkspaceTabKey | null;
    }
  | {
      readonly ok: true;
      readonly confirmation: FormToolConfirmation;
      readonly output: unknown;
    }
  | {
      readonly ok: true;
      readonly output: unknown;
      /** A confirmation other than the form-field deletion one. */
      readonly request: AssistantConfirmation;
    }
  | { readonly ok: false; readonly error: string };

export type WorkspaceToolExecutor = (
  name: string,
  input: unknown,
) => Promise<WorkspaceToolOutcome>;

export interface UseWorkspaceChatOptions {
  /** Chat API route. Defaults to same-origin `/api/chat`. */
  readonly api?: string;
  readonly execute: WorkspaceToolExecutor;
  /** Read at send time and sent with the messages as `screenContext`. */
  readonly getScreenContext: () => unknown;
  /** Every tool call, after it ran, for the step list. */
  readonly onToolOutcome?: (
    toolCallId: string,
    name: string,
    outcome: WorkspaceToolOutcome,
  ) => void;
}

/**
 * The template workspace assistant's chat. The route advertises the flow,
 * form and workspace tools without `execute`; each call is run here, in the
 * browser, through `execute`, so the assistant does what a user can do.
 */
export function useWorkspaceChat({
  api = '/api/chat',
  execute,
  getScreenContext,
  onToolOutcome,
}: UseWorkspaceChatOptions): UseChatHelpers<UIMessage> {
  // Latest callbacks, read at call time so the transport stays stable.
  const latestRef = useRef({ execute, getScreenContext, onToolOutcome });

  latestRef.current = { execute, getScreenContext, onToolOutcome };

  const transport = useMemo(
    (): DefaultChatTransport<UIMessage> =>
      new DefaultChatTransport<UIMessage>({
        api,
        prepareSendMessagesRequest: ({ body, id, messages }) => ({
          body: {
            ...body,
            id,
            messages,
            screenContext: latestRef.current.getScreenContext(),
          },
        }),
      }),
    [api],
  );

  const chat = useChat<UIMessage>({
    async onToolCall({ toolCall }): Promise<void> {
      const outcome = await latestRef.current.execute(
        toolCall.toolName,
        toolCall.input,
      );

      latestRef.current.onToolOutcome?.(
        toolCall.toolCallId,
        toolCall.toolName,
        outcome,
      );

      if (outcome.ok) {
        chat.addToolOutput({
          output: outcome.output,
          tool: toolCall.toolName,
          toolCallId: toolCall.toolCallId,
        });

        return;
      }

      chat.addToolOutput({
        errorText: outcome.error,
        state: 'output-error',
        tool: toolCall.toolName,
        toolCallId: toolCall.toolCallId,
      });
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    transport,
  });

  return chat;
}
