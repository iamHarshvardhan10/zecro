export type PersonRef = { id: string; name: string };

export type DiscussionPoint = {
  id: string;
  content: string;
  /** When it was discussed, 24-hour "HH:MM". Null on points saved before times existed. */
  time: string | null;
  position: number;
  author: PersonRef | null;
  /** Employee assigned to follow up on the point. */
  assignee: PersonRef | null;
  createdAt: string;
  updatedAt: string;
};

/** One meeting day. A day nobody has touched yet comes back with no scribe and no points. */
export type DiscussionDay = {
  date: string; // "2026-12-15"
  /** The day's note-taker: chosen by a manager, or picked by the A–Z rotation. Null on weekends. */
  scribe: PersonRef | null;
  scribeSource: "rotation" | "manual" | null;
  /** Note-taker for the next weekday. */
  nextScribe: (PersonRef & { date: string }) | null;
  points: DiscussionPoint[];
  summarySentAt: string | null;
  summaryRecipients: number | null;
  /** The current user may add, edit and delete points and send the summary. */
  canEdit: boolean;
  /** The current user may choose the note-taker (discussions.manage). */
  canManage: boolean;
};

export type DiscussionAssignee = PersonRef & { email: string };

export type DiscussionPointInput = { content: string; time: string; assigneeId: string | null };

export type DiscussionExportLayout = "single" | "daily";

export type DiscussionSendResult = { day: DiscussionDay; sent: number; failed: number };
