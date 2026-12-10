import Link from "next/link";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { buttonVariants } from "@/components/ui/button";
import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { formatHour } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalendarEvent } from "@/types/dashboard";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function UpcomingEvents({ events }: { events: CalendarEvent[] }) {
  const upcoming = [...events]
    .sort((a, b) => a.day - b.day || a.start - b.start)
    .slice(0, 5);

  return (
    <SectionCard
      title="This week"
      description="Meetings, calls and deadlines"
      action={
        <Link href="/dashboard/scheduling" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          View calendar
        </Link>
      }
    >
      <ul className="space-y-2">
        {upcoming.map((event) => (
          <li
            key={event.id}
            className={cn(
              "flex items-center gap-3 rounded-lg border-l-4 px-3 py-2",
              EVENT_TYPE_STYLES[event.type].className,
            )}
          >
            <div className="w-10 shrink-0 text-xs text-ink-muted">
              <p className="font-medium text-ink">{WEEKDAYS[event.day]}</p>
              <p>{formatHour(event.start)}</p>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm text-ink">{event.title}</p>
              <p className="truncate text-xs text-ink-muted">
                {EVENT_TYPE_STYLES[event.type].label} · {event.attendees.join(", ")}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
