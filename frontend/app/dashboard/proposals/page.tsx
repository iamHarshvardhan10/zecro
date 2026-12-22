import type { Metadata } from "next";
import { Suspense } from "react";

import { ProposalsView } from "@/components/dashboard/modules/proposals/ProposalsView";

export const metadata: Metadata = { title: "Proposals" };

export default function ProposalsPage() {
  // ProposalsView reads ?tab=, ?proposal= and ?new=&deal=&client= from the URL.
  return (
    <Suspense>
      <ProposalsView />
    </Suspense>
  );
}
