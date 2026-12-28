import type {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type { WorkflowEdgeData } from '@rytass/bpm-core-shared/workflow';
import {
  readConditionLabel,
  writeConditionValueList,
} from '@rytass/bpm-core-shared/workflow-graph';
import { readConditionLineLabel } from './condition-line-label';

const TAGS = {
  fieldKey: 'tags',
  label: '標籤',
  options: [
    { label: '急件', value: 'A' },
    { label: '機密', value: 'B' },
    { label: '一般', value: 'C' },
    { label: '印刷、裝訂', value: 'D' },
  ],
  required: false,
  type: 'checkbox',
} satisfies FormFieldDefinition;

function schemaOf(field: FormFieldDefinition): FormDefinitionSchema {
  return { fields: [field], schemaVersion: 1 };
}

/** An edge as the designer stores it. */
function edgeData(
  values: readonly string[],
  field: FormFieldDefinition = TAGS,
): WorkflowEdgeData {
  const conditionValue = writeConditionValueList(values);

  return {
    conditionFieldKey: field.fieldKey,
    conditionOperator: 'CONTAINS_ANY',
    conditionValue,
    label: readConditionLabel(field, 'CONTAINS_ANY', conditionValue),
  };
}

describe('readConditionLineLabel', () => {
  it.each([
    [['A'], '標籤 包含任一個 急件'],
    [['A', 'B'], '標籤 包含任一個 急件、機密'],
    [['A', 'B', 'C'], '標籤 包含任一個 急件、機密 等 3 個'],
    [['D', 'A', 'B', 'C'], '標籤 包含任一個 印刷、裝訂、急件 等 4 個'],
  ])('%j reads %s', (values, expected) => {
    expect(readConditionLineLabel(edgeData(values), schemaOf(TAGS))).toBe(
      expected,
    );
  });

  it('leaves the stored edge as it is', () => {
    const data = edgeData(['A', 'B', 'C']);
    const before = JSON.stringify(data);

    readConditionLineLabel(data, schemaOf(TAGS));

    expect(JSON.stringify(data)).toBe(before);
  });

  it('works from the text alone before the form is loaded', () => {
    expect(readConditionLineLabel(edgeData(['A', 'B', 'C']), null)).toBe(
      '標籤 包含任一個 急件、機密 等 3 個',
    );
  });

  it('keeps the names stored on the label when an option was renamed', () => {
    const renamed: FormFieldDefinition = {
      ...TAGS,
      options: [{ label: '特急件', value: 'A' }],
    };

    expect(
      readConditionLineLabel(edgeData(['A', 'B', 'C']), schemaOf(renamed)),
    ).toBe('標籤 包含任一個 急件、機密 等 3 個');
  });

  it('does not count a separator in the field name as a value', () => {
    const field: FormFieldDefinition = { ...TAGS, label: '標籤、類別' };

    expect(
      readConditionLineLabel(edgeData(['A', 'B', 'C'], field), schemaOf(field)),
    ).toBe('標籤、類別 包含任一個 急件、機密 等 3 個');
  });

  it('returns the label whole when its values cannot be told apart', () => {
    const data = edgeData(['D', 'A', 'B']);

    expect(readConditionLineLabel(data, null)).toBe(data.label);
    expect(
      readConditionLineLabel({ ...data, label: '特殊件' }, schemaOf(TAGS)),
    ).toBe('特殊件');
  });

  it('leaves other conditions and unlabelled edges alone', () => {
    expect(
      readConditionLineLabel(
        {
          conditionFieldKey: 'name',
          conditionOperator: 'EQUALS',
          conditionValue: '甲、乙、丙',
          label: '名稱 等於 甲、乙、丙',
        },
        null,
      ),
    ).toBe('名稱 等於 甲、乙、丙');
    expect(readConditionLineLabel({}, null)).toBeUndefined();
  });
});
