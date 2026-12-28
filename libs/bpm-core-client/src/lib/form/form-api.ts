import {
  FormDefinitionSchema,
  FormFieldDefinition,
  FormUiSchema,
  TableColumnDefinition,
} from '@rytass/bpm-core-shared/form';
import { requestGraphQl } from '../graphql-client';

export interface FormDefinitionRecord {
  readonly currentVersionId: string | null;
  readonly currentVersionCreatedAt: string | null;
  readonly currentVersionNumber: number | null;
  readonly currentVersionPublishedAt: string | null;
  readonly description: string | null;
  /** Read-only. Set by host code; forms with true are left out of lists by default. */
  readonly hostManaged: boolean;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
}

export type FormDefinitionListStatus = 'DRAFT' | 'PUBLISHED';

export interface FormDefinitionVersionRecord {
  readonly id: string;
  readonly publishedAt: string | null;
  readonly schema: FormDefinitionSchema;
  readonly schemaJson: string;
  readonly status: 'ARCHIVED' | 'DRAFT' | 'PUBLISHED';
  readonly uiSchema: FormUiSchema;
  readonly uiSchemaJson: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface FormBuilderRecord {
  readonly definition: FormDefinitionRecord;
  readonly versions: readonly FormDefinitionVersionRecord[];
}

export interface FormSchemaLintResult {
  readonly errors: readonly string[];
  readonly valid: boolean;
}

interface FormDefinitionsQueryData {
  readonly formDefinitions: readonly FormDefinitionRecord[];
}

interface FormDefinitionsPageQueryData extends FormDefinitionsQueryData {
  readonly formDefinitionCount: number;
}

interface CreateFormDefinitionMutationData {
  readonly createFormDefinition: Pick<FormDefinitionRecord, 'id'>;
}

interface UpdateFormDefinitionMutationData {
  readonly updateFormDefinition: FormDefinitionRecord;
}

interface FormBuilderQueryData {
  readonly formDefinition: FormDefinitionRecord;
  readonly formDefinitionVersions: readonly VersionJsonRecord[];
}

interface VersionJsonRecord extends Omit<
  FormDefinitionVersionRecord,
  'schema' | 'uiSchema'
> {
  readonly schemaJson: string;
  readonly uiSchemaJson: string;
}

interface UpdateDraftMutationData {
  readonly updateFormDefinitionDraft: VersionJsonRecord;
}

interface PublishVersionMutationData {
  readonly publishFormDefinitionVersion: VersionJsonRecord;
}

interface PublishContentMutationData {
  readonly publishFormDefinitionContent: VersionJsonRecord;
}

interface LintFormSchemaQueryData {
  readonly lintFormSchema: FormSchemaLintResult;
}

export async function listFormDefinitions(): Promise<
  readonly FormDefinitionRecord[]
> {
  const data = await requestGraphQl<FormDefinitionsQueryData>(
    `query FormDefinitions {
      formDefinitions {
        currentVersionCreatedAt
        currentVersionId
        currentVersionNumber
        currentVersionPublishedAt
        description
        hostManaged
        id
        name
        updatedAt
      }
    }`,
  );

  return data.formDefinitions;
}

export async function listFormDefinitionsPage({
  includeHostManaged,
  page,
  pageSize,
  status,
}: {
  /** Pass true to include host-managed forms. Omitted by default, so the server keeps its exclusion. */
  readonly includeHostManaged?: boolean;
  readonly page: number;
  readonly pageSize: number;
  readonly status?: FormDefinitionListStatus | null;
}): Promise<{
  readonly forms: readonly FormDefinitionRecord[];
  readonly totalCount: number;
}> {
  const data = await requestGraphQl<FormDefinitionsPageQueryData>(
    `query FormDefinitionsPage(
      $page: Int!
      $pageSize: Int!
      $status: FormDefinitionListStatus
      $includeHostManaged: Boolean
    ) {
      formDefinitions(
        page: $page
        pageSize: $pageSize
        status: $status
        includeHostManaged: $includeHostManaged
      ) {
        currentVersionCreatedAt
        currentVersionId
        currentVersionNumber
        currentVersionPublishedAt
        description
        hostManaged
        id
        name
        updatedAt
      }
      formDefinitionCount(status: $status, includeHostManaged: $includeHostManaged)
    }`,
    {
      page,
      pageSize,
      status: status ?? null,
      ...(includeHostManaged === true ? { includeHostManaged: true } : {}),
    },
  );

  return {
    forms: data.formDefinitions,
    totalCount: data.formDefinitionCount,
  };
}

export async function createFormDefinition(name: string): Promise<string> {
  const data = await requestGraphQl<CreateFormDefinitionMutationData>(
    `mutation CreateFormDefinition($input: CreateFormDefinitionInput!) {
      createFormDefinition(input: $input) {
        id
      }
    }`,
    {
      input: {
        createdByMemberId: null,
        description: null,
        name,
        schemaJson: null,
        uiSchemaJson: null,
      },
    },
  );

  return data.createFormDefinition.id;
}

export async function updateFormDefinition(
  id: string,
  name: string,
): Promise<FormDefinitionRecord> {
  const data = await requestGraphQl<UpdateFormDefinitionMutationData>(
    `mutation UpdateFormDefinition($input: UpdateFormDefinitionInput!) {
      updateFormDefinition(input: $input) {
        currentVersionCreatedAt
        currentVersionId
        currentVersionNumber
        currentVersionPublishedAt
        description
        hostManaged
        id
        name
        updatedAt
      }
    }`,
    {
      input: {
        description: null,
        id,
        name,
      },
    },
  );

  return data.updateFormDefinition;
}

export async function readFormBuilder(
  formDefinitionId: string,
): Promise<FormBuilderRecord> {
  const data = await requestGraphQl<FormBuilderQueryData>(
    `query FormBuilder($id: String!) {
      formDefinition(id: $id) {
        currentVersionCreatedAt
        currentVersionId
        currentVersionNumber
        currentVersionPublishedAt
        description
        hostManaged
        id
        name
        updatedAt
      }
      formDefinitionVersions(formDefinitionId: $id) {
        id
        publishedAt
        schemaJson
        status
        uiSchemaJson
        updatedAt
        version
      }
    }`,
    { id: formDefinitionId },
  );

  return {
    definition: data.formDefinition,
    versions: data.formDefinitionVersions.map(parseVersionJson),
  };
}

export async function updateFormDefinitionDraft(
  versionId: string,
  schema: FormDefinitionSchema,
  uiSchema: FormUiSchema,
): Promise<FormDefinitionVersionRecord> {
  const data = await requestGraphQl<UpdateDraftMutationData>(
    `mutation UpdateFormDefinitionDraft($input: UpdateFormDefinitionDraftInput!) {
      updateFormDefinitionDraft(input: $input) {
        id
        publishedAt
        schemaJson
        status
        uiSchemaJson
        updatedAt
        version
      }
    }`,
    {
      input: {
        schemaJson: JSON.stringify(schema),
        uiSchemaJson: JSON.stringify(uiSchema),
        versionId,
      },
    },
  );

  return parseVersionJson(data.updateFormDefinitionDraft);
}

export async function publishFormDefinitionVersion(
  versionId: string,
): Promise<FormDefinitionVersionRecord> {
  const data = await requestGraphQl<PublishVersionMutationData>(
    `mutation PublishFormDefinitionVersion($versionId: String!) {
      publishFormDefinitionVersion(versionId: $versionId) {
        id
        publishedAt
        schemaJson
        status
        uiSchemaJson
        updatedAt
        version
      }
    }`,
    { versionId },
  );

  return parseVersionJson(data.publishFormDefinitionVersion);
}

/**
 * Publishes the given content as the form's current version atomically.
 * Before the first publish the single draft is updated and published;
 * afterwards a brand-new published version is created directly. Content
 * identical to the current published version is a no-op.
 */
export async function publishFormDefinitionContent(
  formDefinitionId: string,
  schema: FormDefinitionSchema,
  uiSchema: FormUiSchema,
): Promise<FormDefinitionVersionRecord> {
  const data = await requestGraphQl<PublishContentMutationData>(
    `mutation PublishFormDefinitionContent($input: PublishFormDefinitionContentInput!) {
      publishFormDefinitionContent(input: $input) {
        id
        publishedAt
        schemaJson
        status
        uiSchemaJson
        updatedAt
        version
      }
    }`,
    {
      input: {
        formDefinitionId,
        schemaJson: JSON.stringify(schema),
        uiSchemaJson: JSON.stringify(uiSchema),
      },
    },
  );

  return parseVersionJson(data.publishFormDefinitionContent);
}

export async function lintFormSchema(
  schema: FormDefinitionSchema,
  uiSchema: FormUiSchema,
): Promise<FormSchemaLintResult> {
  const data = await requestGraphQl<LintFormSchemaQueryData>(
    `query LintFormSchema($input: LintFormSchemaInput!) {
      lintFormSchema(input: $input) {
        errors
        valid
      }
    }`,
    {
      input: {
        schemaJson: JSON.stringify(schema),
        uiSchemaJson: JSON.stringify(uiSchema),
      },
    },
  );

  return data.lintFormSchema;
}

export function createFieldDefinition(
  type: FormFieldDefinition['type'],
  index: number,
): FormFieldDefinition {
  const fieldKey = `${type}_${index}`;
  const base = {
    fieldKey,
    label: readDefaultFieldLabel(type, index),
    required: false,
    type,
  };

  if (
    type === 'select' ||
    type === 'autocomplete' ||
    type === 'radio' ||
    type === 'checkbox'
  ) {
    return {
      ...base,
      options: [
        { label: '選項 A', value: 'option_a' },
        { label: '選項 B', value: 'option_b' },
      ],
      type,
    };
  }

  if (type === 'file_upload') {
    return {
      ...base,
      maxFiles: 1,
      type,
    };
  }

  if (type === 'table') {
    return {
      ...base,
      // One column up front: an empty `columns` array is a publish-blocking
      // lint error (ADR 16 §4), so a freshly added table starts valid.
      columns: [createTableColumnDefinition([], 'text')],
      minRows: 1,
      type,
    };
  }

  if (type === 'static_text') {
    return { ...base, text: '說明文字', type };
  }

  return base as FormFieldDefinition;
}

/**
 * A new column for a table, with a key that does not collide with the columns
 * already there. Column keys live in their own namespace per table
 * (ADR 16 §3.1), so only the siblings matter.
 */
export function createTableColumnDefinition(
  columns: readonly TableColumnDefinition[],
  type: TableColumnDefinition['type'],
): TableColumnDefinition {
  const index = columns.length + 1;
  const fieldKey = readNextTableColumnKey(columns, type, index);
  const base = {
    fieldKey,
    label: readDefaultFieldLabel(type, index),
    required: false,
    type,
  };

  return type === 'select' || type === 'autocomplete'
    ? {
        ...base,
        mode: 'single' as const,
        options: [
          { label: '選項 A', value: 'option_a' },
          { label: '選項 B', value: 'option_b' },
        ],
        type,
      }
    : (base as TableColumnDefinition);
}

function readNextTableColumnKey(
  columns: readonly TableColumnDefinition[],
  type: TableColumnDefinition['type'],
  index: number,
): string {
  const fieldKey = `${type}_${index}`;

  return columns.some((column) => column.fieldKey === fieldKey)
    ? readNextTableColumnKey(columns, type, index + 1)
    : fieldKey;
}

function parseVersionJson(
  version: VersionJsonRecord,
): FormDefinitionVersionRecord {
  return {
    ...version,
    schema: JSON.parse(version.schemaJson) as FormDefinitionSchema,
    uiSchema: JSON.parse(version.uiSchemaJson) as FormUiSchema,
  };
}

function readDefaultFieldLabel(
  type: FormFieldDefinition['type'],
  index: number,
): string {
  const labels: Readonly<Record<FormFieldDefinition['type'], string>> = {
    boolean: '開關',
    autocomplete: '自動完成',
    checkbox: '複選',
    date: '日期',
    datetime: '日期時間',
    file_upload: '附件',
    member: '人員選擇',
    money: '金額',
    number: '數字',
    org_unit: '組織選擇',
    radio: '單選',
    select: '下拉選單',
    static_text: '文字標籤',
    table: '表格',
    text: '文字',
    textarea: '長文字',
  };

  return `${labels[type]} ${index}`;
}
