import { CalendarCheck, Mail, MessageSquareText, Phone, Users, type LucideIcon } from "lucide-react";

import type { StatusTone } from "@/types";
import type { ActivityType, ClientStatus, DealStage } from "@/types/crm";

export const STAGES: { value: DealStage; label: string; tone: StatusTone; probability: number }[] = [
  { value: "new", label: "New", tone: "neutral", probability: 10 },
  { value: "qualified", label: "Qualified", tone: "info", probability: 25 },
  { value: "proposal", label: "Proposal sent", tone: "blue", probability: 50 },
  { value: "negotiation", label: "Negotiation", tone: "warning", probability: 75 },
  { value: "won", label: "Won", tone: "success", probability: 100 },
  { value: "lost", label: "Lost", tone: "danger", probability: 0 },
];
export const STAGE_META = Object.fromEntries(STAGES.map((s) => [s.value, s])) as Record<DealStage, (typeof STAGES)[number]>;
export const OPEN_STAGES: DealStage[] = ["new", "qualified", "proposal", "negotiation"];

export const CLIENT_STATUS: Record<ClientStatus, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
  churned: { label: "Churned", tone: "danger" },
};
export const CLIENT_STATUSES = (Object.keys(CLIENT_STATUS) as ClientStatus[]).map((value) => ({ value, label: CLIENT_STATUS[value].label }));

export const ACTIVITY_TYPES: { value: ActivityType; label: string; icon: LucideIcon }[] = [
  { value: "call", label: "Call", icon: Phone },
  { value: "meeting", label: "Meeting", icon: Users },
  { value: "email", label: "Email", icon: Mail },
  { value: "note", label: "Note", icon: MessageSquareText },
  { value: "task", label: "To-do", icon: CalendarCheck },
];
export const ACTIVITY_META = Object.fromEntries(ACTIVITY_TYPES.map((a) => [a.value, a])) as Record<ActivityType, (typeof ACTIVITY_TYPES)[number]>;

export const SOURCES = ["Referral", "Website", "LinkedIn", "Cold outreach", "Event", "Existing client", "Partner", "Other"];

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
export const inr = (n: number) => rupees.format(n);
/** ₹2.5L, ₹1.2Cr */
export const inrShort = (n: number) => (Math.abs(n) >= 100000 ? compact.format(n) : rupees.format(n));

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "—");
export const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** "Today 3:00 pm", "Tomorrow", "In 4 days", "2 days overdue" */
export function dueLabel(iso: string) {
  const due = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(due) - start(new Date())) / 86400000);
  const time = due.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  if (days === -1) return "Yesterday";
  return days < 0 ? `${-days} days overdue` : `In ${days} days`;
}

/** A datetime-local input value ("2026-12-24T10:00") → ISO with the browser's offset. */
export const localToIso = (v: string) => (v ? new Date(v).toISOString() : null);
/** Tomorrow at 10:00, for a new follow-up. */
export const tomorrowAt10 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T10:00`;
};
