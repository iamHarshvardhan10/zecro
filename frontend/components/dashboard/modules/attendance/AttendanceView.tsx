"use client";

import { AlarmClockOff, CalendarCheck, ChevronLeft, ChevronRight, Timer } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { MyAttendance } from "@/types/attendance";

import { AttendanceHistory } from "./AttendanceHistory";
import { OfficeNetworks } from "./OfficeNetworks";
import { TeamAttendance } from "./TeamAttendance";
import { TodayCard } from "./TodayCard";
import { formatDuration, formatTime, monthLabel, shiftMonth } from "./attendanceFormat";

type Tab = "mine" | "team" | "networks";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export function AttendanceView() {
  const [tab, setTab] = useState<Tab>("mine");
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [data, setData] = useState<MyAttendance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () => api.myAttendance(month).then((d) => (setData(d), setError(null)), (err) => setError(errorMessage(err))),
    [month],
  );

  useEffect(() => {
    let cancelled = false;
    api.myAttendance(month).then(
      (d) => !cancelled && (setData(d), setError(null)),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [month]);

  const punch = async (kind: "in" | "out") => {
    setError(null);
    setNotice(null);
    try {
      const record = kind === "in" ? await api.checkIn() : await api.checkOut();
      const tz = data?.timeZone ?? "UTC";
      setNotice(
        kind === "in"
          ? `Checked in at ${formatTime(record.checkInAt, tz)}. Have a good day!`
          : `Checked out at ${formatTime(record.checkOutAt, tz)}. You worked ${formatDuration(record.workedMinutes)} today.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    }
    // Refresh either way: the network or today's record may have changed.
    await load();
  };

  const currentMonth = data?.today.slice(0, 7);
  const shownMonth = data?.month;

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Check in when you arrive and check out when you leave, once a day, from the office Wi-Fi."
      />

      {data && (data.canView || data.canManage) && (
        <FilterTabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "mine", label: "My attendance" },
            ...(data.canView ? [{ value: "team" as const, label: "Team" }] : []),
            ...(data.canManage ? [{ value: "networks" as const, label: "Office network" }] : []),
          ]}
        />
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      {!data ? (
        !error && (
          <div className="grid gap-4">
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        )
      ) : tab === "team" && data.canView ? (
        <SectionCard title="Team attendance" description="Who checked in from the office, and when">
          <TeamAttendance today={data.today} />
        </SectionCard>
      ) : tab === "networks" && data.canManage ? (
        <OfficeNetworks onChanged={load} />
      ) : (
        <>
          <TodayCard data={data} onPunch={punch} />

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={`Days present in ${monthLabel(data.month).split(" ")[0]}`}
              value={String(data.summary.daysPresent)}
              hint="days checked in"
              icon={CalendarCheck}
              accent="purple"
            />
            <StatCard
              label="Time worked"
              value={formatDuration(data.summary.workedMinutes)}
              hint="from check-in to check-out"
              icon={Timer}
              accent="blue"
            />
            <StatCard
              label="Missed check-outs"
              value={String(data.summary.missingCheckOuts)}
              hint="days without a check-out"
              icon={AlarmClockOff}
              accent="lime"
            />
          </div>

          <SectionCard
            title="My attendance"
            description={shownMonth ? monthLabel(shownMonth) : undefined}
            action={
              shownMonth && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Previous month"
                    onClick={() => setMonth(shiftMonth(shownMonth, -1))}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Next month"
                    disabled={!currentMonth || shownMonth >= currentMonth}
                    onClick={() => setMonth(shiftMonth(shownMonth, 1))}
                  >
                    <ChevronRight />
                  </Button>
                </div>
              )
            }
          >
            <AttendanceHistory records={data.records} today={data.today} timeZone={data.timeZone} />
          </SectionCard>
        </>
      )}
    </>
  );
}
