"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { cn } from "@/lib/utils";
import type { ConnectUser } from "@/types/connect";

import { EMOJI_GROUPS } from "./connectFormat";

/** Avatar with a green (online) / hollow (away) dot. */
export function PresenceAvatar({ user, name, size = "sm", className }: { user?: ConnectUser; name: string; size?: "sm" | "default" | "lg"; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <UserAvatar name={name} size={size} />
      {user && <PresenceDot online={user.online} className="absolute -right-0.5 -bottom-0.5 ring-2 ring-white" />}
    </span>
  );
}

export function PresenceDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      aria-label={online ? "Online" : "Away"}
      className={cn("inline-block size-2.5 shrink-0 rounded-full", online ? "bg-emerald-500" : "border-2 border-ink-subtle bg-white", className)}
    />
  );
}

/** A floating panel anchored to its trigger; closes on outside click or Escape. */
export function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  side = "top",
  align = "start",
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  align?: "start" | "end";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={ref} className="relative inline-flex">
      {trigger}
      {open && (
        <div
          className={cn(
            "absolute z-40 rounded-xl border border-border bg-white p-2 shadow-lg",
            side === "top" ? "bottom-full mb-2" : "top-full mt-2",
            align === "start" ? "left-0" : "right-0",
            className,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Grid of emoji in groups, with a filter by group name. */
export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  const [group, setGroup] = useState(0);
  return (
    <div className="w-72">
      <div className="mb-2 flex gap-1">
        {EMOJI_GROUPS.map((g, i) => (
          <button
            key={g.label}
            type="button"
            onClick={() => setGroup(i)}
            className={cn("rounded-md px-2 py-1 text-xs", i === group ? "bg-surface text-ink" : "text-ink-muted hover:bg-surface")}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className="grid max-h-52 grid-cols-8 gap-0.5 overflow-y-auto">
        {EMOJI_GROUPS[group].emoji.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            className="grid size-8 place-items-center rounded-md text-lg hover:bg-surface"
            aria-label={`Emoji ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Small "• 3" style badge used in the Connect sidebar. */
export function CountBadge({ count, strong }: { count: number; strong?: boolean }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-medium",
        strong ? "bg-red-500 text-white" : "bg-ink/10 text-ink",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
