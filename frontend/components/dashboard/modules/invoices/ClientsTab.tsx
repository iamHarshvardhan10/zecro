"use client";

import { Download, Loader2, Mail, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FormField } from "@/components/dashboard/common/FormField";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { Ageing, Statement } from "@/types/invoices";

import { Banner } from "../inventory/shared";
import { errorMessage, fmtDate, inr } from "./invoiceOptions";

const AGE: [keyof Ageing, string][] = [
  ["current", "Not due"],
  ["d30", "1–30"],
  ["d60", "31–60"],
  ["d90", "61–90"],
  ["d90plus", "90+"],
];
const KIND = { invoice: "Invoice", payment: "Payment", tds: "TDS", credit_note: "Credit note" } as const;

export function ClientsTab({ canManage, initialClientId, onOpenInvoice }: { canManage: boolean; initialClientId: string | null; onOpenInvoice: (id: string) => void }) {
  const { data, error } = useApiData(api.billingClients);
  const [openId, setOpenId] = useState<string | null>(initialClientId);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-72 rounded-2xl" />;
  if (!data.length) {
    return (
      <div className="rounded-2xl border border-border bg-white">
        <EmptyState icon={Users} title="No issued invoices yet" description="Clients appear here once you’ve issued invoices to them." />
      </div>
    );
  }
  const totals = AGE.map(([k]) => data.reduce((s, c) => s + c.ageing[k], 0));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-5 gap-2 rounded-2xl border border-border bg-white p-4 text-sm">
        {AGE.map(([k, label], n) => (
          <div key={k}>
            <p className="text-xs text-ink-muted">{label === "Not due" ? "Not yet due" : `${label} days late`}</p>
            <p className={`font-medium tabular-nums ${n >= 2 && totals[n] > 0 ? "text-red-600" : ""}`}>{inr(totals[n])}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-surface/70 text-xs text-ink-muted">
            <tr>
              <th className="px-3 py-2 text-left font-normal">Client</th>
              <th className="hidden px-3 py-2 text-right font-normal md:table-cell">Invoiced</th>
              <th className="hidden px-3 py-2 text-right font-normal md:table-cell">Received</th>
              <th className="px-3 py-2 text-right font-normal">Outstanding</th>
              <th className="px-3 py-2 text-right font-normal">Overdue</th>
              <th className="hidden px-3 py-2 text-left font-normal lg:table-cell">Ageing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((c) => {
              const max = Math.max(1, c.outstanding);
              return (
                <tr key={c.client.id} className="hover:bg-surface/50">
                  <td className="px-3 py-2">
                    <button type="button" className="text-left" onClick={() => setOpenId(c.client.id)}>
                      <span className="block font-medium hover:underline">{c.client.name}</span>
                      <span className="block text-xs text-ink-subtle">
                        {c.openInvoices} open invoice{c.openInvoices === 1 ? "" : "s"}
                        {!c.emails.length ? " · no email" : ""}
                      </span>
                    </button>
                  </td>
                  <td className="hidden px-3 py-2 text-right tabular-nums md:table-cell">{inr(c.invoiced)}</td>
                  <td className="hidden px-3 py-2 text-right tabular-nums md:table-cell">{inr(c.received)}</td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums">{inr(c.outstanding)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${c.overdue ? "text-red-600" : "text-ink-subtle"}`}>{c.overdue ? inr(c.overdue) : "—"}</td>
                  <td className="hidden px-3 py-2 lg:table-cell">
                    <div className="flex h-2 w-40 overflow-hidden rounded-full bg-surface" title={AGE.map(([k, l]) => `${l}: ${inr(c.ageing[k])}`).join(" · ")}>
                      {AGE.map(([k], n) => (
                        <span key={k} style={{ width: `${(c.ageing[k] / max) * 100}%` }} className={["bg-brand-blue", "bg-amber-300", "bg-orange-400", "bg-red-400", "bg-red-600"][n]} />
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <StatementSheet clientId={openId} canManage={canManage} onClose={() => setOpenId(null)} onOpenInvoice={onOpenInvoice} />
    </div>
  );
}

function StatementSheet({ clientId, canManage, onClose, onOpenInvoice }: { clientId: string | null; canManage: boolean; onClose: () => void; onOpenInvoice: (id: string) => void }) {
  const session = useSession();
  const [s, setS] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    api.statement(clientId).then(
      (d) => {
        if (cancelled) return;
        setS(d);
        setError(null);
        setTo(d.client.emails.join(", "));
        setMessage(
          `Hello,\n\nPlease find attached your statement of account${d.openInvoices.length ? ` and the ${d.openInvoices.length} open invoice${d.openInvoices.length === 1 ? "" : "s"}` : ""}. The balance due is ${inr(d.closing)}.\n\nRegards,\n${session.user.name}\n${session.organization.name}`,
        );
      },
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [clientId, session.user.name, session.organization.name]);

  const shown = s && s.client.id === clientId ? s : null;

  const send = async () => {
    if (!shown) return;
    setPending(true);
    setNotice(null);
    try {
      const r = await api.sendStatement(shown.client.id, { to: to.split(/[\s,;]+/).filter(Boolean), message: message.trim() });
      setNotice({ tone: r.delivered ? "info" : "error", text: r.message });
      if (r.delivered) setSending(false);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  return (
    <Sheet open={!!clientId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {!shown ? (
          <div className="p-6">{error ? <Banner tone="error">{error}</Banner> : <Skeleton className="h-96 rounded-xl" />}</div>
        ) : (
          <>
            <SheetHeader>
              <SheetTitle>Statement · {shown.client.name}</SheetTitle>
              <SheetDescription>
                {fmtDate(shown.from)} to {fmtDate(shown.to)} · balance due {inr(shown.closing)}
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 px-4 pb-8">
              {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
              <div className="flex flex-wrap gap-2">
                {canManage && (
                  <Button size="sm" onClick={() => setSending((v) => !v)}>
                    <Mail /> Email statement + open invoices
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => void api.downloadStatement(shown.client.id).catch((err) => setNotice({ tone: "error", text: errorMessage(err) }))}>
                  <Download /> Statement PDF
                </Button>
              </div>
              {sending && (
                <div className="grid gap-3 rounded-xl border border-border p-3">
                  <p className="text-sm">
                    One email with the statement and all {shown.openInvoices.length} open invoice PDF{shown.openInvoices.length === 1 ? "" : "s"} attached.
                  </p>
                  <FormField id="st-to" label="To">
                    <Input id="st-to" value={to} onChange={(e) => setTo(e.target.value)} />
                  </FormField>
                  <FormField id="st-msg" label="Message">
                    <Textarea id="st-msg" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} />
                  </FormField>
                  <Button className="justify-self-end" onClick={() => void send()} disabled={pending || !to.trim()}>
                    {pending ? <Loader2 className="animate-spin" /> : <Mail />} Send
                  </Button>
                </div>
              )}

              <div className="grid grid-cols-5 gap-2 text-xs">
                {AGE.map(([k, label]) => (
                  <div key={k} className="rounded-lg bg-surface p-2">
                    <p className="text-ink-muted">{label}</p>
                    <p className="text-sm tabular-nums">{inr(shown.ageing[k])}</p>
                  </div>
                ))}
              </div>

              {shown.openInvoices.length > 0 && (
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">Open invoices</h3>
                  <ul className="divide-y divide-border rounded-xl border border-border text-sm">
                    {shown.openInvoices.map((o) => (
                      <li key={o.id}>
                        <button type="button" onClick={() => onOpenInvoice(o.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                          <span>
                            <span className="font-medium">{o.number}</span>
                            <span className="block text-xs text-ink-subtle">
                              {fmtDate(o.issueDate)} · due {fmtDate(o.dueDate)}
                            </span>
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="tabular-nums">{inr(o.balance)}</span>
                            {o.overdue && <StatusPill tone="danger" label="Overdue" />}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Ledger</h3>
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <thead className="bg-surface/70 text-xs text-ink-muted">
                      <tr>
                        <th className="px-3 py-2 text-left font-normal">Date</th>
                        <th className="px-3 py-2 text-left font-normal">Particulars</th>
                        <th className="px-3 py-2 text-right font-normal">Debit</th>
                        <th className="px-3 py-2 text-right font-normal">Credit</th>
                        <th className="px-3 py-2 text-right font-normal">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="px-3 py-2">{fmtDate(shown.from)}</td>
                        <td className="px-3 py-2 text-ink-muted">Opening balance</td>
                        <td />
                        <td />
                        <td className="px-3 py-2 text-right tabular-nums">{inr(shown.opening)}</td>
                      </tr>
                      {shown.rows.map((e, n) => (
                        <tr key={n}>
                          <td className="px-3 py-2 whitespace-nowrap">{fmtDate(e.date)}</td>
                          <td className="px-3 py-2">
                            {KIND[e.kind]} <span className="text-xs text-ink-subtle">{e.ref}</span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{e.debit ? inr(e.debit) : ""}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{e.credit ? inr(e.credit) : ""}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{inr(e.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
