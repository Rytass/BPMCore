import {
  act,
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  listFormDataSources,
  lintFormSchema,
} from '@rytass/bpm-core-client/form';
import { FormBuilderView } from './FormBuilderView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'TIGHT' },
  FormFieldLayout: { HORIZONTAL: 'HORIZONTAL' },
}));

jest.mock('@mezzanine-ui/core/table', () => ({}));

jest.mock(
  '@mezzanine-ui/icons',
  () =>
    new Proxy(
      {},
      {
        get: (_target, property): unknown => ({ name: String(property) }),
      },
    ),
);

jest.mock('@hello-pangea/dnd', () => {
  const provided = {
    dragHandleProps: {},
    draggableProps: { style: {} },
    droppableProps: {},
    innerRef: (): void => undefined,
    placeholder: null,
  };

  return {
    DragDropContext: (props: Readonly<Record<string, unknown>>): ReactNode => {
      // Lets a spec play a drop: the real context is driven by pointer events.
      Object.assign(globalThis, { __bpmFormBuilderDragEnd: props.onDragEnd });

      return props.children as ReactNode;
    },
    Draggable: (props: Readonly<Record<string, unknown>>): ReactNode =>
      (props.children as (p: unknown, s: unknown) => ReactNode)(provided, {
        isDragging: false,
      }),
    Droppable: (props: Readonly<Record<string, unknown>>): ReactNode =>
      (props.children as (p: unknown) => ReactNode)(provided),
  };
});

jest.mock('./json-code-editor', () => ({
  JsonCodeEditor: (): ReactElement => <div data-mock-json-editor />,
}));

jest.mock('../renderer/FormRendererView', () => ({
  FormRenderer: (): ReactElement => <div data-mock-form-renderer />,
}));

jest.mock('@mezzanine-ui/react', () => {
  function MockFormField(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return (
      <div data-mock-form-field={String(props.name ?? '')}>
        <span>{String(props.label ?? '')}</span>
        {props.children as ReactNode}
        {/* The hint slot carries the explanation of what a binding will do. */}
        {props.labelInformationText ? (
          <span data-mock-form-field-info="">
            {String(props.labelInformationText)}
          </span>
        ) : null}
        {props.hintText ? (
          <span data-mock-form-field-hint="">{String(props.hintText)}</span>
        ) : null}
      </div>
    );
  }

  function MockInput(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <input
        data-mock-input=""
        data-mock-max={
          typeof props.max === 'number' ? String(props.max) : undefined
        }
        disabled={props.disabled === true}
        onChange={props.onChange as never}
        readOnly={false}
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
        disabled={props.disabled === true}
        onBlur={props.onBlur as never}
        onChange={props.onChange as never}
        value={String(props.value ?? '')}
      />
    );
  }

  function MockSelect(props: Readonly<Record<string, unknown>>): ReactElement {
    const options = Array.isArray(props.options) ? props.options : [];
    const onChange = props.onChange as ((option: unknown) => void) | undefined;
    // A multiple select answers with the whole picked list, as Mezzanine's
    // does: clicking an option toggles it in `value`.
    const picked = Array.isArray(props.value)
      ? (props.value as readonly { readonly id: string }[])
      : [];

    const selected = props.value as { readonly id?: string } | undefined;
    const inputProps = props.inputProps as
      Readonly<Record<string, string>> | undefined;

    return (
      <div
        data-mock-select=""
        data-mock-select-label={inputProps?.['aria-label']}
        data-mock-select-value={selected?.id}
      >
        {options.map((option): ReactElement => {
          const entry = option as {
            readonly id: string;
            readonly name: string;
          };

          return (
            <button
              data-mock-select-option={entry.id}
              key={entry.id}
              onClick={(): void =>
                onChange?.(
                  props.mode === 'multiple'
                    ? picked.some((item) => item.id === entry.id)
                      ? picked.filter((item) => item.id !== entry.id)
                      : [...picked, entry]
                    : entry,
                )
              }
              type="button"
            >
              {entry.name}
            </button>
          );
        })}
      </div>
    );
  }

  function MockToggle(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <input
        checked={props.checked === true}
        data-mock-toggle={String(props.label ?? '')}
        disabled={props.disabled === true}
        onChange={props.onChange as never}
        type="checkbox"
      />
    );
  }

  function MockCheckbox(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return (
      <input
        checked={props.checked === true}
        data-mock-checkbox={String(props.label ?? '')}
        disabled={props.disabled === true}
        onChange={props.onChange as never}
        type="checkbox"
      />
    );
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

  function MockTag(props: Readonly<Record<string, unknown>>): ReactElement {
    return <span data-mock-tag="">{String(props.label ?? '')}</span>;
  }

  function MockTable(props: Readonly<Record<string, unknown>>): ReactElement {
    const columns = Array.isArray(props.columns) ? props.columns : [];
    const rows = Array.isArray(props.dataSource) ? props.dataSource : [];
    const actions = props.actions as
      { readonly render: (row: unknown) => readonly unknown[] } | undefined;
    // Mirrors Mezzanine's expandable rows: a toggle per row, and the expanded
    // content rendered inside the row it belongs to.
    const expandable = props.expandable as
      | {
          readonly expandedRowKeys?: readonly string[];
          readonly expandedRowRender: (row: unknown) => ReactNode;
          readonly onExpand?: (expanded: boolean, row: unknown) => void;
        }
      | undefined;

    return (
      <div data-mock-table="">
        {rows.map((row, rowIndex): ReactElement => (
          <div
            data-mock-table-row={String(rowIndex)}
            // Deliberately the row's own `key`, the way Mezzanine's Table uses
            // it: a key that changes as the row is edited remounts the inputs,
            // and that is exactly what one of these specs guards against.
            key={String((row as { readonly key?: unknown }).key ?? rowIndex)}
          >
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
            {expandable
              ? (() => {
                  const rowKey = String(
                    (row as { readonly key?: unknown }).key ?? rowIndex,
                  );
                  const expanded =
                    expandable.expandedRowKeys?.includes(rowKey) === true;

                  return (
                    <>
                      <button
                        data-mock-table-expand={String(expanded)}
                        onClick={(): void =>
                          expandable.onExpand?.(!expanded, row)
                        }
                        type="button"
                      >
                        展開此欄
                      </button>
                      {expanded ? (
                        <div data-mock-table-expanded="">
                          {expandable.expandedRowRender(row)}
                        </div>
                      ) : null}
                    </>
                  );
                })()
              : null}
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

  function MockModal(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <div data-mock-modal={String(props.title ?? '')}>
        {props.children as ReactNode}
        <button
          data-mock-modal-confirm=""
          onClick={props.onConfirm as never}
          type="button"
        >
          confirm
        </button>
      </div>
    );
  }

  function MockContainer(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return <div>{props.children as ReactNode}</div>;
  }

  // One button per tab, so a spec can switch the properties pane's sub tabs.
  function MockTab(props: Readonly<Record<string, unknown>>): ReactElement {
    const onChange = props.onChange as ((key: string) => void) | undefined;

    return (
      <div data-mock-tab-group="">
        {Children.toArray(props.children as ReactNode).map(
          (child): ReactElement | null =>
            isValidElement(child) ? (
              <button
                data-mock-tab={String(child.key).replace(/^\.\$/u, '')}
                key={String(child.key)}
                onClick={(): void =>
                  onChange?.(String(child.key).replace(/^\.\$/u, ''))
                }
                type="button"
              >
                tab
              </button>
            ) : null,
        )}
      </div>
    );
  }

  function MockRadioGroup(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    const options = Array.isArray(props.options) ? props.options : [];
    const onChange = props.onChange as
      | ((event: { readonly target: { readonly value: string } }) => void)
      | undefined;

    return (
      <div data-mock-radio-group={String(props.name ?? '')}>
        {options.map((option): ReactElement => {
          const entry = option as {
            readonly disabled?: boolean;
            readonly id: string;
          };

          return (
            <button
              data-mock-radio-option={entry.id}
              disabled={entry.disabled === true}
              key={entry.id}
              onClick={(): void => onChange?.({ target: { value: entry.id } })}
              type="button"
            >
              {entry.id}
            </button>
          );
        })}
      </div>
    );
  }

  return {
    Accordion: MockContainer,
    AutoComplete: MockContainer,
    Badge: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <span data-mock-badge={String(props.text ?? '')} />
    ),
    Button: MockButton,
    Checkbox: MockCheckbox,
    CheckboxGroup: MockContainer,
    DatePicker: MockContainer,
    DateTimePicker: MockContainer,
    FormField: MockFormField,
    Icon: (): ReactElement => <span data-mock-icon="" />,
    Input: MockInput,
    Modal: MockModal,
    RadioGroup: MockRadioGroup,
    Select: MockSelect,
    Tab: MockTab,
    InlineMessage: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <div data-mock-inline-message={String(props.severity ?? '')}>
        {String(props.content ?? '')}
      </div>
    ),
    TabItem: MockContainer,
    Table: MockTable,
    Tag: MockTag,
    Textarea: MockTextarea,
    Toggle: MockToggle,
    Typography: MockContainer,
    Upload: MockContainer,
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
      listFormDataSources: jest.fn(),
      lintFormSchema: jest.fn(),
    };
  },
);

const listDataSourcesMock = listFormDataSources as jest.MockedFunction<
  typeof listFormDataSources
>;

const lintFormSchemaMock = lintFormSchema as jest.MockedFunction<
  typeof lintFormSchema
>;

interface BuilderHarness {
  readonly container: HTMLElement;
  readonly readSchema: () => FormDefinitionSchema;
  readonly readUiSchema: () => FormUiSchema;
  readonly root: Root;
}

/**
 * These lock the type-specific settings renderers, which were rewritten to take
 * `(field, commit)` so one implementation can serve both a top-level field and
 * a table column (ADR 16 §3.9). Everything asserted here is behaviour that
 * predates that refactor.
 */
describe('FormBuilderView field settings', () => {
  beforeEach((): void => {
    listDataSourcesMock.mockResolvedValue([]);
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('edits a text field default value, min length and max length', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
      ]),
    );

    try {
      typeInto(harness.container, 'fieldDefaultValue', '預設事由');
      expect(readField(harness.readSchema(), 'reason')).toMatchObject({
        defaultValue: '預設事由',
      });

      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldMinLength', '2');
      typeInto(harness.container, 'fieldMaxLength', '20');
      expect(readField(harness.readSchema(), 'reason')).toMatchObject({
        maxLength: 20,
        minLength: 2,
      });
    } finally {
      await unmount(harness);
    }
  });

  it('does not cap a text field min length at the earliest date limit', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
      ]),
    );

    try {
      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldMinLength', '2000');
      expect(readField(harness.readSchema(), 'reason')).toMatchObject({
        minLength: 2000,
      });
      expect(readControlMax(harness.container, 'fieldMinLength')).toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  it('toggles store-only (hidden) and clears required with it', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'docId', label: '單據', required: true, type: 'text' },
      ]),
    );

    try {
      toggleSetting(harness.container, 'fieldHidden');
      expect(readField(harness.readSchema(), 'docId')).toMatchObject({
        hidden: true,
        required: false,
      });
      expect(harness.container.textContent).toContain('只存資料');
      expect(harness.container.textContent).toContain('不是權限控管');

      toggleSetting(harness.container, 'fieldHidden');
      expect(readField(harness.readSchema(), 'docId')).not.toHaveProperty(
        'hidden',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('offers 以連結顯示 on text fields only', async (): Promise<void> => {
    const textHarness = await mountBuilder(
      createSchema([
        { fieldKey: 'source', label: '來源', required: false, type: 'text' },
      ]),
    );

    try {
      toggleSetting(textHarness.container, 'fieldDisplayAsLink');
      expect(readField(textHarness.readSchema(), 'source')).toMatchObject({
        displayAs: 'link',
      });

      toggleSetting(textHarness.container, 'fieldDisplayAsLink');
      expect(readField(textHarness.readSchema(), 'source')).not.toHaveProperty(
        'displayAs',
      );
    } finally {
      await unmount(textHarness);
    }

    const numberHarness = await mountBuilder(
      createSchema([
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
      ]),
    );

    try {
      expect(
        numberHarness.container.querySelector(
          '[data-mock-form-field="fieldDisplayAsLink"]',
        ),
      ).toBeNull();
    } finally {
      await unmount(numberHarness);
    }
  });

  it('edits a number field default, minimum and maximum', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'amount', label: '金額', required: false, type: 'number' },
      ]),
    );

    try {
      typeInto(harness.container, 'fieldDefaultValue', '50');
      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldMinimum', '10');
      typeInto(harness.container, 'fieldMaximum', '100');

      expect(readField(harness.readSchema(), 'amount')).toMatchObject({
        defaultValue: 50,
        maximum: 100,
        minimum: 10,
      });
    } finally {
      await unmount(harness);
    }
  });

  it('edits a boolean field default value', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'urgent', label: '急件', required: false, type: 'boolean' },
      ]),
    );

    try {
      selectOption(harness.container, 'fieldDefaultValue', 'true');
      expect(readField(harness.readSchema(), 'urgent')).toMatchObject({
        defaultValue: true,
      });

      selectOption(harness.container, 'fieldDefaultValue', 'unset');
      expect(readField(harness.readSchema(), 'urgent')).not.toHaveProperty(
        'defaultValue',
        true,
      );
    } finally {
      await unmount(harness);
    }
  });

  it('adds and removes static options through the option table', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        {
          fieldKey: 'level',
          label: '層級',
          options: [
            { label: '選項 A', value: 'option_a' },
            { label: '選項 B', value: 'option_b' },
          ],
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      clickButton(harness.container, '新增選項');
      expect(readOptionValues(harness.readSchema(), 'level')).toEqual([
        'option_a',
        'option_b',
        'option_3',
      ]);

      clickTableAction(harness.container, '移除選項', 0);
      expect(readOptionValues(harness.readSchema(), 'level')).toEqual([
        'option_b',
        'option_3',
      ]);

      typeIntoTableCell(harness.container, 'value', 0, 'option_z');
      expect(readOptionValues(harness.readSchema(), 'level')).toEqual([
        'option_z',
        'option_3',
      ]);
    } finally {
      await unmount(harness);
    }
  });

  it('adds a member field from the palette as a single-select optional field', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([]));

    try {
      clickButton(harness.container, '人員');

      expect(harness.readSchema().fields[0]).toEqual({
        fieldKey: 'member_1',
        label: '人員選擇 1',
        required: false,
        type: 'member',
      });
      expect(harness.readUiSchema().layout[0]?.width).toBe('HALF');
    } finally {
      await unmount(harness);
    }
  });

  it('toggles 可複選 on a member field and drops a default of the old shape', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        {
          defaultValue: 'm1',
          fieldKey: 'reviewer',
          label: '審核人',
          required: false,
          type: 'member',
        },
      ]),
    );

    try {
      const toggle = harness.container.querySelector(
        '[data-mock-form-field="fieldMemberMultiple"] input',
      ) as HTMLInputElement | null;

      if (!toggle) {
        throw new Error('The 可複選 toggle was not rendered.');
      }

      act((): void => {
        toggle.click();
      });

      const multiple = readField(harness.readSchema(), 'reviewer');

      expect(multiple).toMatchObject({ multiple: true, type: 'member' });
      expect(multiple.defaultValue).toBeUndefined();

      const turnedOff = harness.container.querySelector(
        '[data-mock-form-field="fieldMemberMultiple"] input',
      ) as HTMLInputElement | null;

      act((): void => {
        turnedOff?.click();
      });

      expect(readField(harness.readSchema(), 'reviewer').multiple).toBe(
        undefined,
      );
    } finally {
      await unmount(harness);
    }
  });

  describe('可選的人', (): void => {
    const SELF = '填表人本人';
    const OWN = '填表人任職的單位（含下層）';
    const MANAGED = '填表人管理的單位（含下層）';
    const REPORTS = '填表人的直屬部屬';
    const member = (
      extra: Readonly<Record<string, unknown>> = {},
    ): Readonly<Record<string, unknown>> => ({
      fieldKey: 'reviewer',
      label: '審核人',
      required: false,
      type: 'member',
      ...extra,
    });
    const box = (container: HTMLElement, label: string): HTMLInputElement => {
      const input = container.querySelector(
        `[data-mock-form-field="fieldMemberSelectable"] [data-mock-checkbox="${label}"]`,
      ) as HTMLInputElement | null;

      if (!input) {
        throw new Error(`Checkbox ${label} was not rendered.`);
      }

      return input;
    };
    const tick = (container: HTMLElement, label: string): void =>
      act((): void => {
        box(container, label).click();
      });
    const boxLabels = (container: HTMLElement): readonly string[] =>
      [
        ...container.querySelectorAll(
          '[data-mock-form-field="fieldMemberSelectable"] [data-mock-checkbox]',
        ),
      ].map((input) => input.getAttribute('data-mock-checkbox') ?? '');

    it('shows 不限制 with no checkboxes and the hint, and saves nothing for it', async (): Promise<void> => {
      const harness = await mountBuilder(createSchema([member()]));

      try {
        const row = harness.container.querySelector(
          '[data-mock-form-field="fieldMemberSelectable"]',
        );

        expect(
          row
            ?.querySelector('[data-mock-select]')
            ?.getAttribute('data-mock-select-value'),
        ).toBe('anyone');
        expect(boxLabels(harness.container)).toEqual([]);
        expect(
          row?.querySelector('[data-mock-form-field-info]')?.textContent,
        ).toBe('依組織圖的任職與主管設定；送出時伺服器會再檢查一次');
        expect(readField(harness.readSchema(), 'reviewer')).not.toHaveProperty(
          'selectableMembers',
        );
      } finally {
        await unmount(harness);
      }
    });

    it('starts 限定範圍 with the filler only, saves ticked sources in a fixed order once each, and 不限制 removes the key', async (): Promise<void> => {
      const harness = await mountBuilder(createSchema([member()]));

      try {
        selectOption(harness.container, 'fieldMemberSelectable', 'limited');

        expect(boxLabels(harness.container)).toEqual([
          SELF,
          OWN,
          MANAGED,
          REPORTS,
        ]);
        expect(readField(harness.readSchema(), 'reviewer')).toMatchObject({
          selectableMembers: { sources: [{ type: 'SELF' }] },
        });

        // Ticked out of order: the saved order is still the fixed one.
        tick(harness.container, REPORTS);
        tick(harness.container, OWN);
        expect(
          readField(harness.readSchema(), 'reviewer').selectableMembers,
        ).toEqual({
          sources: [
            { type: 'SELF' },
            { type: 'OWN_ORG_UNITS' },
            { type: 'DIRECT_REPORTS' },
          ],
        });

        tick(harness.container, SELF);
        expect(
          readField(harness.readSchema(), 'reviewer').selectableMembers,
        ).toEqual({
          sources: [{ type: 'OWN_ORG_UNITS' }, { type: 'DIRECT_REPORTS' }],
        });

        // Another setting of the field leaves the limit alone.
        toggleSetting(harness.container, 'fieldMemberMultiple');
        expect(readField(harness.readSchema(), 'reviewer')).toMatchObject({
          multiple: true,
          selectableMembers: {
            sources: [{ type: 'OWN_ORG_UNITS' }, { type: 'DIRECT_REPORTS' }],
          },
        });

        selectOption(harness.container, 'fieldMemberSelectable', 'anyone');
        expect(boxLabels(harness.container)).toEqual([]);
        expect(readField(harness.readSchema(), 'reviewer')).not.toHaveProperty(
          'selectableMembers',
        );
      } finally {
        await unmount(harness);
      }
    });

    it('does not let the last ticked source be cleared', async (): Promise<void> => {
      const harness = await mountBuilder(
        createSchema([
          member({
            selectableMembers: { sources: [{ type: 'MANAGED_ORG_UNITS' }] },
          }),
        ]),
      );

      try {
        expect(box(harness.container, MANAGED).disabled).toBe(true);
        tick(harness.container, MANAGED);
        expect(
          readField(harness.readSchema(), 'reviewer').selectableMembers,
        ).toEqual({ sources: [{ type: 'MANAGED_ORG_UNITS' }] });

        // Reverse control: with a second source ticked, either can be cleared.
        tick(harness.container, SELF);
        expect(box(harness.container, MANAGED).disabled).toBe(false);
        tick(harness.container, MANAGED);
        expect(
          readField(harness.readSchema(), 'reviewer').selectableMembers,
        ).toEqual({ sources: [{ type: 'SELF' }] });
      } finally {
        await unmount(harness);
      }
    });

    it('shows a saved limit as it was stored', async (): Promise<void> => {
      const harness = await mountBuilder(
        createSchema([
          member({
            selectableMembers: {
              sources: [
                { type: 'OWN_ORG_UNITS' },
                { type: 'MANAGED_ORG_UNITS' },
              ],
            },
          }),
        ]),
      );

      try {
        expect(
          harness.container
            .querySelector(
              '[data-mock-form-field="fieldMemberSelectable"] [data-mock-select]',
            )
            ?.getAttribute('data-mock-select-value'),
        ).toBe('limited');
        expect(
          [SELF, OWN, MANAGED, REPORTS].map(
            (label) => box(harness.container, label).checked,
          ),
        ).toEqual([false, true, true, false]);
      } finally {
        await unmount(harness);
      }
    });

    it('keeps a source type this version does not know when other sources are ticked', async (): Promise<void> => {
      const harness = await mountBuilder(
        createSchema([
          member({
            selectableMembers: {
              sources: [
                { type: 'HOST_LIST', key: 'delegates' },
                { type: 'SELF' },
              ],
            },
          }),
        ]),
      );

      try {
        // The unknown source is not shown, and SELF is the only ticked box.
        expect(
          [SELF, OWN, MANAGED, REPORTS].map(
            (label) => box(harness.container, label).checked,
          ),
        ).toEqual([true, false, false, false]);

        tick(harness.container, REPORTS);
        expect(
          readField(harness.readSchema(), 'reviewer').selectableMembers,
        ).toEqual({
          sources: [
            { type: 'SELF' },
            { type: 'DIRECT_REPORTS' },
            { type: 'HOST_LIST', key: 'delegates' },
          ],
        });
      } finally {
        await unmount(harness);
      }
    });

    it('offers it on member fields only', async (): Promise<void> => {
      const harness = await mountBuilder(
        createSchema([
          { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        ]),
      );

      try {
        expect(
          harness.container.querySelector(
            '[data-mock-form-field="fieldMemberSelectable"]',
          ),
        ).toBeNull();
      } finally {
        await unmount(harness);
      }
    });
  });

  it('does not offer a member field as a condition source', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        {
          fieldKey: 'reviewer',
          label: '審核人',
          required: false,
          type: 'member',
        },
      ]),
    );

    try {
      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');

      expect(harness.container.textContent).toContain(
        '目前沒有其他欄位可作為條件來源',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('adds an org unit field from the palette as an optional field with no default', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([]));

    try {
      clickButton(harness.container, '組織');

      expect(harness.readSchema().fields[0]).toEqual({
        fieldKey: 'org_unit_1',
        label: '組織選擇 1',
        required: false,
        type: 'org_unit',
      });
      expect(harness.readSchema().fields[0]).not.toHaveProperty('defaultValue');
      expect(harness.readUiSchema().layout[0]?.width).toBe('HALF');
    } finally {
      await unmount(harness);
    }
  });

  it('offers no 可複選 or default value setting on an org unit field', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        {
          fieldKey: 'department',
          label: '申請部門',
          required: false,
          type: 'org_unit',
        },
        {
          fieldKey: 'reviewer',
          label: '審核人',
          required: false,
          type: 'member',
        },
      ]),
    );

    try {
      selectField(harness.container, 'department');

      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldMemberMultiple"]',
        ),
      ).toBeNull();
      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldDefaultValue"]',
        ),
      ).toBeNull();

      // Reverse control: a member field still has its 可複選 setting.
      selectField(harness.container, 'reviewer');

      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldMemberMultiple"]',
        ),
      ).not.toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  it('does not offer an org unit field as a condition source', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        {
          fieldKey: 'department',
          label: '申請部門',
          required: false,
          type: 'org_unit',
        },
      ]),
    );

    try {
      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');

      expect(harness.container.textContent).toContain(
        '目前沒有其他欄位可作為條件來源',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('still offers a text field as a condition source next to an org unit field', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        { fieldKey: 'memo', label: '附註', required: false, type: 'text' },
        {
          fieldKey: 'department',
          label: '申請部門',
          required: false,
          type: 'org_unit',
        },
      ]),
    );

    try {
      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');

      expect(harness.container.textContent).not.toContain(
        '目前沒有其他欄位可作為條件來源',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('adds a static text from the palette, full width, with only its own settings', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([]));

    try {
      clickButton(harness.container, '文字標籤');

      expect(harness.readSchema().fields[0]).toEqual({
        fieldKey: 'static_text_1',
        label: '文字標籤 1',
        required: false,
        text: '說明文字',
        type: 'static_text',
      });
      expect(harness.readUiSchema().layout[0]?.width).toBe('FULL');
      expect(readFormFieldNames(harness.container)).toEqual(
        expect.arrayContaining(['fieldLabel', 'fieldStaticText', 'fieldKey']),
      );

      for (const name of [
        'fieldPlaceholder',
        'fieldDescription',
        'fieldRequired',
        'fieldFilterable',
        'fieldHidden',
      ]) {
        expect(readFormFieldNames(harness.container)).not.toContain(name);
      }
    } finally {
      await unmount(harness);
    }
  });

  it('does not offer a static text as a condition source', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'note', label: '備註', required: false, type: 'text' },
        {
          fieldKey: 'tip',
          label: '說明',
          required: false,
          text: '請先閱讀',
          type: 'static_text',
        },
      ]),
    );

    try {
      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');

      expect(harness.container.textContent).toContain(
        '目前沒有其他欄位可作為條件來源',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('adds a table field as a full-width field with one column', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([]));

    try {
      clickButton(harness.container, '表格');

      const field = harness.readSchema().fields[0];

      expect(field).toMatchObject({ minRows: 1, type: 'table' });
      expect(
        (field as unknown as { readonly columns: readonly unknown[] }).columns,
      ).toHaveLength(1);
      // A table that is not FULL width fails the publish lint (ADR 16 §3.7).
      expect(harness.readUiSchema().layout[0]?.width).toBe('FULL');
    } finally {
      await unmount(harness);
    }
  });

  it('names cases after the picked fields, in the order they were picked', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'subject', label: '事由', required: false, type: 'text' },
        { fieldKey: 'day', label: '日期', required: false, type: 'date' },
        { fieldKey: 'owner', label: '承辦人', required: false, type: 'member' },
      ]),
    );

    try {
      expect(
        readRuleSelect(harness.container, '案件主旨').querySelector(
          '[data-mock-select-option="owner"]',
        ),
      ).toBeNull();
      expect(harness.container.textContent).not.toContain('當主旨');

      clickRuleOption(harness.container, '案件主旨', 'day');
      clickRuleOption(harness.container, '案件主旨', 'subject');
      expect(harness.readUiSchema().caseTitleFieldKeys).toEqual([
        'day',
        'subject',
      ]);
      expect(harness.container.textContent).toContain(
        '案件會叫做「日期 - 事由」',
      );
      expect(harness.container.textContent).not.toContain('沒填的略過');

      clickRuleOption(harness.container, '案件主旨', 'day');
      clickRuleOption(harness.container, '案件主旨', 'subject');
      expect(harness.readUiSchema()).not.toHaveProperty('caseTitleFieldKeys');
    } finally {
      await unmount(harness);
    }
  });

  it('adds, edits and removes table columns', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      clickButton(harness.container, '新增欄');
      expect(readColumnKeys(harness.readSchema())).toEqual(['name', 'text_2']);

      openTableRow(harness.container, 1);
      typeIntoExpandedSetting(harness.container, 1, 'columnLabel', '數量');
      expect(readColumns(harness.readSchema())[1]).toMatchObject({
        label: '數量',
      });

      // Removing a column is destructive, so it waits for the modal.
      clickTableAction(harness.container, '移除此欄', 1);
      expect(readColumnKeys(harness.readSchema())).toEqual(['name', 'text_2']);

      confirmModal(harness.container);
      expect(readColumnKeys(harness.readSchema())).toEqual(['name']);
    } finally {
      await unmount(harness);
    }
  });

  // Keying the row by the column key remounted the input after the first
  // character, so only that character ever landed.
  it('keeps the column key input mounted while the key is being typed', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      expandTableRow(harness.container, 0);

      const before = readExpandedSettingInput(
        harness.container,
        0,
        'columnFieldKey',
      );

      typeIntoExpandedSetting(harness.container, 0, 'columnFieldKey', 'n');

      const after = readExpandedSettingInput(
        harness.container,
        0,
        'columnFieldKey',
      );

      expect(readColumnKeys(harness.readSchema())).toEqual(['n']);
      expect(after).toBe(before);
    } finally {
      await unmount(harness);
    }
  });

  it('keeps the last column so the schema stays publishable', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      expect(readTableAction(harness.container, '移除此欄', 0)?.disabled).toBe(
        true,
      );
    } finally {
      await unmount(harness);
    }
  });

  it('renames a column key and rewrites the row-scoped bindings that address it', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithRowBinding()]),
    );

    try {
      expandTableRow(harness.container, 0);
      typeIntoExpandedSetting(
        harness.container,
        0,
        'columnFieldKey',
        'plantCode',
      );

      const columns = readColumns(harness.readSchema());

      expect(columns[0]).toMatchObject({ fieldKey: 'plantCode' });
      expect(
        (
          columns[1] as unknown as {
            readonly dataSource: {
              readonly bindings: readonly {
                readonly from: { readonly columnKey?: string };
              }[];
            };
          }
        ).dataSource.bindings[0]?.from.columnKey,
      ).toBe('plantCode');
    } finally {
      await unmount(harness);
    }
  });

  it('confirms a column type change before discarding its type settings', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithConfiguredColumn()]),
    );

    try {
      selectColumnType(harness.container, 0, 'text');
      // Held until confirmed, because this column has settings to lose.
      expect(readColumns(harness.readSchema())[0]).toMatchObject({
        type: 'number',
      });

      confirmModal(harness.container);
      expect(readColumns(harness.readSchema())[0]).toEqual({
        fieldKey: 'qty',
        label: '數量',
        required: false,
        type: 'text',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('retypes a text column to long text with its settings, unasked', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      expandTableRow(harness.container, 0);
      typeInto(harness.container, 'fieldMaxLength', '30');
      selectColumnType(harness.container, 0, 'textarea');

      expect(readColumns(harness.readSchema())[0]).toMatchObject({
        maxLength: 30,
        type: 'textarea',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('edits the row bounds and the add-row label', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      typeInto(harness.container, 'fieldAddRowLabel', '新增品項');
      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldMinRows', '2');
      typeInto(harness.container, 'fieldMaxRows', '5');

      expect(harness.readSchema().fields[0]).toMatchObject({
        addRowLabel: '新增品項',
        maxRows: 5,
        minRows: 2,
      });
    } finally {
      await unmount(harness);
    }
  });

  it('edits a selected column with the shared type-specific settings', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      expandTableRow(harness.container, 0);
      typeInto(harness.container, 'fieldMaxLength', '30');

      expect(readColumns(harness.readSchema())[0]).toMatchObject({
        maxLength: 30,
      });
    } finally {
      await unmount(harness);
    }
  });

  it('offers a DataSource picker for a table column', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([createTableFieldWithSelectColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);

      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldOptionSource"] [data-mock-select-option="demo.cost-centers@1"]',
        ),
      ).not.toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  // ADR 16 §3.4: a column's parameter may read a sibling cell of its own row,
  // which no top-level field can offer.
  it('offers the sibling columns of the row as a binding source', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([createTableFieldWithDynamicColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);

      expect(
        harness.container.querySelector(
          '[data-data-source-parameter="plant"] [data-mock-select-option="__ROW_FIELD__:plant"]',
        ),
      ).not.toBeNull();
      // The hint names the column the designer named, not the stored key.
      expect(harness.container.textContent).toContain('隨同列「工廠」變動');
    } finally {
      await unmount(harness);
    }
  });

  // Changing a column's type replaces its settings, so leaving the panel on
  // another column hides the very fields the change created.
  it('selects the column whose type was just changed', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([createTableFieldWithSelectColumn()]),
    );

    try {
      expandTableRow(harness.container, 0);
      expect(
        readExpandedSettingInput(harness.container, 0, 'columnFieldKey')?.value,
      ).toBe('name');

      selectColumnType(harness.container, 1, 'number');
      confirmModal(harness.container);

      // The settings moved to the row whose type changed, not the one that
      // happened to be open.
      expect(
        readExpandedSettingInput(harness.container, 0, 'columnFieldKey'),
      ).toBeNull();
      expect(
        readExpandedSettingInput(harness.container, 1, 'columnFieldKey')?.value,
      ).toBe('costCenter');
    } finally {
      await unmount(harness);
    }
  });

  // Picking a source is how a designer explores what is available, so it must
  // not cost a prompt each time.
  it('switches the option source without a confirmation', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          fieldKey: 'costCenter',
          label: '成本中心',
          options: [{ label: '選項 A', value: 'option_a' }],
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      selectOption(
        harness.container,
        'fieldOptionSource',
        'demo.cost-centers@1',
      );

      expect(harness.container.querySelector('[data-mock-modal]')).toBeNull();
      expect(harness.readSchema().fields[0]).toMatchObject({
        dataSource: { key: 'demo.cost-centers', version: 1 },
      });
    } finally {
      await unmount(harness);
    }
  });

  it('keeps a fixed value in its own column beside the binding', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      selectBindingOption(harness.container, 'plant', '__CONSTANT__');

      const binding = harness.container.querySelector(
        '[data-data-source-parameter="plant"]',
      );
      const constant = harness.container.querySelector(
        '[data-data-source-constant="plant"]',
      );

      expect(constant).not.toBeNull();
      // Separate cells, not one stacked inside the other.
      expect(binding?.contains(constant ?? null)).toBe(false);
    } finally {
      await unmount(harness);
    }
  });

  it('binds a parameter to an expression written as text', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      selectBindingOption(harness.container, 'plant', '__EXPRESSION__');

      const textarea = harness.container.querySelector(
        '[data-data-source-expression="plant"] textarea',
      ) as HTMLTextAreaElement | null;

      expect(textarea).not.toBeNull();
      setControlValue(textarea as HTMLTextAreaElement, 'form.plant');

      expect(
        (
          readField(harness.readSchema(), 'costCenter') as {
            readonly dataSource: {
              readonly bindings: readonly unknown[];
            };
          }
        ).dataSource.bindings,
      ).toEqual([
        {
          from: { expression: 'form.plant', kind: 'EXPRESSION' },
          parameter: 'plant',
        },
      ]);
    } finally {
      await unmount(harness);
    }
  });

  it('keeps a binding source it does not know instead of rewriting it', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const unknownBinding = {
      from: { kind: 'LOOKUP', table: 'plants' },
      parameter: 'plant',
    };
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: {
            bindings: [unknownBinding],
            key: 'demo.cost-centers',
            version: 1,
          },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');

      expect(harness.container.textContent).toContain('不支援的來源');
      expect(
        (
          readField(harness.readSchema(), 'costCenter') as {
            readonly dataSource: { readonly bindings: readonly unknown[] };
          }
        ).dataSource.bindings,
      ).toEqual([unknownBinding]);
    } finally {
      await unmount(harness);
    }
  });

  it('translates an expression lint line instead of showing its code', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    lintFormSchemaMock.mockResolvedValue({
      errors: [
        'schema.fields[0].dataSource.bindings[0].from.expression: EXPR_FIELD_UNKNOWN missing',
      ],
      valid: false,
    });
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: {
            bindings: [
              {
                from: { expression: 'form.missing', kind: 'EXPRESSION' },
                parameter: 'plant',
              },
            ],
            key: 'demo.cost-centers',
            version: 1,
          },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');

      await act(async (): Promise<void> => {
        clickButton(harness.container, '檢查全部動態選項設定');
      });

      // The shared per-code copy (workflow-lint-errors.ts), placed by the
      // labels the panel shows; no builder-only sentence any more.
      expect(harness.container.textContent).toContain(
        '「成本中心」欄位查詢條件「',
      );
      expect(harness.container.textContent).toContain(
        '的運算式：讀取了表單沒有的欄位「missing」。',
      );
      expect(harness.container.textContent).not.toContain('EXPR_FIELD_UNKNOWN');
    } finally {
      await unmount(harness);
    }
  });

  // A confirmation that warns about losing nothing only teaches people to
  // dismiss confirmations.
  it('retypes a column without confirmation when nothing is configured', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      selectColumnType(harness.container, 0, 'number');

      expect(harness.container.querySelector('[data-mock-modal]')).toBeNull();
      expect(readColumns(harness.readSchema())[0]).toMatchObject({
        type: 'number',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('names what a retype discards when the column carries settings', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithConfiguredColumn()]),
    );

    try {
      selectColumnType(harness.container, 0, 'text');

      expect(harness.container.textContent).toContain(
        '「數量」改為文字後，這一欄的預設值、數值範圍會被捨棄。',
      );
    } finally {
      await unmount(harness);
    }
  });

  // A key can be typed into a duplicate mid-edit, and a selection tracked by
  // key would then jump to the other row — unmounting the very input being
  // typed into, since the key is edited inside the expanded row.
  it('keeps the expanded row on its own column while a duplicate key is typed', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithSelectColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);
      typeIntoExpandedSetting(harness.container, 1, 'columnFieldKey', 'name');

      expect(
        readExpandedSettingInput(harness.container, 0, 'columnFieldKey'),
      ).toBeNull();
      expect(
        readExpandedSettingInput(harness.container, 1, 'columnFieldKey')?.value,
      ).toBe('name');
    } finally {
      await unmount(harness);
    }
  });

  it('keeps a neighbour open when the open column is removed', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithSelectColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);
      clickTableAction(harness.container, '移除此欄', 0);
      confirmModal(harness.container);

      // The second column became the first, and its settings stay open.
      expect(
        readExpandedSettingInput(harness.container, 0, 'columnFieldKey')?.value,
      ).toBe('costCenter');
    } finally {
      await unmount(harness);
    }
  });

  // The publish lint speaks in schema paths and parameter keys; the designer is
  // looking at labels, so the builder has to translate before showing it.
  it('names the field, column and parameter when the lint rejects a binding', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([
      {
        ...createDescriptor(),
        parameters: [
          { key: 'plant', label: '廠別', required: true, type: 'STRING' },
        ],
      },
    ]);
    lintFormSchemaMock.mockResolvedValue({
      errors: [
        'schema.fields[0].columns[1].dataSource.bindings missing required parameter: plant',
      ],
      valid: false,
    });
    const harness = await mountBuilder(
      createSchema([createTableFieldWithUnboundDynamicColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);

      await act(async (): Promise<void> => {
        clickButton(harness.container, '檢查全部動態選項設定');
      });

      expect(harness.container.textContent).toContain(
        '「請購明細」表格的「成本中心」欄尚未指定必要參數「廠別」的來源',
      );
      expect(harness.container.textContent).not.toContain('schema.fields[0]');
    } finally {
      await unmount(harness);
    }
  });

  it('binds a column parameter to a sibling column', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([createTableFieldWithUnboundDynamicColumn()]),
    );

    try {
      expandTableRow(harness.container, 1);
      selectBindingOption(harness.container, 'plant', '__ROW_FIELD__:plant');

      expect(readColumns(harness.readSchema())[1]).toMatchObject({
        dataSource: {
          bindings: [
            {
              from: { columnKey: 'plant', kind: 'ROW_FIELD' },
              parameter: 'plant',
            },
          ],
        },
      });
    } finally {
      await unmount(harness);
    }
  });

  it('does not offer a row binding for a top-level field', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'plant', label: '工廠', required: false, type: 'text' },
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');

      const options = [
        ...harness.container.querySelectorAll(
          '[data-data-source-parameter="plant"] [data-mock-select-option]',
        ),
      ].map((option) => option.getAttribute('data-mock-select-option'));

      expect(options).toContain('plant');
      expect(
        options.some((option) => option?.startsWith('__ROW_FIELD__')),
      ).toBe(false);
    } finally {
      await unmount(harness);
    }
  });

  it('keeps a top-level field DataSource picker', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          fieldKey: 'level',
          label: '層級',
          options: [{ label: '選項 A', value: 'option_a' }],
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldOptionSource"]',
        ),
      ).not.toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  // A column can bind to a top-level field, so removing that field has to warn
  // about the column too — otherwise the binding is left dangling until publish.
  it('names an affected table column when removing the field it binds', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'plant', label: '工廠', required: false, type: 'text' },
        createTableFieldWithFieldBoundColumn(),
      ]),
    );

    try {
      const remove = harness.container.querySelector(
        '[data-form-builder-field-key="plant"] [data-mock-button="刪除"]',
      ) as HTMLButtonElement | null;
      expect(remove).not.toBeNull();

      act((): void => {
        remove?.click();
      });

      expect(harness.container.textContent).toContain('items.costCenter');
      // Still gated behind the confirmation, so nothing is lost yet.
      expect(harness.readSchema().fields).toHaveLength(2);
    } finally {
      await unmount(harness);
    }
  });

  // Two columns can share a key mid-edit; filtering by key deleted both.
  it('removes only the column at the chosen position', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithDuplicateKeys()]),
    );

    try {
      clickTableAction(harness.container, '移除此欄', 0);
      confirmModal(harness.container);

      expect(readColumns(harness.readSchema())).toHaveLength(1);
      expect(readColumns(harness.readSchema())[0]).toMatchObject({
        label: '第二欄',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('switches a table to a list with details and back', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([createTableFieldWithSelectColumn()]),
    );
    const pick = (fieldName: string, optionId: string): void =>
      act((): void => {
        (
          harness.container.querySelector(
            `[data-mock-form-field="${fieldName}"] [data-mock-select-option="${optionId}"]`,
          ) as HTMLButtonElement
        ).click();
      });

    try {
      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldTableSummaryColumns"]',
        ),
      ).toBeNull();

      pick('fieldTableDisplay', 'list');

      expect(readField(harness.readSchema(), 'items').masterDetail).toEqual({
        summaryColumnKeys: ['name', 'costCenter'],
      });

      pick('fieldTableDisplay', 'grid');

      expect(readField(harness.readSchema(), 'items')).not.toHaveProperty(
        'masterDetail',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('keeps the master-detail summary columns in step when a column is renamed or removed', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        {
          columns: [
            { fieldKey: 'name', label: '品項', required: true, type: 'text' },
            { fieldKey: 'memo', label: '備註', required: false, type: 'text' },
          ],
          fieldKey: 'items',
          label: '請購明細',
          masterDetail: { summaryColumnKeys: ['memo', 'name'] },
          minRows: 1,
          required: false,
          type: 'table',
        },
      ]),
    );

    try {
      expandTableRow(harness.container, 0);
      typeIntoExpandedSetting(harness.container, 0, 'columnFieldKey', 'title');

      expect(readField(harness.readSchema(), 'items').masterDetail).toEqual({
        summaryColumnKeys: ['memo', 'title'],
      });

      // Typing a key through another column's key keeps both entries. While
      // the keys are equal the list cannot tell which entry is whose, so the
      // two may trade places, but neither is lost.
      expandTableRow(harness.container, 1);
      typeIntoExpandedSetting(harness.container, 1, 'columnFieldKey', 'title');
      typeIntoExpandedSetting(harness.container, 1, 'columnFieldKey', 'memo2');

      expect(readField(harness.readSchema(), 'items').masterDetail).toEqual({
        summaryColumnKeys: ['title', 'memo2'],
      });

      clickTableAction(harness.container, '移除此欄', 1);
      confirmModal(harness.container);

      expect(readField(harness.readSchema(), 'items').masterDetail).toEqual({
        summaryColumnKeys: ['title'],
      });
    } finally {
      await unmount(harness);
    }
  });

  it('renames a field key and keeps the ui schema layout aligned', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
      ]),
    );

    try {
      typeInto(harness.container, 'fieldKey', 'purpose');

      expect(harness.readSchema().fields[0]?.fieldKey).toBe('purpose');
      expect(harness.readUiSchema().layout[0]?.fieldKey).toBe('purpose');
    } finally {
      await unmount(harness);
    }
  });

  // ADR 27 §8: a dynamic source keeps a fixed default while nothing feeds it.
  it('keeps a fixed default on a dynamic source with no dependencies', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      typeInto(harness.container, 'fieldDefaultValue', 'option_a');

      expect(harness.readSchema().fields[0]).toMatchObject({
        dataSource: { key: 'demo.cost-centers', version: 1 },
        defaultValue: 'option_a',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('commits a multi-value dynamic default when the text leaves the field', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'multiple',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      const textarea = harness.container.querySelector(
        '[data-mock-form-field="fieldDefaultValue"] textarea',
      ) as HTMLTextAreaElement | null;

      if (!textarea) {
        throw new Error('The default value textarea was not rendered.');
      }

      setControlValue(textarea, 'a\nb');
      act((): void => {
        textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      });

      expect(harness.readSchema().fields[0]).toMatchObject({
        defaultValue: ['a', 'b'],
      });
    } finally {
      await unmount(harness);
    }
  });

  it('disables the default value of a dynamic source that depends on another field', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'plant', label: '工廠', required: false, type: 'text' },
        {
          dataSource: {
            bindings: [
              {
                from: { fieldKey: 'plant', kind: 'FIELD' },
                parameter: 'plant',
              },
            ],
            key: 'demo.cost-centers',
            version: 1,
          },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      const input = harness.container.querySelector(
        '[data-mock-form-field="fieldDefaultValue"] input',
      ) as HTMLInputElement | null;

      expect(input?.disabled).toBe(true);
      expect(harness.container.textContent).toContain('選項依賴其他欄位的值');
    } finally {
      await unmount(harness);
    }
  });

  it('binds a dependency without a prompt when the field has no default', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'plant', label: '工廠', required: false, type: 'text' },
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      selectBindingOption(harness.container, 'plant', 'plant');

      expect(harness.container.querySelector('[data-mock-modal]')).toBeNull();
      expect(harness.readSchema().fields[1]).toMatchObject({
        dataSource: {
          bindings: [
            { from: { fieldKey: 'plant', kind: 'FIELD' }, parameter: 'plant' },
          ],
        },
      });
    } finally {
      await unmount(harness);
    }
  });

  // The dependency clears the default, so the designer asks before dropping it.
  it('asks before a new dependency drops the fixed default of a field', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        { fieldKey: 'plant', label: '工廠', required: false, type: 'text' },
        {
          dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
          defaultValue: 'option_a',
          fieldKey: 'costCenter',
          label: '成本中心',
          mode: 'single',
          required: false,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'costCenter');
      selectBindingOption(harness.container, 'plant', 'plant');

      expect(harness.container.textContent).toContain(
        '選項來源改為依賴其他欄位的值後',
      );
      expect(harness.readSchema().fields[1]).toMatchObject({
        defaultValue: 'option_a',
      });

      confirmModal(harness.container);

      expect(harness.readSchema().fields[1]?.defaultValue).toBeUndefined();
      expect(harness.readSchema().fields[1]).toMatchObject({
        dataSource: {
          bindings: [
            { from: { fieldKey: 'plant', kind: 'FIELD' }, parameter: 'plant' },
          ],
        },
      });
    } finally {
      await unmount(harness);
    }
  });

  it('asks before a row binding drops the fixed default of a table column', async (): Promise<void> => {
    listDataSourcesMock.mockResolvedValue([createDescriptor()]);
    const harness = await mountBuilder(
      createSchema([
        {
          columns: [
            { fieldKey: 'plant', label: '工廠', required: true, type: 'text' },
            {
              dataSource: {
                bindings: [],
                key: 'demo.cost-centers',
                version: 1,
              },
              defaultValue: 'option_a',
              fieldKey: 'costCenter',
              label: '成本中心',
              mode: 'single',
              required: false,
              type: 'select',
            },
          ],
          fieldKey: 'items',
          label: '請購明細',
          required: false,
          type: 'table',
        },
      ]),
    );

    try {
      expandTableRow(harness.container, 1);
      selectBindingOption(harness.container, 'plant', '__ROW_FIELD__:plant');

      expect(harness.container.textContent).toContain(
        '選項來源改為依賴其他欄位的值後',
      );
      expect(readColumns(harness.readSchema())[1]).toMatchObject({
        defaultValue: 'option_a',
      });

      confirmModal(harness.container);

      expect(
        readColumns(harness.readSchema())[1]?.defaultValue,
      ).toBeUndefined();
      expect(readColumns(harness.readSchema())[1]).toMatchObject({
        dataSource: {
          bindings: [
            {
              from: { columnKey: 'plant', kind: 'ROW_FIELD' },
              parameter: 'plant',
            },
          ],
        },
      });
    } finally {
      await unmount(harness);
    }
  });
});

describe('FormBuilderView date rules', () => {
  const dateTime = (
    fieldKey: string,
    label: string,
    extra: Readonly<Record<string, unknown>> = {},
  ): Readonly<Record<string, unknown>> => ({
    fieldKey,
    label,
    required: false,
    type: 'datetime',
    ...extra,
  });
  const dateFields = (): readonly unknown[] => [
    dateTime('startAt', '開始日期時間'),
    dateTime('endAt', '結束日期時間'),
    { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
    {
      fieldKey: 'returnOn',
      label: '返回日',
      required: false,
      type: 'date',
    },
  ];
  const entriesTable = (
    extra: Readonly<Record<string, unknown>> = {},
  ): Readonly<Record<string, unknown>> => ({
    columns: [
      { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
      dateTime('from', '開始日期時間'),
      dateTime('to', '結束日期時間'),
    ],
    fieldKey: 'items',
    label: '申請明細',
    required: false,
    type: 'table',
    ...extra,
  });

  beforeEach((): void => {
    listDataSourcesMock.mockResolvedValue([]);
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('sets 必須晚於 from the fields of the same type, with 可以相等 and a message', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema(dateFields()));

    try {
      selectField(harness.container, 'endAt');
      openTab(harness.container, 'validation');

      // Only the other date-time field is offered: not itself, not a date
      // field, not a text field.
      const offered = [
        ...harness.container.querySelectorAll(
          '[data-mock-form-field="fieldAfter"] [data-mock-select-option]',
        ),
      ].map((option) => option.getAttribute('data-mock-select-option'));

      expect(offered).toEqual(['__none__', 'startAt']);

      selectOption(harness.container, 'fieldAfter', 'startAt');
      expect(readField(harness.readSchema(), 'endAt')).toMatchObject({
        after: { fieldKey: 'startAt' },
      });
      expect(readField(harness.readSchema(), 'endAt').after).not.toHaveProperty(
        'allowEqual',
      );

      toggleSetting(harness.container, 'fieldAfterAllowEqual');
      typeInto(harness.container, 'fieldAfterErrorMessage', '結束要晚於開始');
      expect(readField(harness.readSchema(), 'endAt').after).toEqual({
        allowEqual: true,
        errorMessage: '結束要晚於開始',
        fieldKey: 'startAt',
      });

      selectOption(harness.container, 'fieldAfter', '__none__');
      expect(readField(harness.readSchema(), 'endAt')).not.toHaveProperty(
        'after',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('sets 最早可選 in months and days, and drops it when both are cleared', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema(dateFields()));

    try {
      selectField(harness.container, 'startAt');
      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldEarliestMonthsAgo', '2');
      typeInto(harness.container, 'fieldEarliestDaysAgo', '3');
      typeInto(
        harness.container,
        'fieldEarliestErrorMessage',
        '不可補超過兩個月',
      );

      expect(readField(harness.readSchema(), 'startAt').earliest).toEqual({
        daysAgo: 3,
        errorMessage: '不可補超過兩個月',
        monthsAgo: 2,
      });

      typeInto(harness.container, 'fieldEarliestMonthsAgo', '');
      expect(readField(harness.readSchema(), 'startAt').earliest).toEqual({
        daysAgo: 3,
        errorMessage: '不可補超過兩個月',
      });

      typeInto(harness.container, 'fieldEarliestDaysAgo', '');
      expect(readField(harness.readSchema(), 'startAt')).not.toHaveProperty(
        'earliest',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('holds 最早可選 to the most the schema allows', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema(dateFields()));

    try {
      selectField(harness.container, 'startAt');
      openTab(harness.container, 'validation');
      typeInto(harness.container, 'fieldEarliestMonthsAgo', '99999');
      typeInto(harness.container, 'fieldEarliestDaysAgo', '999999');

      expect(readField(harness.readSchema(), 'startAt').earliest).toEqual({
        daysAgo: 36_500,
        monthsAgo: 1200,
      });
      expect(readControlMax(harness.container, 'fieldEarliestMonthsAgo')).toBe(
        '1200',
      );
      expect(readControlMax(harness.container, 'fieldEarliestDaysAgo')).toBe(
        '36500',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('keeps 必須晚於 on a renamed field and drops it when that field is deleted', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        dateTime('startAt', '開始日期時間'),
        dateTime('endAt', '結束日期時間', { after: { fieldKey: 'startAt' } }),
      ]),
    );

    try {
      selectField(harness.container, 'startAt');
      typeInto(harness.container, 'fieldKey', 'beginAt');
      expect(readField(harness.readSchema(), 'endAt').after).toEqual({
        fieldKey: 'beginAt',
      });

      clickButton(harness.container, '刪除');
      expect(
        harness.readSchema().fields.map((field) => field.fieldKey),
      ).toEqual(['endAt']);
      expect(readField(harness.readSchema(), 'endAt')).not.toHaveProperty(
        'after',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('turns 各列時間不可重疊 on with the first two date columns, and sets group, start, end and message', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([entriesTable()]));

    try {
      openTab(harness.container, 'validation');
      toggleSetting(harness.container, 'fieldNoOverlap');
      expect(readField(harness.readSchema(), 'items').noOverlap).toEqual({
        endColumnKey: 'to',
        groupColumnKeys: [],
        startColumnKey: 'from',
      });

      selectOption(harness.container, 'fieldNoOverlapGroups', 'who');
      typeInto(
        harness.container,
        'fieldNoOverlapErrorMessage',
        '同一人不可重疊',
      );
      expect(readField(harness.readSchema(), 'items').noOverlap).toEqual({
        endColumnKey: 'to',
        errorMessage: '同一人不可重疊',
        groupColumnKeys: ['who'],
        startColumnKey: 'from',
      });

      // The start and end columns are not offered as group columns.
      const groups = [
        ...harness.container.querySelectorAll(
          '[data-mock-form-field="fieldNoOverlapGroups"] [data-mock-select-option]',
        ),
      ].map((option) => option.getAttribute('data-mock-select-option'));
      expect(groups).toEqual(['who']);

      selectOption(harness.container, 'fieldNoOverlapGroups', 'who');
      expect(readField(harness.readSchema(), 'items').noOverlap).toMatchObject({
        groupColumnKeys: [],
      });

      toggleSetting(harness.container, 'fieldNoOverlap');
      expect(readField(harness.readSchema(), 'items')).not.toHaveProperty(
        'noOverlap',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('cannot turn 各列時間不可重疊 on without two columns of one date type', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        {
          columns: [
            dateTime('from', '開始日期時間'),
            { fieldKey: 'day', label: '日', required: false, type: 'date' },
          ],
          fieldKey: 'items',
          label: '申請明細',
          required: false,
          type: 'table',
        },
      ]),
    );

    try {
      openTab(harness.container, 'validation');

      expect(
        harness.container.querySelector(
          '[data-mock-form-field="fieldNoOverlap"] input',
        ),
      ).toHaveProperty('disabled', true);
      expect(harness.container.textContent).toContain('需要至少兩個同型的欄');
    } finally {
      await unmount(harness);
    }
  });

  it('keeps the rule through a column rename and removal', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        entriesTable({
          noOverlap: {
            endColumnKey: 'to',
            groupColumnKeys: ['who'],
            startColumnKey: 'from',
          },
        }),
      ]),
    );

    try {
      expandTableRow(harness.container, 1);
      typeIntoExpandedSetting(harness.container, 1, 'columnFieldKey', 'begin');
      expandTableRow(harness.container, 0);
      typeIntoExpandedSetting(harness.container, 0, 'columnFieldKey', 'person');

      expect(readField(harness.readSchema(), 'items').noOverlap).toEqual({
        endColumnKey: 'to',
        groupColumnKeys: ['person'],
        startColumnKey: 'begin',
      });

      clickTableAction(harness.container, '移除此欄', 0);
      confirmModal(harness.container);
      expect(readField(harness.readSchema(), 'items').noOverlap).toEqual({
        endColumnKey: 'to',
        groupColumnKeys: [],
        startColumnKey: 'begin',
      });

      clickTableAction(harness.container, '移除此欄', 1);
      confirmModal(harness.container);
      expect(readField(harness.readSchema(), 'items')).not.toHaveProperty(
        'noOverlap',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('brings an end column of the same type along when the start moves to another date type', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        entriesTable({
          columns: [
            { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
            dateTime('from', '開始日期時間'),
            dateTime('to', '結束日期時間'),
            { fieldKey: 'day1', label: '起日', required: false, type: 'date' },
            { fieldKey: 'day2', label: '迄日', required: false, type: 'date' },
          ],
          noOverlap: {
            endColumnKey: 'to',
            groupColumnKeys: ['who', 'day1'],
            startColumnKey: 'from',
          },
        }),
      ]),
    );

    try {
      openTab(harness.container, 'validation');
      selectOption(harness.container, 'fieldNoOverlapStart', 'day1');

      expect(readField(harness.readSchema(), 'items').noOverlap).toEqual({
        endColumnKey: 'day2',
        groupColumnKeys: ['who'],
        startColumnKey: 'day1',
      });
    } finally {
      await unmount(harness);
    }
  });

  it('names the date rules a retype discards, and drops them once confirmed', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        entriesTable({
          columns: [
            { fieldKey: 'who', label: '申請人', required: false, type: 'text' },
            dateTime('from', '開始日期時間'),
            dateTime('to', '結束日期時間', {
              after: { fieldKey: 'from' },
              earliest: { daysAgo: 3 },
            }),
          ],
          noOverlap: {
            endColumnKey: 'to',
            groupColumnKeys: ['who'],
            startColumnKey: 'from',
          },
        }),
      ]),
    );

    try {
      selectColumnType(harness.container, 1, 'text');
      expect(harness.container.textContent).toContain(
        '「開始日期時間」改為文字後，這一欄的各列時間不可重疊的設定會被捨棄。',
      );
      confirmModal(harness.container);
      expect(readField(harness.readSchema(), 'items')).not.toHaveProperty(
        'noOverlap',
      );
      // The end column's `after` named the start column, now text.
      expect(readColumns(harness.readSchema())[2]).not.toHaveProperty('after');

      selectColumnType(harness.container, 2, 'text');
      expect(harness.container.textContent).toContain(
        '「結束日期時間」改為文字後，這一欄的日期限制會被捨棄。',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('sets 必須晚於 on a table column from the other columns of the table, and follows a rename', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([entriesTable()]));

    try {
      expandTableRow(harness.container, 2);
      selectExpandedOption(harness.container, 2, 'fieldAfter', 'from');
      expect(readColumns(harness.readSchema())[2]).toMatchObject({
        after: { fieldKey: 'from' },
      });

      expandTableRow(harness.container, 1);
      typeIntoExpandedSetting(harness.container, 1, 'columnFieldKey', 'begin');
      expect(readColumns(harness.readSchema())[2]).toMatchObject({
        after: { fieldKey: 'begin' },
      });
    } finally {
      await unmount(harness);
    }
  });
});

async function mountBuilder(value: {
  readonly schema: FormDefinitionSchema;
  readonly uiSchema: FormUiSchema;
}): Promise<BuilderHarness> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  let latest = value;

  await act(async (): Promise<void> => {
    root.render(
      <FormBuilderView
        onChange={(next): void => {
          latest = next;
        }}
        value={value}
      />,
    );
  });

  return {
    container,
    readSchema: (): FormDefinitionSchema => latest.schema,
    readUiSchema: (): FormUiSchema => latest.uiSchema,
    root,
  };
}

async function unmount(harness: BuilderHarness): Promise<void> {
  await act(async (): Promise<void> => {
    harness.root.unmount();
  });
  harness.container.remove();
}

function createSchema(fields: readonly unknown[]): {
  readonly schema: FormDefinitionSchema;
  readonly uiSchema: FormUiSchema;
} {
  return {
    schema: {
      fields: fields as FormDefinitionSchema['fields'],
      schemaVersion: 1,
    },
    uiSchema: {
      layout: (fields as readonly { readonly fieldKey: string }[]).map(
        (field) => ({ fieldKey: field.fieldKey, width: 'HALF' as const }),
      ),
      schemaVersion: 1,
    },
  };
}

function readFormFieldNames(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll('[data-mock-form-field]')].map(
    (element) => element.getAttribute('data-mock-form-field') ?? '',
  );
}

function readField(
  schema: FormDefinitionSchema,
  fieldKey: string,
): Readonly<Record<string, unknown>> {
  const field = schema.fields.find(
    (candidate) => candidate.fieldKey === fieldKey,
  );

  if (!field) {
    throw new Error(`Field ${fieldKey} is missing from the schema.`);
  }

  return field as unknown as Readonly<Record<string, unknown>>;
}

function createTableField(): unknown {
  return {
    columns: [
      { fieldKey: 'name', label: '品項', required: true, type: 'text' },
    ],
    fieldKey: 'items',
    label: '請購明細',
    minRows: 1,
    required: false,
    type: 'table',
  };
}

function createDescriptor(): Parameters<
  typeof listDataSourcesMock.mockResolvedValue
>[0][number] {
  return {
    description: null,
    key: 'demo.cost-centers',
    label: '成本中心',
    maximumResultCount: 20,
    minimumSearchLength: 0,
    pageSize: 20,
    paginationMode: 'NONE',
    parameters: [{ key: 'plant', required: true, type: 'STRING' }],
    revalidationPolicy: 'WHEN_VALUE_OR_BINDINGS_CHANGE',
    returnsCompleteList: true,
    supportedControls: ['autocomplete', 'checkbox', 'radio', 'select'],
    supportsSearch: false,
    version: 1,
  };
}

function createTableFieldWithConfiguredColumn(): unknown {
  return {
    columns: [
      {
        defaultValue: 3,
        fieldKey: 'qty',
        label: '數量',
        maximum: 10,
        minimum: 1,
        required: false,
        type: 'number',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithSelectColumn(): unknown {
  return {
    columns: [
      { fieldKey: 'name', label: '品項', required: true, type: 'text' },
      {
        fieldKey: 'costCenter',
        label: '成本中心',
        mode: 'single',
        options: [{ label: '選項 A', value: 'option_a' }],
        required: false,
        type: 'select',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithDynamicColumn(): unknown {
  return {
    columns: [
      { fieldKey: 'plant', label: '工廠', required: true, type: 'text' },
      {
        dataSource: {
          bindings: [
            {
              from: { columnKey: 'plant', kind: 'ROW_FIELD' },
              parameter: 'plant',
            },
          ],
          key: 'demo.cost-centers',
          version: 1,
        },
        fieldKey: 'costCenter',
        label: '成本中心',
        mode: 'single',
        required: false,
        type: 'select',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithUnboundDynamicColumn(): unknown {
  return {
    columns: [
      { fieldKey: 'plant', label: '工廠', required: true, type: 'text' },
      {
        dataSource: { bindings: [], key: 'demo.cost-centers', version: 1 },
        fieldKey: 'costCenter',
        label: '成本中心',
        mode: 'single',
        required: false,
        type: 'select',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithFieldBoundColumn(): unknown {
  return {
    columns: [
      { fieldKey: 'name', label: '品項', required: true, type: 'text' },
      {
        dataSource: {
          bindings: [
            { from: { fieldKey: 'plant', kind: 'FIELD' }, parameter: 'plant' },
          ],
          key: 'demo.cost-centers',
          version: 1,
        },
        fieldKey: 'costCenter',
        label: '成本中心',
        mode: 'single',
        required: false,
        type: 'select',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithDuplicateKeys(): unknown {
  return {
    columns: [
      { fieldKey: 'dup', label: '第一欄', required: false, type: 'text' },
      { fieldKey: 'dup', label: '第二欄', required: false, type: 'text' },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function createTableFieldWithRowBinding(): unknown {
  return {
    columns: [
      { fieldKey: 'plant', label: '工廠', required: true, type: 'text' },
      {
        dataSource: {
          bindings: [
            {
              from: { columnKey: 'plant', kind: 'ROW_FIELD' },
              parameter: 'plant',
            },
          ],
          key: 'demo.cost-centers',
          version: 1,
        },
        fieldKey: 'costCenter',
        label: '成本中心',
        mode: 'single',
        required: false,
        type: 'select',
      },
    ],
    fieldKey: 'items',
    label: '請購明細',
    required: false,
    type: 'table',
  };
}

function readColumns(
  schema: FormDefinitionSchema,
): readonly Readonly<Record<string, unknown>>[] {
  const columns = readField(schema, 'items').columns;

  if (!Array.isArray(columns)) {
    throw new Error('The table field carries no columns.');
  }

  return columns as readonly Readonly<Record<string, unknown>>[];
}

function readColumnKeys(schema: FormDefinitionSchema): readonly string[] {
  return readColumns(schema).map((column) => String(column.fieldKey));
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

function openTableRow(container: HTMLElement, rowIndex: number): void {
  if (
    !container.querySelector(
      `[data-mock-table-row="${rowIndex}"] [data-mock-table-expanded]`,
    )
  ) {
    expandTableRow(container, rowIndex);
  }
}

function selectColumnType(
  container: HTMLElement,
  rowIndex: number,
  optionId: string,
): void {
  openTableRow(container, rowIndex);

  const option = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-expanded] [data-mock-form-field="columnType"] [data-mock-select-option="${optionId}"]`,
  ) as HTMLButtonElement | null;

  if (!option) {
    throw new Error(`Type ${optionId} of column ${rowIndex} is missing.`);
  }

  act((): void => {
    option.click();
  });
}

function confirmModal(container: HTMLElement): void {
  const confirm = container.querySelector(
    '[data-mock-modal-confirm]',
  ) as HTMLButtonElement | null;

  if (!confirm) {
    throw new Error('No confirmation modal is open.');
  }

  act((): void => {
    confirm.click();
  });
}

function readOptionValues(
  schema: FormDefinitionSchema,
  fieldKey: string,
): readonly string[] {
  const options = readField(schema, fieldKey).options;

  return Array.isArray(options)
    ? options.map((option) => (option as { readonly value: string }).value)
    : [];
}

function typeInto(
  container: HTMLElement,
  fieldName: string,
  value: string,
): void {
  const input = container.querySelector(
    `[data-mock-form-field="${fieldName}"] input, [data-mock-form-field="${fieldName}"] textarea`,
  ) as HTMLInputElement | HTMLTextAreaElement | null;

  if (!input) {
    throw new Error(`Settings control ${fieldName} was not rendered.`);
  }

  setControlValue(input, value);
}

function readControlMax(
  container: HTMLElement,
  fieldName: string,
): string | null {
  const input = container.querySelector(
    `[data-mock-form-field="${fieldName}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(`Settings control ${fieldName} was not rendered.`);
  }

  return input.getAttribute('data-mock-max');
}

function toggleSetting(container: HTMLElement, fieldName: string): void {
  const input = container.querySelector(
    `[data-mock-form-field="${fieldName}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(`Settings toggle ${fieldName} was not rendered.`);
  }

  act((): void => {
    input.click();
  });
}

function typeIntoExpandedSetting(
  container: HTMLElement,
  rowIndex: number,
  fieldName: string,
  value: string,
): void {
  const input = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-expanded] [data-mock-form-field="${fieldName}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(
      `Expanded setting ${fieldName} of row ${rowIndex} is missing.`,
    );
  }

  setControlValue(input, value);
}

function readExpandedSettingInput(
  container: HTMLElement,
  rowIndex: number,
  fieldName: string,
): HTMLInputElement | null {
  return container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-expanded] [data-mock-form-field="${fieldName}"] input`,
  );
}

function typeIntoTableCell(
  container: HTMLElement,
  cellKey: string,
  rowIndex: number,
  value: string,
): void {
  const input = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-cell="${cellKey}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(`Table cell ${cellKey} row ${rowIndex} was not rendered.`);
  }

  setControlValue(input, value);
}

/**
 * React tracks an input's value internally, so assigning `.value` directly is
 * invisible to it; going through the native setter is what makes the synthetic
 * change event fire.
 */
function setControlValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;

  act((): void => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(
      element,
      value,
    );
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function selectBindingOption(
  container: HTMLElement,
  parameterKey: string,
  optionId: string,
): void {
  const option = container.querySelector(
    `[data-data-source-parameter="${parameterKey}"] [data-mock-select-option="${optionId}"]`,
  ) as HTMLButtonElement | null;

  if (!option) {
    throw new Error(
      `Binding option ${optionId} of ${parameterKey} is missing.`,
    );
  }

  act((): void => {
    option.click();
  });
}

function selectOption(
  container: HTMLElement,
  fieldName: string,
  optionId: string,
): void {
  const option = container.querySelector(
    `[data-mock-form-field="${fieldName}"] [data-mock-select-option="${optionId}"]`,
  ) as HTMLButtonElement | null;

  if (!option) {
    throw new Error(`Option ${optionId} of ${fieldName} was not rendered.`);
  }

  act((): void => {
    option.click();
  });
}

function selectExpandedOption(
  container: HTMLElement,
  rowIndex: number,
  fieldName: string,
  optionId: string,
): void {
  const option = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-expanded] [data-mock-form-field="${fieldName}"] [data-mock-select-option="${optionId}"]`,
  ) as HTMLButtonElement | null;

  if (!option) {
    throw new Error(
      `Option ${optionId} of ${fieldName} in row ${rowIndex} was not rendered.`,
    );
  }

  act((): void => {
    option.click();
  });
}

function openTab(container: HTMLElement, tabKey: string): void {
  const tab = container.querySelector(
    `[data-mock-tab="${tabKey}"]`,
  ) as HTMLButtonElement | null;

  if (!tab) {
    throw new Error(`Settings tab ${tabKey} was not rendered.`);
  }

  act((): void => {
    tab.click();
  });
}

function selectField(container: HTMLElement, fieldKey: string): void {
  const block = container.querySelector(
    `[data-form-builder-field-key="${fieldKey}"]`,
  ) as HTMLElement | null;

  if (!block) {
    throw new Error(`Field block ${fieldKey} was not rendered.`);
  }

  act((): void => {
    block.click();
  });
}

function clickButton(container: HTMLElement, label: string): void {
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

function expandTableRow(container: HTMLElement, rowIndex: number): void {
  const toggle = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-expand]`,
  ) as HTMLButtonElement | null;

  if (!toggle) {
    throw new Error(`Row ${rowIndex} has no expand toggle.`);
  }

  act((): void => {
    toggle.click();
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

function dropField(result: {
  readonly destination: {
    readonly droppableId: string;
    readonly index: number;
  } | null;
  readonly draggableId: string;
  readonly source: { readonly droppableId: string; readonly index: number };
}): void {
  const handler = (
    globalThis as unknown as {
      readonly __bpmFormBuilderDragEnd?: (value: unknown) => void;
    }
  ).__bpmFormBuilderDragEnd;

  act((): void => {
    // A keyboard drop: the library reports its own destination index, as no
    // pointer position exists to work one out from.
    handler?.({ ...result, mode: 'SNAP', reason: 'DROP' });
  });
}

function clickRadioOption(
  container: HTMLElement,
  groupName: string,
  optionId: string,
): void {
  const option = container.querySelector(
    `[data-mock-radio-group="${groupName}"] [data-mock-radio-option="${optionId}"]`,
  ) as HTMLButtonElement | null;

  if (!option) {
    throw new Error(`Radio option ${optionId} of ${groupName} is missing.`);
  }

  act((): void => {
    option.click();
  });
}

function clickConditionSelect(
  container: HTMLElement,
  optionId: string,
  index = 0,
): void {
  const options = container.querySelectorAll(
    `[data-mock-select-option="${optionId}"]`,
  );
  const option = options[index] as HTMLButtonElement | undefined;

  if (!option) {
    throw new Error(`Select option ${optionId} #${index} is missing.`);
  }

  act((): void => {
    option.click();
  });
}

/** The select a 「何時…」 group renders, found by its aria-label. */
function readRuleSelect(container: HTMLElement, label: string): HTMLElement {
  const select = container.querySelector<HTMLElement>(
    `[data-mock-select-label="${label}"]`,
  );

  if (!select) {
    throw new Error(`Select ${label} was not rendered.`);
  }

  return select;
}

function clickRuleOption(
  container: HTMLElement,
  label: string,
  optionId: string,
): void {
  const option = readRuleSelect(container, label).querySelector<HTMLElement>(
    `[data-mock-select-option="${optionId}"]`,
  );

  if (!option) {
    throw new Error(`Option ${optionId} of ${label} is missing.`);
  }

  act((): void => {
    option.click();
  });
}

describe('FormBuilderView three-pane layout', () => {
  beforeEach((): void => {
    listDataSourcesMock.mockResolvedValue([]);
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  const textField = (
    fieldKey: string,
    label: string,
  ): FormDefinitionSchema['fields'][number] => ({
    fieldKey,
    label,
    required: false,
    type: 'text',
  });

  it('drops a library item into the canvas at the chosen position', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([textField('a', '甲'), textField('b', '乙')]),
    );

    try {
      dropField({
        destination: { droppableId: 'form-builder-fields', index: 1 },
        draggableId: 'library:date',
        source: { droppableId: 'form-builder-library', index: 4 },
      });

      expect(harness.readSchema().fields.map((field) => field.type)).toEqual([
        'text',
        'date',
        'text',
      ]);
      expect(
        harness.readUiSchema().layout.map((item) => item.fieldKey),
      ).toEqual(harness.readSchema().fields.map((field) => field.fieldKey));
    } finally {
      await unmount(harness);
    }
  });

  it('appends a library drop made on the bottom drop zone', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([textField('a', '甲')]));

    try {
      dropField({
        destination: { droppableId: 'form-builder-drop-zone', index: 0 },
        draggableId: 'library:number',
        source: { droppableId: 'form-builder-library', index: 2 },
      });

      expect(harness.readSchema().fields.map((field) => field.type)).toEqual([
        'text',
        'number',
      ]);
    } finally {
      await unmount(harness);
    }
  });

  it('reorders canvas fields and moves one to the end through the drop zone', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('a', '甲'),
        textField('b', '乙'),
        textField('c', '丙'),
      ]),
    );

    try {
      dropField({
        destination: { droppableId: 'form-builder-fields', index: 2 },
        draggableId: 'a',
        source: { droppableId: 'form-builder-fields', index: 0 },
      });
      expect(
        harness.readSchema().fields.map((field) => field.fieldKey),
      ).toEqual(['b', 'c', 'a']);

      dropField({
        destination: { droppableId: 'form-builder-drop-zone', index: 0 },
        draggableId: 'b',
        source: { droppableId: 'form-builder-fields', index: 0 },
      });
      expect(
        harness.readSchema().fields.map((field) => field.fieldKey),
      ).toEqual(['c', 'a', 'b']);
      expect(
        harness.readUiSchema().layout.map((item) => item.fieldKey),
      ).toEqual(['c', 'a', 'b']);
    } finally {
      await unmount(harness);
    }
  });

  it('changes the width of the selected field from its floating toolbar', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([textField('a', '甲')]));

    try {
      clickRadioOption(harness.container, 'formBuilderFieldWidth', 'THIRD');
      expect(harness.readUiSchema().layout[0]?.width).toBe('THIRD');

      clickRadioOption(harness.container, 'formBuilderFieldWidth', 'FULL');
      expect(harness.readUiSchema().layout[0]?.width).toBe('FULL');
    } finally {
      await unmount(harness);
    }
  });

  it('keeps a table field full width', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([createTableField()]));

    try {
      const half = harness.container.querySelector(
        '[data-mock-radio-group="formBuilderFieldWidth"] [data-mock-radio-option="HALF"]',
      ) as HTMLButtonElement | null;

      expect(half?.disabled).toBe(true);
    } finally {
      await unmount(harness);
    }
  });

  it('duplicates the selected field right after it under a new key', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { ...textField('a', '甲'), filterable: true },
        textField('b', '乙'),
      ]),
    );

    try {
      clickButton(harness.container, '複製');

      const fields = harness.readSchema().fields;

      expect(fields.map((field) => field.fieldKey)).toEqual([
        'a',
        'aCopy',
        'b',
      ]);
      expect(fields[1]).toMatchObject({ label: '甲（副本）' });
      expect(fields[1]).not.toHaveProperty('filterable');
      expect(
        harness.readUiSchema().layout.map((item) => item.fieldKey),
      ).toEqual(['a', 'aCopy', 'b']);
    } finally {
      await unmount(harness);
    }
  });

  it('deletes the selected field from its floating toolbar', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([textField('a', '甲'), textField('b', '乙')]),
    );

    try {
      clickButton(harness.container, '刪除');

      expect(
        harness.readSchema().fields.map((field) => field.fieldKey),
      ).toEqual(['b']);
    } finally {
      await unmount(harness);
    }
  });

  it('counts fields and conditional fields in the canvas toolbar', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('a', '甲'),
        { ...textField('b', '乙'), visibleWhen: 'form.a == "x"' },
      ]),
    );

    try {
      expect(harness.container.textContent).toContain('2 個欄位 · 1 個有條件');
    } finally {
      await unmount(harness);
    }
  });

  it('switches between design and the desktop and mobile previews', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([textField('a', '甲')]));

    try {
      expect(
        harness.container.querySelector('[data-form-builder-field-key]'),
      ).not.toBeNull();

      clickRadioOption(harness.container, 'formBuilderViewMode', 'mobile');
      expect(
        harness.container.querySelector('[data-mock-form-renderer]'),
      ).not.toBeNull();
      expect(
        harness.container.querySelector('[data-form-builder-field-key]'),
      ).toBeNull();

      clickRadioOption(harness.container, 'formBuilderViewMode', 'desktop');
      expect(
        harness.container.querySelector('[data-mock-form-renderer]'),
      ).not.toBeNull();

      clickRadioOption(harness.container, 'formBuilderViewMode', 'design');
      expect(
        harness.container.querySelector('[data-form-builder-field-key]'),
      ).not.toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  it('opens the form JSON dialog from the advanced section', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([textField('a', '甲')]));

    try {
      expect(
        harness.container.querySelector('[data-mock-modal="表單 JSON"]'),
      ).toBeNull();

      clickButton(harness.container, '檢視表單 JSON');

      expect(
        harness.container.querySelector('[data-mock-modal="表單 JSON"]'),
      ).not.toBeNull();
    } finally {
      await unmount(harness);
    }
  });

  it('summarises the selected field in one line', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('days', '請假天數'),
        {
          fieldKey: 'leaveType',
          label: '假別',
          options: [
            { label: '特休', value: 'annual' },
            { label: '病假', value: 'sick' },
            { label: '事假', value: 'personal' },
          ],
          required: true,
          type: 'select',
        },
      ]),
    );

    try {
      selectField(harness.container, 'leaveType');

      expect(
        harness.container.querySelector('[data-form-builder-field-summary]')
          ?.textContent,
      ).toBe('必填 · 3 個選項 · 一律顯示');
    } finally {
      await unmount(harness);
    }
  });

  it('sets the required flag and the unfilled message on the validation tab', async (): Promise<void> => {
    const harness = await mountBuilder(createSchema([textField('a', '假別')]));

    try {
      openTab(harness.container, 'validation');
      toggleSetting(harness.container, 'fieldRequired');
      typeInto(harness.container, 'fieldRequiredErrorMessage', '請選擇假別');

      expect(readField(harness.readSchema(), 'a')).toMatchObject({
        required: true,
        requiredErrorMessage: '請選擇假別',
      });

      typeInto(harness.container, 'fieldRequiredErrorMessage', '');
      expect(readField(harness.readSchema(), 'a')).not.toHaveProperty(
        'requiredErrorMessage',
      );
    } finally {
      await unmount(harness);
    }
  });

  it('turns a visibility condition on, adds a second rule and reads it back as AND', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('note', '備註'),
        { fieldKey: 'days', label: '天數', required: false, type: 'number' },
        { fieldKey: 'abroad', label: '出國', required: false, type: 'boolean' },
      ]),
    );

    try {
      openTab(harness.container, 'condition');
      clickConditionSelect(harness.container, 'conditional', 0);

      // The first condition field is the first other field.
      expect(readField(harness.readSchema(), 'note').visibleWhen).toBe(
        'form.days > 0',
      );

      clickButton(harness.container, '再加一個條件');
      expect(readField(harness.readSchema(), 'note').visibleWhen).toBe(
        'form.days > 0 && form.days > 0',
      );

      // The second rule moves to the boolean field.
      clickConditionSelect(harness.container, 'abroad', 1);
      expect(readField(harness.readSchema(), 'note').visibleWhen).toBe(
        'form.days > 0 && form.abroad == true',
      );

      clickConditionSelect(harness.container, 'always', 0);
      expect(
        readField(harness.readSchema(), 'note').visibleWhen,
      ).toBeUndefined();
    } finally {
      await unmount(harness);
    }
  });

  it('reads a single-rule expression written before multi-condition support as one row', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { ...textField('note', '備註'), visibleWhen: 'form.days >= 2' },
        { fieldKey: 'days', label: '天數', required: false, type: 'number' },
      ]),
    );

    try {
      openTab(harness.container, 'condition');

      expect(
        harness.container.querySelectorAll('[data-condition-rule]'),
      ).toHaveLength(1);
      expect(harness.container.textContent).not.toContain('不是目前 UI 支援');
    } finally {
      await unmount(harness);
    }
  });

  it('offers 一律唯讀 only in 何時唯讀, between 不唯讀 and 符合條件時唯讀', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('note', '備註'),
        { fieldKey: 'days', label: '天數', required: false, type: 'number' },
      ]),
    );

    try {
      openTab(harness.container, 'condition');

      const optionIds = (label: string): readonly (string | null)[] =>
        [
          ...readRuleSelect(harness.container, label).querySelectorAll(
            '[data-mock-select-option]',
          ),
        ].map((option) => option.getAttribute('data-mock-select-option'));

      expect(optionIds('何時唯讀')).toEqual([
        'always',
        'readonly',
        'conditional',
      ]);
      expect(optionIds('何時顯示')).toEqual(['always', 'conditional']);
      expect(optionIds('何時必填')).toEqual(['always', 'conditional']);
    } finally {
      await unmount(harness);
    }
  });

  it('switches 何時唯讀 between the three choices and keeps only one of them in the schema', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        textField('note', '備註'),
        { fieldKey: 'days', label: '天數', required: false, type: 'number' },
      ]),
    );

    try {
      openTab(harness.container, 'condition');

      clickRuleOption(harness.container, '何時唯讀', 'readonly');
      expect(readField(harness.readSchema(), 'note')).toMatchObject({
        readonly: true,
      });
      expect(readField(harness.readSchema(), 'note')).not.toHaveProperty(
        'readonlyWhen',
      );
      expect(
        readRuleSelect(harness.container, '何時唯讀').getAttribute(
          'data-mock-select-value',
        ),
      ).toBe('readonly');
      expect(
        harness.container.querySelectorAll('[data-condition-rule]'),
      ).toHaveLength(0);

      clickRuleOption(harness.container, '何時唯讀', 'conditional');
      expect(readField(harness.readSchema(), 'note')).toMatchObject({
        readonlyWhen: 'form.days > 0',
      });
      expect(readField(harness.readSchema(), 'note')).not.toHaveProperty(
        'readonly',
      );

      clickRuleOption(harness.container, '何時唯讀', 'readonly');
      clickRuleOption(harness.container, '何時唯讀', 'always');

      // Not read-only: neither key is written, and no `readonly: false`.
      expect(JSON.stringify(harness.readSchema())).not.toContain('readonly');
      expect(
        readRuleSelect(harness.container, '何時唯讀').getAttribute(
          'data-mock-select-value',
        ),
      ).toBe('always');
    } finally {
      await unmount(harness);
    }
  });

  it('shows a saved readonly: true as 一律唯讀 and a saved readonlyWhen as 符合條件時唯讀', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { ...textField('note', '備註'), readonly: true },
        {
          ...textField('memo', '附註'),
          readonlyWhen: 'form.days > 1',
        },
        { fieldKey: 'days', label: '天數', required: false, type: 'number' },
      ]),
    );

    try {
      const readMode = (): string | null =>
        readRuleSelect(harness.container, '何時唯讀').getAttribute(
          'data-mock-select-value',
        );

      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');
      expect(readMode()).toBe('readonly');

      selectField(harness.container, 'memo');
      openTab(harness.container, 'condition');
      expect(readMode()).toBe('conditional');

      selectField(harness.container, 'days');
      openTab(harness.container, 'condition');
      expect(readMode()).toBe('always');
    } finally {
      await unmount(harness);
    }
  });

  it('lets a form with a single field be set to 一律唯讀', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([textField('note', '備註')]),
    );

    try {
      openTab(harness.container, 'condition');

      expect(harness.container.textContent).toContain(
        '目前沒有其他欄位可作為條件來源',
      );
      expect(
        [
          ...readRuleSelect(harness.container, '何時唯讀').querySelectorAll(
            '[data-mock-select-option]',
          ),
        ].map((option) => option.getAttribute('data-mock-select-option')),
      ).toEqual(['always', 'readonly']);

      clickRuleOption(harness.container, '何時唯讀', 'readonly');
      expect(readField(harness.readSchema(), 'note')).toMatchObject({
        readonly: true,
      });
    } finally {
      await unmount(harness);
    }
  });

  it('warns when a read-only field is required and has no default value', async (): Promise<void> => {
    const harness = await mountBuilder(
      createSchema([
        { ...textField('note', '備註'), readonly: true, required: true },
        {
          ...textField('code', '代碼'),
          defaultValue: '',
          readonly: true,
          required: true,
        },
        {
          ...textField('site', '據點'),
          defaultValue: 'HQ',
          readonly: true,
          required: true,
        },
      ]),
    );

    try {
      selectField(harness.container, 'note');
      openTab(harness.container, 'condition');
      expect(harness.container.textContent).toContain('設為必填但沒有預設值');

      // An empty default is no default, as the publish lint reads it.
      selectField(harness.container, 'code');
      openTab(harness.container, 'condition');
      expect(harness.container.textContent).toContain('設為必填但沒有預設值');

      selectField(harness.container, 'site');
      openTab(harness.container, 'condition');
      expect(harness.container.textContent).not.toContain(
        '設為必填但沒有預設值',
      );
    } finally {
      await unmount(harness);
    }
  });
});
