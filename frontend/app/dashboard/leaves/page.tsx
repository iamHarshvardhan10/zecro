import type { Metadata } from "next";

import { LeavesView } from "@/components/dashboard/modules/leaves/LeavesView";

export const metadata: Metadata = { title: "Leaves" };

export default function LeavesPage() {
  return <LeavesView />;
}
