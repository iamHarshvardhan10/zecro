import type { Metadata } from "next";
import { Suspense } from "react";

import { OverviewView } from "@/components/admin/OverviewView";

export const metadata: Metadata = { title: "Overview" };

// AdminShell holds the page back until the session is confirmed; Next.js's check would only warn about that.
export const instant = false;

export default function AdminOverviewPage() {
  return (
    <Suspense>
      <OverviewView />
    </Suspense>
  );
}
