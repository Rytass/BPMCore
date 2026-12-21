'use client';

import { type CSSProperties, type ReactElement } from 'react';
import { Checkbox, Section } from '@mezzanine-ui/react';
import ContentHeader from '@mezzanine-ui/react/ContentHeader';
import { InfoTip } from '../InfoTip';

const ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 4,
};

export interface InitiatorRecallSectionProps {
  readonly allowed: boolean;
  readonly disabled?: boolean;
  readonly onChange: (allowed: boolean) => void;
}

/**
 * 申請人收回: whether the initiator may take a running case back while nobody
 * has acted on it yet. Reads and writes the definition's
 * `allowInitiatorRecall`; a case keeps the answer of the version it started
 * on, so turning it on affects cases submitted after the next publish. The
 * host's `initiatorRecallEnabled` must be on too; the designer cannot read it,
 * so the description says so.
 */
export function InitiatorRecallSection({
  allowed,
  disabled = false,
  onChange,
}: InitiatorRecallSectionProps): ReactElement {
  return (
    <Section contentHeader={<ContentHeader title="申請人收回" />}>
      <div style={ROW_STYLE}>
        <Checkbox
          checked={allowed}
          disabled={disabled}
          label="允許申請人收回修改"
          onChange={(event): void => onChange(event.target.checked)}
        />
        <InfoTip text="送出後還沒有人簽核前，申請人可以收回修改再送出；簽核會從頭開始。只適用於發布後送出的案件，且系統端也要開放此功能才會生效。" />
      </div>
    </Section>
  );
}
