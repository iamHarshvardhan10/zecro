import type { Metadata } from "next";
import { Suspense } from "react";

import { PublicInvoiceView } from "@/components/public/PublicInvoiceView";

// The page a client opens from an invoice email. No sign-in: the unguessable token is the access.
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function PublicInvoicePage() {
  return (
    <Suspense>
      <PublicInvoiceView />
    </Suspense>
  );
}
