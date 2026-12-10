import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SettingsView } from "@/components/dashboard/modules/settings/SettingsView";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Company profile, team access, notifications and billing." />
      <SettingsView />
    </>
  );
}
