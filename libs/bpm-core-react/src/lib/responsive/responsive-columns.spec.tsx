import type { TableColumn } from '@mezzanine-ui/core/table';
import {
  BPM_FLEXIBLE_COLUMN_MIN_PX,
  BPM_MAX_COLUMN_PRIORITY,
  BPM_TABLE_CHROME_PX,
  BPM_TIER_MIN_WIDTH,
  type BPMResponsiveColumn,
  measureColumnBudget,
  selectResponsiveColumns,
} from './responsive-columns';
import type { BPMTier } from './breakpoints';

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

describe('selectResponsiveColumns', (): void => {
  it.each<[BPMTier, string[]]>([
    ['wide', ['title', 'state', 'node', 'startedAt', 'completedAt']],
    ['regular', ['title', 'state', 'node', 'startedAt']],
    ['medium', ['title', 'state']],
    ['compact', ['title', 'state']],
  ])('shows the right columns at %s', (tier, expected): void => {
    expect(keys(selectResponsiveColumns(COLUMNS, tier).visible)).toEqual(
      expected,
    );
  });

  it('returns the hidden columns and strips priority', (): void => {
    const { hidden, visible } = selectResponsiveColumns(COLUMNS, 'medium');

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
    const { visible } = selectResponsiveColumns(fixed, 'regular');

    expect(visible.filter((column) => column.width === undefined)).toHaveLength(
      1,
    );
    expect(visible[0].key).toBe('a');
  });

  it('keeps exactly one flexible column at every tier', (): void => {
    (['compact', 'medium', 'regular', 'wide'] as const).forEach(
      (tier): void => {
        const { visible } = selectResponsiveColumns(COLUMNS, tier);

        expect(
          visible.filter((column) => column.width === undefined),
        ).toHaveLength(1);
      },
    );
  });
});

describe('measureColumnBudget', (): void => {
  it('derives the available width from the tier minimum and chrome', (): void => {
    expect(BPM_TIER_MIN_WIDTH).toEqual({
      compact: 360,
      medium: 680,
      regular: 1080,
      wide: 1440,
    });
    expect(
      measureColumnBudget(
        selectResponsiveColumns(COLUMNS, 'medium').visible,
        'medium',
        { actionsWidth: ACTIONS_WIDTH },
      ).available,
    ).toBe(680 - BPM_TABLE_CHROME_PX);
  });

  // Fixed widths plus the flexible minimum must fit the narrowest container of
  // each tier: regular 1080 - 32, medium 680 - 32, wide 1440 - 32. Compact is
  // sized by the phone pass (P2).
  it.each<BPMTier>(['medium', 'regular', 'wide'])(
    'fits the %s minimum width',
    (tier): void => {
      const budget = measureColumnBudget(
        selectResponsiveColumns(COLUMNS, tier).visible,
        tier,
        { actionsWidth: ACTIONS_WIDTH },
      );

      expect(budget.flexibleCount).toBe(1);
      expect(
        budget.fixedWidth + BPM_FLEXIBLE_COLUMN_MIN_PX,
      ).toBeLessThanOrEqual(budget.available);
      expect(budget.fits).toBe(true);
    },
  );

  it('flags a set that does not fit', (): void => {
    const budget = measureColumnBudget(COLUMNS.slice(), 'medium', {
      actionsWidth: ACTIONS_WIDTH,
    });

    expect(budget.fits).toBe(false);
  });

  it('counts the expand column', (): void => {
    const columns = selectResponsiveColumns(COLUMNS, 'medium').visible;
    const plain = measureColumnBudget(columns, 'medium');
    const expandable = measureColumnBudget(columns, 'medium', {
      expandable: true,
    });

    expect(expandable.fixedWidth - plain.fixedWidth).toBe(40);
  });
});

describe('BPM_MAX_COLUMN_PRIORITY', (): void => {
  it('hides priority 3 below wide and priority 2 below regular', (): void => {
    expect(BPM_MAX_COLUMN_PRIORITY).toEqual({
      compact: 1,
      medium: 1,
      regular: 2,
      wide: 3,
    });
  });
});
