import type { Metadata } from "next";
import { Suspense } from "react";

import { InvoicesView } from "@/components/dashboard/modules/invoices/InvoicesView";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  // InvoicesView reads ?tab=, ?invoice=, ?client=, ?new= and ?fromProposal= from the URL.
  return (
    <Suspense>
      <InvoicesView />
    </Suspense>
  );
}
