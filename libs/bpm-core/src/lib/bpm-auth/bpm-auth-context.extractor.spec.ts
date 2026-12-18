import 'reflect-metadata';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { BPMAuthContext } from './bpm-auth-context';
import {
  attachBPMAuthContext,
  extractBPMAuthContext,
} from './bpm-auth-context.extractor';

interface RequestStub {
  bpmAuthContext?: unknown;
}

const authContext: BPMAuthContext = {
  memberId: 'member-1',
  metadata: {},
  permissions: ['bpm:use'],
  roles: ['staff'],
};

function createHttpContext(
  request: RequestStub,
  response: object,
  next: object,
): ExecutionContextHost {
  // Express hands a handler `[req, res, next]`.
  return new ExecutionContextHost([request, response, next]);
}

describe('BPM auth context extractor', () => {
  describe('http context', () => {
    it('stamps the identity on the request itself and reads it back from there', (): void => {
      const request: RequestStub = {};
      const response: RequestStub = {};
      const context = createHttpContext(request, response, () => undefined);

      attachBPMAuthContext(context, authContext);

      expect(request.bpmAuthContext).toBe(authContext);
      expect(response.bpmAuthContext).toBeUndefined();
      expect(extractBPMAuthContext(context)).toEqual(authContext);
    });

    it('reads an identity a guard already put on the request', (): void => {
      const request: RequestStub = { bpmAuthContext: authContext };

      expect(
        extractBPMAuthContext(createHttpContext(request, {}, () => undefined)),
      ).toEqual(authContext);
    });

    it('returns null when the request carries no identity', (): void => {
      expect(
        extractBPMAuthContext(createHttpContext({}, {}, () => undefined)),
      ).toBeNull();
    });

    it('does not rely on GqlExecutionContext, which does not return the request on http', (): void => {
      // Reverse control: this is what the previous implementation read first.
      // `@nestjs/graphql` reads a 3-argument list as a federation reference
      // resolver and inserts `undefined` at index 1, so on `[req, res, next]`
      // `getContext()` is the response, not the request. The old path only
      // worked because it wrote to and read from that same response object.
      const request: RequestStub = {};
      const response = {};
      const context = createHttpContext(request, response, () => undefined);

      const legacyCarrier = GqlExecutionContext.create(context).getContext();

      expect(legacyCarrier).not.toBe(request);
      expect(legacyCarrier).toBe(response);
    });
  });

  describe('graphql context', () => {
    function createGraphqlContext(
      graphqlContext: Record<string, unknown>,
    ): ExecutionContextHost {
      const context = new ExecutionContextHost([
        undefined,
        {},
        graphqlContext,
        undefined,
      ]);

      context.setType('graphql');

      return context;
    }

    it('stamps the graphql context and its req, and reads either back', (): void => {
      const req: RequestStub = {};
      const graphqlContext: Record<string, unknown> = { req };
      const context = createGraphqlContext(graphqlContext);

      attachBPMAuthContext(context, authContext);

      expect(graphqlContext['bpmAuthContext']).toBe(authContext);
      expect(req.bpmAuthContext).toBe(authContext);
      expect(extractBPMAuthContext(context)).toEqual(authContext);
    });

    it('falls back to the identity on the graphql context req', (): void => {
      const context = createGraphqlContext({
        req: { bpmAuthContext: authContext },
      });

      expect(extractBPMAuthContext(context)).toEqual(authContext);
    });

    it('returns null without an execution context', (): void => {
      expect(extractBPMAuthContext(undefined)).toBeNull();
    });
  });
});
