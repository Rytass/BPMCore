import { expect, test } from '@playwright/test';
import {
  collectLayoutFindings,
  loginSeedMember,
  openAndSettle,
  readSampleIds,
  waitForStableLayout,
} from './_helpers/layout';

/**
 * Layout regression gate (RWD plan). Every page is opened read-only at 1440,
 * 1280, 1080, 768 and 390 (860 high) and must have no sideways overflow (tables
 * included), no overlapping flex/grid siblings, a visible pagination bar on
 * list pages that does not scroll with the columns, and clickable header
 * actions. Designer tabs run the same probes at every width.
 *
 * Runs against any deployment: E2E_BASE_URL (client) and, when the API is on
 * another origin, E2E_API_URL. Logs in with the seeded `member-001` test
 * account and never writes data.
 */

interface PageCase {
  /** Primary header actions that must render and accept a click. */
  readonly headerActions?: readonly string[];
  readonly listPage?: boolean;
  readonly name: string;
  readonly paginationRequired?: boolean;
  readonly path: string;
}

const WORKSPACE_PAGES: readonly PageCase[] = [
  { name: 'dashboard', path: '/dashboard' },
  {
    headerActions: ['發起簽核'],
    listPage: true,
    name: 'inbox',
    paginationRequired: true,
    path: '/inbox',
  },
  { listPage: true, name: 'sent', paginationRequired: true, path: '/sent' },
  { listPage: true, name: 'cc', paginationRequired: true, path: '/cc' },
  { listPage: true, name: 'search', paginationRequired: true, path: '/search' },
  {
    headerActions: ['建立代理'],
    listPage: true,
    name: 'delegations',
    path: '/delegations',
  },
  {
    headerActions: ['建立模板', '管理分類'],
    listPage: true,
    name: 'templates',
    paginationRequired: true,
    path: '/templates',
  },
  {
    headerActions: ['建立分類'],
    listPage: true,
    name: 'template categories',
    path: '/templates/categories',
  },
  { name: 'new instance', path: '/instances/new' },
  { listPage: true, name: 'admin orgs', path: '/admin/orgs' },
  { listPage: true, name: 'admin users', path: '/admin/users' },
  {
    headerActions: ['建立代理'],
    listPage: true,
    name: 'admin delegations',
    path: '/admin/delegations',
  },
  {
    headerActions: ['新增端點'],
    listPage: true,
    name: 'admin webhook endpoints',
    path: '/admin/webhook-endpoints',
  },
  {
    listPage: true,
    name: 'admin stuck instances',
    path: '/admin/stuck-instances',
  },
  {
    name: 'notification settings',
    path: '/settings/notifications',
  },
];

/** List pages that turn into card lists (no table) at phone width. */
const CARD_LIST_PATHS: readonly string[] = [
  '/inbox',
  '/sent',
  '/cc',
  '/search',
  '/delegations',
  '/templates',
  '/templates/categories',
  '/admin/users',
  '/admin/delegations',
  '/admin/webhook-endpoints',
  '/admin/stuck-instances',
];

const DESIGNER_TABS = ['basics', 'form', 'flow', 'access', 'publish'] as const;

const VIEWPORTS = [1440, 1280, 1080, 768, 390] as const;

/** Phone width: card lists. */
const PHONE_WIDTH = 390;

/**
 * Widest gated viewport whose case actions sit in the bottom bar: beside the
 * open rail a 1080px screen leaves the page about 800px.
 */
const ACTION_BAR_MAX_WIDTH = 1080;

for (const width of VIEWPORTS) {
  test.describe(`layout overflow at ${width}px`, () => {
    test.use({ viewport: { height: 860, width } });

    test.beforeEach(async ({ page }): Promise<void> => {
      await loginSeedMember(page);
    });

    for (const pageCase of WORKSPACE_PAGES) {
      test(`${pageCase.name} (${pageCase.path})`, async ({
        page,
      }): Promise<void> => {
        await openAndSettle(
          page,
          pageCase.path,
          page.locator('.mzn-page-header'),
        );

        expect(
          await collectLayoutFindings(page, {
            headerActions: pageCase.headerActions,
            listPage: pageCase.listPage,
            paginationRequired: pageCase.paginationRequired,
          }),
        ).toEqual([]);

        if (width === PHONE_WIDTH && CARD_LIST_PATHS.includes(pageCase.path)) {
          await expect(page.locator('table:visible')).toHaveCount(0);
        }
      });
    }

    for (const tabName of ['職位', '會員歸屬', '簽核主管']) {
      test(`admin orgs tab ${tabName}`, async ({ page }): Promise<void> => {
        await openAndSettle(
          page,
          '/admin/orgs',
          page.locator('.mzn-page-header'),
        );
        await page.getByText(tabName, { exact: true }).first().click();
        await waitForStableLayout(page);

        expect(await collectLayoutFindings(page)).toEqual([]);
      });
    }

    test('instance detail', async ({ page }): Promise<void> => {
      const { instanceId } = await readSampleIds(page);

      test.skip(instanceId === null, 'no instance to open');

      await openAndSettle(
        page,
        `/instances/${instanceId}`,
        page.locator('.mzn-page-header'),
      );

      expect(await collectLayoutFindings(page)).toEqual([]);
    });

    test('case waiting for the member', async ({ page }): Promise<void> => {
      await openAndSettle(page, '/inbox', page.locator('.mzn-page-header'));

      const open = page.getByRole('button', { exact: true, name: '處理' });

      test.skip((await open.count()) === 0, 'no task waiting for the member');

      await open.first().click();
      await page.waitForURL(/\/instances\//);
      await waitForStableLayout(page);

      expect(await collectLayoutFindings(page)).toEqual([]);

      const bar = page.locator('[data-instance-action-bar]');

      if (width > ACTION_BAR_MAX_WIDTH) {
        await expect(bar).toHaveCount(0);

        return;
      }

      // On a phone or tablet the bar has to be in view before any scrolling.
      await expect(bar).toBeInViewport({ ratio: 1 });
      await bar.getByRole('button', { name: '同意' }).click({ trial: true });
    });

    // The flow canvas mounts later here than when the URL names its tab.
    test('template designer flow tab opened from another tab', async ({
      page,
    }): Promise<void> => {
      const { templateId } = await readSampleIds(page);

      test.skip(templateId === null, 'no template to open');

      await openAndSettle(page, `/templates/${templateId}/designer?tab=basics`);
      // The tab also carries a count when the flow has problems to fix.
      await page.getByRole('button', { name: /^簽核流程( \d+)?$/u }).click();
      await page.locator('.react-flow').waitFor();
      await waitForStableLayout(page);

      expect(await collectLayoutFindings(page)).toEqual([]);

      // Up to a 1080px screen the properties sit in a drawer behind this
      // button; a 1280px laptop keeps the panel beside the canvas.
      await expect(
        page.getByRole('button', { exact: true, name: '屬性' }),
      ).toHaveCount(width <= 1080 ? 1 : 0);
    });

    for (const tab of DESIGNER_TABS) {
      test(`template designer tab ${tab}`, async ({ page }): Promise<void> => {
        const { templateId } = await readSampleIds(page);

        test.skip(templateId === null, 'no template to open');

        await openAndSettle(
          page,
          `/templates/${templateId}/designer?tab=${tab}`,
        );

        const findings = await collectLayoutFindings(page);

        // The access matrix has one column per stage, so it scrolls sideways
        // by design (its field column stays fixed).
        expect(
          tab === 'access'
            ? findings.filter((finding) => !finding.includes('[table-scroll]'))
            : findings,
        ).toEqual([]);
      });
    }
  });
}
