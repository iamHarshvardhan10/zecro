"use client";

import { CalendarOff, Fingerprint, ListChecks, Loader2, PhoneCall, Receipt, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ACCENT_STYLES } from "@/constants/accents";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Accent } from "@/types";
import type { OverviewMe } from "@/types/overview";

import { LEAVE_TYPE_LABEL, clockTime, inr, plural, workedLabel } from "./overviewUtils";

type TileProps = {
  label: string;
  icon: LucideIcon;
  accent: Accent;
  value: ReactNode;
  hint?: ReactNode;
  href: string;
  children?: ReactNode;
};

function Tile({ label, icon: Icon, accent, value, hint, href, children }: TileProps) {
  return (
    <Card className="gap-3 rounded-2xl p-5 ring-border">
      <div className="flex items-center justify-between">
        <Link href={href} className="text-sm text-ink-muted hover:text-ink">
          {label}
        </Link>
        <span className={cn("grid size-8 place-items-center rounded-lg", ACCENT_STYLES[accent].soft, ACCENT_STYLES[accent].text)}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div className="space-y-1">
        <p className="text-2xl font-medium tracking-tight text-ink">{value}</p>
        {hint && <p className="text-xs text-ink-subtle">{hint}</p>}
      </div>
      {children}
    </Card>
  );
}

type Attendance = NonNullable<OverviewMe["attendance"]>;

/** Check in / out right from the overview (only works on the office network, like the Attendance page). */
function AttendanceTile({ initial }: { initial: Attendance }) {
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const punch = async (action: "in" | "out") => {
    setPending(true);
    setError(null);
    try {
      const record = action === "in" ? await api.checkIn() : await api.checkOut();
      setState((s) => ({ ...s, checkInAt: record.checkInAt, checkOutAt: record.checkOutAt }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't record that");
    } finally {
      setPending(false);
    }
  };

  const onFullDayLeave = state.leaveToday?.duration === "full_day";
  let value: ReactNode = "Not checked in";
  let hint: ReactNode = "Check in from the office network";
  let action: "in" | "out" | null = "in";

  if (!state.configured) {
    value = "Not set up";
    hint = "An admin needs to add the office network";
    action = null;
  } else if (state.checkInAt && state.checkOutAt) {
    value = workedLabel(state.checkInAt, state.checkOutAt);
    hint = `${clockTime(state.checkInAt)} – ${clockTime(state.checkOutAt)}`;
    action = null;
  } else if (state.checkInAt) {
    value = `In at ${clockTime(state.checkInAt)}`;
    hint = "Remember to check out before you leave";
    action = "out";
  } else if (state.holidayToday) {
    value = "Holiday";
    hint = `${state.holidayToday} · no need to check in`;
    action = null;
  } else if (onFullDayLeave) {
    value = "On leave";
    hint = `${LEAVE_TYPE_LABEL[state.leaveToday!.type]} leave today`;
    action = null;
  } else if (state.leaveToday) {
    hint = `Half-day ${LEAVE_TYPE_LABEL[state.leaveToday.type].toLowerCase()} leave today`;
  }

  return (
    <Tile label="Attendance" icon={Fingerprint} accent="purple" value={value} hint={hint} href="/dashboard/attendance">
      {action && (
        <Button size="sm" className="w-fit rounded-full" variant={action === "in" ? "default" : "outline"} disabled={pending} onClick={() => punch(action)}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {action === "in" ? "Check in" : "Check out"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </Tile>
  );
}

export function TodayStrip({ me }: { me: OverviewMe }) {
  const { tasks, leave, followUps, latestPayslip } = me;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {me.attendance && <AttendanceTile initial={me.attendance} />}

      {tasks && (
        <Tile
          label="My tasks today"
          icon={ListChecks}
          accent="blue"
          href="/dashboard/tasks"
          value={tasks.open ? `${tasks.open} open` : "All clear"}
          hint={
            [
              tasks.doneToday ? `${tasks.doneToday} done today` : null,
              tasks.inProgress ? `${tasks.inProgress} in progress` : null,
              tasks.carriedOver ? `${tasks.carriedOver} carried over` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Nothing planned yet"
          }
        />
      )}

      {leave && (
        <Tile
          label="Leave balance"
          icon={CalendarOff}
          accent="lime"
          href="/dashboard/leaves"
          value={leave.balance.isSet ? `${leave.balance.available} days` : "Not set"}
          hint={
            !leave.balance.isSet
              ? `HR hasn't set your ${leave.balance.year} allowance yet`
              : `${leave.balance.approved} of ${leave.balance.total} used` +
                (leave.balance.pending ? ` · ${leave.balance.pending} pending` : "")
          }
        />
      )}

      {/* Sales people see their follow-ups here; everyone else their latest salary slip. */}
      {followUps ? (
        <Tile
          label="My follow-ups"
          icon={PhoneCall}
          accent="purple"
          href="/dashboard/crm"
          value={followUps.dueToday ? `${followUps.dueToday} due` : followUps.total ? "None due" : "All clear"}
          hint={
            (followUps.overdue ? `${followUps.overdue} overdue · ` : "") + `${plural(followUps.total, "follow-up")} open`
          }
        />
      ) : (
        <Tile
          label="Latest salary slip"
          icon={Receipt}
          accent="blue"
          href="/dashboard/payroll"
          value={latestPayslip ? inr(latestPayslip.netPay) : "—"}
          hint={latestPayslip ? `${latestPayslip.label} · net pay` : "No salary slips sent to you yet"}
        />
      )}
    </div>
  );
}
