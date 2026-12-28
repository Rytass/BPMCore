import type {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type { WorkflowEdgeConditionOperator } from '@rytass/bpm-core-shared/workflow';
import {
  readConditionExpression,
  readConditionOperatorIds,
} from '@rytass/bpm-core-shared/workflow-graph';
import { ConditionService } from './condition.service';

/**
 * The guarded conditions the designer compiles (`has(form.x) && (…)`) under
 * cel-v2, the dialect every new template uses. They must pass the publish lint
 * for the field's own type, and an unfilled field (key absent or `null`) must
 * give the operator's "empty" answer instead of failing. Runs in
 * jest.real-engine.config.cts against the real engine.
 */

const FIELDS: readonly FormFieldDefinition[] = [
  { fieldKey: 'agent', label: '代理人', required: false, type: 'text' },
  { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
  { fieldKey: 'price', label: '單價', required: false, type: 'money' },
  { fieldKey: 'due', label: '期限', required: false, type: 'date' },
  { fieldKey: 'urgent', label: '急件', required: false, type: 'boolean' },
  {
    fieldKey: 'plant',
    label: '廠別',
    options: [
      { label: 'TW01', value: 'TW01' },
      { label: 'TW02', value: 'TW02' },
    ],
    required: false,
    type: 'select',
  },
  {
    fieldKey: 'tags',
    label: '標籤',
    options: [
      { label: 'A', value: 'A' },
      { label: 'B', value: 'B' },
    ],
    required: false,
    type: 'checkbox',
  },
  { fieldKey: 'unit', label: '部門', required: false, type: 'org_unit' },
] as readonly FormFieldDefinition[];

const SCHEMA = {
  fields: FIELDS,
  schemaVersion: 1,
} as unknown as FormDefinitionSchema;

const SAMPLE_VALUE: Readonly<Record<string, string>> = {
  agent: 'someone',
  amount: '5',
  due: '2026-01-01',
  plant: 'TW01',
  price: '5',
  tags: 'A',
  unit: '00000000-0000-4000-8000-000000000001',
  urgent: 'true',
};

const UNFILLED_ANSWER: Readonly<Record<WorkflowEdgeConditionOperator, boolean>> =
  {
    CONTAINS_ANY: false,
    EQUALS: false,
    GREATER_THAN: false,
    GREATER_THAN_OR_EQUALS: false,
    IS_EMPTY: true,
    IS_FILLED: false,
    LESS_THAN: false,
    LESS_THAN_OR_EQUALS: false,
    NOT_EQUALS: true,
  };

const service = new ConditionService();

const cases = FIELDS.flatMap((field) =>
  readConditionOperatorIds(field).map(
    (operator): readonly [string, FormFieldDefinition, WorkflowEdgeConditionOperator, string] => [
      `${field.type} ${operator}`,
      field,
      operator,
      readConditionExpression(field, operator, SAMPLE_VALUE[field.fieldKey]) ?? '',
    ],
  ),
);

describe('designer-compiled conditions under cel-v2', (): void => {
  it('compiles a condition for every case', (): void => {
    expect(cases.length).toBeGreaterThan(0);
    cases.forEach(([, , , expression]) => {
      expect(expression).not.toBe('');
    });
  });

  it.each(cases)('passes the publish lint: %s', (_name, _field, _operator, expression): void => {
    expect(
      service.lintExpression(expression, 'edge', {
        dialect: 'cel-v2',
        formSchema: SCHEMA,
        usagePoint: 'FLOW_CONDITION',
      }),
    ).toEqual([]);
  });

  it.each(cases)(
    'gives the unfilled answer for an absent key or null: %s',
    (_name, field, operator, expression): void => {
      [{}, { [field.fieldKey]: null }].forEach((form) => {
        expect(
          service.evaluateBoolean(expression, { form }, 'edge', {
            dialect: 'cel-v2',
          }),
        ).toBe(UNFILLED_ANSWER[operator]);
      });
    },
  );

  it.each([
    ['cel-legacy', 'tags'],
    ['cel-v2', 'tags'],
    ['cel-legacy', 'tag-list'],
    ['cel-v2', 'tag-list'],
  ] as const)(
    'matches any listed option under %s (key %s)',
    (dialect, fieldKey): void => {
      const tags = FIELDS.find((field) => field.fieldKey === 'tags');

      if (!tags) {
        throw new Error('tags field missing');
      }

      const matches = (value: unknown): boolean =>
        service.evaluateBoolean(
          readConditionExpression(
            { ...tags, fieldKey },
            'CONTAINS_ANY',
            '["A","B"]',
          ) ?? '',
          { form: { [fieldKey]: value } },
          'edge',
          { dialect },
        );

      expect(matches(['A'])).toBe(true);
      expect(matches(['C', 'B'])).toBe(true);
      expect(matches(['A', 'B'])).toBe(true);
      expect(matches(['C'])).toBe(false);
      expect(matches([])).toBe(false);
      expect(matches(null)).toBe(false);
    },
  );

  it.each([
    ['cel-legacy', 'unit'],
    ['cel-v2', 'unit'],
    ['cel-legacy', 'unit-id'],
    ['cel-v2', 'unit-id'],
  ] as const)(
    'compares an org unit with one unit and with forty under %s (key %s)',
    (dialect, fieldKey): void => {
      const field: FormFieldDefinition = {
        fieldKey,
        label: '部門',
        required: false,
        type: 'org_unit',
      };
      const units = Array.from(
        { length: 41 },
        (_unused, index) =>
          `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      );
      const listed = units.slice(0, 40);
      const outside = units[40];
      const matches = (
        operator: WorkflowEdgeConditionOperator,
        wanted: string,
        value: unknown,
      ): boolean => {
        const expression =
          readConditionExpression(field, operator, wanted) ?? '';

        expect(
          service.lintExpression(expression, 'edge', {
            dialect,
            formSchema: { fields: [field], schemaVersion: 1 },
            usagePoint: 'FLOW_CONDITION',
          }),
        ).toEqual([]);

        return service.evaluateBoolean(
          expression,
          { form: { [fieldKey]: value } },
          'edge',
          { dialect },
        );
      };
      const list = JSON.stringify(listed);

      expect(matches('CONTAINS_ANY', list, listed[0])).toBe(true);
      expect(matches('CONTAINS_ANY', list, listed[39])).toBe(true);
      expect(matches('CONTAINS_ANY', list, outside)).toBe(false);
      expect(matches('CONTAINS_ANY', list, '')).toBe(false);
      expect(matches('CONTAINS_ANY', list, null)).toBe(false);
      expect(matches('EQUALS', listed[0], listed[0])).toBe(true);
      expect(matches('EQUALS', listed[0], outside)).toBe(false);
      expect(matches('NOT_EQUALS', listed[0], listed[0])).toBe(false);
      expect(matches('NOT_EQUALS', listed[0], outside)).toBe(true);
      expect(matches('NOT_EQUALS', listed[0], null)).toBe(true);
    },
  );

  it.each(['cel-legacy', 'cel-v2'] as const)(
    'reads a multiple-selection "" as unfilled under %s',
    (dialect): void => {
      const tags = FIELDS.find((field) => field.fieldKey === 'tags');

      if (!tags) {
        throw new Error('tags field missing');
      }

      const read = (
        operator: WorkflowEdgeConditionOperator,
        value: unknown,
      ): boolean =>
        service.evaluateBoolean(
          readConditionExpression(tags, operator, undefined) ?? '',
          { form: { tags: value } },
          'edge',
          { dialect },
        );

      expect(read('IS_FILLED', '')).toBe(false);
      expect(read('IS_EMPTY', '')).toBe(true);
      expect(read('IS_FILLED', [])).toBe(false);
      expect(read('IS_FILLED', ['A'])).toBe(true);
      expect(read('IS_EMPTY', ['A'])).toBe(false);
    },
  );

  // An optional member field may name an approver only because this condition
  // keeps a blank one out of the stage, so both dialects must agree on "blank".
  it.each([
    ['cel-legacy', false],
    ['cel-legacy', true],
    ['cel-v2', false],
    ['cel-v2', true],
  ] as const)(
    'keeps every blank member field out under %s (multiple: %s)',
    (dialect, multiple): void => {
      const field: FormFieldDefinition = {
        fieldKey: 'cosigner',
        label: '會簽人',
        multiple,
        required: false,
        type: 'member',
      };
      const isFilled = (form: Readonly<Record<string, unknown>>): boolean =>
        service.evaluateBoolean(
          readConditionExpression(field, 'IS_FILLED', undefined) ?? '',
          { form },
          'node',
          { dialect },
        );

      expect(isFilled({})).toBe(false);
      expect(isFilled({ cosigner: null })).toBe(false);
      expect(isFilled({ cosigner: '' })).toBe(false);
      expect(isFilled({ cosigner: [] })).toBe(false);
      expect(isFilled({ cosigner: multiple ? ['m1'] : 'm1' })).toBe(true);
    },
  );
});
