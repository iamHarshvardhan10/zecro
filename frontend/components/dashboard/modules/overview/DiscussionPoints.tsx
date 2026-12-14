"use client";

import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MailCheck,
  MessagesSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { usePermission, useSession } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { DiscussionAssignee, DiscussionDay, DiscussionPoint } from "@/types/discussions";

const AUTO_SCRIBE = "auto";

/** Today in the user's own timezone, as "YYYY-MM-DD". */
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftDate(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

const sentAt =(iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** Ctrl/Cmd + Enter submits the surrounding form. */
const submitOnModEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }
};

export function DiscussionPoints() {
  const canView = usePermission("discussions.view");
  if (!canView) return null;
  return <DiscussionPointsCard />;
}

function DiscussionPointsCard() {
  const { user, organization } = useSession();
  const today = localToday();
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<DiscussionDay | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [assignees, setAssignees] = useState<DiscussionAssignee[] | null>(null);
  const [confirmSend, setConfirmSend] = useState(false);

  // Switching days clears what was shown for the previous one; the effect below loads the new day.
  const goTo = (next: string) => {
    if (next === date) return;
    setDate(next);
    setDay(null);
    setLoadError(null);
    setActionError(null);
    setNotice(null);
  };

  // Load the selected day.
  useEffect(() => {
    let cancelled = false;
    api.discussionDay(date).then(
      (result) => !cancelled && setDay(result),
      (err) => !cancelled && setLoadError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Members to choose the note-taker from (managers only).
  const canManage = day?.canManage ?? false;
  useEffect(() => {
    if (!canManage || assignees) return;
    api.discussionAssignees().then(setAssignees, () => setAssignees([]));
  }, [canManage, assignees]);

  /** Runs a write; its result replaces the day. Returns false on failure. */
  const run = async (action: () => Promise<DiscussionDay>) => {
    setActionError(null);
    setNotice(null);
    try {
      setDay(await action());
      return true;
    } catch (err) {
      setActionError(errorMessage(err));
      return false;
    }
  };

  const sendSummary = async () => {
    const result = await api.sendDiscussionSummary(date);
    setDay(result.day);
    setNotice(
      `Summary emailed to ${result.sent} member${result.sent === 1 ? "" : "s"}` +
        (result.failed ? `. ${result.failed} couldn't be reached.` : "."),
    );
  };

  const isToday = date === today;
  const isScribe = day?.scribe?.id === user.id;

  return (
    <SectionCard
      title="Discussion points"
      description="Daily meeting notes, emailed to the whole team"
      action={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Previous day" onClick={() => goTo(shiftDate(date, -1))}>
            <ChevronLeft />
          </Button>
          <Input
            type="date"
            aria-label="Meeting date"
            value={date}
            onChange={(e) => e.target.value && goTo(e.target.value)}
            className="h-7 w-36 text-xs"
          />
          <Button variant="ghost" size="icon-sm" aria-label="Next day" onClick={() => goTo(shiftDate(date, 1))}>
            <ChevronRight />
          </Button>
          {!isToday && (
            <Button variant="ghost" size="sm" onClick={() => goTo(today)}>
              Today
            </Button>
          )}
        </div>
      }
    >
      {loadError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {loadError}
        </p>
      ) : !day ? (
        <div className="grid gap-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : (
        <div className="grid gap-5">
          {/* Date + note-taker */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">{longDate(date)}</p>
              <p className="text-xs text-ink-subtle">
                {day.points.length} point{day.points.length === 1 ? "" : "s"} recorded
              </p>
            </div>
            <div className="grid justify-items-end gap-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-muted">Note-taker</span>
                {day.scribe ? (
                  <span className="flex items-center gap-2 text-sm text-ink">
                    <UserAvatar name={day.scribe.name} size="sm" />
                    {isScribe ? "You" : day.scribe.name}
                    {day.scribeSource === "rotation" && (
                      <span className="rounded-full bg-background px-2 py-0.5 text-[10px] text-ink-muted">A–Z rotation</span>
                    )}
                  </span>
                ) : (
                  <span className="text-sm text-ink-subtle">None</span>
                )}
              </div>
              {day.nextScribe && (
                <span className="text-xs text-ink-subtle">
                  Next: {day.nextScribe.id === user.id ? "you" : day.nextScribe.name} on {shortDate(day.nextScribe.date)}
                </span>
              )}
            </div>
          </div>

          {day.canManage && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span>Change note-taker for this day:</span>
              <SelectField
                aria-label="Note-taker for this day"
                className="h-8 w-56"
                value={day.scribeSource === "manual" && day.scribe ? day.scribe.id : AUTO_SCRIBE}
                disabled={!assignees}
                onChange={(id) => run(() => api.setDiscussionScribe(date, id === AUTO_SCRIBE ? null : id))}
                options={[
                  { value: AUTO_SCRIBE, label: "Automatic (A–Z rotation)" },
                  ...(assignees ?? (day.scribe ? [day.scribe] : [])).map((m) => ({
                    value: m.id,
                    label: m.id === user.id ? `${m.name} (you)` : m.name,
                  })),
                ]}
              />
            </div>
          )}

          {isScribe && !day.points.length && (
            <p className="rounded-lg bg-brand-purple-soft px-3 py-2 text-sm text-ink">
              You&apos;re the note-taker for this meeting. Add the points as they&apos;re discussed, then send the summary to the team.
            </p>
          )}

          {/* Points */}
          {day.points.length ? (
            <ol className="divide-y divide-border">
              {day.points.map((point, index) => (
                <PointItem
                  key={point.id}
                  point={point}
                  index={index}
                  editable={day.canEdit}
                  onSave={(content) => run(() => api.updateDiscussionPoint(point.id, content))}
                  onDelete={() => run(() => api.deleteDiscussionPoint(point.id))}
                />
              ))}
            </ol>
          ) : (
            !day.canEdit && (
              <EmptyState
                icon={MessagesSquare}
                title="No discussion points yet"
                description={
                  day.scribe
                    ? `${day.scribe.name} is the note-taker and will add the points for this meeting.`
                    : "There's no note-taker for this day. The rotation skips weekends and the organization owner."
                }
              />
            )
          )}

          {day.canEdit && <AddPointForm onAdd={(content) => run(() => api.addDiscussionPoint(date, content))} />}

          {actionError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {actionError}
            </p>
          )}

          {/* Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p className="flex items-center gap-2 text-xs text-ink-subtle">
              {day.summarySentAt ? (
                <>
                  <MailCheck className="size-4 text-emerald-600" aria-hidden />
                  Summary sent to {day.summaryRecipients} member{day.summaryRecipients === 1 ? "" : "s"} on{" "}
                  {sentAt(day.summarySentAt)}
                </>
              ) : (
                "The summary hasn't been sent yet"
              )}
            </p>
            {day.canEdit && (
              <Button size="sm" className="rounded-full" disabled={!day.points.length} onClick={() => setConfirmSend(true)}>
                <Send /> {day.summarySentAt ? "Resend summary" : "Send summary to team"}
              </Button>
            )}
          </div>
          {notice && <p className="text-sm text-emerald-700">{notice}</p>}
        </div>
      )}

      <ConfirmDialog
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title={day?.summarySentAt ? "Resend the summary?" : "Send the summary to the team?"}
        description={
          <>
            The {day?.points.length} discussion point{day?.points.length === 1 ? "" : "s"} for {longDate(date)} will be
            emailed to every active member of {organization.name}.
          </>
        }
        confirmLabel="Send email"
        onConfirm={sendSummary}
      />
    </SectionCard>
  );
}

function AddPointForm({ onAdd }: { onAdd: (content: string) => Promise<boolean> }) {
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!content.trim() || pending) return;
    setPending(true);
    if (await onAdd(content.trim())) setContent("");
    setPending(false);
  };

  return (
    <form onSubmit={submit} className="grid gap-2">
      <Textarea
        aria-label="New discussion point"
        placeholder="What was discussed? e.g. Client demo moved to Thursday; Rahul to update the deck."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={submitOnModEnter}
        maxLength={2000}
        rows={2}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-ink-subtle">Ctrl + Enter to add</span>
        <Button type="submit" size="sm" variant="outline" disabled={!content.trim() || pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus />} Add point
        </Button>
      </div>
    </form>
  );
}

type PointItemProps = {
  point: DiscussionPoint;
  index: number;
  editable: boolean;
  onSave: (content: string) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
};

function PointItem({ point, index, editable, onSave, onDelete }: PointItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(point.content);
  const [pending, setPending] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setPending(true);
    if (await onSave(draft.trim())) setEditing(false);
    setPending(false);
  };

  return (
    <li className="group flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-purple-soft text-xs font-medium text-[#7a3fc4]">
        {index + 1}
      </span>
      {editing ? (
        <form onSubmit={save} className="grid flex-1 gap-2">
          <Textarea
            aria-label={`Edit point ${index + 1}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={submitOnModEnter}
            maxLength={2000}
            rows={2}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(point.content);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!draft.trim() || pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />} Save
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="text-sm whitespace-pre-wrap wrap-break-word text-ink">{point.content}</p>
            {point.author && <p className="mt-0.5 text-xs text-ink-subtle">Added by {point.author.name}</p>}
          </div>
          {editable && (
            <div className="flex shrink-0 gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Edit point ${index + 1}`}
                onClick={() => {
                  setDraft(point.content);
                  setEditing(true);
                }}
              >
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete point ${index + 1}`} onClick={onDelete}>
                <Trash2 />
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  );
}
