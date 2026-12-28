import type {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  readCaseTitleOmittableFieldKeys,
  readCaseTitleValues,
} from './case-title-values';

const schema: FormDefinitionSchema = {
  fields: [
    { fieldKey: 'kind', label: '類別', required: false, type: 'text' },
    {
      fieldKey: 'place',
      label: '地點',
      required: false,
      type: 'text',
      visibleWhen: 'form.kind == "A"',
    },
  ],
  schemaVersion: 1,
};
const layout: FormUiSchema = { layout: [], schemaVersion: 1 };

describe('readCaseTitleValues', () => {
  it('leaves out a field the form does not show now', () => {
    const uiSchema = { ...layout, caseTitleFieldKeys: ['kind', 'place'] };

    expect(
      readCaseTitleValues({ kind: 'B', place: '台北' }, schema, uiSchema),
    ).toEqual({ kind: 'B' });
    expect(
      readCaseTitleValues({ kind: 'A', place: '台北' }, schema, uiSchema),
    ).toEqual({ kind: 'A', place: '台北' });
  });

  it('changes nothing for a form without title fields', () => {
    const values = { kind: 'B', place: '台北' };

    expect(readCaseTitleValues(values, schema, layout)).toBe(values);
  });
});

describe('readCaseTitleOmittableFieldKeys', () => {
  it('lists hidden fields and the ones an approver fills in', () => {
    const definition = {
      edges: [],
      nodes: [
        {
          data: { fieldAccess: [{ fieldKey: 'kind', fill: 'REQUIRED' }] },
          type: 'userTask',
        },
      ],
    } as unknown as Parameters<typeof readCaseTitleOmittableFieldKeys>[2];

    expect(
      readCaseTitleOmittableFieldKeys({ kind: 'B' }, schema, definition),
    ).toEqual(['kind', 'place']);
    expect(
      readCaseTitleOmittableFieldKeys({ kind: 'A' }, schema, definition),
    ).toEqual(['kind']);
  });
});
