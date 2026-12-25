import type { Metadata } from "next";
import { Suspense } from "react";

import { HealthView } from "@/components/admin/HealthView";

export const metadata: Metadata = { title: "System health" };

// AdminShell holds the page back until the session is confirmed; Next.js's check would only warn about that.
export const instant = false;

export default function AdminHealthPage() {
  return (
    <Suspense>
      <HealthView />
    </Suspense>
  );
}
