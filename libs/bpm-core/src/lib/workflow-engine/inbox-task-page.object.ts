import { Field, Int, ObjectType } from '@nestjs/graphql';
import { TaskEntity } from './task.entity';

@ObjectType('BPMInboxTaskHostColumnValue')
export class InboxTaskHostColumnValueObject {
  @Field(() => String)
  key!: string;

  /** Text, or `YYYY-MM-DD` for a `DATE` column; `null` when empty. */
  @Field(() => String, { nullable: true })
  value!: string | null;
}

@ObjectType('BPMInboxTaskPageItem')
export class InboxTaskPageItemObject {
  @Field(() => TaskEntity)
  task!: TaskEntity;

  /** As a list shows it; see `readApprovalInstanceCaseTitle`. */
  @Field(() => String)
  caseTitle!: string;

  @Field(() => String, { nullable: true })
  templateName!: string | null;

  @Field(() => String)
  initiatorMemberId!: string;

  @Field(() => String, { nullable: true })
  initiatorName!: string | null;

  /** When the case was submitted (`startedAt`). */
  @Field(() => Date)
  submittedAt!: Date;

  /** When the task arrived at this stage; a transfer does not reset it. */
  @Field(() => Date)
  arrivedAt!: Date;

  /** One entry for each host column, in the order the host declares them. */
  @Field(() => [InboxTaskHostColumnValueObject])
  hostColumns!: readonly InboxTaskHostColumnValueObject[];
}

@ObjectType('BPMInboxTaskPage')
export class InboxTaskPageObject {
  @Field(() => [InboxTaskPageItemObject])
  items!: readonly InboxTaskPageItemObject[];

  /** Rows matching the filters, over all pages. */
  @Field(() => Int)
  totalCount!: number;

  /** All open tasks, whatever the filters. */
  @Field(() => Int)
  openCount!: number;

  @Field(() => Boolean)
  hostColumnsUnavailable!: boolean;

  @Field(() => Boolean)
  initiatorNamesUnavailable!: boolean;
}
