import { Field, InputType } from '@nestjs/graphql';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

@InputType()
export class RecallApprovalInstanceInput {
  /** The case the signed-in initiator takes back. */
  @Field()
  @IsUUID()
  instanceId!: string;

  /**
   * Why the initiator takes it back; kept on the record. Capped like a
   * signer's recall comment, for the same reason: it is stored whole in the
   * activity log payload and sent back with every timeline load.
   */
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string | null;
}
