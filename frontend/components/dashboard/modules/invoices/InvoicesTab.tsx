"use client";

import { CheckCircle2, CircleAlert, Layers, Loader2, Plus, Search, Send, SendHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { FormField } from "@/components/dashboard/common/FormField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { BulkResult, InvoiceList, InvoiceOptions, InvoiceSummary } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { ItemsEditor, itemRow, rowsToItems, type ItemRow } from "./ItemsEditor";
import { errorMessage, fmtDate, inr, isIntra, statusOf, todayIso } from "./invoiceOptions";

type Filter = "all" | "draft" | "unpaid" | "overdue" | "paid" | "cancelled";
const FILTERS: Record<Filter, (i: InvoiceSummary) => boolean> = {
  all: () => true,
  draft: (i) => i.status === "draft",
  unpaid: (i) => i.status === "sent" || i.status === "partially_paid",
  overdue: (i) => i.overdue,
  paid: (i) => i.status === "paid",
  cancelled: (i) => i.status === "cancelled",
};
const PAGE = 25;

export function InvoicesTab({
  data,
  canManage,
  onOpen,
  onNew,
  onChanged,
}: {
  data: InvoiceList | null;
  canManage: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onChanged: (msg?: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCreate, setBulkCreate] = useState(false);
  const [busy, setBusy] = useState<"send" | "issue" | null>(null);
  const [result, setResult] = useState<{ title: string; r: BulkResult } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const all = useMemo(() => data?.invoices ?? [], [data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(FILTERS[filter]).filter((i) => !q || [i.number, i.title, i.client?.name].some((v) => v?.toLowerCase().includes(q)));
  }, [all, filter, query]);

  if (!data) return <Skeleton className="h-96 rounded-2xl" />;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);
  const chosen = all.filter((i) => selected.has(i.id));
  const sendable = chosen.filter((i) => i.status !== "cancelled" && i.status !== "paid");
  const drafts = chosen.filter((i) => i.status === "draft");
  const noEmail = sendable.filter((i) => !i.billingEmails.length);
  const toggle = (id: string) => setSelected((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  const allShown = shown.length > 0 && shown.every((i) => selected.has(i.id));

  const run = async (kind: "send" | "issue") => {
    const ids = (kind === "send" ? sendable : drafts).map((i) => i.id);
    if (!ids.length) return;
    setBusy(kind);
    setError(null);
    try {
      const r = await api.bulkSendInvoices(ids, kind === "issue");
      setResult({ title: kind === "send" ? `Sent ${r.sent} of ${ids.length}` : `Issued ${r.sent} of ${ids.length}`, r });
      setSelected(new Set());
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs<Filter>
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setPage(1);
          }}
          options={(["all", "draft", "unpaid", "overdue", "paid", "cancelled"] as Filter[]).map((f) => ({
            value: f,
            label: { all: "All", draft: "Drafts", unpaid: "Unpaid", overdue: "Overdue", paid: "Paid", cancelled: "Cancelled" }[f],
            count: all.filter(FILTERS[f]).length,
          }))}
        />
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-subtle" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Number, client…"
              className="h-9 w-48 pl-8"
              aria-label="Search invoices"
            />
          </div>
          {canManage && (
            <>
              <Button size="sm" variant="outline" onClick={() => setBulkCreate(true)}>
                <Layers /> Bulk create
              </Button>
              <Button size="sm" className="rounded-full" onClick={onNew}>
                <Plus /> New invoice
              </Button>
            </>
          )}
        </div>
      </div>

      {canManage && selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-ink px-4 py-2 text-sm text-white shadow-lg">
          <span className="font-medium">{selected.size} selected</span>
          <span className="text-white/60">
            {inr(chosen.reduce((s, i) => s + i.total, 0))}
            {noEmail.length ? ` · ${noEmail.length} client${noEmail.length === 1 ? " has" : "s have"} no email` : ""}
          </span>
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="secondary" disabled={!sendable.length || !!busy} onClick={() => void run("send")}>
              {busy === "send" ? <Loader2 className="animate-spin" /> : <Send />} Send {sendable.length} (each to its client)
            </Button>
            {drafts.length > 0 && (
              <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void run("issue")}>
                {busy === "issue" ? <Loader2 className="animate-spin" /> : <SendHorizontal />} Issue {drafts.length} without email
              </Button>
            )}
            <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10" aria-label="Clear selection" onClick={() => setSelected(new Set())}>
              <X />
            </Button>
          </span>
        </div>
      )}
      {error && <Banner tone="error">{error}</Banner>}

      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-surface/70 text-xs text-ink-muted">
            <tr>
              {canManage && (
                <th className="w-10 px-3 py-2">
                  <Checkbox
                    aria-label="Select all shown"
                    checked={allShown}
                    onCheckedChange={(on) =>
                      setSelected((s) => {
                        const next = new Set(s);
                        for (const i of shown) {
                          if (on) next.add(i.id);
                          else next.delete(i.id);
                        }
                        return next;
                      })
                    }
                  />
                </th>
              )}
              <th className="px-3 py-2 text-left font-normal">Invoice</th>
              <th className="px-3 py-2 text-left font-normal">Client</th>
              <th className="hidden px-3 py-2 text-left font-normal md:table-cell">Date</th>
              <th className="hidden px-3 py-2 text-left font-normal md:table-cell">Due</th>
              <th className="px-3 py-2 text-right font-normal">Total</th>
              <th className="hidden px-3 py-2 text-right font-normal sm:table-cell">Due amount</th>
              <th className="px-3 py-2 text-left font-normal">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-12 text-center text-sm text-ink-muted">
                  {all.length ? "No invoices here" : "No invoices yet. Create one, or bulk-create for several clients."}
                </td>
              </tr>
            ) : (
              shown.map((i) => (
                <tr key={i.id} className={selected.has(i.id) ? "bg-brand-purple-soft/40" : "hover:bg-surface/50"}>
                  {canManage && (
                    <td className="px-3 py-2">
                      <Checkbox aria-label={`Select ${i.number ?? "draft"}`} checked={selected.has(i.id)} onCheckedChange={() => toggle(i.id)} />
                    </td>
                  )}
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => onOpen(i.id)} className="text-left">
                      <span className="block font-medium hover:underline">{i.number ?? "Draft"}</span>
                      <span className="block max-w-56 truncate text-xs text-ink-subtle">
                        {i.title ?? "—"}
                        {i.recurring ? " · recurring" : ""}
                      </span>
                    </button>
                  </td>
                  <td className="px-3 py-2">{i.client?.name}</td>
                  <td className="hidden px-3 py-2 md:table-cell">{fmtDate(i.issueDate)}</td>
                  <td className={`hidden px-3 py-2 md:table-cell ${i.overdue ? "text-red-600" : ""}`}>{fmtDate(i.dueDate)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{inr(i.total)}</td>
                  <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{i.status === "draft" || i.status === "cancelled" ? "—" : inr(i.balance)}</td>
                  <td className="px-3 py-2">
                    <StatusPill {...statusOf(i)} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-ink-muted">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          Page {Math.min(page, pages)} of {pages}
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}

      <BulkCreateDialog
        open={bulkCreate}
        onOpenChange={setBulkCreate}
        onDone={(n) => {
          setFilter("draft");
          onChanged(`${n} draft invoice${n === 1 ? "" : "s"} created. Check them, then select and send them all.`);
        }}
      />
      <Dialog open={!!result} onOpenChange={(o) => !o && setResult(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          {result && (
            <>
              <DialogHeader>
                <DialogTitle>{result.title}</DialogTitle>
                <DialogDescription>{result.r.failed ? "The ones that didn’t go are listed with the reason; fix and try them again." : "All done."}</DialogDescription>
              </DialogHeader>
              <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                {result.r.results.map((x) => (
                  <li key={x.id} className="flex items-start gap-2 px-3 py-2">
                    {x.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#55700a]" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />}
                    <span>
                      <span className="font-medium">{x.number ?? "Draft"}</span> {x.client ? `· ${x.client}` : ""}
                      <span className="block text-xs text-ink-muted">{x.message}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button onClick={() => setResult(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BulkCreateDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (n: number) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">{open && <BulkForm onOpenChange={onOpenChange} onDone={onDone} />}</DialogContent>
    </Dialog>
  );
}

function BulkForm({ onOpenChange, onDone }: { onOpenChange: (o: boolean) => void; onDone: (n: number) => void }) {
  const [options, setOptions] = useState<InvoiceOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [clientIds, setClientIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [issueDate, setIssueDate] = useState(todayIso());
  const [rows, setRows] = useState<ItemRow[]>([itemRow()]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.invoiceOptions().then(
      (o) => !cancelled && setOptions(o),
      (err) => !cancelled && setLoadError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadError) return <Banner tone="error">{loadError}</Banner>;
  if (!options) return <Skeleton className="h-96" />;

  const shownClients = options.clients.filter((c) => !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase()));
  // The preview uses the first chosen client's state; each invoice works out its own GST.
  const firstState = options.clients.find((c) => clientIds.has(c.id))?.state;

  const submit = async () => {
    const items = rowsToItems(rows);
    if (!clientIds.size) return setError("Choose at least one client");
    if (!items.length) return setError("Add the items to invoice");
    setPending(true);
    setError(null);
    try {
      const r = await api.bulkCreateInvoices({ clientIds: [...clientIds], items, issueDate, title: title.trim() || null });
      onDone(r.created);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Create invoices for several clients</DialogTitle>
        <DialogDescription>
          The same items for each chosen client, e.g. a monthly maintenance fee. Each becomes its own draft with GST worked out for that client’s state;
          adjust any of them before sending.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <section className="grid content-start gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Clients · {clientIds.size} chosen</h3>
            <button
              type="button"
              className="text-xs text-ink-muted hover:text-ink"
              onClick={() => setClientIds(clientIds.size === shownClients.length ? new Set() : new Set(shownClients.map((c) => c.id)))}
            >
              {clientIds.size === shownClients.length && shownClients.length ? "Clear" : "Select all"}
            </button>
          </div>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search clients" className="h-8" />
          <ul className="max-h-80 overflow-y-auto rounded-xl border border-border p-1">
            {shownClients.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface">
                  <Checkbox
                    checked={clientIds.has(c.id)}
                    onCheckedChange={() => setClientIds((s) => (s.has(c.id) ? new Set([...s].filter((x) => x !== c.id)) : new Set([...s, c.id])))}
                  />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {!c.hasEmail && <span className="text-[10px] text-amber-700">no email</span>}
                </label>
              </li>
            ))}
          </ul>
        </section>
        <section className="grid content-start gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="bc-title" label="What it’s for">
              <Input id="bc-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Maintenance – January 2027" />
            </FormField>
            <FormField id="bc-date" label="Invoice date" hint={`Due ${options.seller.dueDays} days later`}>
              <Input id="bc-date" type="date" value={issueDate} onChange={(e) => e.target.value && setIssueDate(e.target.value)} />
            </FormField>
          </div>
          <ItemsEditor rows={rows} onChange={setRows} intra={isIntra(options.seller.state, firstState)} />
        </section>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending || !clientIds.size}>
          {pending && <Loader2 className="animate-spin" />}
          Create {clientIds.size || ""} draft{clientIds.size === 1 ? "" : "s"}
        </Button>
      </DialogFooter>
    </div>
  );
}
