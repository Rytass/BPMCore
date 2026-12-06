import type { WorkflowDefinition } from '@rytass/bpm-core-shared/workflow';
import {
  isSupplementAttachmentsPolicyActive,
  readSupplementAttachmentsPolicy,
  withSupplementAttachmentsPolicy,
} from './supplement-attachments-policy';

const BASE: WorkflowDefinition = {
  edges: [],
  meta: { schemaVersion: 1 },
  nodes: [],
};

describe('supplement attachments policy', (): void => {
  it('reads a definition without the key as all off', (): void => {
    const policy = readSupplementAttachmentsPolicy(BASE);

    expect(policy).toEqual({
      allowApprovers: false,
      allowInitiator: false,
      positionIds: [],
    });
    expect(isSupplementAttachmentsPolicyActive(policy)).toBe(false);
  });

  it('writes the policy beside the nodes and edges it leaves alone', (): void => {
    const next = withSupplementAttachmentsPolicy(BASE, {
      allowApprovers: false,
      allowInitiator: true,
      positionIds: ['pos-1'],
    });

    expect(next.supplementAttachments).toEqual({
      allowApprovers: false,
      allowInitiator: true,
      positionIds: ['pos-1'],
    });
    expect(next.nodes).toBe(BASE.nodes);
    expect(readSupplementAttachmentsPolicy(next).positionIds).toEqual([
      'pos-1',
    ]);
  });

  it('counts a position alone as active', (): void => {
    expect(
      isSupplementAttachmentsPolicyActive({
        allowApprovers: false,
        allowInitiator: false,
        positionIds: ['pos-1'],
      }),
    ).toBe(true);
  });

  it('drops the key when the last switch is turned off', (): void => {
    const on = withSupplementAttachmentsPolicy(BASE, {
      allowApprovers: true,
      allowInitiator: false,
      positionIds: [],
    });
    const off = withSupplementAttachmentsPolicy(on, {
      allowApprovers: false,
      allowInitiator: false,
      positionIds: [],
    });

    expect('supplementAttachments' in off).toBe(false);
    expect(JSON.stringify(off)).toBe(JSON.stringify(BASE));
  });
});
