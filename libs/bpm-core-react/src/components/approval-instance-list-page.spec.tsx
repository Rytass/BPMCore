import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import type { ApprovalInstanceRecord } from '@rytass/bpm-core-client/workflow';
import { formatCaseNumber } from '../lib/format-case-number';
import { ApprovalInstanceListPage } from './approval-instance-list-page';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/table', () => ({}));
jest.mock('@mezzanine-ui/core/form', () => ({
  ControlFieldSlotLayout: {},
  FormFieldLayout: {},
}));
jest.mock('@mezzanine-ui/react/ContentHeader', () => ({
  __esModule: true,
  default: (): null => null,
}));
jest.mock('@mezzanine-ui/react', () => {
  const Container = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => <div>{props.children as ReactNode}</div>;
  const Nothing = (): null => null;

  return {
    Filter: Nothing,
    FilterArea: Nothing,
    FilterLine: Nothing,
    FormField: Nothing,
    Input: Nothing,
    PageHeader: Nothing,
    RadioGroup: Nothing,
    Section: Container,
    SectionGroup: Container,
    Select: Nothing,
    Typography: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <span>{props.children as ReactNode}</span>
    ),
  };
});
jest.mock('../lib/responsive', () => ({
  BPMPageContainer: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => <div>{props.children as ReactNode}</div>,
  BPMResponsiveTable: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement => {
    const columns = props.columns as readonly {
      readonly dataIndex?: string;
      readonly key: string;
      readonly render?: (row: unknown) => ReactNode;
      readonly title: string;
    }[];

    return (
      <div>
        {(props.dataSource as readonly Record<string, unknown>[]).map(
          (row): ReactElement => (
            <div data-row={row['key'] as string} key={row['key'] as string}>
              {columns.map((column): ReactElement => (
                <span data-column={column.title} key={column.key}>
                  {column.render
                    ? column.render(row)
                    : (row[column.dataIndex ?? column.key] as ReactNode)}
                </span>
              ))}
            </div>
          ),
        )}
      </div>
    );
  },
  useContainerWidth: (): number => 1200,
}));
jest.mock('../lib/router-adapter', () => ({
  useRouterAdapter: (): { readonly push: jest.Mock } => ({ push: jest.fn() }),
}));
jest.mock('../lib/routes-config', () => ({
  useBPMRoutes: (): Readonly<Record<string, unknown>> => ({}),
}));
jest.mock('@rytass/bpm-core-client', () => ({
  resolveMembers: jest.fn(async (): Promise<readonly unknown[]> => []),
}));
jest.mock('@rytass/bpm-core-client/template', () => ({
  listApprovalTemplates: jest.fn(async (): Promise<readonly unknown[]> => []),
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  listApprovalInstancesPage: jest.fn(),
  readApprovalInstanceCaseTitle: jest.fn((): string => '出差申請'),
  readApprovalTemplateCurrentFormSchema: jest.fn(),
}));

const api = workflowApi as jest.Mocked<typeof workflowApi>;

const FIRST_ID = '3f2a9c10-5b7e-4d21-9a64-0c8e1f7b2d35';
const SECOND_ID = 'b81d04e7-1c39-4f6a-8e52-7a90d3c6f148';

function instance(id: string): ApprovalInstanceRecord {
  return {
    completedAt: null,
    id,
    initiatorMemberId: 'member-001',
    startedAt: '2026-10-20T01:00:00.000Z',
    state: 'RUNNING',
    title: '出差申請',
  } as ApprovalInstanceRecord;
}

describe('formatCaseNumber', (): void => {
  it('takes the first 8 characters of the instance id', (): void => {
    expect(formatCaseNumber(FIRST_ID)).toBe('3f2a9c10');
  });
});

describe('ApprovalInstanceListPage case number', (): void => {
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

  it('tells apart two cases with the same title by the start of their ids', async (): Promise<void> => {
    api.listApprovalInstancesPage.mockResolvedValue({
      instances: [instance(FIRST_ID), instance(SECOND_ID)],
      totalCount: 2,
    } as Awaited<ReturnType<typeof workflowApi.listApprovalInstancesPage>>);

    await act(async (): Promise<void> => {
      root.render(
        <ApprovalInstanceListPage
          defaultState={null}
          emptyMessage="沒有案件"
          searchPlaceholder="關鍵字"
          title="我發起的"
          view="SENT"
        />,
      );
    });

    const cell = (id: string, column: string): string | null | undefined =>
      container.querySelector(`[data-row="${id}"] [data-column="${column}"]`)
        ?.textContent;

    expect(cell(FIRST_ID, '案件')).toBe(cell(SECOND_ID, '案件'));
    expect(cell(FIRST_ID, '案件編號')).toBe('3f2a9c10');
    expect(cell(SECOND_ID, '案件編號')).toBe('b81d04e7');
  });
});
