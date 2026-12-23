import type { Metadata } from "next";
import { Suspense } from "react";

import { ConnectView } from "@/components/dashboard/modules/connect/ConnectView";

export const metadata: Metadata = { title: "Connect" };

export default function ConnectPage() {
  return (
    <Suspense>
      <ConnectView />
    </Suspense>
  );
}
