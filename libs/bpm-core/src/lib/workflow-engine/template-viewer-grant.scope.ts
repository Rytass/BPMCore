import type { BPMAuthContext } from '../bpm-auth';
import type { WorkflowReadScope } from './workflow-engine.service';

/**
 * The read scope of the library's own GraphQL queries: template viewer grants
 * count. The flag is set here and nowhere derived from the auth context, and no
 * mutation uses this.
 */
export function withTemplateViewerGrants(
  authContext: BPMAuthContext,
): WorkflowReadScope {
  return { ...authContext, includeTemplateViewerGrants: true };
}
