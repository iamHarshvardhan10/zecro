"use client";

import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { shortDate } from "@/lib/dates";
import type { AttendanceRecord } from "@/types/attendance";

import { formatDuration, formatTime } from "./attendanceFormat";

type AttendanceHistoryProps = {
  records: AttendanceRecord[];
  today: string;
  timeZone: string;
};

/** The member's own check-ins and check-outs for a month, newest first. */
export function AttendanceHistory({ records, today, timeZone }: AttendanceHistoryProps) {
  if (!records.length) {
    return <p className="py-8 text-center text-sm text-ink-subtle">No check-ins this month.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-ink-muted">
            <th className="py-2 pr-3 font-medium">Day</th>
            <th className="px-3 py-2 font-medium">Check-in</th>
            <th className="px-3 py-2 font-medium">Check-out</th>
            <th className="px-3 py-2 text-right font-medium">Worked</th>
            <th className="hidden py-2 pl-3 font-medium md:table-cell">Network</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {records.map((r) => (
            <tr key={r.id}>
              <td className="py-3 pr-3 font-medium text-ink">{shortDate(r.date)}</td>
              <td className="px-3 py-3 tabular-nums">{formatTime(r.checkInAt, timeZone)}</td>
              <td className="px-3 py-3 tabular-nums">
                {r.checkOutAt ? (
                  formatTime(r.checkOutAt, timeZone)
                ) : r.date === today ? (
                  <span className="text-ink-subtle">Still in</span>
                ) : (
                  <StatusPill label="No check-out" tone="warning" />
                )}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{formatDuration(r.workedMinutes)}</td>
              <td className="hidden py-3 pl-3 text-xs text-ink-subtle md:table-cell">
                {r.checkInNetwork ?? r.checkInIp}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
