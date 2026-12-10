"use client";

import { AlertTriangle, Minus, Package, PackageX, Plus, RefreshCw, Warehouse } from "lucide-react";
import { useState } from "react";

import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { adjustStock, restock, selectProducts } from "@/redux/slices/inventorySlice";
import type { Product } from "@/types/dashboard";

type StockLevel = "in_stock" | "low" | "out";
type Filter = "all" | StockLevel;

function stockLevel(product: Product): StockLevel {
  if (product.stock === 0) return "out";
  if (product.stock <= product.reorderLevel) return "low";
  return "in_stock";
}

const LEVEL_META = {
  in_stock: { label: "In stock", tone: "success" },
  low: { label: "Low stock", tone: "warning" },
  out: { label: "Out of stock", tone: "danger" },
} as const;

export function InventoryView() {
  const dispatch = useAppDispatch();
  const products = useAppSelector(selectProducts);
  const [filter, setFilter] = useState<Filter>("all");

  const visible = filter === "all" ? products : products.filter((p) => stockLevel(p) === filter);
  const count = (level: StockLevel) => products.filter((p) => stockLevel(p) === level).length;
  // Services/digital items have "infinite" stock; keep them out of valuation.
  const physical = products.filter((p) => p.warehouse !== "Digital");
  const stockValue = physical.reduce((sum, p) => sum + p.stock * p.unitCost, 0);
  const needsReorder = products.filter((p) => stockLevel(p) !== "in_stock");

  const columns: Column<Product>[] = [
    {
      id: "product",
      header: "Product",
      sortKey: "name",
      cell: (p) => (
        <div>
          <p className="font-medium">{p.name}</p>
          <p className="text-xs text-ink-subtle">{p.sku}</p>
        </div>
      ),
    },
    { id: "category", header: "Category", sortKey: "category", cell: (p) => p.category, className: "hidden lg:table-cell" },
    { id: "warehouse", header: "Warehouse", sortKey: "warehouse", cell: (p) => p.warehouse, className: "hidden md:table-cell" },
    {
      id: "stock",
      header: "Stock",
      sortKey: "stock",
      className: "min-w-40",
      cell: (p) => {
        const level = stockLevel(p);
        const target = Math.max(p.reorderLevel * 2, 1);
        return (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-ink">{p.stock} units</span>
              <StatusPill {...LEVEL_META[level]} />
            </div>
            <MeterBar
              value={(p.stock / target) * 100}
              accent={level === "in_stock" ? "lime" : level === "low" ? "purple" : "danger"}
              label={`${p.name} stock level`}
            />
          </div>
        );
      },
    },
    { id: "price", header: "Unit price", sortKey: "unitPrice", align: "right", cell: (p) => formatCurrency(p.unitPrice), className: "hidden sm:table-cell" },
    {
      id: "adjust",
      header: "Adjust",
      align: "right",
      cell: (p) => (
        <div className="flex justify-end gap-1">
          <Button size="icon-sm" variant="outline" aria-label={`Remove one ${p.name}`} disabled={p.stock === 0} onClick={() => dispatch(adjustStock({ id: p.id, delta: -1 }))}>
            <Minus />
          </Button>
          <Button size="icon-sm" variant="outline" aria-label={`Add one ${p.name}`} onClick={() => dispatch(adjustStock({ id: p.id, delta: 1 }))}>
            <Plus />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Inventory" description="Stock levels, reorder alerts and warehouse valuation." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Products" value={String(products.length)} icon={Package} accent="purple" hint="active SKUs" />
        <StatCard label="Stock value" value={formatCurrency(stockValue)} icon={Warehouse} accent="blue" hint="at cost" />
        <StatCard label="Low stock" value={String(count("low"))} icon={AlertTriangle} accent="lime" hint="below reorder level" />
        <StatCard label="Out of stock" value={String(count("out"))} icon={PackageX} accent="purple" hint="needs action" />
      </div>

      {needsReorder.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-ink">
            <AlertTriangle className="size-4 text-orange-500" aria-hidden />
            {needsReorder.length} product{needsReorder.length > 1 ? "s need" : " needs"} reordering:{" "}
            <span className="text-ink-muted">{needsReorder.map((p) => p.name).join(", ")}</span>
          </p>
          <Button
            variant="outline"
            className="shrink-0 rounded-full bg-white"
            onClick={() => needsReorder.forEach((p) => dispatch(restock(p.id)))}
          >
            <RefreshCw /> Restock all
          </Button>
        </div>
      )}

      <DataTable
        data={visible}
        columns={columns}
        getRowId={(p) => p.id}
        searchKeys={["name", "sku", "category", "supplier"]}
        searchPlaceholder="Search products or SKU…"
        toolbar={
          <FilterTabs<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: products.length },
              { value: "in_stock", label: "In stock", count: count("in_stock") },
              { value: "low", label: "Low", count: count("low") },
              { value: "out", label: "Out", count: count("out") },
            ]}
          />
        }
      />
    </>
  );
}
