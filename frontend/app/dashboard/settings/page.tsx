import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SettingsView } from "@/components/dashboard/modules/settings/SettingsView";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your profile, organization details, team, roles and billing." />
      {/* SettingsView reads ?tab=, which needs a Suspense boundary. */}
      <Suspense>
        <SettingsView />
      </Suspense>
    </>
  );
}
