"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ClipboardCheck,
  Download,
  Eye,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { RowActions, type RowAction } from "@/components/dashboard/common/RowActions";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { Item } from "@/types/inventory";

import { ImportDialog } from "./ImportDialog";
import { ItemDetailSheet } from "./ItemDetailSheet";
import { ItemFormDialog } from "./ItemFormDialog";
import { STOCK_STATUS, errorMessage, inr, qty } from "./inventoryOptions";
import { Banner } from "./shared";
import { StockOpDialog, type StockOp } from "./StockOpDialog";

const load = () => Promise.all([api.inventoryItems(), api.inventoryLocations(), api.suppliers()]);

type Filter = "all" | "stock" | "asset" | "low" | "expiring" | "archived";
type Row = Item & { shownQty: number; statusRank: number };
const ALL = "all";

export function ItemsTab({ canManage, initialItemId }: { canManage: boolean; initialItemId: string | null }) {
  const { data, error, reload } = useApiData(load);
  const [filter, setFilter] = useState<Filter>("all");
  const [locationFilter, setLocationFilter] = useState(ALL);
  const [categoryFilter, setCategoryFilter] = useState(ALL);
  const [detailId, setDetailId] = useState<string | null>(initialItemId);
  const [detailVersion, setDetailVersion] = useState(0);
  const [editing, setEditing] = useState<Item | null | "new">(null);
  const [op, setOp] = useState<{ op: StockOp; item: Item } | null>(null);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const refresh = (message?: string) => {
    reload();
    setDetailVersion((v) => v + 1);
    if (message) setNotice({ tone: "success", text: message });
  };

  const items = useMemo(() => data?.[0] ?? [], [data]);
  const categories = useMemo(() => [...new Set(items.map((i) => i.category).filter(Boolean) as string[])].sort(), [items]);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const [, locations, suppliers] = data;

  const active = items.filter((i) => !i.archived);
  const count = (f: Filter) =>
    f === "archived"
      ? items.length - active.length
      : f === "all"
        ? active.length
        : f === "low"
          ? active.filter((i) => i.status === "low" || i.status === "out").length
          : f === "expiring"
            ? active.filter((i) => (i.expiringBatches ?? 0) > 0).length
            : active.filter((i) => i.kind === f).length;

  const rows: Row[] = (filter === "archived" ? items.filter((i) => i.archived) : active)
    .filter((i) =>
      filter === "stock" || filter === "asset"
        ? i.kind === filter
        : filter === "low"
          ? i.status === "low" || i.status === "out"
          : filter === "expiring"
            ? (i.expiringBatches ?? 0) > 0
            : true,
    )
    .filter((i) => categoryFilter === ALL || i.category === categoryFilter)
    .filter((i) => locationFilter === ALL || (i.byLocation[locationFilter] ?? 0) > 0)
    .map((i) => ({
      ...i,
      shownQty: i.kind === "asset" ? (i.assets?.total ?? 0) : locationFilter === ALL ? i.onHand : (i.byLocation[locationFilter] ?? 0),
      statusRank: i.status === "out" ? 0 : i.status === "low" ? 1 : 2,
    }));

  const actionsFor = (i: Item): RowAction[] => [
    { label: "Details", icon: Eye, onSelect: () => setDetailId(i.id) },
    ...(canManage && !i.archived && i.kind === "stock"
      ? [
          { label: "Receive", icon: ArrowDownToLine, onSelect: () => setOp({ op: "receive", item: i }) },
          { label: "Issue", icon: ArrowUpFromLine, onSelect: () => setOp({ op: "issue", item: i }), disabled: i.onHand <= 0 },
          { label: "Transfer", icon: ArrowLeftRight, onSelect: () => setOp({ op: "transfer", item: i }), disabled: i.onHand <= 0 || locations.length < 2 },
          { label: "Stock count", icon: ClipboardCheck, onSelect: () => setOp({ op: "adjust", item: i }) },
        ]
      : []),
    ...(canManage
      ? [
          { label: "Edit", icon: Pencil, onSelect: () => setEditing(i) },
          i.archived
            ? {
                label: "Restore",
                icon: ArchiveRestore,
                onSelect: () =>
                  void api.updateItem(i.id, { archived: false }).then(
                    () => refresh(`${i.name} restored`),
                    (err) => setNotice({ tone: "error", text: errorMessage(err) }),
                  ),
              }
            : { label: "Delete or archive", icon: i.onHand > 0 ? Archive : Trash2, onSelect: () => setRemoving(i), destructive: true },
        ]
      : []),
  ];

  const locationName = locationFilter === ALL ? null : locations.find((l) => l.id === locationFilter)?.name;

  const columns: Column<Row>[] = [
    {
      id: "item",
      header: "Item",
      sortKey: "name",
      cell: (i) => (
        <button type="button" onClick={() => setDetailId(i.id)} className="text-left">
          <p className="font-medium hover:underline">{i.name}</p>
          <p className="text-xs text-ink-subtle">
            {i.sku}
            {i.kind === "asset" ? " · asset" : ""}
            {i.trackBatches ? " · batches" : ""}
          </p>
        </button>
      ),
    },
    { id: "category", header: "Category", sortKey: "category", cell: (i) => i.category ?? "—", className: "hidden lg:table-cell" },
    {
      id: "qty",
      header: locationName ? `At ${locationName}` : "On hand",
      sortKey: "shownQty",
      align: "right",
      cell: (i) =>
        i.kind === "asset" ? (
          <div>
            <p className="tabular-nums">{i.assets?.total ?? 0} units</p>
            <p className="text-xs text-ink-subtle">
              {i.assets?.assigned ?? 0} assigned · {i.assets?.available ?? 0} free
            </p>
          </div>
        ) : (
          <div>
            <p className="tabular-nums">
              {qty(i.shownQty)} <span className="text-ink-subtle">{i.unit}</span>
            </p>
            {i.onOrder > 0 && <p className="text-xs text-ink-subtle">+{qty(i.onOrder)} on order</p>}
          </div>
        ),
    },
    {
      id: "status",
      header: "Status",
      sortKey: "statusRank",
      cell: (i) => (
        <div className="flex flex-wrap gap-1">
          {i.status ? <StatusPill {...STOCK_STATUS[i.status]} /> : <span className="text-xs text-ink-subtle">—</span>}
          {(i.expiringBatches ?? 0) > 0 && <StatusPill tone="danger" label={`${i.expiringBatches} expiring`} />}
        </div>
      ),
    },
    {
      id: "reorder",
      header: "Reorder at",
      sortKey: "reorderLevel",
      align: "right",
      className: "hidden xl:table-cell",
      cell: (i) => (i.reorderLevel != null ? <span className="tabular-nums">{qty(i.reorderLevel)}</span> : <span className="text-ink-subtle">—</span>),
    },
    {
      id: "value",
      header: "Value",
      sortKey: "stockValue",
      align: "right",
      className: "hidden md:table-cell",
      cell: (i) =>
        i.kind === "stock" ? (
          <div>
            <p className="tabular-nums">{inr(i.stockValue)}</p>
            <p className="text-xs text-ink-subtle">avg {inr(i.avgCost)}</p>
          </div>
        ) : (
          <span className="text-ink-subtle">—</span>
        ),
    },
    {
      id: "supplier",
      header: "Supplier",
      cell: (i) => i.preferredSupplier?.name ?? "—",
      className: "hidden 2xl:table-cell",
    },
    { id: "actions", header: "", align: "right", cell: (i) => <RowActions actions={actionsFor(i)} label={`Actions for ${i.name}`} /> },
  ];

  return (
    <div className="grid gap-4">
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: count("all") },
            { value: "stock", label: "Stock", count: count("stock") },
            { value: "asset", label: "Assets", count: count("asset") },
            { value: "low", label: "Low / out", count: count("low") },
            { value: "expiring", label: "Expiring", count: count("expiring") },
            { value: "archived", label: "Archived", count: count("archived") },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void api.exportItems().catch((err) => setNotice({ tone: "error", text: errorMessage(err) }))}>
            <Download /> Export CSV
          </Button>
          {canManage && (
            <>
              <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
                <Upload /> Import CSV
              </Button>
              <Button size="sm" className="rounded-full" onClick={() => setEditing("new")}>
                <Plus /> Add item
              </Button>
            </>
          )}
        </div>
      </div>

      <DataTable
        data={rows}
        columns={columns}
        getRowId={(i) => i.id}
        searchKeys={["name", "sku", "category", "hsnCode"]}
        searchPlaceholder="Search name, SKU, HSN…"
        initialSort={{ key: "name", direction: "asc" }}
        pageSize={20}
        emptyTitle={items.length ? "No items match" : "No items yet"}
        toolbar={
          <>
            <SelectField
              aria-label="Location"
              value={locationFilter}
              onChange={setLocationFilter}
              className="w-44"
              options={[{ value: ALL, label: "All locations" }, ...locations.filter((l) => !l.archived).map((l) => ({ value: l.id, label: l.name }))]}
            />
            {categories.length > 0 && (
              <SelectField
                aria-label="Category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                className="w-40"
                options={[{ value: ALL, label: "All categories" }, ...categories.map((c) => ({ value: c, label: c }))]}
              />
            )}
          </>
        }
      />

      <ItemDetailSheet
        itemId={detailId}
        version={detailVersion}
        locations={locations}
        canManage={canManage}
        onClose={() => setDetailId(null)}
        onEdit={(i) => setEditing(i)}
        onStockOp={(o, i) => setOp({ op: o, item: i })}
      />
      <ItemFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        item={editing === "new" ? null : editing}
        locations={locations}
        suppliers={suppliers}
        categories={categories}
        onSaved={(saved) => refresh(editing === "new" ? `${saved.name} added` : `${saved.name} saved`)}
      />
      <StockOpDialog op={op?.op ?? null} item={op?.item ?? null} locations={locations} onOpenChange={(o) => !o && setOp(null)} onDone={refresh} />
      <ImportDialog open={importing} onOpenChange={setImporting} locations={locations} onImported={refresh} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ""}?`}
        description="An item that has never had stock, units or purchase orders is deleted. One with history is archived instead: it disappears from lists and reorder alerts, and its history is kept. You can restore it from the Archived filter."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          const r = await api.deleteItem(removing.id);
          if (detailId === removing.id) setDetailId(null);
          refresh(r.archived ? `${removing.name} archived` : `${removing.name} deleted`);
        }}
      />
    </div>
  );
}
