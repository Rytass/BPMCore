import type { FormFieldDefinition } from '@rytass/bpm-core-shared/form';
import { canonicalizeFormData } from './form-data-canonicalizer';

const FIELDS: readonly FormFieldDefinition[] = [
  {
    fieldKey: 'note',
    label: '說明',
    required: false,
    text: '請先閱讀',
    type: 'static_text',
  },
  { fieldKey: 'unit', label: '組織', required: false, type: 'org_unit' },
];

describe('canonicalizeFormData', () => {
  it('drops a value sent for a static text and spells org unit ids one way', () => {
    expect(
      canonicalizeFormData(FIELDS, {
        note: 'x',
        other: 1,
        unit: 'A3BB189E-8BF9-4888-9912-ACE4E6543002',
      }),
    ).toEqual({ other: 1, unit: 'a3bb189e-8bf9-4888-9912-ace4e6543002' });
  });
});
