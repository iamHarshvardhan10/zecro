"use client";

import { CheckCircle2, Flag, MapPin, Repeat, Video } from "lucide-react";
import { useEffect, useState } from "react";

import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { ScheduleEvent } from "@/types/schedule";

import { addDays, describeTime, sameDay } from "./scheduleOptions";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR_HEIGHT = 52; // px per hour row
const DEFAULT_FIRST_HOUR = 8;
const DEFAULT_LAST_HOUR = 20;
const DEADLINE_HEIGHT = 22;

type WeekCalendarProps = {
  /** Local midnight of the Monday shown in the first column. */
  weekStart: Date;
  events: ScheduleEvent[];
  onSelect: (event: ScheduleEvent) => void;
  /** Clicking an empty hour adds an event there. */
  onCreateAt: (start: Date) => void;
};

/** The part of an occurrence that falls on one day, with its lane for side-by-side overlaps. */
type Segment = { event: ScheduleEvent; start: Date; end: Date; lane: number; lanes: number };

const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60;

/** Splits timed events into per-day segments and lays overlapping ones out in lanes. */
function layoutDay(events: ScheduleEvent[], dayStart: Date): Segment[] {
  const dayEnd = addDays(dayStart, 1);
  const segments = events
    .map((event) => {
      const s = new Date(event.startsAt);
      const e = event.type === "deadline" ? s : new Date(event.endsAt);
      const inDay = event.type === "deadline" ? s >= dayStart && s < dayEnd : s < dayEnd && e > dayStart;
      if (!inDay) return null;
      return { event, start: s < dayStart ? dayStart : s, end: e > dayEnd ? dayEnd : e, lane: 0, lanes: 1 };
    })
    .filter((s): s is Segment => s !== null)
    .sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());

  // A deadline takes a short slot on screen, so treat it as that long when checking overlaps.
  const visualEnd = (s: Segment) =>
    s.event.type === "deadline" ? s.start.getTime() + (DEADLINE_HEIGHT / HOUR_HEIGHT) * 3_600_000 : s.end.getTime();

  let cluster: Segment[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;
  const closeCluster = () => {
    for (const s of cluster) s.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const seg of segments) {
    if (cluster.length && seg.start.getTime() >= clusterEnd) closeCluster();
    let lane = laneEnds.findIndex((end) => end <= seg.start.getTime());
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = visualEnd(seg);
    seg.lane = lane;
    cluster.push(seg);
    clusterEnd = Math.max(clusterEnd, visualEnd(seg));
  }
  closeCluster();
  return segments;
}

/** Re-renders every minute so the "now" line moves. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function WeekCalendar({ weekStart, events, onSelect, onCreateAt }: WeekCalendarProps) {
  const now = useNow();
  const days = DAY_NAMES.map((_, i) => addDays(weekStart, i));
  const allDay = events.filter((e) => e.allDay);
  const timed = events.filter((e) => !e.allDay);

  // Show 08:00–20:00, stretched only when an event this week falls outside it.
  let firstHour = DEFAULT_FIRST_HOUR;
  let lastHour = DEFAULT_LAST_HOUR;
  for (const e of timed) {
    const s = new Date(e.startsAt);
    const end = new Date(e.endsAt);
    if (sameDay(s, end) || e.type === "deadline") {
      firstHour = Math.min(firstHour, Math.floor(hourOf(s)));
      lastHour = Math.max(lastHour, Math.min(24, Math.ceil(hourOf(e.type === "deadline" ? s : end) + (e.type === "deadline" ? 0.5 : 0))));
    } else {
      firstHour = 0;
      lastHour = 24;
    }
  }
  const hours = Array.from({ length: lastHour - firstHour }, (_, i) => firstHour + i);
  const top = (d: Date, dayStart: Date) =>
    ((d.getTime() - dayStart.getTime()) / 3_600_000 - firstHour) * HOUR_HEIGHT;

  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <div className="grid min-w-[860px] grid-cols-[56px_repeat(7,1fr)]">
        {/* Header row */}
        <div className="border-b border-border bg-surface/70" />
        {days.map((day, i) => {
          const isToday = sameDay(day, now);
          return (
            <div key={i} className="border-b border-l border-border bg-surface/70 px-3 py-2 text-sm">
              <span className="text-ink-muted">{DAY_NAMES[i]}</span>{" "}
              <span
                className={cn(
                  "inline-grid min-w-6 place-items-center rounded-full font-medium text-ink",
                  isToday && "bg-primary px-1.5 text-primary-foreground",
                )}
              >
                {day.getDate()}
              </span>
            </div>
          );
        })}

        {/* All-day row */}
        {allDay.length > 0 && (
          <>
            <div className="border-b border-border py-1.5 pr-2 text-right text-[11px] text-ink-subtle">All day</div>
            {days.map((day, i) => {
              const next = addDays(day, 1);
              const items = allDay.filter((e) => new Date(e.startsAt) < next && new Date(e.endsAt) > day);
              return (
                <div key={i} className="space-y-1 border-b border-l border-border p-1">
                  {items.map((event) => (
                    <button
                      key={event.occurrenceId}
                      type="button"
                      onClick={() => onSelect(event)}
                      className={cn(
                        "block w-full truncate rounded-md border-l-4 px-2 py-0.5 text-left text-xs text-ink",
                        EVENT_TYPE_STYLES[event.type].className,
                        event.completedAt && "line-through opacity-60",
                      )}
                    >
                      {event.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </>
        )}

        {/* Hour labels */}
        <div>
          {hours.map((hour) => (
            <div key={hour} style={{ height: HOUR_HEIGHT }} className="pr-2 text-right text-[11px] text-ink-subtle">
              {String(hour).padStart(2, "0")}:00
            </div>
          ))}
        </div>

        {/* Day columns */}
        {days.map((day, dayIndex) => {
          const isToday = sameDay(day, now);
          return (
            <div key={dayIndex} className={cn("relative border-l border-border", isToday && "bg-brand-purple-soft/30")}>
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  aria-label={`Add event on ${DAY_NAMES[dayIndex]} ${day.getDate()} at ${hour}:00`}
                  onClick={() => {
                    const start = new Date(day);
                    start.setHours(hour, 0, 0, 0);
                    onCreateAt(start);
                  }}
                  style={{ height: HOUR_HEIGHT }}
                  className="block w-full border-b border-border/60 transition-colors hover:bg-surface/60"
                />
              ))}

              {layoutDay(timed, day).map(({ event, start, end, lane, lanes }) => {
                const isDeadline = event.type === "deadline";
                const height = isDeadline
                  ? DEADLINE_HEIGHT
                  : Math.max(((end.getTime() - start.getTime()) / 3_600_000) * HOUR_HEIGHT - 4, 22);
                const short = height < 40;
                return (
                  <button
                    key={event.occurrenceId}
                    type="button"
                    onClick={() => onSelect(event)}
                    title={`${event.title} · ${describeTime(event)}`}
                    style={{
                      top: top(start, day) + 2,
                      height,
                      left: `calc(${(lane / lanes) * 100}% + 4px)`,
                      width: `calc(${100 / lanes}% - 8px)`,
                    }}
                    className={cn(
                      "absolute overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-xs shadow-xs transition-shadow hover:shadow-md",
                      EVENT_TYPE_STYLES[event.type].className,
                      isDeadline && "flex items-center gap-1 py-0",
                      event.completedAt && "opacity-60",
                      event.isOverdue && "ring-2 ring-red-400",
                    )}
                  >
                    {isDeadline ? (
                      <>
                        {event.completedAt ? (
                          <CheckCircle2 className="size-3 shrink-0 text-emerald-600" aria-hidden />
                        ) : (
                          <Flag className="size-3 shrink-0 text-brand-pink" aria-hidden />
                        )}
                        <span className={cn("truncate font-medium text-ink", event.completedAt && "line-through")}>
                          {event.title}
                        </span>
                      </>
                    ) : (
                      <>
                        <p className={cn("flex items-center gap-1 truncate font-medium text-ink", event.completedAt && "line-through")}>
                          {event.recurrence !== "none" && <Repeat className="size-3 shrink-0" aria-label="Repeats" />}
                          {event.meetingUrl && <Video className="size-3 shrink-0" aria-label="Has a meeting link" />}
                          <span className="truncate">{event.title}</span>
                        </p>
                        <p className={cn("truncate text-ink-muted", short && "sr-only")}>{describeTime(event)}</p>
                        {event.location && height >= 60 && (
                          <p className="flex items-center gap-1 truncate text-ink-muted">
                            <MapPin className="size-3" aria-hidden /> {event.location}
                          </p>
                        )}
                      </>
                    )}
                  </button>
                );
              })}

              {/* Now line */}
              {isToday && hourOf(now) >= firstHour && hourOf(now) < lastHour && (
                <div
                  aria-hidden
                  style={{ top: top(now, day) }}
                  className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-red-500 before:absolute before:-top-1 before:-left-1 before:size-2.5 before:rounded-full before:bg-red-500"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
