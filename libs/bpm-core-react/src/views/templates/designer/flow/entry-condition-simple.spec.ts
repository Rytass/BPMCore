import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  composeSimpleEntryCondition,
  parseSimpleEntryCondition,
} from './entry-condition-simple';

const SCHEMA = {
  fields: [
    {
      fieldKey: 'leaveType',
      label: '假別',
      options: [
        { label: '病假', value: 'sick' },
        { label: '特休', value: 'annual' },
      ],
      required: true,
      type: 'select',
    },
    {
      fieldKey: 'tags',
      label: '標籤',
      options: [
        { label: '甲', value: 'a" in b' },
        { label: '乙', value: 'b' },
      ],
      required: false,
      type: 'checkbox',
    },
    { fieldKey: 'days', label: '天數', required: true, type: 'number' },
    { fieldKey: 'unit', label: '部門', required: false, type: 'org_unit' },
    { fieldKey: 'unit-2', label: '會辦部門', required: false, type: 'org_unit' },
  ],
  schemaVersion: 1,
} as unknown as FormDefinitionSchema;

describe('simple entry condition', () => {
  it('round-trips a select comparison', () => {
    const cel = composeSimpleEntryCondition(SCHEMA, {
      fieldKey: 'leaveType',
      operator: 'NOT_EQUALS',
      value: 'sick',
    });

    expect(cel).toBeDefined();
    expect(parseSimpleEntryCondition(SCHEMA, cel ?? '')).toEqual({
      fieldKey: 'leaveType',
      operator: 'NOT_EQUALS',
      value: 'sick',
    });
  });

  it('round-trips a numeric comparison and a filled test', () => {
    const gt = composeSimpleEntryCondition(SCHEMA, {
      fieldKey: 'days',
      operator: 'GREATER_THAN',
      value: '3',
    });
    const filled = composeSimpleEntryCondition(SCHEMA, {
      fieldKey: 'days',
      operator: 'IS_FILLED',
    });

    expect(parseSimpleEntryCondition(SCHEMA, gt ?? '')).toMatchObject({
      fieldKey: 'days',
      operator: 'GREATER_THAN',
      value: '3',
    });
    expect(parseSimpleEntryCondition(SCHEMA, filled ?? '')).toMatchObject({
      fieldKey: 'days',
      operator: 'IS_FILLED',
    });
  });

  it('round-trips 包含任一個 in the order picked', () => {
    const value = '["b","a\\" in b"]';
    const cel = composeSimpleEntryCondition(SCHEMA, {
      fieldKey: 'tags',
      operator: 'CONTAINS_ANY',
      value,
    });

    expect(cel).toContain('("b" in form.tags || "a\\" in b" in form.tags)');
    expect(parseSimpleEntryCondition(SCHEMA, cel ?? '')).toEqual({
      fieldKey: 'tags',
      operator: 'CONTAINS_ANY',
      value,
    });
    expect(
      composeSimpleEntryCondition(SCHEMA, {
        fieldKey: 'tags',
        operator: 'CONTAINS_ANY',
        value: '[]',
      }),
    ).toBeUndefined();
  });

  it.each([
    ['unit', 'EQUALS', 'u1'],
    ['unit', 'NOT_EQUALS', 'u1'],
    ['unit', 'CONTAINS_ANY', '["u2","u1"]'],
    ['unit', 'CONTAINS_ANY', '["u1"]'],
    ['unit-2', 'EQUALS', 'u1'],
    ['unit-2', 'CONTAINS_ANY', '["u1","u2"]'],
  ] as const)('round-trips an org unit row: %s %s %s', (fieldKey, operator, value) => {
    const cel = composeSimpleEntryCondition(SCHEMA, {
      fieldKey,
      operator,
      value,
    });

    expect(cel).toBeDefined();
    expect(parseSimpleEntryCondition(SCHEMA, cel ?? '')).toEqual({
      fieldKey,
      operator,
      value,
    });
  });

  it('leaves a hand-written org unit expression alone', () => {
    expect(
      parseSimpleEntryCondition(SCHEMA, 'form.unit in ["u1", "u2"]'),
    ).toBeNull();
    expect(
      parseSimpleEntryCondition(SCHEMA, 'form.unit == "u1" || form.days > 3'),
    ).toBeNull();
  });

  it('is incomplete without a value, and rejects a hand-written expression', () => {
    expect(
      composeSimpleEntryCondition(SCHEMA, {
        fieldKey: 'days',
        operator: 'GREATER_THAN',
      }),
    ).toBeUndefined();
    expect(
      parseSimpleEntryCondition(SCHEMA, 'form.days > 3 || form.days < 0'),
    ).toBeNull();
    expect(parseSimpleEntryCondition(null, 'form.days > 3')).toBeNull();
  });
});
