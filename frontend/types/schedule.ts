import type { EventType } from "@/types/dashboard";

export type { EventType };

export type EventRecurrence = "none" | "daily" | "weekdays" | "weekly" | "monthly";

/** One occurrence of an event on the member's own schedule (repeating events come once per occurrence). */
export type ScheduleEvent = {
  id: string;
  /** Unique per occurrence: "<id>:<start>". */
  occurrenceId: string;
  title: string;
  type: EventType;
  description: string | null;
  location: string | null;
  meetingUrl: string | null;
  /** ISO timestamps of this occurrence. */
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  timeZone: string;
  /** Minutes before the start at which a reminder email is sent. */
  reminders: number[];
  recurrence: EventRecurrence;
  recurrenceUntil: string | null;
  sendInvite: boolean;
  completedAt: string | null;
  canComplete: boolean;
  isOverdue: boolean;
  /** The stored (first) times of the event, used when editing a repeating event. */
  series: { startsAt: string; endsAt: string };
};

export type ScheduleEventInput = {
  title: string;
  type: EventType;
  description: string | null;
  location: string | null;
  meetingUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  timeZone: string;
  reminders: number[];
  recurrence: EventRecurrence;
  recurrenceUntil: string | null;
  sendInvite: boolean;
};

export type ScheduleConflict = {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  when: string;
};

export type ScheduleSaveResult = {
  event: ScheduleEvent;
  conflicts: ScheduleConflict[];
  emailed: boolean;
};

export type ScheduleUpcoming = { upcoming: ScheduleEvent[]; overdue: ScheduleEvent[] };
