"use client";

import { Ban, Download, Eye, Mail, PackageCheck, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { DataTable, type Column } from "@/components/dashboard/common/DataTable";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { RowActions, type RowAction } from "@/components/dashboard/common/RowActions";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { formatDate, formatTimestamp } from "@/lib/format";
import type { PurchaseOrder, PurchaseOrderStatus } from "@/types/inventory";

import { PO_STATUS, errorMessage, inr, qty } from "./inventoryOptions";
import { ReceiveDialog, SendPurchaseOrderDialog } from "./PurchaseOrderDialogs";
import { PurchaseOrderEditor, type PoDraft } from "./PurchaseOrderEditor";
import { Banner, DetailGrid } from "./shared";

const load = () => Promise.all([api.purchaseOrders(), api.inventoryItems(), api.suppliers(), api.inventoryLocations()]);

type Filter = "open" | "all" | PurchaseOrderStatus;
type Row = PurchaseOrder & { supplierName: string; sortDate: string };

/** ?reorder=itemId:qty,itemId:qty&supplier=id → a draft to prefill a new order. */
const draftFromUrl = (reorder: string | null, supplier: string | null): PoDraft | null =>
  reorder
    ? {
        supplierId: supplier ?? undefined,
        lines: reorder
          .split(",")
          .map((p) => p.split(":"))
          .filter(([id, q]) => id && Number(q) > 0)
          .map(([itemId, q]) => ({ itemId, quantity: Number(q) })),
      }
    : null;

export function PurchaseOrdersTab({ canManage, initialOrderId, reorderFor }: { canManage: boolean; initialOrderId: string | null; reorderFor: string | null }) {
  const session = useSession();
  const params = useSearchParams();
  const { data, error, reload, setData } = useApiData(load);
  const [filter, setFilter] = useState<Filter>("open");
  const [detailId, setDetailId] = useState<string | null>(initialOrderId);
  const initialDraft = canManage ? draftFromUrl(reorderFor, params.get("supplier")) : null;
  const [editing, setEditing] = useState<PurchaseOrder | "new" | null>(initialDraft ? "new" : null);
  const [draft, setDraft] = useState<PoDraft | null>(initialDraft);
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const [sending, setSending] = useState<PurchaseOrder | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "cancel" | "delete"; order: PurchaseOrder } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const [orders, items, suppliers, locations] = data;

  const upsert = (order: PurchaseOrder) =>
    setData((d) => (d ? [[order, ...d[0].filter((o) => o.id !== order.id)], d[1], d[2], d[3]] : d));
  const done = (order: PurchaseOrder, text: string, tone: "success" | "warning" = "success") => {
    upsert(order);
    setNotice({ tone, text });
    reload(); // item quantities changed too
  };
  const fail = (err: unknown) => setNotice({ tone: "error", text: errorMessage(err) });

  const isOpen = (o: PurchaseOrder) => ["draft", "sent", "partially_received"].includes(o.status);
  const count = (f: Filter) => (f === "all" ? orders.length : f === "open" ? orders.filter(isOpen).length : orders.filter((o) => o.status === f).length);
  const rows: Row[] = orders
    .filter((o) => (filter === "all" ? true : filter === "open" ? isOpen(o) : o.status === filter))
    .map((o) => ({ ...o, supplierName: o.supplier.name, sortDate: o.orderDate }));

  const actionsFor = (o: PurchaseOrder): RowAction[] => [
    { label: "Details", icon: Eye, onSelect: () => setDetailId(o.id) },
    { label: "Download PDF", icon: Download, onSelect: () => void api.downloadPurchaseOrder(o.id).catch(fail) },
    ...(canManage
      ? [
          ...(o.status !== "cancelled" ? [{ label: o.status === "draft" ? "Email to supplier" : "Email again", icon: Mail, onSelect: () => setSending(o) }] : []),
          ...(o.status === "draft"
            ? [{ label: "Mark as sent", icon: Send, onSelect: () => void api.markPurchaseOrderSent(o.id).then((u) => done(u, `${o.number} marked as sent`), fail) }]
            : []),
          ...(o.status === "sent" || o.status === "partially_received" ? [{ label: "Receive delivery", icon: PackageCheck, onSelect: () => setReceiving(o) }] : []),
          ...(isOpen(o) ? [{ label: "Edit", icon: Pencil, onSelect: () => setEditing(o) }] : []),
          ...(o.status === "draft"
            ? [{ label: "Delete draft", icon: Trash2, destructive: true, onSelect: () => setConfirm({ kind: "delete", order: o }) }]
            : isOpen(o)
              ? [{ label: "Cancel order", icon: Ban, destructive: true, onSelect: () => setConfirm({ kind: "cancel", order: o }) }]
              : []),
        ]
      : []),
  ];

  const columns: Column<Row>[] = [
    {
      id: "number",
      header: "PO",
      sortKey: "number",
      cell: (o) => (
        <button type="button" onClick={() => setDetailId(o.id)} className="text-left">
          <p className="font-medium hover:underline">{o.number}</p>
          <p className="text-xs text-ink-subtle">{formatDate(o.orderDate)}</p>
        </button>
      ),
    },
    { id: "supplier", header: "Supplier", sortKey: "supplierName", cell: (o) => o.supplier.name },
    { id: "location", header: "Deliver to", cell: (o) => o.location.name, className: "hidden lg:table-cell" },
    {
      id: "expected",
      header: "Expected",
      sortKey: "expectedDate",
      className: "hidden md:table-cell",
      cell: (o) =>
        o.expectedDate ? <span className={o.overdue ? "text-red-600" : ""}>{formatDate(o.expectedDate)}{o.overdue ? " · late" : ""}</span> : "—",
    },
    { id: "total", header: "Total", sortKey: "total", align: "right", cell: (o) => <span className="tabular-nums">{inr(o.total)}</span> },
    {
      id: "status",
      header: "Status",
      sortKey: "status",
      cell: (o) => (
        <div className="grid gap-1">
          <StatusPill {...PO_STATUS[o.status]} />
          {o.status === "partially_received" && <span className="text-xs text-ink-subtle">{Math.round(o.received)}% of lines</span>}
        </div>
      ),
    },
    { id: "actions", header: "", align: "right", cell: (o) => <RowActions actions={actionsFor(o)} label={`Actions for ${o.number}`} /> },
  ];

  const detail = orders.find((o) => o.id === detailId) ?? null;

  return (
    <div className="grid gap-4">
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: "Open", count: count("open") },
            { value: "draft", label: "Drafts", count: count("draft") },
            { value: "sent", label: "Sent", count: count("sent") },
            { value: "partially_received", label: "Partly received", count: count("partially_received") },
            { value: "received", label: "Received", count: count("received") },
            { value: "cancelled", label: "Cancelled", count: count("cancelled") },
            { value: "all", label: "All", count: count("all") },
          ]}
        />
        {canManage && (
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => {
              setDraft(null);
              setEditing("new");
            }}
          >
            <Plus /> New purchase order
          </Button>
        )}
      </div>

      <DataTable
        data={rows}
        columns={columns}
        getRowId={(o) => o.id}
        searchKeys={["number", "supplierName"]}
        searchPlaceholder="Search PO number or supplier…"
        pageSize={15}
        emptyTitle={orders.length ? "No purchase orders here" : "No purchase orders yet"}
      />

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetailId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {detail && (
            <>
              <SheetHeader>
                <SheetTitle className="flex flex-wrap items-center gap-2">
                  {detail.number} <StatusPill {...PO_STATUS[detail.status]} />
                  {detail.overdue && <StatusPill tone="danger" label="Late" />}
                </SheetTitle>
                <SheetDescription>
                  {detail.supplier.name} · {inr(detail.total)}
                </SheetDescription>
              </SheetHeader>
              <div className="grid gap-5 px-4 pb-6">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => void api.downloadPurchaseOrder(detail.id).catch(fail)}>
                    <Download /> PDF
                  </Button>
                  {canManage && detail.status !== "cancelled" && (
                    <Button size="sm" variant="outline" onClick={() => setSending(detail)}>
                      <Mail /> Email to supplier
                    </Button>
                  )}
                  {canManage && (detail.status === "sent" || detail.status === "partially_received") && (
                    <Button size="sm" onClick={() => setReceiving(detail)}>
                      <PackageCheck /> Receive delivery
                    </Button>
                  )}
                  {canManage && detail.status === "draft" && (
                    <Button size="sm" variant="outline" onClick={() => void api.markPurchaseOrderSent(detail.id).then((u) => done(u, `${detail.number} marked as sent`), fail)}>
                      <Send /> Mark as sent
                    </Button>
                  )}
                  {canManage && isOpen(detail) && (
                    <Button size="sm" variant="ghost" onClick={() => setEditing(detail)}>
                      <Pencil /> Edit
                    </Button>
                  )}
                </div>

                <DetailGrid
                  rows={[
                    ["Supplier", [detail.supplier.name, detail.supplier.email, detail.supplier.phone].filter(Boolean).join(" · ")],
                    ["Deliver to", detail.location.name],
                    ["Order date", formatDate(detail.orderDate)],
                    ["Expected", detail.expectedDate ? formatDate(detail.expectedDate) : "—"],
                    ["Payment terms", detail.supplier.paymentTerms ?? "—"],
                    ["Sent", detail.sentAt ? formatTimestamp(detail.sentAt) : "Not yet"],
                    ["Created by", detail.createdBy?.name ?? "—"],
                  ]}
                />

                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-surface/70 text-xs text-ink-muted">
                      <tr>
                        <th className="px-3 py-2 text-left font-normal">Item</th>
                        <th className="px-3 py-2 text-right font-normal">Ordered</th>
                        <th className="px-3 py-2 text-right font-normal">Received</th>
                        <th className="px-3 py-2 text-right font-normal">Rate</th>
                        <th className="px-3 py-2 text-right font-normal">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.lines.map((l) => (
                        <tr key={l.id}>
                          <td className="px-3 py-2">
                            <p className="font-medium">{l.item.name}</p>
                            <p className="text-xs text-ink-subtle">
                              {l.item.sku}
                              {l.item.hsnCode ? ` · HSN ${l.item.hsnCode}` : ""} · GST {l.gstRate}%
                            </p>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {qty(l.quantity)} {l.item.unit}
                          </td>
                          <td className={`px-3 py-2 text-right tabular-nums ${l.receivedQty >= l.quantity ? "text-[#55700a]" : ""}`}>{qty(l.receivedQty)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{inr(l.unitCost)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{inr(l.base)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="text-sm">
                      <tr className="border-t border-border">
                        <td colSpan={4} className="px-3 py-1.5 text-right text-ink-muted">Subtotal</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{inr(detail.subtotal)}</td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="px-3 py-1.5 text-right text-ink-muted">GST</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{inr(detail.taxTotal)}</td>
                      </tr>
                      <tr className="font-medium">
                        <td colSpan={4} className="px-3 py-1.5 text-right">Total</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{inr(detail.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                {detail.notes && (
                  <div>
                    <p className="text-xs text-ink-muted">Notes</p>
                    <p className="whitespace-pre-line text-sm">{detail.notes}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <PurchaseOrderEditor
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setDraft(null);
          }
        }}
        order={editing === "new" ? null : editing}
        draft={draft}
        items={items}
        suppliers={suppliers}
        locations={locations}
        onSaved={(o) => {
          done(o, editing === "new" ? `${o.number} saved as a draft. Email it to the supplier or mark it as sent.` : `${o.number} saved`);
          setDetailId(o.id);
        }}
      />
      <ReceiveDialog order={receiving} onOpenChange={(o) => !o && setReceiving(null)} onDone={(o, msg) => done(o, msg)} />
      <SendPurchaseOrderDialog
        order={sending}
        senderName={session.user.name}
        orgName={session.organization.name}
        onOpenChange={(o) => !o && setSending(null)}
        onDone={(o, msg, delivered) => (delivered ? done(o, msg) : setNotice({ tone: "warning", text: msg }))}
      />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === "delete" ? `Delete ${confirm.order.number}?` : `Cancel ${confirm?.order.number ?? ""}?`}
        description={
          confirm?.kind === "delete"
            ? "The draft is removed. Its number isn’t reused."
            : "Nothing more can be received on it. Anything already received stays in stock. Let the supplier know separately."
        }
        confirmLabel={confirm?.kind === "delete" ? "Delete draft" : "Cancel order"}
        destructive
        onConfirm={async () => {
          if (!confirm) return;
          if (confirm.kind === "delete") {
            await api.deletePurchaseOrder(confirm.order.id);
            setData((d) => (d ? [d[0].filter((o) => o.id !== confirm.order.id), d[1], d[2], d[3]] : d));
            if (detailId === confirm.order.id) setDetailId(null);
            setNotice({ tone: "success", text: `${confirm.order.number} deleted` });
          } else {
            done(await api.cancelPurchaseOrder(confirm.order.id), `${confirm.order.number} cancelled`);
          }
        }}
      />
    </div>
  );
}
