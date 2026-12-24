"use client";

import { ChevronDown, ChevronRight, Download, Info, Loader2 } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Ledger, LedgerProject, Totals } from "@/types/finance";

import { BudgetBar, ProfitText, inr, marginText, type Period } from "./financeFormat";

function Cells({ t, muted }: { t: Totals; muted?: boolean }) {
  return (
    <>
      <td className={cn("px-3 py-2.5 text-right", muted && "text-ink-muted")}>{inr(t.invoiced)}</td>
      <td className={cn("px-3 py-2.5 text-right", muted && "text-ink-muted")}>{inr(t.received)}</td>
      <td className={cn("px-3 py-2.5 text-right", t.outstanding > 0 ? "text-amber-700" : "text-ink-muted")}>{inr(t.outstanding)}</td>
      <td className="px-3 py-2.5 text-right text-ink-muted" title={`Expenses ${inr(t.expenses)} · Bills ${inr(t.bills)} · Salaries ${inr(t.salaries)}`}>
        {inr(t.costs)}
      </td>
      <td className="px-3 py-2.5 text-right">
        <ProfitText value={t.profit} />
      </td>
      <td className="px-3 py-2.5 text-right text-ink-muted">{marginText(t)}</td>
    </>
  );
}

function ProjectRow({ p, indent }: { p: LedgerProject; indent?: boolean }) {
  return (
    <tr className="border-t border-border hover:bg-surface/50">
      <td className={cn("py-2.5 pr-3", indent ? "pl-10" : "pl-3")}>
        <Link href={`/dashboard/finance/projects/${p.project.id}`} className="text-ink hover:underline">
          {p.project.name}
        </Link>
        <span className="ml-2 text-xs text-ink-subtle">{p.project.status.replace("_", " ")}</span>
      </td>
      <Cells t={p.totals} />
      <td className="px-3 py-2.5">
        <BudgetBar used={p.budget.used} />
      </td>
    </tr>
  );
}

/** Every client with their projects: what was invoiced and received, what it cost, what's left. */
export function LedgerTab({ period }: { period: Period }) {
  const [data, setData] = useState<Ledger | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.financeLedger(period.from, period.to).then(
      (d) => {
        if (cancelled) return;
        setData(d);
        setOpen(new Set(d.clients.slice(0, 3).map((c) => c.client.id)));
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load"),
    );
    return () => {
      cancelled = true;
    };
  }, [period.from, period.to]);

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-12 size-6 animate-spin text-ink-muted" />;

  const term = q.trim().toLowerCase();
  const clients = data.clients.filter((c) => !term || c.client.name.toLowerCase().includes(term) || c.projects.some((p) => p.project.name.toLowerCase().includes(term)));
  const toggle = (id: string) => setOpen((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients or projects" className="h-9 w-64 rounded-md border border-border px-3 text-sm outline-none focus:border-ink/30" />
        <button type="button" onClick={() => setOpen(new Set(open.size ? [] : data.clients.map((c) => c.client.id)))} className="text-xs text-[#2f68c0] hover:underline">
          {open.size ? "Collapse all" : "Expand all"}
        </button>
        <a href={api.financeLedgerCsvUrl(period.from, period.to)} className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}>
          <Download /> Export CSV
        </a>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-surface text-xs text-ink-muted">
            <tr>
              <th className="px-3 py-2.5 text-left font-medium">Client / project</th>
              <th className="px-3 py-2.5 text-right font-medium">Invoiced</th>
              <th className="px-3 py-2.5 text-right font-medium">Received</th>
              <th className="px-3 py-2.5 text-right font-medium">Outstanding</th>
              <th className="px-3 py-2.5 text-right font-medium">Cost</th>
              <th className="px-3 py-2.5 text-right font-medium">Profit</th>
              <th className="px-3 py-2.5 text-right font-medium">Margin</th>
              <th className="px-3 py-2.5 text-left font-medium">Budget</th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && data.internalProjects.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-ink-muted">
                  No invoices, costs or open projects in this period.
                </td>
              </tr>
            )}
            {clients.map((c) => {
              const expanded = open.has(c.client.id);
              const hasOther = c.other.invoiced || c.other.costs || c.other.received;
              return (
                <Fragment key={c.client.id}>
                  <tr className="border-t border-border bg-surface/40 font-medium">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label={expanded ? "Collapse" : "Expand"} onClick={() => toggle(c.client.id)} className="rounded p-0.5 text-ink-muted hover:bg-white">
                          {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </button>
                        <Link href={`/dashboard/finance/clients/${c.client.id}`} className="text-ink hover:underline">
                          {c.client.name}
                        </Link>
                        <span className="ml-1 text-xs font-normal text-ink-subtle">
                          {c.projects.length} project{c.projects.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    </td>
                    <Cells t={c.totals} />
                    <td />
                  </tr>
                  {expanded && c.projects.map((p) => <ProjectRow key={p.project.id} p={p} indent />)}
                  {expanded && hasOther ? (
                    <tr className="border-t border-border text-ink-muted">
                      <td className="py-2.5 pr-3 pl-10 text-xs italic">Not linked to a project</td>
                      <Cells t={c.other} muted />
                      <td />
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
            {data.internalProjects.length > 0 && (
              <>
                <tr className="border-t border-border bg-surface/40">
                  <td colSpan={8} className="px-3 py-2 text-xs font-medium text-ink-muted">
                    Internal projects (no client)
                  </td>
                </tr>
                {data.internalProjects.map((p) => (
                  <ProjectRow key={p.project.id} p={p} indent />
                ))}
              </>
            )}
            {data.overhead.costs > 0 && (
              <tr className="border-t border-border text-ink-muted">
                <td className="px-3 py-2.5 text-xs">Overhead (no client or project)</td>
                <Cells t={data.overhead} muted />
                <td />
              </tr>
            )}
            <tr className="border-t-2 border-ink/20 font-semibold">
              <td className="px-3 py-3">Total</td>
              <Cells t={data.totals} />
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-ink-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Invoiced includes GST; profit uses revenue before GST. Cost = expenses + vendor bills + salaries (each person&apos;s monthly cost split by the tasks they completed on each project). Budget compares a project&apos;s cost over its whole life with its cost budget.
      </p>
    </div>
  );
}
