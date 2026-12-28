import { Field, ID, InputType } from '@nestjs/graphql';
import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { TemplateViewerGrantTargetTypeEnum } from '../template-viewer-grant.enums';

/** Whom a viewer grant would name. */
@InputType()
export class ApprovalTemplateViewerGrantTargetInput {
  @Field(() => TemplateViewerGrantTargetTypeEnum)
  @IsEnum(TemplateViewerGrantTargetTypeEnum)
  targetType!: TemplateViewerGrantTargetTypeEnum;

  /** An org unit or position id, as `targetType` says. */
  @Field(() => ID)
  @IsUUID('loose')
  targetId!: string;

  /** Also the unit's sub-units. Ignored for a position. */
  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  includeDescendants?: boolean | null;
}

@InputType()
export class AddApprovalTemplateViewerGrantInput extends ApprovalTemplateViewerGrantTargetInput {
  @Field(() => ID)
  @IsUUID('loose')
  templateId!: string;
}
