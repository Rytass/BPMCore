import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: '建立模板 | BPM Admin',
};

/**
 * Redirect kept for the removed compose wizard, so a host that still mounts
 * `app/templates/compose/page.tsx`:
 *
 * ```ts
 * export { default, metadata } from '@rytass/bpm-core-react/pages/templates/compose';
 * ```
 *
 * and links or bookmarks to `/templates/compose` keep working: the template
 * list opens its 建立模板 modal, which creates an unpublished draft and opens
 * the template workspace. Hosts with a custom `templates()` route should point
 * their own `/templates/compose` at `<templates>?create=1` instead.
 */
export default function TemplateComposeRedirectPage(): never {
  redirect('/templates?create=1');
}
