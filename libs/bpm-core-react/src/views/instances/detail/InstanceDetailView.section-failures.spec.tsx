import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Message } from '@mezzanine-ui/react';
import type {
  AdhocDirectiveRecord,
  MemberProfileRecord,
} from '@rytass/bpm-core-client/workflow';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import { BPMLanguageProvider } from '../../../lib/language-provider';
import { InstanceDetailView } from './InstanceDetailView';
import { InstanceAttachmentsSection } from './sections/InstanceAttachmentsSection';
import { InstanceSignaturesSection } from './sections/InstanceSignaturesSection';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// The page with its real attachments and signatures sections: what is under
// test is that one read that fails does not take the others down with it, and
// that nothing unread is reported as not there.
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
    Button: (
      props: Readonly<{ children?: ReactNode; onClick?: () => void }>,
    ): ReactElement => (
      <button onClick={props.onClick} type="button">
        {props.children}
      </button>
    ),
    Empty: (props: Readonly<{ title: string }>): ReactElement => (
      <p data-empty>{props.title}</p>
    ),
    Message: { error: (): string => 'message' },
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
          <button onClick={props.onConfirm} type="button">
            確認
          </button>
        </div>
      ) : null,
    Textarea: (
      props: Readonly<{
        onChange?: (event: unknown) => void;
        value?: string;
      }>,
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
  default: (
    props: Readonly<{ children?: ReactNode; title?: string }>,
  ): ReactElement => (
    <>
      <h1>{props.title}</h1>
      {props.children}
    </>
  ),
}));
jest.mock('../../../lib/responsive', () => ({
  ...jest.requireActual('../../../lib/responsive'),
  BPMResponsiveTable: (
    props: Readonly<{
      actions?: {
        render: (
          row: object,
        ) => readonly { name: string; onClick: () => void }[];
      };
      dataSource: readonly object[];
    }>,
  ): ReactElement => (
    <ul>
      {props.dataSource.map((row, index) => (
        <li key={index}>
          {Object.values(row)
            .filter((value) => typeof value === 'string')
            .join(' ')}
          {props.actions?.render(row).map((action) => (
            <button key={action.name} onClick={action.onClick} type="button">
              {action.name}
            </button>
          ))}
        </li>
      ))}
    </ul>
  ),
  useContainerWidth: (): number => 2000,
}));
jest.mock('../../../lib/auth-provider', () => ({
  useAuth: (): unknown => ({
    member: { memberId: 'member-001', name: '簽核者', roles: [] },
  }),
}));
jest.mock('../../../components/pdf-preview', () => ({
  PDFPreview: (): null => null,
}));
let mockIsAdmin = false;

jest.mock('../../../lib/use-bpm-member', () => ({
  ...jest.requireActual('../../../lib/use-bpm-member'),
  isBPMAdminMember: (): boolean => mockIsAdmin,
}));
jest.mock('./sections/InstanceWebhookDeliveriesSection', () => ({
  InstanceWebhookDeliveriesSection: (
    props: Readonly<{ deliveries: readonly { id: string }[] }>,
  ): ReactElement => (
    <p data-webhooks>{props.deliveries.map((row) => row.id).join(',')}</p>
  ),
}));
jest.mock('./sections/SupplementAttachmentModal', () => ({
  // `data-mounted-for` stands for the file and note the window holds: they
  // last as long as this component instance does.
  SupplementAttachmentModal: (
    props: Readonly<{ instanceId: string; open: boolean }>,
  ): ReactElement | null => {
    const [mountedFor] = jest
      .requireActual<typeof import('react')>('react')
      .useState(props.instanceId);

    return props.open ? (
      <p data-modal="補充附件" data-mounted-for={mountedFor}>
        {props.instanceId}
      </p>
    ) : null;
  },
}));
jest.mock('./SignerRecallModal', () => ({
  SignerRecallModal: (
    props: Readonly<{ taskId: string | null }>,
  ): ReactElement | null =>
    props.taskId ? <p data-modal="撤回">{props.taskId}</p> : null,
}));
jest.mock('./InitiatorRecallModal', () => ({
  InitiatorRecallModal: (
    props: Readonly<{ instanceId: string | null }>,
  ): ReactElement | null =>
    props.instanceId ? <p data-modal="收回">{props.instanceId}</p> : null,
}));
jest.mock('./sections/InstanceFormSection', () => ({
  InstanceFormSection: (
    props: Readonly<{ error: string | null; loading: boolean }>,
  ): ReactElement => (
    <p data-error data-loading={String(props.loading)}>
      {props.error}
    </p>
  ),
}));
let mockOnChanged: () => Promise<void> = () => Promise.resolve();

jest.mock('./sections/InstanceTasksSection', () => ({
  InstanceTasksSection: (
    props: Readonly<{
      adhocDirectives: readonly AdhocDirectiveRecord[];
      onChanged: () => Promise<void>;
    }>,
  ): ReactElement => {
    mockOnChanged = props.onChanged;

    return (
      <button
        data-held={props.adhocDirectives
          .map(({ heldMemberId, id }) => `${id}:${heldMemberId ?? '-'}`)
          .join(',')}
        onClick={(): void => void props.onChanged()}
        type="button"
      >
        重讀
      </button>
    );
  },
}));
jest.mock('./sections/InstanceHistorySection', () => ({
  InstanceHistorySection: (
    props: Readonly<{
      memberProfilesById: ReadonlyMap<string, MemberProfileRecord>;
      signatureVerification: unknown;
      taskDecisions: readonly unknown[];
    }>,
  ): ReactElement => (
    <p
      data-history
      data-verified={String(Boolean(props.signatureVerification))}
    >
      {[...props.memberProfilesById.values()]
        .map((profile) => profile.name)
        .join(',')}
      |{props.taskDecisions.length}
    </p>
  ),
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  ...jest.requireActual('@rytass/bpm-core-client/workflow'),
  listAdhocDirectives: jest.fn(),
  listAttachments: jest.fn(),
  readAdhocHeldMemberIds: jest.fn(),
  listWorkflowWebhookDeliveries: jest.fn(),
  cancelApprovalInstance: jest.fn(),
  listTaskDecisionsByTaskIds: jest.fn(),
  readAttachmentPreviewUrl: jest.fn(),
  readApprovalInstance: jest.fn(),
  readApprovalInstanceOrgUnitScope: jest.fn(),
  readCanRecallApprovalInstance: jest.fn(),
  readInstanceSignatures: jest.fn(),
  readRecallableTaskId: jest.fn(),
  resolveMemberProfiles: jest.fn(),
}));

const api = workflowApi as jest.Mocked<typeof workflowApi>;

type Read = typeof api.readApprovalInstance;

const NAMES: Readonly<Record<string, string>> = {
  'member-002': '申請人甲',
  'member-009': '代簽人乙',
};

function profiles(ids: readonly string[]): readonly MemberProfileRecord[] {
  return ids
    .filter((id) => id in NAMES)
    .map(
      (id) =>
        ({ memberId: id, name: NAMES[id] }) as unknown as MemberProfileRecord,
    );
}

function caseRecord(id: string): Awaited<ReturnType<Read>> {
  return {
    activityLogs: [],
    instance: {
      formData: {},
      formDefinitionSnapshot: { schema: null, uiSchema: null },
      id,
      initiatorMemberId: id === 'instance-a' ? 'member-002' : 'member-003',
      startedAt: '2026-10-20T01:00:00.000Z',
      state: 'RUNNING',
      submittedByMemberId: null,
      title: id,
      workflowSnapshot: { edges: [], meta: { schemaVersion: 1 }, nodes: [] },
    },
    tasks: [
      {
        assigneeMemberId: 'member-001',
        candidateMemberIds: [],
        id: 'task-1',
        isAdhoc: false,
        nodeId: 'band-0',
        status: 'PENDING',
      },
    ],
    workflowTokens: [],
  } as unknown as Awaited<ReturnType<Read>>;
}

const attachmentList = (
  filename: string,
): Awaited<ReturnType<typeof api.listAttachments>> =>
  [
    {
      createdAt: '2026-10-20T01:00:00.000Z',
      filename,
      id: filename,
      mimeType: 'text/plain',
      sizeBytes: '1',
      uploaderMemberId: 'member-002',
    },
  ] as unknown as Awaited<ReturnType<typeof api.listAttachments>>;

const signatureList = (
  signerMemberId: string,
): Awaited<ReturnType<typeof api.readInstanceSignatures>> =>
  ({
    signatures: [
      {
        algorithm: 'HMAC',
        id: 'signature-1',
        keyVersion: '1',
        signedAt: '2026-10-20T01:00:00.000Z',
        signedPayloadHash: 'abcdef',
        signerMemberId,
      },
    ],
    verification: { checkedCount: 1, errors: [], valid: true },
  }) as unknown as Awaited<ReturnType<typeof api.readInstanceSignatures>>;

const never = <T,>(): Promise<T> => new Promise<T>((): void => undefined);

describe('InstanceDetailView when a read fails', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.resetAllMocks();
    mockIsAdmin = false;
    api.readApprovalInstance.mockImplementation(async (id) => caseRecord(id));
    api.resolveMemberProfiles.mockImplementation(async (ids) => profiles(ids));
    api.listAdhocDirectives.mockResolvedValue([]);
    api.listAttachments.mockResolvedValue(attachmentList('a.txt'));
    api.listTaskDecisionsByTaskIds.mockResolvedValue([]);
    api.readInstanceSignatures.mockResolvedValue(signatureList('member-002'));
    api.readRecallableTaskId.mockResolvedValue(null);
    api.readCanRecallApprovalInstance.mockResolvedValue(false);
    api.readApprovalInstanceOrgUnitScope.mockResolvedValue(null);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function render(element: ReactElement): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(element);
    });
  }

  const renderPage = (instanceId = 'instance-a'): Promise<void> =>
    render(<InstanceDetailView instanceId={instanceId} />);

  async function reread(): Promise<void> {
    await act(async (): Promise<void> => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === '重讀')
        ?.click();
    });
  }

  const text = (): string => container.textContent ?? '';
  const rows = (): string =>
    [...container.querySelectorAll('li')]
      .map((row) => row.textContent)
      .join('\n');
  const history = (): string =>
    container.querySelector('[data-history]')?.textContent ?? '';
  const error = (): string =>
    container.querySelector('[data-error]')?.textContent ?? '';

  it('names the signer', async (): Promise<void> => {
    await renderPage();

    expect(rows()).toContain('申請人甲');
    expect(rows()).not.toContain('member-002');
  });

  it('keeps the code of a signer nobody knows', async (): Promise<void> => {
    api.readInstanceSignatures.mockResolvedValue(signatureList('member-404'));
    await renderPage();

    expect(rows()).toContain('member-404');
  });

  it('paints first, then names a signer the case does not mention', async (): Promise<void> => {
    let answer: () => void = (): void => undefined;

    api.readInstanceSignatures.mockResolvedValue(signatureList('member-009'));
    api.resolveMemberProfiles.mockImplementation((ids) =>
      ids.includes('member-009')
        ? new Promise((resolve): void => {
            answer = (): void => resolve(profiles(ids));
          })
        : Promise.resolve(profiles(ids)),
    );
    await renderPage();

    expect(rows()).toContain('member-009');

    await act(async (): Promise<void> => answer());

    expect(rows()).toContain('代簽人乙');
    expect(rows()).not.toContain('member-009');
    expect(history()).toContain('申請人甲');
  });

  it('shows the code when the section is drawn without profiles', async (): Promise<void> => {
    await render(
      <InstanceSignaturesSection
        signatureVerification={null}
        signatures={signatureList('member-002').signatures}
      />,
    );

    expect(rows()).toContain('member-002');
  });

  it('names signers on a page that draws only the signatures', async (): Promise<void> => {
    await render(
      <InstanceDetailView
        instanceId="instance-a"
        showAttachments={false}
        showForm={false}
        showHistory={false}
        showTasks={false}
      />,
    );

    expect(rows()).toContain('申請人甲');
  });

  it.each(['listAttachments', 'listAdhocDirectives'] as const)(
    'carries on with the rest when %s fails',
    async (read): Promise<void> => {
      api[read].mockRejectedValue(new Error('read is down'));
      await renderPage();

      expect(history()).toContain('申請人甲');
      expect(rows()).toContain('申請人甲');
      expect(error()).toContain('read is down');
      expect(text()).toContain('同意');
    },
  );

  describe('a pre-approval that may hold its requester', () => {
    const directive = {
      createdAt: '2026-10-20T01:00:00.000Z',
      createdByMemberId: 'member-001',
      id: 'directive-1',
      instanceId: 'instance-a',
      originTaskId: 'task-1',
      status: 'CONSUMED',
      targetKind: 'MEMBER',
      targetValueJson: '{"memberIds":["member-009"]}',
      type: 'PRE_APPROVAL',
    } as unknown as AdhocDirectiveRecord;

    const held = (): string | null | undefined =>
      container.querySelector('[data-held]')?.getAttribute('data-held');

    beforeEach((): void => {
      api.listAdhocDirectives.mockResolvedValue([directive]);
    });

    it('hands the tasks section the held member read on its own', async (): Promise<void> => {
      api.readAdhocHeldMemberIds.mockResolvedValue(
        new Map([['directive-1', 'member-002']]),
      );
      await renderPage();

      expect(api.readAdhocHeldMemberIds).toHaveBeenCalledWith('instance-a');
      expect(held()).toBe('directive-1:member-002');
      // Named in the page as well.
      expect(api.resolveMemberProfiles).toHaveBeenCalledWith(
        expect.arrayContaining(['member-002']),
      );
    });

    it('keeps the directives on a server that cannot answer it', async (): Promise<void> => {
      api.readAdhocHeldMemberIds.mockRejectedValue(
        new Error('Cannot query field "heldMemberId"'),
      );
      await renderPage();

      expect(api.readAdhocHeldMemberIds).toHaveBeenCalled();
      expect(held()).toBe('directive-1:-');
      expect(text()).not.toContain('heldMemberId');
    });

    it('is not asked for without a pre-approval', async (): Promise<void> => {
      api.listAdhocDirectives.mockResolvedValue([
        { ...directive, type: 'COUNTERSIGN' },
      ]);
      await renderPage();

      expect(api.readAdhocHeldMemberIds).not.toHaveBeenCalled();
    });
  });

  it('says the attachments could not be read, not that there are none', async (): Promise<void> => {
    api.listAttachments.mockRejectedValue(new Error('read is down'));
    await renderPage();

    expect(text()).toContain('附件讀取失敗');
    expect(text()).not.toContain('尚無附件');
  });

  it('keeps the attachments when the signatures fail, and says so', async (): Promise<void> => {
    api.readInstanceSignatures.mockRejectedValue(new Error('read is down'));
    await renderPage();

    expect(rows()).toContain('a.txt');
    expect(history()).toContain('申請人甲');
    expect(text()).toContain('簽章紀錄讀取失敗');
    expect(text()).not.toContain('尚無簽章紀錄');
    expect(error()).toContain('read is down');
  });

  it('keeps the others when the task decisions fail', async (): Promise<void> => {
    api.listTaskDecisionsByTaskIds.mockRejectedValue(new Error('read is down'));
    await renderPage();

    expect(rows()).toContain('a.txt');
    expect(rows()).toContain('申請人甲');
    expect(error()).toContain('read is down');
  });

  it('recovers on the next read', async (): Promise<void> => {
    api.listAttachments.mockRejectedValueOnce(new Error('read is down'));
    api.readInstanceSignatures.mockRejectedValueOnce(new Error('read is down'));
    await renderPage();
    await reread();

    expect(rows()).toContain('a.txt');
    expect(rows()).toContain('申請人甲');
    expect(text()).not.toContain('讀取失敗');
    expect(error()).toBe('');
  });

  it('keeps what it had when a later read fails', async (): Promise<void> => {
    await renderPage();
    api.listAttachments.mockRejectedValue(new Error('read is down'));
    api.readInstanceSignatures.mockRejectedValue(new Error('read is down'));
    await reread();

    expect(rows()).toContain('a.txt');
    expect(rows()).toContain('申請人甲');
    expect(error()).toContain('read is down');
  });

  it('does not call an empty list empty once a later read fails', async (): Promise<void> => {
    api.listAttachments.mockResolvedValue([]);
    api.readInstanceSignatures.mockResolvedValue({
      signatures: [],
      verification: null,
    } as unknown as Awaited<ReturnType<typeof api.readInstanceSignatures>>);
    await renderPage();

    expect(text()).toContain('尚無附件');

    api.listAttachments.mockRejectedValue(new Error('read is down'));
    api.readInstanceSignatures.mockRejectedValue(new Error('read is down'));
    await reread();

    expect(text()).not.toContain('尚無附件');
    expect(text()).not.toContain('尚無簽章紀錄');
  });

  it('says neither is missing while still loading', async (): Promise<void> => {
    api.listAttachments.mockImplementation(() => never());
    await renderPage();

    expect(text()).toContain('附件載入中');
    expect(text()).toContain('簽章紀錄載入中');
    expect(text()).not.toContain('尚無附件');
    expect(text()).not.toContain('尚無簽章紀錄');
  });

  it('says neither is missing when the case itself cannot be read', async (): Promise<void> => {
    api.readApprovalInstance.mockRejectedValue(new Error('case is down'));
    await renderPage();

    expect(error()).toContain('case is down');
    expect(text()).toContain('附件讀取失敗');
    expect(text()).toContain('簽章紀錄讀取失敗');
  });

  describe('when the case is not found', () => {
    const NOT_FOUND = '找不到這個案件，或你沒有權限查看。';
    const refuse = (id: string): Promise<never> =>
      Promise.reject(new Error(`Approval instance ${id} was not found`));
    const empty = (): string | null | undefined =>
      container.querySelector('[data-empty]')?.textContent;

    it('says so once instead of drawing empty sections', async (): Promise<void> => {
      api.readApprovalInstance.mockImplementation(refuse);
      await renderPage();

      expect(empty()).toBe(NOT_FOUND);
      expect(text()).not.toContain('was not found');
      expect(text()).not.toContain('讀取失敗');
      expect(text()).not.toContain('載入');
      expect(container.querySelector('[data-error]')).toBeNull();
      expect(container.querySelector('[data-history]')).toBeNull();
    });

    it('says so on a page without the form section', async (): Promise<void> => {
      api.readApprovalInstance.mockImplementation(refuse);
      await render(
        <InstanceDetailView instanceId="instance-a" showForm={false} />,
      );

      expect(empty()).toBe(NOT_FOUND);
    });

    it('follows the language of the page', async (): Promise<void> => {
      api.readApprovalInstance.mockImplementation(refuse);
      await render(
        <BPMLanguageProvider language="en">
          <InstanceDetailView instanceId="instance-a" />
        </BPMLanguageProvider>,
      );

      expect(empty()).toBe(
        'This case was not found, or you do not have permission to view it.',
      );
    });

    it('draws the next case that can be read', async (): Promise<void> => {
      api.readApprovalInstance.mockImplementationOnce(refuse);
      await renderPage();
      await renderPage('instance-b');

      expect(empty()).toBeUndefined();
      expect(rows()).toContain('a.txt');
    });

    it('keeps a case read before, with the reason above it', async (): Promise<void> => {
      await renderPage();
      api.readApprovalInstance.mockImplementation(refuse);
      await reread();

      expect(empty()).toBeUndefined();
      expect(error()).toBe(NOT_FOUND);
      expect(rows()).toContain('a.txt');
    });
  });

  it('carries nothing over to another case', async (): Promise<void> => {
    await renderPage();
    api.listAttachments.mockRejectedValue(new Error('read is down'));
    api.readInstanceSignatures.mockRejectedValue(new Error('read is down'));
    await renderPage('instance-b');

    expect(rows()).toBe('');
    expect(history()).not.toContain('申請人甲');
    expect(text()).toContain('附件讀取失敗');
    expect(text()).toContain('簽章紀錄讀取失敗');
  });

  it('drops an answer for the case that was left', async (): Promise<void> => {
    let answer: () => void = (): void => undefined;

    api.listAttachments.mockImplementationOnce(
      () =>
        new Promise((resolve): void => {
          answer = (): void => resolve(attachmentList('old.txt'));
        }),
    );
    await renderPage();
    await renderPage('instance-b');
    await act(async (): Promise<void> => answer());

    expect(rows()).toContain('a.txt');
    expect(rows()).not.toContain('old.txt');
  });

  interface Deferred<T> {
    readonly promise: Promise<T>;
    readonly reject: (reason: Error) => void;
    readonly resolve: (value: T) => void;
  }

  function deferred<T>(): Deferred<T> {
    let resolve: Deferred<T>['resolve'] = (): void => undefined;
    let reject: Deferred<T>['reject'] = (): void => undefined;
    const promise = new Promise<T>((onResolve, onReject): void => {
      resolve = onResolve;
      reject = onReject;
    });

    return { promise, reject, resolve };
  }

  async function settle(run: () => void): Promise<void> {
    await act(async (): Promise<void> => run());
  }

  async function press(name: string): Promise<void> {
    await act(async (): Promise<void> => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === name)
        ?.click();
    });
  }

  const windowOf = (title: string): Element | null =>
    container.querySelector(`[data-modal="${title}"]`);
  const loading = (): string | null | undefined =>
    container.querySelector('[data-error]')?.getAttribute('data-loading');
  const verified = (): string | null | undefined =>
    container.querySelector('[data-history]')?.getAttribute('data-verified');

  // The signed-in member filed the case, so it can be cancelled.
  function ownCase(id: string): Awaited<ReturnType<Read>> {
    const record = caseRecord(id);

    return {
      ...record,
      instance: {
        ...record.instance,
        initiatorMemberId: 'member-001',
        viewerCanSupplementAttachments: true,
      },
    };
  }

  function expectNothingOfCaseA(): void {
    expect(text()).not.toContain('instance-a');
    expect(text()).not.toContain('同意');
    expect(text()).not.toContain('取消案件');
  }

  it.each([
    {
      name: 'cannot be read',
      readB: (): ReturnType<Read> => Promise.reject(new Error('b is down')),
    },
    { name: 'never answers', readB: (): ReturnType<Read> => never() },
  ])(
    'shows nothing of the case left when the next one $name',
    async ({ readB }): Promise<void> => {
      api.readApprovalInstance.mockImplementation((id) =>
        id === 'instance-a' ? Promise.resolve(ownCase(id)) : readB(),
      );
      await renderPage();

      expect(text()).toContain('instance-a');
      expect(text()).toContain('同意');

      await renderPage('instance-b');

      expectNothingOfCaseA();
    },
  );

  it('keeps the case on screen while it is read again', async (): Promise<void> => {
    await renderPage();
    api.readApprovalInstance.mockImplementation(() => never());
    await reread();

    expect(text()).toContain('instance-a');
    expect(text()).toContain('同意');
    expect(rows()).toContain('a.txt');
  });

  it('ignores a case that answers after the page left it', async (): Promise<void> => {
    const late = deferred<Awaited<ReturnType<Read>>>();

    api.readApprovalInstance.mockImplementation((id) =>
      id === 'instance-a' ? late.promise : never(),
    );
    await renderPage();
    await renderPage('instance-b');
    await settle(() => late.resolve(ownCase('instance-a')));

    expectNothingOfCaseA();
    expect(loading()).toBe('true');
  });

  it('ignores a failure that arrives after the page left the case', async (): Promise<void> => {
    const late = deferred<Awaited<ReturnType<Read>>>();

    api.readApprovalInstance.mockImplementation((id) =>
      id === 'instance-a' ? late.promise : never(),
    );
    await renderPage();
    await renderPage('instance-b');
    await settle(() => late.reject(new Error('a is down')));

    expect(error()).toBe('');
    expect(loading()).toBe('true');
    expect(text()).not.toContain('讀取失敗');
  });

  it('ignores the first answer after going back to the same case', async (): Promise<void> => {
    const first = deferred<Awaited<ReturnType<Read>>>();

    api.readApprovalInstance.mockImplementationOnce(() => first.promise);
    await renderPage();
    await renderPage('instance-b');
    await renderPage('instance-a');
    await settle(() => first.reject(new Error('old read is down')));

    expect(error()).toBe('');
    expect(rows()).toContain('a.txt');
  });

  it('ignores an older read of the same case that fails late', async (): Promise<void> => {
    await renderPage();

    const older = deferred<Awaited<ReturnType<Read>>>();

    api.readApprovalInstance.mockImplementationOnce(() => older.promise);
    api.readApprovalInstance.mockImplementationOnce(() => never());
    await reread();
    await reread();
    await settle(() => older.reject(new Error('old read is down')));

    expect(error()).toBe('');
    expect(loading()).toBe('true');
  });

  it('keeps the newer case when an older read of it answers late', async (): Promise<void> => {
    await renderPage();

    const older = deferred<Awaited<ReturnType<Read>>>();
    const record = caseRecord('instance-a');

    api.readApprovalInstance.mockImplementationOnce(() => older.promise);
    await reread();
    await reread();
    await settle(() =>
      older.resolve({
        ...record,
        instance: { ...record.instance, title: 'stale title' },
      }),
    );

    expect(text()).not.toContain('stale title');
    expect(loading()).toBe('false');
  });

  it('keeps the newer attachments when older ones arrive late', async (): Promise<void> => {
    const older = deferred<Awaited<ReturnType<typeof api.listAttachments>>>();

    api.listAttachments.mockImplementationOnce(() => older.promise);
    await renderPage();
    await reread();
    await settle(() => older.resolve(attachmentList('old.txt')));

    expect(rows()).toContain('a.txt');
    expect(rows()).not.toContain('old.txt');
    expect(loading()).toBe('false');
  });

  it('lets a replaced read finish only when the newer one has', async (): Promise<void> => {
    await renderPage();

    const older = deferred<Awaited<ReturnType<Read>>>();
    const newer = deferred<Awaited<ReturnType<Read>>>();
    const done: string[] = [];

    api.readApprovalInstance.mockImplementationOnce(() => older.promise);
    api.readApprovalInstance.mockImplementationOnce(() => newer.promise);
    await settle(() => void mockOnChanged().then(() => done.push('older')));
    await settle(() => void mockOnChanged().then(() => done.push('newer')));
    await settle(() => older.resolve(caseRecord('instance-a')));

    expect(done).toEqual([]);

    await settle(() => newer.resolve(caseRecord('instance-a')));

    expect([...done].sort()).toEqual(['newer', 'older']);
  });

  it('does not read a case again for a handler left from it', async (): Promise<void> => {
    await renderPage();

    const leftBehind = mockOnChanged;

    await renderPage('instance-b');
    await settle(() => void leftBehind());

    expect(text()).toContain('instance-b');
    expect(text()).not.toContain('instance-a');
    expect(api.readApprovalInstance).toHaveBeenCalledTimes(2);
  });

  it('drops signer names that arrive for the case that was left', async (): Promise<void> => {
    const late = deferred<readonly MemberProfileRecord[]>();

    api.readInstanceSignatures.mockResolvedValueOnce(
      signatureList('member-009'),
    );
    api.resolveMemberProfiles.mockImplementation((ids) =>
      ids.length === 1 && ids[0] === 'member-009'
        ? late.promise
        : Promise.resolve(profiles(ids)),
    );
    await renderPage();
    await renderPage('instance-b');
    await settle(() => late.resolve(profiles(['member-009'])));

    expect(history()).not.toContain('代簽人乙');
  });

  it('does not call an older signature list verified', async (): Promise<void> => {
    await renderPage();

    expect(text()).toContain('簽章鏈已驗證');
    expect(verified()).toBe('true');

    api.readInstanceSignatures.mockRejectedValue(new Error('read is down'));
    await reread();

    expect(rows()).toContain('申請人甲');
    expect(text()).not.toContain('簽章鏈已驗證');
    expect(text()).toContain('簽章紀錄讀取失敗，以下是上次讀到的內容。');
    expect(verified()).toBe('false');
  });

  it('says an attachment list is an older one', async (): Promise<void> => {
    await renderPage();
    api.listAttachments.mockRejectedValue(new Error('read is down'));
    await reread();

    expect(text()).toContain('附件讀取失敗，以下是上次讀到的清單。');
    expect(rows()).toContain('a.txt');
  });

  it('marks the lists as older ones when the case cannot be read again', async (): Promise<void> => {
    await renderPage();
    api.readApprovalInstance.mockRejectedValue(new Error('case is down'));
    await reread();

    expect(text()).not.toContain('簽章鏈已驗證');
    expect(text()).toContain('簽章紀錄讀取失敗，以下是上次讀到的內容。');
    expect(text()).toContain('附件讀取失敗，以下是上次讀到的清單。');
    expect(verified()).toBe('false');
  });

  it('drops a webhook poll that a newer read has overtaken', async (): Promise<void> => {
    type Deliveries = Awaited<
      ReturnType<typeof api.listWorkflowWebhookDeliveries>
    >;
    const delivery = (id: string, status: string): Deliveries =>
      [{ id, status }] as unknown as Deliveries;
    const late = deferred<Deliveries>();
    const shown = (): string =>
      container.querySelector('[data-webhooks]')?.textContent ?? '';

    jest.useFakeTimers();
    mockIsAdmin = true;
    api.listWorkflowWebhookDeliveries
      .mockResolvedValueOnce(delivery('first', 'PENDING'))
      .mockImplementationOnce(() => late.promise)
      .mockResolvedValue(delivery('newer', 'DELIVERED'));
    await renderPage();
    await act(async (): Promise<void> => {
      await jest.advanceTimersByTimeAsync(3000);
    });
    await reread();

    expect(shown()).toBe('newer');

    await settle(() => late.resolve(delivery('older', 'PENDING')));

    expect(shown()).toBe('newer');
    jest.useRealTimers();
  });

  it('does not carry a picked supplement file to another case', async (): Promise<void> => {
    const section = (id: string): ReactElement => (
      <InstanceAttachmentsSection
        attachments={[]}
        canSupplement
        instanceId={id}
        onDownload={(): void => undefined}
        onPreview={(): void => undefined}
      />
    );

    await render(section('instance-a'));
    await render(section('instance-b'));
    await press('補充附件');

    expect(windowOf('補充附件')?.getAttribute('data-mounted-for')).toBe(
      'instance-b',
    );
  });

  it('closes the cancel window and forgets the reason on another case', async (): Promise<void> => {
    api.readApprovalInstance.mockImplementation(async (id) => ownCase(id));
    await renderPage();
    await press('取消案件');
    await act(async (): Promise<void> => {
      const field = container.querySelector('textarea') as HTMLTextAreaElement;

      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set?.call(field, '重複送件');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await renderPage('instance-b');

    expect(windowOf('取消案件')).toBeNull();

    await press('取消案件');

    expect(container.querySelector('textarea')?.value).toBe('');
  });

  it('closes the preview on another case, and opens none that arrives late', async (): Promise<void> => {
    api.listAttachments.mockResolvedValue(
      attachmentList('a.pdf').map((attachment) => ({
        ...attachment,
        mimeType: 'application/pdf',
      })),
    );
    api.readAttachmentPreviewUrl.mockResolvedValueOnce('blob:a');
    await renderPage();
    await press('預覽');

    expect(windowOf('PDF 預覽')).not.toBeNull();

    await renderPage('instance-b');

    expect(windowOf('PDF 預覽')).toBeNull();

    const late = deferred<string>();

    api.readAttachmentPreviewUrl.mockImplementationOnce(() => late.promise);
    await press('預覽');
    await renderPage('instance-a');
    await settle(() => late.resolve('blob:b'));

    expect(windowOf('PDF 預覽')).toBeNull();
  });

  it.each([
    { button: '收回修改', title: '收回' },
    { button: '取回重辦', title: '撤回' },
    { button: '補充附件', title: '補充附件' },
  ])(
    'closes the $title window on another case',
    async ({ button, title }): Promise<void> => {
      api.readApprovalInstance.mockImplementation(async (id) => ownCase(id));
      api.readCanRecallApprovalInstance.mockResolvedValue(true);
      api.readRecallableTaskId.mockResolvedValue('task-0');
      await renderPage();
      await press(button);

      expect(windowOf(title)).not.toBeNull();

      await renderPage('instance-b');

      expect(windowOf(title)).toBeNull();
    },
  );

  it('keeps a failed cancel of the case left off the next one', async (): Promise<void> => {
    const late =
      deferred<Awaited<ReturnType<typeof api.cancelApprovalInstance>>>();

    api.readApprovalInstance.mockImplementation(async (id) => ownCase(id));
    const announced = jest
      .spyOn(Message, 'error')
      .mockImplementation(() => 'message');

    api.cancelApprovalInstance.mockImplementation(() => late.promise);
    await renderPage();
    await press('取消案件');
    await press('確認');
    await renderPage('instance-b');
    await settle(() => late.reject(new Error('cancel refused')));

    expect(error()).toBe('');
    expect(announced).toHaveBeenCalledWith(
      '「instance-a」的取消沒有完成：cancel refused',
    );
    announced.mockRestore();
  });
});
