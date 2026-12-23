import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { TemplateDesignerView } from '../../../views/templates/designer';

export const metadata: Metadata = {
  title: '流程設計器 | BPM Admin',
  description: '以視覺化設計器編輯 BPM 簽核流程節點、條件與發佈版本。',
};

export default async function TemplateDesignerPage({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<ReactElement> {
  const { id } = await params;

  // AI assistant is opt-in per deployment. `BPM_AI_ASSISTANT_ENABLED` shows the
  // feature; `OPENAI_API_KEY` decides whether it's usable (else a disabled
  // placeholder). Both are server-only env on the Next.js host.
  //
  // The dry-run button shows by default; set `BPM_TEMPLATE_DRY_RUN_ENABLED` to
  // `'false'` to hide it for a deployment.
  //
  // `BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES=true` mirrors the API
  // host's `BPMRootModule` option of the same meaning, so the designer offers
  // only the stages that host's publish check accepts.
  //
  // `BPM_INITIATOR_ORG_UNIT_SCOPE_ENABLED=true` mirrors the API host's
  // `initiatorOrgUnitScopeEnabled`; without it the 主管只從這些組織找 checkbox
  // shows disabled.
  //
  // `BPM_EMAIL_NOTIFICATION_ENABLED=true` mirrors the API host's
  // `notificationEmailEnabled`; without it the Email choices of 知會 and
  // 簽核關卡 are left out.
  //
  // `assistantLinks` are the pages the assistant may send the user to when it
  // declines a request that belongs elsewhere. They are the default
  // `BPMRoutes` paths (this shim is a server component, so it cannot read a
  // host's `BPMRoutesProvider`); a host with its own routes writes its own
  // shim with its own paths.
  return (
    <TemplateDesignerView
      aiAssistantAvailable={Boolean(process.env.OPENAI_API_KEY)}
      assistantLinks={[
        { href: '/inbox', label: '簽核中心' },
        { href: '/templates', label: '模板列表' },
      ]}
      emailNotificationsEnabled={
        process.env.BPM_EMAIL_NOTIFICATION_ENABLED === 'true'
      }
      excludeNodeActorsAllowSkippableStages={
        process.env.BPM_EXCLUDE_NODE_ACTORS_ALLOW_SKIPPABLE_STAGES === 'true'
      }
      initiatorOrgUnitScopeEnabled={
        process.env.BPM_INITIATOR_ORG_UNIT_SCOPE_ENABLED === 'true'
      }
      showAiAssistant={process.env.BPM_AI_ASSISTANT_ENABLED === 'true'}
      showDryRun={process.env.BPM_TEMPLATE_DRY_RUN_ENABLED !== 'false'}
      templateId={id}
    />
  );
}
