"use client";

import { CheckCircle2, Loader2, LogIn, LogOut, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { longDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { MyAttendance } from "@/types/attendance";

import { formatDuration, formatTime, minutesSince } from "./attendanceFormat";

type TodayCardProps = {
  data: MyAttendance;
  /** Runs the check-in or check-out; may throw (message shown by the parent). */
  onPunch: (kind: "in" | "out") => Promise<void>;
};

/** Today's check-in / check-out, allowed only from an office network. */
export function TodayCard({ data, onPunch }: TodayCardProps) {
  const { network, todayRecord: record, leaveToday, holidayToday, timeZone } = data;
  const [pending, setPending] = useState<"in" | "out" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Tick the "time in office" counter while checked in.
  const ticking = !!record && !record.checkOutAt;
  useEffect(() => {
    if (!ticking) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [ticking]);

  const punch = async (kind: "in" | "out") => {
    setPending(kind);
    try {
      await onPunch(kind);
    } finally {
      setPending(null);
    }
  };

  const onFullDayLeave = leaveToday?.duration === "full_day";
  const done = !!record?.checkOutAt;
  const next: "in" | "out" | null = done ? null : record ? "out" : onFullDayLeave ? null : "in";

  return (
    <SectionCard title="Today" description={`${longDate(data.today)} · ${timeZone}`}>
      <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="grid gap-3">
          <NetworkBanner data={data} />

          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-surface px-3 py-2.5">
              <dt className="text-xs text-ink-subtle">Checked in</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">{formatTime(record?.checkInAt ?? null, timeZone)}</dd>
            </div>
            <div className="rounded-xl bg-surface px-3 py-2.5">
              <dt className="text-xs text-ink-subtle">Checked out</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">{formatTime(record?.checkOutAt ?? null, timeZone)}</dd>
            </div>
            <div className="rounded-xl bg-surface px-3 py-2.5">
              <dt className="text-xs text-ink-subtle">{ticking ? "In office for" : "Worked"}</dt>
              <dd className="mt-0.5 font-medium text-ink tabular-nums">
                {record
                  ? formatDuration(record.workedMinutes ?? minutesSince(record.checkInAt, now))
                  : "—"}
              </dd>
            </div>
          </dl>

          {holidayToday && (
            <p className="text-sm text-ink-muted">
              Today is a holiday ({holidayToday}). {record ? "" : "You don’t need to check in."}
            </p>
          )}
          {onFullDayLeave && !record && !holidayToday && (
            <p className="text-sm text-ink-muted">You’re on approved leave today, so there’s nothing to check in.</p>
          )}
          {leaveToday?.duration === "half_day" && (
            <p className="text-sm text-ink-muted">
              You have a half day off today ({leaveToday.halfDayPeriod === "first_half" ? "first half" : "second half"}).
            </p>
          )}
        </div>

        <div className="flex flex-col items-stretch gap-2 lg:w-48">
          {done ? (
            <p className="flex items-center justify-center gap-2 rounded-xl bg-brand-lime-soft px-4 py-3 text-sm font-medium text-[#55700a]">
              <CheckCircle2 className="size-4" aria-hidden /> Done for today
            </p>
          ) : next ? (
            <Button
              size="lg"
              className="h-12 rounded-full text-base"
              variant={next === "out" ? "outline" : "default"}
              disabled={!network.allowed || pending !== null}
              onClick={() => punch(next)}
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : next === "in" ? <LogIn aria-hidden /> : <LogOut aria-hidden />}
              {next === "in" ? "Check in" : "Check out"}
            </Button>
          ) : null}
          {next && !network.allowed && (
            <p className="text-center text-xs text-ink-subtle">Connect to the office Wi-Fi to {next === "in" ? "check in" : "check out"}.</p>
          )}
          {next && <p className="text-center text-xs text-ink-subtle">You can check {next === "in" ? "in" : "out"} once a day.</p>}
        </div>
      </div>
    </SectionCard>
  );
}

function NetworkBanner({ data }: { data: MyAttendance }) {
  const { network, canManage } = data;
  const allowed = network.allowed;

  const message = network.notice
    ? network.notice
    : !network.configured
      ? canManage
        ? "No office network is set up yet. Add your office IP under the Office network tab so members can check in."
        : "Your organization hasn’t set up its office network yet. Ask an admin to add it."
      : allowed
        ? `You’re on the office network${network.networkLabel ? ` (${network.networkLabel})` : ""}.`
        : "You’re not on the office network. Check-in and check-out work only from the office Wi-Fi.";

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ring-1",
        allowed ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200",
      )}
    >
      {allowed ? <Wifi className="mt-0.5 size-4 shrink-0" aria-hidden /> : <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div>
        <p>{message}</p>
        {network.ip && <p className="mt-0.5 text-xs opacity-75">Your IP address: {network.ip}</p>}
      </div>
    </div>
  );
}
