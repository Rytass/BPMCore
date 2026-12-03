import type {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import {
  ApprovalTemplateVersionRecord,
  composeApprovalTemplateWithForm,
  readTemplateDesigner,
} from '@rytass/bpm-core-client/template';
import { readFormBuilder } from '@rytass/bpm-core-client/form';
import { DEFAULT_LAUNCH_MODE } from './designer/launch-mode';

export const EMPTY_TEMPLATE_FORM_SCHEMA: FormDefinitionSchema = {
  fields: [],
  schemaVersion: 1,
};

export const EMPTY_TEMPLATE_FORM_UI_SCHEMA: FormUiSchema = {
  layout: [],
  schemaVersion: 1,
};

// New templates start on cel-v2 (Phase 23 P4).
export const EMPTY_TEMPLATE_WORKFLOW_DEFINITION: WorkflowDefinition = {
  edges: [],
  expressionDialect: 'cel-v2',
  meta: { schemaVersion: 1 },
  nodes: [
    {
      data: { label: '開始' },
      id: 'start',
      position: { x: 80, y: 160 },
      type: 'startEvent',
    },
    {
      data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
      id: 'end',
      position: { x: 560, y: 160 },
      type: 'endEvent',
    },
  ],
};

export interface CreateTemplateDraftInput {
  readonly categoryId: string | null;
  readonly name: string;
  /** Template to copy the form, flow and launch settings from; `null` starts blank. */
  readonly sourceTemplateId: string | null;
}

interface TemplateDraftContent {
  readonly initiatorPolicyCel: string | null;
  readonly launchMode: ApprovalTemplateVersionRecord['launchMode'];
  readonly notificationConfig: Readonly<Record<string, unknown>> | null;
  readonly schema: FormDefinitionSchema;
  readonly slaDefaults: Readonly<Record<string, unknown>> | null;
  readonly uiSchema: FormUiSchema;
  readonly workflowDefinition: WorkflowDefinition;
}

const BLANK_CONTENT: TemplateDraftContent = {
  initiatorPolicyCel: null,
  launchMode: DEFAULT_LAUNCH_MODE,
  notificationConfig: null,
  schema: EMPTY_TEMPLATE_FORM_SCHEMA,
  slaDefaults: null,
  uiSchema: EMPTY_TEMPLATE_FORM_UI_SCHEMA,
  workflowDefinition: EMPTY_TEMPLATE_WORKFLOW_DEFINITION,
};

/**
 * Creates an unpublished template (with its own form) and returns its id, so
 * the caller can open the workspace on it. Replaces the removed compose wizard:
 * nothing is published here.
 */
export async function createTemplateDraft({
  categoryId,
  name,
  sourceTemplateId,
}: CreateTemplateDraftInput): Promise<string> {
  const content = sourceTemplateId
    ? await readTemplateDraftContent(sourceTemplateId)
    : BLANK_CONTENT;
  const result = await composeApprovalTemplateWithForm({
    category: null,
    categoryId,
    formDefinitionId: null,
    formDescription: null,
    formName: name,
    initiatorPolicyCel: content.initiatorPolicyCel,
    launchMode: content.launchMode,
    notificationConfig: content.notificationConfig,
    publish: false,
    schema: content.schema,
    slaDefaults: content.slaDefaults,
    templateDescription: null,
    templateId: null,
    templateName: name,
    uiSchema: content.uiSchema,
    workflowDefinition: content.workflowDefinition,
  });

  return result.templateId;
}

async function readTemplateDraftContent(
  templateId: string,
): Promise<TemplateDraftContent> {
  const designer = await readTemplateDesigner(templateId);
  const version = readLatestVersion(
    designer.versions,
    designer.template.currentVersionId,
  );

  if (!version) {
    return BLANK_CONTENT;
  }

  const formVersion = version.formDefinitionVersionId
    ? designer.formVersions.find(
        (option) => option.id === version.formDefinitionVersionId,
      )
    : undefined;
  const form = formVersion
    ? (await readFormBuilder(formVersion.formDefinitionId)).versions.find(
        (option) => option.id === formVersion.id,
      )
    : undefined;

  return {
    initiatorPolicyCel: version.initiatorPolicyCel,
    launchMode: version.launchMode,
    notificationConfig: parseJsonRecord(version.notificationConfigJson),
    schema: form?.schema ?? EMPTY_TEMPLATE_FORM_SCHEMA,
    slaDefaults: parseJsonRecord(version.slaDefaultsJson),
    uiSchema: form?.uiSchema ?? EMPTY_TEMPLATE_FORM_UI_SCHEMA,
    workflowDefinition: version.workflowDefinition,
  };
}

/** The published version when there is one, else the newest draft. */
function readLatestVersion(
  versions: readonly ApprovalTemplateVersionRecord[],
  currentVersionId: string | null,
): ApprovalTemplateVersionRecord | undefined {
  const current = versions.find((version) => version.id === currentVersionId);

  if (current) {
    return current;
  }

  return [...versions].sort((left, right) => right.version - left.version)[0];
}

function parseJsonRecord(
  json: string | null,
): Readonly<Record<string, unknown>> | null {
  if (!json) {
    return null;
  }

  const parsed: unknown = JSON.parse(json);

  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? (parsed as Readonly<Record<string, unknown>>)
    : null;
}
