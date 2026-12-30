import { isCaseTitlePartField, readFormDataCaseTitle } from './case-title';
import { readFormFieldFillIssues } from './field-access-lint';
import type { FormFieldDefinition, StaticTextFieldDefinition } from './form';
import {
  applyFormCommand,
  type FormCommand,
  type FormDesignerState,
} from './form-command';
import { isFilterableFieldType } from './form-filter';
import {
  isFormFieldCompatibleWithWebhookParameter,
  readConditionOperatorIds,
} from './workflow-graph';

const NOTE: StaticTextFieldDefinition = {
  fieldKey: 'note',
  label: '填寫說明',
  required: false,
  text: '請先閱讀 https://example.com/guide',
  type: 'static_text',
};
const NAME: FormFieldDefinition = {
  fieldKey: 'name',
  label: '姓名',
  required: false,
  type: 'text',
};
const STATE: FormDesignerState = {
  schema: { fields: [NOTE, NAME], schemaVersion: 1 },
  uiSchema: {
    layout: [
      { fieldKey: 'note', width: 'FULL' },
      { fieldKey: 'name', width: 'HALF' },
    ],
    schemaVersion: 1,
  },
};

const readError = (command: FormCommand): string | null =>
  applyFormCommand(STATE, command).error;

describe('static_text field', () => {
  it('offers nothing that needs a value', () => {
    expect(readConditionOperatorIds(NOTE)).toEqual([]);
    expect(isFormFieldCompatibleWithWebhookParameter(NOTE, 'json')).toBe(false);
    expect(isFormFieldCompatibleWithWebhookParameter(NOTE, 'string')).toBe(
      false,
    );
    expect(isFilterableFieldType('static_text', 'top-level')).toBe(false);
    expect(isCaseTitlePartField(NOTE)).toBe(false);
  });

  it('is passed over when a case is titled after its first field', () => {
    expect(
      readFormDataCaseTitle({
        fallbackTitle: '未命名',
        formData: { name: '王小明', note: 'x' },
        schema: STATE.schema,
        uiSchema: STATE.uiSchema,
      }),
    ).toBe('姓名：王小明');
  });

  it('cannot be filled in by an approver', () => {
    expect(readFormFieldFillIssues(NOTE).map(({ code }) => code)).toEqual([
      'approverFilledFieldStaticText',
    ]);
    expect(readFormFieldFillIssues(NAME)).toEqual([]);
  });

  it('is added full width with its text', () => {
    const { error, state } = applyFormCommand(STATE, {
      fieldType: 'static_text',
      key: 'tip',
      label: '提醒',
      props: { text: '第一行\n第二行' },
      type: 'addField',
    });

    expect(error).toBeNull();
    expect(state.schema.fields[2]).toEqual({
      fieldKey: 'tip',
      label: '提醒',
      required: false,
      text: '第一行\n第二行',
      type: 'static_text',
    });
    expect(state.uiSchema.layout[2]).toEqual({
      fieldKey: 'tip',
      width: 'FULL',
    });
  });

  it.each<[string, FormCommand]>([
    ['no text', { fieldType: 'static_text', label: '提醒', type: 'addField' }],
    [
      'required',
      {
        fieldType: 'static_text',
        label: '提醒',
        props: { text: 'x' },
        required: true,
        type: 'addField',
      },
    ],
    [
      'text over the limit',
      {
        key: 'note',
        patch: { props: { text: 'x'.repeat(2001) } },
        type: 'updateField',
      },
    ],
    [
      'cleared text',
      { key: 'note', patch: { props: { text: null } }, type: 'updateField' },
    ],
    [
      'made required',
      { key: 'note', patch: { required: true }, type: 'updateField' },
    ],
    [
      'a placeholder',
      { key: 'note', patch: { placeholder: 'x' }, type: 'updateField' },
    ],
    [
      'text on another type',
      { key: 'name', patch: { props: { text: 'x' } }, type: 'updateField' },
    ],
    [
      'read by a condition',
      {
        condition: { fieldKey: 'note', operator: 'equals', value: 'x' },
        key: 'name',
        type: 'setFieldVisibilityCondition',
      },
    ],
  ])('refuses %s', (_name, command) => {
    expect(readError(command)).not.toBeNull();
  });

  it('may itself be shown on a condition, and be renamed', () => {
    expect(
      readError({
        condition: { fieldKey: 'name', operator: 'equals', value: 'x' },
        key: 'note',
        type: 'setFieldVisibilityCondition',
      }),
    ).toBeNull();
    expect(
      readError({ key: 'note', patch: { label: '說明' }, type: 'updateField' }),
    ).toBeNull();
  });
});
