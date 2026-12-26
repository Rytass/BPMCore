import {
  Children,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Button,
  Checkbox,
  Dropdown,
  Icon,
  Input,
  Radio,
  RadioGroup,
  Select,
  Textarea,
  Typography,
} from '@mezzanine-ui/react';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EditIcon,
  PlusIcon,
} from '@mezzanine-ui/icons';
import type {
  FormDefinitionSchema,
  FormFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type {
  DecisionPolicy,
  WorkflowEdgeConditionOperator,
} from '@rytass/bpm-core-shared/workflow';
import {
  readConditionOperatorOptionsForField,
  readConditionValueOptions,
  readNextConditionOperator,
  convertConditionValue,
  readConditionValueList,
  shouldConditionOperatorUseValue,
  writeConditionValueList,
  type ConditionValueOption,
} from '@rytass/bpm-core-shared/workflow-graph';
import type { OrgUnitRecord } from '@rytass/bpm-core-client/organization';
import {
  PICKER_MENU_MAX_HEIGHT,
  readOrgUnitOption,
  type OrgUnitOption,
} from '../../../../components/admin-picker-options';
import type { ApproverSourceOption } from './approver-source-groups';
import { InfoTip } from '../InfoTip';
import {
  APPROVER_SOURCE_TOOLTIPS,
  readApproverSourceGroups,
} from './approver-source-groups';
import {
  composeSimpleEntryCondition,
  parseSimpleEntryCondition,
  readSimpleConditionFields,
} from './entry-condition-simple';

// InlineMessage is a single nowrap line; the node summary is a sentence that
// must wrap inside the 400px inspector.
const SUMMARY_STYLE: CSSProperties = {
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 'var(--mzn-radius-base)',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-comfort)',
};
const STACK_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--mzn-spacing-gap-base)',
  minWidth: 0,
};

const TIGHT_STACK_STYLE: CSSProperties = {
  ...STACK_STYLE,
  gap: 'var(--mzn-spacing-gap-tight)',
};

// A segment keeps its own width: stretched across the column, its options
// spread apart while the selected pill stays content-sized.
const SEGMENT_STYLE: CSSProperties = { alignSelf: 'flex-start' };

const LABEL_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'inline-flex',
  gap: 'var(--mzn-spacing-gap-tight)',
  whiteSpace: 'nowrap',
};

const ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
};

const CARD_STYLE: CSSProperties = {
  ...STACK_STYLE,
  background: 'var(--mzn-color-background-neutral-faint)',
  borderRadius: 'var(--mzn-radius-base)',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-base)',
};

const LIST_STYLE: CSSProperties = {
  border: '1px solid var(--mzn-color-border-neutral)',
  borderRadius: 'var(--mzn-radius-base)',
};

const LIST_ROW_STYLE: CSSProperties = {
  ...ROW_STYLE,
  borderBottom: '1px solid var(--mzn-color-border-neutral-faint)',
  gap: 'var(--mzn-spacing-gap-base)',
  padding:
    'var(--mzn-spacing-padding-vertical-base) var(--mzn-spacing-padding-horizontal-base)',
};

const GROW_STYLE: CSSProperties = { flex: 1, minWidth: 0 };

const TITLE_ROW_STYLE: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  gap: 'var(--mzn-spacing-gap-tight)',
};

// The label keeps one line; a long value is cut and read in its edit modal.
const NO_WRAP_STYLE: CSSProperties = { flex: 'none', whiteSpace: 'nowrap' };

const TRUNCATE_STYLE: CSSProperties = {
  ...GROW_STYLE,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

/** A tinted panel that holds one source's settings under the source list. */
export function InspectorDetailCard({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement | null {
  // A source with nothing to set would leave an empty frame.
  return Children.toArray(children).length > 0 ? (
    <div style={CARD_STYLE}>{children}</div>
  ) : null;
}

export function InspectorSectionTitle({
  children,
  info,
}: {
  readonly children: ReactNode;
  /** Read on demand from an info icon, so the title stays one line. */
  readonly info?: string;
}): ReactElement {
  const title = (
    <Typography component="h3" variant="label-primary-highlight">
      {children}
    </Typography>
  );

  return info === undefined ? (
    title
  ) : (
    <div style={TITLE_ROW_STYLE}>
      {title}
      <InfoTip text={info} />
    </div>
  );
}

export function NodeInspectorHeader({
  accessLink,
  kindLabel,
  name,
  onDelete,
  onDuplicate,
  onRename,
  summary,
}: {
  readonly accessLink?: Readonly<{ onOpen: () => void; text: string }>;
  readonly kindLabel: string;
  readonly name: string;
  readonly onDelete?: () => void;
  readonly onDuplicate?: () => void;
  readonly onRename: (name: string) => void;
  readonly summary: string;
}): ReactElement {
  return (
    <div style={STACK_STYLE}>
      <div style={ROW_STYLE}>
        <Typography color="text-neutral" variant="caption">
          {kindLabel}
        </Typography>
        <span style={GROW_STYLE} />
        {onDuplicate ? (
          <Button onClick={onDuplicate} size="sub" variant="base-text-link">
            複製
          </Button>
        ) : null}
        {onDelete ? (
          <Button onClick={onDelete} size="sub" variant="destructive-text-link">
            刪除
          </Button>
        ) : null}
      </div>
      <Input
        aria-label="關卡名稱"
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onRename(event.target.value)
        }
        value={name}
        variant="base"
      />
      <div style={SUMMARY_STYLE}>
        <Typography color="text-neutral-solid" variant="body">
          {summary}
        </Typography>
      </div>
      {accessLink ? (
        <div style={ROW_STYLE}>
          <Typography color="text-neutral" variant="body">
            {accessLink.text}
          </Typography>
          <span style={GROW_STYLE} />
          <Button
            onClick={accessLink.onOpen}
            size="sub"
            variant="base-text-link"
          >
            在欄位權限調整 →
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function RadioLabel({
  name,
  tip,
}: {
  readonly name: string;
  readonly tip?: string;
}): ReactElement {
  return (
    <span style={LABEL_STYLE}>
      {name}
      {tip ? <InfoTip text={tip} /> : null}
    </span>
  );
}

/**
 * The 簽核人／知會對象 source list: a segment control picks one of the three
 * groups, the radios under it list that group's sources one per line.
 */
export function ApproverSourcePicker({
  disabledHint,
  onPick,
  options,
  selectedId,
}: {
  readonly disabledHint?: string | null;
  readonly onPick: (id: string) => void;
  readonly options: readonly ApproverSourceOption[];
  readonly selectedId: string;
}): ReactElement {
  const groups = readApproverSourceGroups(options);
  const [browsed, setBrowsed] = useState<{
    readonly forSelectedId: string;
    readonly groupId: string;
  } | null>(null);
  const selectedGroupId = groups.find((group) =>
    group.options.some((option) => option.id === selectedId),
  )?.id;
  // A group the author browsed to holds only until the selection changes.
  const activeGroupId =
    browsed && browsed.forSelectedId === selectedId
      ? browsed.groupId
      : (selectedGroupId ?? groups[0]?.id);
  const activeGroup = groups.find((group) => group.id === activeGroupId);

  return (
    <div style={TIGHT_STACK_STYLE}>
      <RadioGroup
        aria-label="簽核人來源分類"
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setBrowsed({
            forSelectedId: selectedId,
            groupId: event.target.value,
          })
        }
        options={groups.map((group) => ({ id: group.id, name: group.label }))}
        size="sub"
        style={SEGMENT_STYLE}
        type="segment"
        value={activeGroupId}
      />
      <RadioGroup
        aria-label="簽核人來源"
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onPick(event.target.value)
        }
        orientation="vertical"
        value={selectedId}
      >
        {(activeGroup?.options ?? []).map((option) => (
          <Radio key={option.id} value={option.id}>
            <RadioLabel
              name={option.name}
              tip={APPROVER_SOURCE_TOOLTIPS[option.id]}
            />
          </Radio>
        ))}
      </RadioGroup>
      {disabledHint ? (
        <Typography color="text-neutral" variant="caption">
          {disabledHint}
        </Typography>
      ) : null}
    </div>
  );
}

const DECISION_RADIOS: readonly {
  readonly id: string;
  readonly name: string;
  readonly policy: DecisionPolicy['type'];
  readonly tip?: string;
}[] = [
  { id: 'ANY', name: '任一人同意', policy: 'SINGLE' },
  { id: 'PARALLEL_ALL', name: '全部同意', policy: 'PARALLEL_ALL' },
  { id: 'SEQUENTIAL', name: '依序簽核', policy: 'SEQUENTIAL' },
  {
    id: 'QUORUM',
    name: '達到門檻',
    policy: 'QUORUM',
    tip: '同意的人數或比例達到門檻即通過',
  },
];

export function readDecisionRadioId(type: DecisionPolicy['type']): string {
  return type === 'SINGLE' || type === 'PARALLEL_ANY' ? 'ANY' : type;
}

/** The 通過方式 radios; `onPick` gets the policy type to switch to. */
export function DecisionPolicyRadios({
  allowedTypes,
  onPick,
  policyType,
}: {
  /** `null`: every way is offered. */
  readonly allowedTypes: readonly DecisionPolicy['type'][] | null;
  readonly onPick: (type: DecisionPolicy['type']) => void;
  readonly policyType: DecisionPolicy['type'];
}): ReactElement {
  return (
    <RadioGroup
      aria-label="通過方式"
      orientation="vertical"
      onChange={(event: ChangeEvent<HTMLInputElement>): void => {
        const picked = DECISION_RADIOS.find(
          (radio) => radio.id === event.target.value,
        );

        if (picked) {
          onPick(picked.policy);
        }
      }}
      value={readDecisionRadioId(policyType)}
    >
      {DECISION_RADIOS.map((radio) => (
        <Radio
          disabled={
            allowedTypes !== null && !allowedTypes.includes(radio.policy)
          }
          key={radio.id}
          value={radio.id}
        >
          <RadioLabel name={radio.name} tip={radio.tip} />
        </Radio>
      ))}
    </RadioGroup>
  );
}

export type ExceptionRow = Readonly<{
  /** `null`: this source has no such setting; shown without an edit button. */
  onEdit: (() => void) | null;
  title: string;
  value: string;
  warn?: boolean;
}>;

/** 例外處理: a summary row per exception, each with an edit button. */
export function ExceptionSummaryList({
  rows,
}: {
  readonly rows: readonly ExceptionRow[];
}): ReactElement {
  return (
    <div style={TIGHT_STACK_STYLE}>
      <InspectorSectionTitle>例外處理</InspectorSectionTitle>
      <div style={LIST_STYLE}>
        {rows.map((row) => (
          <div key={row.title} style={LIST_ROW_STYLE}>
            <Typography
              color="text-neutral"
              style={NO_WRAP_STYLE}
              variant="body"
            >
              {row.title}
            </Typography>
            <Typography
              color={row.warn ? 'text-warning' : 'text-neutral'}
              style={TRUNCATE_STYLE}
              variant="label-primary-highlight"
            >
              {row.value}
            </Typography>
            {row.onEdit ? (
              <Button
                aria-label={`編輯：${row.title}`}
                icon={EditIcon}
                iconType="icon-only"
                onClick={row.onEdit}
                size="sub"
                variant="base-text-link"
              >
                編輯
              </Button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export type GatewayRoute = Readonly<{
  condition: string;
  edgeId: string;
  isDefault: boolean;
  targetName: string;
}>;

/** 條件分流 routes, top to bottom; the first match wins. */
export function GatewayRouteList({
  addTargets,
  onAddTarget,
  onEdit,
  onMove,
  routes,
}: {
  /** The nodes a new route can lead to. */
  readonly addTargets: readonly Readonly<{ id: string; name: string }>[];
  readonly onAddTarget: (targetId: string) => void;
  readonly onEdit: (edgeId: string) => void;
  /** `null` when the stored order cannot be changed from here. */
  readonly onMove: ((edgeId: string, direction: -1 | 1) => void) | null;
  readonly routes: readonly GatewayRoute[];
}): ReactElement {
  return (
    <div style={STACK_STYLE}>
      <Typography color="text-neutral" variant="body">
        由上而下比對，第一條符合的路徑勝出。
      </Typography>
      {routes.length > 0 ? (
        <div style={LIST_STYLE}>
          {routes.map((route, index) => (
            <div key={route.edgeId} style={LIST_ROW_STYLE}>
              <Typography style={GROW_STYLE} variant="label-primary-highlight">
                {route.condition}
              </Typography>
              <Typography color="text-neutral" variant="body">
                → {route.targetName}
              </Typography>
              {route.isDefault ? (
                <Typography color="text-neutral" variant="caption">
                  預設
                </Typography>
              ) : null}
              {onMove ? (
                <>
                  <Button
                    aria-label="上移"
                    disabled={index === 0}
                    icon={ChevronUpIcon}
                    iconType="icon-only"
                    onClick={(): void => onMove(route.edgeId, -1)}
                    size="sub"
                    variant="base-text-link"
                  >
                    上移
                  </Button>
                  <Button
                    aria-label="下移"
                    disabled={index === routes.length - 1}
                    icon={ChevronDownIcon}
                    iconType="icon-only"
                    onClick={(): void => onMove(route.edgeId, 1)}
                    size="sub"
                    variant="base-text-link"
                  >
                    下移
                  </Button>
                </>
              ) : null}
              <Button
                onClick={(): void => onEdit(route.edgeId)}
                size="sub"
                variant="base-text-link"
              >
                編輯
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <Typography color="text-neutral" variant="body">
          還沒有路徑。
        </Typography>
      )}
      <div>
        <Dropdown
          emptyText="沒有可以連到的關卡"
          onSelect={(option): void => onAddTarget(option.id)}
          options={addTargets.map((target) => ({ ...target }))}
          placement="bottom-start"
        >
          <Button
            icon={PlusIcon}
            iconType="leading"
            size="sub"
            variant="base-secondary"
          >
            新增路徑
          </Button>
        </Dropdown>
      </div>
    </div>
  );
}

/**
 * The options of a 「包含任一個」 condition. A field whose options come from a
 * data source has none to list here, so its values are typed one per line.
 */
export function ConditionAnyValuePicker({
  onChange,
  options,
  value,
}: {
  readonly onChange: (value: string) => void;
  readonly options: readonly ConditionValueOption[];
  /** `conditionValue`, a list as `writeConditionValueList` stores it. */
  readonly value: string;
}): ReactElement {
  const values = readConditionValueList(value);
  // Kept as typed: a trailing line break is not a value yet.
  const [text, setText] = useState<string>(values.join('\n'));

  if (options.length > 0) {
    return (
      <Select
        clearable={false}
        mode="multiple"
        onChange={(picked): void =>
          onChange(writeConditionValueList(picked.map((option) => option.id)))
        }
        options={options.map((option) => ({ ...option }))}
        overflowStrategy="wrap"
        placeholder="選擇條件值（可複選）"
        value={values.map((id) => ({
          id,
          name:
            options.find((option) => option.id === id)?.name ??
            `${id}（已不存在）`,
        }))}
      />
    );
  }

  return (
    <Textarea
      onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
        setText(event.target.value);
        onChange(readTypedConditionValues(event.target.value));
      }}
      placeholder="輸入要比對的值，一行一個"
      // The value also changes from outside (undo, the assistant).
      value={
        readTypedConditionValues(text) === writeConditionValueList(values)
          ? text
          : values.join('\n')
      }
    />
  );
}

function readTypedConditionValues(text: string): string {
  return writeConditionValueList(
    text.split('\n').filter((line) => line.trim() !== ''),
  );
}

/**
 * The org units a condition on a 組織選擇 field compares with. The stored value
 * is the unit's id, so a rename changes nothing; a unit the directory no longer
 * lists stays picked, marked, until the author takes it out.
 */
export function ConditionOrgUnitPicker({
  multiple,
  onChange,
  orgUnits,
  value,
}: {
  /** 「屬於任一個」: `value` is a list as `writeConditionValueList` stores it. */
  readonly multiple: boolean;
  readonly onChange: (value: string) => void;
  /** Live units only; empty while the directory has not loaded. */
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly value: string;
}): ReactElement {
  const values = multiple
    ? readConditionValueList(value)
    : value
      ? [value]
      : [];
  const options = orgUnits.map(readOrgUnitOption);
  const isMissing = (id: string): boolean =>
    orgUnits.length > 0 && !orgUnits.some((unit) => unit.id === id);
  const picked = values.map(
    (id): OrgUnitOption =>
      options.find((option) => option.id === id) ?? {
        id,
        name: isMissing(id) ? `${id}（已停用或不存在）` : id,
      },
  );

  return (
    <div style={{ ...TIGHT_STACK_STYLE, flex: 1, minWidth: 200 }}>
      {multiple ? (
        <Select
          clearable={false}
          flip
          fullWidth
          // Not one Select that changes mode: its input would turn uncontrolled.
          key="multiple"
          menuMaxHeight={PICKER_MENU_MAX_HEIGHT}
          mode="multiple"
          onChange={(next): void =>
            onChange(writeConditionValueList(next.map((option) => option.id)))
          }
          options={options}
          overflowStrategy="wrap"
          placeholder="選擇組織（可複選）"
          value={picked}
        />
      ) : (
        <Select
          clearable={false}
          flip
          fullWidth
          key="single"
          menuMaxHeight={PICKER_MENU_MAX_HEIGHT}
          onChange={(option): void => onChange(option?.id ?? '')}
          options={options}
          placeholder="選擇組織"
          value={picked[0] ?? null}
        />
      )}
      {values.some(isMissing) ? (
        <Typography color="text-warning" variant="caption">
          選到的組織有的已停用或不存在，填單時已選不到，請改選或移除。
        </Typography>
      ) : null}
    </div>
  );
}

type ConditionDraft = Readonly<{
  fieldKey: string;
  operator: WorkflowEdgeConditionOperator | null;
  value: string;
}>;

function readInitialDraft(
  schema: FormDefinitionSchema | null,
  expression: string,
): ConditionDraft {
  const parsed = parseSimpleEntryCondition(schema, expression);

  return parsed ? { ...parsed } : { fieldKey: '', operator: null, value: '' };
}

/**
 * 進入條件: the 「當 [欄位][運算子][值]」 row while the stored condition reads
 * as one, else the expression editor. 「改用運算式」 switches by hand; a
 * condition the row cannot show opens as an expression and stays one.
 */
export function EntryConditionEditor({
  expression,
  formSchema,
  onChange,
  orgUnits,
  renderExpressionField,
}: {
  readonly expression: string;
  readonly formSchema: FormDefinitionSchema | null;
  readonly onChange: (expression: string) => void;
  readonly orgUnits: readonly OrgUnitRecord[];
  readonly renderExpressionField: () => ReactElement;
}): ReactElement {
  const fields = readSimpleConditionFields(formSchema);
  const canBeSimple =
    fields.length > 0 &&
    (expression.trim() === '' ||
      parseSimpleEntryCondition(formSchema, expression) !== null);
  const [forcedExpression, setForcedExpression] = useState<boolean>(false);
  const [draft, setDraft] = useState<ConditionDraft>(
    readInitialDraft(formSchema, expression),
  );
  const asExpression = forcedExpression || !canBeSimple;
  const field: FormFieldDefinition | null =
    fields.find((candidate) => candidate.fieldKey === draft.fieldKey) ?? null;
  const operatorOptions = readConditionOperatorOptionsForField(field);
  const valueOptions = readConditionValueOptions(field);
  const needsValue =
    draft.operator !== null && shouldConditionOperatorUseValue(draft.operator);

  function commit(next: ConditionDraft): void {
    setDraft(next);

    if (next.fieldKey === '') {
      onChange('');

      return;
    }

    const composed = composeSimpleEntryCondition(formSchema, {
      fieldKey: next.fieldKey,
      operator: next.operator ?? undefined,
      value: next.value,
    });

    if (composed !== undefined) {
      onChange(composed);
    }
  }

  if (asExpression) {
    return (
      <div style={TIGHT_STACK_STYLE}>
        {renderExpressionField()}
        {canBeSimple ? (
          <div>
            <Button
              onClick={(): void => {
                setDraft(readInitialDraft(formSchema, expression));
                setForcedExpression(false);
              }}
              size="sub"
              variant="base-text-link"
            >
              改用簡易條件
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div style={TIGHT_STACK_STYLE}>
      <div
        style={{
          ...CARD_STYLE,
          alignItems: 'center',
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}
      >
        <Typography variant="body">當</Typography>
        <Select
          clearable
          onChange={(option): void => {
            const nextField =
              fields.find((candidate) => candidate.fieldKey === option?.id) ??
              null;

            commit({
              fieldKey: option?.id ?? '',
              operator: readNextConditionOperator(nextField, null) ?? null,
              value: '',
            });
          }}
          options={fields.map((candidate) => ({
            id: candidate.fieldKey,
            name: candidate.label,
          }))}
          placeholder="選擇欄位"
          value={field ? { id: field.fieldKey, name: field.label } : undefined}
        />
        {field ? (
          <Select
            clearable={false}
            onChange={(option): void => {
              const operator =
                operatorOptions.find(
                  (candidate) => candidate.id === option?.id,
                )?.id ?? draft.operator;

              commit({
                ...draft,
                operator,
                value:
                  operator === 'CONTAINS_ANY' ||
                  draft.operator === 'CONTAINS_ANY'
                    ? (convertConditionValue(
                        draft.value,
                        draft.operator,
                        operator,
                      ) ?? '')
                    : '',
              });
            }}
            options={operatorOptions.map((candidate) => ({ ...candidate }))}
            value={
              operatorOptions.find(
                (candidate) => candidate.id === draft.operator,
              ) ?? undefined
            }
          />
        ) : null}
        {field && needsValue ? (
          field.type === 'org_unit' ? (
            <ConditionOrgUnitPicker
              multiple={draft.operator === 'CONTAINS_ANY'}
              onChange={(value): void => commit({ ...draft, value })}
              orgUnits={orgUnits}
              value={draft.value}
            />
          ) : draft.operator === 'CONTAINS_ANY' ? (
            <ConditionAnyValuePicker
              key={field.fieldKey}
              onChange={(value): void => commit({ ...draft, value })}
              options={valueOptions}
              value={draft.value}
            />
          ) : valueOptions.length > 0 ? (
            <Select
              clearable={false}
              onChange={(option): void =>
                commit({ ...draft, value: option?.id ?? '' })
              }
              options={valueOptions.map((candidate) => ({ ...candidate }))}
              placeholder="選擇值"
              value={
                valueOptions.find(
                  (candidate) => candidate.id === draft.value,
                ) ?? undefined
              }
            />
          ) : (
            <Input
              aria-label="條件值"
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                commit({ ...draft, value: event.target.value })
              }
              value={draft.value}
              variant="base"
            />
          )
        ) : null}
      </div>
      {(draft.operator === 'CONTAINS_ANY' ||
        (field?.type === 'org_unit' && needsValue)) &&
      readConditionValueList(draft.value).length === 0 ? (
        <Typography color="text-warning" variant="caption">
          至少要有一個值；填好之前，這個條件的修改不會存下來。
        </Typography>
      ) : null}
      <div>
        <Button
          onClick={(): void => setForcedExpression(true)}
          size="sub"
          variant="base-text-link"
        >
          改用運算式（附函式說明與試算）
        </Button>
      </div>
    </div>
  );
}

/** A labelled Checkbox row for the 簽核人可以… list. */
export function CapabilityCheckbox({
  checked,
  label,
  name,
  onChange,
  tip,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly name: string;
  readonly onChange: (checked: boolean) => void;
  /** Explanation shown in a tooltip beside the label. */
  readonly tip?: string;
}): ReactElement {
  const checkbox = (
    <Checkbox
      checked={checked}
      inputProps={{ id: name, name }}
      label={label}
      onChange={(event: ChangeEvent<HTMLInputElement>): void =>
        onChange(event.target.checked)
      }
    />
  );

  return tip ? (
    <span style={LABEL_STYLE}>
      {checkbox}
      <InfoTip text={tip} />
    </span>
  ) : (
    checkbox
  );
}

/** Marks an icon-led hint line (used by the start node panel). */
export function InspectorHintRow({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div style={ROW_STYLE}>
      <Icon icon={EditIcon} size={14} />
      {children}
    </div>
  );
}
