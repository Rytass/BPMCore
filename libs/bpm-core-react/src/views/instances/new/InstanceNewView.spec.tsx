import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import {
  deleteLaunchFormDraft,
  listInitiatorOrgUnitScopeOptions,
  previewSubmissionApprovers,
  readApprovalInstance,
  readLaunchContext,
  readLaunchFormDraftsEnabled,
  readLaunchFormVersion,
  readMyLaunchFormDraft,
  saveLaunchFormDraft,
  readSubmissionApproverPreviewEnabled,
  resolveMemberProfiles,
  submitApprovalInstance,
  type LaunchFormDraftRecord,
} from '@rytass/bpm-core-client/workflow';
import {
  readFormFieldOptions,
  resolveFormFieldOptions,
} from '@rytass/bpm-core-client/form';
import {
  useFormDataSourceField,
  type FormDataSourceFieldState,
} from '../../forms/renderer/form-data-source-field';
import { InstanceNewView } from './InstanceNewView';

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  // jsdom ships no global `CSS`, which `focusFormRendererField` uses to escape
  // the instance path before querying for the cell. Every real browser has it.
  ...(typeof CSS === 'undefined'
    ? { CSS: { escape: (value: string): string => value } }
    : {}),
});

// jsdom implements no layout, so it has no `scrollIntoView` either.
if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = (): void => undefined;
}

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'TIGHT' },
  FormFieldLayout: { HORIZONTAL: 'HORIZONTAL' },
}));

jest.mock('@mezzanine-ui/core/table', () => ({}));

jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div>{props.children as ReactNode}</div>
  ),
}));

jest.mock('@mezzanine-ui/react', () => {
  function MockContainer(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return <div>{props.children as ReactNode}</div>;
  }

  function MockFormField(
    props: Readonly<Record<string, unknown>>,
  ): ReactElement {
    return (
      <div data-mock-form-field={String(props.name ?? '')}>
        {props.children as ReactNode}
      </div>
    );
  }

  function MockButton(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <button
        data-mock-button={String(props.children ?? '')}
        disabled={props.disabled === true}
        onClick={props.onClick as never}
        type="button"
      >
        {props.children as ReactNode}
      </button>
    );
  }

  function MockInput(props: Readonly<Record<string, unknown>>): ReactElement {
    return (
      <input
        data-mock-input=""
        onChange={props.onChange as never}
        value={String(props.value ?? '')}
      />
    );
  }

  // Shows the chosen name and lets a test pick an option or clear it.
  function MockSelect(props: Readonly<Record<string, unknown>>): ReactElement {
    const options = (props.options ?? []) as readonly {
      readonly id: string;
      readonly name: string;
    }[];
    const onChange = props.onChange as
      | ((option: { readonly id: string; readonly name: string } | null) => void)
      | undefined;
    const value = props.value as { readonly name: string } | null | undefined;

    return (
      <div data-mock-select={String(props.placeholder ?? '')}>
        <span data-mock-select-value="">{value?.name ?? ''}</span>
        <button
          data-mock-select-clear=""
          onClick={(): void => onChange?.(null)}
          type="button"
        />
        {options.map(
          (option): ReactElement => (
            <button
              data-mock-select-pick={option.id}
              key={option.id}
              onClick={(): void => onChange?.(option)}
              type="button"
            />
          ),
        )}
      </div>
    );
  }

  function MockTable(props: Readonly<Record<string, unknown>>): ReactElement {
    const columns = Array.isArray(props.columns) ? props.columns : [];
    const rows = Array.isArray(props.dataSource) ? props.dataSource : [];

    return (
      <div data-mock-table="">
        {rows.map((row, rowIndex): ReactElement => (
          <div data-mock-table-row={String(rowIndex)} key={rowIndex}>
            {columns.map((column, columnIndex): ReactElement => {
              const entry = column as {
                readonly key: string;
                readonly render?: (row: unknown) => ReactNode;
              };

              return (
                <span data-mock-table-cell={entry.key} key={columnIndex}>
                  {entry.render ? entry.render(row) : null}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    );
  }

  return {
    AutoComplete: MockContainer,
    Button: MockButton,
    CheckboxGroup: MockContainer,
    DatePicker: MockContainer,
    DateTimePicker: MockContainer,
    FormField: MockFormField,
    InlineMessage: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <div data-mock-inline={String(props.severity)}>
        {String(props.content)}
      </div>
    ),
    Input: MockInput,
    Modal: (props: Readonly<Record<string, unknown>>): ReactElement | null =>
      props.open === true ? (
        <div
          data-mock-modal={String(props.title)}
          data-mock-modal-confirm-variant={String(
            (props.confirmButtonProps as { readonly variant?: string })
              .variant,
          )}
        >
          <button
            data-mock-modal-cancel=""
            onClick={props.onCancel as never}
            type="button"
          />
          <button
            data-mock-modal-confirm=""
            onClick={props.onConfirm as never}
            type="button"
          />
        </div>
      ) : null,
    PageHeader: MockContainer,
    RadioGroup: MockContainer,
    Section: MockContainer,
    SectionGroup: MockContainer,
    Select: MockSelect,
    Table: MockTable,
    Textarea: MockContainer,
    Toggle: MockContainer,
    Typography: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <span>{props.children as ReactNode}</span>
    ),
    Upload: MockContainer,
  };
});

jest.mock(
  '@rytass/bpm-core-client/workflow',
  (): typeof import('@rytass/bpm-core-client/workflow') => {
    const actual = jest.requireActual(
      '@rytass/bpm-core-client/workflow',
    ) as typeof import('@rytass/bpm-core-client/workflow');

    return {
      ...actual,
      deleteLaunchFormDraft: jest.fn(() => Promise.resolve(true)),
      readLaunchFormDraftsEnabled: jest.fn(() => Promise.resolve(true)),
      readLaunchFormVersion: jest.fn(),
      readMyLaunchFormDraft: jest.fn(() => Promise.resolve(null)),
      saveLaunchFormDraft: jest.fn(() =>
        Promise.resolve('2026-01-05T02:00:00.000Z'),
      ),
      listInitiatorOrgUnitScopeOptions: jest.fn(() => Promise.resolve([])),
      listLaunchableTemplates: jest.fn(),
      previewSubmissionApprovers: jest.fn(),
      readApprovalInstance: jest.fn(),
      readLaunchContext: jest.fn(),
      readSubmissionApproverPreviewEnabled: jest.fn(() =>
        Promise.resolve(false),
      ),
      resolveMemberProfiles: jest.fn(() => Promise.resolve([])),
      submitApprovalInstance: jest.fn(),
      uploadAttachment: jest.fn(),
    };
  },
);

// The real option requests unless a test answers them.
jest.mock(
  '@rytass/bpm-core-client/form',
  (): typeof import('@rytass/bpm-core-client/form') => {
    const actual = jest.requireActual(
      '@rytass/bpm-core-client/form',
    ) as typeof import('@rytass/bpm-core-client/form');

    return {
      ...actual,
      readFormFieldOptions: jest.fn(actual.readFormFieldOptions),
      resolveFormFieldOptions: jest.fn(actual.resolveFormFieldOptions),
    };
  },
);

// The real hook by default; one test pins the state a DataSource field reports.
jest.mock(
  '../../forms/renderer/form-data-source-field',
  (): typeof import('../../forms/renderer/form-data-source-field') => {
    const actual = jest.requireActual(
      '../../forms/renderer/form-data-source-field',
    ) as typeof import('../../forms/renderer/form-data-source-field');

    return {
      ...actual,
      useFormDataSourceField: jest.fn(actual.useFormDataSourceField),
    };
  },
);

jest.mock('../../../lib/auth-provider', () => ({
  useAuth: (): Readonly<Record<string, unknown>> => ({
    member: { memberId: 'member-001' },
  }),
}));

const pushMock = jest.fn();

jest.mock('../../../lib/router-adapter', () => ({
  useRouterAdapter: (): Readonly<Record<string, unknown>> => ({
    push: (path: string): void => {
      pushMock(path);
    },
  }),
}));

jest.mock('../../../lib/routes-config', () => ({
  useBPMRoutes: (): Readonly<Record<string, unknown>> => ({
    caseDetail: (id: string): string => `/instances/${id}`,
    caseNew: (id: string): string => `/instances/new?templateId=${id}`,
  }),
}));

const readLaunchContextMock = readLaunchContext as jest.MockedFunction<
  typeof readLaunchContext
>;
const readInstanceMock = readApprovalInstance as jest.MockedFunction<
  typeof readApprovalInstance
>;
const readOptionsMock = readFormFieldOptions as jest.MockedFunction<
  typeof readFormFieldOptions
>;
const resolveOptionsMock = resolveFormFieldOptions as jest.MockedFunction<
  typeof resolveFormFieldOptions
>;
const scopeOptionsMock = listInitiatorOrgUnitScopeOptions as jest.MockedFunction<
  typeof listInitiatorOrgUnitScopeOptions
>;
const submitMock = submitApprovalInstance as jest.MockedFunction<
  typeof submitApprovalInstance
>;
const useFormDataSourceFieldMock = useFormDataSourceField as jest.MockedFunction<
  typeof useFormDataSourceField
>;

/**
 * The launch page keeps its own copy of the form values, which stays empty
 * until the filler edits something — while the renderer already shows the rows
 * a table seeds from `minRows`. Without composing the two, submitting an
 * untouched table reported "至少需要 1 列" for a table with a visible row.
 * Browser testing found that; this is the guard.
 */
describe('InstanceNewView table launch', () => {
  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: createTableSchema(),
        uiSchema: {
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    submitMock.mockResolvedValue('instance-1');
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  // Submitting without touching anything is the case that broke: the page's
  // own copy is still `{}`, so the row count read as zero even though a row is
  // on screen.
  it('reports the empty cell, not a missing row, on an untouched table', async (): Promise<void> => {
    const harness = await mountLaunchView();

    try {
      await clickSubmit(harness.container);

      expect(harness.container.textContent).toContain('品項為必填欄位。');
      expect(harness.container.textContent).not.toContain('至少需要');
      expect(submitMock).not.toHaveBeenCalled();
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('submits the rows the renderer seeded even when nothing was edited', async (): Promise<void> => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: createTableSchema({ requireName: false }),
        uiSchema: {
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);

    const harness = await mountLaunchView();

    try {
      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({
          formData: expect.objectContaining({ items: [{ inStock: false }] }),
        }),
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('keeps a cell edit in the submitted rows', async (): Promise<void> => {
    const harness = await mountLaunchView();

    try {
      typeIntoCell(harness.container, 'name', 0, '螺絲');
      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({
          formData: expect.objectContaining({
            items: [{ inStock: false, name: '螺絲' }],
          }),
        }),
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

describe('InstanceNewView approver preview', () => {
  const previewMock = previewSubmissionApprovers as jest.MockedFunction<
    typeof previewSubmissionApprovers
  >;
  const enabledMock = readSubmissionApproverPreviewEnabled as jest.MockedFunction<
    typeof readSubmissionApproverPreviewEnabled
  >;
  const profilesMock = resolveMemberProfiles as jest.MockedFunction<
    typeof resolveMemberProfiles
  >;

  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: createTableSchema({ requireName: false }),
        uiSchema: { layout: [], schemaVersion: 1 },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    scopeOptionsMock.mockResolvedValue([]);
    enabledMock.mockResolvedValue(true);
  });

  afterEach((): void => {
    jest.clearAllMocks();
    enabledMock.mockResolvedValue(false);
  });

  async function clickPreview(container: HTMLElement): Promise<void> {
    await act(async (): Promise<void> => {
      container
        .querySelector<HTMLButtonElement>('[data-mock-button="看後面由誰簽"]')
        ?.click();
    });
  }

  it('shows no button while the server has not turned it on', async (): Promise<void> => {
    enabledMock.mockRejectedValue(new Error('Cannot query field'));
    const harness = await mountLaunchView();

    try {
      expect(
        harness.container.querySelector('[data-mock-button="看後面由誰簽"]'),
      ).toBeNull();
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('lists the stages by name without submitting, and drops them once the form changes', async (): Promise<void> => {
    previewMock.mockResolvedValue({
      complete: false,
      routeUnresolved: false,
      stages: [
        {
          decisionPolicyType: 'PARALLEL_ANY',
          label: '主管',
          mayBeSkipped: false,
          mayChange: false,
          memberIds: ['m1', 'm2'],
          nodeId: 'n1',
          order: 1,
          status: 'RESOLVED',
        },
        {
          decisionPolicyType: 'SINGLE',
          label: '覆核',
          mayBeSkipped: false,
          mayChange: false,
          memberIds: [],
          nodeId: 'n2',
          order: 2,
          status: 'DECIDED_LATER',
        },
      ],
    });
    profilesMock.mockResolvedValue([
      { email: 'a@example.com', memberId: 'm1', name: 'Alice' },
    ]);
    const harness = await mountLaunchView();

    try {
      await clickPreview(harness.container);

      expect(previewMock).toHaveBeenCalledWith(
        expect.objectContaining({
          formData: expect.objectContaining({ items: expect.anything() }),
          templateId: 'template-1',
          title: '請購單',
        }),
      );
      expect(harness.container.textContent).toContain(
        '1. 主管：Alice、未知會員（其中一人簽即可）',
      );
      expect(harness.container.textContent).toContain(
        '2. 覆核：待前面關卡處理後確定',
      );
      expect(harness.container.textContent).toContain('後續關卡尚未確定');
      expect(harness.container.textContent).toContain('實際以送出後為準');
      expect(harness.container.textContent).not.toContain('m2');
      expect(submitMock).not.toHaveBeenCalled();

      typeIntoCell(harness.container, 'name', 0, '螺絲');
      expect(harness.container.textContent).not.toContain('Alice');
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('says a stage it could not work out is unknown', async (): Promise<void> => {
    previewMock.mockResolvedValue({
      complete: true,
      routeUnresolved: false,
      stages: [
        {
          decisionPolicyType: 'SINGLE',
          label: '主管',
          mayBeSkipped: false,
          mayChange: false,
          memberIds: [],
          nodeId: 'n1',
          order: 1,
          status: 'UNKNOWN',
        },
      ],
    });
    const harness = await mountLaunchView();

    try {
      await clickPreview(harness.container);

      expect(harness.container.textContent).toContain(
        '1. 主管：目前無法判斷簽核人',
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('says a route cannot be chosen rather than that it waits', async (): Promise<void> => {
    previewMock.mockResolvedValue({
      complete: false,
      routeUnresolved: true,
      stages: [],
    });
    const harness = await mountLaunchView();

    try {
      await clickPreview(harness.container);

      expect(harness.container.textContent).toContain('目前無法決定後續簽核路線');
      expect(harness.container.textContent).not.toContain('後續關卡尚未確定');
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

describe('InstanceNewView organisation scope', () => {
  const OPTIONS = [
    { name: 'Company A', orgUnitId: 'unit-a' },
    { name: 'Company B', orgUnitId: 'unit-b' },
  ];

  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: { fields: [], schemaVersion: 1 },
        uiSchema: { layout: [], schemaVersion: 1 },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    submitMock.mockResolvedValue('instance-1');
    scopeOptionsMock.mockResolvedValue([]);
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('shows no choice, and sends no scope, for a member in one tree', async (): Promise<void> => {
    const harness = await mountLaunchView();

    try {
      expect(scopeOptionsMock).toHaveBeenCalledWith('template-1');
      expect(
        harness.container.querySelector('[data-mock-select="不限"]'),
      ).toBeNull();

      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({ initiatorOrgUnitScopeIds: null }),
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('offers the trees, starts on the first and sends it', async (): Promise<void> => {
    scopeOptionsMock.mockResolvedValue(OPTIONS);
    const harness = await mountLaunchView();

    try {
      expect(
        harness.container.querySelector('[data-mock-select-value]')
          ?.textContent,
      ).toBe('Company A');

      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledWith(
        expect.objectContaining({ initiatorOrgUnitScopeIds: ['unit-a'] }),
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('sends the tree picked instead, and no scope once it is cleared', async (): Promise<void> => {
    scopeOptionsMock.mockResolvedValue(OPTIONS);
    const harness = await mountLaunchView();

    try {
      await act(async (): Promise<void> => {
        (
          harness.container.querySelector(
            '[data-mock-select-pick="unit-b"]',
          ) as HTMLButtonElement
        ).click();
      });
      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ initiatorOrgUnitScopeIds: ['unit-b'] }),
      );

      await act(async (): Promise<void> => {
        (
          harness.container.querySelector(
            '[data-mock-select-clear]',
          ) as HTMLButtonElement
        ).click();
      });
      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ initiatorOrgUnitScopeIds: null }),
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('shows no choice when a server that lacks the query answers an error', async (): Promise<void> => {
    scopeOptionsMock.mockRejectedValue(new Error('Cannot query field'));
    const harness = await mountLaunchView();

    try {
      expect(
        harness.container.querySelector('[data-mock-select="不限"]'),
      ).toBeNull();
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

/**
 * The `earliest` date rule counts from the organization's today, which only
 * the page knows: without a clock the check is skipped and this submit would
 * go through. A 2000 date is older than any `earliest` span the test sets.
 */
describe('InstanceNewView date rules', () => {
  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: {
          fields: [
            {
              columns: [
                {
                  defaultValue: '2000-01-01',
                  earliest: { monthsAgo: 2 },
                  fieldKey: 'startOn',
                  label: '開始日',
                  required: false,
                  type: 'date',
                },
              ],
              fieldKey: 'items',
              label: '申請明細',
              minRows: 1,
              required: false,
              type: 'table',
            },
          ],
          schemaVersion: 1,
        },
        uiSchema: {
          layout: [{ fieldKey: 'items', width: 'FULL' }],
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '申請單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    submitMock.mockResolvedValue('instance-1');
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('refuses a date older than the earliest the form allows', async (): Promise<void> => {
    const harness = await mountLaunchView();

    try {
      await clickSubmit(harness.container);

      expect(harness.container.textContent).toMatch(
        /開始日不可早於 \d{4}-\d{2}-\d{2}。/u,
      );
      expect(submitMock).not.toHaveBeenCalled();
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

/**
 * A field some approver fills in is not the applicant's to fill: the server
 * drops it on submit, so rendering it would swallow what they type, and a
 * `minRows` on it would block a launch nobody can complete.
 */
describe('InstanceNewView approver-filled fields', () => {
  const mockContext = (schema: FormDefinitionSchema): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema,
        uiSchema: {
          layout: schema.fields.map((field) => ({
            fieldKey: field.fieldKey,
            width: 'FULL',
          })),
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: {
        workflowDefinition: createWorkflowDefinition(['financeItems']),
      },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
  };
  const withApplicantField: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'reason', label: '事由', required: false, type: 'text' },
      ...createTableSchema().fields.map((field) => ({
        ...field,
        fieldKey: 'financeItems',
        label: '財務明細',
      })),
    ],
    schemaVersion: 1,
  };

  beforeEach((): void => {
    submitMock.mockResolvedValue('instance-1');
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('does not render or submit approver-filled fields', async (): Promise<void> => {
    mockContext(withApplicantField);

    const harness = await mountLaunchView();

    try {
      expect(
        harness.container.querySelector('[data-mock-form-field="reason"]'),
      ).not.toBeNull();
      expect(
        harness.container.querySelector(
          '[data-mock-form-field="financeItems"]',
        ),
      ).toBeNull();

      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledTimes(1);

      const submitted = submitMock.mock.calls[0]?.[0].formData ?? {};

      expect(Object.keys(submitted)).not.toContain('financeItems');
    } finally {
      await unmountLaunchView(harness);
    }
  });

  it('submits even when an approver-filled table declares minRows', async (): Promise<void> => {
    mockContext({
      fields: [
        ...withApplicantField.fields.slice(0, 1),
        ...withApplicantField.fields.slice(1).map((field) => ({
          ...field,
          required: true,
        })),
      ],
      schemaVersion: 1,
    });

    const harness = await mountLaunchView();

    try {
      await clickSubmit(harness.container);

      expect(harness.container.textContent).not.toContain('必填');
      expect(harness.container.textContent).not.toContain('至少需要');
      expect(submitMock).toHaveBeenCalledTimes(1);
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

/**
 * The field reports an expired `EXPRESSION` selection through
 * `onDataSourceStateChange`. The page kept only `hasValue` and `status`, so
 * the submit banner never learnt the selection had expired and fell back to
 * the generic "請先完成動態選項驗證。" instead of the field's own sentence.
 */
describe('InstanceNewView expired DataSource selection', () => {
  const expiredState: FormDataSourceFieldState = {
    canRetry: true,
    error: null,
    hasNextPage: false,
    hasValue: true,
    invalidValues: ['CC-TW01-001'],
    onReachBottom: (): void => undefined,
    onSearch: (): void => undefined,
    options: [],
    retry: (): void => undefined,
    selectionExpired: true,
    status: 'INVALID',
  };

  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: {
          fields: [
            {
              dataSource: {
                bindings: [
                  {
                    from: { expression: 'form.plant', kind: 'EXPRESSION' },
                    parameter: 'plant',
                  },
                ],
                key: 'demo.cost-centers',
                version: 1,
              },
              fieldKey: 'chargedCostCenter',
              label: '負擔成本中心',
              required: false,
              type: 'select',
            },
          ],
          schemaVersion: 1,
        },
        uiSchema: {
          layout: [{ fieldKey: 'chargedCostCenter', width: 'FULL' }],
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    useFormDataSourceFieldMock.mockImplementation(
      (): FormDataSourceFieldState => expiredState,
    );
  });

  afterEach((): void => {
    useFormDataSourceFieldMock.mockImplementation(
      jest.requireActual<
        typeof import('../../forms/renderer/form-data-source-field')
      >('../../forms/renderer/form-data-source-field').useFormDataSourceField,
    );
    jest.clearAllMocks();
  });

  it('refuses the submission with the expired-selection copy', async (): Promise<void> => {
    const harness = await mountLaunchView();

    try {
      await clickSubmit(harness.container);

      expect(submitMock).not.toHaveBeenCalled();
      expect(harness.container.textContent).not.toContain(
        '請先完成動態選項驗證。',
      );
      expect(harness.container.textContent).toContain(
        '已選取的選項已失效，請重新選擇。',
      );
    } finally {
      await unmountLaunchView(harness);
    }
  });
});

interface LaunchHarness {
  readonly container: HTMLElement;
  readonly root: ReturnType<typeof createRoot>;
}

describe('InstanceNewView copy of an earlier case', () => {
  const text = (fieldKey: string, label: string): Record<string, unknown> => ({
    fieldKey,
    label,
    required: false,
    type: 'text',
  });
  const schema = {
    fields: [
      text('reason', '事由'),
      { ...text('serial', '單號'), readonly: true },
      { ...text('files', '收據'), type: 'file_upload' },
      { ...text('amount', '金額'), type: 'number' },
    ],
    schemaVersion: 1,
  } as unknown as FormDefinitionSchema;
  const sourceSchema = {
    ...schema,
    fields: schema.fields.map((field) =>
      field.fieldKey === 'amount' ? { ...field, type: 'text' } : field,
    ),
  } as unknown as FormDefinitionSchema;
  const dynamicSchema = {
    fields: [
      {
        ...text('vendor', '廠商'),
        dataSource: { bindings: [], key: 'vendors', version: 1 },
        type: 'select',
      },
    ],
    schemaVersion: 1,
  } as unknown as FormDefinitionSchema;

  const launchWith = (
    formSchema: FormDefinitionSchema,
    caseTitleFieldKeys?: readonly string[],
  ): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema: formSchema,
        uiSchema: {
          layout: formSchema.fields.map((field) => ({
            fieldKey: field.fieldKey,
            width: 'FULL',
          })),
          schemaVersion: 1,
          ...(caseTitleFieldKeys ? { caseTitleFieldKeys } : {}),
        },
        version: 2,
      },
      template: { id: 'template-1', name: '請款單' },
      templateVersion: { workflowDefinition: createWorkflowDefinition([]) },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
  };

  const sourceCase = (
    overrides: Readonly<Record<string, unknown>> = {},
  ): Awaited<ReturnType<typeof readApprovalInstance>> =>
    ({
      instance: {
        formData: {
          amount: '10',
          files: ['attachment-1'],
          reason: '出差',
          serial: 'EX-001',
        },
        formDataOptionSnapshot: {},
        formDefinitionSnapshot: { schema: sourceSchema },
        id: 'case-1',
        initiatorMemberId: 'member-001',
        templateId: 'template-1',
        title: '原本的單',
        workflowSnapshot: createWorkflowDefinition([]),
        ...overrides,
      },
    }) as unknown as Awaited<ReturnType<typeof readApprovalInstance>>;

  const inputValues = (container: HTMLElement): readonly string[] =>
    [...container.querySelectorAll('[data-mock-input]')].map(
      (input) => (input as HTMLInputElement).value,
    );

  const readNotice = (container: HTMLElement): string =>
    container.querySelector('[data-mock-inline]')?.textContent ?? '';

  beforeEach((): void => {
    launchWith(schema);
    submitMock.mockResolvedValue('instance-2');
    scopeOptionsMock.mockResolvedValue([]);
  });

  afterEach((): void => {
    jest.clearAllMocks();
  });

  it('fills the form, says what did not come over and submits it as edited', async (): Promise<void> => {
    readInstanceMock.mockResolvedValue(sourceCase());

    const harness = await mountLaunchView('case-1');

    expect(readInstanceMock).toHaveBeenCalledWith('case-1');
    expect(inputValues(harness.container)).toContain('出差');
    expect(inputValues(harness.container)).not.toContain('EX-001');
    expect(readNotice(harness.container)).toBe(
      '內容從「原本的單」帶入，送出前請確認。附件不會帶過來，請重新上傳：收據。這些欄位沒有帶過來，請重新填寫：金額。',
    );

    typeInto(harness.container, '出差', '出差改期');
    await clickSubmit(harness.container);

    const submitted = submitMock.mock.calls[0]?.[0];

    expect(submitted?.formData).toMatchObject({ reason: '出差改期' });
    expect(submitted?.formData.serial).toBeUndefined();
    expect(submitted?.formData.amount).toBeUndefined();
    expect(submitted?.formData.files).toEqual([]);
    expect(submitted?.title).toBe('事由：出差改期');

    await unmountLaunchView(harness);
  });

  it('drops the copy notice with the draft when it is discarded', async (): Promise<void> => {
    readInstanceMock.mockResolvedValue(sourceCase());

    const harness = await mountLaunchView('case-1');

    for (const name of ['存草稿', '捨棄草稿，重新填寫']) {
      await act(async (): Promise<void> => {
        (
          harness.container.querySelector(
            `[data-mock-button="${name}"]`,
          ) as HTMLButtonElement
        ).click();
      });
    }

    await pressModal(harness.container, 'confirm');

    expect(harness.container.querySelector('[data-mock-inline]')).toBeNull();
    expect(inputValues(harness.container)).not.toContain('出差');

    await unmountLaunchView(harness);
  });

  it('states only that there is another draft', async (): Promise<void> => {
    readInstanceMock.mockResolvedValue(sourceCase());
    // The launch context here names no version, so the draft's one is read.
    jest.mocked(readLaunchFormVersion).mockResolvedValueOnce({
      definition: createWorkflowDefinition([]),
      schema,
    });
    jest.mocked(readMyLaunchFormDraft).mockResolvedValueOnce({
      attachments: [],
      formData: {},
      id: 'draft-1',
      templateId: 'template-1',
      templateVersionId: 'version-2',
      updatedAt: '2026-01-05T01:00:00.000Z',
    });

    const harness = await mountLaunchView('case-1');

    expect(
      [...harness.container.querySelectorAll('[data-mock-inline]')].map(
        (notice) => notice.textContent,
      ),
    ).toContainEqual(expect.stringMatching(/^另有一份草稿（[^）]+ 儲存）$/));

    await unmountLaunchView(harness);
  });

  it('names the fields the form no longer has', async (): Promise<void> => {
    readInstanceMock.mockResolvedValue(
      sourceCase({
        formData: { place: '台中', reason: '出差' },
        formDefinitionSnapshot: {
          schema: {
            fields: [text('reason', '事由'), text('place', '地點')],
            schemaVersion: 1,
          },
        },
      }),
    );

    const harness = await mountLaunchView('case-1');

    expect(readNotice(harness.container)).toBe(
      '內容從「原本的單」帶入，送出前請確認。這些欄位已不在目前的表單：地點。',
    );

    await unmountLaunchView(harness);
  });

  it('shows no form until the source case has been read', async (): Promise<void> => {
    const pending: {
      resolve?: (value: ReturnType<typeof sourceCase>) => void;
    } = {};

    readInstanceMock.mockReturnValue(
      new Promise((resolve): void => {
        pending.resolve = resolve;
      }),
    );

    const harness = await mountLaunchView('case-1');

    expect(inputValues(harness.container)).toEqual([]);
    expect(harness.container.textContent).toContain('載入中...');

    await act(async (): Promise<void> => {
      pending.resolve?.(sourceCase());
    });

    expect(inputValues(harness.container)).toContain('出差');

    await unmountLaunchView(harness);
  });

  it.each([
    ['cannot be read', null],
    ["is someone else's", { initiatorMemberId: 'member-002' }],
    ['belongs to another template', { templateId: 'template-2' }],
  ])(
    'offers a blank form when the case %s',
    async (_, overrides): Promise<void> => {
      if (overrides) {
        readInstanceMock.mockResolvedValue(sourceCase(overrides));
      } else {
        readInstanceMock.mockRejectedValue(new Error('Forbidden'));
      }

      const harness = await mountLaunchView('case-1');

      expect(readNotice(harness.container)).toBe(
        '無法從原本的案件帶入內容，請直接填寫表單。',
      );
      expect(inputValues(harness.container)).not.toContain('出差');

      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledTimes(1);

      await unmountLaunchView(harness);
    },
  );

  it('titles a case with the name of the picked data-source option', async (): Promise<void> => {
    launchWith(dynamicSchema, ['vendor']);
    readOptionsMock.mockResolvedValue({
      dataSourceKey: 'vendors',
      dataSourceVersion: 1,
      nextCursor: null,
      options: [{ label: '供應商甲', value: 'v-1' }],
      waitingForFieldKeys: [],
    });

    const harness = await mountLaunchView();

    await act(async (): Promise<void> => {
      harness.container
        .querySelector<HTMLButtonElement>('[data-mock-select-pick="v-1"]')
        ?.click();
    });
    await clickSubmit(harness.container);

    expect(submitMock.mock.calls[0]?.[0]).toMatchObject({
      formData: { vendor: 'v-1' },
      title: '供應商甲',
    });

    await unmountLaunchView(harness);
  });

  it('reads no case on a plain launch', async (): Promise<void> => {
    const harness = await mountLaunchView();

    expect(readInstanceMock).not.toHaveBeenCalled();
    expect(harness.container.querySelector('[data-mock-inline]')).toBeNull();

    await unmountLaunchView(harness);
  });

  it.each([
    ['still offered', [] as readonly string[], 1],
    ['no longer offered', ['v-1'], 0],
  ])(
    'asks the source about a copied option that is %s',
    async (_, unresolvedValues, submissions): Promise<void> => {
      launchWith(dynamicSchema);
      readInstanceMock.mockResolvedValue(
        sourceCase({
          formData: { vendor: 'v-1' },
          formDataOptionSnapshot: {
            vendor: {
              bindingHash: 'hash',
              dataSourceKey: 'vendors',
              dataSourceVersion: 1,
              options: [{ label: '供應商甲', value: 'v-1' }],
              validatedAt: '2026-01-01T00:00:00.000Z',
            },
          },
          formDefinitionSnapshot: { schema: dynamicSchema },
        }),
      );
      readOptionsMock.mockResolvedValue({
        dataSourceKey: 'vendors',
        dataSourceVersion: 1,
        nextCursor: null,
        options: [],
        waitingForFieldKeys: [],
      });
      resolveOptionsMock.mockResolvedValue({
        dataSourceKey: 'vendors',
        dataSourceVersion: 1,
        options: [],
        unresolvedValues,
        waitingForFieldKeys: [],
      });

      const harness = await mountLaunchView('case-1');

      expect(resolveOptionsMock).toHaveBeenCalledWith(
        expect.objectContaining({ fieldKey: 'vendor', values: ['v-1'] }),
      );
      expect(
        harness.container.querySelector('[data-mock-select-value]')
          ?.textContent,
      ).toBe('供應商甲');

      await clickSubmit(harness.container);

      expect(submitMock).toHaveBeenCalledTimes(submissions);
      expect(harness.container.textContent?.includes('無法辨識選項：v-1')).toBe(
        submissions === 0,
      );

      await unmountLaunchView(harness);
    },
  );
});

async function mountLaunchView(
  copyFromInstanceId: string | null = null,
): Promise<LaunchHarness> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  await act(async (): Promise<void> => {
    root.render(
      <InstanceNewView
        copyFromInstanceId={copyFromInstanceId}
        templateId="template-1"
      />,
    );
  });
  await act(async (): Promise<void> => {
    await Promise.resolve();
  });

  return { container, root };
}

async function unmountLaunchView(harness: LaunchHarness): Promise<void> {
  await act(async (): Promise<void> => {
    harness.root.unmount();
  });
  harness.container.remove();
}

async function pressModal(
  container: HTMLElement,
  button: 'cancel' | 'confirm',
): Promise<void> {
  await act(async (): Promise<void> => {
    (
      container.querySelector(
        `[data-mock-modal-${button}]`,
      ) as HTMLButtonElement
    ).click();
  });
}

async function clickSubmit(container: HTMLElement): Promise<void> {
  const submit = container.querySelector(
    '[data-mock-button="送出"]',
  ) as HTMLButtonElement | null;

  if (!submit) {
    throw new Error('The submit button was not rendered.');
  }

  await act(async (): Promise<void> => {
    submit.click();
  });
}

function createTableSchema({
  requireName = true,
}: { readonly requireName?: boolean } = {}): FormDefinitionSchema {
  return {
    fields: [
      {
        columns: [
          {
            fieldKey: 'name',
            label: '品項',
            required: requireName,
            type: 'text',
          },
          {
            defaultValue: false,
            fieldKey: 'inStock',
            label: '有庫存',
            required: false,
            type: 'boolean',
          },
        ],
        fieldKey: 'items',
        label: '請購明細',
        minRows: 1,
        required: false,
        type: 'table',
      },
    ],
    schemaVersion: 1,
  };
}

function typeIntoCell(
  container: HTMLElement,
  columnKey: string,
  rowIndex: number,
  value: string,
): void {
  const input = container.querySelector(
    `[data-mock-table-row="${rowIndex}"] [data-mock-table-cell="${columnKey}"] input`,
  ) as HTMLInputElement | null;

  if (!input) {
    throw new Error(`Cell ${columnKey} of row ${rowIndex} was not rendered.`);
  }

  act((): void => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function typeInto(
  container: HTMLElement,
  currentValue: string,
  value: string,
): void {
  const input = [...container.querySelectorAll('[data-mock-input]')].find(
    (candidate) => (candidate as HTMLInputElement).value === currentValue,
  );

  if (!input) {
    throw new Error(`No input holds ${currentValue}.`);
  }

  act((): void => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function createWorkflowDefinition(
  approverFilledFieldKeys: readonly string[],
): WorkflowDefinition {
  return {
    edges: [],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: {
          allowAddSigner: false,
          allowReject: true,
          allowTransfer: false,
          approverResolver: { memberIds: ['m-1'], type: 'DIRECT' },
          decisionPolicy: { type: 'SINGLE' },
          fieldAccess: approverFilledFieldKeys.map((fieldKey) => ({
            display: 'SHOW' as const,
            fieldKey,
            fill: 'OPTIONAL' as const,
          })),
          label: 'finance',
          returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
        },
        id: 'finance',
        position: { x: 0, y: 0 },
        type: 'userTask',
      },
    ],
  };
}

describe('InstanceNewView drafts', () => {
  const readDraftMock = jest.mocked(readMyLaunchFormDraft);
  const readVersionMock = jest.mocked(readLaunchFormVersion);
  const saveDraftMock = jest.mocked(saveLaunchFormDraft);
  const deleteDraftMock = jest.mocked(deleteLaunchFormDraft);
  const schema: FormDefinitionSchema = {
    fields: [
      { fieldKey: 'reason', label: '事由', required: true, type: 'text' },
      { fieldKey: 'files', label: '收據', required: false, type: 'file_upload' },
    ],
    schemaVersion: 1,
  };
  const draft = (
    overrides: Partial<LaunchFormDraftRecord> = {},
  ): LaunchFormDraftRecord => ({
    attachments: [],
    formData: { reason: '搬遷' },
    id: 'draft-1',
    templateId: 'template-1',
    templateVersionId: 'version-2',
    updatedAt: '2026-01-05T01:00:00.000Z',
    ...overrides,
  });
  const inputValues = (container: HTMLElement): readonly string[] =>
    [...container.querySelectorAll('[data-mock-input]')].map(
      (input) => (input as HTMLInputElement).value,
    );
  const readNotice = (container: HTMLElement): string =>
    container.querySelector('[data-mock-inline]')?.textContent ?? '';
  const click = async (container: HTMLElement, name: string): Promise<void> => {
    await act(async (): Promise<void> => {
      (
        container.querySelector(
          `[data-mock-button="${name}"]`,
        ) as HTMLButtonElement
      ).click();
    });
  };

  beforeEach((): void => {
    readLaunchContextMock.mockResolvedValue({
      formVersion: {
        schema,
        uiSchema: {
          layout: schema.fields.map(({ fieldKey }) => ({
            fieldKey,
            width: 'FULL',
          })),
          schemaVersion: 1,
        },
      },
      template: { id: 'template-1', name: '請購單' },
      templateVersion: {
        id: 'version-2',
        workflowDefinition: createWorkflowDefinition([]),
      },
    } as unknown as Awaited<ReturnType<typeof readLaunchContext>>);
    readDraftMock.mockResolvedValue(null);
    submitMock.mockResolvedValue('instance-2');
  });

  afterEach((): void => {
    jest.clearAllMocks();
    readDraftMock.mockResolvedValue(null);
  });

  it('keeps an unfinished form without checking it', async (): Promise<void> => {
    const harness = await mountLaunchView();

    await click(harness.container, '存草稿');

    expect(saveDraftMock).toHaveBeenCalledWith(
      expect.objectContaining({
        templateId: 'template-1',
        templateVersionId: 'version-2',
      }),
    );
    expect(readNotice(harness.container)).toMatch(/^草稿已儲存（[^）]+）$/);
    expect(harness.container.textContent).not.toContain('必填');
    expect(submitMock).not.toHaveBeenCalled();

    await unmountLaunchView(harness);
  });

  it('fills the form from the draft and drops the draft once submitted', async (): Promise<void> => {
    readDraftMock.mockResolvedValue(draft());

    const harness = await mountLaunchView();

    expect(inputValues(harness.container)).toContain('搬遷');
    expect(readNotice(harness.container)).toContain('已帶入');

    await clickSubmit(harness.container);

    expect(submitMock.mock.calls[0]?.[0].formData).toMatchObject({
      reason: '搬遷',
    });
    expect(deleteDraftMock).toHaveBeenCalledWith(
      'template-1',
      '2026-01-05T01:00:00.000Z',
    );

    await unmountLaunchView(harness);
  });

  it('drops only the draft it last saved, and waits for that before leaving', async (): Promise<void> => {
    const pending: { resolve?: (deleted: boolean) => void } = {};

    readDraftMock.mockResolvedValue(draft());
    deleteDraftMock.mockImplementationOnce(
      () =>
        new Promise((resolve): void => {
          pending.resolve = resolve;
        }),
    );

    const harness = await mountLaunchView();

    await click(harness.container, '存草稿');
    await clickSubmit(harness.container);

    expect(deleteDraftMock).toHaveBeenCalledWith(
      'template-1',
      '2026-01-05T02:00:00.000Z',
    );
    expect(pushMock).not.toHaveBeenCalled();

    await act(async (): Promise<void> => {
      pending.resolve?.(true);
    });

    expect(pushMock).toHaveBeenCalledWith('/instances/instance-2');

    await unmountLaunchView(harness);
  });

  it.each([
    ['never answers', (): Promise<boolean> => new Promise((): void => undefined)],
    ['fails', (): Promise<boolean> => Promise.reject(new Error('offline'))],
  ])('leaves for the case when the delete %s', async (_, answer): Promise<void> => {
    readDraftMock.mockResolvedValue(draft());
    deleteDraftMock.mockImplementationOnce(answer);

    const harness = await mountLaunchView();

    jest.useFakeTimers();

    try {
      await clickSubmit(harness.container);
      await act(async (): Promise<void> => {
        await jest.advanceTimersByTimeAsync(3000);
      });

      expect(pushMock).toHaveBeenCalledWith('/instances/instance-2');
    } finally {
      jest.useRealTimers();
    }

    await unmountLaunchView(harness);
  });

  it.each([
    ['whether drafts are on', 'enabled'],
    ['the draft', 'draft'],
  ])('shows the form when the question of %s gets no answer in time', async (_, which): Promise<void> => {
    const pending: { resolve?: () => void } = {};
    const hang = <T,>(answer: T): Promise<T> =>
      new Promise((resolve): void => {
        pending.resolve = (): void => resolve(answer);
      });

    if (which === 'enabled') {
      jest
        .mocked(readLaunchFormDraftsEnabled)
        .mockImplementationOnce(() => hang(true));
      readDraftMock.mockResolvedValue(draft());
    } else {
      readDraftMock.mockImplementationOnce(() => hang(draft()));
    }

    jest.useFakeTimers();

    try {
      const harness = await mountLaunchView();

      expect(inputValues(harness.container)).toEqual([]);

      await act(async (): Promise<void> => {
        await jest.advanceTimersByTimeAsync(5000);
      });

      expect(inputValues(harness.container)).toEqual(['']);

      typeInto(harness.container, '', '自己填的');
      await act(async (): Promise<void> => {
        pending.resolve?.();
        await jest.advanceTimersByTimeAsync(0);
      });

      expect(inputValues(harness.container)).toEqual(['自己填的']);
      expect(readNotice(harness.container)).toBe('');
      expect(
        harness.container.querySelector('[data-mock-button="存草稿"]'),
      ).toBeNull();

      await unmountLaunchView(harness);
    } finally {
      jest.useRealTimers();
    }
  });

  it('states only that a draft of an old version cannot be read', async (): Promise<void> => {
    readDraftMock.mockResolvedValue(draft({ templateVersionId: 'version-1' }));
    readVersionMock.mockRejectedValue(new Error('gone'));

    const harness = await mountLaunchView();

    expect(readNotice(harness.container)).toMatch(
      /^表單已改版，草稿無法帶入（[^）]+ 儲存）$/,
    );

    await unmountLaunchView(harness);
  });

  it('names a file that can no longer be submitted', async (): Promise<void> => {
    readDraftMock.mockResolvedValue(
      draft({
        attachments: [{ filename: 'a.pdf', id: 'file-1', sizeBytes: '10' }],
        formData: { files: ['file-1', 'file-2'], reason: '搬遷' },
      }),
    );

    const harness = await mountLaunchView();

    expect(readNotice(harness.container)).toContain(
      '這些欄位的附件請重新上傳：收據。',
    );

    await clickSubmit(harness.container);

    expect(submitMock.mock.calls[0]?.[0].formData.files).toEqual(['file-1']);

    await unmountLaunchView(harness);
  });

  it('takes what still fits when the form has a new version', async (): Promise<void> => {
    readDraftMock.mockResolvedValue(
      draft({
        formData: { place: '台中', reason: '搬遷' },
        templateVersionId: 'version-1',
      }),
    );
    readVersionMock.mockResolvedValue({
      definition: createWorkflowDefinition([]),
      schema: {
        fields: [
          schema.fields[0],
          { fieldKey: 'place', label: '地點', required: false, type: 'text' },
        ],
        schemaVersion: 1,
      },
    });

    const harness = await mountLaunchView();

    expect(readVersionMock).toHaveBeenCalledWith('version-1');
    expect(inputValues(harness.container)).toContain('搬遷');
    expect(readNotice(harness.container)).toContain(
      '這些欄位已不在目前的表單：地點。',
    );

    await unmountLaunchView(harness);
  });

  it('starts blank again when the draft is discarded', async (): Promise<void> => {
    readDraftMock.mockResolvedValue(draft());

    const harness = await mountLaunchView();

    await click(harness.container, '捨棄草稿，重新填寫');

    // Nothing is thrown away before the applicant confirms.
    expect(deleteDraftMock).not.toHaveBeenCalled();
    expect(
      harness.container
        .querySelector('[data-mock-modal]')
        ?.getAttribute('data-mock-modal-confirm-variant'),
    ).toBe('destructive-primary');

    await pressModal(harness.container, 'cancel');

    expect(deleteDraftMock).not.toHaveBeenCalled();
    expect(inputValues(harness.container)).toContain('搬遷');

    await click(harness.container, '捨棄草稿，重新填寫');
    await pressModal(harness.container, 'confirm');

    expect(deleteDraftMock).toHaveBeenCalledWith('template-1');
    expect(inputValues(harness.container)).not.toContain('搬遷');
    expect(readNotice(harness.container)).toBe('');

    await unmountLaunchView(harness);
  });

  it.each([
    ['save', '存草稿', saveDraftMock],
    ['discard', '捨棄草稿，重新填寫', deleteDraftMock],
  ] as const)(
    'leaves the next template alone when a %s answers late',
    async (_, button, request): Promise<void> => {
      const first = await readLaunchContextMock('template-1');
      const pending: { resolve?: () => void } = {};

      readLaunchContextMock.mockImplementation((id) =>
        Promise.resolve({ ...first, template: { ...first.template, id } }),
      );
      readDraftMock.mockImplementation((id) =>
        Promise.resolve(id === 'template-1' ? draft() : null),
      );
      (request as jest.Mock).mockImplementationOnce(
        () =>
          new Promise((resolve): void => {
            pending.resolve = (): void => resolve('2026-01-05T02:00:00.000Z');
          }),
      );

      const harness = await mountLaunchView();

      await click(harness.container, button);

      if (request === deleteDraftMock) {
        await pressModal(harness.container, 'confirm');
      }

      await act(async (): Promise<void> => {
        harness.root.render(<InstanceNewView templateId="template-2" />);
      });

      expect(inputValues(harness.container)).toEqual(['']);

      typeInto(harness.container, '', '第二張');
      await act(async (): Promise<void> => {
        pending.resolve?.();
      });

      expect(inputValues(harness.container)).toEqual(['第二張']);
      expect(readNotice(harness.container)).toBe('');

      await unmountLaunchView(harness);
    },
  );

  it('offers no draft when the API cannot keep one', async (): Promise<void> => {
    readDraftMock.mockRejectedValue(new Error('Cannot query field'));

    const harness = await mountLaunchView();

    expect(
      harness.container.querySelector('[data-mock-button="存草稿"]'),
    ).toBeNull();
    expect(inputValues(harness.container)).toHaveLength(1);

    await clickSubmit(harness.container);

    expect(deleteDraftMock).not.toHaveBeenCalled();

    await unmountLaunchView(harness);
  });

  it.each([
    ['the host left drafts off', (): Promise<boolean> => Promise.resolve(false)],
    [
      'the API is older',
      (): Promise<boolean> => Promise.reject(new Error('Cannot query field')),
    ],
  ])('asks for no draft when %s', async (_, answer): Promise<void> => {
    jest.mocked(readLaunchFormDraftsEnabled).mockImplementationOnce(answer);

    const harness = await mountLaunchView();

    expect(readDraftMock).not.toHaveBeenCalled();
    expect(
      harness.container.querySelector('[data-mock-button="存草稿"]'),
    ).toBeNull();
    expect(inputValues(harness.container)).toHaveLength(1);

    typeInto(harness.container, '', '搬遷');
    await clickSubmit(harness.container);

    expect(submitMock).toHaveBeenCalled();
    expect(deleteDraftMock).not.toHaveBeenCalled();
    expect(harness.container.textContent).not.toContain('草稿');

    await unmountLaunchView(harness);
  });
});
