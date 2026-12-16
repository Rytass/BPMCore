import { expect, test } from '@playwright/test';
import {
  collectLayoutFindings,
  loginSeedMember,
  openAndSettle,
  readSampleIds,
  waitForStableLayout,
} from './_helpers/layout';

/**
 * Layout regression gate (RWD P0). Every page is opened read-only at 1440 and
 * 1280 (860 high) and must have no sideways overflow (tables included), no
 * overlapping flex/grid siblings, a visible pagination bar on list pages and
 * clickable header actions. Designer tabs run the same probes.
 *
 * Runs against any deployment: E2E_BASE_URL (client) and, when the API is on
 * another origin, E2E_API_URL. Logs in with the seeded `member-001` test
 * account and never writes data.
 */

interface PageCase {
  readonly name: string;
  readonly paginationRequired?: boolean;
  readonly path: string;
}

const WORKSPACE_PAGES: readonly PageCase[] = [
  { name: 'dashboard', path: '/dashboard' },
  { name: 'inbox', paginationRequired: true, path: '/inbox' },
  { name: 'sent', paginationRequired: true, path: '/sent' },
  { name: 'cc', paginationRequired: true, path: '/cc' },
  { name: 'search', paginationRequired: true, path: '/search' },
  { name: 'delegations', path: '/delegations' },
  { name: 'templates', paginationRequired: true, path: '/templates' },
  { name: 'template categories', path: '/templates/categories' },
  { name: 'new instance', path: '/instances/new' },
  { name: 'admin orgs', path: '/admin/orgs' },
  { name: 'admin users', path: '/admin/users' },
  { name: 'admin delegations', path: '/admin/delegations' },
  { name: 'admin webhook endpoints', path: '/admin/webhook-endpoints' },
  { name: 'admin stuck instances', path: '/admin/stuck-instances' },
  { name: 'notification settings', path: '/settings/notifications' },
];

const DESIGNER_TABS = ['basics', 'form', 'flow', 'access', 'publish'] as const;

const VIEWPORTS = [1440, 1280] as const;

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
