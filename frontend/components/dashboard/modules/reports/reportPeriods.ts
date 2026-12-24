import type { ReportMonths } from "@/types/reports";

const ym = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
const longMonth = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const monthName = (month: string) => longMonth.format(new Date(`${month}-01T00:00:00Z`));

/** Ready-made periods; the financial year runs April to March. */
export function reportPresets(): (ReportMonths & { key: string; label: string })[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const fy = m >= 3 ? y : y - 1;
  const quarter = m - (m % 3); // April–June and so on fall on calendar quarters
  return [
    { key: "month", label: "This month", from: ym(y, m), to: ym(y, m) },
    { key: "last-month", label: "Last month", from: ym(y, m - 1), to: ym(y, m - 1) },
    { key: "quarter", label: "This quarter", from: ym(y, quarter), to: ym(y, quarter + 2) },
    { key: "last-quarter", label: "Last quarter", from: ym(y, quarter - 3), to: ym(y, quarter - 1) },
    { key: "fy", label: `FY ${fy}-${String(fy + 1).slice(2)}`, from: ym(fy, 3), to: ym(fy + 1, 2) },
    { key: "last-fy", label: `FY ${fy - 1}-${String(fy).slice(2)}`, from: ym(fy - 1, 3), to: ym(fy, 2) },
    { key: "12", label: "Last 12 months", from: ym(y, m - 11), to: ym(y, m) },
  ];
}

/** Months to choose from, latest first: this financial year and the five before it. */
export function monthChoices() {
  const now = new Date();
  const fy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return Array.from({ length: 72 }, (_, i) => ym(fy + 1, 2 - i)).map((value) => ({ value, label: monthName(value) }));
}

const isMonth = (v: string | null): v is string => !!v && /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);

/** The period in the address, or null when it has none (or a broken one). */
export const monthsFrom = (params: { get: (key: string) => string | null }): ReportMonths | null => {
  const from = params.get("from");
  const to = params.get("to");
  return isMonth(from) && isMonth(to) && from <= to ? { from, to } : null;
};
