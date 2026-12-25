import type { Metadata } from "next";
import { Suspense } from "react";

import { OrganizationsView } from "@/components/admin/OrganizationsView";

export const metadata: Metadata = { title: "Organizations" };

// AdminShell holds the page back until the session is confirmed; Next.js's check would only warn about that.
export const instant = false;

export default function AdminOrganizationsPage() {
  return (
    <Suspense>
      <OrganizationsView />
    </Suspense>
  );
}
