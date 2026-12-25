import type { Metadata } from "next";

import { SessionGate } from "@/components/auth/SessionGate";
import { AppSidebar } from "@/components/dashboard/layout/AppSidebar";
import { DashboardTopbar } from "@/components/dashboard/layout/DashboardTopbar";
import { ConnectProvider } from "@/components/dashboard/modules/connect/ConnectProvider";
import { NotificationPrompt } from "@/components/dashboard/modules/notifications/NotificationPrompt";
import { NotificationsProvider } from "@/components/dashboard/modules/notifications/NotificationsProvider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SITE } from "@/constants/site";

export const metadata: Metadata = {
  title: { template: `%s · ${SITE.name}`, default: `Dashboard · ${SITE.name}` },
  // Lets members put Zecroo on their Home Screen (iPhones only allow notifications from there). Only
  // linked here, so the pages clients see (/m, /p, /i) never offer to install it.
  manifest: "/app.webmanifest",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: SITE.name },
};

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <SessionGate>
      {/* Zecroo Connect's live stream: sidebar badge and notifications on every dashboard page */}
      <ConnectProvider>
        <NotificationsProvider>
          <TooltipProvider>
            <SidebarProvider>
              <AppSidebar />
              <SidebarInset className="min-w-0">
                <DashboardTopbar />
                <NotificationPrompt />
                <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
                  {children}
                </div>
              </SidebarInset>
            </SidebarProvider>
          </TooltipProvider>
        </NotificationsProvider>
      </ConnectProvider>
    </SessionGate>
  );
}
