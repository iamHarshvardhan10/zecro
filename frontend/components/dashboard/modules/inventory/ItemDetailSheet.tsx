"use client";

import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, ClipboardCheck, Pencil } from "lucide-react";
import { useEffect, useState } from "react";

import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate, formatTimestamp } from "@/lib/format";
import type { ItemDetail, Location } from "@/types/inventory";

import { ASSET_STATUS, CONDITION_LABEL, MOVEMENT_TYPE, STOCK_STATUS, errorMessage, inr, qty, qtyUnit } from "./inventoryOptions";
import { Banner, DetailGrid } from "./shared";
import type { StockOp } from "./StockOpDialog";

type Props = {
  itemId: string | null;
  /** Bumped by the parent after a change so the sheet reloads. */
  version: number;
  locations: Location[];
  canManage: boolean;
  onClose: () => void;
  onEdit: (item: ItemDetail) => void;
  onStockOp: (op: StockOp, item: ItemDetail) => void;
};

export function ItemDetailSheet({ itemId, version, locations, canManage, onClose, onEdit, onStockOp }: Props) {
  const [item, setItem] = useState<ItemDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!itemId) return;
    let cancelled = false;
    api.inventoryItem(itemId).then(
      (d) => {
        if (cancelled) return;
        setItem(d);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [itemId, version]);

  const shown = item && item.id === itemId ? item : null;
  const locName = (id: string) => locations.find((l) => l.id === id)?.name ?? "—";

  return (
    <Sheet open={!!itemId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {!shown ? (
          <div className="grid gap-3 p-6">
            {error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}
          </div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {shown.name}
                {shown.status && <StatusPill {...STOCK_STATUS[shown.status]} />}
                {shown.archived && <StatusPill tone="neutral" label="Archived" />}
              </SheetTitle>
              <SheetDescription>
                {shown.sku} · {shown.kind === "asset" ? "Asset" : "Stock item"}
                {shown.category ? ` · ${shown.category}` : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="grid gap-5 px-4 pb-6">
              {canManage && !shown.archived && (
                <div className="flex flex-wrap gap-2">
                  {shown.kind === "stock" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => onStockOp("receive", shown)}>
                        <ArrowDownToLine /> Receive
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onStockOp("issue", shown)} disabled={shown.onHand <= 0}>
                        <ArrowUpFromLine /> Issue
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onStockOp("transfer", shown)} disabled={shown.onHand <= 0}>
                        <ArrowLeftRight /> Transfer
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => onStockOp("adjust", shown)}>
                        <ClipboardCheck /> Count
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => onEdit(shown)}>
                    <Pencil /> Edit
                  </Button>
                </div>
              )}

              {shown.kind === "stock" ? (
                <div className="grid grid-cols-3 gap-2 text-sm">
                  {[
                    ["On hand", qtyUnit(shown.onHand, shown.unit)],
                    ["Value", inr(shown.stockValue)],
                    ["On order", qtyUnit(shown.onOrder, shown.unit)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-surface p-3">
                      <p className="text-xs text-ink-muted">{label}</p>
                      <p className="font-medium tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-sm">
                  {[
                    ["Units", String(shown.units.filter((u) => !["retired", "lost"].includes(u.status)).length)],
                    ["Assigned", String(shown.units.filter((u) => u.status === "assigned").length)],
                    ["Available", String(shown.units.filter((u) => u.status === "available").length)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-surface p-3">
                      <p className="text-xs text-ink-muted">{label}</p>
                      <p className="font-medium tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
              )}

              <DetailGrid
                rows={[
                  ["Purchase price", `${inr(shown.costPrice)} + ${shown.gstRate}% GST`],
                  ...(shown.kind === "stock" ? ([["Average cost", inr(shown.avgCost)]] as [string, string][]) : []),
                  ["Selling price", shown.sellingPrice != null ? inr(shown.sellingPrice) : "—"],
                  ["HSN / SAC", shown.hsnCode ?? "—"],
                  ...(shown.kind === "stock"
                    ? ([
                        ["Reorder level", shown.reorderLevel != null ? qtyUnit(shown.reorderLevel, shown.unit) : "Not set"],
                        ["Reorder quantity", shown.reorderQty != null ? qtyUnit(shown.reorderQty, shown.unit) : "—"],
                        ["Batches & expiry", shown.trackBatches ? "Tracked" : "Not tracked"],
                      ] as [string, string][])
                    : []),
                  ["Preferred supplier", shown.preferredSupplier?.name ?? "—"],
                  ...(shown.description ? ([["Description", shown.description]] as [string, string][]) : []),
                ]}
              />

              {shown.kind === "stock" && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Stock by location</h3>
                  {Object.keys(shown.byLocation).length === 0 ? (
                    <p className="text-xs text-ink-subtle">No stock anywhere.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                      {Object.entries(shown.byLocation).map(([id, q]) => (
                        <li key={id} className="flex justify-between px-3 py-2">
                          <span>{locName(id)}</span>
                          <span className="tabular-nums">{qtyUnit(q, shown.unit)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {shown.trackBatches && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Batches</h3>
                  {shown.batches.length === 0 ? (
                    <p className="text-xs text-ink-subtle">No batches in stock.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                      {shown.batches.map((b) => (
                        <li key={b.id} className="flex items-center justify-between gap-2 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block font-medium">{b.batchNo}</span>
                            <span className="block text-xs text-ink-subtle">
                              {b.location} · {qtyUnit(b.quantity, shown.unit)} · {inr(b.unitCost)}/{shown.unit}
                            </span>
                          </span>
                          {b.expiryDate ? (
                            <StatusPill
                              tone={b.daysToExpiry! < 0 ? "danger" : b.daysToExpiry! <= 30 ? "warning" : "neutral"}
                              label={b.daysToExpiry! < 0 ? `Expired ${formatDate(b.expiryDate)}` : `Exp ${formatDate(b.expiryDate)}`}
                            />
                          ) : (
                            <span className="text-xs text-ink-subtle">No expiry</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {shown.openOrders.length > 0 && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">On order</h3>
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {shown.openOrders.map((o) => (
                      <li key={o.purchaseOrderId} className="flex justify-between gap-2 px-3 py-2">
                        <span>
                          {o.number} · {o.supplier}
                          {o.expectedDate && <span className="block text-xs text-ink-subtle">Expected {formatDate(o.expectedDate)}</span>}
                        </span>
                        <span className="tabular-nums">{qtyUnit(o.outstanding, shown.unit)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {shown.kind === "asset" && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Units</h3>
                  {shown.units.length === 0 ? (
                    <p className="text-xs text-ink-subtle">No units yet. Add them on the Assets tab, or receive them on a purchase order.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                      {shown.units.map((u) => (
                        <li key={u.id} className="flex items-center justify-between gap-2 px-3 py-2">
                          <span className="min-w-0">
                            <span className="block font-medium">
                              {u.assetTag}
                              {u.serialNumber ? <span className="font-normal text-ink-muted"> · {u.serialNumber}</span> : null}
                            </span>
                            <span className="block text-xs text-ink-subtle">
                              {u.assignedTo ? `With ${u.assignedTo.name}` : (u.location?.name ?? "No location")} · {CONDITION_LABEL[u.condition]}
                            </span>
                          </span>
                          <StatusPill {...ASSET_STATUS[u.status]} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {shown.kind === "stock" && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">History</h3>
                  {shown.movements.length === 0 ? (
                    <p className="text-xs text-ink-subtle">No movements yet.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                      {shown.movements.map((m) => (
                        <li key={m.id} className="flex items-start justify-between gap-2 px-3 py-2">
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2">
                              <StatusPill {...MOVEMENT_TYPE[m.type]} />
                              <span className={m.quantity < 0 ? "text-red-600" : "text-[#55700a]"}>
                                {m.quantity > 0 ? "+" : ""}
                                {qty(m.quantity)}
                              </span>
                            </span>
                            <span className="mt-0.5 block text-xs text-ink-subtle">
                              {m.location.name}
                              {m.batchNo ? ` · batch ${m.batchNo}` : ""}
                              {m.reference || m.purchaseOrder ? ` · ${m.reference ?? m.purchaseOrder?.number}` : ""}
                              {m.note ? ` · ${m.note}` : ""}
                            </span>
                            <span className="block text-xs text-ink-subtle">
                              {m.createdBy?.name ?? "—"} · {formatTimestamp(m.createdAt)}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-ink-muted tabular-nums">bal {qty(m.balanceAfter)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
