"use client";

import { ArrowDown, Archive, BellOff, Hash, Info, Loader2, Lock, Pin, Star, Users } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Channel, Message } from "@/types/connect";

import { Composer } from "./Composer";
import { useConnect, useConnectEvents } from "./ConnectProvider";
import { channelLabel, dayLabel, dmPartner, sameDay } from "./connectFormat";
import { PresenceAvatar, PresenceDot } from "./connectUi";
import { MessageItem } from "./MessageItem";
import { useWorkspace } from "./workspace";

const GROUP_MS = 5 * 60 * 1000;

/** Same author, close in time, nothing special in between: show without the avatar and name. */
export function isGrouped(prev: Message | undefined, m: Message) {
  return (
    !!prev &&
    prev.kind === "message" &&
    m.kind === "message" &&
    prev.user?.id === m.user?.id &&
    !prev.deletedAt &&
    !m.alsoInChannel &&
    !m.pinnedAt &&
    sameDay(prev.createdAt, m.createdAt) &&
    new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_MS
  );
}

/** Merges a live copy into a list, keeping the per-member "saved" flag. */
export function upsert(list: Message[], m: Message) {
  const i = list.findIndex((x) => x.id === m.id);
  if (i === -1) return [...list, m].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const next = [...list];
  next[i] = { ...m, saved: m.saved ?? list[i].saved };
  return next;
}

export function TypingLine({ names }: { names: string[] }) {
  return (
    <div className="h-5 px-5 text-[11px] text-ink-muted">
      {names.length > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <span className="flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-1 animate-bounce rounded-full bg-ink-muted" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
          {names.length === 1 ? `${names[0]} is typing…` : names.length === 2 ? `${names[0]} and ${names[1]} are typing…` : "Several people are typing…"}
        </span>
      )}
    </div>
  );
}

function ChannelIcon({ channel, className }: { channel: Channel; className?: string }) {
  if (channel.archivedAt) return <Archive className={className} aria-hidden />;
  return channel.kind === "private" ? <Lock className={className} aria-hidden /> : <Hash className={className} aria-hidden />;
}

function HeaderButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <Button variant="ghost" size="sm" aria-label={label} title={label} onClick={onClick} className={cn("h-8 gap-1.5 px-2 text-ink-muted", active && "bg-surface text-ink")}>
      {children}
    </Button>
  );
}

export function ChannelView({ channel, around }: { channel: Channel; around?: string }) {
  const ws = useWorkspace();
  const { refreshUnread, setActiveChannel } = useConnect();
  const { users, meId } = ws;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [hasNewer, setHasNewer] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(around ?? null);
  const [showJump, setShowJump] = useState(false);
  // Where "New messages" goes: what was read when the channel was opened.
  const [unreadFrom] = useState(channel.unread ? channel.lastReadAt : null);
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const keepOffset = useRef<number | null>(null);
  const scrollToEnd = useRef(true);

  const label = channelLabel(channel, users, meId);
  const partnerId = dmPartner(channel, meId);
  const partner = partnerId ? users.get(partnerId) : undefined;
  const canPost = channel.isMember && !channel.archivedAt;
  const canModerate = ws.boot.settings.canManage;

  useEffect(() => {
    setActiveChannel(channel.id);
    return () => setActiveChannel(null);
  }, [channel.id, setActiveChannel]);

  // Load the latest page (or the page around a linked message).
  useEffect(() => {
    let cancelled = false;
    scrollToEnd.current = !around;
    api.channelMessages(channel.id, around ? { around } : {}).then(
      (page) => {
        if (cancelled) return;
        setMessages(page.messages);
        setHasMore(page.hasMore);
        setHasNewer(page.hasNewer);
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load messages"),
    );
    return () => {
      cancelled = true;
    };
  }, [channel.id, around]);

  // Reading: mark read when opened and when new messages arrive while you're at the bottom.
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { patchChannel, openPane } = ws;
  const markRead = useCallback(() => {
    if (!channel.isMember) return;
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = setTimeout(() => {
      if (document.visibilityState !== "visible") return;
      api.markChannelRead(channel.id).then(
        (r) => {
          patchChannel(channel.id, { unread: 0, mentions: 0, lastReadAt: r.lastReadAt });
          refreshUnread();
        },
        () => {},
      );
    }, 400);
  }, [channel.id, channel.isMember, patchChannel, refreshUnread]);

  const hasMessages = messages !== null;
  useEffect(() => {
    if (hasMessages) markRead();
  }, [hasMessages, markRead]);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && nearBottom.current && markRead();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [markRead]);

  // Live updates for this channel.
  useConnectEvents((event) => {
    if (event.type === "message.created" || event.type === "message.updated") {
      const m = event.message;
      if (m.channelId !== channel.id) return;
      if (m.parentId && !m.alsoInChannel) return;
      if (event.type === "message.created" && hasNewer) return; // you're reading older history
      setMessages((list) => {
        if (!list) return list;
        if (event.type === "message.updated" && !list.some((x) => x.id === m.id)) return list;
        return upsert(list, m);
      });
      if (event.type === "message.created") {
        if (m.user?.id === meId || nearBottom.current) scrollToEnd.current = true;
        else setShowJump(true);
        if (nearBottom.current) markRead();
      }
    }
    if (event.type === "message.deleted" && event.channelId === channel.id) {
      setMessages((list) =>
        list?.flatMap((x) => {
          if (x.id !== event.id) return [x];
          // A thread starter stays (as "deleted") while it has replies.
          return x.replyCount > 0 && !x.parentId ? [{ ...x, deletedAt: new Date().toISOString(), body: "", attachments: [], reactions: [] }] : [];
        }) ?? null,
      );
    }
  });

  // Scrolling: stick to the bottom, keep position when older messages load above.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !messages) return;
    if (keepOffset.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffset.current;
      keepOffset.current = null;
    } else if (scrollToEnd.current) {
      el.scrollTop = el.scrollHeight;
      scrollToEnd.current = false;
      setShowJump(false);
    }
  }, [messages]);

  // Jump to a linked message (the view is remounted per link, so `around` is fixed here).
  const loaded = messages !== null;
  useEffect(() => {
    if (around && loaded) document.getElementById(`msg-${around}`)?.scrollIntoView({ block: "center" });
  }, [around, loaded]);
  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => setHighlight(null), 2500);
    return () => clearTimeout(t);
  }, [highlight]);

  const loadOlder = async () => {
    if (!messages?.length || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const page = await api.channelMessages(channel.id, { before: messages[0].createdAt });
      keepOffset.current = (scroller.current?.scrollHeight ?? 0) - (scroller.current?.scrollTop ?? 0);
      setMessages((list) => [...page.messages, ...(list ?? [])]);
      setHasMore(page.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  const loadNewer = async () => {
    if (!messages?.length || !hasNewer) return;
    const page = await api.channelMessages(channel.id, { after: messages[messages.length - 1].createdAt });
    setMessages((list) => [...(list ?? []), ...page.messages.filter((m) => !list?.some((x) => x.id === m.id))]);
    setHasNewer(page.hasNewer);
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom && !nearBottom.current) {
      setShowJump(false);
      markRead();
    }
    nearBottom.current = atBottom;
    if (el.scrollTop < 120) loadOlder();
    if (atBottom && hasNewer) loadNewer();
  };

  const visible = useMemo(() => (messages ?? []).filter((m) => !m.deletedAt || m.replyCount > 0), [messages]);
  const typingNames = ws.typing.filter((t) => t.channelId === channel.id && !t.parentId && t.user.id !== meId).map((t) => t.user.name);
  const firstUnread = unreadFrom ? visible.find((m) => m.createdAt > unreadFrom && m.user?.id !== meId && m.kind !== "system") : undefined;

  const editLast = () => {
    const mine = [...visible].reverse().find((m) => m.user?.id === meId && m.kind === "message" && !m.deletedAt);
    if (mine) setEditingId(mine.id);
  };

  const setSaved = useCallback((id: string, saved: boolean) => setMessages((list) => list?.map((m) => (m.id === id ? { ...m, saved } : m)) ?? null), []);
  const openThread = useCallback((m: Message) => openPane({ type: "thread", messageId: m.id, channelId: channel.id }), [openPane, channel.id]);
  const openProfile = useCallback((userId: string) => openPane({ type: "profile", userId }), [openPane]);

  const pane = ws.pane;
  const detailsOpen = pane?.type === "details" && pane.channelId === channel.id;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {channel.kind === "direct" ? (
            partner ? (
              <PresenceAvatar user={partner} name={partner.name} />
            ) : (
              <Users className="size-4 text-ink-muted" />
            )
          ) : (
            <ChannelIcon channel={channel} className="size-4 shrink-0 text-ink-muted" />
          )}
          <button
            type="button"
            onClick={() => (partner ? ws.openPane({ type: "profile", userId: partner.id }) : ws.openPane({ type: "details", channelId: channel.id, tab: "about" }))}
            className="max-w-[70%] shrink-0 truncate text-left font-semibold text-ink hover:underline"
          >
            {label}
          </button>
          {partner?.status?.emoji && <span title={partner.status.text ?? ""}>{partner.status.emoji}</span>}
          {channel.muted && <BellOff className="size-3.5 shrink-0 text-ink-subtle" aria-label="Muted" />}
          {channel.kind !== "direct" && (
            <button
              type="button"
              aria-label={channel.starred ? "Unstar channel" : "Star channel"}
              onClick={() => api.updateMembership(channel.id, { starred: !channel.starred }).then(() => ws.patchChannel(channel.id, { starred: !channel.starred }))}
              disabled={!channel.isMember}
              className="shrink-0 text-ink-subtle hover:text-amber-500 disabled:opacity-40"
            >
              <Star className={cn("size-4", channel.starred && "fill-amber-400 text-amber-400")} />
            </button>
          )}
          {channel.topic && (
            <span className="hidden min-w-0 truncate border-l border-border pl-2 text-xs text-ink-muted md:inline" title={channel.topic}>
              {channel.topic}
            </span>
          )}
          {partner && !channel.topic && (
            <span className="hidden items-center gap-1.5 text-xs text-ink-muted md:inline-flex">
              <PresenceDot online={partner.online} /> {partner.online ? "Active" : "Away"}
              {partner.designation ? ` · ${partner.designation}` : ""}
            </span>
          )}
        </div>
        {channel.kind !== "direct" && (
          <HeaderButton label="Members" onClick={() => ws.openPane({ type: "details", channelId: channel.id, tab: "members" })}>
            <Users className="size-4" /> {channel.memberCount}
          </HeaderButton>
        )}
        <HeaderButton label="Pinned messages" onClick={() => ws.openPane({ type: "details", channelId: channel.id, tab: "pins" })}>
          <Pin className="size-4" />
        </HeaderButton>
        <HeaderButton
          label="Details"
          active={detailsOpen}
          onClick={() => (detailsOpen ? ws.openPane(null) : ws.openPane({ type: "details", channelId: channel.id, tab: "about" }))}
        >
          <Info className="size-4" />
        </HeaderButton>
      </div>

      {/* Messages */}
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto py-3">
          {error ? (
            <p className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          ) : !messages ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="size-5 animate-spin text-ink-muted" />
            </div>
          ) : (
            <>
              {hasMore ? (
                <div className="flex justify-center py-2">{loadingOlder && <Loader2 className="size-4 animate-spin text-ink-muted" />}</div>
              ) : (
                <ChannelIntro channel={channel} label={label} />
              )}
              {visible.map((m, i) => {
                const prev = visible[i - 1];
                const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
                return (
                  <div key={m.id}>
                    {newDay && (
                      <div className="sticky top-0 z-[5] my-2 flex items-center gap-3 px-4">
                        <span className="h-px flex-1 bg-border" />
                        <span className="rounded-full border border-border bg-white px-3 py-0.5 text-xs font-medium text-ink">{dayLabel(m.createdAt)}</span>
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    )}
                    {m === firstUnread && (
                      <div className="my-1 flex items-center gap-2 px-4 text-[11px] font-medium text-red-500">
                        <span className="h-px flex-1 bg-red-300" /> New messages
                      </div>
                    )}
                    <MessageItem
                      message={m}
                      users={users}
                      meId={meId}
                      grouped={!newDay && m !== firstUnread && isGrouped(prev, m)}
                      highlight={highlight === m.id}
                      readOnly={!canPost}
                      canModerate={canModerate}
                      editing={editingId === m.id}
                      onEditingChange={(on) => setEditingId(on ? m.id : null)}
                      onOpenThread={openThread}
                      onOpenProfile={openProfile}
                      onSavedChange={setSaved}
                    />
                  </div>
                );
              })}
            </>
          )}
        </div>
        {showJump && (
          <button
            type="button"
            onClick={() => {
              scrollToEnd.current = true;
              if (hasNewer) {
                setMessages(null);
                ws.go({ type: "channel", id: channel.id });
              } else setMessages((list) => (list ? [...list] : list));
            }}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white shadow-lg"
          >
            <ArrowDown className="size-3.5" /> New messages
          </button>
        )}
      </div>

      {/* Composer */}
      <TypingLine names={typingNames} />
      {channel.archivedAt ? (
        <Composer channelId={channel.id} placeholder="" users={users} meId={meId} disabled="This channel is archived. Its history stays searchable; a channel admin can unarchive it." />
      ) : !channel.isMember ? (
        <div className="m-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
          <p className="text-sm text-ink-muted">
            You&apos;re viewing <b className="text-ink">#{channel.name}</b>. Join to post and get its updates.
          </p>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => api.joinChannel(channel.id).then(() => ws.refresh(), (err) => setError(err instanceof Error ? err.message : "Couldn't join"))}
          >
            Join channel
          </Button>
        </div>
      ) : (
        <Composer
          channelId={channel.id}
          placeholder={channel.kind === "direct" ? `Message ${label}` : `Message #${channel.name}`}
          users={users}
          meId={meId}
          autoFocus
          onSent={(m) => {
            scrollToEnd.current = true;
            setMessages((list) => (list ? upsert(list, m) : list));
          }}
          onEditLast={editLast}
        />
      )}
    </div>
  );
}

function ChannelIntro({ channel, label }: { channel: Channel; label: string }) {
  const ws = useWorkspace();
  return (
    <div className="mx-4 mb-4 space-y-2 border-b border-border pb-5 pt-6">
      <span className="grid size-12 place-items-center rounded-xl bg-brand-purple-soft text-[#7a3fc4]">
        {channel.kind === "direct" ? <Users className="size-6" /> : channel.kind === "private" ? <Lock className="size-6" /> : <Hash className="size-6" />}
      </span>
      <h2 className="text-xl font-semibold text-ink">{channel.kind === "direct" ? label : `Welcome to #${channel.name}`}</h2>
      <p className="max-w-xl text-sm text-ink-muted">
        {channel.kind === "direct"
          ? `This is the start of your conversation with ${label}. Only the people here can see it.`
          : channel.description ||
            `${channel.createdBy ? `${channel.createdBy.id === ws.meId ? "You" : channel.createdBy.name} created this channel` : "This channel was created"} on ${new Date(channel.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}. ${channel.kind === "private" ? "Only invited members can see it." : "Everyone in the organization can find and join it."}`}
      </p>
      {channel.kind !== "direct" && channel.canManage && (
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="outline" onClick={() => ws.openPane({ type: "details", channelId: channel.id, tab: "members" })}>
            Add people
          </Button>
          <Button size="sm" variant="outline" onClick={() => ws.openPane({ type: "details", channelId: channel.id, tab: "about" })}>
            Add a description
          </Button>
        </div>
      )}
    </div>
  );
}
