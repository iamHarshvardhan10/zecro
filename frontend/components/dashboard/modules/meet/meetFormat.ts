import type { StatusTone } from "@/types";
import type { MeetingSummary } from "@/types/meet";

/** "1 h 05 min", "42 min", "under a minute". */
export function duration(seconds: number | null | undefined) {
  if (!seconds) return "—";
  if (seconds < 60) return "under a minute";
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}

export function statusOf(m: Pick<MeetingSummary, "status" | "missed">): { label: string; tone: StatusTone } {
  if (m.status === "live") return { label: "Live now", tone: "danger" };
  if (m.status === "cancelled") return { label: "Cancelled", tone: "neutral" };
  if (m.status === "ended") return { label: "Held", tone: "success" };
  if (m.missed) return { label: "Not held", tone: "warning" };
  return { label: "Scheduled", tone: "info" };
}

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
export const day = (iso: string) => dayFmt.format(new Date(iso));
export const time = (iso: string) => timeFmt.format(new Date(iso));
export const when = (m: Pick<MeetingSummary, "scheduledStart" | "scheduledEnd" | "startedAt">) =>
  m.scheduledStart
    ? `${day(m.scheduledStart)}, ${time(m.scheduledStart)}${m.scheduledEnd ? ` – ${time(m.scheduledEnd)}` : ""}`
    : m.startedAt
      ? `${day(m.startedAt)}, ${time(m.startedAt)}`
      : "No set time";

/** "00:03:12" from the start of the meeting. */
export const stamp = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const fileSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
