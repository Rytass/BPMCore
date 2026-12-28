import { BadRequestException } from '@nestjs/common';
import { BPMAuthContext, listBPMResolverHandlers } from '../bpm-auth';
import { ApprovalInstanceEntity } from './approval-instance.entity';
import { AdminCancelApprovalInstanceInput } from './dto/admin-cancel-approval-instance.input';
import { DecideTaskInput } from './dto/decide-task.input';
import { RecallApprovalInstanceInput } from './dto/recall-approval-instance.input';
import { RecallTaskApprovalInput } from './dto/recall-task-approval.input';
import { ResubmitApprovalInstanceInput } from './dto/resubmit-approval-instance.input';
import { SubmitApprovalInstanceInput } from './dto/submit-approval-instance.input';
import { TaskDecisionActionEnum } from './workflow-engine.enums';
import { WorkflowEngineMutations } from './workflow-engine.mutations';
// Loaded for its decorators, which register the query's access level.
import './workflow-engine.queries';
import { WorkflowEngineService } from './workflow-engine.service';

describe('WorkflowEngineMutations', () => {
  it('never lets a GraphQL submit set the business key', async (): Promise<void> => {
    const submitApprovalInstance = jest.fn<
      Promise<ApprovalInstanceEntity>,
      Parameters<WorkflowEngineService['submitApprovalInstance']>
    >(() => Promise.resolve(new ApprovalInstanceEntity()));
    const mutations = new WorkflowEngineMutations({
      submitApprovalInstance,
    } as unknown as WorkflowEngineService);
    // The input type has no such field, but a client can still send extra
    // keys through a loosely configured pipe; the mutation must not forward it.
    const input = {
      businessKey: 'PO-FORGED',
      formDataJson: '{}',
      initiatorMemberId: null,
      initiatorMetadataSnapshotJson: '{"memberId":"someone-else"}',
      templateId: 'template-1',
      title: null,
    } as SubmitApprovalInstanceInput;

    await mutations.submitApprovalInstance(input, 'member-001', {
      memberId: 'member-001',
    } as BPMAuthContext);

    expect(submitApprovalInstance).toHaveBeenCalledTimes(1);
    expect(submitApprovalInstance.mock.calls[0]?.[0]).toMatchObject({
      businessKey: null,
      initiatorMemberId: 'member-001',
      initiatorMetadataSnapshotJson: null,
    });
  });

  const authContext = { memberId: 'member-current' } as BPMAuthContext;
  const createMutations = (): {
    readonly mutations: WorkflowEngineMutations;
    readonly submitApprovalInstance: jest.Mock;
  } => {
    const submitApprovalInstance = jest.fn(() => Promise.resolve({}));

    return {
      mutations: new WorkflowEngineMutations({
        submitApprovalInstance,
      } as unknown as WorkflowEngineService),
      submitApprovalInstance,
    };
  };

  it('submits as the signed-in member and records them as the submitter', async (): Promise<void> => {
    const { mutations, submitApprovalInstance } = createMutations();

    await mutations.submitApprovalInstance(
      {
        formDataJson: '{}',
        initiatorMemberId: null,
        initiatorMetadataSnapshotJson: null,
        templateId: 'template-1',
        title: null,
      },
      'member-current',
      authContext,
    );

    expect(submitApprovalInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        initiatorMemberId: 'member-current',
        submittedByMemberId: 'member-current',
      }),
      authContext,
    );
  });

  it('hands the engine the membership scope the input brought', async (): Promise<void> => {
    const { mutations, submitApprovalInstance } = createMutations();
    const scopeId = '00000000-0000-4000-8000-00000000b000';

    await mutations.submitApprovalInstance(
      {
        formDataJson: '{}',
        initiatorMemberId: null,
        initiatorMetadataSnapshotJson: null,
        initiatorOrgUnitScopeIds: [scopeId],
        templateId: 'template-1',
        title: null,
      },
      'member-current',
      authContext,
    );

    expect(submitApprovalInstance).toHaveBeenCalledWith(
      expect.objectContaining({ initiatorOrgUnitScopeIds: [scopeId] }),
      authContext,
    );
  });

  it('ignores a submitter smuggled into the input', async (): Promise<void> => {
    const { mutations, submitApprovalInstance } = createMutations();

    await mutations.submitApprovalInstance(
      {
        formDataJson: '{}',
        initiatorMemberId: 'member-someone-else',
        initiatorMetadataSnapshotJson: null,
        submittedByMemberId: 'member-someone-else',
        templateId: 'template-1',
        title: null,
      } as SubmitApprovalInstanceInput,
      'member-current',
      authContext,
    );

    expect(submitApprovalInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        initiatorMemberId: 'member-current',
        submittedByMemberId: 'member-current',
      }),
      authContext,
    );
  });

  it('marks GraphQL submissions as end-user submissions', async (): Promise<void> => {
    const { mutations, submitApprovalInstance } = createMutations();

    await mutations.submitApprovalInstance(
      {
        // Not on the input type: a client must not be able to switch it off.
        endUserSubmission: false,
        formDataJson: '{}',
        initiatorMemberId: null,
        initiatorMetadataSnapshotJson: null,
        templateId: 'template-1',
        title: null,
      } as SubmitApprovalInstanceInput,
      'member-current',
      authContext,
    );

    expect(submitApprovalInstance).toHaveBeenCalledWith(
      expect.objectContaining({ endUserSubmission: true }),
      authContext,
    );
  });

  it('marks GraphQL resubmissions as end-user submissions', async (): Promise<void> => {
    const resubmitApprovalInstance = jest.fn(() => Promise.resolve({}));
    const mutations = new WorkflowEngineMutations({
      resubmitApprovalInstance,
    } as unknown as WorkflowEngineService);

    await mutations.resubmitApprovalInstance(
      {
        endUserSubmission: false,
        formDataJson: '{}',
        initiatorMemberId: 'member-someone-else',
        instanceId: 'instance-1',
        title: null,
      } as ResubmitApprovalInstanceInput,
      'member-current',
      authContext,
    );

    expect(resubmitApprovalInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        endUserSubmission: true,
        initiatorMemberId: 'member-current',
      }),
      authContext,
    );
  });
});

describe('WorkflowEngineMutations decideTask', () => {
  const TASK_ID = '6f1c2a3e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
  const createMutations = (): {
    readonly decideTask: jest.Mock;
    readonly mutations: WorkflowEngineMutations;
  } => {
    const decideTask = jest.fn(() => Promise.resolve({}));

    return {
      decideTask,
      mutations: new WorkflowEngineMutations({
        decideTask,
      } as unknown as WorkflowEngineService),
    };
  };
  // The exception class is part of the host contract; `toThrow(new X(msg))`
  // would compare the message only.
  const expectRejection = async (promise: Promise<unknown>): Promise<void> => {
    const error = await promise.then(
      (): unknown => undefined,
      (rejection: unknown): unknown => rejection,
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(
      'expectedFormDataFingerprint is required when formDataJson is set',
    );
  };
  // The signed-in approver's context, injected by @BPMCurrentAuthContext().
  const approver = { memberId: 'member-current' } as BPMAuthContext;
  const input = (extra: Partial<DecideTaskInput>): DecideTaskInput =>
    ({
      action: TaskDecisionActionEnum.APPROVED,
      decidedByMemberId: 'member-forged',
      taskId: TASK_ID,
      ...extra,
    }) as DecideTaskInput;

  it('requires a fingerprint with formDataJson on the GraphQL path', async (): Promise<void> => {
    const { decideTask, mutations } = createMutations();

    await expectRejection(
      mutations.decideTask(
        input({ formDataJson: '{"financeItems":[]}' }),
        'member-current',
        approver,
      ),
    );
    await expectRejection(
      mutations.decideTask(
        input({
          expectedFormDataFingerprint: null,
          formDataJson: '{"financeItems":[]}',
        }),
        'member-current',
        approver,
      ),
    );
    expect(decideTask).not.toHaveBeenCalled();
  });

  it('requires a fingerprint even for an empty object', async (): Promise<void> => {
    const { decideTask, mutations } = createMutations();

    await expectRejection(
      mutations.decideTask(
        input({ formDataJson: '{}' }),
        'member-current',
        approver,
      ),
    );
    expect(decideTask).not.toHaveBeenCalled();
  });

  it('passes formDataJson and the fingerprint on as the signed-in member', async (): Promise<void> => {
    const { decideTask, mutations } = createMutations();

    await mutations.decideTask(
      input({
        expectedFormDataFingerprint: 'fingerprint-1',
        formDataJson: '{"financeItems":[]}',
      }),
      'member-current',
      approver,
    );

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedByMemberId: 'member-current',
        expectedFormDataFingerprint: 'fingerprint-1',
        formDataJson: '{"financeItems":[]}',
      }),
      { approverAuthContext: approver, impersonatorMemberId: null },
    );
  });

  it('takes who is acting as the approver from the auth context, not the input', async (): Promise<void> => {
    const { decideTask, mutations } = createMutations();
    const impersonated = {
      ...approver,
      impersonatorMemberId: 'member-admin',
    } as BPMAuthContext;

    await mutations.decideTask(
      input({
        impersonatorMemberId: 'member-forged-admin',
      } as Partial<DecideTaskInput>),
      'member-current',
      impersonated,
    );

    expect(decideTask).toHaveBeenCalledWith(
      expect.objectContaining({ decidedByMemberId: 'member-current' }),
      {
        approverAuthContext: impersonated,
        impersonatorMemberId: 'member-admin',
      },
    );
  });

  it('does not ask for a fingerprint when no formDataJson is sent', async (): Promise<void> => {
    const { decideTask, mutations } = createMutations();

    await mutations.decideTask(input({}), 'member-current', approver);

    expect(decideTask).toHaveBeenCalledTimes(1);
  });
});

describe('WorkflowEngineMutations task reassignment', () => {
  const TASK_ID = '6f1c2a3e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';

  it('acts as the signed-in administrator, never as a member named in the input', async (): Promise<void> => {
    const reassignTask = jest.fn(() => Promise.resolve({}));
    const reassignMemberTasks = jest.fn(() => Promise.resolve([]));
    const mutations = new WorkflowEngineMutations({
      reassignMemberTasks,
      reassignTask,
    } as unknown as WorkflowEngineService);

    await mutations.reassignTask(
      {
        dryRun: true,
        fromMemberId: 'member-from',
        reason: '離職',
        taskId: TASK_ID,
        toMemberId: 'member-to',
      },
      'admin-001',
    );
    await mutations.reassignMemberTasks(
      {
        dryRun: null,
        fromMemberId: 'member-from',
        reason: '離職',
        toMemberId: 'member-to',
      },
      'admin-001',
    );

    expect(reassignTask).toHaveBeenCalledWith(TASK_ID, {
      actorMemberId: 'admin-001',
      dryRun: true,
      fromMemberId: 'member-from',
      reason: '離職',
      toMemberId: 'member-to',
    });
    expect(reassignMemberTasks).toHaveBeenCalledWith({
      actorMemberId: 'admin-001',
      dryRun: null,
      fromMemberId: 'member-from',
      reason: '離職',
      toMemberId: 'member-to',
    });
  });

  it('cancels as the signed-in administrator, never as a member the input names', async (): Promise<void> => {
    const INSTANCE_ID = '6f1c2a3e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
    const ADMIN_AUTH_CONTEXT: BPMAuthContext = {
      memberId: 'admin-001',
      metadata: {},
      permissions: [],
      roles: ['BPM_ADMIN'],
    };
    const adminCancelApprovalInstance = jest.fn(() => Promise.resolve({}));
    const mutations = new WorkflowEngineMutations({
      adminCancelApprovalInstance,
    } as unknown as WorkflowEngineService);

    await mutations.adminCancelApprovalInstance(
      {
        // A client could send extra keys through a loosely configured pipe.
        cancelledByMemberId: 'member-forged',
        instanceId: INSTANCE_ID,
        reason: '申請人已離職',
      } as AdminCancelApprovalInstanceInput,
      'admin-001',
      ADMIN_AUTH_CONTEXT,
    );

    expect(adminCancelApprovalInstance).toHaveBeenCalledWith(
      {
        cancelledByMemberId: 'admin-001',
        instanceId: INSTANCE_ID,
        reason: '申請人已離職',
      },
      // Handed on so a bound workflowReadPolicy can refuse a case the
      // administrator may not read.
      ADMIN_AUTH_CONTEXT,
    );
  });

  it('hands taskIds of reassignMemberTasks to the service as given, null included', async (): Promise<void> => {
    const reassignMemberTasks = jest.fn(() => Promise.resolve([]));
    const mutations = new WorkflowEngineMutations({
      reassignMemberTasks,
    } as unknown as WorkflowEngineService);
    const base = {
      fromMemberId: 'member-from',
      reason: '離職',
      toMemberId: 'member-to',
    };

    await mutations.reassignMemberTasks(
      { ...base, taskIds: [TASK_ID] },
      'admin-001',
    );
    await mutations.reassignMemberTasks(
      { ...base, taskIds: null },
      'admin-001',
    );

    expect(reassignMemberTasks).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ taskIds: [TASK_ID] }),
    );
    expect(reassignMemberTasks).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ taskIds: null }),
    );
  });

  it('guards the reassignment and member task entry points with the admin level', (): void => {
    const access = (
      resolverName: string,
      methodName: string,
    ): string | undefined =>
      listBPMResolverHandlers().find(
        (handler) =>
          handler.resolverName === resolverName &&
          handler.methodName === methodName,
      )?.access;

    expect(access('WorkflowEngineMutations', 'reassignTask')).toBe('admin');
    expect(access('WorkflowEngineMutations', 'reassignMemberTasks')).toBe(
      'admin',
    );
    expect(
      access('WorkflowEngineMutations', 'adminCancelApprovalInstance'),
    ).toBe('admin');
    expect(access('WorkflowEngineQueries', 'memberOpenTasks')).toBe('admin');
    expect(
      access('WorkflowEngineQueries', 'inactiveMembersWithOpenTasks'),
    ).toBe('admin');
    expect(access('WorkflowEngineQueries', 'stuckApprovalInstances')).toBe(
      'admin',
    );
  });
});

describe('WorkflowEngineMutations recallTaskApproval', () => {
  const AUTH_CONTEXT = {
    memberId: 'member-current',
  } as unknown as BPMAuthContext;
  const TASK_ID = '6f1c2a3e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';

  // G1: the one taking an approval back is whoever is signed in.
  it('recalls as the signed-in member whatever the input carries', async (): Promise<void> => {
    const recallTaskApproval = jest.fn((): Promise<object> =>
      Promise.resolve({}),
    );
    const mutations = new WorkflowEngineMutations({
      recallTaskApproval,
    } as unknown as WorkflowEngineService);

    await mutations.recallTaskApproval(
      {
        comment: '寫錯金額',
        // Not on the input type: a loosely configured pipe can still pass it.
        recalledByMemberId: 'member-forged',
        taskId: TASK_ID,
      } as RecallTaskApprovalInput,
      'member-current',
      AUTH_CONTEXT,
    );

    expect(recallTaskApproval).toHaveBeenCalledTimes(1);
    expect(recallTaskApproval).toHaveBeenCalledWith({
      authContext: AUTH_CONTEXT,
      comment: '寫錯金額',
      recalledByMemberId: 'member-current',
      taskId: TASK_ID,
    });
  });

  it('sends no comment when the input has none', async (): Promise<void> => {
    const recallTaskApproval = jest.fn((): Promise<object> =>
      Promise.resolve({}),
    );
    const mutations = new WorkflowEngineMutations({
      recallTaskApproval,
    } as unknown as WorkflowEngineService);

    await mutations.recallTaskApproval(
      { comment: null, taskId: TASK_ID },
      'member-current',
      AUTH_CONTEXT,
    );

    expect(recallTaskApproval).toHaveBeenCalledWith({
      authContext: AUTH_CONTEXT,
      recalledByMemberId: 'member-current',
      taskId: TASK_ID,
    });
  });
});

describe('WorkflowEngineMutations recallApprovalInstance', () => {
  const INSTANCE_ID = '6f1c2a3e-4b5d-4e6f-8a9b-0c1d2e3f4a5c';

  it('recalls as the signed-in member, as an end user, whatever the input carries', async (): Promise<void> => {
    const recallApprovalInstance = jest.fn((): Promise<object> =>
      Promise.resolve({}),
    );
    const mutations = new WorkflowEngineMutations({
      recallApprovalInstance,
    } as unknown as WorkflowEngineService);

    await mutations.recallApprovalInstance(
      {
        comment: '金額寫錯',
        // Not on the input type: a loosely configured pipe can still pass them.
        endUserSubmission: false,
        initiatorMemberId: 'member-forged',
        instanceId: INSTANCE_ID,
      } as RecallApprovalInstanceInput,
      'member-current',
    );

    expect(recallApprovalInstance).toHaveBeenCalledTimes(1);
    expect(recallApprovalInstance).toHaveBeenCalledWith({
      comment: '金額寫錯',
      endUserSubmission: true,
      initiatorMemberId: 'member-current',
      instanceId: INSTANCE_ID,
    });
  });
});
