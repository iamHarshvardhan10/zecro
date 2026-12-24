import type { Metadata } from "next";

import { MeetView } from "@/components/dashboard/modules/meet/MeetView";

export const metadata: Metadata = { title: "Meet" };

export default function MeetPage() {
  return <MeetView />;
}
