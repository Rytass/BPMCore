import type { ApprovalInstanceEntity } from '../workflow-engine/approval-instance.entity';
import { ApprovalInstanceStateEnum } from '../workflow-engine/workflow-engine.enums';
import { ApprovalInstanceAttachmentFields } from './approval-instance-attachment.fields';
import type { AttachmentSupplementEligibilityService } from './attachment-supplement-eligibility.service';

const closed = (templateId: string): ApprovalInstanceEntity =>
  ({
    id: `instance-of-${templateId}`,
    state: ApprovalInstanceStateEnum.APPROVED,
    templateId,
  }) as ApprovalInstanceEntity;

describe('ApprovalInstanceAttachmentFields', (): void => {
  const createFields = (
    evaluate: jest.Mock,
    readPolicy = jest.fn(() => Promise.resolve(null)),
  ): ApprovalInstanceAttachmentFields =>
    new ApprovalInstanceAttachmentFields({
      evaluate,
      readPolicy,
    } as unknown as AttachmentSupplementEligibilityService);

  it('answers true only when the member is allowed', async (): Promise<void> => {
    const evaluate = jest.fn((_instance: unknown, memberId: string) =>
      Promise.resolve(memberId === 'member-finance' ? 'ALLOWED' : 'FORBIDDEN'),
    );
    const fields = createFields(evaluate);

    await expect(
      fields.viewerCanSupplementAttachments({}, 'member-finance', closed('t1')),
    ).resolves.toBe(true);
    await expect(
      fields.viewerCanSupplementAttachments({}, 'member-other', closed('t1')),
    ).resolves.toBe(false);
  });

  it('answers false without a query for a case that is not closed or an anonymous viewer', async (): Promise<void> => {
    const evaluate = jest.fn(() => Promise.resolve('ALLOWED'));
    const fields = createFields(evaluate);

    await expect(
      fields.viewerCanSupplementAttachments({}, 'member-finance', {
        ...closed('t1'),
        state: ApprovalInstanceStateEnum.RUNNING,
      } as ApprovalInstanceEntity),
    ).resolves.toBe(false);
    await expect(
      fields.viewerCanSupplementAttachments({}, null, closed('t1')),
    ).resolves.toBe(false);
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('reads each template policy once per request', async (): Promise<void> => {
    const readPolicy = jest.fn(() => Promise.resolve(null));
    const evaluate = jest.fn(
      async (
        instance: ApprovalInstanceEntity,
        _memberId: string,
        reader: (templateId: string) => Promise<unknown>,
      ): Promise<string> => {
        await reader(instance.templateId);

        return 'FORBIDDEN';
      },
    );
    const fields = createFields(evaluate, readPolicy);
    const request = {};

    await fields.viewerCanSupplementAttachments(request, 'm', closed('t1'));
    await fields.viewerCanSupplementAttachments(request, 'm', closed('t1'));
    await fields.viewerCanSupplementAttachments(request, 'm', closed('t2'));
    await fields.viewerCanSupplementAttachments({}, 'm', closed('t1'));

    expect(readPolicy.mock.calls).toEqual([['t1'], ['t2'], ['t1']]);
  });
});
