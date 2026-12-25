import type { Metadata } from "next";
import { Suspense } from "react";

import { OrganizationView } from "@/components/admin/OrganizationView";

export const metadata: Metadata = { title: "Organization" };

// AdminShell holds the page back until the session is confirmed; Next.js's check would only warn about that.
export const instant = false;

export default function AdminOrganizationPage() {
  return (
    <Suspense>
      <OrganizationView />
    </Suspense>
  );
}
