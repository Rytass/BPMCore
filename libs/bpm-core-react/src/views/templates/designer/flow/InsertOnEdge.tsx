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
import { CheckedOutlineIcon, FilterIcon, MailIcon, PlusIcon, UserIcon } from '@mezzanine-ui/icons';

export type FlowInsertNodeType =
  'endEvent' | 'exclusiveGateway' | 'serviceTask' | 'userTask';

/** What the edge 「＋」 calls: insert a node of this type on that edge. */
export type FlowEdgeInsertHandler = (
  edgeId: string,
  nodeType: FlowInsertNodeType,
) => void;

const FlowEdgeInsertContext = createContext<FlowEdgeInsertHandler | null>(null);

export const FlowEdgeInsertProvider = FlowEdgeInsertContext.Provider;

/** The stages 新增關卡 and the edge 「＋」 offer. */
export const FLOW_INSERT_OPTIONS: readonly {
  readonly icon: typeof UserIcon;
  readonly id: FlowInsertNodeType;
  readonly name: string;
}[] = [
  { icon: UserIcon, id: 'userTask', name: '簽核關卡' },
  { icon: MailIcon, id: 'serviceTask', name: '知會' },
  { icon: FilterIcon, id: 'exclusiveGateway', name: '條件分流' },
  { icon: CheckedOutlineIcon, id: 'endEvent', name: '結束' },
];

const PLUS_STYLE: CSSProperties = {
  pointerEvents: 'all',
  position: 'absolute',
};

/**
 * The designer's edge: the line, the branch condition written on it, and a
 * 「＋」 at the midpoint that inserts a stage onto this edge.
 */
export function WorkflowEdgeLine({
  id,
  label,
  labelBgBorderRadius,
  labelBgPadding,
  labelBgStyle,
  labelShowBg,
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
  // The condition text sits on the midpoint; with one present the 「＋」 moves
  // up the first straight (downward) run so the two never overlap.
  const plusX = label ? sourceX : labelX;
  const plusY = label ? sourceY + (targetY - sourceY) * 0.25 : labelY;

  return (
    <>
      <BaseEdge
        id={id}
        label={label}
        labelBgBorderRadius={labelBgBorderRadius}
        labelBgPadding={labelBgPadding}
        labelBgStyle={labelBgStyle}
        labelShowBg={labelShowBg}
        labelStyle={labelStyle}
        labelX={labelX}
        labelY={labelY}
        markerEnd={markerEnd}
        path={path}
        style={style}
      />
      {onInsert ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              ...PLUS_STYLE,
              transform: `translate(-50%, -50%) translate(${plusX}px, ${plusY}px)`,
            }}
          >
            <Dropdown
              onSelect={(option): void =>
                onInsert(id, option.id as FlowInsertNodeType)
              }
              options={FLOW_INSERT_OPTIONS.map((option) => ({ ...option }))}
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
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
