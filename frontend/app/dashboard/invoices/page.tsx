import type { Metadata } from "next";

import { InvoicesView } from "@/components/dashboard/modules/invoices/InvoicesView";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return <InvoicesView />;
}
