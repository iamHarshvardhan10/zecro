import type { Metadata } from "next";
import { Suspense } from "react";

import { ProjectFinanceView } from "@/components/dashboard/modules/finance/FinanceDetailView";

export const metadata: Metadata = { title: "Project finance" };

export default function ProjectFinancePage() {
  return (
    <Suspense>
      <ProjectFinanceView />
    </Suspense>
  );
}
