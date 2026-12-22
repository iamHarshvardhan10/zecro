"use client";

import { Archive, Eye, Pencil, Plus, RotateCcw, SearchX, Trash2, UserPlus, Wrench } from "lucide-react";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { RowActions, type RowAction } from "@/components/dashboard/common/RowActions";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { formatDate, formatTimestamp } from "@/lib/format";
import type { Asset, AssetDetail, AssetStatus } from "@/types/inventory";

import { AddAssetsDialog, AssetStatusDialog, AssignDialog, EditAssetDialog, ReturnDialog, type StatusChange } from "./AssetDialogs";
import { ASSET_EVENT_LABEL, ASSET_STATUS, CONDITION_LABEL, errorMessage, inr } from "./inventoryOptions";
import { Banner, DetailGrid } from "./shared";

const load = () => Promise.all([api.assets(), api.inventoryItems(), api.inventoryLocations(), api.inventoryMembers()]);

type Filter = "in_use" | AssetStatus | "all";
type Row = Asset & { itemName: string; holder: string; warrantySort: string };
const ALL = "all";

export function AssetsTab({ canManage }: { canManage: boolean }) {
  const { data, error, reload } = useApiData(load);
  const [filter, setFilter] = useState<Filter>("in_use");
  const [itemFilter, setItemFilter] = useState(ALL);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [assigning, setAssigning] = useState<Asset | null>(null);
  const [returning, setReturning] = useState<Asset | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const done = (text: string) => {
    reload();
    setVersion((v) => v + 1);
    setNotice({ tone: "success", text });
  };

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const [assets, items, locations, members] = data;

  const inUse = (a: Asset) => a.status !== "retired" && a.status !== "lost";
  const count = (f: Filter) => (f === "all" ? assets.length : f === "in_use" ? assets.filter(inUse).length : assets.filter((a) => a.status === f).length);
  const assetItems = items.filter((i) => i.kind === "asset");
  const rows: Row[] = assets
    .filter((a) => (filter === "all" ? true : filter === "in_use" ? inUse(a) : a.status === filter))
    .filter((a) => itemFilter === ALL || a.item.id === itemFilter)
    .map((a) => ({ ...a, itemName: a.item.name, holder: a.assignedTo?.name ?? a.location?.name ?? "", warrantySort: a.warrantyUntil ?? "9999" }));

  const actionsFor = (a: Asset): RowAction[] => [
    { label: "Details & history", icon: Eye, onSelect: () => setDetailId(a.id) },
    ...(canManage
      ? [
          ...(a.status === "available" ? [{ label: "Give to someone", icon: UserPlus, onSelect: () => setAssigning(a) }] : []),
          ...(a.status === "assigned" ? [{ label: "Take back", icon: RotateCcw, onSelect: () => setReturning(a) }] : []),
          ...(a.status === "available" || a.status === "assigned"
            ? [{ label: "Send for repair", icon: Wrench, onSelect: () => setStatusChange({ asset: a, status: "in_repair" }) }]
            : []),
          ...(a.status === "in_repair" || a.status === "retired" || a.status === "lost"
            ? [{ label: "Back in service", icon: RotateCcw, onSelect: () => setStatusChange({ asset: a, status: "available" }) }]
            : []),
          { label: "Edit", icon: Pencil, onSelect: () => setEditing(a) },
          ...(a.status !== "retired" ? [{ label: "Retire", icon: Archive, destructive: true, onSelect: () => setStatusChange({ asset: a, status: "retired" }) }] : []),
          ...(a.status !== "lost" ? [{ label: "Mark lost", icon: SearchX, destructive: true, onSelect: () => setStatusChange({ asset: a, status: "lost" }) }] : []),
          { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(a) },
        ]
      : []),
  ];

  const columns: Column<Row>[] = [
    {
      id: "tag",
      header: "Asset",
      sortKey: "assetTag",
      cell: (a) => (
        <button type="button" onClick={() => setDetailId(a.id)} className="text-left">
          <p className="font-medium hover:underline">{a.assetTag}</p>
          <p className="text-xs text-ink-subtle">{a.serialNumber ?? "No serial"}</p>
        </button>
      ),
    },
    { id: "item", header: "Item", sortKey: "itemName", cell: (a) => a.item.name },
    {
      id: "holder",
      header: "With / at",
      sortKey: "holder",
      cell: (a) =>
        a.assignedTo ? (
          <div>
            <p>{a.assignedTo.name}</p>
            {a.dueBackAt && <p className={`text-xs ${a.overdue ? "text-red-600" : "text-ink-subtle"}`}>Due back {formatDate(a.dueBackAt)}</p>}
          </div>
        ) : (
          <span className="text-ink-muted">{a.location?.name ?? "—"}</span>
        ),
    },
    { id: "condition", header: "Condition", sortKey: "condition", cell: (a) => CONDITION_LABEL[a.condition], className: "hidden md:table-cell" },
    {
      id: "warranty",
      header: "Warranty",
      sortKey: "warrantySort",
      className: "hidden lg:table-cell",
      cell: (a) => (a.warrantyUntil ? <span className={a.warrantyExpired ? "text-ink-subtle line-through" : ""}>{formatDate(a.warrantyUntil)}</span> : "—"),
    },
    { id: "status", header: "Status", sortKey: "status", cell: (a) => <StatusPill {...ASSET_STATUS[a.status]} /> },
    { id: "actions", header: "", align: "right", cell: (a) => <RowActions actions={actionsFor(a)} label={`Actions for ${a.assetTag}`} /> },
  ];

  return (
    <div className="grid gap-4">
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "in_use", label: "In use", count: count("in_use") },
            { value: "available", label: "Available", count: count("available") },
            { value: "assigned", label: "Assigned", count: count("assigned") },
            { value: "in_repair", label: "In repair", count: count("in_repair") },
            { value: "retired", label: "Retired", count: count("retired") },
            { value: "lost", label: "Lost", count: count("lost") },
            { value: "all", label: "All", count: count("all") },
          ]}
        />
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setAdding(true)}>
            <Plus /> Add units
          </Button>
        )}
      </div>

      <DataTable
        data={rows}
        columns={columns}
        getRowId={(a) => a.id}
        searchKeys={["assetTag", "serialNumber", "itemName", "holder"]}
        searchPlaceholder="Search tag, serial, item, person…"
        pageSize={20}
        initialSort={{ key: "assetTag", direction: "asc" }}
        emptyTitle={assets.length ? "No assets here" : "No assets yet"}
        toolbar={
          assetItems.length > 0 && (
            <SelectField
              aria-label="Item"
              value={itemFilter}
              onChange={setItemFilter}
              className="w-48"
              options={[{ value: ALL, label: "All asset items" }, ...assetItems.map((i) => ({ value: i.id, label: i.name }))]}
            />
          )
        }
      />

      <AssetSheet
        assetId={detailId}
        version={version}
        canManage={canManage}
        onClose={() => setDetailId(null)}
        onNote={() => setVersion((v) => v + 1)}
      />
      <AddAssetsDialog open={adding} onOpenChange={setAdding} items={items} locations={locations} onDone={done} />
      <AssignDialog asset={assigning} members={members} onOpenChange={(o) => !o && setAssigning(null)} onDone={done} />
      <ReturnDialog asset={returning} locations={locations} onOpenChange={(o) => !o && setReturning(null)} onDone={done} />
      <AssetStatusDialog change={statusChange} onOpenChange={(o) => !o && setStatusChange(null)} onDone={done} />
      <EditAssetDialog asset={editing} locations={locations} onOpenChange={(o) => !o && setEditing(null)} onDone={done} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.assetTag ?? ""}?`}
        description="The unit and its history are removed for good. To keep the history, retire it instead."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api.deleteAsset(deleting.id);
          if (detailId === deleting.id) setDetailId(null);
          done(`${deleting.assetTag} deleted`);
        }}
      />
    </div>
  );
}

function AssetSheet({
  assetId,
  version,
  canManage,
  onClose,
  onNote,
}: {
  assetId: string | null;
  version: number;
  canManage: boolean;
  onClose: () => void;
  onNote: () => void;
}) {
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!assetId) return;
    let cancelled = false;
    api.asset(assetId).then(
      (a) => {
        if (cancelled) return;
        setAsset(a);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [assetId, version]);

  const shown = asset && asset.id === assetId ? asset : null;

  const addNote = async () => {
    if (!shown || !note.trim()) return;
    setSaving(true);
    try {
      setAsset(await api.addAssetNote(shown.id, note.trim()));
      setNote("");
      onNote();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={!!assetId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {!shown ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-80 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {shown.assetTag} <StatusPill {...ASSET_STATUS[shown.status]} />
                {shown.overdue && <StatusPill tone="danger" label="Overdue" />}
              </SheetTitle>
              <SheetDescription>{shown.item.name}</SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-4 pb-6">
              <DetailGrid
                rows={[
                  ["Serial number", shown.serialNumber ?? "—"],
                  ["With", shown.assignedTo ? `${shown.assignedTo.name}${shown.assignedAt ? ` since ${formatTimestamp(shown.assignedAt)}` : ""}` : "Nobody"],
                  ...(shown.dueBackAt ? ([["Due back", formatDate(shown.dueBackAt)]] as [string, string][]) : []),
                  ["Kept at", shown.location?.name ?? "—"],
                  ["Condition", CONDITION_LABEL[shown.condition]],
                  ["Purchased", [shown.purchaseDate ? formatDate(shown.purchaseDate) : null, shown.purchaseCost != null ? inr(shown.purchaseCost) : null].filter(Boolean).join(" · ") || "—"],
                  ["Warranty", shown.warrantyUntil ? `${formatDate(shown.warrantyUntil)}${shown.warrantyExpired ? " (expired)" : ""}` : "—"],
                  ...(shown.purchaseOrder ? ([["Purchase order", shown.purchaseOrder.number]] as [string, string][]) : []),
                  ...(shown.notes ? ([["Notes", shown.notes]] as [string, string][]) : []),
                ]}
              />

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">History</h3>
                <ol className="relative grid gap-3 border-l border-border pl-4">
                  {shown.events.map((e) => (
                    <li key={e.id} className="text-sm">
                      <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-brand-purple" aria-hidden />
                      <p>
                        <span className="font-medium">{ASSET_EVENT_LABEL[e.type]}</span>
                        {e.user && (e.type === "assigned" || e.type === "returned") ? ` ${e.user.name}` : ""}
                        {e.condition && e.type !== "note" ? <span className="text-ink-muted"> · {CONDITION_LABEL[e.condition]}</span> : null}
                      </p>
                      {e.note && <p className="text-ink-muted">{e.note}</p>}
                      <p className="text-xs text-ink-subtle">
                        {formatTimestamp(e.createdAt)}
                        {e.by ? ` · by ${e.by.name}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
                {canManage && (
                  <div className="flex gap-2 pt-1">
                    <Input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Add a note (e.g. battery replaced)" />
                    <Button variant="outline" onClick={() => void addNote()} disabled={saving || !note.trim()}>
                      Add
                    </Button>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
