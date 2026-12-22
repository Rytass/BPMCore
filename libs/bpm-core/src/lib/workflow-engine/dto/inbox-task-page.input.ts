import { Field, InputType } from '@nestjs/graphql';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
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
  @MaxLength(200)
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
  @MaxLength(200)
  field!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  contains?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  from?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  to?: string | null;
}
