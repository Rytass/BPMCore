'use client';

import { type ReactElement, useEffect, useRef, useState } from 'react';
import { Message, Modal, Typography } from '@mezzanine-ui/react';
import { revokeDelegationRule } from '@rytass/bpm-core-client/workflow';
import { BPMInlineMessage } from '../../components/bpm-inline-message';
import { useCompactViewport } from '../../lib/responsive';

export type DelegationRevokeTarget = Readonly<{
  description: string;
  id: string;
}>;

/** Asks before revoking a delegation rule, which cannot be undone. */
export function DelegationRevokeModal({
  onClose,
  onRevoked,
  revokedByMemberId,
  target,
}: {
  readonly onClose: () => void;
  /** The rule is revoked; the page closes the window and reloads. */
  readonly onRevoked: () => void;
  readonly revokedByMemberId: string | null;
  readonly target: DelegationRevokeTarget | null;
}): ReactElement {
  const compactViewport = useCompactViewport();
  const [busy, setBusy] = useState(false);
  // `busy` only reaches the handler after a re-render; a second press that
  // lands before it would send a second request.
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const targetId = target?.id ?? null;

  useEffect((): void => {
    setError(null);
  }, [targetId]);

  const handleClose = (): void => {
    if (!busyRef.current) {
      onClose();
    }
  };

  async function handleConfirm(): Promise<void> {
    if (!target || !revokedByMemberId || busyRef.current) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError(null);

    const failure = await revokeDelegationRule({
      id: target.id,
      revokedByMemberId,
    }).then(
      (): null => null,
      (requestError: unknown): string =>
        requestError instanceof Error ? requestError.message : '撤銷代理失敗。',
    );

    busyRef.current = false;
    setBusy(false);

    if (failure !== null) {
      setError(failure);
      return;
    }

    Message.success('已撤銷代理');
    onRevoked();
  }

  return (
    <Modal
      cancelText="取消"
      confirmButtonProps={{
        disabled: revokedByMemberId === null,
        variant: 'destructive-primary',
      }}
      confirmText="撤銷代理"
      fullScreen={compactViewport}
      loading={busy}
      modalStatusType="error"
      modalType="standard"
      onCancel={handleClose}
      onClose={handleClose}
      onConfirm={(): void => void handleConfirm()}
      open={target !== null}
      showModalFooter
      showModalHeader
      size="regular"
      title="撤銷代理"
    >
      <Typography color="text-neutral" variant="body">
        {target?.description ?? ''}
      </Typography>
      {error ? <BPMInlineMessage content={error} severity="error" /> : null}
    </Modal>
  );
}
