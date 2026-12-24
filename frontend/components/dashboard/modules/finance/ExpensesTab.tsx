"use client";

import { Check, Download, Loader2, MoreHorizontal, Paperclip, Pencil, Plus, Trash2, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { Expense, ExpenseStatus, FinanceOptions } from "@/types/finance";

import { ExpenseDialog } from "./FinanceDialogs";
import { EXPENSE_STATUS_META, fmtDate, inr } from "./financeFormat";

type Filter = "all" | "pending" | "approved" | "reimbursed" | "rejected";

/** Expenses and claims. Finance sees everyone's; everyone else sees (and makes) their own claims. */
export function ExpensesTab({ options, mine = false }: { options: FinanceOptions; mine?: boolean }) {
  const [filter, setFilter] = useState<Filter>(options.canManage && !mine ? "pending" : "all");
  const [q, setQ] = useState("");
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ expense?: Expense; company?: boolean } | null>(null);
  const [remove, setRemove] = useState<Expense | null>(null);
  const [reject, setReject] = useState<Expense | null>(null);
  const [version, setVersion] = useState(0);
  const label = (k: string) => options.categories.find((c) => c.key === k)?.label ?? k;

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      api.expenses({ mine, status: filter === "all" ? undefined : (filter as ExpenseStatus), q: q.trim() || undefined }).then(
        (list) => !cancelled && setExpenses(list),
        (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load"),
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filter, q, mine, version]);

  const replace = (e: Expense) => setExpenses((list) => list?.map((x) => (x.id === e.id ? e : x)) ?? null);
  const act = (fn: () => Promise<Expense>) => fn().then(replace, (err) => setError(err instanceof Error ? err.message : "Something went wrong"));
  const reviewer = options.canManage && !mine;
  const total = (expenses ?? []).reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterTabs<Filter>
          value={filter}
          onChange={(v) => {
            setExpenses(null);
            setFilter(v);
          }}
          options={[
            ...(reviewer ? [{ value: "pending" as Filter, label: "To approve" }] : []),
            { value: "all", label: "All" },
            ...(!reviewer ? [{ value: "pending" as Filter, label: "Waiting" }] : []),
            { value: "approved", label: reviewer ? "To reimburse / approved" : "Approved" },
            { value: "reimbursed", label: "Reimbursed" },
            { value: "rejected", label: "Rejected" },
          ]}
        />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-8 w-48" />
        <div className="ml-auto flex gap-2">
          {options.canView && !mine && (
            <a href={api.expensesCsvUrl({ status: filter === "all" ? undefined : filter })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Download /> CSV
            </a>
          )}
          <Button size="sm" variant={options.canManage && !mine ? "outline" : "default"} className="rounded-full" onClick={() => setDialog({})}>
            <Plus /> Claim an expense
          </Button>
          {options.canManage && !mine && (
            <Button size="sm" className="rounded-full" onClick={() => setDialog({ company: true })}>
              <Plus /> Record expense
            </Button>
          )}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {!expenses ? (
        <Loader2 className="mx-auto my-10 size-5 animate-spin text-ink-muted" />
      ) : expenses.length === 0 ? (
        <div className="py-12 text-center text-sm text-ink-muted">
          <Wallet className="mx-auto mb-2 size-6" />
          {mine ? "You haven't claimed any expenses. Paid for something for work? Claim it back here." : "Nothing here."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-surface text-xs text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 text-left font-medium">Date</th>
                <th className="px-3 py-2.5 text-left font-medium">Expense</th>
                <th className="px-3 py-2.5 text-left font-medium">Client / project</th>
                {!mine && <th className="px-3 py-2.5 text-left font-medium">By</th>}
                <th className="px-3 py-2.5 text-left font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                <th className="w-px px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="border-t border-border align-top hover:bg-surface/40">
                  <td className="px-3 py-2.5 whitespace-nowrap text-ink-muted">{fmtDate(e.date)}</td>
                  <td className="px-3 py-2.5">
                    <p className="text-ink">{e.description}</p>
                    <p className="text-xs text-ink-subtle">
                      {label(e.category)}
                      {e.vendor ? ` · ${e.vendor}` : ""}
                      {e.kind === "company" ? " · company" : " · claim"}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {e.receipts.map((r) => (
                        <a key={r.id} href={api.receiptUrl(r.id)} target="_blank" rel="noopener" className="flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[11px] text-ink-muted hover:text-ink">
                          <Paperclip className="size-3" /> {r.name}
                        </a>
                      ))}
                      {e.billable && (
                        <span className="rounded bg-brand-blue-soft px-1.5 py-0.5 text-[11px] text-[#2f68c0]">
                          {e.invoice ? `Billed on ${e.invoice.number ?? "draft invoice"}` : "Billable"}
                        </span>
                      )}
                    </div>
                    {e.reviewNote && <p className="mt-1 text-xs text-ink-muted italic">“{e.reviewNote}”</p>}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    {e.project ? (
                      <Link href={`/dashboard/finance/projects/${e.project.id}`} className="text-ink hover:underline">
                        {e.project.name}
                      </Link>
                    ) : null}
                    <p className="text-ink-muted">{e.client?.name ?? (e.project ? "" : "Company")}</p>
                  </td>
                  {!mine && <td className="px-3 py-2.5 text-xs text-ink-muted">{e.submittedBy?.name ?? "—"}</td>}
                  <td className="px-3 py-2.5">
                    <StatusPill {...EXPENSE_STATUS_META[e.status]} />
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <p className="text-ink">{inr(e.total)}</p>
                    {e.gstAmount > 0 && <p className="text-xs text-ink-subtle">incl. GST {inr(e.gstAmount)}</p>}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      {reviewer && e.status === "pending" && (
                        <>
                          <Button size="icon-sm" variant="outline" aria-label="Reject" title="Reject" onClick={() => setReject(e)}>
                            <X />
                          </Button>
                          <Button size="sm" className="rounded-full" onClick={() => act(() => api.reviewExpense(e.id, "approved"))}>
                            <Check /> Approve
                          </Button>
                        </>
                      )}
                      {reviewer && e.status === "approved" && e.kind === "claim" && (
                        <Button size="sm" variant="outline" className="rounded-full" onClick={() => act(() => api.reimburseExpense(e.id))}>
                          Mark reimbursed
                        </Button>
                      )}
                      {e.canEdit && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="More" />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem onClick={() => setDialog({ expense: e })}>
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setRemove(e)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-surface/40 text-sm font-medium">
                <td colSpan={mine ? 4 : 5} className="px-3 py-2.5 text-ink-muted">
                  {expenses.length} item{expenses.length === 1 ? "" : "s"}
                </td>
                <td className="px-3 py-2.5 text-right">{inr(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {dialog && (
        <ExpenseDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          options={options}
          expense={dialog.expense}
          asCompany={dialog.company}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title="Delete this expense?"
        description="It's removed with its receipts."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await api.deleteExpense(remove!.id);
          setExpenses((list) => list?.filter((x) => x.id !== remove!.id) ?? null);
        }}
      />
      <ConfirmDialog
        open={!!reject}
        onOpenChange={(o) => !o && setReject(null)}
        title="Reject this claim?"
        description={reject ? `${reject.submittedBy?.name ?? "The member"} claimed ${inr(reject.total)} for "${reject.description}". It won't be reimbursed.` : ""}
        confirmLabel="Reject"
        destructive
        onConfirm={async () => {
          replace(await api.reviewExpense(reject!.id, "rejected"));
        }}
      />
    </div>
  );
}
