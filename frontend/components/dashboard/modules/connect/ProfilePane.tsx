"use client";

import { Mail, MessageSquare, Moon, X } from "lucide-react";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";

import { clock } from "./connectFormat";
import { PresenceDot } from "./connectUi";
import { useWorkspace } from "./workspace";

export function ProfilePane({ userId }: { userId: string }) {
  const ws = useWorkspace();
  const user = ws.users.get(userId);
  const isMe = userId === ws.meId;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center border-b border-border px-4">
        <p className="flex-1 font-semibold text-ink">Profile</p>
        <Button variant="ghost" size="icon-sm" aria-label="Close profile" onClick={() => ws.openPane(null)}>
          <X />
        </Button>
      </div>
      {!user ? (
        <p className="p-6 text-sm text-ink-muted">This person is no longer a member.</p>
      ) : (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <div className="flex flex-col items-center gap-3 text-center">
            <UserAvatar name={user.name} size="lg" className="size-24! text-2xl" />
            <div>
              <p className="text-lg font-semibold text-ink">{user.name}</p>
              {user.designation && <p className="text-sm text-ink-muted">{user.designation}</p>}
              {user.department && <p className="text-xs text-ink-subtle">{user.department}</p>}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-ink-muted">
              <PresenceDot online={user.online} /> {user.online ? "Active now" : "Away"}
            </p>
            {user.status && (user.status.text || user.status.emoji) && (
              <p className="rounded-full bg-surface px-3 py-1 text-sm text-ink">
                {user.status.emoji} {user.status.text}
                {user.status.until && <span className="text-xs text-ink-subtle"> · until {clock(user.status.until)}</span>}
              </p>
            )}
            {user.status?.dndUntil && (
              <p className="flex items-center gap-1 text-xs text-ink-muted">
                <Moon className="size-3.5" /> Notifications paused until {clock(user.status.dndUntil)}
              </p>
            )}
          </div>
          {!user.isActive ? (
            <p className="text-center text-sm text-ink-muted">Deactivated</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => ws.openDirect([user.id])}>
                <MessageSquare /> {isMe ? "Notes to self" : "Message"}
              </Button>
              <a href={`mailto:${user.email}`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border text-sm hover:bg-surface">
                <Mail className="size-4" /> Email
              </a>
            </div>
          )}
          <div className="space-y-1 rounded-xl bg-surface p-3 text-sm">
            <p className="text-xs text-ink-muted">Email</p>
            <p className="break-all text-ink">{user.email}</p>
          </div>
        </div>
      )}
    </div>
  );
}
