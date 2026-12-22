import type { Metadata } from "next";
import { Suspense } from "react";

import { HrView } from "@/components/dashboard/modules/hr/HrView";

export const metadata: Metadata = { title: "People" };

export default function HrPage() {
  // HrView reads ?tab= and ?employee= from the URL.
  return (
    <Suspense>
      <HrView />
    </Suspense>
  );
}
