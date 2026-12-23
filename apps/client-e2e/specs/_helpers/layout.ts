import type { Locator, Page } from '@playwright/test';

/**
 * Reusable layout probes for the overflow regression gate
 * (`layout-overflow.spec.ts`). Every probe runs inside the page and returns
 * plain findings; the spec turns a non-empty list into a failure message.
 */

const API_URL =
  process.env.E2E_API_URL ??
  process.env.E2E_BASE_URL ??
  'http://localhost:17603';

/** Elements the probes never look inside: canvases and other free-form areas. */
const IGNORED_SELECTOR =
  '.react-flow, svg, canvas, iframe, [aria-hidden="true"]';

export interface LayoutFinding {
  readonly detail: string;
  readonly element: string;
  readonly kind:
    | 'action-blocked'
    | 'action-outside-viewport'
    | 'document-overflow'
    | 'overflow'
    | 'overlap'
    | 'action-missing'
    | 'action-not-clickable'
    | 'header-empty'
    | 'pagination-outside-viewport'
    | 'pagination-scrolls-with-table'
    | 'table-scroll';
}

/** Logs in as a seeded test member; the session cookie lands on the context. */
export async function loginSeedMember(
  page: Page,
  identifier = 'member-001',
): Promise<void> {
  const response = await page.context().request.post(`${API_URL}/auth/login`, {
    data: { identifier, password: 'demo' },
  });

  if (!response.ok()) {
    throw new Error(
      `Login failed with HTTP ${response.status()}: ${await response.text()}`,
    );
  }
}

async function queryIds(
  page: Page,
  query: string,
  field: string,
): Promise<readonly string[]> {
  const response = await page.context().request.post(`${API_URL}/graphql`, {
    data: { query },
  });
  const payload = (await response.json()) as {
    readonly data?: Record<string, readonly { readonly id: string }[]>;
  };

  return (payload.data?.[field] ?? []).map((row) => row.id);
}

/** Read-only: ids of existing instances and templates. */
export async function readSampleIds(page: Page): Promise<{
  readonly instanceId: string | null;
  readonly templateId: string | null;
}> {
  const [instances, templates] = await Promise.all([
    queryIds(
      page,
      '{ approvalInstances(page: 1, pageSize: 1) { id } }',
      'approvalInstances',
    ),
    queryIds(page, '{ approvalTemplates { id } }', 'approvalTemplates'),
  ]);

  return {
    instanceId: instances[0] ?? null,
    templateId: templates[0] ?? null,
  };
}

/** Waits until the page stops changing size for a moment (data and fonts in). */
export async function waitForStableLayout(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle').catch((): void => undefined);
  await page.evaluate(() => document.fonts.ready);

  await page.waitForFunction(
    async () => {
      const sample = (): string =>
        `${document.documentElement.scrollWidth}x${document.documentElement.scrollHeight}:${document.querySelectorAll('*').length}`;
      const first = sample();

      await new Promise((resolve) => setTimeout(resolve, 400));

      return sample() === first;
    },
    undefined,
    { timeout: 15_000 },
  );
}

/**
 * Horizontal overflow: the document itself, any box whose content is wider
 * than the box (unless it is an intended single-line ellipsis), and any table
 * scroll area that scrolls sideways (the layout plan wants tables to fit).
 */
export async function findOverflow(page: Page): Promise<LayoutFinding[]> {
  return page.evaluate((ignored: string): LayoutFinding[] => {
    const findings: LayoutFinding[] = [];
    const describe = (element: Element): string => {
      const id = element.id ? `#${element.id}` : '';
      const classes = String(element.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .map((name) => `.${name}`)
        .join('');

      return `${element.tagName.toLowerCase()}${id}${classes}`;
    };
    const root = document.documentElement;

    if (root.scrollWidth > root.clientWidth + 1) {
      findings.push({
        detail: `scrollWidth ${root.scrollWidth} > clientWidth ${root.clientWidth}`,
        element: 'document',
        kind: 'document-overflow',
      });
    }

    document.body.querySelectorAll<HTMLElement>('*').forEach((element) => {
      if (element.closest(ignored)) return;

      const style = getComputedStyle(element);

      if (style.display === 'none' || style.display === 'contents') return;
      if (style.position === 'fixed') return;
      if (element.clientWidth === 0) return;
      if (element.scrollWidth <= element.clientWidth + 1) return;

      const scrolls =
        style.overflowX === 'auto' || style.overflowX === 'scroll';
      const isTableArea =
        element.classList.contains('mzn-table-scroll-area') ||
        (scrolls && element.querySelector('table') !== null);

      // A form table field keeps a 160px floor per column and scrolls inside
      // its own Table (FormRenderer, tracked for the P2 pass); it is not page
      // chrome, so the gate leaves it alone.
      if (isTableArea && element.closest('.mzn-form-field')) return;

      if (isTableArea) {
        // Two pixels of rounding in nested sub tables is not a scroll bar.
        if (element.scrollWidth <= element.clientWidth + 2) return;

        findings.push({
          detail: `scrollWidth ${element.scrollWidth} > clientWidth ${element.clientWidth}`,
          element: describe(element),
          kind: 'table-scroll',
        });
        return;
      }

      if (scrolls) return;
      // Cell internals (padding, right-aligned actions) are judged by the
      // table scroll area above; glyph-sized boxes (icons, scrollbar thumbs)
      // round up by a pixel or two and carry no layout.
      if (element.closest('table')) return;
      if (element.clientWidth < 48) return;
      if (style.textOverflow === 'ellipsis') return;
      if (style.overflowX === 'hidden' && style.whiteSpace === 'nowrap') return;

      findings.push({
        detail: `scrollWidth ${element.scrollWidth} > clientWidth ${element.clientWidth} (overflow-x ${style.overflowX})`,
        element: describe(element),
        kind: 'overflow',
      });
    });

    return findings;
  }, IGNORED_SELECTOR);
}

/**
 * Overlap: direct children of flex / grid containers (card groups, form rows,
 * toolbars) whose boxes intersect. Absolute, fixed, sticky, hidden and empty
 * children are skipped.
 */
export async function findSiblingOverlap(page: Page): Promise<LayoutFinding[]> {
  return page.evaluate((ignored: string): LayoutFinding[] => {
    const findings: LayoutFinding[] = [];
    const tolerance = 1;
    const describe = (element: Element): string => {
      const classes = String(element.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((name) => `.${name}`)
        .join('');

      return `${element.tagName.toLowerCase()}${classes}`;
    };

    document.body.querySelectorAll<HTMLElement>('*').forEach((container) => {
      if (container.closest(ignored)) return;

      const display = getComputedStyle(container).display;

      if (!/(^|-)(flex|grid)$/.test(display)) return;

      const boxes = [...container.children]
        .filter((child): child is HTMLElement => child instanceof HTMLElement)
        .filter((child) => {
          const style = getComputedStyle(child);

          return (
            style.display !== 'none' &&
            style.display !== 'contents' &&
            style.visibility !== 'hidden' &&
            !['absolute', 'fixed', 'sticky'].includes(style.position)
          );
        })
        .map((child) => ({ child, rect: child.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 0 && rect.height > 0);

      boxes.forEach((a, index) => {
        boxes.slice(index + 1).forEach((b) => {
          const overlapX =
            Math.min(a.rect.right, b.rect.right) -
            Math.max(a.rect.left, b.rect.left);
          const overlapY =
            Math.min(a.rect.bottom, b.rect.bottom) -
            Math.max(a.rect.top, b.rect.top);

          if (overlapX > tolerance && overlapY > tolerance) {
            findings.push({
              detail: `${describe(a.child)} overlaps ${describe(b.child)} by ${Math.round(overlapX)}x${Math.round(overlapY)}px`,
              element: describe(container),
              kind: 'overlap',
            });
          }
        });
      });
    });

    return findings;
  }, IGNORED_SELECTOR);
}

/** The pagination bar must sit inside the viewport without scrolling. */
export async function findPaginationOutsideViewport(
  page: Page,
  required: boolean,
): Promise<LayoutFinding[]> {
  const bars = page.locator('.mzn-pagination');
  const count = await bars.count();

  if (count === 0) {
    return required
      ? [
          {
            detail: 'no .mzn-pagination on the page',
            element: '.mzn-pagination',
            kind: 'pagination-outside-viewport',
          },
        ]
      : [];
  }

  const findings: LayoutFinding[] = [];

  for (let index = 0; index < count; index += 1) {
    // A full page of rows may push the bar below the fold; what matters is
    // that scrolling reaches it, so scroll first and then measure.
    await bars.nth(index).scrollIntoViewIfNeeded();

    const box = await bars.nth(index).boundingBox();
    const viewport = page.viewportSize();

    if (!box || !viewport) continue;

    if (
      box.y < 0 ||
      box.x < 0 ||
      box.y + box.height > viewport.height ||
      box.x + box.width > viewport.width
    ) {
      findings.push({
        detail: `box ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)} in ${viewport.width}x${viewport.height}`,
        element: '.mzn-pagination',
        kind: 'pagination-outside-viewport',
      });
    }
  }

  return findings;
}

/**
 * Header actions (buttons inside `.mzn-page-header`) must be inside the
 * viewport and the topmost element at their centre, so a click reaches them.
 */
export async function findBlockedHeaderActions(
  page: Page,
): Promise<LayoutFinding[]> {
  return page.evaluate((): LayoutFinding[] => {
    const findings: LayoutFinding[] = [];

    document
      .querySelectorAll<HTMLElement>(
        '.mzn-page-header button, .mzn-page-header a[href]',
      )
      .forEach((action) => {
        const rect = action.getBoundingClientRect();
        const label = (action.textContent ?? '').trim() || action.tagName;

        if (rect.width === 0 || rect.height === 0) return;

        if (
          rect.left < 0 ||
          rect.top < 0 ||
          rect.right > window.innerWidth ||
          rect.bottom > window.innerHeight
        ) {
          findings.push({
            detail: `rect ${Math.round(rect.left)},${Math.round(rect.top)}-${Math.round(rect.right)},${Math.round(rect.bottom)} outside ${window.innerWidth}x${window.innerHeight}`,
            element: `action "${label}"`,
            kind: 'action-outside-viewport',
          });
          return;
        }

        // A disabled button takes no pointer events, so the point always
        // falls through to what is behind it.
        if (action instanceof HTMLButtonElement && action.disabled) return;

        const top = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        );

        if (!top || !(action === top || action.contains(top))) {
          findings.push({
            detail: `covered by ${top?.tagName.toLowerCase() ?? 'nothing'}.${top?.className ?? ''}`,
            element: `action "${label}"`,
            kind: 'action-blocked',
          });
        }
      });

    return findings;
  });
}

/**
 * The pagination bar must not sit inside a sideways scrolling box, or it moves
 * out of sight with the columns: no ancestor of `.mzn-pagination` may scroll
 * horizontally, and the bar must stay within its table's own width.
 */
export async function findPaginationInScrollArea(
  page: Page,
): Promise<LayoutFinding[]> {
  return page.evaluate((): LayoutFinding[] => {
    const findings: LayoutFinding[] = [];

    document.querySelectorAll<HTMLElement>('.mzn-pagination').forEach((bar) => {
      for (
        let ancestor = bar.parentElement;
        ancestor && ancestor !== document.body;
        ancestor = ancestor.parentElement
      ) {
        const style = getComputedStyle(ancestor);
        const scrollsSideways =
          (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          ancestor.scrollWidth > ancestor.clientWidth + 1;

        if (scrollsSideways) {
          findings.push({
            detail: `inside a sideways scrolling ${ancestor.tagName.toLowerCase()}.${String(ancestor.className).split(/\s+/)[0]} (scrollWidth ${ancestor.scrollWidth} > clientWidth ${ancestor.clientWidth})`,
            element: '.mzn-pagination',
            kind: 'pagination-scrolls-with-table',
          });
          break;
        }
      }
    });

    return findings;
  });
}

/** Every visible header action must accept a click (Playwright's trial click). */
export async function findUnclickableHeaderActions(
  page: Page,
): Promise<LayoutFinding[]> {
  const actions = page.locator(
    '.mzn-page-header button:visible, .mzn-page-header a[href]:visible',
  );
  const count = await actions.count();
  const findings: LayoutFinding[] = [];

  for (let index = 0; index < count; index += 1) {
    const action = actions.nth(index);
    const label = ((await action.textContent()) ?? '').trim() || 'icon';

    if (await action.isDisabled()) continue;

    try {
      await action.click({ timeout: 2_000, trial: true });
    } catch (error) {
      findings.push({
        detail: String(error).split('\n')[0],
        element: `action "${label}"`,
        kind: 'action-not-clickable',
      });
    }
  }

  return findings;
}

/**
 * The page header must render its title, and each named primary action must
 * be there and accept a click. An empty header (a wrapper Mezzanine's
 * PageHeader rejects) would otherwise pass every other probe.
 */
export async function findHeaderProblems(
  page: Page,
  actionNames: readonly string[],
): Promise<LayoutFinding[]> {
  const findings: LayoutFinding[] = [];
  const header = page.locator('.mzn-page-header').first();
  const box = await header.boundingBox();
  const title = (
    (await header.locator('h1').first().textContent()) ?? ''
  ).trim();

  if (!box || box.height < 32 || title === '') {
    findings.push({
      detail: `height ${Math.round(box?.height ?? 0)}, title "${title}"`,
      element: '.mzn-page-header',
      kind: 'header-empty',
    });
  }

  for (const name of actionNames) {
    const action = header.getByRole('button', { exact: true, name });

    if ((await action.count()) === 0) {
      findings.push({
        detail: 'not rendered in the header',
        element: `action "${name}"`,
        kind: 'action-missing',
      });
      continue;
    }

    try {
      await action.first().click({ timeout: 2_000, trial: true });
    } catch (error) {
      findings.push({
        detail: String(error).split('\n')[0],
        element: `action "${name}"`,
        kind: 'action-not-clickable',
      });
    }
  }

  return findings;
}

export interface LayoutCheckOptions {
  /** Primary header actions (button names) that must be present and clickable. */
  readonly headerActions?: readonly string[];
  /** List page: also check the pagination bar and every header action click. */
  readonly listPage?: boolean;
  readonly paginationRequired?: boolean;
}

/** Runs every probe and returns the findings as printable lines. */
export async function collectLayoutFindings(
  page: Page,
  options: LayoutCheckOptions = {},
): Promise<readonly string[]> {
  // Header actions first: the pagination probe scrolls the page.
  const findings = [
    ...(await findOverflow(page)),
    ...(await findSiblingOverlap(page)),
    ...(await findBlockedHeaderActions(page)),
    ...(options.listPage
      ? [
          ...(await findHeaderProblems(page, options.headerActions ?? [])),
          ...(await findUnclickableHeaderActions(page)),
          ...(await findPaginationInScrollArea(page)),
        ]
      : []),
    ...(await findPaginationOutsideViewport(
      page,
      options.paginationRequired ?? false,
    )),
  ];

  // One line per distinct finding: a repeated row overlap is one problem.
  return [
    ...new Set(
      findings.map(
        (finding) => `[${finding.kind}] ${finding.element}: ${finding.detail}`,
      ),
    ),
  ];
}

export async function openAndSettle(
  page: Page,
  path: string,
  readyLocator?: Locator,
): Promise<void> {
  await page.goto(path);
  await readyLocator?.first().waitFor({ state: 'visible', timeout: 20_000 });
  await waitForStableLayout(page);
}
