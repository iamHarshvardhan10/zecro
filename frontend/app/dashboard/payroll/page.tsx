import type { Metadata } from "next";
import { Suspense } from "react";

import { PayrollView } from "@/components/dashboard/modules/payroll/PayrollView";

export const metadata: Metadata = { title: "Payroll" };

export default function PayrollPage() {
  // PayrollView reads ?tab= from the URL.
  return (
    <Suspense>
      <PayrollView />
    </Suspense>
  );
}
