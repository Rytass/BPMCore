import { registerEnumType } from '@nestjs/graphql';

/** Whom a template viewer grant names. */
export enum TemplateViewerGrantTargetTypeEnum {
  ORG_UNIT = 'ORG_UNIT',
  POSITION = 'POSITION',
}

registerEnumType(TemplateViewerGrantTargetTypeEnum, {
  name: 'ApprovalTemplateViewerGrantTargetType',
});
