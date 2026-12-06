import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PositionRecord } from '@rytass/bpm-core-client/organization';
import { SupplementAttachmentsSection } from './SupplementAttachmentsSection';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'tight' },
  FormFieldLayout: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));

jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <h2>{props.title as string}</h2>
  ),
}));

interface MockOption {
  readonly id: string;
  readonly name: string;
}

jest.mock('@mezzanine-ui/react', () => {
  const Container = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div>
      {props.contentHeader as ReactNode}
      {props.children as ReactNode}
    </div>
  );
  const Checkbox = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <label>
      <input
        checked={Boolean(props.checked)}
        data-label={props.label as string}
        onChange={props.onChange as () => void}
        type="checkbox"
      />
      {props.label as string}
    </label>
  );
  // Reports the selection as text and lets a test choose options by id.
  const Select = (props: Readonly<Record<string, unknown>>): ReactElement => {
    const options = props.options as readonly MockOption[];
    const value = props.value as readonly MockOption[];

    return (
      <div data-role="select">
        <span data-role="selected">
          {value.map((option) => option.name).join('|')}
        </span>
        <button
          data-role="choose"
          onClick={(): void =>
            (props.onChange as (next: readonly MockOption[]) => void)(
              options.slice(0, 2),
            )
          }
          type="button"
        >
          choose
        </button>
      </div>
    );
  };

  return { Checkbox, FormField: Container, Section: Container, Select };
});

const POSITIONS = [
  { code: 'FIN', id: 'pos-1', level: 3, name: '財務長' },
  { code: 'LEG', id: 'pos-2', level: 3, name: '法務' },
  { code: 'HR', id: 'pos-3', level: 3, name: '人資' },
] as unknown as readonly PositionRecord[];

describe('SupplementAttachmentsSection', (): void => {
  let container: HTMLDivElement;
  let root: Root;
  const onChange = jest.fn();

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onChange.mockReset();
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  function render(
    policy: Parameters<typeof SupplementAttachmentsSection>[0]['policy'],
  ): void {
    act((): void => {
      root.render(
        <SupplementAttachmentsSection
          onChange={onChange}
          policy={policy}
          positions={POSITIONS}
        />,
      );
    });
  }

  const checkbox = (label: string): HTMLInputElement =>
    container.querySelector(`input[data-label="${label}"]`) as HTMLInputElement;

  it('shows the stored policy', (): void => {
    render({
      allowApprovers: true,
      allowInitiator: false,
      positionIds: ['pos-2'],
    });

    expect(checkbox('申請人可補件').checked).toBe(false);
    expect(checkbox('簽核過的人可補件').checked).toBe(true);
    expect(
      container.querySelector('[data-role="selected"]')?.textContent,
    ).toBe('法務 · LEG');
  });

  it('writes the initiator switch and keeps the rest of the policy', (): void => {
    render({
      allowApprovers: true,
      allowInitiator: false,
      positionIds: ['pos-2'],
    });
    act((): void => checkbox('申請人可補件').click());

    expect(onChange).toHaveBeenCalledWith({
      allowApprovers: true,
      allowInitiator: true,
      positionIds: ['pos-2'],
    });
  });

  it('writes the approvers switch', (): void => {
    render({ allowApprovers: true, allowInitiator: true, positionIds: [] });
    act((): void => checkbox('簽核過的人可補件').click());

    expect(onChange).toHaveBeenCalledWith({
      allowApprovers: false,
      allowInitiator: true,
      positionIds: [],
    });
  });

  it('writes the chosen position ids', (): void => {
    render({ allowApprovers: false, allowInitiator: false, positionIds: [] });
    act((): void =>
      (container.querySelector('[data-role="choose"]') as HTMLElement).click(),
    );

    expect(onChange).toHaveBeenCalledWith({
      allowApprovers: false,
      allowInitiator: false,
      positionIds: ['pos-1', 'pos-2'],
    });
  });

  it('keeps a position that no longer exists visible', (): void => {
    render({
      allowApprovers: false,
      allowInitiator: false,
      positionIds: ['gone'],
    });

    expect(
      container.querySelector('[data-role="selected"]')?.textContent,
    ).toContain('已不存在的職位');
  });
});
