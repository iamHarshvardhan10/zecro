"use client";

import { ArrowLeft, Captions, Check, Copy, Download, Loader2, Mail, MessageSquareText, MoreHorizontal, Pencil, Trash2, Users, Video, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { MeetingDetail } from "@/types/meet";

import { day, duration, fileSize, stamp, statusOf, time, when } from "./meetFormat";
import { ScheduleMeetingDialog } from "./ScheduleMeetingDialog";

type Tab = "overview" | "transcript" | "chat" | "recordings" | "notes";
const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

function Notes({ meeting }: { meeting: MeetingDetail }) {
  const [text, setText] = useState(meeting.notes ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = text !== (meeting.notes ?? "");
  // Saves a moment after typing stops.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      setState("saving");
      api.saveMeetingNotes(meeting.id, text).then(
        () => setState("saved"),
        () => setState("error"),
      );
    }, 900);
    return () => clearTimeout(t);
  }, [text, dirty, meeting.id]);
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={14} placeholder="Decisions, action items, follow-ups…" maxLength={20000} />
      <p className="text-xs text-ink-subtle">
        {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Couldn't save, keep typing to retry" : "Saved automatically"}
        {meeting.client && " · also shown on the client's meeting in the CRM"}
      </p>
    </div>
  );
}

function Transcript({ meeting }: { meeting: MeetingDetail }) {
  const [q, setQ] = useState("");
  const lines = meeting.transcript.filter((l) => !q || l.text.toLowerCase().includes(q.toLowerCase()) || l.speaker.toLowerCase().includes(q.toLowerCase()));
  if (!meeting.transcript.length) {
    return (
      <div className="py-12 text-center text-sm text-ink-muted">
        <Captions className="mx-auto mb-2 size-6" />
        No transcript. Turn on <b>captions</b> in the meeting (the CC button) and what everyone says is transcribed here, with who said it.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the transcript" className="max-w-xs" />
        <a href={api.meetingTranscriptUrl(meeting.id)} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Download /> Download .txt
        </a>
        <span className="text-xs text-ink-subtle">{meeting.transcript.length} lines</span>
      </div>
      <ol className="space-y-3">
        {lines.map((l) => (
          <li key={l.id} className="flex gap-3">
            <span className="w-16 shrink-0 pt-0.5 font-mono text-xs text-ink-subtle">{stamp(l.offsetMs)}</span>
            <div>
              <p className="text-xs font-medium text-ink">{l.speaker}</p>
              <p className="text-sm text-ink">{l.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Recordings({ meeting, onChange }: { meeting: MeetingDetail; onChange: () => void }) {
  const [remove, setRemove] = useState<string | null>(null);
  if (!meeting.recordingsList.length) {
    return (
      <div className="py-12 text-center text-sm text-ink-muted">
        <Video className="mx-auto mb-2 size-6" />
        No recordings. Anyone from your team can press <b>Record</b> during the meeting; everyone in the call sees that it&apos;s being recorded.
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {meeting.recordingsList.map((r) => (
        <div key={r.id} className="space-y-2">
          {r.status === "ready" ? (
            <video src={r.url} controls preload="metadata" className="aspect-video w-full rounded-xl bg-black" />
          ) : (
            <div className="grid aspect-video w-full place-items-center rounded-xl bg-surface text-sm text-ink-muted">
              {r.status === "recording" ? "Still recording…" : "This recording failed to save."}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span>
              {day(r.startedAt)}, {time(r.startedAt)} · {duration(r.durationSeconds)} · {fileSize(r.size)}
              {r.startedBy && ` · recorded by ${r.startedBy.name}`}
            </span>
            {r.status === "ready" && (
              <a href={`${r.url}?download=1`} className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}>
                <Download /> Download
              </a>
            )}
            {meeting.canManage && r.status !== "recording" && (
              <Button variant="ghost" size="sm" className={r.status === "ready" ? "" : "ml-auto"} onClick={() => setRemove(r.id)}>
                <Trash2 /> Delete
              </Button>
            )}
          </div>
        </div>
      ))}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title="Delete this recording?"
        description="The video file is removed for everyone. The transcript and chat stay."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await api.deleteMeetingRecording(remove!);
          onChange();
        }}
      />
    </div>
  );
}

export function MeetingDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: meeting, error, reload, setData } = useApiData(() => api.meeting(id));
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "delete" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // While it's live, keep the attendance current.
  const live = meeting?.status === "live";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(reload, 15_000);
    return () => clearInterval(t);
  }, [live, reload]);

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!meeting) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-ink-muted" />;

  const s = statusOf(meeting);
  const joinable = meeting.status === "scheduled" || live;
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "overview", label: "Overview" },
    { value: "transcript", label: "Transcript", count: meeting.transcript.length || undefined },
    { value: "chat", label: "Chat", count: meeting.messages.length || undefined },
    { value: "recordings", label: "Recordings", count: meeting.recordingsList.length || undefined },
    { value: "notes", label: "Notes" },
  ];

  return (
    <>
      <Link href="/dashboard/meet" className="flex w-fit items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All meetings
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-normal sm:text-3xl">{meeting.title}</h1>
            <StatusPill {...s} />
          </div>
          <p className="text-sm text-ink-muted">
            {[when(meeting), meeting.status === "ended" ? duration(meeting.durationSeconds) : null, meeting.host ? `Host: ${meeting.host.name}` : null].filter(Boolean).join(" · ")}
          </p>
          {(meeting.client || meeting.deal) && (
            <p className="text-sm">
              With{" "}
              {meeting.client && (
                <Link href="/dashboard/crm" className="font-medium text-[#2f68c0] hover:underline">
                  {meeting.client.name}
                </Link>
              )}
              {meeting.deal && <span className="text-ink-muted"> · {meeting.deal.title}</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => {
              navigator.clipboard?.writeText(meeting.url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
          </Button>
          {joinable && (
            <a href={`/m/${meeting.code}`} target="_blank" rel="noopener" className={buttonVariants({ className: "rounded-full" })}>
              <Video /> {live ? "Join now" : "Join"}
            </a>
          )}
          {meeting.canManage && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="More" />}>
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {meeting.status !== "cancelled" && (
                  <DropdownMenuItem onClick={() => setEditing(true)}>
                    <Pencil /> Edit & invite
                  </DropdownMenuItem>
                )}
                {meeting.status === "scheduled" && meeting.inviteesList.length > 0 && (
                  <DropdownMenuItem
                    onClick={() =>
                      api.resendMeetingInvites(meeting.id).then(
                        (r) => setNotice(`Invitation emailed to ${r.emailed} ${r.emailed === 1 ? "person" : "people"}.`),
                        (err) => setNotice(errorText(err)),
                      )
                    }
                  >
                    <Mail /> Resend invitations
                  </DropdownMenuItem>
                )}
                {meeting.status === "scheduled" && (
                  <DropdownMenuItem onClick={() => setConfirm("cancel")}>
                    <XCircle /> Cancel meeting
                  </DropdownMenuItem>
                )}
                {!live && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setConfirm("delete")}>
                      <Trash2 /> Delete with everything
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {notice && <p className="rounded-lg bg-brand-lime-soft px-3 py-2 text-sm text-[#55700a]">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Duration", value: meeting.status === "ended" ? duration(meeting.durationSeconds) : live ? "In progress" : "—" },
          { label: "Joined", value: `${meeting.attendance.length} ${meeting.attendance.length === 1 ? "person" : "people"}` },
          { label: "Transcript", value: meeting.transcript.length ? `${meeting.transcript.length} lines` : "None" },
          { label: "Recordings", value: meeting.recordingsList.filter((r) => r.status === "ready").length || "None" },
        ].map((x) => (
          <div key={x.label} className="rounded-2xl border border-border bg-white p-4">
            <p className="text-xs text-ink-muted">{x.label}</p>
            <p className="mt-1 text-lg font-medium text-ink">{x.value}</p>
          </div>
        ))}
      </div>

      <SectionCard title="Meeting record" description="Everything from this meeting is kept here.">
        <FilterTabs<Tab> className="mb-5" value={tab} onChange={setTab} options={tabs} />

        {tab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <Users className="size-4" /> Attendance
              </p>
              {meeting.attendance.length === 0 ? (
                <p className="text-sm text-ink-muted">{meeting.status === "scheduled" ? "No one has joined yet." : "No one joined."}</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {meeting.attendance.map((a) => (
                    <li key={`${a.name}-${a.firstJoinedAt}`} className="flex items-center gap-3 px-3 py-2.5">
                      <UserAvatar name={a.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-ink">
                          {a.name}{" "}
                          <span className="text-xs text-ink-subtle">{a.role === "host" ? "· Host" : a.role === "guest" ? "· Guest" : ""}</span>
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {time(a.firstJoinedAt)} – {a.present ? "now" : a.lastLeftAt ? time(a.lastLeftAt) : "—"}
                          {a.visits > 1 && ` · rejoined ${a.visits - 1}×`}
                          {a.email && ` · ${a.email}`}
                        </p>
                      </div>
                      <span className={cn("text-xs", a.present ? "font-medium text-red-600" : "text-ink-muted")}>{a.present ? "In the call" : duration(a.seconds)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {meeting.lobbyLog.length > 0 && (
                <p className="text-xs text-ink-subtle">
                  Not let in: {meeting.lobbyLog.map((l) => `${l.name}${l.denied ? " (denied)" : " (left the lobby)"}`).join(", ")}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <Mail className="size-4" /> Invited
              </p>
              {meeting.inviteesList.length === 0 ? (
                <p className="text-sm text-ink-muted">No one was invited by email. Anyone with the link can ask to join.</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {meeting.inviteesList.map((i) => (
                    <li key={i.id} className="group flex items-center gap-3 px-3 py-2.5">
                      <UserAvatar name={i.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-ink">
                          {i.name} <span className="text-xs text-ink-subtle">{i.isMember ? "· Team" : "· Guest"}</span>
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {i.email}
                          {i.emailedAt ? " · invite emailed" : ""}
                        </p>
                      </div>
                      {meeting.status !== "scheduled" && meeting.status !== "live" ? (
                        <StatusPill label={i.attended ? "Attended" : "Didn't join"} tone={i.attended ? "success" : "neutral"} />
                      ) : (
                        meeting.canManage && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="invisible group-hover:visible"
                            aria-label={`Remove ${i.name}`}
                            onClick={() => api.removeMeetingInvitee(meeting.id, i.id).then(setData, (err) => setNotice(errorText(err)))}
                          >
                            <Trash2 />
                          </Button>
                        )
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {meeting.description && (
                <div className="rounded-xl bg-surface p-3">
                  <p className="text-xs font-medium text-ink-muted">Agenda</p>
                  <p className="mt-1 text-sm whitespace-pre-wrap text-ink">{meeting.description}</p>
                </div>
              )}
              <div className="rounded-xl bg-surface p-3 text-xs text-ink-muted">
                <p>
                  Link: <span className="break-all text-ink">{meeting.url}</span>
                </p>
                <p className="mt-1">{meeting.lobby ? "Guests ask to join and wait to be admitted." : "Anyone with the link joins directly."}</p>
              </div>
            </div>
          </div>
        )}

        {tab === "transcript" && <Transcript meeting={meeting} />}

        {tab === "chat" &&
          (meeting.messages.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-muted">
              <MessageSquareText className="mx-auto mb-2 size-6" />
              No messages were sent in the meeting chat.
            </div>
          ) : (
            <ol className="space-y-3">
              {meeting.messages.map((m) => (
                <li key={m.id} className="flex gap-3">
                  <UserAvatar name={m.name} size="sm" />
                  <div>
                    <p className="text-xs text-ink-muted">
                      <b className="text-ink">{m.name}</b> · {time(m.createdAt)}
                    </p>
                    <p className="text-sm whitespace-pre-wrap text-ink">{m.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          ))}

        {tab === "recordings" && <Recordings meeting={meeting} onChange={reload} />}
        {tab === "notes" && <Notes key={meeting.id} meeting={meeting} />}
      </SectionCard>

      {editing && (
        <ScheduleMeetingDialog
          open={editing}
          onOpenChange={setEditing}
          meeting={meeting}
          onSaved={(m, emailed) => {
            setData(m);
            if (emailed) setNotice(`Emailed ${emailed} ${emailed === 1 ? "person" : "people"}.`);
          }}
        />
      )}
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Cancel this meeting?"
        description="Everyone invited is emailed a cancellation that removes it from their calendar. The link stops working."
        confirmLabel="Cancel meeting"
        destructive
        onConfirm={async () => setData(await api.cancelMeeting(meeting.id, true))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this meeting and its record?"
        description="The recordings, transcript, chat, attendance and notes are deleted for good. A meeting already logged on the client in the CRM stays there."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await api.deleteMeeting(meeting.id);
          router.push("/dashboard/meet");
        }}
      />
    </>
  );
}
