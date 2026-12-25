"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CtaLink } from "@/components/common/CtaLink";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { DASHBOARD_ROOT, DASHBOARD_ROUTE_TITLES } from "@/constants/dashboard/navigation";

import { GlobalSearch } from "./GlobalSearch";
import { NotificationsMenu } from "./NotificationsMenu";
import { UserMenu } from "./UserMenu";

export function DashboardTopbar() {
  const pathname = usePathname();
  const isRoot = pathname === DASHBOARD_ROOT;
  const pageTitle = DASHBOARD_ROUTE_TITLES[pathname] ?? "Overview";

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 rounded-t-xl border-b border-border bg-white/85 px-4 backdrop-blur-md">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 h-4!" />

      <Breadcrumb className="hidden sm:block">
        <BreadcrumbList>
          <BreadcrumbItem>
            {isRoot ? (
              <BreadcrumbPage>Dashboard</BreadcrumbPage>
            ) : (
              <BreadcrumbLink render={<Link href={DASHBOARD_ROOT} />}>Dashboard</BreadcrumbLink>
            )}
          </BreadcrumbItem>
          {!isRoot && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{pageTitle}</BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-2">
        <GlobalSearch />
        <CtaLink href="/dashboard/invoices" className="hidden lg:inline-flex">
          New invoice
        </CtaLink>
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  );
}
