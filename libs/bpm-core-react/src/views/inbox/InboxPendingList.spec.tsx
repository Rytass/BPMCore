/**
 * The search bar with the real Mezzanine controls. `DateRangePicker` keeps a
 * value of its own once one was picked, which a mock would only restate, so
 * only the table and the server are stood in for.
 */
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CalendarConfigProviderMoment } from '@mezzanine-ui/react/moment';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import { InboxPendingList } from './InboxPendingList';
import type { InboxViewPendingList } from './inbox-pending-list';
import { useInboxPendingList } from './use-inbox-pending-list';

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  // The calendar is drawn in a portal, which measures with it.
  ResizeObserver: class {
    observe(): void {
      return;
    }

    unobserve(): void {
      return;
    }

    disconnect(): void {
      return;
    }
  },
});

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  readInboxTaskPage: jest.fn(),
}));
jest.mock('../../lib/responsive', () => ({
  ...jest.requireActual<Record<string, unknown>>('../../lib/responsive'),
  BPMResponsiveTable: (): null => null,
}));

const readPage = jest.mocked(workflowApi.readInboxTaskPage);

const CONFIG: InboxViewPendingList = {
  columns: [{ key: 'caseTitle', kind: 'builtIn' }],
  searchFields: [
    { key: 'caseTitle', placeholder: '搜尋案件', type: 'TEXT' },
    { key: 'submittedAt', placeholder: '申請日期', type: 'DATE' },
  ],
};

const RANGE = { field: 'submittedAt', from: '2026-12-01', to: '2026-12-10' };

function Harness(): ReactElement {
  const state = useInboxPendingList('member-alice', CONFIG);

  return (
    <InboxPendingList
      actions={{ render: () => [], variant: 'base-secondary' }}
      config={CONFIG}
      containerWidth={2400}
      state={state}
    />
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(async (): Promise<void> => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 15, 12));
  readPage.mockReset();
  readPage.mockResolvedValue({
    hostColumnsUnavailable: false,
    initiatorNamesUnavailable: false,
    items: [],
    openCount: 0,
    totalCount: 0,
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async (): Promise<void> => {
    root.render(
      <CalendarConfigProviderMoment>
        <Harness />
      </CalendarConfigProviderMoment>,
    );
  });
});

afterEach((): void => {
  act((): void => root.unmount());
  container.remove();
  jest.useRealTimers();
});

function input(placeholder: string): HTMLInputElement {
  const element = container.querySelector<HTMLInputElement>(
    `input[placeholder="${placeholder}"]`,
  );

  if (!element) {
    throw new Error(`no input ${placeholder}`);
  }

  return element;
}

// By label: the placeholders change while the calendar is open.
const dateInput = (label: 'End date' | 'Start date'): HTMLInputElement => {
  const element = container.querySelector<HTMLInputElement>(
    `input[aria-label="${label}"]`,
  );

  if (!element) {
    throw new Error(`no input ${label}`);
  }

  return element;
};

const dates = (): readonly string[] => [
  dateInput('Start date').value,
  dateInput('End date').value,
];

const filtersSent = (): readonly unknown[] =>
  readPage.mock.calls.map(([request]) => request.filters);

async function wait(ms: number): Promise<void> {
  await act(async (): Promise<void> => {
    jest.advanceTimersByTime(ms);
  });
}

async function click(element: Element | null | undefined): Promise<void> {
  if (!(element instanceof HTMLElement)) {
    throw new Error('nothing to click');
  }

  await act(async (): Promise<void> => {
    // As a pointer does: pressing moves the focus before the click lands.
    if (element === document.body) {
      (document.activeElement as HTMLElement | null)?.blur();
    } else {
      element.focus();
    }

    element.click();
  });
  await wait(1000);
}

async function openCalendar(): Promise<void> {
  await act(async (): Promise<void> => {
    dateInput('Start date').blur();
    dateInput('Start date').focus();
  });
  await wait(1000);
}

async function pickRange(): Promise<void> {
  await openCalendar();

  for (const day of ['1', '10']) {
    await click(
      document.querySelector(
        `button[aria-label$="December ${day}, 2026"]:not([aria-label*="Outside"])`,
      ),
    );
  }
}

const clear = async (): Promise<void> =>
  click(
    [...container.querySelectorAll('button')].find(
      (button): boolean => button.textContent === '清除條件',
    ),
  );

describe('clearing the search', (): void => {
  it('empties the date range on screen', async (): Promise<void> => {
    await pickRange();
    expect(filtersSent().at(-1)).toEqual([RANGE]);
    expect(dates()).toEqual(['2026-12-01', '2026-12-10']);

    await clear();

    expect(filtersSent().at(-1)).toEqual([]);
    expect(dates()).toEqual(['', '']);
  });

  it('does not bring the range back when the calendar is opened and closed', async (): Promise<void> => {
    await pickRange();
    await clear();
    readPage.mockClear();

    await openCalendar();
    await click(document.body);

    expect(filtersSent()).toEqual([]);
    expect(dates()).toEqual(['', '']);
  });

  it('stays clear when pressed with the calendar open', async (): Promise<void> => {
    await pickRange();
    await openCalendar();
    readPage.mockClear();

    await clear();

    expect(filtersSent()).toEqual([[]]);
    expect(dates()).toEqual(['', '']);
  });

  it('takes a new range afterwards', async (): Promise<void> => {
    await pickRange();
    await clear();
    readPage.mockClear();

    await pickRange();

    expect(filtersSent()).toEqual([[RANGE]]);
  });

  it('sends nothing left over from an input method still composing', async (): Promise<void> => {
    const text = (): HTMLInputElement => input('搜尋案件');
    const compose = async (phase: string): Promise<void> => {
      await act(async (): Promise<void> => {
        text().dispatchEvent(new CompositionEvent(phase, { bubbles: true }));
      });
    };
    const write = async (value: string): Promise<void> => {
      await act(async (): Promise<void> => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )?.set?.call(text(), value);
        text().dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    readPage.mockClear();
    await compose('compositionstart');
    await write('ㄨ');
    await clear();
    await compose('compositionend');
    await wait(1000);

    expect(text().value).toBe('');
    expect(filtersSent()).toEqual([]);

    await write('EX');
    await wait(1000);

    expect(filtersSent()).toEqual([[{ contains: 'EX', field: 'caseTitle' }]]);
  });
});
