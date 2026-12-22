import type { StatusTone } from "@/types";
import type { InvoiceFrequency, InvoiceItem, InvoiceStatus, InvoiceSummary, PaymentMode } from "@/types/invoices";

export const STATUS_META: Record<InvoiceStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Unpaid", tone: "info" },
  partially_paid: { label: "Partly paid", tone: "blue" },
  paid: { label: "Paid", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
/** The status a person reads: overdue wins over unpaid / partly paid. */
export const statusOf = (i: Pick<InvoiceSummary, "status" | "overdue" | "daysOverdue">) =>
  i.overdue ? { label: `Overdue ${i.daysOverdue}d`, tone: "danger" as StatusTone } : STATUS_META[i.status];

export const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: "bank_transfer", label: "Bank transfer (NEFT/RTGS/IMPS)" },
  { value: "upi", label: "UPI" },
  { value: "cheque", label: "Cheque" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
];
export const MODE_LABEL = Object.fromEntries(PAYMENT_MODES.map((m) => [m.value, m.label.split(" (")[0]])) as Record<PaymentMode, string>;

export const FREQUENCIES: { value: InvoiceFrequency; label: string }[] = [
  { value: "monthly", label: "Every month" },
  { value: "quarterly", label: "Every quarter" },
  { value: "half_yearly", label: "Every 6 months" },
  { value: "yearly", label: "Every year" },
];

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
export const inr = (n: number) => rupees.format(n);
export const inrShort = (n: number) => (Math.abs(n) >= 100000 ? compact.format(n) : rupees.format(n));

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—");
export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Same arithmetic as the server (invoiceCalc.js): discount before GST, per-line tax, total to the rupee. */
export function priceInvoice(items: InvoiceItem[], intra: boolean) {
  const lines = items.map((i) => {
    const base = round2((Number(i.quantity) || 0) * (Number(i.rate) || 0));
    const discount = round2((base * (Number(i.discountPct) || 0)) / 100);
    const taxable = round2(base - discount);
    const rate = Number(i.gstRate) || 0;
    const cgst = intra ? round2((taxable * rate) / 200) : 0;
    const igst = intra ? 0 : round2((taxable * rate) / 100);
    return { taxable, cgst, sgst: cgst, igst, base, discount };
  });
  const sum = (k: keyof (typeof lines)[number]) => round2(lines.reduce((s, l) => s + l[k], 0));
  const exact = round2(sum("taxable") + sum("cgst") + sum("sgst") + sum("igst"));
  const total = Math.round(exact);
  return {
    lines,
    subtotal: sum("base"),
    discountTotal: sum("discount"),
    taxableTotal: sum("taxable"),
    cgst: sum("cgst"),
    sgst: sum("sgst"),
    igst: sum("igst"),
    roundOff: round2(total - exact),
    total,
  };
}

export const isIntra = (sellerState: string | null | undefined, placeOfSupply: string | null | undefined) =>
  !!sellerState && !!placeOfSupply && placeOfSupply !== "Outside India" && sellerState.toLowerCase() === placeOfSupply.toLowerCase();

/** State from the first two digits of a GSTIN (frontend copy of the backend's list, for hints only). */
const GST_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
  "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh",
  "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa",
  "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana",
  "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory",
};
export const stateFromGstin = (gstin: string | null | undefined) => (gstin ? (GST_CODES[gstin.slice(0, 2)] ?? null) : null);
