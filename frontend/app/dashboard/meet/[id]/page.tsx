import type { Metadata } from "next";
import { Suspense } from "react";

import { MeetingDetailView } from "@/components/dashboard/modules/meet/MeetingDetailView";

export const metadata: Metadata = { title: "Meeting" };

export default function MeetingPage() {
  return (
    <Suspense>
      <MeetingDetailView />
    </Suspense>
  );
}
