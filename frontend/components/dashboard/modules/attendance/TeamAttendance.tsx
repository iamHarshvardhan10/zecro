"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { longDate, shiftDate } from "@/lib/dates";
import type { TeamAttendanceDay, TeamAttendanceStatus } from "@/types/attendance";

import { TEAM_STATUS_META, formatDuration, formatTime, minutesSince } from "./attendanceFormat";

type Filter = TeamAttendanceStatus | "all";

/** Everyone's attendance on a day (attendance.view). */
export function TeamAttendance({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<TeamAttendanceDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.teamAttendance(date).then(
      (d) => !cancelled && (setDay(d), setError(null)),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load attendance"),
    );
    return () => {
      cancelled = true;
    };
  }, [date]);

  const changeDate = (next: string) => {
    if (!next || next > today) return;
    setDay(null);
    setDate(next);
    // The Holiday filter exists only on holidays.
    if (filter === "holiday") setFilter("all");
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (day?.members ?? []).filter(
      (row) =>
        (filter === "all" || row.status === filter) &&
        (!q || row.member.name.toLowerCase().includes(q) || row.member.department?.toLowerCase().includes(q)),
    );
  }, [day, filter, query]);

  const s = day?.summary;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Previous day" onClick={() => changeDate(shiftDate(date, -1))}>
            <ChevronLeft />
          </Button>
          <Input
            type="date"
            aria-label="Day"
            value={date}
            max={today}
            onChange={(e) => changeDate(e.target.value)}
            className="h-8 w-40 text-sm"
          />
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next day"
            disabled={date >= today}
            onClick={() => changeDate(shiftDate(date, 1))}
          >
            <ChevronRight />
          </Button>
          {date !== today && (
            <Button variant="ghost" size="sm" onClick={() => changeDate(today)}>
              Today
            </Button>
          )}
        </div>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
          <Input
            aria-label="Search members"
            placeholder="Search members"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <p className="text-sm text-ink-muted">{longDate(date)}</p>

      <FilterTabs<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "Everyone", count: s?.total },
          { value: "checked_in", label: TEAM_STATUS_META.checked_in.label, count: s?.checkedIn },
          { value: "checked_out", label: TEAM_STATUS_META.checked_out.label, count: s?.checkedOut },
          { value: "absent", label: TEAM_STATUS_META.absent.label, count: s?.absent },
          { value: "on_leave", label: TEAM_STATUS_META.on_leave.label, count: s?.onLeave },
          ...(day?.holiday ? [{ value: "holiday" as const, label: TEAM_STATUS_META.holiday.label, count: s?.holiday }] : []),
        ]}
      />

      {day?.holiday && (
        <p className="rounded-xl bg-brand-purple-soft px-4 py-3 text-sm text-ink">Holiday: {day.holiday}. Nobody is expected in.</p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      {!day ? (
        !error && <Skeleton className="h-40 w-full" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-ink-muted">
                <th className="py-2 pr-3 font-medium">Member</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Check-in</th>
                <th className="px-3 py-2 font-medium">Check-out</th>
                <th className="px-3 py-2 text-right font-medium">Worked</th>
                <th className="hidden py-2 pl-3 font-medium lg:table-cell">Network / IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map(({ member, status, record, leave }) => (
                <tr key={member.id}>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar name={member.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{member.name}</p>
                        <p className="truncate text-xs text-ink-subtle">{member.designation ?? member.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusPill {...TEAM_STATUS_META[status]} />
                    {leave?.duration === "half_day" && <span className="ml-1.5 text-xs text-ink-subtle">half day off</span>}
                  </td>
                  <td className="px-3 py-3 tabular-nums">{formatTime(record?.checkInAt ?? null, day.timeZone)}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {record && !record.checkOutAt && day.date !== day.today ? (
                      <StatusPill label="No check-out" tone="warning" />
                    ) : (
                      formatTime(record?.checkOutAt ?? null, day.timeZone)
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {record
                      ? formatDuration(
                          record.workedMinutes ?? (day.date === day.today ? minutesSince(record.checkInAt) : null),
                        )
                      : "—"}
                  </td>
                  <td className="hidden py-3 pl-3 text-xs text-ink-subtle lg:table-cell">
                    {record ? `${record.checkInNetwork ?? "—"} · ${record.checkInIp}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <p className="py-8 text-center text-sm text-ink-subtle">No members here.</p>}
        </div>
      )}
    </div>
  );
}
