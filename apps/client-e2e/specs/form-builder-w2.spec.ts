import { expect, Page, Route, test } from '@playwright/test';
import { authenticateApiMember } from './_helpers/auth';

interface GraphQlPayload {
  readonly query: string;
  readonly variables?: Readonly<Record<string, unknown>>;
}

const TEMPLATE_ID = 'w2-template';
const TEMPLATE_VERSION_ID = 'w2-template-version';
const FORM_ID = 'w2-form';
const FORM_VERSION_ID = 'w2-form-version';
const UPDATED_AT = '2026-05-04T09:00:00.000Z';

test.describe('M1 W2 form builder', () => {
  test.beforeEach(async ({ page }): Promise<void> => {
    await authenticateApiMember(page);
    await mockTemplateComposeGraphQl(page);
  });

  test('opens the controlled builder inside the template workspace', async ({
    page,
  }): Promise<void> => {
    await openNewTemplateWorkspace(page, 'W2 表單模板');

    await page.getByRole('button', { name: /^申請表單/u }).click();
    await page.getByRole('button', { name: /^文字$/u }).click();
    await expect(
      page.locator('[data-form-builder-field-key]').getByText('文字 1'),
    ).toBeVisible();

    await page.getByRole('button', { name: /^簽核流程/u }).click();
    await expect(page.getByRole('button', { name: '新增關卡' })).toBeVisible();
    await page.getByRole('button', { name: /^申請表單/u }).click();
    await expect(
      page.locator('[data-form-builder-field-key]').getByText('文字 1'),
    ).toBeVisible();
  });

  test('does not expose a standalone form builder route', async ({
    page,
  }): Promise<void> => {
    const formResponse = await page.goto('/forms');
    const builderResponse = await page.goto('/forms/legacy-template/builder');

    expect([formResponse?.status(), builderResponse?.status()]).toEqual([
      404, 404,
    ]);
  });

  test('previews a controlled form field and keeps its value when returning to design', async ({
    page,
  }): Promise<void> => {
    await openNewTemplateWorkspace(page, 'W2 預覽模板');

    await page.getByRole('button', { name: /^申請表單/u }).click();
    await page.getByRole('button', { name: /^文字$/u }).click();
    await page
      .getByRole('radio', { name: '預覽（桌機）' })
      .check({ force: true });

    const textInput = page.getByPlaceholder('請輸入文字');
    await expect(textInput).toBeVisible();
    await textInput.fill('W2 e2e 渲染填寫');
    await expect(textInput).toHaveValue('W2 e2e 渲染填寫');

    await page.getByRole('radio', { name: '設計' }).check({ force: true });
    await expect(
      page.locator('[data-form-builder-field-key]').getByText('文字 1'),
    ).toBeVisible();
  });

  // Replaces the removed wizard's 下一步 gate: a template now needs a name
  // before it is created, and a field before it can be published.
  test('requires a template name to create and a field to publish', async ({
    page,
  }): Promise<void> => {
    await page.goto('/templates');
    await page.getByRole('button', { name: '建立模板' }).click();

    const createButton = page.getByRole('button', {
      exact: true,
      name: '建立並進入工作區',
    });

    await expect(createButton).toBeDisabled();
    await page.getByPlaceholder('例如：加班申請').fill('W2 驗證模板');
    await expect(createButton).toBeEnabled();
    await Promise.all([
      page.waitForURL(`**/templates/${TEMPLATE_ID}/designer`),
      createButton.click(),
    ]);

    // An empty form is listed on the check tab.
    await page.getByRole('button', { name: /^檢查與發布/u }).click();
    await expect(
      page.getByText('申請表單至少要有一個欄位。', { exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^申請表單/u }).click();
    await page.getByRole('button', { name: /^文字$/u }).click();
    await page.getByRole('button', { name: /^檢查與發布/u }).click();
    await expect(
      page.getByText('申請表單至少要有一個欄位。', { exact: true }),
    ).toHaveCount(0);
  });
});

async function openNewTemplateWorkspace(
  page: Page,
  name: string,
): Promise<void> {
  await page.goto('/templates');
  await page.getByRole('button', { name: '建立模板' }).click();
  await page.getByPlaceholder('例如：加班申請').fill(name);
  await Promise.all([
    page.waitForURL(`**/templates/${TEMPLATE_ID}/designer`),
    page.getByRole('button', { exact: true, name: '建立並進入工作區' }).click(),
  ]);
  // A new template opens on 基本設定.
  await expect(page.getByText('模板資訊', { exact: true })).toBeVisible();
}

async function mockTemplateComposeGraphQl(page: Page): Promise<void> {
  await page.route('**/graphql', async (route: Route): Promise<void> => {
    const payload = readGraphQlPayload(route);

    if (payload.query.includes('query ApprovalTemplateCategoriesPage')) {
      await fulfillGraphQl(route, {
        approvalTemplateCategories: [],
        approvalTemplateCategoryCount: 0,
      });
      return;
    }

    if (payload.query.includes('query ApprovalTemplates')) {
      await fulfillGraphQl(route, {
        approvalTemplateCount: 0,
        approvalTemplates: [],
      });
      return;
    }

    if (
      payload.query.includes('query AdminOrganizationDashboard') ||
      payload.query.includes('query OrganizationDirectory')
    ) {
      await fulfillGraphQl(route, {
        memberships: [],
        organizationSummary: {
          managerResolutionCount: 0,
          membershipCount: 0,
          orgUnitCount: 0,
          positionCount: 0,
        },
        orgUnits: [],
        positions: [],
      });
      return;
    }

    if (payload.query.includes('mutation ComposeApprovalTemplateWithForm')) {
      await fulfillGraphQl(route, {
        composeApprovalTemplateWithForm: {
          formDefinition: { currentVersionId: null, id: FORM_ID },
          formDefinitionVersion: {
            id: FORM_VERSION_ID,
            status: 'DRAFT',
            version: 1,
          },
          published: false,
          template: { currentVersionId: null, id: TEMPLATE_ID },
          templateVersion: readDraftTemplateVersion(),
        },
      });
      return;
    }

    if (payload.query.includes('query TemplateDesigner')) {
      await fulfillGraphQl(route, {
        approvalTemplate: {
          category: null,
          currentVersionId: null,
          description: null,
          id: TEMPLATE_ID,
          name: 'W2 模板',
          updatedAt: UPDATED_AT,
        },
        approvalTemplateVersions: [readDraftTemplateVersion()],
        formDefinitions: [
          {
            currentVersionId: FORM_VERSION_ID,
            id: FORM_ID,
            name: 'W2 表單',
            updatedAt: UPDATED_AT,
          },
        ],
      });
      return;
    }

    if (payload.query.includes('query FormBuilder(')) {
      await fulfillGraphQl(route, {
        formDefinition: {
          currentVersionCreatedAt: UPDATED_AT,
          currentVersionId: FORM_VERSION_ID,
          currentVersionNumber: 1,
          currentVersionPublishedAt: UPDATED_AT,
          description: null,
          id: FORM_ID,
          name: 'W2 表單',
          updatedAt: UPDATED_AT,
        },
        formDefinitionVersions: [
          {
            id: `${FORM_VERSION_ID}-draft`,
            publishedAt: null,
            schemaJson: JSON.stringify({ fields: [], schemaVersion: 1 }),
            status: 'DRAFT',
            uiSchemaJson: JSON.stringify({ layout: [], schemaVersion: 1 }),
            updatedAt: UPDATED_AT,
            version: 1,
          },
        ],
      });
      return;
    }

    if (payload.query.includes('query FormVersions')) {
      await fulfillGraphQl(route, {
        formDefinitionVersionsByDefinitionIds: [
          {
            formDefinitionId: FORM_ID,
            id: FORM_VERSION_ID,
            publishedAt: UPDATED_AT,
            schemaJson: JSON.stringify({ fields: [], schemaVersion: 1 }),
            status: 'PUBLISHED',
            version: 1,
          },
        ],
      });
      return;
    }

    await fulfillGraphQl(route, {});
  });
}

function readDraftTemplateVersion(): Readonly<Record<string, unknown>> {
  return {
    archivedAt: null,
    formDefinitionVersionId: FORM_VERSION_ID,
    id: TEMPLATE_VERSION_ID,
    initiatorPolicyCel: null,
    notificationConfigJson: null,
    publishedAt: null,
    slaDefaultsJson: null,
    status: 'DRAFT',
    updatedAt: UPDATED_AT,
    version: 1,
    workflowDefinitionJson: JSON.stringify({
      edges: [],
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
    }),
  };
}

function readGraphQlPayload(route: Route): GraphQlPayload {
  const payload = route.request().postDataJSON() as unknown;

  if (!isRecord(payload) || typeof payload.query !== 'string') {
    return { query: '' };
  }

  return {
    query: payload.query,
    variables: isRecord(payload.variables) ? payload.variables : undefined,
  };
}

async function fulfillGraphQl(
  route: Route,
  data: Readonly<Record<string, unknown>>,
): Promise<void> {
  await route.fulfill({
    contentType: 'application/json',
    json: { data },
  });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
