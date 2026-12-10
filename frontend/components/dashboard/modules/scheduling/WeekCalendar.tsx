"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";

import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { formatHour } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalendarEvent, EventType } from "@/types/dashboard";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const START_HOUR = 8;
const END_HOUR = 18;
const HOUR_HEIGHT = 56; // px per hour row
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

type WeekCalendarProps = {
  events: CalendarEvent[];
  /** ISO date of the Monday shown in the first column. */
  weekStart: string;
};

function dayLabel(weekStart: string, offset: number) {
  const date = new Date(`${weekStart}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.getUTCDate();
}

export function WeekCalendar({ events, weekStart }: WeekCalendarProps) {
  const allTypes = Object.keys(EVENT_TYPE_STYLES) as EventType[];
  const [visibleTypes, setVisibleTypes] = useState<EventType[]>(allTypes);

  const toggleType = (type: EventType) =>
    setVisibleTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );

  const visible = events.filter((event) => visibleTypes.includes(event.type) && event.day < DAYS.length);

  return (
    <div className="space-y-4">
      {/* Type filter chips double as the legend */}
      <div className="flex flex-wrap gap-2">
        {allTypes.map((type) => {
          const isOn = visibleTypes.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={isOn}
              onClick={() => toggleType(type)}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-opacity",
                EVENT_TYPE_STYLES[type].className,
                !isOn && "opacity-40",
              )}
            >
              <span className="size-2 rounded-full bg-current opacity-60" />
              {EVENT_TYPE_STYLES[type].label}
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border">
        <div className="grid min-w-[720px] grid-cols-[56px_repeat(5,1fr)]">
          {/* Header row */}
          <div className="border-b border-border bg-surface/70" />
          {DAYS.map((day, index) => (
            <div key={day} className="border-b border-l border-border bg-surface/70 px-3 py-2 text-sm">
              <span className="text-ink-muted">{day}</span>{" "}
              <span className="font-medium text-ink">{dayLabel(weekStart, index)}</span>
            </div>
          ))}

          {/* Hour labels */}
          <div className="relative">
            {HOURS.map((hour) => (
              <div key={hour} style={{ height: HOUR_HEIGHT }} className="pr-2 text-right text-[11px] text-ink-subtle">
                {formatHour(hour)}
              </div>
            ))}
          </div>

          {/* Day columns */}
          {DAYS.map((day, dayIndex) => (
            <div key={day} className="relative border-l border-border">
              {HOURS.map((hour) => (
                <div key={hour} style={{ height: HOUR_HEIGHT }} className="border-b border-border/60" />
              ))}

              {visible
                .filter((event) => event.day === dayIndex)
                .map((event) => (
                  <article
                    key={event.id}
                    style={{
                      top: (event.start - START_HOUR) * HOUR_HEIGHT + 2,
                      height: Math.max(event.duration * HOUR_HEIGHT - 4, 24),
                    }}
                    className={cn(
                      "absolute inset-x-1 overflow-hidden rounded-lg border-l-4 px-2 py-1 text-xs shadow-xs",
                      EVENT_TYPE_STYLES[event.type].className,
                    )}
                  >
                    <p className="truncate font-medium text-ink">{event.title}</p>
                    {/* Short events only have room for the title */}
                    <p className={cn("truncate text-ink-muted", event.duration < 0.75 && "sr-only")}>
                      {formatHour(event.start)} – {formatHour(event.start + event.duration)}
                    </p>
                    {event.location && (
                      <p className="flex items-center gap-1 truncate text-ink-muted">
                        <MapPin className="size-3" aria-hidden /> {event.location}
                      </p>
                    )}
                  </article>
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
