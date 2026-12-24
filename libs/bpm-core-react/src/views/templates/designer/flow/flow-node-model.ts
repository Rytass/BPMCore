import type {
  DecisionPolicy,
  SlaConfig,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import { readSlaDurationParts } from '@rytass/bpm-core-shared/workflow-graph';
import {
  type EnabledSlaTimeoutActions,
  isSlaTimeoutActionAvailable,
} from '../sla-timeout-options';

/** The label shown above a node's name on the canvas and in the panel. */
export function readFlowNodeKindLabel(type: WorkflowNode['type']): string {
  switch (type) {
    case 'userTask':
      return '簽核關卡';
    case 'serviceTask':
      return '知會';
    case 'exclusiveGateway':
      return '條件分流';
    case 'parallelGateway':
      return '並行處理';
    case 'startEvent':
      return '開始';
    case 'endEvent':
      return '結束';
  }
}

/** 「3 工作天」, 「2 日曆天」, 「8 小時」; `null` for an SLA the form cannot read. */
export function readSlaChipLabel(sla: SlaConfig | undefined): string | null {
  if (!sla) {
    return null;
  }

  const parts = readSlaDurationParts(sla.duration);

  if (!parts) {
    return null;
  }

  if (parts.unit === 'HOUR') {
    return `${parts.value} 小時`;
  }

  return `${parts.value} ${sla.calendar === 'BUSINESS_DAY' ? '工作天' : '日曆天'}`;
}

const TIMEOUT_ACTION_TEXT: Readonly<Record<SlaConfig['onTimeout'], string>> = {
  AUTO_APPROVE: '自動核准',
  ESCALATE: '升級給上層主管',
  REMIND: '提醒',
  TERMINATE_INSTANCE: '終止案件',
};

export function readDecisionPolicySentence(
  policy: DecisionPolicy | undefined,
): string {
  if (!policy || policy.type === 'SINGLE' || policy.type === 'PARALLEL_ANY') {
    return '一人同意即通過';
  }

  if (policy.type === 'PARALLEL_ALL') {
    return '全部同意才通過';
  }

  if (policy.type === 'SEQUENTIAL') {
    return '依序逐一簽核';
  }

  return `達到 ${policy.threshold}${
    policy.thresholdType === 'PERCENTAGE' ? '%' : ' 人'
  }同意即通過`;
}

/**
 * The one-sentence plain-language summary at the top of a node's panel, e.g.
 * 「由「申請人的直屬主管」簽核，一人同意即通過；可退回給申請人；3 工作天未處理會提醒。」
 * A timeout action the host does not run is written as what happens instead.
 */
export function readFlowNodeSentence(
  node: WorkflowNode,
  approverSummary: string | null,
  enabledSlaTimeoutActions: EnabledSlaTimeoutActions = null,
): string {
  if (node.type === 'startEvent') {
    return '誰可以發起、發起方式屬於整個模板的設定。';
  }

  if (node.type === 'endEvent') {
    return node.data.endState === 'REJECTED'
      ? '流程走到這裡就以「拒絕」結案。'
      : '流程走到這裡就結束。';
  }

  if (node.type === 'exclusiveGateway') {
    return '依各條路徑的條件決定往哪走，由上而下比對，第一條符合的路徑勝出。';
  }

  if (node.type === 'parallelGateway') {
    return '同時走所有後續路徑。';
  }

  if (node.type === 'serviceTask') {
    return node.data.action.type === 'SET_FORM_FIELD'
      ? '把運算結果寫入表單欄位，不需決策，流程直接往下。'
      : `通知${approverSummary ? `「${approverSummary}」` : '指定對象'}，不需決策，流程直接往下。`;
  }

  const behavior = node.data.returnBehavior;
  const returnPart = behavior.allowReturn
    ? `可退回給${
        behavior.allowedTargets === 'INITIATOR'
          ? '申請人'
          : behavior.allowedTargets === 'PREVIOUS'
            ? behavior.returnToLastApprovedStage === true
              ? '前面最近一位同意的關卡'
              : '上一關'
            : '申請人或前面關卡'
      }`
    : '不可退回';
  const slaChip = readSlaChipLabel(node.data.sla);
  const slaPart =
    node.data.sla && slaChip
      ? [
          isSlaTimeoutActionAvailable(
            node.data.sla.onTimeout,
            enabledSlaTimeoutActions,
          )
            ? `${slaChip}未處理會${TIMEOUT_ACTION_TEXT[node.data.sla.onTimeout]}`
            : `${slaChip}未處理只會提醒（系統端未開啟${TIMEOUT_ACTION_TEXT[node.data.sla.onTimeout]}）`,
        ]
      : [];

  return `${[
    `由「${approverSummary ?? '未指定'}」簽核，${readDecisionPolicySentence(node.data.decisionPolicy)}`,
    returnPart,
    ...slaPart,
  ].join('；')}。`;
}
