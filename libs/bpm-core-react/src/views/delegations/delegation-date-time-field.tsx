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
  const texts = Array.from(
    picker?.querySelectorAll('input') ?? [],
    (input) => input.value,
  );

  // Nothing to read must not pass for "left empty", which saves as no limit.
  return texts.length === 0
    ? { status: 'INCOMPLETE' }
    : parseDelegationDateTimeTexts(texts);
}

/**
 * `texts` are the picker's input texts, told apart by their format; an
 * untouched input has no digit.
 */
export function parseDelegationDateTimeTexts(
  texts: readonly string[],
): DelegationDateTimeInput {
  const filled = texts.filter((text) => /\d/.test(text));

  if (filled.length === 0) {
    return { status: 'EMPTY' };
  }

  const date = filled.find((text) => /^\d{4}-\d{2}-\d{2}$/.test(text));
  const time = filled.find((text) => /^\d{2}:\d{2}$/.test(text));

  if (!date || !time) {
    return { status: 'INCOMPLETE' };
  }

  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const value = new Date(year, month - 1, day, hour, minute);

  // `Date` rolls an impossible day such as 02-31 over to the next month.
  return value.getMonth() === month - 1 &&
    value.getDate() === day &&
    hour < 24 &&
    minute < 60
    ? { isoValue: value.toISOString(), status: 'COMPLETE' }
    : { status: 'INCOMPLETE' };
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
