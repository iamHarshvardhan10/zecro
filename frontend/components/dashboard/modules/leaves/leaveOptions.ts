import type { StatusTone } from "@/types";
import type { HalfDayPeriod, LeaveRequest, LeaveRequestStatus, LeaveType } from "@/types/leaves";
import type { WeeklyOff } from "@/types/payroll";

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

/** Which days are worked under each weekly off, for messages. */
export const WORK_WEEK_LABEL: Record<WeeklyOff, string> = {
  sat_sun: "Mon–Fri",
  sun: "Mon–Sat",
  sun_alt_sat: "Mon–Sat, except the 2nd & 4th Saturdays",
  sun_odd_sat: "Mon–Sat, except the 1st & 3rd Saturdays",
};

/** Whether a day is worked under a weekly off (holidays aside) — the same rule as the server's payrollCalc.isWorkingDay. */
function isWorkingDay(d: Date, weeklyOff: WeeklyOff) {
  const dow = d.getUTCDay();
  if (dow === 0) return false;
  if (dow !== 6) return true;
  if (weeklyOff === "sun") return true;
  const nth = Math.ceil(d.getUTCDate() / 7);
  if (weeklyOff === "sun_alt_sat") return nth !== 2 && nth !== 4;
  if (weeklyOff === "sun_odd_sat") return nth !== 1 && nth !== 3;
  return false;
}

/** Working days from `from` to `to`, both included, under the member's weekly off and without holidays — as the server counts them. */
export function countWorkingDays(from: string, to: string, weeklyOff: WeeklyOff = "sat_sun", holidays: string[] = []) {
  if (!from || !to || to < from) return 0;
  let count = 0;
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    if (isWorkingDay(d, weeklyOff) && !holidays.includes(d.toISOString().slice(0, 10))) count += 1;
  }
  return count;
}
