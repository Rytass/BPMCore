import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

/**
 * One member the add-signer dialog can bring in when the signer picks an org
 * unit or a position. Carries only what the dialog shows; no email or custom
 * fields.
 */
@ObjectType('AdhocTargetCandidate')
export class AdhocTargetCandidateObject {
  @Field(() => ID)
  memberId!: string;

  @Field({
    description:
      'The display name the host member resolver gives (the same name the member picker shows).',
  })
  name!: string;

  @Field({
    description:
      'The unit of the membership that matched, not necessarily the ' +
      "member's primary unit.",
  })
  orgUnitName!: string;

  @Field(() => String, {
    description: 'Null when the matching membership holds no position.',
    nullable: true,
  })
  positionName!: string | null;
}

/** Answer of the `adhocTargetCandidates` query. */
@ObjectType('AdhocTargetCandidateList')
export class AdhocTargetCandidateListObject {
  @Field(() => [AdhocTargetCandidateObject])
  members!: readonly AdhocTargetCandidateObject[];

  @Field({
    description:
      'True when more than `limit` members matched. `members` is then empty: ' +
      'narrow the range rather than adding a part of it.',
  })
  truncated!: boolean;

  @Field(() => Int, {
    description:
      'The most members one lookup lists. Per lookup, not a cap on how many signers a task can end up with.',
  })
  limit!: number;
}

/**
 * One position the add-signer dialog can offer. Only what the dialog needs to
 * show and send back: no level, no metadata.
 */
@ObjectType('AdhocTargetPositionOption')
export class AdhocTargetPositionOptionObject {
  @Field(() => ID)
  id!: string;

  @Field()
  code!: string;

  @Field()
  name!: string;
}
