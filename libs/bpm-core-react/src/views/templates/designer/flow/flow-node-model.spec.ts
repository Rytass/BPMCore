import type { WorkflowNode } from '@rytass/bpm-core-shared/workflow';
import {
  readFlowNodeKindLabel,
  readFlowNodeSentence,
  readSlaChipLabel,
} from './flow-node-model';

const USER_TASK = {
  data: {
    allowAddSigner: false,
    allowReject: true,
    allowTransfer: true,
    approverResolver: { levelsUp: 1, type: 'ORG_MANAGER' },
    decisionPolicy: { type: 'SINGLE' },
    label: '主管簽核',
    returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
    sla: { calendar: 'BUSINESS_DAY', duration: 'P3D', onTimeout: 'REMIND' },
  },
  id: 'u1',
  position: { x: 0, y: 0 },
  type: 'userTask',
} as unknown as WorkflowNode;

describe('flow node model', () => {
  it('names the node kinds the design uses', () => {
    expect(readFlowNodeKindLabel('userTask')).toBe('簽核關卡');
    expect(readFlowNodeKindLabel('serviceTask')).toBe('知會');
  });

  it('labels an SLA by unit and calendar', () => {
    expect(readSlaChipLabel(undefined)).toBeNull();
    expect(
      readSlaChipLabel({ calendar: 'BUSINESS_DAY', duration: 'P3D', onTimeout: 'REMIND' }),
    ).toBe('3 工作天');
    expect(readSlaChipLabel({ duration: 'P2D', onTimeout: 'REMIND' })).toBe(
      '2 日曆天',
    );
    expect(readSlaChipLabel({ duration: 'PT8H', onTimeout: 'REMIND' })).toBe(
      '8 小時',
    );
  });

  it('summarises a user task in one sentence', () => {
    expect(readFlowNodeSentence(USER_TASK, '申請人的直屬主管')).toBe(
      '由「申請人的直屬主管」簽核，一人同意即通過；可退回給申請人；3 工作天未處理會提醒。',
    );
  });

  it('summarises a user task that returns to the last approved stage as the stage that last approved', () => {
    const node = {
      ...USER_TASK,
      data: {
        ...(USER_TASK as { data: object }).data,
        returnBehavior: {
          allowReturn: true,
          allowedTargets: 'PREVIOUS',
          returnToLastApprovedStage: true,
        },
      },
    } as unknown as WorkflowNode;

    expect(readFlowNodeSentence(node, '申請人的直屬主管')).toBe(
      '由「申請人的直屬主管」簽核，一人同意即通過；可退回給前面最近一位同意的關卡；3 工作天未處理會提醒。',
    );
  });

  it('still says the previous stage for a PREVIOUS return without the flag', () => {
    const node = {
      ...USER_TASK,
      data: {
        ...(USER_TASK as { data: object }).data,
        returnBehavior: { allowReturn: true, allowedTargets: 'PREVIOUS' },
      },
    } as unknown as WorkflowNode;

    expect(readFlowNodeSentence(node, '申請人的直屬主管')).toBe(
      '由「申請人的直屬主管」簽核，一人同意即通過；可退回給上一關；3 工作天未處理會提醒。',
    );
  });

  it('marks a timeout action the API reports as off without denying it', () => {
    const node = {
      ...USER_TASK,
      data: {
        ...(USER_TASK as { data: object }).data,
        sla: { duration: 'P2D', onTimeout: 'TERMINATE_INSTANCE' },
      },
    } as unknown as WorkflowNode;

    expect(readFlowNodeSentence(node, null, ['REMIND'])).toContain(
      '2 日曆天未處理會終止案件（此 API 未開啟，以執行逾期掃描的程序為準）',
    );
    expect(readFlowNodeSentence(node, null)).toContain(
      '2 日曆天未處理會終止案件。',
    );
  });
});
