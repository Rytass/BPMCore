import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemberPicker } from './admin-pickers';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/react', () => ({
  AutoComplete: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div
      data-autocomplete={String(
        (props.inputProps as { readonly name?: unknown } | undefined)?.name,
      )}
      data-menu-max-height={
        props.menuMaxHeight === undefined ? '' : String(props.menuMaxHeight)
      }
    />
  ),
  Select: (): null => null,
}));

jest.mock('@rytass/bpm-core-client', () => ({
  searchMembers: jest.fn(async (): Promise<readonly unknown[]> => []),
}));

describe('MemberPicker', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach((): void => {
    act((): void => {
      root.unmount();
    });
    container.remove();
  });

  it('caps its menu so a long member list scrolls', async (): Promise<void> => {
    await act(async (): Promise<void> => {
      root.render(
        <MemberPicker name="memberId" onChange={jest.fn()} value={null} />,
      );
    });

    expect(
      container.querySelector<HTMLElement>('[data-autocomplete="memberId"]')
        ?.dataset.menuMaxHeight,
    ).toBe('320');
  });
});
