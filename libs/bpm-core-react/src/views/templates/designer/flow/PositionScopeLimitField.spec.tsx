import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PositionScopeLimitField } from './PositionScopeLimitField';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/react', () => ({
  Toggle: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <input
      checked={Boolean(props.checked)}
      disabled={props.disabled === true}
      onChange={props.onChange as () => void}
      type="checkbox"
    />
  ),
}));

jest.mock('../../../../components/bpm-form-field', () => ({
  BPMFormField: (props: {
    readonly children: ReactNode;
    readonly hintText?: string;
  }): ReactElement => (
    <div>
      {props.children}
      <p>{props.hintText}</p>
    </div>
  ),
}));

describe('PositionScopeLimitField', (): void => {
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

  it.each([
    { checked: false, disabled: false, hint: '只派給', hostEnabled: true },
    { checked: true, disabled: false, hint: '只派給', hostEnabled: true },
    { checked: false, disabled: true, hint: '目前未開啟', hostEnabled: false },
    // Already on: it has to stay possible to turn it off.
    { checked: true, disabled: false, hint: '請關閉', hostEnabled: false },
  ])(
    'host $hostEnabled, checked $checked: disabled $disabled',
    ({ checked, disabled, hint, hostEnabled }): void => {
      const onChange = jest.fn();

      act((): void =>
        root.render(
          <PositionScopeLimitField
            checked={checked}
            hostEnabled={hostEnabled}
            name="limit"
            onChange={onChange}
          />,
        ),
      );

      const input = container.querySelector('input') as HTMLInputElement;

      expect(input.disabled).toBe(disabled);
      expect(container.textContent).toContain(hint);

      act((): void => input.click());
      expect(onChange.mock.calls).toEqual(disabled ? [] : [[!checked]]);
    },
  );
});
