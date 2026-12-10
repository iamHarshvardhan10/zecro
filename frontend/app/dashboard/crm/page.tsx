import type { Metadata } from "next";

import { CrmView } from "@/components/dashboard/modules/crm/CrmView";

export const metadata: Metadata = { title: "CRM" };

export default function CrmPage() {
  return <CrmView />;
}
