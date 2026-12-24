"use client";

import { Loader2 } from "lucide-react";
import { useMemo } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import type { MonthRow } from "@/types/finance";

import { ProfitText, fmtMonth, inr } from "./financeFormat";

function Table({ rows, cols }: { rows: MonthRow[]; cols: { key: keyof MonthRow; label: string; profit?: boolean }[] }) {
  const sum = (k: keyof MonthRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-xs text-ink-muted">
          <tr className="border-b border-border">
            <th className="py-2 pr-3 text-left font-medium">Month</th>
            {cols.map((c) => (
              <th key={c.key} className="px-3 py-2 text-right font-medium">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month} className="border-b border-border">
              <td className="py-2 pr-3 text-ink">{fmtMonth(r.month)}</td>
              {cols.map((c) => (
                <td key={c.key} className="px-3 py-2 text-right">
                  {c.profit ? <ProfitText value={r[c.key] as number} /> : inr(r[c.key] as number)}
                </td>
              ))}
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-2 pr-3">12 months</td>
            {cols.map((c) => (
              <td key={c.key} className="px-3 py-2 text-right">
                {c.profit ? <ProfitText value={sum(c.key)} /> : inr(sum(c.key))}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Profit & loss, cash flow and GST, month by month. */
export function ReportsTab() {
  const { data: rows, error } = useApiData(api.financeMonthly);
  // Latest month first.
  const shown = useMemo(() => [...(rows ?? [])].reverse(), [rows]);
  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!rows) return <Loader2 className="mx-auto mt-12 size-6 animate-spin text-ink-muted" />;
  return (
    <div className="grid gap-6">
      <SectionCard title="Profit & loss" description="Revenue and costs before GST, by month (salaries are gross pay)">
        <Table rows={shown} cols={[{ key: "revenue", label: "Revenue" }, { key: "expenses", label: "Expenses" }, { key: "bills", label: "Vendor bills" }, { key: "salaries", label: "Salaries" }, { key: "profit", label: "Profit", profit: true }]} />
      </SectionCard>
      <SectionCard title="Cash flow" description="Money that actually moved: payments received; expenses, reimbursements, bill payments and net pay out">
        <Table rows={shown} cols={[{ key: "cashIn", label: "Money in" }, { key: "cashOut", label: "Money out" }, { key: "netCash", label: "Net", profit: true }]} />
      </SectionCard>
      <SectionCard title="GST" description="GST on your invoices vs GST on expenses and bills (input credit). A guide for filing; check with your accountant.">
        <Table rows={shown} cols={[{ key: "gstOut", label: "GST collected" }, { key: "gstIn", label: "GST paid (input)" }, { key: "gstNet", label: "Net payable" }]} />
      </SectionCard>
      <p className="text-xs text-ink-subtle">
        Download the detailed data from the Clients &amp; projects, Expenses and Vendor bills tabs (CSV), or <a className="underline" href={api.financeLedgerCsvUrl()}>this financial year&apos;s client &amp; project P&amp;L</a>.
      </p>
    </div>
  );
}
