import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type {
  AttachmentRecord,
  MemberProfileRecord,
} from '@rytass/bpm-core-client/workflow';
import { InstanceAttachmentsSection } from './InstanceAttachmentsSection';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/icons', () => ({
  DownloadIcon: 'download',
  FileSearchIcon: 'file-search',
  PlusIcon: 'plus',
}));

interface MockColumn {
  readonly dataIndex?: string;
  readonly key: string;
  readonly render?: (record: Record<string, unknown>) => ReactNode;
  readonly title: string;
}

jest.mock('@mezzanine-ui/react', () => {
  const Typography = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <span data-variant={props.variant as string}>
      {props.children as ReactNode}
    </span>
  );
  const Button = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <button onClick={props.onClick as () => void} type="button">
      {props.children as ReactNode}
    </button>
  );
  const Table = (props: Readonly<Record<string, unknown>>): ReactElement => {
    const columns = props.columns as readonly MockColumn[];
    const rows = props.dataSource as readonly Record<string, unknown>[];

    return (
      <table data-columns={columns.map((column) => column.title).join('|')}>
        <tbody>
          {rows.map(
            (row): ReactElement => (
              <tr key={row['key'] as string}>
                {columns.map(
                  (column): ReactElement => (
                    <td key={column.key}>
                      {column.render
                        ? column.render(row)
                        : String(row[column.dataIndex ?? ''] ?? '')}
                    </td>
                  ),
                )}
              </tr>
            ),
          )}
        </tbody>
      </table>
    );
  };

  return { Button, Table, Typography };
});

jest.mock('./SupplementAttachmentModal', () => ({
  SupplementAttachmentModal: (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement | null =>
    props.open ? (
      <div data-testid="supplement-modal">
        <button
          onClick={props.onSupplemented as () => void}
          type="button"
        >
          mock-done
        </button>
      </div>
    ) : null,
}));

function attachment(
  id: string,
  overrides: Partial<AttachmentRecord> = {},
): AttachmentRecord {
  return {
    checksumSha256: 'x',
    createdAt: '2026-12-07T08:00:00.000Z',
    filename: `${id}.pdf`,
    formFieldPath: null,
    id,
    instanceId: 'inst-1',
    mimeType: 'application/octet-stream',
    sizeBytes: '10',
    storageKey: id,
    storageProvider: 'local',
    taskId: null,
    uploaderMemberId: 'member-1',
    ...overrides,
  };
}

const PROFILES: ReadonlyMap<string, MemberProfileRecord> = new Map([
  [
    'member-1',
    {
      email: 'chen@example.com',
      memberId: 'member-1',
      name: '陳財務',
    } as unknown as MemberProfileRecord,
  ],
]);

describe('InstanceAttachmentsSection', () => {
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

  function render(
    attachments: readonly AttachmentRecord[],
    extra: Partial<Parameters<typeof InstanceAttachmentsSection>[0]> = {},
  ): void {
    act((): void => {
      root.render(
        <InstanceAttachmentsSection
          attachments={attachments}
          memberProfilesById={PROFILES}
          onDownload={(): void => undefined}
          onPreview={(): void => undefined}
          {...extra}
        />,
      );
    });
  }

  const tables = (): HTMLTableElement[] =>
    Array.from(container.querySelectorAll('table'));
  const supplementButton = (): HTMLButtonElement | undefined =>
    Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === '補充附件',
    );

  it('groups attachments by source, and rows without a source are form attachments', () => {
    render([
      attachment('form-a'),
      attachment('form-b', { source: 'FORM' }),
      attachment('supp-a', { note: '  補合約  ', source: 'SUPPLEMENT' }),
    ]);

    const [formTable, supplementTable] = tables();

    expect(container.textContent).toContain('表單附件');
    expect(formTable?.textContent).toContain('form-a.pdf');
    expect(formTable?.textContent).toContain('form-b.pdf');
    expect(formTable?.textContent).not.toContain('supp-a.pdf');
    expect(supplementTable?.dataset['columns']).toBe(
      '檔名|補件人|補件時間|說明|大小',
    );
    expect(supplementTable?.textContent).toContain('supp-a.pdf');
    expect(supplementTable?.textContent).toContain('補合約');
    expect(supplementTable?.textContent).toContain('陳財務');
  });

  it('falls back to the member id when the profile is unknown', () => {
    render([
      attachment('supp-a', { source: 'SUPPLEMENT', uploaderMemberId: 'm-9' }),
    ]);

    const supplementTable = tables().at(-1);

    expect(supplementTable?.textContent).toContain('m-9');
    expect(supplementTable?.textContent).toContain('-');
  });

  it('shows no supplement group and no button when there is none and the viewer cannot add', () => {
    render([attachment('form-a')]);

    expect(tables()).toHaveLength(1);
    expect(container.textContent).not.toContain('補充附件');
    expect(supplementButton()).toBeUndefined();
  });

  it('says there are no attachments when the case has none and the viewer cannot add', () => {
    render([]);

    expect(container.textContent).toContain('此案件沒有附件。');
    expect(tables()).toHaveLength(0);
  });

  it('shows the button and an empty supplement group when the viewer can add', () => {
    render([attachment('form-a')], {
      canSupplement: true,
      instanceId: 'inst-1',
    });

    expect(supplementButton()).toBeDefined();
    expect(container.textContent).toContain('尚無補充附件。');
  });

  it('does not show the button without an instance id even if allowed', () => {
    render([], { canSupplement: true });

    expect(supplementButton()).toBeUndefined();
  });

  it('opens the window from the button and reloads once it has stored the file', () => {
    const onSupplemented = jest.fn();

    render([], { canSupplement: true, instanceId: 'inst-1', onSupplemented });
    expect(container.querySelector('[data-testid="supplement-modal"]')).toBe(
      null,
    );

    act((): void => supplementButton()?.click());
    expect(
      container.querySelector('[data-testid="supplement-modal"]'),
    ).not.toBe(null);

    act((): void => {
      Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent === 'mock-done')
        ?.click();
    });

    expect(onSupplemented).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="supplement-modal"]')).toBe(
      null,
    );
  });
});
