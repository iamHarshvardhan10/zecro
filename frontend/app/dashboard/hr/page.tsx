import type { Metadata } from "next";

import { HrView } from "@/components/dashboard/modules/hr/HrView";

export const metadata: Metadata = { title: "People" };

export default function HrPage() {
  return <HrView />;
}
