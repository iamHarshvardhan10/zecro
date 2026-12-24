"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";

import { useNotifications } from "@/components/dashboard/modules/notifications/NotificationsProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** "Just now", "5m ago", "3h ago", then the date. */
function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return dateFmt.format(new Date(iso));
}

export function NotificationsMenu() {
  const router = useRouter();
  const { items, unread, markRead } = useNotifications();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Notifications, ${unread} unread`}
            className="relative"
          />
        }
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute top-1 right-1 size-2 rounded-full bg-brand-purple ring-2 ring-white" />
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="max-h-[min(32rem,var(--available-height))] w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span className="text-ink">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead()}
                className="text-xs font-normal text-ink-muted hover:text-ink"
              >
                Mark all as read
              </button>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {items.length === 0 && <p className="px-2 py-6 text-center text-sm text-ink-muted">Nothing yet</p>}
        {items.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onClick={() => {
              if (!item.read && item.id) markRead(item.id);
              if (item.href) router.push(item.href);
            }}
            className="items-start gap-3 py-2"
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                item.read ? "bg-transparent" : "bg-brand-purple",
              )}
            />
            <span className="flex min-w-0 flex-col gap-0.5 wrap-break-word">
              <span className="text-sm text-ink">{item.title}</span>
              <span className="text-xs text-ink-muted">{item.description}</span>
              <span className="text-[11px] text-ink-subtle">{timeAgo(item.createdAt)}</span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/settings?tab=notifications")} className="justify-center text-xs text-ink-muted">
          Notification settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
