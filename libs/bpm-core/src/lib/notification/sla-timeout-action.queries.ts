import { Inject, Optional } from '@nestjs/common';
import { Query, registerEnumType, Resolver } from '@nestjs/graphql';
import { BPMDesignerOnly } from '../bpm-auth';
import {
  BPM_NOTIFICATION_OPTIONS,
  BPMResolvedNotificationOptions,
  DEFAULT_BPM_NOTIFICATION_OPTIONS,
} from './notification-options';
import {
  listDesignableSlaTimeoutActions,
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
 * Lets the template designer read which timeout actions this host runs, from
 * the same options the SLA scan checks.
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
      'The SLA timeout actions this host runs. An overdue task whose stage ' +
      'names any other action is only reminded.',
  })
  enabledSlaTimeoutActions(): readonly SlaTimeoutAction[] {
    return listDesignableSlaTimeoutActions(this.notificationOptions);
  }
}
