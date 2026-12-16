import type { TableColumn } from '@mezzanine-ui/core/table';
import {
  BPM_FLEXIBLE_COLUMN_MIN_PX,
  BPM_TABLE_CHROME_PX,
  type BPMResponsiveColumn,
  measureColumnBudget,
  selectResponsiveColumns,
} from './responsive-columns';

type Row = Readonly<Record<string, unknown> & { key: string }>;

const ACTIONS_WIDTH = 88;

// Shaped like the inbox table: one flexible column, fixed widths elsewhere.
const COLUMNS: readonly BPMResponsiveColumn<Row>[] = [
  { dataIndex: 'title', key: 'title', title: '案件' },
  { dataIndex: 'state', key: 'state', title: '狀態', width: 120 },
  { dataIndex: 'node', key: 'node', priority: 2, title: '節點', width: 180 },
  {
    dataIndex: 'startedAt',
    key: 'startedAt',
    priority: 2,
    title: '發起時間',
    width: 180,
  },
  {
    dataIndex: 'completedAt',
    key: 'completedAt',
    priority: 3,
    title: '完成時間',
    width: 190,
  },
];

const keys = (columns: readonly TableColumn<Row>[]): string[] =>
  columns.map((column) => column.key);

const select = (
  width: number,
  columns: readonly BPMResponsiveColumn<Row>[] = COLUMNS,
): ReturnType<typeof selectResponsiveColumns<Row>> =>
  selectResponsiveColumns(columns, width, { actionsWidth: ACTIONS_WIDTH });

// Budget of every column at once: 120+180+180+190 fixed, 88 actions, 160 flex.
const ALL = 120 + 180 + 180 + 190 + ACTIONS_WIDTH + BPM_FLEXIBLE_COLUMN_MIN_PX;

describe('selectResponsiveColumns', (): void => {
  it('shows every column when they all fit without the expand column', (): void => {
    const { hidden, visible } = select(ALL + BPM_TABLE_CHROME_PX);

    expect(keys(visible)).toEqual([
      'title',
      'state',
      'node',
      'startedAt',
      'completedAt',
    ]);
    expect(hidden).toEqual([]);
  });

  it('drops priority 3 first, then priority 2 columns from the last', (): void => {
    // 949: one short of everything; 800: priority 1 + 2 with the expand
    // column; 680: only 節點 fits beside priority 1; 679: compact.
    const widths = [ALL + 32 - 1, 800, 680, 679];

    expect(widths.map((width) => keys(select(width).visible))).toEqual([
      ['title', 'state', 'node', 'startedAt'],
      ['title', 'state', 'node', 'startedAt'],
      ['title', 'state', 'node'],
      ['title', 'state'],
    ]);
  });

  it('shows every column that fits at 1040, the laptop container', (): void => {
    const { hidden, visible } = select(1040);

    expect(keys(visible)).toHaveLength(5);
    expect(hidden).toEqual([]);
  });

  it('hides only what does not fit at 900', (): void => {
    const { hidden, visible } = select(900);

    expect(keys(visible)).toEqual(['title', 'state', 'node', 'startedAt']);
    expect(hidden.map((column) => column.key)).toEqual(['completedAt']);
  });

  it('tries priority 2 before priority 3 whatever the column order', (): void => {
    const reordered: readonly BPMResponsiveColumn<Row>[] = [
      COLUMNS[0],
      COLUMNS[1],
      COLUMNS[4],
      COLUMNS[2],
      COLUMNS[3],
    ];
    const { visible } = select(900, reordered);

    expect(keys(visible)).toEqual(['title', 'state', 'node', 'startedAt']);
  });

  it('lets a later narrower column in when a wider one does not fit', (): void => {
    const mixed: readonly BPMResponsiveColumn<Row>[] = [
      { dataIndex: 'title', key: 'title', title: '案件' },
      { dataIndex: 'wide', key: 'wide', priority: 2, title: '寬', width: 400 },
      {
        dataIndex: 'narrow',
        key: 'narrow',
        priority: 2,
        title: '窄',
        width: 80,
      },
    ];
    const { visible } = select(700, mixed);

    expect(keys(visible)).toEqual(['title', 'narrow']);
  });

  it('keeps priority 1 only below 680', (): void => {
    expect(keys(select(679).visible)).toEqual(['title', 'state']);
    expect(keys(select(360).visible)).toEqual(['title', 'state']);
    expect(keys(select(680).visible)).not.toEqual(['title', 'state']);
  });

  it('keeps priority 1 even when it does not fit', (): void => {
    expect(keys(select(100).visible)).toEqual(['title', 'state']);
  });

  it('returns the hidden columns and strips priority', (): void => {
    const { hidden, visible } = select(619);

    expect(hidden.map((column) => column.key)).toEqual([
      'node',
      'startedAt',
      'completedAt',
    ]);
    expect(visible.every((column) => !('priority' in column))).toBe(true);
  });

  it('frees a width when every shown column has one', (): void => {
    const fixed: readonly BPMResponsiveColumn<Row>[] = [
      { dataIndex: 'a', key: 'a', title: 'A', width: 100 },
      { dataIndex: 'b', key: 'b', title: 'B', width: 100 },
    ];
    const { visible } = select(1000, fixed);

    expect(visible.filter((column) => column.width === undefined)).toHaveLength(
      1,
    );
    expect(visible[0].key).toBe('a');
  });

  it('keeps exactly one flexible column at every width', (): void => {
    [360, 679, 700, 1040, 1500, 2000].forEach((width): void => {
      expect(
        select(width).visible.filter((column) => column.width === undefined),
      ).toHaveLength(1);
    });
  });

  // The fixed widths plus the flexible minimum, actions and chrome of what is
  // shown never exceed the container, from 680 up (priority 1 set fits 680).
  it.each([680, 800, 900, 1040, 1080, 1280, 1440, 1700])(
    'fits a %p wide container',
    (width): void => {
      const { visible, hidden } = select(width);
      const budget = measureColumnBudget(visible, width, {
        actionsWidth: ACTIONS_WIDTH,
        expandable: hidden.length > 0,
      });

      expect(budget.flexibleCount).toBe(1);
      expect(budget.fits).toBe(true);
    },
  );
});

describe('measureColumnBudget', (): void => {
  it('derives the available width from the container and chrome', (): void => {
    expect(measureColumnBudget(COLUMNS.slice(0, 2), 1040).available).toBe(
      1040 - BPM_TABLE_CHROME_PX,
    );
  });

  it('flags a set that does not fit', (): void => {
    expect(
      measureColumnBudget(COLUMNS.slice(), 700, { actionsWidth: ACTIONS_WIDTH })
        .fits,
    ).toBe(false);
  });

  it('counts the expand column', (): void => {
    const plain = measureColumnBudget(COLUMNS.slice(0, 2), 700);
    const expandable = measureColumnBudget(COLUMNS.slice(0, 2), 700, {
      expandable: true,
    });

    expect(expandable.fixedWidth - plain.fixedWidth).toBe(40);
  });
});
