import { ModuleRef } from '@nestjs/core';
import { Args, Query, Resolver } from '@nestjs/graphql';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BPMAuthContext,
  BPMAuthenticated,
  BPMCurrentAuthContext,
} from '../bpm-auth';
import { withTemplateViewerGrants } from '../workflow-engine/template-viewer-grant.scope';
import { BPM_WORKFLOW_ENGINE_SERVICE } from '../workflow-engine/workflow-engine.tokens';
import type { WorkflowEngineService } from '../workflow-engine/workflow-engine.service';
import { SignatureEntity } from './signature.entity';
import { SignatureService } from './signature.service';
import { SignatureVerificationObject } from './signature-verification.object';

@Resolver()
@BPMAuthenticated()
export class SignatureQueries {
  constructor(
    @InjectRepository(SignatureEntity)
    private readonly signatureRepository: Repository<SignatureEntity>,
    private readonly signatureService: SignatureService,
    private readonly moduleRef: ModuleRef,
  ) {}

  @Query(() => [SignatureEntity])
  async signatures(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<readonly SignatureEntity[]> {
    await this.assertInstanceReadable(instanceId, currentAuthContext);

    return this.signatureService.listSignatures(
      this.signatureRepository,
      instanceId,
    );
  }

  @Query(() => SignatureVerificationObject)
  async verifySignatureChain(
    @Args('instanceId', { type: () => String }) instanceId: string,
    @BPMCurrentAuthContext() currentAuthContext: BPMAuthContext,
  ): Promise<SignatureVerificationObject> {
    await this.assertInstanceReadable(instanceId, currentAuthContext);

    return this.signatureService.verifyInstanceSignatureChain(
      this.signatureRepository,
      instanceId,
    );
  }

  /**
   * A signature's `signedPayloadJson` carries each approver's comment, so the
   * signatures of a case are as readable as the case: the same rule as
   * `approvalInstance` (a member who takes part, or read-all, narrowed by any
   * bound `workflowReadPolicy`, or a template viewer grant). A missing case and one the reader may not read
   * both answer 404.
   *
   * The engine is resolved through `ModuleRef` rather than injected, for the
   * same reason the notification service does: `WorkflowEngineModule` imports
   * `SignatureModule`, so `SignatureModule` cannot import it back. When no
   * engine is registered the lookup throws and the signatures stay unserved.
   *
   * This relies on what `BPM_WORKFLOW_ENGINE_SERVICE` is bound to:
   * `WorkflowEngineModule` registers it as `useExisting: WorkflowEngineService`,
   * so the token resolves to the real engine and `getApprovalInstance` is
   * there to call. A host that overrides the token with its own object (the
   * token is typed by the narrower `BPMWorkflowEngineService`, which has no
   * such method) makes `signatures` and `verifySignatureChain` fail.
   */
  private async assertInstanceReadable(
    instanceId: string,
    authContext: BPMAuthContext,
  ): Promise<void> {
    const workflowEngine = this.moduleRef.get<WorkflowEngineService>(
      BPM_WORKFLOW_ENGINE_SERVICE,
      { strict: false },
    );

    await workflowEngine.getApprovalInstance(
      instanceId,
      withTemplateViewerGrants(authContext),
    );
  }
}
