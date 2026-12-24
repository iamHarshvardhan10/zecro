import type { Metadata } from "next";
import { Suspense } from "react";

import { FinanceView } from "@/components/dashboard/modules/finance/FinanceView";

export const metadata: Metadata = { title: "Finance" };

export default function FinancePage() {
  // FinanceView reads ?tab=, which needs a Suspense boundary.
  return (
    <Suspense>
      <FinanceView />
    </Suspense>
  );
}
