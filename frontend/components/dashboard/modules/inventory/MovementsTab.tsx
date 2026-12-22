"use client";

import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { MovementPage, MovementQuery, MovementType } from "@/types/inventory";

import { MOVEMENT_TYPE, errorMessage, inr, qty } from "./inventoryOptions";
import { Banner } from "./shared";

const loadLookups = () => Promise.all([api.inventoryItems(), api.inventoryLocations()]);
const ALL = "all";
const PAGE_SIZE = 50;

export function MovementsTab() {
  const lookups = useApiData(loadLookups);
  const [itemId, setItemId] = useState(ALL);
  const [locationId, setLocationId] = useState(ALL);
  const [type, setType] = useState<MovementType | typeof ALL>(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<MovementPage | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query: MovementQuery = {
    itemId: itemId === ALL ? undefined : itemId,
    locationId: locationId === ALL ? undefined : locationId,
    type: type === ALL ? undefined : type,
    from: from || undefined,
    to: to || undefined,
  };
  const key = JSON.stringify(query);

  useEffect(() => {
    let cancelled = false;
    api.movements({ ...JSON.parse(key), page, pageSize: PAGE_SIZE }).then(
      (r) => {
        if (cancelled) return;
        setResult(r);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [key, page]);

  const filter = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  if (lookups.error) return <Banner tone="error">{lookups.error}</Banner>;
  if (!lookups.data) return <Skeleton className="h-96 rounded-2xl" />;
  const [items, locations] = lookups.data;
  const stockItems = items.filter((i) => i.kind === "stock");
  const pages = result ? Math.max(1, Math.ceil(result.total / PAGE_SIZE)) : 1;

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-muted">Every change to stock, in order: what came in, what went out, transfers and counts, with who did it. Entries can’t be edited; a mistake is corrected with a stock count.</p>
      <div className="grid gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <FormField id="mv-item" label="Item" className="lg:col-span-2">
          <SelectField
            id="mv-item"
            value={itemId}
            onChange={filter(setItemId)}
            options={[{ value: ALL, label: "All items" }, ...stockItems.map((i) => ({ value: i.id, label: `${i.name} (${i.sku})` }))]}
          />
        </FormField>
        <FormField id="mv-loc" label="Location">
          <SelectField id="mv-loc" value={locationId} onChange={filter(setLocationId)} options={[{ value: ALL, label: "All locations" }, ...locations.map((l) => ({ value: l.id, label: l.name }))]} />
        </FormField>
        <FormField id="mv-type" label="Type">
          <SelectField
            id="mv-type"
            value={type}
            onChange={filter(setType)}
            options={[{ value: ALL, label: "All types" }, ...(Object.keys(MOVEMENT_TYPE) as MovementType[]).map((t) => ({ value: t, label: MOVEMENT_TYPE[t].label }))]}
          />
        </FormField>
        <FormField id="mv-from" label="From">
          <Input id="mv-from" type="date" value={from} max={to || undefined} onChange={(e) => filter(setFrom)(e.target.value)} />
        </FormField>
        <FormField id="mv-to" label="To">
          <Input id="mv-to" type="date" value={to} min={from || undefined} onChange={(e) => filter(setTo)(e.target.value)} />
        </FormField>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-muted">{result ? `${result.total} movement${result.total === 1 ? "" : "s"}` : "Loading…"}</p>
        <Button variant="outline" size="sm" onClick={() => void api.exportMovements(query).catch((err) => setError(errorMessage(err)))}>
          <Download /> Export CSV
        </Button>
      </div>

      {error && <Banner tone="error">{error}</Banner>}

      <div className="overflow-hidden rounded-xl border border-border">
        <Table>
          <TableHeader className="bg-surface/70">
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-xs font-normal text-ink-muted">When</TableHead>
              <TableHead className="text-xs font-normal text-ink-muted">Item</TableHead>
              <TableHead className="text-xs font-normal text-ink-muted">Type</TableHead>
              <TableHead className="hidden text-xs font-normal text-ink-muted md:table-cell">Location</TableHead>
              <TableHead className="text-right text-xs font-normal text-ink-muted">Qty</TableHead>
              <TableHead className="hidden text-right text-xs font-normal text-ink-muted lg:table-cell">Value</TableHead>
              <TableHead className="hidden text-right text-xs font-normal text-ink-muted sm:table-cell">Balance</TableHead>
              <TableHead className="hidden text-xs font-normal text-ink-muted xl:table-cell">Reference</TableHead>
              <TableHead className="hidden text-xs font-normal text-ink-muted lg:table-cell">By</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!result ? (
              <TableRow>
                <TableCell colSpan={9}>
                  <Skeleton className="h-40" />
                </TableCell>
              </TableRow>
            ) : result.movements.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={9}>
                  <EmptyState title="No movements" description="Try other filters." />
                </TableCell>
              </TableRow>
            ) : (
              result.movements.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="whitespace-nowrap text-xs text-ink-muted">
                    {new Date(m.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{m.item.name}</p>
                    <p className="text-xs text-ink-subtle">
                      {m.item.sku}
                      {m.batchNo ? ` · batch ${m.batchNo}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusPill {...MOVEMENT_TYPE[m.type]} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{m.location.name}</TableCell>
                  <TableCell className={`text-right tabular-nums ${m.quantity < 0 ? "text-red-600" : "text-[#55700a]"}`}>
                    {m.quantity > 0 ? "+" : ""}
                    {qty(m.quantity)} <span className="text-ink-subtle">{m.item.unit}</span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">{m.value != null ? inr(m.value) : "—"}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{qty(m.balanceAfter)}</TableCell>
                  <TableCell className="hidden max-w-48 xl:table-cell">
                    <p className="truncate">{m.reference ?? m.purchaseOrder?.number ?? "—"}</p>
                    {m.note && <p className="truncate text-xs text-ink-subtle">{m.note}</p>}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{m.createdBy?.name ?? "—"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-end gap-1 text-xs text-ink-muted">
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <span className="px-2">
          Page {page} of {pages}
        </span>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
