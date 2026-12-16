"use client";

import { Bell, CheckCircle2, Circle, MapPin, Repeat, Video } from "lucide-react";

import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { ScheduleEvent } from "@/types/schedule";

import { describeReminder, describeTime, formatDay, sameDay } from "./scheduleOptions";

type AgendaListProps = {
  events: ScheduleEvent[];
  onSelect: (event: ScheduleEvent) => void;
  onToggleDone?: (event: ScheduleEvent) => void;
  /** Group under day headings (default) or show the day on each row. */
  grouped?: boolean;
  emptyText?: string;
};

export function AgendaList({ events, onSelect, onToggleDone, grouped = true, emptyText = "Nothing scheduled." }: AgendaListProps) {
  if (!events.length) return <p className="py-6 text-center text-sm text-ink-muted">{emptyText}</p>;

  if (!grouped) {
    return (
      <ul className="space-y-2">
        {events.map((event) => (
          <AgendaRow key={event.occurrenceId} event={event} onSelect={onSelect} onToggleDone={onToggleDone} showDay />
        ))}
      </ul>
    );
  }

  const groups: { day: Date; items: ScheduleEvent[] }[] = [];
  for (const event of events) {
    const day = new Date(event.startsAt);
    const last = groups.at(-1);
    if (last && sameDay(last.day, day)) last.items.push(event);
    else groups.push({ day, items: [event] });
  }
  const today = new Date();

  return (
    <div className="space-y-5">
      {groups.map(({ day, items }) => (
        <section key={day.toDateString()} className="space-y-2">
          <h3 className="text-xs font-medium tracking-wide text-ink-muted uppercase">
            {sameDay(day, today) ? "Today · " : ""}
            {formatDay(day)}
          </h3>
          <ul className="space-y-2">
            {items.map((event) => (
              <AgendaRow key={event.occurrenceId} event={event} onSelect={onSelect} onToggleDone={onToggleDone} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AgendaRow({
  event,
  onSelect,
  onToggleDone,
  showDay,
}: {
  event: ScheduleEvent;
  onSelect: (event: ScheduleEvent) => void;
  onToggleDone?: (event: ScheduleEvent) => void;
  showDay?: boolean;
}) {
  const done = !!event.completedAt;
  const canToggle = onToggleDone && event.canComplete && event.recurrence === "none";
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-lg border-l-4 px-3 py-2",
        EVENT_TYPE_STYLES[event.type].className,
        event.isOverdue && "ring-1 ring-red-300",
      )}
    >
      {canToggle && (
        <button
          type="button"
          onClick={() => onToggleDone(event)}
          aria-label={done ? "Mark not done" : "Mark done"}
          className="shrink-0 text-ink-muted transition-colors hover:text-emerald-600"
        >
          {done ? <CheckCircle2 className="size-4 text-emerald-600" /> : <Circle className="size-4" />}
        </button>
      )}
      <button type="button" onClick={() => onSelect(event)} className="min-w-0 flex-1 text-left">
        <p className={cn("truncate text-sm text-ink", done && "text-ink-muted line-through")}>{event.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
          <span>
            {showDay ? `${formatDay(event.startsAt)} · ` : ""}
            {describeTime(event)}
          </span>
          <span>· {EVENT_TYPE_STYLES[event.type].label}</span>
          {event.isOverdue && <span className="font-medium text-red-600">Overdue</span>}
          {event.recurrence !== "none" && <Repeat className="size-3" aria-label="Repeats" />}
          {event.location && (
            <span className="inline-flex items-center gap-0.5">
              <MapPin className="size-3" aria-hidden /> {event.location}
            </span>
          )}
          {event.reminders.length > 0 && (
            <span className="inline-flex items-center gap-0.5" title="Email reminders">
              <Bell className="size-3" aria-hidden /> {event.reminders.map(describeReminder).join(", ")}
            </span>
          )}
        </p>
      </button>
      {event.meetingUrl && !done && (
        <a
          href={event.meetingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-ink shadow-xs hover:shadow"
        >
          <Video className="size-3" aria-hidden /> Join
        </a>
      )}
    </li>
  );
}
