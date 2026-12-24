"use client";

import { useState, type ReactNode } from "react";

import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import { fmtMonth } from "@/components/dashboard/modules/finance/financeFormat";
import { cn } from "@/lib/utils";

// Checked for colour blindness and contrast on white; keep the order.
const SERIES = ["#9b5de5", "#7f9c1a"];

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
/** Whole rupees: reports are for reading; the CSV files keep the paise. */
export const inr = (n: number) => rupees.format(n);
const count = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
export const fmtNumber = (n: number) => count.format(n);
export const percent = (n: number | null | undefined) => (n == null ? "—" : `${count.format(n)}%`);
export const days = (n: number | null) => (n === null ? "—" : `${count.format(n)} ${n === 1 ? "day" : "days"}`);
export const plural = (n: number, one: string, many = `${one}s`) => `${count.format(n)} ${n === 1 ? one : many}`;
/** StatCard takes undefined, not null, for "nothing to compare with". */
export const trend = (n: number | null | undefined) => n ?? undefined;

export function Nothing({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-ink-muted">{children}</p>;
}

type MonthChartProps<T> = {
  rows: T[];
  /** At most two series, so they stay easy to tell apart. */
  series: { key: keyof T & string; label: string }[];
  money?: boolean;
  empty: string;
};

/** Bars per month, one or two series. */
export function MonthChart<T extends { month: string }>({ rows, series, money = false, empty }: MonthChartProps<T>) {
  if (!rows.some((r) => series.some((s) => r[s.key]))) return <Nothing>{empty}</Nothing>;
  const data = rows.map((r) => ({ label: fmtMonth(r.month), ...Object.fromEntries(series.map((s) => [s.key, Number(r[s.key])])) }));
  return (
    <SimpleBarChart
      data={data}
      categoryKey="label"
      config={Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: SERIES[i] }]))}
      tickFormatter={money ? (v) => `₹${compact.format(v)}` : (v) => compact.format(v)}
      tooltipFormatter={money ? inr : fmtNumber}
      wholeNumbers={!money}
      showLegend={series.length > 1}
      className="h-64"
    />
  );
}

type RankedBarsProps = {
  rows: { key: string; label: string; value: number; note?: string }[];
  format: (n: number) => string;
  empty: string;
};

/** Horizontal bars with the value written beside each. */
export function RankedBars({ rows, format, empty }: RankedBarsProps) {
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (max <= 0) return <Nothing>{empty}</Nothing>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-ink">
              {format(r.value)}
              {r.note && <span className="ml-1.5 text-xs text-ink-subtle">{r.note}</span>}
            </span>
          </div>
          <div className="h-2" aria-hidden>
            <div className="h-full rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, background: SERIES[0] }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

type Column<T> = { label: string; cell: (row: T) => ReactNode; left?: boolean };
const SHORT = 10;

/** A plain table; long ones start with ten rows. */
export function ReportTable<T>({ rows, columns, rowKey, empty }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; empty: string }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <Nothing>{empty}</Nothing>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-ink-muted">
            <tr className="border-b border-border">
              {columns.map((c, i) => (
                <th key={c.label} className={cn("whitespace-nowrap px-3 py-2 font-medium first:pl-0 last:pr-0", i === 0 || c.left ? "text-left" : "text-right")}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(all ? rows : rows.slice(0, SHORT)).map((r) => (
              <tr key={rowKey(r)} className="border-b border-border last:border-0">
                {columns.map((c, i) => (
                  <td key={c.label} className={cn("px-3 py-2 first:pl-0 last:pr-0", i === 0 ? "min-w-32 text-left text-ink" : c.left ? "text-left text-ink-muted" : "whitespace-nowrap text-right tabular-nums")}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHORT && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 text-xs text-[#2f68c0] hover:underline">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </>
  );
}

/** Four headline figures in a row. */
export const StatRow = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
export const Pair = ({ children }: { children: ReactNode }) => <div className="grid gap-6 xl:grid-cols-2 [&>*]:min-w-0">{children}</div>;
