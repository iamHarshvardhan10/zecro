import type { StatusTone } from "@/types";
import type { BillStatus, ExpenseStatus, PaymentMode, Totals } from "@/types/finance";

import { cn } from "@/lib/utils";

export { inr, inrShort } from "@/components/dashboard/modules/invoices/invoiceOptions";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => iso(new Date());

/** Ready-made periods; the financial year runs April to March. */
export function periodPresets() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const fyStart = m >= 3 ? y : y - 1;
  const q = Math.floor(((m + 9) % 12) / 3); // FY quarter 0..3 (Apr–Jun = 0)
  const qStart = new Date(fyStart, 3 + q * 3, 1);
  return [
    { key: "month", label: "This month", from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) },
    { key: "last-month", label: "Last month", from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) },
    { key: "quarter", label: "This quarter", from: iso(qStart), to: iso(new Date(qStart.getFullYear(), qStart.getMonth() + 3, 0)) },
    { key: "fy", label: `FY ${fyStart}-${String(fyStart + 1).slice(2)}`, from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` },
    { key: "last-fy", label: `FY ${fyStart - 1}-${String(fyStart).slice(2)}`, from: `${fyStart - 1}-04-01`, to: `${fyStart}-03-31` },
    { key: "all", label: "All time", from: "2000-01-01", to: iso(now) },
  ];
}
export type Period = ReturnType<typeof periodPresets>[number];

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDate = (d: string | null | undefined) => (d ? dayFmt.format(new Date(`${d.slice(0, 10)}T00:00:00Z`)) : "—");
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
export const fmtMonth = (ym: string) => monthFmt.format(new Date(`${ym}-01T00:00:00Z`));

export const EXPENSE_STATUS_META: Record<ExpenseStatus, { label: string; tone: StatusTone }> = {
  pending: { label: "Waiting for approval", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  reimbursed: { label: "Reimbursed", tone: "info" },
};
export const BILL_STATUS_META: Record<BillStatus, { label: string; tone: StatusTone }> = {
  open: { label: "Unpaid", tone: "warning" },
  partially_paid: { label: "Partly paid", tone: "blue" },
  paid: { label: "Paid", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

/** Profit in green, loss in red. */
export function ProfitText({ value, className }: { value: number; className?: string }) {
  return <span className={cn(value < 0 ? "text-red-600" : "text-[#55700a]", className)}>{value < 0 ? "−" : ""}{Math.abs(value).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</span>;
}

export const marginText = (t: Pick<Totals, "margin">) => (t.margin === null ? "—" : `${t.margin}%`);

/** A thin budget bar: green, amber from 75 %, red over 100 %. */
export function BudgetBar({ used }: { used: number | null }) {
  if (used === null) return <span className="text-xs text-ink-subtle">No budget</span>;
  return (
    <div className="w-24 space-y-1">
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-strong">
        <div className={cn("h-full rounded-full", used > 100 ? "bg-red-500" : used >= 75 ? "bg-amber-400" : "bg-[#a8cc2e]")} style={{ width: `${Math.min(100, used)}%` }} />
      </div>
      <p className={cn("text-[11px]", used > 100 ? "font-medium text-red-600" : "text-ink-muted")}>{used}% used</p>
    </div>
  );
}
