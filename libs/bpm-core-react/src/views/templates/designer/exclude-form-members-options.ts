import {
  type FormDefinitionSchema,
  type FormFieldDefinition,
  isMemberFieldDefinition,
} from '@rytass/bpm-core-shared/form';
import type {
  ApproverResolver,
  ExcludeFormMembersConfig,
  ExcludeFormMembersWhenEmpty,
  UserTaskNode,
  WorkflowDefinition,
  WorkflowNode,
} from '@rytass/bpm-core-shared/workflow';
import {
  readDefaultExcludeFormMembersWhenEmpty,
  readExcludeFormMembersIssues,
  readExcludeFormMembersShapeIssue,
  WORKFLOW_LINT_MESSAGES,
} from '@rytass/bpm-core-shared/workflow-graph';
import { readWorkflowLintMessage } from '@rytass/bpm-core-client/template';
import { readOrgManagerChainStartMode } from './approver-resolver-model';

export const EXCLUDE_FORM_MEMBERS_LABEL = '表單中的人員不可簽核';
export const EXCLUDE_FORM_MEMBERS_DESCRIPTION =
  '所選欄位中的人員不能簽這一關。';
export const NO_EXCLUDABLE_MEMBER_FIELD_HINT = '表單沒有人員欄位';
export const EXCLUDE_FORM_MEMBERS_MAY_BE_EMPTY_HINT =
  '欄位沒填或未顯示時不限制';
export const CONTINUATION_MANAGER_REFUSED_HINT =
  '接續前一段主管鏈的關卡不適用，請改選其他選項';

export const OWN_MANAGER_HINT = '依原簽核人的任職單位找主管，可能找到其下屬';
export const CHAIN_SKIP_HINT = '由其他主管簽核，可能未達指定職等';

export type ExcludeFormMembersWhenEmptyOption = Readonly<{
  id: ExcludeFormMembersWhenEmpty;
  name: string;
}>;

const WHEN_EMPTY_OPTIONS: readonly ExcludeFormMembersWhenEmptyOption[] = [
  { id: 'FAIL', name: '停止流程並提示' },
  { id: 'EXCLUDED_APPROVER_MANAGER', name: '改由原簽核人的主管簽核' },
  { id: 'SKIP_NODE', name: '跳過此關' },
];

export type ExcludeFormMembersFieldOption = Readonly<{
  id: string;
  name: string;
}>;

export type ExcludeFormMembersState = Readonly<{
  fieldOptions: readonly ExcludeFormMembersFieldOption[];
  /** Under the field picker: what is wrong, then what may not take effect. */
  fieldHints: readonly string[];
  /** A problem that keeps the stage from being published. */
  problem: boolean;
  selectedFields: readonly ExcludeFormMembersFieldOption[];
  whenEmptyOptions: readonly ExcludeFormMembersWhenEmptyOption[];
  /** Under the empty-stage picker: the problem, or what to watch out for. */
  whenEmptyHint: string | null;
  whenEmptyProblem: string | null;
}>;

function continuesEarlierChain(resolver: ApproverResolver): boolean {
  return (
    resolver.type === 'ORG_MANAGER_CHAIN' &&
    readOrgManagerChainStartMode(resolver) === 'CHAIN_CONTINUATION'
  );
}

// These climb the department's own line, never through the person's own unit.
function picksDepartmentManager(resolver: ApproverResolver): boolean {
  return (
    resolver.type === 'ORG_UNIT_MANAGER' ||
    resolver.type === 'FORM_ORG_UNIT_MANAGER'
  );
}

/**
 * The setting the toggle turns on. A manager chain continuing an earlier one
 * cannot hand over to a manager, so it starts at stopping with an error.
 */
export function readDefaultExcludeFormMembers(
  resolver: ApproverResolver,
): ExcludeFormMembersConfig {
  return {
    formPaths: [],
    whenEmpty: readDefaultExcludeFormMembersWhenEmpty(resolver),
  };
}

/** The top-level member fields that store what was picked. */
function readExcludableFields(
  schema: FormDefinitionSchema | null,
): readonly FormFieldDefinition[] {
  return (schema?.fields ?? [])
    .filter(isMemberFieldDefinition)
    .filter((field) => !field.hidden);
}

// The field label; the key is added only when two fields share a label.
function readFieldOptions(
  fields: readonly FormFieldDefinition[],
): readonly ExcludeFormMembersFieldOption[] {
  return fields.map((field) => {
    const label = field.label || field.fieldKey;
    const shared = fields.some(
      (other) => other !== field && (other.label || other.fieldKey) === label,
    );

    return {
      id: field.fieldKey,
      name: shared ? `${label}（${field.fieldKey}）` : label,
    };
  });
}

// A stored key the picker no longer offers, named after why.
function readStaleFieldOption(
  schema: FormDefinitionSchema | null,
  fieldKey: string,
): ExcludeFormMembersFieldOption {
  const field = schema?.fields.find(
    (candidate) => candidate.fieldKey === fieldKey,
  );

  if (!field) {
    return { id: fieldKey, name: `${fieldKey}（欄位已刪除）` };
  }

  const reason = isMemberFieldDefinition(field)
    ? '只存不顯示'
    : '已不是人員選擇欄位';

  return { id: fieldKey, name: `${field.label || fieldKey}（${reason}）` };
}

function readWhenEmptyProblem(
  definition: WorkflowDefinition,
  node: UserTaskNode,
  config: ExcludeFormMembersConfig,
): string | null {
  if (
    config.whenEmpty === 'EXCLUDED_APPROVER_MANAGER' &&
    continuesEarlierChain(node.data.approverResolver)
  ) {
    return CONTINUATION_MANAGER_REFUSED_HINT;
  }

  // The shared rule reports the shape first; a placeholder key lets it judge
  // the choice before the fields are in order.
  return (
    readExcludeFormMembersIssues(definition, node.id, {
      formPaths:
        readExcludeFormMembersShapeIssue(config) === null
          ? config.formPaths
          : ['field'],
      whenEmpty: config.whenEmpty,
    })[0] ?? null
  );
}

// What to watch out for in a choice that is allowed.
function readWhenEmptyNotice(
  resolver: ApproverResolver,
  whenEmpty: ExcludeFormMembersWhenEmpty,
): string | null {
  if (
    whenEmpty === 'EXCLUDED_APPROVER_MANAGER' &&
    !picksDepartmentManager(resolver)
  ) {
    return OWN_MANAGER_HINT;
  }

  return whenEmpty === 'SKIP_NODE' && resolver.type === 'ORG_MANAGER_CHAIN'
    ? CHAIN_SKIP_HINT
    : null;
}

/** What the 表單中的人員不可簽核 editor shows for a node with the setting on. */
export function readExcludeFormMembersState(
  definition: WorkflowDefinition,
  node: UserTaskNode,
  schema: FormDefinitionSchema | null,
  config: ExcludeFormMembersConfig,
): ExcludeFormMembersState {
  const fields = readExcludableFields(schema);
  const offered = readFieldOptions(fields);
  const formPaths = Array.isArray(config.formPaths) ? config.formPaths : [];
  const stale = formPaths
    .filter((path) => !offered.some((option) => option.id === path))
    .map((path) => readStaleFieldOption(schema, path));
  const fieldOptions = [...offered, ...stale];
  const selectedFields = formPaths.flatMap(
    (path): readonly ExcludeFormMembersFieldOption[] =>
      fieldOptions.filter((option) => option.id === path),
  );
  const mayBeEmpty = fields.some(
    (field) =>
      formPaths.includes(field.fieldKey) &&
      (!field.required || Boolean(field.visibleWhen?.trim())),
  );
  const whenEmptyProblem = readWhenEmptyProblem(definition, node, config);
  const fieldProblems = [
    ...(stale.length > 0
      ? [
          `${stale.map((option) => option.name).join('、')}不能使用，請移除後重新選擇`,
        ]
      : []),
    ...(offered.length === 0 ? [NO_EXCLUDABLE_MEMBER_FIELD_HINT] : []),
  ];
  const managerRefused = continuesEarlierChain(node.data.approverResolver);

  return {
    fieldHints: [
      ...fieldProblems,
      ...(mayBeEmpty ? [EXCLUDE_FORM_MEMBERS_MAY_BE_EMPTY_HINT] : []),
    ],
    fieldOptions,
    problem: fieldProblems.length > 0 || whenEmptyProblem !== null,
    selectedFields,
    // Kept in the list when it is already stored, so it stays visible.
    whenEmptyOptions: WHEN_EMPTY_OPTIONS.filter(
      (option) =>
        !managerRefused ||
        option.id !== 'EXCLUDED_APPROVER_MANAGER' ||
        config.whenEmpty === option.id,
    ),
    whenEmptyHint:
      whenEmptyProblem ??
      readWhenEmptyNotice(node.data.approverResolver, config.whenEmpty),
    whenEmptyProblem,
  };
}

function isExcludingUserTask(node: WorkflowNode): node is UserTaskNode {
  return node.type === 'userTask' && Boolean(node.data.excludeFormMembers);
}

/**
 * The first save-blocking problem of any node's setting, naming the node, or
 * `null`.
 */
export function readDesignerExcludeFormMembersShapeIssue(
  definition: WorkflowDefinition,
): string | null {
  return (
    definition.nodes.filter(isExcludingUserTask).flatMap((node) => {
      const issue = readExcludeFormMembersShapeIssue(
        node.data.excludeFormMembers,
      );

      return issue === null
        ? []
        : [
            readWorkflowLintMessage(
              WORKFLOW_LINT_MESSAGES.excludeFormMembersIssue(node.id, issue),
              definition,
            ),
          ];
    })[0] ?? null
  );
}

/**
 * The publish-only problems, in the words a failed publish would use. Shape
 * problems are left to {@link readDesignerExcludeFormMembersShapeIssue}; the
 * manager chain continuation rule is part of the chain's own checks.
 */
export function readExcludeFormMembersPublishIssues(
  definition: WorkflowDefinition,
  schema: FormDefinitionSchema | null,
): readonly string[] {
  return definition.nodes.filter(isExcludingUserTask).flatMap((node) => {
    const config = node.data.excludeFormMembers;

    if (!config || readExcludeFormMembersShapeIssue(config) !== null) {
      return [];
    }

    const fieldLines = schema
      ? config.formPaths.flatMap((formPath): readonly string[] => {
          const field = schema.fields.find(
            (candidate) => candidate.fieldKey === formPath,
          );

          if (!field || !isMemberFieldDefinition(field)) {
            return [
              WORKFLOW_LINT_MESSAGES.excludeFormMembersFieldNotMember(
                node.id,
                formPath,
              ),
            ];
          }

          return field.hidden
            ? [
                WORKFLOW_LINT_MESSAGES.excludeFormMembersFieldHidden(
                  node.id,
                  formPath,
                ),
              ]
            : [];
        })
      : [];

    return [
      ...readExcludeFormMembersIssues(definition, node.id, config).map(
        (issue) =>
          WORKFLOW_LINT_MESSAGES.excludeFormMembersIssue(node.id, issue),
      ),
      ...fieldLines,
    ].map((line) => readWorkflowLintMessage(line, definition));
  });
}
