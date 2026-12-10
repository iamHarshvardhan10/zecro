import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { ProposalsView } from "@/components/dashboard/modules/proposals/ProposalsView";
import { Button } from "@/components/ui/button";
import { PROPOSALS } from "@/data/mock/finance";

export const metadata: Metadata = { title: "Proposals" };

export default function ProposalsPage() {
  return (
    <>
      <PageHeader
        title="Proposals"
        description="Create estimates, see when clients open them and track acceptance."
        actions={
          <Button className="rounded-full">
            <Plus /> New proposal
          </Button>
        }
      />
      <ProposalsView proposals={PROPOSALS} />
    </>
  );
}
