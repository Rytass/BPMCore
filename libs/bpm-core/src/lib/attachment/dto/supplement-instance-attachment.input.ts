import { Field, ID, InputType, Int } from '@nestjs/graphql';
import {
  IsBase64,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** The longest note a supplement may carry, in UTF-16 code units. */
export const SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH = 2000;

@InputType()
export class SupplementInstanceAttachmentInput {
  @Field(() => ID)
  @IsUUID()
  instanceId!: string;

  @Field()
  @IsString()
  filename!: string;

  @Field()
  @IsString()
  mimeType!: string;

  @Field(() => Int)
  @IsInt()
  @Max(10 * 1024 * 1024)
  @Min(1)
  sizeBytes!: number;

  @Field()
  @IsBase64()
  contentBase64!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  checksumSha256?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(SUPPLEMENT_ATTACHMENT_NOTE_MAX_LENGTH)
  note?: string | null;
}
