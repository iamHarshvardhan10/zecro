import type { TeamAttendanceStatus } from "@/types/attendance";
import type { StatusTone } from "@/types";

/** "9:42 AM" in the office time zone. */
export const formatTime = (iso: string | null, timeZone: string) =>
  iso ? new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso)) : "—";

/** 125 → "2h 05m" */
export const formatDuration = (minutes: number | null) => {
  if (minutes == null) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
};

export const minutesSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));

export const TEAM_STATUS_META: Record<TeamAttendanceStatus, { label: string; tone: StatusTone }> = {
  checked_in: { label: "In office", tone: "success" },
  checked_out: { label: "Checked out", tone: "blue" },
  on_leave: { label: "On leave", tone: "info" },
  holiday: { label: "Holiday", tone: "info" },
  absent: { label: "Not checked in", tone: "neutral" },
};

/** "December 2026" for "2026-12". */
export const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export const shiftMonth = (month: string, by: number) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};
