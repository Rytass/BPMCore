import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import {
  CaseTitleInstance,
  readApprovalInstanceCaseTitle,
} from '@rytass/bpm-core-shared';
import { BPMAuthenticated } from '../bpm-auth';
import { ApprovalInstanceEntity } from './approval-instance.entity';

@Resolver(() => ApprovalInstanceEntity)
@BPMAuthenticated()
export class ApprovalInstanceCaseTitleFields {
  /**
   * The title a list shows, so a list need not download the form data and the
   * form definition of every case just to name it.
   */
  @ResolveField(() => String)
  caseTitle(@Parent() instance: ApprovalInstanceEntity): string {
    return readApprovalInstanceCaseTitle({
      formData: instance.formData as CaseTitleInstance['formData'],
      formDataOptionSnapshot: instance.formDataOptionSnapshot,
      formDefinitionSnapshot:
        instance.formDefinitionSnapshot as CaseTitleInstance['formDefinitionSnapshot'],
      id: instance.id,
      title: instance.title,
      workflowSnapshot: instance.workflowSnapshot,
    });
  }
}
