import type {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type { WorkflowEdgeConditionOperator } from '@rytass/bpm-core-shared/workflow';
import {
  readConditionExpression,
  readConditionOperatorIds,
  shouldConditionOperatorUseValue,
  writeConditionValueList,
} from '@rytass/bpm-core-shared/workflow-graph';

/** The 「當 [欄位][運算子][值]」 row an entry condition can be shown as. */
export type SimpleEntryCondition = Readonly<{
  fieldKey: string;
  operator: WorkflowEdgeConditionOperator;
  value: string;
}>;

/** Fields a simple row can test: the ones that compile to a condition. */
export function readSimpleConditionFields(
  schema: FormDefinitionSchema | null,
): readonly FormFieldDefinition[] {
  return (schema?.fields ?? []).filter(
    (field) => readConditionOperatorIds(field).length > 0,
  );
}

/** The CEL for a complete row, or `undefined` while it is still incomplete. */
export function composeSimpleEntryCondition(
  schema: FormDefinitionSchema | null,
  condition: Partial<SimpleEntryCondition>,
): string | undefined {
  const field =
    schema?.fields.find((candidate) => candidate.fieldKey === condition.fieldKey) ??
    null;

  return readConditionExpression(
    field,
    condition.operator,
    condition.value || undefined,
  );
}

// Every quoted string and bare number in the expression: the only places the
// row's value can hide.
function readLiteralCandidates(expression: string): readonly string[] {
  const quoted = Array.from(
    expression.matchAll(/"((?:[^"\\]|\\.)*)"/gu),
    (match): string => {
      try {
        return JSON.parse(`"${match[1]}"`) as string;
      } catch {
        return match[1];
      }
    },
  );
  const numbers = Array.from(
    expression.matchAll(/(?<![\w.])-?\d+(?:\.\d+)?(?![\w.])/gu),
    (match): string => match[0],
  );

  return [...quoted, ...numbers, 'true', 'false'];
}

// The literals tested with `"A" in form.x`, in order: the values of a
// CONTAINS_ANY row.
function readListedLiterals(expression: string): readonly string[] {
  return Array.from(expression.matchAll(/"(?:[^"\\]|\\.)*"( in )?/gu))
    .filter((match) => match[1] !== undefined)
    .flatMap((match): readonly string[] => {
      try {
        return [JSON.parse(match[0].slice(0, -' in '.length)) as string];
      } catch {
        return [];
      }
    });
}

// The list an org unit CONTAINS_ANY row ends with: `form.x in ["A","B"]`.
function readTrailingList(expression: string): string {
  return / in (\[.*\])\)*$/u.exec(expression)?.[1] ?? '';
}

/**
 * Reads a stored entry condition back into a row, or `null` when it is not
 * one the row writes. A condition counts only if composing the row it reads as
 * gives the stored text back exactly, so a hand-written expression is never
 * rewritten (and never half-shown) by the simple editor.
 */
export function parseSimpleEntryCondition(
  schema: FormDefinitionSchema | null,
  expression: string,
): SimpleEntryCondition | null {
  const text = expression.trim();

  if (!schema || text === '') {
    return null;
  }

  const values = readLiteralCandidates(text);
  const listedValues = writeConditionValueList(readListedLiterals(text));

  for (const field of readSimpleConditionFields(schema)) {
    for (const operator of readConditionOperatorIds(field)) {
      const candidates = !shouldConditionOperatorUseValue(operator)
        ? ['']
        : operator === 'CONTAINS_ANY'
          ? [field.type === 'org_unit' ? readTrailingList(text) : listedValues]
          : values;

      for (const value of candidates) {
        if (
          composeSimpleEntryCondition(schema, {
            fieldKey: field.fieldKey,
            operator,
            value,
          }) === text
        ) {
          return { fieldKey: field.fieldKey, operator, value };
        }
      }
    }
  }

  return null;
}
