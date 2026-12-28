import { expect, Locator, Page, Route, test } from '@playwright/test';
import { authenticateApiMember } from './_helpers/auth';
import { saveDraftNow } from './_helpers/designer';

interface GraphQlPayload {
  readonly query: string;
  readonly variables?: Readonly<Record<string, unknown>>;
}

interface UpdateTemplateDraftInput {
  readonly formDefinitionVersionId: string | null;
  readonly initiatorPolicyCel: string | null;
  readonly workflowDefinitionJson: string;
}

interface MockMember {
  readonly email: string;
  readonly memberId: string;
  readonly name: string;
}

interface MockTemplateGraphQlOptions {
  // Opt-in so that adding directory entries for one spec cannot change the
  // option ordering the keyboard-driven specs depend on.
  readonly extraMembers?: readonly MockMember[];
  // Assignee values the dry run reports for extra waiting steps, in the shapes
  // the engine uses: a member id, or a `<kind>:<ids>` placeholder.
  readonly dryRunAssignees?: readonly string[];
  // A `SelectedMembers` lookup containing this member id is answered with a
  // GraphQL error, the way the host fails a batch holding an id it cannot
  // handle.
  readonly failSelectedMemberId?: string;
  // The fields of the bound form's unpublished draft, which 申請表單 loads.
  // Defaults to the bound (published) fields.
  readonly formDraftFields?: readonly Readonly<Record<string, unknown>>[];
  // Replaces the fields of the bound form's schema (the published version).
  readonly formFields?: readonly Readonly<Record<string, unknown>>[];
  // Binds the template draft to this form version from the start.
  readonly initialFormDefinitionVersionId?: string;
  readonly initialWorkflowDefinitionJson?: string;
  // The SLA timeout actions the API reports as on. Defaults to all of them;
  // `null` leaves the field out of the response.
  readonly enabledSlaTimeoutActions?: readonly string[] | null;
  // Lets a spec hold a `MemberOptions` response open until it deliberately
  // releases it, so response ordering between two in-flight searches can be
  // controlled deterministically instead of racing real network timing.
  readonly memberSearchGate?: (searchText: string) => Promise<void>;
  readonly onDraftUpdate?: (input: UpdateTemplateDraftInput) => void;
  readonly onSelectedMembersRequest?: (memberIds: readonly string[]) => void;
  // Answers `PublishApprovalTemplateVersion` with this GraphQL error, the way
  // the publish lint refuses a draft.
  readonly publishError?: string;
}

const TEMPLATE_ID = 'e2e-template';
const TEMPLATE_VERSION_ID = 'e2e-template-version';
const FORM_ID = 'e2e-form';
const FORM_VERSION_ID = 'e2e-form-version';
const UPDATED_AT = '2026-05-04T09:00:00.000Z';
// A form with member fields of every kind the 依表單欄位指定 picker has to
// tell apart: a plain required one, an optional one, and one a visibility rule
// can hide. `amount` is not a member field and must never be offered.
const MEMBER_FORM_FIELDS: readonly Readonly<Record<string, unknown>>[] = [
  { fieldKey: 'amount', label: '申請金額', required: true, type: 'money' },
  { fieldKey: 'owner', label: '負責人', required: true, type: 'member' },
  {
    fieldKey: 'backup',
    label: '備援審核人',
    required: false,
    type: 'member',
  },
  {
    fieldKey: 'delegate',
    label: '代理人',
    required: true,
    type: 'member',
    visibleWhen: 'form.amount > 1000',
  },
];

test.describe('M1 W3 template designer', () => {
  test.beforeEach(async ({ page }): Promise<void> => {
    await authenticateApiMember(page);
  });

  test('creates, designs, publishes, and reviews a template version', async ({
    page,
  }): Promise<void> => {
    // The approval-node property panel is long enough that a select opened near
    // its foot renders its options below the fold of the default viewport.
    await page.setViewportSize({ height: 1800, width: 1440 });
    await mockTemplateGraphQl(page);

    await page.goto('/templates');
    await page.getByRole('button', { name: '建立模板' }).click();
    // The create modal only asks for the basics; the form and the flow are
    // designed in the workspace it opens.
    const createButton = page.getByRole('button', {
      exact: true,
      name: '建立並進入工作區',
    });
    await expect(createButton).toBeDisabled();
    await page.getByPlaceholder('例如：加班申請').fill('E2E 簽核模板');
    await Promise.all([
      page.waitForURL(`**/templates/${TEMPLATE_ID}/designer`, {
        timeout: 30_000,
      }),
      createButton.click(),
    ]);

    // A new template opens on 基本設定, its initiator policy already 所有人.
    await expect(page.getByText('模板資訊', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('radio', { checked: true, name: /所有人/u }),
    ).toBeVisible();
    await page.getByRole('button', { name: /^申請表單/u }).click();
    await page.getByRole('button', { name: /^文字$/u }).click();
    await expect(
      page.locator('[data-form-builder-field-key]').getByText('文字 1'),
    ).toBeVisible();
    await page.getByRole('button', { name: /^簽核流程/u }).click();
    await expect(page.getByRole('button', { name: '新增關卡' })).toBeVisible();

    await expect(
      page.getByRole('heading', { name: 'E2E 簽核模板' }),
    ).toBeVisible();

    await addStage(page, '簽核關卡');
    // A new node starts on the initiator's direct manager, a resolver that
    // needs no member id, rather than on a placeholder member.
    await expect(
      page.locator('.react-flow__node').filter({ hasText: '直屬主管' }),
    ).toBeVisible();
    await expect(
      page.getByRole('radio', { checked: true, name: '發起人主管' }),
    ).toBeVisible();
    await expect(
      page.getByText(
        '可指定多位；多位時所有人都會收到待辦，任一人同意即可通過。',
      ),
    ).toHaveCount(0);
    await expect(page.locator('.react-flow__edge')).toHaveCount(2);
    await openInspectorTab(page, '退回與權限');
    await expect(page.getByText('重送策略')).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: '重新送出後從開始重跑' }),
    ).toBeVisible();
    await page.getByRole('combobox', { name: '重新送出後從開始重跑' }).click();
    await page
      .locator('[role="option"]')
      .filter({ hasText: '重新送出後回到退回節點' })
      .click();
    await expect(
      page.getByRole('combobox', { name: '重新送出後回到退回節點' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^發布 v\d+$/u }).click();
    // The header names the template's own published version.
    await expect(page.getByText(/已發布 v1/u)).toBeVisible();

    await page.goto(`/templates/${TEMPLATE_ID}/versions`);
    await expect(page.getByText('PUBLISHED')).toBeVisible();
    await expect(page.getByText('E2E 表單 v1')).toBeVisible();
  });

  test('shows a refused publish on the page without an unhandled rejection', async ({
    page,
  }): Promise<void> => {
    const pageErrors: string[] = [];

    page.on('pageerror', (error): void => {
      pageErrors.push(error.message);
    });
    await mockTemplateGraphQl(page, {
      publishError: 'workflow must include at least one endEvent node',
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await expect(page.locator('.react-flow__edge')).toHaveCount(2);
    await page.getByRole('button', { name: /^發布 v\d+$/u }).click();

    await expect(
      page.getByText('流程至少要有一個「結束」節點。'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^發布 v\d+$/u }),
    ).toBeEnabled();
    expect(pageErrors).toEqual([]);
  });

  test('edits condition edges from the side panel', async ({
    page,
  }): Promise<void> => {
    await mockTemplateGraphQl(page);

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '條件分流');

    const defaultEdgeLabel = page
      .locator('.react-flow__edge-text')
      .filter({ hasText: '其他情況' });

    await expect(defaultEdgeLabel).toBeVisible();
    await page.getByRole('button', { name: '完成' }).click();
    await expect(page.getByRole('heading', { name: '條件設定' })).toBeVisible();
    await expect(page.getByText('其他條件都不符合時')).toBeVisible();
    await page.keyboard.press('Delete');
    await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  });

  test('shows readable dry run routing details', async ({
    page,
  }): Promise<void> => {
    await mockTemplateGraphQl(page);

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await page.getByRole('button', { name: /^檢查與發布/u }).click();
    await page.getByRole('button', { name: '執行試跑' }).click();

    await expect(page.getByText('試跑通過')).toBeVisible();
    await expect(page.getByText('走「其他情況」')).toBeVisible();
    await expect(page.getByText('其他條件不符合時採用預設路徑')).toBeVisible();
    await expect(page.getByText('進入條件符合：form.amount > 0')).toBeVisible();
  });

  test('configures initiator manager fallback behavior on an approval node', async ({
    page,
  }): Promise<void> => {
    let savedResolver: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      onDraftUpdate: (input): void => {
        savedResolver = readFirstUserTaskResolver(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    // The new node already starts on 發起人主管.
    await expect(
      page.getByRole('radio', { checked: true, name: '發起人主管' }),
    ).toBeVisible();

    await openExceptionEditor(page, '找不到簽核人時');
    await expect(page.getByText('無主管時')).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: '停止流程並提示' }),
    ).toBeVisible();

    await page.getByRole('combobox', { name: '停止流程並提示' }).click();
    await page
      .locator('[role="option"]')
      .filter({ hasText: '固定改派' })
      .click();
    await expect(page.getByText('改派人員')).toBeVisible();
    await expect(
      page.locator('label[for="allowInitiatorSelfApproval"]'),
    ).toBeVisible();

    const fallbackMemberSearch = page.getByPlaceholder('搜尋姓名或信箱');

    await fallbackMemberSearch.fill('chen');
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: '陳財務主管 (chen.manager@example.internal)' }),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    // Target the toggle by name: the panel now also carries the return-comment
    // and SLA toggles, so a bare checkbox role is ambiguous.
    await page.locator('input[name="allowInitiatorSelfApproval"]').check();
    await page.getByRole('button', { name: '完成' }).click();
    await saveDraftNow(page);
    await expect.poll((): boolean => savedResolver !== null).toBe(true);

    expect(savedResolver).toMatchObject({
      fallback: {
        allowInitiatorSelfApproval: true,
        memberId: 'member-101',
        type: 'DIRECT',
      },
      levelsUp: 1,
      type: 'ORG_MANAGER',
    });
  });

  test('does not offer a phantom row in the manager-fallback picker', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page);

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    // The new node already starts on 發起人主管.
    await expect(
      page.getByRole('radio', { checked: true, name: '發起人主管' }),
    ).toBeVisible();

    await openExceptionEditor(page, '找不到簽核人時');
    await page.getByRole('combobox', { name: '停止流程並提示' }).click();
    await page
      .locator('[role="option"]')
      .filter({ hasText: '固定改派' })
      .click();

    const fallbackMemberSearch = page.getByPlaceholder('搜尋姓名或信箱');

    // Focus rather than fill: opening the picker before typing anything is
    // exactly the moment `fallback.memberId` is still ''.
    await fallbackMemberSearch.focus();

    await expect(
      page.locator('[role="option"]').filter({ hasText: '陳財務主管' }),
    ).toBeVisible();
    // Nothing has been picked yet, so the picker must not offer a fake
    // "未知會員" row built from the empty memberId as if it were a real
    // person that could be selected.
    await expect(
      page.locator('[role="option"]').filter({ hasText: '未知會員' }),
    ).toHaveCount(0);
  });

  test('narrows the approver picker to the latest search result', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      extraMembers: [
        {
          email: 'wang.engineer@example.internal',
          memberId: 'member-201',
          name: '王工程師',
        },
        {
          email: 'zhou.accountant@example.internal',
          memberId: 'member-202',
          name: '周會計',
        },
      ],
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    // A new node starts on 發起人主管, so switch to the member picker first.
    await switchApproverToDirectMembers(page);

    const approverSearch = page.getByPlaceholder('搜尋姓名或信箱');

    await approverSearch.focus();
    await expect(
      page.locator('[role="option"]').filter({ hasText: '王工程師' }),
    ).toBeVisible();
    await expect(
      page.locator('[role="option"]').filter({ hasText: '周會計' }),
    ).toBeVisible();

    // 王工程師 becomes the approver already on the node.
    await page
      .locator('[role="option"]')
      .filter({ hasText: '王工程師' })
      .click();

    await approverSearch.fill('chen');

    await expect(
      page.locator('[role="option"]').filter({ hasText: '陳財務主管' }),
    ).toBeVisible();
    // The previous response must not linger beside the new one.
    await expect(
      page.locator('[role="option"]').filter({ hasText: '周會計' }),
    ).toHaveCount(0);
    // The approver already on the node stays offered even though the search
    // result does not contain it, otherwise its chip would lose the label.
    await expect(
      page.locator('[role="option"]').filter({ hasText: '王工程師' }),
    ).toBeVisible();
  });

  test('discards a stale search response that resolves after a newer one', async ({
    page,
  }): Promise<void> => {
    const pendingSearches = new Map<string, readonly (() => void)[]>();
    const requestedSearchTexts: string[] = [];

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      extraMembers: [
        // Matches the broad 'ch' search but not the narrower 'chen' search,
        // so it is the tell for whether a stale 'ch' response overwrote the
        // already-landed 'chen' results.
        {
          email: 'chris.ops@example.internal',
          memberId: 'member-301',
          name: '資訊部克里斯',
        },
      ],
      memberSearchGate: (searchText): Promise<void> =>
        new Promise<void>((resolve) => {
          requestedSearchTexts.push(searchText);
          pendingSearches.set(searchText, [
            ...(pendingSearches.get(searchText) ?? []),
            resolve,
          ]);
        }),
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await switchApproverToDirectMembers(page);

    const approverSearch = page.getByPlaceholder('搜尋姓名或信箱');

    await approverSearch.focus();
    await expect
      .poll((): boolean => requestedSearchTexts.includes(''))
      .toBe(true);
    await resolveMemberSearch(page, pendingSearches, '');
    await expect(
      page.locator('[role="option"]').filter({ hasText: '陳財務主管' }),
    ).toBeVisible();

    await approverSearch.fill('ch');
    await expect
      .poll((): boolean => requestedSearchTexts.includes('ch'))
      .toBe(true);

    await approverSearch.fill('chen');
    await expect
      .poll((): boolean => requestedSearchTexts.includes('chen'))
      .toBe(true);

    // Both 'ch' and 'chen' requests are now in flight. Resolve the
    // later-issued, narrower 'chen' request first — a broad prefix is
    // systematically slower than a narrow one in production, which is
    // exactly the scenario this branch exists to guard against.
    await resolveMemberSearch(page, pendingSearches, 'chen');
    await expect(
      page.locator('[role="option"]').filter({ hasText: '陳財務主管' }),
    ).toBeVisible();
    await expect(
      page.locator('[role="option"]').filter({ hasText: '資訊部克里斯' }),
    ).toHaveCount(0);

    // The stale 'ch' request resolves after. Its response must not
    // overwrite the results already shown for the newer 'chen' search.
    // `resolveMemberSearch` waits for the response to actually land before
    // returning, and the extra settle time below gives React a chance to
    // commit whatever state update that response triggers (a bug would
    // apply, not deny, that update — this is not open-ended network
    // polling, it bounds a same-tick render commit after a response we
    // already know has landed).
    await resolveMemberSearch(page, pendingSearches, 'ch');
    await page.waitForTimeout(200);
    await expect(
      page.locator('[role="option"]').filter({ hasText: '資訊部克里斯' }),
    ).toHaveCount(0);
    await expect(
      page.locator('[role="option"]').filter({ hasText: '陳財務主管' }),
    ).toBeVisible();
  });

  test('configures the return comment requirement and a business-day SLA', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    // Taller than the other specs: this one opens the timeout-action select,
    // which sits far down the panel. The selects near the bottom are also
    // opened through `openSelectCentred`, so the panel growing again (as it
    // did with the entry-condition and expression-approver fields) cannot
    // push their options below the fold.
    await page.setViewportSize({ height: 1800, width: 1440 });
    await mockTemplateGraphQl(page, {
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    // Return settings: the toggle only exists while returning is allowed.
    await openInspectorTab(page, '退回與權限');
    await expect(page.getByText('退回時意見必填')).toBeVisible();
    await page.locator('label[for="returnRequireComment"]').click();

    // Approval setting: always available, whether or not returning is allowed.
    await openInspectorTab(page, '通過方式');
    await expect(page.getByText('核准時意見必填')).toBeVisible();
    await page.locator('label[for="approvalRequireComment"]').click();

    // SLA settings reveal progressively, matching the approver-resolver panel.
    await openInspectorTab(page, '時效');
    await expect(page.getByText('啟用時效')).toBeVisible();
    await expect(page.getByText('逾期後')).toHaveCount(0);
    await page.locator('label[for="slaEnabled"]').click();
    await expect(page.getByText('時效期限')).toBeVisible();
    await expect(page.getByText('計算方式')).toBeVisible();

    await page.locator('input[name="slaDurationValue"]').fill('3');
    await openSelectCentred(page.getByRole('combobox', { name: '日曆日' }));
    await page.locator('[role="option"]').filter({ hasText: '工作日' }).click();

    // `exact` matters: the warning selector's value is 「不提醒」, which the
    // non-exact accessible-name match would also hit.
    await openSelectCentred(
      page.getByRole('combobox', { exact: true, name: '提醒' }),
    );
    await page
      .locator('[role="option"]')
      .filter({ hasText: '升級主管' })
      .click();
    await expect(page.getByText('升級層級')).toBeVisible();

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      requireApprovalComment: true,
      returnBehavior: expect.objectContaining({ requireComment: true }),
      sla: {
        calendar: 'BUSINESS_DAY',
        duration: 'P3D',
        escalateLevelsUp: 1,
        onTimeout: 'ESCALATE',
      },
    });
  });

  test('normalizes legacy approval policy defaults before saving', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readLegacyWorkflowDefinition(),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await openInspectorTab(page, '退回與權限');

    await expect(page.locator('input[name="allowReject"]')).toBeChecked();
    await expect(page.locator('input[name="allowTransfer"]')).toBeChecked();
    await expect(
      page.locator('input[name="allowAddSigner"]'),
    ).not.toBeChecked();

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      allowAddSigner: false,
      allowReject: true,
      allowTransfer: true,
    });
  });

  test('defaults a policyless approval node to single approval', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      // Templates authored before `decisionPolicy` existed carry no such key,
      // even though the schema types it as required.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy(null),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    // Select the node the fixture already carries. The toolbar button of the
    // same name creates a new node instead, and it only renders once the
    // initiator scope is set.
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();

    // The trigger must fall back to a readable label instead of rendering
    // blank, and the quorum inputs stay hidden until they apply.
    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: '任一人同意' }),
    ).toBeVisible();
    await expect(page.getByText('門檻計算方式')).toHaveCount(0);

    await page.getByRole('radio', { name: '全部同意' }).check({ force: true });

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      decisionPolicy: { type: 'PARALLEL_ALL' },
    });
  });

  test('writes a default decision policy for a legacy template even without touching the field', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      // Same policyless fixture as the read-side fallback test above, but
      // this time the field is never touched: only loading + saving.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy(null),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);

    // Saving without ever opening the 決策方式 field must still persist a
    // concrete value. Before this normalisation ran on load, the field
    // rendered 單人簽核 (a read-side-only fallback) but the saved JSON kept
    // no `decisionPolicy` key at all, so the publish validator's
    // `decisionPolicy is required` check failed with no visible cause.
    // The load-time normalisation is not itself an edit, so an unrelated
    // edit (the launch mode) is what makes the autosave run.
    await page.getByRole('button', { name: /^基本設定/u }).click();
    await page.getByRole('radio', { name: /僅限系統送件/u }).check({
      force: true,
    });
    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      decisionPolicy: { type: 'SINGLE' },
    });
  });

  test('reveals quorum threshold controls and saves the threshold', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({ type: 'SINGLE' }),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();

    await openInspectorTab(page, '通過方式');
    await page.getByRole('radio', { name: /達到門檻/u }).check({ force: true });

    // Threshold controls reveal progressively, matching the SLA panel.
    await expect(page.getByText('門檻計算方式')).toBeVisible();
    await expect(page.getByText('門檻人數')).toBeVisible();

    await page.locator('input[name="quorumThreshold"]').fill('3');

    // Switching to a percentage relabels the same field rather than adding one.
    await openSelectCentred(page.getByRole('combobox', { name: '人數' }));
    await page.locator('[role="option"]').filter({ hasText: '百分比' }).click();
    await expect(page.getByText('門檻百分比')).toBeVisible();
    await expect(page.getByText('門檻人數')).toHaveCount(0);

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      decisionPolicy: {
        threshold: 3,
        thresholdType: 'PERCENTAGE',
        type: 'QUORUM',
      },
    });
  });

  test('sanitises the quorum threshold input', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({
          threshold: 2,
          thresholdType: 'COUNT',
          type: 'QUORUM',
        }),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();

    await openInspectorTab(page, '通過方式');
    const thresholdInput = page.locator('input[name="quorumThreshold"]');

    // Wait for the panel to settle on the fixture's value before editing —
    // acting immediately after the node click can race the panel's mount.
    await expect(thresholdInput).toHaveValue('2');

    // Clearing the field must not commit `threshold: 0` — the engine only
    // floors with `Math.max(threshold, 1)`, never rejects it, so `0` would
    // leave this node permanently unable to complete.
    await thresholdInput.fill('');
    await saveDraftNow(page);

    // Poll on the *value* this save is expected to produce, not on mere
    // non-nullness. Waiting for `savedData !== null` alone resolves as soon
    // as any save has landed, including a stale one, so under load the
    // assertion below can read a leftover value from a save that hasn't
    // actually happened yet.
    await expect
      .poll((): number | undefined => readSavedQuorumThreshold(savedData))
      .toBe(1);

    expect(savedData).toMatchObject({
      decisionPolicy: { threshold: 1, thresholdType: 'COUNT', type: 'QUORUM' },
    });

    savedData = null;

    // Reload before the next edit (same pattern as the multi-save resolver
    // test below): `commitDesigner` refreshes the whole designer from the
    // server after saving, so continuing to type into the same mounted
    // input races that refresh instead of exercising the sanitiser cleanly.
    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();
    await openInspectorTab(page, '通過方式');

    // Wait for the reloaded panel to settle on the just-saved value (1)
    // before typing the next edit.
    await expect(thresholdInput).toHaveValue('1');

    // A fractional threshold is truncated rather than committed as typed.
    await thresholdInput.fill('2.5');
    await saveDraftNow(page);

    await expect
      .poll((): number | undefined => readSavedQuorumThreshold(savedData))
      .toBe(2);

    expect(savedData).toMatchObject({
      decisionPolicy: { threshold: 2, thresholdType: 'COUNT', type: 'QUORUM' },
    });
  });

  test('shows a stored sequential policy as an option', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({ type: 'SEQUENTIAL' }),
      ),
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();

    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: '依序簽核' }),
    ).toBeVisible();
    await openInspectorTab(page, '簽核人');
  });

  test('preserves a non-default decision policy across an approver edit', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({ type: 'PARALLEL_ALL' }),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();

    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: '全部同意' }),
    ).toBeVisible();
    await openInspectorTab(page, '簽核人');

    // `applySetUserTaskApprover` (libs/shared) carries a policy across an
    // approver change and only drops one the new approver set could never
    // satisfy. `PARALLEL_ALL` is satisfiable by any set, so editing the
    // approver must not disturb it.
    const approverSearch = page.getByPlaceholder('搜尋姓名或信箱');

    await approverSearch.fill('chen');
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: '陳財務主管 (chen.manager@example.internal)' }),
    ).toBeVisible();
    await page
      .locator('[role="option"]')
      .filter({ hasText: '陳財務主管 (chen.manager@example.internal)' })
      .click();

    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: '全部同意' }),
    ).toBeVisible();
    await openInspectorTab(page, '簽核人');

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      approverResolver: {
        memberIds: ['member-001', 'member-002', 'member-101'],
        type: 'DIRECT',
      },
      decisionPolicy: { type: 'PARALLEL_ALL' },
    });
  });

  test('drops a quorum the remaining approvers cannot satisfy, and says so', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      // Two approvers, and a quorum that exactly consumes them.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({
          threshold: 2,
          thresholdType: 'COUNT',
          type: 'QUORUM',
        }),
      ),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();
    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: /達到門檻/u }),
    ).toBeVisible();
    await openInspectorTab(page, '簽核人');

    // Dropping to one approver leaves a threshold of 2 unreachable, so the
    // policy cannot be carried across — the task would never complete.
    // Unticking from the dropdown rather than clicking the tag's close icon:
    // already-selected members are merged into `options` precisely so this
    // works, and the option row has a stable accessible role.
    await page
      .locator('.mzn-select-trigger__tags-input-wrapper button')
      .first()
      .click();

    await openInspectorTab(page, '通過方式');
    await expect(
      page.getByRole('radio', { checked: true, name: '任一人同意' }),
    ).toBeVisible();
    await openInspectorTab(page, '簽核人');

    const notice = page.getByText(
      '簽核者已變更為 1 位，不足原本設定的 2 位門檻，簽核政策已重設為單人簽核，請重新設定。',
    );

    await expect(notice).toBeVisible();

    // The notice used to live in the page's request-failure banner, which
    // `handleSearchMembers` clears on entry — so the very next keystroke in the
    // still-open picker wiped it, in exactly the flow that produces it.
    await page.getByPlaceholder('搜尋姓名或信箱').fill('chen');
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: '陳財務主管 (chen.manager@example.internal)' }),
    ).toBeVisible();
    await expect(notice).toBeVisible();

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({ decisionPolicy: { type: 'SINGLE' } });
  });

  test('does not revive the dropped-policy notice on a rebuilt node', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({
          threshold: 2,
          thresholdType: 'COUNT',
          type: 'QUORUM',
        }),
      ),
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();
    // Unticking from the dropdown rather than clicking the tag's close icon:
    // already-selected members are merged into `options` precisely so this
    // works, and the option row has a stable accessible role.
    await page
      .locator('.mzn-select-trigger__tags-input-wrapper button')
      .first()
      .click();

    const notice = page.getByText('簽核政策已重設為單人簽核');

    await expect(notice).toBeVisible();

    // Node ids are recycled — `readNextWorkflowNodeIndex` hands out the lowest
    // unused index — so the replacement node is `userTask_1` again. Keying the
    // notice on the id alone let it reattach to a node it never described.
    await page.locator('.react-flow__node').filter({ hasText: '簽核' }).click();
    await page.keyboard.press('Delete');
    await expect(
      page.locator('.react-flow__node').filter({ hasText: '簽核節點' }),
    ).toHaveCount(0);

    await addStage(page, '簽核關卡');
    await expect(
      page.locator('.react-flow__node').filter({ hasText: '簽核' }),
    ).toHaveCount(1);

    await expect(notice).toHaveCount(0);
  });

  test('bounds member profile requests when resolution keeps failing', async ({
    page,
  }): Promise<void> => {
    // `resolveWorkflowMemberOptions` runs from an effect that lists
    // `memberOptions` in its dependencies. A failed resolve writes "未知會員"
    // placeholders, which changes `memberOptions` and re-runs the effect; if
    // those placeholders count as still-missing, every round re-requests the
    // same ids (and, with the per-id fallback, one request per id on top).
    //
    // `member-002` makes the host fail any lookup that holds it, so the batch
    // fails, each id is retried on its own, and `member-002` fails again. It
    // must then stay 「未知會員」 without being asked for a third time.
    const selectedMembersRequests: (readonly string[])[] = [];

    await mockTemplateGraphQl(page, {
      failSelectedMemberId: 'member-002',
      // The fixture's user task carries two DIRECT approver ids, which is what
      // makes the designer ask for their profiles on load.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({ type: 'SINGLE' }),
      ),
      onSelectedMembersRequest: (memberIds): void => {
        selectedMembersRequests.push(memberIds);
      },
    });
    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await expect(
      page.locator('.react-flow__node').filter({ hasText: '簽核節點' }),
    ).toBeVisible();

    // The members that do resolve keep their names.
    await expect(
      page
        .locator('.react-flow__node')
        .filter({ hasText: '林總經理 (lin.ceo@example.internal)' }),
    ).toBeVisible();

    // Settle, then make sure nothing is still being requested: a loop would
    // keep climbing between the two readings.
    await page.waitForTimeout(2_000);

    const settledRequestCount = selectedMembersRequests.length;

    await page.waitForTimeout(2_000);

    expect(selectedMembersRequests.length).toBe(settledRequestCount);
    // One batch plus one request per id, once; doubled at most by a dev-mode
    // effect replay.
    expect(settledRequestCount).toBeLessThanOrEqual(6);
    // The failing id is asked for on its own at most once per replay.
    expect(
      selectedMembersRequests.filter(
        (memberIds) => memberIds.length === 1 && memberIds[0] === 'member-002',
      ).length,
    ).toBeLessThanOrEqual(2);
  });

  test('picks the approver from a member field of the bound form and warns about optional or hideable ones', async ({
    page,
  }): Promise<void> => {
    let savedResolver: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      formFields: MEMBER_FORM_FIELDS,
      initialFormDefinitionVersionId: FORM_VERSION_ID,
      onDraftUpdate: (input): void => {
        savedResolver = readFirstUserTaskResolver(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    await pickApproverSource(page, '表單欄位指定');
    await page.getByRole('combobox', { name: '選擇人員選擇欄位' }).click();

    // Only member fields are offered, and the risky ones say why.
    await expect(
      page.locator('[role="option"]').filter({ hasText: '申請金額' }),
    ).toHaveCount(0);
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: /^負責人 \(owner\)$/u }),
    ).toBeVisible();
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: '備援審核人 (backup)（非必填）' }),
    ).toBeVisible();
    await expect(
      page
        .locator('[role="option"]')
        .filter({ hasText: '代理人 (delegate)（可能被條件隱藏）' }),
    ).toBeVisible();

    // A risky field is still selectable; the hint says publishing refuses it.
    await page
      .locator('[role="option"]')
      .filter({ hasText: '備援審核人 (backup)（非必填）' })
      .click();
    await expect(
      page.getByText(
        '此欄位非必填，空白時此關會找不到人員，發佈時會被拒絕；請在這一關「進階」的進入條件選這個欄位「已填寫」（空白時就略過這一關）；申請人填寫的欄位也可在表單設計設為必填',
      ),
    ).toBeVisible();
    await expect(
      page
        .locator('.react-flow__node')
        .filter({ hasText: '依表單欄位：備援審核人' }),
    ).toBeVisible();

    await saveDraftNow(page);
    await expect.poll((): boolean => savedResolver !== null).toBe(true);

    expect(savedResolver).toMatchObject({
      formPath: 'backup',
      type: 'DYNAMIC_FORM',
    });
  });

  test('marks a stored form path that is not a member field', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      formFields: MEMBER_FORM_FIELDS,
      initialFormDefinitionVersionId: FORM_VERSION_ID,
      // `amount` exists in the form but is a money field.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithResolver({
          formPath: 'amount',
          type: 'DYNAMIC_FORM',
        }),
      ),
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);

    await expect(
      page
        .locator('.react-flow__node')
        .filter({ hasText: '依表單欄位：申請金額（非人員選擇欄位）' }),
    ).toBeVisible();

    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();
    await expect(page.getByText('請重新選擇')).toBeVisible();
  });

  test('samples the draft form in the dry run, member fields included', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      // The form draft adds a member field the bound version does not have.
      formDraftFields: [
        ...MEMBER_FORM_FIELDS,
        {
          fieldKey: 'reviewer',
          label: '複核人',
          required: true,
          type: 'member',
        },
      ],
      formFields: MEMBER_FORM_FIELDS,
      initialFormDefinitionVersionId: FORM_VERSION_ID,
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    // The 申請表單 tab shows the form draft, unsaved: the dry run must use
    // what publish would send, not the bound version.
    await page.getByRole('button', { name: /^申請表單/ }).click();
    await expect(page.getByText('載入中…')).toHaveCount(0);
    await page.getByRole('button', { name: /^檢查與發布/u }).click();

    // The inline dry run renders the draft form (applied edits included), so
    // a field only the unsaved draft has is there to fill in.
    // The version-change summary also names the new field: read the form.
    await expect(page.locator('label', { hasText: '複核人' })).toBeVisible();
    await expect(page.locator('label', { hasText: '負責人' })).toBeVisible();
  });

  test('names the dry run assignees instead of printing internal ids', async ({
    page,
  }): Promise<void> => {
    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      dryRunAssignees: [
        'position:position-department-head',
        'orgUnitPosition:org-finance:position-ap-specialist',
        'orgUnitMember:org-finance',
        'orgUnitManager:org-finance-ap',
        'orgManagerChain:3',
        'formMember:reviewer',
      ],
      // The fixture's approvers include member-001, so the designer resolves
      // that member's name and the dry run can show it.
      initialWorkflowDefinitionJson: JSON.stringify(
        readWorkflowDefinitionWithDecisionPolicy({ type: 'SINGLE' }),
      ),
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await page.getByRole('button', { name: /^檢查與發布/u }).click();
    await page.getByRole('button', { name: '執行試跑' }).click();

    await expect(page.getByText('試跑通過')).toBeVisible();
    await expect(page.getByText('簽核人：林總經理')).toBeVisible();
    await expect(
      page.getByText('職位：部門主管（送出時依當下人員決定）'),
    ).toBeVisible();
    await expect(
      page.getByText('組織職位：財務部／應付帳款專員'),
    ).toBeVisible();
    await expect(page.getByText('組織任一人：財務部')).toBeVisible();
    await expect(page.getByText('組織主管：應付帳款組')).toBeVisible();
    // This fixture's form has no `reviewer` field, so the label falls back to
    // the field key; a field the form does have is named by its label.
    await expect(
      page.getByText('表單欄位「reviewer」選的人（送出時依填寫內容決定）'),
    ).toBeVisible();
    await expect(
      page.getByText('主管鏈：簽到職等 3（送出時依組織決定實際主管）'),
    ).toBeVisible();
    // No raw `<kind>:<id>` placeholder is left on screen.
    await expect(
      page.getByText('position:position-department-head'),
    ).toHaveCount(0);
    await expect(page.getByText('orgManagerChain:3')).toHaveCount(0);
  });

  test('hides the business-day選項 for an hour-based SLA', async ({
    page,
  }): Promise<void> => {
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await openInspectorTab(page, '時效');
    await page.locator('label[for="slaEnabled"]').click();

    await page.getByRole('combobox', { name: '日', exact: true }).click();
    await clickDropdownOption(page, '小時');

    // A business calendar only advances whole days, so the selector goes away.
    await expect(page.getByText('計算方式')).toHaveCount(0);

    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);

    expect(savedData).toMatchObject({
      sla: { calendar: 'CALENDAR', duration: 'PT2H', onTimeout: 'REMIND' },
    });
  });

  test('marks the timeout actions the API has off and still offers them', async ({
    page,
  }): Promise<void> => {
    const definition = readWorkflowDefinitionWithDecisionPolicy(null) as {
      readonly nodes: readonly {
        readonly data: Readonly<Record<string, unknown>>;
        readonly type: string;
      }[];
    };
    let savedData: Readonly<Record<string, unknown>> | null = null;

    await page.setViewportSize({ height: 1200, width: 1440 });
    await mockTemplateGraphQl(page, {
      enabledSlaTimeoutActions: ['REMIND'],
      initialWorkflowDefinitionJson: JSON.stringify({
        ...definition,
        nodes: definition.nodes.map((node) =>
          node.type === 'userTask'
            ? {
                ...node,
                data: {
                  ...node.data,
                  sla: { duration: 'P2D', onTimeout: 'AUTO_APPROVE' },
                },
              }
            : node,
        ),
      }),
      onDraftUpdate: (input): void => {
        savedData = readFirstUserTaskData(input.workflowDefinitionJson);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '簽核節點' })
      .click();
    await openInspectorTab(page, '時效');

    // The stored action opens as it is, marked, with what decides it.
    const stored = page.getByRole('combobox', {
      name: '自動核准（此 API 未開啟）',
    });

    await expect(stored).toBeVisible();
    await expect(page.getByText(/以該程序的設定為準/u)).toBeVisible();

    // Another setting can change without touching it.
    await page.locator('input[name="slaDurationValue"]').fill('3');
    await saveDraftNow(page);
    await expect.poll((): boolean => savedData !== null).toBe(true);
    expect(savedData).toMatchObject({
      sla: { duration: 'P3D', onTimeout: 'AUTO_APPROVE' },
    });

    await openSelectCentred(stored);
    await expect(page.locator('[role="option"]')).toHaveText([
      '提醒',
      '自動核准（此 API 未開啟）',
      '升級主管（此 API 未開啟）',
      '終止案件（此 API 未開啟）',
    ]);

    // Moving away from the stored action and back must stay possible.
    await page.locator('[role="option"]').filter({ hasText: '提醒' }).click();
    await expect(page.getByText(/以該程序的設定為準/u)).toHaveCount(0);
    await openSelectCentred(
      page.getByRole('combobox', { exact: true, name: '提醒' }),
    );
    await page
      .locator('[role="option"]')
      .filter({ hasText: '自動核准' })
      .click();
    await expect(stored).toBeVisible();
  });

  test('opens a stage when the response lacks the timeout actions', async ({
    page,
  }): Promise<void> => {
    await mockTemplateGraphQl(page, { enabledSlaTimeoutActions: null });
    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');
    await openInspectorTab(page, '時效');
    await page.locator('label[for="slaEnabled"]').click();
    await expect(
      page.getByRole('combobox', { exact: true, name: '提醒' }),
    ).toBeVisible();
  });

  test('configures organization and position approver resolvers on approval nodes', async ({
    page,
  }): Promise<void> => {
    const savedResolvers: Readonly<Record<string, unknown>>[] = [];

    await mockTemplateGraphQl(page, {
      onDraftUpdate: (input): void => {
        savedResolvers.push(
          readFirstUserTaskResolver(input.workflowDefinitionJson),
        );
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=flow`);
    await addStage(page, '簽核關卡');

    await pickApproverSource(page, '指定組織主管');
    await page.getByRole('combobox', { exact: true, name: '選擇組織' }).click();
    await clickDropdownOption(page, '財務部 · FIN-TW');
    await expect(
      page.locator('.react-flow__node').getByText('組織主管：財務部 · FIN-TW'),
    ).toBeVisible();
    await saveDraftNow(page);
    await expect
      .poll((): number => savedResolvers.length)
      .toBeGreaterThanOrEqual(1);

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '組織主管：財務部 · FIN-TW' })
      .click();

    await pickApproverSource(page, '全公司職位');
    await page.getByRole('combobox', { name: '選擇職位' }).click();
    await page
      .locator('[role="option"]')
      .filter({ hasText: '部門主管 · DEPARTMENT_HEAD' })
      .click({ force: true });
    await expect(
      page
        .locator('.react-flow__node')
        .getByText('職位：部門主管 · DEPARTMENT_HEAD'),
    ).toBeVisible();
    await saveDraftNow(page);

    expect(savedResolvers[0]).toMatchObject({
      orgUnitId: 'org-finance',
      type: 'ORG_UNIT_MANAGER',
    });
    expect(savedResolvers[1]).toMatchObject({
      positionId: 'position-department-head',
      type: 'POSITION',
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer`);
    await page
      .locator('.react-flow__node')
      .filter({ hasText: '職位：部門主管 · DEPARTMENT_HEAD' })
      .click();

    await pickApproverSource(page, '組織內職位');
    await page.getByRole('combobox', { exact: true, name: '選擇組織' }).click();
    await clickDropdownOption(page, '財務部 · FIN-TW');
    await page.getByRole('combobox', { name: '選擇職位' }).click();
    await clickDropdownOption(page, '部門主管 · DEPARTMENT_HEAD');
    await expect(
      page
        .locator('.react-flow__node')
        .getByText('組織職位：財務部 · FIN-TW / 部門主管 · DEPARTMENT_HEAD'),
    ).toBeVisible();
    await saveDraftNow(page);

    expect(savedResolvers[2]).toMatchObject({
      orgUnitId: 'org-finance',
      positionId: 'position-department-head',
      type: 'ORG_UNIT_POSITION',
    });
  });

  test('configures start initiator policy from organization and organization position', async ({
    page,
  }): Promise<void> => {
    const savedInitiatorPolicies: (string | null)[] = [];

    await mockTemplateGraphQl(page, {
      onDraftUpdate: (input): void => {
        savedInitiatorPolicies.push(input.initiatorPolicyCel);
      },
    });

    await page.goto(`/templates/${TEMPLATE_ID}/designer?tab=basics`);
    await page.getByRole('radio', { name: /指定職位/u }).check({ force: true });
    await page.getByRole('combobox', { exact: true, name: '選擇組織' }).click();
    await clickDropdownOption(page, '財務部 · FIN-TW');
    await expect(
      page.getByRole('combobox', { name: '財務部 · FIN-TW' }),
    ).toBeVisible();
    // Two pickers read 選擇職位; the policy's own is the required one.
    await page
      .getByRole('combobox', { exact: true, name: '選擇職位' })
      .and(page.locator('[required]'))
      .click();
    await clickDropdownOption(page, '部門主管 · DEPARTMENT_HEAD');
    await expect(
      page.getByRole('combobox', { name: '部門主管 · DEPARTMENT_HEAD' }),
    ).toBeVisible();
    await page.getByRole('button', { name: /^簽核流程/u }).click();
    await addStage(page, '簽核關卡');
    await saveDraftNow(page);
    await expect
      .poll((): number => savedInitiatorPolicies.length)
      .toBeGreaterThanOrEqual(1);

    expect(savedInitiatorPolicies[0]).toContain(
      '"org-finance" in subject.orgUnitIds',
    );
    expect(savedInitiatorPolicies[0]).toContain(
      '"position-department-head" in subject.positionIds',
    );
  });
});

async function mockTemplateGraphQl(
  page: Page,
  options: MockTemplateGraphQlOptions = {},
): Promise<void> {
  let templateCurrentVersionId: string | null = null;
  let templateStatus: 'DRAFT' | 'PUBLISHED' = 'DRAFT';
  let templatePublishedAt: string | null = null;
  let workflowDefinitionJson =
    options.initialWorkflowDefinitionJson ??
    JSON.stringify(readEmptyWorkflowDefinition());
  let formDefinitionVersionId: string | null =
    options.initialFormDefinitionVersionId ?? null;
  let templateInitiatorPolicyCel: string | null = null;

  await page.route('**/graphql', async (route: Route): Promise<void> => {
    const payload = readGraphQlPayload(route);
    const query = payload.query;

    if (query.includes('query ApprovalTemplates')) {
      await fulfillGraphQl(route, {
        approvalTemplates: [],
        approvalTemplateCount: 0,
      });
      return;
    }

    if (query.includes('query ApprovalTemplateCategoriesPage')) {
      await fulfillGraphQl(route, {
        approvalTemplateCategories: [],
        approvalTemplateCategoryCount: 0,
      });
      return;
    }

    if (query.includes('mutation CreateApprovalTemplate')) {
      await fulfillGraphQl(route, {
        createApprovalTemplate: { id: TEMPLATE_ID },
      });
      return;
    }

    if (query.includes('mutation ComposeApprovalTemplateWithForm')) {
      // Both the create modal and a save with an edited form go through
      // compose, so it has to keep what the designer sends.
      const composeInput = isRecord(payload.variables?.input)
        ? payload.variables.input
        : {};

      if (typeof composeInput.workflowDefinitionJson === 'string') {
        workflowDefinitionJson = composeInput.workflowDefinitionJson;
      }

      if (
        composeInput.templateId !== null &&
        composeInput.templateId !== undefined
      ) {
        templateInitiatorPolicyCel =
          typeof composeInput.initiatorPolicyCel === 'string'
            ? composeInput.initiatorPolicyCel
            : null;
        formDefinitionVersionId = FORM_VERSION_ID;
      }

      if (composeInput.publish === true) {
        templateCurrentVersionId = TEMPLATE_VERSION_ID;
        templateStatus = 'PUBLISHED';
        templatePublishedAt = UPDATED_AT;
      }

      await fulfillGraphQl(route, {
        composeApprovalTemplateWithForm: {
          formDefinition: {
            currentVersionId: FORM_VERSION_ID,
            id: FORM_ID,
          },
          formDefinitionVersion: {
            id: FORM_VERSION_ID,
            status: 'PUBLISHED',
            version: 1,
          },
          published: templateStatus === 'PUBLISHED',
          template: {
            currentVersionId: templateCurrentVersionId,
            id: TEMPLATE_ID,
          },
          templateVersion: readTemplateVersion({
            formDefinitionVersionId: FORM_VERSION_ID,
            initiatorPolicyCel: templateInitiatorPolicyCel,
            publishedAt: templatePublishedAt,
            status: templateStatus,
            workflowDefinitionJson,
          }),
        },
      });
      return;
    }

    if (query.includes('query TemplateDesigner')) {
      await fulfillGraphQl(route, {
        approvalTemplate: {
          category: null,
          currentVersionId: templateCurrentVersionId,
          description: null,
          id: TEMPLATE_ID,
          name: 'E2E 簽核模板',
          updatedAt: UPDATED_AT,
        },
        approvalTemplateVersions: [
          readTemplateVersion({
            formDefinitionVersionId,
            initiatorPolicyCel: templateInitiatorPolicyCel,
            publishedAt: templatePublishedAt,
            status: templateStatus,
            workflowDefinitionJson,
          }),
        ],
        formDefinitions: [
          {
            currentVersionId: FORM_VERSION_ID,
            id: FORM_ID,
            name: 'E2E 表單',
            updatedAt: UPDATED_AT,
          },
        ],
      });
      return;
    }

    if (
      query.includes('query AdminOrganizationDashboard') ||
      query.includes('query OrganizationDirectory')
    ) {
      await fulfillGraphQl(route, readOrganizationDashboardData());
      return;
    }

    if (query.includes('query FormBuilder(')) {
      await fulfillGraphQl(route, {
        formDefinition: {
          currentVersionCreatedAt: UPDATED_AT,
          currentVersionId: FORM_VERSION_ID,
          currentVersionNumber: 1,
          currentVersionPublishedAt: UPDATED_AT,
          description: null,
          id: FORM_ID,
          name: 'E2E 表單',
          updatedAt: UPDATED_AT,
        },
        formDefinitionVersions: [
          {
            id: `${FORM_VERSION_ID}-draft`,
            publishedAt: null,
            schemaJson: JSON.stringify({
              fields: options.formDraftFields ?? options.formFields ?? [],
              schemaVersion: 1,
            }),
            status: 'DRAFT',
            uiSchemaJson: JSON.stringify({ layout: [], schemaVersion: 1 }),
            updatedAt: UPDATED_AT,
            version: 2,
          },
        ],
      });
      return;
    }

    if (query.includes('query FormVersions')) {
      await fulfillGraphQl(route, {
        formDefinitionVersionsByDefinitionIds: [
          {
            formDefinitionId: FORM_ID,
            id: FORM_VERSION_ID,
            publishedAt: UPDATED_AT,
            schemaJson: JSON.stringify({
              fields: options.formFields ?? [
                {
                  fieldKey: 'amount',
                  label: '申請金額',
                  required: true,
                  type: 'money',
                },
                {
                  fieldKey: 'department',
                  label: '申請部門',
                  options: [
                    { label: '財務部', value: 'finance' },
                    { label: '營運部', value: 'operations' },
                  ],
                  required: true,
                  type: 'select',
                },
              ],
              schemaVersion: 1,
            }),
            status: 'PUBLISHED',
            version: 1,
          },
        ],
      });
      return;
    }

    if (query.includes('query SelectedMembers')) {
      const requestedMemberIds = readStringArray(payload.variables?.memberIds);

      options.onSelectedMembersRequest?.(requestedMemberIds);

      if (
        options.failSelectedMemberId &&
        requestedMemberIds.includes(options.failSelectedMemberId)
      ) {
        await route.fulfill({
          contentType: 'application/json',
          json: { data: null, errors: [{ message: 'member lookup failed' }] },
          status: 200,
        });
        return;
      }

      await fulfillGraphQl(route, {
        members: [
          {
            email: 'lin.ceo@example.internal',
            memberId: 'member-001',
            name: '林總經理',
          },
        ],
      });
      return;
    }

    if (query.includes('query MemberOptions')) {
      const searchText = readOptionalString(payload.variables?.searchText);

      await options.memberSearchGate?.(searchText);

      await fulfillGraphQl(route, {
        searchMembers: [
          {
            email: 'chen.manager@example.internal',
            memberId: 'member-101',
            name: '陳財務主管',
          },
          ...(options.extraMembers ?? []),
        ].filter((member) => memberMatchesSearchText(member, searchText)),
      });
      return;
    }

    if (query.includes('mutation UpdateApprovalTemplateDraft')) {
      const input = readUpdateTemplateDraftInput(payload.variables?.input);

      options.onDraftUpdate?.(input);
      formDefinitionVersionId = input.formDefinitionVersionId;
      templateInitiatorPolicyCel = input.initiatorPolicyCel;
      workflowDefinitionJson = input.workflowDefinitionJson;

      if (!workflowDefinitionHasLinearTask(workflowDefinitionJson)) {
        throw new Error('Workflow draft must contain start -> userTask -> end');
      }

      await fulfillGraphQl(route, {
        updateApprovalTemplateDraft: readTemplateVersion({
          formDefinitionVersionId,
          initiatorPolicyCel: templateInitiatorPolicyCel,
          publishedAt: templatePublishedAt,
          status: templateStatus,
          workflowDefinitionJson,
        }),
      });
      return;
    }

    if (query.includes('mutation PublishApprovalTemplateVersion')) {
      if (options.publishError) {
        await route.fulfill({
          contentType: 'application/json',
          json: { data: null, errors: [{ message: options.publishError }] },
          status: 200,
        });
        return;
      }

      templateCurrentVersionId = TEMPLATE_VERSION_ID;
      templateStatus = 'PUBLISHED';
      templatePublishedAt = UPDATED_AT;
      await fulfillGraphQl(route, {
        publishApprovalTemplateVersion: readTemplateVersion({
          formDefinitionVersionId,
          initiatorPolicyCel: templateInitiatorPolicyCel,
          publishedAt: templatePublishedAt,
          status: templateStatus,
          workflowDefinitionJson,
        }),
      });
      return;
    }

    if (query.includes('mutation DryRunApprovalWorkflow')) {
      await fulfillGraphQl(route, {
        dryRunApprovalWorkflow: {
          errors: [],
          steps: [
            {
              assigneeMemberId: null,
              edgeDefault: null,
              edgeId: null,
              edgeLabel: null,
              edgeMatched: null,
              edgeReason: null,
              entryCondition: null,
              entryConditionMatched: null,
              id: 'dry-run-step-1',
              message: '節點條件通過。',
              nodeId: 'start',
              nodeLabel: '開始',
              nodeType: 'startEvent',
              status: 'PASSED',
            },
            {
              assigneeMemberId: 'member-001',
              edgeDefault: true,
              edgeId: 'edge_gateway_default',
              edgeLabel: '其他情況',
              edgeMatched: true,
              edgeReason: '其他條件不符合時採用預設路徑。',
              entryCondition: 'form.amount > 0',
              entryConditionMatched: true,
              id: 'dry-run-step-2',
              message: '將建立待簽任務。',
              nodeId: 'task_default',
              nodeLabel: '一般簽核',
              nodeType: 'userTask',
              status: 'WAITING',
            },
            ...(options.dryRunAssignees ?? []).map((assignee, index) => ({
              assigneeMemberId: assignee,
              edgeDefault: null,
              edgeId: null,
              edgeLabel: null,
              edgeMatched: null,
              edgeReason: null,
              entryCondition: null,
              entryConditionMatched: null,
              id: `dry-run-assignee-${index}`,
              message: '將建立待簽任務。',
              nodeId: `task_assignee_${index}`,
              nodeLabel: `指派節點 ${index + 1}`,
              nodeType: 'userTask',
              status: 'WAITING',
            })),
          ],
          valid: true,
        },
      });
      return;
    }

    if (
      query.includes('query EnabledSlaTimeoutActions') &&
      options.enabledSlaTimeoutActions !== null
    ) {
      await fulfillGraphQl(route, {
        enabledSlaTimeoutActions: options.enabledSlaTimeoutActions ?? [
          'REMIND',
          'AUTO_APPROVE',
          'ESCALATE',
          'TERMINATE_INSTANCE',
        ],
      });
      return;
    }

    await fulfillGraphQl(route, {});
  });
}

function readTemplateVersion({
  formDefinitionVersionId,
  initiatorPolicyCel,
  publishedAt,
  status,
  workflowDefinitionJson,
}: {
  readonly formDefinitionVersionId: string | null;
  readonly initiatorPolicyCel?: string | null;
  readonly publishedAt: string | null;
  readonly status: 'DRAFT' | 'PUBLISHED';
  readonly workflowDefinitionJson: string;
}): Readonly<Record<string, unknown>> {
  return {
    archivedAt: null,
    formDefinitionVersionId,
    id: TEMPLATE_VERSION_ID,
    initiatorPolicyCel: initiatorPolicyCel ?? null,
    notificationConfigJson: null,
    publishedAt,
    slaDefaultsJson: null,
    status,
    updatedAt: UPDATED_AT,
    version: 1,
    workflowDefinitionJson,
  };
}

function readEmptyWorkflowDefinition(): Readonly<Record<string, unknown>> {
  return {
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
  };
}

function readLegacyWorkflowDefinition(): Readonly<Record<string, unknown>> {
  return {
    edges: [
      { id: 'edge-start-task', source: 'start', target: 'task_review' },
      { id: 'edge-task-end', source: 'task_review', target: 'end' },
    ],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 80, y: 160 },
        type: 'startEvent',
      },
      {
        data: {
          approverResolver: { memberIds: ['member-001'], type: 'DIRECT' },
          decisionPolicy: { type: 'SINGLE' },
          label: '簽核節點',
          returnBehavior: {
            allowReturn: true,
            allowedTargets: 'INITIATOR',
          },
          triggerMode: 'AND',
        },
        id: 'task_review',
        position: { x: 320, y: 160 },
        type: 'userTask',
      },
      {
        data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
        id: 'end',
        position: { x: 560, y: 160 },
        type: 'endEvent',
      },
    ],
  };
}

function readWorkflowDefinitionWithDecisionPolicy(
  decisionPolicy: Readonly<Record<string, unknown>> | null,
): Readonly<Record<string, unknown>> {
  return {
    // `WorkflowEdge.data` is required by the schema, and `readEdgeSnapshot`
    // dereferences it without a guard, so omitting it crashes the designer at
    // runtime rather than failing a type check.
    // The node id has to keep the `userTask_` prefix that `createWorkflowNode`
    // produces: the draft mock rejects any graph without a start → userTask_ →
    // end path.
    edges: [
      {
        data: {},
        id: 'edge-start-task',
        source: 'start',
        target: 'userTask_1',
      },
      { data: {}, id: 'edge-task-end', source: 'userTask_1', target: 'end' },
    ],
    meta: { schemaVersion: 1 },
    nodes: [
      {
        data: { label: '開始' },
        id: 'start',
        position: { x: 80, y: 160 },
        type: 'startEvent',
      },
      {
        data: {
          allowAddSigner: false,
          allowReject: true,
          allowTransfer: true,
          approverResolver: {
            memberIds: ['member-001', 'member-002'],
            type: 'DIRECT',
          },
          // A `null` argument omits the key entirely, reproducing templates
          // written before `decisionPolicy` existed.
          ...(decisionPolicy === null ? {} : { decisionPolicy }),
          label: '簽核節點',
          returnBehavior: { allowReturn: true, allowedTargets: 'INITIATOR' },
          triggerMode: 'AND',
        },
        id: 'userTask_1',
        position: { x: 320, y: 160 },
        type: 'userTask',
      },
      {
        data: { endState: 'APPROVED', label: '完成', triggerMode: 'AND' },
        id: 'end',
        position: { x: 560, y: 160 },
        type: 'endEvent',
      },
    ],
  };
}

function readWorkflowDefinitionWithResolver(
  approverResolver: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const definition = readWorkflowDefinitionWithDecisionPolicy({
    type: 'SINGLE',
  });
  const nodes = Array.isArray(definition.nodes) ? definition.nodes : [];

  return {
    ...definition,
    nodes: nodes.map((node: unknown) =>
      isRecord(node) && node.type === 'userTask' && isRecord(node.data)
        ? { ...node, data: { ...node.data, approverResolver } }
        : node,
    ),
  };
}

function readOrganizationDashboardData(): Readonly<Record<string, unknown>> {
  return {
    managerResolutions: [],
    memberships: [
      readMembership({
        id: 'membership-ceo',
        memberId: 'member-001',
        orgUnitId: 'org-hq',
        positionId: 'position-ceo',
      }),
      readMembership({
        id: 'membership-finance-manager',
        memberId: 'member-101',
        orgUnitId: 'org-finance',
        positionId: 'position-department-head',
      }),
      readMembership({
        id: 'membership-ap-specialist',
        memberId: 'member-102',
        orgUnitId: 'org-finance-ap',
        positionId: 'position-ap-specialist',
      }),
    ],
    organizationSummary: {
      managerResolutionCount: 0,
      membershipCount: 0,
      orgUnitCount: 3,
      positionCount: 3,
    },
    orgUnits: [
      readOrgUnit({
        code: 'BPM-HQ',
        id: 'org-hq',
        name: 'Rytass 總管理處',
        parentId: null,
        path: 'org.hq',
        type: 'COMPANY',
      }),
      readOrgUnit({
        code: 'FIN-TW',
        id: 'org-finance',
        name: '財務部',
        parentId: 'org-hq',
        path: 'org.hq.finance',
        type: 'DEPARTMENT',
      }),
      readOrgUnit({
        code: 'FIN-AP',
        id: 'org-finance-ap',
        name: '應付帳款組',
        parentId: 'org-finance',
        path: 'org.hq.finance.ap',
        type: 'TEAM',
      }),
    ],
    positions: [
      readPosition({
        code: 'CEO',
        id: 'position-ceo',
        level: 100,
        name: '執行長',
      }),
      readPosition({
        code: 'DEPARTMENT_HEAD',
        id: 'position-department-head',
        level: 80,
        name: '部門主管',
      }),
      readPosition({
        code: 'AP_SPECIALIST',
        id: 'position-ap-specialist',
        level: 40,
        name: '應付帳款專員',
      }),
    ],
  };
}

function readMembership({
  id,
  memberId,
  orgUnitId,
  positionId,
}: {
  readonly id: string;
  readonly memberId: string;
  readonly orgUnitId: string;
  readonly positionId: string;
}): Readonly<Record<string, unknown>> {
  return {
    createdAt: UPDATED_AT,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    id,
    isPrimary: true,
    memberId,
    orgUnitId,
    positionId,
    updatedAt: UPDATED_AT,
  };
}

function readOrgUnit({
  code,
  id,
  name,
  parentId,
  path,
  type,
}: {
  readonly code: string;
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly path: string;
  readonly type: string;
}): Readonly<Record<string, unknown>> {
  return {
    code,
    createdAt: UPDATED_AT,
    deletedAt: null,
    id,
    name,
    parentId,
    path,
    type,
    updatedAt: UPDATED_AT,
  };
}

function readPosition({
  code,
  id,
  level,
  name,
}: {
  readonly code: string;
  readonly id: string;
  readonly level: number;
  readonly name: string;
}): Readonly<Record<string, unknown>> {
  return {
    code,
    createdAt: UPDATED_AT,
    id,
    level,
    name,
    updatedAt: UPDATED_AT,
  };
}

function readFirstUserTaskData(
  workflowDefinitionJson: string,
): Readonly<Record<string, unknown>> {
  const parsedValue = JSON.parse(workflowDefinitionJson) as unknown;

  if (!isRecord(parsedValue) || !Array.isArray(parsedValue.nodes)) {
    throw new Error('Workflow definition nodes are invalid');
  }

  const userTask = parsedValue.nodes.find(
    (node): node is Readonly<Record<string, unknown>> =>
      isRecord(node) && node.type === 'userTask',
  );

  if (!isRecord(userTask) || !isRecord(userTask.data)) {
    throw new Error('Workflow definition must contain a user task');
  }

  return userTask.data;
}

function readFirstUserTaskResolver(
  workflowDefinitionJson: string,
): Readonly<Record<string, unknown>> {
  const parsedValue = JSON.parse(workflowDefinitionJson) as unknown;

  if (!isRecord(parsedValue) || !Array.isArray(parsedValue.nodes)) {
    throw new Error('Workflow definition nodes are invalid');
  }

  const userTask = parsedValue.nodes.find(
    (node): node is Readonly<Record<string, unknown>> =>
      isRecord(node) && node.type === 'userTask',
  );

  if (!isRecord(userTask) || !isRecord(userTask.data)) {
    throw new Error('Workflow definition must contain a user task');
  }

  if (!isRecord(userTask.data.approverResolver)) {
    throw new Error('User task approver resolver is invalid');
  }

  return userTask.data.approverResolver;
}

/**
 * Reads the QUORUM threshold back out of a captured `onDraftUpdate` payload,
 * or `undefined` if it isn't there yet (still `null`) or isn't a QUORUM
 * policy. Used to `expect.poll` on the *value* a save is expected to produce
 * rather than on mere non-nullness — a test that only waits for `savedData
 * !== null` can resolve against an earlier save's callback that lands late,
 * which reads as the previous value rather than waiting for the next one.
 */
function readSavedQuorumThreshold(
  savedData: Readonly<Record<string, unknown>> | null,
): number | undefined {
  if (!isRecord(savedData) || !isRecord(savedData.decisionPolicy)) {
    return undefined;
  }

  const threshold = savedData.decisionPolicy.threshold;

  return typeof threshold === 'number' ? threshold : undefined;
}

function workflowDefinitionHasLinearTask(
  workflowDefinitionJson: string,
): boolean {
  const parsedValue = JSON.parse(workflowDefinitionJson) as unknown;

  if (
    !isRecord(parsedValue) ||
    !Array.isArray(parsedValue.edges) ||
    !Array.isArray(parsedValue.nodes)
  ) {
    return false;
  }

  const edges = parsedValue.edges.filter(isWorkflowEdgeRecord);
  const userTaskIds = parsedValue.nodes
    .filter(
      (node): node is Readonly<Record<string, unknown>> =>
        isRecord(node) && node.type === 'userTask',
    )
    .flatMap((node): readonly string[] =>
      typeof node.id === 'string' ? [node.id] : [],
    );

  return (
    edges.some(
      (edge) => edge.source === 'start' && userTaskIds.includes(edge.target),
    ) &&
    edges.some(
      (edge) => userTaskIds.includes(edge.source) && edge.target === 'end',
    )
  );
}

function isWorkflowEdgeRecord(
  value: unknown,
): value is Readonly<{ source: string; target: string }> {
  return (
    isRecord(value) &&
    typeof value.source === 'string' &&
    typeof value.target === 'string'
  );
}

// Resolves a gated `MemberOptions` request and waits for its response to
// actually reach the page, so the caller can rely on the request/response
// cycle having genuinely completed rather than racing an assertion against
// whenever React happens to re-render.
async function resolveMemberSearch(
  page: Page,
  pendingSearches: Map<string, readonly (() => void)[]>,
  searchText: string,
): Promise<void> {
  // Queued per search text, and consumed here, because the same text can be
  // in flight more than once: AutoComplete re-issues `onSearch('')` on blur
  // and on clear. Keying a single resolver per text let the second request
  // overwrite the first, stranding it forever — the spec would then hang to
  // the Playwright timeout instead of failing with a readable message.
  const [resolve, ...rest] = pendingSearches.get(searchText) ?? [];

  if (!resolve) {
    throw new Error(`No pending MemberOptions request for "${searchText}"`);
  }

  if (rest.length > 0) {
    pendingSearches.set(searchText, rest);
  } else {
    pendingSearches.delete(searchText);
  }

  const responsePromise = page.waitForResponse((response): boolean => {
    if (!response.url().includes('/graphql')) {
      return false;
    }

    const body = response.request().postDataJSON() as {
      query?: string;
      variables?: { searchText?: string };
    } | null;

    return (
      Boolean(body?.query?.includes('query MemberOptions')) &&
      readOptionalString(body?.variables?.searchText) === searchText
    );
  });

  resolve();
  await responsePromise;
}

function readGraphQlPayload(route: Route): GraphQlPayload {
  const payload = route.request().postDataJSON() as unknown;

  if (!isRecord(payload) || typeof payload.query !== 'string') {
    throw new Error('GraphQL request payload is invalid');
  }

  return {
    query: payload.query,
    variables: isRecord(payload.variables) ? payload.variables : undefined,
  };
}

function readUpdateTemplateDraftInput(
  value: unknown,
): UpdateTemplateDraftInput {
  if (
    !isRecord(value) ||
    typeof value.workflowDefinitionJson !== 'string' ||
    (typeof value.formDefinitionVersionId !== 'string' &&
      value.formDefinitionVersionId !== null)
  ) {
    throw new Error('UpdateApprovalTemplateDraft input is invalid');
  }

  return {
    formDefinitionVersionId: value.formDefinitionVersionId,
    initiatorPolicyCel:
      typeof value.initiatorPolicyCel === 'string'
        ? value.initiatorPolicyCel
        : null,
    workflowDefinitionJson: value.workflowDefinitionJson,
  };
}

function readStringArray(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readOptionalString(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function memberMatchesSearchText(
  member: Readonly<{ email: string; memberId: string; name: string }>,
  searchText: string,
): boolean {
  if (!searchText) {
    return true;
  }

  return [member.email, member.memberId, member.name].some((value) =>
    value.toLowerCase().includes(searchText),
  );
}

async function fulfillGraphQl(
  route: Route,
  data: Readonly<Record<string, unknown>>,
): Promise<void> {
  await route.fulfill({
    contentType: 'application/json',
    json: { data },
    status: 200,
  });
}

// The 新增關卡 menu on the canvas replaces the old palette buttons.
async function addStage(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: '新增關卡' }).click();
  await page.getByRole('option', { name }).click();
}

// The 簽核人 tab splits the approver sources into three groups; the radios
// under the group switch are the sources of the group shown.
const APPROVER_SOURCE_GROUPS: Readonly<Record<string, string>> = {
  表單欄位指定: '申請內容',
  指定會員: '指定對象',
  指定組織主管: '組織關係',
  全公司職位: '指定對象',
  組織內職位: '指定對象',
};

async function pickApproverSource(page: Page, name: string): Promise<void> {
  await page
    .getByRole('radiogroup', { name: '簽核人來源分類' })
    .getByRole('radio', { name: APPROVER_SOURCE_GROUPS[name] })
    .check({ force: true });
  await page
    .getByRole('radiogroup', { exact: true, name: '簽核人來源' })
    .getByRole('radio', { name })
    .check({ force: true });
}

// The five tabs of an approval stage's panel: 簽核人, 通過方式, 退回與權限, 時效, 進階.
async function openInspectorTab(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { exact: true, name }).click();
}

// 例外處理 rows open their editor from the row's edit button.
async function openExceptionEditor(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: `編輯：${title}` }).click();
}

// A new approval node starts on 發起人主管; tests of the member picker switch
// to 指定會員 first (the node then has no approver yet).
async function switchApproverToDirectMembers(page: Page): Promise<void> {
  await pickApproverSource(page, '指定會員');
  await expect(
    page.getByRole('radio', { checked: true, name: '指定會員' }),
  ).toBeVisible();
}

// Mezzanine's Select opens its options below the trigger and never flips
// (`flip` defaults to false), in a portal outside the panel's scroll box. A
// trigger that a plain click leaves at the bottom edge therefore opens options
// no scrolling can reach. Centre it first, the way a user scrolls to a field
// before opening it.
async function openSelectCentred(trigger: Locator): Promise<void> {
  await trigger.evaluate((element): void => {
    element.scrollIntoView({ block: 'center' });
  });
  await trigger.click();
}

async function clickDropdownOption(page: Page, text: string): Promise<void> {
  const option = page
    .locator('[role="option"]')
    .filter({ hasText: text })
    .first();

  await expect(option).toBeVisible();
  await option.evaluate((element): void => {
    const mouseEventOptions: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
    };

    element.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
      }),
    );
    element.dispatchEvent(new MouseEvent('mousedown', mouseEventOptions));
    element.dispatchEvent(new MouseEvent('mouseup', mouseEventOptions));
    element.dispatchEvent(new MouseEvent('click', mouseEventOptions));
  });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}
