"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { usePermission } from "@/hooks/useSession";

import { AssetsTab } from "./AssetsTab";
import { ItemsTab } from "./ItemsTab";
import { LocationsTab } from "./LocationsTab";
import { MovementsTab } from "./MovementsTab";
import { MyAssets } from "./MyAssets";
import { OverviewTab } from "./OverviewTab";
import { PurchaseOrdersTab } from "./PurchaseOrdersTab";
import { InventorySettingsTab } from "./SettingsTab";
import { SuppliersTab } from "./SuppliersTab";

export type InventoryTab =
  | "overview"
  | "items"
  | "assets"
  | "orders"
  | "suppliers"
  | "locations"
  | "movements"
  | "settings"
  | "mine";

const TABS: { value: InventoryTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "items", label: "Items" },
  { value: "assets", label: "Assets" },
  { value: "orders", label: "Purchase orders" },
  { value: "movements", label: "Stock ledger" },
  { value: "suppliers", label: "Suppliers" },
  { value: "locations", label: "Locations" },
  { value: "settings", label: "Settings" },
  { value: "mine", label: "My assets" },
];

export function InventoryView() {
  const router = useRouter();
  const params = useSearchParams();
  const canView = usePermission("inventory.view");
  const canManage = usePermission("inventory.view", "inventory.manage");

  const requested = params.get("tab") as InventoryTab | null;
  const tab: InventoryTab = canView ? (TABS.some((t) => t.value === requested) ? requested! : "overview") : "mine";
  const open = (next: InventoryTab, extra?: Record<string, string>) => {
    const q = new URLSearchParams({ ...(next === "overview" ? {} : { tab: next }), ...(extra ?? {}) }).toString();
    router.replace(q ? `/dashboard/inventory?${q}` : "/dashboard/inventory");
  };

  return (
    <>
      <PageHeader
        title={canView ? "Inventory" : "My assets"}
        description={
          canView
            ? "Stock across locations, company assets with who has them, suppliers and purchase orders."
            : "Company equipment that has been given to you."
        }
      />
      {canView && <FilterTabs value={tab} onChange={(t) => open(t)} options={TABS} className="self-start" />}
      {tab === "overview" && <OverviewTab canManage={canManage} onOpen={open} />}
      {tab === "items" && <ItemsTab canManage={canManage} initialItemId={params.get("item")} />}
      {tab === "assets" && <AssetsTab canManage={canManage} />}
      {tab === "orders" && <PurchaseOrdersTab canManage={canManage} initialOrderId={params.get("po")} reorderFor={params.get("reorder")} />}
      {tab === "movements" && <MovementsTab />}
      {tab === "suppliers" && <SuppliersTab canManage={canManage} />}
      {tab === "locations" && <LocationsTab canManage={canManage} />}
      {tab === "settings" && <InventorySettingsTab canManage={canManage} />}
      {tab === "mine" && <MyAssets />}
    </>
  );
}
