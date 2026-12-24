"use client";

import { CalendarPlus, Captions, Copy, Keyboard, Link2, Loader2, Plus, Search, Users, Video } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { FilterTabs } from "@/components/dashboard/common/FilterTabs";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { MeetingSummary } from "@/types/meet";

import { duration, statusOf, when } from "./meetFormat";
import { ScheduleMeetingDialog } from "./ScheduleMeetingDialog";

type Filter = "upcoming" | "past" | "recorded" | "all";

/** "abc-defg-hij", or a full link containing it. */
const codeFrom = (text: string) => /([a-z]{3}-[a-z]{4}-[a-z]{3})/.exec(text.trim().toLowerCase())?.[1] ?? null;

export function MeetView() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [q, setQ] = useState("");
  const [meetings, setMeetings] = useState<MeetingSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [starting, setStarting] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      api.meetings({ filter, q: q.trim() || undefined }).then(
        (list) => !cancelled && setMeetings(list),
        (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load meetings"),
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filter, q, version]);

  // Live meetings change by themselves (people join and leave): refresh now and then.
  const anyLive = meetings?.some((m) => m.status === "live");
  useEffect(() => {
    if (!anyLive) return;
    const t = setInterval(() => setVersion((v) => v + 1), 20_000);
    return () => clearInterval(t);
  }, [anyLive]);

  const startNow = async () => {
    setStarting(true);
    setError(null);
    try {
      const r = await api.createMeeting({
        title: `Meeting · ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`,
        sendInvites: false,
        addToCalendar: false,
      });
      window.open(`/m/${r.meeting.code}`, "_blank", "noopener");
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start a meeting");
    } finally {
      setStarting(false);
    }
  };

  const copy = (m: MeetingSummary) => {
    navigator.clipboard?.writeText(m.url);
    setCopied(m.id);
    setTimeout(() => setCopied(null), 2000);
  };

  const code = codeFrom(joinCode);

  return (
    <>
      <PageHeader
        title="Meet"
        description="Video meetings with your team and clients. Everything said, shared and recorded stays with the meeting."
        actions={
          <>
            <Button variant="outline" className="rounded-full" onClick={() => setScheduling(true)}>
              <CalendarPlus /> Schedule
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button className="rounded-full" disabled={starting} />}>
                {starting ? <Loader2 className="animate-spin" /> : <Plus />} New meeting
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={startNow}>
                  <Video /> Start an instant meeting
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setScheduling(true)}>
                  <CalendarPlus /> Schedule for later
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-white p-3">
        <Keyboard className="ml-1 size-4 text-ink-muted" />
        <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="Enter a code or link, e.g. abc-defg-hij" className="max-w-sm border-0 shadow-none focus-visible:ring-0" />
        <Button variant="ghost" disabled={!code} onClick={() => code && window.open(`/m/${code}`, "_blank", "noopener")}>
          Join
        </Button>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <SectionCard
        title="Meetings"
        action={
          <div className="relative">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-8 w-44 pl-8" />
          </div>
        }
      >
        <FilterTabs<Filter>
          className="mb-4"
          value={filter}
          onChange={(v) => {
            setMeetings(null);
            setFilter(v);
          }}
          options={[
            { value: "upcoming", label: "Upcoming & live" },
            { value: "past", label: "Past" },
            { value: "recorded", label: "Recorded" },
            { value: "all", label: "All" },
          ]}
        />
        {!meetings ? (
          <Loader2 className="mx-auto my-10 size-5 animate-spin text-ink-muted" />
        ) : meetings.length === 0 ? (
          <EmptyState
            icon={Video}
            title={filter === "upcoming" ? "No upcoming meetings" : "No meetings here yet"}
            description="Start an instant meeting, or schedule one with a client and send them the link."
            action={
              <Button size="sm" variant="outline" onClick={() => setScheduling(true)}>
                Schedule a meeting
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {meetings.map((m) => {
              const s = statusOf(m);
              const live = m.status === "live";
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-4 py-3">
                  <div className={cn("grid size-12 shrink-0 place-items-center rounded-xl", live ? "bg-red-50 text-red-600" : "bg-brand-blue-soft text-[#2f68c0]")}>
                    <Video className={cn("size-5", live && "animate-pulse")} />
                  </div>
                  <Link href={`/dashboard/meet/${m.id}`} className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      <span className="truncate">{m.title}</span>
                      <StatusPill {...s} />
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {[
                        when(m),
                        m.client?.name,
                        m.status === "ended" ? duration(m.durationSeconds) : null,
                        m.host ? `Host: ${m.host.name}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-3 text-[11px] text-ink-subtle">
                      {m.attendees > 0 && (
                        <span className="flex items-center gap-1">
                          <Users className="size-3" /> {m.attendees} joined
                        </span>
                      )}
                      {m.recordings > 0 && (
                        <span className="flex items-center gap-1">
                          <span className="size-2 rounded-full bg-red-500" /> {m.recordings} recording{m.recordings === 1 ? "" : "s"}
                        </span>
                      )}
                      {m.transcriptLines > 0 && (
                        <span className="flex items-center gap-1">
                          <Captions className="size-3" /> Transcript
                        </span>
                      )}
                    </p>
                  </Link>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label="Copy link" title="Copy link" onClick={() => copy(m)}>
                      {copied === m.id ? <Link2 className="text-[#55700a]" /> : <Copy />}
                    </Button>
                    {(m.status === "scheduled" || live) && (
                      <a href={`/m/${m.code}`} target="_blank" rel="noopener" className={buttonVariants({ size: "sm", variant: live ? "default" : "outline", className: "rounded-full" })}>
                        {live ? "Join now" : "Join"}
                      </a>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => router.push(`/dashboard/meet/${m.id}`)}>
                      Details
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {scheduling && (
        <ScheduleMeetingDialog
          open={scheduling}
          onOpenChange={setScheduling}
          onSaved={(m) => {
            setVersion((v) => v + 1);
            router.push(`/dashboard/meet/${m.id}`);
          }}
        />
      )}
    </>
  );
}
