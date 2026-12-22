import type { Metadata } from "next";
import { Suspense } from "react";

import { InventoryView } from "@/components/dashboard/modules/inventory/InventoryView";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  // InventoryView reads ?tab=, ?item= and ?po= from the URL.
  return (
    <Suspense>
      <InventoryView />
    </Suspense>
  );
}
