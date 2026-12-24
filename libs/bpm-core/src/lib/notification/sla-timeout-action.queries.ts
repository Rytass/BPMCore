import { Inject, Optional } from '@nestjs/common';
import { Query, registerEnumType, Resolver } from '@nestjs/graphql';
import { BPMDesignerOnly } from '../bpm-auth';
import {
  BPM_NOTIFICATION_OPTIONS,
  BPMResolvedNotificationOptions,
  DEFAULT_BPM_NOTIFICATION_OPTIONS,
} from './notification-options';
import {
  listReportedSlaTimeoutActions,
  SlaTimeoutAction,
} from './sla-timeout-actions';

const SlaTimeoutActionEnum: Readonly<
  Record<SlaTimeoutAction, SlaTimeoutAction>
> = {
  AUTO_APPROVE: 'AUTO_APPROVE',
  ESCALATE: 'ESCALATE',
  REMIND: 'REMIND',
  TERMINATE_INSTANCE: 'TERMINATE_INSTANCE',
};

registerEnumType(SlaTimeoutActionEnum, { name: 'BPMSlaTimeoutAction' });

/**
 * Lets the template designer read which timeout actions this process has on.
 * A host may run the SLA scan in a separate worker whose options differ, so
 * the answer is a hint for the designer, never a reason to refuse an action.
 */
@Resolver()
@BPMDesignerOnly()
export class SlaTimeoutActionQueries {
  constructor(
    @Optional()
    @Inject(BPM_NOTIFICATION_OPTIONS)
    private readonly notificationOptions: BPMResolvedNotificationOptions = DEFAULT_BPM_NOTIFICATION_OPTIONS,
  ) {}

  @Query(() => [SlaTimeoutActionEnum], {
    description:
      'The SLA timeout actions switched on in this API process. An SLA scan ' +
      'run by another process follows its own options.',
  })
  enabledSlaTimeoutActions(): readonly SlaTimeoutAction[] {
    return listReportedSlaTimeoutActions(this.notificationOptions);
  }
}
