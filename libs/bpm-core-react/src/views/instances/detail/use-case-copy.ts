'use client';

import { useContext, useEffect, useState } from 'react';
import {
  readLaunchContext,
  type ApprovalInstanceRecord,
} from '@rytass/bpm-core-client/workflow';
import { RouterAdapterContext } from '../../../lib/router-adapter-context';
import { useBPMRoutes } from '../../../lib/routes-config';

/**
 * Opens the launch page pre-filled from this case, or `null` when the viewer
 * is offered no copy: only the applicant is (other viewers may have fields
 * hidden from them), only while the case's template can still be launched
 * from the launch page, and only with a `caseCopy` route and a router.
 */
export function useCaseCopy(
  instance: ApprovalInstanceRecord | null,
  currentMemberId: string | null,
): (() => void) | null {
  const router = useContext(RouterAdapterContext);
  const routes = useBPMRoutes();
  const href =
    router &&
    instance &&
    instance.initiatorMemberId === currentMemberId &&
    routes.caseCopy
      ? routes.caseCopy({
          instanceId: instance.id,
          templateId: instance.templateId,
        })
      : null;
  const templateId = href === null ? null : (instance?.templateId ?? null);
  const [launchableTemplateId, setLaunchableTemplateId] = useState<
    string | null
  >(null);

  useEffect((): (() => void) | undefined => {
    if (!templateId) {
      return undefined;
    }

    let cancelled = false;

    // What the launch page itself reads: it fails for a template that page
    // would refuse. A failure only withholds the button.
    void readLaunchContext(templateId)
      .then((): string => templateId)
      .catch((): null => null)
      .then((launchable): void => {
        if (!cancelled) {
          setLaunchableTemplateId(launchable);
        }
      });

    return (): void => {
      cancelled = true;
    };
  }, [templateId]);

  return router && href !== null && launchableTemplateId === templateId
    ? (): void => router.push(href)
    : null;
}
