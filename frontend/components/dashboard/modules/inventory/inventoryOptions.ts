import type { StatusTone } from "@/types";
import type {
  AssetCondition,
  AssetEventType,
  AssetStatus,
  MovementType,
  PurchaseOrderStatus,
  StockStatus,
} from "@/types/inventory";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const rupeesRound = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** ₹1,25,000 or ₹99.50 */
export const inr = (n: number) => (Number.isInteger(n) ? rupeesRound.format(n) : rupees.format(n));
/** 1,250.5 */
export const qty = (n: number) => qtyFmt.format(n);
export const qtyUnit = (n: number, unit: string) => `${qty(n)} ${unit}`;

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const STOCK_STATUS: Record<StockStatus, { label: string; tone: StatusTone }> = {
  ok: { label: "In stock", tone: "success" },
  low: { label: "Low stock", tone: "warning" },
  out: { label: "Out of stock", tone: "danger" },
};

export const MOVEMENT_TYPE: Record<MovementType, { label: string; tone: StatusTone }> = {
  opening: { label: "Opening stock", tone: "neutral" },
  receipt: { label: "Received", tone: "success" },
  po_receipt: { label: "Received (PO)", tone: "success" },
  issue: { label: "Issued", tone: "danger" },
  adjustment: { label: "Stock count", tone: "warning" },
  transfer_out: { label: "Transfer out", tone: "blue" },
  transfer_in: { label: "Transfer in", tone: "blue" },
};

export const PO_STATUS: Record<PurchaseOrderStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "info" },
  partially_received: { label: "Partly received", tone: "warning" },
  received: { label: "Received", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const ASSET_STATUS: Record<AssetStatus, { label: string; tone: StatusTone }> = {
  available: { label: "Available", tone: "success" },
  assigned: { label: "Assigned", tone: "info" },
  in_repair: { label: "In repair", tone: "warning" },
  retired: { label: "Retired", tone: "neutral" },
  lost: { label: "Lost", tone: "danger" },
};

export const CONDITIONS: { value: AssetCondition; label: string }[] = [
  { value: "new", label: "New" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "poor", label: "Poor" },
  { value: "damaged", label: "Damaged" },
];
export const CONDITION_LABEL = Object.fromEntries(CONDITIONS.map((c) => [c.value, c.label])) as Record<AssetCondition, string>;

export const ASSET_EVENT_LABEL: Record<AssetEventType, string> = {
  created: "Added",
  assigned: "Given to",
  returned: "Returned by",
  moved: "Moved",
  repair: "Sent for repair",
  repaired: "Back in service",
  retired: "Retired",
  lost: "Marked lost",
  note: "Note",
};

export const UNITS = ["pcs", "box", "pack", "set", "pair", "kg", "g", "l", "ml", "m", "cm", "roll", "sheet", "ream", "bottle", "carton"];
export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** "" → null, "12.5" → 12.5, "abc" → NaN (caller validates). */
export const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));
export const decimalInput = (s: string) => s.replace(/[^\d.]/g, "");

// ---------- CSV ----------

/** Parses CSV text (quotes, escaped quotes, CRLF, a BOM) into rows of cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export const IMPORT_TEMPLATE = [
  "sku,name,kind,category,unit,hsn_code,gst_rate,cost_price,selling_price,reorder_level,reorder_qty,track_batches,preferred_supplier,description,opening_stock,batch_no,expiry_date",
  "PAP-A4,A4 copier paper (500 sheets),stock,Stationery,ream,4802,12,240,,20,50,no,,,40,,",
  "INK-HP65,HP 65 black ink,stock,Consumables,pcs,8443,18,1150,,5,10,yes,,,12,B-2412,2027-06-30",
  "LAP-DELL,Dell Latitude 5440,asset,IT equipment,pcs,8471,18,72000,,,,no,,Laptops for staff,,,",
].join("\r\n");
