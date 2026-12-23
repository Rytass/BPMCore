import { CancelApprovalInstanceInput } from './dto/cancel-approval-instance.input';
import { DecideTaskInput } from './dto/decide-task.input';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import { TaskDecisionEntity } from './task-decision.entity';
import type {
  DecideTaskOptions,
  ExpireApprovalInstanceCommand,
} from './workflow-engine.service';

export const BPM_WORKFLOW_ENGINE_SERVICE = Symbol(
  'BPM_WORKFLOW_ENGINE_SERVICE',
);

export interface BPMWorkflowEngineService {
  cancelApprovalInstance(
    input: CancelApprovalInstanceInput,
  ): Promise<ApprovalInstanceEntity>;
  decideTask(
    input: DecideTaskInput,
    options?: DecideTaskOptions,
  ): Promise<TaskDecisionEntity>;
  expireApprovalInstance(
    input: ExpireApprovalInstanceCommand,
  ): Promise<ApprovalInstanceEntity>;
  isMemberExcludedFromTask(input: {
    readonly memberId: string;
    readonly taskId: string;
  }): Promise<boolean>;
  recordTaskAutoDecisionFailed(input: {
    readonly instanceId: string;
    readonly reason: string;
    readonly taskId: string;
  }): Promise<void>;
}
