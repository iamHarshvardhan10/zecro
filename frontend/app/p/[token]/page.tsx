import type { Metadata } from "next";
import { Suspense } from "react";

import { PublicProposalView } from "@/components/public/PublicProposalView";

// The page a client opens from a proposal email. No sign-in: the unguessable token is the access.
export const metadata: Metadata = {
  title: "Proposal",
  robots: { index: false, follow: false },
  // The token is in the URL: don't leak it to sites linked from the proposal.
  referrer: "no-referrer",
};

export default function PublicProposalPage() {
  // PublicProposalView reads the token from the URL (useParams), which is only known at request time.
  return (
    <Suspense>
      <PublicProposalView />
    </Suspense>
  );
}
