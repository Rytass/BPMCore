import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type {
  ApprovalInstanceRecord,
  TaskRecord,
} from '@rytass/bpm-core-client/workflow';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import { InstanceDetailView } from './InstanceDetailView';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// The page with its real tasks section: what is under test is that folding
// 「任務與歷程」 keeps that section, its windows and its ref alive. The
// accordion is the real one; the other sections are stubs.
jest.mock('@xyflow/react', () => ({
  Background: (): null => null,
  Controls: (): null => null,
  Handle: (): null => null,
  Position: { Bottom: 'bottom', Left: 'left', Right: 'right', Top: 'top' },
  ReactFlow: (): null => null,
}));
jest.mock('@xyflow/react/dist/style.css', () => ({}));
jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'TIGHT' },
  FormFieldLayout: { HORIZONTAL: 'HORIZONTAL' },
}));
jest.mock('@mezzanine-ui/core/table', () => ({}));
jest.mock('@mezzanine-ui/react', () => {
  function Passthrough(
    props: Readonly<{ children?: ReactNode }>,
  ): ReactElement {
    return <>{props.children}</>;
  }

  const mocks: Readonly<Record<string, unknown>> = {
    Accordion: jest.requireActual('@mezzanine-ui/react/Accordion').default,
    AccordionTitle: jest.requireActual(
      '@mezzanine-ui/react/Accordion/AccordionTitle',
    ).default,
    Button: (
      props: Readonly<{
        children?: ReactNode;
        disabled?: boolean;
        onClick?: () => void;
      }>,
    ): ReactElement => (
      <button
        disabled={Boolean(props.disabled)}
        onClick={props.onClick}
        type="button"
      >
        {props.children}
      </button>
    ),
    // Keeps the section headings as headings, so their order and level can be
    // read.
    Typography: (
      props: Readonly<{ children?: ReactNode; component?: string }>,
    ): ReactElement =>
      props.component === 'h2' ? (
        <h2>{props.children}</h2>
      ) : props.component === 'h3' ? (
        <h3>{props.children}</h3>
      ) : (
        <>{props.children}</>
      ),
    Modal: (
      props: Readonly<{
        children?: ReactNode;
        onConfirm?: () => void;
        open?: boolean;
        title?: string;
      }>,
    ): ReactElement | null =>
      props.open ? (
        <div data-modal={props.title}>
          {props.children}
          <button
            data-modal-confirm={props.title}
            onClick={props.onConfirm}
            type="button"
          />
        </div>
      ) : null,
    Textarea: (
      props: Readonly<{ onChange?: () => void; value?: string }>,
    ): ReactElement => (
      <textarea onChange={props.onChange} value={props.value} />
    ),
  };

  return new Proxy(mocks, {
    get: (target, key): unknown =>
      typeof key === 'string' && key in target
        ? target[key]
        : key === '__esModule'
          ? true
          : Passthrough,
  });
});
jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<{ children?: ReactNode }>): ReactElement => (
    <>{props.children}</>
  ),
}));
// A wide page, so the decision buttons sit in the header.
jest.mock('../../../lib/responsive', () => ({
  ...jest.requireActual('../../../lib/responsive'),
  BPMResponsiveTable: (): null => null,
  useContainerWidth: (): number => 2000,
}));
let mockIsAdmin = false;

jest.mock('../../../lib/use-bpm-member', () => ({
  ...jest.requireActual('../../../lib/use-bpm-member'),
  isBPMAdminMember: (): boolean => mockIsAdmin,
}));
jest.mock('../../../lib/auth-provider', () => ({
  useAuth: (): unknown => ({
    member: { memberId: 'member-001', name: '簽核者', roles: [] },
  }),
}));
jest.mock('../../../components/pdf-preview', () => ({
  PDFPreview: (): null => null,
}));
jest.mock('./sections/container-helpers', () => ({
  ...jest.requireActual('./sections/container-helpers'),
  readMemberProfilesForTimeline: jest.fn(() => Promise.resolve([])),
  readTaskDecisionsForTasks: jest.fn(() => Promise.resolve([])),
}));
jest.mock('./sections/InstanceAttachmentsSection', () => ({
  InstanceAttachmentsSection: (): ReactElement => <h2>附件</h2>,
}));
jest.mock('./sections/InstanceFormSection', () => ({
  InstanceFormSection: (): ReactElement => <h2>表單</h2>,
}));
jest.mock('./sections/InstanceSignaturesSection', () => ({
  InstanceSignaturesSection: (): ReactElement => <h2>簽章</h2>,
}));
jest.mock('./sections/InstanceHistorySection', () => ({
  InstanceHistorySection: (
    props: Readonly<{ titleComponent?: 'h2' | 'h3' }>,
  ): ReactElement =>
    props.titleComponent === 'h3' ? <h3>歷程</h3> : <h2>歷程</h2>,
}));
jest.mock('./sections/InstanceWebhookDeliveriesSection', () => ({
  InstanceWebhookDeliveriesSection: (): ReactElement => <h2>Webhook 紀錄</h2>,
}));
jest.mock('./SignerRecallModal', () => ({
  SignerRecallModal: (): null => null,
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  ...jest.requireActual('@rytass/bpm-core-client/workflow'),
  decideTask: jest.fn(),
  listAdhocDirectives: jest.fn(),
  listAttachments: jest.fn(),
  listWorkflowWebhookDeliveries: jest.fn(),
  readApprovalInstance: jest.fn(),
  readInstanceSignatures: jest.fn(),
  readRecallableTaskId: jest.fn(),
  searchMembers: jest.fn(),
}));

const api = workflowApi as jest.Mocked<typeof workflowApi>;

describe('InstanceDetailView 任務與歷程', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.clearAllMocks();
    mockIsAdmin = false;
    api.listWorkflowWebhookDeliveries.mockResolvedValue([]);
    api.readApprovalInstance.mockResolvedValue({
      activityLogs: [],
      instance: {
        formData: {},
        formDefinitionSnapshot: { schema: null, uiSchema: null },
        id: 'instance-a',
        initiatorMemberId: 'member-002',
        startedAt: '2026-10-20T01:00:00.000Z',
        state: 'RUNNING',
        submittedByMemberId: 'member-002',
        title: '出差申請',
        workflowSnapshot: {
          edges: [],
          meta: { schemaVersion: 1 },
          nodes: [
            {
              data: {
                label: '主管',
                returnBehavior: { allowReturn: false },
              },
              id: 'band-0',
              position: { x: 0, y: 0 },
              type: 'userTask',
            },
          ],
        },
      } as unknown as ApprovalInstanceRecord,
      tasks: [
        {
          assigneeMemberId: 'member-001',
          candidateMemberIds: [],
          createdAt: '2026-10-20T01:00:00.000Z',
          decisionPolicySnapshotJson: '{}',
          id: 'task-1',
          instanceId: 'instance-a',
          isAdhoc: false,
          nodeId: 'band-0',
          status: 'PENDING',
        } as unknown as TaskRecord,
      ],
      workflowTokens: [],
    });
    api.listAdhocDirectives.mockResolvedValue([]);
    api.listAttachments.mockResolvedValue([]);
    api.readInstanceSignatures.mockResolvedValue({
      signatures: [],
      verification: null,
    } as unknown as Awaited<ReturnType<typeof api.readInstanceSignatures>>);
    api.readRecallableTaskId.mockResolvedValue(null);
    api.searchMembers.mockRejectedValue(new Error('member search is down'));
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function renderPage(
    props: Readonly<{ showHistory?: boolean; showTasks?: boolean }> = {},
  ): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(<InstanceDetailView instanceId="instance-a" {...props} />);
    });
  }

  function findButton(name: string): HTMLButtonElement | undefined {
    return [...container.querySelectorAll('button')].find(
      (candidate): boolean => candidate.textContent === name,
    );
  }

  async function press(selector: string | HTMLButtonElement): Promise<void> {
    await act(async (): Promise<void> => {
      (typeof selector === 'string'
        ? (findButton(selector) ??
          container.querySelector<HTMLButtonElement>(selector))
        : selector
      )?.click();
    });
  }

  const headings = (within: Element = container): readonly string[] =>
    [...within.querySelectorAll('h2, h3')].map(
      (heading) => heading.textContent ?? '',
    );
  // Every heading with its level, `role="heading"` ones included.
  const outline = (): readonly string[] =>
    [...container.querySelectorAll('h2, h3, [role="heading"]')].map(
      (heading) =>
        `${heading.getAttribute('aria-level') ?? heading.tagName.slice(1)} ${
          heading.textContent ?? ''
        }`,
    );
  const toggle = (): HTMLButtonElement =>
    findButton('任務與歷程') as HTMLButtonElement;
  const folded = (): boolean =>
    document
      .getElementById(toggle().getAttribute('aria-controls') as string)
      ?.hidden === true;

  it('puts both after the signatures, open, with a keyboard button that says so', async (): Promise<void> => {
    await renderPage();

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(folded()).toBe(false);

    // The button names the content it folds, and that element exists.
    expect(toggle().getAttribute('aria-controls')).toBeTruthy();

    const panel = document.getElementById(
      toggle().getAttribute('aria-controls') as string,
    ) as HTMLElement;

    expect(panel).not.toBeNull();
    expect(headings(panel)).toEqual(['任務', '歷程']);

    await press(toggle());

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(folded()).toBe(true);
  });

  it('titles the pair at level 2, its parts at 3, and names the region', async (): Promise<void> => {
    await renderPage();

    expect(outline()).toEqual([
      '2 表單',
      '2 附件',
      '2 簽章',
      '2 任務與歷程',
      '3 任務',
      '3 歷程',
    ]);
    // The heading holds the button that folds.
    expect(toggle().closest('[role="heading"]')).not.toBeNull();

    const region = container.querySelector('[role="region"]') as HTMLElement;

    expect(region.id).toBe(toggle().getAttribute('aria-controls'));
    expect(
      document.getElementById(region.getAttribute('aria-labelledby') as string)
        ?.textContent,
    ).toBe('任務與歷程');
  });

  it('keeps the tasks section as one item, so the gap stays outside it', async (): Promise<void> => {
    await renderPage();

    const region = container.querySelector('[role="region"]') as HTMLElement;
    const grid = region.firstElementChild as HTMLElement;

    expect(grid.style.marginTop).toBe('var(--mzn-spacing-gap-calm)');
    expect([...grid.children].map((item) => item.tagName)).toEqual([
      'DIV',
      'H3',
    ]);
    expect(grid.firstElementChild?.querySelector('h3')?.textContent).toBe(
      '任務',
    );
  });

  it('unfolds again for the same error after being folded again', async (): Promise<void> => {
    await renderPage();
    await press('轉派');
    await press(toggle());

    expect(folded()).toBe(true);

    await press('轉派');

    expect(folded()).toBe(false);
  });

  it('still opens 同意 while folded, and keeps a half-typed opinion across folding', async (): Promise<void> => {
    await renderPage();
    await press(toggle());
    await press('同意');

    const field = (): HTMLTextAreaElement =>
      container.querySelector(
        '[data-modal="簽核意見"] textarea',
      ) as HTMLTextAreaElement;

    expect(field()).not.toBeNull();

    await act(async (): Promise<void> => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set?.call(field(), '打到一半');
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await press(toggle());
    await press(toggle());

    expect(field().value).toBe('打到一半');
    await press('[data-modal-confirm="簽核意見"]');
    expect(api.decideTask).toHaveBeenCalledWith(
      expect.objectContaining({ comment: '打到一半', taskId: 'task-1' }),
    );
  });

  it('unfolds when the tasks section has an error to show', async (): Promise<void> => {
    await renderPage();
    await press(toggle());
    // Opening 轉派 searches members, which fails here.
    await press('轉派');

    expect(container.textContent).toContain('member search is down');
    expect(folded()).toBe(false);
  });

  it.each(['同意', '轉派'])(
    'closes the %s window when the page moves to another case',
    async (button): Promise<void> => {
      await renderPage();
      await press(button);

      expect(container.querySelector('[data-modal]')).not.toBeNull();

      api.readApprovalInstance.mockImplementation(
        () => new Promise((): void => undefined),
      );
      await act(async (): Promise<void> => {
        root.render(<InstanceDetailView instanceId="instance-b" />);
      });

      expect(container.querySelector('[data-modal]')).toBeNull();
    },
  );

  it('draws every section once, in order', async (): Promise<void> => {
    await renderPage();

    expect(headings()).toEqual(['表單', '附件', '簽章', '任務', '歷程']);
  });

  it('keeps the webhook deliveries before tasks and history', async (): Promise<void> => {
    mockIsAdmin = true;
    api.listWorkflowWebhookDeliveries.mockResolvedValue([
      { id: 'delivery-1', status: 'DELIVERED' },
    ] as unknown as Awaited<
      ReturnType<typeof api.listWorkflowWebhookDeliveries>
    >);
    await renderPage();

    expect(headings()).toEqual([
      '表單',
      '附件',
      '簽章',
      'Webhook 紀錄',
      '任務',
      '歷程',
    ]);
  });

  it.each([
    { props: { showHistory: false }, shown: '任務' },
    { props: { showTasks: false }, shown: '歷程' },
  ])(
    'draws only $shown, once and with nothing to fold',
    async ({ props, shown }): Promise<void> => {
      await renderPage(props);

      expect(findButton('任務與歷程')).toBeUndefined();
      expect(outline()).toEqual(['2 表單', '2 附件', '2 簽章', `2 ${shown}`]);
      expect(container.querySelector('[role="region"]')).toBeNull();
      expect(container.querySelector('[hidden]')).toBeNull();
    },
  );

  it('draws neither when both are off', async (): Promise<void> => {
    await renderPage({ showHistory: false, showTasks: false });

    expect(findButton('任務與歷程')).toBeUndefined();
    expect(headings()).toEqual(['表單', '附件', '簽章']);
  });
});
