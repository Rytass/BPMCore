import { Field, ID, InputType } from '@nestjs/graphql';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

/** The most organisation units one submission may name as its scope. */
export const MAX_INITIATOR_ORG_UNIT_SCOPE_IDS = 50;

@InputType()
export class SubmitApprovalInstanceInput {
  @Field()
  @IsUUID()
  templateId!: string;

  /**
   * Ignored: the resolver always replaces it with the authenticated member id.
   * Kept as an optional field so existing callers keep working.
   */
  @Field(() => String, {
    deprecationReason:
      'The server derives the initiator from the authenticated member; this value is ignored.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  initiatorMemberId!: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  initiatorMetadataSnapshotJson!: string | null;

  /**
   * Limits which of the initiator's memberships the case uses to find
   * managers: only those in one of these organisation units, below one, or in a unit above
   * one (the line a manager walk climbs), so other branches and trees drop out.
   * Omitted (or `null`) keeps every membership, as before. The initiator must
   * hold an effective membership inside the scope, and every unit must exist,
   * or the submission answers 400.
   */
  @Field(() => [ID], { nullable: true })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_INITIATOR_ORG_UNIT_SCOPE_IDS)
  @IsUUID(undefined, { each: true })
  initiatorOrgUnitScopeIds?: string[] | null;

  @Field()
  @IsString()
  formDataJson!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  title!: string | null;
}
