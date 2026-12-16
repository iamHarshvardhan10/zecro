"use client";

import { Bell, CheckCircle2, Loader2, Repeat, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { EventRecurrence, EventType, ScheduleEvent, ScheduleSaveResult } from "@/types/schedule";

import {
  DEFAULT_REMINDERS,
  EVENT_TYPE_OPTIONS,
  MAX_REMINDERS,
  RECURRENCE_OPTIONS,
  REMINDER_OPTIONS,
  addDays,
  browserTimeZone,
  fromInputs,
  toDateInput,
  toTimeInput,
} from "./scheduleOptions";

type EventDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The event to edit; null to add a new one. */
  event: ScheduleEvent | null;
  /** Start of a new event (e.g. the calendar slot that was clicked). */
  defaultStart?: Date;
  onSaved: (result: ScheduleSaveResult, kind: "created" | "updated") => void;
  onDeleted: (emailed: boolean) => void;
  onCompleted: (event: ScheduleEvent) => void;
};

export function EventDialog(props: EventDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        {props.open && <EventForm key={props.event?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

/** The next half hour from now, as the default start of a new event. */
function nextHalfHour() {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60);
  return d;
}

function EventForm({ onOpenChange, event, defaultStart, onSaved, onDeleted, onCompleted }: EventDialogProps) {
  const editing = !!event;
  // A repeating event is edited as a whole series, so the form shows the stored (first) times.
  const initialStart = new Date(event ? event.series.startsAt : (defaultStart ?? nextHalfHour()));
  const initialEnd = event ? new Date(event.series.endsAt) : new Date(initialStart.getTime() + 60 * 60 * 1000);
  // All-day events end at the midnight after their last day.
  const initialLastDay = event?.allDay ? addDays(initialEnd, -1) : initialStart;

  const [title, setTitle] = useState(event?.title ?? "");
  const [type, setType] = useState<EventType>(event?.type ?? "meeting");
  const [date, setDate] = useState(toDateInput(initialStart));
  const [startTime, setStartTime] = useState(toTimeInput(initialStart));
  const [endTime, setEndTime] = useState(toTimeInput(initialEnd));
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [lastDay, setLastDay] = useState(toDateInput(initialLastDay));
  const [location, setLocation] = useState(event?.location ?? "");
  const [meetingUrl, setMeetingUrl] = useState(event?.meetingUrl ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [reminders, setReminders] = useState<number[]>(event?.reminders ?? DEFAULT_REMINDERS.meeting);
  const [remindersTouched, setRemindersTouched] = useState(editing);
  const [recurrence, setRecurrence] = useState<EventRecurrence>(event?.recurrence ?? "none");
  const [until, setUntil] = useState(event?.recurrenceUntil ? toDateInput(new Date(event.recurrenceUntil)) : "");
  const [sendInvite, setSendInvite] = useState(event?.sendInvite ?? true);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "delete" | "complete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isDeadline = type === "deadline";
  const endsNextDay = !allDay && !isDeadline && endTime <= startTime;

  const changeType = (next: EventType) => {
    setType(next);
    if (!remindersTouched) setReminders(DEFAULT_REMINDERS[next]);
    if (next === "deadline") setAllDay(false);
  };

  const toggleReminder = (minutes: number) => {
    setRemindersTouched(true);
    setReminders((list) =>
      list.includes(minutes)
        ? list.filter((m) => m !== minutes)
        : list.length >= MAX_REMINDERS
          ? list
          : [...list, minutes].sort((a, b) => b - a),
    );
  };

  const build = () => {
    let startsAt: Date;
    let endsAt: Date | null;
    if (allDay) {
      startsAt = fromInputs(date);
      endsAt = addDays(fromInputs(lastDay < date ? date : lastDay), 1);
    } else if (isDeadline) {
      startsAt = fromInputs(date, startTime);
      endsAt = null;
    } else {
      startsAt = fromInputs(date, startTime);
      endsAt = fromInputs(date, endTime);
      if (endsAt <= startsAt) endsAt = addDays(endsAt, 1); // e.g. 22:00 → 01:00
    }
    return {
      title: title.trim(),
      type,
      description: description.trim() || null,
      location: location.trim() || null,
      meetingUrl: meetingUrl.trim() || null,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt?.toISOString() ?? null,
      allDay,
      timeZone: browserTimeZone(),
      reminders,
      recurrence,
      recurrenceUntil: recurrence !== "none" && until ? fromInputs(until, "23:59").toISOString() : null,
      sendInvite,
    };
  };

  const fail = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
    else setFormError(err instanceof Error ? err.message : "Something went wrong");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrors({ title: "Give the event a title" });
      return;
    }
    setPending("save");
    setErrors({});
    setFormError(null);
    try {
      const input = build();
      const result = event ? await api.updateScheduleEvent(event.id, input) : await api.createScheduleEvent(input);
      onSaved(result, event ? "updated" : "created");
      onOpenChange(false);
    } catch (err) {
      fail(err);
    } finally {
      setPending(null);
    }
  };

  const remove = async () => {
    if (!event) return;
    setPending("delete");
    setFormError(null);
    try {
      const { emailed } = await api.deleteScheduleEvent(event.id);
      onDeleted(emailed);
      onOpenChange(false);
    } catch (err) {
      fail(err);
    } finally {
      setPending(null);
    }
  };

  const toggleDone = async () => {
    if (!event) return;
    setPending("complete");
    setFormError(null);
    try {
      onCompleted(await api.completeScheduleEvent(event.id, !event.completedAt));
      onOpenChange(false);
    } catch (err) {
      fail(err);
    } finally {
      setPending(null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{editing ? "Edit event" : "New event"}</DialogTitle>
        <DialogDescription>
          Only you can see your schedule. You&apos;ll get an email reminder at the times you choose.
        </DialogDescription>
      </DialogHeader>

      {event && event.recurrence !== "none" && (
        <p className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-xs text-ink-muted">
          <Repeat className="size-3.5" aria-hidden /> This event repeats. Changes apply to every occurrence.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="event-title" label="Title" error={errors.title} className="sm:col-span-2">
          <Input
            id="event-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder={isDeadline ? "e.g. Submit Q4 report" : "e.g. Client review with Acme"}
            aria-invalid={!!errors.title}
            autoFocus
          />
        </FormField>

        <FormField id="event-type" label="Kind" error={errors.type}>
          <SelectField<EventType> id="event-type" value={type} onChange={changeType} options={EVENT_TYPE_OPTIONS} />
        </FormField>

        <FormField id="event-date" label={allDay ? "First day" : isDeadline ? "Due date" : "Date"} error={errors.startsAt}>
          <Input
            id="event-date"
            type="date"
            value={date}
            onChange={(e) => {
              if (!e.target.value) return;
              setDate(e.target.value);
              if (lastDay < e.target.value) setLastDay(e.target.value);
            }}
          />
        </FormField>

        {allDay ? (
          <FormField id="event-last-day" label="Last day" error={errors.endsAt}>
            <Input id="event-last-day" type="date" min={date} value={lastDay} onChange={(e) => e.target.value && setLastDay(e.target.value)} />
          </FormField>
        ) : isDeadline ? (
          <FormField id="event-start" label="Due time">
            <Input id="event-start" type="time" value={startTime} onChange={(e) => e.target.value && setStartTime(e.target.value)} />
          </FormField>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <FormField id="event-start" label="Starts">
              <Input
                id="event-start"
                type="time"
                value={startTime}
                onChange={(e) => {
                  const next = e.target.value;
                  if (!next) return;
                  // Keep the same length when the start moves.
                  const length = fromInputs(date, endTime).getTime() - fromInputs(date, startTime).getTime();
                  setStartTime(next);
                  if (length > 0) setEndTime(toTimeInput(new Date(fromInputs(date, next).getTime() + length)));
                }}
              />
            </FormField>
            <FormField id="event-end" label="Ends" error={errors.endsAt} hint={endsNextDay ? "next day" : undefined}>
              <Input id="event-end" type="time" value={endTime} onChange={(e) => e.target.value && setEndTime(e.target.value)} />
            </FormField>
          </div>
        )}

        {!isDeadline && (
          <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
            <Checkbox checked={allDay} onCheckedChange={(checked) => setAllDay(checked)} />
            All day
          </label>
        )}

        <FormField id="event-repeat" label="Repeat" error={errors.recurrence}>
          <SelectField<EventRecurrence> id="event-repeat" value={recurrence} onChange={setRecurrence} options={RECURRENCE_OPTIONS} />
        </FormField>

        {recurrence !== "none" ? (
          <FormField id="event-until" label="Repeat until" hint="Leave empty to repeat forever" error={errors.recurrenceUntil}>
            <Input id="event-until" type="date" min={date} value={until} onChange={(e) => setUntil(e.target.value)} />
          </FormField>
        ) : (
          <div className="hidden sm:block" />
        )}

        {!isDeadline && (
          <>
            <FormField id="event-location" label="Location" error={errors.location}>
              <Input
                id="event-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={300}
                placeholder="Office, client site…"
              />
            </FormField>
            <FormField id="event-link" label="Meeting link" error={errors.meetingUrl}>
              <Input
                id="event-link"
                type="url"
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="https://meet.google.com/…"
                aria-invalid={!!errors.meetingUrl}
              />
            </FormField>
          </>
        )}

        <FormField id="event-notes" label="Notes" error={errors.description} className="sm:col-span-2">
          <Textarea
            id="event-notes"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={5000}
            rows={3}
            placeholder={isDeadline ? "What needs to be ready" : "Agenda, things to prepare…"}
          />
        </FormField>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
          <Bell className="size-3.5" aria-hidden /> Email reminders {isDeadline ? "before it's due" : "before it starts"}
          <span className="text-ink-subtle">· up to {MAX_REMINDERS}</span>
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {REMINDER_OPTIONS.map((option) => {
            const on = reminders.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleReminder(option.value)}
                disabled={!on && reminders.length >= MAX_REMINDERS}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-40",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border text-ink-muted hover:text-ink",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {errors.reminders && <p className="text-xs text-red-600">{errors.reminders}</p>}
        {reminders.length === 0 && <p className="text-xs text-ink-subtle">No reminder emails for this event.</p>}
      </fieldset>

      <label className="flex items-start gap-2 text-sm text-ink">
        <Checkbox className="mt-0.5" checked={sendInvite} onCheckedChange={(checked) => setSendInvite(checked)} />
        <span>
          Email me a calendar invite
          <span className="block text-xs text-ink-muted">
            Adds it to Google Calendar, Outlook or Apple Calendar, and keeps it updated when you change or delete it.
          </span>
        </span>
      </label>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {event ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-muted">
                Delete{event.recurrence !== "none" ? " every occurrence" : ""}?
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={!!pending}>
                {pending === "delete" && <Loader2 className="animate-spin" aria-hidden />} Delete
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} disabled={!!pending}>
                <Trash2 /> Delete
              </Button>
              {event.canComplete && event.recurrence === "none" && (
                <Button type="button" variant="outline" size="sm" onClick={toggleDone} disabled={!!pending}>
                  {pending === "complete" ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 />}
                  {event.completedAt ? "Mark not done" : "Mark done"}
                </Button>
              )}
            </div>
          )
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={!!pending}>
            {pending === "save" && <Loader2 className="animate-spin" aria-hidden />}
            {editing ? "Save changes" : "Add to schedule"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
