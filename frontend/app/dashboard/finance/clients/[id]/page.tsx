import type { Metadata } from "next";
import { Suspense } from "react";

import { ClientFinanceView } from "@/components/dashboard/modules/finance/FinanceDetailView";

export const metadata: Metadata = { title: "Client finance" };

export default function ClientFinancePage() {
  return (
    <Suspense>
      <ClientFinanceView />
    </Suspense>
  );
}
