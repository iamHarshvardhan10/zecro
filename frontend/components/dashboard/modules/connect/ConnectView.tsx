"use client";

import { ChevronLeft, Loader2, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Channel, ConnectBootstrap } from "@/types/connect";

import { ChannelView } from "./ChannelView";
import { useConnectEvents } from "./ConnectProvider";
import { ConnectSidebar } from "./ConnectSidebar";
import { DetailsPane } from "./DetailsPane";
import { ActivityView, BrowseView, SavedView, SearchView } from "./ListViews";
import { ProfilePane } from "./ProfilePane";
import { ThreadPane } from "./ThreadPane";
import { WorkspaceContext, type Pane, type TypingEntry, type View, type Workspace } from "./workspace";

const TYPING_MS = 5000;

function debounce(fn: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

/** ?c=channel&m=message&t=thread: links from notifications, "Copy link" and app updates. */
function initialState(params: URLSearchParams): { view: View | null; pane: Pane } {
  const c = params.get("c");
  const m = params.get("m") ?? undefined;
  const t = params.get("t");
  if (!c) return { view: null, pane: null };
  return {
    view: { type: "channel", id: c, around: t ? t : m },
    pane: t ? { type: "thread", messageId: t, channelId: c, highlight: m } : null,
  };
}

export function ConnectView() {
  const params = useSearchParams();
  const { data: boot, error, reload, setData } = useApiData(api.connectBootstrap);
  const [{ view: startView, pane: startPane }] = useState(() => initialState(params));
  const [chosenView, setView] = useState<View | null>(startView);
  const [pane, setPane] = useState<Pane>(startPane);
  const [typing, setTyping] = useState<TypingEntry[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileList, setMobileList] = useState(!startView);
  const [preview, setPreview] = useState<{ id: string; channel: Channel | null; error?: string } | null>(null);

  // A new link to this page (e.g. clicking a notification while here) moves to it. Our own
  // address updates below change the params too; those point at the open channel and are ignored.
  const [seenParams, setSeenParams] = useState(params.toString());
  if (params.toString() !== seenParams) {
    setSeenParams(params.toString());
    const next = initialState(params);
    const sameChannel = next.view?.type === "channel" && chosenView?.type === "channel" && chosenView.id === next.view.id;
    const linksMessage = next.view?.type === "channel" && !!next.view.around;
    if (next.view && (next.pane || linksMessage || !sameChannel)) {
      setView(next.view);
      setPane(next.pane);
      setMobileList(false);
    }
  }

  // First visit: #general.
  const fallback: View | null = boot
    ? (() => {
        const general = boot.channels.find((c) => c.name === "general") ?? boot.channels[0];
        return general ? { type: "channel", id: general.id } : { type: "browse" };
      })()
    : null;
  const view = chosenView ?? fallback;

  // Keep the address shareable.
  const viewChannelId = view?.type === "channel" ? view.id : null;
  useEffect(() => {
    if (!boot) return;
    window.history.replaceState(window.history.state, "", viewChannelId ? `/dashboard/connect?c=${viewChannelId}` : "/dashboard/connect");
  }, [boot, viewChannelId]);

  // Several "channels changed" events in a row cause one reload.
  const refresh = useMemo(() => debounce(reload, 250), [reload]);

  const patch = useCallback(
    (fn: (b: ConnectBootstrap) => ConnectBootstrap) => setData((b) => (b ? fn(b) : b)),
    [setData],
  );
  const patchChannel = useCallback(
    (id: string, change: Partial<Channel>) => patch((b) => ({ ...b, channels: b.channels.map((c) => (c.id === id ? { ...c, ...change } : c)) })),
    [patch],
  );

  const activeChannelId = view?.type === "channel" ? view.id : null;

  // Live updates for the sidebar: unread counts, new DMs, presence, statuses, typing.
  useConnectEvents((event) => {
    switch (event.type) {
      case "channels":
      case "settings":
        refresh();
        break;
      case "presence":
        patch((b) => ({ ...b, users: b.users.map((u) => (u.id === event.userId ? { ...u, online: event.online } : u)) }));
        break;
      case "status":
        patch((b) => ({ ...b, users: b.users.map((u) => (u.id === event.userId ? { ...u, status: event.status } : u)) }));
        break;
      case "read":
        patchChannel(event.channelId, { unread: 0, mentions: 0, lastReadAt: event.lastReadAt });
        break;
      case "typing":
        setTyping((list) => [
          ...list.filter((t) => !(t.user.id === event.user.id && t.channelId === event.channelId && t.parentId === event.parentId)),
          { channelId: event.channelId, parentId: event.parentId, user: event.user, until: Date.now() + TYPING_MS },
        ]);
        break;
      case "message.created": {
        const m = event.message;
        setTyping((list) => list.filter((t) => !(t.user.id === m.user?.id && t.channelId === m.channelId)));
        const known = boot?.channels.find((c) => c.id === m.channelId);
        if (!known) {
          refresh(); // e.g. someone opened a DM with you
          break;
        }
        const own = m.user?.id === boot?.meId;
        const shown = !m.parentId || m.alsoInChannel || m.mentions.includes(boot!.meId);
        const counts = !own && shown && m.kind !== "system" && (m.channelId !== activeChannelId || document.visibilityState !== "visible");
        const mention = known.kind === "direct" || m.mentions.includes(boot!.meId) || m.mentionsAll;
        patchChannel(m.channelId, {
          lastMessageAt: !m.parentId || m.alsoInChannel ? m.createdAt : known.lastMessageAt,
          ...(counts ? { unread: known.unread + 1, mentions: known.mentions + (mention ? 1 : 0) } : {}),
        });
        break;
      }
    }
  });

  // Typing indicators fade out.
  useEffect(() => {
    if (!typing.length) return;
    const t = setInterval(() => setTyping((list) => list.filter((x) => x.until > Date.now())), 1500);
    return () => clearInterval(t);
  }, [typing.length]);

  const users = useMemo(() => new Map((boot?.users ?? []).map((u) => [u.id, u])), [boot?.users]);
  const channelById = useMemo(() => new Map((boot?.channels ?? []).map((c) => [c.id, c])), [boot?.channels]);

  // A public channel you haven't joined: load it to preview.
  const current = activeChannelId ? (channelById.get(activeChannelId) ?? (preview?.id === activeChannelId ? preview.channel : null)) : null;
  const previewError = preview?.id === activeChannelId ? preview?.error : undefined;
  const needsPreview = !!boot && !!activeChannelId && !channelById.has(activeChannelId);
  useEffect(() => {
    if (!needsPreview || !activeChannelId) return;
    let cancelled = false;
    api.channel(activeChannelId).then(
      (c) => !cancelled && setPreview({ id: activeChannelId, channel: c }),
      (err) => !cancelled && setPreview({ id: activeChannelId, channel: null, error: err instanceof Error ? err.message : "Channel not found" }),
    );
    return () => {
      cancelled = true;
    };
  }, [needsPreview, activeChannelId]);

  const go = useCallback((next: View) => {
    setView(next);
    setMobileList(false);
    setPane((p) => (p?.type === "thread" || p?.type === "details" ? (next.type === "channel" && p.channelId === next.id ? p : null) : p));
  }, []);

  const value = useMemo<Workspace | null>(() => {
    if (!boot || !view) return null;
    return {
      boot,
      meId: boot.meId,
      me: users.get(boot.meId),
      users,
      channels: boot.channels,
      channelById,
      view,
      pane,
      typing,
      go,
      openPane: setPane,
      openMessage: (m) => {
        go({ type: "channel", id: m.channelId, around: m.parentId ?? m.id });
        setPane(m.parentId ? { type: "thread", messageId: m.parentId, channelId: m.channelId, highlight: m.id } : null);
      },
      openDirect: async (ids) => {
        const channel = await api.openDirect(ids);
        patch((b) => (b.channels.some((c) => c.id === channel.id) ? b : { ...b, channels: [channel, ...b.channels] }));
        go({ type: "channel", id: channel.id });
        setPane(null);
      },
      refresh,
      patchChannel,
    };
  }, [boot, view, pane, typing, users, channelById, go, refresh, patch, patchChannel]);

  if (error) {
    const off = /turned off/i.test(error);
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-white px-6 py-20 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand-lime text-lg font-bold">Z</span>
        <p className="text-lg font-medium text-ink">{off ? "Zecroo Connect is turned off" : "Couldn't open Zecroo Connect"}</p>
        <p className="max-w-md text-sm text-ink-muted">{error}</p>
        {off ? (
          <Link href="/dashboard/settings?tab=integrations" className={buttonVariants({ variant: "outline" })}>
            Go to Integrations
          </Link>
        ) : (
          <button type="button" onClick={reload} className={buttonVariants({ variant: "outline" })}>
            Try again
          </button>
        )}
      </div>
    );
  }

  if (!value) {
    return (
      <div className="flex h-[calc(100svh-6.5rem)] items-center justify-center rounded-2xl border border-border bg-white sm:h-[calc(100svh-7.5rem)]">
        <Loader2 className="size-6 animate-spin text-ink-muted" />
      </div>
    );
  }

  return (
    <WorkspaceContext.Provider value={value}>
      <div className="relative flex h-[calc(100svh-6.5rem)] overflow-hidden rounded-2xl border border-border bg-white sm:h-[calc(100svh-7.5rem)]">
        <aside className={cn("w-full shrink-0 border-r border-border bg-surface/70 md:block md:w-64", mobileList ? "block" : "hidden")}>
          <ConnectSidebar onCreate={{ open: createOpen, set: setCreateOpen }} />
        </aside>

        <main className={cn("min-w-0 flex-1 flex-col md:flex", mobileList ? "hidden" : "flex")}>
          <button type="button" onClick={() => setMobileList(true)} className="flex items-center gap-1 border-b border-border px-3 py-2 text-sm text-ink-muted md:hidden">
            <ChevronLeft className="size-4" /> Channels
          </button>
          <div className="min-h-0 flex-1">
            {view?.type === "channel" ? (
              current ? (
                <ChannelView key={`${current.id}:${view.around ?? ""}`} channel={current} around={view.around} />
              ) : previewError ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <MessagesSquare className="size-6 text-ink-muted" />
                  <p className="text-sm text-ink-muted">{previewError}. It may be private or deleted.</p>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="size-5 animate-spin text-ink-muted" />
                </div>
              )
            ) : view?.type === "activity" ? (
              <ActivityView />
            ) : view?.type === "saved" ? (
              <SavedView />
            ) : view?.type === "search" ? (
              <SearchView q={view.q} />
            ) : (
              <BrowseView onCreate={() => setCreateOpen(true)} />
            )}
          </div>
        </main>

        {pane && (
          <aside className="absolute inset-y-0 right-0 z-20 w-full border-l border-border bg-white shadow-xl sm:w-[400px] xl:static xl:z-auto xl:shadow-none">
            {pane.type === "thread" ? (
              <ThreadPane key={pane.messageId} messageId={pane.messageId} channelId={pane.channelId} highlight={pane.highlight} />
            ) : pane.type === "details" ? (
              <DetailsPane channelId={pane.channelId} tab={pane.tab} />
            ) : (
              <ProfilePane userId={pane.userId} />
            )}
          </aside>
        )}
      </div>
    </WorkspaceContext.Provider>
  );
}
