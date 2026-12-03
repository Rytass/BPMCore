import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactElement,
} from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { Button, Dropdown } from '@mezzanine-ui/react';
import { FilterIcon, MailIcon, PlusIcon, UserIcon } from '@mezzanine-ui/icons';

export type FlowInsertNodeType = 'exclusiveGateway' | 'serviceTask' | 'userTask';

/** What the edge 「＋」 calls: insert a node of this type on that edge. */
export type FlowEdgeInsertHandler = (
  edgeId: string,
  nodeType: FlowInsertNodeType,
) => void;

const FlowEdgeInsertContext = createContext<FlowEdgeInsertHandler | null>(null);

export const FlowEdgeInsertProvider = FlowEdgeInsertContext.Provider;

const INSERT_OPTIONS: readonly {
  readonly icon: typeof UserIcon;
  readonly id: FlowInsertNodeType;
  readonly name: string;
}[] = [
  { icon: UserIcon, id: 'userTask', name: '簽核關卡' },
  { icon: MailIcon, id: 'serviceTask', name: '知會' },
  { icon: FilterIcon, id: 'exclusiveGateway', name: '條件分流' },
];

const LABEL_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
  pointerEvents: 'all',
  position: 'absolute',
};

const CONDITION_TEXT_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-base)',
  border: '1px solid',
  borderRadius: 'var(--mzn-radius-base)',
  fontSize: 12,
  fontWeight: 600,
  padding: '2px 8px',
  whiteSpace: 'nowrap',
};

/**
 * The designer's edge: the line, the branch condition written on it, and a
 * 「＋」 at the midpoint that inserts a stage onto this edge.
 */
export function WorkflowEdgeLine({
  id,
  label,
  labelBgStyle,
  labelStyle,
  markerEnd,
  selected,
  sourcePosition,
  sourceX,
  sourceY,
  style,
  targetPosition,
  targetX,
  targetY,
}: EdgeProps): ReactElement {
  const onInsert = useContext(FlowEdgeInsertContext);
  const [path, labelX, labelY] = getSmoothStepPath({
    sourcePosition,
    sourceX,
    sourceY,
    targetPosition,
    targetX,
    targetY,
  });
  const tone = String(labelStyle?.fill ?? 'var(--mzn-color-text-neutral)');
  const border = String(labelBgStyle?.stroke ?? 'var(--mzn-color-border-neutral)');

  return (
    <>
      <BaseEdge id={id} markerEnd={markerEnd} path={path} style={style} />
      <EdgeLabelRenderer>
        <div
          className="nodrag nopan"
          style={{
            ...LABEL_ROW_STYLE,
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
          }}
        >
          {label ? (
            <span style={{ ...CONDITION_TEXT_STYLE, borderColor: border, color: tone }}>
              {label}
            </span>
          ) : null}
          {onInsert ? (
            <Dropdown
              onSelect={(option): void =>
                onInsert(id, option.id as FlowInsertNodeType)
              }
              options={INSERT_OPTIONS.map((option) => ({ ...option }))}
              placement="bottom"
            >
              <Button
                aria-label="在此插入關卡"
                icon={PlusIcon}
                iconType="icon-only"
                size="minor"
                variant={selected ? 'base-primary' : 'base-secondary'}
              >
                在此插入關卡
              </Button>
            </Dropdown>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
