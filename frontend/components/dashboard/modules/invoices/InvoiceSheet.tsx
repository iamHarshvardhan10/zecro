"use client";

import { Copy, Download, Eye, FileMinus, IndianRupee, Pencil, Send, SendHorizontal, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { InvoiceDetail } from "@/types/invoices";

import { Banner, DetailGrid } from "../inventory/shared";
import { MODE_LABEL, errorMessage, fmtDate, inr, statusOf } from "./invoiceOptions";

type Props = {
  invoiceId: string | null;
  version: number;
  canManage: boolean;
  onClose: () => void;
  onEdit: (i: InvoiceDetail) => void;
  onSend: (i: InvoiceDetail) => void;
  onPayment: (i: InvoiceDetail) => void;
  onCredit: (i: InvoiceDetail) => void;
  onChanged: () => void;
};

export function InvoiceSheet({ invoiceId, version, canManage, onClose, onEdit, onSend, onPayment, onCredit, onChanged }: Props) {
  const [inv, setInv] = useState<InvoiceDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; label: string; action: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!invoiceId) return;
    let cancelled = false;
    api.invoice(invoiceId).then(
      (d) => {
        if (cancelled) return;
        setInv(d);
        setError(null);
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [invoiceId, version]);

  const i = inv && inv.id === invoiceId ? inv : null;
  const fail = (err: unknown) => setNotice({ tone: "error", text: errorMessage(err) });
  const token = i?.link.split("/i/")[1];
  const issued = i && i.status !== "draft";
  const open = i && (i.status === "sent" || i.status === "partially_paid");

  return (
    <Sheet open={!!invoiceId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {!i ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {i.number ?? "Draft invoice"} <StatusPill {...statusOf(i)} />
              </SheetTitle>
              <SheetDescription>
                {i.client?.name} · {inr(i.total)}
                {i.title ? ` · ${i.title}` : ""}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-4 pb-8">
              {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

              <div className="flex flex-wrap gap-2">
                {canManage && i.status === "draft" && (
                  <>
                    <Button size="sm" onClick={() => onSend(i)}>
                      <Send /> Issue & send
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void api.markInvoiceSent(i.id).then((n) => {
                          setInv(n);
                          onChanged();
                          setNotice({ tone: "info", text: `Issued as ${n.number}` });
                        }, fail)
                      }
                    >
                      <SendHorizontal /> Issue without email
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onEdit(i)}>
                      <Pencil /> Edit
                    </Button>
                  </>
                )}
                {canManage && open && (
                  <>
                    <Button size="sm" onClick={() => onPayment(i)}>
                      <IndianRupee /> Record payment
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onSend(i)}>
                      <Send /> Send again
                    </Button>
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => void api.downloadInvoice(i.id).catch(fail)}>
                  <Download /> PDF{i.status === "draft" ? " (preview)" : ""}
                </Button>
                {issued && token && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await navigator.clipboard.writeText(i.link);
                        setNotice({ tone: "info", text: "Client link copied" });
                      }}
                    >
                      <Copy /> Copy link
                    </Button>
                    <Button size="sm" variant="ghost" render={<a href={`/i/${token}?preview=1`} target="_blank" rel="noreferrer" />}>
                      <Eye /> Client view
                    </Button>
                  </>
                )}
                {canManage && (i.status === "sent" || i.status === "partially_paid" || i.status === "paid") && (
                  <Button size="sm" variant="ghost" onClick={() => onCredit(i)}>
                    <FileMinus /> Credit note
                  </Button>
                )}
                {canManage && i.status === "draft" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600"
                    onClick={() =>
                      setConfirm({
                        title: "Delete this draft?",
                        description: "It was never issued, so no number is lost.",
                        label: "Delete",
                        action: async () => {
                          await api.deleteInvoice(i.id);
                          onClose();
                          onChanged();
                        },
                      })
                    }
                  >
                    <Trash2 /> Delete
                  </Button>
                )}
              </div>

              {i.status !== "draft" && i.status !== "cancelled" && (
                <div className="grid grid-cols-3 gap-2 text-sm">
                  {[
                    ["Total", inr(i.total)],
                    ["Received", inr(i.paid)],
                    ["Due", inr(i.balance)],
                  ].map(([k, v]) => (
                    <div key={k} className={`rounded-xl p-3 ${k === "Due" && i.overdue ? "bg-red-50" : "bg-surface"}`}>
                      <p className="text-xs text-ink-muted">{k}</p>
                      <p className="font-medium tabular-nums">{v}</p>
                    </div>
                  ))}
                </div>
              )}
              {i.overdue && <Banner tone="warning">Overdue by {i.daysOverdue} days. {i.reminderCount ? `${i.reminderCount} reminder${i.reminderCount === 1 ? "" : "s"} sent automatically.` : "Reminders go out automatically (Settings)."}</Banner>}

              <DetailGrid
                rows={[
                  ["Bill to", `${i.buyer.legalName}${i.buyer.gstin ? ` · GSTIN ${i.buyer.gstin}` : " · unregistered"}`],
                  ["Place of supply", `${i.placeOfSupply} · ${i.intra ? "CGST + SGST" : "IGST"}`],
                  ["Invoice date", fmtDate(i.issueDate)],
                  ["Due date", fmtDate(i.dueDate)],
                  ...(i.project ? ([["Project", i.project.name]] as [string, string][]) : []),
                  ...(i.proposal ? ([["Proposal", i.proposal.number]] as [string, string][]) : []),
                  ["Emailed", i.sentAt ? new Date(i.sentAt).toLocaleString("en-IN") : "Not yet"],
                  ["Opened by client", i.viewedAt ? new Date(i.viewedAt).toLocaleString("en-IN") : "—"],
                ]}
              />

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Items</h3>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-surface/70 text-xs text-ink-muted">
                      <tr>
                        <th className="px-3 py-2 text-left font-normal">Item</th>
                        <th className="px-3 py-2 text-right font-normal">Qty × rate</th>
                        <th className="px-3 py-2 text-right font-normal">GST</th>
                        <th className="px-3 py-2 text-right font-normal">Taxable</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {i.lines.map((l, n) => (
                        <tr key={n}>
                          <td className="px-3 py-2">
                            {l.description}
                            <span className="block text-xs text-ink-subtle">
                              {[l.hsn && `HSN ${l.hsn}`, l.details, l.discountPct ? `${l.discountPct}% off` : null].filter(Boolean).join(" · ")}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {l.quantity}
                            {l.unit ? ` ${l.unit}` : ""} × {inr(l.rate)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{l.gstRate}%</td>
                          <td className="px-3 py-2 text-right tabular-nums">{inr(l.taxable)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="text-sm">
                      {(
                        [
                          ["Taxable value", i.taxableTotal],
                          ...(i.intra ? [["CGST", i.cgst], ["SGST", i.sgst]] : [["IGST", i.igst]]),
                          ...(i.roundOff ? [["Round off", i.roundOff]] : []),
                        ] as [string, number][]
                      ).map(([k, v]) => (
                        <tr key={k}>
                          <td colSpan={3} className="px-3 py-1 text-right text-ink-muted">{k}</td>
                          <td className="px-3 py-1 text-right tabular-nums">{k === "Round off" ? v.toFixed(2) : inr(v)}</td>
                        </tr>
                      ))}
                      <tr className="font-medium">
                        <td colSpan={3} className="px-3 py-1.5 text-right">Total</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{inr(i.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {(i.payments.length > 0 || i.creditNotes.length > 0) && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Payments & credit notes</h3>
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {i.payments.map((p) => (
                      <li key={p.id} className="group flex items-center justify-between gap-2 px-3 py-2">
                        <span>
                          <span className="font-medium">{inr(p.amount)}</span>
                          {p.tds ? <span className="text-ink-muted"> + TDS {inr(p.tds)}</span> : null}
                          <span className="block text-xs text-ink-subtle">
                            {fmtDate(p.date)} · {MODE_LABEL[p.mode]}
                            {p.reference ? ` · ${p.reference}` : ""}
                            {p.recordedBy ? ` · by ${p.recordedBy.name}` : ""}
                          </span>
                        </span>
                        {canManage && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Remove payment"
                            className="opacity-0 group-hover:opacity-100"
                            onClick={() =>
                              setConfirm({
                                title: "Remove this payment?",
                                description: "Use this to fix a payment recorded by mistake. The invoice goes back to unpaid / partly paid.",
                                label: "Remove",
                                action: async () => {
                                  setInv(await api.deleteInvoicePayment(p.id));
                                  onChanged();
                                },
                              })
                            }
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </li>
                    ))}
                    {i.creditNotes.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span>
                          <span className="font-medium">Credit note {c.number}</span> · {inr(c.total)}
                          <span className="block text-xs text-ink-subtle">
                            {fmtDate(c.date)} · {c.reason}
                          </span>
                        </span>
                        <Button size="sm" variant="ghost" onClick={() => void api.downloadCreditNote(c.id).catch(fail)}>
                          <Download /> PDF
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {i.notes && (
                <p className="text-sm">
                  <span className="text-xs text-ink-muted">Note: </span>
                  {i.notes}
                </p>
              )}
            </div>
          </>
        )}
        <ConfirmDialog
          open={!!confirm}
          onOpenChange={(o) => !o && setConfirm(null)}
          title={confirm?.title ?? ""}
          description={confirm?.description ?? ""}
          confirmLabel={confirm?.label ?? "OK"}
          destructive
          onConfirm={async () => confirm?.action()}
        />
      </SheetContent>
    </Sheet>
  );
}
