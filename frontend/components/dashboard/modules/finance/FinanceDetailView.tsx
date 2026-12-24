"use client";

import { ArrowLeft, Loader2, Pencil, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import type { ChartConfig } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ClientFinance, FinanceDetail, FinanceOptions, ProjectFinance } from "@/types/finance";

import { BillDialog, ExpenseDialog } from "./FinanceDialogs";
import { BILL_STATUS_META, BudgetBar, EXPENSE_STATUS_META, ProfitText, fmtDate, fmtMonth, inr, marginText } from "./financeFormat";

const trendConfig = {
  revenue: { label: "Revenue", color: "var(--chart-1)" },
  costs: { label: "Costs", color: "var(--chart-3)" },
} satisfies ChartConfig;
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

function Tile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="mt-1 text-lg font-medium text-ink">{value}</p>
      {hint && <div className="text-xs text-ink-subtle">{hint}</div>}
    </div>
  );
}

function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="text-xs text-ink-muted">
          <tr className="border-b border-border">
            {head.map((h, i) => (
              <th key={h} className={cn("px-2 py-2 font-medium", i >= head.length - 2 ? "text-right" : "text-left")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="py-6 text-center text-sm text-ink-muted">{empty}</p>}
    </div>
  );
}

/** Pick billable costs and put them on a draft invoice for the client. */
function Unbilled({ detail, onBilled }: { detail: FinanceDetail; onBilled: (invoiceId: string) => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set(detail.unbilled.map((u) => `${u.kind}:${u.id}`)));
  const [markup, setMarkup] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canBill = usePermission("finance.manage", "invoices.manage");
  if (!detail.unbilled.length) return null;
  const chosen = detail.unbilled.filter((u) => picked.has(`${u.kind}:${u.id}`));
  const total = chosen.reduce((s, u) => s + u.amount, 0) * (1 + (Number(markup) || 0) / 100);
  return (
    <SectionCard title="Billable costs not invoiced yet" description="Pass them on to the client">
      <ul className="divide-y divide-border">
        {detail.unbilled.map((u) => {
          const key = `${u.kind}:${u.id}`;
          return (
            <li key={key} className="flex items-center gap-3 py-2 text-sm">
              <Checkbox
                checked={picked.has(key)}
                disabled={!canBill}
                onCheckedChange={(on) =>
                  setPicked((s) => {
                    const next = new Set(s);
                    if (on) next.add(key);
                    else next.delete(key);
                    return next;
                  })
                }
              />
              <span className="flex-1 truncate text-ink">{u.description}</span>
              <span className="text-xs text-ink-subtle">{fmtDate(u.date)}</span>
              <span className="w-28 text-right">{inr(u.amount)}</span>
            </li>
          );
        })}
      </ul>
      {canBill && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            Markup
            <Input type="number" min={0} max={500} value={markup} onChange={(e) => setMarkup(e.target.value)} className="h-8 w-20" />%
          </label>
          <span className="text-sm text-ink-muted">
            {chosen.length} item{chosen.length === 1 ? "" : "s"} · {inr(total)} + GST
          </span>
          <Button
            size="sm"
            className="ml-auto rounded-full"
            disabled={!chosen.length || busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const inv = await api.billToClient({
                  expenseIds: chosen.filter((c) => c.kind === "expense").map((c) => c.id),
                  billIds: chosen.filter((c) => c.kind === "bill").map((c) => c.id),
                  markupPct: Number(markup) || 0,
                  gstRate: 18,
                });
                onBilled(inv.id);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't create the invoice");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Receipt />} Create draft invoice
          </Button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </SectionCard>
  );
}

function Lists({ detail, options }: { detail: FinanceDetail; options: FinanceOptions | null }) {
  const label = (k: string) => options?.categories.find((c) => c.key === k)?.label ?? k;
  return (
    <div className="grid gap-6">
      <SectionCard title="Invoices" description="Money billed to the client">
        <Table head={["Invoice", "Date", "Status", "Invoiced", "Received"]} empty={detail.invoices.length ? undefined : "No invoices yet."}>
          {detail.invoices.map((i) => (
            <tr key={i.id} className="border-b border-border">
              <td className="px-2 py-2">
                <Link href={`/dashboard/invoices?invoice=${i.id}`} className="text-ink hover:underline">
                  {i.number ?? "Draft"}
                </Link>
                <span className="block text-xs text-ink-subtle">{[i.title, i.project?.name].filter(Boolean).join(" · ")}</span>
              </td>
              <td className="px-2 py-2 text-ink-muted">{fmtDate(i.issueDate)}</td>
              <td className="px-2 py-2">
                {i.status === "draft" ? (
                  <StatusPill label="Draft" tone="neutral" />
                ) : i.overdue ? (
                  <StatusPill label="Overdue" tone="danger" />
                ) : (
                  <StatusPill label={i.status === "paid" ? "Paid" : i.status === "partially_paid" ? "Partly paid" : "Unpaid"} tone={i.status === "paid" ? "success" : "info"} />
                )}
              </td>
              <td className="px-2 py-2 text-right">{inr(i.invoiced)}</td>
              <td className="px-2 py-2 text-right">
                {inr(i.received)}
                {i.balance > 0 && i.status !== "draft" && <span className="block text-xs text-amber-700">{inr(i.balance)} due</span>}
              </td>
            </tr>
          ))}
        </Table>
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Expenses" description="Before GST, as counted in cost">
          <Table head={["Expense", "Status", "Date", "Amount"]} empty={detail.expenses.length ? undefined : "No expenses."}>
            {detail.expenses.map((e) => (
              <tr key={e.id} className="border-b border-border">
                <td className="px-2 py-2">
                  <span className="text-ink">{e.description}</span>
                  <span className="block text-xs text-ink-subtle">
                    {label(e.category)}
                    {e.submittedBy ? ` · ${e.submittedBy.name}` : ""}
                    {e.billable ? (e.invoiceId ? " · billed" : " · billable") : ""}
                  </span>
                </td>
                <td className="px-2 py-2">
                  <StatusPill {...EXPENSE_STATUS_META[e.status]} />
                </td>
                <td className="px-2 py-2 text-right text-ink-muted">{fmtDate(e.date)}</td>
                <td className="px-2 py-2 text-right">{inr(e.amount)}</td>
              </tr>
            ))}
          </Table>
        </SectionCard>
        <SectionCard title="Vendor bills" description="Freelancers, suppliers and services">
          <Table head={["Bill", "Status", "Due", "Amount"]} empty={detail.bills.length ? undefined : "No bills."}>
            {detail.bills.map((b) => (
              <tr key={b.id} className="border-b border-border">
                <td className="px-2 py-2">
                  <span className="text-ink">{b.vendorName}</span>
                  <span className="block text-xs text-ink-subtle">
                    {b.description}
                    {b.balance > 0 ? ` · ${inr(b.balance)} to pay` : ""}
                  </span>
                </td>
                <td className="px-2 py-2">
                  <StatusPill {...BILL_STATUS_META[b.status]} />
                </td>
                <td className="px-2 py-2 text-right text-ink-muted">{fmtDate(b.dueDate)}</td>
                <td className="px-2 py-2 text-right">{inr(b.subtotal)}</td>
              </tr>
            ))}
          </Table>
        </SectionCard>
      </div>

      <SectionCard title="Team cost" description="Each person's salary split by the tasks they completed here, month by month">
        <Table head={["Person", "Months", "Tasks done", "Cost"]} empty={detail.salaries.length ? undefined : "No salary cost yet: it appears once team members with a salary complete tasks on this project."}>
          {detail.salaries.map((s) => (
            <tr key={s.userId} className="border-b border-border">
              <td className="px-2 py-2 text-ink">{s.name}</td>
              <td className="px-2 py-2 text-ink-muted">{s.months}</td>
              <td className="px-2 py-2 text-right text-ink-muted">{s.tasks}</td>
              <td className="px-2 py-2 text-right">{inr(s.amount)}</td>
            </tr>
          ))}
        </Table>
      </SectionCard>
    </div>
  );
}

function Summary({ detail, budget }: { detail: FinanceDetail; budget?: ProjectFinance["budget"] }) {
  const t = detail.totals;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Tile label="Invoiced" value={inr(t.invoiced)} hint={`${inr(t.revenue)} before GST`} />
        <Tile label="Received" value={inr(t.received)} hint={t.outstanding ? <span className="text-amber-700">{inr(t.outstanding)} still due</span> : "Nothing due"} />
        <Tile label="Cost" value={inr(t.costs)} hint={`Expenses ${inr(t.expenses)} · Bills ${inr(t.bills)} · Team ${inr(t.salaries)}`} />
        <Tile label="Profit" value={<ProfitText value={t.profit} />} hint={`${marginText(t)} margin`} />
        {budget ? (
          <Tile label="Cost budget" value={budget.amount ? inr(budget.amount) : "Not set"} hint={budget.amount ? <BudgetBar used={budget.used} /> : "Set one to track spending"} />
        ) : (
          <Tile label="Cash position" value={<ProfitText value={t.received - t.costs} />} hint="Received minus cost" />
        )}
      </div>
      {detail.trend.length > 0 && (
        <SectionCard title="By month" description="Revenue (before GST) vs cost">
          <SimpleBarChart data={detail.trend.map((m) => ({ ...m, label: fmtMonth(m.month) }))} categoryKey="label" config={trendConfig} showLegend tickFormatter={(v) => `₹${compact.format(v)}`} className="h-56" />
        </SectionCard>
      )}
    </>
  );
}

function BudgetEditor({ project, onSaved }: { project: ProjectFinance["project"]; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(project.budget ? String(project.budget) : "");
  const [saving, setSaving] = useState(false);
  if (!editing) {
    return (
      <Button variant="outline" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
        <Pencil /> {project.budget ? "Change budget" : "Set cost budget"}
      </Button>
    );
  }
  return (
    <span className="flex items-center gap-2">
      ₹<Input autoFocus type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} className="h-8 w-32" />
      <Button
        size="sm"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          await api.setProjectBudget(project.id, Number(value) || 0).catch(() => {});
          setSaving(false);
          setEditing(false);
          onSaved();
        }}
      >
        Save
      </Button>
    </span>
  );
}

function AddCost({ options, clientId, projectId, onSaved }: { options: FinanceOptions | null; clientId?: string; projectId?: string; onSaved: () => void }) {
  const [open, setOpen] = useState<"expense" | "bill" | null>(null);
  if (!options?.canManage) return null;
  return (
    <>
      <Button variant="outline" size="sm" className="rounded-full" onClick={() => setOpen("expense")}>
        <Plus /> Expense
      </Button>
      <Button variant="outline" size="sm" className="rounded-full" onClick={() => setOpen("bill")}>
        <Plus /> Vendor bill
      </Button>
      {open === "expense" && <ExpenseDialog open onOpenChange={(o) => !o && setOpen(null)} options={options} asCompany defaults={{ clientId, projectId }} onSaved={onSaved} />}
      {open === "bill" && <BillDialog open onOpenChange={(o) => !o && setOpen(null)} options={options} defaults={{ clientId, projectId }} onSaved={onSaved} />}
    </>
  );
}

export function ProjectFinanceView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, reload } = useApiData(() => api.projectFinance(id));
  const { data: options } = useApiData(api.financeOptions);
  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-ink-muted" />;
  const p = data.project;
  return (
    <>
      <Link href="/dashboard/finance?tab=ledger" className="flex w-fit items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Clients &amp; projects
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-normal sm:text-3xl">{p.name}</h1>
          <p className="text-sm text-ink-muted">
            {p.client ? (
              <Link href={`/dashboard/finance/clients/${p.client.id}`} className="text-[#2f68c0] hover:underline">
                {p.client.name}
              </Link>
            ) : (
              "Internal project"
            )}
            {` · ${p.status.replace("_", " ")} · ${p.progress}% done`}
            {p.lead ? ` · Lead: ${p.lead.name}` : ""}
            {p.dueDate ? ` · Due ${fmtDate(p.dueDate)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AddCost options={options} clientId={p.client?.id} projectId={p.id} onSaved={reload} />
          {options?.canManage && <BudgetEditor project={p} onSaved={reload} />}
        </div>
      </div>
      {data.budget.used !== null && data.budget.used > 100 && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Over budget: costs are {inr(data.budget.spent)} against a budget of {inr(data.budget.amount)} ({inr(-(data.budget.left ?? 0))} over).
        </p>
      )}
      <Summary detail={data} budget={data.budget} />
      <Unbilled detail={data} onBilled={(invoiceId) => router.push(`/dashboard/invoices?invoice=${invoiceId}`)} />
      <Lists detail={data} options={options} />
    </>
  );
}

export function ClientFinanceView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, error, reload } = useApiData(() => api.clientFinance(id));
  const { data: options } = useApiData(api.financeOptions);
  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-ink-muted" />;
  const d: ClientFinance = data;
  return (
    <>
      <Link href="/dashboard/finance?tab=ledger" className="flex w-fit items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Clients &amp; projects
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-normal sm:text-3xl">{d.client.name}</h1>
          <p className="text-sm text-ink-muted">Everything billed, received and spent for this client, all time.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AddCost options={options} clientId={d.client.id} onSaved={reload} />
          <Link href={`/dashboard/invoices?tab=clients&client=${d.client.id}`} className="inline-flex h-8 items-center rounded-full border border-border px-3 text-sm hover:bg-surface">
            Statement
          </Link>
        </div>
      </div>
      <Summary detail={d} />
      <SectionCard title="Projects" description="All time">
        <Table head={["Project", "Status", "Budget", "Invoiced", "Received", "Cost", "Profit"]} empty={d.projects.length ? undefined : "No projects for this client yet."}>
          {d.projects.map((p) => (
            <tr key={p.project.id} className="border-b border-border">
              <td className="px-2 py-2">
                <Link href={`/dashboard/finance/projects/${p.project.id}`} className="text-ink hover:underline">
                  {p.project.name}
                </Link>
              </td>
              <td className="px-2 py-2 text-xs text-ink-muted">{p.project.status.replace("_", " ")}</td>
              <td className="px-2 py-2">
                <BudgetBar used={p.budget.used} />
              </td>
              <td className="px-2 py-2 text-left">{inr(p.totals.invoiced)}</td>
              <td className="px-2 py-2 text-left">{inr(p.totals.received)}</td>
              <td className="px-2 py-2 text-right">{inr(p.totals.costs)}</td>
              <td className="px-2 py-2 text-right">
                <ProfitText value={p.totals.profit} />
              </td>
            </tr>
          ))}
        </Table>
      </SectionCard>
      <Unbilled detail={d} onBilled={(invoiceId) => router.push(`/dashboard/invoices?invoice=${invoiceId}`)} />
      <Lists detail={d} options={options} />
    </>
  );
}
