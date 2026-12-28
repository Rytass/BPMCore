import { Message } from '@mezzanine-ui/react';
import { act, createRef, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BPMGraphQLRequestError } from '@rytass/bpm-core-client';
import { searchOrgUnitOptions } from '@rytass/bpm-core-client/organization';
import {
  cancelAdhocDirective,
  decideTask,
  listAdhocTargetCandidates,
  requestAdhocCountersign,
  configureAdhocStageNotification,
  requestAdhocPreApproval,
  searchAdhocTargetPositionOptions,
  searchMembers,
  type AdhocTargetCandidateListRecord,
  type ActivityLogRecord,
  type AdhocDirectiveRecord,
  type ApprovalInstanceRecord,
  type MemberProfileRecord,
  type TaskRecord,
} from '@rytass/bpm-core-client/workflow';
import {
  InstanceTasksSection,
  type InstanceTasksSectionFill,
  type InstanceTasksSectionHandle,
} from './InstanceTasksSection';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/table', () => ({}));
jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'tight' },
  FormFieldLayout: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));

// Everything this section imports from Mezzanine is a pass-through container
// except the table, which renders each column the way the real one would.
jest.mock('@mezzanine-ui/react', () => {
  const Container = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => <div>{props.children as ReactNode}</div>;
  const Table = (props: Readonly<Record<string, unknown>>): ReactElement => {
    const columns = props.columns as readonly {
      readonly dataIndex?: string;
      readonly key: string;
      readonly render?: (row: unknown) => ReactNode;
      readonly title: string;
    }[];
    const rows = props.dataSource as readonly Record<string, unknown>[];

    return (
      <div>
        {rows.map((row): ReactElement => (
          <div data-row={row['key'] as string} key={row['key'] as string}>
            {columns.map((column): ReactElement => (
              <span data-column={column.title} key={column.key}>
                {column.render
                  ? column.render(row)
                  : (row[column.dataIndex ?? column.key] as ReactNode)}
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const Badge = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <span data-badge={String(props.variant)}>{String(props.text)}</span>
  );
  const Description = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div data-description={String(props.title)}>
      {props.children as ReactNode}
    </div>
  );
  // Renders only while open, with a button standing in for its confirm that
  // follows `confirmButtonProps.disabled`, and a second one that is always
  // enabled: a confirm that reaches the handler without the button (the Enter
  // key, say), so the handler's own guard can be tested apart from the button.
  const Modal = (props: Readonly<Record<string, unknown>>): ReactElement | null =>
    props.open === true ? (
      <div data-modal={String(props.title)}>
        {props.children as ReactNode}
        <button
          data-modal-confirm={String(props.title)}
          disabled={
            (
              props.confirmButtonProps as
                | Readonly<{ disabled?: boolean }>
                | undefined
            )?.disabled === true
          }
          onClick={props.onConfirm as () => void}
          type="button"
        />
        <button
          data-modal-confirm-forced={String(props.title)}
          onClick={props.onConfirm as () => void}
          type="button"
        />
        <button
          data-modal-close={String(props.title)}
          onClick={props.onClose as () => void}
          type="button"
        />
      </div>
    ) : null;
  // A real textarea, so a test can type into the dialogs.
  const Textarea = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <textarea
      onChange={props.onChange as () => void}
      value={props.value as string}
    />
  );
  // The controls of the add-signer dialog, reduced to what a test drives: a
  // button per option, a chip with a remove button per selected value, and a
  // button standing in for opening the dropdown (which is what loads options).
  type PickerOption = Readonly<{ id: string; name: string }>;
  const AutoComplete = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => {
    const name = (props.inputProps as Readonly<{ name: string }>).name;
    const multiple = props.mode === 'multiple';
    const selected = multiple
      ? (props.value as readonly PickerOption[])
      : props.value
        ? [props.value as PickerOption]
        : [];
    const onChange = props.onChange as (value: unknown) => void;

    return (
      <div data-autocomplete={name}>
        <button
          data-open={name}
          onClick={(): void =>
            (props.onVisibilityChange as (open: boolean) => void)(true)
          }
          type="button"
        />
        {selected.map((option): ReactElement => (
          <span data-chip={option.id} key={option.id}>
            {option.name}
            <button
              data-remove={option.id}
              onClick={(): void =>
                onChange(
                  multiple
                    ? selected.filter((item) => item.id !== option.id)
                    : null,
                )
              }
              type="button"
            />
          </span>
        ))}
        {(props.options as readonly PickerOption[]).map(
          (option): ReactElement => (
            <button
              data-option={option.id}
              key={option.id}
              onClick={(): void =>
                onChange(multiple ? [...selected, option] : option)
              }
              type="button"
            >
              {option.name}
            </button>
          ),
        )}
      </div>
    );
  };
  const Select = (props: Readonly<Record<string, unknown>>): ReactElement => {
    const options = props.options as readonly PickerOption[];

    return (
      <div data-select={options.map((option) => option.id).join(',')}>
        <span data-select-value="">
          {(props.value as PickerOption | null)?.name}
        </span>
        {options.map((option): ReactElement => (
          <button
            data-select-option={option.id}
            key={option.id}
            onClick={(): void =>
              (props.onChange as (value: unknown) => void)(option)
            }
            type="button"
          />
        ))}
      </div>
    );
  };
  const Button = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <button
      data-button={typeof props.children === 'string' ? props.children : ''}
      data-loading={String(props.loading === true)}
      disabled={props.disabled === true}
      onClick={props.onClick as () => void}
      type="button"
    >
      {props.children as ReactNode}
    </button>
  );
  const Checkbox = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <input
      checked={props.checked === true}
      data-checkbox={String(props.label)}
      onChange={props.onChange as () => void}
      type="checkbox"
    />
  );
  const InlineMessage = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div data-inline-message={String(props.severity)}>
      {String(props.content)}
    </div>
  );
  // Shows the hint text, which the pass-through container would drop.
  const FormField = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => (
    <div data-field={String(props.name)}>
      {props.hintText as ReactNode}
      {props.children as ReactNode}
    </div>
  );
  const mocks: Readonly<Record<string, unknown>> = {
    AutoComplete,
    Badge,
    Button,
    Checkbox,
    Description,
    FormField,
    InlineMessage,
    Message: { error: jest.fn(), warning: jest.fn() },
    Modal,
    Select,
    Table,
    Textarea,
  };

  return new Proxy(mocks, {
    get: (target, key): unknown =>
      typeof key === 'string' && key in target
        ? target[key]
        : key === '__esModule'
          ? true
          : Container,
  });
});

jest.mock('@rytass/bpm-core-client/organization', () => ({
  searchOrgUnitOptions: jest.fn(),
}));

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  cancelAdhocDirective: jest.fn(),
  configureAdhocCompletionNotification: jest.fn(),
  configureAdhocStageNotification: jest.fn(),
  decideTask: jest.fn(),
  listAdhocTargetCandidates: jest.fn(),
  requestAdhocCountersign: jest.fn(),
  requestAdhocPreApproval: jest.fn(),
  searchAdhocTargetPositionOptions: jest.fn(),
  searchMembers: jest.fn(),
}));

function task(value: Partial<TaskRecord>): TaskRecord {
  return {
    adhocDirectiveId: null,
    adhocOriginTaskId: null,
    adhocType: null,
    assigneeMemberId: 'member-001',
    assignmentType: 'DIRECT_MEMBER',
    candidateMemberIds: [],
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    decisionPolicySnapshotJson: '{}',
    delegationChainJson: '[]',
    id: 'task-1',
    instanceId: 'instance-1',
    isAdhoc: false,
    nodeId: 'band-0',
    openedAt: null,
    originalAssigneeMemberId: null,
    slaDueAt: null,
    status: 'PENDING',
    tokenId: 'token-1',
    ...value,
  };
}

function instanceWithLabels(
  labels: Readonly<Record<string, string>>,
): ApprovalInstanceRecord {
  return {
    id: 'instance-1',
    workflowSnapshot: {
      edges: [],
      meta: { schemaVersion: 1 },
      nodes: Object.entries(labels).map(([id, label]) => ({
        data: {
          label,
          returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
        },
        id,
        position: { x: 0, y: 0 },
        type: 'userTask',
      })),
    },
  } as unknown as ApprovalInstanceRecord;
}

describe('InstanceTasksSection node column', () => {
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

  async function render(
    tasks: readonly TaskRecord[],
    instance: ApprovalInstanceRecord,
  ): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[]}
          currentMemberId="member-009"
          instance={instance}
          memberProfilesById={new Map()}
          onChanged={jest.fn()}
          tasks={tasks}
        />,
      );
    });
  }

  const nodeCell = (taskId: string): string | undefined =>
    container.querySelector(`[data-row="${taskId}"] [data-column="節點"]`)
      ?.textContent ?? undefined;

  it('names the node from the snapshot and marks ad-hoc tasks', async (): Promise<void> => {
    await render(
      [
        task({ id: 'task-1' }),
        task({
          adhocType: 'COUNTERSIGN',
          id: 'task-2',
          isAdhoc: true,
        }),
      ],
      instanceWithLabels({ 'band-0': '部門主管簽核' }),
    );

    expect(nodeCell('task-1')).toBe('部門主管簽核');
    expect(nodeCell('task-2')).toBe('部門主管簽核（臨時會簽）');
  });

  // Behaviour change from the shared ad-hoc marker helper: a blank snapshot
  // label used to render as an empty cell, it now shows the node id.
  it('shows the node id when the snapshot label is blank', async (): Promise<void> => {
    await render(
      [task({ id: 'task-1' })],
      instanceWithLabels({ 'band-0': '  ' }),
    );

    expect(nodeCell('task-1')).toBe('band-0');
  });
});

describe('InstanceTasksSection pre-approval that holds its requester', () => {
  let container: HTMLDivElement;
  let root: Root;
  const onChanged = jest.fn();
  const held = {
    createdAt: '2026-10-01T00:00:00.000Z',
    createdByMemberId: 'member-001',
    heldMemberId: 'member-001',
    id: 'directive-1',
    originTaskId: 'task-1',
    status: 'CONSUMED',
    targetValueJson: '{"memberIds":["member-002"]}',
    type: 'PRE_APPROVAL',
  } as unknown as AdhocDirectiveRecord;
  const originTask = task({ id: 'task-1', status: 'ON_HOLD' });
  const addedTask = task({
    adhocDirectiveId: 'directive-1',
    adhocOriginTaskId: 'task-1',
    adhocType: 'PRE_APPROVAL',
    assigneeMemberId: 'member-002',
    id: 'task-2',
    isAdhoc: true,
  });

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onChanged.mockReset();
    jest.mocked(cancelAdhocDirective).mockReset();
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function show({
    currentMemberId = 'member-001',
    directive = held,
    tasks = [originTask, addedTask],
  }: {
    readonly currentMemberId?: string;
    readonly directive?: AdhocDirectiveRecord;
    readonly tasks?: readonly TaskRecord[];
  } = {}): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[directive]}
          currentMemberId={currentMemberId}
          instance={instanceWithLabels({ 'band-0': '主管' })}
          memberProfilesById={
            new Map([
              [
                'member-002',
                {
                  email: 'b@example.com',
                  memberId: 'member-002',
                  name: '乙',
                } as unknown as MemberProfileRecord,
              ],
            ])
          }
          onChanged={onChanged}
          tasks={tasks}
        />,
      );
    });
  }

  const status = (taskId: string): string | undefined =>
    container.querySelector(`[data-row="${taskId}"] [data-column="狀態"]`)
      ?.textContent ?? undefined;
  const withdrawButton = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>('[data-button="撤回"]');

  it('names who the task waits for', async (): Promise<void> => {
    await show();

    expect(status('task-1')).toBe('等 乙 加簽中');
    expect(status('task-2')).toBe('待處理');
  });

  it('says who waits on a stage that others can still sign', async (): Promise<void> => {
    await show({
      tasks: [task({ id: 'task-1', status: 'PENDING' }), addedTask],
    });

    expect(status('task-1')).toBe('待處理（member-001 等 乙 加簽中）');
  });

  it('offers the withdrawal to the member on hold only', async (): Promise<void> => {
    await show();
    expect(withdrawButton()).not.toBeNull();

    await show({ currentMemberId: 'member-002' });
    expect(withdrawButton()).toBeNull();

    // An administrator moved the seat: it is the new member's to withdraw.
    await show({
      currentMemberId: 'member-003',
      directive: { ...held, heldMemberId: 'member-003' },
    });
    expect(withdrawButton()).not.toBeNull();
  });

  it('drops the wait and the withdrawal once the pre-approval ended', async (): Promise<void> => {
    await show({
      tasks: [
        task({ id: 'task-1', status: 'PENDING' }),
        { ...addedTask, status: 'COMPLETED' },
      ],
    });

    expect(status('task-1')).toBe('待處理');
    expect(withdrawButton()).toBeNull();
  });

  it('leaves an ordinary pre-approval as it was', async (): Promise<void> => {
    await show({
      directive: { ...held, heldMemberId: null },
      tasks: [task({ id: 'task-1' }), addedTask],
    });

    expect(status('task-1')).toBe('待處理');
    expect(withdrawButton()).toBeNull();
  });

  it('says in Chinese that the pre-approval ended first, and reloads', async (): Promise<void> => {
    jest
      .mocked(cancelAdhocDirective)
      .mockRejectedValue(
        new BPMGraphQLRequestError('not pending', [], 'TASK_NOT_PENDING'),
      );
    await show();
    await act(async (): Promise<void> => withdrawButton()?.click());

    expect(container.textContent).toContain('這筆加簽已經結束，不能撤回了');
    expect(container.textContent).not.toContain('not pending');
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});

describe('InstanceTasksSection approver fill', () => {
  let container: HTMLDivElement;
  let root: Root;

  const fillInstance = {
    id: 'instance-1',
    workflowSnapshot: {
      edges: [],
      meta: { schemaVersion: 1 },
      nodes: [
        {
          data: {
            allowReject: true,
            fieldAccess: [
              { display: 'SHOW', fieldKey: 'invoiceNo', fill: 'REQUIRED' },
              { display: 'SHOW', fieldKey: 'items', fill: 'OPTIONAL' },
            ],
            label: '財務',
            returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
          },
          id: 'band-0',
          position: { x: 0, y: 0 },
          type: 'userTask',
        },
      ],
    },
  } as unknown as ApprovalInstanceRecord;
  const fill = {
    expectedFormDataFingerprint: 'fp-1',
    formData: { invoiceNo: 'INV-9', items: undefined },
    summary: [{ fieldKey: 'invoiceNo', label: '發票號碼', text: 'INV-9' }],
  };

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.mocked(decideTask).mockReset();
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function render(
    tasks: readonly TaskRecord[],
    onFillApproveError: (message: string) => boolean = jest.fn(() => false),
    onDecidingChange?: (deciding: boolean) => void,
  ): Promise<React.RefObject<InstanceTasksSectionHandle | null>> {
    const ref = createRef<InstanceTasksSectionHandle>();

    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[]}
          currentMemberId="member-001"
          fill={fill}
          instance={fillInstance}
          memberProfilesById={new Map()}
          onChanged={jest.fn()}
          onDecidingChange={onDecidingChange}
          onFillApproveError={onFillApproveError}
          ref={ref}
          tasks={tasks}
        />,
      );
    });

    return ref;
  }

  async function approve(
    ref: React.RefObject<InstanceTasksSectionHandle | null>,
  ): Promise<void> {
    await act(async (): Promise<void> => {
      ref.current?.handleApprove();
    });
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>('[data-modal-confirm="簽核意見"]')
        ?.click();
    });
  }

  const fillCell = (taskId: string): string | null =>
    container.querySelector(`[data-row="${taskId}"] [data-column="補填"]`)
      ?.textContent ?? null;

  it('marks open tasks at a fill node, but not ad-hoc or closed ones', async (): Promise<void> => {
    await render([
      task({ id: 'task-1' }),
      task({ id: 'task-2', isAdhoc: true, adhocType: 'COUNTERSIGN' }),
      task({ id: 'task-3', status: 'COMPLETED' }),
    ]);

    expect(fillCell('task-1')).toBe('需補填 1 欄');
    expect(fillCell('task-2')).toBe('');
    expect(fillCell('task-3')).toBe('');
  });

  it('lists the fill in the approve dialog and sends it with the approval', async (): Promise<void> => {
    jest.mocked(decideTask).mockResolvedValue(
      {} as Awaited<ReturnType<typeof decideTask>>,
    );
    const ref = await render([task({ id: 'task-1' })]);

    await act(async (): Promise<void> => {
      ref.current?.handleApprove();
    });

    expect(
      container.querySelector('[data-description="發票號碼"]')?.textContent,
    ).toBe('INV-9');

    await approve(ref);

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPROVED',
        fill: {
          expectedFormDataFingerprint: 'fp-1',
          formData: fill.formData,
        },
        taskId: 'task-1',
      }),
    );
  });

  it('reports the decision settling, so the header buttons come back', async (): Promise<void> => {
    jest.mocked(decideTask).mockResolvedValue(
      {} as Awaited<ReturnType<typeof decideTask>>,
    );
    const onDecidingChange = jest.fn();
    const ref = await render(
      [task({ id: 'task-1' })],
      undefined,
      onDecidingChange,
    );

    await approve(ref);

    expect(onDecidingChange.mock.calls).toEqual([[false], [true], [false]]);
  });

  it('reports a failed decision settling too', async (): Promise<void> => {
    jest.mocked(decideTask).mockRejectedValue(new Error('Task task-1 is not pending'));
    const onDecidingChange = jest.fn();
    const ref = await render(
      [task({ id: 'task-1' })],
      undefined,
      onDecidingChange,
    );

    await approve(ref);

    expect(onDecidingChange).toHaveBeenLastCalledWith(false);
    expect(onDecidingChange).toHaveBeenCalledWith(true);
  });

  it('never sends a fill from an ad-hoc task', async (): Promise<void> => {
    jest.mocked(decideTask).mockResolvedValue(
      {} as Awaited<ReturnType<typeof decideTask>>,
    );
    const ref = await render([
      task({ adhocType: 'COUNTERSIGN', id: 'task-1', isAdhoc: true }),
    ]);

    await approve(ref);

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'APPROVED', fill: null }),
    );
  });

  it('closes the dialog when the container takes the error', async (): Promise<void> => {
    const message =
      'Approval instance instance-1 form data changed; refresh and retry';
    const onFillApproveError = jest.fn(() => true);

    jest.mocked(decideTask).mockRejectedValue(new Error(message));
    const ref = await render([task({ id: 'task-1' })], onFillApproveError);

    await approve(ref);

    expect(onFillApproveError).toHaveBeenCalledWith(message, [], null);
    expect(container.querySelector('[data-modal="簽核意見"]')).toBeNull();
  });

  it('hands the host error code to the container with the message', async (): Promise<void> => {
    const message = '補填時不能新增、刪除或調整明細列的順序';
    const onFillApproveError = jest.fn(() => true);

    jest.mocked(decideTask).mockRejectedValue(
      new BPMGraphQLRequestError(
        message,
        [],
        'FORM_FIELD_ACCESS_TABLE_ROWS_LOCKED',
      ),
    );
    const ref = await render([task({ id: 'task-1' })], onFillApproveError);

    await approve(ref);

    expect(onFillApproveError).toHaveBeenCalledWith(
      message,
      [],
      'FORM_FIELD_ACCESS_TABLE_ROWS_LOCKED',
    );
  });

  it('keeps the dialog open with the message when the container does not', async (): Promise<void> => {
    jest.mocked(decideTask).mockRejectedValue(new Error('Task task-1 is not pending'));
    const ref = await render([task({ id: 'task-1' })]);

    await approve(ref);

    expect(
      container.querySelector('[data-modal="簽核意見"]')?.textContent,
    ).toContain('Task task-1 is not pending');
  });
});

describe('InstanceTasksSection approval comment', () => {
  let container: HTMLDivElement;
  let root: Root;

  function instanceWithApprovalComment(
    requireApprovalComment: boolean | undefined,
  ): ApprovalInstanceRecord {
    return {
      id: 'instance-1',
      workflowSnapshot: {
        edges: [],
        meta: { schemaVersion: 1 },
        nodes: [
          {
            data: {
              allowReject: true,
              label: '財務',
              returnBehavior: {
                allowReturn: false,
                allowedTargets: 'PREVIOUS',
              },
              ...(requireApprovalComment === undefined
                ? {}
                : { requireApprovalComment }),
            },
            id: 'band-0',
            position: { x: 0, y: 0 },
            type: 'userTask',
          },
        ],
      },
    } as unknown as ApprovalInstanceRecord;
  }

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.mocked(decideTask).mockReset();
    jest
      .mocked(decideTask)
      .mockResolvedValue({} as Awaited<ReturnType<typeof decideTask>>);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function openApproveDialog(
    requireApprovalComment: boolean | undefined,
    tasks: readonly TaskRecord[] = [task({ id: 'task-1' })],
  ): Promise<void> {
    const ref = createRef<InstanceTasksSectionHandle>();

    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[]}
          currentMemberId="member-001"
          instance={instanceWithApprovalComment(requireApprovalComment)}
          memberProfilesById={new Map()}
          onChanged={jest.fn()}
          ref={ref}
          tasks={tasks}
        />,
      );
    });
    await act(async (): Promise<void> => {
      ref.current?.handleApprove();
    });
  }

  async function typeComment(text: string): Promise<void> {
    const textarea = container.querySelector<HTMLTextAreaElement>(
      '[data-modal="簽核意見"] textarea',
    );

    await act(async (): Promise<void> => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set?.call(textarea, text);
      textarea?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function confirm(): Promise<void> {
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>('[data-modal-confirm="簽核意見"]')
        ?.click();
    });
  }

  async function confirmWithoutTheButton(): Promise<void> {
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>(
          '[data-modal-confirm-forced="簽核意見"]',
        )
        ?.click();
    });
  }

  const confirmButton = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>(
      '[data-modal-confirm="簽核意見"]',
    );

  it('disables the confirm button while the node requires a comment and none is written', async (): Promise<void> => {
    await openApproveDialog(true);

    expect(confirmButton()?.disabled).toBe(true);

    await typeComment('   ');

    expect(confirmButton()?.disabled).toBe(true);

    await typeComment('金額已核對');

    expect(confirmButton()?.disabled).toBe(false);
  });

  it.each([undefined, false])(
    'keeps the confirm button enabled without a comment when requireApprovalComment is %j',
    async (requireApprovalComment: boolean | undefined): Promise<void> => {
      await openApproveDialog(requireApprovalComment);

      expect(confirmButton()?.disabled).toBe(false);
    },
  );

  it('does not send an approval without a comment when the node requires one', async (): Promise<void> => {
    await openApproveDialog(true);
    await confirmWithoutTheButton();

    expect(decideTask).not.toHaveBeenCalled();
    expect(
      container.querySelector('[data-modal="簽核意見"]'),
    ).not.toBeNull();
  });

  it('does not send an approval whose comment is only spaces when the node requires one', async (): Promise<void> => {
    await openApproveDialog(true);
    await typeComment('   ');
    await confirmWithoutTheButton();

    expect(decideTask).not.toHaveBeenCalled();
  });

  it('sends the trimmed comment once the node requires one and it is written', async (): Promise<void> => {
    await openApproveDialog(true);
    await typeComment('  金額已核對  ');
    await confirm();

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPROVED',
        comment: '金額已核對',
        taskId: 'task-1',
      }),
    );
  });

  it('holds an ad-hoc signer to the main node requirement too', async (): Promise<void> => {
    await openApproveDialog(true, [
      task({ adhocType: 'COUNTERSIGN', id: 'task-1', isAdhoc: true }),
    ]);

    expect(confirmButton()?.disabled).toBe(true);

    await confirmWithoutTheButton();

    expect(decideTask).not.toHaveBeenCalled();
  });

  it.each([undefined, false])(
    'still sends an approval without a comment when requireApprovalComment is %j',
    async (requireApprovalComment: boolean | undefined): Promise<void> => {
      await openApproveDialog(requireApprovalComment);
      await confirm();

      expect(decideTask).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'APPROVED', comment: null }),
      );
    },
  );
});

describe('InstanceTasksSection add-signer dialog lookup', () => {
  let container: HTMLDivElement;
  let root: Root;
  let ref: React.RefObject<InstanceTasksSectionHandle | null>;

  const signerInstance = {
    id: 'instance-1',
    workflowSnapshot: {
      edges: [],
      meta: { schemaVersion: 1 },
      nodes: [
        {
          data: {
            allowAddSigner: true,
            allowReject: true,
            label: '財務',
            returnBehavior: { allowReturn: false, allowedTargets: 'PREVIOUS' },
          },
          id: 'band-0',
          position: { x: 0, y: 0 },
          type: 'userTask',
        },
      ],
    },
  } as unknown as ApprovalInstanceRecord;
  const profile = (
    memberId: string,
  ): Readonly<{ email: string; memberId: string; name: string }> => ({
    email: `${memberId}@example.com`,
    memberId,
    name: `姓名${memberId}`,
  });
  const candidate = (
    memberId: string,
    positionName: string | null = null,
  ): AdhocTargetCandidateListRecord['members'][number] => ({
    memberId,
    name: `姓名${memberId}`,
    orgUnitName: '業務部',
    positionName,
  });
  const found = (
    ...memberIds: readonly string[]
  ): AdhocTargetCandidateListRecord => ({
    limit: 200,
    members: memberIds.map((memberId) => candidate(memberId)),
    truncated: false,
  });

  function deferred<T>(): {
    readonly promise: Promise<T>;
    readonly reject: (reason: unknown) => void;
    readonly resolve: (value: T) => void;
  } {
    const handlers = {
      reject: (_reason: unknown): void => undefined,
      resolve: (_value: T): void => undefined,
    };
    const promise = new Promise<T>((resolve, reject): void => {
      Object.assign(handlers, { reject, resolve });
    });

    return { promise, reject: handlers.reject, resolve: handlers.resolve };
  }

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    ref = createRef<InstanceTasksSectionHandle>();
    jest.mocked(searchMembers).mockReset();
    jest.mocked(searchMembers).mockResolvedValue(
      ['m-a', 'm-b', 'm-c', 'm-d'].map(profile),
    );
    jest.mocked(searchOrgUnitOptions).mockReset();
    jest.mocked(searchOrgUnitOptions).mockResolvedValue([
      { code: 'S', deleted: false, id: 'org-1', name: '業務部' },
      { code: 'F', deleted: false, id: 'org-2', name: '財務部' },
    ]);
    jest.mocked(searchAdhocTargetPositionOptions).mockReset();
    jest.mocked(searchAdhocTargetPositionOptions).mockResolvedValue([
      { code: 'MGR', id: 'pos-1', name: '經理' },
      { code: 'CLERK', id: 'pos-2', name: '專員' },
    ]);
    jest.mocked(listAdhocTargetCandidates).mockReset();
    jest.mocked(requestAdhocCountersign).mockReset();
    jest
      .mocked(requestAdhocCountersign)
      .mockResolvedValue({} as Awaited<ReturnType<typeof requestAdhocCountersign>>);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function openDialog(
    mode: 'COMPLETION_NOTIFY' | 'COUNTERSIGN' | 'PRE_APPROVAL' | 'STAGE_NOTIFY' = 'COUNTERSIGN',
  ): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[]}
          currentMemberId="member-001"
          instance={signerInstance}
          memberProfilesById={new Map()}
          onChanged={jest.fn()}
          ref={ref}
          tasks={[task({ id: 'task-1' })]}
        />,
      );
    });
    await act(async (): Promise<void> => {
      ref.current?.openAdhocModal(mode);
    });
  }

  const pick = <T extends HTMLElement = HTMLElement>(
    selector: string,
  ): T | null => container.querySelector<T>(selector);

  async function click(selector: string): Promise<void> {
    const element = pick(selector);

    expect(element).not.toBeNull();
    await act(async (): Promise<void> => {
      element?.click();
    });
  }

  const memberPicker = '[data-autocomplete="adhoc-member-search"]';
  const orgUnitPicker = '[data-autocomplete="adhoc-org-unit-search"]';
  const addByOrgUnitButton = '[data-button="加入這個部門的人"]';
  const positionPicker = '[data-autocomplete="adhoc-position-search"]';
  const addByPositionButton = '[data-button="加入這個職位的人"]';
  const lookupModeSelect = '[data-select="NAME,ORG_UNIT,POSITION"]';
  const confirmButton = '[data-modal-confirm="臨時會簽"]';

  async function addByName(...memberIds: readonly string[]): Promise<void> {
    for (const memberId of memberIds) {
      await click(`${memberPicker} [data-option="${memberId}"]`);
    }
  }

  async function switchLookupMode(
    mode: 'NAME' | 'ORG_UNIT' | 'POSITION',
  ): Promise<void> {
    await click(`${lookupModeSelect} [data-select-option="${mode}"]`);
  }

  async function chooseOrgUnit(orgUnitId = 'org-1'): Promise<void> {
    await click(`${orgUnitPicker} [data-open]`);
    await click(`${orgUnitPicker} [data-option="${orgUnitId}"]`);
  }

  async function choosePosition(positionId = 'pos-1'): Promise<void> {
    await click(`${positionPicker} [data-open]`);
    await click(`${positionPicker} [data-option="${positionId}"]`);
  }

  async function lookUpByPosition(): Promise<void> {
    await switchLookupMode('POSITION');
    await choosePosition();
    await click(addByPositionButton);
  }

  async function lookUpByOrgUnit(): Promise<void> {
    await switchLookupMode('ORG_UNIT');
    await chooseOrgUnit();
    await click(addByOrgUnitButton);
  }

  const signerIds = (): readonly string[] =>
    Array.from(
      container.querySelectorAll<HTMLElement>(`${memberPicker} [data-chip]`),
    ).map((chip) => chip.dataset['chip'] ?? '');
  const notice = (): HTMLElement | null =>
    pick('[data-modal="臨時會簽"] [data-inline-message]');

  it('sends the hand-picked and looked-up signers together, minus the one removed', async (): Promise<void> => {
    jest
      .mocked(listAdhocTargetCandidates)
      .mockResolvedValue(found('m-b', 'm-c', 'm-d'));
    await openDialog();
    await addByName('m-a', 'm-b');
    await lookUpByOrgUnit();

    expect(signerIds()).toEqual(['m-a', 'm-b', 'm-c', 'm-d']);
    expect(notice()?.textContent).toBe('已加入 2 人（1 人原本就在名單中）');

    await click(`${memberPicker} [data-remove="m-c"]`);
    await click(confirmButton);

    expect(requestAdhocCountersign).toHaveBeenCalledTimes(1);
    expect(requestAdhocCountersign).toHaveBeenCalledWith({
      comment: null,
      target: { kind: 'MEMBER', memberIds: ['m-a', 'm-b', 'm-d'] },
      taskId: 'task-1',
    });
  });

  it('keeps the entry of someone already on the list and labels the new ones with org unit and position', async (): Promise<void> => {
    jest
      .mocked(listAdhocTargetCandidates)
      .mockResolvedValue({
        limit: 200,
        members: [candidate('m-a', '經理'), candidate('m-c', '經理'), candidate('m-d')],
        truncated: false,
      });
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();

    const chipText = (memberId: string): string | undefined =>
      pick(`${memberPicker} [data-chip="${memberId}"]`)?.textContent ?? undefined;

    expect(chipText('m-a')).toBe('姓名m-a · m-a@example.com');
    expect(chipText('m-c')).toBe('姓名m-c（業務部・經理）');
    expect(chipText('m-d')).toBe('姓名m-d（業務部）');
  });

  it.each([
    ['without the sub-units by default', false],
    ['with the sub-units once ticked', true],
  ])(
    'asks for the org unit of this task %s',
    async (_name, includeDescendants): Promise<void> => {
      jest
        .mocked(listAdhocTargetCandidates)
        .mockResolvedValue(found('m-c'));
      await openDialog();
      await switchLookupMode('ORG_UNIT');
      await chooseOrgUnit('org-2');

      if (includeDescendants) {
        await click('[data-checkbox="含下層部門"]');
      }

      await click(addByOrgUnitButton);

      expect(listAdhocTargetCandidates).toHaveBeenCalledTimes(1);
      expect(listAdhocTargetCandidates).toHaveBeenCalledWith({
        includeDescendants,
        orgUnitId: 'org-2',
        taskId: 'task-1',
      });
    },
  );

  it('keeps the button off until an org unit is chosen', async (): Promise<void> => {
    await openDialog();
    await switchLookupMode('ORG_UNIT');

    expect(
      pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled,
    ).toBe(true);

    await chooseOrgUnit();

    expect(
      pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled,
    ).toBe(false);
  });

  it('adds nobody and says so in the dialog when the org unit is too big', async (): Promise<void> => {
    jest
      .mocked(listAdhocTargetCandidates)
      .mockResolvedValue({ limit: 200, members: [], truncated: true });
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();

    expect(signerIds()).toEqual(['m-a']);
    expect(notice()?.textContent).toBe(
      '符合的人超過 200 位，請改選範圍較小的部門',
    );
  });

  it('says so in the dialog when the org unit has nobody to add', async (): Promise<void> => {
    jest.mocked(listAdhocTargetCandidates).mockResolvedValue(found());
    await openDialog();
    await lookUpByOrgUnit();

    expect(signerIds()).toEqual([]);
    expect(notice()?.textContent).toBe('這個部門目前沒有可加簽的人');
  });

  it('shows a failed lookup in the dialog, once, not in the page error line', async (): Promise<void> => {
    jest
      .mocked(listAdhocTargetCandidates)
      .mockRejectedValue(new Error('Task task-1 is not pending'));
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();

    expect(notice()?.textContent).toBe('Task task-1 is not pending');
    expect(notice()?.dataset['inlineMessage']).toBe('error');
    expect(container.textContent?.split('Task task-1 is not pending')).toHaveLength(2);
    expect(signerIds()).toEqual(['m-a']);
  });

  it('shows a fixed text when the host has no member directory', async (): Promise<void> => {
    jest
      .mocked(listAdhocTargetCandidates)
      .mockRejectedValue(
        new BPMGraphQLRequestError('member directory is not available', []),
      );
    await openDialog();
    await lookUpByOrgUnit();

    expect(notice()?.textContent).toBe('無法取得人員資料');
  });

  it('shows a failed org unit search in the dialog', async (): Promise<void> => {
    jest
      .mocked(searchOrgUnitOptions)
      .mockRejectedValue(new Error('search is down'));
    await openDialog();
    await switchLookupMode('ORG_UNIT');
    await click(`${orgUnitPicker} [data-open]`);

    expect(notice()?.textContent).toBe('search is down');
  });

  it('locks the button and the submit while the lookup runs, and ignores a second press', async (): Promise<void> => {
    const lookup = deferred<AdhocTargetCandidateListRecord>();

    jest.mocked(listAdhocTargetCandidates).mockReturnValue(lookup.promise);
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();

    const button = pick<HTMLButtonElement>(addByOrgUnitButton);

    expect(button?.dataset['loading']).toBe('true');
    expect(button?.disabled).toBe(true);
    expect(pick<HTMLButtonElement>(confirmButton)?.disabled).toBe(true);

    await click(addByOrgUnitButton);
    await click('[data-modal-confirm-forced="臨時會簽"]');

    expect(listAdhocTargetCandidates).toHaveBeenCalledTimes(1);
    expect(requestAdhocCountersign).not.toHaveBeenCalled();

    await act(async (): Promise<void> => {
      lookup.resolve(found('m-c'));
    });

    expect(pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled).toBe(false);
    expect(pick<HTMLButtonElement>(confirmButton)?.disabled).toBe(false);
    expect(signerIds()).toEqual(['m-a', 'm-c']);
  });

  it('keeps the add button off while the signers are being sent', async (): Promise<void> => {
    const sending = deferred<Awaited<ReturnType<typeof requestAdhocCountersign>>>();

    jest.mocked(requestAdhocCountersign).mockReturnValue(sending.promise);
    await openDialog();
    await addByName('m-a');
    await switchLookupMode('ORG_UNIT');
    await chooseOrgUnit();

    // Control: with an org unit chosen and nothing sending, the button is on.
    expect(pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled).toBe(false);

    await click(confirmButton);

    expect(requestAdhocCountersign).toHaveBeenCalledTimes(1);
    expect(pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled).toBe(true);

    await click(addByOrgUnitButton);

    expect(listAdhocTargetCandidates).not.toHaveBeenCalled();

    await act(async (): Promise<void> => {
      sending.resolve({} as Awaited<ReturnType<typeof requestAdhocCountersign>>);
    });
  });

  it('drops a lookup that finishes after the dialog was closed and opened again', async (): Promise<void> => {
    const lookup = deferred<AdhocTargetCandidateListRecord>();

    jest.mocked(listAdhocTargetCandidates).mockReturnValue(lookup.promise);
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();
    await click('[data-modal-close="臨時會簽"]');
    await openDialog();
    await act(async (): Promise<void> => {
      lookup.resolve(found('m-c', 'm-d'));
    });

    expect(signerIds()).toEqual([]);

    await switchLookupMode('ORG_UNIT');

    expect(notice()).toBeNull();
    expect(pick(addByOrgUnitButton)?.dataset['loading']).toBe('false');
    expect(pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled).toBe(true);
    expect(pick<HTMLButtonElement>(confirmButton)?.disabled).toBe(true);
    expect(listAdhocTargetCandidates).toHaveBeenCalledTimes(1);
  });

  it('shows the org unit and position options as name and code, and the name alone without a code', async (): Promise<void> => {
    jest.mocked(searchOrgUnitOptions).mockResolvedValue([
      { code: 'S', deleted: false, id: 'org-1', name: '業務部' },
      { code: '', deleted: false, id: 'org-2', name: '財務部' },
    ]);
    jest.mocked(searchAdhocTargetPositionOptions).mockResolvedValue([
      { code: 'MGR', id: 'pos-1', name: '經理' },
      { code: ' ', id: 'pos-2', name: '專員' },
    ]);
    const optionText = (picker: string, id: string): string | undefined =>
      pick(`${picker} [data-option="${id}"]`)?.textContent ?? undefined;

    await openDialog();
    await switchLookupMode('ORG_UNIT');
    await click(`${orgUnitPicker} [data-open]`);

    expect(optionText(orgUnitPicker, 'org-1')).toBe('業務部（S）');
    expect(optionText(orgUnitPicker, 'org-2')).toBe('財務部');

    await chooseOrgUnit('org-1');

    expect(pick(`${orgUnitPicker} [data-chip="org-1"]`)?.textContent).toBe(
      '業務部（S）',
    );

    await switchLookupMode('POSITION');
    await click(`${positionPicker} [data-open]`);

    expect(optionText(positionPicker, 'pos-1')).toBe('經理（MGR）');
    expect(optionText(positionPicker, 'pos-2')).toBe('專員');
  });

  it('drops a lookup that comes back after the lookup mode was switched', async (): Promise<void> => {
    const lookup = deferred<AdhocTargetCandidateListRecord>();

    jest.mocked(listAdhocTargetCandidates).mockReturnValue(lookup.promise);
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();
    await switchLookupMode('NAME');

    // Switching keeps who is already on the list and frees the submit.
    expect(signerIds()).toEqual(['m-a']);
    expect(pick<HTMLButtonElement>(confirmButton)?.disabled).toBe(false);

    await act(async (): Promise<void> => {
      lookup.resolve(found('m-c', 'm-d'));
    });
    await switchLookupMode('ORG_UNIT');

    expect(signerIds()).toEqual(['m-a']);
    expect(notice()).toBeNull();
    expect(pick<HTMLButtonElement>(addByOrgUnitButton)?.disabled).toBe(true);
  });

  it('does not bring back someone removed while the lookup ran', async (): Promise<void> => {
    const lookup = deferred<AdhocTargetCandidateListRecord>();

    jest.mocked(listAdhocTargetCandidates).mockReturnValue(lookup.promise);
    await openDialog();
    await addByName('m-a', 'm-b');
    await lookUpByOrgUnit();
    await click(`${memberPicker} [data-remove="m-b"]`);
    await act(async (): Promise<void> => {
      lookup.resolve(found('m-c'));
    });

    expect(signerIds()).toEqual(['m-a', 'm-c']);
    expect(notice()?.textContent).toBe('已加入 1 人');
  });

  it('lets an old lookup finish without ending the loading of the newer one', async (): Promise<void> => {
    const older = deferred<AdhocTargetCandidateListRecord>();
    const newer = deferred<AdhocTargetCandidateListRecord>();

    jest
      .mocked(listAdhocTargetCandidates)
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise);
    await openDialog();
    await addByName('m-a');
    await lookUpByOrgUnit();
    await switchLookupMode('NAME');
    await lookUpByOrgUnit();

    expect(listAdhocTargetCandidates).toHaveBeenCalledTimes(2);

    await act(async (): Promise<void> => {
      older.resolve(found('m-b'));
    });

    expect(pick(addByOrgUnitButton)?.dataset['loading']).toBe('true');
    expect(pick<HTMLButtonElement>(confirmButton)?.disabled).toBe(true);
    expect(signerIds()).toEqual(['m-a']);

    await act(async (): Promise<void> => {
      newer.resolve(found('m-c'));
    });

    expect(pick(addByOrgUnitButton)?.dataset['loading']).toBe('false');
    expect(signerIds()).toEqual(['m-a', 'm-c']);
  });

  it.each(['COUNTERSIGN', 'PRE_APPROVAL'] as const)(
    'offers the lookup mode in %s, searching by name as before',
    async (mode): Promise<void> => {
      await openDialog(mode);

      expect(pick(`${lookupModeSelect} [data-select-value]`)?.textContent).toBe(
        '姓名或信箱',
      );
      expect(pick(orgUnitPicker)).toBeNull();
      expect(pick(addByOrgUnitButton)).toBeNull();
      expect(pick(memberPicker)).not.toBeNull();
    },
  );

  it.each(['STAGE_NOTIFY', 'COMPLETION_NOTIFY'] as const)(
    'has no lookup mode in %s',
    async (mode): Promise<void> => {
      await openDialog(mode);

      expect(pick('[data-select="NAME,ORG_UNIT,POSITION"]')).toBeNull();
      expect(pick(orgUnitPicker)).toBeNull();
      expect(pick(memberPicker)).not.toBeNull();
    },
  );

  it.each([
    ['TOGETHER', false],
    ['HOLD', true],
  ] as const)(
    'sends the signing order %s of a pre-approval',
    async (order, holdRequester): Promise<void> => {
      jest.mocked(requestAdhocPreApproval).mockReset();
      await openDialog('PRE_APPROVAL');
      await addByName('m-a');

      if (order === 'HOLD') {
        await click(
          '[data-select="TOGETHER,HOLD"] [data-select-option="HOLD"]',
        );
      }

      await click('[data-modal-confirm="臨時加簽"]');

      expect(requestAdhocPreApproval).toHaveBeenCalledWith(
        expect.objectContaining({ holdRequester }),
      );
    },
  );

  it('starts every pre-approval with both signing at the same time', async (): Promise<void> => {
    await openDialog('PRE_APPROVAL');
    await click('[data-select="TOGETHER,HOLD"] [data-select-option="HOLD"]');
    await click('[data-modal-close="臨時加簽"]');
    await openDialog('PRE_APPROVAL');

    expect(
      pick('[data-select="TOGETHER,HOLD"] [data-select-value]')?.textContent,
    ).toBe('同時簽核，我可以先簽');
  });

  it('warns that everyone must approve once two or more signers are on the list', async (): Promise<void> => {
    const hint = '多人加簽時，所有人都要核准。';

    await openDialog();
    await addByName('m-a');

    expect(container.textContent).not.toContain(hint);

    await addByName('m-b');

    expect(container.textContent).toContain(hint);
  });

  it('starts every opening with the name search and an empty lookup', async (): Promise<void> => {
    jest.mocked(listAdhocTargetCandidates).mockResolvedValue(found('m-c'));
    await openDialog();
    await lookUpByOrgUnit();
    await openDialog();

    expect(pick(`${lookupModeSelect} [data-select-value]`)?.textContent).toBe(
      '姓名或信箱',
    );
    expect(signerIds()).toEqual([]);
    expect(notice()).toBeNull();
  });

  describe('by position', (): void => {
    it('searches the positions of this task and offers them', async (): Promise<void> => {
      await openDialog();
      await switchLookupMode('POSITION');
      await click(`${positionPicker} [data-open]`);

      expect(searchAdhocTargetPositionOptions).toHaveBeenCalledWith({
        searchText: '',
        taskId: 'task-1',
      });
      expect(
        Array.from(
          container.querySelectorAll<HTMLElement>(
            `${positionPicker} [data-option]`,
          ),
        ).map((option) => option.dataset['option']),
      ).toEqual(['pos-1', 'pos-2']);
      // No sub-unit tick for a position: the server refuses that pair.
      expect(pick('[data-checkbox="含下層部門"]')).toBeNull();
      expect(pick(orgUnitPicker)).toBeNull();
    });

    it('keeps the button off until a position is chosen', async (): Promise<void> => {
      await openDialog();
      await switchLookupMode('POSITION');

      expect(pick<HTMLButtonElement>(addByPositionButton)?.disabled).toBe(true);

      await choosePosition();

      expect(pick<HTMLButtonElement>(addByPositionButton)?.disabled).toBe(false);
    });

    it('asks for the position of this task and sends no includeDescendants', async (): Promise<void> => {
      jest.mocked(listAdhocTargetCandidates).mockResolvedValue(found('m-c'));
      await openDialog();
      await switchLookupMode('POSITION');
      await choosePosition('pos-2');
      await click(addByPositionButton);

      expect(listAdhocTargetCandidates).toHaveBeenCalledTimes(1);
      expect(listAdhocTargetCandidates).toHaveBeenCalledWith({
        positionId: 'pos-2',
        taskId: 'task-1',
      });
      expect(
        jest.mocked(listAdhocTargetCandidates).mock.calls[0]?.[0],
      ).not.toHaveProperty('includeDescendants');
    });

    it('merges the holders into the hand-picked list and sends them together', async (): Promise<void> => {
      jest
        .mocked(listAdhocTargetCandidates)
        .mockResolvedValue(found('m-b', 'm-c'));
      await openDialog();
      await addByName('m-a', 'm-b');
      await lookUpByPosition();

      expect(signerIds()).toEqual(['m-a', 'm-b', 'm-c']);
      expect(notice()?.textContent).toBe('已加入 1 人（1 人原本就在名單中）');

      await click(confirmButton);

      expect(requestAdhocCountersign).toHaveBeenCalledWith({
        comment: null,
        target: { kind: 'MEMBER', memberIds: ['m-a', 'm-b', 'm-c'] },
        taskId: 'task-1',
      });
    });

    it('says so in the dialog, with the word position, when nobody holds it', async (): Promise<void> => {
      jest.mocked(listAdhocTargetCandidates).mockResolvedValue(found());
      await openDialog();
      await lookUpByPosition();

      expect(signerIds()).toEqual([]);
      expect(notice()?.textContent).toBe('這個職位目前沒有可加簽的人');
    });

    it('adds nobody and asks for a smaller position when the lookup was too big', async (): Promise<void> => {
      jest
        .mocked(listAdhocTargetCandidates)
        .mockResolvedValue({ limit: 200, members: [], truncated: true });
      await openDialog();
      await addByName('m-a');
      await lookUpByPosition();

      expect(signerIds()).toEqual(['m-a']);
      expect(notice()?.textContent).toBe(
        '符合的人超過 200 位，請改選範圍較小的職位',
      );
    });

    it('shows a failed position search in the dialog', async (): Promise<void> => {
      jest
        .mocked(searchAdhocTargetPositionOptions)
        .mockRejectedValue(new Error('Task task-1 is not pending'));
      await openDialog();
      await switchLookupMode('POSITION');
      await click(`${positionPicker} [data-open]`);

      expect(notice()?.textContent).toBe('Task task-1 is not pending');
      expect(notice()?.dataset['inlineMessage']).toBe('error');
    });

    it('drops the chosen position and the notice when the lookup mode changes, keeping the signers', async (): Promise<void> => {
      jest.mocked(listAdhocTargetCandidates).mockResolvedValue(found('m-c'));
      await openDialog();
      await lookUpByPosition();
      await switchLookupMode('ORG_UNIT');

      expect(signerIds()).toEqual(['m-c']);
      expect(notice()).toBeNull();

      await switchLookupMode('POSITION');

      expect(pick<HTMLButtonElement>(addByPositionButton)?.disabled).toBe(true);
    });
  });
});

describe('InstanceTasksSection return to the last approved stage', () => {
  let container: HTMLDivElement;
  let root: Root;

  // start → manager → band-0 (the viewer's stage). Plain PREVIOUS offers
  // manager; the flag makes the engine pick the last stage a person approved.
  function instanceReturning(
    returnToLastApprovedStage: boolean,
  ): ApprovalInstanceRecord {
    const userTask = (
      id: string,
      returnBehavior: Readonly<Record<string, unknown>>,
    ): Readonly<Record<string, unknown>> => ({
      data: { allowReject: true, label: id, returnBehavior },
      id,
      position: { x: 0, y: 0 },
      type: 'userTask',
    });
    const edge = (
      source: string,
      target: string,
    ): Readonly<Record<string, unknown>> => ({
      data: {},
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep',
    });

    return {
      id: 'instance-1',
      workflowSnapshot: {
        edges: [edge('start', 'manager'), edge('manager', 'band-0')],
        meta: { schemaVersion: 1 },
        nodes: [
          {
            data: { label: '開始' },
            id: 'start',
            position: { x: 0, y: 0 },
            type: 'startEvent',
          },
          userTask('manager', {
            allowReturn: true,
            allowedTargets: 'PREVIOUS',
          }),
          userTask('band-0', {
            allowReturn: true,
            allowedTargets: 'PREVIOUS',
            ...(returnToLastApprovedStage ? { returnToLastApprovedStage } : {}),
          }),
        ],
      },
    } as unknown as ApprovalInstanceRecord;
  }

  const managerApproved = [
    {
      actorMemberId: 'member-002',
      createdAt: '2026-10-01T00:00:00.000Z',
      eventType: 'TASK_DECIDED',
      id: 'activity-1',
      nodeId: 'manager',
      payloadJson: JSON.stringify({ action: 'APPROVED', decisionId: 'd1' }),
      taskId: 'task-0',
    },
  ] as unknown as readonly ActivityLogRecord[];

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.mocked(decideTask).mockReset();
    jest
      .mocked(decideTask)
      .mockResolvedValue({} as Awaited<ReturnType<typeof decideTask>>);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  async function openReturnDialog(
    returnToLastApprovedStage: boolean,
    activityLogs?: readonly ActivityLogRecord[],
  ): Promise<void> {
    const ref = createRef<InstanceTasksSectionHandle>();

    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          activityLogs={activityLogs}
          adhocDirectives={[]}
          currentMemberId="member-001"
          instance={instanceReturning(returnToLastApprovedStage)}
          memberProfilesById={new Map()}
          onChanged={jest.fn()}
          ref={ref}
          tasks={[task({ id: 'task-1' })]}
        />,
      );
    });
    await act(async (): Promise<void> => {
      ref.current?.openReturnModal();
    });
  }

  async function confirmReturn(): Promise<void> {
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>('[data-modal-confirm="退回簽核"]')
        ?.click();
    });
  }

  const shownTarget = (): string | null | undefined =>
    container.querySelector('[data-select-value]')?.textContent;

  it('sends no target for the flagged node, so the engine decides, and shows the computed stage', async (): Promise<void> => {
    await openReturnDialog(true, managerApproved);

    expect(shownTarget()).toBe('manager（簽核節點）');

    await confirmReturn();

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RETURNED',
        returnToNodeId: null,
        taskId: 'task-1',
      }),
    );
  });

  it('shows the system decision and sends no target when no activity logs were passed', async (): Promise<void> => {
    await openReturnDialog(true);

    expect(shownTarget()).toBe('系統判定：前面最近一位同意的關卡');

    await confirmReturn();

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'RETURNED', returnToNodeId: null }),
    );
  });

  it('still sends the chosen stage when the flag is off', async (): Promise<void> => {
    await openReturnDialog(false, managerApproved);

    expect(shownTarget()).toBe('manager（簽核節點）');

    await confirmReturn();

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RETURNED',
        returnToNodeId: 'manager',
      }),
    );
  });
});

describe('InstanceTasksSection task already dealt with', () => {
  const NOTICE = '這筆待辦已經處理過了';
  const CHANGED_NOTICE = '這筆待辦的狀態已經變了';
  const instance = {
    id: 'instance-1',
    workflowSnapshot: {
      edges: [
        { source: 'start', target: 'band-0' },
        { source: 'band-0', target: 'band-1' },
      ],
      meta: { schemaVersion: 1 },
      // The two stages return to different places, so a reload that moves the
      // member on would change what the return window offers.
      nodes: [
        { data: { label: '起單' }, id: 'start', type: 'startEvent' },
        ...[
          { allowedTargets: 'INITIATOR', id: 'band-0' },
          { allowedTargets: 'PREVIOUS', id: 'band-1' },
        ].map(({ allowedTargets, id }) => ({
          data: {
            label: id,
            returnBehavior: { allowReturn: true, allowedTargets },
          },
          id,
          type: 'userTask',
        })),
      ],
    },
  } as unknown as ApprovalInstanceRecord;
  const first = task({ id: 'task-1', nodeId: 'band-0' });
  // What the reload brings: the same member now holds the next stage.
  const next = task({ id: 'task-2', nodeId: 'band-1' });

  let container: HTMLDivElement;
  let root: Root;
  let ref: React.RefObject<InstanceTasksSectionHandle | null>;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    ref = createRef<InstanceTasksSectionHandle>();
    jest.mocked(decideTask).mockReset();
    jest.mocked(searchMembers).mockResolvedValue([
      { memberId: 'member-002', name: '接手人' },
    ] as unknown as Awaited<ReturnType<typeof searchMembers>>);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  function draw(
    tasks: readonly TaskRecord[],
    onChanged: () => Promise<void>,
    fill: InstanceTasksSectionFill | null,
    onFillApproveError?: () => boolean,
  ): void {
    root.render(
      <InstanceTasksSection
        adhocDirectives={[]}
        currentMemberId="member-001"
        fill={fill}
        instance={instance}
        memberProfilesById={new Map()}
        onChanged={onChanged}
        onFillApproveError={onFillApproveError}
        ref={ref}
        tasks={tasks}
      />,
    );
  }

  function refuse(code: string): void {
    jest
      .mocked(decideTask)
      .mockRejectedValue(
        new BPMGraphQLRequestError('Task task-1 is not pending', [], code),
      );
  }

  async function click(selector: string): Promise<void> {
    await act(async (): Promise<void> => {
      container.querySelector<HTMLButtonElement>(selector)?.click();
    });
  }

  async function type(title: string, text: string): Promise<void> {
    const field = container.querySelector<HTMLTextAreaElement>(
      `[data-modal="${title}"] textarea`,
    );

    await act(async (): Promise<void> => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set?.call(field, text);
      field?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  const modal = (title: string): HTMLElement | null =>
    container.querySelector<HTMLElement>(`[data-modal="${title}"]`);

  it.each([
    {
      confirm: '簽核意見',
      code: 'TASK_NOT_PENDING',
      open: (): void => ref.current?.handleApprove(),
    },
    {
      confirm: '拒絕原因',
      code: 'TASK_ALREADY_DECIDED_BY_MEMBER',
      open: (): void => ref.current?.openRejectModal(),
    },
    {
      confirm: '退回簽核',
      code: 'TASK_NOT_PENDING',
      open: (): void => ref.current?.openReturnModal(),
    },
    {
      confirm: '轉派簽核',
      code: 'TASK_NOT_PENDING',
      open: (): void => ref.current?.openTransferModal(),
    },
  ])(
    '$confirm: keeps the text and cannot sign the next task from the old window',
    async ({ code, confirm: title, open }): Promise<void> => {
      refuse(code);
      const onChanged = jest.fn(async (): Promise<void> => {
        draw([next], onChanged, null);
      });

      await act(async (): Promise<void> => draw([first], onChanged, null));
      await act(async (): Promise<void> => open());
      await type(title, '我的意見');

      if (title === '轉派簽核') {
        await click('[data-option="member-002"]');
      }

      await click(`[data-modal-confirm="${title}"]`);

      expect(onChanged).toHaveBeenCalledTimes(1);
      expect(modal(title)?.textContent).toContain(NOTICE);
      expect(modal(title)?.textContent).toContain('這次沒有送出');
      expect(container.textContent).not.toContain('is not pending');
      expect(modal(title)?.querySelector('textarea')?.value).toBe('我的意見');

      if (title === '退回簽核') {
        expect(
          modal(title)?.querySelector('[data-select-value]')?.textContent,
        ).toBe('起單（開始）');
      }

      if (title === '轉派簽核') {
        expect(
          modal(title)?.querySelector('[data-chip="member-002"]'),
        ).not.toBeNull();
      }

      expect(
        container.querySelector<HTMLButtonElement>(
          `[data-modal-confirm="${title}"]`,
        )?.disabled,
      ).toBe(true);

      // A confirm that gets past the button (Enter) sends nothing either.
      await click(`[data-modal-confirm-forced="${title}"]`);

      expect(decideTask).toHaveBeenCalledTimes(1);

      // Closing releases the lock: a fresh window acts on the new task.
      await click(`[data-modal-close="${title}"]`);
      expect(modal(title)).toBeNull();
      await act(async (): Promise<void> => ref.current?.handleApprove());
      await click('[data-modal-confirm="簽核意見"]');

      expect(decideTask).toHaveBeenLastCalledWith(
        expect.objectContaining({ taskId: 'task-2' }),
      );
    },
  );

  it.each([
    { mode: 'COUNTERSIGN', title: '臨時會簽', code: 'TASK_NOT_PENDING' },
    {
      mode: 'PRE_APPROVAL',
      title: '臨時加簽',
      code: 'TASK_ALREADY_DECIDED_BY_MEMBER',
    },
    { mode: 'STAGE_NOTIFY', title: '階段完成通知', code: 'TASK_NOT_PENDING' },
  ] as const)(
    '$title: keeps what was picked and cannot send it for the next task',
    async ({ code, mode, title }): Promise<void> => {
      const send = jest.mocked(
        {
          COUNTERSIGN: requestAdhocCountersign,
          PRE_APPROVAL: requestAdhocPreApproval,
          STAGE_NOTIFY: configureAdhocStageNotification,
        }[mode],
      );

      send.mockReset();
      send.mockRejectedValue(
        new BPMGraphQLRequestError('Task task-1 is not pending', [], code),
      );
      const onChanged = jest.fn(async (): Promise<void> => {
        draw([next], onChanged, null);
      });

      await act(async (): Promise<void> => draw([first], onChanged, null));
      await act(async (): Promise<void> => ref.current?.openAdhocModal(mode));
      await click('[data-option="member-002"]');

      if (mode !== 'STAGE_NOTIFY') {
        await type(title, '請幫忙看');
      }

      await click(`[data-modal-confirm="${title}"]`);

      expect(onChanged).toHaveBeenCalledTimes(1);
      expect(modal(title)?.textContent).toContain(NOTICE);
      expect(container.textContent).not.toContain('is not pending');
      expect(modal(title)?.querySelector('[data-chip="member-002"]')).not.toBeNull();
      expect(modal(title)?.querySelector('textarea')?.value).toBe(
        mode === 'STAGE_NOTIFY' ? undefined : '請幫忙看',
      );
      expect(
        container.querySelector<HTMLButtonElement>(
          `[data-modal-confirm="${title}"]`,
        )?.disabled,
      ).toBe(true);

      await click(`[data-modal-confirm-forced="${title}"]`);

      expect(send).toHaveBeenCalledTimes(1);

      await click(`[data-modal-close="${title}"]`);
      expect(modal(title)).toBeNull();
      await act(async (): Promise<void> => ref.current?.openAdhocModal(mode));
      await click('[data-option="member-002"]');
      await click(`[data-modal-confirm="${title}"]`);

      expect(send).toHaveBeenLastCalledWith(
        expect.objectContaining({ taskId: 'task-2' }),
      );
    },
  );

  // A webhook poll reloads the page on its own, and an older server refuses
  // without a code, so the window compares its task before sending.
  it.each([
    {
      title: '簽核意見',
      send: decideTask,
      open: (): void => ref.current?.handleApprove(),
    },
    {
      title: '拒絕原因',
      send: decideTask,
      open: (): void => ref.current?.openRejectModal(),
    },
    {
      title: '退回簽核',
      send: decideTask,
      open: (): void => ref.current?.openReturnModal(),
    },
    {
      title: '轉派簽核',
      send: decideTask,
      open: (): void => ref.current?.openTransferModal(),
    },
    {
      title: '臨時會簽',
      send: requestAdhocCountersign,
      open: (): void => ref.current?.openAdhocModal('COUNTERSIGN'),
    },
  ])(
    '$title: sends nothing once the page has moved to the next task',
    async ({ open, send, title }): Promise<void> => {
      jest.mocked(send).mockReset();
      let finishReload: () => void = (): void => undefined;
      const onChanged = jest.fn(
        (): Promise<void> =>
          new Promise<void>((resolve): void => {
            finishReload = resolve;
          }),
      );
      const fill: InstanceTasksSectionFill = {
        expectedFormDataFingerprint: 'fp',
        formData: { amount: 100 },
        summary: [{ fieldKey: 'amount', label: '金額', text: '100 元' }],
      };

      await act(async (): Promise<void> => draw([first], onChanged, fill));
      await act(async (): Promise<void> => open());
      // The adhoc window has no textarea until its people are picked.
      await type(title, '我的意見');

      if (title === '轉派簽核' || title === '臨時會簽') {
        await click('[data-option="member-002"]');
      }

      // The reload drops the typed fill values along with the old task.
      await act(async (): Promise<void> => draw([next], onChanged, null));
      await click(`[data-modal-confirm="${title}"]`);

      expect(send).not.toHaveBeenCalled();
      expect(onChanged).toHaveBeenCalledTimes(1);
      expect(modal(title)?.textContent).toContain(CHANGED_NOTICE);
      expect(modal(title)?.textContent).not.toContain(NOTICE);
      expect(
        modal(title)?.querySelector('[data-description="金額"]')?.textContent,
      ).toBe('100 元');

      // Closed any earlier, the end of this reload would release the buttons
      // of whichever window was opened next.
      await click(`[data-modal-close="${title}"]`);
      expect(modal(title)).not.toBeNull();
      await act(async (): Promise<void> => finishReload());
      await click(`[data-modal-close="${title}"]`);
      expect(modal(title)).toBeNull();
    },
  );

  it.each([
    { title: '簽核意見', open: (): void => ref.current?.handleApprove() },
    { title: '拒絕原因', open: (): void => ref.current?.openRejectModal() },
    { title: '退回簽核', open: (): void => ref.current?.openReturnModal() },
    { title: '轉派簽核', open: (): void => ref.current?.openTransferModal() },
    {
      title: '臨時會簽',
      open: (): void => ref.current?.openAdhocModal('COUNTERSIGN'),
    },
  ])(
    '$title: lists every cell of a filled table once refused',
    async ({ open, title }): Promise<void> => {
      refuse('TASK_NOT_PENDING');
      jest
        .mocked(requestAdhocCountersign)
        .mockRejectedValue(
          new BPMGraphQLRequestError('closed', [], 'TASK_NOT_PENDING'),
        );
      const onChanged = jest.fn(async (): Promise<void> => {
        draw([next], onChanged, null);
      });

      await act(async (): Promise<void> =>
        draw([first], onChanged, {
          expectedFormDataFingerprint: 'fp',
          formData: {},
          summary: [
            {
              fieldKey: 'items',
              label: '明細',
              rows: [
                [{ columnKey: 'name', label: '品名', text: '螺絲' }],
                [{ columnKey: 'name', label: '品名', text: '墊片' }],
              ],
              text: '2 列',
            },
          ],
        }),
      );
      await act(async (): Promise<void> => open());

      // The ordinary approve window keeps the one-line summary.
      if (title === '簽核意見') {
        expect(modal(title)?.textContent).toContain('2 列');
        expect(modal(title)?.textContent).not.toContain('螺絲');
      }

      await type(title, '意見');

      if (title === '轉派簽核' || title === '臨時會簽') {
        await click('[data-option="member-002"]');
      }

      await click(`[data-modal-confirm="${title}"]`);

      expect(modal(title)?.textContent).toContain('明細第 1 列');
      expect(modal(title)?.textContent).toContain('明細第 2 列');
      expect(
        [...(modal(title)?.querySelectorAll('[data-description="品名"]') ?? [])]
          .map((node) => node.textContent),
      ).toEqual(['螺絲', '墊片']);
    },
  );

  // Looking up people is the first request the add-signer window makes, so
  // it is often the one that finds the task closed.
  it.each([
    { mode: 'ORG_UNIT', lookup: listAdhocTargetCandidates },
    { mode: 'POSITION', lookup: listAdhocTargetCandidates },
    { mode: 'POSITION', lookup: searchAdhocTargetPositionOptions },
  ] as const)(
    '$mode lookup refused as closed takes the same path',
    async ({ lookup, mode }): Promise<void> => {
      jest.mocked(searchOrgUnitOptions).mockResolvedValue([
        { code: 'A', id: 'group-1', name: '財務' },
      ] as unknown as Awaited<ReturnType<typeof searchOrgUnitOptions>>);
      jest
        .mocked(searchAdhocTargetPositionOptions)
        .mockReset()
        .mockResolvedValue([{ code: 'A', id: 'group-1', name: '經理' }]);
      jest
        .mocked(lookup)
        .mockReset()
        .mockRejectedValue(
          new BPMGraphQLRequestError(
            'Task task-1 is not pending',
            [],
            'TASK_NOT_PENDING',
          ),
        );
      const onChanged = jest.fn(async (): Promise<void> => {
        draw([next], onChanged, null);
      });

      await act(async (): Promise<void> => draw([first], onChanged, null));
      await act(async (): Promise<void> =>
        ref.current?.openAdhocModal('COUNTERSIGN'),
      );
      await click(`[data-select-option="${mode}"]`);
      await click(
        mode === 'ORG_UNIT'
          ? '[data-open="adhoc-org-unit-search"]'
          : '[data-open="adhoc-position-search"]',
      );

      if (lookup === listAdhocTargetCandidates) {
        await click('[data-option="group-1"]');
        await click(
          `[data-button="加入這個${mode === 'ORG_UNIT' ? '部門' : '職位'}的人"]`,
        );
      }

      expect(onChanged).toHaveBeenCalledTimes(1);
      expect(modal('臨時會簽')?.textContent).toContain(NOTICE);
      expect(container.textContent).not.toContain('is not pending');
    },
  );

  it('keeps the notice and the lock when the reload fails', async (): Promise<void> => {
    refuse('TASK_NOT_PENDING');
    // The page's `refreshInstance` reports its own failure and resolves, so
    // the section keeps the tasks it had.
    const onChanged = jest.fn((): Promise<void> => Promise.resolve());

    await act(async (): Promise<void> => draw([first], onChanged, null));
    await act(async (): Promise<void> => ref.current?.handleApprove());
    await click('[data-modal-confirm="簽核意見"]');
    await click('[data-modal-confirm-forced="簽核意見"]');

    expect(modal('簽核意見')?.textContent).toContain(NOTICE);
    expect(modal('簽核意見')?.textContent).not.toContain('is not pending');
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-modal-confirm="簽核意見"]',
      )?.disabled,
    ).toBe(true);
    expect(decideTask).toHaveBeenCalledTimes(1);
  });

  it('keeps the filled values in view and does not hand the refusal to the fill handler', async (): Promise<void> => {
    refuse('TASK_NOT_PENDING');
    const onFillApproveError = jest.fn(() => true);
    const onChanged = jest.fn(async (): Promise<void> => {
      draw([], onChanged, null, onFillApproveError);
    });

    await act(async (): Promise<void> =>
      draw(
        [first],
        onChanged,
        {
          expectedFormDataFingerprint: 'fp',
          formData: { amount: 100 },
          summary: [{ fieldKey: 'amount', label: '金額', text: '100 元' }],
        },
        onFillApproveError,
      ),
    );
    await act(async (): Promise<void> => ref.current?.handleApprove());
    await click('[data-modal-confirm="簽核意見"]');

    expect(onFillApproveError).not.toHaveBeenCalled();
    expect(
      modal('簽核意見')?.querySelector('[data-description="金額"]')
        ?.textContent,
    ).toBe('100 元');
    expect(modal('簽核意見')?.textContent).toContain(NOTICE);
  });
});

describe('InstanceTasksSection answers that arrive after the case was left', () => {
  let container: HTMLDivElement;
  let root: Root;
  let ref: React.RefObject<InstanceTasksSectionHandle | null>;
  let deciding: boolean;
  const onChanged = jest.fn();
  const onFillApproveError = jest.fn(() => true);

  interface Deferred {
    readonly promise: Promise<never>;
    readonly reject: (reason: unknown) => void;
    readonly resolve: () => void;
  }

  function deferred(): Deferred {
    let reject: Deferred['reject'] = (): void => undefined;
    let resolve: Deferred['resolve'] = (): void => undefined;
    const promise = new Promise<never>((onResolve, onReject): void => {
      reject = onReject;
      resolve = (): void => onResolve(undefined as never);
    });

    return { promise, reject, resolve };
  }

  const caseOf = (id: string): ApprovalInstanceRecord =>
    ({
      id,
      title: `${id} 的標題`,
      workflowSnapshot: {
        edges: [],
        meta: { schemaVersion: 1 },
        nodes: [
          {
            data: {
              allowAddSigner: true,
              allowReject: true,
              label: '主管',
              returnBehavior: { allowReturn: false },
            },
            id: 'band-0',
            position: { x: 0, y: 0 },
            type: 'userTask',
          },
        ],
      },
    }) as unknown as ApprovalInstanceRecord;

  async function show(id: string): Promise<void> {
    await act(async (): Promise<void> => {
      root.render(
        <InstanceTasksSection
          adhocDirectives={[
            {
              createdByMemberId: 'member-001',
              id: `directive-${id}`,
              status: 'PENDING',
              targetValueJson: '{}',
            } as unknown as AdhocDirectiveRecord,
          ]}
          currentMemberId="member-001"
          fill={{
            expectedFormDataFingerprint: 'fp-1',
            formData: {},
            summary: [],
          }}
          instance={caseOf(id)}
          memberProfilesById={new Map()}
          onChanged={onChanged}
          onDecidingChange={(value): void => {
            deciding = value;
          }}
          onFillApproveError={onFillApproveError}
          ref={ref}
          tasks={[task({ id: `task-${id}`, instanceId: id })]}
        />,
      );
    });
  }

  async function click(selector: string): Promise<void> {
    await act(async (): Promise<void> => {
      container.querySelector<HTMLButtonElement>(selector)?.click();
    });
  }

  async function approve(): Promise<void> {
    await act(async (): Promise<void> => ref.current?.handleApprove());
    await click('[data-modal-confirm="簽核意見"]');
  }

  async function addSigner(): Promise<void> {
    await act(async (): Promise<void> => {
      ref.current?.openAdhocModal('COUNTERSIGN');
    });
    await click(
      '[data-autocomplete="adhoc-member-search"] [data-option="m-a"]',
    );
  }

  const modal = (title: string): HTMLElement | null =>
    container.querySelector<HTMLElement>(`[data-modal="${title}"]`);
  const confirmDisabled = (title: string): boolean | undefined =>
    container.querySelector<HTMLButtonElement>(
      `[data-modal-confirm="${title}"]`,
    )?.disabled;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    ref = createRef<InstanceTasksSectionHandle>();
    deciding = false;
    jest.clearAllMocks();
    jest.mocked(decideTask).mockReset();
    jest.mocked(requestAdhocCountersign).mockReset();
    jest.mocked(cancelAdhocDirective).mockReset();
    jest.mocked(searchMembers).mockReset();
    jest
      .mocked(searchMembers)
      .mockResolvedValue([
        { memberId: 'm-a', name: '成員甲' },
      ] as unknown as Awaited<ReturnType<typeof searchMembers>>);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  it.each([
    {
      failure: new BPMGraphQLRequestError('gone', [], 'TASK_NOT_PENDING'),
      name: 'a task already dealt with',
      reason: '這筆待辦已經處理過了',
    },
    {
      failure: new Error('server is down'),
      name: 'an error',
      reason: 'server is down',
    },
    {
      failure: new Error('Form data has changed since it was read'),
      name: 'a fill conflict',
      reason: 'Form data has changed since it was read',
    },
  ])(
    'keeps $name from the case left off the next one, and says so',
    async ({ failure, reason }): Promise<void> => {
      const late = deferred();

      jest.mocked(decideTask).mockImplementation(() => late.promise);
      await show('a');
      await approve();
      await show('b');
      await act(async (): Promise<void> => ref.current?.handleApprove());
      await act(async (): Promise<void> => late.reject(failure));

      expect(confirmDisabled('簽核意見')).toBe(false);
      expect(container.textContent).not.toContain(reason);
      expect(onFillApproveError).not.toHaveBeenCalled();
      expect(onChanged).not.toHaveBeenCalled();
      expect(Message.error).toHaveBeenCalledWith(
        `「a 的標題」的簽核沒有完成：${reason}`,
      );
    },
  );

  it('leaves the next case its own open window when the decision goes through late', async (): Promise<void> => {
    const late = deferred();

    jest.mocked(decideTask).mockImplementation(() => late.promise);
    await show('a');
    await approve();
    await show('b');
    await act(async (): Promise<void> => ref.current?.handleApprove());
    await act(async (): Promise<void> => late.resolve());

    expect(modal('簽核意見')).not.toBeNull();
    expect(Message.error).not.toHaveBeenCalled();
  });

  it.each(['resolves', 'fails'] as const)(
    'stays busy with its own decision when the one left %s',
    async (outcome): Promise<void> => {
      const late = deferred();
      const own = deferred();

      jest
        .mocked(decideTask)
        .mockImplementationOnce(() => late.promise)
        .mockImplementationOnce(() => own.promise);
      await show('a');
      await approve();
      await show('b');

      expect(deciding).toBe(false);

      await approve();
      await act(async (): Promise<void> =>
        outcome === 'resolves'
          ? late.resolve()
          : late.reject(new Error('down')),
      );

      expect(decideTask).toHaveBeenCalledTimes(2);
      expect(deciding).toBe(true);
    },
  );

  it.each([
    { name: 'goes through', settle: (late: Deferred): void => late.resolve() },
    {
      name: 'is refused as stale',
      settle: (late: Deferred): void =>
        late.reject(new BPMGraphQLRequestError('gone', [], 'TASK_NOT_PENDING')),
    },
    {
      name: 'fails',
      settle: (late: Deferred): void => late.reject(new Error('down')),
    },
  ])(
    'neither closes nor locks the next case signer window when the one left $name',
    async ({ name, settle }): Promise<void> => {
      const late = deferred();

      jest
        .mocked(requestAdhocCountersign)
        .mockImplementation(() => late.promise);
      await show('a');
      await addSigner();
      await click('[data-modal-confirm="臨時會簽"]');
      await show('b');
      await addSigner();
      await act(async (): Promise<void> => settle(late));

      expect(confirmDisabled('臨時會簽')).toBe(false);
      expect(container.querySelector('[data-chip="m-a"]')).not.toBeNull();
      expect(container.textContent).not.toContain('down');
      expect(onChanged).not.toHaveBeenCalled();
      expect(Message.error).toHaveBeenCalledTimes(
        name === 'goes through' ? 0 : 1,
      );
    },
  );

  it('keeps a failed signer withdrawal of the case left off the next one', async (): Promise<void> => {
    const late = deferred();

    jest.mocked(cancelAdhocDirective).mockImplementation(() => late.promise);
    await show('a');
    await click('[data-button="撤回"]');
    await show('b');
    await act(async (): Promise<void> => late.reject(new Error('down')));

    expect(container.textContent).not.toContain('down');
    expect(Message.error).toHaveBeenCalledWith(
      '「a 的標題」的撤回加簽沒有完成：down',
    );
  });
});
