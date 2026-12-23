import {
  act,
  type ChangeEventHandler,
  type ReactElement,
  type ReactNode,
  isValidElement,
} from 'react';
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
  const Input = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <input
      data-clearable={String(props.clearable === true)}
      onChange={props.onChange as ChangeEventHandler<HTMLInputElement>}
      placeholder={String(props.placeholder)}
      value={String(props.value)}
    />
  );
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
    { AutoComplete, Input, Modal: (): null => null, Section, Tab },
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
    // Shows the page and rows of the table and lets a test move to page 2.
    BPMResponsiveTable: (props: {
      readonly dataSource?: readonly { readonly key: string }[];
      readonly pagination?: {
        readonly current?: number;
        readonly onChange?: (page: number) => void;
      };
      readonly loading?: boolean;
    }): ReactElement => (
      <button
        data-loading={String(props.loading)}
        data-page={String(props.pagination?.current)}
        data-rows={props.dataSource?.map((row): string => row.key).join()}
        data-table=""
        onClick={(): void => props.pagination?.onChange?.(2)}
        type="button"
      />
    ),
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
    readOrganizationDashboard.mockResolvedValue(createDashboard());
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

  function readSearchInput(): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>(
      'input[placeholder="搜尋姓名或工號"]',
    );

    if (!input) {
      throw new Error('the membership search box is not rendered');
    }

    return input;
  }

  function readTable(): HTMLElement | null {
    return container.querySelector<HTMLElement>('[data-table]');
  }

  // React reads a typed value through the native setter and an input event.
  function type(value: string): void {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;

    act((): void => {
      setValue?.call(readSearchInput(), value);
      readSearchInput().dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function wait(milliseconds: number): Promise<void> {
    await act(async (): Promise<void> => {
      await jest.advanceTimersByTimeAsync(milliseconds);
    });
  }

  function readLastRequest(): Parameters<
    typeof organizationApi.readOrganizationDashboard
  >[0] {
    return readOrganizationDashboard.mock.lastCall?.[0];
  }

  describe('search', () => {
    beforeEach(async (): Promise<void> => {
      await openMembershipTab();
      jest.useFakeTimers();
    });

    afterEach((): void => {
      jest.useRealTimers();
    });

    it('puts a clearable search box first in the filter row', (): void => {
      const input = readSearchInput();

      expect(input.dataset.clearable).toBe('true');
      expect(
        input.compareDocumentPosition(
          readFilter('membershipOrgUnitFilter') as HTMLElement,
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('searches from the first page once the typing pauses', async (): Promise<void> => {
      await act(async (): Promise<void> => {
        readTable()?.click();
      });
      expect(readTable()?.dataset.page).toBe('2');
      const readsBefore = readOrganizationDashboard.mock.calls.length;

      type('A');
      await wait(200);
      type('Ali');
      await wait(299);

      expect(readSearchInput().value).toBe('Ali');
      expect(readTable()?.dataset.page).toBe('2');
      expect(readOrganizationDashboard).toHaveBeenCalledTimes(readsBefore);

      await wait(1);

      expect(readOrganizationDashboard).toHaveBeenCalledTimes(readsBefore + 1);
      expect(readLastRequest()).toMatchObject({
        membershipPage: 1,
        membershipSearchText: 'Ali',
      });
      expect(readTable()?.dataset.page).toBe('1');

      type('');
      await wait(300);

      expect(readLastRequest()).toMatchObject({ membershipSearchText: '' });
    });

    it('does not let an earlier search overwrite a newer one', async (): Promise<void> => {
      const answers = new Map<string, (dashboard: Dashboard) => void>();

      readOrganizationDashboard.mockImplementation(
        (request): Promise<Dashboard> =>
          new Promise((resolve): void => {
            answers.set(request?.membershipSearchText ?? '', resolve);
          }),
      );
      const answer = async (
        searchText: string,
        membershipId: string,
      ): Promise<void> => {
        await act(async (): Promise<void> => {
          answers.get(searchText)?.(createDashboard(membershipId));
        });
      };

      type('A');
      await wait(300);
      type('Al');
      await wait(300);
      await answer('Al', 'newer');
      await answer('A', 'earlier');

      expect(readTable()?.dataset.rows).toBe('newer');
      expect(readTable()?.dataset.loading).toBe('false');

      type('Ali');
      await wait(300);
      type('Alic');
      await wait(300);
      await answer('Ali', 'stale');

      // The newest read is still out.
      expect(readTable()?.dataset.rows).toBe('newer');
      expect(readTable()?.dataset.loading).toBe('true');
    });

    it('shows the error of the newest search only', async (): Promise<void> => {
      const failures = new Map<string, (error: Error) => void>();
      const answers = new Map<string, (dashboard: Dashboard) => void>();

      readOrganizationDashboard.mockImplementation(
        (request): Promise<Dashboard> =>
          new Promise((resolve, reject): void => {
            answers.set(request?.membershipSearchText ?? '', resolve);
            failures.set(request?.membershipSearchText ?? '', reject);
          }),
      );
      const fail = async (searchText: string): Promise<void> => {
        await act(async (): Promise<void> => {
          failures.get(searchText)?.(new Error(`failed for ${searchText}`));
        });
      };

      type('A');
      await wait(300);
      type('Al');
      await wait(300);
      await act(async (): Promise<void> => {
        answers.get('Al')?.(createDashboard('newer'));
      });
      await fail('A');

      expect(container.textContent).not.toContain('failed for A');
      expect(readTable()?.dataset.rows).toBe('newer');

      // The newest read failing is still reported.
      type('Ali');
      await wait(300);
      await fail('Ali');

      expect(container.textContent).toContain('failed for Ali');
    });
  });
});

type Dashboard = Awaited<
  ReturnType<typeof organizationApi.readOrganizationDashboard>
>;

function createDashboard(membershipId?: string): Dashboard {
  const memberships = membershipId
    ? [
        {
          effectiveFrom: '2020-01-01',
          id: membershipId,
          isPrimary: true,
          memberId: 'member-1',
          orgUnitId: 'unit-1',
        },
      ]
    : [];

  return {
    filteredManagerResolutions: [],
    filteredMemberships: memberships,
    filteredOrgUnits: [],
    filteredPositions: [],
    managerResolutionCount: 0,
    managerResolutions: [],
    membershipCount: memberships.length,
    memberships: [],
    orgUnitCount: 0,
    orgUnits: [],
    positionCount: 0,
    positions: [],
  } as unknown as Dashboard;
}
