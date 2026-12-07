import AssistantWorkspacePage from "@/components/proposals/AssistantWorkspacePage";
import { getProposalByIdAction } from "@/app/actions/proposals";
import { ORGANIZATION_BLOCKED_CODE, ORGANIZATION_BLOCKED_SIGN_OUT_PATH } from "@/lib/auth/organizationBlocked";
import { isSafeProposalId } from "@/lib/aiAssistant/handoff";
import { notFound, redirect } from "next/navigation";
import ProposalLoadRecovery from '@/components/proposals/ProposalLoadRecovery';
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Proposal assistant" };

// Live-AI calls (conversation replies, requirement extraction, draft
// generation) routinely run 10-30s. Vercel's default function timeout is
// well below that and kills the request before the API answers, which the
// UI surfaces as an unresponsive backend. 60s is the Hobby-plan ceiling.
export const maxDuration = 60;

const conversationsEnabled = process.env.NEXT_PUBLIC_CONVERSATIONS_ENABLED === "true";

// Canonical URL for an existing proposal's assistant. `/proposals/add-new-proposal`
// stays the "start something new" entry and redirects here as soon as a proposal
// exists, so there is exactly one surface for the conversation.
const Page = async ({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ task?: string }>;
}) => {
  const { id } = await params;

  if (!conversationsEnabled || !isSafeProposalId(id)) notFound();

  // Revalidate ownership and availability at the destination. The selector is
  // only a convenience; it never becomes an authorization boundary.
  const proposal = await getProposalByIdAction(id);
  if (!proposal.success) {
    if (proposal.status === 404) notFound();
    // RFPilot paused the organization: leave through the exit that says so.
    if (proposal.status === 401 && proposal.code === ORGANIZATION_BLOCKED_CODE) redirect(ORGANIZATION_BLOCKED_SIGN_OUT_PATH);
    if (proposal.status === 401) redirect(`/sign-in?${new URLSearchParams({ callbackUrl: `/proposals/${id}/assistant`, reason: 'session-expired' })}`);
    return <ProposalLoadRecovery denied={proposal.status === 403} />;
  }

  // ?task=generate_draft (the workflow shell's "Create my first draft" CTA)
  // asks the workspace to start draft generation on arrival.
  const { task } = (await searchParams) ?? {};

  return (
    <AssistantWorkspacePage
      initialProposalId={id}
      autoTask={task === "generate_draft" ? "generate_draft" : undefined}
    />
  );
};

export default Page;
