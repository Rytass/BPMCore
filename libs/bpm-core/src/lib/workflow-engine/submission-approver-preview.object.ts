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
      'UNRESOLVED: nobody is found as things stand.',
  })
  status!: string;

  @Field(() => [String])
  memberIds!: readonly string[];

  @Field(() => String)
  decisionPolicyType!: string;

  @Field(() => Boolean, {
    description:
      'The stage leaves out people who signed an earlier stage, so memberIds may shrink.',
  })
  mayChange!: boolean;
}

@ObjectType('SubmissionApproverPreview')
export class SubmissionApproverPreviewObject {
  @Field(() => Boolean, {
    description:
      'False when a route depends on something decided after submission, so later stages may be missing.',
  })
  complete!: boolean;

  @Field(() => [SubmissionApproverStageObject])
  stages!: readonly SubmissionApproverStageObject[];
}
