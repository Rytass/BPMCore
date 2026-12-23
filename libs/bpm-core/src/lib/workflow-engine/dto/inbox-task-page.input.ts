import { Field, InputType } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  INBOX_TASK_MAX_CONTAINS_LENGTH,
  INBOX_TASK_MAX_DAY_LENGTH,
  INBOX_TASK_MAX_FIELD_LENGTH,
} from '../inbox-task-page';
import { ApprovalInstanceSortDirectionEnum } from '../workflow-engine.enums';

/**
 * The sort of the inbox page. `field` is a built-in field code or a host
 * column's key.
 */
@InputType('BPMInboxTaskSortInput')
export class InboxTaskSortInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INBOX_TASK_MAX_FIELD_LENGTH)
  field!: string;

  @Field(() => ApprovalInstanceSortDirectionEnum, { nullable: true })
  @IsOptional()
  @IsEnum(ApprovalInstanceSortDirectionEnum)
  direction?: ApprovalInstanceSortDirectionEnum | null;
}

/**
 * One condition of the inbox page; all of them must hold. A text field reads
 * `contains`, a date field `from` / `to` (`YYYY-MM-DD`, both ends included).
 */
@InputType('BPMInboxTaskFilterInput')
export class InboxTaskFilterInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(INBOX_TASK_MAX_FIELD_LENGTH)
  field!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(INBOX_TASK_MAX_CONTAINS_LENGTH)
  contains?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(INBOX_TASK_MAX_DAY_LENGTH)
  from?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(INBOX_TASK_MAX_DAY_LENGTH)
  to?: string | null;
}
