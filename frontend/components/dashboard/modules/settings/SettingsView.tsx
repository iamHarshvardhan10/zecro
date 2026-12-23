"use client";

import {
  BellRing,
  CalendarDays,
  CreditCard,
  FileWarning,
  Mail,
  MessageSquare,
  PackageX,
  Zap,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { BillingSettings } from "./BillingSettings";
import { CompanySettings } from "./CompanySettings";
import { ConnectIntegration } from "./ConnectIntegration";
import { ProfileSettings } from "./ProfileSettings";
import { RolesSettings } from "./RolesSettings";
import { TeamSettings } from "./TeamSettings";
import { ToggleList, type ToggleItem } from "./ToggleList";

const NOTIFICATION_TOGGLES: ToggleItem[] = [
  { id: "overdue", label: "Overdue invoices", description: "Email me when an invoice becomes overdue", icon: FileWarning, defaultOn: true },
  { id: "deals", label: "Deal updates", description: "Notify me when a deal changes stage", icon: BellRing, defaultOn: true },
  { id: "stock", label: "Low stock alerts", description: "Alert when a product drops below its reorder level", icon: PackageX, defaultOn: true },
  { id: "digest", label: "Weekly digest", description: "A Monday summary of revenue, tasks and pipeline", icon: Mail },
];

const INTEGRATION_TOGGLES: ToggleItem[] = [
  { id: "gcal", label: "Google Calendar", description: "Two-way sync for meetings and site visits", icon: CalendarDays, defaultOn: true },
  { id: "stripe", label: "Stripe", description: "Accept card payments on invoices", icon: CreditCard },
  { id: "zapier", label: "Zapier", description: "Connect 5,000+ apps with automations", icon: Zap },
  { id: "sms", label: "SMS reminders", description: "Text clients before appointments", icon: MessageSquare },
];

const TABS = [
  { value: "profile", label: "My profile" },
  { value: "general", label: "General" },
  { value: "team", label: "Team" },
  { value: "roles", label: "Roles" },
  { value: "notifications", label: "Notifications" },
  { value: "integrations", label: "Integrations" },
  { value: "billing", label: "Billing" },
];

const isTab = (value: string | null): value is string => TABS.some((t) => t.value === value);

export function SettingsView() {
  // ?tab=team etc. selects a tab (used by the user menu, upgrade card and post-signup redirect).
  const tabParam = useSearchParams().get("tab");
  const [tab, setTab] = useState(isTab(tabParam) ? tabParam : "general");
  const [lastParam, setLastParam] = useState(tabParam);
  if (tabParam !== lastParam) {
    setLastParam(tabParam);
    if (isTab(tabParam)) setTab(tabParam);
  }

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="gap-6">
      <TabsList className="h-auto! flex-wrap">
        {TABS.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="flex-none px-3">
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="profile">
        <ProfileSettings />
      </TabsContent>
      <TabsContent value="general">
        <CompanySettings />
      </TabsContent>
      <TabsContent value="team">
        <TeamSettings />
      </TabsContent>
      <TabsContent value="roles">
        <RolesSettings />
      </TabsContent>
      <TabsContent value="notifications">
        <SectionCard title="Notifications" description="Choose what you hear about">
          <ToggleList items={NOTIFICATION_TOGGLES} />
        </SectionCard>
      </TabsContent>
      <TabsContent value="integrations" className="space-y-6">
        {/* Team chat is built in (Zecro Connect) instead of an outside Slack workspace. */}
        <ConnectIntegration />
        <SectionCard title="Other integrations" description="Connect the tools your team already uses">
          <ToggleList items={INTEGRATION_TOGGLES} />
        </SectionCard>
      </TabsContent>
      <TabsContent value="billing">
        <BillingSettings />
      </TabsContent>
    </Tabs>
  );
}
