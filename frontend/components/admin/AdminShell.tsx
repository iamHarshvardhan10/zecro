"use client";

import { Activity, Building2, LayoutDashboard, LogOut, ScrollText } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { SITE } from "@/constants/site";
import { useApiData } from "@/hooks/useApiData";
import { adminApi } from "@/lib/adminApi";
import { cn } from "@/lib/utils";

import { LoadState } from "./adminFormat";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/organizations", label: "Organizations", icon: Building2 },
  { href: "/admin/health", label: "System health", icon: Activity },
  { href: "/admin/log", label: "Admin log", icon: ScrollText },
];

/** The admin panel's frame. Shows nothing until the session is confirmed (every API call checks it too). */
export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: admin, error } = useApiData(adminApi.me);

  const signOut = async () => {
    await adminApi.logout().catch(() => {});
    router.replace("/admin/login");
  };

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <p className="text-lg font-semibold tracking-tight text-ink">
            {SITE.name} <span className="font-normal text-ink-muted">admin</span>
          </p>
          <Suspense>
            <AdminNav />
          </Suspense>
          {admin && (
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden text-xs text-ink-muted sm:inline">{admin.email}</span>
              <Button variant="outline" size="sm" onClick={signOut}>
                <LogOut aria-hidden /> Sign out
              </Button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">{admin ? children : <LoadState error={error} />}</main>
    </div>
  );
}

function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm transition-colors",
              active ? "bg-surface font-medium text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
