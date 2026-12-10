import {
  Bell,
  CalendarDays,
  Folder,
  LayoutGrid,
  Settings,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import { SITE } from "@/constants/site";
import { cn } from "@/lib/utils";

const SIDEBAR_ICONS = [LayoutGrid, Users, Folder, CalendarDays, Bell, Settings];

type MockWindowProps = {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Hide the icon sidebar for compact mockups. */
  withSidebar?: boolean;
};

/** App-window shell shared by every product mockup. */
export function MockWindow({
  title,
  actions,
  children,
  className,
  withSidebar = true,
}: MockWindowProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex overflow-hidden rounded-2xl bg-white text-[11px] text-ink shadow-[0_20px_60px_-20px_rgba(20,20,20,0.25)] select-none",
        className,
      )}
    >
      {withSidebar && (
        <aside className="hidden w-10 shrink-0 flex-col items-center gap-3 border-r border-border py-3 sm:flex">
          <span className="grid size-6 place-items-center rounded-md bg-brand-lime text-[10px] font-bold">
            {SITE.name.charAt(0)}
          </span>
          {SIDEBAR_ICONS.map((Icon, index) => (
            <Icon key={index} className="size-3.5 text-ink-subtle" />
          ))}
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
          <p className="text-sm font-medium">{title}</p>
          {actions}
        </div>
        <div className="min-h-0 flex-1 px-4 pb-4">{children}</div>
      </div>
    </div>
  );
}
