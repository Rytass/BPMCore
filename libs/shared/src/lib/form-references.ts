import { FormDefinitionSchema, FormFieldDefinition } from './form';
import {
  readFormFieldPathTopLevelKey,
  readNodeFieldAccess,
} from './field-access';
import {
  ApproverResolver,
  ExcludeFormMembersConfig,
  FieldAccessEntry,
  OrgManagerChainStart,
  ServiceAction,
  WorkflowDefinition,
  WorkflowNode,
} from './workflow';

/**
 * Where a form field is referenced, so the template assistant (and the form
 * designer) can refuse to delete a field that something still depends on.
 *
 * Reads only: nothing here changes a definition. The scan follows the places
 * a workflow addresses a form value — edge conditions, entry conditions,
 * approver resolvers, service actions, per-node field access — plus the other
 * fields of the form itself (conditions and data-source bindings).
 */
export type FormFieldReferenceKind =
  | 'APPROVER_RESOLVER'
  | 'DATA_SOURCE_BINDING'
  | 'EDGE_CONDITION'
  | 'FIELD_ACCESS'
  | 'FIELD_CONDITION'
  | 'NODE_ENTRY_CONDITION'
  | 'SERVICE_ACTION';

export interface FormFieldReference {
  readonly kind: FormFieldReferenceKind;
  /** Traditional Chinese sentence naming the place, ready to show a user. */
  readonly description: string;
  /** The workflow edge, when the reference is on one. */
  readonly edgeId?: string;
  /** The other form field, when the reference is on one. */
  readonly fieldKey?: string;
  /** The workflow node, when the reference is on one. */
  readonly nodeId?: string;
}

/**
 * Field access entries the workflow definition does not hold yet (for example
 * an unsaved matrix edit), keyed by the node they belong to. They are read in
 * addition to what the definition's own user tasks carry.
 */
export interface FormFieldAccessSource {
  readonly entries: readonly FieldAccessEntry[];
  readonly nodeId: string;
}

export interface ReadFormFieldReferencesOptions {
  readonly fieldAccess?: readonly FormFieldAccessSource[];
  /** The form's own schema; enables the "other fields" references. */
  readonly schema?: FormDefinitionSchema | null;
  readonly workflowDefinition: WorkflowDefinition | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/**
 * Whether a CEL or condition expression reads `form.<key>` / `form["key"]`
 * (or the `formData` spelling). A longer key sharing the prefix does not count.
 */
export function expressionReferencesFormField(
  expression: string | undefined | null,
  fieldKey: string,
): boolean {
  if (!expression) {
    return false;
  }

  const key = escapeRegExp(fieldKey);
  const pattern = new RegExp(
    `(?<![A-Za-z0-9_$.])(?:form|formData)(?:\\.${key}(?![A-Za-z0-9_])|\\[\\s*(["'])${key}\\1\\s*\\])`,
    'u',
  );

  return pattern.test(expression);
}

function readNodeLabel(node: WorkflowNode): string {
  return node.data.label || node.id;
}

function readStartFromDetails(
  startFrom: OrgManagerChainStart | undefined,
  fieldKey: string,
): readonly string[] {
  return startFrom?.type === 'FORM_MEMBER' &&
    readFormFieldPathTopLevelKey(startFrom.formPath) === fieldKey
    ? ['主管鏈起點取自這個欄位']
    : [];
}

function readResolverDetails(
  resolver: ApproverResolver | undefined,
  fieldKey: string,
): readonly string[] {
  if (!resolver) {
    return [];
  }

  switch (resolver.type) {
    case 'DYNAMIC_FORM':
    case 'FORM_MEMBER_MANAGER':
    case 'FORM_ORG_UNIT_MANAGER':
      return typeof resolver.formPath === 'string' &&
        readFormFieldPathTopLevelKey(resolver.formPath) === fieldKey
        ? [`簽核人取自這個欄位（${resolver.type}）`]
        : [];
    case 'EXPRESSION':
      return expressionReferencesFormField(resolver.expression, fieldKey)
        ? ['簽核人運算式引用了這個欄位']
        : [];
    case 'ORG_MANAGER_CHAIN':
      return readStartFromDetails(resolver.startFrom, fieldKey);
    default:
      return [];
  }
}

// Read defensively: a draft that was never linted can carry anything here.
function readExcludeFormMembersDetails(
  config: ExcludeFormMembersConfig | undefined,
  fieldKey: string,
): readonly string[] {
  const rawFormPaths: unknown = config?.formPaths;

  return Array.isArray(rawFormPaths) &&
    rawFormPaths.some(
      (formPath) =>
        typeof formPath === 'string' &&
        readFormFieldPathTopLevelKey(formPath) === fieldKey,
    )
    ? ['不可簽核的人員取自這個欄位']
    : [];
}

function readServiceActionDetails(
  action: ServiceAction | undefined,
  fieldKey: string,
): readonly string[] {
  if (!action) {
    return [];
  }

  if (action.type === 'SET_FORM_FIELD') {
    return [
      ...(typeof action.fieldPath === 'string' &&
      readFormFieldPathTopLevelKey(action.fieldPath) === fieldKey
        ? ['SET_FORM_FIELD 會寫入這個欄位']
        : []),
      ...(expressionReferencesFormField(action.value, fieldKey)
        ? ['SET_FORM_FIELD 的值運算式引用了這個欄位']
        : []),
    ];
  }

  if (action.type === 'NOTIFY') {
    return [
      ...readResolverDetails(action.recipients, fieldKey).map(
        (detail) => `通知收件人：${detail}`,
      ),
      ...(action.webhooks ?? []).flatMap((target) =>
        target.bindings.flatMap((binding) =>
          (binding.from.kind === 'FIELD' &&
            binding.from.fieldKey === fieldKey) ||
          (binding.from.kind === 'EXPRESSION' &&
            expressionReferencesFormField(binding.from.expression, fieldKey))
            ? [`webhook 參數「${binding.parameter}」引用了這個欄位`]
            : [],
        ),
      ),
    ];
  }

  return [];
}

function readNodeReferences(
  node: WorkflowNode,
  fieldKey: string,
  extraAccess: readonly FieldAccessEntry[],
): readonly FormFieldReference[] {
  const label = readNodeLabel(node);
  const make = (
    kind: FormFieldReferenceKind,
    detail: string,
  ): FormFieldReference => ({
    description: `節點「${label}」：${detail}`,
    kind,
    nodeId: node.id,
  });

  if (node.type === 'userTask') {
    const entryCondition = node.data.entryCondition;
    const access = [...readNodeFieldAccess(node), ...extraAccess].filter(
      (entry) => entry.fieldKey === fieldKey,
    );

    return [
      ...(expressionReferencesFormField(entryCondition, fieldKey)
        ? [make('NODE_ENTRY_CONDITION', '進入條件引用了這個欄位')]
        : []),
      ...readResolverDetails(node.data.approverResolver, fieldKey).map(
        (detail) => make('APPROVER_RESOLVER', detail),
      ),
      ...readExcludeFormMembersDetails(
        node.data.excludeFormMembers,
        fieldKey,
      ).map((detail) => make('APPROVER_RESOLVER', detail)),
      ...(access.length > 0
        ? [make('FIELD_ACCESS', '欄位權限（顯示／填寫）設定了這個欄位')]
        : []),
      ...(node.data.stageMove?.formFieldKeys?.includes(fieldKey)
        ? [make('FIELD_ACCESS', '移轉到同級關卡時要更新這個欄位')]
        : []),
    ];
  }

  if (node.type === 'serviceTask') {
    return [
      ...(expressionReferencesFormField(node.data.entryCondition, fieldKey)
        ? [make('NODE_ENTRY_CONDITION', '進入條件引用了這個欄位')]
        : []),
      ...readServiceActionDetails(node.data.action, fieldKey).map((detail) =>
        make('SERVICE_ACTION', detail),
      ),
    ];
  }

  return [];
}

function readEdgeReferences(
  definition: WorkflowDefinition,
  fieldKey: string,
): readonly FormFieldReference[] {
  return definition.edges.flatMap((edge) =>
    edge.data?.conditionFieldKey === fieldKey ||
    expressionReferencesFormField(edge.data?.condition, fieldKey)
      ? [
          {
            description: `連線「${edge.data?.label || edge.id}」的分流條件引用了這個欄位`,
            edgeId: edge.id,
            kind: 'EDGE_CONDITION' as const,
          },
        ]
      : [],
  );
}

function readSiblingReferences(
  fieldKey: string,
  field: FormFieldDefinition,
  columnKey: string | null,
): readonly FormFieldReference[] {
  const place =
    columnKey === null
      ? `欄位「${field.label}」`
      : `欄位「${field.label}」的欄「${columnKey}」`;
  const conditions = (
    [
      ['visibleWhen', '顯示條件'],
      ['requiredWhen', '必填條件'],
      ['readonlyWhen', '唯讀條件'],
    ] as const
  ).flatMap(([property, name]) =>
    expressionReferencesFormField(field[property], fieldKey)
      ? [
          {
            description: `${place}的${name}引用了這個欄位`,
            fieldKey: field.fieldKey,
            kind: 'FIELD_CONDITION' as const,
          },
        ]
      : [],
  );
  const bindings =
    'dataSource' in field && field.dataSource
      ? field.dataSource.bindings.flatMap((binding) =>
          (binding.from.kind === 'FIELD' &&
            binding.from.fieldKey === fieldKey) ||
          (binding.from.kind === 'EXPRESSION' &&
            expressionReferencesFormField(binding.from.expression, fieldKey))
            ? [
                {
                  description: `${place}的選項來源參數「${binding.parameter}」依賴這個欄位`,
                  fieldKey: field.fieldKey,
                  kind: 'DATA_SOURCE_BINDING' as const,
                },
              ]
            : [],
        )
      : [];

  return [...conditions, ...bindings];
}

function readFieldReferences(
  fieldKey: string,
  schema: FormDefinitionSchema | null | undefined,
): readonly FormFieldReference[] {
  return (schema?.fields ?? [])
    .filter((field) => field.fieldKey !== fieldKey)
    .flatMap((field) => [
      ...readSiblingReferences(fieldKey, field, null),
      ...(field.type === 'table'
        ? field.columns.flatMap((column) =>
            readSiblingReferences(fieldKey, column, column.fieldKey).map(
              (reference) => ({ ...reference, fieldKey: field.fieldKey }),
            ),
          )
        : []),
    ]);
}

/**
 * Everything that still points at the top-level form field `fieldKey`.
 * Table columns are not top-level fields; a reference to `items.price` counts
 * for `items`. An empty result means the field can be removed without leaving
 * a dangling reference behind.
 */
export function readFormFieldReferences(
  fieldKey: string,
  options: ReadFormFieldReferencesOptions,
): readonly FormFieldReference[] {
  const definition = options.workflowDefinition;
  const extra = options.fieldAccess ?? [];

  return [
    ...(definition === null
      ? []
      : [
          ...readEdgeReferences(definition, fieldKey),
          ...definition.nodes.flatMap((node) =>
            readNodeReferences(
              node,
              fieldKey,
              extra
                .filter((source) => source.nodeId === node.id)
                .flatMap((source) => source.entries),
            ),
          ),
        ]),
    ...readFieldReferences(fieldKey, options.schema),
  ];
}
