import {
  Banknote,
  BarChart3,
  Boxes,
  CalendarDays,
  CalendarOff,
  Contact,
  Fingerprint,
  FilePen,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  MessageCircleMore,
  MessagesSquare,
  Network,
  Receipt,
  Settings,
  UsersRound,
  Video,
  Wallet,
} from "lucide-react";

import type { NavGroup } from "@/types/dashboard";

export const DASHBOARD_ROOT = "/dashboard";

export const DASHBOARD_NAV: NavGroup[] = [
  {
    label: "General",
    items: [
      { title: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { title: "Reports", href: "/dashboard/reports", icon: BarChart3 },
    ],
  },
  {
    label: "Sales",
    items: [
      { title: "CRM", href: "/dashboard/crm", icon: Contact },
      { title: "Proposals", href: "/dashboard/proposals", icon: FileText },
      { title: "Documents", href: "/dashboard/documents", icon: FilePen },
      { title: "Invoices", href: "/dashboard/invoices", icon: Receipt },
    ],
  },
  {
    label: "Work",
    items: [
      { title: "Projects", href: "/dashboard/projects", icon: FolderKanban },
      { title: "Tasks", href: "/dashboard/tasks", icon: ListChecks },
      { title: "Discussions", href: "/dashboard/discussions", icon: MessagesSquare },
      { title: "Team", href: "/dashboard/team", icon: Network },
      { title: "Attendance", href: "/dashboard/attendance", icon: Fingerprint },
      { title: "Leaves", href: "/dashboard/leaves", icon: CalendarOff },
      { title: "Scheduling", href: "/dashboard/scheduling", icon: CalendarDays },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Finance", href: "/dashboard/finance", icon: Wallet },
      { title: "Payroll", href: "/dashboard/payroll", icon: Banknote },
      { title: "Inventory", href: "/dashboard/inventory", icon: Boxes },
      { title: "People", href: "/dashboard/hr", icon: UsersRound },
    ],
  },
  {
    label: "Zecroo Plus",
    items: [
      { title: "Connect", href: "/dashboard/connect", icon: MessageCircleMore },
      { title: "Meet", href: "/dashboard/meet", icon: Video },
    ],
  },
  {
    label: "Account",
    items: [{ title: "Settings", href: "/dashboard/settings", icon: Settings }],
  },
];

/** Flat lookup used for breadcrumbs: href → title. */
export const DASHBOARD_ROUTE_TITLES: Record<string, string> = Object.fromEntries(
  DASHBOARD_NAV.flatMap((group) => group.items).map((item) => [
    item.href,
    item.title,
  ]),
);

export const CURRENT_USER = {
  name: "Olivia Brown",
  email: "olivia@zecroo.io",
  role: "Admin",
} as const;
