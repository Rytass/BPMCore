import type { Page } from '@playwright/test';

/**
 * The designer autosaves after a quiet period; ⌘S / Ctrl+S saves at once.
 * Specs that assert on what a save sent press it instead of waiting out the
 * debounce.
 */
export async function saveDraftNow(page: Page): Promise<void> {
  await page.keyboard.press('ControlOrMeta+KeyS');
}
