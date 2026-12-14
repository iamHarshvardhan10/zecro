import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { DiscussionPoints } from "@/components/dashboard/modules/overview/DiscussionPoints";
import { ExportDiscussionsDialog } from "@/components/dashboard/modules/overview/ExportDiscussionsDialog";

export const metadata: Metadata = { title: "Discussions" };

export default function DiscussionsPage() {
  return (
    <>
      <PageHeader
        title="Discussions"
        description="Each weekday's note-taker is picked automatically in A–Z order. They record the meeting points and email the summary to the whole team."
        actions={<ExportDiscussionsDialog />}
      />
      <DiscussionPoints />
    </>
  );
}
