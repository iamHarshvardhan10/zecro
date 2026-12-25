"use client";

import { AtSign, BellRing, Bookmark, ChevronDown, Hash, Lock, Plus, Search, SquarePen, Star, Users } from "lucide-react";
import { useState, type ReactNode } from "react";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Channel } from "@/types/connect";

import { useNotifications } from "../notifications/NotificationsProvider";
import { useConnect } from "./ConnectProvider";
import { channelLabel, dmPartner } from "./connectFormat";
import { CountBadge, PresenceAvatar, PresenceDot } from "./connectUi";
import { CreateChannelDialog, NewMessageDialog, StatusDialog } from "./Dialogs";
import { useWorkspace } from "./workspace";

function NavItem({ icon, label, active, onClick, badge }: { icon: ReactNode; label: string; active?: boolean; onClick: () => void; badge?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm [&>svg]:size-4 [&>svg]:shrink-0",
        active ? "bg-ink text-white" : "text-ink-muted hover:bg-white hover:text-ink",
      )}
    >
      {icon}
      <span className="truncate">{label}</span>
      {badge}
    </button>
  );
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between px-1 pt-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-xs font-medium tracking-wide text-ink-muted uppercase hover:text-ink">
          <ChevronDown className={cn("size-3.5 transition-transform", !open && "-rotate-90")} />
          {title}
        </button>
        {action}
      </div>
      {open && children}
    </div>
  );
}

export function ConnectSidebar({ onCreate }: { onCreate: { open: boolean; set: (open: boolean) => void } }) {
  const ws = useWorkspace();
  const { connected } = useConnect();
  const { device, enable } = useNotifications();
  const [search, setSearch] = useState("");
  const [newMessage, setNewMessage] = useState(false);
  const [status, setStatus] = useState(false);
  const { view, users, meId, me } = ws;

  const activeId = view.type === "channel" ? view.id : null;
  const channels = ws.channels.filter((c) => c.kind !== "direct" && !c.archivedAt);
  const starred = channels.filter((c) => c.starred);
  const rest = channels.filter((c) => !c.starred).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  const dms = ws.channels.filter((c) => c.kind === "direct");
  const canCreate = ws.boot.settings.membersCanCreate || ws.boot.settings.canManage;

  const row = (c: Channel) => {
    const isDm = c.kind === "direct";
    const partnerId = dmPartner(c, meId);
    const partner = partnerId ? users.get(partnerId) : undefined;
    const unread = c.unread > 0 && !c.muted;
    const badge = isDm ? c.unread : c.mentions;
    return (
      <button
        key={c.id}
        type="button"
        onClick={() => ws.go({ type: "channel", id: c.id })}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm",
          activeId === c.id ? "bg-ink text-white" : unread ? "font-semibold text-ink hover:bg-white" : "text-ink-muted hover:bg-white hover:text-ink",
          c.muted && activeId !== c.id && "opacity-60",
        )}
      >
        {isDm ? (
          partner ? (
            <span className="relative shrink-0">
              <UserAvatar name={partner.name} size="sm" className="size-5!" />
              <PresenceDot online={partner.online} className="absolute -right-0.5 -bottom-0.5 size-2! ring-2 ring-surface" />
            </span>
          ) : (
            <Users className="size-4 shrink-0" />
          )
        ) : c.kind === "private" ? (
          <Lock className="size-4 shrink-0" />
        ) : (
          <Hash className="size-4 shrink-0" />
        )}
        <span className="truncate">{channelLabel(c, users, meId)}</span>
        {partner?.status?.emoji && <span className="shrink-0 text-xs">{partner.status.emoji}</span>}
        <CountBadge count={badge} strong />
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-lime text-sm font-bold text-ink">Z</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-ink">Zecroo Connect</p>
          <p className="flex items-center gap-1 text-[11px] text-ink-subtle">
            <span className={cn("size-1.5 rounded-full", connected ? "bg-emerald-500" : "bg-amber-400")} />
            {connected ? "Live" : "Reconnecting…"}
          </p>
        </div>
        <button type="button" aria-label="New message" title="New message" onClick={() => setNewMessage(true)} className="grid size-8 place-items-center rounded-lg bg-white text-ink shadow-xs hover:bg-surface">
          <SquarePen className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        <button type="button" onClick={() => setStatus(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white">
          {me && <PresenceAvatar user={me} name={me.name} />}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-ink">{me?.name ?? "You"}</span>
            <span className="block truncate text-[11px] text-ink-subtle">
              {me?.status?.dndUntil ? "🌙 Notifications paused · " : ""}
              {me?.status?.text ? `${me.status.emoji ?? ""} ${me.status.text}` : "Set a status"}
            </span>
          </span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ws.go({ type: "search", q: search });
          }}
          className="relative px-0.5 pb-1"
        >
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => view.type !== "search" && search && ws.go({ type: "search", q: search })}
            placeholder="Search messages"
            className="h-8 w-full rounded-lg border border-border bg-white pr-2 pl-7 text-sm outline-none focus:border-ink/30"
          />
        </form>

        <NavItem icon={<AtSign />} label="Activity" active={view.type === "activity"} onClick={() => ws.go({ type: "activity" })} />
        <NavItem icon={<Bookmark />} label="Saved" active={view.type === "saved"} onClick={() => ws.go({ type: "saved" })} />
        <NavItem icon={<Hash />} label="Browse channels" active={view.type === "browse"} onClick={() => ws.go({ type: "browse" })} />

        {device === "off" && (
          <button type="button" onClick={() => enable().catch(() => {})} className="mt-2 flex w-full items-start gap-2 rounded-lg bg-brand-purple-soft px-2.5 py-2 text-left text-xs text-[#7a3fc4]">
            <BellRing className="mt-0.5 size-3.5 shrink-0" /> Turn on notifications for new messages
          </button>
        )}

        {starred.length > 0 && (
          <Section title="Starred">
            {starred.map(row)}
          </Section>
        )}

        <Section
          title="Channels"
          action={
            <DropdownMenu>
              <DropdownMenuTrigger render={<button type="button" aria-label="Add channels" className="grid size-5 place-items-center rounded text-ink-muted hover:bg-white hover:text-ink" />}>
                <Plus className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {canCreate && (
                  <DropdownMenuItem onClick={() => onCreate.set(true)}>
                    <Plus /> Create a channel
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => ws.go({ type: "browse" })}>
                  <Hash /> Browse channels
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          {rest.map(row)}
          {canCreate && (
            <button type="button" onClick={() => onCreate.set(true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm text-ink-subtle hover:bg-white hover:text-ink">
              <Plus className="size-4" /> Add channel
            </button>
          )}
        </Section>

        <Section
          title="Direct messages"
          action={
            <button type="button" aria-label="New message" onClick={() => setNewMessage(true)} className="grid size-5 place-items-center rounded text-ink-muted hover:bg-white hover:text-ink">
              <Plus className="size-3.5" />
            </button>
          }
        >
          {dms.map(row)}
          {/* Quick start with people you haven't messaged yet */}
          {[...users.values()]
            .filter((u) => u.isActive && u.id !== meId && !dms.some((d) => dmPartner(d, meId) === u.id))
            .slice(0, Math.max(0, 5 - dms.length))
            .map((u) => (
              <button key={u.id} type="button" onClick={() => ws.openDirect([u.id])} className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm text-ink-subtle hover:bg-white hover:text-ink">
                <span className="relative shrink-0">
                  <UserAvatar name={u.name} size="sm" className="size-5!" />
                  <PresenceDot online={u.online} className="absolute -right-0.5 -bottom-0.5 size-2! ring-2 ring-surface" />
                </span>
                <span className="truncate">{u.name}</span>
              </button>
            ))}
        </Section>

        {starred.length === 0 && channels.length > 0 && (
          <p className="flex items-center gap-1 px-2 pt-4 text-[11px] text-ink-subtle">
            <Star className="size-3" /> Star channels to keep them at the top
          </p>
        )}
      </div>

      <NewMessageDialog open={newMessage} onOpenChange={setNewMessage} />
      <CreateChannelDialog open={onCreate.open} onOpenChange={onCreate.set} />
      {status && <StatusDialog open={status} onOpenChange={setStatus} />}
    </div>
  );
}
