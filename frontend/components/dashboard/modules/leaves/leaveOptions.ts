import type { StatusTone } from "@/types";
import type { HalfDayPeriod, LeaveRequest, LeaveRequestStatus, LeaveType } from "@/types/leaves";

export const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: "vacation", label: "Casual / vacation" },
  { value: "sick", label: "Sick" },
  { value: "personal", label: "Personal" },
  { value: "parental", label: "Parental" },
];
export const LEAVE_TYPE_LABEL = Object.fromEntries(LEAVE_TYPES.map((t) => [t.value, t.label])) as Record<LeaveType, string>;

export const HALF_DAY_OPTIONS: { value: HalfDayPeriod; label: string }[] = [
  { value: "first_half", label: "First half (morning)" },
  { value: "second_half", label: "Second half (afternoon)" },
];

export const LEAVE_STATUS_META: Record<LeaveRequestStatus, { label: string; tone: StatusTone }> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${iso}T00:00:00Z`));
const dayFmt: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric", year: "numeric" };

/** "Mon, Dec 21, 2026 · first half" or "Mon, Dec 21 → Wed, Dec 23, 2026" */
export function describeLeaveDates(r: Pick<LeaveRequest, "from" | "to" | "duration" | "halfDayPeriod">) {
  if (r.duration === "half_day") return `${fmt(r.from, dayFmt)} · ${r.halfDayPeriod === "first_half" ? "first" : "second"} half`;
  if (r.from === r.to) return fmt(r.from, dayFmt);
  return `${fmt(r.from, { weekday: "short", month: "short", day: "numeric" })} → ${fmt(r.to, dayFmt)}`;
}

export const formatDays = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** Working days (Mon–Fri) from `from` to `to`, both included — the same rule the server uses. */
export function countWorkingDays(from: string, to: string) {
  if (!from || !to || to < from) return 0;
  let count = 0;
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) count += 1;
  }
  return count;
}
