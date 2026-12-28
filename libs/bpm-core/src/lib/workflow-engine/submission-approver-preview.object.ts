import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('SubmissionApproverStage')
export class SubmissionApproverStageObject {
  @Field(() => ID)
  nodeId!: string;

  @Field()
  label!: string;

  @Field(() => Int, {
    description: 'From 1. Stages with the same number run side by side.',
  })
  order!: number;

  @Field(() => String, {
    description:
      'RESOLVED: memberIds would get the task today. DECIDED_LATER: it ' +
      'depends on an earlier signer or on what an approver fills in. ' +
      'UNRESOLVED: nobody is found as things stand. UNKNOWN: the ' +
      'expressions ran out of time.',
  })
  status!: string;

  @Field(() => [String])
  memberIds!: readonly string[];

  @Field(() => String)
  decisionPolicyType!: string;

  @Field(() => Boolean, {
    description:
      'People who signed an earlier stage are left out of this one, so somebody else may sign it, or nobody.',
  })
  mayChange!: boolean;

  @Field(() => Boolean, {
    description:
      'A later stage starts when the first of its branches arrives, which cancels this one if it is still open.',
  })
  mayBeSkipped!: boolean;
}

@ObjectType('SubmissionApproverPreview')
export class SubmissionApproverPreviewObject {
  @Field(() => Boolean, {
    description:
      'False when a route could not be followed, so later stages may be missing.',
  })
  complete!: boolean;

  @Field(() => Boolean, {
    description:
      'True when a route cannot be chosen at all as things stand: no edge ' +
      'matches or a condition fails.',
  })
  routeUnresolved!: boolean;

  @Field(() => [SubmissionApproverStageObject])
  stages!: readonly SubmissionApproverStageObject[];
}
