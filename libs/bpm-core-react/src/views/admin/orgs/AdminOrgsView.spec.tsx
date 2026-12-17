import { act, type ReactElement, type ReactNode, isValidElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as organizationApi from '@rytass/bpm-core-client/organization';
import { AdminOrgsView } from './AdminOrgsView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldLayout: { VERTICAL: 'vertical' },
}));
jest.mock('@mezzanine-ui/core/table', () => ({}));

jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div data-content-header="">{props.title as ReactNode}</div>
  ),
}));

jest.mock('@mezzanine-ui/react', () => {
  const Passthrough = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => <div>{props.children as ReactNode}</div>;
  // Records the props this spec is about, so a test can read them off the DOM.
  const AutoComplete = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div
      data-autocomplete={String(props.name)}
      data-filters-options={String(props.disabledOptionsFilter !== true)}
      data-menu-max-height={
        props.menuMaxHeight === undefined ? '' : String(props.menuMaxHeight)
      }
    />
  );
  const Section = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <section>
      {props.tab as ReactNode}
      {props.children as ReactNode}
    </section>
  );
  // Each TabItem's React key is the tab id, as in the real Tab.
  const Tab = (props: Readonly<Record<string, unknown>>): ReactElement => {
    const onChange = props.onChange as (key: string) => void;
    const items = ([] as unknown[]).concat(props.children);

    return (
      <div>
        {items.filter(isValidElement).map((item): ReactElement => (
          <button
            data-tab={String(item.key)}
            key={String(item.key)}
            onClick={(): void => onChange(String(item.key))}
            type="button"
          >
            {(item.props as { readonly children?: ReactNode }).children}
          </button>
        ))}
      </div>
    );
  };

  return new Proxy(
    { AutoComplete, Modal: (): null => null, Section, Tab },
    {
      get: (target, name): unknown =>
        name in target ? target[name as keyof typeof target] : Passthrough,
    },
  );
});

jest.mock('../../../lib/responsive', () => {
  const { forwardRef } = jest.requireActual<typeof import('react')>('react');

  return {
    BPMPageContainer: forwardRef<
      HTMLDivElement,
      { readonly children?: ReactNode }
    >((props, ref): ReactElement => <div ref={ref}>{props.children}</div>),
    BPMResponsiveTable: (): null => null,
    useCompactViewport: (): boolean => false,
    useContainerWidth: (): number => 1280,
  };
});

jest.mock('../../../components/org-unit-tree-draft-editor', () => ({
  OrgUnitTreeDraftEditor: (): null => null,
}));

jest.mock('@rytass/bpm-core-client', () => ({
  resolveMembers: jest.fn(async (): Promise<readonly unknown[]> => []),
  searchMembers: jest.fn(async (): Promise<readonly unknown[]> => []),
}));

jest.mock('@rytass/bpm-core-client/organization', () => ({
  readOrganizationDashboard: jest.fn(),
}));

const readOrganizationDashboard =
  organizationApi.readOrganizationDashboard as jest.MockedFunction<
    typeof organizationApi.readOrganizationDashboard
  >;

describe('AdminOrgsView membership filters', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    readOrganizationDashboard.mockResolvedValue({
      filteredManagerResolutions: [],
      filteredMemberships: [],
      filteredOrgUnits: [],
      filteredPositions: [],
      managerResolutionCount: 0,
      managerResolutions: [],
      membershipCount: 0,
      memberships: [],
      orgUnitCount: 0,
      orgUnits: [],
      positionCount: 0,
      positions: [],
    } as unknown as Awaited<
      ReturnType<typeof organizationApi.readOrganizationDashboard>
    >);
  });

  afterEach((): void => {
    act((): void => {
      root.unmount();
    });
    container.remove();
  });

  async function openMembershipTab(): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(<AdminOrgsView />);
    });
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>('[data-tab="MEMBERSHIPS"]')
        ?.click();
    });
  }

  function readFilter(name: string): HTMLElement | null {
    return container.querySelector<HTMLElement>(
      `[data-autocomplete="${name}"]`,
    );
  }

  it.each(['membershipOrgUnitFilter', 'membershipPositionFilter'])(
    'lets %s narrow its options as the user types and scroll a long list',
    async (name): Promise<void> => {
      await openMembershipTab();

      const filter = readFilter(name);

      expect(filter).not.toBeNull();
      expect(filter?.dataset.filtersOptions).toBe('true');
      expect(filter?.dataset.menuMaxHeight).toBe('320');
    },
  );
});
