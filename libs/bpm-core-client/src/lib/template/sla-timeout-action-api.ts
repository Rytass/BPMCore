import type { SlaConfig } from '@rytass/bpm-core-shared/workflow';
import { requestGraphQl } from '../graphql-client';

interface EnabledSlaTimeoutActionsQueryData {
  readonly enabledSlaTimeoutActions: readonly SlaConfig['onTimeout'][];
}

/**
 * The SLA timeout actions the API host runs. Designer-only. An overdue task
 * whose stage names any other action is only reminded.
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
