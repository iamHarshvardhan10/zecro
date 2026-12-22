"use client";

import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  Laptop,
  PackageX,
  ShoppingCart,
  Warehouse,
} from "lucide-react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { formatDate, formatTimestamp } from "@/lib/format";
import type { ReorderRow } from "@/types/inventory";

import type { InventoryTab } from "./InventoryView";
import { MOVEMENT_TYPE, PO_STATUS, STOCK_STATUS, inr, qty, qtyUnit } from "./inventoryOptions";
import { Banner } from "./shared";

const load = () => Promise.all([api.inventoryOverview(), api.inventoryLocations()]);

export function OverviewTab({ canManage, onOpen }: { canManage: boolean; onOpen: (tab: InventoryTab, extra?: Record<string, string>) => void }) {
  const { data, error } = useApiData(load);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const [o, locations] = data;
  const s = o.stats;

  // Low items grouped by preferred supplier, so each group becomes one purchase order.
  const groups = new Map<string, { supplier: { id: string; name: string } | null; rows: ReorderRow[] }>();
  for (const r of o.reorder) {
    const key = r.preferredSupplier?.id ?? "none";
    const g = groups.get(key) ?? { supplier: r.preferredSupplier, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  const maxValue = Math.max(1, ...o.valueByLocation.map((l) => l.value));

  return (
    <div className="grid gap-5">
      {locations.length === 0 && (
        <Banner tone="info">
          Start by adding where you keep things (a warehouse, office or store), then add your items.
          {canManage && (
            <Button size="sm" variant="outline" className="bg-white" onClick={() => onOpen("locations")}>
              Add a location
            </Button>
          )}
        </Banner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Stock value" value={inr(s.stockValue)} icon={Warehouse} accent="blue" hint={`${s.stockItems} stock items, at average cost`} />
        <StatCard label="Low stock" value={String(s.lowStock)} icon={AlertTriangle} accent="lime" hint="at or below reorder level" />
        <StatCard label="Out of stock" value={String(s.outOfStock)} icon={PackageX} accent="purple" hint="nothing left anywhere" />
        <StatCard label="Expiring soon" value={String(s.expiringBatches)} icon={CalendarClock} accent="purple" hint="batches" />
        <StatCard label="Items" value={String(s.items)} icon={Boxes} accent="purple" hint="active stock and asset items" />
        <StatCard label="Open purchase orders" value={String(s.openPurchaseOrders)} icon={ShoppingCart} accent="blue" hint="draft, sent or partly received" />
        <StatCard label="Assets in use" value={String(s.assets.assigned)} icon={Laptop} accent="lime" hint={`${s.assets.available} available · ${s.assets.inRepair} in repair`} />
        <SectionCard title="Value by location" className="py-4" contentClassName="grid gap-2">
          {o.valueByLocation.length === 0 ? (
            <p className="text-xs text-ink-subtle">No locations yet.</p>
          ) : (
            o.valueByLocation.map((l) => (
              <div key={l.id} className="grid gap-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate text-ink">{l.name}</span>
                  <span className="tabular-nums text-ink-muted">{inr(l.value)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-brand-blue" style={{ width: `${(l.value / maxValue) * 100}%` }} />
                </div>
              </div>
            ))
          )}
        </SectionCard>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard
          title="Reorder"
          description="Items at or below their reorder level, grouped by preferred supplier."
          contentClassName="grid gap-4"
        >
          {groups.size === 0 ? (
            <EmptyState title="Nothing to reorder" description="Set a reorder level on items to be warned before they run out." />
          ) : (
            [...groups.values()].map((g) => (
              <div key={g.supplier?.id ?? "none"} className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-ink">{g.supplier?.name ?? "No preferred supplier"}</p>
                  {canManage && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onOpen("orders", { reorder: g.rows.map((r) => `${r.id}:${r.suggestedQty}`).join(","), ...(g.supplier ? { supplier: g.supplier.id } : {}) })}
                    >
                      <ShoppingCart /> Order {g.rows.length === 1 ? "it" : `these ${g.rows.length}`}
                    </Button>
                  )}
                </div>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {g.rows.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <button type="button" className="min-w-0 text-left" onClick={() => onOpen("items", { item: r.id })}>
                        <p className="truncate font-medium hover:underline">{r.name}</p>
                        <p className="text-xs text-ink-subtle">
                          {r.sku} · {qtyUnit(r.onHand, r.unit)} left{r.reorderLevel != null ? `, reorder at ${qty(r.reorderLevel)}` : ""}
                          {r.onOrder > 0 ? ` · ${qty(r.onOrder)} on order` : ""}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-ink-muted">order {qty(r.suggestedQty)}</span>
                        <StatusPill {...STOCK_STATUS[r.status]} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </SectionCard>

        <SectionCard title="Expiring batches" description="Use these first, or write them off.">
          {o.expiring.length === 0 ? (
            <EmptyState title="Nothing expiring soon" icon={CalendarClock} />
          ) : (
            <ul className="divide-y divide-border">
              {o.expiring.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <button type="button" className="min-w-0 text-left" onClick={() => onOpen("items", { item: b.item.id })}>
                    <p className="truncate font-medium hover:underline">{b.item.name}</p>
                    <p className="text-xs text-ink-subtle">
                      Batch {b.batchNo} · {b.location} · {qtyUnit(b.quantity, b.item.unit)}
                    </p>
                  </button>
                  <StatusPill
                    tone={b.daysToExpiry != null && b.daysToExpiry < 0 ? "danger" : "warning"}
                    label={
                      b.daysToExpiry != null && b.daysToExpiry < 0
                        ? `Expired ${formatDate(b.expiryDate!)}`
                        : b.daysToExpiry === 0
                          ? "Expires today"
                          : `${formatDate(b.expiryDate!)} · ${b.daysToExpiry}d`
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Open purchase orders"
          action={
            <Button size="sm" variant="ghost" onClick={() => onOpen("orders")}>
              See all
            </Button>
          }
        >
          {o.openPurchaseOrders.length === 0 ? (
            <EmptyState title="No open purchase orders" icon={ShoppingCart} />
          ) : (
            <ul className="divide-y divide-border">
              {o.openPurchaseOrders.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpen("orders", { po: p.id })} className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {p.number} · {p.supplier}
                      </span>
                      <span className="block text-xs text-ink-subtle">
                        {p.expectedDate ? `Expected ${formatDate(p.expectedDate)}` : "No delivery date"} · {inr(p.total)}
                      </span>
                    </span>
                    <StatusPill {...PO_STATUS[p.status]} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent stock activity"
          action={
            <Button size="sm" variant="ghost" onClick={() => onOpen("movements")}>
              Stock ledger
            </Button>
          }
        >
          {o.recentMovements.length === 0 ? (
            <EmptyState title="No stock movements yet" />
          ) : (
            <ul className="divide-y divide-border">
              {o.recentMovements.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">
                      <span className="font-medium">{m.item.name}</span>{" "}
                      <span className={m.quantity < 0 ? "text-red-600" : "text-[#55700a]"}>
                        {m.quantity > 0 ? "+" : ""}
                        {qtyUnit(m.quantity, m.item.unit)}
                      </span>
                    </span>
                    <span className="block text-xs text-ink-subtle">
                      {m.location.name} · {m.createdBy?.name ?? "—"} · {formatTimestamp(m.createdAt)}
                    </span>
                  </span>
                  <StatusPill {...MOVEMENT_TYPE[m.type]} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
