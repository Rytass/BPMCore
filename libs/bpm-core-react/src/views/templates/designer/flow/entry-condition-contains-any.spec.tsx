import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type { OrgUnitRecord } from '@rytass/bpm-core-client/organization';
import {
  ConditionAnyValuePicker,
  ConditionOrgUnitPicker,
  EntryConditionEditor,
} from './NodeInspectorParts';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

type Option = Readonly<{ id: string; name: string }>;
type Props = Readonly<Record<string, unknown>>;

jest.mock('@mezzanine-ui/react', () => {
  const Box = (props: Props): ReactElement => (
    <div>{props.children as ReactNode}</div>
  );

  return {
    Button: Box,
    Checkbox: Box,
    Dropdown: Box,
    Icon: Box,
    Input: Box,
    Radio: Box,
    RadioGroup: Box,
    // One button per option; in multiple mode a click toggles that option.
    Select: (props: Props): ReactElement => {
      const picked = (props.value ?? []) as readonly Option[];

      return (
        <div data-mode={props.mode as string}>
          {props.mode === 'multiple' ? (
            <output>{picked.map((option) => option.name).join(',')}</output>
          ) : (
            <s>{(props.value as Option | null | undefined)?.name}</s>
          )}
          {(props.options as readonly Option[]).map((option) => (
            <button
              key={option.id}
              onClick={(): void =>
                (props.onChange as (value: unknown) => void)(
                  props.mode !== 'multiple'
                    ? option
                    : picked.some((item) => item.id === option.id)
                      ? picked.filter((item) => item.id !== option.id)
                      : [...picked, option],
                )
              }
              type="button"
            >
              {option.name}
            </button>
          ))}
        </div>
      );
    },
    Textarea: (props: Props): ReactElement => (
      <textarea
        onChange={props.onChange as () => void}
        value={props.value as string}
      />
    ),
    Typography: Box,
  };
});

const SCHEMA = {
  fields: [
    {
      fieldKey: 'tags',
      label: '標籤',
      options: [
        { label: '甲', value: 'A' },
        { label: '乙', value: 'B' },
      ],
      required: false,
      type: 'checkbox',
    },
    { fieldKey: 'unit', label: '部門', required: false, type: 'org_unit' },
  ],
  schemaVersion: 1,
} as unknown as FormDefinitionSchema;

const ORG_UNITS = [
  { code: 'D1', id: 'u1', name: '甲部' },
  { code: 'D2', id: 'u2', name: '乙部' },
] as unknown as readonly OrgUnitRecord[];

const CONTAINS_A = 'has(form.tags) && (form.tags != null && "A" in form.tags)';

describe('包含任一個', (): void => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  function click(name: string): void {
    const button = [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === name,
    );

    if (!button) {
      throw new Error(`no button ${name}`);
    }

    act((): void => button.click());
  }

  function renderEditor(
    expression: string,
    onChange: (value: string) => void,
    orgUnits: readonly OrgUnitRecord[] = ORG_UNITS,
  ): void {
    act((): void =>
      root.render(
        <EntryConditionEditor
          expression={expression}
          formSchema={SCHEMA}
          key={expression}
          onChange={onChange}
          orgUnits={orgUnits}
          renderExpressionField={(): ReactElement => <p>expression</p>}
        />,
      ),
    );
  }

  const picked = (): string | null | undefined =>
    container.querySelector('output')?.textContent;

  it('keeps the option picked, adds another and re-opens with both', (): void => {
    const onChange = jest.fn<void, [string]>();

    renderEditor(CONTAINS_A, onChange);
    click('包含任一個');
    expect(picked()).toBe('甲');

    click('乙');

    const stored = onChange.mock.lastCall?.[0] ?? '';

    expect(stored).toContain('("A" in form.tags || "B" in form.tags)');

    renderEditor(stored, onChange);
    expect(picked()).toBe('甲,乙');
  });

  it('stores nothing and says so while no option is picked', (): void => {
    const onChange = jest.fn<void, [string]>();

    renderEditor(CONTAINS_A, onChange);
    click('包含任一個');
    onChange.mockClear();
    click('甲');

    expect(picked()).toBe('');
    expect(onChange).not.toHaveBeenCalled();
    expect(container.textContent).toContain('至少要有一個值');
  });

  it('picks org units by name, stores their ids and re-opens with both', (): void => {
    const onChange = jest.fn<void, [string]>();

    renderEditor(
      'has(form.unit) && (form.unit != null && form.unit in ["u1"])',
      onChange,
    );
    expect(picked()).toBe('甲部 · D1');
    click('乙部 · D2');

    const stored = onChange.mock.lastCall?.[0] ?? '';

    expect(stored).toBe(
      'has(form.unit) && (form.unit != null && form.unit in ["u1","u2"])',
    );

    renderEditor(stored, onChange);
    expect(picked()).toBe('甲部 · D1,乙部 · D2');
  });

  it('keeps a retired unit in view and marked, once the directory has loaded', (): void => {
    const stored =
      'has(form.unit) && (form.unit != null && form.unit in ["u1","gone"])';

    renderEditor(stored, jest.fn());
    expect(picked()).toBe('甲部 · D1,已停用或不存在的組織');

    renderEditor(stored, jest.fn(), []);
    expect(picked()).toBe('尚未載入的組織,尚未載入的組織');
  });

  it('asks for an org unit while none is picked', (): void => {
    const onChange = jest.fn<void, [string]>();

    renderEditor(
      'has(form.unit) && (form.unit != null && form.unit in ["u1"])',
      onChange,
    );
    onChange.mockClear();
    click('甲部 · D1');

    expect(onChange).not.toHaveBeenCalled();
    expect(container.textContent).toContain('請選擇組織');
    expect(container.textContent).not.toContain('至少要有一個值');
  });

  it('picks a single org unit by name and stores its bare id', (): void => {
    const onChange = jest.fn<void, [string]>();
    const render = (value: string): void =>
      act((): void =>
        root.render(
          <ConditionOrgUnitPicker
            multiple={false}
            onChange={onChange}
            orgUnits={ORG_UNITS}
            value={value}
          />,
        ),
      );

    render('gone');
    expect(container.querySelector('s')?.textContent).toBe(
      '已停用或不存在的組織',
    );
    click('乙部 · D2');
    expect(onChange).toHaveBeenLastCalledWith('u2');

    render('u2');
    expect(container.querySelector('s')?.textContent).toBe('乙部 · D2');
  });

  it('takes one typed value per line and follows a change from outside', (): void => {
    const onChange = jest.fn<void, [string]>();
    const render = (value: string): void =>
      act((): void =>
        root.render(
          <ConditionAnyValuePicker
            onChange={onChange}
            options={[]}
            value={value}
          />,
        ),
      );

    render('["A"]');

    const textarea = container.querySelector('textarea');

    if (!textarea) {
      throw new Error('no textarea');
    }

    expect(textarea.value).toBe('A');
    act((): void => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set?.call(textarea, 'A\nB C\n');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith('["A","B C"]');

    render('["A","B C"]');
    expect(textarea.value).toBe('A\nB C\n');

    render('["Z"]');
    expect(textarea.value).toBe('Z');
  });
});
