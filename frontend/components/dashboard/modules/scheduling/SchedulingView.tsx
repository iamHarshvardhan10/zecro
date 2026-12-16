"use client";

import { AlertTriangle, CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, Clock, Flag } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EVENT_TYPE_STYLES } from "@/constants/dashboard/status";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { EventType, ScheduleConflict, ScheduleEvent, ScheduleSaveResult } from "@/types/schedule";

import { AgendaList } from "./AgendaList";
import { EventDialog } from "./EventDialog";
import { addDays, blockedHours, formatWeekRange, startOfWeek } from "./scheduleOptions";
import { WeekCalendar } from "./WeekCalendar";

type View = "week" | "agenda";
type Notice = { text: string; conflicts?: ScheduleConflict[] };

const ALL_TYPES = Object.keys(EVENT_TYPE_STYLES) as EventType[];
const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

type Loaded = { events: ScheduleEvent[]; overdue: ScheduleEvent[] };

async function fetchWeek(weekStart: Date): Promise<Loaded> {
  const [events, { overdue }] = await Promise.all([
    api.schedule(weekStart.toISOString(), addDays(weekStart, 7).toISOString()),
    api.scheduleUpcoming(1, 1),
  ]);
  return { events, overdue };
}

export function SchedulingView() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [view, setView] = useState<View>("week");
  const [data, setData] = useState<Loaded | null>(null);
  const [visibleTypes, setVisibleTypes] = useState<EventType[]>(ALL_TYPES);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; event: ScheduleEvent | null; start?: Date }>({
    open: false,
    event: null,
  });

  const load = useCallback(() => fetchWeek(weekStart).then(setData, (err) => setError(errorMessage(err))), [weekStart]);

  useEffect(() => {
    let cancelled = false;
    fetchWeek(weekStart).then(
      (loaded) => !cancelled && setData(loaded),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [weekStart]);

  const goTo = (next: Date) => {
    setWeekStart(next);
    setData(null);
    setError(null);
  };

  const events = useMemo(
    () => (data?.events ?? []).filter((e) => visibleTypes.includes(e.type)),
    [data, visibleTypes],
  );

  const stats = useMemo(() => {
    const all = data?.events ?? [];
    const deadlines = all.filter((e) => e.type === "deadline");
    return {
      count: all.length,
      hours: Math.round(all.reduce((sum, e) => sum + blockedHours(e), 0) * 10) / 10,
      deadlines: deadlines.length,
      deadlinesDone: deadlines.filter((e) => e.completedAt).length,
    };
  }, [data]);

  const toggleType = (type: EventType) =>
    setVisibleTypes((prev) => (prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]));

  const openNew = (start?: Date) => setDialog({ open: true, event: null, start });
  const openEvent = (event: ScheduleEvent) => setDialog({ open: true, event });

  const afterChange = (text: string, conflicts?: ScheduleConflict[]) => {
    setError(null);
    setNotice({ text, conflicts });
    load();
  };

  const onSaved = (result: ScheduleSaveResult, kind: "created" | "updated") => {
    const what = kind === "created" ? "Added to your schedule." : "Event updated.";
    const mail = result.emailed
      ? kind === "created"
        ? " A calendar invite was emailed to you."
        : " An updated invite was emailed to you."
      : "";
    afterChange(what + mail, result.conflicts);
  };

  const toggleDone = async (event: ScheduleEvent) => {
    try {
      await api.completeScheduleEvent(event.id, !event.completedAt);
      afterChange(event.completedAt ? `"${event.title}" is open again.` : `"${event.title}" marked done.`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const thisWeek = startOfWeek(new Date());
  const overdue = data?.overdue ?? [];

  return (
    <>
      <PageHeader
        title="Scheduling"
        description="Your own meetings, work blocks and deadlines. Only you see them; reminders are emailed to you."
        actions={
          <Button className="rounded-full" onClick={() => openNew()}>
            <CalendarPlus /> New event
          </Button>
        }
      />

      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Events this week" value={String(stats.count)} icon={CalendarClock} accent="purple" />
          <StatCard label="Hours booked" value={`${stats.hours}h`} hint="meetings and work blocks" icon={Clock} accent="blue" />
          <StatCard
            label="Deadlines this week"
            value={String(stats.deadlines)}
            hint={stats.deadlines ? `${stats.deadlinesDone} done` : undefined}
            icon={Flag}
            accent="lime"
          />
          <StatCard
            label="Overdue"
            value={String(overdue.length)}
            hint={overdue.length ? "deadlines & work not marked done" : "all caught up"}
            icon={AlertTriangle}
            accent="purple"
          />
        </div>
      ) : (
        !error && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        )
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {notice && (
        <div className="space-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <p>{notice.text}</p>
          {notice.conflicts && notice.conflicts.length > 0 && (
            <div className="rounded-md bg-amber-50 px-2 py-1.5 text-amber-900 ring-1 ring-amber-200">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-3.5" aria-hidden /> This overlaps with:
              </p>
              <ul className="ml-5 list-disc text-xs">
                {notice.conflicts.map((c) => (
                  <li key={`${c.id}-${c.startsAt}`}>
                    {c.title} · {c.when}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {overdue.length > 0 && (
        <SectionCard title="Overdue" description="Deadlines and work blocks that passed without being marked done">
          <AgendaList events={overdue} grouped={false} onSelect={openEvent} onToggleDone={toggleDone} />
        </SectionCard>
      )}

      {/* Toolbar: week navigation, view switch and type filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => goTo(thisWeek)} disabled={weekStart.getTime() === thisWeek.getTime()}>
            Today
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Previous week" onClick={() => goTo(addDays(weekStart, -7))}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next week" onClick={() => goTo(addDays(weekStart, 7))}>
            <ChevronRight />
          </Button>
          <p className="text-sm font-medium text-ink">{formatWeekRange(weekStart)}</p>
          <FilterTabs<View>
            className="ml-1"
            value={view}
            onChange={setView}
            options={[
              { value: "week", label: "Week" },
              { value: "agenda", label: "Agenda" },
            ]}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {ALL_TYPES.map((type) => {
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
      </div>

      {!data ? (
        !error && <Skeleton className="h-[480px] w-full rounded-2xl" />
      ) : view === "week" ? (
        <>
          <WeekCalendar weekStart={weekStart} events={events} onSelect={openEvent} onCreateAt={openNew} />
          <p className="text-xs text-ink-subtle">Click an empty hour to add an event there.</p>
        </>
      ) : (
        <SectionCard title="Agenda" description={formatWeekRange(weekStart)}>
          <AgendaList
            events={events}
            onSelect={openEvent}
            onToggleDone={toggleDone}
            emptyText="Nothing scheduled this week."
          />
        </SectionCard>
      )}

      <EventDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        event={dialog.event}
        defaultStart={dialog.start}
        onSaved={onSaved}
        onDeleted={(emailed) =>
          afterChange(emailed ? "Event deleted. A cancellation was emailed to update your calendar." : "Event deleted.")
        }
        onCompleted={(event) =>
          afterChange(event.completedAt ? `"${event.title}" marked done.` : `"${event.title}" is open again.`)
        }
      />
    </>
  );
}
