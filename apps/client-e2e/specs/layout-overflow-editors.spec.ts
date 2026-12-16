import { expect, type Page, test } from '@playwright/test';
import { loginSeedMember, openAndSettle } from './_helpers/layout';

/**
 * Edit-dialog gate (RWD P3). Every create/edit dialog is opened read-only at
 * 1440, 1080, 768 and 390, must not overflow sideways, must keep its confirm
 * and cancel buttons inside the screen, and must close on cancel. Nothing is
 * submitted. Runs against any deployment (E2E_BASE_URL / E2E_API_URL) with the
 * seeded `member-001` account.
 */

interface EditorCase {
  /** Footer button that closes the dialog without saving. Default 取消. */
  readonly cancelName?: string;
  /** Clicks whatever opens the dialog, after the page is ready. */
  readonly open: (page: Page) => Promise<void>;
  readonly name: string;
  readonly path: string;
  /** Visible dialog heading. */
  readonly title: string;
}

async function openOrgsTab(page: Page, tabName: string): Promise<void> {
  await page.getByText(tabName, { exact: true }).first().click();
}

const EDITORS: readonly EditorCase[] = [
  {
    cancelName: '關閉',
    name: 'member detail',
    open: (page) => page.getByRole('button', { name: '檢視' }).first().click(),
    path: '/admin/users',
    title: '基本資料',
  },
  {
    name: 'org unit',
    open: (page) =>
      page.getByRole('button', { name: '新增組織' }).first().click(),
    path: '/admin/orgs',
    title: '新增組織',
  },
  {
    name: 'position',
    open: async (page) => {
      await openOrgsTab(page, '職位');
      await page.getByRole('button', { name: '新增職位' }).first().click();
    },
    path: '/admin/orgs',
    title: '新增職位',
  },
  {
    name: 'membership',
    open: async (page) => {
      await openOrgsTab(page, '會員歸屬');
      await page.getByRole('button', { name: '新增歸屬' }).first().click();
    },
    path: '/admin/orgs',
    title: '新增會員歸屬',
  },
  {
    name: 'manager rule',
    open: async (page) => {
      await openOrgsTab(page, '簽核主管');
      await page.getByRole('button', { name: '新增主管規則' }).first().click();
    },
    path: '/admin/orgs',
    title: '新增主管規則',
  },
  {
    name: 'admin delegation',
    open: (page) =>
      page.getByRole('button', { name: '建立代理' }).first().click(),
    path: '/admin/delegations',
    title: '建立代理',
  },
  {
    name: 'my delegation',
    open: (page) =>
      page.getByRole('button', { name: '建立代理' }).first().click(),
    path: '/delegations',
    title: '建立個人代理',
  },
  {
    name: 'template category',
    open: (page) =>
      page.getByRole('button', { name: '建立分類' }).first().click(),
    path: '/templates/categories',
    title: '建立分類',
  },
  {
    name: 'webhook endpoint',
    open: (page) =>
      page.getByRole('button', { name: '新增端點' }).first().click(),
    path: '/admin/webhook-endpoints',
    title: '新增 Webhook 端點',
  },
  {
    name: 'create template',
    open: (page) =>
      page.getByRole('button', { name: '建立模板' }).first().click(),
    path: '/templates',
    title: '建立模板',
  },
];

const VIEWPORTS = [1440, 1080, 768, 390] as const;

/** Elements of the dialog that stick out past the dialog or the screen. */
async function findDialogOverflow(page: Page): Promise<readonly string[]> {
  return page.evaluate((): string[] => {
    const dialog = document.querySelector<HTMLElement>('.mzn-modal');

    if (!dialog) return ['dialog missing'];

    const screenWidth = document.documentElement.clientWidth;
    const found: string[] = [];
    const frame = dialog.getBoundingClientRect();

    if (frame.left < -1 || frame.right > screenWidth + 1) {
      found.push(`dialog outside the screen: ${frame.left}..${frame.right}`);
    }

    for (const element of [
      dialog,
      ...dialog.querySelectorAll<HTMLElement>('*'),
    ]) {
      const rect = element.getBoundingClientRect();

      if (rect.width === 0 || rect.height === 0) continue;

      const style = getComputedStyle(element);
      const clips = style.overflowX !== 'visible';

      // A few pixels of icon box inside a text field are not a layout bug.
      if (!clips && element.scrollWidth > element.clientWidth + 4) {
        found.push(
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)}: scrollWidth ${element.scrollWidth} > clientWidth ${element.clientWidth}`,
        );
      }

      if (rect.right > Math.min(frame.right, screenWidth) + 1) {
        found.push(
          `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 60)} right ${Math.round(rect.right)} past ${Math.round(Math.min(frame.right, screenWidth))}`,
        );
      }
    }

    return found;
  });
}

for (const width of VIEWPORTS) {
  test.describe(`edit dialogs at ${width}px`, () => {
    test.use({ viewport: { height: 860, width } });

    test.beforeEach(async ({ page }): Promise<void> => {
      await loginSeedMember(page);
    });

    for (const editor of EDITORS) {
      test(editor.name, async ({ page }): Promise<void> => {
        await openAndSettle(
          page,
          editor.path,
          page.locator('.mzn-page-header'),
        );
        await editor.open(page);

        const dialog = page.locator('.mzn-modal').first();

        await expect(dialog).toBeVisible();
        await expect(dialog.getByText(editor.title).first()).toBeVisible();
        // A member picker takes focus and opens its list over the footer;
        // click the heading to close it before probing the buttons.
        await dialog.getByText(editor.title).first().click();
        await page.waitForTimeout(400);

        expect(await findDialogOverflow(page)).toEqual([]);

        const buttons = dialog.locator('.mzn-modal__footer button');
        const screen = page.viewportSize();

        expect(await buttons.count()).toBeGreaterThan(0);

        for (const button of await buttons.all()) {
          await expect(button).toBeVisible();

          const box = await button.boundingBox();

          expect(box).not.toBeNull();
          expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
          expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
            screen?.width ?? 0,
          );
          expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
            screen?.height ?? 0,
          );
        }

        await dialog
          .getByRole('button', { name: editor.cancelName ?? '取消' })
          .first()
          .click();
        await expect(page.locator('.mzn-modal')).toHaveCount(0);
      });
    }
  });
}
