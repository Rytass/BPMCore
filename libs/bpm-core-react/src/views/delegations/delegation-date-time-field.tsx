'use client';

import type { ReactElement, RefObject } from 'react';
import { DateTimePicker } from '@mezzanine-ui/react';
import { FormFieldLayout } from '@mezzanine-ui/core/form';
import { BPMFormField } from '../../components/bpm-form-field';
import { useCompactViewport } from '../../lib/responsive';

export type DelegationDateTimeInput =
  | Readonly<{ status: 'EMPTY' }>
  | Readonly<{ status: 'INCOMPLETE' }>
  | Readonly<{ isoValue: string; status: 'COMPLETE' }>;

export type DelegationDateErrors = Readonly<{
  endAt: string | null;
  startAt: string | null;
}>;

export const NO_DELEGATION_DATE_ERRORS: DelegationDateErrors = {
  endAt: null,
  startAt: null,
};

const INCOMPLETE_MESSAGE = '請選擇完整的日期與時間';

/**
 * Start or end time of a delegation rule.
 *
 * `DateTimePicker` calls `onChange` only once both halves are filled, so a date
 * without a time never reaches the page and would be saved as "no limit". The
 * page therefore reads the field through `pickerRef` when it submits
 * ({@link readDelegationDateTimeInput}); `onEdit` only clears an old error.
 */
export function DelegationDateTimeField({
  error,
  label,
  name,
  onEdit,
  pickerRef,
  placeholder,
}: {
  readonly error: string | null;
  readonly label: string;
  readonly name: string;
  readonly onEdit: () => void;
  readonly pickerRef: RefObject<HTMLDivElement | null>;
  readonly placeholder: string;
}): ReactElement {
  const compactViewport = useCompactViewport();

  return (
    <BPMFormField
      label={label}
      // Beside its label on a phone the picker is too narrow for a date.
      layout={
        compactViewport ? FormFieldLayout.VERTICAL : FormFieldLayout.HORIZONTAL
      }
      name={name}
      {...(error ? { hintText: error, severity: 'error' as const } : {})}
    >
      <DateTimePicker
        error={Boolean(error)}
        formatDate="YYYY-MM-DD"
        formatTime="HH:mm"
        fullWidth
        hideSecond
        onChange={onEdit}
        placeholderLeft={placeholder}
        placeholderRight="選擇時間"
        ref={pickerRef}
      />
    </BPMFormField>
  );
}

/** What the picker shows right now, including a half-filled field. */
export function readDelegationDateTimeInput(
  picker: HTMLElement | null,
): DelegationDateTimeInput {
  const [date = '', time = ''] = Array.from(
    picker?.querySelectorAll('input') ?? [],
    (input) => input.value,
  );

  return parseDelegationDateTimeInput(date, time);
}

/** `date` and `time` are the two input texts; an untouched one has no digit. */
export function parseDelegationDateTimeInput(
  date: string,
  time: string,
): DelegationDateTimeInput {
  if (!/\d/.test(date) && !/\d/.test(time)) {
    return { status: 'EMPTY' };
  }

  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);

  if (!dateParts || !timeParts) {
    return { status: 'INCOMPLETE' };
  }

  const value = new Date(
    Number(dateParts[1]),
    Number(dateParts[2]) - 1,
    Number(dateParts[3]),
    Number(timeParts[1]),
    Number(timeParts[2]),
  );

  return Number.isNaN(value.getTime())
    ? { status: 'INCOMPLETE' }
    : { isoValue: value.toISOString(), status: 'COMPLETE' };
}

/** `null` when the two times can be saved. */
export function readDelegationDateErrors(
  startAt: DelegationDateTimeInput,
  endAt: DelegationDateTimeInput,
): DelegationDateErrors | null {
  if (startAt.status === 'INCOMPLETE' || endAt.status === 'INCOMPLETE') {
    return {
      endAt: endAt.status === 'INCOMPLETE' ? INCOMPLETE_MESSAGE : null,
      startAt: startAt.status === 'INCOMPLETE' ? INCOMPLETE_MESSAGE : null,
    };
  }

  // Both are ISO strings in UTC, so they compare as text.
  if (
    startAt.status === 'COMPLETE' &&
    endAt.status === 'COMPLETE' &&
    endAt.isoValue <= startAt.isoValue
  ) {
    return { endAt: '結束時間必須晚於起始時間', startAt: null };
  }

  return null;
}

/** The value to send: an empty field means "now" or "no end". */
export function readDelegationIsoValue(
  input: DelegationDateTimeInput,
): string | null {
  return input.status === 'COMPLETE' ? input.isoValue : null;
}
