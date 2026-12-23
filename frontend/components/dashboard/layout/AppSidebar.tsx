"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useConnect } from "@/components/dashboard/modules/connect/ConnectProvider";
import { DASHBOARD_NAV, DASHBOARD_ROOT } from "@/constants/dashboard/navigation";
import { SITE } from "@/constants/site";
import { usePermission, useSession } from "@/hooks/useSession";
import { useAppSelector } from "@/redux/hooks";
import { selectInvoices } from "@/redux/slices/financeSlice";
import { selectTasks } from "@/redux/slices/tasksSlice";

/** The overview route must match exactly; module routes match their sub-pages too. */
function isActiveRoute(pathname: string, href: string) {
  if (href === DASHBOARD_ROOT) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar() {
  const pathname = usePathname();
  const { user, organization } = useSession();
  const canManageBilling = usePermission("billing.manage");
  const showUpgrade = canManageBilling && organization.plan.code === "free";

  // Live counters shown next to menu items.
  const openTasks = useAppSelector(selectTasks).filter((task) => task.status !== "done").length;
  const overdueInvoices = useAppSelector(selectInvoices).filter(
    (invoice) => invoice.status === "overdue",
  ).length;

  // Zecro Connect: mentions and DMs first, else unread messages (muted channels excluded).
  const connect = useConnect().unread;

  const badges: Record<string, number> = {
    "/dashboard/connect": connect.enabled ? connect.mentions || connect.unread : 0,
    "/dashboard/tasks": openTasks,
    "/dashboard/invoices": overdueInvoices,
  };

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />} tooltip={SITE.name}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-lime text-sm font-bold text-ink">
                {SITE.name.charAt(0)}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-semibold tracking-tight">{SITE.name}</span>
                <span className="max-w-36 truncate text-xs text-ink-subtle">{organization.name}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {DASHBOARD_NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const count = badges[item.href];
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={isActiveRoute(pathname, item.href)}
                        tooltip={item.title}
                        className="data-active:shadow-xs"
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                      {count ? <SidebarMenuBadge>{count}</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        {/* Upgrade card for Free organizations, hidden when the sidebar is collapsed to icons */}
        {showUpgrade && (
          <Link
            href="/dashboard/settings?tab=billing"
            className="block rounded-xl bg-gradient-to-br from-brand-purple-soft to-brand-purple p-3 transition-opacity group-data-[collapsible=icon]:hidden hover:opacity-90"
          >
            <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <Sparkles className="size-4" aria-hidden /> Upgrade to Pro
            </p>
            <p className="mt-1 text-xs text-ink/70">
              Your Free plan includes 5 members. Upgrade for more seats.
            </p>
          </Link>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/dashboard/settings" />} tooltip="Account">
              <UserAvatar name={user.name} />
              <span className="flex flex-col leading-tight">
                <span className="max-w-36 truncate text-sm">{user.name}</span>
                <span className="max-w-36 truncate text-xs text-ink-subtle">{user.role.name}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
