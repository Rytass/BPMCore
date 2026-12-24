'use client';

import { ChangeEvent, CSSProperties, ReactElement, useState } from 'react';
import { Modal, Textarea, Typography, Upload } from '@mezzanine-ui/react';
import type { UploadFile } from '@mezzanine-ui/react/Upload';
import {
  formatAttachmentSizeLimit,
  formatAttachmentTooLargeMessage,
  readAttachmentUploadMaxBytes,
  supplementInstanceAttachment,
} from '@rytass/bpm-core-client/workflow';
import { BPMFormField } from '../../../../components/bpm-form-field';
import { useBPMLanguage } from '../../../../lib/language-provider';
import { readErrorMessage } from './shared';

// Mirrors the server: `note` is capped at 2000 characters; past it the server
// answers a generic validation error. The size limit comes from the client
// configuration (`readAttachmentUploadMaxBytes`), not from here (ADR 31 §3.3).
const SUPPLEMENT_NOTE_MAX_LENGTH = 2000;

const BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

// Same full-width workaround as the other comment boxes on the instance page.
const NOTE_TEXTAREA_STYLE: CSSProperties = {
  minWidth: '100%',
  width: '100%',
};

export interface SupplementAttachmentModalProps {
  /** The closed case the file is added to. */
  readonly instanceId: string;
  /** The window was dismissed without sending. */
  readonly onClose: () => void;
  /** The server stored the attachment; the host closes the window and reloads. */
  readonly onSupplemented: () => void;
  readonly open: boolean;
}

/**
 * The upload window behind the 「補充附件」 button (ADR 29 §2.5): one file and
 * an optional note, sent through `supplementInstanceAttachment`. The window
 * makes the request itself, so the page only learns that it succeeded.
 */
export function SupplementAttachmentModal({
  instanceId,
  onClose,
  onSupplemented,
  open,
}: SupplementAttachmentModalProps): ReactElement {
  const language = useBPMLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // `null` when the host streams uploads and did not say how large: nothing is
  // checked here, the server decides.
  const maxBytes = readAttachmentUploadMaxBytes();

  const files: UploadFile[] = file
    ? [{ file, id: 'supplement-file', status: 'done' }]
    : [];

  function reset(): void {
    setFile(null);
    setNote('');
    setError(null);
  }

  function handleClose(): void {
    // A request in flight cannot be taken back, so closing waits for it.
    if (busy) {
      return;
    }

    reset();
    onClose();
  }

  async function handleConfirm(): Promise<void> {
    if (!file || busy) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await supplementInstanceAttachment({ file, instanceId, note });
      reset();
      onSupplemented();
    } catch (requestError: unknown) {
      setError(readErrorMessage(requestError, language));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      cancelText="取消"
      confirmButtonProps={{ disabled: busy || !file }}
      confirmText="送出"
      loading={busy}
      modalType="standard"
      onCancel={handleClose}
      onClose={handleClose}
      onConfirm={(): void => {
        void handleConfirm();
      }}
      open={open}
      showModalFooter
      showModalHeader
      supportingText="送出後不能刪除或修改；補錯請再補一筆並註明。"
      title="補充附件"
    >
      <div style={BODY_STYLE}>
        {error ? (
          <Typography color="text-error" role="alert" variant="body">
            {error}
          </Typography>
        ) : null}
        <BPMFormField label="檔案" name="supplementFile">
          <Upload
            disabled={busy}
            files={files}
            maxFiles={1}
            mode="button-list"
            onChange={(nextFiles): void => {
              setFile(
                nextFiles.find((entry): boolean => entry.status === 'done')
                  ?.file ?? null,
              );
              setError(null);
            }}
            onUpload={(selectedFiles): UploadFile[] =>
              selectedFiles.map((selected, index): UploadFile =>
                maxBytes !== null && selected.size > maxBytes
                  ? {
                      errorMessage: formatAttachmentTooLargeMessage(maxBytes),
                      file: selected,
                      id: `supplement-too-large-${index}`,
                      status: 'error',
                    }
                  : {
                      file: selected,
                      id: 'supplement-file',
                      status: 'done',
                    },
              )
            }
            size="sub"
            uploaderLabel={{
              uploadLabel:
                maxBytes === null
                  ? '選擇檔案'
                  : `選擇檔案（上限 ${formatAttachmentSizeLimit(maxBytes)}）`,
            }}
          />
        </BPMFormField>
        <BPMFormField label="說明（選填）" name="supplementNote">
          <Textarea
            disabled={busy}
            maxLength={SUPPLEMENT_NOTE_MAX_LENGTH}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
              setNote(event.target.value)
            }
            placeholder="例如：補上簽約後的正本掃描檔"
            resize="vertical"
            rows={3}
            style={NOTE_TEXTAREA_STYLE}
            value={note}
          />
        </BPMFormField>
      </div>
    </Modal>
  );
}
