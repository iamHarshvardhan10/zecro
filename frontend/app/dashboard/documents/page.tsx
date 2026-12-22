import type { Metadata } from "next";
import { Suspense } from "react";

import { DocumentsView } from "@/components/dashboard/modules/documents/DocumentsView";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  // DocumentsView reads ?tab= from the URL.
  return (
    <Suspense>
      <DocumentsView />
    </Suspense>
  );
}
