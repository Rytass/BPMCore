import {
  act,
  type ChangeEvent,
  type ReactElement,
  type ReactNode,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import type {
  FormDataSourceOptionFieldDefinition,
  FormDataSourceValueSnapshots,
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  previewFormFieldOptions,
  validateFormRendererValues,
  type FormDataSourceOptionsResultRecord,
  type FormRendererValues,
} from '@rytass/bpm-core-client/form';
import { FormRenderer, type FormRendererTableAccess } from './FormRendererView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { BASE: 'BASE', TIGHT: 'TIGHT' },
  FormFieldLayout: {
    HORIZONTAL: 'HORIZONTAL',
    STRETCH: 'STRETCH',
    VERTICAL: 'VERTICAL',
  },
}));

jest.mock('@mezzanine-ui/react', () => {
  function MockFormField(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return (
      <div
        data-mock-form-field={String(props.name ?? '')}
        data-mock-form-field-density={String(props.density ?? '')}
        data-mock-form-field-layout={String(props.layout ?? '')}
      >
        <span>{String(props.label ?? '')}</span>
        {props.children as ReactNode}
        {props.hintText ? (
          <span data-mock-form-field-hint="">{String(props.hintText)}</span>
        ) : null}
      </div>
    );
  }

  function MockTypography(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return <span>{props.children as ReactNode}</span>;
  }

  function MockButton(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <button
        data-mock-button={String(props.children ?? '')}
        disabled={props.disabled === true}
        onClick={props.onClick as never}
        type="button"
      >
        {props.children as ReactNode}
      </button>
    );
  }

  function MockOptionControl(
    props: Readonly<Record<string, unknown>>,
    controlName: string,
  ): ReactElement {
    const options = readMockOptions(props.options);
    const onSearch =
      typeof props.onSearch === 'function'
        ? (props.onSearch as (value: string) => void)
        : undefined;

    return (
      <div
        data-mock-control={controlName}
        data-mock-disabled={String(props.disabled === true)}
        data-mock-placeholder={
          typeof props.placeholder === 'string' ? props.placeholder : undefined
        }
      >
        <input
          data-mock-search={controlName}
          onChange={(event): void => onSearch?.(event.target.value)}
        />
        {options.map((option) => (
          <span key={option.id}>{option.name}</span>
        ))}
      </div>
    );
  }

  function MockRadioGroup(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    const options = readMockOptions(props.options);
    const onChange =
      typeof props.onChange === 'function'
        ? (props.onChange as (event: ChangeEvent<HTMLInputElement>) => void)
        : undefined;

    return (
      <div
        data-mock-control="RadioGroup"
        data-mock-disabled={String(props.disabled === true)}
      >
        {options.map((option) => (
          <label key={option.id}>
            <input
              name={String(props.name ?? '')}
              onChange={(event): void => onChange?.(event)}
              type="radio"
              value={option.id}
            />
            {option.name}
          </label>
        ))}
      </div>
    );
  }

  function MockCheckboxGroup(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    const options = readMockOptions(props.options);
    const onChange =
      typeof props.onChange === 'function'
        ? (props.onChange as (
            event: ChangeEvent<HTMLInputElement> & {
              readonly target: HTMLInputElement & { readonly values: string[] };
            },
          ) => void)
        : undefined;

    return (
      <div
        data-mock-control="CheckboxGroup"
        data-mock-disabled={String(props.disabled === true)}
      >
        {options.map((option) => (
          <label key={option.id}>
            <input
              name={String(props.name ?? '')}
              onChange={(event): void => {
                const nextEvent = event as ChangeEvent<HTMLInputElement> & {
                  target: HTMLInputElement & { values: string[] };
                };
                nextEvent.target.values = [option.id];
                onChange?.(nextEvent);
              }}
              type="checkbox"
              value={option.id}
            />
            {option.name}
          </label>
        ))}
      </div>
    );
  }

  function MockBasicControl(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return <div>{props.children as ReactNode}</div>;
  }

  function MockInput(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <input
        data-mock-input=""
        onChange={props.onChange as never}
        placeholder={
          typeof props.placeholder === 'string' ? props.placeholder : undefined
        }
        readOnly={props.readonly === true}
        value={String(props.value ?? '')}
      />
    );
  }

  function MockTextarea(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return (
      <textarea
        data-mock-textarea=""
        onChange={props.onChange as never}
        readOnly={props.readOnly === true}
        rows={typeof props.rows === 'number' ? props.rows : undefined}
        value={String(props.value ?? '')}
      />
    );
  }

  function MockTable(props: Readonly<Record<string, unknown>>): ReactElement {
    const columns = Array.isArray(props.columns) ? props.columns : [];
    const rows = Array.isArray(props.dataSource) ? props.dataSource : [];
    const actions = props.actions as
      | {
          readonly fixed?: unknown;
          readonly render: (row: unknown) => readonly unknown[];
        }
      | undefined;
    const rowSelection = props.rowSelection as
      | {
          readonly mode: string;
          readonly onChange: (key: string, row: unknown) => void;
          readonly selectedRowKey: string | undefined;
        }
      | undefined;
    const scroll = props.scroll as { readonly y?: unknown } | undefined;

    return (
      <div
        data-mock-table=""
        data-mock-table-actions-fixed={String(actions?.fixed ?? '')}
        data-mock-table-scroll-y={String(scroll?.y ?? '')}
        data-mock-table-column-min-widths={columns
          .map((column) =>
            String((column as { readonly minWidth?: unknown }).minWidth ?? ''),
          )
          .join(',')}
      >
        {rows.map((row, rowIndex): ReactElement => (
          <div
            data-mock-table-row={String(rowIndex)}
            // Mezzanine puts the row key on each row element as well.
            data-row-key={String(
              (row as { readonly key?: unknown }).key ?? rowIndex,
            )}
            // The row's own key, the way Mezzanine's Table uses it: the
            // ephemeral row id is what keeps per-row state (from P3, each
            // cell's DataSource state) attached to the right row.
            key={String((row as { readonly key?: unknown }).key ?? rowIndex)}
          >
            {rowSelection ? (
              <input
                checked={
                  rowSelection.selectedRowKey ===
                  String((row as { readonly key?: unknown }).key)
                }
                data-mock-table-select={String(rowIndex)}
                onChange={(): void =>
                  rowSelection.onChange(
                    String((row as { readonly key?: unknown }).key),
                    row,
                  )
                }
                type={rowSelection.mode}
              />
            ) : null}
            {columns.map((column, columnIndex): ReactElement => {
              const entry = column as {
                readonly key: string;
                readonly render?: (row: unknown) => ReactNode;
              };

              return (
                <span data-mock-table-cell={entry.key} key={columnIndex}>
                  {entry.render ? entry.render(row) : null}
                </span>
              );
            })}
            {(actions?.render(row) ?? []).map(
              (action, actionIndex): ReactElement => {
                const entry = action as {
                  readonly disabled?: () => boolean;
                  readonly name: string;
                  readonly onClick: () => void;
                };

                return (
                  <button
                    data-mock-table-action={entry.name}
                    disabled={entry.disabled?.() === true}
                    key={actionIndex}
                    onClick={entry.onClick}
                    type="button"
                  >
                    {entry.name}
                  </button>
                );
              },
            )}
          </div>
        ))}
      </div>
    );
  }

  return {
    AutoComplete: (props: Readonly<Record<string, unknown>>): ReactElement =>
      MockOptionControl(props, 'AutoComplete'),
    Button: MockButton,
    CheckboxGroup: MockCheckboxGroup,
    DatePicker: MockBasicControl,
    DateTimePicker: MockBasicControl,
    FormField: MockFormField,
    Input: MockInput,
    RadioGroup: MockRadioGroup,
    Select: (props: Readonly<Record<string, unknown>>): ReactElement =>
      MockOptionControl(props, 'Select'),
    Table: MockTable,
    Textarea: MockTextarea,
    Toggle: MockBasicControl,
    Typography: MockTypography,
    Upload: MockBasicControl,
  };
});

jest.mock(
  '@rytass/bpm-core-client/form',
  (): typeof import('@rytass/bpm-core-client/form') => {
    const actual = jest.requireActual(
      '@rytass/bpm-core-client/form',
    ) as typeof import('@rytass/bpm-core-client/form');

    return {
      ...actual,
      previewFormFieldOptions: jest.fn(),
    };
  },
);

// The picker itself is covered by member-field.spec.tsx; here only the wiring
// from a `member` field definition to its props is under test.
jest.mock('./member-field', () => ({
  MemberFieldControl: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div
      data-mock-member-field={String(props.name)}
      data-mock-member-multiple={String(props.multiple)}
      data-mock-member-readonly={String(props.readonly)}
      data-mock-member-value={JSON.stringify(props.value ?? null)}
    >
      <button
        data-mock-member-pick=""
        onClick={(): void =>
          (props.onChange as (value: unknown) => void)(
            props.multiple ? ['m1', 'm2'] : 'm1',
          )
        }
        type="button"
      />
    </div>
  ),
}));

// Same split for `org_unit`: the picker is covered by org-unit-field.spec.tsx.
jest.mock('./org-unit-field', () => ({
  OrgUnitFieldControl: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div
      data-mock-org-unit-field={String(props.name)}
      data-mock-org-unit-placeholder={String(props.placeholder)}
      data-mock-org-unit-readonly={String(props.readonly)}
      data-mock-org-unit-value={JSON.stringify(props.value ?? null)}
    >
      <button
        data-mock-org-unit-pick=""
        onClick={(): void =>
          (props.onChange as (value: unknown) => void)('unit-1')
        }
        type="button"
      />
    </div>
  ),
}));

const previewOptionsMock = previewFormFieldOptions as jest.MockedFunction<
  typeof previewFormFieldOptions
>;

interface MockOption {
  readonly id: string;
  readonly name: string;
}

function readMockOptions(value: unknown): readonly MockOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((option): readonly MockOption[] => {
    if (
      typeof option === 'object' &&
      option !== null &&
      'id' in option &&
      'name' in option &&
      typeof option.id === 'string' &&
      typeof option.name === 'string'
    ) {
      return [{ id: option.id, name: option.name }];
    }

    if (
      typeof option === 'object' &&
      option !== null &&
      'label' in option &&
      'value' in option &&
      typeof option.label === 'string' &&
      typeof option.value === 'string'
    ) {
      return [{ id: option.value, name: option.label }];
    }

    return [];
  });
}

describe('FormRenderer DataSource controls', () => {
  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('renders Select, AutoComplete, Radio, and Checkbox as dynamic controls', async (): Promise<void> => {
    previewOptionsMock.mockImplementation(
      async (input): Promise<FormDataSourceOptionsResultRecord> => ({
        dataSourceKey: 'demo.options',
        dataSourceVersion: 1,
        nextCursor: null,
        options: [
          { label: `${input.fieldKey} A`, value: 'A' },
          { label: `${input.fieldKey} B`, value: 'B' },
        ],
        waitingForFieldKeys: [],
      }),
    );

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const values: FormRendererValues[] = [];

    try {
      act((): void => {
        root.render(
          <FormRenderer
            dataSourceContext={{ kind: 'preview' }}
            onChange={(nextValues): void => values.push(nextValues)}
            schema={createControlSchema()}
            uiSchema={createUiSchema()}
          />,
        );
      });

      await waitForCondition(
        (): boolean =>
          previewOptionsMock.mock.calls.length === 3 &&
          container.textContent?.includes('radio A') === true &&
          container.textContent?.includes('checkbox A') === true,
      );

      expect(
        container.querySelector('[data-form-field-key="select"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-form-field-key="autocomplete"]'),
      ).not.toBeNull();
      expect(
        container.querySelector(
          '[data-form-field-key="radio"] input[type="radio"]',
        ),
      ).not.toBeNull();
      expect(
        container.querySelector(
          '[data-form-field-key="checkbox"] input[type="checkbox"]',
        ),
      ).not.toBeNull();
      expect(container.textContent).toContain('radio A');
      expect(container.textContent).toContain('checkbox A');

      const radio = container.querySelector(
        '[data-form-field-key="radio"] input[type="radio"]',
      ) as HTMLInputElement | null;
      expect(radio).not.toBeNull();

      act((): void => {
        if (radio) {
          radio.click();
        }
      });

      expect(values.at(-1)?.radio).toBe('A');

      const checkbox = container.querySelector(
        '[data-form-field-key="checkbox"] input[type="checkbox"]',
      ) as HTMLInputElement | null;
      expect(checkbox).not.toBeNull();

      act((): void => {
        if (checkbox) {
          checkbox.click();
        }
      });

      expect(values.at(-1)?.checkbox).toEqual(['A']);
    } finally {
      await act(async (): Promise<void> => {
        root.unmount();
      });
      container.remove();
    }
  });

  // AutoComplete is the one control that must stay editable while the host says
  // a dependency is missing: it has no pre-query gate, so by the time the answer
  // arrives the filler has already typed, and disabling it would strand that
  // text. Every other control blocks up front.
  it('disables every control but AutoComplete while a dependency is missing', async (): Promise<void> => {
    previewOptionsMock.mockImplementation(
      async (): Promise<FormDataSourceOptionsResultRecord> => ({
        dataSourceKey: 'demo.options',
        dataSourceVersion: 1,
        nextCursor: null,
        options: [],
        waitingForFieldKeys: ['plant'],
      }),
    );

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    try {
      act((): void => {
        root.render(
          <FormRenderer
            dataSourceContext={{ kind: 'preview' }}
            schema={createControlSchema()}
            uiSchema={createUiSchema()}
          />,
        );
      });

      await waitForCondition(
        (): boolean =>
          container.textContent?.includes('請先填寫相依欄位。') === true,
      );

      // AutoComplete only learns a dependency is missing from the answer to a
      // search, so it has to be typed into before its wait state exists at all.
      const search = container.querySelector(
        '[data-form-field-key="autocomplete"] [data-mock-search]',
      ) as HTMLInputElement | null;
      expect(search).not.toBeNull();

      act((): void => {
        if (search) {
          // React tracks the input's value internally, so assigning `.value`
          // directly is invisible to it; the native setter is what makes the
          // synthetic change event fire.
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value',
          )?.set?.call(search, 'TW');
          search.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });

      // Wait for the answer to be applied, not merely requested: the wait state
      // only exists once `waitingForFieldKeys` has come back.
      await waitForCondition(
        (): boolean =>
          container
            .querySelector('[data-form-field-key="autocomplete"]')
            ?.textContent?.includes('請先填寫相依欄位。') === true,
      );

      const readDisabled = (fieldKey: string): string | null =>
        container
          .querySelector(
            `[data-form-field-key="${fieldKey}"] [data-mock-disabled]`,
          )
          ?.getAttribute('data-mock-disabled') ?? null;

      expect(readDisabled('autocomplete')).toBe('false');
      expect(readDisabled('select')).toBe('true');
      expect(readDisabled('radio')).toBe('true');
      expect(readDisabled('checkbox')).toBe('true');
    } finally {
      act((): void => {
        root.unmount();
      });
      container.remove();
    }
  });
});

describe('FormRenderer table field', () => {
  it('starts with minRows rows seeded from the column defaults', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTableSchema({ minRows: 2 }),
    });

    try {
      expect(readRowCount(harness.container)).toBe(2);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('adds and removes rows within the configured bounds', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTableSchema({ maxRows: 2, minRows: 1 }),
    });

    try {
      expect(readRowCount(harness.container)).toBe(1);
      expect(readTableAction(harness.container, '刪除此列', 0)?.disabled).toBe(
        true,
      );

      clickRendererButton(harness.container, '新增一列');
      expect(readRowCount(harness.container)).toBe(2);
      expect(readAddRowButton(harness.container)?.disabled).toBe(true);
      expect(readTableAction(harness.container, '刪除此列', 0)?.disabled).toBe(
        false,
      );

      clickTableAction(harness.container, '刪除此列', 0);
      expect(readRowCount(harness.container)).toBe(1);
      expect(readAddRowButton(harness.container)?.disabled).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('writes a cell edit into its own row only', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTableSchema({ minRows: 2 }),
    });

    try {
      typeIntoCell(harness.container, 'name', 1, 'Bolt');

      expect(harness.readValues().items).toEqual([
        { inStock: false },
        { inStock: false, name: 'Bolt' },
      ]);
    } finally {
      await unmountRenderer(harness);
    }
  });

  // The seeded `inStock: false` surviving both edits is what proves the initial
  // rows came from the column defaults rather than being empty records.
  it('keeps a cleared text cell as an empty string beside its seeded siblings', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTableSchema({ minRows: 1 }),
    });

    try {
      typeIntoCell(harness.container, 'name', 0, 'Bolt');
      expect(harness.readValues().items).toEqual([
        { inStock: false, name: 'Bolt' },
      ]);

      typeIntoCell(harness.container, 'name', 0, '');
      expect(harness.readValues().items).toEqual([
        { inStock: false, name: '' },
      ]);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('addresses a cell error by its instance path', async (): Promise<void> => {
    const harness = await mountRenderer({
      errors: { 'items[1].name': '品項為必填欄位。' },
      schema: createTableSchema({ minRows: 2 }),
    });

    try {
      expect(
        harness.container.querySelector(
          '[data-form-field-key="items[1].name"]',
        ),
      ).not.toBeNull();
      expect(harness.container.textContent).toContain('品項為必填欄位。');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps the single-column cap off the table, floors each column and pins the row actions', async (): Promise<void> => {
    const tableSchema = createTableSchema({ minRows: 1 });
    const harness = await mountRenderer({
      maxWidth: 480,
      schema: {
        ...tableSchema,
        fields: [
          ...tableSchema.fields,
          { fieldKey: 'purpose', label: '事由', required: false, type: 'text' },
        ],
      },
      singleColumn: true,
    });

    try {
      // Capping a table at the single-column reading width shrinks every column
      // until each cell's control overflows its own cell and covers the next
      // column's select chevron (docs/17 P4).
      expect(readFieldWrapper(harness.container, 'items')?.style.maxWidth).toBe(
        '',
      );
      expect(
        readFieldWrapper(harness.container, 'purpose')?.style.maxWidth,
      ).toBe('480px');
      // Each column keeps a 160px floor, so a wide table scrolls inside the
      // Table's own scroller instead of squeezing its columns, and the row
      // actions stay pinned to the end of it.
      const table =
        harness.container.querySelector<HTMLElement>('[data-mock-table]');

      expect(table?.dataset.mockTableColumnMinWidths).toBe('160,160');
      expect(table?.dataset.mockTableActionsFixed).toBe('end');
      // No scroller of our own around it: a pinned column only sticks to the
      // scroller the Table itself owns.
      expect(table?.parentElement?.style.overflowX).toBe('');
      // Every other FormField layout caps its input area at 640px; a stretch
      // field without a density lets a FULL table use the whole row.
      const tableFormField = harness.container.querySelector<HTMLElement>(
        '[data-mock-form-field="items"]',
      );
      const textFormField = harness.container.querySelector<HTMLElement>(
        '[data-mock-form-field="purpose"]',
      );

      expect(tableFormField?.dataset.mockFormFieldLayout).toBe('STRETCH');
      expect(tableFormField?.dataset.mockFormFieldDensity).toBe('BASE');
      expect(textFormField?.dataset.mockFormFieldLayout).toBe('HORIZONTAL');
      expect(textFormField?.dataset.mockFormFieldDensity).toBe('TIGHT');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('hides row actions and the add button in readonly mode', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createTableSchema({ minRows: 1 }),
    });

    try {
      expect(readRowCount(harness.container)).toBe(1);
      expect(readAddRowButton(harness.container)).toBeNull();
      expect(readTableAction(harness.container, '刪除此列', 0)).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer field help', () => {
  it('shows the field description while filling in, not while reading', async (): Promise<void> => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          description: '請填含稅金額',
          fieldKey: 'amount',
          label: '金額',
          required: false,
          type: 'text',
        },
      ],
      schemaVersion: 1,
    };
    const readHelp = (container: HTMLElement): string | undefined =>
      container.querySelector('[data-mock-form-field-hint]')?.textContent ??
      undefined;
    const filling = await mountRenderer({ schema });
    const reading = await mountRenderer({ readonly: true, schema });

    try {
      expect(readHelp(filling.container)).toBe('請填含稅金額');
      expect(readHelp(reading.container)).toBeUndefined();
    } finally {
      await unmountRenderer(filling);
      await unmountRenderer(reading);
    }
  });
});

describe('FormRenderer label layout', () => {
  const fields: FormDefinitionSchema['fields'] = [
    { fieldKey: 'vendor', label: '廠商', required: false, type: 'text' },
    { fieldKey: 'amount', label: '金額', required: false, type: 'text' },
    { fieldKey: 'purpose', label: '事由', required: false, type: 'text' },
  ];
  const readLayout = (container: HTMLElement, fieldKey: string): string =>
    container.querySelector<HTMLElement>(`[data-mock-form-field="${fieldKey}"]`)
      ?.dataset.mockFormFieldLayout ?? '';

  it('puts every label above its input once a row holds a partial-width field', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: { fields, schemaVersion: 1 },
      uiSchema: {
        layout: [
          { fieldKey: 'vendor', width: 'HALF' },
          { fieldKey: 'amount', width: 'HALF' },
          { fieldKey: 'purpose', width: 'FULL' },
        ],
        schemaVersion: 1,
      },
    });

    try {
      expect(readLayout(harness.container, 'vendor')).toBe('VERTICAL');
      expect(readLayout(harness.container, 'purpose')).toBe('VERTICAL');
      // The full row ends at the same edge as the half-width row above it.
      expect(
        readFieldWrapper(harness.container, 'purpose')?.style.getPropertyValue(
          '--mzn-spacing-size-container-wide',
        ),
      ).toBe('none');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps labels beside their inputs when every field is a full row', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: { fields, schemaVersion: 1 },
    });

    try {
      expect(readLayout(harness.container, 'purpose')).toBe('HORIZONTAL');
      expect(
        readFieldWrapper(harness.container, 'purpose')?.style.getPropertyValue(
          '--mzn-spacing-size-container-wide',
        ),
      ).toBe('');
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer table access (column-mode fill)', () => {
  function createTextTableSchema(): FormDefinitionSchema {
    return {
      fields: [
        {
          columns: [
            { fieldKey: 'name', label: '品項', required: false, type: 'text' },
            { fieldKey: 'note', label: '備註', required: false, type: 'text' },
          ],
          fieldKey: 'items',
          label: '請購明細',
          minRows: 1,
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };
  }

  function readCellInput(
    container: HTMLElement,
    columnKey: string,
  ): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>(
      `[data-mock-table-row="0"] [data-mock-table-cell="${columnKey}"] input`,
    );

    if (!input) {
      throw new Error(`Cell ${columnKey} of row 0 was not rendered.`);
    }

    return input;
  }

  it('opens only the granted columns for editing', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTextTableSchema(),
      tableAccess: {
        items: { editableColumns: ['name'], lockRows: true },
      },
    });

    try {
      expect(readCellInput(harness.container, 'name').readOnly).toBe(false);
      expect(readCellInput(harness.container, 'note').readOnly).toBe(true);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('hides row actions and the add button when rows are locked', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTextTableSchema(),
      tableAccess: {
        items: { editableColumns: ['name', 'note'], lockRows: true },
      },
    });

    try {
      expect(readRowCount(harness.container)).toBe(1);
      expect(readAddRowButton(harness.container)).toBeNull();
      expect(readTableAction(harness.container, '刪除此列', 0)).toBeNull();
      expect(readCellInput(harness.container, 'note').readOnly).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps row actions when rows are not locked', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTextTableSchema(),
      tableAccess: {
        items: { editableColumns: ['name'], lockRows: false },
      },
    });

    try {
      expect(readAddRowButton(harness.container)).not.toBeNull();
      expect(readCellInput(harness.container, 'note').readOnly).toBe(true);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('lets form-wide readonly win over table access', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createTextTableSchema(),
      tableAccess: {
        items: { editableColumns: ['name'], lockRows: false },
      },
    });

    try {
      expect(readCellInput(harness.container, 'name').readOnly).toBe(true);
      expect(readAddRowButton(harness.container)).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer ROW_FIELD table column', () => {
  function createRowFieldTableSchema(): FormDefinitionSchema {
    return {
      fields: [
        {
          columns: [
            { fieldKey: 'unit', label: '單位', required: false, type: 'text' },
            {
              dataSource: {
                bindings: [
                  {
                    from: { columnKey: 'unit', kind: 'ROW_FIELD' },
                    parameter: 'unit',
                  },
                ],
                key: 'demo.products',
                version: 1,
              },
              fieldKey: 'product',
              label: '品項',
              mode: 'single',
              required: false,
              type: 'select',
            },
          ],
          fieldKey: 'items',
          label: '明細',
          minRows: 1,
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    } as FormDefinitionSchema;
  }

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('queries each row with its own ROW_FIELD value', async (): Promise<void> => {
    previewOptionsMock.mockImplementation(
      async (input): Promise<FormDataSourceOptionsResultRecord> => {
        const unit = String(input.rowValues?.['unit'] ?? '');

        return {
          dataSourceKey: 'demo.products',
          dataSourceVersion: 1,
          nextCursor: null,
          options: [{ label: `${unit} 品項 P1`, value: 'P1' }],
          waitingForFieldKeys: [],
        };
      },
    );

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    try {
      await act(async (): Promise<void> => {
        root.render(
          <FormRenderer
            dataSourceContext={{ kind: 'preview' }}
            onChange={(): void => undefined}
            schema={createRowFieldTableSchema()}
            uiSchema={createUiSchema()}
            value={{
              items: [
                { product: 'P1', unit: 'BOX' },
                { product: 'P1', unit: 'KG' },
              ],
            }}
          />,
        );
      });

      await waitForCondition(
        (): boolean =>
          container.textContent?.includes('BOX 品項 P1') === true &&
          container.textContent?.includes('KG 品項 P1') === true,
      );

      const unitsQueried = previewOptionsMock.mock.calls.map(
        ([input]) => input.rowValues?.['unit'],
      );

      expect(unitsQueried).toEqual(expect.arrayContaining(['BOX', 'KG']));
    } finally {
      await act(async (): Promise<void> => {
        root.unmount();
      });
      container.remove();
    }
  });
});

describe('FormRenderer hidden fields', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'reason', label: '事由', required: true, type: 'text' },
      {
        fieldKey: 'sourceDocId',
        hidden: true,
        label: '來源單據',
        required: false,
        type: 'text',
      },
      {
        fieldKey: 'docVersion',
        hidden: true,
        label: '單據版本',
        required: false,
        type: 'number',
      },
    ],
    schemaVersion: 1,
  };
  const stored = { docVersion: 3, reason: 'old', sourceDocId: 'PO-1' };

  function typeIntoReason(container: HTMLElement, text: string): void {
    const input = container.querySelector(
      '[data-mock-form-field="reason"] input',
    ) as HTMLInputElement | null;

    if (!input) {
      throw new Error('The reason input was not rendered.');
    }

    act((): void => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set?.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it.each([
    ['fill-in', false],
    ['read-only', true],
  ])(
    'renders no hidden field in %s mode',
    async (_mode, readonly): Promise<void> => {
      const harness = await mountRenderer({
        readonly,
        schema,
        value: stored,
      });

      try {
        expect(
          harness.container.querySelector('[data-form-field-key="reason"]'),
        ).not.toBeNull();
        expect(
          harness.container.querySelector(
            '[data-form-field-key="sourceDocId"]',
          ),
        ).toBeNull();
        expect(
          harness.container.querySelector('[data-form-field-key="docVersion"]'),
        ).toBeNull();
        expect(harness.container.textContent).not.toContain('來源單據');
      } finally {
        await unmountRenderer(harness);
      }
    },
  );

  // A resubmit mounts the renderer on the stored form data; the hidden values
  // must come back out of the very next edit instead of being dropped.
  it('keeps hidden values in what an edit emits (fill-in and resubmit)', async (): Promise<void> => {
    const resubmit = await mountRenderer({ schema, value: stored });

    try {
      typeIntoReason(resubmit.container, 'new');

      expect(resubmit.readValues()).toEqual({
        docVersion: 3,
        reason: 'new',
        sourceDocId: 'PO-1',
      });
    } finally {
      await unmountRenderer(resubmit);
    }

    const fillIn = await mountRenderer({ schema });

    try {
      typeIntoReason(fillIn.container, 'first');

      expect(fillIn.readValues()).toMatchObject({ reason: 'first' });
      expect(Object.keys(fillIn.readValues())).toEqual(
        expect.arrayContaining(['sourceDocId', 'docVersion']),
      );
    } finally {
      await unmountRenderer(fillIn);
    }
  });
});

describe('FormRenderer field access', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
      {
        fieldKey: 'invoiceNo',
        label: '發票號碼',
        required: false,
        type: 'text',
      },
      {
        fieldKey: 'constructor',
        label: '原型鍵',
        required: false,
        type: 'text',
      },
      {
        columns: [
          { fieldKey: 'name', label: '品項', required: true, type: 'text' },
        ],
        fieldKey: 'items',
        label: '請購明細',
        minRows: 1,
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };

  function isReadOnly(container: HTMLElement, fieldKey: string): boolean {
    const input = container.querySelector<HTMLInputElement>(
      `[data-form-field-key="${fieldKey}"] [data-mock-input]`,
    );

    if (!input) {
      throw new Error(`Field ${fieldKey} rendered no input.`);
    }

    return input.readOnly;
  }

  it('renders no field the viewer may not see', async (): Promise<void> => {
    const harness = await mountRenderer({
      fieldAccess: {
        invoiceNo: { editable: false, visible: false },
        items: { editable: false, visible: false },
      },
      schema,
    });

    try {
      expect(readFieldWrapper(harness.container, 'reason')).not.toBeNull();
      expect(readFieldWrapper(harness.container, 'invoiceNo')).toBeNull();
      expect(readFieldWrapper(harness.container, 'items')).toBeNull();
      expect(harness.container.textContent).not.toContain('發票號碼');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('makes a field read-only in an editable form', async (): Promise<void> => {
    const harness = await mountRenderer({
      fieldAccess: { invoiceNo: { editable: false, visible: true } },
      schema,
    });

    try {
      expect(isReadOnly(harness.container, 'invoiceNo')).toBe(true);
      expect(isReadOnly(harness.container, 'reason')).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps one field editable inside a readonly form', async (): Promise<void> => {
    const harness = await mountRenderer({
      fieldAccess: { invoiceNo: { editable: true, visible: true } },
      readonly: true,
      schema,
    });

    try {
      expect(isReadOnly(harness.container, 'invoiceNo')).toBe(false);
      expect(isReadOnly(harness.container, 'reason')).toBe(true);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('lets table rows be added and removed only where the table is editable', async (): Promise<void> => {
    const editable = await mountRenderer({
      fieldAccess: { items: { editable: true, visible: true } },
      readonly: true,
      schema,
    });

    try {
      expect(readAddRowButton(editable.container)).not.toBeNull();
      expect(readTableAction(editable.container, '刪除此列', 0)).not.toBeNull();
    } finally {
      await unmountRenderer(editable);
    }

    const readOnly = await mountRenderer({
      fieldAccess: { items: { editable: false, visible: true } },
      schema,
    });

    try {
      expect(readRowCount(readOnly.container)).toBe(1);
      expect(readAddRowButton(readOnly.container)).toBeNull();
      expect(readTableAction(readOnly.container, '刪除此列', 0)).toBeNull();
    } finally {
      await unmountRenderer(readOnly);
    }
  });

  // An empty map is not "no prop": it must not read `constructor` off the
  // prototype and treat the field as configured.
  it('leaves a field the map does not list to the form', async (): Promise<void> => {
    const harness = await mountRenderer({ fieldAccess: {}, schema });

    try {
      expect(readFieldWrapper(harness.container, 'constructor')).not.toBeNull();
      expect(isReadOnly(harness.container, 'constructor')).toBe(false);
      expect(readAddRowButton(harness.container)).not.toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer always read-only fields', () => {
  const schemaWith = (
    rule: Readonly<Record<string, unknown>>,
  ): FormDefinitionSchema => ({
    fields: [
      { fieldKey: 'mode', label: '模式', required: false, type: 'text' },
      {
        fieldKey: 'site',
        label: '據點',
        required: false,
        type: 'text',
        ...rule,
      } as unknown as FormDefinitionSchema['fields'][number],
      { fieldKey: 'note', label: '備註', required: false, type: 'text' },
    ],
    schemaVersion: 1,
  });

  function isReadOnly(container: HTMLElement, fieldKey: string): boolean {
    const input = container.querySelector<HTMLInputElement>(
      `[data-form-field-key="${fieldKey}"] [data-mock-input]`,
    );

    if (!input) {
      throw new Error(`Field ${fieldKey} rendered no input.`);
    }

    return input.readOnly;
  }

  it('locks a readonly field in an editable form and leaves the others editable', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: schemaWith({ readonly: true }),
      value: { site: 'HQ' },
    });

    try {
      expect(isReadOnly(harness.container, 'site')).toBe(true);
      expect(isReadOnly(harness.container, 'mode')).toBe(false);
      expect(isReadOnly(harness.container, 'note')).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('does not lock a field with readonly: false', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: schemaWith({ readonly: false }),
    });

    try {
      expect(isReadOnly(harness.container, 'site')).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  // The approver's fill screen opens a field with `fieldAccess` editable: true.
  // A locked field must stay locked there exactly as one whose readonlyWhen
  // holds does: `readonly` is the same lock, not a second rule.
  it.each([
    ['readonly: true', { readonly: true }],
    ['readonlyWhen holding', { readonlyWhen: 'form.mode == "locked"' }],
  ] as const)(
    'keeps a field locked for %s even where field access opens it',
    async (_name, rule): Promise<void> => {
      const harness = await mountRenderer({
        fieldAccess: {
          note: { editable: true, visible: true },
          site: { editable: true, visible: true },
        },
        readonly: true,
        schema: schemaWith(rule),
        value: { mode: 'locked' },
      });

      try {
        expect(isReadOnly(harness.container, 'site')).toBe(true);
        expect(isReadOnly(harness.container, 'note')).toBe(false);
      } finally {
        await unmountRenderer(harness);
      }
    },
  );
});

describe('FormRenderer placeholders', () => {
  const placeholderSchema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'remark', label: '備註', required: false, type: 'text' },
      {
        fieldKey: 'reason',
        label: '原因',
        placeholder: '請說明原因',
        required: false,
        type: 'text',
      },
      {
        fieldKey: 'kind',
        label: '類別',
        options: [{ label: '甲', value: 'A' }],
        required: false,
        type: 'select',
      },
    ],
    schemaVersion: 1,
  };

  function readPlaceholders(container: HTMLElement): {
    readonly kind: string | null | undefined;
    readonly reason: string | null | undefined;
    readonly remark: string | null | undefined;
  } {
    const readInput = (fieldKey: string): string | null | undefined =>
      container
        .querySelector<HTMLInputElement>(
          `[data-form-field-key="${fieldKey}"] [data-mock-input]`,
        )
        ?.getAttribute('placeholder');

    return {
      kind: container
        .querySelector<HTMLElement>(
          '[data-form-field-key="kind"] [data-mock-control="Select"]',
        )
        ?.getAttribute('data-mock-placeholder'),
      reason: readInput('reason'),
      remark: readInput('remark'),
    };
  }

  it('shows the default and the field placeholders while the form is editable', async (): Promise<void> => {
    const harness = await mountRenderer({ schema: placeholderSchema });

    try {
      expect(readPlaceholders(harness.container)).toEqual({
        kind: '請選擇',
        reason: '請說明原因',
        remark: '請輸入文字',
      });
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('shows a dash in empty read-only fields instead of an input hint', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: placeholderSchema,
    });

    try {
      expect(readPlaceholders(harness.container)).toEqual({
        kind: '—',
        reason: '—',
        remark: '—',
      });
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer link display', () => {
  function createLinkSchema(
    overrides: Readonly<Record<string, unknown>> = {},
  ): FormDefinitionSchema {
    return {
      fields: [
        {
          displayAs: 'link',
          fieldKey: 'source',
          label: '來源單據',
          required: false,
          type: 'text',
          ...overrides,
        } as FormDefinitionSchema['fields'][number],
      ],
      schemaVersion: 1,
    };
  }

  async function readAnchor(
    value: string,
    options: {
      readonly overrides?: Readonly<Record<string, unknown>>;
      readonly readonly?: boolean;
    } = {},
  ): Promise<{
    readonly anchor: HTMLAnchorElement | null;
    readonly container: HTMLElement;
    readonly unmount: () => Promise<void>;
  }> {
    const harness = await mountRenderer({
      readonly: options.readonly ?? true,
      schema: createLinkSchema(options.overrides),
      value: { source: value },
    });

    return {
      anchor: harness.container.querySelector('a'),
      container: harness.container,
      unmount: (): Promise<void> => unmountRenderer(harness),
    };
  }

  it('renders a site-relative path as a same-tab anchor', async (): Promise<void> => {
    const view = await readAnchor('/document-approval/PO/abc');

    try {
      expect(view.anchor?.getAttribute('href')).toBe(
        '/document-approval/PO/abc',
      );
      expect(view.anchor?.getAttribute('target')).toBeNull();
      expect(view.anchor?.getAttribute('title')).toBeNull();
      expect(view.anchor?.getAttribute('aria-label')).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  it('opens an absolute URL in a new tab with noopener noreferrer', async (): Promise<void> => {
    const view = await readAnchor('https://example.com/x');

    try {
      expect(view.anchor?.getAttribute('href')).toBe('https://example.com/x');
      expect(view.anchor?.getAttribute('target')).toBe('_blank');
      expect(view.anchor?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(view.anchor?.getAttribute('title')).toBe('另開新分頁');
      expect(view.anchor?.getAttribute('aria-label')).toBe(
        'https://example.com/x（另開新分頁）',
      );
      // Selecting or copying the link must yield just the URL.
      expect(view.anchor?.textContent).toBe('https://example.com/x');
      expect(view.anchor?.children).toHaveLength(0);
    } finally {
      await view.unmount();
    }
  });

  it.each([['javascript:alert(1)'], ['//evil.example/x'], ['plain text']])(
    'keeps %s as plain text',
    async (value): Promise<void> => {
      const view = await readAnchor(value);

      try {
        expect(view.anchor).toBeNull();
        expect(
          (view.container.querySelector('input') as HTMLInputElement).value,
        ).toBe(value);
      } finally {
        await view.unmount();
      }
    },
  );

  it('keeps the normal text input while filling in', async (): Promise<void> => {
    const view = await readAnchor('/document-approval/PO/abc', {
      readonly: false,
    });

    try {
      expect(view.anchor).toBeNull();
      expect(view.container.querySelector('input')).not.toBeNull();
    } finally {
      await view.unmount();
    }
  });

  it('renders no anchor for a text field without displayAs', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: {
        fields: [
          {
            fieldKey: 'source',
            label: '來源單據',
            required: false,
            type: 'text',
          },
        ],
        schemaVersion: 1,
      },
      value: { source: '/document-approval/PO/abc' },
    });

    try {
      expect(harness.container.querySelector('a')).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer read-only text with line breaks', () => {
  const textSchema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'summary', label: '摘要', required: false, type: 'text' },
    ],
    schemaVersion: 1,
  };

  function readField(
    container: HTMLElement,
    fieldKey: string,
  ): {
    readonly input: HTMLInputElement | null;
    readonly textarea: HTMLTextAreaElement | null;
  } {
    const scope = `[data-form-field-key="${fieldKey}"]`;

    return {
      input: container.querySelector<HTMLInputElement>(
        `${scope} [data-mock-input]`,
      ),
      textarea: container.querySelector<HTMLTextAreaElement>(
        `${scope} [data-mock-textarea]`,
      ),
    };
  }

  it.each([
    ['\\n', 'Need a new drill\nCharged to: Workshop B'],
    ['\\r\\n', 'Need a new drill\r\nCharged to: Workshop B'],
    ['\\r', 'Need a new drill\rCharged to: Workshop B'],
  ])(
    'shows a read-only value split by %s on separate lines',
    async (_separator, summary): Promise<void> => {
      const harness = await mountRenderer({
        readonly: true,
        schema: textSchema,
        value: { summary },
      });

      try {
        const { input, textarea } = readField(harness.container, 'summary');

        // A native input would drop the line break, so none may be rendered.
        expect(input).toBeNull();
        expect(textarea?.readOnly).toBe(true);
        // The attribute, not `.rows`: jsdom reports 2 when none is set.
        expect(textarea?.getAttribute('rows')).toBe('2');
        expect(textarea?.value.split(/\r\n|\r|\n/)).toEqual([
          'Need a new drill',
          'Charged to: Workshop B',
        ]);
      } finally {
        await unmountRenderer(harness);
      }
    },
  );

  it('caps a long read-only value at 8 rows so it scrolls', async (): Promise<void> => {
    const summary = Array.from(
      { length: 300 },
      (_unused, index): string => `line ${index + 1}`,
    ).join('\n');
    const harness = await mountRenderer({
      readonly: true,
      schema: textSchema,
      value: { summary },
    });

    try {
      const { textarea } = readField(harness.container, 'summary');

      expect(textarea?.getAttribute('rows')).toBe('8');
      expect(textarea?.value).toBe(summary);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps a single-line read-only value in the ordinary input', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: textSchema,
      value: { summary: 'Need a new drill' },
    });

    try {
      const { input, textarea } = readField(harness.container, 'summary');

      expect(textarea).toBeNull();
      expect(input?.readOnly).toBe(true);
      expect(input?.value).toBe('Need a new drill');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps an editable value with a line break in the ordinary input', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: false,
      schema: textSchema,
      value: { summary: 'Need a new drill\nCharged to: Workshop B' },
    });

    try {
      const { input, textarea } = readField(harness.container, 'summary');

      expect(textarea).toBeNull();
      expect(input?.readOnly).toBe(false);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('splits a read-only table cell the same way', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createTableSchema({ minRows: 1 }),
      value: { items: [{ inStock: false, name: 'Drill\nSpare bits' }] },
    });

    try {
      const textarea = harness.container.querySelector<HTMLTextAreaElement>(
        '[data-mock-textarea]',
      );

      expect(harness.container.querySelector('[data-mock-input]')).toBeNull();
      expect(textarea?.readOnly).toBe(true);
      expect(textarea?.getAttribute('rows')).toBe('2');
      expect(textarea?.value).toBe('Drill\nSpare bits');
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer long-text table column', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      {
        columns: [
          { fieldKey: 'name', label: '品項', required: false, type: 'text' },
          {
            fieldKey: 'note',
            label: '說明',
            required: false,
            type: 'textarea',
          },
        ],
        fieldKey: 'items',
        label: '明細',
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };

  it('gives the cell a multi-line box and a wider floor', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema,
      value: { items: [{ name: 'Drill', note: '第一行\n第二行' }] },
    });

    try {
      const textareas = harness.container.querySelectorAll<HTMLTextAreaElement>(
        '[data-mock-textarea]',
      );

      expect(textareas).toHaveLength(1);
      expect(textareas[0].readOnly).toBe(false);
      expect(textareas[0].value).toBe('第一行\n第二行');
      expect(
        harness.container.querySelector<HTMLElement>('[data-mock-table]')
          ?.dataset.mockTableColumnMinWidths,
      ).toBe('160,240');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps the value readable when the form is read-only', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema,
      value: { items: [{ name: 'Drill', note: '第一行\n第二行' }] },
    });

    try {
      const textarea = harness.container.querySelector<HTMLTextAreaElement>(
        '[data-mock-textarea]',
      );

      expect(textarea?.readOnly).toBe(true);
      expect(textarea?.value).toBe('第一行\n第二行');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it.each([
    [true, 1, 3],
    [true, 5, 5],
    [true, 20, 8],
    [false, 20, 3],
  ])(
    'with readonly %s shows %i lines in %i rows',
    async (readonly, lineCount, rows): Promise<void> => {
      const note = Array.from({ length: lineCount }, () => '行').join('\n');
      const harness = await mountRenderer({
        readonly,
        schema,
        value: { items: [{ name: 'Drill', note }] },
      });

      try {
        expect(
          harness.container.querySelector<HTMLTextAreaElement>(
            '[data-mock-textarea]',
          )?.rows,
        ).toBe(rows);
      } finally {
        await unmountRenderer(harness);
      }
    },
  );
});

describe('FormRenderer member field', () => {
  function createMemberSchema(): FormDefinitionSchema {
    return {
      fields: [
        {
          fieldKey: 'reviewer',
          label: '審核人',
          required: true,
          type: 'member',
        },
        {
          fieldKey: 'watchers',
          label: '關注者',
          multiple: true,
          required: false,
          type: 'member',
        },
      ],
      schemaVersion: 1,
    };
  }

  function readMember(
    container: HTMLElement,
    fieldKey: string,
  ): HTMLElement | null {
    return container.querySelector(`[data-mock-member-field="${fieldKey}"]`);
  }

  it('renders the picker with the field mode and writes member ids back', async (): Promise<void> => {
    const harness = await mountRenderer({ schema: createMemberSchema() });

    try {
      expect(
        readMember(harness.container, 'reviewer')?.dataset.mockMemberMultiple,
      ).toBe('false');
      expect(
        readMember(harness.container, 'watchers')?.dataset.mockMemberMultiple,
      ).toBe('true');
      // A multiple member field starts as an empty list, a single one empty.
      expect(
        readMember(harness.container, 'watchers')?.dataset.mockMemberValue,
      ).toBe('[]');
      expect(
        readMember(harness.container, 'reviewer')?.dataset.mockMemberValue,
      ).toBe('null');

      act((): void => {
        (
          readMember(harness.container, 'reviewer')?.querySelector(
            'button',
          ) as HTMLButtonElement
        ).click();
      });
      act((): void => {
        (
          readMember(harness.container, 'watchers')?.querySelector(
            'button',
          ) as HTMLButtonElement
        ).click();
      });

      expect(harness.readValues().reviewer).toBe('m1');
      expect(harness.readValues().watchers).toEqual(['m1', 'm2']);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('hands the stored ids to a read-only picker so it can show names', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createMemberSchema(),
      value: { reviewer: 'm1', watchers: ['m1', 'm2'] },
    });

    try {
      expect(
        readMember(harness.container, 'reviewer')?.dataset.mockMemberReadonly,
      ).toBe('true');
      expect(
        readMember(harness.container, 'watchers')?.dataset.mockMemberValue,
      ).toBe('["m1","m2"]');
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer org unit field', () => {
  function createOrgUnitSchema(): FormDefinitionSchema {
    return {
      fields: [
        {
          fieldKey: 'department',
          label: '申請部門',
          required: true,
          type: 'org_unit',
        },
        {
          fieldKey: 'reviewer',
          label: '審核人',
          required: false,
          type: 'member',
        },
      ],
      schemaVersion: 1,
    };
  }

  function readOrgUnit(container: HTMLElement): HTMLElement | null {
    return container.querySelector('[data-mock-org-unit-field="department"]');
  }

  it('renders the org unit picker and writes the picked unit id back', async (): Promise<void> => {
    const harness = await mountRenderer({ schema: createOrgUnitSchema() });

    try {
      expect(readOrgUnit(harness.container)?.dataset.mockOrgUnitValue).toBe(
        'null',
      );
      expect(
        readOrgUnit(harness.container)?.dataset.mockOrgUnitPlaceholder,
      ).toBe('搜尋組織名稱');

      act((): void => {
        (
          readOrgUnit(harness.container)?.querySelector(
            'button',
          ) as HTMLButtonElement
        ).click();
      });

      expect(harness.readValues().department).toBe('unit-1');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('hands the stored id to a read-only picker so it can show the name', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createOrgUnitSchema(),
      value: { department: 'unit-1' },
    });

    try {
      expect(readOrgUnit(harness.container)?.dataset.mockOrgUnitReadonly).toBe(
        'true',
      );
      expect(readOrgUnit(harness.container)?.dataset.mockOrgUnitValue).toBe(
        '"unit-1"',
      );
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('shows the required error under the picker', async (): Promise<void> => {
    const harness = await mountRenderer({
      errors: { department: '申請部門為必填欄位。' },
      schema: createOrgUnitSchema(),
    });

    try {
      expect(
        harness.container.querySelector('[data-form-field-key="department"]')
          ?.textContent,
      ).toContain('申請部門為必填欄位。');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('leaves the member field on the member picker', async (): Promise<void> => {
    const harness = await mountRenderer({ schema: createOrgUnitSchema() });

    try {
      expect(
        harness.container.querySelector('[data-mock-member-field="reviewer"]'),
      ).not.toBeNull();
      expect(
        harness.container.querySelector(
          '[data-mock-org-unit-field="reviewer"]',
        ),
      ).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});

describe('FormRenderer table master-detail', () => {
  function createMasterDetailSchema({
    maxRows,
    minRows,
  }: {
    readonly maxRows?: number;
    readonly minRows?: number;
  } = {}): FormDefinitionSchema {
    return {
      fields: [
        {
          columns: [
            { fieldKey: 'name', label: '品項', required: true, type: 'text' },
            { fieldKey: 'qty', label: '數量', required: false, type: 'number' },
            {
              fieldKey: 'category',
              label: '類別',
              options: [
                { label: '文具', value: 'stationery' },
                { label: '五金', value: 'hardware' },
              ],
              required: false,
              type: 'select',
            },
            {
              defaultValue: false,
              fieldKey: 'inStock',
              label: '有庫存',
              required: false,
              type: 'boolean',
            },
          ],
          fieldKey: 'items',
          label: '請購明細',
          masterDetail: { summaryColumnKeys: ['category', 'name'] },
          ...(typeof maxRows === 'number' ? { maxRows } : {}),
          ...(typeof minRows === 'number' ? { minRows } : {}),
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };
  }

  function readShownEditors(container: HTMLElement): readonly string[] {
    return (
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-form-table-row-editor]'),
      )
        // The inline display, not `hidden`: an inline `display` would override
        // the user-agent `[hidden]` rule in a browser, and jsdom applies none.
        .filter((editor) => editor.style.display !== 'none')
        .map((editor) => editor.dataset.formTableRowEditor ?? '')
    );
  }

  function readSummaryText(
    container: HTMLElement,
    rowIndex: number,
    columnKey: string,
  ): string {
    return (
      container.querySelector(
        `[data-mock-table-row="${rowIndex}"] [data-mock-table-cell="${columnKey}"]`,
      )?.textContent ?? ''
    );
  }

  function readEditorInput(
    container: HTMLElement,
    path: string,
  ): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>(
      `[data-form-table-row-editor] [data-form-field-key="${path}"] input`,
    );

    if (!input) {
      throw new Error(`Editor input ${path} was not rendered.`);
    }

    return input;
  }

  function typeIntoEditor(
    container: HTMLElement,
    path: string,
    value: string,
  ): void {
    const input = readEditorInput(container, path);

    act((): void => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function pickRowByRadio(container: HTMLElement, rowIndex: number): void {
    const radio = container.querySelector<HTMLInputElement>(
      `[data-mock-table-select="${rowIndex}"]`,
    );

    if (!radio) {
      throw new Error(`Row ${rowIndex} has no selection radio.`);
    }

    act((): void => {
      radio.click();
    });
  }

  function clickSummaryCell(
    container: HTMLElement,
    rowIndex: number,
    columnKey: string,
  ): void {
    const cell = container.querySelector(
      `[data-form-table-summary-cell="items[${rowIndex}].${columnKey}"]`,
    );

    if (!cell) {
      throw new Error(
        `Summary cell ${columnKey} of row ${rowIndex} is missing.`,
      );
    }

    act((): void => {
      cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  it('lists only the summary columns, in their order, and shows every column of the picked row above', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema(),
      value: {
        items: [
          { category: 'stationery', inStock: true, name: 'Pen', qty: 3 },
          { inStock: false, name: 'Bolt' },
        ],
      },
    });

    try {
      const firstRow = harness.container.querySelector(
        '[data-mock-table-row="0"]',
      );

      expect(
        Array.from(
          firstRow?.querySelectorAll<HTMLElement>('[data-mock-table-cell]') ??
            [],
        ).map((cell) => cell.dataset.mockTableCell),
      ).toEqual(['category', 'name']);
      expect(readSummaryText(harness.container, 0, 'category')).toBe('文具');
      expect(readSummaryText(harness.container, 0, 'name')).toBe('Pen');
      // A summary cell is text, not a control.
      expect(
        firstRow?.querySelector('[data-mock-table-cell] input'),
      ).toBeNull();
      expect(readShownEditors(harness.container)).toEqual(['0']);
      expect(
        Array.from(
          harness.container.querySelectorAll<HTMLElement>(
            '[data-form-table-row-editor="0"] [data-mock-form-field]',
          ),
        ).map((formField) => formField.dataset.mockFormField),
      ).toEqual([
        'items[0].name',
        'items[0].qty',
        'items[0].category',
        'items[0].inStock',
      ]);
      expect(readEditorInput(harness.container, 'items[0].name').value).toBe(
        'Pen',
      );
      expect(
        harness.container.querySelector<HTMLElement>('[data-mock-table]')
          ?.dataset.mockTableScrollY,
      ).toBe('400');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('renders the plain grid when the table has no masterDetail', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createTableSchema({ minRows: 1 }),
    });

    try {
      expect(
        harness.container.querySelector('[data-form-table-master-detail]'),
      ).toBeNull();
      expect(
        harness.container.querySelector('[data-form-table-row-editor]'),
      ).toBeNull();
      expect(
        harness.container.querySelector(
          '[data-mock-table-row="0"] [data-mock-table-cell="name"] input',
        ),
      ).not.toBeNull();
      expect(
        harness.container.querySelector('[data-mock-table-select]'),
      ).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('picks a row from its radio or the row itself and writes edits into that row only', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema({ minRows: 2 }),
    });

    try {
      pickRowByRadio(harness.container, 1);
      expect(readShownEditors(harness.container)).toEqual(['1']);

      typeIntoEditor(harness.container, 'items[1].name', 'Bolt');
      expect(harness.readValues().items).toEqual([
        { inStock: false },
        { inStock: false, name: 'Bolt' },
      ]);
      expect(readSummaryText(harness.container, 1, 'name')).toBe('Bolt');

      clickSummaryCell(harness.container, 0, 'name');
      expect(readShownEditors(harness.container)).toEqual(['0']);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('picks an added row and, when the picked row is removed, the row that takes its place', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema({ maxRows: 3, minRows: 1 }),
    });

    try {
      expect(readShownEditors(harness.container)).toEqual(['0']);
      expect(readTableAction(harness.container, '刪除此列', 0)?.disabled).toBe(
        true,
      );

      clickRendererButton(harness.container, '新增一列');
      expect(readRowCount(harness.container)).toBe(2);
      expect(readShownEditors(harness.container)).toEqual(['1']);

      clickRendererButton(harness.container, '新增一列');
      expect(readShownEditors(harness.container)).toEqual(['2']);
      expect(readAddRowButton(harness.container)?.disabled).toBe(true);

      typeIntoEditor(harness.container, 'items[2].name', 'Last');
      pickRowByRadio(harness.container, 1);
      typeIntoEditor(harness.container, 'items[1].name', 'Middle');

      clickTableAction(harness.container, '刪除此列', 1);
      expect(readRowCount(harness.container)).toBe(2);
      expect(readShownEditors(harness.container)).toEqual(['1']);
      expect(readEditorInput(harness.container, 'items[1].name').value).toBe(
        'Last',
      );
      expect(harness.readValues().items).toEqual([
        { inStock: false },
        { inStock: false, name: 'Last' },
      ]);

      clickTableAction(harness.container, '刪除此列', 1);
      expect(readRowCount(harness.container)).toBe(1);
      expect(readShownEditors(harness.container)).toEqual(['0']);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('shows no editor when the table has no rows', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema({ minRows: 0 }),
    });

    try {
      expect(readRowCount(harness.container)).toBe(0);
      expect(readShownEditors(harness.container)).toEqual([]);
      expect(readAddRowButton(harness.container)).not.toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('shows the picked row read-only without row actions in a readonly form', async (): Promise<void> => {
    const harness = await mountRenderer({
      readonly: true,
      schema: createMasterDetailSchema(),
      value: { items: [{ inStock: false, name: 'Pen' }] },
    });

    try {
      expect(readAddRowButton(harness.container)).toBeNull();
      expect(readTableAction(harness.container, '刪除此列', 0)).toBeNull();
      expect(readShownEditors(harness.container)).toEqual(['0']);
      expect(readEditorInput(harness.container, 'items[0].name').readOnly).toBe(
        true,
      );
      expect(readSummaryText(harness.container, 0, 'name')).toBe('Pen');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('opens only the granted columns in the editor and keeps rows locked', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema({ minRows: 1 }),
      tableAccess: {
        items: { editableColumns: ['qty'], lockRows: true },
      },
    });

    try {
      expect(readAddRowButton(harness.container)).toBeNull();
      expect(readTableAction(harness.container, '刪除此列', 0)).toBeNull();
      expect(readShownEditors(harness.container)).toEqual(['0']);
      expect(readEditorInput(harness.container, 'items[0].name').readOnly).toBe(
        true,
      );
      expect(readEditorInput(harness.container, 'items[0].qty').readOnly).toBe(
        false,
      );
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('marks the rows that have errors and shows the first of them', async (): Promise<void> => {
    const harness = await mountRenderer({
      errors: { 'items[1].qty': '數量必須大於 0。' },
      schema: createMasterDetailSchema({ minRows: 2 }),
    });

    try {
      expect(readSummaryText(harness.container, 1, 'category')).toContain(
        '此列有錯',
      );
      expect(readSummaryText(harness.container, 0, 'category')).not.toContain(
        '此列有錯',
      );
      expect(readShownEditors(harness.container)).toEqual(['1']);
      expect(
        harness.container.querySelector('[data-form-table-row-editor="1"]')
          ?.textContent,
      ).toContain('數量必須大於 0。');

      // Picking another row afterwards is not undone.
      pickRowByRadio(harness.container, 0);
      expect(readShownEditors(harness.container)).toEqual(['0']);
    } finally {
      await unmountRenderer(harness);
    }
  });

  // The date rules put their errors on cells like any other cell error. The
  // start column is not a summary column here, so the list can only say which
  // rows to open (此列有錯), and the editor of the picked row shows the text.
  it('marks both rows of an overlap and shows the message on the start cell', async (): Promise<void> => {
    const schema: FormDefinitionSchema = {
      fields: [
        {
          columns: [
            { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
            {
              fieldKey: 'from',
              label: '開始日期時間',
              required: false,
              type: 'datetime',
            },
            {
              fieldKey: 'to',
              label: '結束日期時間',
              required: false,
              type: 'datetime',
            },
          ],
          fieldKey: 'items',
          label: '申請明細',
          masterDetail: { summaryColumnKeys: ['who'] },
          noOverlap: {
            endColumnKey: 'to',
            groupColumnKeys: ['who'],
            startColumnKey: 'from',
          },
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    };
    const value: FormRendererValues = {
      items: [
        {
          from: '2026-12-10T09:00:00+08:00',
          to: '2026-12-10T12:00:00+08:00',
          who: 'A',
        },
        {
          from: '2026-12-10T11:00:00+08:00',
          to: '2026-12-10T13:00:00+08:00',
          who: 'A',
        },
        {
          from: '2026-12-10T14:00:00+08:00',
          to: '2026-12-10T15:00:00+08:00',
          who: 'A',
        },
      ],
    };
    const { errors } = validateFormRendererValues({
      schema,
      uiSchema: {
        layout: [{ fieldKey: 'items', width: 'FULL' }],
        schemaVersion: 1,
      },
      values: value,
    });
    const harness = await mountRenderer({ errors, schema, value });

    try {
      expect(readSummaryText(harness.container, 0, 'who')).toContain(
        '此列有錯',
      );
      expect(readSummaryText(harness.container, 1, 'who')).toContain(
        '此列有錯',
      );
      expect(readSummaryText(harness.container, 2, 'who')).not.toContain(
        '此列有錯',
      );
      expect(readShownEditors(harness.container)).toEqual(['0']);
      expect(
        harness.container.querySelector('[data-form-table-row-editor="0"]')
          ?.textContent,
      ).toContain('開始日期時間與第 2 列的時間重疊。');

      pickRowByRadio(harness.container, 1);
      expect(
        harness.container.querySelector('[data-form-table-row-editor="1"]')
          ?.textContent,
      ).toContain('開始日期時間與第 1 列的時間重疊。');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps the pick when a row that is not picked is removed', async (): Promise<void> => {
    const harness = await mountRenderer({
      schema: createMasterDetailSchema({ minRows: 1 }),
    });

    try {
      clickRendererButton(harness.container, '新增一列');
      clickRendererButton(harness.container, '新增一列');
      pickRowByRadio(harness.container, 0);
      pickRowByRadio(harness.container, 2);
      typeIntoEditor(harness.container, 'items[2].name', 'Kept');

      clickTableAction(harness.container, '刪除此列', 0);

      expect(readRowCount(harness.container)).toBe(2);
      expect(readShownEditors(harness.container)).toEqual(['1']);
      expect(readEditorInput(harness.container, 'items[1].name').value).toBe(
        'Kept',
      );
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('names a DataSource value in the row list from its saved snapshot', async (): Promise<void> => {
    const vendorColumn = {
      ...createDynamicField('select', 'vendor'),
      label: '廠商',
    } as unknown as FormDefinitionSchema['fields'][number];
    const harness = await mountRenderer({
      optionSnapshots: {
        'items[0].vendor': {
          bindingHash: 'hash',
          dataSourceKey: 'demo.options',
          dataSourceVersion: 1,
          options: [{ label: '甲廠商', value: 'v1' }],
          validatedAt: '2026-12-12T00:00:00.000Z',
        },
      },
      readonly: true,
      schema: {
        fields: [
          {
            columns: [vendorColumn],
            fieldKey: 'items',
            label: '請購明細',
            masterDetail: { summaryColumnKeys: ['vendor'] },
            required: false,
            type: 'table',
          } as FormDefinitionSchema['fields'][number],
        ],
        schemaVersion: 1,
      },
      value: { items: [{ vendor: 'v1' }] },
    });

    try {
      expect(readSummaryText(harness.container, 0, 'vendor')).toBe('甲廠商');
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('keeps a row reporting its DataSource state after another row is picked', async (): Promise<void> => {
    const reported = new Map<string, { readonly hasValue: boolean }>();
    const vendorColumn = {
      ...createDynamicField('select', 'vendor'),
      label: '廠商',
    } as unknown as FormDefinitionSchema['fields'][number];
    const harness = await mountRenderer({
      onDataSourceStateChange: (path, state): void => {
        reported.set(path, state);
      },
      schema: {
        fields: [
          {
            columns: [
              {
                fieldKey: 'name',
                label: '品項',
                required: false,
                type: 'text',
              },
              vendorColumn,
            ],
            fieldKey: 'items',
            label: '請購明細',
            masterDetail: { summaryColumnKeys: ['vendor'] },
            required: false,
            type: 'table',
          } as FormDefinitionSchema['fields'][number],
        ],
        schemaVersion: 1,
      },
      value: { items: [{ vendor: 'v1' }, { vendor: 'v2' }] },
    });

    try {
      expect(reported.get('items[0].vendor')?.hasValue).toBe(true);
      // Without loaded options or a snapshot, the list shows the stored value.
      expect(readSummaryText(harness.container, 0, 'vendor')).toBe('v1');

      pickRowByRadio(harness.container, 1);

      expect(readShownEditors(harness.container)).toEqual(['1']);
      expect(reported.get('items[0].vendor')?.hasValue).toBe(true);
      expect(reported.get('items[1].vendor')?.hasValue).toBe(true);
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('groups the digits of a number in the row list', async (): Promise<void> => {
    const schema = createMasterDetailSchema();
    const [table] = schema.fields;
    const harness = await mountRenderer({
      schema: {
        ...schema,
        fields: [
          {
            ...table,
            masterDetail: { summaryColumnKeys: ['qty'] },
          } as FormDefinitionSchema['fields'][number],
        ],
      },
      value: { items: [{ name: 'Pen', qty: 1234567.1234 }] },
    });

    try {
      expect(readSummaryText(harness.container, 0, 'qty')).toBe(
        '1,234,567.1234',
      );
    } finally {
      await unmountRenderer(harness);
    }
  });

  it('names a DataSource value from the options its editor loaded, and keeps the name with its row when a row above is removed', async (): Promise<void> => {
    previewOptionsMock.mockImplementation(
      async (input): Promise<FormDataSourceOptionsResultRecord> => {
        const unit = String(input.rowValues?.['unit'] ?? '');

        return {
          dataSourceKey: 'demo.products',
          dataSourceVersion: 1,
          nextCursor: null,
          options: [{ label: `${unit} 品項 P1`, value: 'P1' }],
          waitingForFieldKeys: [],
        };
      },
    );

    const schema = {
      fields: [
        {
          columns: [
            { fieldKey: 'unit', label: '單位', required: false, type: 'text' },
            {
              dataSource: {
                bindings: [
                  {
                    from: { columnKey: 'unit', kind: 'ROW_FIELD' },
                    parameter: 'unit',
                  },
                ],
                key: 'demo.products',
                version: 1,
              },
              fieldKey: 'product',
              label: '品項',
              mode: 'single',
              required: false,
              type: 'select',
            },
          ],
          fieldKey: 'items',
          label: '明細',
          masterDetail: { summaryColumnKeys: ['product'] },
          required: false,
          type: 'table',
        },
      ],
      schemaVersion: 1,
    } as FormDefinitionSchema;

    function ControlledRenderer(): ReactElement {
      const [values, setValues] = useState<FormRendererValues>({
        items: [
          { product: 'P1', unit: 'BOX' },
          { product: 'P1', unit: 'KG' },
        ],
      });

      return (
        <FormRenderer
          dataSourceContext={{ kind: 'preview' }}
          onChange={setValues}
          schema={schema}
          uiSchema={createUiSchema()}
          value={values}
        />
      );
    }

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);

    try {
      await act(async (): Promise<void> => {
        root.render(<ControlledRenderer />);
      });

      await waitForCondition(
        (): boolean =>
          readSummaryText(container, 0, 'product') === 'BOX 品項 P1' &&
          readSummaryText(container, 1, 'product') === 'KG 品項 P1',
      );

      clickTableAction(container, '刪除此列', 0);

      expect(readRowCount(container)).toBe(1);
      expect(readSummaryText(container, 0, 'product')).toBe('KG 品項 P1');
    } finally {
      await act(async (): Promise<void> => {
        root.unmount();
      });
      container.remove();
      jest.clearAllMocks();
    }
  });
});

interface RendererHarness {
  readonly container: HTMLElement;
  readonly readValues: () => FormRendererValues;
  readonly root: ReturnType<typeof createRoot>;
}

async function mountRenderer({
  errors,
  fieldAccess,
  maxWidth,
  onDataSourceStateChange,
  optionSnapshots,
  readonly,
  schema,
  singleColumn,
  tableAccess,
  uiSchema,
  value,
}: {
  readonly errors?: Readonly<Record<string, string>>;
  readonly fieldAccess?: Readonly<
    Record<string, { readonly editable: boolean; readonly visible: boolean }>
  >;
  readonly maxWidth?: number;
  readonly onDataSourceStateChange?: (
    fieldKey: string,
    state: { readonly hasValue: boolean; readonly status: string },
  ) => void;
  readonly optionSnapshots?: FormDataSourceValueSnapshots;
  readonly readonly?: boolean;
  readonly schema: FormDefinitionSchema;
  readonly singleColumn?: boolean;
  readonly tableAccess?: Readonly<Record<string, FormRendererTableAccess>>;
  readonly uiSchema?: FormUiSchema;
  readonly value?: FormRendererValues;
}): Promise<RendererHarness> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  let latest: FormRendererValues = {};

  await act(async (): Promise<void> => {
    root.render(
      <FormRenderer
        errors={errors ?? {}}
        {...(fieldAccess ? { fieldAccess } : {})}
        {...(typeof maxWidth === 'number' ? { maxWidth } : {})}
        onChange={(nextValues): void => {
          latest = nextValues;
        }}
        {...(onDataSourceStateChange ? { onDataSourceStateChange } : {})}
        {...(optionSnapshots ? { optionSnapshots } : {})}
        readonly={readonly ?? false}
        schema={schema}
        {...(singleColumn ? { singleColumn: true } : {})}
        {...(tableAccess ? { tableAccess } : {})}
        uiSchema={uiSchema ?? createUiSchema()}
        {...(value ? { value } : {})}
      />,
    );
  });

  return {
    container,
    readValues: (): FormRendererValues => latest,
    root,
  };
}

async function unmountRenderer(harness: RendererHarness): Promise<void> {
  await act(async (): Promise<void> => {
    harness.root.unmount();
  });
  harness.container.remove();
}

function createTableSchema({
  maxRows,
  minRows,
}: {
  readonly maxRows?: number;
  readonly minRows?: number;
}): FormDefinitionSchema {
  return {
    fields: [
      {
        columns: [
          { fieldKey: 'name', label: '品項', required: true, type: 'text' },
          {
            defaultValue: false,
            fieldKey: 'inStock',
            label: '有庫存',
            required: false,
            type: 'boolean',
          },
        ],
        fieldKey: 'items',
        label: '請購明細',
        ...(typeof maxRows === 'number' ? { maxRows } : {}),
        ...(typeof minRows === 'number' ? { minRows } : {}),
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
}

function readRowCount(container: HTMLElement): number {
  return container.querySelectorAll('[data-mock-table-row]').length;
}

function readAddRowButton(container: HTMLElement): HTMLButtonElement | null {
  return container.querySelector('[data-mock-button="新增一列"]');
}

function readTableAction(
  container: HTMLElement,
  actionName: string,
  rowIndex: number,
): HTMLButtonElement | null {
  return container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-action="${actionName}"]`,
  );
}

function clickRendererButton(container: HTMLElement, label: string): void {
  const button = container.querySelector(
    `[data-mock-button="${label}"]`,
  ) as HTMLButtonElement | null;

  if (!button) {
    throw new Error(`Button ${label} was not rendered.`);
  }

  act((): void => {
    button.click();
  });
}

function clickTableAction(
  container: HTMLElement,
  actionName: string,
  rowIndex: number,
): void {
  const action = readTableAction(container, actionName, rowIndex);

  if (!action) {
    throw new Error(`Table action ${actionName} row ${rowIndex} is missing.`);
  }

  act((): void => {
    action.click();
  });
}

function typeIntoCell(
  container: HTMLElement,
  columnKey: string,
  rowIndex: number,
  value: string,
): void {
  const input = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-cell="${columnKey}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(`Cell ${columnKey} of row ${rowIndex} was not rendered.`);
  }

  act((): void => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function createControlSchema(): FormDefinitionSchema {
  return {
    fields: [
      createDynamicField('select', 'select'),
      createDynamicField('autocomplete', 'autocomplete'),
      createDynamicField('radio', 'radio'),
      createDynamicField('checkbox', 'checkbox'),
    ],
    schemaVersion: 1,
  };
}

function createDynamicField(
  type: FormDataSourceOptionFieldDefinition['type'],
  fieldKey: string,
): FormDataSourceOptionFieldDefinition {
  return {
    dataSource: {
      bindings: [],
      key: 'demo.options',
      version: 1,
    },
    fieldKey,
    label: fieldKey,
    mode: type === 'select' || type === 'autocomplete' ? 'single' : undefined,
    required: false,
    type,
  } as FormDataSourceOptionFieldDefinition;
}

function readFieldWrapper(
  container: HTMLElement,
  fieldKey: string,
): HTMLElement | null {
  return container.querySelector<HTMLElement>(
    `[data-form-field-key="${fieldKey}"]`,
  );
}

function createUiSchema(): FormUiSchema {
  return {
    layout: [],
    schemaVersion: 1,
  };
}

async function waitForCondition(predicate: () => boolean): Promise<void> {
  const timeoutAt = Date.now() + 1000;

  while (!predicate()) {
    if (Date.now() > timeoutAt) {
      throw new Error('Timed out waiting for renderer state.');
    }

    await act(async (): Promise<void> => {
      await new Promise<void>((resolve): void => {
        setTimeout(resolve, 0);
      });
    });
  }
}

describe('FormRenderer static text', () => {
  const schema: FormDefinitionSchema = {
    fields: [
      {
        fieldKey: 'note',
        label: '內部名稱',
        required: false,
        text: '第一行\n<b>詳見</b> https://example.com/x 或 mailto:a@example.com',
        type: 'static_text',
      },
    ],
    schemaVersion: 1,
  };

  it.each([true, false])(
    'shows its text and links, not its name or an input (readonly: %s)',
    async (readonly): Promise<void> => {
      const harness = await mountRenderer({ readonly, schema, value: {} });

      try {
        const [web, mail] = [...harness.container.querySelectorAll('a')];

        expect(harness.container.textContent).toBe(
          '第一行\n<b>詳見</b> https://example.com/x 或 a@example.com',
        );
        expect(harness.container.querySelector('b')).toBeNull();
        expect(harness.container.querySelector('input, textarea')).toBeNull();
        expect(web?.getAttribute('target')).toBe('_blank');
        expect(web?.getAttribute('rel')).toBe('noopener noreferrer');
        expect(mail?.getAttribute('href')).toBe('mailto:a@example.com');
        expect(mail?.getAttribute('target')).toBeNull();
      } finally {
        await unmountRenderer(harness);
      }
    },
  );
});

describe('FormRenderer DataSource option links', () => {
  async function mountOptions(
    hrefs: readonly (string | null | undefined)[],
    readonly: boolean,
  ): ReturnType<typeof mountRenderer> {
    const options = hrefs.map((href, index) => ({
      href,
      label: `單據 ${index + 1}`,
      value: `d${index + 1}`,
    }));

    return mountRenderer({
      optionSnapshots: {
        related: {
          bindingHash: 'hash',
          dataSourceKey: 'demo.options',
          dataSourceVersion: 1,
          options,
          validatedAt: '2026-12-28T00:00:00.000Z',
        },
      },
      readonly,
      schema: {
        fields: [
          {
            ...createDynamicField('select', 'related'),
            label: '相關單據',
            mode: 'multiple',
          } as unknown as FormDefinitionSchema['fields'][number],
        ],
        schemaVersion: 1,
      },
      value: { related: options.map(({ value }) => value) },
    });
  }

  it('links the chosen options that carry a safe href, in a new tab', async (): Promise<void> => {
    const harness = await mountOptions(
      ['/cases/1', 'https://example.com/2', 'javascript:alert(1)', null],
      true,
    );

    try {
      const anchors = [...harness.container.querySelectorAll('a')];

      expect(
        anchors.map((anchor) => [
          anchor.textContent,
          anchor.getAttribute('href'),
          anchor.getAttribute('target'),
          anchor.getAttribute('rel'),
        ]),
      ).toEqual([
        ['單據 1', '/cases/1', '_blank', 'noopener noreferrer'],
        ['單據 2', 'https://example.com/2', '_blank', 'noopener noreferrer'],
      ]);
      expect(harness.container.textContent).toContain('單據 3');
      expect(harness.container.textContent).toContain('單據 4');
      expect(harness.container.querySelector('[data-mock-control]')).toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });

  it.each<[string, readonly (string | undefined)[], boolean]>([
    ['while filling in', ['/cases/1'], false],
    ['when no option has a safe href', [undefined, '//evil.example'], true],
  ])('keeps the option control %s', async (_name, hrefs, readonly) => {
    const harness = await mountOptions(hrefs, readonly);

    try {
      expect(harness.container.querySelector('a')).toBeNull();
      expect(
        harness.container.querySelector('[data-mock-control]'),
      ).not.toBeNull();
    } finally {
      await unmountRenderer(harness);
    }
  });
});
