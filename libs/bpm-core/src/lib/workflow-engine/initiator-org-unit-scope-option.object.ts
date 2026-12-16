import { Field, ID, ObjectType } from '@nestjs/graphql';

/**
 * One organisation tree the signed-in member belongs to, as a choice for the
 * submission's `initiatorOrgUnitScopeIds`: the tree's top unit, which as a
 * scope covers everything below it.
 */
@ObjectType('InitiatorOrgUnitScopeOption')
export class InitiatorOrgUnitScopeOptionObject {
  @Field(() => ID)
  orgUnitId!: string;

  @Field()
  name!: string;
}
