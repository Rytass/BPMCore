import { registerEnumType } from '@nestjs/graphql';

/**
 * Where an attachment came from (ADR 29 §2.3). `FORM` is a file held by a form
 * field, whoever filled that field in. `SUPPLEMENT` was added after the case
 * closed and is never part of the form data.
 */
export enum AttachmentSourceEnum {
  FORM = 'FORM',
  SUPPLEMENT = 'SUPPLEMENT',
}

registerEnumType(AttachmentSourceEnum, { name: 'AttachmentSource' });
