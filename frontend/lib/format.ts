const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const compactCurrencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatCurrency(value: number) {
  return currencyFormatter.format(value);
}

export function formatCompactCurrency(value: number) {
  return compactCurrencyFormatter.format(value);
}

/** Formats an ISO date ("2026-11-27") without timezone drift. */
export function formatDate(iso: string) {
  return dateFormatter.format(new Date(`${iso}T00:00:00Z`));
}

/** Formats a full ISO timestamp ("2026-12-13T10:20:00.000Z") as a date in the user's timezone. */
export function formatTimestamp(iso: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
}

/** Plan prices: "Free", or "₹999" in the plan's own currency. */
export function formatPlanPrice(amount: number, currency: string) {
  if (amount === 0) return "Free";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}

export function formatPercent(value: number, withSign = false) {
  const sign = withSign && value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

/** 54 → "4 yrs 6 mos", 12 → "1 yr", 3 → "3 mos", 0 → "Less than a month". */
export function formatMonths(total: number) {
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts = [
    years ? `${years} ${years === 1 ? "yr" : "yrs"}` : "",
    months ? `${months} ${months === 1 ? "mo" : "mos"}` : "",
  ].filter(Boolean);
  return parts.join(" ") || "Less than a month";
}

export function getInitials(name: string) {
  return name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Formats a fractional hour (9.5) as "09:30". */
export function formatHour(hour: number) {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
