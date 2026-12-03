import {
  buildTurnProgress,
  inferPlanStepTabLabel,
  readProgressTitle,
  type ProgressSourceStep,
} from './assistant-progress';

const change = (label: string, tabLabel: string): ProgressSourceStep => ({
  changed: true,
  label,
  ok: true,
  tabLabel,
});
const read: ProgressSourceStep = {
  changed: false,
  label: '讀取流程',
  ok: true,
  tabLabel: null,
};

describe('buildTurnProgress', (): void => {
  const plan = ['新增「代理人」', '加檢核', '加入條件分流', '新增主管簽核'];

  it('lists done, running and waiting steps against the plan', (): void => {
    const progress = buildTurnProgress({
      plan,
      runningLabel: '設定欄位驗證',
      steps: [read, change('新增欄位「代理人」', '申請表單')],
    });

    expect(progress.done).toBe(1);
    expect(progress.total).toBe(4);
    expect(progress.rows.map((row) => row.mark)).toEqual([
      'done',
      'run',
      'wait',
      'wait',
    ]);
    expect(readProgressTitle(progress, 'running')).toBe('執行中 · 1/4');
  });

  it('does not invent a total without a plan', (): void => {
    const progress = buildTurnProgress({
      plan: null,
      runningLabel: null,
      steps: [change('新增欄位「代理人」', '申請表單')],
    });

    expect(progress.total).toBeNull();
    expect(readProgressTitle(progress, 'running')).toBe('執行中 · 已完成 1 步');
    expect(readProgressTitle(progress, 'failed')).toBe('已完成 1 步');
  });

  it('marks the failed step and keeps the rest waiting', (): void => {
    const progress = buildTurnProgress({
      plan,
      runningLabel: null,
      steps: [
        change('新增欄位「代理人」', '申請表單'),
        change('代理人 ≠ 申請人', '申請表單'),
        {
          changed: false,
          label: '加入條件分流：忙碌',
          ok: false,
          tabLabel: null,
        },
      ],
    });

    expect(progress.rows.map((row) => row.mark)).toEqual([
      'done',
      'done',
      'fail',
      'wait',
    ]);
    expect(readProgressTitle(progress, 'failed')).toBe('完成 2/4');
  });

  it('grows the total when more steps ran than planned', (): void => {
    const progress = buildTurnProgress({
      plan: ['一'],
      runningLabel: null,
      steps: [change('a', '申請表單'), change('b', '申請表單')],
    });

    expect(progress.total).toBe(2);
  });
});

describe('inferPlanStepTabLabel', (): void => {
  it('guesses the tab from the wording', (): void => {
    expect(inferPlanStepTabLabel('新增「部門主管簽核」')).toBe('簽核流程');
    expect(inferPlanStepTabLabel('新增欄位「金額」')).toBe('申請表單');
    expect(inferPlanStepTabLabel('代理人設為唯讀')).toBe('欄位權限');
    expect(inferPlanStepTabLabel('隨便')).toBeNull();
  });
});
