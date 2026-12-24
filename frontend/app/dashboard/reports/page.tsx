import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportsView } from "@/components/dashboard/modules/reports/ReportsView";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  // ReportsView reads the tab and period from the address, which needs a Suspense boundary.
  return (
    <Suspense>
      <ReportsView />
    </Suspense>
  );
}
