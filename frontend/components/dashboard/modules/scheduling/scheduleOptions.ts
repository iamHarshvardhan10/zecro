import type { SelectOption } from "@/components/dashboard/common/SelectField";
import type { EventRecurrence, EventType, ScheduleEvent } from "@/types/schedule";

export const EVENT_TYPE_OPTIONS: SelectOption<EventType>[] = [
  { value: "meeting", label: "Meeting" },
  { value: "work", label: "Work block" },
  { value: "deadline", label: "Deadline" },
  { value: "call", label: "Call" },
  { value: "site_visit", label: "Site visit" },
  { value: "personal", label: "Personal" },
];

/** Reminders picked for a new event of each kind (the member can change them). */
export const DEFAULT_REMINDERS: Record<EventType, number[]> = {
  meeting: [15],
  work: [10],
  deadline: [1440, 60],
  call: [10],
  site_visit: [60],
  personal: [30],
};

export const REMINDER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "At start" },
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 1440, label: "1 day" },
  { value: 2880, label: "2 days" },
  { value: 10080, label: "1 week" },
];
export const MAX_REMINDERS = 5;

export const RECURRENCE_OPTIONS: SelectOption<EventRecurrence>[] = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Every weekday (Mon–Fri)" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
];

/** 15 → "15 min", 60 → "1 hour", 1440 → "1 day" */
export function describeReminder(minutes: number) {
  const known = REMINDER_OPTIONS.find((o) => o.value === minutes);
  if (known) return known.label;
  if (minutes % 1440 === 0) return `${minutes / 1440} days`;
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  return `${minutes} min`;
}

// ---------- Local date helpers (the browser's own time zone) ----------

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" of a Date in local time. */
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "HH:MM" of a Date in local time. */
export const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Local Date from "YYYY-MM-DD" and "HH:MM". */
export const fromInputs = (date: string, time = "00:00") => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
};

export const addDays = (d: Date, days: number) => {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
};

/** Local midnight of the Monday on or before `d`. */
export const startOfWeek = (d: Date) => {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(day, -((day.getDay() + 6) % 7));
};

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "9:30 AM" */
export const formatTime = (d: Date | string) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(d));

/** "Wed, Dec 16" */
export const formatDay = (d: Date | string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(d));

/** "Dec 14 – 20, 2026" */
export const formatWeekRange = (start: Date) => {
  const end = addDays(start, 6);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).formatRange(start, end);
};

/** "9:30 – 10:30 AM", "Due 5:00 PM", "All day" — the time part of an occurrence. */
export function describeTime(event: Pick<ScheduleEvent, "startsAt" | "endsAt" | "allDay" | "type">) {
  if (event.allDay) return "All day";
  if (event.type === "deadline") return `Due ${formatTime(event.startsAt)}`;
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).formatRange(
    new Date(event.startsAt),
    new Date(event.endsAt),
  );
}

/** Hours (fractional) an occurrence blocks; deadlines and all-day items block none. */
export const blockedHours = (event: ScheduleEvent) =>
  event.allDay || event.type === "deadline"
    ? 0
    : (new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime()) / 3_600_000;
