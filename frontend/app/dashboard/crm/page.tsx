import type { Metadata } from "next";
import { Suspense } from "react";

import { CrmView } from "@/components/dashboard/modules/crm/CrmView";

export const metadata: Metadata = { title: "CRM" };

export default function CrmPage() {
  // CrmView reads ?tab= and ?client= from the URL.
  return (
    <Suspense>
      <CrmView />
    </Suspense>
  );
}
