import type { Metadata } from "next";

import { SchedulingView } from "@/components/dashboard/modules/scheduling/SchedulingView";

export const metadata: Metadata = { title: "Scheduling" };

export default function SchedulingPage() {
  return <SchedulingView />;
}
