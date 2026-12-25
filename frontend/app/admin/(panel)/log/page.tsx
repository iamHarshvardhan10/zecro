import type { Metadata } from "next";
import { Suspense } from "react";

import { LogView } from "@/components/admin/LogView";

export const metadata: Metadata = { title: "Admin log" };

// AdminShell holds the page back until the session is confirmed; Next.js's check would only warn about that.
export const instant = false;

export default function AdminLogPage() {
  return (
    <Suspense>
      <LogView />
    </Suspense>
  );
}
