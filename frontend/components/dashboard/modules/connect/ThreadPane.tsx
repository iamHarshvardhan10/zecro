"use client";

import { Loader2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Message } from "@/types/connect";

import { isGrouped, TypingLine, upsert } from "./ChannelView";
import { Composer } from "./Composer";
import { useConnectEvents } from "./ConnectProvider";
import { channelLabel } from "./connectFormat";
import { MessageItem } from "./MessageItem";
import { useWorkspace } from "./workspace";

export function ThreadPane({ messageId, channelId, highlight }: { messageId: string; channelId: string; highlight?: string }) {
  const ws = useWorkspace();
  const { users, meId } = ws;
  const channel = ws.channelById.get(channelId);
  const [parent, setParent] = useState<Message | null>(null);
  const [replies, setReplies] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const toEnd = useRef(true);

  useEffect(() => {
    // The pane is remounted per thread, so there's nothing stale to clear first.
    let cancelled = false;
    toEnd.current = !highlight;
    api.thread(messageId).then(
      (t) => {
        if (cancelled) return;
        setParent(t.parent);
        setReplies(t.replies);
      },
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load the thread"),
    );
    return () => {
      cancelled = true;
    };
  }, [messageId, highlight]);

  useConnectEvents((event) => {
    if (event.type === "message.created" && event.message.parentId === messageId) {
      toEnd.current = true;
      setReplies((list) => upsert(list, event.message));
    }
    if (event.type === "message.updated") {
      if (event.message.id === messageId) setParent((p) => (p ? { ...event.message, saved: p.saved } : p));
      else if (event.message.parentId === messageId) setReplies((list) => (list.some((r) => r.id === event.message.id) ? upsert(list, event.message) : list));
    }
    if (event.type === "message.deleted") {
      if (event.id === messageId) setParent((p) => (p ? { ...p, deletedAt: new Date().toISOString(), body: "", attachments: [] } : p));
      if (event.parentId === messageId) setReplies((list) => list.filter((r) => r.id !== event.id));
    }
  });

  useLayoutEffect(() => {
    if (toEnd.current && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight;
      toEnd.current = false;
    }
  }, [replies, parent]);

  useEffect(() => {
    if (highlight && parent) document.getElementById(`msg-${highlight}`)?.scrollIntoView({ block: "center" });
  }, [highlight, parent]);

  const setSaved = (id: string, saved: boolean) => {
    if (id === messageId) setParent((p) => (p ? { ...p, saved } : p));
    else setReplies((list) => list.map((r) => (r.id === id ? { ...r, saved } : r)));
  };
  const { openPane } = ws;
  const openProfile = useCallback((userId: string) => openPane({ type: "profile", userId }), [openPane]);

  const canPost = !!channel?.isMember && !channel.archivedAt;
  const typingNames = ws.typing.filter((t) => t.channelId === channelId && t.parentId === messageId && t.user.id !== meId).map((t) => t.user.name);
  const name = channel ? (channel.kind === "direct" ? channelLabel(channel, users, meId) : `#${channel.name}`) : "";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Thread</p>
          {name && <p className="truncate text-xs text-ink-muted">{name}</p>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close thread" onClick={() => ws.openPane(null)}>
          <X />
        </Button>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto py-3">
        {error ? (
          <p className="m-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        ) : !parent ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-5 animate-spin text-ink-muted" />
          </div>
        ) : (
          <>
            <MessageItem
              message={parent}
              users={users}
              meId={meId}
              inThread
              readOnly={!canPost}
              canModerate={ws.boot.settings.canManage}
              editing={editingId === parent.id}
              onEditingChange={(on) => setEditingId(on ? parent.id : null)}
              onOpenProfile={openProfile}
              onSavedChange={setSaved}
            />
            <div className="my-2 flex items-center gap-3 px-4 text-xs text-ink-muted">
              <span>
                {replies.length} {replies.length === 1 ? "reply" : "replies"}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
            {replies.map((r, i) => (
              <MessageItem
                key={r.id}
                message={r}
                users={users}
                meId={meId}
                inThread
                grouped={isGrouped(replies[i - 1], r)}
                highlight={highlight === r.id}
                readOnly={!canPost}
                canModerate={ws.boot.settings.canManage}
                editing={editingId === r.id}
                onEditingChange={(on) => setEditingId(on ? r.id : null)}
                onOpenProfile={openProfile}
                onSavedChange={setSaved}
              />
            ))}
          </>
        )}
      </div>

      <TypingLine names={typingNames} />
      {parent && (
        <Composer
          channelId={channelId}
          parentId={messageId}
          placeholder="Reply…"
          users={users}
          meId={meId}
          channelName={channel?.kind === "direct" ? null : (channel?.name ?? null)}
          autoFocus
          disabled={!canPost ? (channel?.archivedAt ? "This channel is archived." : "Join the channel to reply.") : parent.deletedAt && !replies.length ? "This message was deleted." : null}
          onSent={(m) => {
            toEnd.current = true;
            setReplies((list) => upsert(list, m));
          }}
          onEditLast={() => {
            const mine = [...replies].reverse().find((r) => r.user?.id === meId && !r.deletedAt);
            if (mine) setEditingId(mine.id);
          }}
        />
      )}
    </div>
  );
}
