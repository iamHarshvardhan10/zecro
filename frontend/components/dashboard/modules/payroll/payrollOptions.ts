import type { StatusTone } from "@/types";
import type { LeaveType } from "@/types/leaves";
import type { LopDetail, PayslipRef, WeeklyOff } from "@/types/payroll";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const rupeesRound = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** ₹56,500 or ₹51,333.33 */
export const inr = (n: number) => (Number.isInteger(n) ? rupeesRound.format(n) : rupees.format(n));

export const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  vacation: "Casual / vacation",
  sick: "Sick",
  personal: "Personal",
  parental: "Parental",
};

export const WEEKLY_OFF_OPTIONS: { value: WeeklyOff; label: string }[] = [
  { value: "sat_sun", label: "Saturday & Sunday (5-day week)" },
  { value: "sun", label: "Sunday only (6-day week)" },
  { value: "sun_alt_sat", label: "Sunday + 2nd & 4th Saturdays" },
  { value: "sun_odd_sat", label: "Sunday + 1st & 3rd Saturdays" },
];

export const WEEKLY_OFF_SHORT: Record<WeeklyOff, string> = {
  sat_sun: "Sat & Sun off",
  sun: "Works Saturdays",
  sun_alt_sat: "2nd & 4th Sat off",
  sun_odd_sat: "1st & 3rd Sat off",
};

export const LOP_KIND_LABELS: Record<LopDetail["kind"], string> = {
  before_joining: "Before joining",
  after_leaving: "After the last working day",
  unpaid_leave: "Unpaid leave",
  absent: "Absent (no check-in)",
  short_day: "Short day",
  sandwiched_off: "Weekly off or holiday between absences",
};

export function slipStatus(p: PayslipRef | null): { label: string; tone: StatusTone } {
  if (!p) return { label: "Not generated", tone: "neutral" };
  if (p.outdated) return { label: "Out of date", tone: "warning" };
  return p.status === "sent" ? { label: "Sent", tone: "success" } : { label: "Ready to send", tone: "info" };
}

/** The month before the current one (salaries are usually paid for the month just ended). */
export function lastMonth(): { year: number; month: number } {
  const d = new Date();
  const month = d.getMonth(); // 0-11 → previous month as 1-12
  return month === 0 ? { year: d.getFullYear() - 1, month: 12 } : { year: d.getFullYear(), month };
}

export const shiftMonth = ({ year, month }: { year: number; month: number }, by: number) => {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");
