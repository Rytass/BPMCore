import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type { WorkflowEdgeData } from '@rytass/bpm-core-shared/workflow';
import {
  readConditionField,
  readConditionOperatorLabel,
  readConditionValueLabel,
  readConditionValueList,
} from '@rytass/bpm-core-shared/workflow-graph';

const MAX_LISTED_VALUES = 2;
const VALUE_SEPARATOR = '、';

/**
 * An edge's label as a flow diagram draws it. A condition that lists many
 * values keeps the first two and counts the rest (`標籤 包含任一個 急件、機密 等
 * 5 個`), so the text does not cover the lines beside it. The stored label is
 * left as it is; show that one where there is room for the whole list.
 *
 * A label whose values cannot be told apart is returned whole.
 */
export function readConditionLineLabel(
  data: WorkflowEdgeData,
  formSchema: FormDefinitionSchema | null,
): string | undefined {
  const { label } = data;
  const values =
    data.conditionOperator === 'CONTAINS_ANY'
      ? readConditionValueList(data.conditionValue)
      : [];

  if (!label || values.length <= MAX_LISTED_VALUES) {
    return label;
  }

  const field = readConditionField(formSchema, data.conditionFieldKey ?? null);
  const opening = field
    ? `${field.label} ${readConditionOperatorLabel('CONTAINS_ANY', field)} `
    : '';
  const prefix = label.startsWith(opening) ? opening : '';
  const list = label.slice(prefix.length);
  // An option's own name may contain the separator, so the names the form
  // gives win over splitting the text.
  const optionNames = field
    ? values.map((value) => readConditionValueLabel(field, value))
    : [];
  const names =
    optionNames.join(VALUE_SEPARATOR) === list
      ? optionNames
      : list.split(VALUE_SEPARATOR);

  return names.length === values.length
    ? `${prefix}${names.slice(0, MAX_LISTED_VALUES).join(VALUE_SEPARATOR)} 等 ${values.length} 個`
    : label;
}
