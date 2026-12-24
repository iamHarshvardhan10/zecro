"use client";

import { Download, FileText, Loader2, MoreHorizontal, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { FinanceOptions, VendorBill } from "@/types/finance";

import { BillDialog, PayBillDialog } from "./FinanceDialogs";
import { BILL_STATUS_META, fmtDate, inr } from "./financeFormat";

type Filter = "unpaid" | "paid" | "all" | "cancelled";

export function BillsTab({ options }: { options: FinanceOptions }) {
  const [filter, setFilter] = useState<Filter>("unpaid");
  const [q, setQ] = useState("");
  const [bills, setBills] = useState<VendorBill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ bill?: VendorBill } | null>(null);
  const [paying, setPaying] = useState<VendorBill | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "cancel" | "delete"; bill: VendorBill } | null>(null);
  const [version, setVersion] = useState(0);
  const label = (k: string) => options.categories.find((c) => c.key === k)?.label ?? k;

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      api.bills({ status: filter === "all" ? undefined : filter, q: q.trim() || undefined }).then(
        (list) => !cancelled && setBills(list),
        (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load"),
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filter, q, version]);

  const replace = (b: VendorBill) => setBills((list) => list?.map((x) => (x.id === b.id ? b : x)) ?? null);
  const due = (bills ?? []).reduce((s, b) => s + b.balance, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterTabs<Filter>
          value={filter}
          onChange={(v) => {
            setBills(null);
            setFilter(v);
          }}
          options={[
            { value: "unpaid", label: "To pay" },
            { value: "paid", label: "Paid" },
            { value: "all", label: "All" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search vendor, bill no." className="h-8 w-52" />
        <div className="ml-auto flex gap-2">
          <a href={api.billsCsvUrl({ status: filter === "all" ? undefined : filter })} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download /> CSV
          </a>
          {options.canManage && (
            <Button size="sm" className="rounded-full" onClick={() => setDialog({})}>
              <Plus /> Record bill
            </Button>
          )}
        </div>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {!bills ? (
        <Loader2 className="mx-auto my-10 size-5 animate-spin text-ink-muted" />
      ) : bills.length === 0 ? (
        <div className="py-12 text-center text-sm text-ink-muted">
          <FileText className="mx-auto mb-2 size-6" />
          {filter === "unpaid" ? "Nothing to pay. Record bills from freelancers and suppliers to track what you owe." : "No bills here."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-surface text-xs text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 text-left font-medium">Bill</th>
                <th className="px-3 py-2.5 text-left font-medium">Client / project</th>
                <th className="px-3 py-2.5 text-left font-medium">Due</th>
                <th className="px-3 py-2.5 text-left font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
                <th className="px-3 py-2.5 text-right font-medium">Balance</th>
                <th className="w-px px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id} className="border-t border-border align-top hover:bg-surface/40">
                  <td className="px-3 py-2.5">
                    <p className="text-ink">
                      {b.vendorName}
                      {b.billNumber && <span className="text-xs text-ink-subtle"> · #{b.billNumber}</span>}
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {b.description} · {label(b.category)} · {fmtDate(b.billDate)}
                      {b.purchaseOrder ? ` · ${b.purchaseOrder.number}` : ""}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {b.files.map((f) => (
                        <a key={f.id} href={api.billFileUrl(f.id)} target="_blank" rel="noopener" className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink">
                          {f.name}
                        </a>
                      ))}
                      {b.billable && <span className="rounded bg-brand-blue-soft px-1.5 py-0.5 text-[11px] text-[#2f68c0]">{b.invoice ? `Billed on ${b.invoice.number ?? "draft"}` : "Billable"}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {b.project ? (
                      <Link href={`/dashboard/finance/projects/${b.project.id}`} className="text-ink hover:underline">
                        {b.project.name}
                      </Link>
                    ) : null}
                    <p className="text-ink-muted">{b.client?.name ?? (b.project ? "" : "Company")}</p>
                  </td>
                  <td className={cn("px-3 py-2.5 text-xs whitespace-nowrap", b.overdue ? "font-medium text-red-600" : "text-ink-muted")}>
                    {fmtDate(b.dueDate)}
                    {b.overdue && <span className="block">Overdue</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusPill {...BILL_STATUS_META[b.status]} />
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <p>{inr(b.total)}</p>
                    {b.gstAmount > 0 && <p className="text-xs text-ink-subtle">GST {inr(b.gstAmount)}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">{inr(b.balance)}</td>
                  <td className="px-3 py-2.5">
                    {options.canManage && (
                      <div className="flex items-center justify-end gap-1">
                        {b.balance > 0 && b.status !== "cancelled" && (
                          <Button size="sm" variant="outline" className="rounded-full" onClick={() => setPaying(b)}>
                            Pay
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More" />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            {b.status !== "cancelled" && !b.invoice && (
                              <DropdownMenuItem onClick={() => setDialog({ bill: b })}>
                                <Pencil /> Edit
                              </DropdownMenuItem>
                            )}
                            {b.payments.map((p) => (
                              <DropdownMenuItem key={p.id} onClick={() => api.deleteBillPayment(p.id).then(replace, (err) => setError(err.message))}>
                                <Trash2 /> Remove payment {inr(p.amount + p.tds)} ({fmtDate(p.date)})
                              </DropdownMenuItem>
                            ))}
                            {!b.payments.length && b.status !== "cancelled" && (
                              <DropdownMenuItem onClick={() => setConfirm({ kind: "cancel", bill: b })}>
                                <XCircle /> Cancel bill
                              </DropdownMenuItem>
                            )}
                            {!b.payments.length && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ kind: "delete", bill: b })}>
                                  <Trash2 /> Delete
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-surface/40 font-medium">
                <td colSpan={5} className="px-3 py-2.5 text-ink-muted">
                  {bills.length} bill{bills.length === 1 ? "" : "s"}
                </td>
                <td className="px-3 py-2.5 text-right">{inr(due)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {dialog && <BillDialog open onOpenChange={(o) => !o && setDialog(null)} options={options} bill={dialog.bill} onSaved={() => setVersion((v) => v + 1)} />}
      {paying && <PayBillDialog key={paying.id} bill={paying} onOpenChange={(o) => !o && setPaying(null)} onSaved={replace} />}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === "delete" ? "Delete this bill?" : "Cancel this bill?"}
        description={confirm?.kind === "delete" ? "It's removed with its files." : "It stays on record but no longer counts as owed or as a cost."}
        confirmLabel={confirm?.kind === "delete" ? "Delete" : "Cancel bill"}
        destructive
        onConfirm={async () => {
          if (confirm!.kind === "delete") {
            await api.deleteBill(confirm!.bill.id);
            setBills((list) => list?.filter((x) => x.id !== confirm!.bill.id) ?? null);
          } else replace(await api.cancelBill(confirm!.bill.id));
        }}
      />
    </div>
  );
}
