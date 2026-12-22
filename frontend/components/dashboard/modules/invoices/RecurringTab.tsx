"use client";

import { Loader2, Pause, Pencil, Play, Plus, Repeat, Trash2, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { RowActions } from "@/components/dashboard/common/RowActions";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { InvoiceFrequency, InvoiceOptions, Recurring } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { ItemsEditor, itemRow, rowsToItems, type ItemRow } from "./ItemsEditor";
import { FREQUENCIES, errorMessage, fmtDate, inr, isIntra, todayIso } from "./invoiceOptions";

const FREQ_LABEL = Object.fromEntries(FREQUENCIES.map((f) => [f.value, f.label])) as Record<InvoiceFrequency, string>;

export function RecurringTab({ canManage, onOpenInvoice }: { canManage: boolean; onOpenInvoice: (id: string) => void }) {
  const { data, error, reload } = useApiData(api.recurringInvoices);
  const [editing, setEditing] = useState<Recurring | "new" | null>(null);
  const [deleting, setDeleting] = useState<Recurring | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-60 rounded-2xl" />;
  const fail = (err: unknown) => setNotice({ tone: "error", text: errorMessage(err) });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-ink-muted">
          Retainers and AMCs: an invoice is made on each date, as a draft to check, or issued and emailed straight away. Checked every hour.
        </p>
        {canManage && (
          <Button size="sm" className="rounded-full" onClick={() => setEditing("new")}>
            <Plus /> New recurring invoice
          </Button>
        )}
      </div>
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      {data.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white">
          <EmptyState icon={Repeat} title="No recurring invoices" description="Set one up for each monthly or yearly client." />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-surface/70 text-xs text-ink-muted">
              <tr>
                <th className="px-3 py-2 text-left font-normal">Schedule</th>
                <th className="px-3 py-2 text-left font-normal">Client</th>
                <th className="px-3 py-2 text-right font-normal">Amount</th>
                <th className="hidden px-3 py-2 text-left font-normal md:table-cell">Next</th>
                <th className="hidden px-3 py-2 text-left font-normal lg:table-cell">Then</th>
                <th className="px-3 py-2 text-left font-normal">Status</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <span className="block font-medium">{r.title}</span>
                    <span className="block text-xs text-ink-subtle">
                      {FREQ_LABEL[r.frequency]} · {r.invoiceCount} made{r.endDate ? ` · until ${fmtDate(r.endDate)}` : ""}
                    </span>
                  </td>
                  <td className="px-3 py-2">{r.client?.name}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{inr(r.amount)}</td>
                  <td className="hidden px-3 py-2 md:table-cell">{r.active ? fmtDate(r.nextDate) : "—"}</td>
                  <td className="hidden px-3 py-2 lg:table-cell">{r.autoSend ? "Issue & email" : "Draft to check"}</td>
                  <td className="px-3 py-2">{r.active ? <StatusPill tone="success" label="Active" /> : <StatusPill tone="neutral" label="Paused" />}</td>
                  <td className="px-3 py-2 text-right">
                    {canManage && (
                      <RowActions
                        label={`Actions for ${r.title}`}
                        actions={[
                          {
                            label: "Make the next one now",
                            icon: Zap,
                            disabled: !r.active,
                            onSelect: () =>
                              void api.runRecurring(r.id).then((x) => {
                                reload();
                                setNotice({ tone: "success", text: "Invoice made; the schedule moved to its next date." });
                                if (x.invoiceId) onOpenInvoice(x.invoiceId);
                              }, fail),
                          },
                          { label: "Edit", icon: Pencil, onSelect: () => setEditing(r) },
                          {
                            label: r.active ? "Pause" : "Resume",
                            icon: r.active ? Pause : Play,
                            onSelect: () => void api.updateRecurring(r.id, { active: !r.active }).then(() => reload(), fail),
                          },
                          { label: "Delete", icon: Trash2, destructive: true, onSelect: () => setDeleting(r) },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">
          {editing !== null && (
            <RecurringForm
              recurring={editing === "new" ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                setEditing(null);
                reload();
                setNotice({ tone: "success", text: "Recurring invoice saved" });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="No more invoices will be made from it. Invoices already made stay."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          await api.deleteRecurring(deleting.id);
          reload();
        }}
      />
    </div>
  );
}

function RecurringForm({ recurring: r, onCancel, onSaved }: { recurring: Recurring | null; onCancel: () => void; onSaved: () => void }) {
  const [options, setOptions] = useState<InvoiceOptions | null>(null);
  const [clientId, setClientId] = useState(r?.client?.id ?? "");
  const [title, setTitle] = useState(r?.title ?? "");
  const [frequency, setFrequency] = useState<InvoiceFrequency>(r?.frequency ?? "monthly");
  const [nextDate, setNextDate] = useState(r?.nextDate ?? todayIso());
  const [endDate, setEndDate] = useState(r?.endDate ?? "");
  const [dueDays, setDueDays] = useState(String(r?.dueDays ?? 15));
  const [autoSend, setAutoSend] = useState(r?.autoSend ?? false);
  const [rows, setRows] = useState<ItemRow[]>(() => (r?.items.length ? r.items.map(itemRow) : [itemRow()]));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.invoiceOptions().then((o) => !cancelled && setOptions(o), (err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!options) return error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-80" />;
  const client = options.clients.find((c) => c.id === clientId);

  const submit = async () => {
    const items = rowsToItems(rows);
    if (!clientId) return setError("Choose a client");
    if (!title.trim()) return setError("Name the schedule");
    if (!items.length) return setError("Add the items");
    setPending(true);
    setError(null);
    const data = { clientId, title: title.trim(), frequency, nextDate, endDate: endDate || null, dueDays: Number(dueDays) || 0, autoSend, items };
    try {
      if (r) await api.updateRecurring(r.id, data);
      else await api.createRecurring(data);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{r ? `Edit ${r.title}` : "New recurring invoice"}</DialogTitle>
        <DialogDescription>Each invoice is titled with its month, e.g. “Retainer – February 2027”.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormField id="rc-client" label="Client" className="lg:col-span-2">
          <SelectField id="rc-client" value={clientId} onChange={setClientId} placeholder="Choose a client" options={options.clients.map((c) => ({ value: c.id, label: c.name }))} />
        </FormField>
        <FormField id="rc-title" label="Name" className="lg:col-span-2">
          <Input id="rc-title" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. SEO retainer" />
        </FormField>
        <FormField id="rc-freq" label="How often">
          <SelectField id="rc-freq" value={frequency} onChange={setFrequency} options={FREQUENCIES} />
        </FormField>
        <FormField id="rc-next" label={r ? "Next invoice on" : "First invoice on"}>
          <Input id="rc-next" type="date" value={nextDate} onChange={(e) => e.target.value && setNextDate(e.target.value)} />
        </FormField>
        <FormField id="rc-end" label="Stop after (optional)">
          <Input id="rc-end" type="date" min={nextDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </FormField>
        <FormField id="rc-due" label="Due after (days)">
          <Input id="rc-due" inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value.replace(/\D/g, ""))} />
        </FormField>
      </div>
      <label className="flex items-start gap-3">
        <Switch checked={autoSend} onCheckedChange={setAutoSend} />
        <span>
          <span className="block text-sm">Issue and email it automatically</span>
          <span className="block text-xs text-ink-muted">
            Off: a draft waits on the Invoices tab for you to check and send. {client && !client.hasEmail ? "This client has no email yet." : ""}
          </span>
        </span>
      </label>
      <ItemsEditor rows={rows} onChange={setRows} intra={isIntra(options.seller.state, client?.state)} />
      {error && <Banner tone="error">{error}</Banner>}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </div>
  );
}
