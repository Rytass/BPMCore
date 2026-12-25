import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';
import {
  addApprovalTemplateViewerGrant,
  listApprovalTemplateViewerGrants,
  readApprovalTemplateViewerGrantMemberCount,
  readApprovalTemplateViewerGrantsAllowed,
  revokeApprovalTemplateViewerGrant,
} from '@rytass/bpm-core-client/template';
import { TemplateViewerGrantsSection } from './TemplateViewerGrantsSection';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let mockRoles: readonly string[] | null = [];

jest.mock('../../../../lib/auth-provider', () => ({
  // `null` roles: no provider, answered by the real hook.
  useOptionalAuth: (): unknown =>
    mockRoles
      ? { member: { permissions: [], roles: mockRoles } }
      : jest
          .requireActual<typeof import('../../../../lib/auth-provider')>(
            '../../../../lib/auth-provider',
          )
          .useOptionalAuth(),
}));

jest.mock('../../../../lib/responsive', () => ({
  useCompactViewport: (): boolean => false,
}));

jest.mock('@rytass/bpm-core-client', () => ({
  resolveMembers: jest.fn(async (ids: readonly string[]) =>
    ids.map((memberId) => ({
      email: '',
      memberId,
      name: `Name of ${memberId}`,
    })),
  ),
}));

jest.mock('@rytass/bpm-core-client/organization', () => ({
  resolveOrgUnitOptions: jest.fn(async () => []),
}));

jest.mock('@rytass/bpm-core-client/template', () => ({
  addApprovalTemplateViewerGrant: jest.fn(),
  listApprovalTemplateViewerGrants: jest.fn(),
  readApprovalTemplateViewerGrantMemberCount: jest.fn(),
  readApprovalTemplateViewerGrantsAllowed: jest.fn(),
  revokeApprovalTemplateViewerGrant: jest.fn(),
}));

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

jest.mock('@mezzanine-ui/react', () => {
  type Props = Readonly<Record<string, unknown>>;

  const Container = (props: Props): ReactElement => (
    <div>
      {props.contentHeader as ReactNode}
      {props.children as ReactNode}
    </div>
  );

  return {
    AutoComplete: (): null => null,
    Button: (props: Props): ReactElement => (
      <button
        disabled={Boolean(props.disabled)}
        onClick={props.onClick as () => void}
        type="button"
      >
        {props.children as ReactNode}
      </button>
    ),
    Checkbox: (props: Props): ReactElement => (
      <label>
        <input
          checked={Boolean(props.checked)}
          onChange={props.onChange as () => void}
          type="checkbox"
        />
        {props.label as string}
      </label>
    ),
    FormField: Container,
    InlineMessage: (props: Props): ReactElement => (
      <p>{props.content as string}</p>
    ),
    Modal: (props: Props): ReactElement | null =>
      props.open ? (
        <div role="dialog">
          <h3>{props.title as string}</h3>
          {props.children as ReactNode}
          {props.onConfirm ? (
            <button
              data-role="confirm"
              onClick={props.onConfirm as () => void}
              type="button"
            >
              {props.confirmText as string}
            </button>
          ) : null}
        </div>
      ) : null,
    RadioGroup: (): null => null,
    Section: Container,
    // One button per option, so a test can pick by name.
    Select: (props: Props): ReactElement => (
      <div>
        {(props.options as readonly { id: string; name: string }[]).map(
          (option) => (
            <button
              key={option.id}
              onClick={(): void =>
                (props.onChange as (next: unknown) => void)(option)
              }
              type="button"
            >
              {option.name}
            </button>
          ),
        )}
      </div>
    ),
    Typography: (props: Props): ReactElement => (
      <span>{props.children as ReactNode}</span>
    ),
  };
});

const list = jest.mocked(listApprovalTemplateViewerGrants);
const allowed = jest.mocked(readApprovalTemplateViewerGrantsAllowed);
const count = jest.mocked(readApprovalTemplateViewerGrantMemberCount);
const add = jest.mocked(addApprovalTemplateViewerGrant);
const revoke = jest.mocked(revokeApprovalTemplateViewerGrant);

const ORG_UNITS = [
  { code: 'FIN', id: 'unit-1', name: 'Finance' },
  { code: 'OPS', id: 'unit-2', name: 'Operations' },
] as unknown as readonly OrgUnitRecord[];

const POSITIONS = [
  { code: 'AUD', id: 'position-1', level: 3, name: 'Auditor' },
] as unknown as readonly PositionRecord[];

const LIVE_GRANT = {
  createdAt: '2026-01-02T03:04:05.000Z',
  createdByMemberId: 'member-1',
  id: 'grant-1',
  includeDescendants: true,
  revokedAt: null,
  revokedByMemberId: null,
  targetId: 'unit-1',
  targetType: 'ORG_UNIT' as const,
  templateId: 'template-1',
};

const REVOKED_GRANT = {
  ...LIVE_GRANT,
  id: 'grant-0',
  includeDescendants: false,
  revokedAt: '2026-01-03T03:04:05.000Z',
  revokedByMemberId: 'member-2',
  targetId: 'unit-2',
};

describe('TemplateViewerGrantsSection', (): void => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.clearAllMocks();
    mockRoles = ['BPM_ADMIN'];
    list.mockResolvedValue([LIVE_GRANT]);
    allowed.mockResolvedValue(true);
    count.mockResolvedValue(7);
    add.mockResolvedValue(LIVE_GRANT);
    revoke.mockResolvedValue(REVOKED_GRANT);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function render(
    templateId: string | null = 'template-1',
  ): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(
        <TemplateViewerGrantsSection
          orgUnits={ORG_UNITS}
          positions={POSITIONS}
          templateId={templateId}
        />,
      );
    });
  }

  const findButton = (label: string): HTMLButtonElement | undefined =>
    [...container.querySelectorAll('button')].find(
      (button) => button.textContent === label,
    );

  async function click(element: HTMLElement | undefined | null): Promise<void> {
    expect(element).toBeTruthy();
    await act(async (): Promise<void> => element?.click());
  }

  it('renders and asks nothing for a designer', async (): Promise<void> => {
    mockRoles = ['BPM_DESIGNER'];
    await render();

    expect(container.textContent).toBe('');
    expect(list).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it('renders and asks nothing without an AuthProvider', async (): Promise<void> => {
    mockRoles = null;
    await render();

    expect(container.textContent).toBe('');
    expect(list).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it('shows only a hint for a template never saved', async (): Promise<void> => {
    await render(null);

    expect(container.textContent).toContain('範本儲存後才能設定');
    expect(list).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it('lists the current entries', async (): Promise<void> => {
    await render();

    expect(container.textContent).toContain('部門：Finance（含下層單位）');
    expect(container.textContent).toContain('Name of member-1');
  });

  it('keeps remove but no add form when not allowed', async (): Promise<void> => {
    allowed.mockResolvedValue(false);
    await render();

    expect(container.textContent).toContain('這張範本不開放設定');
    expect(findButton('移除')).toBeDefined();
    expect(findButton('儲存')).toBeUndefined();
  });

  it('keeps remove and history when the allowed query fails, and retries', async (): Promise<void> => {
    allowed.mockRejectedValueOnce(new Error('policy unavailable'));
    await render();

    expect(container.textContent).toContain('policy unavailable');
    expect(container.textContent).toContain('部門：Finance');
    expect(findButton('移除')).toBeDefined();
    expect(findButton('紀錄')).toBeDefined();
    expect(findButton('儲存')).toBeUndefined();

    await click(findButton('重試'));

    expect(container.textContent).not.toContain('policy unavailable');
    expect(findButton('儲存')).toBeDefined();
  });

  it('shows no add form while allowed is unknown', async (): Promise<void> => {
    allowed.mockReturnValue(new Promise<boolean>(() => undefined));
    await render();

    expect(findButton('移除')).toBeDefined();
    expect(findButton('儲存')).toBeUndefined();
  });

  it('retries a list that failed to load', async (): Promise<void> => {
    list.mockRejectedValueOnce(new Error('list unavailable'));
    await render();

    expect(container.textContent).toContain('list unavailable');
    expect(findButton('儲存')).toBeUndefined();

    await click(findButton('重試'));

    expect(container.textContent).not.toContain('list unavailable');
    expect(container.textContent).toContain('部門：Finance');
    expect(findButton('儲存')).toBeDefined();
  });

  it('shows 讀取中 for the entries until the list arrives', async (): Promise<void> => {
    list.mockReturnValue(new Promise(() => undefined));
    await render();

    expect(container.textContent).toContain('讀取中…');
    expect(container.textContent).not.toContain('目前沒有設定');
  });

  it('clears the old error while the list is asked again', async (): Promise<void> => {
    list.mockRejectedValueOnce(new Error('list unavailable'));
    await render();
    list.mockReturnValue(new Promise(() => undefined));

    await click(findButton('重試'));

    expect(container.textContent).not.toContain('list unavailable');
    expect(container.textContent).toContain('讀取中…');
  });

  it('counts existing and new entries together before saving', async (): Promise<void> => {
    let resolveCount: (value: number) => void = () => undefined;
    count.mockReturnValue(
      new Promise<number>((resolve): void => {
        resolveCount = resolve;
      }),
    );
    await render();

    expect(findButton('儲存')?.disabled).toBe(true);

    await click(findButton('Operations · OPS'));

    expect(count).toHaveBeenCalledWith([
      { includeDescendants: true, targetId: 'unit-1', targetType: 'ORG_UNIT' },
      { includeDescendants: false, targetId: 'unit-2', targetType: 'ORG_UNIT' },
    ]);
    expect(findButton('儲存')?.disabled).toBe(true);

    await act(async (): Promise<void> => resolveCount(7));

    expect(container.textContent).toContain('儲存後名單涵蓋 7 人');
    expect(findButton('儲存')?.disabled).toBe(false);
  });

  it('keeps save disabled when the count fails', async (): Promise<void> => {
    count.mockRejectedValue(new Error('no'));
    await render();
    await click(findButton('Operations · OPS'));

    expect(findButton('儲存')?.disabled).toBe(true);
  });

  it('retries a failed count without picking again', async (): Promise<void> => {
    count.mockRejectedValueOnce(new Error('no'));
    await render();
    await click(findButton('Operations · OPS'));

    expect(container.textContent).toContain('無法計算人數');

    await click(findButton('重試'));

    expect(count).toHaveBeenCalledTimes(2);
    expect(count.mock.calls[1]).toEqual(count.mock.calls[0]);
    expect(container.textContent).toContain('儲存後名單涵蓋 7 人');
    expect(findButton('儲存')?.disabled).toBe(false);
  });

  it('adds the chosen entry and reads the list again', async (): Promise<void> => {
    await render();
    await click(findButton('Operations · OPS'));
    await click(findButton('儲存'));

    expect(add).toHaveBeenCalledWith({
      includeDescendants: false,
      targetId: 'unit-2',
      targetType: 'ORG_UNIT',
      templateId: 'template-1',
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('removes only after confirmation', async (): Promise<void> => {
    await render();
    await click(findButton('移除'));

    expect(revoke).not.toHaveBeenCalled();

    await click(container.querySelector<HTMLElement>('[data-role="confirm"]'));

    expect(revoke).toHaveBeenCalledWith('grant-1');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['answer', async () => [LIVE_GRANT]],
    [
      'failure',
      async (): Promise<never> => {
        throw new Error('stale failure');
      },
    ],
  ])(
    'ignores the late %s of an older list read',
    async (_name, settle): Promise<void> => {
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve): void => {
        release = resolve;
      });

      await render();
      list.mockImplementationOnce(() => held.then(settle));
      list.mockResolvedValueOnce([]);

      // The first removal's reload is held; the second one answers at once.
      for (let removal = 0; removal < 2; removal += 1) {
        await click(findButton('移除'));
        await click(
          container.querySelector<HTMLElement>('[data-role="confirm"]'),
        );
      }

      expect(container.textContent).toContain('目前沒有設定任何部門或職位');

      await act(async (): Promise<void> => release());

      expect(list).toHaveBeenCalledTimes(3);
      expect(container.textContent).toContain('目前沒有設定任何部門或職位');
      expect(container.textContent).not.toContain('stale failure');
    },
  );

  it('shows who added and removed the revoked entries', async (): Promise<void> => {
    list.mockImplementation(async (_templateId, options) =>
      options?.includeRevoked ? [REVOKED_GRANT, LIVE_GRANT] : [LIVE_GRANT],
    );
    await render();
    await click(findButton('紀錄'));

    const entries = container.querySelectorAll(
      '[data-role="viewer-grant-history"]',
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].textContent).toContain('部門：Operations');
    expect(entries[0].textContent).toContain('Name of member-1');
    expect(entries[0].textContent).toContain('Name of member-2');
    expect(entries[0].textContent).toContain('移除');
  });
});
