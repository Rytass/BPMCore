import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InitiatorScopeCheckbox } from './InitiatorScopeCheckbox';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/react', () => ({
  Checkbox: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <input
      checked={Boolean(props.checked)}
      data-label={props.label as string}
      disabled={props.disabled === true}
      onChange={props.onChange as () => void}
      type="checkbox"
    />
  ),
  Icon: (): ReactElement => <i data-role="info-icon" />,
  // Shows the tooltip text where a test can read it.
  Tooltip: (props: Readonly<Record<string, unknown>>): ReactElement => {
    const render = props.children as (payload: {
      readonly ref: () => void;
    }) => ReactNode;

    return (
      <span data-tooltip={String(props.title)}>
        {render({ ref: (): void => undefined })}
      </span>
    );
  },
}));

describe('InitiatorScopeCheckbox', (): void => {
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

  const render = (
    props: Partial<Parameters<typeof InitiatorScopeCheckbox>[0]> = {},
  ): { readonly onChange: jest.Mock } => {
    const onChange = jest.fn();

    act((): void =>
      root.render(
        <InitiatorScopeCheckbox
          checked={false}
          hostEnabled
          onChange={onChange}
          {...props}
        />,
      ),
    );

    return { onChange };
  };
  const checkbox = (): HTMLInputElement =>
    container.querySelector(
      'input[data-label="主管只從這些組織找"]',
    ) as HTMLInputElement;

  it('is usable while the host has turned the scope on, and reports the toggle', (): void => {
    const { onChange } = render();

    expect(checkbox().disabled).toBe(false);
    expect(
      container.querySelector('[data-tooltip]')?.getAttribute('data-tooltip'),
    ).toContain('作為送出範圍');

    act((): void => checkbox().click());

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('is disabled, with a tooltip naming the host switch, while the host has not', (): void => {
    const { onChange } = render({ hostEnabled: false });

    expect(checkbox().disabled).toBe(true);
    expect(
      container.querySelector('[data-tooltip]')?.getAttribute('data-tooltip'),
    ).toContain('initiatorOrgUnitScopeEnabled');

    act((): void => checkbox().click());

    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a stored check visible while disabled', (): void => {
    render({ checked: true, hostEnabled: false });

    expect(checkbox().checked).toBe(true);
    expect(checkbox().disabled).toBe(true);
  });

  it('stays disabled while the designer is saving', (): void => {
    render({ disabled: true });

    expect(checkbox().disabled).toBe(true);
  });
});
