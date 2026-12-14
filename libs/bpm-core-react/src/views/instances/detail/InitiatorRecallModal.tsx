'use client';

import { ChangeEvent, ReactElement, useEffect, useRef, useState } from 'react';
import { Input, Modal, Typography } from '@mezzanine-ui/react';
import { readRequestErrorCode } from '@rytass/bpm-core-client';
import { recallApprovalInstance } from '@rytass/bpm-core-client/workflow';
import {
  INITIATOR_RECALL_ERROR_CODES,
  type InitiatorRecallErrorCode,
} from '@rytass/bpm-core-shared/status';
import { BPMFormField } from '../../../components/bpm-form-field';

/**
 * Shown for any failure the table below cannot name: a network error, an old
 * server, or a code a newer server added.
 */
const GENERIC_FAILURE_MESSAGE = '收回失敗，請重新整理後再試。';

/**
 * What the initiator reads when the server refuses a recall. The server's own
 * `message` is English prose for logs, so it is never shown. `Record` over the
 * code union makes a code the shared package adds a compile error until it
 * gets a sentence.
 */
const REFUSAL_MESSAGES: Readonly<Record<InitiatorRecallErrorCode, string>> = {
  [INITIATOR_RECALL_ERROR_CODES.DISABLED]: '這張單沒有開放申請人收回。',
  [INITIATOR_RECALL_ERROR_CODES.NOT_THE_INITIATOR]: '只有申請人可以收回這張單。',
  [INITIATOR_RECALL_ERROR_CODES.INSTANCE_NOT_RUNNING]:
    '這張單已經不在簽核中，無法收回。',
  [INITIATOR_RECALL_ERROR_CODES.TEMPLATE_DEACTIVATED]:
    '這張單的範本已停用，收回後無法重送，所以不能收回。',
  [INITIATOR_RECALL_ERROR_CODES.ALREADY_ACTED]:
    '已經有人處理過這張單了，無法收回。',
  [INITIATOR_RECALL_ERROR_CODES.CANNOT_RESUBMIT]:
    '這張單收回後無法重新送出（範本已停用或不開放申請人送出），無法收回。',
};

type RecallOutcome =
  | { readonly recalled: true }
  | { readonly recalled: false; readonly requestError: unknown };

function isKnownRefusalCode(code: string): code is InitiatorRecallErrorCode {
  return Object.prototype.hasOwnProperty.call(REFUSAL_MESSAGES, code);
}

/**
 * Confirmation window for the initiator taking their case back before anyone
 * acted on it. Same contract as `SignerRecallModal`: the window calls the
 * mutation itself, `onRecalled` on success, and on close whether any attempt
 * failed (`onClose(true)`) so the page reloads and stops offering a recall
 * that is no longer possible.
 */
export function InitiatorRecallModal({
  instanceId,
  onClose,
  onRecalled,
}: {
  /** The case being taken back; `null` keeps the window closed. */
  readonly instanceId: string | null;
  /** The recall went through; the host closes the window and reloads. */
  readonly onRecalled: () => void;
  /**
   * The window was closed. `refused` is true when any attempt failed, so the
   * host reloads; false when nothing was sent and closing needs no reload.
   */
  readonly onClose: (refused: boolean) => void;
}): ReactElement {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  // `busy` only reaches the handler after a re-render; a second press that
  // lands before it would send a second recall.
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  // The server judged this case not recallable. Pressing again would only
  // return the same code, so the confirm button stays off.
  const [refusedByCode, setRefusedByCode] = useState(false);
  const shownInstanceIdRef = useRef(instanceId);

  useEffect((): void => {
    shownInstanceIdRef.current = instanceId;
    setComment('');
    setError(null);
    setRefused(false);
    setRefusedByCode(false);
    setBusy(false);
    busyRef.current = false;
  }, [instanceId]);

  const handleClose = (): void => {
    if (busy) {
      return;
    }

    onClose(refused);
  };

  async function handleConfirm(): Promise<void> {
    if (!instanceId || busyRef.current || refusedByCode) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError(null);

    const sentInstanceId = instanceId;
    const outcome = await recallApprovalInstance({
      comment: comment.trim(),
      instanceId: sentInstanceId,
    }).then(
      (): RecallOutcome => ({ recalled: true }),
      (requestError: unknown): RecallOutcome => ({
        recalled: false,
        requestError,
      }),
    );

    if (shownInstanceIdRef.current !== sentInstanceId) {
      return;
    }

    busyRef.current = false;
    setBusy(false);

    if (outcome.recalled) {
      onRecalled();

      return;
    }

    const code = readRequestErrorCode(outcome.requestError);

    const knownRefusal = code !== null && isKnownRefusalCode(code);

    setRefused(true);
    // Only a recall refusal is final; any other error may pass on a retry, so
    // the confirm button stays usable.
    setRefusedByCode(knownRefusal);
    setError(knownRefusal ? REFUSAL_MESSAGES[code] : GENERIC_FAILURE_MESSAGE);
  }

  return (
    <Modal
      cancelText="先不要"
      confirmButtonProps={{ disabled: busy || refusedByCode }}
      confirmText="確認收回"
      loading={busy}
      modalType="standard"
      onCancel={handleClose}
      onClose={handleClose}
      onConfirm={(): void => {
        void handleConfirm();
      }}
      open={Boolean(instanceId)}
      showModalFooter
      showModalHeader
      size="regular"
      title="收回修改"
    >
      {instanceId ? (
        <div style={BODY_STYLE}>
          <Typography variant="body">
            收回後，待簽的任務會取消，這張單會回到你手上，修改後可以重新送出，簽核會從頭開始。已寄出的通知無法收回。
          </Typography>
          {error ? (
            <Typography color="text-error" role="alert" variant="body">
              {error}
            </Typography>
          ) : null}
          <BPMFormField label="收回原因（選填）" name="initiatorRecallComment">
            <Input
              {...(busy ? { disabled: true as const } : {})}
              fullWidth
              inputProps={{ maxLength: INITIATOR_RECALL_COMMENT_MAX_LENGTH }}
              name="initiatorRecallComment"
              onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                setComment(event.target.value);
              }}
              placeholder="例如：金額填錯了，要修改"
              value={comment}
            />
          </BPMFormField>
        </div>
      ) : null}
    </Modal>
  );
}

// Mirrors `@MaxLength(2000)` on `RecallApprovalInstanceInput.comment`.
const INITIATOR_RECALL_COMMENT_MAX_LENGTH = 2000;

const BODY_STYLE = {
  display: 'grid',
  gap: 16,
} as const;
