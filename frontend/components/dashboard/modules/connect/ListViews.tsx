"use client";

import { AtSign, Bookmark, Hash, Loader2, Lock, MessageSquareText, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Channel, ListedMessage } from "@/types/connect";

import { useConnectEvents } from "./ConnectProvider";
import { MessageBody, channelLabel, shortWhen } from "./connectFormat";
import { useWorkspace } from "./workspace";

function ViewHeader({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
      <span className="text-ink-muted [&_svg]:size-4">{icon}</span>
      <p className="font-semibold text-ink">{title}</p>
      <div className="ml-auto">{children}</div>
    </div>
  );
}

/** One message in a cross-channel list: where it was, who, when; click opens it in place. */
function ListedRow({ m, badge }: { m: ListedMessage; badge?: ReactNode }) {
  const ws = useWorkspace();
  const where =
    m.channel.kind === "direct"
      ? channelLabel({ kind: "direct", name: null, memberIds: ws.channelById.get(m.channel.id)?.memberIds }, ws.users, ws.meId) || "Direct message"
      : `#${m.channel.name}`;
  return (
    <button type="button" onClick={() => ws.openMessage(m)} className="flex w-full gap-3 border-b border-border px-4 py-3 text-left hover:bg-surface/70">
      {m.user ? <UserAvatar name={m.user.name} /> : <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-lime text-sm font-bold">Z</span>}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-ink-muted">
          <span className="text-sm font-semibold text-ink">{m.user?.name ?? "Zecroo"}</span>
          <span>
            {m.parentId ? "replied in a thread in " : "in "}
            {where}
          </span>
          <span className="text-ink-subtle">{shortWhen(m.createdAt)}</span>
          {badge}
        </p>
        <div className="line-clamp-3">
          <MessageBody body={m.body || (m.attachments.length ? `📎 ${m.attachments.map((a) => a.name).join(", ")}` : "")} users={ws.users} meId={ws.meId} />
        </div>
      </div>
    </button>
  );
}

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-surface text-ink-muted [&_svg]:size-5">{icon}</span>
      <p className="font-medium text-ink">{title}</p>
      <p className="max-w-sm text-sm text-ink-muted">{text}</p>
    </div>
  );
}

function useList(load: () => Promise<ListedMessage[]>, refreshOn: (e: Parameters<Parameters<typeof useConnectEvents>[0]>[0]) => boolean) {
  const [items, setItems] = useState<ListedMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    load().then(setItems, (err) => setError(err instanceof Error ? err.message : "Couldn't load"));
  }, [load]);
  useEffect(reload, [reload]);
  useConnectEvents((e) => refreshOn(e) && reload());
  return { items, error };
}

export function ActivityView() {
  const ws = useWorkspace();
  const [filter, setFilter] = useState<"all" | "mention" | "reply">("all");
  const { items, error } = useList(
    api.connectActivity,
    (e) => e.type === "message.created" && e.message.user?.id !== ws.meId && (e.message.mentions.includes(ws.meId) || e.message.mentionsAll || !!e.message.parentId),
  );
  const shown = (items ?? []).filter((m) => filter === "all" || m.reason === filter);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ViewHeader icon={<AtSign />} title="Activity">
        <div className="flex gap-1">
          {(["all", "mention", "reply"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={cn("rounded-full px-3 py-1 text-xs", filter === f ? "bg-ink text-white" : "bg-surface text-ink-muted hover:text-ink")}>
              {f === "all" ? "All" : f === "mention" ? "Mentions" : "Thread replies"}
            </button>
          ))}
        </div>
      </ViewHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <p className="m-4 text-sm text-red-600">{error}</p>
        ) : !items ? (
          <Loader2 className="mx-auto mt-10 size-5 animate-spin text-ink-muted" />
        ) : shown.length === 0 ? (
          <Empty icon={<AtSign />} title="You're all caught up" text="When someone @mentions you or replies in a thread you're part of, it shows up here." />
        ) : (
          shown.map((m) => (
            <ListedRow
              key={m.id}
              m={m}
              badge={
                <span className={cn("rounded px-1.5 text-[10px] font-medium", m.reason === "mention" ? "bg-amber-100 text-amber-800" : "bg-brand-blue-soft text-[#2f68c0]")}>
                  {m.reason === "mention" ? "Mention" : m.reason === "reply" ? "Reply" : "@channel"}
                </span>
              }
            />
          ))
        )}
      </div>
    </div>
  );
}

export function SavedView() {
  const { items, error } = useList(api.savedMessages, () => false);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ViewHeader icon={<Bookmark />} title="Saved" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <p className="m-4 text-sm text-red-600">{error}</p>
        ) : !items ? (
          <Loader2 className="mx-auto mt-10 size-5 animate-spin text-ink-muted" />
        ) : items.length === 0 ? (
          <Empty icon={<Bookmark />} title="Nothing saved yet" text="Save messages to come back to them later: hover a message and click the bookmark." />
        ) : (
          items.map((m) => <ListedRow key={m.id} m={m} />)
        )}
      </div>
    </div>
  );
}

export function SearchView({ q }: { q: string }) {
  const ws = useWorkspace();
  const [query, setQuery] = useState(q);
  const [channelId, setChannelId] = useState("");
  const [userId, setUserId] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.connectSearch>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A new search from the sidebar replaces what's typed here.
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setQuery(q);
  }
  const active = !!query.trim() || !!userId;

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      api.connectSearch({ q: query, channelId: channelId || undefined, userId: userId || undefined }).then(setResult, (err) => setError(err instanceof Error ? err.message : "Search failed"));
    }, 250);
    return () => clearTimeout(t);
  }, [active, query, channelId, userId]);

  const channels = ws.channels.filter((c) => c.kind !== "direct");
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ViewHeader icon={<Search />} title="Search" />
      <div className="flex flex-wrap gap-2 border-b border-border p-3">
        <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search messages and channels" className="min-w-48 flex-1" />
        <select value={channelId} onChange={(e) => setChannelId(e.target.value)} className="h-9 rounded-md border border-border bg-white px-2 text-sm" aria-label="In channel">
          <option value="">In any channel</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.name}
            </option>
          ))}
        </select>
        <select value={userId} onChange={(e) => setUserId(e.target.value)} className="h-9 rounded-md border border-border bg-white px-2 text-sm" aria-label="From">
          <option value="">From anyone</option>
          {[...ws.users.values()].map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && <p className="m-4 text-sm text-red-600">{error}</p>}
        {!result || !active ? (
          <Empty icon={<Search />} title="Search Connect" text="Find messages in your channels and DMs, and public channels you haven't joined." />
        ) : (
          <>
            {result.channels.length > 0 && (
              <div className="border-b border-border p-3">
                <p className="mb-2 text-xs font-medium tracking-wide text-ink-muted uppercase">Channels</p>
                <div className="flex flex-wrap gap-2">
                  {result.channels.map((c) => (
                    <button key={c.id} type="button" onClick={() => ws.go({ type: "channel", id: c.id })} className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm hover:bg-surface">
                      {c.kind === "private" ? <Lock className="size-3.5" /> : <Hash className="size-3.5" />} {c.name}
                      {c.archivedAt && <span className="text-xs text-ink-subtle">(archived)</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {result.messages.length === 0 ? (
              <Empty icon={<MessageSquareText />} title="No messages found" text="Try other words, or remove the filters." />
            ) : (
              <>
                <p className="px-4 pt-3 pb-1 text-xs text-ink-muted">{result.messages.length === 40 ? "Latest 40 results" : `${result.messages.length} results`}</p>
                {result.messages.map((m) => (
                  <ListedRow key={m.id} m={m} />
                ))}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function BrowseView({ onCreate }: { onCreate: () => void }) {
  const ws = useWorkspace();
  const [archived, setArchived] = useState(false);
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.browseChannels(archived).then(setChannels, (err) => setError(err instanceof Error ? err.message : "Couldn't load channels"));
  }, [archived]);
  useEffect(load, [load]);
  useConnectEvents((e) => e.type === "channels" && load());

  const shown = (channels ?? []).filter((c) => !q || c.name?.includes(q.toLowerCase().replace(/^#/, "")) || c.topic?.toLowerCase().includes(q.toLowerCase()));
  const canCreate = ws.boot.settings.membersCanCreate || ws.boot.settings.canManage;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ViewHeader icon={<Hash />} title="Browse channels">
        {canCreate && (
          <Button size="sm" className="rounded-full" onClick={onCreate}>
            <Plus /> Create channel
          </Button>
        )}
      </ViewHeader>
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or topic" className="max-w-sm" />
        <div className="flex gap-1">
          {[false, true].map((a) => (
            <button key={String(a)} type="button" onClick={() => setArchived(a)} className={cn("rounded-full px-3 py-1 text-xs", archived === a ? "bg-ink text-white" : "bg-surface text-ink-muted")}>
              {a ? "Archived" : "Active"}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && <p className="m-4 text-sm text-red-600">{error}</p>}
        {!channels ? (
          <Loader2 className="mx-auto mt-10 size-5 animate-spin text-ink-muted" />
        ) : shown.length === 0 ? (
          <Empty icon={<Hash />} title="No channels" text={archived ? "No archived channels." : "Create the first one for your team or project."} />
        ) : (
          shown.map((c) => (
            <div key={c.id} className="flex items-center gap-3 border-b border-border px-4 py-3 hover:bg-surface/60">
              <button type="button" onClick={() => ws.go({ type: "channel", id: c.id })} className="min-w-0 flex-1 text-left">
                <p className="flex items-center gap-1 font-medium text-ink">
                  {c.kind === "private" ? <Lock className="size-3.5" /> : <Hash className="size-3.5" />}
                  {c.name}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {c.isMember && <span className="font-medium text-[#55700a]">Joined · </span>}
                  {c.memberCount} {c.memberCount === 1 ? "member" : "members"}
                  {c.topic ? ` · ${c.topic}` : ""}
                </p>
              </button>
              {!c.isMember && !c.archivedAt && c.kind === "public" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === c.id}
                  onClick={() => {
                    setBusy(c.id);
                    api.joinChannel(c.id).then(
                      () => {
                        ws.refresh();
                        ws.go({ type: "channel", id: c.id });
                      },
                      (err) => setError(err instanceof Error ? err.message : "Couldn't join"),
                    ).finally(() => setBusy(null));
                  }}
                >
                  {busy === c.id && <Loader2 className="animate-spin" />} Join
                </Button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
