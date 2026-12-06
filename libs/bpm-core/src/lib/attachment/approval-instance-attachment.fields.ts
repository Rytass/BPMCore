import { Context, Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { WorkflowSupplementAttachmentsPolicy } from '@rytass/bpm-core-shared/workflow';
import { BPMAuthenticated, BPMCurrentMemberId } from '../bpm-auth';
import { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import {
  AttachmentSupplementEligibilityService,
  SUPPLEMENTABLE_INSTANCE_STATES,
} from './attachment-supplement-eligibility.service';

type PolicyCache = Map<
  string,
  Promise<WorkflowSupplementAttachmentsPolicy | null>
>;

// One cache per GraphQL request: a list of closed cases of a few templates
// reads each template's policy once instead of once per case.
const POLICY_CACHES = new WeakMap<object, PolicyCache>();

@Resolver(() => ApprovalInstanceEntity)
@BPMAuthenticated()
export class ApprovalInstanceAttachmentFields {
  constructor(
    private readonly supplementEligibility: AttachmentSupplementEligibilityService,
  ) {}

  /**
   * Whether the signed-in member may add a supplementary attachment to this
   * case now (ADR 29 §2.4). A case that is not closed answers without a query.
   */
  @ResolveField(() => Boolean)
  async viewerCanSupplementAttachments(
    @Context() context: unknown,
    @BPMCurrentMemberId() currentMemberId: string | null,
    @Parent() instance: ApprovalInstanceEntity,
  ): Promise<boolean> {
    if (
      !currentMemberId ||
      !SUPPLEMENTABLE_INSTANCE_STATES.includes(instance.state)
    ) {
      return false;
    }

    const cache = readPolicyCache(context);

    return (
      (await this.supplementEligibility.evaluate(
        instance,
        currentMemberId,
        (templateId) => {
          const cached =
            cache.get(templateId) ??
            this.supplementEligibility.readPolicy(templateId);

          cache.set(templateId, cached);

          return cached;
        },
      )) === 'ALLOWED'
    );
  }
}

function readPolicyCache(context: unknown): PolicyCache {
  if (typeof context !== 'object' || context === null) {
    return new Map();
  }

  const existing = POLICY_CACHES.get(context);

  if (existing) {
    return existing;
  }

  const created: PolicyCache = new Map();

  POLICY_CACHES.set(context, created);

  return created;
}
