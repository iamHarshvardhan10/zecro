"use client";

import { AlertTriangle, CalendarPlus, Video } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { describeTime, formatDay, sameDay } from "@/components/dashboard/modules/scheduling/scheduleOptions";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ScheduleUpcoming } from "@/types/schedule";

/** The signed-in member's next few events from their own schedule, plus anything overdue. */
export function UpcomingEvents() {
  const [data, setData] = useState<ScheduleUpcoming | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.scheduleUpcoming(5, 14).then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load your schedule"),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const today = new Date();

  return (
    <SectionCard
      title="Coming up"
      description="Your schedule for the next two weeks"
      action={
        <Link href="/dashboard/scheduling" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          View calendar
        </Link>
      }
    >
      {error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : !data ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {data.overdue.length > 0 && (
            <Link
              href="/dashboard/scheduling"
              className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 ring-1 ring-red-200"
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              {data.overdue.length} overdue {data.overdue.length === 1 ? "item" : "items"} not marked done
            </Link>
          )}

          {data.upcoming.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <p className="text-sm text-ink-muted">Nothing scheduled in the next two weeks.</p>
              <Link href="/dashboard/scheduling" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <CalendarPlus /> Plan something
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {data.upcoming.map((event) => {
                const start = new Date(event.startsAt);
                return (
                  <li
                    key={event.occurrenceId}
                    className={cn("flex items-center gap-3 rounded-lg border-l-4 px-3 py-2", EVENT_TYPE_STYLES[event.type].className)}
                  >
                    <div className="w-16 shrink-0 text-xs text-ink-muted">
                      <p className="font-medium text-ink">{sameDay(start, today) ? "Today" : formatDay(start).split(",")[0]}</p>
                      <p className="truncate">{sameDay(start, today) ? "" : formatDay(start).split(", ")[1]}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink">{event.title}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {EVENT_TYPE_STYLES[event.type].label} · {describeTime(event)}
                      </p>
                    </div>
                    {event.meetingUrl && (
                      <a
                        href={event.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Join ${event.title}`}
                        className="shrink-0 rounded-full bg-white p-1.5 text-ink shadow-xs hover:shadow"
                      >
                        <Video className="size-3.5" aria-hidden />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </SectionCard>
  );
}
