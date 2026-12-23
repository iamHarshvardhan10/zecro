import type { Metadata } from "next";

import { SessionGate } from "@/components/auth/SessionGate";
import { AppSidebar } from "@/components/dashboard/layout/AppSidebar";
import { DashboardTopbar } from "@/components/dashboard/layout/DashboardTopbar";
import { ConnectProvider } from "@/components/dashboard/modules/connect/ConnectProvider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: { template: `%s · ${SITE.name}`, default: `Dashboard · ${SITE.name}` },
};

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <SessionGate>
      {/* Zecro Connect's live stream: sidebar badge and notifications on every dashboard page */}
      <ConnectProvider>
        <TooltipProvider>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset className="min-w-0">
              <DashboardTopbar />
              <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
                {children}
              </div>
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
      </ConnectProvider>
    </SessionGate>
  );
}
