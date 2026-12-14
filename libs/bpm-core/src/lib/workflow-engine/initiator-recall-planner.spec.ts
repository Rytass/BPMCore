import { hasActedSinceRoundStart } from './initiator-recall-planner';
import { ActivityLogEventTypeEnum } from './workflow-engine.enums';

const log = (
  seq: number,
  eventType: ActivityLogEventTypeEnum,
): { readonly eventType: ActivityLogEventTypeEnum; readonly seq: string } => ({
  eventType,
  seq: String(seq),
});

describe('hasActedSinceRoundStart', (): void => {
  it('is false when nothing but engine work followed the submit', (): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, ActivityLogEventTypeEnum.TOKEN_CREATED),
        log(3, ActivityLogEventTypeEnum.SERVICE_TASK_EXECUTED),
        log(4, ActivityLogEventTypeEnum.TASK_CREATED),
        log(5, ActivityLogEventTypeEnum.TASK_REASSIGNED),
      ]),
    ).toBe(false);
  });

  it.each([
    ActivityLogEventTypeEnum.TASK_DECIDED,
    ActivityLogEventTypeEnum.ADHOC_DIRECTIVE_CREATED,
  ])('is true once %s follows the submit', (eventType): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, eventType),
      ]),
    ).toBe(true);
  });

  it('ignores what an earlier round did', (): void => {
    expect(
      hasActedSinceRoundStart([
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
        log(2, ActivityLogEventTypeEnum.TASK_DECIDED),
        log(3, ActivityLogEventTypeEnum.INSTANCE_RETURNED),
        log(4, ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED),
        log(5, ActivityLogEventTypeEnum.TASK_CREATED),
      ]),
    ).toBe(false);
  });

  it('orders by seq as a number, not as text and not by array order', (): void => {
    // As text "10" sorts before "9", which would put the decision before the
    // resubmit and wrongly allow the recall.
    expect(
      hasActedSinceRoundStart([
        log(10, ActivityLogEventTypeEnum.TASK_DECIDED),
        log(9, ActivityLogEventTypeEnum.INSTANCE_RESUBMITTED),
        log(1, ActivityLogEventTypeEnum.INSTANCE_STARTED),
      ]),
    ).toBe(true);
  });

  it('counts every entry when no round start is on record', (): void => {
    expect(
      hasActedSinceRoundStart([log(1, ActivityLogEventTypeEnum.TASK_DECIDED)]),
    ).toBe(true);
    expect(hasActedSinceRoundStart([])).toBe(false);
  });
});
