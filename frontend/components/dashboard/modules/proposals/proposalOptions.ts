import type { StatusTone } from "@/types";
import type { Pricing, ProposalItem, ProposalStatus } from "@/types/proposals";

export const STATUS_META: Record<ProposalStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "info" },
  viewed: { label: "Viewed", tone: "blue" },
  accepted: { label: "Accepted", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  expired: { label: "Expired", tone: "warning" },
};

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
export const inr = (n: number) => rupees.format(n);
export const inrShort = (n: number) => (Math.abs(n) >= 100000 ? compact.format(n) : rupees.format(n));

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—");
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export const GST_RATES = [0, 5, 12, 18, 28];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Same arithmetic as the server (proposal.service.js priceItems): discount comes off before GST. */
export function priceItems(items: ProposalItem[]): Pricing {
  const lines = items.map((i) => {
    const base = round2((Number(i.quantity) || 0) * (Number(i.rate) || 0));
    const discount = round2((base * (Number(i.discountPct) || 0)) / 100);
    const taxable = round2(base - discount);
    const tax = round2((taxable * (Number(i.gstRate) || 0)) / 100);
    return { ...i, base, discount, taxable, tax, total: round2(taxable + tax) };
  });
  const byRate = new Map<number, number>();
  for (const l of lines) if (l.tax) byRate.set(Number(l.gstRate), round2((byRate.get(Number(l.gstRate)) ?? 0) + l.tax));
  const subtotal = round2(lines.reduce((s, l) => s + l.base, 0));
  const discountTotal = round2(lines.reduce((s, l) => s + l.discount, 0));
  const taxTotal = round2(lines.reduce((s, l) => s + l.tax, 0));
  return {
    lines,
    subtotal,
    discountTotal,
    taxTotal,
    taxByRate: [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rate, amount]) => ({ rate, amount })),
    total: round2(subtotal - discountTotal + taxTotal),
  };
}
