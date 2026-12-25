import type { Metadata } from "next";
import { Suspense } from "react";

import { TeamView } from "@/components/dashboard/modules/team/TeamView";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  // TeamView reads ?member= from the URL.
  return (
    <Suspense>
      <TeamView />
    </Suspense>
  );
}
