import { CalendarClock, Clock, Flag, Video } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { WeekCalendar } from "@/components/dashboard/modules/scheduling/WeekCalendar";
import { CALENDAR_EVENTS } from "@/data/mock/work";

export const metadata: Metadata = { title: "Scheduling" };

/** Monday of the week the mock events belong to. */
const WEEK_START = "2026-11-30";

export default function SchedulingPage() {
  const hoursBooked = CALENDAR_EVENTS.reduce((sum, event) => sum + event.duration, 0);
  const clientCalls = CALENDAR_EVENTS.filter((event) => event.type === "call").length;
  const deadlines = CALENDAR_EVENTS.filter((event) => event.type === "deadline").length;

  return (
    <>
      <PageHeader
        title="Scheduling"
        description="Meetings, client calls, site visits and deadlines for the week."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Events this week" value={String(CALENDAR_EVENTS.length)} icon={CalendarClock} accent="purple" />
        <StatCard label="Hours booked" value={`${hoursBooked}h`} icon={Clock} accent="blue" />
        <StatCard label="Client calls" value={String(clientCalls)} icon={Video} accent="lime" />
        <StatCard label="Deadlines" value={String(deadlines)} icon={Flag} accent="purple" />
      </div>

      <WeekCalendar events={CALENDAR_EVENTS} weekStart={WEEK_START} />
    </>
  );
}
