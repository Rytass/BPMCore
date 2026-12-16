import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { TableActions } from '@mezzanine-ui/core/table';
import {
  BPMResponsiveTable,
  type BPMResponsiveTableProps,
} from './responsive-table';
import type { BPMResponsiveColumn } from './responsive-columns';

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  ResizeObserver: class {
    observe(): void {
      return undefined;
    }
    unobserve(): void {
      return undefined;
    }
    disconnect(): void {
      return undefined;
    }
  },
});

type Row = Readonly<Record<string, unknown> & { key: string }>;

const COLUMNS: readonly BPMResponsiveColumn<Row>[] = [
  { dataIndex: 'name', key: 'name', title: '名稱' },
  {
    dataIndex: 'owner',
    key: 'owner',
    priority: 2,
    title: '負責人',
    width: 160,
  },
];
const ROWS: readonly Row[] = [
  { key: 'a', name: '採購單', owner: '王小明' },
  { key: 'b', name: '請假單', owner: '李小華' },
];

function mount(props: Partial<BPMResponsiveTableProps<Row>>): {
  readonly host: HTMLElement;
  readonly unmount: () => void;
} {
  const host = document.createElement('div');
  const root = createRoot(host);
  const element: ReactElement = (
    <BPMResponsiveTable<Row>
      columns={COLUMNS}
      containerWidth={390}
      dataSource={ROWS}
      {...props}
    />
  );

  document.body.appendChild(host);
  act((): void => root.render(element));

  return {
    host,
    unmount: (): void => {
      act((): void => root.unmount());
      host.remove();
    },
  };
}

describe('BPMResponsiveTable', (): void => {
  it('renders cards below the compact breakpoint', (): void => {
    const { host, unmount } = mount({});

    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelectorAll('li')).toHaveLength(2);
    expect(host.textContent).toContain('採購單');
    expect(host.textContent).toContain('負責人');
    expect(host.textContent).toContain('王小明');
    unmount();
  });

  it('renders a table from the compact breakpoint up', (): void => {
    const { host, unmount } = mount({ containerWidth: 1080 });

    expect(host.querySelector('table')).not.toBeNull();
    expect(host.querySelectorAll('li')).toHaveLength(0);
    unmount();
  });

  it('leaves out a card line whose cell renders nothing', (): void => {
    const { host, unmount } = mount({
      columns: [
        ...COLUMNS,
        {
          key: 'fill',
          render: (record): string | null =>
            record.key === 'a' ? '需補填' : null,
          title: '補填',
        },
      ],
    });
    const cards = host.querySelectorAll('li');

    expect(cards[0]?.textContent).toContain('補填');
    expect(cards[1]?.textContent).not.toContain('補填');
    unmount();
  });

  it('puts row actions on the card and calls them with the record', (): void => {
    const clicked: string[] = [];
    const actions: TableActions<Row> = {
      render: () => [
        { name: '查看', onClick: (record): number => clicked.push(record.key) },
      ],
      width: 88,
    };
    const { host, unmount } = mount({ actions });
    const button = Array.from(host.querySelectorAll('button')).find(
      (item) => item.textContent === '查看',
    );

    expect(button).toBeDefined();
    act((): void => button?.click());
    expect(clicked).toEqual(['a']);
    unmount();
  });

  it('shows the empty state and no cards without rows', (): void => {
    const { host, unmount } = mount({
      dataSource: [],
      emptyProps: { title: '沒有資料' },
    });

    expect(host.querySelectorAll('li')).toHaveLength(0);
    expect(host.textContent).toContain('沒有資料');
    unmount();
  });

  it('renders the pagination of the shared state', (): void => {
    const { host, unmount } = mount({
      pagination: {
        current: 2,
        onChange: (): void => undefined,
        pageSize: 10,
        total: 25,
      },
    });

    expect(host.querySelector('nav')).not.toBeNull();
    unmount();
  });
});
