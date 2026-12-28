import type { SlaConfig } from '@rytass/bpm-core-shared/workflow';
import { requestGraphQl } from '../graphql-client';

interface EnabledSlaTimeoutActionsQueryData {
  readonly enabledSlaTimeoutActions: readonly SlaConfig['onTimeout'][];
}

/**
 * The SLA timeout actions switched on in the API process. Designer-only. An SLA
 * scan run by another process (a dedicated worker) follows its own options.
 */
export async function listEnabledSlaTimeoutActions(): Promise<
  readonly SlaConfig['onTimeout'][]
> {
  const data = await requestGraphQl<EnabledSlaTimeoutActionsQueryData>(
    `query EnabledSlaTimeoutActions {
      enabledSlaTimeoutActions
    }`,
  );

  return data.enabledSlaTimeoutActions;
}
