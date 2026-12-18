import { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { BPMAuthContext } from './bpm-auth-context';

interface BPMContextCarrier {
  bpmAuthContext?: unknown;
}

interface BPMRequestCarrier extends BPMContextCarrier {
  readonly req?: BPMContextCarrier;
}

export function attachBPMAuthContext(
  context: ExecutionContext | undefined,
  authContext: BPMAuthContext,
): void {
  if (!context) {
    return;
  }

  // REST handlers: write onto the request itself. `GqlExecutionContext` would
  // hand back whichever of `[req, res, next]` sits at index 2, which works only
  // by accident of `@nestjs/graphql`'s argument normalisation.
  if (context.getType() === 'http') {
    const request = context
      .switchToHttp()
      .getRequest<BPMContextCarrier | undefined>();

    if (request) {
      request.bpmAuthContext = authContext;
    }

    return;
  }

  const graphqlContext = GqlExecutionContext.create(context).getContext<
    BPMRequestCarrier | undefined
  >();

  if (graphqlContext) {
    graphqlContext.bpmAuthContext = authContext;

    if (graphqlContext.req) {
      graphqlContext.req.bpmAuthContext = authContext;
    }

    return;
  }

  const httpRequest = context
    .switchToHttp()
    .getRequest<BPMContextCarrier | undefined>();

  if (httpRequest) {
    httpRequest.bpmAuthContext = authContext;
  }
}

export function extractBPMAuthContext(
  context?: ExecutionContext,
): BPMAuthContext | null {
  if (!context) {
    return null;
  }

  if (context.getType() === 'http') {
    return readBPMAuthContext(
      context.switchToHttp().getRequest<BPMContextCarrier | undefined>()
        ?.bpmAuthContext,
    );
  }

  const graphqlContext = GqlExecutionContext.create(context).getContext<
    BPMRequestCarrier | undefined
  >();
  const graphqlAuthContext = readBPMAuthContext(graphqlContext?.bpmAuthContext);

  if (graphqlAuthContext) {
    return graphqlAuthContext;
  }

  const requestAuthContext = readBPMAuthContext(
    graphqlContext?.req?.bpmAuthContext,
  );

  if (requestAuthContext) {
    return requestAuthContext;
  }

  const httpRequest = context
    .switchToHttp()
    .getRequest<BPMContextCarrier | undefined>();

  return readBPMAuthContext(httpRequest?.bpmAuthContext);
}

function readBPMAuthContext(value: unknown): BPMAuthContext | null {
  if (!isRecord(value)) {
    return null;
  }

  const memberId = value.memberId;

  if (typeof memberId !== 'string') {
    return null;
  }

  const impersonatorMemberId = value.impersonatorMemberId;

  return {
    // Kept only when the host set one, so an ordinary session keeps the same shape.
    ...(typeof impersonatorMemberId === 'string'
      ? { impersonatorMemberId }
      : {}),
    memberId,
    metadata: readRecord(value.metadata),
    permissions: readStringArray(value.permissions),
    roles: readStringArray(value.roles),
  };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function readRecord(value: unknown): Readonly<Record<string, unknown>> {
  return isRecord(value) ? value : {};
}

function readStringArray(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}
