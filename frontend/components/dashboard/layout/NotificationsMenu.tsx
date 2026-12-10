"use client";

import { Bell } from "lucide-react";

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
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import {
  markAllRead,
  markRead,
  selectNotifications,
  selectUnreadCount,
} from "@/redux/slices/notificationsSlice";

export function NotificationsMenu() {
  const dispatch = useAppDispatch();
  const notifications = useAppSelector(selectNotifications);
  const unread = useAppSelector(selectUnreadCount);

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

      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span className="text-ink">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => dispatch(markAllRead())}
                className="text-xs font-normal text-ink-muted hover:text-ink"
              >
                Mark all as read
              </button>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {notifications.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onClick={() => dispatch(markRead(item.id))}
            className="items-start gap-3 py-2"
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                item.read ? "bg-transparent" : "bg-brand-purple",
              )}
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm text-ink">{item.title}</span>
              <span className="text-xs text-ink-muted">{item.description}</span>
              <span className="text-[11px] text-ink-subtle">{item.time}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
