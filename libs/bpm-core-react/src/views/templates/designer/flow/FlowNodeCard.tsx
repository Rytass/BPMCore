import type { CSSProperties, ReactElement } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Badge, Icon, Tag, Typography } from '@mezzanine-ui/react';
import { FilterIcon, MailIcon, UserIcon } from '@mezzanine-ui/icons';
import type { WorkflowNode } from '@rytass/bpm-core-shared/workflow';
import { readFlowNodeKindLabel } from './flow-node-model';
import { AI_CHANGED_STYLE, AiChangedTag } from '../../../ai-changed-mark';

export const WORKFLOW_INPUT_HANDLE_ID = 'input';
export const WORKFLOW_OUTPUT_HANDLE_ID = 'output';

export type FlowNodeData = Readonly<{
  /** Changed by the assistant's latest turn: outlined, with an AI tag. */
  aiChanged: boolean;
  /** The chips under the name: approver, deadline, field access. */
  chips: readonly string[];
  hasInput: boolean;
  hasOutput: boolean;
  /** How many open issues name this node. */
  issueCount: number;
  label: string;
  nodeKind: WorkflowNode['type'];
  /** The start event's 「<發起摘要> 可發起」 line. */
  eventSummary: string | null;
}>;

export type FlowNode = Node<FlowNodeData, WorkflowNode['type']>;

/** Card sizes by kind; auto layout and the initial viewport use them too. */
export function readFlowNodeDimensions(
  node: Pick<WorkflowNode, 'type'>,
): Readonly<{ height: number; width: number }> {
  switch (node.type) {
    case 'userTask':
      return { height: 96, width: 260 };
    case 'serviceTask':
      return { height: 84, width: 260 };
    case 'exclusiveGateway':
    case 'parallelGateway':
      return { height: 44, width: 220 };
    case 'startEvent':
      return { height: 40, width: 260 };
    case 'endEvent':
      return { height: 40, width: 140 };
  }
}

const CARD_BASE_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--mzn-spacing-gap-tight)',
  height: '100%',
  justifyContent: 'center',
  padding: 'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-base)',
  position: 'relative',
  width: '100%',
};

const PILL_BASE_STYLE: CSSProperties = {
  alignItems: 'center',
  borderRadius: 'var(--mzn-radius-full)',
  boxSizing: 'border-box',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
  height: '100%',
  justifyContent: 'center',
  position: 'relative',
  width: '100%',
};

const START_STYLE: CSSProperties = {
  ...PILL_BASE_STYLE,
  background: 'var(--mzn-color-background-success-ghost)',
  border: '1px solid var(--mzn-color-border-neutral)',
};

const END_STYLE: CSSProperties = {
  ...PILL_BASE_STYLE,
  background: 'var(--mzn-color-background-error-ghost)',
  border: '1px solid var(--mzn-color-border-error-subtle)',
};

const GATEWAY_STYLE: CSSProperties = {
  ...CARD_BASE_STYLE,
  alignItems: 'center',
  background: 'var(--mzn-color-background-warning-ghost)',
  border: '1px solid var(--mzn-color-border-warning-subtle)',
  flexDirection: 'row',
  justifyContent: 'center',
  padding: '0 var(--mzn-spacing-padding-horizontal-base)',
};

const NOTIFY_STYLE: CSSProperties = {
  ...CARD_BASE_STYLE,
  background: 'var(--mzn-color-background-brand-ghost)',
};

const SELECTED_STYLE: CSSProperties = {
  border: '2px solid var(--mzn-color-border-brand)',
  boxShadow: '0 4px 14px var(--mzn-color-shadow-brand, rgba(76, 95, 224, 0.22))',
};

/** Faint tint on a node an issue points at. */
const ISSUE_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-warning-faint)',
  border: '1px solid var(--mzn-color-border-warning)',
};

/** The assistant's latest changes on the canvas: a dashed brand outline. */
export const AI_CHANGED_NODE_STYLE: CSSProperties = AI_CHANGED_STYLE;

const KIND_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
};

// One row: the card has a fixed height (the layout reads it), so a second
// row of chips would push the title out. A long chip is cut at the edge.
const CHIP_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'nowrap',
  gap: 'var(--mzn-spacing-gap-tight)',
  minWidth: 0,
  overflow: 'hidden',
};

const CHIP_STYLE: CSSProperties = {
  display: 'flex',
  flexShrink: 1,
  minWidth: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
};

const ISSUE_BADGE_STYLE: CSSProperties = { marginInlineStart: 'auto' };

function readCardStyle(
  data: FlowNodeData,
  selected: boolean,
): CSSProperties {
  const base =
    data.nodeKind === 'startEvent'
      ? START_STYLE
      : data.nodeKind === 'endEvent'
        ? END_STYLE
        : data.nodeKind === 'exclusiveGateway' ||
            data.nodeKind === 'parallelGateway'
          ? GATEWAY_STYLE
          : data.nodeKind === 'serviceTask'
            ? NOTIFY_STYLE
            : CARD_BASE_STYLE;
  const withIssue =
    data.issueCount > 0 && data.nodeKind !== 'startEvent' && data.nodeKind !== 'endEvent'
      ? { ...base, ...ISSUE_STYLE }
      : base;
  const withSelection = selected ? { ...withIssue, ...SELECTED_STYLE } : withIssue;

  return data.aiChanged
    ? { ...withSelection, ...AI_CHANGED_NODE_STYLE }
    : withSelection;
}

function renderHandles(
  data: FlowNodeData,
): readonly ReactElement[] {
  return [
    ...(data.hasInput
      ? [
          <Handle
            id={WORKFLOW_INPUT_HANDLE_ID}
            key="target"
            position={Position.Top}
            type="target"
          />,
        ]
      : []),
    ...(data.hasOutput
      ? [
          <Handle
            id={WORKFLOW_OUTPUT_HANDLE_ID}
            key="source"
            position={Position.Bottom}
            type="source"
          />,
        ]
      : []),
  ];
}

function renderIssueBadge(count: number): ReactElement | null {
  return count > 0 ? (
    <span style={ISSUE_BADGE_STYLE}>
      <Badge size="sub" text={`${count} 待處理`} variant="text-warning" />
    </span>
  ) : null;
}

/** The canvas card of every node kind (簽核關卡、知會、條件分流、開始、結束). */
export function WorkflowNodeCard({
  data,
  selected,
}: NodeProps<FlowNode>): ReactElement {
  const style = readCardStyle(data, selected);
  const aiTag = data.aiChanged ? <AiChangedTag /> : null;

  if (data.nodeKind === 'startEvent' || data.nodeKind === 'endEvent') {
    return (
      <div style={style}>
        {aiTag}
        {renderHandles(data)}
        <Typography
          color={data.nodeKind === 'startEvent' ? 'text-success' : 'text-error'}
          variant="label-primary-highlight"
        >
          {data.label}
        </Typography>
        {data.eventSummary ? (
          <Typography
            color={data.nodeKind === 'startEvent' ? 'text-success' : 'text-error'}
            component="span"
            ellipsis
            title={data.eventSummary}
            variant="caption"
          >
            {data.eventSummary}
          </Typography>
        ) : null}
      </div>
    );
  }

  if (data.nodeKind === 'exclusiveGateway' || data.nodeKind === 'parallelGateway') {
    return (
      <div style={style}>
        {aiTag}
        {renderHandles(data)}
        <Icon icon={FilterIcon} size={14} />
        <Typography ellipsis title={data.label} variant="label-primary-highlight">
          {data.label}
        </Typography>
        {renderIssueBadge(data.issueCount)}
      </div>
    );
  }

  return (
    <div style={style}>
      {aiTag}
      {renderHandles(data)}
      <div style={KIND_ROW_STYLE}>
        <Icon
          icon={data.nodeKind === 'serviceTask' ? MailIcon : UserIcon}
          size={14}
        />
        <Typography color="text-neutral" variant="caption">
          {readFlowNodeKindLabel(data.nodeKind)}
        </Typography>
        {renderIssueBadge(data.issueCount)}
      </div>
      <Typography ellipsis title={data.label} variant="label-primary-highlight">
        {data.label}
      </Typography>
      <div style={CHIP_ROW_STYLE}>
        {data.chips.map((chip, index) => (
          <span key={`${chip}_${index}`} style={CHIP_STYLE} title={chip}>
            <Tag label={chip} readOnly size="minor" />
          </span>
        ))}
      </div>
    </div>
  );
}
