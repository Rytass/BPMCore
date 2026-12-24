'use client';

import {
  type BPMResponsiveColumn,
  BPMResponsiveTable,
} from '../../../../lib/responsive';
import { CSSProperties, ReactElement, useMemo } from 'react';
import { Typography } from '@mezzanine-ui/react';
import {
  MemberProfileRecord,
  SignatureRecord,
  SignatureVerificationRecord,
} from '@rytass/bpm-core-client/workflow';
import { formatDateTime } from '../../../../lib/format-date-time';
import { SignatureRow, readMemberDisplayText, readShortHash } from './shared';

const SECTION_BODY_STYLE: CSSProperties = {
  display: 'grid',
  gap: 16,
};

const EMPTY_PROFILES: ReadonlyMap<string, MemberProfileRecord> = new Map();

export interface InstanceSignaturesSectionProps {
  /**
   * Whether the signatures have been read (default `loaded`). While `loading`
   * or `failed`, an empty list is not reported as having none.
   */
  readonly loadState?: 'failed' | 'loaded' | 'loading';
  /** Names the signers; without it, or for an unknown one, the code shows. */
  readonly memberProfilesById?: ReadonlyMap<string, MemberProfileRecord>;
  /** The list of signatures for this instance. */
  readonly signatures: readonly SignatureRecord[];
  /** The signature chain verification result, or null if not yet loaded. */
  readonly signatureVerification: SignatureVerificationRecord | null;
}

/**
 * Renders the signatures section of the approval instance detail page.
 * Shows the signature chain verification status and a table of individual
 * signature records.
 */
export function InstanceSignaturesSection({
  loadState = 'loaded',
  memberProfilesById = EMPTY_PROFILES,
  signatureVerification,
  signatures,
}: InstanceSignaturesSectionProps): ReactElement {
  const signatureRows = useMemo(
    (): SignatureRow[] =>
      signatures.map((signature) => ({
        algorithm: signature.algorithm,
        hashLabel: readShortHash(signature.signedPayloadHash),
        key: signature.id,
        keyVersion: signature.keyVersion,
        signedAtLabel: formatDateTime(signature.signedAt),
        signerMemberId: readMemberDisplayText(
          signature.signerMemberId,
          memberProfilesById,
        ),
      })),
    [memberProfilesById, signatures],
  );

  const signatureColumns = useMemo(
    (): BPMResponsiveColumn<SignatureRow>[] => [
      {
        dataIndex: 'signerMemberId',
        key: 'signerMemberId',
        title: '簽章者',
        width: 160,
      },
      {
        dataIndex: 'algorithm',
        key: 'algorithm',
        priority: 3,
        title: '演算法',
        width: 150,
      },
      {
        dataIndex: 'keyVersion',
        key: 'keyVersion',
        priority: 3,
        title: 'Key 版本',
        width: 100,
      },
      {
        dataIndex: 'hashLabel',
        key: 'hashLabel',
        priority: 2,
        title: 'Payload Hash',
        width: 180,
      },
      {
        dataIndex: 'signedAtLabel',
        key: 'signedAtLabel',
        title: '簽章時間',
        width: 220,
      },
    ],
    [],
  );

  return (
    <div style={SECTION_BODY_STYLE}>
      <Typography component="h2" variant="h3">
        簽章
      </Typography>
      {loadState !== 'loaded' && signatures.length === 0 ? (
        <Typography color="text-neutral" variant="body">
          {loadState === 'failed' ? '簽章紀錄讀取失敗' : '簽章紀錄載入中'}
        </Typography>
      ) : loadState === 'failed' ? (
        <Typography color="text-error" variant="body">
          簽章紀錄讀取失敗，以下是上次讀到的內容。
        </Typography>
      ) : (
        <Typography
          color={
            signatureVerification?.valid ? 'text-success' : 'text-error'
          }
          variant="body"
        >
          {signatureVerification
            ? signatureVerification.valid
              ? `簽章鏈已驗證，共 ${signatureVerification.checkedCount} 筆。`
              : `簽章鏈驗證失敗：${signatureVerification.errors.join('、')}`
            : '尚無簽章紀錄。'}
        </Typography>
      )}
      {signatureRows.length > 0 ? (
        <BPMResponsiveTable
          columns={signatureColumns}
          dataSource={signatureRows}
        />
      ) : null}
    </div>
  );
}
