import { expect, test } from '@playwright/test';
import {
  collectLayoutFindings,
  loginSeedMember,
  openAndSettle,
  readSampleIds,
  waitForStableLayout,
} from './_helpers/layout';

/**
 * Layout regression gate (RWD P0/P1). Every page is opened read-only at 1440,
 * 1280, 1080 and 768 (860 high) and must have no sideways overflow (tables
 * included), no overlapping flex/grid siblings, a visible pagination bar on
 * list pages that does not scroll with the columns, and clickable header
 * actions. Designer tabs run the same probes at every width, 390 included
 * (see the phone block below).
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

const DESIGNER_TABS = ['basics', 'form', 'flow', 'access', 'publish'] as const;

const VIEWPORTS = [1440, 1280, 1080, 768] as const;

// P2 brings the list pages in at phone width; the placeholder keeps the gap
// visible.
test.describe('layout overflow at 390px', () => {
  test.fixme('list pages and the shell at phone width (P2)', () => undefined);
});

// Designer tabs and settings at phone width (RWD P3).
test.describe('layout overflow of the designer and settings at 390px', () => {
  test.use({ viewport: { height: 860, width: 390 } });

  test.beforeEach(async ({ page }): Promise<void> => {
    await loginSeedMember(page);
  });

  test('notification settings (/settings/notifications)', async ({
    page,
  }): Promise<void> => {
    await openAndSettle(
      page,
      '/settings/notifications',
      page.locator('.mzn-page-header'),
    );

    expect(await collectLayoutFindings(page)).toEqual([]);
  });

  for (const tab of DESIGNER_TABS) {
    test(`template designer tab ${tab}`, async ({ page }): Promise<void> => {
      const { templateId } = await readSampleIds(page);

      test.skip(templateId === null, 'no template to open');

      await openAndSettle(page, `/templates/${templateId}/designer?tab=${tab}`);

      expect(await collectLayoutFindings(page)).toEqual([]);
    });
  }
});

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

    for (const tab of DESIGNER_TABS) {
      test(`template designer tab ${tab}`, async ({ page }): Promise<void> => {
        const { templateId } = await readSampleIds(page);

        test.skip(templateId === null, 'no template to open');

        await openAndSettle(
          page,
          `/templates/${templateId}/designer?tab=${tab}`,
        );

        expect(await collectLayoutFindings(page)).toEqual([]);
      });
    }
  });
}
